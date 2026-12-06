import type { MuxaroResume } from './types.ts';
import { CLICHE_BUZZWORDS, STRONG_ACTION_VERBS } from './taxonomy.ts';

const DISPLAY_SKILL_MAP: Record<string, string> = {
  'a/b testing': 'A/B Testing',
  'ab testing': 'A/B Testing',
  'sql': 'SQL',
  't-sql': 'T-SQL',
  'pl/sql': 'PL/SQL',
  'rest api': 'REST API',
  'rest apis': 'REST APIs',
  'restful api': 'RESTful API',
  'api': 'API',
  'apis': 'APIs',
  'ci/cd': 'CI/CD',
  'cicd': 'CI/CD',
  'aws': 'AWS',
  'gcp': 'GCP',
  'llm': 'LLM',
  'llms': 'LLMs',
  'rag': 'RAG',
  'rbac': 'RBAC',
  'saml': 'SAML',
  'sso': 'SSO',
  'oauth 2.0': 'OAuth 2.0',
  'oauth2': 'OAuth2',
  'soc 2': 'SOC 2',
  'prds': 'PRDs',
  'prd': 'PRD',
  'fp&a': 'FP&A',
  'ifrs': 'IFRS',
  'gaap': 'GAAP',
  'cfa': 'CFA',
  'mba': 'MBA',
  'dcf valuation': 'DCF Valuation',
  'sap erp': 'SAP ERP',
  'power bi': 'Power BI',
  'plg onboarding': 'PLG Onboarding',
  'elt': 'ELT',
  'etl': 'ETL',
  'dbt': 'dbt',
  'c++': 'C++',
  'c#': 'C#',
  '.net': '.NET',
  'node.js': 'Node.js',
  'next.js': 'Next.js',
  'vue.js': 'Vue.js',
  'react': 'React',
  'typescript': 'TypeScript',
  'javascript': 'JavaScript',
  'python': 'Python',
  'postgresql': 'PostgreSQL',
  'mongodb': 'MongoDB',
  'mysql': 'MySQL',
  'redis': 'Redis',
  'docker': 'Docker',
  'kubernetes': 'Kubernetes',
  'terraform': 'Terraform',
  'graphql': 'GraphQL',
  'pytorch': 'PyTorch',
  'opentelemetry': 'OpenTelemetry',
  'tailwind css': 'Tailwind CSS',
  'github actions': 'GitHub Actions',
  'core web vitals': 'Core Web Vitals',
  'ui/ux': 'UI/UX',
  'seo': 'SEO',
  'json-ld': 'JSON-LD',
  'ocr': 'OCR',
  'tts': 'TTS',
  'sdk': 'SDK',
  'dpdpa': 'DPDPA',
};

export function formatSkillDisplay(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '';
  const mapped = DISPLAY_SKILL_MAP[clean.toLowerCase()];
  if (mapped) return mapped;
  // Preserve already-cased identifiers like Next.js, FastAPI, Three.js
  if (/[A-Z]/.test(clean)) return clean;
  return clean.replace(/\b[a-z]/g, (ch) => ch.toUpperCase());
}

/**
 * Strips unresolved placeholder junk like "[90%] measurable improvement", "[X%]", etc.
 */
export function stripUnresolvedPlaceholders(text: string): string {
  return (text || '')
    .replace(/,?\s*(?:driving|delivering|achieving)\s+\[[^\]]+\]\s*(?:measurable\s+improvement|impact|growth)?/gi, '')
    .replace(/\[(?:x|xx|\d+%?|insert[^\]]*|metric[^\]]*|tbd|todo)\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

/**
 * Repairs common lowercase acronyms and sentence casing in resume prose without mangling camelCase or URLs.
 */
export function normalizeProseAcronyms(text: string): string {
  let out = (text || '').trim();
  if (!out) return '';

  const wordReplacements: Array<[RegExp, string]> = [
    [/\ba\/b\s+testing\b/gi, 'A/B Testing'],
    [/\bci\/cd\b/gi, 'CI/CD'],
    [/\bsql\b/gi, 'SQL'],
    [/\brest\s+apis\b/gi, 'REST APIs'],
    [/\brest\s+api\b/gi, 'REST API'],
    [/\bapis\b/gi, 'APIs'],
    [/\bapi\b/gi, 'API'],
    [/\baws\b/gi, 'AWS'],
    [/\bgcp\b/gi, 'GCP'],
    [/\bllm\b/gi, 'LLM'],
    [/\bllms\b/gi, 'LLMs'],
    [/\brag\b/gi, 'RAG'],
    [/\bocr\b/gi, 'OCR'],
    [/\btts\b/gi, 'TTS'],
    [/\bsdk\b/gi, 'SDK'],
    [/\brbac\b/gi, 'RBAC'],
    [/\boauth\s*2\.0\b/gi, 'OAuth 2.0'],
    [/\bfp&a\b/gi, 'FP&A'],
    [/\bifrs\b/gi, 'IFRS'],
    [/\bgaap\b/gi, 'GAAP'],
    [/\bsoc\s*2\b/gi, 'SOC 2'],
    [/\bseo\b/gi, 'SEO'],
    [/\bui\/ux\b/gi, 'UI/UX'],
    [/\bjson-ld\b/gi, 'JSON-LD'],
    [/\btypescript\b/gi, 'TypeScript'],
    [/\bjavascript\b/gi, 'JavaScript'],
    [/\bnext\.js\b/gi, 'Next.js'],
    [/\bnode\.js\b/gi, 'Node.js'],
    [/\bfastapi\b/gi, 'FastAPI'],
    [/\bpostgresql\b/gi, 'PostgreSQL'],
    [/\bmongodb\b/gi, 'MongoDB'],
    [/\bgraphql\b/gi, 'GraphQL'],
  ];

  for (const [re, rep] of wordReplacements) {
    out = out.replace(re, rep);
  }

  // Capitalize start of sentence if lowercase letter
  if (/^[a-z]/.test(out)) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Detects geographical locations or pure comma-separated tech lists mistakenly placed in bullet arrays.
 */
export function isLocationOrMetadataLine(raw: string): boolean {
  const s = stripUnresolvedPlaceholders(raw.replace(/^[\s•\-\*▪▸]+/, '').trim())
    .replace(/\s+using\s+[a-z0-9/+#&.\-\s]{2,40}\.?$/i, '')
    .replace(/\.+$/, '')
    .trim();
  if (!s || s.length > 130) return false;
  const lower = s.toLowerCase();
  const hasActionVerb = STRONG_ACTION_VERBS.some((v) => new RegExp(`\\b${v}\\b`, 'i').test(s));
  const looksLikeRemoteTag = /\((?:remote|hybrid|on-?site|reme)\)\s*$/i.test(s);
  const looksLikePlace =
    /(?:india|usa|uk|canada|germany|singapore|australia|remote|hybrid|odisha|karnataka|maharashtra|california|texas|new york|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|bhubaneswar)/i.test(
      lower
    ) &&
    /,|&/.test(s) &&
    !hasActionVerb;
  if (looksLikeRemoteTag && !hasActionVerb) return true;
  if (looksLikePlace) return true;
  return false;
}

const PASSIVE_TO_ACTIVE: Array<[RegExp, string]> = [
  [/^(?:was\s+)?responsible\s+for\s+(?:the\s+)?/i, 'Owned '],
  [/^(?:my\s+)?duties\s+included\s+/i, 'Executed '],
  [/^helped\s+(?:with|to)\s+/i, 'Delivered '],
  [/^assisted\s+(?:with|in|the\s+team\s+(?:with|on))\s+/i, 'Implemented '],
  [/^worked\s+(?:closely\s+)?on\s+/i, 'Built '],
  [/^tasked\s+with\s+/i, 'Engineered '],
  [/^involved\s+in\s+/i, 'Contributed to '],
  [/^handled\s+/i, 'Managed '],
  [/^in\s+charge\s+of\s+/i, 'Directed '],
  [/^participated\s+in\s+/i, 'Collaborated on '],
  [/^worked\s+(?:as|in)\s+/i, 'Served as '],
];

const GERUND_MAP: Array<[RegExp, string]> = [
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+building\b/i, 'Built'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+managing\b/i, 'Managed'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+creating\b/i, 'Created'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+developing\b/i, 'Developed'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+designing\b/i, 'Designed'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+optimizing\b/i, 'Optimized'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+automating\b/i, 'Automated'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+leading\b/i, 'Led'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+improving\b/i, 'Improved'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+reducing\b/i, 'Reduced'],
  [/^(?:Owned|Delivered|Implemented|Built|Engineered|Managed|Directed|Executed)\s+analyzing\b/i, 'Analyzed'],
];

function inferSmartOpeningVerb(cleanText: string): string {
  const lower = cleanText.toLowerCase();
  if (/\b(pipeline|rag|architecture|system|platform|infrastructure|microservice|schema)\b/.test(lower)) {
    return 'Architected';
  }
  if (/\b(automate|automation|workflow|ci\/cd|script|cron|deploy)\b/.test(lower)) {
    return 'Automated';
  }
  if (/\b(api|backend|endpoint|service|sdk|module|app|software)\b/.test(lower)) {
    return 'Engineered';
  }
  if (/\b(ui|interface|component|dashboard|frontend|layout|design|portal)\b/.test(lower)) {
    return 'Designed';
  }
  if (/\b(latency|cost|waste|time|error|memory|size|load)\b/.test(lower)) {
    return 'Reduced';
  }
  if (/\b(audit|analy|model|forecast|benchmark|variance|evaluation|test)\b/.test(lower)) {
    return 'Analyzed';
  }
  if (/\b(team|cross-functional|stakeholder|partner|mentor|roadmap)\b/.test(lower)) {
    return 'Spearheaded';
  }
  return 'Built';
}

function inferOutcomeClause(cleanText: string): string {
  const lower = cleanText.toLowerCase();
  if (/\b(rag|vector|search|retrieval|index)\b/.test(lower)) {
    return 'improving retrieval relevance and response grounding';
  }
  if (/\b(api|backend|cache|latency|database|query|queue)\b/.test(lower)) {
    return 'improving reliability and end-to-end response throughput';
  }
  if (/\b(automate|automation|workflow|pipeline|ci\/cd|test|loop)\b/.test(lower)) {
    return 'eliminating manual toil and accelerating release cycles';
  }
  if (/\b(ui|frontend|seo|portal|reception|patient|user)\b/.test(lower)) {
    return 'streamlining user workflows and daily operational speed';
  }
  return 'delivering reliable production outcomes';
}

export interface BulletRewriteOptions {
  /** Include `[X%]` placeholder prompt only when explicitly requested (disabled by default so prose stays clean). */
  includeMetricPlaceholder?: boolean;
  /** Rewrite emphasis mode */
  mode?: 'xyz' | 'impact' | 'concise';
}

/**
 * Context-aware deterministic XYZ bullet rewriter:
 * - Cleans prior placeholders ("[90%]", "[X%]"), clichés, weak phrasing, and lowercase acronyms
 * - Preserves factual meaning without inventing fake statistics
 * - Never turns a geographical location string into a fake achievement bullet
 */
export function rewriteBulletWithXyzCoach(
  rawBullet: string,
  suggestedSkill?: string,
  opts: BulletRewriteOptions = {}
): string {
  let text = stripUnresolvedPlaceholders(rawBullet.replace(/^[\s•\-\*▪▸]+/, '').trim());
  if (!text) return '';

  // Fix accidentally corrupted "Delivered <location>" back into clean location text
  const deliveredLocation = text.replace(/^delivered\s+/i, '');
  if (isLocationOrMetadataLine(deliveredLocation)) {
    return normalizeProseAcronyms(deliveredLocation.replace(/\(reme\)/gi, '(Remote)'));
  }
  if (isLocationOrMetadataLine(text)) {
    return normalizeProseAcronyms(text.replace(/\(reme\)/gi, '(Remote)'));
  }

  // Strip robotic duplicate skill injection if already appended cleanly before
  text = text.replace(/\b(i|we)\s+/gi, (m, _g, offset) => (offset === 0 ? '' : m));
  text = text.replace(/^(?:i|we)\s+/i, '').replace(/\b(?:my|our)\s+/gi, 'the ');

  for (const [re, replacement] of PASSIVE_TO_ACTIVE) {
    if (re.test(text)) {
      text = text.replace(re, replacement);
      break;
    }
  }
  for (const [re, replacement] of GERUND_MAP) {
    if (re.test(text)) {
      text = text.replace(re, replacement);
      break;
    }
  }

  for (const cliche of CLICHE_BUZZWORDS) {
    const escaped = cliche.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), '').replace(/\s{2,}/g, ' ').trim();
  }

  const firstWord = (text.toLowerCase().match(/^[a-z]+/) || [''])[0];
  if (!(STRONG_ACTION_VERBS as readonly string[]).includes(firstWord)) {
    const verb = inferSmartOpeningVerb(text);
    const body = /^[A-Z][a-z]+(?:[A-Z]|\.)/.test(text)
      ? text // keep proper/product names capitalized (React, Next.js)
      : text.charAt(0).toLowerCase() + text.slice(1);
    text = `${verb} ${body}`;
  } else {
    text = text.charAt(0).toUpperCase() + text.slice(1);
  }

  text = text.replace(/\.+$/, '').trim();

  if (suggestedSkill && suggestedSkill.trim()) {
    const formattedSkill = formatSkillDisplay(suggestedSkill);
    if (!text.toLowerCase().includes(suggestedSkill.trim().toLowerCase()) && !text.toLowerCase().includes(formattedSkill.toLowerCase())) {
      text += opts.mode === 'concise' ? ` (${formattedSkill})` : ` using ${formattedSkill}`;
    }
  }

  const hasMetric = /(\$\s?\d|₹\s?\d|€\s?\d|\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?[kKmMbBxX]\b|\b\d{2,}\b)/.test(text);
  const alreadyHasOutcomeClause =
    /\b(?:cutting|reducing|improving|accelerating|eliminating|increasing|saving|boosting|streamlining|enabling|handling|serving)\b/i.test(
      text.slice(18)
    );

  if (!hasMetric && opts.mode !== 'concise') {
    if (opts.includeMetricPlaceholder) {
      text += ', driving [X%] measurable improvement';
    } else if (!alreadyHasOutcomeClause) {
      text += `, ${inferOutcomeClause(text)}`;
    }
  }

  text = normalizeProseAcronyms(text);
  return text.endsWith('.') ? text : `${text}.`;
}

export interface BulletVariantSet {
  xyz: string;
  impact: string;
  concise: string;
}

export function generateBulletRewriteVariants(rawBullet: string, suggestedSkill?: string): BulletVariantSet {
  return {
    xyz: rewriteBulletWithXyzCoach(rawBullet, suggestedSkill, { mode: 'xyz' }),
    impact: rewriteBulletWithXyzCoach(rawBullet, suggestedSkill, { mode: 'impact' }),
    concise: rewriteBulletWithXyzCoach(rawBullet, suggestedSkill, { mode: 'concise' }),
  };
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTH_INDEX: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

export function normalizeDateToken(
  raw: string,
  targetFormat: 'Mon YYYY' | 'YYYY-MM' | 'MM/YYYY' = 'Mon YYYY'
): string {
  const s = (raw || '').trim();
  if (!s) return '';
  if (/^(?:present|current|now|ongoing|till\s*date)$/i.test(s)) return 'Present';

  let monthIdx: number | null = null;
  let year: string | null = null;

  const isoM = s.match(/^((?:19|20)\d{2})[-/](\d{1,2})$/);
  const mmYyyyM = s.match(/^(\d{1,2})[-/]((?:19|20)\d{2})$/);
  const monYyyyM = s.match(/^([a-z]{3,9})\.?\s*,?\s*((?:19|20)\d{2})$/i);
  const yearOnlyM = s.match(/^((?:19|20)\d{2})$/);

  if (isoM) {
    year = isoM[1];
    monthIdx = Math.max(0, Math.min(11, parseInt(isoM[2], 10) - 1));
  } else if (mmYyyyM) {
    monthIdx = Math.max(0, Math.min(11, parseInt(mmYyyyM[1], 10) - 1));
    year = mmYyyyM[2];
  } else if (monYyyyM) {
    const idx = MONTH_INDEX[monYyyyM[1].toLowerCase()];
    if (idx !== undefined) {
      monthIdx = idx;
      year = monYyyyM[2];
    }
  } else if (yearOnlyM) {
    return yearOnlyM[1];
  }

  if (monthIdx === null || !year) return s;

  const mm = String(monthIdx + 1).padStart(2, '0');
  if (targetFormat === 'YYYY-MM') return `${year}-${mm}`;
  if (targetFormat === 'MM/YYYY') return `${mm}/${year}`;
  return `${MONTHS_SHORT[monthIdx]} ${year}`;
}

export function normalizeAllResumeDates(
  resume: MuxaroResume,
  targetFormat: 'Mon YYYY' | 'YYYY-MM' | 'MM/YYYY'
): MuxaroResume {
  return {
    ...resume,
    experience: resume.experience.map((e) => ({
      ...e,
      startDate: normalizeDateToken(e.startDate, targetFormat),
      endDate: normalizeDateToken(e.endDate, targetFormat),
    })),
    education: resume.education.map((ed) => ({
      ...ed,
      date: normalizeDateToken(ed.date, targetFormat),
    })),
    settings: {
      ...resume.settings,
      dateFormat: targetFormat,
    },
  };
}

function isCleanAchievementHighlight(raw: string): boolean {
  const s = (raw || '').trim();
  if (!s || s.split(/\s+/).length < 6) return false;
  if (/\[[^\]]{1,24}\]/.test(s)) return false;
  if (/delivered\s+[a-z]+.*\(remote\)/i.test(s) || isLocationOrMetadataLine(s)) return false;
  return true;
}

export function generateTailoredSummary(
  resume: MuxaroResume,
  targetTitle: string,
  matchedKeywords: string[]
): string {
  const role = normalizeProseAcronyms((targetTitle || resume.profile.headline || 'Engineering Specialist').trim());
  const rawSkills = resume.skills.flatMap((s) => s.items).filter(Boolean);

  // Deduplicate formatted skills cleanly (skip generic filler words like 'engineering')
  const chosenSkills: string[] = [];
  const seenSkill = new Set<string>();
  for (const kw of [...matchedKeywords, ...rawSkills]) {
    if (/^(?:engineering|software|system|tools|skills|work)$/i.test(kw.trim())) continue;
    const formatted = formatSkillDisplay(kw);
    const key = formatted.toLowerCase();
    if (!formatted || seenSkill.has(key)) continue;
    seenSkill.add(key);
    chosenSkills.push(formatted);
    if (chosenSkills.length >= 5) break;
  }

  const activeExp = resume.experience.filter((e) => !e.disabled);
  const activeProj = resume.projects.filter((p) => !p.disabled);
  const allCleanBullets = [
    ...activeExp.flatMap((e) =>
      e.bullets.filter((_, i) => !(e.disabledBulletIndexes || []).includes(i))
    ),
    ...activeProj.flatMap((p) => p.bullets),
  ]
    .map((b) => normalizeProseAcronyms(stripUnresolvedPlaceholders(b)))
    .filter(isCleanAchievementHighlight);

  const metricBullet =
    allCleanBullets.find((b) => /(\d+\s?%|\$\s?\d|₹\s?\d|\d+\s*(?:ms|s|x|k|m)\b|\d+\s+users|\d+\s+workflows)/i.test(b)) ||
    allCleanBullets.find((b) => /\b\d{2,}\b/.test(b)) ||
    allCleanBullets[0] ||
    '';

  const companies = activeExp
    .map((e) => e.company.trim())
    .filter((c) => Boolean(c) && !/^(?:organization|independent delivery|freelance)$/i.test(c))
    .slice(0, 2);

  const projectNames = activeProj
    .map((p) => p.name.split(/\s+[—–-]\s+|\s*\|\s*/)[0].trim())
    .filter((n) => Boolean(n) && n.split(/\s+/).length <= 5)
    .slice(0, 2);

  const sentence1 = chosenSkills.length
    ? `${role} specializing in ${chosenSkills.slice(0, 4).join(', ')}${chosenSkills[4] ? `, and ${chosenSkills[4]}` : ''}.`
    : `${role} focused on building reliable, high-throughput production software.`;

  let sentence2 = '';
  if (metricBullet) {
    const cleanProof = metricBullet.replace(/\.+$/, '');
    const lc = cleanProof.charAt(0).toLowerCase() + cleanProof.slice(1);
    const prefix = companies.length
      ? `Across ${companies.join(' and ')}, `
      : projectNames.length
        ? `Across production systems including ${projectNames.join(' and ')}, `
        : '';
    sentence2 = prefix ? `${prefix}${lc}.` : `${cleanProof}.`;
  } else if (projectNames.length || companies.length) {
    const scope = [...companies, ...projectNames].slice(0, 2).join(' and ');
    sentence2 = `Delivered production systems across ${scope} with an emphasis on measurable reliability and clean architecture.`;
  } else {
    sentence2 = 'Focused on measurable delivery, maintainable architecture, and reliable execution.';
  }

  return normalizeProseAcronyms(`${sentence1} ${sentence2}`);
}

export function generateCoverLetterAndOutreach(
  resume: MuxaroResume,
  opts: {
    targetTitle: string;
    companyName?: string;
    matchedKeywords: string[];
    missingKeywords?: string[];
  }
): {
  coverLetter: string;
  recruiterEmail: string;
  linkedinNote: string;
} {
  const name = resume.profile.name || 'Candidate';
  const role = (opts.targetTitle || resume.profile.headline || 'the open role').trim();
  const company = (opts.companyName || 'your team').trim();
  const currentExp = resume.experience.find((e) => !e.disabled) || resume.experience[0];
  const topBullets = [
    ...resume.experience
      .filter((e) => !e.disabled)
      .flatMap((e) => e.bullets.filter((_, bi) => !(e.disabledBulletIndexes || []).includes(bi))),
    ...resume.projects.filter((p) => !p.disabled).flatMap((p) => p.bullets),
  ]
    .map((b) => normalizeProseAcronyms(stripUnresolvedPlaceholders(b)))
    .filter((b) => isCleanAchievementHighlight(b) && /(\d+\s?%|\$\s?\d|₹|\b\d{2,}\b)/.test(b))
    .slice(0, 2)
    .map((b) => b.replace(/\.+$/, ''));

  const coreStack = Array.from(
    new Set(
      (opts.matchedKeywords.length ? opts.matchedKeywords : resume.skills.flatMap((s) => s.items)).map((s) =>
        formatSkillDisplay(s)
      )
    )
  )
    .filter(Boolean)
    .slice(0, 6)
    .join(', ');

  const coverLetter = [
    `${name}`,
    [resume.profile.email, resume.profile.phone, resume.profile.location, resume.profile.url].filter(Boolean).join(' | '),
    '',
    `Re: Application for ${role} at ${company}`,
    '',
    `Dear Hiring Team at ${company},`,
    '',
    `I am writing to express strong interest in the ${role} position at ${company}. Most recently${
      currentExp ? ` as ${currentExp.role} at ${currentExp.company}` : ''
    }, I have focused on delivering high-impact outcomes across ${coreStack || 'core domain workflows'}.`,
    '',
    topBullets.length
      ? `Key verified highlights I would bring to ${company}:\n${topBullets.map((b) => `- ${b}.`).join('\n')}`
      : `I would welcome the opportunity to contribute directly to ${company}'s roadmap with ownership and measurable execution.`,
    '',
    resume.profile.summary
      ? `${resume.profile.summary.trim()}`
      : '',
    '',
    `Thank you for your time and consideration. I look forward to discussing how my background aligns with ${company}'s goals for this ${role} hire.`,
    '',
    'Sincerely,',
    name,
  ]
    .filter((l, i, arr) => !(l === '' && arr[i - 1] === ''))
    .join('\n');

  const recruiterEmail = [
    `Subject: ${role} Candidate — ${name} (${opts.matchedKeywords.slice(0, 3).join(' / ') || resume.profile.headline})`,
    '',
    `Hi [Recruiter Name],`,
    '',
    `I applied for the ${role} opening at ${company} and wanted to share a quick snapshot of why my background fits well:`,
    topBullets[0]
      ? `- ${topBullets[0]}.`
      : `- Hands-on background in ${coreStack || role}.`,
    coreStack ? `- Direct experience across ${coreStack}.` : '',
    '',
    `Happy to share more details or connect for a brief 15-minute intro call this week.`,
    '',
    `Best,`,
    `${name}${resume.profile.url ? `\n${resume.profile.url}` : ''}`,
  ]
    .filter(Boolean)
    .join('\n');

  const firstProof = topBullets[0]
    ? topBullets[0].slice(0, 95)
    : `background in ${opts.matchedKeywords.slice(0, 3).join(', ') || role}`;
  const rawNote = `Hi [Name], I noticed ${company}'s opening for ${role}. With my recent ${firstProof}, I'd love to connect and share my profile.`;
  const linkedinNote = rawNote.length <= 280 ? rawNote : `${rawNote.slice(0, 277)}...`;

  return { coverLetter, recruiterEmail, linkedinNote };
}

export function estimateResumePageBudget(resume: MuxaroResume): {
  estimatedPages: number;
  fillPctOfOnePage: number;
  overflowRisk: 'fits-1-page' | 'near-1-page-limit' | 'spills-page-2';
} {
  const hidden = new Set(resume.settings.hiddenSections);
  const pt = resume.settings.fontSizePt ?? (resume.settings.fontSize === 'sm' ? 9.5 : resume.settings.fontSize === 'lg' ? 11 : 10);
  const lh = resume.settings.lineHeight ?? 1.38;
  const pageH = resume.settings.pageFormat === 'letter' ? 792 : 841.89;
  const marginV =
    resume.settings.marginPreset === 'narrow' ? 30 : resume.settings.marginPreset === 'wide' ? 54 : 42;
  const printableH = pageH - marginV * 2;
  const charsPerLine =
    (resume.settings.pageFormat === 'letter' ? 612 : 595) -
    (resume.settings.marginPreset === 'narrow' ? 64 : 92);
  const avgCharW = pt * 0.5;
  const maxChars = Math.max(45, Math.floor(charsPerLine / avgCharW));

  let usedHeight = pt * 2.2 + 26; // header block
  const lineH = pt * lh;
  const sectionPad = resume.settings.sectionSpacing === 'tight' ? 12 : resume.settings.sectionSpacing === 'airy' ? 22 : 16;

  const countWrappedLines = (s: string) => Math.max(1, Math.ceil((s || '').length / maxChars));

  for (const sec of resume.settings.sectionOrder) {
    if (hidden.has(sec)) continue;
    if (sec === 'summary' && resume.profile.summary.trim()) {
      usedHeight += sectionPad + lineH * countWrappedLines(resume.profile.summary);
    } else if (sec === 'experience') {
      const activeExp = resume.experience.filter((e) => !e.disabled);
      if (activeExp.length) {
        usedHeight += sectionPad;
        for (const e of activeExp) {
          usedHeight += lineH * 1.35;
          const disabledSet = new Set(e.disabledBulletIndexes || []);
          for (let i = 0; i < e.bullets.length; i++) {
            if (disabledSet.has(i) || !e.bullets[i].trim()) continue;
            usedHeight += lineH * countWrappedLines(e.bullets[i]) + 2;
          }
          usedHeight += 4;
        }
      }
    } else if (sec === 'projects') {
      const activeProj = resume.projects.filter((p) => !p.disabled);
      if (activeProj.length) {
        usedHeight += sectionPad;
        for (const pr of activeProj) {
          usedHeight += lineH * 1.2;
          for (const b of pr.bullets) {
            if (b.trim()) usedHeight += lineH * countWrappedLines(b) + 2;
          }
        }
      }
    } else if (sec === 'skills' && resume.skills.some((s) => s.items.length > 0)) {
      usedHeight += sectionPad;
      for (const s of resume.skills) {
        if (s.items.length) usedHeight += lineH * countWrappedLines(`${s.group}: ${s.items.join(', ')}`) + 2;
      }
    } else if (sec === 'education' && resume.education.length) {
      usedHeight += sectionPad + resume.education.length * (lineH * 1.2 + 3);
    } else if (sec === 'certifications' && resume.certifications.filter(Boolean).length) {
      usedHeight += sectionPad + resume.certifications.filter(Boolean).length * lineH;
    } else if (sec === 'awards' && (resume.awards || []).filter(Boolean).length) {
      usedHeight += sectionPad + (resume.awards || []).filter(Boolean).length * lineH;
    } else if (sec === 'publications' && (resume.publications || []).length) {
      usedHeight += sectionPad + (resume.publications || []).length * (lineH * 1.2);
    }
  }

  const fillPct = Math.round((usedHeight / printableH) * 100);
  const estimatedPages = Math.max(1, Math.ceil(usedHeight / printableH));
  const overflowRisk =
    fillPct <= 92 ? 'fits-1-page' : fillPct <= 104 ? 'near-1-page-limit' : 'spills-page-2';

  return { estimatedPages, fillPctOfOnePage: fillPct, overflowRisk };
}
