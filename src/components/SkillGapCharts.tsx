import type { JobRoleGuidance, UserSkill } from '../types/career';

export function MatchDonutChart({ percentage, size = 124 }: { percentage: number; size?: number }) {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, Math.round(percentage)));
  const offset = circumference - (clamped / 100) * circumference;

  const strokeColor =
    clamped >= 70 ? '#16A34A' : clamped >= 45 ? '#7C3AED' : '#D97706';

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200 dark:text-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono-num text-2xl font-semibold text-slate-900 dark:text-white">
          {clamped}%
        </span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">Weighted Match</span>
      </div>
    </div>
  );
}

export function SkillCoverageBarChart({ role }: { role: JobRoleGuidance }) {
  const matched = role.matchingSkills.length;
  const needsAssessment = role.unassessedSkills.length;
  const missing = role.missingSkills.length;
  const total = Math.max(1, matched + needsAssessment + missing);

  const items = [
    { label: 'Available Skills', count: matched, color: 'bg-emerald-600 dark:bg-emerald-500', text: 'text-emerald-700 dark:text-emerald-400' },
    { label: 'Needs Assessment', count: needsAssessment, color: 'bg-amber-500', text: 'text-amber-700 dark:text-amber-400' },
    { label: 'Missing Skills', count: missing, color: 'bg-rose-600 dark:bg-rose-500', text: 'text-rose-700 dark:text-rose-400' },
  ];

  return (
    <div className="space-y-3">
      <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
        {items.map((item) =>
          item.count > 0 ? (
            <div
              key={item.label}
              className={`${item.color} h-full transition-all duration-300`}
              style={{ width: `${(item.count / total) * 100}%` }}
              title={`${item.label}: ${item.count}`}
            />
          ) : null,
        )}
      </div>
      <div className="grid grid-cols-3 gap-3 text-xs">
        {items.map((item) => (
          <div key={item.label} className="space-y-0.5">
            <div className={`font-medium ${item.text}`}>{item.label}</div>
            <div className="font-mono-num text-sm font-semibold text-slate-900 dark:text-white">
              {item.count} <span className="text-slate-400 font-normal">/ {total}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProficiencyDistributionChart({ skills }: { skills: UserSkill[] }) {
  const adv = skills.filter((s) => s.proficiency === 'advanced').length;
  const inter = skills.filter((s) => s.proficiency === 'intermediate').length;
  const beg = skills.filter((s) => s.proficiency === 'beginner').length;
  const max = Math.max(1, adv, inter, beg);

  const rows = [
    { label: 'Advanced', count: adv, barColor: 'bg-emerald-600 dark:bg-emerald-500' },
    { label: 'Intermediate', count: inter, barColor: 'bg-violet-600 dark:bg-violet-500' },
    { label: 'Beginner', count: beg, barColor: 'bg-amber-500' },
  ];

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-600 dark:text-slate-300">{row.label}</span>
            <span className="font-mono-num font-medium text-slate-900 dark:text-white">
              {row.count}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${row.barColor} transition-all duration-300`}
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
