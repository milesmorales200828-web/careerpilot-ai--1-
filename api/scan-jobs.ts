import type { VercelRequest, VercelResponse } from '@vercel/node';

type MatchedJob = {
  title: string; company: string; matchScore: number; matchingSkills: string[];
  missingSkills: string[]; reason: string; applyLink: string; source: string;
};

const sampleJobs: MatchedJob[] = [
  { title: 'Junior Software Developer', company: 'Sample Demo Company', matchScore: 82, matchingSkills: ['JavaScript', 'React', 'Git'], missingSkills: ['TypeScript'], reason: 'Your web development skills align with this entry-level role.', applyLink: 'https://www.google.com/search?q=junior+software+developer+jobs+India', source: 'Sample demo — not a live vacancy' },
  { title: 'Graduate Data Analyst', company: 'Sample Demo Company', matchScore: 74, matchingSkills: ['SQL', 'Excel', 'Python'], missingSkills: ['Power BI'], reason: 'Your data and spreadsheet skills provide a useful foundation for this role.', applyLink: 'https://www.google.com/search?q=graduate+data+analyst+jobs+India', source: 'Sample demo — not a live vacancy' },
];

function fallback(res: VercelResponse, reason: string) {
  return res.status(200).json({ jobs: sampleJobs, demoMode: true, message: reason });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  const rapidKey = process.env.RAPIDAPI_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!rapidKey || !geminiKey) return fallback(res, 'Demo mode: add RAPIDAPI_KEY and GEMINI_API_KEY to enable live matching.');

  try {
    const body = req.body as { skills?: unknown; targetRole?: unknown; location?: unknown };
    const skills = Array.isArray(body?.skills) ? body.skills.filter((s): s is string => typeof s === 'string').slice(0, 60) : [];
    const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().slice(0, 120) : '';
    const location = typeof body?.location === 'string' && body.location.trim() ? body.location.trim().slice(0, 100) : 'India';
    if (!targetRole || skills.length === 0) return res.status(400).json({ error: 'Add a target role and at least one skill before scanning.' });

    const query = encodeURIComponent(`${targetRole} ${location} fresher entry level`);
    const jobsResponse = await fetch(`https://jsearch.p.rapidapi.com/search?query=${query}&num_pages=1`, {
      headers: { 'X-RapidAPI-Key': rapidKey, 'X-RapidAPI-Host': 'jsearch.p.rapidapi.com' },
    });
    if (!jobsResponse.ok) {
      if (jobsResponse.status === 429 || jobsResponse.status >= 500) return fallback(res, 'Demo mode: the live job feed is temporarily rate-limited or unavailable.');
      throw new Error(`JSearch request failed (${jobsResponse.status}).`);
    }
    const jobsPayload = await jobsResponse.json() as { data?: Array<Record<string, unknown>> };
    const jobs = (jobsPayload.data || []).slice(0, 6).map((job) => ({
      title: String(job.job_title || 'Role not specified'),
      company: String(job.employer_name || 'Company not specified'),
      description: String(job.job_description || '').slice(0, 1400),
      applyLink: String(job.job_apply_link || job.job_google_link || ''),
      source: String(job.job_publisher || 'JSearch'),
    })).filter((job) => job.applyLink.startsWith('https://'));

    if (!jobs.length) return fallback(res, 'Demo mode: no suitable live listings were returned for this search.');

    const prompt = `You are a careful fresher job matching assistant. Compare the student's skills to these job listings. Return ONLY a valid JSON array, no markdown. Include only jobs with matchScore >= 60. Each object must have exactly: title, company, matchScore (integer 0-100), matchingSkills (string array), missingSkills (string array), reason (one concise sentence), applyLink, source. Never invent skills or links. Use the supplied applyLink exactly. Student skills: ${JSON.stringify(skills)}. Listings: ${JSON.stringify(jobs)}`;
    const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json' } }),
    });
    if (!aiResponse.ok) {
      if (aiResponse.status === 429 || aiResponse.status >= 500) return fallback(res, 'Demo mode: Gemini is temporarily rate-limited or unavailable.');
      throw new Error(`Gemini request failed (${aiResponse.status}).`);
    }
    const aiPayload = await aiResponse.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    let output = aiPayload.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
    output = output.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    const parsed = JSON.parse(output);
    if (!Array.isArray(parsed)) throw new Error('Gemini returned an unexpected response.');
    const validJobs = parsed.filter((job): job is MatchedJob =>
      job && typeof job.title === 'string' && typeof job.company === 'string' &&
      Number.isFinite(job.matchScore) && job.matchScore >= 60 &&
      Array.isArray(job.matchingSkills) && Array.isArray(job.missingSkills) &&
      typeof job.reason === 'string' && typeof job.applyLink === 'string' &&
      /^https:\/\//i.test(job.applyLink),
    ).slice(0, 6);
    return res.status(200).json({ jobs: validJobs, demoMode: false });
  } catch (error) {
    console.error('Job scan failed:', error);
    return fallback(res, 'Demo mode: the live scan could not complete. Check API keys and provider status.');
  }
}
