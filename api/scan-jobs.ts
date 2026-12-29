import type { VercelRequest, VercelResponse } from '@vercel/node';

type MatchedJob = {
  title: string; company: string; matchScore: number; matchingSkills: string[];
  missingSkills: string[]; reason: string; applyLink: string; source: string;
};

const sampleJobs: MatchedJob[] = [
  { title: 'Junior Software Developer', company: 'Sample Demo Company', matchScore: 82, matchingSkills: ['JavaScript', 'React', 'Git'], missingSkills: ['TypeScript'], reason: 'Your web development skills are relevant to this entry-level role; build TypeScript experience to strengthen your application.', applyLink: 'https://www.google.com/search?q=junior+software+developer+jobs+India', source: 'DEMO SAMPLE — not a verified vacancy' },
  { title: 'Graduate Data Analyst', company: 'Sample Demo Company', matchScore: 74, matchingSkills: ['SQL', 'Excel', 'Python'], missingSkills: ['Power BI'], reason: 'Your data and spreadsheet skills are a useful foundation for this graduate role.', applyLink: 'https://www.google.com/search?q=graduate+data+analyst+jobs+India', source: 'DEMO SAMPLE — not a verified vacancy' },
];

function demo(res: VercelResponse, message: string) {
  return res.status(200).json({ jobs: sampleJobs, demoMode: true, message });
}

function fail(res: VercelResponse, status: number, message: string) {
  return res.status(status).json({ error: message, jobs: [], demoMode: false });
}

function cleanJson(text: string): string {
  return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed. Use POST.' });

  const rapidKey = process.env.RAPIDAPI_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!rapidKey || !geminiKey) return demo(res, 'Demo mode is active because RAPIDAPI_KEY or GEMINI_API_KEY is missing. Add both keys in Vercel to scan live vacancies.');

  try {
    const body = req.body as { skills?: unknown; targetRole?: unknown; location?: unknown };
    const skills = Array.isArray(body?.skills)
      ? [...new Set(body.skills.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean))].slice(0, 60)
      : [];
    const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().slice(0, 120) : '';
    const location = typeof body?.location === 'string' && body.location.trim() ? body.location.trim().slice(0, 100) : 'India';
    if (!targetRole || skills.length === 0) return fail(res, 400, 'Add a target role and at least one skill before scanning.');

    const searchParams = new URLSearchParams({
      query: `${targetRole} ${location}`,
      page: '1',
      num_pages: '1',
      country: 'in',
      date_posted: 'all',
    });
    const jobsResponse = await fetch(`https://jsearch.p.rapidapi.com/search?${searchParams.toString()}`, {
      headers: {
        'X-RapidAPI-Key': rapidKey,
        'X-RapidAPI-Host': 'jsearch.p.rapidapi.com',
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (jobsResponse.status === 429) return demo(res, 'JSearch rate limit reached. Showing clearly labelled demo samples; check your RapidAPI quota and try again later.');
    const responseText = await jobsResponse.text();
    if (!jobsResponse.ok) {
      let providerDetail = responseText.slice(0, 700);
      try {
        const parsedError = JSON.parse(responseText) as { message?: string; error?: string; detail?: string };
        providerDetail = parsedError.message || parsedError.error || parsedError.detail || providerDetail;
      } catch { /* Keep the raw provider response for diagnosis. */ }

      if (jobsResponse.status === 404) {
        return fail(res, 502, `JSearch returned HTTP 404. This usually means the JSearch endpoint is unavailable for this RapidAPI subscription or the API host/route is incorrect. Confirm that you subscribed to "JSearch" on RapidAPI and that the key belongs to the same RapidAPI account. Provider response: ${providerDetail}`);
      }
      if (jobsResponse.status === 403) {
        return fail(res, 502, `RapidAPI returned HTTP 403. Subscribe to the JSearch API and check that RAPIDAPI_KEY belongs to that account. Provider response: ${providerDetail}`);
      }
      return fail(res, 502, `JSearch request failed (HTTP ${jobsResponse.status}). Provider response: ${providerDetail}`);
    }

    let jobsPayload: { data?: Array<Record<string, unknown>> };
    try {
      jobsPayload = JSON.parse(responseText) as { data?: Array<Record<string, unknown>> };
    } catch {
      return fail(res, 502, 'JSearch returned a response that was not valid JSON. Check the RapidAPI subscription and try again.');
    }
    const jobs = (jobsPayload.data || []).slice(0, 6).map((job) => ({
      title: String(job.job_title || 'Role not specified'),
      company: String(job.employer_name || 'Company not specified'),
      description: String(job.job_description || '').slice(0, 1600),
      applyLink: String(job.job_apply_link || job.job_google_link || ''),
      source: String(job.job_publisher || 'JSearch'),
    })).filter((job) => /^https:\/\//i.test(job.applyLink));

    if (!jobs.length) return res.status(200).json({ jobs: [], demoMode: false, message: 'JSearch returned no listings with a valid application link. Try a broader target role or another location.' });

    const prompt = `Act as a precise fresher-job matching analyst. Match the student's actual skills against the requirements in each supplied job description. Do not assume a skill just because it is common in the industry. Score with this rubric: 90-100 = most essential requirements clearly covered; 75-89 = strong fit with a few gaps; 60-74 = reasonable entry-level fit with meaningful gaps; below 60 = exclude. Count only explicit skill overlap or clear equivalent technologies. matchingSkills must be selected from the student's supplied skills (preserve their names); missingSkills must be important requirements mentioned in the job description but absent from the student's skills. Do not penalize a fresher for years of experience alone. Return ONLY a JSON array, no markdown, with objects containing exactly: title, company, matchScore (integer 0-100), matchingSkills (string array), missingSkills (string array), reason (one specific concise sentence explaining the score), applyLink, source. Include only matchScore >= 60. Never invent jobs, skills, companies, or links; copy title, company, applyLink and source exactly from the matching listing. Student target role: ${targetRole}. Student location: ${location}. Student skills: ${JSON.stringify(skills)}. Listings: ${JSON.stringify(jobs)}`;
    const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(20000),
    });

    if (aiResponse.status === 429) return demo(res, 'Gemini rate limit reached. Showing clearly labelled demo samples; try again after the Gemini quota resets.');
    if (!aiResponse.ok) {
      const providerMessage = (await aiResponse.text()).slice(0, 500);
      return fail(res, 502, `Gemini matching failed (HTTP ${aiResponse.status}). ${providerMessage}`);
    }

    const aiPayload = await aiResponse.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    const output = cleanJson(aiPayload.candidates?.[0]?.content?.parts?.[0]?.text || '[]');
    const parsed: unknown = JSON.parse(output);
    if (!Array.isArray(parsed)) return fail(res, 502, 'Gemini returned an invalid response. Please scan again.');

    const allowedLinks = new Set(jobs.map((job) => job.applyLink));
    const allowedTitles = new Set(jobs.map((job) => job.title));
    const allowedCompanies = new Set(jobs.map((job) => job.company));
    const normalized = parsed
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .filter((job) =>
        typeof job.title === 'string' && allowedTitles.has(job.title) &&
        typeof job.company === 'string' && allowedCompanies.has(job.company) &&
        typeof job.matchScore === 'number' && Number.isFinite(job.matchScore) && job.matchScore >= 60 && job.matchScore <= 100 &&
        Array.isArray(job.matchingSkills) && Array.isArray(job.missingSkills) &&
        typeof job.reason === 'string' && typeof job.applyLink === 'string' && allowedLinks.has(job.applyLink),
      )
      .slice(0, 6)
      .map((job) => ({
        title: String(job.title),
        company: String(job.company),
        matchScore: Math.round(Number(job.matchScore)),
        matchingSkills: (job.matchingSkills as unknown[]).filter((skill): skill is string => typeof skill === 'string' && skills.some((s) => s.toLowerCase() === skill.toLowerCase())),
        missingSkills: (job.missingSkills as unknown[]).filter((skill): skill is string => typeof skill === 'string').slice(0, 8),
        reason: String(job.reason).slice(0, 220),
        applyLink: String(job.applyLink),
        source: jobs.find((item) => item.applyLink === job.applyLink)?.source || 'JSearch',
      }));

    return res.status(200).json({
      jobs: normalized,
      demoMode: false,
      message: normalized.length
        ? `Live scan complete: ${normalized.length} job(s) met the 60% skill-match threshold.`
        : 'Live listings were found, but none reached the 60% skill-match threshold. Try another target role.',
    });
  } catch (error) {
    console.error('Job scan failed:', error);
    if (error instanceof Error && error.name === 'TimeoutError') return fail(res, 504, 'The job scan timed out. Please try again.');
    return fail(res, 502, error instanceof Error ? error.message : 'Unexpected job scan error. Please try again.');
  }
}
