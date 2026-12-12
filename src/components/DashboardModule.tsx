import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  MessageSquare,
  Search,
  Sparkles,
  Trash2,
  UserCheck,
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
      : SAMPLE_DEMO_ROLES.map((r) => computeWeightedJobMatch(profile, r));

  const sortedPool = [...recommendedPool].sort((a, b) => b.matchPercentage - a.matchPercentage);
  const topMatch = sortedPool[0];
  const skillsPossessed = profile.skills.length;
  const beginnerSkillsCount = profile.skills.filter((s) => s.proficiency === 'beginner').length;
  const skillsToImprove = (topMatch?.missingSkills.length || 0) + beginnerSkillsCount;

  const activeRoadmap = savedRoadmaps[0];
  const roadmapProgress =
    activeRoadmap && activeRoadmap.stages.length > 0
      ? Math.round((activeRoadmap.completedMilestones.length / activeRoadmap.stages.length) * 100)
      : 0;

  const handleHomeSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = homeQuery.trim();
    if (!clean) {
      onNavigate('search');
      return;
    }
    onSearchFromHome(clean);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Main Home Screen Search Bar */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-slate-900 dark:text-white">
              Search Jobs, Career Paths, or Ask AI
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enter any job title to run an instant skill comparison, or send any career question straight to the AI chatbox.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenChatbox}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Open AI Chatbox</span>
          </button>
        </div>

        <form onSubmit={handleHomeSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={homeQuery}
              onChange={(e) => setHomeQuery(e.target.value)}
              placeholder="Search Software Developer, Data Analyst, Cybersecurity, Government Jobs, or any career question..."
              maxLength={160}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>Search Role</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const q = homeQuery.trim();
                if (q) {
                  onAskAiFromHome(q);
                } else {
                  onOpenChatbox();
                }
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-violet-500 text-sm font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <MessageSquare className="w-4 h-4" />
              <span>Ask AI</span>
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Popular searches:</span>
          {POPULAR_SEARCH_ROLES.slice(0, 6).map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => onSearchFromHome(role)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] text-xs text-slate-700 dark:text-slate-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300 transition-colors whitespace-nowrap"
            >
              {role}
            </button>
          ))}
        </div>
      </section>

      {/* Hero Overview Banner */}
      <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-2">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {profile.highestQualification || 'Education'} ·{' '}
                {profile.city ? `${profile.city}, ${profile.country}` : 'Global Career Workspace'}
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-white tracking-tight text-balance">
                Welcome back, {profile.fullName || 'Career Explorer'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                Track weighted role matches, inspect skill gaps, and follow verified learning roadmaps tailored to your background.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('eligibility')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                <span>Analyze Job Eligibility</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('resources')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:border-violet-500 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                <span>Open RESOURCES Roadmap</span>
              </button>
              {!isSignedIn && (
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-violet-700 dark:text-violet-300 hover:underline whitespace-nowrap"
                >
                  <span>Sign in with Google to sync to cloud</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-4 relative min-h-[180px] bg-slate-900">
            <img
              src="/src/assets/images/career_hero_abstract_1796996977931.jpg"
              alt="Architectural upward navigation planes"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent flex items-end p-5">
              <div className="text-xs text-slate-200">
                <div className="font-medium">
                  {aiRoles.length > 0 ? 'Live AI Career Guidance' : 'Sample Demo Baseline'}
                </div>
                <div className="text-slate-400">Weighted scoring across 4 pillars</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Required Dashboard KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('eligibility')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 hover:border-violet-500/60 transition-colors space-y-2"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Total Recommended Jobs
          </div>
          <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white">
            {sortedPool.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            {aiRoles.length > 0 ? 'AI-analyzed roles' : 'Sample demo roles (run AI to refresh)'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => topMatch && onInspectGap(topMatch)}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 hover:border-violet-500/60 transition-colors space-y-2"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Best Job Match</div>
          <div className="font-mono-num text-2xl font-semibold text-emerald-600 dark:text-emerald-400">
            {topMatch ? `${topMatch.matchPercentage}%` : '—'}
          </div>
          <div className="text-xs text-slate-700 dark:text-slate-300 truncate">
            {topMatch ? topMatch.jobTitle : 'Complete profile to compute match'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('skills')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 hover:border-violet-500/60 transition-colors space-y-2"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Skills Possessed</div>
          <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white">
            {skillsPossessed}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            In your assessment inventory
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('gap')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 hover:border-violet-500/60 transition-colors space-y-2"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Skills to Improve</div>
          <div className="font-mono-num text-2xl font-semibold text-amber-600 dark:text-amber-400">
            {skillsToImprove}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Missing or beginner-level skills for top role
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('resources')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 hover:border-violet-500/60 transition-colors space-y-2"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Learning Roadmap Progress
          </div>
          <div className="font-mono-num text-2xl font-semibold text-violet-600 dark:text-violet-400">
            {activeRoadmap ? `${roadmapProgress}%` : '0%'}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {activeRoadmap ? activeRoadmap.targetRole : 'No active roadmap yet'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('search')}
          className="text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 hover:border-violet-500/60 transition-colors space-y-2"
        >
          <div className="text-xs text-slate-500 dark:text-slate-400">Recent Job Searches</div>
          <div className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white">
            {recentSearches.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
            {recentSearches[0] ? `Latest: ${recentSearches[0].queryTitle}` : 'Search any role title'}
          </div>
        </button>
      </div>

      {/* Main Content Split: Best Match + Saved Jobs & Roadmaps */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Top Role Snapshot
            </h3>
            <button
              type="button"
              onClick={() => topMatch && onInspectGap(topMatch)}
              className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
            >
              Inspect Gap
            </button>
          </div>

          {topMatch ? (
            <div className="flex flex-col sm:flex-row items-center gap-5">
              <MatchDonutChart percentage={topMatch.matchPercentage} size={116} />
              <div className="space-y-2 text-center sm:text-left">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {topMatch.industry}
                </div>
                <div className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {topMatch.jobTitle}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {topMatch.eligibilityExplanation}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Add your profile and skills to see matches.</p>
          )}

          {!profile.profileCompleted && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <UserCheck className="w-4 h-4 text-violet-500 shrink-0" />
                <span>Finish your multi-step profile for sharper results.</span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline whitespace-nowrap"
              >
                Edit Profile
              </button>
            </div>
          )}
        </div>

        {/* Saved Jobs & Saved Roadmaps */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-violet-500" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Saved Jobs ({savedJobs.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('eligibility')}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
              >
                Browse Matches
              </button>
            </div>

            {savedJobs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No saved roles yet. Bookmark roles from AI Eligibility Analysis or Job Search.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {savedJobs.map((job) => (
                  <div
                    key={job.id}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <button
                      type="button"
                      onClick={() => onInspectGap(job)}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="text-sm font-medium text-slate-900 dark:text-white hover:text-violet-600 dark:hover:text-violet-400 truncate">
                        {job.jobTitle}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {job.industry} · {job.missingSkills.length} missing skills
                      </div>
                    </button>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-num text-xs font-semibold text-violet-600 dark:text-violet-400">
                        {job.matchPercentage}%
                      </span>
                      <button
                        type="button"
                        onClick={() => void onRemoveSavedJob(job.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        aria-label={`Remove ${job.jobTitle}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-violet-500" />
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Saved Learning Roadmaps ({savedRoadmaps.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('resources')}
                className="text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
              >
                Create Roadmap
              </button>
            </div>

            {savedRoadmaps.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No saved roadmaps yet. Open RESOURCES to generate a personalized learning path.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {savedRoadmaps.map((rm) => {
                  const pct =
                    rm.stages.length > 0
                      ? Math.round((rm.completedMilestones.length / rm.stages.length) * 100)
                      : 0;
                  return (
                    <div
                      key={rm.id}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenRoadmap(rm)}
                        className="text-left min-w-0 flex-1"
                      >
                        <div className="text-sm font-medium text-slate-900 dark:text-white hover:text-violet-600 dark:hover:text-violet-400 truncate">
                          {rm.targetRole}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {rm.estimatedDuration} · {rm.completedMilestones.length}/{rm.stages.length} stages
                        </div>
                      </button>
                      <span className="font-mono-num text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {pct}%
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
