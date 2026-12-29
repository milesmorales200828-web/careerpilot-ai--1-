import { Bell, BriefcaseBusiness, ExternalLink, LoaderCircle, X } from 'lucide-react';

export interface JobAlert {
  title: string; company: string; matchScore: number; matchingSkills: string[];
  missingSkills: string[]; reason: string; applyLink: string; source: string;
}

interface JobAlertsPanelProps {
  open: boolean; onClose: () => void; jobs: JobAlert[]; loading: boolean;
  demoMode: boolean; message: string; onScan: () => void;
}

export function JobAlertsPanel({ open, onClose, jobs, loading, demoMode, message, onScan }: JobAlertsPanelProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70]">
      <button type="button" aria-label="Close job alerts" onClick={onClose} className="absolute inset-0 bg-slate-950/50 backdrop-blur-[2px]" />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-xl flex-col border-l border-slate-200 bg-slate-50 shadow-2xl dark:border-slate-800 dark:bg-[#080D1D]">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300"><Bell className="h-5 w-5" /></span>
            <div><h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">AI Job Alerts</h2><p className="text-xs text-slate-500 dark:text-slate-400">Fresher roles matched to your skills</p></div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800"><X className="h-5 w-5" /></button>
        </div>
        <div className="border-b border-slate-200 p-5 dark:border-slate-800">
          <button type="button" onClick={onScan} disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-wait disabled:opacity-70">
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <BriefcaseBusiness className="h-4 w-4" />}
            {loading ? 'AI Agent scanning live LinkedIn & job feeds...' : 'Scan Jobs Now'}
          </button>
          {message && <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">{message}</p>}
          {demoMode && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">Demo samples shown — these are not verified live vacancies.</p>}
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {jobs.length === 0 && !loading && <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-700"><BriefcaseBusiness className="mx-auto h-8 w-8 text-slate-400" /><p className="mt-3 text-sm font-medium text-slate-700 dark:text-slate-200">No matching jobs yet</p><p className="mt-1 text-xs text-slate-500">Run a scan to look for roles with at least a 60% skill match.</p></div>}
          {jobs.map((job, index) => (
            <article key={job.applyLink + index} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-[#0D1326]">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0"><h3 className="font-semibold text-slate-900 dark:text-white">{job.title}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{job.company}</p></div>
                <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{job.matchScore}% Match</span>
              </div>
              <p className="mt-3 text-sm leading-5 text-slate-600 dark:text-slate-300">{job.reason}</p>
              <div className="mt-3"><p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Matching skills</p><div className="flex flex-wrap gap-1.5">{job.matchingSkills.map((skill) => <span key={skill} className="rounded-full bg-emerald-50 px-2 py-1 text-[11px] text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">{skill}</span>)}</div></div>
              {job.missingSkills.length > 0 && <div className="mt-3"><p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Skills to build</p><div className="flex flex-wrap gap-1.5">{job.missingSkills.map((skill) => <span key={skill} className="rounded-full bg-amber-50 px-2 py-1 text-[11px] text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">{skill}</span>)}</div></div>}
              <div className="mt-4 flex items-center justify-between gap-3"><span className="truncate text-[10px] text-slate-400">{job.source}</span><a href={job.applyLink} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-500">Apply Now <ExternalLink className="h-3.5 w-3.5" /></a></div>
            </article>
          ))}
        </div>
      </aside>
    </div>
  );
}
