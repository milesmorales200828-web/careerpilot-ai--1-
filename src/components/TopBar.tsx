import type { User } from 'firebase/auth';
import { Bell, LogIn, LogOut, Menu, Moon, Sun, User as UserIcon } from 'lucide-react';
import type { AppSection } from '../types/career';

interface TopBarProps {
  activeSection: AppSection;
  onOpenMobileMenu: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  user: User | null;
  authLoading: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onGoToProfile: () => void;
  unreadJobCount: number;
  onOpenJobAlerts: () => void;
}

export const SECTION_LABELS: Record<AppSection, string> = {
  dashboard: 'Overview Dashboard',
  profile: 'User Profile & Preferences',
  skills: 'Skill Assessment Inventory',
  eligibility: 'AI Job Eligibility Analysis',
  search: 'Job Role Search',
  gap: 'Skill Gap Comparison',
  resources: 'RESOURCES & Learning Roadmap',
  classroom: 'AI Classroom',
  assistant: 'AI Career Assistant',
};

export function TopBar({
  activeSection,
  onOpenMobileMenu,
  theme,
  onToggleTheme,
  user,
  authLoading,
  onSignIn,
  onSignOut,
  onGoToProfile,
  unreadJobCount,
  onOpenJobAlerts,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-16 shrink-0 border-b border-slate-200 dark:border-slate-800/80 bg-white/90 dark:bg-[#0A0F22]/90 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden md:inline text-slate-400 dark:text-slate-500 whitespace-nowrap">
            CareerPilot
          </span>
          <span className="hidden md:inline text-slate-300 dark:text-slate-700" aria-hidden="true">
            /
          </span>
          <h1 className="font-display font-semibold text-slate-900 dark:text-white truncate">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        {authLoading ? (
          <span className="text-xs text-slate-500 dark:text-slate-400 px-3">Checking account...</span>
        ) : user ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToProfile}
              aria-label="Open user profile"
              title="User Profile"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors text-xs font-medium text-slate-700 dark:text-slate-200 max-w-[180px]"
            >
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account avatar'}
                  referrerPolicy="no-referrer"
                  className="w-5 h-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <UserIcon className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">{user.displayName || user.email}</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-teal-600 to-blue-600 hover:from-teal-500 hover:to-blue-500 text-white text-xs font-semibold shadow-md shadow-teal-950/15 transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Sign In with Google</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenJobAlerts}
          aria-label={unreadJobCount > 0 ? `Open AI job alerts, ${unreadJobCount} unread` : 'Open AI job alerts'}
          title="AI Job Alerts"
          className="relative rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <Bell className="h-4 w-4" />
          {unreadJobCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">{unreadJobCount > 9 ? '9+' : unreadJobCount}</span>}
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
}
