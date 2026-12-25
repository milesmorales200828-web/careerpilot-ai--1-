import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Info,
  Loader2,
  Search,
} from 'lucide-react';
import { SAMPLE_DEMO_ROLES } from '../data/sampleData';
import { postJson } from '../lib/api';
import { computeWeightedJobMatch, type RawRoleSpec } from '../lib/matching';
import type { JobRoleGuidance, UserProfile } from '../types/career';

type CandidateAssessment = {
  status: 'likely_meeting' | 'likely_not_meeting' | 'needs_review';
  summary: string;
  supportingPoints: string[];
  concerns: string[];
  missingInformation: string[];
  disclaimer: string;
};

interface EligibilityModuleProps {
  profile: UserProfile;
  aiRoles: JobRoleGuidance[];
  onSetAiRoles: (roles: JobRoleGuidance[]) => void;
  savedJobIds: Set<string>;
  onToggleSaveJob: (job: JobRoleGuidance) => Promise<void>;
  onInspectGap: (job: JobRoleGuidance) => void;
  onBuildRoadmap: (roleTitle: string) => void;
}

export function EligibilityModule({
  profile,
  aiRoles,
  onSetAiRoles,
  savedJobIds,
  onToggleSaveJob,
  onInspectGap,
  onBuildRoadmap,
}: EligibilityModuleProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [industryFilter, setIndustryFilter] = useState<string>('All');
  const [jobTitleInput, setJobTitleInput] = useState('');
  const [verificationAnswers, setVerificationAnswers] = useState<Record<string, string>>({});
  const [assessments, setAssessments] = useState<Record<string, CandidateAssessment>>({});
  const [assessmentLoading, setAssessmentLoading] = useState<string | null>(null);

  const sampleComputed = useMemo(
    () => SAMPLE_DEMO_ROLES.map((r) => computeWeightedJobMatch(profile, r)),
    [profile],
  );

  const displayedRoles = useMemo(() => {
    const base = aiRoles.length > 0 ? aiRoles : sampleComputed;
    const filtered =
      industryFilter === 'All'
        ? base
        : base.filter((r) => r.industry === industryFilter);
    return [...filtered].sort((a, b) => b.matchPercentage - a.matchPercentage);
  }, [aiRoles, sampleComputed, industryFilter]);

  const industries = useMemo(() => {
    const base = aiRoles.length > 0 ? aiRoles : sampleComputed;
    return ['All', ...Array.from(new Set(base.map((r) => r.industry)))];
  }, [aiRoles, sampleComputed]);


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

  const runJobFirstSearch = async (event: React.FormEvent) => {
    event.preventDefault();
    const queryTitle = jobTitleInput.trim();
    if (queryTitle.length < 2) {
      setError('Enter a job title with at least 2 characters.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await postJson<{ role?: RawRoleSpec; error?: string }>('/api/ai/job-search', {
        queryTitle,
        profile,
      });
      if (!data.role) throw new Error(data.error || 'Unable to identify this job role.');
      const role = computeWeightedJobMatch(profile, data.role);
      onSetAiRoles([role]);
      setIndustryFilter('All');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze this job title.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Start with Your Target Job
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Choose a job title first. CareerPilot will identify its requirements before asking you for relevant details.
          </p>
        </div>

        <span className="text-xs text-slate-500 dark:text-slate-400">No full profile form is required to begin.</span>
      </div>

      <form onSubmit={runJobFirstSearch} className="rounded-xl border border-violet-200 dark:border-violet-900/60 bg-white dark:bg-[#0D1326] p-4 sm:p-5 flex flex-col sm:flex-row gap-3">
        <input
          type="text"
          value={jobTitleInput}
          onChange={(event) => setJobTitleInput(event.target.value)}
          placeholder="Enter a job title (e.g. Data Analyst, Web Developer)"
          maxLength={120}
          className="flex-1 min-w-0 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
        />
        <button type="submit" disabled={loading} className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-medium whitespace-nowrap">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>{loading ? 'Checking Job...' : 'Find Job Requirements'}</span>
        </button>
      </form>

      {/* Transparency & Disclaimer Notice */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] px-4 py-3 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
        <Info className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p>
            {aiRoles.length > 0
              ? 'Showing AI-generated role guidance. Match percentages reflect only the technical and soft skills listed in your profile; education and experience are excluded.'
              : 'Enter a target job title above to identify its requirements first. Sample roles are illustrative examples only.'}
          </p>
          <p className="text-slate-500 dark:text-slate-400">
            Note: Guidance is advisory only and does not represent live job openings or guarantee employment without verified employer requirements.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Industry Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {industries.map((ind) => (
          <button
            key={ind}
            type="button"
            onClick={() => setIndustryFilter(ind)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
              industryFilter === ind
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            {ind}
          </button>
        ))}
      </div>

      {/* Roles List */}
      <div className="space-y-5">
        {displayedRoles.map((role) => {
          const isSaved = savedJobIds.has(role.id);
          return (
            <article
              key={role.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{role.industry}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {role.sourceType === 'sample-demo' ? 'Sample Demo Data' : 'AI Role Guidance'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{role.experienceRequirement}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {role.jobTitle}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                    {role.description}
                  </p>
                </div>

                <div className="flex items-center sm:flex-col sm:items-end justify-between gap-2 shrink-0">
                  <div className="text-right">
                    <div
                      className={`font-mono-num text-2xl font-bold ${
                        role.matchPercentage >= 70
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : role.matchPercentage >= 45
                            ? 'text-violet-600 dark:text-violet-400'
                            : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {role.matchPercentage}% Match
                    </div>
                    <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                      {role.breakdown.formulaSummary}
                    </div>
                  </div>
                </div>
              </div>

              {role.verificationQuestions && role.verificationQuestions.length > 0 && (
                <section className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900 dark:text-white">A few questions about this job</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Answer only what applies to you. These questions are generated for this role; they do not assume you have work experience.</p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {role.verificationQuestions.map((question, index) => {
                      const answerKey = role.id + ':' + index;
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
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Your answers are collected here for this session. Confirm the exact vacancy notice before treating any requirement as an official eligibility rule.</p>

                  <button
                    type="button"
                    disabled={assessmentLoading === role.id || role.verificationQuestions.some((_, index) => !(verificationAnswers[role.id + ':' + index] || '').trim())}
                    onClick={() => void evaluateCandidateAnswers(role)}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium"
                  >
                    {assessmentLoading === role.id ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                    Review My Answers
                  </button>
                  {assessments[role.id] && (
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 p-3 space-y-2 text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Preliminary result: {assessments[role.id].status === 'likely_meeting' ? 'Likely meets the answers reviewed' : assessments[role.id].status === 'likely_not_meeting' ? 'Possible requirement gap' : 'Needs manual review'}
                      </div>
                      <p className="text-slate-700 dark:text-slate-300">{assessments[role.id].summary}</p>
                      {assessments[role.id].supportingPoints.length > 0 && <p className="text-emerald-700 dark:text-emerald-400">Supporting details: {assessments[role.id].supportingPoints.join(' · ')}</p>}
                      {assessments[role.id].concerns.length > 0 && <p className="text-rose-700 dark:text-rose-400">Concerns: {assessments[role.id].concerns.join(' · ')}</p>}
                      {assessments[role.id].missingInformation.length > 0 && <p className="text-amber-700 dark:text-amber-400">Still needed: {assessments[role.id].missingInformation.join(' · ')}</p>}
                      <p className="text-slate-500 dark:text-slate-400">{assessments[role.id].disclaimer}</p>
                    </div>
                  )}

                </section>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                <div className="space-y-2">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                    Existing Matching Skills ({role.matchingSkills.length})
                  </div>
                  {role.matchingSkills.length === 0 ? (
                    <p className="text-slate-500 dark:text-slate-400">No direct matches yet.</p>
                  ) : (
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {role.matchingSkills.map((s) => (
                        <li key={s}>• {s}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-rose-700 dark:text-rose-400">
                    Missing Skills ({role.missingSkills.length})
                  </div>
                  {role.missingSkills.length === 0 ? (
                    <p className="text-slate-500 dark:text-slate-400">All core technical skills covered.</p>
                  ) : (
                    <ul className="space-y-1 text-slate-700 dark:text-slate-300">
                      {role.missingSkills.map((s) => (
                        <li key={s}>• {s}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Required Qualifications & Soft Skills
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                    {role.requiredQualifications.join(' · ')}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Soft skills: {role.requiredSoftSkills.join(', ')}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800/80 text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Eligibility Explanation
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                    {role.eligibilityExplanation}
                  </p>
                </div>

                <div className="space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Recommended Next Steps
                  </div>
                  <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                    {role.recommendedNextSteps.map((step, i) => (
                      <li key={i}>
                        {i + 1}. {step}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {role.disclaimer}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void onToggleSaveJob(role)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      isSaved
                        ? 'border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-violet-500'
                    }`}
                  >
                    {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                    <span>{isSaved ? 'Saved' : 'Save Role'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onInspectGap(role)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500 transition-colors"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Skill Gap View</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onBuildRoadmap(role.jobTitle)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium transition-colors"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Build Roadmap</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
