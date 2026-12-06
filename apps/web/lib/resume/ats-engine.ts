import type { MuxaroResume, ResumeSectionKey } from './types.ts';
import {
  CLICHE_BUZZWORDS,
  STOP_WORDS,
  STRONG_ACTION_VERBS,
  WEAK_BULLET_PHRASES,
  compareResumeWithJd,
  computeReadabilityStats,
  extractTokens,
  keywordInText,
  type JdKeywordAnalysisItem,
  type ReadabilityStats,
} from './taxonomy.ts';
import { rewriteBulletWithXyzCoach } from './tailor.ts';
import { detectResumeFaults, type ResumeFaultReport } from './fault-detector.ts';
import type { ResumeParseDiagnostics } from './parser.ts';

export {
  CLICHE_BUZZWORDS,
  STOP_WORDS,
  STRONG_ACTION_VERBS,
  WEAK_BULLET_PHRASES,
  extractTokens,
  keywordInText,
};
export type { JdKeywordAnalysisItem, ReadabilityStats };

export function resumeToPlainText(resume: Partial<MuxaroResume>): string {
  const parts: string[] = [];
  const p = resume.profile;
  const st = resume.settings;
  if (p) {
    if (p.name) parts.push(p.name);
    if (p.headline) parts.push(p.headline);
    const linkUrls = (p.links || []).map((l) => l.url).filter(Boolean);
    const contact = [
      p.email,
      st?.hidePhone ? '' : p.phone,
      st?.hideLocation ? '' : p.location,
      p.url,
      p.linkedin,
      p.github,
      ...linkUrls,
    ]
      .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
      .join(' | ');
    if (contact) parts.push(contact);
  }

  const hidden = new Set(resume.settings?.hiddenSections || []);
  const order: ResumeSectionKey[] = resume.settings?.sectionOrder || [
    'summary',
    'experience',
    'projects',
    'skills',
    'education',
    'certifications',
    'awards',
    'publications',
  ];

  for (const key of order) {
    if (hidden.has(key)) continue;
    if (key === 'summary' && p?.summary) {
      parts.push('\nSUMMARY\n' + p.summary);
    } else if (key === 'experience' && resume.experience?.length) {
      const activeExp = resume.experience.filter((e) => !e.disabled);
      if (!activeExp.length) continue;
      parts.push('\nWORK EXPERIENCE');
      for (const e of activeExp) {
        parts.push(
          `${e.role} — ${e.company} (${e.startDate} – ${e.endDate})${e.location ? ` | ${e.location}` : ''}`
        );
        const disabledIdx = new Set(e.disabledBulletIndexes || []);
        for (let i = 0; i < e.bullets.length; i++) {
          if (disabledIdx.has(i)) continue;
          const b = e.bullets[i];
          if (b.trim()) parts.push(`- ${b.trim()}`);
        }
      }
    } else if (key === 'projects' && resume.projects?.length) {
      const activeProj = resume.projects.filter((pr) => !pr.disabled);
      if (!activeProj.length) continue;
      parts.push('\nPROJECTS');
      for (const pr of activeProj) {
        parts.push(
          `${pr.name}${pr.date ? ` (${pr.date})` : ''}${pr.url ? ` — ${pr.url}` : ''}${pr.techStack ? ` [${pr.techStack}]` : ''}`
        );
        for (const b of pr.bullets) {
          if (b.trim()) parts.push(`- ${b.trim()}`);
        }
      }
    } else if (key === 'skills' && resume.skills?.length) {
      const nonEmpty = resume.skills.filter((s) => s.items.length > 0);
      if (!nonEmpty.length) continue;
      parts.push('\nSKILLS');
      for (const s of nonEmpty) {
        parts.push(`${s.group}: ${s.items.join(', ')}`);
      }
    } else if (key === 'education' && resume.education?.length) {
      parts.push('\nEDUCATION');
      for (const ed of resume.education) {
        parts.push(
          `${ed.degree}${ed.field ? ` in ${ed.field}` : ''} — ${ed.school} (${ed.date})${ed.gpa ? ` | GPA: ${ed.gpa}` : ''}`
        );
      }
    } else if (key === 'certifications' && resume.certifications?.filter(Boolean).length) {
      parts.push('\nCERTIFICATIONS');
      for (const c of resume.certifications) {
        if (c.trim()) parts.push(`- ${c.trim()}`);
      }
    } else if (key === 'awards' && resume.awards?.filter(Boolean).length) {
      parts.push('\nAWARDS');
      for (const a of resume.awards) {
        if (a.trim()) parts.push(`- ${a.trim()}`);
      }
    } else if (key === 'publications' && resume.publications?.length) {
      parts.push('\nPUBLICATIONS');
      for (const pub of resume.publications) {
        parts.push(`- ${pub.title}${pub.venue ? ` — ${pub.venue}` : ''}${pub.date ? ` (${pub.date})` : ''}`);
      }
    }
  }

  return parts.join('\n').trim();
}

export interface BulletAuditResult {
  bullet: string;
  score: number;
  wordCount: number;
  hasActionVerb: boolean;
  openingVerb: string;
  hasMetric: boolean;
  weakPhrases: string[];
  cliches: string[];
  firstPersonPronouns: string[];
  suggestion: string | null;
  rewriteExample: string;
}

export function auditBullet(rawBullet: string): BulletAuditResult {
  const clean = rawBullet.replace(/^[\s•\-\*▪▸]+/, '').trim();
  const lower = clean.toLowerCase();
  const words = clean.split(/\s+/).filter(Boolean);
  const firstWord = (lower.match(/^[a-z]+/) || [''])[0];
  const hasActionVerb = (STRONG_ACTION_VERBS as readonly string[]).includes(firstWord);
  const hasMetric = /(\$\s?\d|₹\s?\d|€\s?\d|\d+\s?%|\b\d+(?:\.\d+)?[kKmMbBxX]?\b|\b\d{2,}\b)/.test(clean);
  const weakPhrases = WEAK_BULLET_PHRASES.filter((w) => keywordInText(w, lower));
  const cliches = CLICHE_BUZZWORDS.filter((c) => keywordInText(c, lower));
  const firstPersonPronouns = Array.from(
    new Set(
      (clean.match(/\b(?:I|me|my|we|our|myself)\b/g) || []).map((p) => p.toLowerCase())
    )
  );

  let score = 38;
  if (hasActionVerb) score += 24;
  if (hasMetric) score += 26;
  if (words.length >= 9 && words.length <= 32) score += 12;
  else if (words.length > 38 || (words.length > 0 && words.length < 6)) score -= 8;

  score -= weakPhrases.length * 18;
  score -= cliches.length * 10;
  score -= firstPersonPronouns.length * 8;
  score = Math.max(10, Math.min(100, score));

  let suggestion: string | null = null;
  if (weakPhrases.length > 0) {
    suggestion = `Replace "${weakPhrases[0]}" with a strong ownership verb (Engineered, Spearheaded, Reduced) and measurable outcome.`;
  } else if (firstPersonPronouns.length > 0) {
    suggestion = `Remove first-person pronouns (${firstPersonPronouns.join(', ')}); resume bullets should use implied first-person active voice.`;
  } else if (cliches.length > 0) {
    suggestion = `Replace buzzword "${cliches[0]}" with concrete evidence or deliverables.`;
  } else if (!hasActionVerb && !hasMetric) {
    suggestion = 'Open with a strong past-tense action verb and add a %, $, latency, or scale number.';
  } else if (!hasMetric) {
    suggestion = 'Add quantified impact (%, $, ₹, hours saved, latency cut, or user scale).';
  } else if (!hasActionVerb) {
    suggestion = 'Start directly with a clear ownership verb (Built, Automated, Reduced, Scaled).';
  } else if (words.length > 38) {
    suggestion = `Bullet is ${words.length} words (too dense). Trim below 32 words so recruiters scan it in <2 seconds.`;
  } else if (words.length < 7) {
    suggestion = 'Bullet is too brief—explain how you built/delivered the result and what improved.';
  }

  return {
    bullet: clean,
    score,
    wordCount: words.length,
    hasActionVerb,
    openingVerb: firstWord,
    hasMetric,
    weakPhrases,
    cliches,
    firstPersonPronouns,
    suggestion,
    rewriteExample: rewriteBulletWithXyzCoach(clean),
  };
}

export interface AtsCategoryResult {
  key: string;
  score: number;
  max: number;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AtsDiagnosticCheck {
  id: string;
  group: 'Parsing & Format' | 'Structure & Sections' | 'Content & Impact' | 'Timeline & Hygiene';
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  fixHint?: string;
}

export interface AtsTip {
  priority: 'high' | 'medium' | 'low';
  category: string;
  message: string;
}

export interface AtsPlatformSim {
  name: string;
  focus: string;
  score: number;
  status: 'Pass' | 'Caution' | 'Risk';
  note: string;
  extractedFields: {
    candidateName: string;
    emailDetected: string;
    phoneDetected: string;
    currentRole: string;
    yearsExperience: string;
    skillsCaptured: string;
    riskFlags: string[];
  };
}

export interface AtsReport {
  overallScore: number;
  structureScore: number;
  jdMatchScore: number | null;
  hardMatchScore: number | null;
  softMatchScore: number | null;
  semanticSimilarityPct: number | null;
  contextProofPct: number | null;
  discoveredAcronyms: Array<{ phrase: string; acronym: string }>;
  readability: ReadabilityStats;
  detectedFonts: string[];
  linkAnnotationCount: number;
  requiredYears: number | null;
  candidateYears: number;
  gapCount: number;
  longestGapMonths: number;
  isReverseChronological: boolean;
  wordCount: number;
  actionVerbCount: number;
  repeatedOpeningVerbs: string[];
  quantifiedMetricCount: number;
  dateConsistencyPct: number;
  detectedDateStyles: string[];
  titleMatchScore: number | null;
  categories: AtsCategoryResult[];
  checks: AtsDiagnosticCheck[];
  tips: AtsTip[];
  keywordAnalysis: JdKeywordAnalysisItem[];
  matchedKeywords: string[];
  missingKeywords: string[];
  platformSimulations: AtsPlatformSim[];
  bulletAudits: BulletAuditResult[];
  faultReport: ResumeFaultReport;
}

const MONTH_TO_NUM: Record<string, number> = {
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

function parseYearMonthValue(token: string, nowMonths: number): number | null {
  const s = (token || '').trim().toLowerCase();
  if (!s) return null;
  if (/^(?:present|current|now|ongoing)$/.test(s)) return nowMonths;
  const iso = s.match(/^((?:19|20)\d{2})[-/](\d{1,2})$/);
  if (iso) return parseInt(iso[1], 10) * 12 + (Math.min(12, Math.max(1, parseInt(iso[2], 10))) - 1);
  const mmY = s.match(/^(\d{1,2})[-/]((?:19|20)\d{2})$/);
  if (mmY) return parseInt(mmY[2], 10) * 12 + (Math.min(12, Math.max(1, parseInt(mmY[1], 10))) - 1);
  const monY = s.match(/^([a-z]{3,9})\.?\s*,?\s*((?:19|20)\d{2})$/);
  if (monY && MONTH_TO_NUM[monY[1]] !== undefined) {
    return parseInt(monY[2], 10) * 12 + MONTH_TO_NUM[monY[1]];
  }
  const y = s.match(/^((?:19|20)\d{2})$/);
  if (y) return parseInt(y[1], 10) * 12 + 6;
  return null;
}

function classifyDateStyles(text: string): { styles: string[]; consistencyPct: number } {
  const found: Array<{ style: string }> = [];
  const iso = text.match(/\b(?:19|20)\d{2}[-/]\d{1,2}\b/g) || [];
  const num = text.match(/\b\d{1,2}\/(?:19|20)\d{2}\b/g) || [];
  const monYear =
    text.match(
      /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(?:19|20)\d{2}\b/gi
    ) || [];

  for (let i = 0; i < iso.length; i++) found.push({ style: 'YYYY-MM' });
  for (let i = 0; i < num.length; i++) found.push({ style: 'MM/YYYY' });
  for (let i = 0; i < monYear.length; i++) found.push({ style: 'Month YYYY' });

  const bareYears = (text.match(/\b(?:19|20)\d{2}\b/g) || []).length;
  if (found.length < 2) {
    if (bareYears >= 2) return { styles: ['YYYY'], consistencyPct: 85 };
    return { styles: [], consistencyPct: bareYears === 1 ? 55 : 0 };
  }

  const counts: Record<string, number> = {};
  for (const f of found) counts[f.style] = (counts[f.style] || 0) + 1;
  const styles = Object.keys(counts);
  const dominant = Math.max(...Object.values(counts));
  return {
    styles,
    consistencyPct: Math.round((dominant / found.length) * 100),
  };
}

function analyzeTimeline(text: string, resume?: Partial<MuxaroResume>): {
  candidateYears: number;
  isReverseChronological: boolean;
  gapCount: number;
  longestGapMonths: number;
} {
  const now = new Date();
  const nowMonths = now.getFullYear() * 12 + now.getMonth();
  const rawIntervals: Array<{ start: number; end: number }> = [];

  if (resume?.experience?.length) {
    for (const e of resume.experience) {
      if (e.disabled) continue;
      const s = parseYearMonthValue(e.startDate, nowMonths);
      const en = parseYearMonthValue(e.endDate || 'Present', nowMonths);
      if (s !== null && en !== null && en >= s) {
        rawIntervals.push({ start: s, end: en });
      }
    }
  }

  if (rawIntervals.length === 0) {
    const expSectionMatch = text.match(
      /(?:work experience|professional experience|experience)([\s\S]{0,4000}?)(?:\n(?:education|projects|skills|certifications|awards)\b|$)/i
    );
    const scope = expSectionMatch ? expSectionMatch[1] : text;
    const rangeMatches = scope.matchAll(
      /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2}|(?:19|20)\d{2}[-/]\d{1,2}|\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2})\s*(?:[-–—to]+)\s*(present|current|now|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2}|(?:19|20)\d{2}[-/]\d{1,2}|\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2})/gi
    );
    for (const m of rangeMatches) {
      const s = parseYearMonthValue(m[1], nowMonths);
      const en = parseYearMonthValue(m[2], nowMonths);
      if (s !== null && en !== null && en >= s) {
        rawIntervals.push({ start: s, end: en });
      }
    }
  }

  if (!rawIntervals.length) {
    return { candidateYears: 0, isReverseChronological: true, gapCount: 0, longestGapMonths: 0 };
  }

  let isReverseChronological = true;
  for (let i = 1; i < rawIntervals.length; i++) {
    if (rawIntervals[i].end > rawIntervals[i - 1].end + 3) {
      isReverseChronological = false;
      break;
    }
  }

  // Merge overlapping intervals so concurrent roles are not double-counted
  const sorted = [...rawIntervals].sort((a, b) => a.start - b.start);
  const merged: Array<{ start: number; end: number }> = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const cur = sorted[i];
    if (cur.start <= prev.end + 1) {
      prev.end = Math.max(prev.end, cur.end);
    } else {
      merged.push({ ...cur });
    }
  }

  const totalMonths = merged.reduce((sum, iv) => sum + (iv.end - iv.start + 1), 0);
  let gapCount = 0;
  let longestGapMonths = 0;
  for (let i = 1; i < merged.length; i++) {
    const gap = merged[i].start - merged[i - 1].end;
    if (gap > 4) {
      gapCount += 1;
      longestGapMonths = Math.max(longestGapMonths, gap);
    }
  }

  return {
    candidateYears: Math.round((totalMonths / 12) * 10) / 10,
    isReverseChronological,
    gapCount,
    longestGapMonths,
  };
}

export function analyzeAtsResume(input: {
  text: string;
  resume?: Partial<MuxaroResume>;
  jobDescription?: string;
  targetTitle?: string;
  parseHints?: Partial<ResumeParseDiagnostics> & {
    multiColumnGapCount?: number;
    pageCount?: number;
    nonAsciiCount?: number;
  };
}): AtsReport {
  const raw = input.text.trim();
  const lower = raw.toLowerCase();
  const words = raw.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const tokens = new Set(extractTokens(lower));
  const tips: AtsTip[] = [];
  const categories: AtsCategoryResult[] = [];
  const checks: AtsDiagnosticCheck[] = [];

  const hints = input.parseHints || {};
  const colSignals = hints.multiColumnGapCount ?? 0;
  const headerFooterTrap = hints.contactInHeaderFooter ?? false;
  const puaGlyphs = hints.puaGlyphCount ?? (raw.match(/[\uE000-\uF8FF]/g) || []).length;
  const tinyHidden = hints.tinyHiddenSpanCount ?? 0;
  const tableCount = hints.tableCount ?? 0;
  const imageCount = hints.embeddedImageCount ?? 0;
  const pageCount = hints.pageCount ?? 1;
  const nonAscii = hints.nonAsciiCount ?? (raw.replace(/[•–—’‘“”▪▸₹€£]/g, '').match(/[^\x00-\x7F]/g) || []).length;

  // 1. Contact Info (15)
  const emailMatch = raw.match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i);
  const phoneMatch = raw.match(/(?:\+?\d[\d\s().\-]{7,}\d)/);
  const linkMatch = raw.match(/(github\.com\/\S+|linkedin\.com\/\S+|https?:\/\/\S+|portfolio)/i);
  const hasEmail = Boolean(emailMatch);
  const hasPhone = Boolean(phoneMatch);
  const hasLink = Boolean(linkMatch);
  const hasLocation =
    Boolean(input.resume?.profile?.location?.trim()) ||
    /\b[A-Z][a-zA-Z\s]{1,22},\s*(?:[A-Z]{2}|India|UK|USA|Canada|Germany|Singapore|Australia)\b/.test(raw);

  const cContact = (hasEmail ? 6 : 0) + (hasPhone ? 4 : 0) + (hasLink ? 3 : 0) + (hasLocation ? 2 : 0);
  if (!hasEmail) {
    tips.push({ priority: 'high', category: 'Contact', message: 'Add a plain-text email address at the top body (avoid embedding inside images/headers).' });
  }
  if (!hasPhone) {
    tips.push({ priority: 'medium', category: 'Contact', message: 'Include a reachable phone number with country/area code.' });
  }
  if (headerFooterTrap) {
    tips.push({ priority: 'high', category: 'Parsing Trap', message: 'Email or phone was found inside a PDF/DOCX header or footer margin—Workday & Taleo frequently ignore header/footer bands.' });
  }
  categories.push({
    key: 'Contact & Identity',
    score: cContact,
    max: 15,
    status: cContact >= 12 ? 'pass' : cContact >= 8 ? 'warn' : 'fail',
    detail: `${hasEmail ? 'Email' : 'No email'} · ${hasPhone ? 'Phone' : 'No phone'} · ${hasLink ? 'Link' : 'No link'}`,
  });

  // 2. Standard Section Headings (20)
  const hasExp = /(work experience|professional experience|relevant experience|employment|experience)/i.test(raw);
  const hasEdu = /education|academic/i.test(raw);
  const hasSkills = /(skills|technical skills|core competencies|technologies|tech stack)/i.test(raw);
  const hasSummary = /(summary|profile|objective)/i.test(raw);
  const cSections = (hasExp ? 8 : 0) + (hasEdu ? 5 : 0) + (hasSkills ? 5 : 0) + (hasSummary ? 2 : 0);
  if (!hasExp) tips.push({ priority: 'high', category: 'Sections', message: 'Use a standard "Work Experience" or "Experience" heading.' });
  if (!hasSkills) tips.push({ priority: 'high', category: 'Sections', message: 'Add an explicit "Skills" section so Workday/Greenhouse extract your stack cleanly.' });
  if (!hasEdu) tips.push({ priority: 'medium', category: 'Sections', message: 'Include an "Education" section heading.' });
  categories.push({
    key: 'Standard Sections',
    score: cSections,
    max: 20,
    status: cSections >= 18 ? 'pass' : cSections >= 13 ? 'warn' : 'fail',
    detail: [hasExp && 'Experience', hasSkills && 'Skills', hasEdu && 'Education', hasSummary && 'Summary']
      .filter(Boolean)
      .join(', ') || 'Missing headings',
  });

  // 3. Parse-Friendly Formatting (15)
  const textTabs = (raw.match(/\t/g) || []).length + (raw.match(/ {4,}\S+ {4,}\S/g) || []).length;
  const colPenaltySignals = textTabs + colSignals;
  let cFormat = 15;
  if (colPenaltySignals > 6) cFormat -= 7;
  else if (colPenaltySignals > 2) cFormat -= 3;
  if (tableCount > 0) cFormat -= Math.min(5, tableCount * 2);
  if (puaGlyphs > 0) cFormat -= 3;
  if (headerFooterTrap) cFormat -= 3;
  if (nonAscii > 18) cFormat -= 3;
  cFormat = Math.max(0, cFormat);

  if (colPenaltySignals > 2) {
    tips.push({
      priority: 'high',
      category: 'Layout',
      message: 'Multi-column alignment detected. Legacy ATS (Taleo, Workday) scramble side-by-side text streams—use a single-column sheet.',
    });
  }
  if (tableCount > 0) {
    tips.push({ priority: 'high', category: 'Tables', message: `Detected ${tableCount} Word table(s). Replace tables with standard paragraphs and tab stops.` });
  }
  if (puaGlyphs > 0) {
    tips.push({ priority: 'medium', category: 'Icons', message: `Found ${puaGlyphs} Private-Use icon glyph(s) (FontAwesome/Devicon). Replace icons with plain text labels.` });
  }
  categories.push({
    key: 'ATS Parseability',
    score: cFormat,
    max: 15,
    status: cFormat >= 13 ? 'pass' : cFormat >= 9 ? 'warn' : 'fail',
    detail:
      colPenaltySignals > 2
        ? `${colPenaltySignals} multi-column signals`
        : tableCount > 0
          ? `${tableCount} DOCX table(s)`
          : 'Clean single-column text stream',
  });

  // Bullet-by-bullet audit
  const lineBullets = raw
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[\-•\*▪▸]/.test(l) || (l.length >= 38 && l.length <= 240 && /\s/.test(l) && !/@/.test(l) && !/\|/.test(l)))
    .slice(0, 24);
  const bulletAudits = lineBullets.map(auditBullet);

  // Repeated opening verbs check
  const openingVerbCounts: Record<string, number> = {};
  for (const b of bulletAudits) {
    if (b.hasActionVerb && b.openingVerb) {
      openingVerbCounts[b.openingVerb] = (openingVerbCounts[b.openingVerb] || 0) + 1;
    }
  }
  const repeatedOpeningVerbs = Object.entries(openingVerbCounts)
    .filter(([, cnt]) => cnt >= 3)
    .map(([v]) => v);

  // 4. Action Verbs & Writing Quality (15)
  const verbHits = STRONG_ACTION_VERBS.filter((v) => tokens.has(v));
  const weakCount = bulletAudits.reduce((s, b) => s + b.weakPhrases.length, 0);
  const pronounCount = bulletAudits.reduce((s, b) => s + b.firstPersonPronouns.length, 0);
  const clicheMatches = CLICHE_BUZZWORDS.filter((c) => keywordInText(c, lower));

  let cVerbs = Math.min(15, Math.round((verbHits.length / 8) * 15));
  if (weakCount > 0) cVerbs = Math.max(2, cVerbs - weakCount * 2);
  if (repeatedOpeningVerbs.length > 0) cVerbs = Math.max(2, cVerbs - 1);

  if (verbHits.length < 6) {
    tips.push({
      priority: 'medium',
      category: 'Action Verbs',
      message: `Detected ${verbHits.length} strong action verbs. Aim for 8+ distinct ownership verbs (Architected, Reduced, Automated, Shipped).`,
    });
  }
  if (repeatedOpeningVerbs.length > 0) {
    tips.push({
      priority: 'low',
      category: 'Verb Variety',
      message: `Opening verb(s) repeated 3+ times: "${repeatedOpeningVerbs.join('", "')}". Vary verbs across roles.`,
    });
  }
  if (pronounCount > 0) {
    tips.push({
      priority: 'medium',
      category: 'Pronouns',
      message: 'Avoid first-person pronouns ("I", "me", "my", "we") inside resume bullets.',
    });
  }
  if (clicheMatches.length > 0) {
    tips.push({
      priority: 'low',
      category: 'Clichés',
      message: `Replace subjective buzzwords (${clicheMatches.slice(0, 3).join(', ')}) with concrete achievements.`,
    });
  }
  categories.push({
    key: 'Action Verbs & Voice',
    score: cVerbs,
    max: 15,
    status: cVerbs >= 12 ? 'pass' : cVerbs >= 8 ? 'warn' : 'fail',
    detail: `${verbHits.length} verbs · ${weakCount} weak · ${pronounCount} pronouns`,
  });

  // 5. Quantified Impact (15)
  const metricMatches = raw.match(/(\$\s?\d|₹\s?\d|€\s?\d|\d+(?:\.\d+)?\s?%|\b\d+(?:\.\d+)?[kKmMbB]\b|\b\d{2,}\b)/g) || [];
  const quantifiedMetricCount = metricMatches.length;
  const bulletsWithMetrics = bulletAudits.filter((b) => b.hasMetric).length;
  const metricRatio = bulletAudits.length ? bulletsWithMetrics / bulletAudits.length : 0;
  const cMetrics = Math.min(
    15,
    Math.round(Math.min(1, quantifiedMetricCount / 7) * 9 + Math.min(1, metricRatio / 0.65) * 6)
  );
  if (quantifiedMetricCount < 5 || (bulletAudits.length >= 4 && metricRatio < 0.45)) {
    tips.push({
      priority: 'high',
      category: 'Quantified Impact',
      message: `Only ${bulletsWithMetrics}/${bulletAudits.length || 0} bullets quantify impact. Add %, $, ₹, latency, or scale numbers so recruiters see measurable ROI.`,
    });
  }
  categories.push({
    key: 'Quantified Impact',
    score: cMetrics,
    max: 15,
    status: cMetrics >= 12 ? 'pass' : cMetrics >= 8 ? 'warn' : 'fail',
    detail: `${bulletsWithMetrics}/${bulletAudits.length || 0} bullets quantified (${quantifiedMetricCount} total figures)`,
  });

  // 6. Word Count & Page Budget (10)
  let cLength = 10;
  if (wordCount < 180) {
    cLength = 3;
    tips.push({ priority: 'medium', category: 'Length', message: `Only ${wordCount} words detected. Competitive resumes typically run 380–850 words.` });
  } else if (wordCount < 330) {
    cLength = 7;
    tips.push({ priority: 'low', category: 'Length', message: `${wordCount} words is brief—expand bullets with technical depth and results.` });
  } else if (wordCount > 1100) {
    cLength = 6;
    tips.push({ priority: 'low', category: 'Length', message: `${wordCount} words exceeds crisp scanning bounds—tighten older experience to 1–2 pages.` });
  }
  categories.push({
    key: 'Length & Density',
    score: cLength,
    max: 10,
    status: cLength >= 9 ? 'pass' : cLength >= 6 ? 'warn' : 'fail',
    detail: `${wordCount} words${pageCount ? ` across ${pageCount} page(s)` : ''}`,
  });

  // 7. Timeline & Date Consistency (10)
  const dateStats = classifyDateStyles(raw);
  const timeline = analyzeTimeline(raw, input.resume);
  let cDates = dateStats.styles.length === 0 ? 2 : Math.max(2, Math.round((dateStats.consistencyPct / 100) * 10));
  if (!timeline.isReverseChronological) cDates = Math.max(1, cDates - 2);

  if (dateStats.consistencyPct < 80 && dateStats.styles.length > 1) {
    tips.push({
      priority: 'medium',
      category: 'Date Uniformity',
      message: `Mixed date formats (${dateStats.styles.join(', ')}). Use 1-click Date Normalizer to unify as "Mon YYYY".`,
    });
  } else if (dateStats.styles.length === 0) {
    tips.push({
      priority: 'high',
      category: 'Dates',
      message: 'Add clear employment dates (e.g., Mar 2022 – Present) so ATS timelines calculate years accurately.',
    });
  }
  if (!timeline.isReverseChronological) {
    tips.push({
      priority: 'medium',
      category: 'Chronology',
      message: 'Order Work Experience strictly newest-first (reverse chronological) for Workday/iCIMS parsers.',
    });
  }
  categories.push({
    key: 'Timeline & Dates',
    score: cDates,
    max: 10,
    status: cDates >= 8 ? 'pass' : cDates >= 5 ? 'warn' : 'fail',
    detail: dateStats.styles.length
      ? `${dateStats.consistencyPct}% uniform · ${timeline.candidateYears} yrs exp`
      : 'No date spans parsed',
  });

  const structureScore = Math.max(0, Math.min(100, categories.reduce((acc, c) => acc + c.score, 0)));

  // Job Description Matching (when provided)
  let keywordAnalysis: JdKeywordAnalysisItem[] = [];
  let matchedKeywords: string[] = [];
  let missingKeywords: string[] = [];
  let jdMatchScore: number | null = null;
  let hardMatchScore: number | null = null;
  let softMatchScore: number | null = null;
  let semanticSimilarityPct: number | null = null;
  let contextProofPct: number | null = null;
  let discoveredAcronyms: Array<{ phrase: string; acronym: string }> = [];
  let requiredYears: number | null = null;
  let titleMatchScore: number | null = null;

  const readability = computeReadabilityStats(raw);
  const detectedFonts = hints.fontFamilies || [];
  const linkAnnotationCount = hints.linkAnnotationCount ?? 0;

  if (input.jobDescription && input.jobDescription.trim().length > 25) {
    const jdCmp = compareResumeWithJd(raw, input.jobDescription);
    keywordAnalysis = jdCmp.items;
    matchedKeywords = jdCmp.items.filter((i) => i.matched).map((i) => i.term);
    missingKeywords = jdCmp.items.filter((i) => !i.matched).map((i) => i.term);
    hardMatchScore = jdCmp.hardMatchPct;
    softMatchScore = jdCmp.softMatchPct;
    semanticSimilarityPct = jdCmp.semanticSimilarityPct;
    contextProofPct = jdCmp.contextProofPct;
    discoveredAcronyms = jdCmp.discoveredAcronyms;
    requiredYears = jdCmp.requiredYears;

    const skillsOnlyTerms = jdCmp.items.filter((i) => i.inSkillsOnly).map((i) => i.term);
    if (skillsOnlyTerms.length >= 2) {
      tips.push({
        priority: 'medium',
        category: 'Experience Proof',
        message: `${skillsOnlyTerms.slice(0, 4).join(', ')} appear only in Skills. Mention them in Experience bullets to prove hands-on impact (+22% ATS weight).`,
      });
    }

    const titleGuess =
      (input.targetTitle || '').trim() ||
      (input.jobDescription.split('\n')[0] || '').slice(0, 80);
    if (titleGuess.length >= 3) {
      const topLines = raw.split('\n').slice(0, 5).join(' ');
      if (keywordInText(titleGuess, topLines)) titleMatchScore = 100;
      else if (keywordInText(titleGuess, raw)) titleMatchScore = 78;
      else {
        const titleToks = extractTokens(titleGuess).filter((t) => !STOP_WORDS.has(t));
        const hits = titleToks.filter((t) => tokens.has(t)).length;
        titleMatchScore = titleToks.length ? Math.round((hits / titleToks.length) * 58) : 0;
      }
      if (titleMatchScore < 75) {
        tips.push({
          priority: 'high',
          category: 'Title Match',
          message: `Align your headline or summary closer to target role "${titleGuess.trim()}".`,
        });
      }
    }

    if (requiredYears && timeline.candidateYears > 0 && timeline.candidateYears + 0.5 < requiredYears) {
      tips.push({
        priority: 'medium',
        category: 'Experience Years',
        message: `JD requests ${requiredYears}+ years while parsed roles total ${timeline.candidateYears} yrs—include relevant freelance/internship dates if truthful.`,
      });
    }

    if (missingKeywords.length > 0) {
      const topMustHaves = jdCmp.items
        .filter((x) => !x.matched && x.priority === 'must-have')
        .map((x) => x.term)
        .slice(0, 5);
      const list = topMustHaves.length ? topMustHaves : missingKeywords.slice(0, 6);
      tips.push({
        priority: 'high',
        category: 'JD Keyword Gaps',
        message: `Add high-priority missing JD terms where truthful: ${list.join(', ')}.`,
      });
    }

    const tScore = titleMatchScore ?? hardMatchScore;
    jdMatchScore = Math.max(
      0,
      Math.min(
        100,
        Math.round(
          hardMatchScore * 0.44 +
            softMatchScore * 0.12 +
            semanticSimilarityPct * 0.16 +
            tScore * 0.14 +
            structureScore * 0.14
        )
      )
    );
  }

  const overallScore = jdMatchScore !== null ? Math.round(structureScore * 0.34 + jdMatchScore * 0.66) : structureScore;

  // Build Comprehensive 28-Check Audit Matrix (Enhancv / Resume Worded / 1MillionResume)
  const dupConsecutiveMatch = raw.match(/\b([a-z]{2,})\s+\1\b/gi) || [];
  const allCapsLongLines = raw
    .split('\n')
    .filter((l) => l.trim().length > 26 && l === l.toUpperCase() && /[A-Z]{10,}/.test(l)).length;
  const avgBulletWords = bulletAudits.length
    ? Math.round(bulletAudits.reduce((s, b) => s + b.wordCount, 0) / bulletAudits.length)
    : 0;
  const longBullets = bulletAudits.filter((b) => b.wordCount > 38).length;
  const shortBullets = bulletAudits.filter((b) => b.wordCount > 0 && b.wordCount < 6).length;

  checks.push(
    // Parsing & Format (9 checks)
    {
      id: 'text-layer',
      group: 'Parsing & Format',
      label: 'Selectable Text Layer Present',
      status: wordCount >= 40 ? 'pass' : 'fail',
      detail: hints.ocrUsed
        ? `Recovered via local OCR (${hints.ocrConfidence ?? '?'}% confidence)`
        : wordCount >= 40
          ? `${wordCount} words extracted cleanly`
          : 'Very little text extracted (image-only PDF risk)',
      fixHint: wordCount < 40 ? 'Export as vector text PDF rather than rasterized image/Canva PNG.' : undefined,
    },
    {
      id: 'single-column',
      group: 'Parsing & Format',
      label: 'Single-Column Reading Order',
      status: colPenaltySignals <= 2 ? 'pass' : colPenaltySignals <= 6 ? 'warn' : 'fail',
      detail: colPenaltySignals > 2 ? `${colPenaltySignals} side-by-side column/tab splits detected` : 'Linear top-to-bottom column layout',
      fixHint: colPenaltySignals > 2 ? 'Move sidebar content into standard single-column sections.' : undefined,
    },
    {
      id: 'no-tables',
      group: 'Parsing & Format',
      label: 'Zero Word/PDF Layout Tables',
      status: tableCount === 0 ? 'pass' : 'fail',
      detail: tableCount === 0 ? 'No <w:tbl> grid tables detected' : `${tableCount} Word table container(s) detected`,
      fixHint: tableCount > 0 ? 'Convert tables to tab-aligned paragraphs.' : undefined,
    },
    {
      id: 'no-header-trap',
      group: 'Parsing & Format',
      label: 'Contact Not Trapped in Header/Footer Margin',
      status: headerFooterTrap ? 'fail' : 'pass',
      detail: headerFooterTrap ? 'Email/phone inside top/bottom <36pt margin or DOCX header XML' : 'Contact block sits cleanly in main body flow',
      fixHint: headerFooterTrap ? 'Move email & phone out of document header into page body.' : undefined,
    },
    {
      id: 'no-pua-icons',
      group: 'Parsing & Format',
      label: 'Zero Icon-Font Glyph Boxes (PUA)',
      status: puaGlyphs === 0 ? 'pass' : 'warn',
      detail: puaGlyphs === 0 ? 'No Private-Use icon characters found' : `${puaGlyphs} FontAwesome/icon glyphs turn into □ boxes`,
    },
    {
      id: 'no-images',
      group: 'Parsing & Format',
      label: 'No Embedded Photos or Graphics',
      status: imageCount === 0 ? 'pass' : 'warn',
      detail: imageCount === 0 ? 'Zero embedded graphic objects in body' : `${imageCount} embedded drawing/image object(s) detected`,
    },
    {
      id: 'no-hidden-text',
      group: 'Parsing & Format',
      label: 'Zero Microscopic / Keyword-Stuffing Text',
      status: tinyHidden === 0 ? 'pass' : 'fail',
      detail: tinyHidden === 0 ? 'All spans use normal legible point sizes' : `${tinyHidden} spans < 4.5pt flagged as anti-spam risk`,
    },
    {
      id: 'charset-hygiene',
      group: 'Parsing & Format',
      label: 'Clean Character Encoding',
      status: nonAscii <= 8 ? 'pass' : nonAscii <= 18 ? 'warn' : 'fail',
      detail: nonAscii <= 8 ? 'Standard UTF-8/WinAnsi punctuation' : `${nonAscii} non-standard glyphs found`,
    },
    {
      id: 'page-budget',
      group: 'Parsing & Format',
      label: 'Optimal Page Count',
      status: pageCount <= 2 ? 'pass' : 'warn',
      detail: `${pageCount} page(s) parsed`,
      fixHint: pageCount > 2 ? 'Trim to 1–2 pages unless academic CV.' : undefined,
    },

    // Structure & Sections (8 checks)
    {
      id: 'email-check',
      group: 'Structure & Sections',
      label: 'Valid Email Detected',
      status: hasEmail ? 'pass' : 'fail',
      detail: emailMatch ? emailMatch[0] : 'Missing email address',
    },
    {
      id: 'phone-check',
      group: 'Structure & Sections',
      label: 'Reachable Phone Number',
      status: hasPhone ? 'pass' : 'warn',
      detail: phoneMatch ? phoneMatch[0].trim() : 'Missing phone number',
    },
    {
      id: 'profile-url',
      group: 'Structure & Sections',
      label: 'LinkedIn / GitHub / Portfolio URL',
      status: hasLink ? 'pass' : 'warn',
      detail: linkMatch ? linkMatch[0] : 'No profile URL found',
    },
    {
      id: 'location-present',
      group: 'Structure & Sections',
      label: 'City / Country Location Listed',
      status: hasLocation ? 'pass' : 'warn',
      detail: hasLocation ? 'Location parsed for geo-filtering' : 'Add City, State/Country for location filters',
    },
    {
      id: 'heading-exp',
      group: 'Structure & Sections',
      label: 'Standard Work Experience Heading',
      status: hasExp ? 'pass' : 'fail',
      detail: hasExp ? 'Recognized standard Experience header' : 'Rename section to "Work Experience"',
    },
    {
      id: 'heading-skills',
      group: 'Structure & Sections',
      label: 'Explicit Technical / Core Skills Section',
      status: hasSkills ? 'pass' : 'fail',
      detail: hasSkills ? 'Recognized Skills block' : 'Add a dedicated "Skills" heading',
    },
    {
      id: 'heading-edu',
      group: 'Structure & Sections',
      label: 'Standard Education Section',
      status: hasEdu ? 'pass' : 'warn',
      detail: hasEdu ? 'Education block detected' : 'Add an "Education" section',
    },
    {
      id: 'heading-summary',
      group: 'Structure & Sections',
      label: 'Executive Summary / Profile',
      status: hasSummary ? 'pass' : 'warn',
      detail: hasSummary ? 'Summary anchors top-of-page keyword match' : 'Consider adding a crisp 2-line Summary',
    },

    // Content & Impact (7 checks)
    {
      id: 'verb-strength',
      group: 'Content & Impact',
      label: 'Strong Opening Action Verbs',
      status: verbHits.length >= 7 ? 'pass' : verbHits.length >= 4 ? 'warn' : 'fail',
      detail: `${verbHits.length} unique leadership/engineering/impact verbs`,
    },
    {
      id: 'verb-variety',
      group: 'Content & Impact',
      label: 'Action Verb Variety',
      status: repeatedOpeningVerbs.length === 0 ? 'pass' : 'warn',
      detail: repeatedOpeningVerbs.length ? `Repeated >=3x: ${repeatedOpeningVerbs.join(', ')}` : 'No over-repeated bullet starters',
    },
    {
      id: 'quantified-roi',
      group: 'Content & Impact',
      label: 'Quantified XYZ Metrics Ratio',
      status: metricRatio >= 0.55 || quantifiedMetricCount >= 6 ? 'pass' : metricRatio >= 0.3 ? 'warn' : 'fail',
      detail: `${bulletsWithMetrics}/${bulletAudits.length || 0} bullets contain %, $, scale, or time metrics`,
    },
    {
      id: 'weak-phrases',
      group: 'Content & Impact',
      label: 'Zero Weak / Passive Phrases',
      status: weakCount === 0 ? 'pass' : 'fail',
      detail: weakCount === 0 ? 'Zero passive phrasing ("responsible for", "worked on")' : `${weakCount} weak phrase occurrence(s) found`,
    },
    {
      id: 'no-pronouns',
      group: 'Content & Impact',
      label: 'Zero First-Person Pronouns',
      status: pronounCount === 0 ? 'pass' : 'warn',
      detail: pronounCount === 0 ? 'No I/me/my/we pronouns' : `${pronounCount} pronoun(s) detected in bullets`,
    },
    {
      id: 'no-cliches',
      group: 'Content & Impact',
      label: 'Zero Subjective Clichés / Buzzwords',
      status: clicheMatches.length === 0 ? 'pass' : 'warn',
      detail: clicheMatches.length === 0 ? 'Zero fluff clichés found' : `Remove fluff: ${clicheMatches.join(', ')}`,
    },
    {
      id: 'bullet-length',
      group: 'Content & Impact',
      label: 'Scannable Bullet Length (9–32 words)',
      status: longBullets === 0 && shortBullets === 0 ? 'pass' : 'warn',
      detail: bulletAudits.length
        ? `Avg ${avgBulletWords} words/bullet (${longBullets} too long, ${shortBullets} too brief)`
        : 'Add bullet points under roles',
    },

    // Timeline & Hygiene (4 checks)
    {
      id: 'date-uniformity',
      group: 'Timeline & Hygiene',
      label: 'Uniform Date Formatting',
      status: dateStats.consistencyPct >= 85 && dateStats.styles.length > 0 ? 'pass' : dateStats.styles.length ? 'warn' : 'fail',
      detail: dateStats.styles.length ? `${dateStats.consistencyPct}% uniform (${dateStats.styles.join(', ')})` : 'No dates parsed',
    },
    {
      id: 'reverse-chron',
      group: 'Timeline & Hygiene',
      label: 'Reverse-Chronological Order',
      status: timeline.isReverseChronological ? 'pass' : 'warn',
      detail: timeline.isReverseChronological ? 'Most recent role appears first' : 'Roles appear out of reverse-chronological order',
    },
    {
      id: 'gap-check',
      group: 'Timeline & Hygiene',
      label: 'Timeline Continuity (>4 mo gaps)',
      status: timeline.gapCount === 0 ? 'pass' : 'warn',
      detail:
        timeline.gapCount === 0
          ? `${timeline.candidateYears} yrs merged career timeline cleanly bridged`
          : `${timeline.gapCount} gap(s) up to ${timeline.longestGapMonths} months detected`,
    },
    {
      id: 'spelling-caps',
      group: 'Timeline & Hygiene',
      label: 'Zero Repeated Words or ALL-CAPS Blocks',
      status: dupConsecutiveMatch.length === 0 && allCapsLongLines <= 1 ? 'pass' : 'warn',
      detail:
        dupConsecutiveMatch.length === 0 && allCapsLongLines <= 1
          ? 'Clean typography & zero consecutive typos'
          : `${dupConsecutiveMatch.length} duplicate word(s) · ${allCapsLongLines} all-caps lines`,
    },
    {
      id: 'font-safety',
      group: 'Parsing & Format',
      label: 'ATS-Safe Typography & Font Count',
      status: detectedFonts.length > 4 ? 'warn' : 'pass',
      detail: detectedFonts.length
        ? `${detectedFonts.length} font family/families (${detectedFonts.slice(0, 3).join(', ')})`
        : 'Plain text / single-font structural styling',
      fixHint: detectedFonts.length > 4 ? 'Use at most 1–2 standard fonts (Helvetica/Inter/Times/Calibri).' : undefined,
    },
    {
      id: 'readability-voice',
      group: 'Content & Impact',
      label: 'Active Voice & Recruiter Readability',
      status: readability.passiveVoicePct <= 15 ? 'pass' : readability.passiveVoicePct <= 30 ? 'warn' : 'fail',
      detail: `Passive voice ${readability.passiveVoicePct}% · Avg ${readability.avgWordsPerSentence} words/line · Flesch ${readability.fleschEase}`,
      fixHint: readability.passiveVoicePct > 15 ? 'Rewrite "was/were implemented" lines into active ownership verbs.' : undefined,
    }
  );

  // Advanced Fault Detector integration (placeholders, misplaced locations/stacks, orphan projects, link & casing hygiene)
  const faultReport = detectResumeFaults({
    text: raw,
    resume: input.resume,
    targetTitle: input.targetTitle,
    matchedKeywords,
  });

  const placeholderFaults = faultReport.faults.filter(
    (f) => f.kind === 'placeholder-text' || f.kind === 'typo-or-ocr-artifact'
  );
  const placementFaults = faultReport.faults.filter(
    (f) =>
      f.kind === 'location-in-bullets' ||
      f.kind === 'orphan-bullet-project' ||
      f.kind === 'techstack-in-project-bullets'
  );

  checks.push(
    {
      id: 'no-placeholders-ocr',
      group: 'Timeline & Hygiene',
      label: 'Zero Unresolved Placeholders or OCR Artifacts',
      status:
        placeholderFaults.some((f) => f.severity === 'critical')
          ? 'fail'
          : placeholderFaults.length > 0
            ? 'warn'
            : 'pass',
      detail:
        placeholderFaults.length === 0
          ? 'Zero [X%], TBD, or garbled link/location artifacts'
          : `${placeholderFaults.length} artifact(s): ${placeholderFaults[0].title}`,
      fixHint: placeholderFaults[0]?.fixLabel || placeholderFaults[0]?.explanation,
    },
    {
      id: 'section-element-hygiene',
      group: 'Structure & Sections',
      label: 'Clean Role Locations & Project/Bullet Boundaries',
      status:
        placementFaults.some((f) => f.severity === 'critical')
          ? 'fail'
          : placementFaults.length > 0
            ? 'warn'
            : 'pass',
      detail:
        placementFaults.length === 0
          ? 'No locations inside bullets or misclassified project headings'
          : `${placementFaults.length} structural fault(s): ${placementFaults[0].title}`,
      fixHint: placementFaults[0]?.fixLabel || placementFaults[0]?.explanation,
    }
  );

  for (const cf of faultReport.faults.filter((f) => f.severity === 'critical').slice(0, 2)) {
    tips.push({
      priority: 'high',
      category: 'Fault Detector',
      message: `${cf.title} (${cf.location}): ${cf.explanation}`,
    });
  }

  // 6 Enterprise ATS Platform Simulators with actual Simulated Field Extraction
  const kwPct = jdMatchScore !== null ? jdMatchScore : Math.min(100, Math.round(structureScore * 0.95));
  const makeStatus = (s: number): 'Pass' | 'Caution' | 'Risk' => (s >= 78 ? 'Pass' : s >= 58 ? 'Caution' : 'Risk');

  const parsedName = input.resume?.profile?.name || raw.split('\n')[0]?.slice(0, 48) || 'Not parsed';
  const parsedCurrentRole =
    input.resume?.experience?.find((e) => !e.disabled)?.role ||
    input.resume?.profile?.headline ||
    'Not cleanly separated';
  const capturedSample = matchedKeywords.length
    ? `${matchedKeywords.length}/${keywordAnalysis.length} JD skills (${matchedKeywords.slice(0, 4).join(', ')})`
    : `${(input.resume?.skills || []).flatMap((s) => s.items).length || verbHits.length} profile terms`;

  const workdayRisks: string[] = [];
  if (colPenaltySignals > 2) workdayRisks.push('Columns split role/date association');
  if (headerFooterTrap) workdayRisks.push('Header/footer contact skipped');
  if (!timeline.isReverseChronological) workdayRisks.push('Out-of-order dates');
  if (!hasSkills) workdayRisks.push('Missing Skills heading');

  const workdayScore = Math.max(
    15,
    Math.min(
      100,
      Math.round(
        structureScore * 0.55 +
          kwPct * 0.35 +
          dateStats.consistencyPct * 0.1 -
          (colPenaltySignals > 2 ? 12 : 0) -
          (headerFooterTrap ? 10 : 0)
      )
    )
  );
  const greenhouseScore = Math.max(15, Math.min(100, Math.round(kwPct * 0.62 + structureScore * 0.38)));
  const leverScore = Math.max(15, Math.min(100, Math.round((cVerbs / 15) * 25 + (cMetrics / 15) * 25 + kwPct * 0.5)));
  const taleoScore = Math.max(
    10,
    Math.min(
      100,
      Math.round(
        (cFormat / 15) * 35 +
          (cSections / 20) * 25 +
          kwPct * 0.4 -
          (colPenaltySignals > 2 ? 16 : 0) -
          (tableCount > 0 ? 12 : 0)
      )
    )
  );
  const icimsScore = Math.max(
    15,
    Math.min(
      100,
      Math.round((cContact / 15) * 20 + (cDates / 10) * 15 + structureScore * 0.25 + kwPct * 0.4 - (headerFooterTrap ? 12 : 0))
    )
  );
  const successFactorsScore = Math.max(
    15,
    Math.min(100, Math.round((cSections / 20) * 30 + (cFormat / 15) * 20 + kwPct * 0.5 - (tableCount > 0 ? 10 : 0)))
  );

  const platformSimulations: AtsPlatformSim[] = [
    {
      name: 'Workday',
      focus: 'Dates, Contact Body Extraction & Single-Column Structure',
      score: workdayScore,
      status: makeStatus(workdayScore),
      note: workdayRisks.length ? workdayRisks[0] : 'Timeline & sections auto-populate cleanly',
      extractedFields: {
        candidateName: parsedName,
        emailDetected: headerFooterTrap ? 'Skipped (header trap)' : emailMatch?.[0] || 'Missing',
        phoneDetected: headerFooterTrap ? 'Skipped (header trap)' : phoneMatch?.[0]?.trim() || 'Missing',
        currentRole: parsedCurrentRole,
        yearsExperience: `${timeline.candidateYears} yrs`,
        skillsCaptured: capturedSample,
        riskFlags: workdayRisks,
      },
    },
    {
      name: 'Greenhouse',
      focus: 'Hard/Soft Skill Match & Scorecard Evidence',
      score: greenhouseScore,
      status: makeStatus(greenhouseScore),
      note: hardMatchScore !== null ? `${hardMatchScore}% weighted hard-skill match` : 'Clean structured readability',
      extractedFields: {
        candidateName: parsedName,
        emailDetected: emailMatch?.[0] || 'Missing',
        phoneDetected: phoneMatch?.[0]?.trim() || 'Missing',
        currentRole: parsedCurrentRole,
        yearsExperience: `${timeline.candidateYears} yrs`,
        skillsCaptured: capturedSample,
        riskFlags: missingKeywords.length ? [`${missingKeywords.length} missing JD terms`] : [],
      },
    },
    {
      name: 'Lever',
      focus: 'Quantified Impact Metrics, Action Verbs & Links',
      score: leverScore,
      status: makeStatus(leverScore),
      note: `${bulletsWithMetrics}/${bulletAudits.length || 0} quantified bullets · ${verbHits.length} verbs`,
      extractedFields: {
        candidateName: parsedName,
        emailDetected: emailMatch?.[0] || 'Missing',
        phoneDetected: phoneMatch?.[0]?.trim() || 'Missing',
        currentRole: parsedCurrentRole,
        yearsExperience: `${timeline.candidateYears} yrs`,
        skillsCaptured: capturedSample,
        riskFlags: quantifiedMetricCount < 4 ? ['Low quantified metric density'] : [],
      },
    },
    {
      name: 'Oracle Taleo',
      focus: 'Strict Linear Parser & Zero Tables/Columns',
      score: taleoScore,
      status: makeStatus(taleoScore),
      note: colPenaltySignals > 2 || tableCount > 0 ? 'Columns/tables scramble top-down stream' : 'Linear text parses cleanly',
      extractedFields: {
        candidateName: parsedName,
        emailDetected: headerFooterTrap ? 'Dropped by header' : emailMatch?.[0] || 'Missing',
        phoneDetected: headerFooterTrap ? 'Dropped by header' : phoneMatch?.[0]?.trim() || 'Missing',
        currentRole: colPenaltySignals > 4 ? 'Scrambled across columns' : parsedCurrentRole,
        yearsExperience: `${timeline.candidateYears} yrs`,
        skillsCaptured: capturedSample,
        riskFlags: [
          ...(colPenaltySignals > 2 ? ['Multi-column scramble risk'] : []),
          ...(tableCount > 0 ? ['<w:tbl> table risk'] : []),
        ],
      },
    },
    {
      name: 'iCIMS',
      focus: 'Contact Auto-Fill, Chronology & Career Continuity',
      score: icimsScore,
      status: makeStatus(icimsScore),
      note: hasEmail && hasPhone && !headerFooterTrap ? 'Contact & timeline verified' : 'Contact or timeline needs adjustment',
      extractedFields: {
        candidateName: parsedName,
        emailDetected: headerFooterTrap ? 'Skipped (header)' : emailMatch?.[0] || 'Missing',
        phoneDetected: headerFooterTrap ? 'Skipped (header)' : phoneMatch?.[0]?.trim() || 'Missing',
        currentRole: parsedCurrentRole,
        yearsExperience: `${timeline.candidateYears} yrs`,
        skillsCaptured: capturedSample,
        riskFlags: [
          ...(!hasEmail ? ['No email'] : []),
          ...(timeline.gapCount > 0 ? [`${timeline.gapCount} timeline gap(s)`] : []),
        ],
      },
    },
    {
      name: 'SAP SuccessFactors',
      focus: 'Standard Section Taxonomy & Competency Mapping',
      score: successFactorsScore,
      status: makeStatus(successFactorsScore),
      note: hasExp && hasSkills && hasEdu ? 'All core XML competency blocks mapped' : 'Add standard Experience/Skills/Education labels',
      extractedFields: {
        candidateName: parsedName,
        emailDetected: emailMatch?.[0] || 'Missing',
        phoneDetected: phoneMatch?.[0]?.trim() || 'Missing',
        currentRole: parsedCurrentRole,
        yearsExperience: `${timeline.candidateYears} yrs`,
        skillsCaptured: capturedSample,
        riskFlags: !hasSkills ? ['No Skills taxonomy section'] : [],
      },
    },
  ];

  const priorityOrder: Record<AtsTip['priority'], number> = { high: 0, medium: 1, low: 2 };
  tips.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  return {
    overallScore,
    structureScore,
    jdMatchScore,
    hardMatchScore,
    softMatchScore,
    semanticSimilarityPct,
    contextProofPct,
    discoveredAcronyms,
    readability,
    detectedFonts,
    linkAnnotationCount,
    requiredYears,
    candidateYears: timeline.candidateYears,
    gapCount: timeline.gapCount,
    longestGapMonths: timeline.longestGapMonths,
    isReverseChronological: timeline.isReverseChronological,
    wordCount,
    actionVerbCount: verbHits.length,
    repeatedOpeningVerbs,
    quantifiedMetricCount,
    dateConsistencyPct: dateStats.consistencyPct,
    detectedDateStyles: dateStats.styles,
    titleMatchScore,
    categories,
    checks,
    tips,
    keywordAnalysis,
    matchedKeywords,
    missingKeywords,
    platformSimulations,
    bulletAudits,
    faultReport,
  };
}
