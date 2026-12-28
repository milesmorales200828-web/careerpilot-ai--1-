import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createApp } from '../server.ts';

let appPromise: ReturnType<typeof createApp> | undefined;

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  // Temporary diagnostic to reveal the path Vercel passes to this function.
  if (req.method === 'GET' && String(req.url || '').includes('health')) {
    return res.status(200).json({
      diagnostic: true,
      method: req.method,
      url: req.url || null,
      originalUrl: req.url || null,
    });
  }

  try {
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
