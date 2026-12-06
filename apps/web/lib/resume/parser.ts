import {
  DEFAULT_RESUME_SETTINGS,
  normalizeResume,
  type MuxaroResume,
  type ResumeEducationItem,
  type ResumeExperienceItem,
  type ResumeProjectItem,
  type ResumePublicationItem,
  type ResumeSectionKey,
  type ResumeSkillGroup,
} from './types.ts';

export interface ResumeParseDiagnostics {
  pageCount: number;
  multiColumnGapCount: number;
  headerFooterTrapCount: number;
  contactInHeaderFooter: boolean;
  puaGlyphCount: number;
  tinyHiddenSpanCount: number;
  tableCount: number;
  embeddedImageCount: number;
  ocrUsed: boolean;
  ocrConfidence: number | null;
  nonAsciiCount: number;
  fontFamilies?: string[];
  linkAnnotationCount?: number;
}

export interface ParsedResumeArtifact {
  rawText: string;
  linearStreamText: string;
  pageCount: number;
  multiColumnGapCount: number;
  diagnostics: ResumeParseDiagnostics;
  structured: MuxaroResume;
  fileType:
    | 'pdf'
    | 'pdf-ocr'
    | 'linkedin-pdf'
    | 'docx'
    | 'json'
    | 'json-resume'
    | 'reactive-resume'
    | 'yaml'
    | 'markdown'
    | 'text';
}

interface PositionedSpan {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL: boolean;
  page: number;
  pageHeight: number;
  pageWidth: number;
}

const SECTION_HEADING_MAP: Array<{ key: ResumeSectionKey; re: RegExp }> = [
  { key: 'summary', re: /^(?:professional\s+|executive\s+)?(?:summary|profile|objective|about(?:\s+me)?)$/i },
  {
    key: 'experience',
    re: /^(?:work\s+experience|professional\s+experience|relevant\s+experience|experience|employment(?:\s+history)?|career\s+history)$/i,
  },
  { key: 'projects', re: /^(?:selected\s+|key\s+|open[- ]source\s+)?projects?$/i },
  {
    key: 'skills',
    re: /^(?:technical\s+|core\s+|top\s+)?(?:skills|competencies|technologies|tech\s+stack|tools\s*&\s*technologies)$/i,
  },
  { key: 'education', re: /^(?:education|academic(?:\s+background)?|qualifications)$/i },
  { key: 'certifications', re: /^(?:certifications?|licenses?(?:\s*&\s*certifications?)?)$/i },
  { key: 'awards', re: /^(?:awards?|honors?(?:\s*&\s*awards?)?|achievements?)$/i },
  { key: 'publications', re: /^(?:publications?|research(?:\s+papers?)?|papers?)$/i },
];

const _PUA_RE = /[\uE000-\uF8FF]/g;

function buildRowsToText(spans: PositionedSpan[]): { lines: string[]; multiColumnGapCount: number } {
  if (!spans.length) return { lines: [], multiColumnGapCount: 0 };
  const sorted = [...spans].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3.2) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PositionedSpan[][] = [];
  for (const item of sorted) {
    if (!item.text.trim()) continue;
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - item.y) <= Math.max(3.5, item.height * 0.45)) {
      lastRow.push(item);
    } else {
      rows.push([item]);
    }
  }

  const lines: string[] = [];
  let multiColumnGapCount = 0;

  for (const row of rows) {
    row.sort((a, b) => a.x - b.x);
    let line = '';
    for (let i = 0; i < row.length; i++) {
      const cur = row[i];
      if (i > 0) {
        const prev = row[i - 1];
        const gap = cur.x - (prev.x + prev.width);
        if (gap > 56 && cur.x > 240 && prev.x < 225) {
          multiColumnGapCount += 1;
          line += '    ';
        } else if (gap > 1.8 && !line.endsWith(' ') && !cur.text.startsWith(' ')) {
          line += ' ';
        }
      }
      line += cur.text;
    }
    const clean = line.replace(/\s+$/g, '');
    if (clean.trim()) lines.push(clean);
  }

  return { lines, multiColumnGapCount };
}

/**
 * Dual OpenResume reading-order extractor:
 * 1) `linearLines`: raw naive top-to-bottom full-page scan (simulates Taleo/Workday scrambling two-column PDFs).
 * 2) `smartLines`: separates left/right column blocks cleanly when persistent multi-column split is detected.
 */
function analyzePdfSpans(spans: PositionedSpan[]): {
  smartLines: string[];
  linearLines: string[];
  multiColumnGapCount: number;
  headerFooterTrapCount: number;
  contactInHeaderFooter: boolean;
  puaGlyphCount: number;
  tinyHiddenSpanCount: number;
} {
  if (!spans.length) {
    return {
      smartLines: [],
      linearLines: [],
      multiColumnGapCount: 0,
      headerFooterTrapCount: 0,
      contactInHeaderFooter: false,
      puaGlyphCount: 0,
      tinyHiddenSpanCount: 0,
    };
  }

  const byPage = new Map<number, PositionedSpan[]>();
  let headerFooterTrapCount = 0;
  let headerFooterText = '';
  let puaGlyphCount = 0;
  let tinyHiddenSpanCount = 0;

  for (const sp of spans) {
    const arr = byPage.get(sp.page) || [];
    arr.push(sp);
    byPage.set(sp.page, arr);

    const pua = sp.text.match(_PUA_RE);
    if (pua) puaGlyphCount += pua.length;
    if (sp.height > 0 && sp.height < 4.5 && sp.text.trim().length > 2) {
      tinyHiddenSpanCount += 1;
    }
    const pageH = sp.pageHeight || 792;
    if (sp.y >= pageH - 36 || sp.y <= 36) {
      if (sp.text.trim().length > 2 && !/^(?:page\s*\d+|\d+\s*(?:of|\/)\s*\d+)$/i.test(sp.text.trim())) {
        headerFooterTrapCount += 1;
        headerFooterText += ' ' + sp.text;
      }
    }
  }

  const contactInHeaderFooter =
    /[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i.test(headerFooterText) ||
    /(?:\+?\d[\d\s().\-]{7,}\d)/.test(headerFooterText);

  const linearLines: string[] = [];
  const smartLines: string[] = [];
  let multiColumnGapCount = 0;

  for (const [, pageSpans] of [...byPage.entries()].sort((a, b) => a[0] - b[0])) {
    const naive = buildRowsToText(pageSpans);
    linearLines.push(...naive.lines);
    multiColumnGapCount += naive.multiColumnGapCount;

    if (naive.multiColumnGapCount >= 4) {
      // Cluster spans by horizontal midpoint into Left vs Right column cleanly
      const pageW = pageSpans[0]?.pageWidth || 612;
      const splitX = pageW * 0.42;
      const leftSpans = pageSpans.filter((s) => s.x < splitX);
      const rightSpans = pageSpans.filter((s) => s.x >= splitX);
      const lRes = buildRowsToText(leftSpans);
      const rRes = buildRowsToText(rightSpans);
      smartLines.push(...lRes.lines, '', ...rRes.lines);
    } else {
      smartLines.push(...naive.lines);
    }
  }

  return {
    smartLines,
    linearLines,
    multiColumnGapCount,
    headerFooterTrapCount,
    contactInHeaderFooter,
    puaGlyphCount,
    tinyHiddenSpanCount,
  };
}

export function extractStructuredResumeFromText(text: string): MuxaroResume {
  const cleanText = text.replace(/\r/g, '');
  const lines = cleanText
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const emailMatch = cleanText.match(/[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i);
  const phoneMatch = cleanText.match(/(?:\+?\d[\d\s().\-]{7,}\d)/);
  const urlMatch = cleanText.match(/(?:https?:\/\/|www\.)\S+|(?:github\.com|linkedin\.com)\/\S+/i);
  const linkedinMatch = cleanText.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-z0-9\-_%]+/i);
  const githubMatch = cleanText.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-z0-9\-_]+/i);

  const buckets: Record<'header' | ResumeSectionKey, string[]> = {
    header: [],
    summary: [],
    experience: [],
    projects: [],
    skills: [],
    education: [],
    certifications: [],
    awards: [],
    publications: [],
  };

  let activeSection: 'header' | ResumeSectionKey = 'header';
  for (const line of lines) {
    // Skip LinkedIn page footer boilerplate
    if (/^Page \d+ of \d+$/i.test(line)) continue;
    const cleanHeading = line.replace(/[:\-–—_|•]+$/, '').trim();
    const matched = SECTION_HEADING_MAP.find((s) => s.re.test(cleanHeading));
    if (matched && line.split(/\s+/).length <= 5) {
      activeSection = matched.key;
      continue;
    }
    buckets[activeSection].push(line);
  }

  const firstNonMetaLine =
    buckets.header.find(
      (l) => !l.includes('@') && !/(?:\+?\d[\d\s().\-]{7,}\d)/.test(l) && l.length <= 56
    ) || 'Your Name';

  const secondHeadlineLine =
    buckets.header.find(
      (l) =>
        l !== firstNonMetaLine &&
        !l.includes('@') &&
        !/(?:\+?\d[\d\s().\-]{7,}\d)/.test(l) &&
        !/(github\.com|linkedin\.com|https?:\/\/)/i.test(l) &&
        l.length <= 84
    ) || '';

  const locationLine =
    buckets.header
      .join(' | ')
      .match(/\b[A-Z][a-zA-Z\s]{1,24},\s*(?:[A-Z]{2}|India|UK|USA|Canada|Germany|Singapore|Australia)\b/)?.[0] || '';

  // Experience parser supporting single-line, two-line, and location-subline formats
  const experience: ResumeExperienceItem[] = [];
  let currentExp: ResumeExperienceItem | null = null;
  const dateRangeRe =
    /((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2}[-/]\d{1,2}|\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2})\s*(?:[-–—to]+\s*(present|current|now|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2}[-/]\d{1,2}|\d{1,2}\/(?:19|20)\d{2}|(?:19|20)\d{2}))?/i;
  const isRoleLocationLine = (line: string) =>
    !/^[\-•\*▪▸]/.test(line) &&
    line.length <= 85 &&
    (/\((?:remote|hybrid|on-?site)\)/i.test(line) ||
      (/\b[A-Z][a-zA-Z&.\s]{2,35},\s*[A-Z][a-zA-Z.\s]{2,25}\b/.test(line) &&
        !/\b(?:architected|engineered|built|developed|shipped|designed|led|managed|reduced|improved|delivered|automated|scaled|integrated|analyzed)\b/i.test(
          line
        )));

  for (let i = 0; i < buckets.experience.length; i++) {
    const l = buckets.experience[i];
    const isBullet = /^[\-•\*▪▸]/.test(l);
    const hasDate = /((?:19|20)\d{2}|present|current)/i.test(l) && l.length < 130;

    if (!isBullet && (hasDate || l.includes('—') || l.includes('|') || !currentExp)) {
      if (currentExp) experience.push(currentExp);
      const dateMatch = l.match(dateRangeRe);
      const cleanRoleCompany = l.replace(dateMatch?.[0] || '', '').replace(/[\(\)\|]/g, ' ').trim();
      const parts = cleanRoleCompany.split(/\s+[—–-]\s+|\s+at\s+|\s+@\s+/i);
      currentExp = {
        id: `exp-${experience.length + 1}`,
        role: (parts[0] || cleanRoleCompany || 'Role').trim(),
        company: (parts[1] || '').trim(),
        location: '',
        startDate: dateMatch?.[1] || '',
        endDate: dateMatch?.[2] || (dateMatch?.[1] ? 'Present' : ''),
        bullets: [],
      };
      // Handle 2-line header: Line 1 = Role, Line 2 = Company | Dates
      const nextLine = buckets.experience[i + 1];
      if (
        !currentExp.company &&
        !currentExp.startDate &&
        nextLine &&
        !/^[\-•\*▪▸]/.test(nextLine) &&
        /((?:19|20)\d{2}|present|current)/i.test(nextLine)
      ) {
        const nextDate = nextLine.match(dateRangeRe);
        currentExp.company = nextLine.replace(nextDate?.[0] || '', '').replace(/[\(\)\|]/g, ' ').trim();
        currentExp.startDate = nextDate?.[1] || '';
        currentExp.endDate = nextDate?.[2] || (nextDate?.[1] ? 'Present' : '');
        i += 1;
      }
      if (!currentExp.company) currentExp.company = 'Organization';
    } else if (currentExp) {
      if (currentExp.bullets.length === 0 && !currentExp.location && isRoleLocationLine(l)) {
        currentExp.location = l.trim();
      } else {
        currentExp.bullets.push(l.replace(/^[\-•\*▪▸]\s*/, '').trim());
      }
    }
  }
  if (currentExp) experience.push(currentExp);

  // Education grouping
  const education: ResumeEducationItem[] = buckets.education.slice(0, 5).map((l, idx) => {
    const dateM = l.match(/((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})/i);
    const gpaM = l.match(/(?:GPA|CGPA)\s*[:\-]?\s*([0-9.]+\s*(?:\/\s*[0-9.]+)?)/i);
    const clean = l
      .replace(dateM?.[0] || '', '')
      .replace(gpaM?.[0] || '', '')
      .replace(/[()|]/g, ' ')
      .trim();
    const [deg, sch] = clean.split(/\s+[—–-]\s+|\s+@\s+|\s+from\s+/i);
    return {
      id: `edu-${idx + 1}`,
      degree: (deg || clean).trim(),
      school: (sch || 'University').trim(),
      field: '',
      date: dateM?.[0] || '',
      gpa: gpaM ? gpaM[1].trim() : '',
    };
  });

  // Projects grouping (guards against action-verb bullets & extracts tech-stack sublines cleanly)
  const projects: ResumeProjectItem[] = [];
  let currentProj: ResumeProjectItem | null = null;
  const projectActionSentenceRe =
    /^(?:built|shipped|architected|engineered|designed|integrated|launched|created|developed|implemented|reduced|improved|managed|led|automated|analyzed|scaled|deployed|optimized|configured)\s+[a-z0-9]/i;
  const projectUrlRe =
    /(?:github\.com\/\S+|https?:\/\/\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:vercel\.app|netlify\.app|github\.io|com|io|dev|in|app|org)(?:\/\S*)?)/i;

  for (const l of buckets.projects) {
    const isBullet = /^[\-•\*▪▸]/.test(l);
    const looksLikeTechStackLine =
      !isBullet &&
      currentProj &&
      currentProj.bullets.length === 0 &&
      !currentProj.techStack &&
      l.split(',').length >= 3 &&
      l.length <= 130 &&
      !/[.!?]$/.test(l) &&
      !projectActionSentenceRe.test(l);

    if (looksLikeTechStackLine && currentProj) {
      currentProj.techStack = l.replace(/^(?:tech\s*stack|stack|tools)\s*[:\-]\s*/i, '').trim();
      continue;
    }

    const looksLikeHeaderSeparator = l.includes('—') || l.includes(' | ') || projectUrlRe.test(l);
    const startsAsBulletSentence = projectActionSentenceRe.test(l) && !l.includes(' | ') && !l.includes('—');
    const isNewProject =
      !isBullet &&
      !startsAsBulletSentence &&
      (!currentProj || looksLikeHeaderSeparator || (/\b(?:19|20)\d{2}\b/.test(l) && l.length < 95));

    if (isNewProject) {
      if (currentProj) projects.push(currentProj);
      const uMatch = l.match(projectUrlRe);
      const dMatch = l.match(/\b(?:19|20)\d{2}\b/);
      currentProj = {
        id: `proj-${projects.length + 1}`,
        name:
          l
            .replace(uMatch?.[0] || '', '')
            .replace(dMatch?.[0] || '', '')
            .replace(/[()|—–-]+\s*$/g, '')
            .replace(/\s*\|\s*$/, '')
            .trim() || 'Project',
        date: dMatch?.[0] || '',
        url: uMatch?.[0] || '',
        bullets: [],
      };
    } else if (currentProj) {
      const cleanedBullet = l.replace(/^[\-•\*▪▸]\s*/, '').trim();
      if (cleanedBullet) currentProj.bullets.push(cleanedBullet);
    }
  }
  if (currentProj) projects.push(currentProj);

  // Skills grouping
  const skills: ResumeSkillGroup[] = [];
  for (let i = 0; i < buckets.skills.length; i++) {
    const line = buckets.skills[i].replace(/^[\-•\*▪▸]\s*/, '').trim();
    const colonIdx = line.indexOf(':');
    if (colonIdx > 0 && colonIdx < 36) {
      const group = line.slice(0, colonIdx).replace(/\*+/g, '').trim();
      const items = line
        .slice(colonIdx + 1)
        .split(/[,|•;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (items.length) skills.push({ id: `sk-${skills.length + 1}`, group, items });
    } else {
      const items = line
        .split(/[,|•;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (items.length) skills.push({ id: `sk-${skills.length + 1}`, group: 'Skills', items });
    }
  }

  const publications: ResumePublicationItem[] = buckets.publications.map((p, i) => ({
    id: `pub-${i + 1}`,
    title: p.replace(/^[\-•\*▪▸]\s*/, ''),
    venue: '',
    date: p.match(/\b(?:19|20)\d{2}\b/)?.[0] || '',
    url: p.match(/https?:\/\/\S+/)?.[0] || '',
  }));

  return normalizeResume({
    profile: {
      name: firstNonMetaLine,
      headline: secondHeadlineLine,
      email: emailMatch?.[0] || '',
      phone: phoneMatch?.[0]?.trim() || '',
      location: locationLine,
      url: urlMatch?.[0] || '',
      linkedin: linkedinMatch?.[0] || '',
      github: githubMatch?.[0] || '',
      summary: buckets.summary.join(' '),
    },
    experience,
    education,
    projects,
    skills,
    certifications: buckets.certifications.map((c) => c.replace(/^[\-•\*▪▸]\s*/, '')),
    awards: buckets.awards.map((a) => a.replace(/^[\-•\*▪▸]\s*/, '')),
    publications,
    settings: {
      ...DEFAULT_RESUME_SETTINGS,
      hiddenSections: [
        ...(buckets.awards.length ? [] : (['awards'] as ResumeSectionKey[])),
        ...(buckets.publications.length ? [] : (['publications'] as ResumeSectionKey[])),
      ],
    },
  });
}

/**
 * Supports:
 * 1) Native MuxaroResume JSON
 * 2) JSON Resume open schema (basics, work, education, skills, projects, awards, publications, certificates)
 * 3) Reactive Resume JSON (basics + sections.*)
 */
export function normalizeJsonImport(obj: Record<string, unknown>): {
  resume: MuxaroResume;
  detectedKind: 'json' | 'json-resume' | 'reactive-resume';
} {
  if (obj.profile && Array.isArray(obj.experience)) {
    return {
      resume: normalizeResume(obj as Partial<MuxaroResume>),
      detectedKind: 'json',
    };
  }

  // Reactive Resume v4 JSON schema
  if (obj.basics && obj.sections && typeof obj.sections === 'object') {
    const basics = obj.basics as Record<string, unknown>;
    const sec = obj.sections as Record<string, { items?: Array<Record<string, unknown>> }>;
    const summaryObj = (sec.summary || {}) as Record<string, unknown>;
    const expItems = sec.experience?.items || [];
    const eduItems = sec.education?.items || [];
    const skillItems = sec.skills?.items || [];
    const projItems = sec.projects?.items || [];
    const certItems = sec.certifications?.items || [];
    const awardItems = sec.awards?.items || [];

    return {
      detectedKind: 'reactive-resume',
      resume: normalizeResume({
        profile: {
          name: String(basics.name || ''),
          headline: String(basics.headline || ''),
          email: String(basics.email || ''),
          phone: String(basics.phone || ''),
          location: String(basics.location || ''),
          url: String((basics.url as Record<string, unknown>)?.href || basics.url || ''),
          summary: String(summaryObj.content || '').replace(/<[^>]+>/g, ' ').trim(),
        },
        experience: expItems.map((e, i) => ({
          id: String(e.id || `exp-${i + 1}`),
          company: String(e.company || ''),
          role: String(e.position || ''),
          location: String(e.location || ''),
          startDate: String(e.date || '').split(/[-–—]/)[0]?.trim() || '',
          endDate: String(e.date || '').split(/[-–—]/)[1]?.trim() || 'Present',
          bullets: String(e.summary || '')
            .replace(/<li[^>]*>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .split('\n')
            .map((b) => b.trim())
            .filter(Boolean),
        })),
        education: eduItems.map((ed, i) => ({
          id: String(ed.id || `edu-${i + 1}`),
          school: String(ed.institution || ''),
          degree: String(ed.studyType || ''),
          field: String(ed.area || ''),
          date: String(ed.date || ''),
          gpa: String(ed.score || ''),
        })),
        projects: projItems.map((p, i) => ({
          id: String(p.id || `proj-${i + 1}`),
          name: String(p.name || ''),
          date: String(p.date || ''),
          url: String((p.url as Record<string, unknown>)?.href || p.url || ''),
          bullets: [String(p.description || '').replace(/<[^>]+>/g, '').trim()].filter(Boolean),
        })),
        skills: skillItems.length
          ? [
              {
                id: 'sk-1',
                group: 'Skills',
                items: skillItems.flatMap((s) =>
                  [String(s.name || ''), ...(Array.isArray(s.keywords) ? s.keywords.map(String) : [])].filter(Boolean)
                ),
              },
            ]
          : [],
        certifications: certItems.map((c) => String(c.name || '')).filter(Boolean),
        awards: awardItems.map((a) => String(a.title || '')).filter(Boolean),
      }),
    };
  }

  // JSON Resume standard (jsonresume.org)
  const basics = (obj.basics || {}) as Record<string, unknown>;
  const loc = (basics.location || {}) as Record<string, unknown>;
  const work = Array.isArray(obj.work) ? (obj.work as Array<Record<string, unknown>>) : [];
  const edu = Array.isArray(obj.education) ? (obj.education as Array<Record<string, unknown>>) : [];
  const sk = Array.isArray(obj.skills) ? (obj.skills as Array<Record<string, unknown>>) : [];
  const projects = Array.isArray(obj.projects) ? (obj.projects as Array<Record<string, unknown>>) : [];
  const awards = Array.isArray(obj.awards) ? (obj.awards as Array<Record<string, unknown>>) : [];
  const pubs = Array.isArray(obj.publications) ? (obj.publications as Array<Record<string, unknown>>) : [];
  const certs = Array.isArray(obj.certificates) ? (obj.certificates as Array<Record<string, unknown>>) : [];

  return {
    detectedKind: 'json-resume',
    resume: normalizeResume({
      profile: {
        name: String(basics.name || ''),
        headline: String(basics.label || ''),
        email: String(basics.email || ''),
        phone: String(basics.phone || ''),
        location: [loc.city, loc.region, loc.countryCode].filter(Boolean).join(', '),
        url: String(basics.url || ''),
        summary: String(basics.summary || ''),
      },
      experience: work.map((w, i) => ({
        id: `exp-${i + 1}`,
        company: String(w.name || w.company || ''),
        role: String(w.position || ''),
        location: String(w.location || ''),
        startDate: String(w.startDate || ''),
        endDate: String(w.endDate || 'Present'),
        bullets: Array.isArray(w.highlights)
          ? w.highlights.map(String)
          : w.summary
            ? [String(w.summary)]
            : [],
      })),
      education: edu.map((e, i) => ({
        id: `edu-${i + 1}`,
        school: String(e.institution || ''),
        degree: String(e.studyType || ''),
        field: String(e.area || ''),
        date: String(e.endDate || e.startDate || ''),
        gpa: String(e.score || ''),
      })),
      projects: projects.map((p, i) => ({
        id: `proj-${i + 1}`,
        name: String(p.name || ''),
        date: String(p.endDate || p.startDate || ''),
        url: String(p.url || ''),
        bullets: Array.isArray(p.highlights)
          ? p.highlights.map(String)
          : p.description
            ? [String(p.description)]
            : [],
      })),
      skills: sk.map((s, i) => ({
        id: `sk-${i + 1}`,
        group: String(s.name || 'Skills'),
        items: Array.isArray(s.keywords) ? s.keywords.map(String) : [],
      })),
      certifications: certs.map((c) => `${c.name || ''}${c.issuer ? ` — ${c.issuer}` : ''}`).filter(Boolean),
      awards: awards.map((a) => `${a.title || ''}${a.awarder ? ` — ${a.awarder}` : ''}`).filter(Boolean),
      publications: pubs.map((pb, i) => ({
        id: `pub-${i + 1}`,
        title: String(pb.name || ''),
        venue: String(pb.publisher || ''),
        date: String(pb.releaseDate || ''),
        url: String(pb.url || ''),
      })),
    }),
  };
}

/**
 * Lightweight RenderCV / YAMLResume `.yaml` importer (zero runtime dependency).
 */
export function parseRenderCvYaml(yaml: string): MuxaroResume {
  const unquote = (s: string) => s.trim().replace(/^["']|["']$/g, '').replace(/\\"/g, '"');
  const lines = yaml.split(/\r?\n/);

  const field = (key: string) => {
    const m = yaml.match(new RegExp(`^\\s*${key}:\\s*(.+)$`, 'm'));
    return m ? unquote(m[1]) : '';
  };

  const experience: ResumeExperienceItem[] = [];
  const skills: ResumeSkillGroup[] = [];
  const education: ResumeEducationItem[] = [];
  const certifications: string[] = [];

  let activeSection = '';
  let curExp: ResumeExperienceItem | null = null;
  let inHighlights = false;

  for (const rawLine of lines) {
    const t = rawLine.trim();
    if (!t || t.startsWith('#')) continue;
    if (/^experience:$/i.test(t)) {
      activeSection = 'experience';
      continue;
    }
    if (/^skills:$/i.test(t)) {
      if (curExp) { experience.push(curExp); curExp = null; }
      activeSection = 'skills';
      continue;
    }
    if (/^education:$/i.test(t)) {
      if (curExp) { experience.push(curExp); curExp = null; }
      activeSection = 'education';
      continue;
    }
    if (/^certifications:$/i.test(t)) {
      if (curExp) { experience.push(curExp); curExp = null; }
      activeSection = 'certifications';
      continue;
    }

    if (activeSection === 'experience') {
      if (/^-\s*company:/i.test(t)) {
        if (curExp) experience.push(curExp);
        curExp = {
          id: `exp-${experience.length + 1}`,
          company: unquote(t.replace(/^-\s*company:/i, '')),
          role: '',
          location: '',
          startDate: '',
          endDate: 'Present',
          bullets: [],
        };
        inHighlights = false;
      } else if (curExp) {
        if (/^position:/i.test(t)) curExp.role = unquote(t.replace(/^position:/i, ''));
        else if (/^location:/i.test(t)) curExp.location = unquote(t.replace(/^location:/i, ''));
        else if (/^start_date:/i.test(t)) curExp.startDate = unquote(t.replace(/^start_date:/i, ''));
        else if (/^end_date:/i.test(t)) curExp.endDate = unquote(t.replace(/^end_date:/i, ''));
        else if (/^highlights:/i.test(t)) inHighlights = true;
        else if (inHighlights && t.startsWith('- ')) curExp.bullets.push(unquote(t.slice(2)));
      }
    } else if (activeSection === 'skills') {
      if (/^-\s*label:/i.test(t)) {
        skills.push({ id: `sk-${skills.length + 1}`, group: unquote(t.replace(/^-\s*label:/i, '')), items: [] });
      } else if (/^details:/i.test(t) && skills.length) {
        const last = skills[skills.length - 1];
        last.items = unquote(t.replace(/^details:/i, ''))
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean);
      }
    } else if (activeSection === 'education') {
      if (/^-\s*institution:/i.test(t)) {
        education.push({
          id: `edu-${education.length + 1}`,
          school: unquote(t.replace(/^-\s*institution:/i, '')),
          degree: '',
          field: '',
          date: '',
          gpa: '',
        });
      } else if (education.length) {
        const last = education[education.length - 1];
        if (/^degree:/i.test(t)) last.degree = unquote(t.replace(/^degree:/i, ''));
        else if (/^date:/i.test(t)) last.date = unquote(t.replace(/^date:/i, ''));
        else if (/^gpa:/i.test(t)) last.gpa = unquote(t.replace(/^gpa:/i, ''));
      }
    } else if (activeSection === 'certifications' && t.startsWith('- ')) {
      certifications.push(unquote(t.slice(2)));
    }
  }
  if (curExp) experience.push(curExp);

  return normalizeResume({
    profile: {
      name: field('name'),
      headline: field('headline'),
      email: field('email'),
      phone: field('phone'),
      location: field('location'),
      url: field('website'),
      summary: field('summary'),
    },
    experience,
    skills,
    education,
    certifications,
  });
}

export async function parseResumeFileClient(file: File): Promise<ParsedResumeArtifact> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'pdf' || file.type === 'application/pdf') {
    const { loadPdfJsDocument } = await import('@/lib/pdf/pdf-browser');
    const doc = await loadPdfJsDocument(file);
    const spans: PositionedSpan[] = [];
    const fontFamilySet = new Set<string>();
    let linkAnnotationCount = 0;

    for (let pageNo = 1; pageNo <= doc.numPages; pageNo++) {
      const page = await doc.getPage(pageNo);
      const vp = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      if (content.styles && typeof content.styles === 'object') {
        for (const st of Object.values(content.styles as Record<string, { fontFamily?: string }>)) {
          if (st?.fontFamily) fontFamilySet.add(st.fontFamily);
        }
      }
      try {
        const annots = await page.getAnnotations();
        linkAnnotationCount += annots.filter((a: { subtype?: string; url?: string }) => a?.subtype === 'Link' || Boolean(a?.url)).length;
      } catch {
        // some PDFs omit annotation dictionary
      }
      for (const rawItem of content.items) {
        if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
        const t = rawItem.transform || [1, 0, 0, 1, 0, 0];
        spans.push({
          text: rawItem.str,
          x: Number(t[4]) || 0,
          y: Number(t[5]) || 0,
          width: Number(rawItem.width) || 0,
          height: Number(rawItem.height) || Math.abs(Number(t[3])) || 10,
          hasEOL: Boolean(rawItem.hasEOL),
          page: pageNo,
          pageHeight: vp.height,
          pageWidth: vp.width,
        });
      }
    }

    const analysis = analyzePdfSpans(spans);
    let rawText = analysis.smartLines.join('\n').trim();
    const linearStreamText = analysis.linearLines.join('\n').trim();
    let ocrUsed = false;
    let ocrConfidence: number | null = null;

    // Image / Scanned / Canva PDF fallback via browser-local Tesseract.js OCR
    if (rawText.replace(/\s+/g, '').length < 45) {
      try {
        const { runPdfOcr } = await import('@/lib/pdf/ocr-engine');
        const ocrRes = await runPdfOcr(file, {
          mode: 'ocr',
          maxPages: Math.min(3, doc.numPages),
          outputFormat: 'txt',
        });
        if (ocrRes.fullText.trim().length > rawText.length) {
          rawText = ocrRes.fullText.trim();
          ocrUsed = true;
          const confs = ocrRes.pages.map((p) => p.confidence).filter((c) => c > 0);
          ocrConfidence = confs.length
            ? Math.round(confs.reduce((a, b) => a + b, 0) / confs.length)
            : null;
        }
      } catch {
        // Keep rawText cleanly if OCR assets/worker fail in offline environment
      }
    }

    const isLinkedIn = /\bTop Skills\b/i.test(rawText) && /\bContact\b/i.test(rawText) && /Page \d+ of \d+/i.test(rawText);
    const nonAsciiCount = (rawText.replace(/[•–—’‘“”▪▸₹€£]/g, '').match(/[^\x00-\x7F]/g) || []).length;

    return {
      rawText,
      linearStreamText: linearStreamText || rawText,
      pageCount: doc.numPages,
      multiColumnGapCount: analysis.multiColumnGapCount,
      diagnostics: {
        pageCount: doc.numPages,
        multiColumnGapCount: analysis.multiColumnGapCount,
        headerFooterTrapCount: analysis.headerFooterTrapCount,
        contactInHeaderFooter: analysis.contactInHeaderFooter,
        puaGlyphCount: analysis.puaGlyphCount,
        tinyHiddenSpanCount: analysis.tinyHiddenSpanCount,
        tableCount: 0,
        embeddedImageCount: 0,
        ocrUsed,
        ocrConfidence,
        nonAsciiCount,
        fontFamilies: Array.from(fontFamilySet),
        linkAnnotationCount,
      },
      structured: extractStructuredResumeFromText(rawText),
      fileType: ocrUsed ? 'pdf-ocr' : isLinkedIn ? 'linkedin-pdf' : 'pdf',
    };
  }

  if (ext === 'docx') {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const xml = await zip.file('word/document.xml')?.async('string');
    if (!xml) {
      throw new Error('Could not find word/document.xml inside DOCX file.');
    }

    const headerFiles = Object.keys(zip.files).filter((n) => /^word\/(?:header|footer)\d*\.xml$/i.test(n));
    let headerFooterXmlText = '';
    for (const hf of headerFiles) {
      const hXml = await zip.file(hf)?.async('string');
      if (hXml) headerFooterXmlText += ' ' + hXml.replace(/<[^>]+>/g, ' ');
    }

    const contactInHeaderFooter =
      /[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}/i.test(headerFooterXmlText) ||
      /(?:\+?\d[\d\s().\-]{7,}\d)/.test(headerFooterXmlText);

    const tableCount = (xml.match(/<w:tbl\b/g) || []).length;
    const embeddedImageCount = (xml.match(/<(?:w:drawing|w:pict|v:imagedata)\b/g) || []).length;

    const text = xml
      .replace(/<\/w:p>/g, '\n')
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    const puaGlyphCount = (text.match(_PUA_RE) || []).length;
    const nonAsciiCount = (text.replace(/[•–—’‘“”▪▸₹€£]/g, '').match(/[^\x00-\x7F]/g) || []).length;

    return {
      rawText: text,
      linearStreamText: text,
      pageCount: 1,
      multiColumnGapCount: tableCount * 2,
      diagnostics: {
        pageCount: 1,
        multiColumnGapCount: tableCount * 2,
        headerFooterTrapCount: contactInHeaderFooter ? 1 : 0,
        contactInHeaderFooter,
        puaGlyphCount,
        tinyHiddenSpanCount: 0,
        tableCount,
        embeddedImageCount,
        ocrUsed: false,
        ocrConfidence: null,
        nonAsciiCount,
      },
      structured: extractStructuredResumeFromText(text),
      fileType: 'docx',
    };
  }

  const rawText = await file.text();
  if (ext === 'json') {
    try {
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const { resume, detectedKind } = normalizeJsonImport(parsed);
      const { resumeToPlainText } = await import('./ats-engine.ts');
      const plain = resumeToPlainText(resume);
      return {
        rawText: plain,
        linearStreamText: plain,
        pageCount: 1,
        multiColumnGapCount: 0,
        diagnostics: {
          pageCount: 1,
          multiColumnGapCount: 0,
          headerFooterTrapCount: 0,
          contactInHeaderFooter: false,
          puaGlyphCount: 0,
          tinyHiddenSpanCount: 0,
          tableCount: 0,
          embeddedImageCount: 0,
          ocrUsed: false,
          ocrConfidence: null,
          nonAsciiCount: 0,
        },
        structured: resume,
        fileType: detectedKind,
      };
    } catch {
      // fall through as plain text
    }
  }

  if (ext === 'yaml' || ext === 'yml') {
    const structured = parseRenderCvYaml(rawText);
    const { resumeToPlainText } = await import('./ats-engine.ts');
    const plain = resumeToPlainText(structured);
    return {
      rawText: plain,
      linearStreamText: plain,
      pageCount: 1,
      multiColumnGapCount: 0,
      diagnostics: {
        pageCount: 1,
        multiColumnGapCount: 0,
        headerFooterTrapCount: 0,
        contactInHeaderFooter: false,
        puaGlyphCount: 0,
        tinyHiddenSpanCount: 0,
        tableCount: 0,
        embeddedImageCount: 0,
        ocrUsed: false,
        ocrConfidence: null,
        nonAsciiCount: 0,
      },
      structured,
      fileType: 'yaml',
    };
  }

  return {
    rawText,
    linearStreamText: rawText,
    pageCount: 1,
    multiColumnGapCount: 0,
    diagnostics: {
      pageCount: 1,
      multiColumnGapCount: 0,
      headerFooterTrapCount: 0,
      contactInHeaderFooter: false,
      puaGlyphCount: (rawText.match(_PUA_RE) || []).length,
      tinyHiddenSpanCount: 0,
      tableCount: 0,
      embeddedImageCount: 0,
      ocrUsed: false,
      ocrConfidence: null,
      nonAsciiCount: (rawText.replace(/[•–—’‘“”▪▸₹€£]/g, '').match(/[^\x00-\x7F]/g) || []).length,
    },
    structured: extractStructuredResumeFromText(rawText),
    fileType: ext === 'md' ? 'markdown' : 'text',
  };
}
