import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { createEmptyProfile } from '../data/sampleData';
import { computeWeightedJobMatch } from './matching';
import type {
  ChatMessage,
  GeneratedRoadmap,
  JobRoleGuidance,
  JobSearchRecord,
  SkillProficiency,
  UserProfile,
  UserSkill,
} from '../types/career';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string, maxLen = 100): string {
  const cleaned = (raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, maxLen);
  return cleaned || `id-${Date.now()}`;
}

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Number.isFinite(ts) ? ts : 0;
  if (typeof ts === 'string') {
    const parsed = Date.parse(ts);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (typeof ts === 'object') {
    const maybe = ts as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof maybe.toMillis === 'function') {
      return maybe.toMillis();
    }
    if (typeof maybe.seconds === 'number') {
      return maybe.seconds * 1000 + Math.floor((maybe.nanoseconds || 0) / 1e6);
    }
  }
  return 0;
}

function sanitizeProficiency(prof: unknown): SkillProficiency {
  return prof === 'beginner' || prof === 'intermediate' || prof === 'advanced'
    ? prof
    : 'intermediate';
}

function sanitizeSkills(skills: UserSkill[]): UserSkill[] {
  return (skills || [])
    .filter((s) => s && typeof s.name === 'string' && s.name.trim().length > 0)
    .slice(0, 100)
    .map((s) => ({
      id: sanitizeId(s.id, 64),
      name: s.name.trim().slice(0, 100),
      category: (s.category || 'Technical & Domain').slice(0, 40),
      proficiency: sanitizeProficiency(s.proficiency),
    }));
}

function sanitizeAge(age: unknown): number | null {
  if (typeof age !== 'number' || !Number.isFinite(age)) return null;
  const rounded = Math.round(age);
  if (rounded < 13 || rounded > 120) return null;
  return rounded;
}

export async function getOrCreateUserProfile(
  userId: string,
  displayName: string,
  email: string,
): Promise<UserProfile> {
  const ref = doc(db, 'users', userId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfile>;
      return {
        ...createEmptyProfile(userId, displayName, email),
        ...data,
        userId,
        interests: Array.isArray(data.interests) ? data.interests : [],
        skills: Array.isArray(data.skills) ? data.skills : [],
      };
    }

    const initial = createEmptyProfile(userId, displayName, email);
    const payload = {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${userId}`);
  }
}

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const userId = profile.userId;
  const ref = doc(db, 'users', userId);
  try {
    const existing = await getDoc(ref);
    const cleanSkills = sanitizeSkills(profile.skills);
    const cleanInterests = (profile.interests || [])
      .filter((i) => typeof i === 'string' && i.trim().length > 0)
      .slice(0, 30)
      .map((i) => i.trim().slice(0, 200));
    const cleanAge = sanitizeAge(profile.age);
    const cleanExp = Math.min(70, Math.max(0, Number(profile.workExperienceYears) || 0));

    if (!existing.exists()) {
      await setDoc(ref, {
        userId,
        fullName: profile.fullName.trim().slice(0, 120) || 'Career Explorer',
        age: cleanAge,
        country: profile.country.trim().slice(0, 100),
        state: profile.state.trim().slice(0, 100),
        city: profile.city.trim().slice(0, 100),
        email: profile.email.trim().slice(0, 180),
        highestQualification: profile.highestQualification.slice(0, 120),
        degree: profile.degree.trim().slice(0, 150),
        specialization: profile.specialization.trim().slice(0, 150),
        institution: profile.institution.trim().slice(0, 180),
        graduationYear: profile.graduationYear.trim().slice(0, 10),
        employmentStatus: profile.employmentStatus.slice(0, 80),
        workExperienceYears: cleanExp,
        experienceSummary: profile.experienceSummary.slice(0, 2000),
        interests: cleanInterests,
        careerPreferences: profile.careerPreferences.slice(0, 1000),
        skills: cleanSkills,
        profileCompleted: Boolean(profile.profileCompleted),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        fullName: profile.fullName.trim().slice(0, 120) || 'Career Explorer',
        age: cleanAge,
        country: profile.country.trim().slice(0, 100),
        state: profile.state.trim().slice(0, 100),
        city: profile.city.trim().slice(0, 100),
        email: profile.email.trim().slice(0, 180),
        highestQualification: profile.highestQualification.slice(0, 120),
        degree: profile.degree.trim().slice(0, 150),
        specialization: profile.specialization.trim().slice(0, 150),
        institution: profile.institution.trim().slice(0, 180),
        graduationYear: profile.graduationYear.trim().slice(0, 10),
        employmentStatus: profile.employmentStatus.slice(0, 80),
        workExperienceYears: cleanExp,
        experienceSummary: profile.experienceSummary.slice(0, 2000),
        interests: cleanInterests,
        careerPreferences: profile.careerPreferences.slice(0, 1000),
        skills: cleanSkills,
        profileCompleted: Boolean(profile.profileCompleted),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
  }
}

export async function updateUserSkills(userId: string, skills: UserSkill[]): Promise<void> {
  const ref = doc(db, 'users', userId);
  const cleanSkills = sanitizeSkills(skills);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      const initial = createEmptyProfile(
        userId,
        auth.currentUser?.displayName || 'Career Explorer',
        auth.currentUser?.email || '',
      );
      await setDoc(ref, {
        ...initial,
        skills: cleanSkills,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        skills: cleanSkills,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
  }
}

export async function listSavedJobs(userId: string, profile: UserProfile): Promise<JobRoleGuidance[]> {
  const colPath = `users/${userId}/savedJobs`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', userId),
      limit(50),
    );
    const snap = await getDocs(q);
    const docs = snap.docs
      .map((d) => d.data())
      .sort(
        (a, b) =>
          (getTimestampMillis(b.updatedAt) || getTimestampMillis(b.createdAt)) -
          (getTimestampMillis(a.updatedAt) || getTimestampMillis(a.createdAt)),
      )
      .slice(0, 30);

    return docs.map((data) =>
      computeWeightedJobMatch(profile, {
        id: data.id,
        jobTitle: data.jobTitle,
        industry: data.industry,
        description: data.description,
        requiredQualifications: data.requiredQualifications || [],
        requiredTechnicalSkills: data.requiredTechnicalSkills || [],
        requiredSoftSkills: data.requiredSoftSkills || [],
        experienceRequirement: data.experienceRequirement || '',
        eligibilityExplanation: data.eligibilityExplanation || '',
        recommendedNextSteps: data.recommendedNextSteps || [],
        sourceType: data.sourceType === 'sample-demo' ? 'sample-demo' : 'ai-guidance',
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveJobGuidance(userId: string, job: JobRoleGuidance): Promise<void> {
  const jobId = sanitizeId(job.id);
  const ref = doc(db, `users/${userId}/savedJobs`, jobId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: jobId,
        userId,
        jobTitle: job.jobTitle.trim().slice(0, 160) || 'Career Role',
        industry: (job.industry || 'General').trim().slice(0, 100) || 'General',
        description: job.description.trim().slice(0, 2500) || 'Career role guidance generated by CareerPilot AI.',
        requiredQualifications: (job.requiredQualifications || []).slice(0, 20).map((s) => s.slice(0, 200)),
        requiredTechnicalSkills: (job.requiredTechnicalSkills || []).slice(0, 30).map((s) => s.slice(0, 200)),
        requiredSoftSkills: (job.requiredSoftSkills || []).slice(0, 20).map((s) => s.slice(0, 200)),
        experienceRequirement: (job.experienceRequirement || '').slice(0, 300),
        matchingSkills: (job.matchingSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        missingSkills: (job.missingSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        unassessedSkills: (job.unassessedSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        eligibilityExplanation: (job.eligibilityExplanation || '').slice(0, 2000),
        matchPercentage: Math.min(100, Math.max(0, Math.round(job.matchPercentage))),
        recommendedNextSteps: (job.recommendedNextSteps || []).slice(0, 15).map((s) => s.slice(0, 200)),
        sourceType: job.sourceType === 'sample-demo' ? 'sample-demo' : 'ai-guidance',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        matchingSkills: (job.matchingSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        missingSkills: (job.missingSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        unassessedSkills: (job.unassessedSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        matchPercentage: Math.min(100, Math.max(0, Math.round(job.matchPercentage))),
        eligibilityExplanation: (job.eligibilityExplanation || '').slice(0, 2000),
        recommendedNextSteps: (job.recommendedNextSteps || []).slice(0, 15).map((s) => s.slice(0, 200)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/savedJobs/${jobId}`);
  }
}

export async function removeSavedJob(userId: string, jobId: string): Promise<void> {
  const safeId = sanitizeId(jobId);
  try {
    await deleteDoc(doc(db, `users/${userId}/savedJobs`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/savedJobs/${safeId}`);
  }
}

export async function listRoadmaps(userId: string): Promise<GeneratedRoadmap[]> {
  const colPath = `users/${userId}/roadmaps`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', userId),
      limit(50),
    );
    const snap = await getDocs(q);
    const docs = snap.docs
      .map((d) => d.data())
      .sort(
        (a, b) =>
          (getTimestampMillis(b.updatedAt) || getTimestampMillis(b.createdAt)) -
          (getTimestampMillis(a.updatedAt) || getTimestampMillis(a.createdAt)),
      )
      .slice(0, 20);

    return docs.map((data) => {
      const payload = (data.roadmapDataJson || {}) as Partial<GeneratedRoadmap>;
      return {
        id: data.id,
        targetRole: data.targetRole,
        estimatedDuration: data.estimatedDuration,
        skippedSkills: data.skippedSkills || [],
        revisionSkills: payload.revisionSkills || [],
        skillsToLearn: data.skillsToLearn || [],
        stages: payload.stages || [],
        resources: payload.resources || [],
        projectIdeas: payload.projectIdeas || [],
        interviewPrep: payload.interviewPrep || [],
        weeklySchedule: payload.weeklySchedule || [],
        groundedSources: payload.groundedSources || [],
        completedMilestones: data.completedMilestones || [],
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveRoadmap(userId: string, roadmap: GeneratedRoadmap): Promise<void> {
  const roadmapId = sanitizeId(roadmap.id);
  const ref = doc(db, `users/${userId}/roadmaps`, roadmapId);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        id: roadmapId,
        userId,
        targetRole: roadmap.targetRole.trim().slice(0, 160) || 'Career Roadmap',
        estimatedDuration: roadmap.estimatedDuration.trim().slice(0, 120) || '8-12 weeks',
        skippedSkills: (roadmap.skippedSkills || []).slice(0, 40).map((s) => s.slice(0, 200)),
        skillsToLearn: (roadmap.skillsToLearn || []).slice(0, 40).map((s) => s.slice(0, 200)),
        completedMilestones: (roadmap.completedMilestones || []).slice(0, 100).map((s) => s.slice(0, 200)),
        totalMilestones: Math.min(200, (roadmap.stages || []).length),
        roadmapDataJson: {
          revisionSkills: roadmap.revisionSkills || [],
          stages: roadmap.stages || [],
          resources: roadmap.resources || [],
          projectIdeas: roadmap.projectIdeas || [],
          interviewPrep: roadmap.interviewPrep || [],
          weeklySchedule: roadmap.weeklySchedule || [],
          groundedSources: roadmap.groundedSources || [],
        },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        completedMilestones: (roadmap.completedMilestones || []).slice(0, 100).map((s) => s.slice(0, 200)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/roadmaps/${roadmapId}`);
  }
}

export async function updateRoadmapMilestones(
  userId: string,
  roadmapId: string,
  completedMilestones: string[],
): Promise<void> {
  const safeId = sanitizeId(roadmapId);
  const ref = doc(db, `users/${userId}/roadmaps`, safeId);
  try {
    await updateDoc(ref, {
      completedMilestones: completedMilestones.slice(0, 100).map((s) => s.slice(0, 200)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${userId}/roadmaps/${safeId}`);
  }
}

export async function removeRoadmap(userId: string, roadmapId: string): Promise<void> {
  const safeId = sanitizeId(roadmapId);
  try {
    await deleteDoc(doc(db, `users/${userId}/roadmaps`, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}/roadmaps/${safeId}`);
  }
}

export async function listRecentSearches(userId: string): Promise<JobSearchRecord[]> {
  const colPath = `users/${userId}/searches`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', userId),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as JobSearchRecord)
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt))
      .slice(0, 15);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function recordJobSearch(
  userId: string,
  record: Omit<JobSearchRecord, 'userId'>,
): Promise<void> {
  const searchId = sanitizeId(record.id);
  const ref = doc(db, `users/${userId}/searches`, searchId);
  try {
    await setDoc(ref, {
      id: searchId,
      userId,
      queryTitle: record.queryTitle.trim().slice(0, 160) || 'Career Role',
      matchPercentage: Math.min(100, Math.max(0, Math.round(record.matchPercentage))),
      missingCount: Math.min(100, Math.max(0, Math.round(record.missingCount))),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${userId}/searches/${searchId}`);
  }
}

export async function listChatMessages(userId: string): Promise<ChatMessage[]> {
  const colPath = `users/${userId}/chatMessages`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', userId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as ChatMessage)
      .sort((a, b) => getTimestampMillis(a.createdAt) - getTimestampMillis(b.createdAt))
      .slice(-40);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function saveChatMessage(userId: string, msg: ChatMessage): Promise<void> {
  const msgId = sanitizeId(msg.id);
  const ref = doc(db, `users/${userId}/chatMessages`, msgId);
  try {
    await setDoc(ref, {
      id: msgId,
      userId,
      role: msg.role === 'assistant' ? 'assistant' : 'user',
      content: msg.content.trim().slice(0, 8000) || '...',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${userId}/chatMessages/${msgId}`);
  }
}

export async function clearChatMessages(userId: string): Promise<void> {
  const colPath = `users/${userId}/chatMessages`;
  try {
    while (true) {
      const q = query(collection(db, colPath), where('userId', '==', userId), limit(100));
      const snap = await getDocs(q);
      if (snap.empty) break;
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colPath);
  }
}


export interface ClassroomProgressRecord {
  id: string;
  userId: string;
  role: string;
  topic: string;
  lessonTitle: string;
  currentSlide: number;
  totalSlides: number;
  completed: boolean;
  quizScore: number;
  quizTotal: number;
}

export async function saveClassroomProgress(
  userId: string,
  progress: ClassroomProgressRecord,
): Promise<void> {
  const progressId = sanitizeId(progress.id);
  const ref = doc(db, `users/${userId}/classroomProgress`, progressId);
  try {
    const existing = await getDoc(ref);
    const payload = {
      id: progressId,
      userId,
      role: progress.role.trim().slice(0, 120),
      topic: progress.topic.trim().slice(0, 160),
      lessonTitle: progress.lessonTitle.trim().slice(0, 200),
      currentSlide: Math.max(0, Math.min(100, Math.floor(progress.currentSlide))),
      totalSlides: Math.max(1, Math.min(100, Math.floor(progress.totalSlides))),
      completed: Boolean(progress.completed),
      quizScore: Math.max(0, Math.min(100, Math.floor(progress.quizScore))),
      quizTotal: Math.max(0, Math.min(100, Math.floor(progress.quizTotal))),
      ...(existing.exists() ? {} : { createdAt: serverTimestamp() }),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}/classroomProgress/${progressId}`);
  }
}

export async function deleteAllUserData(userId: string): Promise<void> {
  const subcollections = ['savedJobs', 'roadmaps', 'searches', 'chatMessages', 'classroomProgress'];
  try {
    for (const sub of subcollections) {
      while (true) {
        const colRef = collection(db, `users/${userId}/${sub}`);
        const q = query(colRef, where('userId', '==', userId), limit(100));
        const snap = await getDocs(q);
        if (snap.empty) break;
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', userId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${userId}`);
  }
}
