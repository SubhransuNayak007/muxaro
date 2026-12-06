export const ACTION_VERB_CATEGORIES: Record<string, readonly string[]> = {
  engineering: [
    'architected', 'automated', 'built', 'compiled', 'configured', 'containerized', 'debugged',
    'deployed', 'designed', 'developed', 'engineered', 'hardened', 'implemented', 'instrumented',
    'integrated', 'migrated', 'modeled', 'modernized', 'optimized', 'provisioned', 'refactored',
    'remediated', 'scaled', 'shipped', 'virtualized',
  ],
  leadership: [
    'aligned', 'championed', 'coached', 'coordinated', 'directed', 'drove', 'empowered',
    'established', 'executed', 'founded', 'governed', 'guided', 'headed', 'influenced',
    'initiated', 'led', 'managed', 'mentored', 'mobilized', 'orchestrated', 'oversaw',
    'owned', 'pioneered', 'spearheaded', 'sponsored', 'trained',
  ],
  impact: [
    'accelerated', 'achieved', 'boosted', 'captured', 'closed', 'converted', 'cut', 'decreased',
    'delivered', 'doubled', 'eliminated', 'exceeded', 'expanded', 'grew', 'improved',
    'increased', 'lifted', 'maximized', 'minimized', 'monetized', 'outperformed', 'reduced',
    'saved', 'slashed', 'surpassed', 'tripled', 'unlocked',
  ],
  analysis_finance: [
    'analyzed', 'assessed', 'audited', 'benchmarked', 'budgeted', 'calculated', 'calibrated',
    'consolidated', 'diagnosed', 'evaluated', 'examined', 'forecasted', 'identified', 'investigated',
    'quantified', 'reconciled', 'researched', 'restructured', 'standardized', 'tested', 'tracked',
    'validated', 'valued', 'verified',
  ],
  product_design: [
    'authored', 'collaborated', 'crafted', 'curated', 'defined', 'facilitated', 'formulated',
    'launched', 'negotiated', 'partnered', 'prioritized', 'produced', 'prototyped', 'redesigned',
    'revamped', 'shaped', 'simplified', 'standardized', 'streamlined', 'synthesized', 'transformed',
  ],
};

export const STRONG_ACTION_VERBS: readonly string[] = Array.from(
  new Set(Object.values(ACTION_VERB_CATEGORIES).flat())
);

export const WEAK_BULLET_PHRASES = [
  'responsible for',
  'duties included',
  'helped with',
  'assisted with',
  'assisted in',
  'worked on',
  'tasked with',
  'involved in',
  'handled',
  'in charge of',
  'participated in',
  'supported the team',
  'worked closely with',
] as const;

export const CLICHE_BUZZWORDS = [
  'hard worker',
  'hardworking',
  'team player',
  'go-getter',
  'self-starter',
  'think outside the box',
  'synergy',
  'detail-oriented',
  'detail oriented',
  'results-driven',
  'results driven',
  'fast learner',
  'proven track record',
  'dynamic individual',
  'passionate professional',
  'wear many hats',
  'hit the ground running',
  'guru',
  'ninja',
  'rockstar',
] as const;

export const STOP_WORDS = new Set(
  (
    'a an the and or of to in for with on at by from as is are was were be been being we our you your they their this that these those will would could should can must have has had do does did role job work team teams years year month months experience strong ability skills skill using use used etc may also well such like within across over per plus more most all any new other than then them it its seeking looking hiring build built ensure collaborate closely strong ability join company position candidate candidates apply opportunity working based preferred required must nice'
  ).split(/\s+/)
);

/**
 * Canonical synonym clusters: matches variant abbreviations and phrasing
 * symmetrically across Job Descriptions and Resumes (Jobscan + Resume-Matcher).
 */
export const SKILL_ALIAS_GROUPS: ReadonlyArray<{
  canonical: string;
  category: 'hard' | 'soft';
  aliases: readonly string[];
}> = [
  // Languages & Web
  { canonical: 'typescript', category: 'hard', aliases: ['typescript', 'ts'] },
  { canonical: 'javascript', category: 'hard', aliases: ['javascript', 'js', 'ecmascript', 'es6'] },
  { canonical: 'python', category: 'hard', aliases: ['python', 'py'] },
  { canonical: 'java', category: 'hard', aliases: ['java'] },
  { canonical: 'c++', category: 'hard', aliases: ['c++', 'cpp'] },
  { canonical: 'c#', category: 'hard', aliases: ['c#', 'csharp', '.net'] },
  { canonical: 'golang', category: 'hard', aliases: ['golang', 'go language'] },
  { canonical: 'rust', category: 'hard', aliases: ['rust'] },
  { canonical: 'sql', category: 'hard', aliases: ['sql', 't-sql', 'pl/sql'] },
  { canonical: 'react', category: 'hard', aliases: ['react', 'react.js', 'reactjs'] },
  { canonical: 'next.js', category: 'hard', aliases: ['next.js', 'nextjs'] },
  { canonical: 'node.js', category: 'hard', aliases: ['node.js', 'nodejs'] },
  { canonical: 'vue.js', category: 'hard', aliases: ['vue.js', 'vuejs', 'vue'] },
  { canonical: 'angular', category: 'hard', aliases: ['angular', 'angularjs'] },
  { canonical: 'tailwind css', category: 'hard', aliases: ['tailwind css', 'tailwindcss', 'tailwind'] },
  { canonical: 'graphql', category: 'hard', aliases: ['graphql', 'gql', 'graphql federation'] },
  { canonical: 'rest api', category: 'hard', aliases: ['rest api', 'restful api', 'rest apis', 'restful'] },
  { canonical: 'core web vitals', category: 'hard', aliases: ['core web vitals', 'web performance', 'lcp'] },

  // Data, Databases & Cloud
  { canonical: 'postgresql', category: 'hard', aliases: ['postgresql', 'postgres', 'psql'] },
  { canonical: 'mysql', category: 'hard', aliases: ['mysql'] },
  { canonical: 'mongodb', category: 'hard', aliases: ['mongodb', 'mongo'] },
  { canonical: 'redis', category: 'hard', aliases: ['redis'] },
  { canonical: 'docker', category: 'hard', aliases: ['docker', 'containers', 'containerization'] },
  { canonical: 'kubernetes', category: 'hard', aliases: ['kubernetes', 'k8s'] },
  { canonical: 'terraform', category: 'hard', aliases: ['terraform', 'iac', 'infrastructure as code', 'infrastructure-as-code'] },
  { canonical: 'aws', category: 'hard', aliases: ['aws', 'amazon web services'] },
  { canonical: 'gcp', category: 'hard', aliases: ['gcp', 'google cloud', 'google cloud platform'] },
  { canonical: 'azure', category: 'hard', aliases: ['azure', 'microsoft azure'] },
  { canonical: 'ci/cd', category: 'hard', aliases: ['ci/cd', 'cicd', 'continuous integration', 'continuous delivery'] },
  { canonical: 'github actions', category: 'hard', aliases: ['github actions', 'gha'] },
  { canonical: 'playwright', category: 'hard', aliases: ['playwright'] },
  { canonical: 'opentelemetry', category: 'hard', aliases: ['opentelemetry', 'otel', 'distributed tracing', 'observability'] },
  { canonical: 'kafka', category: 'hard', aliases: ['kafka', 'apache kafka'] },
  { canonical: 'spark', category: 'hard', aliases: ['spark', 'apache spark', 'pyspark'] },
  { canonical: 'snowflake', category: 'hard', aliases: ['snowflake'] },
  { canonical: 'bigquery', category: 'hard', aliases: ['bigquery', 'google bigquery'] },
  { canonical: 'dbt', category: 'hard', aliases: ['dbt', 'data build tool'] },
  { canonical: 'airflow', category: 'hard', aliases: ['airflow', 'apache airflow'] },
  { canonical: 'elt', category: 'hard', aliases: ['elt', 'etl', 'data pipelines', 'data pipeline'] },
  { canonical: 'machine learning', category: 'hard', aliases: ['machine learning', 'ml'] },
  { canonical: 'deep learning', category: 'hard', aliases: ['deep learning', 'neural networks'] },
  { canonical: 'llm', category: 'hard', aliases: ['llm', 'large language models', 'generative ai', 'genai', 'rag'] },
  { canonical: 'pytorch', category: 'hard', aliases: ['pytorch'] },
  { canonical: 'pandas', category: 'hard', aliases: ['pandas'] },
  { canonical: 'system design', category: 'hard', aliases: ['system design', 'distributed systems', 'distributed system'] },

  // Security & Auth
  { canonical: 'oauth 2.0', category: 'hard', aliases: ['oauth 2.0', 'oauth2', 'oauth', 'oidc'] },
  { canonical: 'saml', category: 'hard', aliases: ['saml', 'sso', 'single sign-on'] },
  { canonical: 'rbac', category: 'hard', aliases: ['rbac', 'role-based access control', 'iam'] },
  { canonical: 'soc 2', category: 'hard', aliases: ['soc 2', 'soc2', 'iso 27001'] },

  // Product, Design & Analytics
  { canonical: 'product strategy', category: 'hard', aliases: ['product strategy', 'product roadmap', 'roadmaps'] },
  { canonical: 'a/b testing', category: 'hard', aliases: ['a/b testing', 'ab testing', 'a/b experimentation', 'experimentation'] },
  { canonical: 'mixpanel', category: 'hard', aliases: ['mixpanel'] },
  { canonical: 'amplitude', category: 'hard', aliases: ['amplitude'] },
  { canonical: 'figma', category: 'hard', aliases: ['figma'] },
  { canonical: 'jira', category: 'hard', aliases: ['jira'] },
  { canonical: 'prds', category: 'hard', aliases: ['prds', 'prd', 'product requirements'] },
  { canonical: 'customer discovery', category: 'hard', aliases: ['customer discovery', 'user research', 'user interviews'] },
  { canonical: 'pricing & packaging', category: 'hard', aliases: ['pricing & packaging', 'pricing strategy', 'monetization'] },
  { canonical: 'plg onboarding', category: 'hard', aliases: ['plg onboarding', 'self-serve growth', 'onboarding conversion', 'activation'] },
  { canonical: 'agile', category: 'hard', aliases: ['agile', 'scrum', 'kanban'] },

  // Finance, Business & Accounting
  { canonical: 'fp&a', category: 'hard', aliases: ['fp&a', 'financial planning & analysis', 'financial planning and analysis'] },
  { canonical: 'financial modeling', category: 'hard', aliases: ['financial modeling', 'financial models', '3-statement modeling'] },
  { canonical: 'dcf valuation', category: 'hard', aliases: ['dcf valuation', 'dcf', 'discounted cash flow', 'valuation'] },
  { canonical: 'budgeting & forecasting', category: 'hard', aliases: ['budgeting & forecasting', 'budgeting', 'forecasting'] },
  { canonical: 'variance analysis', category: 'hard', aliases: ['variance analysis', 'p&l variance', 'ebitda variance'] },
  { canonical: 'excel', category: 'hard', aliases: ['advanced excel', 'excel', 'microsoft excel', 'vba'] },
  { canonical: 'power bi', category: 'hard', aliases: ['power bi', 'powerbi'] },
  { canonical: 'tableau', category: 'hard', aliases: ['tableau'] },
  { canonical: 'sap erp', category: 'hard', aliases: ['sap erp', 'sap', 'netsuite'] },
  { canonical: 'ifrs', category: 'hard', aliases: ['ifrs', 'gaap', 'us gaap', 'ind as'] },
  { canonical: 'cfa', category: 'hard', aliases: ['cfa', 'chartered financial analyst'] },
  { canonical: 'mba', category: 'hard', aliases: ['mba', 'master of business administration'] },
  { canonical: 'unit economics', category: 'hard', aliases: ['unit economics', 'cac', 'ltv', 'arr', 'retention'] },

  // Soft & Leadership Skills
  { canonical: 'cross-functional communication', category: 'soft', aliases: ['cross-functional communication', 'cross-functional', 'collaborate closely'] },
  { canonical: 'stakeholder management', category: 'soft', aliases: ['stakeholder management', 'executive communication', 'stakeholders'] },
  { canonical: 'technical leadership', category: 'soft', aliases: ['technical leadership', 'leadership', 'mentor engineers', 'mentorship', 'mentored'] },
  { canonical: 'problem solving', category: 'soft', aliases: ['problem solving', 'analytical thinking', 'root cause analysis'] },
  { canonical: 'project management', category: 'soft', aliases: ['project management', 'program management', 'delivery'] },
  { canonical: 'governance', category: 'soft', aliases: ['data governance', 'governance', 'compliance'] },
];

const _CJK_CLASS = '[\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uac00-\\ud7af]';
const _CJK_RE = new RegExp(_CJK_CLASS);

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Boundary-safe keyword match preserving symbols like 'c++', 'c#', 'node.js', 'ci/cd', 'fp&a'.
 */
export function keywordInText(keyword: string, text: string): boolean {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  const hay = text.toLowerCase();
  if (_CJK_RE.test(kw)) return hay.includes(kw);
  const escaped = escapeRegex(kw);
  const re = new RegExp(`(?:^|[^a-z0-9_+#&.])(${escaped})(?:$|[^a-z0-9_+#&.])`, 'i');
  return re.test(hay);
}

export function countKeywordOccurrences(keyword: string, text: string): number {
  const kw = keyword.trim().toLowerCase();
  if (!kw || !text) return 0;
  const hay = text.toLowerCase();
  if (_CJK_RE.test(kw)) {
    return hay.split(kw).length - 1;
  }
  const escaped = escapeRegex(kw);
  const re = new RegExp(`(?:^|[^a-z0-9_+#&.])(${escaped})(?:$|[^a-z0-9_+#&.])`, 'gi');
  return Array.from(hay.matchAll(re)).length;
}

export function extractTokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9+#&.\-/]{1,}/g) || [])
    .map((w) => w.replace(/[.\-/&]+$/, ''))
    .filter(Boolean);
}

/** Light English Porter-style suffix stemmer so "managing" ~ "manage", "optimized" ~ "optimization" */
export function stemWord(word: string): string {
  let w = word.toLowerCase().replace(/[^a-z0-9+#]/g, '');
  if (w.length <= 3) return w;
  if (w.endsWith('ization')) w = w.slice(0, -7) + 'ize';
  else if (w.endsWith('ation')) w = w.slice(0, -5) + 'e';
  else if (w.endsWith('ment') && w.length > 6) w = w.slice(0, -4);
  else if (w.endsWith('ness') && w.length > 6) w = w.slice(0, -4);
  else if (w.endsWith('ing') && w.length > 5) w = w.slice(0, -3);
  else if (w.endsWith('ies') && w.length > 4) w = w.slice(0, -3) + 'y';
  else if (w.endsWith('ed') && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith('es') && w.length > 4) w = w.slice(0, -2);
  else if (w.endsWith('s') && !w.endsWith('ss') && w.length > 3) w = w.slice(0, -1);
  return w;
}

export function normalizeSurfaceVariant(term: string): string {
  return term.toLowerCase().replace(/[-.\s]+/g, '').trim();
}

/**
 * Dynamically discovers acronym <-> expansion pairs inside any JD or resume text
 * without hardcoding (e.g. "Search Engine Optimization (SEO)", "Applicant Tracking System (ATS)").
 */
export function discoverAcronymPairs(text: string): Array<{ phrase: string; acronym: string }> {
  const pairs: Array<{ phrase: string; acronym: string }> = [];
  const re = /\b([A-Za-z][A-Za-z0-9&/\-]{2,}(?:\s+[A-Za-z][A-Za-z0-9&/\-]{1,}){1,4})\s*\(\s*([A-Z]{2,8}s?)\s*\)/g;
  for (const m of text.matchAll(re)) {
    const phrase = m[1].trim().toLowerCase();
    const acronym = m[2].replace(/s$/, '').trim().toLowerCase();
    if (phrase.split(/\s+/).length >= 2 && acronym.length >= 2) {
      pairs.push({ phrase, acronym });
    }
  }
  return pairs;
}

export function extractDynamicEntitiesFromJd(jd: string): string[] {
  const found = new Set<string>();
  // ALL-CAPS acronyms (e.g. HIPAA, OSHA, SOX, ERP, CRM, GAAP, FHIR, ASIC, VLSI)
  for (const m of jd.matchAll(/\b([A-Z][A-Z0-9+#&/]{1,10})\b/g)) {
    const raw = m[1].trim();
    if (/^(?:AND|FOR|THE|YOU|ARE|WITH|NOT|WHO|HAS|OUR|ALL|PDF|USD|INR|FTE|EST|PST|USA|Remote)$/i.test(raw)) continue;
    found.add(raw.toLowerCase());
  }
  // CamelCase or symbol-rich proper tokens (e.g. AutoCAD, QuickBooks, HubSpot, Salesforce, GraphQL, SolidWorks)
  for (const m of jd.matchAll(/\b([A-Z][a-z]+[A-Z][A-Za-z0-9]*)\b/g)) {
    found.add(m[1].toLowerCase());
  }
  return Array.from(found);
}

export interface ResumeSectionZones {
  summaryZone: string;
  experienceZone: string;
  skillsZone: string;
  educationZone: string;
}

export function splitResumeIntoZones(resumeText: string): ResumeSectionZones {
  const lines = resumeText.replace(/\r/g, '').split('\n');
  const buckets: ResumeSectionZones = {
    summaryZone: '',
    experienceZone: '',
    skillsZone: '',
    educationZone: '',
  };
  let cur: keyof ResumeSectionZones = 'summaryZone';
  const expRe = /^(?:work\s+experience|professional\s+experience|relevant\s+experience|experience|employment|projects|selected\s+projects)$/i;
  const skillRe = /^(?:technical\s+skills|core\s+competencies|skills|technologies|tech\s+stack|certifications|awards)$/i;
  const eduRe = /^(?:education|academic\s+background|qualifications|publications)$/i;
  const sumRe = /^(?:summary|professional\s+summary|profile|objective)$/i;

  for (const line of lines) {
    const clean = line.replace(/[:\-–—_|•]+$/, '').trim();
    if (clean.split(/\s+/).length <= 5) {
      if (expRe.test(clean)) { cur = 'experienceZone'; continue; }
      if (skillRe.test(clean)) { cur = 'skillsZone'; continue; }
      if (eduRe.test(clean)) { cur = 'educationZone'; continue; }
      if (sumRe.test(clean)) { cur = 'summaryZone'; continue; }
    }
    buckets[cur] += line + '\n';
  }
  return buckets;
}

export interface ReadabilityStats {
  sentenceCount: number;
  avgWordsPerSentence: number;
  fleschEase: number;
  passiveVoiceCount: number;
  passiveVoicePct: number;
}

export function computeReadabilityStats(text: string): ReadabilityStats {
  const clean = text.replace(/\n+/g, '. ').trim();
  const sentences = clean.split(/[.!?]+/).map((s) => s.trim()).filter((s) => s.split(/\s+/).length >= 3);
  const words = text.split(/\s+/).filter(Boolean);
  const countSyllables = (w: string) => {
    const lower = w.toLowerCase().replace(/[^a-z]/g, '');
    if (!lower) return 0;
    if (lower.length <= 3) return 1;
    const syl = lower.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').match(/[aeiouy]{1,2}/g);
    return Math.max(1, syl ? syl.length : 1);
  };
  const totalSyllables = words.reduce((sum, w) => sum + countSyllables(w), 0);
  const sCount = Math.max(1, sentences.length);
  const wCount = Math.max(1, words.length);
  const avgWords = wCount / sCount;
  const avgSyllables = totalSyllables / wCount;
  const flesch = Math.max(0, Math.min(100, Math.round(206.835 - 1.015 * avgWords - 84.6 * avgSyllables)));

  const passiveRe = /\b(?:was|were|is|are|been|being)\s+[a-z]{3,}ed\b/i;
  const passiveVoiceCount = sentences.filter((s) => passiveRe.test(s)).length;
  return {
    sentenceCount: sentences.length,
    avgWordsPerSentence: Math.round(avgWords * 10) / 10,
    fleschEase: flesch,
    passiveVoiceCount,
    passiveVoicePct: sentences.length ? Math.round((passiveVoiceCount / sentences.length) * 100) : 0,
  };
}

export interface JdKeywordAnalysisItem {
  term: string;
  matchedAliases: string[];
  category: 'hard' | 'soft' | 'concept';
  priority: 'must-have' | 'high' | 'preferred';
  jdCount: number;
  resumeCount: number;
  matched: boolean;
  inExperience: boolean;
  inSummary: boolean;
  inSkillsOnly: boolean;
  evidenceSnippet: string;
}

function splitJdSections(jd: string): { requiredZone: string; preferredZone: string; bodyZone: string } {
  const lower = jd.toLowerCase();
  const prefIdx = lower.search(/(?:^|\n)\s*(?:preferred|nice to have|bonus|optional|plus)\b/);
  const reqIdx = lower.search(/(?:^|\n)\s*(?:requirements|required|qualifications|must have|what you bring|responsibilities)\b/);

  if (prefIdx > 0) {
    return {
      requiredZone: jd.slice(0, prefIdx),
      preferredZone: jd.slice(prefIdx),
      bodyZone: jd,
    };
  }
  if (reqIdx >= 0) {
    return {
      requiredZone: jd.slice(reqIdx),
      preferredZone: '',
      bodyZone: jd,
    };
  }
  return { requiredZone: jd, preferredZone: '', bodyZone: jd };
}

export function extractRequiredYearsFromJd(jd: string): number | null {
  const matches = Array.from(
    jd.matchAll(/(\d{1,2})\s*(?:\+|to\s+\d{1,2}|-\s*\d{1,2})?\s*years?(?:\s+of)?\s+(?:experience|in|with|building|leading|developing|managing)?/gi)
  );
  if (!matches.length) return null;
  const nums = matches
    .map((m) => parseInt(m[1], 10))
    .filter((n) => n >= 1 && n <= 20);
  if (!nums.length) return null;
  return Math.max(...nums);
}

function findKeywordEvidence(
  variants: string[],
  resumeText: string,
  zones: ResumeSectionZones
): { inExperience: boolean; inSummary: boolean; inSkillsOnly: boolean; evidenceSnippet: string } {
  const inExp = variants.some((v) => keywordInText(v, zones.experienceZone));
  const inSum = variants.some((v) => keywordInText(v, zones.summaryZone));
  const inSk = variants.some((v) => keywordInText(v, zones.skillsZone));
  const lines = resumeText.split('\n');
  let snippet = '';
  for (const line of lines) {
    if (variants.some((v) => keywordInText(v, line))) {
      snippet = line.trim().slice(0, 110);
      if (zones.experienceZone.includes(line)) break;
    }
  }
  return {
    inExperience: inExp,
    inSummary: inSum,
    inSkillsOnly: !inExp && !inSum && inSk,
    evidenceSnippet: snippet,
  };
}

/**
 * Non-hardcoded dynamic ATS matching engine combining:
 * 1) Algorithmic acronym <-> expansion discovery straight from the pasted JD/Resume
 * 2) Canonical synonym clusters + surface hyphen/dot normalization (front-end <-> frontend)
 * 3) Dynamic proper-noun/entity + bigram collocation extraction for ANY industry
 * 4) Experience-context weighting (proof in Work Experience weighted above Skills-only)
 */
export function compareResumeWithJd(resumeText: string, jd: string): {
  items: JdKeywordAnalysisItem[];
  hardMatchPct: number;
  softMatchPct: number;
  semanticSimilarityPct: number;
  contextProofPct: number;
  discoveredAcronyms: Array<{ phrase: string; acronym: string }>;
  requiredYears: number | null;
} {
  const { requiredZone, preferredZone } = splitJdSections(jd);
  const zones = splitResumeIntoZones(resumeText);
  const items: JdKeywordAnalysisItem[] = [];
  const coveredTokens = new Set<string>();

  const resumeTokens = extractTokens(resumeText);
  const resumeTokensStemmed = new Set(resumeTokens.map(stemWord));
  const resumeCollapsed = new Set(resumeTokens.map(normalizeSurfaceVariant));

  // Discover dynamic acronyms from JD & Resume (zero hardcoding)
  const discoveredAcronyms = discoverAcronymPairs(jd + '\n' + resumeText);
  const dynamicAliasMap = new Map<string, string[]>();
  for (const pair of discoveredAcronyms) {
    dynamicAliasMap.set(pair.phrase, [pair.phrase, pair.acronym]);
    dynamicAliasMap.set(pair.acronym, [pair.acronym, pair.phrase]);
  }

  // 1. Canonical Taxonomy Matching
  for (const group of SKILL_ALIAS_GROUPS) {
    const extraAliases = dynamicAliasMap.get(group.canonical) || [];
    const allAliases = Array.from(new Set([...group.aliases, ...extraAliases]));
    let jdTotalCount = 0;
    let inReq = false;
    let inPref = false;
    for (const alias of allAliases) {
      const cnt = countKeywordOccurrences(alias, jd);
      if (cnt > 0) {
        jdTotalCount += cnt;
        if (keywordInText(alias, requiredZone)) inReq = true;
        if (preferredZone && keywordInText(alias, preferredZone)) inPref = true;
        for (const t of extractTokens(alias)) coveredTokens.add(t);
      }
    }
    if (jdTotalCount === 0) continue;

    let resTotalCount = 0;
    const matchedAliases: string[] = [];
    for (const alias of allAliases) {
      const rcnt = countKeywordOccurrences(alias, resumeText);
      if (rcnt > 0) {
        resTotalCount += rcnt;
        matchedAliases.push(alias);
      }
    }

    const priority: JdKeywordAnalysisItem['priority'] =
      inPref && !inReq ? 'preferred' : jdTotalCount >= 2 || inReq ? 'must-have' : 'high';
    const ev = resTotalCount > 0 ? findKeywordEvidence(allAliases, resumeText, zones) : { inExperience: false, inSummary: false, inSkillsOnly: false, evidenceSnippet: '' };

    items.push({
      term: group.canonical,
      matchedAliases,
      category: group.category,
      priority,
      jdCount: jdTotalCount,
      resumeCount: resTotalCount,
      matched: resTotalCount > 0,
      ...ev,
    });
  }

  // 2. Dynamic Discovered Acronym Pairs & Capitalized Domain Entities from ANY Industry JD
  const dynamicEntities = [
    ...discoveredAcronyms.map((p) => p.acronym),
    ...extractDynamicEntitiesFromJd(jd),
  ];
  for (const ent of Array.from(new Set(dynamicEntities))) {
    if (items.some((x) => x.term === ent || x.matchedAliases.includes(ent) || coveredTokens.has(ent))) continue;
    const variants = dynamicAliasMap.get(ent) || [ent];
    const jdCount = variants.reduce((s, v) => s + countKeywordOccurrences(v, jd), 0);
    if (jdCount === 0) continue;
    const resCount = variants.reduce((s, v) => s + countKeywordOccurrences(v, resumeText), 0);
    const inPref = preferredZone ? variants.some((v) => keywordInText(v, preferredZone)) : false;
    const ev = resCount > 0 ? findKeywordEvidence(variants, resumeText, zones) : { inExperience: false, inSummary: false, inSkillsOnly: false, evidenceSnippet: '' };
    items.push({
      term: ent,
      matchedAliases: variants.filter((v) => countKeywordOccurrences(v, resumeText) > 0),
      category: 'hard',
      priority: inPref ? 'preferred' : jdCount >= 2 || keywordInText(ent, requiredZone) ? 'must-have' : 'high',
      jdCount,
      resumeCount: resCount,
      matched: resCount > 0,
      ...ev,
    });
    for (const v of variants) for (const t of extractTokens(v)) coveredTokens.add(t);
  }

  // 3. Dynamic Bigrams & Normalized Unigrams from ANY Domain JD
  const jdTokens = extractTokens(jd).filter(
    (t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d+$/.test(t)
  );
  const freq: Record<string, number> = {};
  for (const tok of jdTokens) {
    if (coveredTokens.has(tok)) continue;
    freq[tok] = (freq[tok] || 0) + 1;
  }

  const bigramFreq: Record<string, number> = {};
  for (let i = 0; i < jdTokens.length - 1; i++) {
    const a = jdTokens[i];
    const b = jdTokens[i + 1];
    if (a.length < 3 || b.length < 3) continue;
    if (coveredTokens.has(a) && coveredTokens.has(b)) continue;
    const bg = `${a} ${b}`;
    bigramFreq[bg] = (bigramFreq[bg] || 0) + 1;
  }

  for (const [bg, count] of Object.entries(bigramFreq)) {
    if (count < 2 && !keywordInText(bg, requiredZone)) continue;
    if (items.some((x) => x.term === bg || bg.includes(x.term))) continue;
    const resCount = countKeywordOccurrences(bg, resumeText);
    const collapsedBg = normalizeSurfaceVariant(bg);
    const collapsedHit = resCount === 0 && resumeCollapsed.has(collapsedBg);
    const inPref = preferredZone ? keywordInText(bg, preferredZone) : false;
    const ev = (resCount > 0 || collapsedHit) ? findKeywordEvidence([bg, collapsedBg], resumeText, zones) : { inExperience: false, inSummary: false, inSkillsOnly: false, evidenceSnippet: '' };
    items.push({
      term: bg,
      matchedAliases: resCount > 0 ? [bg] : collapsedHit ? [collapsedBg] : [],
      category: 'concept',
      priority: inPref ? 'preferred' : count >= 2 ? 'must-have' : 'high',
      jdCount: count,
      resumeCount: resCount > 0 ? resCount : collapsedHit ? 1 : 0,
      matched: resCount > 0 || collapsedHit,
      ...ev,
    });
    if (items.length >= 40) break;
  }

  const unigramCandidates = Object.entries(freq)
    .filter(([tok, cnt]) => cnt >= 2 || tok.length >= 7)
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);

  for (const [tok, cnt] of unigramCandidates) {
    if (items.length >= 42) break;
    if (items.some((x) => x.term === tok || x.term.includes(tok))) continue;
    const exactCount = countKeywordOccurrences(tok, resumeText);
    const collapsedTok = normalizeSurfaceVariant(tok);
    const surfaceHit = exactCount === 0 && resumeCollapsed.has(collapsedTok);
    const stemMatch = exactCount === 0 && !surfaceHit && resumeTokensStemmed.has(stemWord(tok));
    const inPref = preferredZone ? keywordInText(tok, preferredZone) : false;
    const ev = (exactCount > 0 || surfaceHit || stemMatch)
      ? findKeywordEvidence([tok, collapsedTok], resumeText, zones)
      : { inExperience: false, inSummary: false, inSkillsOnly: false, evidenceSnippet: '' };
    items.push({
      term: tok,
      matchedAliases: exactCount > 0 ? [tok] : surfaceHit ? [collapsedTok] : stemMatch ? [`~${stemWord(tok)}`] : [],
      category: 'concept',
      priority: inPref ? 'preferred' : cnt >= 2 ? 'must-have' : 'high',
      jdCount: cnt,
      resumeCount: exactCount > 0 ? exactCount : surfaceHit || stemMatch ? 1 : 0,
      matched: exactCount > 0 || surfaceHit || stemMatch,
      ...ev,
    });
  }

  const prioWeight = { 'must-have': 3, high: 2, preferred: 1 };
  items.sort((a, b) => prioWeight[b.priority] - prioWeight[a.priority] || b.jdCount - a.jdCount);

  const hardItems = items.filter((i) => i.category === 'hard' || i.category === 'concept');
  const softItems = items.filter((i) => i.category === 'soft');

  const weightedMatch = (arr: JdKeywordAnalysisItem[]) => {
    if (!arr.length) return 100;
    let totalW = 0;
    let hitW = 0;
    for (const item of arr) {
      const w = item.priority === 'must-have' ? 2.0 : item.priority === 'high' ? 1.4 : 0.8;
      totalW += w;
      if (item.matched) {
        // Skills proven inside Work Experience/Summary earn full credit; Skills-only gets 0.78x credit
        hitW += item.inSkillsOnly ? w * 0.78 : w;
      }
    }
    return totalW ? Math.round((hitW / totalW) * 100) : 100;
  };

  const matchedArr = items.filter((i) => i.matched);
  const provenInExpCount = matchedArr.filter((i) => i.inExperience || i.inSummary).length;
  const contextProofPct = matchedArr.length ? Math.round((provenInExpCount / matchedArr.length) * 100) : 100;
  const semanticSimilarityPct = computeCosineSimilarityPct(resumeText, jd);

  return {
    items,
    hardMatchPct: weightedMatch(hardItems),
    softMatchPct: softItems.length ? weightedMatch(softItems) : 100,
    semanticSimilarityPct,
    contextProofPct,
    discoveredAcronyms,
    requiredYears: extractRequiredYearsFromJd(jd),
  };
}

export function computeCosineSimilarityPct(textA: string, textB: string): number {
  const canonicalize = (txt: string): string => {
    let out = txt.toLowerCase();
    for (const group of SKILL_ALIAS_GROUPS) {
      const slug = 'canon' + group.canonical.replace(/[^a-z0-9]/g, '');
      for (const alias of group.aliases) {
        if (alias === group.canonical) continue;
        const escaped = escapeRegex(alias);
        out = out.replace(new RegExp(`(?:^|[^a-z0-9_+#&.])(${escaped})(?:$|[^a-z0-9_+#&.])`, 'gi'), ` ${slug} `);
      }
      const canonEsc = escapeRegex(group.canonical);
      out = out.replace(new RegExp(`(?:^|[^a-z0-9_+#&.])(${canonEsc})(?:$|[^a-z0-9_+#&.])`, 'gi'), ` ${slug} `);
    }
    return out;
  };

  const buildVec = (txt: string) => {
    const vec = new Map<string, number>();
    const toks = extractTokens(canonicalize(txt))
      .filter((t) => t.length >= 2 && !STOP_WORDS.has(t))
      .map((t) => (t.startsWith('canon') ? t : stemWord(t)));
    for (let i = 0; i < toks.length; i++) {
      const u = toks[i];
      vec.set(u, (vec.get(u) || 0) + 1);
      if (i < toks.length - 1) {
        const bg = `${u}_${toks[i + 1]}`;
        vec.set(bg, (vec.get(bg) || 0) + 1.5);
      }
    }
    return vec;
  };

  const va = buildVec(textA);
  const vb = buildVec(textB);
  if (!va.size || !vb.size) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, valA] of va.entries()) {
    // Sublinear TF damping so keyword stuffing doesn't inflate cosine score artificially
    const tfA = 1 + Math.log(valA);
    normA += tfA * tfA;
    const valB = vb.get(k);
    if (valB) {
      const tfB = 1 + Math.log(valB);
      dot += tfA * tfB;
    }
  }
  for (const valB of vb.values()) {
    const tfB = 1 + Math.log(valB);
    normB += tfB * tfB;
  }

  if (normA === 0 || normB === 0) return 0;
  const rawCos = dot / (Math.sqrt(normA) * Math.sqrt(normB));
  // Resumes vs JDs typically peak around 0.58-0.75 cosine even on a great match -> calibrate cleanly to 0..100
  return Math.max(0, Math.min(100, Math.round(rawCos * 145)));
}
