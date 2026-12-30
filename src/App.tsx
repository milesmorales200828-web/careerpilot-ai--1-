import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { AssistantModule } from './components/AssistantModule';
import { DashboardModule } from './components/DashboardModule';
import { LandingPage } from './components/LandingPage';
import { ClassroomModule } from './components/ClassroomModule';
import { EligibilityModule } from './components/EligibilityModule';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingAiChatbox } from './components/FloatingAiChatbox';
import { JobSearchModule } from './components/JobSearchModule';
import { JobAlertsPanel, type JobAlert } from './components/JobAlertsPanel';
import { ProfileModule } from './components/ProfileModule';
import { ResourcesModule } from './components/ResourcesModule';
import { Sidebar } from './components/Sidebar';
import { SkillGapModule } from './components/SkillGapModule';
import { SkillsModule } from './components/SkillsModule';
import { TopBar } from './components/TopBar';
import { createEmptyProfile } from './data/sampleData';
import { auth, googleProvider } from './lib/firebase';
import {
  clearChatMessages,
  deleteAllUserData,
  getOrCreateUserProfile,
  listChatMessages,
  listRecentSearches,
  listRoadmaps,
  listSavedJobs,
  recordJobSearch,
  removeRoadmap,
  removeSavedJob,
  saveChatMessage,
  saveJobGuidance,
  saveRoadmap,
  saveUserProfile,
  updateRoadmapMilestones,
  updateUserSkills,
} from './lib/firestoreService';
import { computeWeightedJobMatch } from './lib/matching';
import type {
  AppSection,
  ChatMessage,
  GeneratedRoadmap,
  JobRoleGuidance,
  JobSearchRecord,
  SkillProficiency,
  UserProfile,
  UserSkill,
} from './types/career';

function formatFriendlyError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : fallback;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) return parsed.error;
    } catch {
      // keep raw
    }
  }
  return raw || fallback;
}

function computeProfileCompletion(profile: UserProfile): number {
  const checks = [
    Boolean(profile.fullName.trim()),
    Boolean(profile.country.trim()),
    Boolean(profile.city.trim()),
    Boolean(profile.highestQualification.trim()),
    Boolean(profile.degree.trim()),
    Boolean(profile.specialization.trim()),
    Boolean(profile.institution.trim()),
    Boolean(profile.employmentStatus.trim()),
    profile.interests.length > 0,
    profile.skills.length > 0,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

const GUEST_PROFILE_KEY = 'careerpilot-guest-profile';
const ONBOARDING_SKIPPED_KEY = 'careerpilot-onboarding-skipped';

function loadInitialGuestProfile(): UserProfile {
  try {
    const stored = localStorage.getItem(GUEST_PROFILE_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<UserProfile>;
      if (parsed && typeof parsed === 'object') {
        return {
          ...createEmptyProfile('guest', '', ''),
          ...parsed,
          userId: 'guest',
          fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
          interests: Array.isArray(parsed.interests) ? parsed.interests : [],
          skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        };
      }
    }
  } catch {
    // ignore storage read error
  }
  return {
    ...createEmptyProfile('guest', '', ''),
    fullName: '',
    interests: ['Software Engineering', 'Data Science & Analytics'],
    profileCompleted: false,
  };
}

function CareerPilotWorkspace() {
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const stored = localStorage.getItem('careerpilot-theme');
      return stored === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [profile, setProfile] = useState<UserProfile>(loadInitialGuestProfile);
  const [activeSection, setActiveSection] = useState<AppSection>('dashboard');
  const [sectionHistory, setSectionHistory] = useState<AppSection[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigateToSection = (nextSection: AppSection) => {
    if (activeSection === nextSection) return;
    setSectionHistory((history) => [...history.slice(-29), activeSection]);
    setActiveSection(nextSection);
  };


  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [hasEnteredApp, setHasEnteredApp] = useState(false);
  const [authBannerError, setAuthBannerError] = useState<string | null>(null);

  const [aiRoles, setAiRoles] = useState<JobRoleGuidance[]>([]);
  const [savedJobs, setSavedJobs] = useState<JobRoleGuidance[]>([]);
  const [savedRoadmaps, setSavedRoadmaps] = useState<GeneratedRoadmap[]>([]);
  const [activeRoadmap, setActiveRoadmap] = useState<GeneratedRoadmap | null>(null);
  const [recentSearches, setRecentSearches] = useState<JobSearchRecord[]>([]);
  const [activeSearchResult, setActiveSearchResult] = useState<JobRoleGuidance | null>(null);
  const [pendingSearchQuery, setPendingSearchQuery] = useState<string | null>(null);
  const [selectedGapRole, setSelectedGapRole] = useState<JobRoleGuidance | null>(null);
  const [roadmapRoleQuery, setRoadmapRoleQuery] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatboxOpen, setChatboxOpen] = useState(false);
  const [pendingChatPrompt, setPendingChatPrompt] = useState<string | null>(null);
  const [jobAlertsOpen, setJobAlertsOpen] = useState(false);
  const [jobAlerts, setJobAlerts] = useState<JobAlert[]>([]);
  const [jobScanLoading, setJobScanLoading] = useState(false);
  const [jobScanDemoMode, setJobScanDemoMode] = useState(false);
  const [jobScanMessage, setJobScanMessage] = useState('');
  const [jobAlertsRead, setJobAlertsRead] = useState(false);
  // Prevent an older in-flight search from restoring alerts after skills change.
  const jobScanRequestId = useRef(0);

  const scanJobs = async (
    targetRoleInput = profile.careerPreferences.trim() || profile.interests[0] || 'Software Developer',
    locationInput = profile.city || profile.state || profile.country || 'India',
    experienceLevel = 'Fresher / Entry-level',
    skillsToMatch: UserSkill[] = profile.skills,
  ) => {
    const requestId = ++jobScanRequestId.current;
    const targetRole = targetRoleInput.trim();
    const location = locationInput.trim();
    if (skillsToMatch.length === 0) {
      setJobAlerts([]);
      setJobScanDemoMode(false);
      setJobScanLoading(false);
      setJobScanMessage('Add skills in Skill Assessment to get personalised job matches.');
      setJobAlertsRead(true);
      setJobAlertsOpen(true);
      return;
    }
    setJobScanLoading(true);
    setJobScanDemoMode(false);
    setJobScanMessage('Connecting to Gemini and refreshing matches for your latest skills...');
    try {
      const response = await fetch('/api/scan-jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skills: skillsToMatch.map((skill) => skill.name),
          targetRole,
          location,
          experienceLevel,
        }),
        signal: AbortSignal.timeout(40000),
      });
      const payload = await response.json().catch(() => ({})) as { jobs?: JobAlert[]; demoMode?: boolean; message?: string; error?: string };
      if (!response.ok || payload.error) throw new Error(payload.error || `Job scan failed (HTTP ${response.status}).`);
      const results = Array.isArray(payload.jobs) ? payload.jobs : [];
      if (requestId !== jobScanRequestId.current) return;
      setJobAlerts(results);
      setJobScanDemoMode(Boolean(payload.demoMode));
      setJobScanMessage(payload.message || (results.length ? `Scan complete: ${results.length} matches found.` : 'No roles reached the 60% match threshold. Try another target role.'));
      setJobAlertsRead(false);
    } catch (error) {
      if (requestId !== jobScanRequestId.current) return;
      const detail = error instanceof Error && error.name === 'TimeoutError'
        ? 'The scan took too long. Please try again.'
        : error instanceof Error ? error.message : 'Unable to scan jobs right now.';
      setJobScanMessage(`Scan error: ${detail}`);
    } finally {
      if (requestId === jobScanRequestId.current) setJobScanLoading(false);
    }
  };

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('careerpilot-theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setAuthLoading(false);
        return;
      }

      try {
        let loadedProfile = await getOrCreateUserProfile(
          firebaseUser.uid,
          firebaseUser.displayName || 'Career Explorer',
          firebaseUser.email || '',
        );

        // If user filled out guest onboarding before signing in, carry it into their new cloud profile
        if (!loadedProfile.profileCompleted) {
          try {
            const guestRaw = localStorage.getItem(GUEST_PROFILE_KEY);
            if (guestRaw) {
              const guestParsed = JSON.parse(guestRaw) as Partial<UserProfile>;
              if (guestParsed.profileCompleted) {
                loadedProfile = {
                  ...loadedProfile,
                  ...guestParsed,
                  userId: firebaseUser.uid,
                  email: guestParsed.email || loadedProfile.email,
                  fullName: guestParsed.fullName || loadedProfile.fullName,
                  profileCompleted: true,
                };
                await saveUserProfile(loadedProfile);
              }
            }
          } catch {
            // ignore guest merge error
          }
        }

        setProfile(loadedProfile);
        // Keep the dashboard as the landing screen; profile setup is available from navigation.

        const [jobs, roadmaps, searches, chats] = await Promise.all([
          listSavedJobs(firebaseUser.uid, loadedProfile),
          listRoadmaps(firebaseUser.uid),
          listRecentSearches(firebaseUser.uid),
          listChatMessages(firebaseUser.uid),
        ]);

        setSavedJobs(jobs);
        setSavedRoadmaps(roadmaps);
        if (roadmaps.length > 0) setActiveRoadmap(roadmaps[0]);
        setRecentSearches(searches);
        setChatMessages(chats);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to load account data.'));
      } finally {
        setAuthLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  // Recompute AI role scores whenever profile skills or experience change
  const recomputedAiRoles = useMemo(() => {
    return aiRoles.map((role) =>
      computeWeightedJobMatch(profile, {
        id: role.id,
        jobTitle: role.jobTitle,
        industry: role.industry,
        description: role.description,
        responsibilities: role.responsibilities,
        requiredQualifications: role.requiredQualifications,
        requiredTechnicalSkills: role.requiredTechnicalSkills,
        requiredSoftSkills: role.requiredSoftSkills,
        experienceRequirement: role.experienceRequirement,
        eligibilityExplanation: role.eligibilityExplanation,
        recommendedNextSteps: role.recommendedNextSteps,
        priorityLearningPlan: role.priorityLearningPlan,
        preparationPlan: role.preparationPlan,
        sourceType: role.sourceType,
      }),
    );
  }, [aiRoles, profile]);

  const savedJobIds = useMemo(() => new Set(savedJobs.map((j) => j.id)), [savedJobs]);

  const availableRolesForGap = useMemo(() => {
    const map = new Map<string, JobRoleGuidance>();
    if (activeSearchResult) map.set(activeSearchResult.id, activeSearchResult);
    for (const j of savedJobs) map.set(j.id, j);
    for (const j of recomputedAiRoles) map.set(j.id, j);
    return Array.from(map.values());
  }, [activeSearchResult, savedJobs, recomputedAiRoles]);

  const handleSignIn = async () => {
    setAuthBannerError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      if (rawMsg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
        setAuthBannerError(
          `Google Sign-In is not enabled for "${host}" yet. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains (or open http://localhost:3000). You can also use all CareerPilot AI features locally without signing in.`,
        );
      } else {
        setAuthBannerError(
          rawMsg || 'Google Sign-In was cancelled or blocked by popup settings.',
        );
      }
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setProfile(loadInitialGuestProfile());
    setSavedJobs([]);
    setSavedRoadmaps([]);
    setActiveRoadmap(null);
    setRecentSearches([]);
    setChatMessages([]);
    setAiRoles([]);
    setActiveSearchResult(null);
    setSelectedGapRole(null);
    setRoadmapRoleQuery('');
    setAuthBannerError(null);
  };

  const handleSaveProfile = async (updated: UserProfile) => {
    setProfile(updated);
    if (user) {
      await saveUserProfile({ ...updated, userId: user.uid });
    } else {
      try {
        localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(updated));
        if (updated.profileCompleted) {
          localStorage.removeItem(ONBOARDING_SKIPPED_KEY);
        }
      } catch {
        // ignore storage failure
      }
    }
  };

  const handleSaveSkills = async (nextSkills: UserSkill[]) => {
    // Invalidate any search started with the previous skill set.
    jobScanRequestId.current += 1;
    // Clear previous matches immediately so alerts never show jobs based on outdated skills.
    setJobAlerts([]);
    setJobScanDemoMode(false);
    setJobScanMessage(nextSkills.length
      ? 'Your skills changed. Refreshing job matches with your updated skills...'
      : 'All skills were removed. Add skills to generate personalised job alerts.');
    setJobAlertsRead(true);

    setProfile((prev) => {
      const next = { ...prev, skills: nextSkills };
      if (!user) {
        try {
          localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
    if (user) {
      try {
        await updateUserSkills(user.uid, nextSkills);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to save skill changes to cloud.'));
      }
    }

    // Refresh only when there are skills to match. Empty skills must leave no stale alerts.
    setJobAlertsOpen(true);
    if (nextSkills.length > 0) {
      setJobScanMessage('Your skills were updated. Open AI Job Alerts and run a scan to refresh matches.');
    } else {
      setJobScanLoading(false);
    }
  };

  const handleQuickAddSkill = async (skillName: string, proficiency: SkillProficiency) => {
    const exists = profile.skills.some((s) => s.name.toLowerCase() === skillName.toLowerCase());
    if (exists) return;
    const newSkill: UserSkill = {
      id: `sk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: skillName,
      category: 'Technical & Domain',
      proficiency,
    };
    await handleSaveSkills([newSkill, ...profile.skills]);
  };

  const handleToggleSaveJob = async (job: JobRoleGuidance) => {
    const isSaved = savedJobIds.has(job.id);
    if (isSaved) {
      setSavedJobs((prev) => prev.filter((j) => j.id !== job.id));
      if (user) {
        try {
          await removeSavedJob(user.uid, job.id);
        } catch (err) {
          setAuthBannerError(formatFriendlyError(err, 'Unable to remove saved job.'));
        }
      }
    } else {
      setSavedJobs((prev) => [job, ...prev]);
      if (user) {
        try {
          await saveJobGuidance(user.uid, job);
        } catch (err) {
          setAuthBannerError(formatFriendlyError(err, 'Unable to save job to cloud.'));
        }
      }
    }
  };

  const handleRemoveSavedJob = async (jobId: string) => {
    setSavedJobs((prev) => prev.filter((j) => j.id !== jobId));
    if (user) {
      try {
        await removeSavedJob(user.uid, jobId);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to remove saved job.'));
      }
    }
  };

  const handleRecordSearch = async (queryTitle: string, role: JobRoleGuidance) => {
    const record: JobSearchRecord = {
      id: `search-${Date.now()}`,
      userId: user?.uid || 'guest',
      queryTitle,
      matchPercentage: role.matchPercentage,
      missingCount: role.missingSkills.length,
    };
    setRecentSearches((prev) => [record, ...prev.slice(0, 14)]);
    if (user) {
      try {
        await recordJobSearch(user.uid, record);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to record search history.'));
      }
    }
  };

  const handleSaveRoadmap = async (roadmap: GeneratedRoadmap) => {
    setSavedRoadmaps((prev) => {
      const filtered = prev.filter((r) => r.id !== roadmap.id);
      return [roadmap, ...filtered];
    });
    if (user) {
      try {
        await saveRoadmap(user.uid, roadmap);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to save roadmap to cloud.'));
      }
    }
  };

  const handleToggleMilestone = async (roadmapId: string, stageId: string) => {
    const target = savedRoadmaps.find((r) => r.id === roadmapId) || activeRoadmap;
    if (!target) return;
    const exists = target.completedMilestones.includes(stageId);
    const nextCompleted = exists
      ? target.completedMilestones.filter((id) => id !== stageId)
      : [...target.completedMilestones, stageId];

    const updated = { ...target, completedMilestones: nextCompleted };
    setActiveRoadmap(updated);
    setSavedRoadmaps((prev) => prev.map((r) => (r.id === roadmapId ? updated : r)));

    if (user) {
      try {
        await updateRoadmapMilestones(user.uid, roadmapId, nextCompleted);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to update roadmap milestone progress.'));
      }
    }
  };

  const handleDeleteRoadmap = async (roadmapId: string) => {
    const remaining = savedRoadmaps.filter((r) => r.id !== roadmapId);
    setSavedRoadmaps(remaining);
    if (activeRoadmap?.id === roadmapId) {
      setActiveRoadmap(remaining[0] || null);
    }
    if (user) {
      try {
        await removeRoadmap(user.uid, roadmapId);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to delete roadmap.'));
      }
    }
  };

  const handleSendChat = async (userMsg: ChatMessage, assistantMsg: ChatMessage) => {
    setChatMessages((prev) => [...prev, userMsg, assistantMsg]);
    if (user) {
      try {
        await saveChatMessage(user.uid, userMsg);
        await saveChatMessage(user.uid, assistantMsg);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to sync chat history to cloud.'));
      }
    }
  };

  const handleClearChat = async () => {
    setChatMessages([]);
    if (user) {
      try {
        await clearChatMessages(user.uid);
      } catch (err) {
        setAuthBannerError(formatFriendlyError(err, 'Unable to clear cloud chat history.'));
      }
    }
  };

  const handleDeleteAllData = async () => {
    if (user) {
      await deleteAllUserData(user.uid);
      await signOut(auth);
    }
    try {
      localStorage.removeItem(GUEST_PROFILE_KEY);
      localStorage.removeItem(ONBOARDING_SKIPPED_KEY);
    } catch {
      // ignore
    }
    setProfile({
      ...createEmptyProfile('guest', '', ''),
      fullName: '',
        profileCompleted: false,
    });
    setSavedJobs([]);
    setSavedRoadmaps([]);
    setActiveRoadmap(null);
    setRecentSearches([]);
    setChatMessages([]);
    setAiRoles([]);
    setActiveSearchResult(null);
    setSelectedGapRole(null);
    setRoadmapRoleQuery('');
    setSectionHistory([]);
    setActiveSection('profile');
  };

  const handleInspectGap = (job: JobRoleGuidance) => {
    setSelectedGapRole(job);
    navigateToSection('gap');
  };

  const handleBuildRoadmap = (roleTitle: string) => {
    setRoadmapRoleQuery(roleTitle);
    navigateToSection('resources');
  };

  const handleSearchFromHome = (query: string) => {
    setPendingSearchQuery(query);
    navigateToSection('search');
  };

  const handleAskAiFromHome = (prompt: string) => {
    setPendingChatPrompt(prompt);
    setChatboxOpen(true);
  };

  const handleSkipOnboarding = () => {
    try {
      localStorage.setItem(ONBOARDING_SKIPPED_KEY, 'true');
    } catch {
      // ignore
    }
    navigateToSection('dashboard');
  };

  const profileCompletion = computeProfileCompletion(profile);

  if (!authLoading && !user && !hasEnteredApp) {
    return <LandingPage onLaunch={() => setHasEnteredApp(true)} onSignIn={() => void handleSignIn()} />;
  }

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#070B19] text-slate-900 dark:text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={navigateToSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        profileCompletionPercent={profileCompletion}
        skillsCount={profile.skills.length}
        savedJobsCount={savedJobs.length}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          activeSection={activeSection}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          user={user}
          authLoading={authLoading}
          onSignIn={() => void handleSignIn()}
          onSignOut={() => void handleSignOut()}
          onGoToProfile={() => navigateToSection('profile')}
          unreadJobCount={jobAlertsRead ? 0 : jobAlerts.length}
          onOpenJobAlerts={() => { setJobAlertsOpen(true); setJobAlertsRead(true); }}
        />

        {authBannerError && (
          <div className="mx-4 sm:mx-6 mt-4 px-4 py-2.5 rounded-lg border border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
            <span>{authBannerError}</span>
            <button
              type="button"
              onClick={() => setAuthBannerError(null)}
              className="font-medium underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto">
          {activeSection === 'dashboard' && (
            <DashboardModule
              profile={profile}
              aiRoles={recomputedAiRoles}
              savedJobs={savedJobs}
              savedRoadmaps={savedRoadmaps}
              recentSearches={recentSearches}
              isSignedIn={Boolean(user)}
              onSignIn={() => void handleSignIn()}
              onNavigate={navigateToSection}
              onOpenRoadmap={(rm) => {
                setActiveRoadmap(rm);
                navigateToSection('resources');
              }}
              onRemoveSavedJob={handleRemoveSavedJob}
              onInspectGap={handleInspectGap}
              onSearchFromHome={handleSearchFromHome}
              onAskAiFromHome={handleAskAiFromHome}
              onOpenChatbox={() => setChatboxOpen(true)}
            />
          )}

          {activeSection === 'profile' && (
            <ProfileModule
              key={profile.userId}
              profile={profile}
              onSaveProfile={handleSaveProfile}
              onDeleteAllData={handleDeleteAllData}
              onGoToDashboard={() => navigateToSection('dashboard')}
              onSkipOnboarding={handleSkipOnboarding}
              isSignedIn={Boolean(user)}
              isOnboardingPrompt={!profile.profileCompleted}
            />
          )}

          {activeSection === 'skills' && (
            <SkillsModule skills={profile.skills} onSaveSkills={handleSaveSkills} />
          )}

          {activeSection === 'eligibility' && (
            <EligibilityModule
              profile={profile}
              aiRoles={recomputedAiRoles}
              onSetAiRoles={setAiRoles}
              savedJobIds={savedJobIds}
              onToggleSaveJob={handleToggleSaveJob}
              onInspectGap={handleInspectGap}
              onBuildRoadmap={handleBuildRoadmap}
            />
          )}

          {activeSection === 'search' && (
            <JobSearchModule
              profile={profile}
              recentSearches={recentSearches}
              activeSearchResult={activeSearchResult}
              pendingSearchQuery={pendingSearchQuery}
              onClearPendingSearch={() => setPendingSearchQuery(null)}
              onSetSearchResult={setActiveSearchResult}
              onClearSearchResult={() => setActiveSearchResult(null)}
              onRecordSearch={handleRecordSearch}
              savedJobIds={savedJobIds}
              onToggleSaveJob={handleToggleSaveJob}
              onInspectGap={handleInspectGap}
              onBuildRoadmap={handleBuildRoadmap}
            />
          )}

          {activeSection === 'gap' && (
            <SkillGapModule
              profile={profile}
              availableRoles={availableRolesForGap}
              selectedRole={selectedGapRole}
              onSelectRole={setSelectedGapRole}
              onQuickAddSkill={handleQuickAddSkill}
              onBuildRoadmap={handleBuildRoadmap}
            />
          )}

          {activeSection === 'classroom' && (
            <ClassroomModule profile={profile} />
          )}

          {activeSection === 'resources' && (
            <ResourcesModule
              profile={profile}
              initialRoleQuery={roadmapRoleQuery}
              savedRoadmaps={savedRoadmaps}
              activeRoadmap={activeRoadmap}
              onSetActiveRoadmap={setActiveRoadmap}
              onSaveRoadmap={handleSaveRoadmap}
              onToggleMilestone={handleToggleMilestone}
              onDeleteRoadmap={handleDeleteRoadmap}
            />
          )}

          {activeSection === 'assistant' && (
            <AssistantModule
              profile={profile}
              savedJobs={savedJobs}
              messages={chatMessages}
              onSendMessage={handleSendChat}
              onClearChat={handleClearChat}
            />
          )}
        </main>
      </div>

      <JobAlertsPanel
        open={jobAlertsOpen}
        onClose={() => setJobAlertsOpen(false)}
        jobs={jobAlerts}
        loading={jobScanLoading}
        demoMode={jobScanDemoMode}
        message={jobScanMessage}
        initialTargetRole={profile.careerPreferences.trim() || profile.interests[0] || 'Software Developer'}
        initialLocation={[profile.city, profile.state, profile.country].filter(Boolean).join(', ') || 'India'}
        skills={profile.skills.map((skill) => skill.name)}
        onScan={(role, location, level) => void scanJobs(role, location, level)}
      />

      {activeSection !== 'assistant' && (
        <FloatingAiChatbox
          profile={profile}
          savedJobs={savedJobs}
          messages={chatMessages}
          isOpen={chatboxOpen}
          onToggleOpen={setChatboxOpen}
          pendingPrompt={pendingChatPrompt}
          onClearPendingPrompt={() => setPendingChatPrompt(null)}
          onSendMessage={handleSendChat}
          onClearChat={handleClearChat}
          onExpandToFullView={() => {
            setChatboxOpen(false);
            navigateToSection('assistant');
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CareerPilotWorkspace />
    </ErrorBoundary>
  );
}
