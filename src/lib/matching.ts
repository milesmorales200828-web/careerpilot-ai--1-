import type { JobRoleGuidance, UserProfile, UserSkill, WeightedBreakdown } from '../types/career';

function normalize(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingUserSkill(requiredSkill: string, userSkills: UserSkill[]): UserSkill | undefined {
  const reqNorm = normalize(requiredSkill);
  if (!reqNorm) return undefined;

  const exact = userSkills.find((skill) => normalize(skill.name) === reqNorm);
  if (exact) return exact;

  return userSkills.find((skill) => {
    const userNorm = normalize(skill.name);
    if (!userNorm) return false;
    return (
      (reqNorm.length >= 3 && userNorm.includes(reqNorm)) ||
      (userNorm.length >= 3 && reqNorm.includes(userNorm))
    );
  });
}

export interface RawRoleSpec {
  id: string;
  jobTitle: string;
  industry: string;
  description: string;
  responsibilities?: string[];
  requiredQualifications: string[];
  requiredTechnicalSkills: string[];
  requiredSoftSkills: string[];
  experienceRequirement: string;
  verificationQuestions?: string[];
  eligibilityExplanation: string;
  recommendedNextSteps: string[];
  priorityLearningPlan?: {
    skill: string;
    priority: 'High' | 'Medium' | 'Foundation';
    whyItMatters: string;
  }[];
  preparationPlan?: string[];
  sourceType: 'ai-guidance' | 'sample-demo';
}

/**
 * Strict skill-only match:
 * - Technical skills and soft skills are the only inputs to matchPercentage.
 * - Advanced = 1.0, Intermediate = 0.85, Beginner = 0.55.
 * - A missing skill = 0. No credit is given for unlisted/unassessed skills.
 * - Education and experience are deliberately excluded from the percentage.
 * - If the user has no matching skills, the result is 0%.
 */
export function computeWeightedJobMatch(
  profile: UserProfile,
  role: RawRoleSpec,
): JobRoleGuidance {
  const userSkills = Array.isArray(profile.skills) ? profile.skills : [];
  const technicalRequirements = Array.isArray(role.requiredTechnicalSkills)
    ? role.requiredTechnicalSkills.filter((skill) => Boolean(normalize(skill)))
    : [];
  const softRequirements = Array.isArray(role.requiredSoftSkills)
    ? role.requiredSoftSkills.filter((skill) => Boolean(normalize(skill)))
    : [];

  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];
  const unassessedSkills: string[] = [];

  const proficiencyCredit = (proficiency: UserSkill['proficiency']): number => {
    if (proficiency === 'advanced') return 1;
    if (proficiency === 'intermediate') return 0.85;
    return 0.55;
  };

  const scoreCategory = (requirements: string[], category: 'technical' | 'soft') => {
    let earned = 0;

    for (const requiredSkill of requirements) {
      const matched = findMatchingUserSkill(requiredSkill, userSkills);

      if (!matched) {
        missingSkills.push(requiredSkill);
        continue;
      }

      const credit = proficiencyCredit(matched.proficiency);
      earned += credit;

      // Keep the display groups mutually exclusive: beginner skills are listed
      // only under Needs Assessment, while intermediate/advanced are Available.
      if (matched.proficiency === 'beginner') {
        unassessedSkills.push(`${requiredSkill} (Beginner — Needs Improvement)`);
      } else {
        matchingSkills.push(`${requiredSkill} (${matched.proficiency[0].toUpperCase()}${matched.proficiency.slice(1)})`);
      }
    }

    const max = requirements.length;
    const weightedMax = category === 'technical' ? 55 : 15;
    const score = max > 0 ? (earned / max) * weightedMax : 0;
    return { score, weightedMax: max > 0 ? weightedMax : 0 };
  };

  const technical = scoreCategory(technicalRequirements, 'technical');
  const soft = scoreCategory(softRequirements, 'soft');

  // Renormalize over categories that actually have requirements. This prevents
  // a role with no soft-skill list from being unfairly capped at 85%.
  const availableWeight = technical.weightedMax + soft.weightedMax;
  const earnedWeight = technical.score + soft.score;
  const totalScore = availableWeight > 0
    ? Math.round((earnedWeight / availableWeight) * 100)
    : 0;

  const technicalScore = Math.round(technical.score);
  const softScore = Math.round(soft.score);

  const breakdown: WeightedBreakdown = {
    technicalScore,
    technicalMax: technical.weightedMax,
    softScore,
    softMax: soft.weightedMax,
    educationScore: 0,
    educationMax: 0,
    experienceScore: 0,
    experienceMax: 0,
    totalScore,
    formulaSummary: `Skills only: Technical ${technicalScore}/${technical.weightedMax} + Soft ${softScore}/${soft.weightedMax}; Education and experience excluded = ${totalScore}%`,
  };

  return {
    id: role.id,
    jobTitle: role.jobTitle,
    industry: role.industry,
    description: role.description,
    responsibilities: role.responsibilities || [],
    requiredQualifications: role.requiredQualifications || [],
    requiredTechnicalSkills: technicalRequirements,
    requiredSoftSkills: softRequirements,
    experienceRequirement: role.experienceRequirement,
    verificationQuestions: role.verificationQuestions || [],
    matchingSkills,
    missingSkills,
    unassessedSkills,
    eligibilityExplanation: role.eligibilityExplanation,
    matchPercentage: totalScore,
    breakdown,
    recommendedNextSteps: role.recommendedNextSteps,
    priorityLearningPlan: role.priorityLearningPlan,
    preparationPlan: role.preparationPlan,
    sourceType: role.sourceType,
    disclaimer:
      role.sourceType === 'sample-demo'
        ? 'Sample demonstration data — illustrative guidance only, not a live job vacancy or guaranteed eligibility.'
        : 'AI-generated role guidance — verify official employer requirements before applying. This skill-match percentage does not establish formal eligibility or guarantee employment.',
  };
}
