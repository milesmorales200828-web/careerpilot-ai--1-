import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  MessageCircle,
  Search,
  Sparkles,
  Trash2,
  UserRound,
} from 'lucide-react';
import { POPULAR_SEARCH_ROLES, SAMPLE_DEMO_ROLES } from '../data/sampleData';
import { computeWeightedJobMatch } from '../lib/matching';
import type {
  AppSection,
  GeneratedRoadmap,
  JobRoleGuidance,
  JobSearchRecord,
  UserProfile,
} from '../types/career';
import { MatchDonutChart } from './SkillGapCharts';

interface DashboardModuleProps {
  profile: UserProfile;
  aiRoles: JobRoleGuidance[];
  savedJobs: JobRoleGuidance[];
  savedRoadmaps: GeneratedRoadmap[];
  recentSearches: JobSearchRecord[];
  isSignedIn: boolean;
  onSignIn: () => void;
  onNavigate: (section: AppSection) => void;
  onOpenRoadmap: (roadmap: GeneratedRoadmap) => void;
  onRemoveSavedJob: (jobId: string) => Promise<void>;
  onInspectGap: (job: JobRoleGuidance) => void;
  onSearchFromHome: (query: string) => void;
  onAskAiFromHome: (prompt: string) => void;
  onOpenChatbox: () => void;
}

export function DashboardModule({
  profile,
  aiRoles,
  savedJobs,
  savedRoadmaps,
  recentSearches,
  isSignedIn,
  onSignIn,
  onNavigate,
  onOpenRoadmap,
  onRemoveSavedJob,
  onInspectGap,
  onSearchFromHome,
  onAskAiFromHome,
  onOpenChatbox,
}: DashboardModuleProps) {
  const [homeQuery, setHomeQuery] = useState('');

  const recommendedPool =
    aiRoles.length > 0
      ? aiRoles
      : SAMPLE_DEMO_ROLES.map((role) => computeWeightedJobMatch(profile, role));
  const topMatch = [...recommendedPool].sort(
    (a, b) => b.matchPercentage - a.matchPercentage,
  )[0];

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    const query = homeQuery.trim();
    if (query) onSearchFromHome(query);
    else onNavigate('search');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-8">
      <section className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#0D1326] sm:p-9">
        <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-violet-500/10 blur-3xl" />
        <div className="relative max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3 py-1.5 text-xs font-medium text-violet-700 dark:border-violet-500/20 dark:bg-violet-500/10 dark:text-violet-300">
            <Sparkles className="h-3.5 w-3.5" />
            Your career journey starts here
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-4xl">
              Hi{profile.fullName ? `, ${profile.fullName.split(' ')[0]}` : ''}! What would you like to become?
            </h1>
            <p className="max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">
              Explore careers, understand the skills you need, and get a simple plan to reach your goal.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={homeQuery}
                onChange={(event) => setHomeQuery(event.target.value)}
                placeholder="Try “Software Developer” or “Data Analyst”"
                maxLength={160}
                aria-label="Search for a career or job role"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-[#070B19] dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-violet-500"
            >
              Explore careers <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">Popular:</span>
            {POPULAR_SEARCH_ROLES.slice(0, 4).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => onSearchFromHome(role)}
                className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 transition hover:border-violet-400 hover:text-violet-600 dark:border-slate-700 dark:text-slate-300 dark:hover:text-violet-300"
              >
                {role}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => homeQuery.trim() ? onAskAiFromHome(homeQuery.trim()) : onOpenChatbox()}
            className="inline-flex items-center gap-2 text-sm font-medium text-violet-700 hover:underline dark:text-violet-300"
          >
            <MessageCircle className="h-4 w-4" />
            Not sure what to search? Ask CareerPilot AI
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">Start with these 3 steps</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">You can do them in order. Each step helps you move closer to your career goal.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-400 hover:shadow-md dark:border-slate-800 dark:bg-[#0D1326]"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-300">
              <UserRound className="h-5 w-5" />
            </div>
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              1. Add your profile
              {profile.profileCompleted && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
            </div>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Tell us about your education, interests, and skills.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
              {profile.profileCompleted ? 'View profile' : 'Complete profile'} <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('eligibility')}
            className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-400 hover:shadow-md dark:border-slate-800 dark:bg-[#0D1326]"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="mb-1 text-sm font-semibold text-slate-900 dark:text-white">2. Find your career match</div>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">See which roles match your current skills and what you can improve.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
              Check my matches <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('resources')}
            className="group rounded-2xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-violet-400 hover:shadow-md dark:border-slate-800 dark:bg-[#0D1326]"
          >
            <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="mb-1 text-sm font-semibold text-slate-900 dark:text-white">3. Build a learning plan</div>
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">Get a step-by-step roadmap with learning resources.</p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300">
              Create my roadmap <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </button>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1326] sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Your career match</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">A starting point based on your profile</p>
            </div>
            <button type="button" onClick={() => onNavigate('eligibility')} className="text-xs font-semibold text-violet-600 hover:underline dark:text-violet-300">View all</button>
          </div>
          {topMatch ? (
            <div className="flex flex-col items-center gap-4 sm:flex-row">
              <MatchDonutChart percentage={topMatch.matchPercentage} size={104} />
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <p className="text-xs text-slate-500 dark:text-slate-400">{topMatch.industry}</p>
                <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">{topMatch.jobTitle}</h3>
                <p className="mt-2 line-clamp-3 text-xs leading-5 text-slate-600 dark:text-slate-300">{topMatch.eligibilityExplanation}</p>
                <button type="button" onClick={() => onInspectGap(topMatch)} className="mt-3 text-xs font-semibold text-violet-600 hover:underline dark:text-violet-300">See skills to learn <ArrowRight className="ml-1 inline h-3 w-3" /></button>
                {aiRoles.length === 0 && <p className="mt-2 text-[11px] text-slate-400">Example match — run an AI analysis for personalised results.</p>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">Add your profile and skills to see career matches.</p>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1326] sm:p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">Your saved work</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pick up where you left off</p>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200"><Briefcase className="h-4 w-4 text-violet-500" /> Saved careers</span>
                <button type="button" onClick={() => onNavigate('eligibility')} className="text-xs text-violet-600 hover:underline dark:text-violet-300">{savedJobs.length} · View</button>
              </div>
              {savedJobs.length ? savedJobs.slice(0, 2).map((job) => (
                <div key={job.id} className="flex items-center gap-2 border-t border-slate-100 py-2.5 dark:border-slate-800">
                  <button type="button" onClick={() => onInspectGap(job)} className="min-w-0 flex-1 text-left">
                    <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200">{job.jobTitle}</span>
                    <span className="text-xs text-slate-500">{job.matchPercentage}% match · {job.missingSkills.length} skills to learn</span>
                  </button>
                  <button type="button" onClick={() => void onRemoveSavedJob(job.id)} aria-label={`Remove ${job.jobTitle}`} className="rounded-lg p-2 text-slate-400 hover:text-rose-500"><Trash2 className="h-4 w-4" /></button>
                </div>
              )) : <p className="text-xs text-slate-500">Save a career match to find it here later.</p>}
            </div>
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200"><BookOpen className="h-4 w-4 text-emerald-500" /> Learning plans</span>
                <button type="button" onClick={() => onNavigate('resources')} className="text-xs text-violet-600 hover:underline dark:text-violet-300">{savedRoadmaps.length} · View</button>
              </div>
              {savedRoadmaps.length ? savedRoadmaps.slice(0, 2).map((roadmap) => {
                const progress = roadmap.stages.length ? Math.round((roadmap.completedMilestones.length / roadmap.stages.length) * 100) : 0;
                return (
                  <button key={roadmap.id} type="button" onClick={() => onOpenRoadmap(roadmap)} className="flex w-full items-center justify-between gap-3 border-t border-slate-100 py-2.5 text-left dark:border-slate-800">
                    <span className="min-w-0"><span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200">{roadmap.targetRole}</span><span className="text-xs text-slate-500">{roadmap.completedMilestones.length} of {roadmap.stages.length} steps completed</span></span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">{progress}%</span>
                  </button>
                );
              }) : <p className="text-xs text-slate-500">Create a learning plan to keep your next steps in one place.</p>}
            </div>
          </div>
        </div>
      </section>

      {!isSignedIn && (
        <div className="flex flex-col gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 dark:border-violet-500/20 dark:bg-violet-500/10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Keep your progress safe</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">Sign in with Google to sync your profile, saved careers, and learning plans.</p>
          </div>
          <button type="button" onClick={onSignIn} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-500">Sign in <ArrowRight className="h-3.5 w-3.5" /></button>
        </div>
      )}
      {isSignedIn && recentSearches.length > 0 && (
        <p className="text-center text-xs text-slate-400">Your latest search: {recentSearches[0].queryTitle}</p>
      )}
    </div>
  );
}
