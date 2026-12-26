
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analyzeJobWithProviders } from './server/multiProviderJobAnalysis.js';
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

  // MODULE 4A: Evaluate answers against role-specific requirements
  app.post('/api/ai/verify-job', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    const jobTitle = sanitizeText(req.body?.jobTitle, 120);
    const rawQuestions = Array.isArray(req.body?.questions) ? req.body.questions : [];
    const rawAnswers = Array.isArray(req.body?.answers) ? req.body.answers : [];
    const questions = rawQuestions.slice(0, 6).map((item: unknown) => sanitizeText(item, 220)).filter(Boolean);
    const answers = rawAnswers.slice(0, 6).map((item: unknown) => sanitizeText(item, 300));

    if (jobTitle.length < 2 || questions.length === 0 || answers.length !== questions.length) {
      return res.status(400).json({ error: 'A job title and answers to its verification questions are required.' });
    }
    if (answers.some((answer: string) => !answer)) {
      return res.status(400).json({ error: 'Please answer every job-specific question, or enter Not applicable.' });
    }

    try {
      const response = await generateWithRetry(ai, {
        contents: `Assess these candidate answers for the role "${jobTitle}".
Questions and answers:
${questions.map((question: string, index: number) => `${index + 1}. ${question}\nAnswer: ${answers[index]}`).join('\n\n')}

Return a cautious preliminary assessment only. Do not invent statutory, employer, age, degree, licence or experience requirements. If the role or jurisdiction is unclear, or the answer does not establish a requirement, use "needs_review". Never infer that the candidate has experience. Distinguish missing information from a failed requirement. A "likely_not_meeting" result is allowed only when an answer clearly conflicts with a stated requirement. State that the exact vacancy notice and jurisdiction-specific rules must be checked by a human.`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: 'You are a cautious job eligibility screening assistant. Assess only evidence present in the supplied questions and answers. Never make a legally binding eligibility decision.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              status: { type: Type.STRING, enum: ['likely_meeting', 'likely_not_meeting', 'needs_review'] },
              summary: { type: Type.STRING },
              supportingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              concerns: { type: Type.ARRAY, items: { type: Type.STRING } },
              missingInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
              disclaimer: { type: Type.STRING },
            },
            required: ['status', 'summary', 'supportingPoints', 'concerns', 'missingInformation', 'disclaimer'],
          },
        },
      });

      const result = JSON.parse(extractJsonBlock(response.text || '{}')) as Record<string, unknown>;
      const allowedStatuses = ['likely_meeting', 'likely_not_meeting', 'needs_review'];
      const status = allowedStatuses.includes(String(result.status)) ? String(result.status) : 'needs_review';
      const toList = (value: unknown) => Array.isArray(value)
        ? value.slice(0, 6).map((item) => sanitizeText(item, 260)).filter(Boolean)
        : [];

      return res.json({
        assessment: {
          status,
          summary: sanitizeText(result.summary, 900),
          supportingPoints: toList(result.supportingPoints),
          concerns: toList(result.concerns),
          missingInformation: toList(result.missingInformation),
          disclaimer: sanitizeText(result.disclaimer, 500) || 'Preliminary AI guidance only. Verify the official vacancy notice before relying on this assessment.',
        },
      });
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
<<<<<<< HEAD
      const response = await generateWithRetry(ai, {
        contents: `Provide a thorough career role analysis for the target job title: "${queryTitle}".

Compare standard industry expectations against this user's profile:
${context}

Include:
- Core responsibilities
- Required qualifications
- Regional or government exam requirements where relevant
- Required technical and soft skills
- Personalized eligibility explanation
- Priority learning plan
- Concrete preparation steps\n- 3 to 6 concise candidate verification questions tailored to this role. Ask only for facts that could affect eligibility, such as qualification, specialization, graduation year, age, work experience, licence, certification, portfolio or exam status when genuinely relevant. Do not ask for name, email, city or unrelated personal data. Do not assume the candidate has experience. Phrase questions neutrally and allow answers such as 'No experience yet' or 'Not applicable'.`,
        config: {
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          systemInstruction:
            'You are a career diagnostics specialist. Provide accurate structured role guidance for any profession. Never fabricate live job postings or guaranteed salary claims.',
          responseMimeType: 'application/json',
          responseSchema: {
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
              verificationQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              eligibilityExplanation: { type: Type.STRING },
              recommendedNextSteps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              priorityLearningPlan: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    skill: { type: Type.STRING },
                    priority: { type: Type.STRING },
                    whyItMatters: { type: Type.STRING },
                  },
                  required: [
                    'skill',
                    'priority',
                    'whyItMatters',
                  ],
                },
              },
              preparationPlan: {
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
              'verificationQuestions',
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
        r = JSON.parse(
          extractJsonBlock(response.text || '{}'),
        ) as Record<string, unknown>;
      } catch {
        return res.status(422).json({
          error:
            'Could not parse structured job analysis. Please try again.',
        });
      }
=======
      const analysis = await analyzeJobWithProviders(queryTitle, context);
      const r = analysis.role;
>>>>>>> 602ddaf3183d1912ea9907b40bfdb0b099d6611d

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
<<<<<<< HEAD
            ? r.requiredSoftSkills
                .slice(0, 8)
                .map((x) => sanitizeText(x, 80))
            : [],
          experienceRequirement: sanitizeText(
            r.experienceRequirement,
            220,
          ),
          verificationQuestions: Array.isArray(r.verificationQuestions)
            ? r.verificationQuestions
                .slice(0, 6)
                .map((x) => sanitizeText(x, 220))
                .filter(Boolean)
            : [],
          eligibilityExplanation: sanitizeText(
            r.eligibilityExplanation,
            1200,
          ),
          recommendedNextSteps: Array.isArray(
            r.recommendedNextSteps,
          )
            ? r.recommendedNextSteps
                .slice(0, 8)
                .map((x) => sanitizeText(x, 260))
            : [],
          priorityLearningPlan: Array.isArray(
            r.priorityLearningPlan,
          )
            ? r.priorityLearningPlan
                .slice(0, 8)
                .map((item) => {
                  const entry = item as Record<string, unknown>;

                  return {
                    skill: sanitizeText(entry?.skill, 80),
                    priority:
                      entry?.priority === 'High' ||
                      entry?.priority === 'Medium' ||
                      entry?.priority === 'Foundation'
                        ? entry.priority
                        : 'High',
                    whyItMatters: sanitizeText(
                      entry?.whyItMatters,
                      400,
                    ),
                  };
                })
            : [],
=======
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
>>>>>>> 602ddaf3183d1912ea9907b40bfdb0b099d6611d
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
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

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
    const cacheKey = `classroom:v1:${role.toLowerCase()}:${topic.toLowerCase()}:${level}`;
    const cached = getCached<{ lesson: unknown }>(cacheKey);
    if (cached) return res.json(cached);

    try {
      const prompt = `Create a clear, accurate teaching lesson for a learner preparing for the career role: ${role}.
Topic: ${topic}
Level: ${level}
Learner context:
${context}

Use Google Search grounding to research the topic. Prefer official documentation, reputable educational institutions and established technical references. Do not invent sources or URLs. Explain concepts in original wording and match the learner's level.

Return ONLY one valid JSON object with this structure:
{
 "title":"Lesson title",
 "summary":"Short overview",
 "objectives":["objective 1","objective 2","objective 3"],
 "slides":[
  {"title":"Slide heading","keyPoint":"One-sentence takeaway","explanation":"Detailed but accessible explanation in 3-5 sentences, with an example where useful.","visualIdea":"A diagram or animation concept that could illustrate the idea."}
 ],
 "quiz":[
  {"question":"Concept-check question","options":["A","B","C","D"],"answerIndex":0,"explanation":"Why the correct answer is right."}
 ]
}
Create 5 to 7 slides and exactly 4 multiple-choice quiz questions. Each question must have exactly 4 options and a valid answerIndex from 0 to 3. Ensure factual accuracy; do not claim uncertain information is verified.`;

      const response = await ai.models.generateContent({
        model: MODEL_TEXT,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: 'You are an expert, patient technical educator. Teach accurately, use simple explanations and practical examples, and never fabricate citations.',
          tools: [{ googleSearch: {} }],
        },
      });

      const raw = JSON.parse(extractJsonBlock(response.text || '{}')) as Record<string, unknown>;
      const slides = Array.isArray(raw.slides) ? raw.slides.slice(0, 7).map((slide, index) => {
        const item = (slide || {}) as Record<string, unknown>;
        return {
          title: sanitizeText(item.title, 140) || `Lesson part ${index + 1}`,
          keyPoint: sanitizeText(item.keyPoint, 300),
          explanation: sanitizeText(item.explanation, 1600),
          visualIdea: sanitizeText(item.visualIdea, 500),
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

      const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
      const sources = groundingChunks.map(chunk => ({
        title: sanitizeText(chunk?.web?.title, 140) || 'Reference',
        url: chunk?.web?.uri || '',
      })).filter(source => isSafeHttpUrl(source.url)).slice(0, 8);

      const payload = {
        lesson: {
          title: sanitizeText(raw.title, 160) || topic,
          summary: sanitizeText(raw.summary, 900),
          objectives: Array.isArray(raw.objectives) ? raw.objectives.slice(0, 5).map(x => sanitizeText(x, 240)).filter(Boolean) : [],
          slides,
          quiz,
          sources,
        },
      };
      setCached(cacheKey, payload);
      return res.json(payload);
    } catch (err) {
      console.error('Classroom lesson generation failed:', getErrorMessage(err));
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
