export async function postJson<TResponse>(url: string, body: unknown): Promise<TResponse> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();

  if (!contentType.includes('application/json')) {
    if (rawText.trimStart().startsWith('<')) {
      throw new Error(
        'The AI service is temporarily busy or restarting. Please wait a few seconds and try again.',
      );
    }
    throw new Error(rawText || `Request failed with status ${response.status}.`);
  }

  let data: TResponse & { error?: string; details?: unknown; hint?: string };
  try {
    data = JSON.parse(rawText) as TResponse & { error?: string; details?: unknown; hint?: string };
  } catch {
    throw new Error('Received a malformed response from the server. Please try again.');
  }

  if (!response.ok) {
    const detailText = Array.isArray(data.details)
      ? data.details.filter((item): item is string => typeof item === 'string').join(' | ')
      : typeof data.details === 'string' ? data.details : '';
    const message = [data.error || `Request failed with status ${response.status}.`, detailText, data.hint]
      .filter(Boolean)
      .join(' ');
    throw new Error(message);
  }

  return data;
}
