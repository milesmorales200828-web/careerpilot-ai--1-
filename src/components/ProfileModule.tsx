import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Save, Trash2, UserCheck, X } from 'lucide-react';
import { SKILL_CATALOG } from '../data/sampleData';
import type { SkillCategory, SkillProficiency, UserProfile, UserSkill } from '../types/career';

interface ProfileModuleProps {
  profile: UserProfile;
  onSaveProfile: (updated: UserProfile) => Promise<void>;
  onDeleteAllData: () => Promise<void>;
  onGoToDashboard?: () => void;
  onSkipOnboarding?: () => void;
  isSignedIn: boolean;
  isOnboardingPrompt?: boolean;
}

const STEPS = [
  { id: 0, title: 'Personal & Location', subtitle: 'Name, age, email, and city' },
  { id: 1, title: 'Education', subtitle: 'Qualification, degree, college' },
  { id: 2, title: 'Experience & Interests', subtitle: 'Work status and domains' },
  { id: 3, title: 'Skills Slot', subtitle: 'Technical and soft skills' },
  { id: 4, title: 'Career Preferences', subtitle: 'Goals and data controls' },
];

const SKILL_CATEGORIES: SkillCategory[] = [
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

const SUGGESTED_INTERESTS = [
  'Software Engineering',
  'Data Science & Analytics',
  'Cybersecurity',
  'Cloud & DevOps',
  'Product Management',
  'Finance & Accounting',
  'Digital Marketing',
  'Human Resources',
  'Mechanical & Manufacturing',
  'Public Sector & Government',
];

export function ProfileModule({
  profile,
  onSaveProfile,
  onDeleteAllData,
  onGoToDashboard,
  onSkipOnboarding,
  isSignedIn,
  isOnboardingPrompt = false,
}: ProfileModuleProps) {
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<UserProfile>(profile);
  const [interestInput, setInterestInput] = useState('');
  const [skillNameInput, setSkillNameInput] = useState('');
  const [skillCategoryInput, setSkillCategoryInput] = useState<SkillCategory>('Technical & Domain');
  const [skillProficiencyInput, setSkillProficiencyInput] = useState<SkillProficiency>('intermediate');
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const hasUnsavedChanges = JSON.stringify(form) !== JSON.stringify(profile);

  useEffect(() => {
    setForm((prev) => ({ ...prev, skills: profile.skills }));
  }, [profile.skills]);

  const updateField = <K extends keyof UserProfile>(key: K, value: UserProfile[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSaveMessage(null);
    setErrorMessage(null);
  };

  const toggleInterest = (interest: string) => {
    setForm((prev) => {
      const exists = prev.interests.includes(interest);
      return {
        ...prev,
        interests: exists
          ? prev.interests.filter((i) => i !== interest)
          : prev.interests.length < 30
            ? [...prev.interests, interest]
            : prev.interests,
      };
    });
  };

  const addCustomInterest = () => {
    const trimmed = interestInput.trim();
    if (!trimmed) return;
    if (!form.interests.includes(trimmed) && form.interests.length < 30) {
      updateField('interests', [...form.interests, trimmed]);
    }
    setInterestInput('');
  };

  const addSkillToProfileSlot = (
    name: string,
    category: SkillCategory | string,
    proficiency: SkillProficiency,
  ) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const exists = form.skills.some((s) => s.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setErrorMessage(`"${trimmed}" is already added to your profile skills.`);
      return;
    }
    if (form.skills.length >= 100) {
      setErrorMessage('Maximum 100 skills reached per profile.');
      return;
    }
    const newSkill: UserSkill = {
      id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed.slice(0, 100),
      category,
      proficiency,
    };
    updateField('skills', [newSkill, ...form.skills]);
  };

  const updateSkillProficiencyInSlot = (id: string, proficiency: SkillProficiency) => {
    updateField(
      'skills',
      form.skills.map((s) => (s.id === id ? { ...s, proficiency } : s)),
    );
  };

  const removeSkillFromSlot = (id: string) => {
    updateField(
      'skills',
      form.skills.filter((s) => s.id !== id),
    );
  };

  const formatError = (err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : fallback;
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (parsed.error) return parsed.error;
      } catch {
        // ignore JSON parse failure
      }
    }
    return raw || fallback;
  };

  const validatePersonalStep = (): boolean => {
    if (!form.fullName.trim()) {
      setErrorMessage('Please enter your full name.');
      setStep(0);
      return false;
    }
    if (!form.email.trim()) {
      setErrorMessage('Please enter your email address.');
      setStep(0);
      return false;
    }
    if (
      form.age !== null &&
      (!Number.isFinite(form.age) || form.age < 13 || form.age > 120)
    ) {
      setErrorMessage('Age must be between 13 and 120, or left blank.');
      setStep(0);
      return false;
    }
    if (!form.country.trim() || !form.state.trim() || !form.city.trim()) {
      setErrorMessage('Please enter your country, state, and city.');
      setStep(0);
      return false;
    }
    return true;
  };

  const handleNextStep = () => {
    if (step === 0 && !validatePersonalStep()) {
      return;
    }
    setErrorMessage(null);
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSave = async (markCompleted = true) => {
    if (!validatePersonalStep()) {
      return;
    }
    const wasOnboarding = isOnboardingPrompt && !form.profileCompleted;
    setSaving(true);
    setErrorMessage(null);
    setSaveMessage(null);
    try {
      const nextProfile: UserProfile = {
        ...form,
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        age: form.age !== null ? Math.round(form.age) : null,
        country: form.country.trim(),
        state: form.state.trim(),
        city: form.city.trim(),
        profileCompleted: markCompleted ? true : form.profileCompleted,
      };
      await onSaveProfile(nextProfile);
      setForm(nextProfile);
      setSaveMessage(
        isSignedIn
          ? 'Profile and skills saved securely to your account.'
          : 'Profile and skills saved for this session. Sign in with Google anytime to sync to the cloud.',
      );
      if (wasOnboarding && markCompleted && onGoToDashboard) {
        onGoToDashboard();
      }
    } catch (err) {
      setErrorMessage(formatError(err, 'Unable to save profile.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMessage(null);
    try {
      await onDeleteAllData();
      setConfirmDelete(false);
    } catch (err) {
      setErrorMessage(formatError(err, 'Unable to delete user data.'));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
            {isOnboardingPrompt && !form.profileCompleted
              ? 'Welcome to CareerPilot AI — Tell Us About Yourself'
              : 'Career Profile & Registration'}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Your personal details, education, experience, skills, and preferences power every eligibility match, job search, and AI answer.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {isOnboardingPrompt && !form.profileCompleted && onSkipOnboarding && (
            <button
              type="button"
              onClick={onSkipOnboarding}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-violet-500 transition-colors whitespace-nowrap"
            >
              Skip to Home Screen
            </button>
          )}
          {(hasUnsavedChanges || (isOnboardingPrompt && !form.profileCompleted)) && (
            <button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 shadow-lg shadow-violet-600/20"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          )}
        </div>
      </div>

      {isOnboardingPrompt && !form.profileCompleted && (
        <div className="rounded-xl border border-violet-500/40 bg-violet-50 dark:bg-violet-950/30 p-4 flex items-start gap-3">
          <UserCheck className="w-5 h-5 text-violet-600 dark:text-violet-400 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
            <span className="font-semibold text-slate-900 dark:text-white">
              First, let&apos;s collect your personal and career details.
            </span>{' '}
            Complete your personal info, education, work experience, skills slot, and preferences across the 5 steps below—then click Save to enter your home workspace.
          </div>
        </div>
      )}

      {/* Step Navigator */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const active = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`text-left p-3.5 rounded-xl border transition-colors ${
                active
                  ? 'border-violet-600 bg-violet-50/70 dark:bg-violet-950/30 dark:border-violet-500'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-mono-num text-violet-600 dark:text-violet-400">
                0{s.id + 1}
              </div>
              <div className="text-sm font-medium text-slate-900 dark:text-white mt-0.5 truncate">
                {s.title}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {s.id === 3 ? `${form.skills.length} skills added` : s.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {saveMessage && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-lg border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{saveMessage}</span>
          </span>
          {onGoToDashboard && (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="text-xs font-semibold underline hover:opacity-80 self-start sm:self-auto"
            >
              Go to Dashboard
            </button>
          )}
        </div>
      )}

      {errorMessage && (
        <div className="px-4 py-3 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-sm text-rose-700 dark:text-rose-300">
          {errorMessage}
        </div>
      )}

      {/* Form Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1326] p-6 space-y-6">
        {step === 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Full Name *
              </label>
              <input
                type="text"
                value={form.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                placeholder="e.g., Aarav Sharma"
                maxLength={120}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Email Address *
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder="you@example.com"
                maxLength={180}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Age (Optional)
              </label>
              <input
                type="number"
                min={13}
                max={120}
                value={form.age ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim();
                  if (!val) {
                    updateField('age', null);
                    return;
                  }
                  const parsed = Number(val);
                  updateField('age', Number.isFinite(parsed) ? parsed : null);
                }}
                placeholder="Optional (13–120)"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Country *
              </label>
              <input
                type="text"
                value={form.country}
                onChange={(e) => updateField('country', e.target.value)}
                placeholder="e.g., India, United States, UK"
                maxLength={100}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                State / Province *
              </label>
              <input
                type="text"
                value={form.state}
                onChange={(e) => updateField('state', e.target.value)}
                placeholder="e.g., Karnataka, California"
                maxLength={100}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                City *
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => updateField('city', e.target.value)}
                placeholder="e.g., Bengaluru, Austin"
                maxLength={100}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Highest Educational Qualification
              </label>
              <select
                value={form.highestQualification}
                onChange={(e) => updateField('highestQualification', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              >
                <option value="High School / Secondary">High School / Secondary</option>
                <option value="Diploma / Associate Degree">Diploma / Associate Degree</option>
                <option value="Bachelor's Degree">Bachelor&apos;s Degree</option>
                <option value="Master's Degree">Master&apos;s Degree</option>
                <option value="Doctorate / PhD">Doctorate / PhD</option>
                <option value="Professional Certification">Professional Certification</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Graduation Year
              </label>
              <input
                type="text"
                value={form.graduationYear}
                onChange={(e) => updateField('graduationYear', e.target.value)}
                placeholder="e.g., 2025"
                maxLength={10}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Degree
              </label>
              <input
                type="text"
                value={form.degree}
                onChange={(e) => updateField('degree', e.target.value)}
                placeholder="e.g., B.Tech, B.Com, BBA, M.Sc"
                maxLength={150}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Specialization / Major
              </label>
              <input
                type="text"
                value={form.specialization}
                onChange={(e) => updateField('specialization', e.target.value)}
                placeholder="e.g., Computer Science, Finance, Mechanical"
                maxLength={150}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                College or University
              </label>
              <input
                type="text"
                value={form.institution}
                onChange={(e) => updateField('institution', e.target.value)}
                placeholder="e.g., National Institute of Technology"
                maxLength={180}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Current Employment Status
                </label>
                <select
                  value={form.employmentStatus}
                  onChange={(e) => updateField('employmentStatus', e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                >
                  <option value="Student / Fresh Graduate">Student / Fresh Graduate</option>
                  <option value="Actively Job Seeking">Actively Job Seeking</option>
                  <option value="Employed Full-Time">Employed Full-Time</option>
                  <option value="Employed Part-Time / Intern">Employed Part-Time / Intern</option>
                  <option value="Freelancer / Self-Employed">Freelancer / Self-Employed</option>
                  <option value="Career Switcher">Career Switcher</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                  Work Experience (Years)
                </label>
                <input
                  type="number"
                  min={0}
                  max={70}
                  step={0.5}
                  value={form.workExperienceYears}
                  onChange={(e) =>
                    updateField('workExperienceYears', Math.min(70, Math.max(0, Number(e.target.value) || 0)))
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Experience & Project Summary
              </label>
              <textarea
                rows={3}
                value={form.experienceSummary}
                onChange={(e) => updateField('experienceSummary', e.target.value)}
                placeholder="Summarize internships, academic capstones, or past roles..."
                maxLength={2000}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                Areas of Interest ({form.interests.length} selected)
              </label>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_INTERESTS.map((interest) => {
                  const selected = form.interests.includes(interest);
                  return (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => toggleInterest(interest)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-violet-600 border-violet-600 text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-violet-500'
                      }`}
                    >
                      {interest}
                    </button>
                  );
                })}
                {form.interests
                  .filter((i) => !SUGGESTED_INTERESTS.includes(i))
                  .map((custom) => (
                    <button
                      key={custom}
                      type="button"
                      onClick={() => toggleInterest(custom)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-600 border border-violet-600 text-white"
                    >
                      <span>{custom}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={interestInput}
                  onChange={(e) => setInterestInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomInterest();
                    }
                  }}
                  placeholder="Add custom interest area..."
                  maxLength={100}
                  className="flex-1 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
                <button
                  type="button"
                  onClick={addCustomInterest}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Profile Skills Slot ({form.skills.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add your technical and soft skills directly inside your profile with proficiency levels.
                </p>
              </div>
            </div>

            {/* Add skill bar */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#070B19]">
              <div className="sm:col-span-5">
                <input
                  type="text"
                  value={skillNameInput}
                  onChange={(e) => setSkillNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSkillToProfileSlot(skillNameInput, skillCategoryInput, skillProficiencyInput);
                      setSkillNameInput('');
                    }
                  }}
                  placeholder="Enter a skill (e.g., Python, SQL, Communication)"
                  maxLength={100}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1326] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                />
              </div>
              <div className="sm:col-span-3">
                <select
                  value={skillCategoryInput}
                  onChange={(e) => setSkillCategoryInput(e.target.value as SkillCategory)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1326] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                >
                  {SKILL_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <select
                  value={skillProficiencyInput}
                  onChange={(e) => setSkillProficiencyInput(e.target.value as SkillProficiency)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1326] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
                >
                  {PROFICIENCY_LEVELS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  disabled={!skillNameInput.trim()}
                  onClick={() => {
                    addSkillToProfileSlot(skillNameInput, skillCategoryInput, skillProficiencyInput);
                    setSkillNameInput('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-xs font-medium transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Skill</span>
                </button>
              </div>
            </div>

            {/* Quick-pick common skills */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Quick-Add Popular Skills
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SKILL_CATALOG.flatMap((group) =>
                  group.skills.slice(0, 4).map((name) => ({ name, category: group.category })),
                ).map((item) => {
                  const alreadyAdded = form.skills.some(
                    (s) => s.name.toLowerCase() === item.name.toLowerCase(),
                  );
                  return (
                    <button
                      key={item.name}
                      type="button"
                      disabled={alreadyAdded}
                      onClick={() => addSkillToProfileSlot(item.name, item.category, 'intermediate')}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                        alreadyAdded
                          ? 'border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 cursor-default'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-violet-500'
                      }`}
                    >
                      {alreadyAdded ? `${item.name} ✓` : `+ ${item.name}`}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Skills currently in profile */}
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
              {form.skills.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No skills in your profile yet. Add skills above or click any quick-add skill.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-72 overflow-y-auto pr-1">
                  {form.skills.map((skill) => (
                    <div
                      key={skill.id}
                      className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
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
                                onClick={() => updateSkillProficiencyInSlot(skill.id, level.value)}
                                className={`px-2 py-1 rounded-md text-xs font-medium transition-colors ${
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
                          onClick={() => removeSkillFromSlot(skill.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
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
        )}

        {step === 4 && (
          <div className="space-y-6">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Career Preferences (Work mode, target industries, relocation, exam tracks)
              </label>
              <textarea
                rows={4}
                value={form.careerPreferences}
                onChange={(e) => updateField('careerPreferences', e.target.value)}
                placeholder="e.g., Remote or hybrid roles in analytics, open to relocating to Bengaluru or Pune, interested in entry-level product/data teams..."
                maxLength={1000}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#070B19] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Privacy & Data Management
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Your profile, skills, saved jobs, and roadmaps are private to your account. You can erase all stored records at any time.
                  </p>
                </div>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete All My Data</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDelete()}
                      disabled={deleting}
                      className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium whitespace-nowrap"
                    >
                      {deleting ? 'Deleting...' : 'Confirm Erase'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step Footer */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800/60"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm font-medium hover:opacity-90"
            >
              <span>Next Step</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium"
            >
              <Check className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Complete & Save Profile'}</span>
            </button>
          )}
        </div>

        {hasUnsavedChanges && (
          <div className="sticky bottom-3 z-20 mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-violet-400/50 bg-white/95 dark:bg-[#11182B]/95 backdrop-blur-md p-3 shadow-xl shadow-violet-950/10">
            <div className="text-sm text-slate-700 dark:text-slate-200">
              <span className="font-semibold">Unsaved profile changes</span>
              <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">Save to update your profile.</span>
            </div>
            <button
              type="button"
              onClick={() => void handleSave(true)}
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
