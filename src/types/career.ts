export type SkillProficiency = 'beginner' | 'intermediate' | 'advanced';

export type SkillCategory =
  | 'Programming Language'
  | 'Framework & Library'
  | 'Database & Cloud'
  | 'Tool & Platform'
  | 'Technical & Domain'
  | 'Soft Skill';

export interface UserSkill {
  id: string;
  name: string;
  category: SkillCategory | string;
  proficiency: SkillProficiency;
}

export interface UserProfile {
  userId: string;
  fullName: string;
  age: number | null;
  country: string;
  state: string;
  city: string;
  email: string;
  highestQualification: string;
  degree: string;
  specialization: string;
  institution: string;
  graduationYear: string;
  employmentStatus: string;
  workExperienceYears: number;
  experienceSummary: string;
  interests: string[];
  careerPreferences: string;
  skills: UserSkill[];
  profileCompleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeightedBreakdown {
  technicalScore: number;
  technicalMax: number;
  softScore: number;
  softMax: number;
  educationScore: number;
  educationMax: number;
  experienceScore: number;
  experienceMax: number;
  totalScore: number;
  formulaSummary: string;
}

export interface JobRoleGuidance {
  id: string;
  jobTitle: string;
  industry: string;
  description: string;
  responsibilities: string[];
  requiredQualifications: string[];
  requiredTechnicalSkills: string[];
  requiredSoftSkills: string[];
  experienceRequirement: string;
  verificationQuestions?: string[];
  matchingSkills: string[];
  missingSkills: string[];
  unassessedSkills: string[];
  eligibilityExplanation: string;
  matchPercentage: number;
  breakdown: WeightedBreakdown;
  recommendedNextSteps: string[];
  priorityLearningPlan?: {
    skill: string;
    priority: 'High' | 'Medium' | 'Foundation';
    whyItMatters: string;
  }[];
  preparationPlan?: string[];
  sourceType: 'ai-guidance' | 'sample-demo';
  disclaimer: string;
  providersUsed?: string[];
  providersFailed?: string[];
  providerConsensus?: 'four-provider' | 'multi-provider' | 'single-provider';
}

export interface VerifiedResource {
  title: string;
  url: string;
  provider: string;
  type: 'free-website' | 'youtube' | 'official-docs' | 'free-course' | 'practice' | 'coding-platform' | 'interview-prep' | 'paid-optional';
  isFree: boolean;
  summary: string;
}

export interface RoadmapStage {
  id: string;
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  duration: string;
  skillsCovered: string[];
  revisionOnly: boolean;
  objectives: string[];
}

export interface WeeklyScheduleItem {
  weekRange: string;
  focusTopic: string;
  hoursPerWeek: string;
  deliverable: string;
}

export interface ProjectIdea {
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Portfolio-Grade';
  description: string;
  skillsApplied: string[];
}

export interface GeneratedRoadmap {
  id: string;
  targetRole: string;
  estimatedDuration: string;
  skippedSkills: string[];
  revisionSkills: string[];
  skillsToLearn: string[];
  stages: RoadmapStage[];
  resources: VerifiedResource[];
  projectIdeas: ProjectIdea[];
  interviewPrep: {
    topic: string;
    tips: string;
    resourceTitle?: string;
    resourceUrl?: string;
  }[];
  weeklySchedule: WeeklyScheduleItem[];
  groundedSources: { title: string; url: string }[];
  completedMilestones: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JobSearchRecord {
  id: string;
  userId: string;
  queryTitle: string;
  matchPercentage: number;
  missingCount: number;
  createdAt?: unknown;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: { title: string; url: string }[];
  createdAt?: unknown;
}

export type AppSection =
  | 'dashboard'
  | 'profile'
  | 'skills'
  | 'eligibility'
  | 'search'
  | 'gap'
  | 'resources'
  | 'classroom'
  | 'assistant';
