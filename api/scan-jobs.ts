import type { VercelRequest, VercelResponse } from '@vercel/node';

type Job = {
  title: string; company: string; matchScore: number; matchingSkills: string[];
  missingSkills: string[]; reason: string; applyLink: string; source: string;
};

const samples: Job[] = [
  { title: 'Junior Software Developer', company: 'Sample Demo Company', matchScore: 82, matchingSkills: ['JavaScript', 'React', 'Git'], missingSkills: ['TypeScript'], reason: 'Your web development skills are relevant to this entry-level role; TypeScript would strengthen your application.', applyLink: 'https://www.google.com/search?q=junior+software+developer+jobs+India', source: 'DEMO SAMPLE — not a verified vacancy' },
  { title: 'Graduate Data Analyst', company: 'Sample Demo Company', matchScore: 74, matchingSkills: ['SQL', 'Excel', 'Python'], missingSkills: ['Power BI'], reason: 'Your data and spreadsheet skills are a useful foundation for this graduate role.', applyLink: 'https://www.google.com/search?q=graduate+data+analyst+jobs+India', source: 'DEMO SAMPLE — not a verified vacancy' },
];

const demo = (res: VercelResponse, message: string) => res.status(200).json({ jobs: samples, demoMode: true, message });
const fail = (res: VercelResponse, status: number, error: string) => res.status(status).json({ error, jobs: [], demoMode: false });
const cleanJson = (value: string) => value.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return demo(res, 'Demo mode: GEMINI_API_KEY is missing. Add it in Vercel to enable Gemini-powered live job discovery.');

  try {
    const body = req.body as { skills?: unknown; targetRole?: unknown; location?: unknown };
    const skills = Array.isArray(body?.skills) ? [...new Set(body.skills.filter((s): s is string => typeof s === 'string').map(s => s.trim()).filter(Boolean))].slice(0, 60) : [];
    const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().slice(0, 120) : '';
    const location = typeof body?.location === 'string' && body.location.trim() ? body.location.trim().slice(0, 100) : 'India';
    if (!targetRole || !skills.length) return fail(res, 400, 'Add a target role and at least one skill before scanning.');

    const prompt = `Use Google Search to find up to 6 currently published, real fresher / entry-level job vacancies for the role "${targetRole}" in "${location}". Prefer direct employer career pages or established job boards such as LinkedIn, Indeed, Naukri and company career sites. Search recent listings and do not invent jobs. Only include listings with a genuine job detail or application URL found in search results; do not use generic search pages, guessed URLs, or fabricated apply links. If a listing's date or fresher eligibility cannot be confirmed, do not claim it is verified or fresher-only. Match each vacancy against the student's skills: ${JSON.stringify(skills)}. Give a conservative score based on explicit requirements and skill overlap; include only scores >=60. matchingSkills must come from the student's skills. missingSkills are important job requirements not in the student's skills. Do not penalize lack of experience alone. Return ONLY a JSON array, no markdown, with objects: {title, company, matchScore, matchingSkills, missingSkills, reason, applyLink, source}. reason must be one concise specific sentence. If no reliable listing is found, return []. Never invent details or links.`;
    const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1 },
      }),
      signal: AbortSignal.timeout(55000),
    });

    if (aiResponse.status === 429) return demo(res, 'Gemini search quota or rate limit reached. Showing labelled demo samples; try again after the quota resets.');
    if (!aiResponse.ok) {
      const detail = (await aiResponse.text()).slice(0, 700);
      return fail(res, 502, `Gemini job search failed (HTTP ${aiResponse.status}). ${detail}`);
    }

    const result = await aiResponse.json() as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string; title?: string } }> } }>;
    };
    const candidate = result.candidates?.[0];
    const answer = candidate?.content?.parts?.map(part => part.text || '').join('\n') || '';
    if (!answer) return fail(res, 502, 'Gemini did not return job results. Please try again.');
    let parsed: unknown;
    try { parsed = JSON.parse(cleanJson(answer)); }
    catch { return fail(res, 502, 'Gemini returned an unreadable job list. Please scan again.'); }
    if (!Array.isArray(parsed)) return fail(res, 502, 'Gemini returned an invalid job list.');

    const groundedUrls = new Set((candidate?.groundingMetadata?.groundingChunks || []).map(chunk => chunk.web?.uri).filter((url): url is string => Boolean(url && /^https:\/\//i.test(url))));
    const jobs = parsed.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .filter(job => typeof job.title === 'string' && typeof job.company === 'string' &&
        typeof job.matchScore === 'number' && job.matchScore >= 60 && job.matchScore <= 100 &&
        Array.isArray(job.matchingSkills) && Array.isArray(job.missingSkills) &&
        typeof job.reason === 'string' && typeof job.applyLink === 'string' &&
        /^https:\/\//i.test(job.applyLink) && groundedUrls.has(job.applyLink))
      .slice(0, 6).map(job => ({
        title: String(job.title).slice(0, 160),
        company: String(job.company).slice(0, 120),
        matchScore: Math.round(Number(job.matchScore)),
        matchingSkills: (job.matchingSkills as unknown[]).filter((s): s is string => typeof s === 'string' && skills.some(skill => skill.toLowerCase() === s.toLowerCase())).slice(0, 20),
        missingSkills: (job.missingSkills as unknown[]).filter((s): s is string => typeof s === 'string').slice(0, 12),
        reason: String(job.reason).slice(0, 240),
        applyLink: String(job.applyLink),
        source: String(job.source || 'Google Search via Gemini').slice(0, 100),
      }));
    return res.status(200).json({
      jobs, demoMode: false,
      message: jobs.length
        ? `Gemini searched the web and found ${jobs.length} grounded job match(es).`
        : 'Gemini could not verify any current job detail pages with direct application links for this search. Try a broader role or location.',
    });
  } catch (error) {
    console.error('Gemini job discovery failed:', error);
    if (error instanceof Error && error.name === 'TimeoutError') return fail(res, 504, 'Gemini web search timed out. Please try again.');
    return fail(res, 502, error instanceof Error ? error.message : 'Unexpected Gemini job search error.');
  }
}
