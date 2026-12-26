import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, Save, Search, Sparkles, Trash2 } from 'lucide-react';
import { SAMPLE_DEMO_SKILLS, SKILL_CATALOG } from '../data/sampleData';
import type { SkillCategory, SkillProficiency, UserSkill } from '../types/career';
import { ProficiencyDistributionChart } from './SkillGapCharts';

interface SkillsModuleProps {
  skills: UserSkill[];
  onSaveSkills: (skills: UserSkill[]) => Promise<void>;
}

const CATEGORIES: SkillCategory[] = [
  'Programming Language',
  'Framework & Library',
  'Database & Cloud',
  'Tool & Platform',
  'Technical & Domain',
  'Soft Skill',
];

const PROFICIENCY_LEVELS: { value: SkillProficiency; label: string }[] = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

export function SkillsModule({ skills: savedSkills, onSaveSkills }: SkillsModuleProps) {
  const [draftSkills, setDraftSkills] = useState<UserSkill[]>(savedSkills);
  const skills = draftSkills;
  const hasUnsavedChanges = JSON.stringify(draftSkills) !== JSON.stringify(savedSkills);

  useEffect(() => {
    setDraftSkills(savedSkills);
  }, [savedSkills]);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<SkillCategory>('Technical & Domain');
  const [customProficiency, setCustomProficiency] = useState<SkillProficiency>('intermediate');
  const [filterQuery, setFilterQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const persist = async (nextSkills: UserSkill[], msg?: string) => {
    setDraftSkills(nextSkills);
    setFeedback(msg || null);
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveSkills(draftSkills);
      setFeedback('Profile and skills saved successfully.');
    } catch {
      setFeedback('Unable to save profile changes. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const addSkill = async (name: string, category: SkillCategory | string, proficiency: SkillProficiency) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const exists = skills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setFeedback(`"${trimmed}" is already in your skill inventory.`);
      return;
    }
    if (skills.length >= 100) {
      setFeedback('Maximum 100 skills reached per profile.');
      return;
    }
    const newSkill: UserSkill = {
      id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 100),
      category,
      proficiency,
    };
    await persist([newSkill, ...skills], `Added ${trimmed} (${proficiency}).`);
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    await addSkill(customName, customCategory, customProficiency);
    setCustomName('');
  };

  const updateProficiency = async (id: string, proficiency: SkillProficiency) => {
    const next = skills.map((s) => (s.id === id ? { ...s, proficiency } : s));
    await persist(next);
  };

  const removeSkill = async (id: string) => {
    const next = skills.filter((s) => s.id !== id);
    await persist(next);
  };

  const loadSampleStarterSkills = async () => {
    const merged = [...skills];
    for (const sample of SAMPLE_DEMO_SKILLS) {
      if (!merged.some((s) => s.name.toLowerCase() === sample.name.toLowerCase())) {
        merged.push(sample);
      }
    }
    await persist(merged, 'Added sample starter skills for demonstration.');
  };

  const filteredSkills = useMemo(() => {
    return skills.filter((s) => {
      const matchesCat = activeCategory === 'All' || s.category === activeCategory;
      const matchesSearch =
        !filterQuery.trim() ||
        s.name.toLowerCase().includes(filterQuery.toLowerCase()) ||
        s.category.toLowerCase().includes(filterQuery.toLowerCase());
      return matchesCat && matchesSearch;
    });
  }, [skills, activeCategory, filterQuery]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            Skill Assessment Inventory
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Add unlimited programming languages, frameworks, tools, technical domains, and soft skills with proficiency levels.
          </p>
        </div>

        {hasUnsavedChanges && (
          <button
            type="button"
            onClick={() => void handleSaveProfile()}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shadow-lg shadow-violet-600/20"
          >
            {saving ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            <span>{saving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => void loadSampleStarterSkills()}
          disabled={saving}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1326] text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-violet-500 transition-colors whitespace-nowrap shrink-0"
        >
          <Sparkles className="w-3.5 h-3.5 text-violet-500" />
          <span>Load Sample Starter Skills</span>
        </button>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg border border-violet-500/30 bg-violet-50 dark:bg-violet-950/30 text-xs font-medium text-violet-700 dark:text-violet-300">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Add Custom Skill + Quick Catalog */}
        <div className="lg:col-span-2 space-y-6">
          <form
            onSubmit={(e) => void handleAddCustom(e)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add Custom or Technical / Soft Skill
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Skill name (e.g., TypeScript, Tally, AutoCAD)"
                  maxLength={100}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value as SkillCategory)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <select
                  value={customProficiency}
                  onChange={(e) => setCustomProficiency(e.target.value as SkillProficiency)}
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                >
                  {PROFICIENCY_LEVELS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!customName.trim() || saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>Add Skill to Profile</span>
              </button>
            </div>
          </form>

          {/* Saved Skills Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={filterQuery}
                  onChange={(e) => setFilterQuery(e.target.value)}
                  placeholder="Filter your saved skills..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>

              <select
                value={activeCategory}
                onChange={(e) => setActiveCategory(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-xs text-slate-700 dark:text-slate-200"
              >
                <option value="All">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {filteredSkills.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {skills.length === 0 ? 'No skills assessed yet' : 'No skills match this filter'}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add skills above or click any skill in the quick catalog on the right.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredSkills.map((skill) => (
                  <div
                    key={skill.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {skill.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {skill.category}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-[#070B19] border border-slate-200 dark:border-slate-800">
                        {PROFICIENCY_LEVELS.map((level) => {
                          const active = skill.proficiency === level.value;
                          return (
                            <button
                              key={level.value}
                              type="button"
                              onClick={() => void updateProficiency(skill.id, level.value)}
                              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                active
                                  ? level.value === 'advanced'
                                    ? 'bg-emerald-600 text-white'
                                    : level.value === 'intermediate'
                                      ? 'bg-violet-600 text-white'
                                      : 'bg-amber-500 text-white'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {level.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => void removeSkill(skill.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                        aria-label={`Remove ${skill.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Proficiency Summary + Quick Add Catalog */}
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Proficiency Breakdown
              </h3>
              <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
                {skills.length} total
              </span>
            </div>
            <ProficiencyDistributionChart skills={skills} />
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Quick-Add Skill Catalog
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any skill to add it at Intermediate level (editable anytime).
              </p>
            </div>
            <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
              {SKILL_CATALOG.map((group) => (
                <div key={group.category} className="space-y-2">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {group.category}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {group.skills.map((item) => {
                      const added = skills.some((s) => s.name.toLowerCase() === item.toLowerCase());
                      return (
                        <button
                          key={item}
                          type="button"
                          disabled={added || saving}
                          onClick={() => void addSkill(item, group.category, 'intermediate')}
                          className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                            added
                              ? 'border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 cursor-default'
                              : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-violet-500 hover:text-violet-600 dark:hover:text-violet-300'
                          }`}
                        >
                          {added ? `${item} ✓` : `+ ${item}`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
