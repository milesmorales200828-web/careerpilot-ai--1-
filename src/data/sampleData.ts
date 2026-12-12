import type { RawRoleSpec } from '../lib/matching';
import type { SkillCategory, UserProfile, UserSkill } from '../types/career';

export const SKILL_CATALOG: { category: SkillCategory; skills: string[] }[] = [
  {
    category: 'Programming Language',
    skills: ['Python', 'JavaScript', 'TypeScript', 'Java', 'C++', 'C#', 'Go', 'Rust', 'SQL', 'R'],
  },
  {
    category: 'Framework & Library',
    skills: ['React', 'Next.js', 'Node.js', 'Express', 'Django', 'FastAPI', 'Spring Boot', 'Angular', 'Tailwind CSS', 'Pandas'],
  },
  {
    category: 'Database & Cloud',
    skills: ['PostgreSQL', 'MySQL', 'MongoDB', 'Firestore', 'Redis', 'AWS', 'Google Cloud', 'Docker', 'Kubernetes'],
  },
  {
    category: 'Tool & Platform',
    skills: ['Git', 'Power BI', 'Tableau', 'Excel', 'Figma', 'Linux', 'Postman', 'Jira', 'Google Analytics'],
  },
  {
    category: 'Technical & Domain',
    skills: [
      'Data Structures & Algorithms',
      'REST APIs',
      'Machine Learning',
      'Financial Accounting',
      'CAD / SolidWorks',
      'Network Security',
      'SEO & Content Strategy',
      'HR Operations & Compliance',
      'Statistical Analysis',
      'System Design',
    ],
  },
  {
    category: 'Soft Skill',
    skills: [
      'Communication',
      'Problem Solving',
      'Analytical Thinking',
      'Stakeholder Management',
      'Leadership',
      'Time Management',
      'Team Collaboration',
      'Adaptability',
    ],
  },
];

export const POPULAR_SEARCH_ROLES = [
  'Software Developer',
  'Data Analyst',
  'Cybersecurity Analyst',
  'Accountant',
  'Mechanical Engineer',
  'Digital Marketer',
  'HR Executive',
  'Government Jobs',
];

export function createEmptyProfile(userId: string, fullName = '', email = ''): UserProfile {
  return {
    userId,
    fullName: fullName || 'Career Explorer',
    age: null,
    country: '',
    state: '',
    city: '',
    email,
    highestQualification: "Bachelor's Degree",
    degree: '',
    specialization: '',
    institution: '',
    graduationYear: '2025',
    employmentStatus: 'Student / Fresh Graduate',
    workExperienceYears: 0,
    experienceSummary: '',
    interests: [],
    careerPreferences: '',
    skills: [],
    profileCompleted: false,
  };
}

export const SAMPLE_DEMO_SKILLS: UserSkill[] = [
  { id: 'sk-python', name: 'Python', category: 'Programming Language', proficiency: 'intermediate' },
  { id: 'sk-sql', name: 'SQL', category: 'Programming Language', proficiency: 'intermediate' },
  { id: 'sk-excel', name: 'Excel', category: 'Tool & Platform', proficiency: 'advanced' },
  { id: 'sk-js', name: 'JavaScript', category: 'Programming Language', proficiency: 'beginner' },
  { id: 'sk-comm', name: 'Communication', category: 'Soft Skill', proficiency: 'intermediate' },
  { id: 'sk-prob', name: 'Problem Solving', category: 'Soft Skill', proficiency: 'intermediate' },
];

export const SAMPLE_DEMO_ROLES: RawRoleSpec[] = [
  {
    id: 'sample-data-analyst',
    jobTitle: 'Junior Data Analyst',
    industry: 'Analytics & Business Intelligence',
    description:
      'Collects, cleans, and interprets operational datasets to build actionable dashboards and KPI reports for product and business teams.',
    responsibilities: [
      'Write SQL queries to extract and validate structured business data.',
      'Build interactive dashboards in Power BI or Tableau.',
      'Identify trends, anomalies, and cohort insights using Python or Excel.',
    ],
    requiredQualifications: ["Bachelor's Degree in Computer Science, Statistics, Economics, or related field"],
    requiredTechnicalSkills: ['SQL', 'Python', 'Excel', 'Power BI', 'Statistical Analysis'],
    requiredSoftSkills: ['Communication', 'Analytical Thinking', 'Problem Solving'],
    experienceRequirement: '0-2 years of internship, project, or analyst experience',
    eligibilityExplanation:
      'Strong alignment with foundational SQL, Excel, and Python skills. Learning Power BI and applied statistics will raise readiness significantly.',
    recommendedNextSteps: [
      'Complete a Power BI dashboard portfolio project using public datasets.',
      'Practice intermediate SQL window functions and joins.',
      'Document 2 end-to-end exploratory data analysis case studies.',
    ],
    sourceType: 'sample-demo',
  },
  {
    id: 'sample-software-developer',
    jobTitle: 'Associate Software Developer',
    industry: 'Software Engineering',
    description:
      'Designs, develops, and maintains web applications, APIs, and automated tests in collaborative engineering teams.',
    responsibilities: [
      'Build responsive frontend interfaces and RESTful backend endpoints.',
      'Participate in code reviews, debugging, and version control workflows.',
      'Optimize database queries and application performance.',
    ],
    requiredQualifications: ["Bachelor's Degree in Computer Science, IT, or equivalent practical portfolio"],
    requiredTechnicalSkills: ['JavaScript', 'TypeScript', 'React', 'Node.js', 'Git', 'SQL'],
    requiredSoftSkills: ['Problem Solving', 'Team Collaboration', 'Communication'],
    experienceRequirement: '0-2 years of software project or internship experience',
    eligibilityExplanation:
      'Your database and scripting basics transfer well, though production frontend/backend frameworks like React and Node.js are key growth areas.',
    recommendedNextSteps: [
      'Strengthen JavaScript fundamentals and adopt TypeScript.',
      'Build a full-stack CRUD application with React and Node.js.',
      'Use Git branching and pull requests consistently across projects.',
    ],
    sourceType: 'sample-demo',
  },
  {
    id: 'sample-business-operations-analyst',
    jobTitle: 'Business Operations Associate',
    industry: 'Operations & Strategy',
    description:
      'Streamlines internal workflows, tracks operational metrics, and supports cross-functional teams with process reporting and forecasting.',
    responsibilities: [
      'Monitor operational KPIs and automate spreadsheet reporting.',
      'Coordinate process improvements with finance, product, and support.',
      'Prepare executive summaries and quarterly operational reviews.',
    ],
    requiredQualifications: ["Bachelor's Degree in Business, Engineering, Economics, or related discipline"],
    requiredTechnicalSkills: ['Excel', 'SQL', 'Google Analytics', 'Data Visualization'],
    requiredSoftSkills: ['Communication', 'Stakeholder Management', 'Time Management'],
    experienceRequirement: '0-1 years experience in operations or analytics',
    eligibilityExplanation:
      'High readiness in Excel and structured problem solving makes this a practical entry path while building deeper technical tooling.',
    recommendedNextSteps: [
      'Master pivot modeling and automated reporting workflows.',
      'Add stakeholder presentation examples to your portfolio.',
    ],
    sourceType: 'sample-demo',
  },
];
