import { useMemo } from 'react';
import { AlertTriangle, BookOpen, CheckCircle2, Plus, XCircle } from 'lucide-react';
import { SAMPLE_DEMO_ROLES } from '../data/sampleData';
import { computeWeightedJobMatch } from '../lib/matching';
import type { JobRoleGuidance, SkillProficiency, UserProfile, UserSkill } from '../types/career';
import { MatchDonutChart, SkillCoverageBarChart } from './SkillGapCharts';

interface SkillGapModuleProps {
  profile: UserProfile;
  availableRoles: JobRoleGuidance[];
  selectedRole: JobRoleGuidance | null;
  onSelectRole: (role: JobRoleGuidance) => void;
  onQuickAddSkill: (skillName: string, proficiency: SkillProficiency) => Promise<void>;
  onBuildRoadmap: (roleTitle: string) => void;
}

export function SkillGapModule({
  profile,
  availableRoles,
  selectedRole,
  onSelectRole,
  onQuickAddSkill,
  onBuildRoadmap,
}: SkillGapModuleProps) {
  const rolesPool = useMemo(() => {
    if (availableRoles.length > 0) return availableRoles;
    return SAMPLE_DEMO_ROLES.map((r) => computeWeightedJobMatch(profile, r));
  }, [availableRoles, profile]);

  const activeRole = useMemo(() => {
    const target = selectedRole || rolesPool[0];
    // Recompute live from current profile skills so quick-adds immediately update the chart
    return computeWeightedJobMatch(profile, {
      id: target.id,
      jobTitle: target.jobTitle,
      industry: target.industry,
      description: target.description,
      responsibilities: target.responsibilities,
      requiredQualifications: target.requiredQualifications,
      requiredTechnicalSkills: target.requiredTechnicalSkills,
      requiredSoftSkills: target.requiredSoftSkills,
      experienceRequirement: target.experienceRequirement,
      eligibilityExplanation: target.eligibilityExplanation,
      recommendedNextSteps: target.recommendedNextSteps,
      sourceType: target.sourceType,
    });
  }, [selectedRole, rolesPool, profile]);

  const existingUserSkillNames = useMemo(
    () => new Set((profile.skills || []).map((s: UserSkill) => s.name.toLowerCase())),
    [profile.skills],
  );

  const weights = [
    {
      label: 'Technical Skills',
      score: activeRole.breakdown.technicalScore,
      max: activeRole.breakdown.technicalMax,
      detail: 'Advanced = 100%, Intermediate = 85%, Beginner = 55%, Missing = 0%',
    },
    {
      label: 'Soft Skills',
      score: activeRole.breakdown.softScore,
      max: activeRole.breakdown.softMax,
      detail: 'Assessed communication, collaboration, and domain soft competencies',
    },
    {
      label: 'Education Alignment',
      score: activeRole.breakdown.educationScore,
      max: activeRole.breakdown.educationMax,
      detail: 'Degree tier & specialization overlap against required qualifications',
    },
    {
      label: 'Experience Alignment',
      score: activeRole.breakdown.experienceScore,
      max: activeRole.breakdown.experienceMax,
      detail: `${profile.workExperienceYears} yrs vs. "${activeRole.experienceRequirement}"`,
    },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Skill Gap Comparison Dashboard
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Transparent weighted diagnostic comparing your profile against target role requirements.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={activeRole.id}
            onChange={(e) => {
              const found = rolesPool.find((r) => r.id === e.target.value);
              if (found) onSelectRole(found);
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1326] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
          >
            {rolesPool.map((r) => (
              <option key={r.id} value={r.id}>
                {r.jobTitle} ({r.matchPercentage}%)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => onBuildRoadmap(activeRole.jobTitle)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Close Gaps in RESOURCES</span>
          </button>
        </div>
      </div>

      {/* Top Visual Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 flex items-center gap-6">
          <MatchDonutChart percentage={activeRole.matchPercentage} />
          <div className="space-y-1.5 min-w-0">
            <div className="text-xs text-slate-500 dark:text-slate-400">Target Role</div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
              {activeRole.jobTitle}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {activeRole.industry}
            </p>
          </div>
        </div>

        <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Skill Coverage Distribution
            </h3>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Green: Available · Yellow: Needs Assessment · Red: Missing
            </span>
          </div>
          <SkillCoverageBarChart role={activeRole} />
        </div>
      </div>

      {/* Three-Column Color-Coded Skill Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Green: Available */}
        <div className="rounded-xl border border-emerald-500/30 bg-white dark:bg-[#0D1326] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              Available Skills
            </span>
            <span className="font-mono-num text-xs text-emerald-700 dark:text-emerald-400">
              {activeRole.matchingSkills.length}
            </span>
          </div>
          {activeRole.matchingSkills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No intermediate or advanced required skills matched yet.
            </p>
          ) : (
            <ul className="space-y-2">
              {activeRole.matchingSkills.map((item) => (
                <li
                  key={item}
                  className="px-3 py-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 text-xs font-medium text-emerald-800 dark:text-emerald-300"
                >
                  {item}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Yellow: Needs Assessment */}
        <div className="rounded-xl border border-amber-500/30 bg-white dark:bg-[#0D1326] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-400">
              <AlertTriangle className="w-4 h-4" />
              Needs Assessment
            </span>
            <span className="font-mono-num text-xs text-amber-700 dark:text-amber-400">
              {activeRole.unassessedSkills.length}
            </span>
          </div>
          {activeRole.unassessedSkills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No beginner or unassessed skills flagged for this role.
            </p>
          ) : (
            <ul className="space-y-2">
              {activeRole.unassessedSkills.map((item) => {
                const rawName = item.replace(/\s*\(.*?\)\s*/g, '').trim();
                const alreadyInProfile = existingUserSkillNames.has(rawName.toLowerCase());
                return (
                  <li
                    key={item}
                    className="px-3 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-2"
                  >
                    <span className="font-medium">{item}</span>
                    {!alreadyInProfile && (
                      <button
                        type="button"
                        onClick={() => void onQuickAddSkill(rawName, 'intermediate')}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-600 text-white text-[11px] font-medium hover:bg-amber-500 shrink-0"
                      >
                        <Plus className="w-3 h-3" />
                        Verify
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Red: Missing */}
        <div className="rounded-xl border border-rose-500/30 bg-white dark:bg-[#0D1326] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-rose-700 dark:text-rose-400">
              <XCircle className="w-4 h-4" />
              Missing Skills
            </span>
            <span className="font-mono-num text-xs text-rose-700 dark:text-rose-400">
              {activeRole.missingSkills.length}
            </span>
          </div>
          {activeRole.missingSkills.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              You possess every required technical skill for this role!
            </p>
          ) : (
            <ul className="space-y-2">
              {activeRole.missingSkills.map((item) => (
                <li
                  key={item}
                  className="px-3 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2"
                >
                  <span className="font-medium">{item}</span>
                  <button
                    type="button"
                    onClick={() => void onQuickAddSkill(item, 'beginner')}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] hover:bg-rose-100 dark:hover:bg-rose-900/40 shrink-0"
                    title="Already know this? Add to profile"
                  >
                    <Plus className="w-3 h-3" />
                    I know this
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Transparent Weighted Algorithm Breakdown + Strengths & Weaknesses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Transparent Weighted Scoring Formula
            </h3>
            <span className="font-mono-num text-xs font-semibold text-violet-600 dark:text-violet-400">
              {activeRole.matchPercentage} / 100 pts
            </span>
          </div>
          <div className="space-y-3.5">
            {weights.map((w) => (
              <div key={w.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{w.label}</span>
                  <span className="font-mono-num text-slate-700 dark:text-slate-300">
                    {w.score} / {w.max}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-violet-600 transition-all duration-300"
                    style={{ width: `${(w.score / w.max) * 100}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{w.detail}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Strengths, Weaknesses & Actionable Recommendations
          </h3>
          <div className="space-y-3 text-xs">
            <div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                Strengths
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeRole.matchingSkills.length > 0
                  ? `You already hold strong coverage in ${activeRole.matchingSkills.slice(0, 4).join(', ')}. ${activeRole.eligibilityExplanation}`
                  : activeRole.eligibilityExplanation}
              </p>
            </div>
            <div>
              <div className="font-semibold text-rose-700 dark:text-rose-400 mb-1">
                Primary Gaps to Address
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeRole.missingSkills.length > 0
                  ? `Closing gaps in ${activeRole.missingSkills.slice(0, 4).join(', ')} offers the highest score boost (up to +${activeRole.breakdown.technicalMax - activeRole.breakdown.technicalScore} technical points).`
                  : 'Core technical skills are present. Focus on portfolio projects and interview readiness.'}
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-800 dark:text-slate-200 mb-1">
                Next Actions
              </div>
              <ul className="space-y-1 text-slate-600 dark:text-slate-300">
                {activeRole.recommendedNextSteps.map((step, i) => (
                  <li key={i}>
                    {i + 1}. {step}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
