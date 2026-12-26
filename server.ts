
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analyzeJobWithProviders } from './server/multiProviderJobAnalysis.js';
import { generateClassroomWithProviders } from './server/multiProviderClassroom.js';
import {
  GoogleGenAI,
  ThinkingLevel,
  Type,
  type GenerateContentParameters,
  type GenerateContentResponse,
} from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
for (const envPath of [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(__dirname, '.env.local'),
  path.resolve(__dirname, '.env'),
]) {
  dotenv.config({ path: envPath, override: false });
}

const parsedPort = Number(process.env.PORT);
const PORT = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 3000;

const MODEL_TEXT = process.env.GEMINI_MODEL?.trim() || 'gemini-4-hydrogen';
const MODEL_FALLBACK =
  process.env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash-lite';
const MODEL_PUBLIC_FALLBACK = 'gemini-3.8-flash';

// API key resolution
function resolveApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.VITE_GEMINI_API_KEY,
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();

    if (
      trimmed &&
      trimmed !== 'MY_GEMINI_API_KEY' &&
      trimmed !== 'your_actual_gemini_api_key_here'
    ) {
      return trimmed;
    }
  }

  return null;
}

// Reuse one Gemini client instead of creating one for every request.
let cachedClient: GoogleGenAI | null = null;
let cachedClientKey: string | null = null;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = resolveApiKey();

  if (!apiKey) {
    return null;
  }

  if (cachedClient && cachedClientKey === apiKey) {
    return cachedClient;
  }

  cachedClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'CareerPilot-AI',
      },
    },
  });

  cachedClientKey = apiKey;
  return cachedClient;
}

// Input sanitization
function sanitizeText(val: unknown, maxLen = 1000): string {
  if (typeof val !== 'string') return '';

  return val
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .trim()
    .slice(0, maxLen);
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

// URL verification with a short timeout
async function verifyUrlReachable(url: string): Promise<boolean> {
  if (!isSafeHttpUrl(url)) return false;

  try {
    let res = await fetch(url, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(2000),
    });

    if (res.status === 405 || res.status === 501) {
      res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(2000),
      });
    }

    return (
      (res.status >= 200 && res.status < 400) ||
      res.status === 403
    );
  } catch {
    return false;
  }
}

// Profile structure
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
  skills?: {
    name: string;
    category: string;
    proficiency: string;
  }[];
}

// Format profile context
function formatProfileContext(profile: ProfileInput): string {
  const skills = Array.isArray(profile.skills)
    ? profile.skills
        .slice(0, 80)
        .map(
          (s) =>
            `${sanitizeText(s.name, 80)} (${sanitizeText(
              s.proficiency,
              20,
            )}, ${sanitizeText(s.category, 40)})`,
        )
        .join(', ')
    : 'None listed';

  const interests = Array.isArray(profile.interests)
    ? profile.interests
        .slice(0, 20)
        .map((i) => sanitizeText(i, 60))
        .join(', ')
    : 'Not specified';

  return [
    `Location: ${[
      sanitizeText(profile.city, 60),
      sanitizeText(profile.state, 60),
      sanitizeText(profile.country, 60),
    ]
      .filter(Boolean)
      .join(', ') || 'Not specified'}`,
    `Highest Qualification: ${
      sanitizeText(profile.highestQualification, 100) || 'Not specified'
    }`,
    `Degree & Specialization: ${sanitizeText(
      profile.degree,
      100,
    )} ${sanitizeText(profile.specialization, 100)}`.trim(),
    `Graduation Year: ${
      sanitizeText(profile.graduationYear, 10) || 'Not specified'
    }`,
    `Employment Status: ${
      sanitizeText(profile.employmentStatus, 60) || 'Not specified'
    }`,
    `Work Experience: ${
      typeof profile.workExperienceYears === 'number'
        ? profile.workExperienceYears
        : 0
    } years`,
    `Experience Summary: ${
      sanitizeText(profile.experienceSummary, 600) || 'None'
    }`,
    `Areas of Interest: ${interests}`,
    `Career Preferences: ${
      sanitizeText(profile.careerPreferences, 400) || 'None'
    }`,
    `Current Skills: ${skills || 'None listed'}`,
  ].join('\n');
}

// Response cache
const responseCache = new Map<
  string,
  { expiresAt: number; payload: unknown }
>();

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_SIZE = 60;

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
  if (responseCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = responseCache.keys().next().value;

    if (oldestKey) {
      responseCache.delete(oldestKey);
    }
  }

  responseCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    payload,
  });
}

// Error classification
function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function isModelNotFoundError(err: unknown): boolean {
  const msg = getErrorMessage(err).toLowerCase();

  return (
    msg.includes('404') ||
    msg.includes('not_found') ||
    msg.includes('not found')
  );
}

function isRateLimitError(err: unknown): boolean {
  const msg = getErrorMessage(err);

  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED')
  );
}

function isRetryableUpstreamError(err: unknown): boolean {
  const msg = getErrorMessage(err);

  return (
    isRateLimitError(err) ||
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

// Faster fallback handling: no unnecessary fixed delays or repeated attempts.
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
  } catch (primaryError) {
    if (!allowLiteFallback || !isRetryableUpstreamError(primaryError)) {
      throw primaryError;
    }

    // Rate-limit errors should be reported immediately.
    if (isRateLimitError(primaryError)) {
      throw primaryError;
    }

    console.warn('Primary Gemini model failed. Trying fallback model.');

    const fallbackConfig = params.config
      ? { ...params.config }
      : undefined;

    if (fallbackConfig && 'thinkingConfig' in fallbackConfig) {
      delete (fallbackConfig as Record<string, unknown>).thinkingConfig;
    }

    try {
      return await ai.models.generateContent({
        ...params,
        model: MODEL_FALLBACK,
        config: fallbackConfig,
      });
    } catch (fallbackError) {
      if (
        !isModelNotFoundError(fallbackError) &&
        !isRetryableUpstreamError(fallbackError)
      ) {
        throw fallbackError;
      }

      if (isRateLimitError(fallbackError)) {
        throw fallbackError;
      }

      console.warn('Fallback model failed. Trying final fallback.');

      return await ai.models.generateContent({
        ...params,
        model: MODEL_PUBLIC_FALLBACK,
        config: fallbackConfig,
      });
    }
  }
}

// Centralized Gemini error handling
function handleGeminiError(
  res: express.Response,
  err: unknown,
) {
  const msg = getErrorMessage(err);

  if (isRateLimitError(err)) {
    console.warn('Gemini API rate limit or quota reached.');

    return res.status(429).json({
      error:
        'AI request limit reached right now. Please wait 15–30 seconds and try again.',
    });
  }

  if (
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('400')
  ) {
    console.warn('Gemini API key or permission error.');

    return res.status(403).json({
      error:
        'Gemini API key is missing, invalid, or does not have permission. Check your server environment variables.',
    });
  }

  if (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand')
  ) {
    console.warn('Gemini API temporary availability issue.');

    return res.status(503).json({
      error:
        'The AI model is temporarily busy. Please try again in a few seconds.',
    });
  }

  if (isModelNotFoundError(err)) {
    console.error('Gemini model not found:', msg);

    return res.status(503).json({
      error:
        'The configured Gemini model is unavailable. Check GEMINI_MODEL and GEMINI_FALLBACK_MODEL.',
    });
  }

  console.error('Gemini API error:', msg);

  return res.status(500).json({
    error:
      'Unable to complete AI analysis right now. Please try again in a moment.',
  });
}

// Extract JSON from AI output
function extractJsonBlock(rawText: string): string {
  const trimmed = rawText.trim();

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);

  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }

  return trimmed;
}

// Safely process URL checks without allowing excessive concurrent requests.
async function verifyUrls(
  urls: string[],
): Promise<boolean[]> {
  return Promise.all(
    urls.map((url) => verifyUrlReachable(url)),
  );
}

async function createServer() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  // Health check
  app.get('/api/health', (_req, res) => {
    const providersConfigured = [
      (resolveApiKey() ? 'Gemini' : null),
      (process.env.OPENAI_API_KEY ? 'OpenAI' : null),
      (process.env.ANTHROPIC_API_KEY ? 'Claude' : null),
      (process.env.GROQ_API_KEY ? 'Groq' : null),
    ].filter((provider): provider is string => Boolean(provider));

    res.json({
      status: 'ok',
      aiConfigured: providersConfigured.length > 0,
      providersConfigured,
    });
  });

  // MODULE 3: AI Job Eligibility Analysis
  app.post('/api/ai/eligibility', async (req, res) => {
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(500).json({
        error:
          'GEMINI_API_KEY is not configured. Add it to your server environment variables.',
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
        contents: `Analyze this user's profile and recommend 6 realistic, distinct career roles across relevant industries.

Match qualifications, location, experience, interests and skills.

Do not invent live job vacancies or salary numbers, and never guarantee employment.

User Profile:
${context}`,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          systemInstruction:
            'You are a senior career intelligence analyst. Return factual career role guidance tailored to the candidate profile. Do not fabricate live vacancies, companies hiring, or salary guarantees.',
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
                    responsibilities: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    requiredQualifications: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    requiredTechnicalSkills: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    requiredSoftSkills: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    experienceRequirement: { type: Type.STRING },
                    eligibilityExplanation: { type: Type.STRING },
                    recommendedNextSteps: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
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
        parsed = JSON.parse(
          extractJsonBlock(response.text || '{"roles":[]}'),
        ) as { roles?: Record<string, unknown>[] };
      } catch {
        return res.status(422).json({
          error:
            'Could not parse job recommendations. Please try again.',
        });
      }

      const sanitizedRoles = (parsed.roles || [])
        .slice(0, 8)
        .map((r, i) => ({
          id:
            sanitizeText(r.id, 60).replace(
              /[^a-zA-Z0-9_-]/g,
              '-',
            ) || `ai-role-${i + 1}`,
          jobTitle:
            sanitizeText(r.jobTitle, 140) ||
            `Recommended Role ${i + 1}`,
          industry:
            sanitizeText(r.industry, 80) ||
            'General Industry',
          description:
            sanitizeText(r.description, 1500) ||
            'Career role guidance generated from your profile.',
          responsibilities: Array.isArray(r.responsibilities)
            ? r.responsibilities
                .slice(0, 6)
                .map((x) => sanitizeText(x, 220))
            : [],
          requiredQualifications: Array.isArray(
            r.requiredQualifications,
          )
            ? r.requiredQualifications
                .slice(0, 6)
                .map((x) => sanitizeText(x, 220))
            : [],
          requiredTechnicalSkills: Array.isArray(
            r.requiredTechnicalSkills,
          )
            ? r.requiredTechnicalSkills
                .slice(0, 12)
                .map((x) => sanitizeText(x, 80))
            : [],
          requiredSoftSkills: Array.isArray(r.requiredSoftSkills)
            ? r.requiredSoftSkills
                .slice(0, 8)
                .map((x) => sanitizeText(x, 80))
            : [],
          experienceRequirement: sanitizeText(
            r.experienceRequirement,
            200,
          ),
          eligibilityExplanation: sanitizeText(
            r.eligibilityExplanation,
            1000,
          ),
          recommendedNextSteps: Array.isArray(
            r.recommendedNextSteps,
          )
            ? r.recommendedNextSteps
                .slice(0, 6)
                .map((x) => sanitizeText(x, 260))
            : [],
          sourceType: 'ai-guidance' as const,
        }));

      const payload = { roles: sanitizedRoles };

      setCached(cacheKey, payload);

      return res.json(payload);
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // MODULE 4: Job Search and Role Gap Analysis
  app.post('/api/ai/job-search', async (req, res) => {
    const queryTitle = sanitizeText(req.body?.queryTitle, 120);

    if (!queryTitle || queryTitle.length < 2) {
      return res.status(400).json({ error: 'Please enter a valid job title.' });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const context = formatProfileContext(profile);
    const cacheKey = `search:v2:${queryTitle.toLowerCase()}:${context}`;
    const cached = getCached<{ role: unknown }>(cacheKey);
    if (cached) return res.json(cached);

    try {
      const analysis = await analyzeJobWithProviders(queryTitle, context);
      const r = analysis.role;

      const payload = {
        role: {
          id: `search-${Date.now()}`,
          jobTitle: sanitizeText(r.jobTitle, 140) || queryTitle,
          industry: sanitizeText(r.industry, 80) || 'General Industry',
          description: sanitizeText(r.description, 1500) || `Role overview for ${queryTitle}.`,
          responsibilities: Array.isArray(r.responsibilities)
            ? r.responsibilities.slice(0, 8).map((x) => sanitizeText(x, 240)) : [],
          requiredQualifications: Array.isArray(r.requiredQualifications)
            ? r.requiredQualifications.slice(0, 8).map((x) => sanitizeText(x, 240)) : [],
          requiredTechnicalSkills: Array.isArray(r.requiredTechnicalSkills)
            ? r.requiredTechnicalSkills.slice(0, 14).map((x) => sanitizeText(x, 80)) : [],
          requiredSoftSkills: Array.isArray(r.requiredSoftSkills)
            ? r.requiredSoftSkills.slice(0, 8).map((x) => sanitizeText(x, 80)) : [],
          experienceRequirement: sanitizeText(r.experienceRequirement, 220) || 'Varies by employer; entry-level roles may be available.',
          eligibilityExplanation: sanitizeText(r.eligibilityExplanation, 1200),
          recommendedNextSteps: Array.isArray(r.recommendedNextSteps)
            ? r.recommendedNextSteps.slice(0, 8).map((x) => sanitizeText(x, 260)) : [],
          priorityLearningPlan: Array.isArray(r.priorityLearningPlan)
            ? r.priorityLearningPlan.slice(0, 8).map((item) => {
                const entry = item as Record<string, unknown>;
                return {
                  skill: sanitizeText(entry?.skill, 80),
                  priority: entry?.priority === 'High' || entry?.priority === 'Medium' || entry?.priority === 'Foundation'
                    ? entry.priority : 'High',
                  whyItMatters: sanitizeText(entry?.whyItMatters, 400),
                };
              }) : [],
          preparationPlan: Array.isArray(r.preparationPlan)
            ? r.preparationPlan.slice(0, 8).map((x) => sanitizeText(x, 300)) : [],
          sourceType: 'ai-guidance',
        },
        providersUsed: analysis.providersUsed,
        providersFailed: analysis.providersFailed,
        consensus: analysis.consensus,
      };

      setCached(cacheKey, payload);
      return res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to complete AI job analysis.';
      console.error('Multi-provider job analysis failed:', message);
      return res.status(503).json({ error: message });
    }
  });

  // MODULE 5: AI Classroom lesson generation
  app.post('/api/ai/classroom/lesson', async (req, res) => {
    const role = sanitizeText(req.body?.role, 120);
    const topic = sanitizeText(req.body?.topic, 160);
    const level = ['Beginner', 'Intermediate', 'Advanced'].includes(req.body?.level)
      ? req.body.level
      : 'Beginner';

    if (role.length < 2 || topic.length < 2) {
      return res.status(400).json({ error: 'Please provide a career role and lesson topic.' });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const context = formatProfileContext(profile);
    const cacheKey = `classroom:v2:${role.toLowerCase()}:${topic.toLowerCase()}:${level}`;
    const cached = getCached<{ lesson: unknown }>(cacheKey);
    if (cached) return res.json(cached);

    try {
      const prompt = `Create a highly detailed, accurate teaching lesson for a learner preparing for the career role: ${role}.
Topic: ${topic}
Level: ${level}
Learner context:
${context}

TEACHING REQUIREMENTS:
- Teach step by step, from the foundations to practical use. Do not give shallow summaries or vague statements.
- Explain every important term in simple language, why it matters, how it works, and when it is used.
- Use practical, realistic examples throughout. For programming, include actual code examples in the relevant language for the topic (for example JavaScript, Python, SQL, HTML/CSS, or another suitable language).
- For every code example, explain the code line by line, describe important syntax, show the expected output, and explain common mistakes where useful. Code must be valid and runnable in the stated language; never invent output.
- Include at least 2 coding practice questions when the topic is programming or code-related. Questions should require the learner to write, trace, debug, or improve code. Include a small starter snippet when useful, a clear task, a worked solution, and an explanation. For non-coding topics, use practical scenario questions instead.
- Match the complexity to the selected learning level. Do not overwhelm beginners with unexplained advanced syntax.
- Keep each slide focused on one teachable concept. Make explanations detailed enough to genuinely teach, not just repeat the key point.
- Use reliable established knowledge. Do not invent citations or URLs. This lesson is generated from the configured AI provider; do not claim live web research was performed.

Return ONLY one valid JSON object with this structure:
{
 "title":"Lesson title",
 "summary":"Short overview",
 "objectives":["objective 1","objective 2","objective 3"],
 "slides":[
  {"title":"Slide heading","keyPoint":"One-sentence takeaway","explanation":"Detailed step-by-step explanation, typically 2-4 substantial paragraphs, with practical examples and common mistakes where useful.","codeExample":"Optional complete code snippet; use an empty string when not relevant.","codeLanguage":"Optional language name, such as JavaScript or Python.","codeExplanation":"Explain the code line by line and include expected output; empty when not relevant."}
 ],
 "codingQuestions":[
  {"question":"A practical coding task or debugging question.","starterCode":"Optional starter code.","solutionCode":"A complete correct solution.","explanation":"Explain the solution step by step and state expected output where relevant."}
 ],
 "quiz":[
  {"question":"Concept-check question","options":["A","B","C","D"],"answerIndex":0,"explanation":"Why the correct answer is right."}
 ]
}
Create 5 to 7 slides and exactly 4 multiple-choice quiz questions. For coding-related topics, create 2 or 3 codingQuestions. For non-coding topics, return an empty codingQuestions array. Each quiz question must have exactly 4 options and a valid answerIndex from 0 to 3. Ensure factual accuracy; do not claim uncertain information is verified.`; 

      const response = await generateClassroomWithProviders(prompt);

      const raw = JSON.parse(extractJsonBlock(response.text || '{}')) as Record<string, unknown>;
      const slides = Array.isArray(raw.slides) ? raw.slides.slice(0, 7).map((slide, index) => {
        const item = (slide || {}) as Record<string, unknown>;
        return {
          title: sanitizeText(item.title, 140) || `Lesson part ${index + 1}`,
          keyPoint: sanitizeText(item.keyPoint, 300),
          explanation: sanitizeText(item.explanation, 5000),
          codeExample: sanitizeText(item.codeExample, 3000),
          codeLanguage: sanitizeText(item.codeLanguage, 40),
          codeExplanation: sanitizeText(item.codeExplanation, 1800),
        };
      }) : [];
      const quiz = Array.isArray(raw.quiz) ? raw.quiz.slice(0, 4).map((question) => {
        const item = (question || {}) as Record<string, unknown>;
        const options = Array.isArray(item.options) ? item.options.slice(0, 4).map((option) => sanitizeText(option, 300)) : [];
        const answerIndex = Number(item.answerIndex);
        return {
          question: sanitizeText(item.question, 400),
          options,
          answerIndex: Number.isInteger(answerIndex) && answerIndex >= 0 && answerIndex < options.length ? answerIndex : 0,
          explanation: sanitizeText(item.explanation, 700),
        };
      }).filter(q => q.question && q.options.length === 4) : [];

      if (slides.length < 3 || quiz.length < 3) {
        return res.status(422).json({ error: 'The AI could not create a complete lesson. Please try again.' });
      }

      const codingQuestions = Array.isArray(raw.codingQuestions) ? raw.codingQuestions.slice(0, 3).map((question) => {
        const item = (question || {}) as Record<string, unknown>;
        return {
          question: sanitizeText(item.question, 900),
          starterCode: sanitizeText(item.starterCode, 2500),
          solutionCode: sanitizeText(item.solutionCode, 3500),
          explanation: sanitizeText(item.explanation, 1800),
        };
      }).filter(q => q.question && q.solutionCode) : [];

      const sources: { title: string; url: string }[] = [];

      const payload = {
        generatedBy: response.provider,
        lesson: {
          title: sanitizeText(raw.title, 160) || topic,
          summary: sanitizeText(raw.summary, 900),
          objectives: Array.isArray(raw.objectives) ? raw.objectives.slice(0, 5).map(x => sanitizeText(x, 240)).filter(Boolean) : [],
          slides,
          codingQuestions,
          quiz,
          sources,
        },
      };
      setCached(cacheKey, payload);
      return res.json(payload);
    } catch (err) {
      const message = getErrorMessage(err);
      console.error('Classroom lesson generation failed:', message);

      if (isRateLimitError(err)) {
        return res.status(429).json({
          error: 'All configured Classroom AI providers are currently over quota or rate-limited. If Gemini has reached its daily request limit (RPD), wait for its quota reset or configure another provider key (OpenAI, Anthropic, or Groq) in your server .env file.',
        });
      }

      return handleGeminiError(res, err);
    }
  });

  // MODULE 6: Personalized Learning Roadmap
  app.post('/api/ai/roadmap', async (req, res) => {
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured.',
      });
    }

    const targetRole = sanitizeText(req.body?.targetRole, 120);

    if (!targetRole || targetRole.length < 2) {
      return res.status(400).json({
        error: 'Please specify a target job role.',
      });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;
    const context = formatProfileContext(profile);

    const cacheKey =
      `roadmap:${targetRole.toLowerCase()}:${context}`;

    const cached = getCached<{ roadmap: unknown }>(cacheKey);

    if (cached) {
      return res.json(cached);
    }

    try {
      const roadmapPrompt = `Create a personalized learning roadmap for becoming a "${targetRole}".

Candidate Profile and Existing Skills:
${context}

Rules:
1. Skip skills already at Intermediate or Advanced level.
2. Put Beginner skills into revisionSkills or refresher stages.
3. Include real, canonical learning resources. Do not invent URLs.
4. Distinguish free and paid optional resources accurately.
5. Return one valid JSON object matching this structure:

{
  "targetRole": "${targetRole}",
  "estimatedDuration": "10-14 weeks",
  "skippedSkills": [],
  "revisionSkills": [],
  "skillsToLearn": [],
  "stages": [
    {
      "id": "stage-1",
      "title": "Stage title",
      "level": "Beginner",
      "duration": "Weeks 1-3",
      "skillsCovered": [],
      "revisionOnly": false,
      "objectives": []
    }
  ],
  "resources": [
    {
      "title": "Resource name",
      "url": "https://official-url",
      "provider": "Provider",
      "type": "free-website",
      "isFree": true,
      "summary": "Resource summary"
    }
  ],
  "projectIdeas": [
    {
      "title": "Project title",
      "difficulty": "Beginner",
      "description": "Project description",
      "skillsApplied": []
    }
  ],
  "interviewPrep": [
    {
      "topic": "Interview topic",
      "tips": "Preparation tips",
      "resourceTitle": "",
      "resourceUrl": ""
    }
  ],
  "weeklySchedule": [
    {
      "weekRange": "Weeks 1-2",
      "focusTopic": "Fundamentals",
      "hoursPerWeek": "8-10 hours",
      "deliverable": "Milestone"
    }
  ]
}`;

      let response: GenerateContentResponse;

      // Search grounding is retained for current learning resources.
      try {
        response = await ai.models.generateContent({
          model: MODEL_TEXT,
          contents: `Use Google Search to create this roadmap:\n${roadmapPrompt}`,
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (searchErr) {
        if (!isRetryableUpstreamError(searchErr)) {
          throw searchErr;
        }

        console.warn(
          'Roadmap search grounding unavailable. Using standard generation.',
        );

        response = await generateWithRetry(
          ai,
          {
            contents: roadmapPrompt,
            config: {
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
              responseMimeType: 'application/json',
            },
          },
          true,
        );
      }

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata
          ?.groundingChunks || [];

      const groundedSources = groundingChunks
        .map((chunk) => ({
          title:
            sanitizeText(chunk?.web?.title, 140) ||
            'Verified Web Source',
          url: chunk?.web?.uri || '',
        }))
        .filter((s) => isSafeHttpUrl(s.url));

      let parsed: Record<string, unknown>;

      try {
        parsed = JSON.parse(
          extractJsonBlock(response.text || '{}'),
        ) as Record<string, unknown>;
      } catch {
        return res.status(422).json({
          error:
            'Could not parse the learning roadmap. Please try generating again.',
        });
      }

      // Resources
      const rawResources = Array.isArray(parsed.resources)
        ? parsed.resources
        : [];

      const candidateResources = rawResources
        .filter((item) =>
          isSafeHttpUrl(
            (item as Record<string, unknown>)?.url,
          ),
        )
        .slice(0, 20)
        .map((item) => {
          const resource = item as Record<string, unknown>;

          return {
            title: sanitizeText(resource.title, 140),
            url: String(resource.url).trim(),
            provider: sanitizeText(resource.provider, 80),
            type:
              sanitizeText(resource.type, 40) ||
              'free-website',
            isFree: Boolean(resource.isFree),
            summary: sanitizeText(resource.summary, 300),
          };
        });

      // Check URLs concurrently with short individual timeouts.
      const resourceChecks = await verifyUrls(
        candidateResources.map((r) => r.url),
      );

      const safeResources = candidateResources.filter(
        (_, idx) => resourceChecks[idx],
      );

      // Stages
      const rawStages = Array.isArray(parsed.stages)
        ? parsed.stages
        : [];

      const safeStages = rawStages
        .slice(0, 10)
        .map((item, idx) => {
          const st = item as Record<string, unknown>;

          return {
            id:
              sanitizeText(st.id, 40).replace(
                /[^a-zA-Z0-9_-]/g,
                '-',
              ) || `stage-${idx + 1}`,
            title: sanitizeText(st.title, 140),
            level:
              st.level === 'Beginner' ||
              st.level === 'Intermediate' ||
              st.level === 'Advanced'
                ? st.level
                : 'Intermediate',
            duration: sanitizeText(st.duration, 60),
            skillsCovered: Array.isArray(st.skillsCovered)
              ? st.skillsCovered
                  .slice(0, 10)
                  .map((x) => sanitizeText(x, 60))
              : [],
            revisionOnly: Boolean(st.revisionOnly),
            objectives: Array.isArray(st.objectives)
              ? st.objectives
                  .slice(0, 6)
                  .map((x) => sanitizeText(x, 240))
              : [],
          };
        });

      // Projects
      const rawProjects = Array.isArray(parsed.projectIdeas)
        ? parsed.projectIdeas
        : [];

      const safeProjects = rawProjects
        .slice(0, 6)
        .map((item) => {
          const p = item as Record<string, unknown>;

          return {
            title: sanitizeText(p.title, 140),
            difficulty:
              p.difficulty === 'Beginner' ||
              p.difficulty === 'Intermediate' ||
              p.difficulty === 'Portfolio-Grade'
                ? p.difficulty
                : 'Intermediate',
            description: sanitizeText(p.description, 400),
            skillsApplied: Array.isArray(p.skillsApplied)
              ? p.skillsApplied
                  .slice(0, 8)
                  .map((x) => sanitizeText(x, 60))
              : [],
          };
        });

      // Interview preparation
      const rawInterview = Array.isArray(parsed.interviewPrep)
        ? parsed.interviewPrep
        : [];

      const interviewCandidates = rawInterview
        .slice(0, 6)
        .map((item) => {
          const iv = item as Record<string, unknown>;

          return {
            topic: sanitizeText(iv.topic, 120),
            tips: sanitizeText(iv.tips, 400),
            resourceTitle:
              sanitizeText(iv.resourceTitle, 120) ||
              undefined,
            resourceUrl: isSafeHttpUrl(iv.resourceUrl)
              ? String(iv.resourceUrl).trim()
              : undefined,
          };
        });

      const interviewUrlChecks = await verifyUrls(
        interviewCandidates
          .filter((iv) => Boolean(iv.resourceUrl))
          .map((iv) => iv.resourceUrl as string),
      );

      let checkIndex = 0;

      const safeInterview = interviewCandidates.map((iv) => {
        if (!iv.resourceUrl) {
          return iv;
        }

        const isReachable = interviewUrlChecks[checkIndex++];
        
        return {
          ...iv,
          resourceUrl: isReachable ? iv.resourceUrl : undefined,
        };
      });

      // Weekly schedule
      const rawSchedule = Array.isArray(parsed.weeklySchedule)
        ? parsed.weeklySchedule
        : [];

      const safeSchedule = rawSchedule
        .slice(0, 12)
        .map((item) => {
          const w = item as Record<string, unknown>;

          return {
            weekRange: sanitizeText(w.weekRange, 60),
            focusTopic: sanitizeText(w.focusTopic, 140),
            hoursPerWeek: sanitizeText(w.hoursPerWeek, 40),
            deliverable: sanitizeText(w.deliverable, 240),
          };
        });

      const payload = {
        roadmap: {
          id: `roadmap-${Date.now()}`,
          targetRole:
            sanitizeText(parsed.targetRole, 140) ||
            targetRole,
          estimatedDuration:
            sanitizeText(parsed.estimatedDuration, 100) ||
            '8-12 weeks',
          skippedSkills: Array.isArray(parsed.skippedSkills)
            ? parsed.skippedSkills
                .slice(0, 20)
                .map((x) => sanitizeText(x, 80))
            : [],
          revisionSkills: Array.isArray(parsed.revisionSkills)
            ? parsed.revisionSkills
                .slice(0, 20)
                .map((x) => sanitizeText(x, 80))
            : [],
          skillsToLearn: Array.isArray(parsed.skillsToLearn)
            ? parsed.skillsToLearn
                .slice(0, 20)
                .map((x) => sanitizeText(x, 80))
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

      return res.json(payload);
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // MODULE 7: AI Career Assistant Chatbot
  app.post('/api/ai/chat', async (req, res) => {
    const ai = getGeminiClient();

    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured.',
      });
    }

    const message = sanitizeText(req.body?.message, 2000);

    if (!message) {
      return res.status(400).json({
        error: 'Please enter a message.',
      });
    }

    const profile = (req.body?.profile || {}) as ProfileInput;

    const history = Array.isArray(req.body?.history)
      ? req.body.history.slice(-10)
      : [];

    const savedJobs = Array.isArray(req.body?.savedJobs)
      ? req.body.savedJobs
          .slice(0, 10)
          .map((j: Record<string, unknown>) =>
            sanitizeText(j?.jobTitle, 100),
          )
      : [];

    const context = formatProfileContext(profile);

    const historyText = history
      .map((item: Record<string, unknown>) => {
        const role =
          item.role === 'assistant' ? 'Advisor' : 'User';

        return `${role}: ${sanitizeText(item.content, 800)}`;
      })
      .join('\n');

    try {
      const systemInstruction = `You are CareerPilot AI, a concise, practical and encouraging career guidance advisor.

Always ground your recommendations in the user's saved profile.

Be honest about skill gaps. Never guarantee jobs or invent live openings.

User Profile Context:
${context}

Saved Roles of Interest:
${savedJobs.join(', ') || 'None yet'}`;

      const promptContents = `${
        historyText
          ? `Recent conversation:\n${historyText}\n\n`
          : ''
      }User question: ${message}`;

      let response: GenerateContentResponse;

      // Try grounded responses first.
      try {
        response = await ai.models.generateContent({
          model: MODEL_TEXT,
          contents: promptContents,
          config: {
            thinkingConfig: {
              thinkingLevel: ThinkingLevel.LOW,
            },
            systemInstruction,
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (searchErr) {
        if (!isRetryableUpstreamError(searchErr)) {
          throw searchErr;
        }

        console.warn(
          'Chat search grounding unavailable. Using standard Gemini response.',
        );

        response = await generateWithRetry(
          ai,
          {
            contents: promptContents,
            config: {
              thinkingConfig: {
                thinkingLevel: ThinkingLevel.LOW,
              },
              systemInstruction,
            },
          },
          true,
        );
      }

      const groundingChunks =
        response.candidates?.[0]?.groundingMetadata
          ?.groundingChunks || [];

      const sources = groundingChunks
        .map((chunk) => ({
          title:
            sanitizeText(chunk?.web?.title, 120) ||
            'Reference',
          url: chunk?.web?.uri || '',
        }))
        .filter((s) => isSafeHttpUrl(s.url))
        .slice(0, 6);

      return res.json({
        reply:
          response.text ||
          'I could not generate a response. Please try again.',
        sources,
      });
    } catch (err) {
      return handleGeminiError(res, err);
    }
  });

  // Unknown API routes
  app.all('/api/*', (_req, res) => {
    return res.status(404).json({
      error: 'API endpoint not found.',
    });
  });

  // JSON error handling
  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (req.path.startsWith('/api/')) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Invalid request payload.';

        return res.status(400).json({
          error: msg,
        });
      }

      return next(err);
    },
  );

  // Vite development middleware or production static serving
  const distPath = path.resolve(__dirname, 'dist');

  const hasProdBuild =
    process.env.NODE_ENV === 'production' &&
    fs.existsSync(distPath);

  if (!hasProdBuild) {
    const { createServer: createViteServer } =
      await import('vite');

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));

    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Start server
  const server = app.listen(PORT, () => {
    console.log(
      `CareerPilot AI server running at http://localhost:${PORT}`,
    );

    if (!resolveApiKey()) {
      console.warn(
        '[CareerPilot AI] GEMINI_API_KEY is not configured. Add it to your server environment variables.',
      );
    }
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `Port ${PORT} is already in use. Stop the other process or change PORT.`,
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
