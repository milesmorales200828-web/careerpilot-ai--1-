import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createApp } from '../server.ts';

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  try {
    // Vercel adds the catch-all parameter to the query string.
    // Remove that internal parameter before passing the request to Express.
    const requestUrl = new URL(req.url || '/', 'http://vercel.local');
    requestUrl.searchParams.delete('...path');
    req.url = `${requestUrl.pathname}${requestUrl.search}`;

    appPromise ??= createApp();
    const app = await appPromise;
    return app(req, res);
  } catch (error) {
    console.error('Failed to initialize CareerPilot API:', error);
    return res.status(500).json({
      error: 'The API could not start. Check the Vercel function logs.',
    });
  }
}
