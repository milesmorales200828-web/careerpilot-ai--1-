import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

for (const envPath of [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '.env.local'),
  path.resolve(__dirname, '.env'),
]) {
  dotenv.config({ path: envPath });
}

const parsedPort = Number(process.env.PORT);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;
const MODEL_TEXT = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
const MODEL_FALLBACK = process.env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash-lite';
const MODEL_PUBLIC_FALLBACK = 'gemini-2.5-flash';

function resolveApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.VITE_GEMINI_API_KEY,
  ];
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed && trimmed !== 'MY_GEMINI_API_KEY' && trimmed !== 'your_actual_gemini_api_key_here') {
      return trimmed;
    }
  }
  return null;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function sanitizeText(val: unknown, maxLen = 1000): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function isSafeHttpUrl(urlStr: unknown): urlStr is string {
  if (typeof urlStr !== 'string') return false;
  try {
    const parsed = new URL(urlStr.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

async function verifyUrlReachable(url: string): Promise<boolean> {
  if (!isSafeHttpUrl(url)) return false;
  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(2500),
    });
    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(2500),
      });
    }
    return (res.status >= 200 && res.status < 400) || res.status === 403;
  } catch {
    return false;
  }
}

interface ProfileInput {
  fullName?: string;
  country?: string;
  state?: string;
  city?: string;
  highestQualification?: string;
  degree?: string;
  specialization?: string;
  institution?: string;
  graduationYear?: string;
  employmentStatus?: string;
  workExperienceYears?: number;
  experienceSummary?: string;
  interests?: string[];
  careerPreferences?: string;
  skills?: { name: string; category: string; proficiency: string }[];
}

function formatProfileContext(profile: ProfileInput): string {
  const skills = Array.isArray(profile.skills)
    ? profile.skills
        .slice(0, 80)
        .map((s) => `${sanitizeText(s.name, 80)} (${sanitizeText(s.proficiency, 20)}, ${sanitizeText(s.category, 40)})`)
        .join(', ')
    : 'None listed';
  const interests = Array.isArray(profile.interests)
    ? profile.interests.slice(0, 20).map((i) => sanitizeText(i, 60)).join(', ')
    : 'Not specified';

  return [
    `Location: ${[sanitizeText(profile.city, 60), sanitizeText(profile.state, 60), sanitizeText(profile.country, 60)].filter(Boolean).join(', ') || 'Not specified'}`,
    `Highest Qualification: ${sanitizeText(profile.highestQualification, 100) || 'Not specified'}`,
    `Degree & Specialization: ${sanitizeText(profile.degree, 100)} ${sanitizeText(profile.specialization, 100)}`.trim(),
    `Graduation Year: ${sanitizeText(profile.graduationYear, 10) || 'Not specified'}`,
    `Employment Status: ${sanitizeText(profile.employmentStatus, 60) || 'Not specified'}`,
    `Work Experience: ${typeof profile.workExperienceYears === 'number' ? profile.workExperienceYears : 0} years`,
    `Experience Summary: ${sanitizeText(profile.experienceSummary, 600) || 'None'}`,
    `Areas of Interest: ${interests}`,
    `Career Preferences: ${sanitizeText(profile.careerPreferences, 400) || 'None'}`,
    `Current Skills: ${skills || 'None listed'}`,
  ].join('\n');
}

const responseCache = new Map<string, { expiresAt: number; payload: unknown }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getCached<T>(key: string): T | null {
  const entry = responseCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return entry.payload as T;
}

function setCached(key: string, payload: unknown): void {
  if (responseCache.size >= 60) {
    const oldestKey = responseCache.keys().next().value;
    if (oldestKey) responseCache.delete(oldestKey);
  }
  responseCache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, payload });
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('not found');
}

function isRetryableUpstreamError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('500') ||
    msg.includes('INTERNAL') ||
    msg.includes('high demand') ||
    msg.includes('DEADLINE_EXCEEDED') ||
    msg.includes('ECONNRESET') ||
    msg.includes('ETIMEDOUT') ||
    msg.includes('fetch failed') ||
    isModelNotFoundError(err)
  );
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Omit<GenerateContentParameters, 'model'>,
  allowLiteFallback = true,
): Promise<GenerateContentResponse> {
  try {
    return await ai.models.generateContent({
      ...params,
      model: MODEL_TEXT,
    });
  } catch (err) {
    if (!isRetryableUpstreamError(err)) {
      throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
    if (allowLiteFallback) {
      const liteConfig = params.config ? { ...params.config } : undefined;
      if (liteConfig && 'thinkingConfig' in liteConfig) {
        delete (liteConfig as Record<string, unknown>).thinkingConfig;
      }
      try {
        return await ai.models.generateContent({
          ...params,
          model: MODEL_FALLBACK,
          config: liteConfig,
        });
      } catch (liteErr) {
        if (isModelNotFoundError(liteErr)) {
          return await ai.models.generateContent({
            ...params,
            model: MODEL_PUBLIC_FALLBACK,
            config: liteConfig,
          });
        }
        if (!isRetryableUpstreamError(liteErr)) {
          throw liteErr;
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
        return await ai.models.generateContent({
          ...params,
          model: MODEL_FALLBACK,
          config: liteConfig,
        });
      }
    }
    return await ai.models.generateContent({
      ...params,
      model: MODEL_TEXT,
    });
  }
}

function handleGeminiError(res: express.Response, err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);

  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    console.warn('Gemini API rate limit / quota notice (429 RESOURCE_EXHAUSTED)');
    return res.status(429).json({
      error:
        'AI request limit reached right now. Please wait 15–30 seconds and try again (or use a billing-enabled key for higher limits).',
    });
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    console.warn('Gemini API key notice (403/400)');
    return res.status(403).json({
      error: 'Gemini API key is missing or invalid. Please check GEMINI_API_KEY in your .env file (or Settings > Secrets).',
    });
  }
  if (msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    console.warn('Gemini API temporary high demand notice (503 UNAVAILABLE)');
    return res.status(500).json({
      error: 'The AI model is experiencing temporary high demand. Please try again in a few seconds.',
    });
  }
  console.error('Gemini API upstream error:', msg);
  return res.status(500).json({
    error: 'Unable to complete AI analysis right now. Please try again in a moment.',
  });
}

function extractJsonBlock(rawText: string): string {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', aiConfigured: Boolean(resolveApiKey()) });
  });

  // MODULE 3: AI Job Eligibility Analysis
  app.post('/api/ai/eligibility', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it to your .env file locally (or Settings > Secrets) and restart the server.',
      });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const context = formatProfileContext(profile);
    const cacheKey = `eligibility:${context}`;
    const cached = getCached<{ roles: unknown[] }>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const response = await generateWithRetry(ai, {
        contents: `Analyze this user's profile and recommend 6 realistic, distinct career roles across relevant industries (matching their qualifications, location context, experience, interests, and skills). Do NOT invent live job vacancies or salary numbers, and never guarantee employment.

User Profile:
${context}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a senior career intelligence analyst. Return strictly factual career role guidance tailored to the candidate profile. Do not fabricate live vacancies, companies hiring, or salary guarantees. List concrete, standard industry technical and soft skills.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              roles: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    jobTitle: { type: Type.STRING },
                    industry: { type: Type.STRING },
                    description: { type: Type.STRING },
                    responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
                    requiredQualifications: { type: Type.ARRAY, items: { type: Type.STRING } },
                    requiredTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    requiredSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    experienceRequirement: { type: Type.STRING },
                    eligibilityExplanation: { type: Type.STRING },
                    recommendedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: [
                    'id',
                    'jobTitle',
                    'industry',
                    'description',
                    'responsibilities',
                    'requiredQualifications',
                    'requiredTechnicalSkills',
                    'requiredSoftSkills',
                    'experienceRequirement',
                    'eligibilityExplanation',
                    'recommendedNextSteps',
                  ],
                },
              },
            },
            required: ['roles'],
          },
        },
      });

      let parsed: { roles?: Record<string, unknown>[] };
      try {
        parsed = JSON.parse(extractJsonBlock(response.text || '{"roles":[]}')) as {
          roles?: Record<string, unknown>[];
        };
      } catch {
        return res.status(422).json({
          error: 'Could not parse structured job recommendations from AI response. Please try again.',
        });
      }

      const sanitizedRoles = (parsed.roles || []).slice(0, 8).map((r, i) => ({
        id: sanitizeText(r.id, 60).replace(/[^a-zA-Z0-9_-]/g, '-') || `ai-role-${i + 1}`,
        jobTitle: sanitizeText(r.jobTitle, 140) || `Recommended Role ${i + 1}`,
        industry: sanitizeText(r.industry, 80) || 'General Industry',
        description:
          sanitizeText(r.description, 1500) ||
          'Career role guidance generated from your profile and assessed skills.',
        responsibilities: Array.isArray(r.responsibilities) ? r.responsibilities.slice(0, 6).map((x) => sanitizeText(x, 220)) : [],
        requiredQualifications: Array.isArray(r.requiredQualifications)
          ? r.requiredQualifications.slice(0, 6).map((x) => sanitizeText(x, 220))
          : [],
        requiredTechnicalSkills: Array.isArray(r.requiredTechnicalSkills)
          ? r.requiredTechnicalSkills.slice(0, 12).map((x) => sanitizeText(x, 80))
          : [],
        requiredSoftSkills: Array.isArray(r.requiredSoftSkills)
          ? r.requiredSoftSkills.slice(0, 8).map((x) => sanitizeText(x, 80))
          : [],
        experienceRequirement: sanitizeText(r.experienceRequirement, 200),
        eligibilityExplanation: sanitizeText(r.eligibilityExplanation, 1000),
        recommendedNextSteps: Array.isArray(r.recommendedNextSteps)
          ? r.recommendedNextSteps.slice(0, 6).map((x) => sanitizeText(x, 260))
          : [],
        sourceType: 'ai-guidance' as const,
      }));

      const payload = { roles: sanitizedRoles };
      setCached(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // MODULE 4: Job Search & Deep Role Gap Analysis
  app.post('/api/ai/job-search', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it to your .env file locally (or Settings > Secrets) and restart the server.',
      });
    }

    const queryTitle = sanitizeText(req.body?.queryTitle, 120);
    if (!queryTitle || queryTitle.length < 2) {
      return res.status(400).json({ error: 'Please enter a valid job title (at least 2 characters).' });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const context = formatProfileContext(profile);
    const cacheKey = `search:${queryTitle.toLowerCase()}:${context}`;
    const cached = getCached<{ role: unknown }>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const response = await generateWithRetry(ai, {
        contents: `Provide a thorough career role analysis for the target job title: "${queryTitle}".
Compare the standard industry expectations for "${queryTitle}" against this user's profile:
${context}

Include:
- Core responsibilities
- Required qualifications (note regional or government exam requirements if searching Government Jobs)
- Required technical skills and soft skills
- Eligibility explanation tailored to the user's background
- Priority learning plan explaining why each key missing skill matters
- Concrete preparation plan steps`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'You are a career diagnostics specialist. Provide accurate, structured role guidance for any profession (engineering, analytics, finance, marketing, HR, mechanical, or government services). Never fabricate live job postings or guaranteed salary claims.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              jobTitle: { type: Type.STRING },
              industry: { type: Type.STRING },
              description: { type: Type.STRING },
              responsibilities: { type: Type.ARRAY, items: { type: Type.STRING } },
              requiredQualifications: { type: Type.ARRAY, items: { type: Type.STRING } },
              requiredTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              requiredSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
              experienceRequirement: { type: Type.STRING },
              eligibilityExplanation: { type: Type.STRING },
              recommendedNextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              priorityLearningPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    skill: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    whyItMatters: { type: Type.STRING },
                  },
                  required: ['skill', 'priority', 'whyItMatters'],
                },
              },
              preparationPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: [
              'id',
              'jobTitle',
              'industry',
              'description',
              'responsibilities',
              'requiredQualifications',
              'requiredTechnicalSkills',
              'requiredSoftSkills',
              'experienceRequirement',
              'eligibilityExplanation',
              'recommendedNextSteps',
              'priorityLearningPlan',
              'preparationPlan',
            ],
          },
        },
      });

      let r: Record<string, unknown>;
      try {
        r = JSON.parse(extractJsonBlock(response.text || '{}')) as Record<string, unknown>;
      } catch {
        return res.status(422).json({
          error: 'Could not parse structured job analysis from AI response. Please try searching again.',
        });
      }

      const payload = {
        role: {
          id: `search-${Date.now()}`,
          jobTitle: sanitizeText(r.jobTitle, 140) || queryTitle,
          industry: sanitizeText(r.industry, 80) || 'General Industry',
          description:
            sanitizeText(r.description, 1500) ||
            `Role overview and requirement breakdown for ${queryTitle}.`,
          responsibilities: Array.isArray(r.responsibilities) ? r.responsibilities.slice(0, 8).map((x) => sanitizeText(x, 240)) : [],
          requiredQualifications: Array.isArray(r.requiredQualifications)
            ? r.requiredQualifications.slice(0, 8).map((x) => sanitizeText(x, 240))
            : [],
          requiredTechnicalSkills: Array.isArray(r.requiredTechnicalSkills)
            ? r.requiredTechnicalSkills.slice(0, 14).map((x) => sanitizeText(x, 80))
            : [],
          requiredSoftSkills: Array.isArray(r.requiredSoftSkills)
            ? r.requiredSoftSkills.slice(0, 8).map((x) => sanitizeText(x, 80))
            : [],
          experienceRequirement: sanitizeText(r.experienceRequirement, 220),
          eligibilityExplanation: sanitizeText(r.eligibilityExplanation, 1200),
          recommendedNextSteps: Array.isArray(r.recommendedNextSteps)
            ? r.recommendedNextSteps.slice(0, 8).map((x) => sanitizeText(x, 260))
            : [],
          priorityLearningPlan: Array.isArray(r.priorityLearningPlan)
            ? r.priorityLearningPlan.slice(0, 8).map((item: Record<string, unknown>) => ({
                skill: sanitizeText(item?.skill, 80),
                priority:
                  item?.priority === 'High' || item?.priority === 'Medium' || item?.priority === 'Foundation'
                    ? item.priority
                    : 'High',
                whyItMatters: sanitizeText(item?.whyItMatters, 400),
              }))
            : [],
          preparationPlan: Array.isArray(r.preparationPlan)
            ? r.preparationPlan.slice(0, 8).map((x) => sanitizeText(x, 300))
            : [],
          sourceType: 'ai-guidance',
        },
      };
      setCached(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // MODULE 6: Personalized Resources & Learning Roadmap (with Google Search Grounding)
  app.post('/api/ai/roadmap', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it to your .env file locally (or Settings > Secrets) and restart the server.',
      });
    }

    const targetRole = sanitizeText(req.body?.targetRole, 120);
    if (!targetRole || targetRole.length < 2) {
      return res.status(400).json({ error: 'Please specify a target job role.' });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const context = formatProfileContext(profile);
    const cacheKey = `roadmap:${targetRole.toLowerCase()}:${context}`;
    const cached = getCached<{ roadmap: unknown }>(cacheKey);
    if (cached) {
      return res.json(cached);
    }

    try {
      const roadmapPrompt = `Find current, verified, official documentation, free learning websites, YouTube tutorials, free courses, practice platforms, coding platforms (where relevant), and interview preparation links for becoming a "${targetRole}".

Candidate Profile & Existing Skills:
${context}

Important personalization rules:
1. Check the user's existing skills and proficiencies. SKIP subjects the user already knows at Intermediate or Advanced level (put them in "skippedSkills"). If a skill is at Beginner level, include it in "revisionSkills" or as a quick refresher rather than starting from zero.
2. Include ONLY real, canonical, well-known URLs that genuinely exist (such as official documentation roots, freeCodeCamp, MDN, roadmap.sh, Coursera, edX, Khan Academy, LeetCode, Kaggle, OWASP, or official YouTube channels). NEVER invent or guess deep URLs. Verify whether a resource is genuinely free before marking "isFree": true, and put any optional paid courses separately with "type": "paid-optional" and "isFree": false.
3. Return ONLY a single valid JSON object (no surrounding prose) matching this exact structure:
{
  "targetRole": "${targetRole}",
  "estimatedDuration": "e.g., 10-14 weeks (10 hrs/week)",
  "skippedSkills": ["skills already mastered at intermediate/advanced"],
  "revisionSkills": ["beginner skills needing revision"],
  "skillsToLearn": ["missing skills ordered beginner-to-advanced"],
  "stages": [
    {
      "id": "stage-1",
      "title": "Stage title",
      "level": "Beginner" | "Intermediate" | "Advanced",
      "duration": "e.g., Weeks 1-3",
      "skillsCovered": ["skill1"],
      "revisionOnly": false,
      "objectives": ["concrete objective 1", "concrete objective 2"]
    }
  ],
  "resources": [
    {
      "title": "Exact resource name",
      "url": "https://verified-official-url",
      "provider": "e.g., freeCodeCamp / MDN / Official Docs / YouTube",
      "type": "free-website" | "youtube" | "official-docs" | "free-course" | "practice" | "coding-platform" | "interview-prep" | "paid-optional",
      "isFree": true,
      "summary": "Brief note on what the learner covers here"
    }
  ],
  "projectIdeas": [
    {
      "title": "Practical Project Title",
      "difficulty": "Beginner" | "Intermediate" | "Portfolio-Grade",
      "description": "What to build and why employers value it",
      "skillsApplied": ["skill1", "skill2"]
    }
  ],
  "interviewPrep": [
    {
      "topic": "Interview area",
      "tips": "Actionable preparation strategy",
      "resourceTitle": "Optional verified resource title",
      "resourceUrl": "https://verified-official-url"
    }
  ],
  "weeklySchedule": [
    {
      "weekRange": "Weeks 1-2",
      "focusTopic": "Core fundamentals",
      "hoursPerWeek": "8-10 hrs",
      "deliverable": "Concrete milestone output"
    }
  ]
}`;

      let response: GenerateContentResponse;
      try {
        response = await ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Use Google Search to ${roadmapPrompt}`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (searchErr) {
        if (!isRetryableUpstreamError(searchErr)) {
          throw searchErr;
        }
        console.warn('Google Search grounding unavailable right now; using standard Gemini generation with live HTTP link verification.');
        response = await generateWithRetry(ai, {
          contents: roadmapPrompt,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
          },
        }, true);
      }

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const groundedSources = groundingChunks
        .map((chunk) => ({
          title: sanitizeText(chunk?.web?.title, 140) || 'Verified Web Source',
          url: chunk?.web?.uri || '',
        }))
        .filter((s) => isSafeHttpUrl(s.url));

      const rawJson = extractJsonBlock(response.text || '{}');
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(rawJson) as Record<string, unknown>;
      } catch {
        return res.status(422).json({
          error: 'Could not parse structured roadmap from AI response. Please try generating again.',
        });
      }

      const rawResources = Array.isArray(parsed.resources) ? parsed.resources : [];
      const candidateResources = rawResources
        .filter((item: Record<string, unknown>) => isSafeHttpUrl(item?.url))
        .slice(0, 20)
        .map((item: Record<string, unknown>) => ({
          title: sanitizeText(item.title, 140),
          url: String(item.url).trim(),
          provider: sanitizeText(item.provider, 80),
          type: sanitizeText(item.type, 40) || 'free-website',
          isFree: Boolean(item.isFree),
          summary: sanitizeText(item.summary, 300),
        }));

      // Verify all non-grounding URLs live via HTTP HEAD/GET so no broken/fabricated URLs are shown
      const resourceChecks = await Promise.all(
        candidateResources.map((r) => verifyUrlReachable(r.url)),
      );
      const safeResources = candidateResources.filter((_, idx) => resourceChecks[idx]);

      const rawStages = Array.isArray(parsed.stages) ? parsed.stages : [];
      const safeStages = rawStages.slice(0, 10).map((st: Record<string, unknown>, idx: number) => ({
        id: sanitizeText(st.id, 40).replace(/[^a-zA-Z0-9_-]/g, '-') || `stage-${idx + 1}`,
        title: sanitizeText(st.title, 140),
        level:
          st.level === 'Beginner' || st.level === 'Intermediate' || st.level === 'Advanced'
            ? st.level
            : 'Intermediate',
        duration: sanitizeText(st.duration, 60),
        skillsCovered: Array.isArray(st.skillsCovered) ? st.skillsCovered.slice(0, 10).map((x) => sanitizeText(x, 60)) : [],
        revisionOnly: Boolean(st.revisionOnly),
        objectives: Array.isArray(st.objectives) ? st.objectives.slice(0, 6).map((x) => sanitizeText(x, 240)) : [],
      }));

      const rawProjects = Array.isArray(parsed.projectIdeas) ? parsed.projectIdeas : [];
      const safeProjects = rawProjects.slice(0, 6).map((p: Record<string, unknown>) => ({
        title: sanitizeText(p.title, 140),
        difficulty:
          p.difficulty === 'Beginner' || p.difficulty === 'Intermediate' || p.difficulty === 'Portfolio-Grade'
            ? p.difficulty
            : 'Intermediate',
        description: sanitizeText(p.description, 400),
        skillsApplied: Array.isArray(p.skillsApplied) ? p.skillsApplied.slice(0, 8).map((x) => sanitizeText(x, 60)) : [],
      }));

      const rawInterview = Array.isArray(parsed.interviewPrep) ? parsed.interviewPrep : [];
      const interviewCandidates = rawInterview.slice(0, 6).map((iv: Record<string, unknown>) => ({
        topic: sanitizeText(iv.topic, 120),
        tips: sanitizeText(iv.tips, 400),
        resourceTitle: sanitizeText(iv.resourceTitle, 120) || undefined,
        resourceUrl: isSafeHttpUrl(iv.resourceUrl) ? String(iv.resourceUrl).trim() : undefined,
      }));
      const interviewUrlChecks = await Promise.all(
        interviewCandidates.map((iv) => (iv.resourceUrl ? verifyUrlReachable(iv.resourceUrl) : Promise.resolve(false))),
      );
      const safeInterview = interviewCandidates.map((iv, idx) => ({
        ...iv,
        resourceUrl: interviewUrlChecks[idx] ? iv.resourceUrl : undefined,
      }));

      const rawSchedule = Array.isArray(parsed.weeklySchedule) ? parsed.weeklySchedule : [];
      const safeSchedule = rawSchedule.slice(0, 12).map((w: Record<string, unknown>) => ({
        weekRange: sanitizeText(w.weekRange, 60),
        focusTopic: sanitizeText(w.focusTopic, 140),
        hoursPerWeek: sanitizeText(w.hoursPerWeek, 40),
        deliverable: sanitizeText(w.deliverable, 240),
      }));

      const payload = {
        roadmap: {
          id: `roadmap-${Date.now()}`,
          targetRole: sanitizeText(parsed.targetRole, 140) || targetRole,
          estimatedDuration: sanitizeText(parsed.estimatedDuration, 100) || '8-12 weeks',
          skippedSkills: Array.isArray(parsed.skippedSkills)
            ? parsed.skippedSkills.slice(0, 20).map((x) => sanitizeText(x, 80))
            : [],
          revisionSkills: Array.isArray(parsed.revisionSkills)
            ? parsed.revisionSkills.slice(0, 20).map((x) => sanitizeText(x, 80))
            : [],
          skillsToLearn: Array.isArray(parsed.skillsToLearn)
            ? parsed.skillsToLearn.slice(0, 20).map((x) => sanitizeText(x, 80))
            : [],
          stages: safeStages,
          resources: safeResources,
          projectIdeas: safeProjects,
          interviewPrep: safeInterview,
          weeklySchedule: safeSchedule,
          groundedSources: groundedSources.slice(0, 12),
          completedMilestones: [],
        },
      };
      setCached(cacheKey, payload);
      res.json(payload);
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // MODULE 7: AI Career Assistant Chatbot
  app.post('/api/ai/chat', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it to your .env file locally (or Settings > Secrets) and restart the server.',
      });
    }

    const message = sanitizeText(req.body?.message, 2000);
    if (!message) {
      return res.status(400).json({ error: 'Please enter a message.' });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-10) : [];
    const savedJobs = Array.isArray(req.body?.savedJobs)
      ? req.body.savedJobs.slice(0, 10).map((j: Record<string, unknown>) => sanitizeText(j?.jobTitle, 100))
      : [];

    const context = formatProfileContext(profile);
    const historyText = history
      .map((h: Record<string, unknown>) => `${h.role === 'assistant' ? 'Advisor' : 'User'}: ${sanitizeText(h.content, 800)}`)
      .join('\n');

    try {
      const systemInstruction = `You are CareerPilot AI, a concise, practical, encouraging career guidance advisor.
Always ground your recommendations in the user's saved profile below. Be honest about skill gaps, never guarantee jobs or invent live openings, and recommend actionable next steps.

User Profile Context:
${context}
Saved Roles of Interest: ${savedJobs.join(', ') || 'None yet'}`;
      const promptContents = `${historyText ? `Recent conversation:\n${historyText}\n\n` : ''}User question: ${message}`;

      let response: GenerateContentResponse;
      try {
        response = await ai.models.generateContent({
          model: MODEL_TEXT,
          contents: promptContents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction,
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (searchErr) {
        if (!isRetryableUpstreamError(searchErr)) {
          throw searchErr;
        }
        console.warn('Google Search grounding unavailable for chat right now; falling back to standard Gemini generation.');
        response = await generateWithRetry(ai, {
          contents: promptContents,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            systemInstruction,
          },
        }, true);
      }

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = groundingChunks
        .map((chunk) => ({
          title: sanitizeText(chunk?.web?.title, 120) || 'Reference',
          url: chunk?.web?.uri || '',
        }))
        .filter((s) => isSafeHttpUrl(s.url))
        .slice(0, 6);

      res.json({
        reply: response.text || 'I could not generate a response. Please try asking again.',
        sources,
      });
    } catch (err) {
      handleGeminiError(res, err);
    }
  });

  // Ensure unknown API routes and body-parser errors always return JSON instead of HTML
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use((err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (req.path.startsWith('/api/')) {
      const msg = err instanceof Error ? err.message : 'Invalid request payload.';
      return res.status(400).json({ error: msg });
    }
    return next(err);
  });

  // Vite dev middleware or static production serving
  const distPath = path.resolve(__dirname, 'dist');
  const hasProdBuild = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!hasProdBuild) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(PORT, () => {
    console.log(`CareerPilot AI server running at http://localhost:${PORT}`);
    if (!resolveApiKey()) {
      console.warn(
        '[CareerPilot AI] GEMINI_API_KEY is not set. Create a ".env" file in the project root with GEMINI_API_KEY="YOUR_KEY" and restart the server.',
      );
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Port ${PORT} is already in use. Stop the other process or set PORT=3001 in your .env file.`,
      );
    } else {
      console.error('Server listen error:', err);
    }
    process.exit(1);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
