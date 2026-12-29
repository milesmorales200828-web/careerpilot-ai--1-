import { useEffect, useMemo, useState } from 'react';
import { Bell, BriefcaseBusiness, ExternalLink, Filter, LoaderCircle, MapPin, Sparkles, X } from 'lucide-react';

export interface JobAlert {
  title: string; company: string; matchScore: number; matchingSkills: string[];
  missingSkills: string[]; reason: string; applyLink: string; source: string;
}

interface JobAlertsPanelProps {
  open: boolean; onClose: () => void; jobs: JobAlert[]; loading: boolean;
  demoMode: boolean; message: string;
  initialTargetRole: string; initialLocation: string; skills: string[];
  onScan: (targetRole: string, location: string, experienceLevel: string) => void;
}

export function JobAlertsPanel({ open, onClose, jobs, loading, demoMode, message, initialTargetRole, initialLocation, skills, onScan }: JobAlertsPanelProps) {
  const [filter, setFilter] = useState<'all' | 'strong' | 'good'>('all');
  const [targetRole, setTargetRole] = useState(initialTargetRole);
  const [location, setLocation] = useState(initialLocation);
  const [experienceLevel, setExperienceLevel] = useState('Fresher / Entry-level');
  useEffect(() => { if (initialTargetRole) setTargetRole(initialTargetRole); }, [initialTargetRole]);
  useEffect(() => { if (initialLocation) setLocation(initialLocation); }, [initialLocation]);
  const visibleJobs = useMemo(() => jobs.filter((job) =>
    filter === 'all' || (filter === 'strong' ? job.matchScore >= 80 : job.matchScore >= 60 && job.matchScore < 80)
  ), [jobs, filter]);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="AI Job Alerts">
      <button type="button" aria-label="Close job alerts" onClick={onClose} className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm" />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-6xl flex-col border-l border-slate-200 bg-slate-50 shadow-2xl dark:border-slate-800 dark:bg-[#080D1D]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-600/20"><Bell className="h-5 w-5" /></span>
            <div><h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">AI Job Alerts</h2><p className="text-xs text-slate-500 dark:text-slate-400">Personalised fresher opportunities</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-xl p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="max-h-[56vh] w-full shrink-0 overflow-y-auto border-b border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-[#0B1225] lg:max-h-none lg:w-[410px] lg:border-b-0 lg:border-r lg:dark:border-slate-800">
          <div className="mb-4 flex items-center gap-2 text-xs font-medium text-violet-700 dark:text-violet-300"><Sparkles className="h-4 w-4" /> AI-powered web discovery and skill matching</div>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Target job role
              <input value={targetRole} onChange={(event) => setTargetRole(event.target.value)} placeholder="e.g. Software Tester" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">Preferred location
              <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Vijayawada, India or Remote" className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
            </label>
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 sm:col-span-2">Experience level
              <select value={experienceLevel} onChange={(event) => setExperienceLevel(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                <option>Fresher / Entry-level</option><option>Internship</option><option>0–2 years</option><option>Any experience level</option>
              </select>
            </label>
          </div>
          <div className="mb-4 rounded-xl bg-slate-50 px-3 py-2.5 dark:bg-slate-900/70">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Matching against profile skills ({skills.length})</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{skills.length ? skills.join(' · ') : 'No skills added yet. Add skills in Skill Assessment first.'}</p>
          </div>
          <button type="button" onClick={() => onScan(targetRole.trim(), location.trim(), experienceLevel)} disabled={loading || !targetRole.trim() || !location.trim() || !skills.length} className="flex w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-600/20 transition hover:brightness-110 disabled:cursor-wait disabled:opacity-70">
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <BriefcaseBusiness className="h-4 w-4" />}
            {loading ? 'Searching live job listings...' : 'Scan Jobs Now'}
          </button>
          {message && <p className={`mt-3 rounded-lg px-3 py-2 text-xs leading-relaxed ${message.toLowerCase().includes('failed') || message.toLowerCase().includes('error') || message.toLowerCase().includes('missing') ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800/70 dark:text-slate-300'}`}>{message}</p>}
          {demoMode && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">Demo samples only — these are not verified live vacancies.</p>}
          <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400"><span>{jobs.length} matched {jobs.length === 1 ? 'role' : 'roles'}</span><span>Minimum match: 60%</span></div>
        </div>

        </div>
        <section className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between gap-3 px-5 pt-4 sm:px-6">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300"><Filter className="h-3.5 w-3.5" /> Filter matches</div>
          <div className="flex rounded-lg bg-slate-200/80 p-1 dark:bg-slate-800">
            {(['all', 'strong', 'good'] as const).map((key) => <button key={key} type="button" onClick={() => setFilter(key)} className={`rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${filter === key ? 'bg-white text-violet-700 shadow-sm dark:bg-slate-700 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>{key === 'all' ? 'All' : key === 'strong' ? '80%+' : '60–79%'}</button>)}
          </div>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-5 sm:p-6">
          {visibleJobs.length === 0 && !loading && <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-[#0D1326]"><BriefcaseBusiness className="mx-auto h-9 w-9 text-slate-400" /><p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">{jobs.length ? 'No jobs in this filter' : 'Ready to find your next opportunity?'}</p><p className="mt-1 text-xs leading-relaxed text-slate-500">{jobs.length ? 'Choose another match range to see more roles.' : 'Run a scan to compare live job listings with your profile skills.'}</p></div>}
          {visibleJobs.map((job, index) => {
            const safeLink = /^https:\/\//i.test(job.applyLink);
            const scoreTone = job.matchScore >= 80 ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-500/10' : 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-500/10';
            return (
              <article key={job.applyLink + index} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-violet-300 dark:border-slate-800 dark:bg-[#0D1326] dark:hover:border-violet-700 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><h3 className="font-display text-sm font-bold leading-snug text-slate-900 dark:text-white sm:text-base">{job.title}</h3><p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">{job.company}</p></div>
                  <span className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs font-extrabold ${scoreTone}`}>{job.matchScore}% Match</span>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={`h-full rounded-full ${job.matchScore >= 80 ? 'bg-emerald-500' : 'bg-amber-500'}`} style={{ width: `${Math.max(0, Math.min(100, job.matchScore))}%` }} /></div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{job.reason}</p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">Skills you have</p><div className="flex flex-wrap gap-1.5">{job.matchingSkills.length ? job.matchingSkills.map((skill) => <span key={skill} className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{skill}</span>) : <span className="text-xs text-slate-400">No direct skill overlap listed</span>}</div></div>
                  <div><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">Skills to develop</p><div className="flex flex-wrap gap-1.5">{job.missingSkills.length ? job.missingSkills.map((skill) => <span key={skill} className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{skill}</span>) : <span className="text-xs text-slate-400">No key gaps identified</span>}</div></div>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-400"><MapPin className="h-3 w-3" /> {job.source}</span>
                  {safeLink ? <a href={job.applyLink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-2.5 text-xs font-bold text-white transition hover:bg-violet-500">Apply Now <ExternalLink className="h-3.5 w-3.5" /></a> : <span className="text-xs text-slate-400">Application link unavailable</span>}
                </div>
              </article>
            );
          })}
        </div>
        </section>
        </div>
      </aside>
    </div>
  );
}
