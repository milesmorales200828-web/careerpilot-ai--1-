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

  // Exact normalized match first
  const exact = userSkills.find((s) => normalize(s.name) === reqNorm);
  if (exact) return exact;

  // Substring / alias match (e.g., "React.js" vs "React", "Python 3" vs "Python")
  return userSkills.find((s) => {
    const userNorm = normalize(s.name);
    if (!userNorm) return false;
    return (
      (reqNorm.length >= 3 && userNorm.includes(reqNorm)) ||
      (userNorm.length >= 3 && reqNorm.includes(userNorm))
    );
  });
}

function parseMinExperienceYears(expText: string): number {
  const match = expText.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  return Number.parseFloat(match[1]) || 0;
}

function computeEducationAlignment(
  profile: UserProfile,
  requiredQualifications: string[],
): { score: number; max: number; note: string } {
  const max = 15;
  const qualText = normalize(
    `${profile.highestQualification} ${profile.degree} ${profile.specialization}`,
  );
  const reqCombined = normalize(requiredQualifications.join(' '));

  if (!profile.highestQualification && !profile.degree) {
    return { score: 4, max, note: 'Add education details for full qualification alignment.' };
  }

  let tierScore = 8;
  const isMastersOrPhd = /master|m\.tech|m\.sc|mba|phd|doctorate/.test(qualText);
  const isBachelors = /bachelor|b\.tech|b\.e|b\.sc|b\.com|bba|ba|undergraduate/.test(qualText);
  const isDiploma = /diploma|associate|certificate/.test(qualText);

  if (/phd|doctorate/.test(reqCombined)) {
    tierScore = /phd|doctorate/.test(qualText) ? 12 : isMastersOrPhd ? 8 : 4;
  } else if (/master|postgraduate|mba/.test(reqCombined)) {
    tierScore = isMastersOrPhd ? 12 : isBachelors ? 9 : 5;
  } else if (/bachelor|degree|graduate/.test(reqCombined)) {
    tierScore = isMastersOrPhd || isBachelors ? 12 : isDiploma ? 7 : 5;
  } else {
    tierScore = isMastersOrPhd || isBachelors ? 12 : 9;
  }

  // Domain keyword bonus up to 3 points
  const userTokens = qualText.split(' ').filter((w) => w.length >= 4);
  const hasDomainOverlap = userTokens.some((tok) => reqCombined.includes(tok));
  const score = Math.min(max, tierScore + (hasDomainOverlap ? 3 : 1));
  return {
    score,
    max,
    note: hasDomainOverlap
      ? 'Academic background aligns closely with role requirements.'
      : 'Qualification tier evaluated; specialization differs slightly from core requirement.',
  };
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
 * Transparent Weighted Matching Algorithm:
 * - Technical Skills: 55% (Advanced = 1.0, Intermediate = 0.85, Beginner = 0.55 [flagged yellow for assessment], Missing = 0)
 * - Soft Skills: 15% (Matched = 1.0/0.85/0.6, Unassessed = 0.25 [flagged yellow])
 * - Education Alignment: 15%
 * - Experience Alignment: 15%
 */
export function computeWeightedJobMatch(
  profile: UserProfile,
  role: RawRoleSpec,
): JobRoleGuidance {
  const userSkills = profile.skills || [];

  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];
  const unassessedSkills: string[] = [];

  // 1. Technical Skills (55%)
  const techReqs = role.requiredTechnicalSkills.length > 0 ? role.requiredTechnicalSkills : ['Domain Fundamentals'];
  let techCredit = 0;

  for (const req of techReqs) {
    const matched = findMatchingUserSkill(req, userSkills);
    if (!matched) {
      missingSkills.push(req);
    } else if (matched.proficiency === 'advanced') {
      techCredit += 1.0;
      matchingSkills.push(`${req} (Advanced)`);
    } else if (matched.proficiency === 'intermediate') {
      techCredit += 0.85;
      matchingSkills.push(`${req} (Intermediate)`);
    } else {
      techCredit += 0.55;
      unassessedSkills.push(`${req} (Beginner — Needs Assessment)`);
    }
  }
  const technicalMax = 55;
  const technicalScore = Math.round((techCredit / techReqs.length) * technicalMax);

  // 2. Soft Skills (15%)
  const softReqs = role.requiredSoftSkills.length > 0 ? role.requiredSoftSkills : ['Communication'];
  let softCredit = 0;
  for (const req of softReqs) {
    const matched = findMatchingUserSkill(req, userSkills);
    if (!matched) {
      // Soft skills not explicitly added to profile are marked as needing assessment (yellow) rather than hard missing
      unassessedSkills.push(`${req} (Unassessed Soft Skill)`);
      softCredit += 0.25;
    } else if (matched.proficiency === 'advanced') {
      softCredit += 1.0;
      matchingSkills.push(`${req} (Advanced)`);
    } else if (matched.proficiency === 'intermediate') {
      softCredit += 0.85;
      matchingSkills.push(`${req} (Intermediate)`);
    } else {
      softCredit += 0.6;
      unassessedSkills.push(`${req} (Beginner)`);
    }
  }
  const softMax = 15;
  const softScore = Math.round((softCredit / softReqs.length) * softMax);

  // 3. Education Alignment (15%)
  const edu = computeEducationAlignment(profile, role.requiredQualifications);

  // 4. Experience Alignment (15%)
  const experienceMax = 15;
  const reqYears = parseMinExperienceYears(role.experienceRequirement);
  const userYears = Math.max(0, profile.workExperienceYears || 0);
  let experienceScore = experienceMax;
  if (reqYears > 0) {
    const ratio = Math.min(1, userYears / reqYears);
    experienceScore = Math.round(ratio * experienceMax);
  }

  const totalScore = Math.min(
    100,
    Math.max(0, technicalScore + softScore + edu.score + experienceScore),
  );

  const breakdown: WeightedBreakdown = {
    technicalScore,
    technicalMax,
    softScore,
    softMax,
    educationScore: edu.score,
    educationMax: edu.max,
    experienceScore,
    experienceMax,
    totalScore,
    formulaSummary: `Tech ${technicalScore}/${technicalMax} + Soft ${softScore}/${softMax} + Education ${edu.score}/${edu.max} + Experience ${experienceScore}/${experienceMax} = ${totalScore}%`,
  };

  return {
    id: role.id,
    jobTitle: role.jobTitle,
    industry: role.industry,
    description: role.description,
    responsibilities: role.responsibilities || [],
    requiredQualifications: role.requiredQualifications,
    requiredTechnicalSkills: role.requiredTechnicalSkills,
    requiredSoftSkills: role.requiredSoftSkills,
    experienceRequirement: role.experienceRequirement,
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
        : 'AI-generated role guidance — verify official employer requirements before applying. Does not guarantee employment.',
  };
}
