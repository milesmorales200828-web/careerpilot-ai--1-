type ClassroomProvider = 'Gemini' | 'OpenAI' | 'Claude' | 'Groq';

export interface ClassroomGenerationResult {
  text: string;
  provider: ClassroomProvider;
}

function extractText(body: Record<string, unknown>, provider: ClassroomProvider): string {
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

async function requestProvider(
  provider: ClassroomProvider,
  prompt: string,
  signal: AbortSignal,
): Promise<string> {
  const timeoutSignal = AbortSignal.any([signal, AbortSignal.timeout(60000)]);
  let response: Response;

  if (provider === 'Gemini') {
    const key = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY;
    const model = process.env.GEMINI_CLASSROOM_MODEL || process.env.GEMINI_MODEL || 'gemini-2.5-flash';
    response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key || '')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.3, maxOutputTokens: 10000 },
      }),
      signal: timeoutSignal,
    });
  } else if (provider === 'OpenAI') {
    response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: process.env.OPENAI_CLASSROOM_MODEL || process.env.OPENAI_JOB_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'system', content: 'You are an accurate, patient technical educator. Return valid JSON only.' }, { role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 10000,
      }),
      signal: timeoutSignal,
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
        model: process.env.CLAUDE_CLASSROOM_MODEL || process.env.CLAUDE_JOB_MODEL || 'claude-haiku-4-5',
        max_tokens: 5000,
        system: 'You are an accurate, patient technical educator. Return valid JSON only.',
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: timeoutSignal,
    });
  } else {
    response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: process.env.GROQ_CLASSROOM_MODEL || process.env.GROQ_JOB_MODEL || 'llama-3.3-70b-versatile',
        messages: [{ role: 'system', content: 'You are an accurate, patient technical educator. Return valid JSON only.' }, { role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0.3,
        max_tokens: 5000,
      }),
      signal: timeoutSignal,
    });
  }

  const body = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    const error = typeof body.error === 'object' && body.error !== null
      ? String((body.error as Record<string, unknown>).message || 'Request failed')
      : String(body.message || body.error || 'Request failed');
    throw new Error(`${provider} HTTP ${response.status}: ${error.slice(0, 300)}`);
  }
  const text = extractText(body, provider);
  if (!text.trim()) throw new Error(`${provider} returned an empty lesson.`);
  return text;
}

/**
 * Tries configured providers sequentially. A daily Gemini quota failure does
 * not prevent Classroom from using another provider when its key is configured.
 */
export async function generateClassroomWithProviders(prompt: string): Promise<ClassroomGenerationResult> {
  const configured: ClassroomProvider[] = [];
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.API_KEY || process.env.VITE_GEMINI_API_KEY) configured.push('Gemini');
  if (process.env.OPENAI_API_KEY) configured.push('OpenAI');
  if (process.env.ANTHROPIC_API_KEY) configured.push('Claude');
  if (process.env.GROQ_API_KEY) configured.push('Groq');

  if (configured.length === 0) {
    throw new Error('No AI provider keys are configured for Classroom. Add a Gemini, OpenAI, Anthropic, or Groq key to the server environment.');
  }

  const failures: string[] = [];
  for (const provider of configured) {
    try {
      const text = await requestProvider(provider, prompt, new AbortController().signal);
      return { text, provider };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(message);
      console.warn(`Classroom ${provider} provider failed: ${message}`);
    }
  }

  throw new Error(`All configured Classroom AI providers failed. ${failures.join(' | ')}`);
}
