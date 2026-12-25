type ProviderName = 'Gemini' | 'OpenAI' | 'Claude' | 'Groq';

interface ProviderResult {
  provider: ProviderName;
  role: Record<string, unknown>;
}

export interface MultiProviderAnalysis {
  role: Record<string, unknown>;
  providersUsed: ProviderName[];
  providersFailed: ProviderName[];
  consensus: 'four-provider' | 'multi-provider' | 'single-provider';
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
): Promise<ProviderResult> {
  const prompt = buildPrompt(jobTitle, profileContext);
  const timeout = AbortSignal.timeout(25000);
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
      signal: timeout,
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
      signal: timeout,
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
        model: process.env.CLAUDE_JOB_MODEL || 'claude-3-5-haiku-latest',
        max_tokens: 2200,
        system: 'You are a careful occupational analyst. Return valid JSON only.',
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: timeout,
    });
  } else {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_JOB_MODEL || 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: 'You are a careful occupational analyst. Return valid JSON only.' }, { role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.2,
      }),
      signal: timeout,
    });
  }

  const raw = await readProviderResponse(response, provider);
  if (!raw.trim()) throw new Error(`${provider} returned an empty response.`);
  return { provider, role: extractJson(raw) };
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0) : [];
}

function consensusSkills(results: ProviderResult[], field: 'requiredTechnicalSkills' | 'requiredSoftSkills', fallback: unknown): string[] {
  const votes = new Map<string, { label: string; count: number }>();
  for (const result of results) {
    const seen = new Set<string>();
    for (const skill of asStringArray(result.role[field])) {
      const key = skill.toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const current = votes.get(key);
      votes.set(key, { label: current?.label || skill.trim(), count: (current?.count || 0) + 1 });
    }
  }

  const threshold = results.length >= 3 ? 2 : 1;
  const agreed = [...votes.values()].filter((vote) => vote.count >= threshold).map((vote) => vote.label);
  return (agreed.length ? agreed : asStringArray(fallback)).slice(0, field === 'requiredTechnicalSkills' ? 14 : 8);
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

  if (configured.length === 0) {
    throw new Error('No AI provider keys are configured. Add Gemini, OpenAI, Anthropic, and Groq keys to the server environment.');
  }

  const settled = await Promise.allSettled(configured.map((provider) => callProvider(provider, jobTitle, profileContext)));
  const successes = settled.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
  const failures = settled.flatMap((result, index) => result.status === 'rejected' ? [configured[index]] : []);

  if (successes.length === 0) {
    throw new Error('All configured AI providers failed. Check API keys, model access, quotas, and server logs.');
  }

  const primary = successes.find((result) => result.provider === 'Gemini') || successes[0];
  const role = { ...primary.role };
  role.jobTitle = typeof role.jobTitle === 'string' && role.jobTitle.trim() ? role.jobTitle : jobTitle;
  role.requiredTechnicalSkills = consensusSkills(successes, 'requiredTechnicalSkills', primary.role.requiredTechnicalSkills);
  role.requiredSoftSkills = consensusSkills(successes, 'requiredSoftSkills', primary.role.requiredSoftSkills);

  return {
    role,
    providersUsed: successes.map((result) => result.provider),
    providersFailed: failures,
    consensus: successes.length === 4 ? 'four-provider' : successes.length > 1 ? 'multi-provider' : 'single-provider',
  };
}
