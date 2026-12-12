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

  let data: TResponse & { error?: string };
  try {
    data = JSON.parse(rawText) as TResponse & { error?: string };
  } catch {
    throw new Error('Received a malformed response from the server. Please try again.');
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}.`);
  }

  return data;
}
