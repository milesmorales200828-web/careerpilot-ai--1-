import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Code2,
  ExternalLink,
  FolderGit2,
  Loader2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { POPULAR_SEARCH_ROLES } from '../data/sampleData';
import { postJson } from '../lib/api';
import type { GeneratedRoadmap, UserProfile } from '../types/career';

interface ResourcesModuleProps {
  profile: UserProfile;
  initialRoleQuery: string;
  savedRoadmaps: GeneratedRoadmap[];
  activeRoadmap: GeneratedRoadmap | null;
  onSetActiveRoadmap: (roadmap: GeneratedRoadmap) => void;
  onSaveRoadmap: (roadmap: GeneratedRoadmap) => Promise<void>;
  onToggleMilestone: (roadmapId: string, stageId: string) => Promise<void>;
  onDeleteRoadmap: (roadmapId: string) => Promise<void>;
}

const RESOURCE_TYPE_LABELS: Record<string, string> = {
  'free-website': 'Free Website',
  youtube: 'YouTube Tutorial',
  'official-docs': 'Official Docs',
  'free-course': 'Free Course',
  practice: 'Practice Platform',
  'coding-platform': 'Coding Platform',
  'interview-prep': 'Interview Prep',
  'paid-optional': 'Paid Resource',
};

export function ResourcesModule({
  profile,
  initialRoleQuery,
  savedRoadmaps,
  activeRoadmap,
  onSetActiveRoadmap,
  onSaveRoadmap,
  onToggleMilestone,
  onDeleteRoadmap,
}: ResourcesModuleProps) {
  const [roleInput, setRoleInput] = useState(initialRoleQuery || activeRoadmap?.targetRole || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resourceFilter, setResourceFilter] = useState<string>('all');

  useEffect(() => {
    if (initialRoleQuery) {
      setRoleInput(initialRoleQuery);
    }
  }, [initialRoleQuery]);

  const generateRoadmap = async (target: string) => {
    const clean = target.trim();
    if (clean.length < 2) {
      setError('Please enter the job role you want to prepare for.');
      return;
    }
    setRoleInput(clean);
    setLoading(true);
    setError(null);

    try {
      const data = await postJson<{ roadmap?: GeneratedRoadmap; error?: string }>('/api/ai/roadmap', {
        targetRole: clean,
        profile,
      });
      if (!data.roadmap) {
        throw new Error(data.error || 'Failed to generate personalized roadmap.');
      }
      onSetActiveRoadmap(data.roadmap);
      await onSaveRoadmap(data.roadmap);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate roadmap right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void generateRoadmap(roleInput);
  };

  const isSaved = activeRoadmap
    ? savedRoadmaps.some((r) => r.id === activeRoadmap.id)
    : false;

  const freeResources = (activeRoadmap?.resources || []).filter((r) => r.isFree && r.type !== 'paid-optional');
  const paidResources = (activeRoadmap?.resources || []).filter((r) => !r.isFree || r.type === 'paid-optional');
  const filteredFree =
    resourceFilter === 'all'
      ? freeResources
      : freeResources.filter((r) => r.type === resourceFilter);

  const completedCount = activeRoadmap?.completedMilestones?.length || 0;
  const totalStages = activeRoadmap?.stages?.length || 0;
  const progressPct = totalStages > 0 ? Math.round((completedCount / totalStages) * 100) : 0;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
          RESOURCES — Personalized Learning Roadmap
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Choose a suggested career or type any custom role. OpenAI, Groq, OpenRouter, and Gemini race to return the fastest valid roadmap; YouTube videos come only from the YouTube Data API.
        </p>
      </div>

      {/* Role Input Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={roleInput}
            onChange={(e) => setRoleInput(e.target.value)}
            placeholder="Which job do you want to prepare for? (e.g., Data Analyst, Full Stack Developer, Cybersecurity Analyst)"
            maxLength={120}
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{loading ? 'Building Fast Roadmap...' : 'Generate Personalized Roadmap'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 dark:text-slate-400">Quick targets:</span>
          {POPULAR_SEARCH_ROLES.slice(0, 6).map((role) => (
            <button
              key={role}
              type="button"
              disabled={loading}
              onClick={() => void generateRoadmap(role)}
              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300 transition-colors"
            >
              {role}
            </button>
          ))}
        </div>
      </form>

      {/* Saved Roadmaps Switcher */}
      {savedRoadmaps.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">Saved Roadmaps:</span>
          {savedRoadmaps.map((rm) => {
            const active = activeRoadmap?.id === rm.id;
            return (
              <div key={rm.id} className="inline-flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onSetActiveRoadmap(rm)}
                  className={`px-3 py-1.5 rounded-l-lg text-xs font-medium border transition-colors ${
                    active
                      ? 'bg-violet-600 border-violet-600 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] text-slate-700 dark:text-slate-300 hover:border-violet-500'
                  }`}
                >
                  {rm.targetRole}
                </button>
                <button
                  type="button"
                  onClick={() => void onDeleteRoadmap(rm.id)}
                  className="px-2 py-1.5 rounded-r-lg border border-l-0 border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] text-slate-400 hover:text-rose-500"
                  aria-label={`Delete ${rm.targetRole} roadmap`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {activeRoadmap ? (
        <div className="space-y-6">
          {/* Header & Skill Personalization Summary */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Personalized Learning Roadmap</span>
                  <span aria-hidden="true">·</span>
                  <span>Estimated Duration: {activeRoadmap.estimatedDuration}</span>
                </div>
                <h3 className="font-display text-2xl font-semibold text-slate-900 dark:text-white mt-1">
                  {activeRoadmap.targetRole}
                </h3>
                {activeRoadmap.aiProvider && (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                    AI provider used: {activeRoadmap.aiProvider}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <div className="font-mono-num text-lg font-semibold text-violet-600 dark:text-violet-400">
                    {progressPct}% Complete
                  </div>
                  <div className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                    {completedCount} / {totalStages} stages
                  </div>
                </div>
                {!isSaved && (
                  <button
                    type="button"
                    onClick={() => void onSaveRoadmap(activeRoadmap)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>Save Roadmap</span>
                  </button>
                )}
                {isSaved && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    Saved
                  </span>
                )}
              </div>
            </div>

            <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-violet-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 text-xs">
              <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/20 border border-emerald-500/20">
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                  Skipped (Already Mastered)
                </div>
                <p className="text-slate-700 dark:text-slate-300">
                  {activeRoadmap.skippedSkills.length > 0
                    ? activeRoadmap.skippedSkills.join(', ')
                    : 'No skills skipped based on current profile.'}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/20 border border-amber-500/20">
                <div className="font-semibold text-amber-700 dark:text-amber-400 mb-1">
                  Quick Revision Recommended
                </div>
                <p className="text-slate-700 dark:text-slate-300">
                  {activeRoadmap.revisionSkills.length > 0
                    ? activeRoadmap.revisionSkills.join(', ')
                    : 'No beginner-level revisions flagged.'}
                </p>
              </div>

              <div className="p-3.5 rounded-lg bg-violet-50 dark:bg-violet-950/20 border border-violet-500/20">
                <div className="font-semibold text-violet-700 dark:text-violet-400 mb-1">
                  Priority Skills to Learn
                </div>
                <p className="text-slate-700 dark:text-slate-300">
                  {activeRoadmap.skillsToLearn.length > 0
                    ? activeRoadmap.skillsToLearn.join(', ')
                    : 'Core technical mastery & project depth.'}
                </p>
              </div>
            </div>
          </div>

          {/* Beginner-to-Advanced Learning Sequence */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
            <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Beginner-to-Advanced Learning Sequence
            </h4>
            <div className="space-y-3">
              {activeRoadmap.stages.map((stage, idx) => {
                const done = activeRoadmap.completedMilestones.includes(stage.id);
                return (
                  <div
                    key={stage.id}
                    className={`p-4 rounded-xl border transition-colors ${
                      done
                        ? 'border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-950/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#070B19]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <button
                        type="button"
                        onClick={() => void onToggleMilestone(activeRoadmap.id, stage.id)}
                        className="flex items-start gap-3 text-left flex-1"
                      >
                        {done ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <Circle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                        )}
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono-num">Stage 0{idx + 1}</span>
                            <span aria-hidden="true">·</span>
                            <span>{stage.level}</span>
                            <span aria-hidden="true">·</span>
                            <span>{stage.duration}</span>
                            {stage.revisionOnly && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-600 dark:text-amber-400 font-medium">
                                  Revision Track
                                </span>
                              </>
                            )}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {stage.title}
                          </div>
                          <div className="text-xs text-violet-700 dark:text-violet-300">
                            Skills: {stage.skillsCovered.join(', ')}
                          </div>
                          <ul className="pt-1 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                            {stage.objectives.map((obj, i) => (
                              <li key={i}>• {obj}</li>
                            ))}
                          </ul>
                        </div>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Curated Free & Paid Resources */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Free Learning Resources
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Prioritizing free websites, YouTube tutorials, official docs, free courses, and practice platforms.
                </p>
              </div>

              <select
                value={resourceFilter}
                onChange={(e) => setResourceFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Free Resource Types</option>
                <option value="official-docs">Official Documentation</option>
                <option value="free-website">Free Websites</option>
                <option value="youtube">YouTube Tutorials</option>
                <option value="free-course">Free Courses</option>
                <option value="practice">Practice Websites</option>
                <option value="coding-platform">Coding Platforms</option>
                <option value="interview-prep">Interview Prep</option>
              </select>
            </div>

            {filteredFree.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No free resources in this category. Check &quot;All Free Resource Types&quot; or the grounded sources below.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredFree.map((res, idx) => (
                  <a
                    key={idx}
                    href={res.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070B19] hover:border-violet-500 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span>
                          {RESOURCE_TYPE_LABELS[res.type] || res.type} · {res.provider} · Free
                        </span>
                        <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-violet-500 shrink-0" />
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white group-hover:text-violet-600 dark:group-hover:text-violet-400">
                        {res.title}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {res.summary}
                      </p>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{res.url}</div>
                  </a>
                ))}
              </div>
            )}

            {paidResources.length > 0 && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800/80 space-y-3">
                <h5 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Optional Paid Courses & Certifications (Separate from Free Track)
                </h5>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {paidResources.map((res, idx) => (
                    <a
                      key={idx}
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-violet-500 transition-colors flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                          Paid / Optional · {res.provider}
                        </div>
                        <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                          {res.title}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">{res.summary}</p>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-1" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Practical Projects & Interview Preparation */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <FolderGit2 className="w-4 h-4 text-violet-500" />
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Practical Project Ideas
                </h4>
              </div>
              <div className="space-y-3">
                {activeRoadmap.projectIdeas.map((proj, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {proj.title}
                      </span>
                      <span className="text-xs text-violet-600 dark:text-violet-400 font-medium">
                        {proj.difficulty}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {proj.description}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Applies: {proj.skillsApplied.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Code2 className="w-4 h-4 text-violet-500" />
                <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  Interview Preparation Resources
                </h4>
              </div>
              <div className="space-y-3">
                {activeRoadmap.interviewPrep.map((iv, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B19] space-y-1.5"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {iv.topic}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {iv.tips}
                    </p>
                    {iv.resourceUrl && (
                      <a
                        href={iv.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-violet-600 dark:text-violet-400 hover:underline"
                      >
                        <span>{iv.resourceTitle || 'Open resource'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Weekly Learning Schedule */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-violet-500" />
              <h4 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Weekly Learning Schedule
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Timeline</th>
                    <th className="py-2.5 pr-4 font-medium">Focus Topic</th>
                    <th className="py-2.5 pr-4 font-medium">Weekly Pace</th>
                    <th className="py-2.5 font-medium">Target Deliverable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {activeRoadmap.weeklySchedule.map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-3 pr-4 font-mono-num font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {row.weekRange}
                      </td>
                      <td className="py-3 pr-4 text-slate-800 dark:text-slate-200 font-medium">
                        {row.focusTopic}
                      </td>
                      <td className="py-3 pr-4 font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {row.hoursPerWeek}
                      </td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">{row.deliverable}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Grounded Web Search Sources */}
          {activeRoadmap.groundedSources.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Additional Learning Sources ({activeRoadmap.groundedSources.length})
              </div>
              <div className="flex flex-wrap gap-3">
                {activeRoadmap.groundedSources.map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-violet-600 dark:text-violet-400 hover:underline"
                  >
                    <span>{src.title}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-10 text-center space-y-3">
          <BookOpen className="w-8 h-8 text-violet-500 mx-auto" />
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Generate Your Personalized Career Roadmap
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            Enter any target role above. CareerPilot AI reads your existing skills, skips subjects you already know, uses AI to build a week-by-week plan and fetches YouTube tutorials in parallel.
          </p>
        </div>
      )}
    </div>
  );
}
