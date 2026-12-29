import type { VercelRequest, VercelResponse } from '@vercel/node';

type Job = {
  title: string; company: string; matchScore: number; matchingSkills: string[];
  missingSkills: string[]; reason: string; applyLink: string; source: string;
};

// Never return fabricated vacancies. Missing keys or quota limits must show an empty result.
const noResults = (res: VercelResponse, message: string) => res.status(200).json({ jobs: [], demoMode: false, message });
const fail = (res: VercelResponse, status: number, error: string) => res.status(status).json({ error, jobs: [], demoMode: false });
const cleanJson = (value: string) => value.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  try {
    const body = req.body as { skills?: unknown; targetRole?: unknown; location?: unknown; experienceLevel?: unknown };
    const skills = Array.isArray(body?.skills) ? [...new Set(body.skills.filter((s): s is string => typeof s === 'string').map(s => s.trim()).filter(Boolean))].slice(0, 60) : [];
    const targetRole = typeof body?.targetRole === 'string' ? body.targetRole.trim().slice(0, 120) : '';
    const location = typeof body?.location === 'string' && body.location.trim() ? body.location.trim().slice(0, 100) : 'India';
    const experienceLevel = typeof body?.experienceLevel === 'string' ? body.experienceLevel.trim().slice(0, 60) : 'Fresher / Entry-level';
    if (!targetRole || !location || !skills.length) return fail(res, 400, 'Add a target role and at least one skill before scanning.');

    const prompt = `Use Google Search to find up to 6 currently published, real job vacancies for the experience level "${experienceLevel}" for the role "${targetRole}" in "${location}". Prefer direct employer career pages or established job boards such as LinkedIn, Indeed, Naukri and company career sites. Search recent listings and do not invent jobs. Only include listings with a genuine job detail or application URL found in search results; do not use generic search pages, guessed URLs, or fabricated apply links. If a listing's date or fresher eligibility cannot be confirmed, do not claim it is verified or fresher-only. Match each vacancy against the student's skills: ${JSON.stringify(skills)}. Give a conservative score based on explicit requirements and skill overlap; include only scores >=60. matchingSkills must come from the student's skills. missingSkills are important job requirements not in the student's skills. Do not penalize lack of experience alone. Return ONLY a JSON array, no markdown, with objects: {title, company, matchScore, matchingSkills, missingSkills, reason, applyLink, source}. reason must be one concise specific sentence. If no reliable listing is found, return []. Never invent details or links.`;
    type RawJob = Record<string, unknown>;
    let rawAnswer = '';
    let sourceUrls: string[] = [];
    let providerUsed = 'Gemini';
    let geminiFailure = '';

    if (geminiKey) {
      try {
        const aiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${geminiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.1 },
          }),
          signal: AbortSignal.timeout(45000),
        });
        if (!aiResponse.ok) throw new Error(`Gemini HTTP ${aiResponse.status}: ${(await aiResponse.text()).slice(0, 250)}`);
        const result = await aiResponse.json() as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; groundingMetadata?: { groundingChunks?: Array<{ web?: { uri?: string } }> } }>;
        };
        const candidate = result.candidates?.[0];
        rawAnswer = candidate?.content?.parts?.map(part => part.text || '').join('\\n') || '';
        sourceUrls = (candidate?.groundingMetadata?.groundingChunks || []).map(chunk => chunk.web?.uri || '').filter(Boolean);
        if (!rawAnswer.trim()) throw new Error('Gemini returned an empty response.');
      } catch (error) {
        geminiFailure = error instanceof Error ? error.message : String(error);
        console.warn('Gemini job search failed; trying OpenRouter web search:', geminiFailure);
      }
    } else {
      geminiFailure = 'GEMINI_API_KEY is not configured.';
    }

    // Groq Compound provides web search and is the second provider after Gemini.
    if (!rawAnswer.trim() && groqKey) {
      try {
        const groqResponse = await fetch('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: process.env.GROQ_MODEL || 'groq/compound',
            messages: [
              { role: 'system', content: 'You are a careful job research assistant. Use your web search capability to verify real, current job listings. Return valid JSON only and never invent vacancies or URLs.' },
              { role: 'user', content: prompt.replace('Use Google Search', 'Use web search') },
            ],
            temperature: 0.1,
            max_tokens: 3500,
          }),
          signal: AbortSignal.timeout(45000),
        });
        if (!groqResponse.ok) throw new Error(`Groq HTTP ${groqResponse.status}: ${(await groqResponse.text()).slice(0, 250)}`);
        const groqData = await groqResponse.json() as {
          choices?: Array<{ message?: { content?: string } }>;
          citations?: Array<string | { url?: string }>;
        };
        rawAnswer = groqData.choices?.[0]?.message?.content || '';
        sourceUrls = (groqData.citations || []).map(item => typeof item === 'string' ? item : item.url || '').filter(Boolean);
        if (!rawAnswer.trim()) throw new Error('Groq returned an empty response.');
        providerUsed = 'Groq';
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        console.warn('Groq job search failed; trying OpenRouter:', detail);
      }
    } else if (!rawAnswer.trim()) {
      console.warn('Groq job search skipped: GROQ_API_KEY is not configured.');
    }

    // OpenAI web search is the next fallback. It uses the Responses API so job URLs can be grounded in citations.
    if (!rawAnswer.trim() && openaiKey) {
      try {
        const openaiResponse = await fetch('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openaiKey}` },
          body: JSON.stringify({
            model: process.env.OPENAI_SCAN_MODEL || 'gpt-4.1-mini',
            tools: [{ type: 'web_search' }],
            input: prompt.replace('Use Google Search', 'Search the web'),
            temperature: 0.1,
            max_output_tokens: 3500,
          }),
          signal: AbortSignal.timeout(45000),
        });
        if (!openaiResponse.ok) throw new Error(`OpenAI HTTP ${openaiResponse.status}: ${(await openaiResponse.text()).slice(0, 250)}`);
        const openaiData = await openaiResponse.json() as {
          output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string; annotations?: Array<{ type?: string; url?: string; url_citation?: { url?: string } }> }> }>;
        };
        const textParts: string[] = [];
        const citedUrls: string[] = [];
        for (const item of openaiData.output || []) {
          for (const part of item.content || []) {
            if (part.type === 'output_text' && part.text) textParts.push(part.text);
            for (const annotation of part.annotations || []) {
              const url = annotation.url || annotation.url_citation?.url;
              if (url) citedUrls.push(url);
            }
          }
        }
        rawAnswer = textParts.join('\\n');
        sourceUrls = citedUrls;
        if (!rawAnswer.trim()) throw new Error('OpenAI returned an empty response.');
        providerUsed = 'OpenAI';
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        console.warn('OpenAI job search failed; trying OpenRouter:', detail);
      }
    } else if (!rawAnswer.trim()) {
      console.warn('OpenAI job search skipped: OPENAI_API_KEY is not configured.');
    }

    // OpenRouter's online route is the final fallback after Gemini, Groq, and OpenAI.
    if (!rawAnswer.trim() && process.env.OPENROUTER_API_KEY) {
      try {
        const fallbackResponse = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`,
            'HTTP-Referer': process.env.APP_URL || 'https://careerpilot.ai',
            'X-Title': 'CareerPilot AI Job Discovery',
          },
          body: JSON.stringify({
            model: 'openrouter/free:online',
            messages: [
              { role: 'system', content: 'You are a careful job research assistant. Use web search. Return valid JSON only and never invent vacancies or URLs.' },
              { role: 'user', content: prompt },
            ],
            temperature: 0.1,
            max_tokens: 3500,
          }),
          signal: AbortSignal.timeout(45000),
        });
        if (!fallbackResponse.ok) throw new Error(`OpenRouter HTTP ${fallbackResponse.status}: ${(await fallbackResponse.text()).slice(0, 250)}`);
        const fallbackData = await fallbackResponse.json() as {
          choices?: Array<{ message?: { content?: string; citations?: Array<{ url?: string }>; annotations?: Array<{ url_citation?: { url?: string } }> } }>;
          citations?: Array<{ url?: string }>;
        };
        const message = fallbackData.choices?.[0]?.message;
        rawAnswer = message?.content || '';
        sourceUrls = [
          ...(fallbackData.citations || []).map(item => item.url || ''),
          ...(message?.citations || []).map(item => item.url || ''),
          ...(message?.annotations || []).map(item => item.url_citation?.url || ''),
        ].filter(Boolean);
        if (!rawAnswer.trim()) throw new Error('OpenRouter returned an empty response.');
        providerUsed = 'OpenRouter';
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error);
        console.error('OpenRouter fallback failed:', detail);
        console.error('OpenRouter fallback failed; trying public job-board API:', detail);
      }
    }

    // Keyless fallback: query Arbeitnow's public job-board API when every AI provider is unavailable.
    // Only return listings whose direct job URL is supplied by the source and whose content indicates entry-level eligibility.
    if (!rawAnswer.trim()) {
      try {
        const boardResponse = await fetch('https://www.arbeitnow.com/api/job-board-api?page=1', {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        if (!boardResponse.ok) throw new Error(`Arbeitnow HTTP ${boardResponse.status}`);
        const boardData = await boardResponse.json() as {
          data?: Array<{ title?: string; company_name?: string; description?: string; url?: string; location?: string; remote?: boolean; tags?: string[]; job_types?: string[]; created_at?: string }>;
        };
        const roleTerms = targetRole.toLowerCase().split(/[^a-z0-9+#.]+/).filter(term => term.length > 2);
        const entryLevelPattern = /\b(fresher|entry[ -]?level|graduate|junior|intern(ship)?|trainee|0\s*[-–to]+\s*[12]\s*years?|no experience)\b/i;
        const normalizedLocation = location.toLowerCase();
        const boardJobs = (boardData.data || []).map(item => {
          const description = String(item.description || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&amp;|&#39;|&quot;/g, ' ').replace(/\s+/g, ' ').trim();
          const title = String(item.title || '');
          const company = String(item.company_name || '');
          const tags = Array.isArray(item.tags) ? item.tags.join(' ') : '';
          const jobTypes = Array.isArray(item.job_types) ? item.job_types.join(' ') : '';
          const searchable = `${title} ${description} ${tags} ${jobTypes}`.toLowerCase();
          const roleHits = roleTerms.filter(term => searchable.includes(term));
          const skillHits = skills.filter(skill => searchable.includes(skill.toLowerCase()));
          const locationText = String(item.location || '').toLowerCase();
          const locationMatches = normalizedLocation === 'india'
            ? /india|remote|anywhere/i.test(locationText) || item.remote === true
            : locationText.includes(normalizedLocation) || (item.remote === true && /remote|anywhere/i.test(locationText));
          const entryLevel = experienceLevel === 'Any experience level' || entryLevelPattern.test(`${title} ${description} ${tags} ${jobTypes}`);
          const score = Math.min(95, 60 + roleHits.length * 8 + skillHits.length * 4);
          return { item, title, company, searchable, roleHits, skillHits, locationMatches, entryLevel, score };
        }).filter(job =>
          job.title && job.company && job.roleHits.length > 0 && job.locationMatches && job.entryLevel &&
          job.score >= 60 && typeof job.item.url === 'string' && /^https:\/\//i.test(job.item.url)
        ).slice(0, 6);
        if (boardJobs.length) {
          sourceUrls = boardJobs.map(job => job.item.url as string);
          rawAnswer = JSON.stringify(boardJobs.map(job => ({
            title: job.title,
            company: job.company,
            matchScore: job.score,
            matchingSkills: job.skillHits,
            missingSkills: [],
            reason: 'The public job-board listing identifies this as an entry-level opportunity; review the employer page for full requirements.',
            applyLink: job.item.url,
            source: 'Arbeitnow public job board',
          })));
          providerUsed = 'Arbeitnow public job board';
        } else {
          const totalListings = (boardData.data || []).length;
          console.info('Arbeitnow API responded successfully but no listings passed verification filters.', {
            totalListings,
            targetRole,
            location,
            experienceLevel,
          });
          // Second keyless source: Remotive publishes real remote vacancies with direct job URLs.
          // Its candidate location field is checked before showing a listing to an India-based user.
          try {
            const remotiveUrl = new URL('https://remotive.com/api/remote-jobs');
            remotiveUrl.searchParams.set('search', targetRole);
            const remoteResponse = await fetch(remotiveUrl.toString(), {
              headers: { Accept: 'application/json' },
              signal: AbortSignal.timeout(15000),
            });
            if (!remoteResponse.ok) throw new Error(`Remotive HTTP ${remoteResponse.status}`);
            const remoteData = await remoteResponse.json() as {
              jobs?: Array<{
                title?: string; company_name?: string; description?: string; url?: string;
                candidate_required_location?: string; tags?: string[]; job_type?: string;
              }>;
            };
            const remoteJobs = (remoteData.jobs || []).map(item => {
              const title = String(item.title || '');
              const company = String(item.company_name || '');
              const description = String(item.description || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;|&amp;|&#39;|&quot;/g, ' ').replace(/\\s+/g, ' ').trim();
              const tags = Array.isArray(item.tags) ? item.tags.join(' ') : '';
              const searchable = `${title} ${description} ${tags} ${item.job_type || ''}`.toLowerCase();
              const roleHits = roleTerms.filter(term => searchable.includes(term));
              const skillHits = skills.filter(skill => searchable.includes(skill.toLowerCase()));
              const candidateLocation = String(item.candidate_required_location || '').toLowerCase();
              const locationMatches = normalizedLocation === 'india'
                ? /india|worldwide|anywhere|asia|all countries/i.test(candidateLocation)
                : candidateLocation.includes(normalizedLocation) || /worldwide|anywhere|all countries/i.test(candidateLocation);
              const entryLevel = experienceLevel === 'Any experience level' ||
                entryLevelPattern.test(`${title} ${description} ${tags} ${item.job_type || ''}`);
              const score = Math.min(95, 60 + Math.min(roleHits.length, 3) * 8 + Math.min(skillHits.length, 5) * 4);
              return { item, title, company, roleHits, skillHits, locationMatches, entryLevel, score };
            }).filter(job =>
              job.title && job.company && job.roleHits.length > 0 && job.locationMatches &&
              job.entryLevel && job.score >= 60 && typeof job.item.url === 'string' &&
              /^https:\\/\\//i.test(job.item.url)
            ).slice(0, 6);
            if (remoteJobs.length) {
              sourceUrls = remoteJobs.map(job => job.item.url as string);
              rawAnswer = JSON.stringify(remoteJobs.map(job => ({
                title: job.title,
                company: job.company,
                matchScore: job.score,
                matchingSkills: job.skillHits,
                missingSkills: [],
                reason: 'This remote listing names the candidate locations it accepts; confirm the full requirements on the job page.',
                applyLink: job.item.url,
                source: 'Remotive public remote job board',
              })));
              providerUsed = 'Remotive public job board';
            } else {
              console.info('Remotive API responded but no listings passed role, location, and experience checks.', {
                totalListings: (remoteData.jobs || []).length, targetRole, location, experienceLevel,
              });
            }
          } catch (remoteError) {
            console.warn('Remotive public job-board fallback failed:', remoteError instanceof Error ? remoteError.message : String(remoteError));
          }
          if (!rawAnswer.trim()) {
            return noResults(
              res,
              'AI providers are unavailable, and the public job boards did not return a listing that could be verified for this role, location, and experience level. Try a broader role or choose “Any experience level”.'
            );
          }
        }
      } catch (error) {
        console.error('Public job-board fallback failed:', error instanceof Error ? error.message : String(error));
      }
    }

    if (!rawAnswer.trim()) {
      console.error('Job scan unavailable: all configured providers failed or no fallback keys are configured.', { gemini: geminiFailure, groqConfigured: Boolean(groqKey), openaiConfigured: Boolean(openaiKey), openRouterConfigured: Boolean(process.env.OPENROUTER_API_KEY) });
      return fail(res, 503, 'AI job scanning is temporarily unavailable. Please try again in a moment.');
    }

    let parsed: unknown;
    try { parsed = JSON.parse(cleanJson(rawAnswer)); }
    catch {
      console.error(`${providerUsed} returned an unreadable job list.`);
      return fail(res, 502, 'We could not process the job scan. Please try again.');
    }
    if (!Array.isArray(parsed)) {
      console.error(`${providerUsed} returned an invalid job list.`);
      return fail(res, 502, 'We could not process the job scan. Please try again.');
    }

    const groundedUrls = new Set(sourceUrls.filter(url => /^https:\/\//i.test(url)));
    const jobs = (parsed as unknown[]).filter((item): item is RawJob => Boolean(item) && typeof item === 'object')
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
        source: String(job.source || `Web search via ${providerUsed}`).slice(0, 100),
      }));
    return res.status(200).json({
      jobs, demoMode: false,
      message: jobs.length
        ? `${providerUsed} searched the web and found ${jobs.length} source-verified job match(es).`
        : `${providerUsed} could not verify current job detail pages with direct application links. Try a broader role or location.`,
    });
  } catch (error) {
    console.error('Gemini job discovery failed:', error);
    if (error instanceof Error && error.name === 'TimeoutError') return fail(res, 504, 'Gemini web search timed out. Please try again.');
    console.error('Unexpected job-scan failure:', error);
    return fail(res, 503, 'AI job scanning is temporarily unavailable. Please try again in a moment.');
  }
}
