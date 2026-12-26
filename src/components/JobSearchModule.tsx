import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Loader2,
  Search,
} from 'lucide-react';
import { POPULAR_SEARCH_ROLES } from '../data/sampleData';
import { postJson } from '../lib/api';
import { computeWeightedJobMatch, type RawRoleSpec } from '../lib/matching';
import type { JobRoleGuidance, JobSearchRecord, UserProfile } from '../types/career';

type CandidateAssessment = {
  status: 'likely_meeting' | 'likely_not_meeting' | 'needs_review';
  summary: string;
  supportingPoints: string[];
  concerns: string[];
  missingInformation: string[];
  disclaimer: string;
};

interface JobSearchModuleProps {
  profile: UserProfile;
  recentSearches: JobSearchRecord[];
  activeSearchResult: JobRoleGuidance | null;
  pendingSearchQuery?: string | null;
  onClearPendingSearch?: () => void;
  onSetSearchResult: (role: JobRoleGuidance) => void;
  onClearSearchResult?: () => void;
  onRecordSearch: (queryTitle: string, role: JobRoleGuidance) => Promise<void>;
  savedJobIds: Set<string>;
  onToggleSaveJob: (job: JobRoleGuidance) => Promise<void>;
  onInspectGap: (job: JobRoleGuidance) => void;
  onBuildRoadmap: (roleTitle: string) => void;
}

export function JobSearchModule({
  profile,
  recentSearches,
  activeSearchResult,
  pendingSearchQuery,
  onClearPendingSearch,
  onSetSearchResult,
  onClearSearchResult,
  onRecordSearch,
  savedJobIds,
  onToggleSaveJob,
  onInspectGap,
  onBuildRoadmap,
}: JobSearchModuleProps) {
  const [queryInput, setQueryInput] = useState(pendingSearchQuery || activeSearchResult?.jobTitle || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationAnswers, setVerificationAnswers] = useState<Record<string, string>>({});
  const [assessments, setAssessments] = useState<Record<string, CandidateAssessment>>({});
  const [assessmentLoading, setAssessmentLoading] = useState<string | null>(null);

  const evaluateCandidateAnswers = async (role: JobRoleGuidance) => {
    setAssessmentLoading(role.id);
    setError(null);
    try {
      const answers = (role.verificationQuestions || []).map((_, index) => verificationAnswers[role.id + ':' + index] || '');
      const data = await postJson<{ assessment?: CandidateAssessment; error?: string }>('/api/ai/verify-job', {
        jobTitle: role.jobTitle,
        questions: role.verificationQuestions || [],
        answers,
      });
      if (!data.assessment) throw new Error(data.error || 'Could not assess these answers.');
      setAssessments((current) => ({ ...current, [role.id]: data.assessment! }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to assess your answers.');
    } finally {
      setAssessmentLoading(null);
    }
  };

  const runSearch = async (targetTitle: string) => {
    const clean = targetTitle.trim();
    if (clean.length < 2) {
      setError('Enter a job title of at least 2 characters.');
      return;
    }
    setQueryInput(clean);
    setLoading(true);
    setError(null);
    onClearSearchResult?.();

    try {
      const data = await postJson<{ role?: RawRoleSpec; error?: string; providersUsed?: string[]; providersFailed?: string[]; consensus?: 'four-provider' | 'multi-provider' | 'single-provider' }>('/api/ai/job-search', {
        queryTitle: clean,
        profile,
      });
      if (!data.role) {
        throw new Error(data.error || 'Failed to analyze job role.');
      }
      const computed = {
        ...computeWeightedJobMatch(profile, data.role),
        providersUsed: data.providersUsed || [],
        providersFailed: data.providersFailed || [],
        providerConsensus: data.consensus || 'single-provider',
      };
      onSetSearchResult(computed);
      await onRecordSearch(clean, computed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete job role search.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pendingSearchQuery && pendingSearchQuery.trim().length >= 2) {
      const target = pendingSearchQuery.trim();
      onClearPendingSearch?.();
      void runSearch(target);
    }
  }, [pendingSearchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(queryInput);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          Search Any Job Role
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Evaluate any career target—compare role responsibilities, qualifications, and skills directly against your profile.
        </p>
      </div>

      {/* Search Bar */}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search any role (e.g., Data Analyst, Cybersecurity Analyst, Accountant, Government Jobs)"
              maxLength={120}
              className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1326] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? 'Analyzing Role...' : 'Analyze Role'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Popular roles:</span>
          {POPULAR_SEARCH_ROLES.map((role) => (
            <button
              key={role}
              type="button"
              disabled={loading}
              onClick={() => void runSearch(role)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] text-xs text-slate-700 dark:text-slate-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
            >
              {role}
            </button>
          ))}
        </div>
      </form>

      {error && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Focused loading state: replaces old results while a role is being analyzed */}
      {loading && (
        <div className="rounded-2xl border border-violet-500/30 bg-violet-50/70 dark:bg-violet-950/20 px-6 py-10 text-center space-y-4">
          <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
            <div className="absolute inset-0 rounded-full border-4 border-violet-200 dark:border-violet-900" />
            <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-violet-600 border-r-violet-400 animate-spin" />
            <Search className="h-6 w-6 text-violet-600 dark:text-violet-300" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">Analyzing {queryInput}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">Checking role requirements and matching skills against your profile…</p>
          </div>
          <div className="mx-auto h-1.5 w-48 overflow-hidden rounded-full bg-violet-100 dark:bg-violet-900/60">
            <div className="h-full w-1/2 rounded-full bg-violet-600 animate-pulse" />
          </div>
        </div>
      )}

      {/* Search Result */}
      {!loading && activeSearchResult ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{activeSearchResult.industry}</span>
                <span aria-hidden="true">·</span>
                <span>AI-Generated Role Guidance</span>
                <span aria-hidden="true">·</span>
                <span>{activeSearchResult.experienceRequirement}</span>
              </div>
              <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-white">
                {activeSearchResult.jobTitle}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                {activeSearchResult.description}
              </p>
            </div>

            <div className="text-left md:text-right shrink-0">
              <div className="font-mono-num text-3xl font-bold text-violet-600 dark:text-violet-400">
                {activeSearchResult.matchPercentage}% Match
              </div>
              <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeSearchResult.breakdown.formulaSummary}
              </div>
              {activeSearchResult.providersUsed && activeSearchResult.providersUsed.length > 0 && (
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                  AI verified by: {activeSearchResult.providersUsed.join(' + ')}
                </div>
              )}
              {activeSearchResult.providersFailed && activeSearchResult.providersFailed.length > 0 && (
                <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                  Unavailable: {activeSearchResult.providersFailed.join(', ')}
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-5 border-t border-slate-100 dark:border-slate-800/80">
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Key Responsibilities
              </h4>
              <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                {activeSearchResult.responsibilities.map((item, idx) => (
                  <li key={idx}>• {item}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Required Qualifications & Profile Fit
              </h4>
              <ul className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                {activeSearchResult.requiredQualifications.map((q, idx) => (
                  <li key={idx}>• {q}</li>
                ))}
              </ul>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 leading-relaxed">
                {activeSearchResult.eligibilityExplanation}
              </p>
            </div>
          </div>

          {activeSearchResult.verificationQuestions && activeSearchResult.verificationQuestions.length > 0 && (
            <section className="pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">A few questions about this job</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Answer only what applies to you. These questions are tailored to this role and do not assume you have work experience.</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeSearchResult.verificationQuestions.map((question, index) => {
                  const answerKey = activeSearchResult.id + ':' + index;
                  return (
                    <label key={answerKey} className="block space-y-1.5">
                      <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{index + 1}. {question}</span>
                      <input
                        type="text"
                        value={verificationAnswers[answerKey] || ''}
                        onChange={(event) => setVerificationAnswers((current) => ({ ...current, [answerKey]: event.target.value }))}
                        placeholder="Your answer (or Not applicable)"
                        maxLength={300}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                      />
                    </label>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Your answers remain in this screen for this session. Check the exact vacancy notice before treating any requirement as official.</p>

                  <button
                    type="button"
                    disabled={assessmentLoading === activeSearchResult.id || activeSearchResult.verificationQuestions.some((_, index) => !(verificationAnswers[activeSearchResult.id + ':' + index] || '').trim())}
                    onClick={() => void evaluateCandidateAnswers(activeSearchResult)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium"
                  >
                    {assessmentLoading === activeSearchResult.id ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Review My Answers
                  </button>
                  {assessments[activeSearchResult.id] && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Preliminary result: {assessments[activeSearchResult.id].status === 'likely_meeting' ? 'Likely meets the answers reviewed' : assessments[activeSearchResult.id].status === 'likely_not_meeting' ? 'Possible requirement gap' : 'Needs manual review'}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{assessments[activeSearchResult.id].summary}</p>
                      {assessments[activeSearchResult.id].supportingPoints.length > 0 && <p className="text-emerald-700 dark:text-emerald-400">Supporting details: {assessments[activeSearchResult.id].supportingPoints.join(' · ')}</p>}
                      {assessments[activeSearchResult.id].concerns.length > 0 && <p className="text-rose-700 dark:text-rose-400">Concerns: {assessments[activeSearchResult.id].concerns.join(' · ')}</p>}
                      {assessments[activeSearchResult.id].missingInformation.length > 0 && <p className="text-amber-700 dark:text-amber-400">Still needed: {assessments[activeSearchResult.id].missingInformation.join(' · ')}</p>}
                      <p className="text-slate-500 dark:text-slate-400">{assessments[activeSearchResult.id].disclaimer}</p>
                    </div>
                  )}

            </section>
          )}

          {/* Skills Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-5 border-t border-slate-100 dark:border-slate-800/80 text-xs">
            <div className="space-y-2">
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                Skills Already Possessed ({activeSearchResult.matchingSkills.length})
              </div>
              {activeSearchResult.matchingSkills.length === 0 ? (
                <p className="text-slate-500">None detected in your profile yet.</p>
              ) : (
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {activeSearchResult.matchingSkills.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-rose-700 dark:text-rose-400">
                Missing Skills ({activeSearchResult.missingSkills.length})
              </div>
              {activeSearchResult.missingSkills.length === 0 ? (
                <p className="text-slate-500">No missing technical skills identified.</p>
              ) : (
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {activeSearchResult.missingSkills.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2">
              <div className="font-semibold text-amber-700 dark:text-amber-400">
                Needs Assessment ({activeSearchResult.unassessedSkills.length})
              </div>
              {activeSearchResult.unassessedSkills.length === 0 ? (
                <p className="text-slate-500">All matched skills are intermediate or advanced.</p>
              ) : (
                <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                  {activeSearchResult.unassessedSkills.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Priority Learning Plan & Why Each Missing Skill Matters */}
          {activeSearchResult.priorityLearningPlan && activeSearchResult.priorityLearningPlan.length > 0 && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Priority Skills to Learn & Why Each Matters
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {activeSearchResult.priorityLearningPlan.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium text-slate-900 dark:text-white">
                        {idx + 1}. {item.skill}
                      </span>
                      <span className="text-xs font-medium text-violet-600 dark:text-violet-400">
                        {item.priority} Priority
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.whyItMatters}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Personalized Preparation Plan */}
          {activeSearchResult.preparationPlan && activeSearchResult.preparationPlan.length > 0 && (
            <div className="pt-5 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Personalized Preparation Plan
              </h4>
              <ol className="space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                {activeSearchResult.preparationPlan.map((step, i) => (
                  <li key={i}>
                    <span className="font-mono-num text-violet-600 dark:text-violet-400 mr-2">
                      {i + 1}.
                    </span>
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {activeSearchResult.disclaimer}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void onToggleSaveJob(activeSearchResult)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  savedJobIds.has(activeSearchResult.id)
                    ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-violet-500'
                }`}
              >
                {savedJobIds.has(activeSearchResult.id) ? (
                  <BookmarkCheck className="w-3.5 h-3.5" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                <span>{savedJobIds.has(activeSearchResult.id) ? 'Saved' : 'Save Role'}</span>
              </button>

              <button
                type="button"
                onClick={() => onInspectGap(activeSearchResult)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500 transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Open Skill Gap</span>
              </button>

              <button
                type="button"
                onClick={() => onBuildRoadmap(activeSearchResult.jobTitle)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Generate Roadmap in RESOURCES</span>
              </button>
            </div>
          </div>
        </div>
      ) : !loading ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-8 text-center space-y-2">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            Search any profession above to see a full skill comparison & preparation plan
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Try Data Analyst, Software Developer, Mechanical Engineer, Accountant, or Government Jobs.
          </p>
        </div>
      ) : null}

      {/* Recent Searches */}
      {recentSearches.length > 0 && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recent Job Searches
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {recentSearches.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="py-2.5 flex items-center justify-between gap-4 text-xs"
              >
                <button
                  type="button"
                  onClick={() => void runSearch(item.queryTitle)}
                  className="font-medium text-slate-800 dark:text-slate-200 hover:text-violet-600 dark:hover:text-violet-400 text-left"
                >
                  {item.queryTitle}
                </button>
                <div className="flex items-center gap-3 font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                  <span>{item.matchPercentage}% match</span>
                  <span aria-hidden="true">·</span>
                  <span>{item.missingCount} missing skills</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
