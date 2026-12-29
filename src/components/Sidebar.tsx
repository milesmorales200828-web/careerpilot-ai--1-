import {
  BarChart3,
  BookOpen,
  Briefcase,
  GraduationCap,
  MessageSquare,
  Search,
  UserCheck,
  LayoutDashboard,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import type { AppSection } from '../types/career';
import compassLogo from '../assets/careerpilot-compass.svg';

interface SidebarProps {
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  profileCompletionPercent: number;
  skillsCount: number;
  savedJobsCount: number;
}

const NAV_ITEMS: { id: AppSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'profile', label: 'User Profile', icon: UserCheck },
  { id: 'skills', label: 'Skill Assessment', icon: Wrench },
  { id: 'eligibility', label: 'AI Eligibility', icon: Sparkles },
  { id: 'search', label: 'Job Search', icon: Search },
  { id: 'gap', label: 'Skill Gap Analysis', icon: BarChart3 },
  { id: 'resources', label: 'RESOURCES', icon: BookOpen },
  { id: 'assistant', label: 'Career Assistant', icon: MessageSquare },
  { id: 'classroom', label: 'AI Classroom', icon: GraduationCap },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
  profileCompletionPercent,
  skillsCount,
  savedJobsCount,
}: SidebarProps) {
  const handleSelect = (id: AppSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0A0F22] flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => handleSelect('dashboard')}
            className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 rounded-lg"
          >
            <img src={compassLogo} alt="CareerPilot AI compass logo" className="h-10 w-10 object-contain drop-shadow-[0_5px_12px_rgba(15,159,154,0.24)]" />
            <span className="font-display text-base font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              CareerPilot <span className="bg-gradient-to-r from-cyan-500 via-blue-500 to-fuchsia-500 bg-clip-text text-transparent">AI</span>
            </span>
          </button>

          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const isResources = item.id === 'resources';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white shadow-lg shadow-teal-950/15'
                    : isResources
                      ? 'text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'skills' && skillsCount > 0 && (
                  <span
                    className={`font-mono-num text-xs ${
                      isActive ? 'text-violet-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {skillsCount}
                  </span>
                )}
                {item.id === 'eligibility' && savedJobsCount > 0 && (
                  <span
                    className={`font-mono-num text-xs ${
                      isActive ? 'text-violet-100' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {savedJobsCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800/80 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span className="flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" />
              Profile Readiness
            </span>
            <span className="font-mono-num font-medium text-slate-900 dark:text-slate-200">
              {profileCompletionPercent}%
            </span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-teal-500 to-blue-500 transition-all duration-300"
              style={{ width: `${profileCompletionPercent}%` }}
            />
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Role insights reflect AI career guidance, not live employer openings.
          </p>
        </div>
      </aside>
    </>
  );
}
