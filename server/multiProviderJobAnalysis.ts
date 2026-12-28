type ProviderName = 'Gemini' | 'OpenAI' | 'Claude' | 'Groq' | 'OpenRouter';

// Reject paid model IDs from stale environment settings.
function getOpenRouterModel(): string {
  const configured = process.env.OPENROUTER_MODEL?.trim();
  return configured === 'openrouter/free' || configured?.endsWith(':free')
    ? configured
    : 'openrouter/free';
}

interface ProviderResult {
  provider: ProviderName;
  role: Record<string, unknown>;
}

export interface MultiProviderAnalysis {
  role: Record<string, unknown>;
  providersUsed: ProviderName[];
  providersFailed: ProviderName[];
  consensus: 'multi-provider' | 'single-provider';
}

function extractJson(text: string): Record<string, unknown> {
  const cleaned = text.trim().replace(/^\u0060\u0060\u0060(?:json)?\s*/i, '').replace(/\s*\u0060\u0060\u0060$/, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Provider returned invalid JSON.');
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

function buildPrompt(jobTitle: string, profileContext: string): string {
  return `Analyze the job role "${jobTitle}" for a career guidance application.

Candidate information (use only what is explicitly provided):
${profileContext}

Return ONE JSON object with exactly these fields:
{
  "id": "role-id",
  "jobTitle": "${jobTitle}",
  "industry": "industry",
  "description": "concise role overview",
  "responsibilities": ["responsibility"],
  "requiredQualifications": ["qualification genuinely required for this role"],
  "requiredTechnicalSkills": ["specific technical or domain skill"],
  "requiredSoftSkills": ["specific job-relevant soft skill"],
  "experienceRequirement": "typical experience requirement; distinguish entry-level from experienced roles",
  "eligibilityExplanation": "explain fit using only supplied candidate facts; say when information is unknown",
  "recommendedNextSteps": ["actionable next step"],
  "priorityLearningPlan": [{"skill":"skill","priority":"High","whyItMatters":"reason"}],
  "preparationPlan": ["preparation step"]
}

Rules:
- Give role requirements, not a list of skills the candidate already has.
- Do not invent candidate qualifications, experience, certifications, projects, or skills.
- Do not assume missing information means the candidate is ineligible.
- Separate mandatory qualifications from preferred qualifications.
- Keep technical skills specific and realistic; avoid generic skill inflation.
- Do not invent vacancies, employers, salaries, or guarantees.
- Return valid JSON only, with no markdown fences.`;
}

async function readProviderResponse(response: Response, provider: ProviderName): Promise<string> {
  const body = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    const message = typeof body.error === 'object' && body.error !== null
      ? String((body.error as Record<string, unknown>).message || 'Request failed')
      : String(body.message || body.error || 'Request failed');
    throw new Error(`${provider} API returned HTTP ${response.status}: ${message.slice(0, 240)}`);
  }

  if (provider === 'Gemini') {
    const candidates = body.candidates as Array<{ content?: { parts?: Array<{ text?: string }> } }> | undefined;
    return candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('') || '';
  }
  if (provider === 'Claude') {
    const blocks = body.content as Array<{ type?: string; text?: string }> | undefined;
    return blocks?.filter((block) => block.type === 'text').map((block) => block.text || '').join('') || '';
  }
  const choices = body.choices as Array<{ message?: { content?: string } }> | undefined;
  return choices?.[0]?.message?.content || '';
}

async function callProvider(
  provider: ProviderName,
  jobTitle: string,
  profileContext: string,
  signal: AbortSignal,
): Promise<ProviderResult> {
  const prompt = buildPrompt(jobTitle, profileContext);
  const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(12000)]);
  let response: Response;

  if (provider === 'Gemini') {
    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY;
    const model = process.env.GEMINI_JOB_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key || '')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
      signal: requestSignal,
    });
  } else if (provider === 'OpenAI') {
    response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: process.env.OPENAI_JOB_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'system', content: 'You are a careful occupational analyst. Return valid JSON only.' }, { role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      }),
      signal: requestSignal,
    });
  } else if (provider === 'Claude') {
    response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY || '',
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.CLAUDE_JOB_MODEL || 'claude-haiku-4-5',
        max_tokens: 2200,
        system: 'You are a careful occupational analyst. Return valid JSON only.',
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: requestSignal,
    });
  } else if (provider === 'Groq') {
    const groqRequest = (model: string) => fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model,
        messages: [{ role: 'system', content: 'You are a careful occupational analyst. Return valid JSON only.' }, { role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      }),
      signal: requestSignal,
    });
    const configuredGroqModel = process.env.GROQ_JOB_MODEL || 'openai/gpt-oss-20b';
    response = await groqRequest(configuredGroqModel);
    if (response.status === 404 && configuredGroqModel !== 'openai/gpt-oss-20b') {
      console.warn('Configured Groq job model unavailable. Retrying with openai/gpt-oss-20b.');
      response = await groqRequest('openai/gpt-oss-20b');
    }
  } else {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': process.env.APP_URL || 'https://careerpilot.ai',
        'X-Title': 'CareerPilot AI',
      },
      body: JSON.stringify({
        model: getOpenRouterModel(),
        messages: [{ role: 'system', content: 'You are a careful occupational analyst. Return valid JSON only.' }, { role: 'user', content: prompt }],
        // The free-model router may select models without JSON-mode support.
              // The prompt itself requests valid JSON; extractJsonBlock handles fenced output.
        temperature: 0.2,
        max_tokens: 2200,
      }),
      signal: requestSignal,
    });
  }

  const raw = await readProviderResponse(response, provider);
  if (!raw.trim()) throw new Error(`${provider} returned an empty response.`);
  return { provider, role: extractJson(raw) };
}

export async function analyzeJobWithProviders(
  jobTitle: string,
  profileContext: string,
): Promise<MultiProviderAnalysis> {
  const configured: ProviderName[] = [];
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY) configured.push('Gemini');
  if (process.env.OPENAI_API_KEY) configured.push('OpenAI');
  if (process.env.ANTHROPIC_API_KEY) configured.push('Claude');
  if (process.env.GROQ_API_KEY) configured.push('Groq');
  if (process.env.OPENROUTER_API_KEY) configured.push('OpenRouter');

  if (configured.length === 0) {
    throw new Error('No AI provider keys are configured. Add Gemini, OpenAI, Anthropic, and Groq keys to the server environment.');
  }

  // Start every configured provider together, but return as soon as the first
  // valid response arrives. A shared signal stops the slower requests.
  const controller = new AbortController();
  const requests = configured.map((provider) =>
    callProvider(provider, jobTitle, profileContext, controller.signal),
  );

  let winner: ProviderResult;
  try {
    winner = await Promise.any(requests);
  } catch (error) {
    const reasons = error instanceof AggregateError ? error.errors : [error];
    const details = reasons.map((reason) =>
      reason instanceof Error ? reason.message : String(reason),
    );
    console.error('Role-analysis provider failures:', details);
    throw new Error(`All configured AI providers failed: ${details.slice(0, 5).join(' | ')}`);
  } finally {
    // Once a winner exists (or all providers fail), stop any remaining work.
    controller.abort();
  }

  const role = { ...winner.role };
  role.jobTitle = typeof role.jobTitle === 'string' && role.jobTitle.trim() ? role.jobTitle : jobTitle;

  return {
    role,
    providersUsed: [winner.provider],
    providersFailed: [],
    consensus: 'single-provider',
  };
}
