export type ResumeTemplateId =
  | 'jake'
  | 'ivy'
  | 'modern'
  | 'compact'
  | 'minimal'
  | 'academic';

export type ResumeSectionKey =
  | 'summary'
  | 'experience'
  | 'projects'
  | 'skills'
  | 'education'
  | 'certifications'
  | 'awards'
  | 'publications';

export type OneLinkThemeId =
  | 'obsidian'
  | 'snow'
  | 'slate'
  | 'blueprint'
  | 'emerald'
  | 'aurora';

export type OneLinkLayoutMode = 'stack' | 'bento' | 'editorial';
export type OneLinkBlockType =
  | 'link'
  | 'header'
  | 'product'
  | 'metric'
  | 'youtube'
  | 'spotify'
  | 'lead-form'
  | 'note';

export interface ResumeLinkItem {
  id: string;
  label: string;
  url: string;
  badge?: string;
  highlighted?: boolean;
}

export interface OneLinkBlock {
  id: string;
  type: OneLinkBlockType;
  title: string;
  subtitle?: string;
  url?: string;
  badge?: string;
  price?: string;
  ctaLabel?: string;
  metricValue?: string;
  highlighted?: boolean;
  span?: 'half' | 'full';
}

export interface OneLinkSocialItem {
  id: string;
  network: 'linkedin' | 'github' | 'x' | 'youtube' | 'instagram' | 'website' | 'email';
  url: string;
}

export interface OneLinkConfig {
  handle: string;
  displayName: string;
  bio: string;
  theme: OneLinkThemeId;
  accentColor: string;
  layoutMode?: OneLinkLayoutMode;
  fontStyle?: 'sans' | 'serif' | 'mono';
  buttonShape?: 'pill' | 'rounded' | 'sharp';
  buttonFill?: 'glass' | 'solid' | 'outline' | 'brutal';
  bgPattern?: 'clean' | 'dots' | 'grid';
  enableSearchBar?: boolean;
  showMediaKitMetrics?: boolean;
  showAvailabilityBadge: boolean;
  availabilityText: string;
  showVcardButton: boolean;
  showTopSkills: boolean;
  showHighlights: boolean;
  publicSiteUrl: string;
  location?: string;
  email?: string;
  phone?: string;
  skillsList?: string[];
  highlightsList?: string[];
  links: ResumeLinkItem[];
  blocks?: OneLinkBlock[];
  socials?: OneLinkSocialItem[];
  cardTheme?: 'dark-glass' | 'swiss-light' | 'blueprint' | 'emerald';
}

export interface ResumeProfile {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  url: string;
  linkedin?: string;
  github?: string;
  links?: ResumeLinkItem[];
  summary: string;
}

export interface ResumeExperienceItem {
  id: string;
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  bullets: string[];
  disabled?: boolean;
  disabledBulletIndexes?: number[];
}

export interface ResumeEducationItem {
  id: string;
  school: string;
  degree: string;
  field: string;
  location?: string;
  date: string;
  gpa: string;
  honors?: string;
}

export interface ResumeProjectItem {
  id: string;
  name: string;
  date: string;
  url: string;
  techStack?: string;
  bullets: string[];
  disabled?: boolean;
}

export interface ResumePublicationItem {
  id: string;
  title: string;
  venue: string;
  date: string;
  url: string;
}

export interface ResumeSkillGroup {
  id: string;
  group: string;
  items: string[];
}

export interface ResumeStyleSettings {
  template: ResumeTemplateId;
  accentColor: string;
  fontFamily: 'sans' | 'serif';
  fontSize: 'sm' | 'md' | 'lg';
  fontSizePt?: number;
  lineHeight?: number;
  marginPreset?: 'narrow' | 'balanced' | 'wide';
  sectionSpacing?: 'tight' | 'normal' | 'airy';
  pageFormat: 'letter' | 'a4';
  dateFormat?: 'Mon YYYY' | 'YYYY-MM' | 'MM/YYYY';
  headerAlign?: 'auto' | 'left' | 'center';
  bulletStyle?: 'disc' | 'dash' | 'square' | 'arrow';
  headingCase?: 'uppercase' | 'title';
  showSectionRules?: boolean;
  showPageNumbers?: boolean;
  skillsLayout?: 'grouped-lines' | 'two-column-grid' | 'inline-tags';
  experienceLayout?: 'standard' | 'stacked';
  hidePhone?: boolean;
  hideLocation?: boolean;
  sectionTitles?: Partial<Record<ResumeSectionKey, string>>;
  sectionOrder: ResumeSectionKey[];
  hiddenSections: ResumeSectionKey[];
}

export interface MuxaroResume {
  profile: ResumeProfile;
  experience: ResumeExperienceItem[];
  education: ResumeEducationItem[];
  projects: ResumeProjectItem[];
  skills: ResumeSkillGroup[];
  certifications: string[];
  awards?: string[];
  publications?: ResumePublicationItem[];
  settings: ResumeStyleSettings;
}

export interface ResumeVersionRecord {
  id: string;
  name: string;
  targetTitle: string;
  jobDescription: string;
  updatedAt: string;
  resume: MuxaroResume;
}

export interface TrackedJobRecord {
  id: string;
  company: string;
  title: string;
  url?: string;
  status: 'saved' | 'applied' | 'interviewing' | 'offer';
  jd: string;
  notes?: string;
  linkedVersionId?: string;
  updatedAt: string;
}

export const ALL_SECTION_KEYS: ResumeSectionKey[] = [
  'summary',
  'experience',
  'projects',
  'skills',
  'education',
  'certifications',
  'awards',
  'publications',
];

export const DEFAULT_RESUME_SETTINGS: ResumeStyleSettings = {
  template: 'jake',
  accentColor: '#1E4ED8',
  fontFamily: 'sans',
  fontSize: 'md',
  fontSizePt: 10,
  lineHeight: 1.38,
  marginPreset: 'balanced',
  sectionSpacing: 'normal',
  pageFormat: 'a4',
  dateFormat: 'Mon YYYY',
  headerAlign: 'auto',
  bulletStyle: 'disc',
  headingCase: 'uppercase',
  showSectionRules: true,
  showPageNumbers: false,
  skillsLayout: 'grouped-lines',
  experienceLayout: 'standard',
  hidePhone: false,
  hideLocation: false,
  sectionTitles: {},
  sectionOrder: [...ALL_SECTION_KEYS],
  hiddenSections: ['awards', 'publications'],
};

export function normalizeResume(raw: Partial<MuxaroResume> | null | undefined): MuxaroResume {
  const s = (raw?.settings || {}) as Partial<ResumeStyleSettings>;
  const existingOrder = Array.isArray(s.sectionOrder) ? s.sectionOrder : [];
  const mergedOrder: ResumeSectionKey[] = [
    ...existingOrder.filter((k): k is ResumeSectionKey => ALL_SECTION_KEYS.includes(k)),
    ...ALL_SECTION_KEYS.filter((k) => !existingOrder.includes(k)),
  ];

  const hiddenRaw = Array.isArray(s.hiddenSections) ? s.hiddenSections : DEFAULT_RESUME_SETTINGS.hiddenSections;
  const hiddenSet = new Set<ResumeSectionKey>(
    hiddenRaw.filter((k): k is ResumeSectionKey => ALL_SECTION_KEYS.includes(k))
  );

  // Backwards-compatible default: hide empty awards/publications if upgrading an older draft without them
  if (!raw?.awards?.length && !existingOrder.includes('awards')) {
    hiddenSet.add('awards');
  }
  if (!raw?.publications?.length && !existingOrder.includes('publications')) {
    hiddenSet.add('publications');
  }

  return {
    profile: {
      name: raw?.profile?.name ?? '',
      headline: raw?.profile?.headline ?? '',
      email: raw?.profile?.email ?? '',
      phone: raw?.profile?.phone ?? '',
      location: raw?.profile?.location ?? '',
      url: raw?.profile?.url ?? '',
      linkedin: raw?.profile?.linkedin ?? '',
      github: raw?.profile?.github ?? '',
      links: Array.isArray(raw?.profile?.links) ? raw.profile.links : [],
      summary: raw?.profile?.summary ?? '',
    },
    experience: Array.isArray(raw?.experience)
      ? raw.experience.map((e, i) => ({
          id: e.id || `exp-${i + 1}`,
          company: e.company || '',
          role: e.role || '',
          location: e.location || '',
          startDate: e.startDate || '',
          endDate: e.endDate || '',
          bullets: Array.isArray(e.bullets) ? e.bullets : [],
          disabled: Boolean(e.disabled),
          disabledBulletIndexes: Array.isArray(e.disabledBulletIndexes) ? e.disabledBulletIndexes : [],
        }))
      : [],
    education: Array.isArray(raw?.education)
      ? raw.education.map((ed, i) => ({
          id: ed.id || `edu-${i + 1}`,
          school: ed.school || '',
          degree: ed.degree || '',
          field: ed.field || '',
          location: ed.location || '',
          date: ed.date || '',
          gpa: ed.gpa || '',
          honors: ed.honors || '',
        }))
      : [],
    projects: Array.isArray(raw?.projects)
      ? raw.projects.map((p, i) => ({
          id: p.id || `proj-${i + 1}`,
          name: p.name || '',
          date: p.date || '',
          url: p.url || '',
          techStack: p.techStack || '',
          bullets: Array.isArray(p.bullets) ? p.bullets : [],
          disabled: Boolean(p.disabled),
        }))
      : [],
    skills: Array.isArray(raw?.skills)
      ? raw.skills.map((sk, i) => ({
          id: sk.id || `sk-${i + 1}`,
          group: sk.group || 'Skills',
          items: Array.isArray(sk.items) ? sk.items : [],
        }))
      : [],
    certifications: Array.isArray(raw?.certifications) ? raw.certifications : [],
    awards: Array.isArray(raw?.awards) ? raw.awards : [],
    publications: Array.isArray(raw?.publications) ? raw.publications : [],
    settings: {
      ...DEFAULT_RESUME_SETTINGS,
      ...s,
      sectionOrder: mergedOrder,
      hiddenSections: [...hiddenSet],
    },
  };
}

export const SAMPLE_RESUME_SWE: MuxaroResume = normalizeResume({
  profile: {
    name: 'Aarav Mehta',
    headline: 'Senior Full-Stack Software Engineer',
    email: 'aarav.mehta@example.com',
    phone: '+91 98201 44510',
    location: 'Bengaluru, India',
    url: 'github.com/aaravmehta',
    linkedin: 'linkedin.com/in/aaravmehta',
    github: 'github.com/aaravmehta',
    summary:
      'Senior Full-Stack Software Engineer with 6+ years building high-throughput TypeScript, React, Next.js, Node.js, and PostgreSQL web platforms. Reduced p95 API latency by 47% and led cloud-native CI/CD migrations serving 1.2M monthly active users.',
  },
  experience: [
    {
      id: 'exp-1',
      company: 'FinStack Cloud',
      role: 'Senior Full-Stack Software Engineer',
      location: 'Bengaluru, India',
      startDate: 'Mar 2022',
      endDate: 'Present',
      bullets: [
        'Architected a Next.js and TypeScript multi-tenant analytics dashboard serving 420K weekly active users with 99.96% uptime.',
        'Optimized PostgreSQL query indexing and Redis caching pipelines, cutting p95 API latency from 410ms to 215ms (-47%).',
        'Spearheaded zero-downtime Kubernetes and GitHub Actions CI/CD deployment workflows across 14 microservices.',
        'Mentored 5 junior engineers through code reviews, RFC design docs, and automated Playwright regression suites.',
      ],
    },
    {
      id: 'exp-2',
      company: 'ClearPay Systems',
      role: 'Software Engineer',
      location: 'Mumbai, India',
      startDate: 'Jul 2019',
      endDate: 'Feb 2022',
      bullets: [
        'Built real-time webhook reconciliation workers in Node.js and Python handling 180K daily financial events.',
        'Reduced front-end JavaScript bundle size by 38% via code splitting and strict React render memoization.',
        'Implemented OAuth 2.0 and RBAC access controls audited cleanly under SOC 2 compliance checks.',
      ],
    },
  ],
  education: [
    {
      id: 'edu-1',
      school: 'National Institute of Technology Karnataka',
      degree: 'B.Tech in Computer Science and Engineering',
      field: 'Computer Science',
      location: 'Surathkal, India',
      date: 'May 2019',
      gpa: '8.9 / 10 CGPA',
    },
  ],
  projects: [
    {
      id: 'proj-1',
      name: 'EdgeDiff Open-Source Schema Validator',
      date: '2024',
      url: 'github.com/aaravmehta/edgediff',
      techStack: 'TypeScript, Node.js, JSON Schema',
      bullets: [
        'Engineered a zero-dependency TypeScript JSON Schema diffing library downloaded 34K times on npm.',
      ],
    },
  ],
  skills: [
    {
      id: 'sk-1',
      group: 'Languages & Frameworks',
      items: ['TypeScript', 'JavaScript', 'React', 'Next.js', 'Node.js', 'Python', 'SQL'],
    },
    {
      id: 'sk-2',
      group: 'Cloud, Data & Tooling',
      items: ['PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'AWS', 'CI/CD', 'GitHub Actions', 'Playwright'],
    },
  ],
  certifications: ['AWS Certified Solutions Architect — Associate'],
  awards: ['FinStack Engineering Excellence Award (2023)'],
  publications: [],
  settings: { ...DEFAULT_RESUME_SETTINGS, template: 'jake' },
});

export const SAMPLE_RESUME_PM: MuxaroResume = normalizeResume({
  profile: {
    name: 'Priya Nair',
    headline: 'Product Manager — SaaS & Growth',
    email: 'priya.nair@example.com',
    phone: '+1 (415) 555-0192',
    location: 'San Francisco, CA',
    url: 'linkedin.com/in/priyanair',
    linkedin: 'linkedin.com/in/priyanair',
    summary:
      'Product Manager with 5+ years driving B2B SaaS onboarding, PLG experimentation, and workflow automation. Increased trial-to-paid conversion by 29% and launched AI-assisted document tools adopted by 85K teams.',
  },
  experience: [
    {
      id: 'exp-pm-1',
      company: 'FlowGrid Software',
      role: 'Product Manager',
      location: 'San Francisco, CA',
      startDate: 'Jan 2022',
      endDate: 'Present',
      bullets: [
        'Owned end-to-end roadmap for self-serve onboarding and billing, lifting 14-day activation rate by 29% ($2.4M ARR impact).',
        'Partnered with Engineering and Design to launch in-product SQL & workflow templates across 85,000 workspace teams.',
        'Ran 40+ A/B experiments using Mixpanel and Amplitude telemetry, cutting time-to-first-value from 18 minutes to 4 minutes.',
      ],
    },
    {
      id: 'exp-pm-2',
      company: 'MetricPulse',
      role: 'Associate Product Manager',
      location: 'Austin, TX',
      startDate: 'Jun 2019',
      endDate: 'Dec 2021',
      bullets: [
        'Authored PRDs and user stories for enterprise SSO (SAML/OIDC), unlocking 19 Fortune 500 expansion contracts.',
        'Conducted 60+ structured customer discovery interviews to prioritize quarterly backlog with Engineering leads.',
      ],
    },
  ],
  education: [
    {
      id: 'edu-pm-1',
      school: 'University of California, Berkeley',
      degree: 'B.A. in Economics & Data Science',
      field: 'Economics',
      date: 'May 2019',
      gpa: '3.8 / 4.0',
    },
  ],
  projects: [],
  skills: [
    {
      id: 'sk-pm-1',
      group: 'Product & Analytics',
      items: ['Product Strategy', 'A/B Testing', 'Mixpanel', 'Amplitude', 'SQL', 'PRDs', 'PLG Onboarding'],
    },
    {
      id: 'sk-pm-2',
      group: 'Delivery & Collaboration',
      items: ['Jira', 'Figma', 'Agile', 'Scrum', 'Customer Discovery', 'Pricing & Packaging'],
    },
  ],
  certifications: ['Reforge Product Strategy & Growth Series'],
  settings: { ...DEFAULT_RESUME_SETTINGS, template: 'modern', pageFormat: 'letter' },
});

export const SAMPLE_RESUME_FINANCE: MuxaroResume = normalizeResume({
  profile: {
    name: 'Rohan Deshmukh',
    headline: 'Senior Financial & FP&A Analyst',
    email: 'rohan.deshmukh@example.com',
    phone: '+91 98190 22314',
    location: 'Mumbai, India',
    url: 'linkedin.com/in/rohandeshmukh',
    summary:
      'CFA Level II cleared Senior Financial Analyst with 5+ years leading FP&A budgeting, DCF valuation, cohort unit-economics modeling, and SQL/Power BI reporting across ₹1,400 Cr B2B fintech portfolios.',
  },
  experience: [
    {
      id: 'exp-fin-1',
      company: 'VanguardPay India',
      role: 'Senior Financial Analyst (FP&A)',
      location: 'Mumbai, India',
      startDate: 'Apr 2022',
      endDate: 'Present',
      bullets: [
        'Built rolling 18-month P&L, cash flow, and EBITDA variance models in Excel and Power BI covering ₹1,400 Cr annual payment volume.',
        'Automated monthly cohort CAC/LTV and gross margin reporting with SQL queries, cutting close cycle from 8 days to 3 days.',
        'Identified ₹6.8 Cr in cloud & vendor contract redundancies during zero-based budgeting audits with CFO leadership.',
      ],
    },
    {
      id: 'exp-fin-2',
      company: 'KPMG Advisory',
      role: 'Financial Analyst — Deal Advisory',
      location: 'Gurugram, India',
      startDate: 'Jun 2019',
      endDate: 'Mar 2022',
      bullets: [
        'Executed 3-statement financial modeling, DCF valuations, and sensitivity analyses across 14 M&A diligence engagements.',
        'Prepared board-ready investment memorandums and working capital schedules under Ind AS and IFRS standards.',
      ],
    },
  ],
  education: [
    {
      id: 'edu-fin-1',
      school: 'Narsee Monjee Institute of Management Studies (NMIMS)',
      degree: 'MBA in Finance',
      field: 'Finance',
      date: 'Apr 2019',
      gpa: '3.7 / 4.0',
    },
  ],
  projects: [],
  skills: [
    {
      id: 'sk-fin-1',
      group: 'Financial Modeling & Analysis',
      items: ['FP&A', 'Financial Modeling', 'DCF Valuation', '3-Statement Modeling', 'Budgeting & Forecasting', 'Variance Analysis', 'Unit Economics'],
    },
    {
      id: 'sk-fin-2',
      group: 'Tools & Standards',
      items: ['Advanced Excel', 'SQL', 'Power BI', 'Tableau', 'SAP ERP', 'IFRS', 'GAAP', 'Ind AS'],
    },
  ],
  certifications: ['CFA Level II Passed', 'Financial Modeling & Valuation Analyst (FMVA)'],
  settings: { ...DEFAULT_RESUME_SETTINGS, template: 'ivy', fontFamily: 'serif', pageFormat: 'a4' },
});

export const SAMPLE_JOB_DESCRIPTIONS = [
  {
    id: 'swe',
    label: 'Senior Full-Stack Engineer',
    title: 'Senior Full-Stack Software Engineer',
    company: 'ScaleStack AI',
    jd: `We are looking for a Senior Full-Stack Software Engineer to architect and scale high-traffic customer web applications using React, Next.js, TypeScript, and Node.js.

Responsibilities:
- Design low-latency REST and GraphQL APIs backed by PostgreSQL and Redis.
- Optimize Core Web Vitals, bundle sizes, and distributed system performance.
- Own CI/CD automation using Docker, Kubernetes, Terraform, and GitHub Actions on AWS.
- Mentor engineers through architecture RFCs, observability monitoring (OpenTelemetry), and automated Playwright testing.

Requirements (Must Have):
- 5+ years of experience with TypeScript, React, Next.js, Node.js, and SQL databases.
- Strong track record reducing API latency and scaling production cloud systems.
- Experience with Docker, Kubernetes, AWS, Terraform, and CI/CD pipelines.

Preferred / Nice to Have:
- Cross-functional communication, technical leadership, GraphQL federation.`,
  },
  {
    id: 'pm',
    label: 'Product Manager (B2B SaaS)',
    title: 'Product Manager',
    company: 'OrbitFlow Systems',
    jd: `Seeking a Product Manager to lead self-serve growth, onboarding conversion, and enterprise workflow automation.

Responsibilities:
- Define product strategy, PRDs, and quarterly roadmaps backed by SQL, Mixpanel, and Amplitude funnel metrics.
- Drive A/B testing experiments across activation, retention, and monetization ($ARR expansion).
- Collaborate closely with Engineering, Design, and Enterprise Sales to deliver SSO, RBAC, and API integrations.

Requirements:
- 4+ years in B2B SaaS product management with measurable conversion improvements.
- Proficiency with SQL analytics, A/B experimentation, Figma, Jira, and customer discovery.

Preferred:
- Strong stakeholder management and pricing strategy background.`,
  },
  {
    id: 'data',
    label: 'Data & Analytics Engineer',
    title: 'Data Engineer',
    company: 'PulseLake Data',
    jd: `Hiring a Data Engineer to build reliable ELT pipelines using Python, SQL, dbt, Snowflake, and Apache Airflow.

Responsibilities:
- Design scalable data warehouse models in Snowflake and BigQuery with automated dbt tests.
- Build streaming ingestion pipelines with Kafka, Spark, Docker, and Terraform infrastructure-as-code.
- Partner with ML teams on feature stores and BI dashboards while maintaining data governance.`,
  },
  {
    id: 'finance',
    label: 'Senior FP&A Analyst',
    title: 'Senior Financial Analyst',
    company: 'Apex Capital Group',
    jd: `Hiring a Senior Financial Analyst to own annual budgeting, forecasting, DCF valuation, and board reporting.

Requirements:
- 4+ years in FP&A, financial modeling, 3-statement modeling, and variance analysis.
- Advanced Excel, SQL, Power BI or Tableau proficiency; experience with SAP ERP or NetSuite.
- Strong executive communication, stakeholder management, and IFRS/GAAP knowledge.

Preferred:
- MBA in Finance or CFA Charterholder / Level II+.`,
  },
] as const;

export const RESUME_DRAFT_STORAGE_KEY = 'muxaro_resume_draft_v1';
export const RESUME_VERSIONS_STORAGE_KEY = 'muxaro_resume_versions_v1';
export const RESUME_JOB_TRACKER_STORAGE_KEY = 'muxaro_job_tracker_v1';
export const RESUME_JD_STORAGE_KEY = 'muxaro_resume_jd_v1';
export const ATS_HANDOFF_STORAGE_KEY = 'muxaro_ats_handoff_v1';
export const ONE_LINK_STORAGE_KEY = 'muxaro_onelink_profile_v1';
