import {
  generateTailoredSummary,
  isLocationOrMetadataLine,
  normalizeAllResumeDates,
  normalizeProseAcronyms,
  rewriteBulletWithXyzCoach,
  stripUnresolvedPlaceholders,
} from './tailor.ts';
import { CLICHE_BUZZWORDS, WEAK_BULLET_PHRASES, keywordInText } from './taxonomy.ts';
import type { MuxaroResume } from './types.ts';

export type ResumeFaultSeverity = 'critical' | 'warning' | 'polish';

export type ResumeFaultKind =
  | 'placeholder-text'
  | 'location-in-bullets'
  | 'orphan-bullet-project'
  | 'techstack-in-project-bullets'
  | 'robotic-summary'
  | 'acronym-casing'
  | 'link-hygiene'
  | 'typo-or-ocr-artifact'
  | 'weak-bullet-voice'
  | 'date-consistency'
  | 'contact-hygiene'
  | 'skill-bloat';

export interface ResumeFault {
  id: string;
  kind: ResumeFaultKind;
  severity: ResumeFaultSeverity;
  location: string;
  title: string;
  evidence: string;
  explanation: string;
  fixLabel?: string;
  autoFixable: boolean;
  /** Target metadata for surgical auto-repair */
  target?: {
    section: 'summary' | 'experience' | 'projects' | 'links' | 'skills' | 'dates' | 'profile';
    itemId?: string;
    bulletIndex?: number;
    projectIndex?: number;
  };
}

export interface ResumeFaultReport {
  faults: ResumeFault[];
  criticalCount: number;
  warningCount: number;
  polishCount: number;
  autoFixableCount: number;
  healthGrade: 'A' | 'B' | 'C' | 'D';
}

const PLACEHOLDER_RE =
  /(\[(?:x%|x|xx|\d+%?|insert[^\]]*|metric[^\]]*|tbd|todo|company|role|name)\]|\b(?:lorem ipsum|tbd|placeholder)\b)/i;
const ACRONYM_CASING_RE =
  /(?:^|[\s,(])(a\/b testing|sql|api|apis|ci\/cd|aws|gcp|llm|rag|ocr|tts|sdk|rbac|fp&a|seo)(?=$|[\s,.)])/ ;
const TYPO_REME_RE = /\((?:reme|remte|hybrd)\)/i;
const DUP_WORD_RE = /\b([a-z]{2,})\s+\1\b/i;
const VERB_START_RE =
  /^(?:architected|automated|built|shipped|designed|engineered|integrated|launched|created|developed|implemented|reduced|improved|managed|led|scaled|deployed|optimized|analyzed|delivered)\b/i;
const ROBOTIC_SUMMARY_RE =
  /(?:brings hands-on experience across|proven track record:|focused on measurable delivery, clean architecture)/i;

function looksLikeGibberishLabel(label: string): boolean {
  const s = label.trim().toLowerCase();
  if (!s) return true;
  if (s.length <= 1) return true;
  if (/(.)\1\1/.test(s)) return true; // e.g. 'oooe', 'aaa'
  if (/^(?:test|asdf|qwer|link|url|temp|foo|bar|xyz)$/i.test(s)) return true;
  return false;
}

export function detectResumeFaults(input: {
  text: string;
  resume?: Partial<MuxaroResume>;
  targetTitle?: string;
  matchedKeywords?: string[];
}): ResumeFaultReport {
  const faults: ResumeFault[] = [];
  const res = input.resume;
  const plain = (input.text || '').trim();

  if (res) {
    const p = res.profile;
    // 1. Contact & Profile Hygiene
    if (p) {
      if (!p.email?.trim() || !/^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/i.test(p.email.trim())) {
        faults.push({
          id: 'contact-email',
          kind: 'contact-hygiene',
          severity: 'critical',
          location: 'Header / Email',
          title: p.email?.trim() ? 'Malformed Email Address' : 'Missing Email Address',
          evidence: p.email || 'Empty email field',
          explanation: 'ATS parsers reject profiles or fail contact sync without a valid email address.',
          autoFixable: false,
        });
      }

      if (p.phone?.trim() && p.phone.replace(/\D/g, '').length < 7) {
        faults.push({
          id: 'contact-phone',
          kind: 'contact-hygiene',
          severity: 'warning',
          location: 'Header / Phone',
          title: 'Incomplete Phone Number',
          evidence: p.phone,
          explanation: 'Fewer than 7 digits detected — phone auto-dial/SMS parser may reject this field.',
          autoFixable: false,
        });
      }

      // Summary Checks
      const sum = (p.summary || '').trim();
      if (sum) {
        const ph = sum.match(PLACEHOLDER_RE);
        if (ph || TYPO_REME_RE.test(sum)) {
          faults.push({
            id: 'sum-placeholder',
            kind: 'placeholder-text',
            severity: 'critical',
            location: 'Summary',
            title: 'Unresolved Placeholder or Corrupted Text in Summary',
            evidence: sum.slice(0, 120),
            explanation: `Contains unresolved template/OCR text (${ph?.[0] || 'corrupted token'}). Recruiters treat bracketed metrics or garbled locations as an immediate rejection.`,
            fixLabel: 'Re-synthesize Clean Summary',
            autoFixable: true,
            target: { section: 'summary' },
          });
        } else if (ROBOTIC_SUMMARY_RE.test(sum)) {
          faults.push({
            id: 'sum-robotic',
            kind: 'robotic-summary',
            severity: 'warning',
            location: 'Summary',
            title: 'Robotic / Template AI Phrasing in Summary',
            evidence: sum.slice(0, 120),
            explanation: 'Phrases like "Brings hands-on experience across" or "Proven track record:" read as automated template fill.',
            fixLabel: 'Humanize Summary',
            autoFixable: true,
            target: { section: 'summary' },
          });
        }
        if (ACRONYM_CASING_RE.test(sum)) {
          faults.push({
            id: 'sum-casing',
            kind: 'acronym-casing',
            severity: 'polish',
            location: 'Summary',
            title: 'Lowercase Technical Acronyms in Summary',
            evidence: sum.match(ACRONYM_CASING_RE)?.[0]?.trim() || sum.slice(0, 60),
            explanation: 'Terms like SQL, API, A/B Testing, AWS, and CI/CD should use standard capitalization.',
            fixLabel: 'Fix Casing',
            autoFixable: true,
            target: { section: 'summary' },
          });
        }
      }

      // Links Hygiene (duplicates, domain typos like verceLapp, gibberish labels like 'oooe')
      const seenUrls = new Set<string>();
      if (p.url?.trim()) seenUrls.add(p.url.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, ''));
      for (const lnk of p.links || []) {
        const normUrl = (lnk.url || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
        const badDomain = /vercelapp$/i.test(normUrl) || (normUrl && !normUrl.includes('.'));
        const isDup = Boolean(normUrl && seenUrls.has(normUrl));
        const badLabel = looksLikeGibberishLabel(lnk.label || '');
        if (normUrl) seenUrls.add(normUrl);

        if (isDup || badLabel || badDomain) {
          faults.push({
            id: `link-${lnk.id}`,
            kind: 'link-hygiene',
            severity: isDup ? 'warning' : 'polish',
            location: `Profile Links (${lnk.label || 'unnamed'})`,
            title: isDup
              ? 'Duplicate Profile URL'
              : badDomain
                ? 'Malformed Profile URL'
                : 'Unclear / Test Link Label',
            evidence: `${lnk.label || '(empty)'} → ${lnk.url || '(empty)'}`,
            explanation: isDup
              ? 'The same URL appears multiple times in header/bio links.'
              : badDomain
                ? 'Domain appears malformed (e.g., missing dot before app/com).'
                : `Label "${lnk.label}" looks like test/placeholder text instead of "Portfolio", "GitHub", or "Website".`,
            fixLabel: 'Clean Link',
            autoFixable: true,
            target: { section: 'links', itemId: lnk.id },
          });
        }
      }
    }

    // 2. Work Experience Faults
    (res.experience || []).forEach((exp, expIdx) => {
      if (exp.disabled) return;
      const roleLabel = exp.role || `Role #${expIdx + 1}`;
      exp.bullets.forEach((b, bIdx) => {
        if ((exp.disabledBulletIndexes || []).includes(bIdx)) return;
        const clean = b.trim();
        if (!clean) return;

        const locCorrupted = stripUnresolvedPlaceholders(clean)
          .replace(/^delivered\s+/i, '')
          .replace(/\s+using\s+[a-z0-9/+#&.\-\s]{2,40}\.?$/i, '')
          .replace(/\.+$/, '')
          .trim();
        if (isLocationOrMetadataLine(clean) || isLocationOrMetadataLine(locCorrupted)) {
          faults.push({
            id: `exp-loc-${exp.id}-${bIdx}`,
            kind: 'location-in-bullets',
            severity: 'critical',
            location: `${roleLabel} • Bullet ${bIdx + 1}`,
            title: 'Location Metadata Misplaced Inside Achievement Bullet',
            evidence: clean,
            explanation: 'A city/country/remote tag was parsed or rewritten as a work bullet instead of sitting in the role Location field.',
            fixLabel: 'Move to Role Location',
            autoFixable: true,
            target: { section: 'experience', itemId: exp.id, bulletIndex: bIdx },
          });
          return;
        }

        const ph = clean.match(PLACEHOLDER_RE);
        if (ph || TYPO_REME_RE.test(clean)) {
          faults.push({
            id: `exp-ph-${exp.id}-${bIdx}`,
            kind: 'placeholder-text',
            severity: 'critical',
            location: `${roleLabel} • Bullet ${bIdx + 1}`,
            title: 'Unresolved Placeholder or OCR Artifact in Bullet',
            evidence: clean,
            explanation: `Contains ${ph?.[0] || 'corrupted text'} — strip template brackets and replace with verified numbers or clean impact.`,
            fixLabel: 'Clean Placeholder',
            autoFixable: true,
            target: { section: 'experience', itemId: exp.id, bulletIndex: bIdx },
          });
        }

        if (DUP_WORD_RE.test(clean)) {
          faults.push({
            id: `exp-dup-${exp.id}-${bIdx}`,
            kind: 'typo-or-ocr-artifact',
            severity: 'warning',
            location: `${roleLabel} • Bullet ${bIdx + 1}`,
            title: 'Repeated Consecutive Word',
            evidence: clean.match(DUP_WORD_RE)?.[0] || clean,
            explanation: 'Consecutive duplicate word detected.',
            fixLabel: 'Fix Typo',
            autoFixable: true,
            target: { section: 'experience', itemId: exp.id, bulletIndex: bIdx },
          });
        }

        if (ACRONYM_CASING_RE.test(clean) || /^[a-z]/.test(clean)) {
          faults.push({
            id: `exp-case-${exp.id}-${bIdx}`,
            kind: 'acronym-casing',
            severity: 'polish',
            location: `${roleLabel} • Bullet ${bIdx + 1}`,
            title: 'Lowercase Start or Uncapitalized Technical Acronym',
            evidence: clean.slice(0, 90),
            explanation: 'Bullets should open with a capitalized verb and properly capitalize SQL/API/AWS/A/B Testing.',
            fixLabel: 'Normalize Casing',
            autoFixable: true,
            target: { section: 'experience', itemId: exp.id, bulletIndex: bIdx },
          });
        }

        const lower = clean.toLowerCase();
        const weakHit = WEAK_BULLET_PHRASES.find((w) => keywordInText(w, lower));
        const clicheHit = CLICHE_BUZZWORDS.find((c) => keywordInText(c, lower));
        if (weakHit || clicheHit || /\b(?:I|me|my|we|our)\b/.test(clean)) {
          faults.push({
            id: `exp-weak-${exp.id}-${bIdx}`,
            kind: 'weak-bullet-voice',
            severity: 'warning',
            location: `${roleLabel} • Bullet ${bIdx + 1}`,
            title: weakHit
              ? `Passive Opening ("${weakHit}")`
              : clicheHit
                ? `Subjective Buzzword ("${clicheHit}")`
                : 'First-Person Pronoun in Bullet',
            evidence: clean,
            explanation: 'Recruiters & Lever/Greenhouse scorecards prioritize direct active verbs without first-person pronouns or fluff.',
            fixLabel: 'Rewrite Active Voice',
            autoFixable: true,
            target: { section: 'experience', itemId: exp.id, bulletIndex: bIdx },
          });
        }
      });
    });

    // 3. Projects Faults (Orphan Bullets, Tech-Stack Lines inside Bullets, Malformed URLs)
    (res.projects || []).forEach((proj, pIdx) => {
      if (proj.disabled) return;
      const nameClean = (proj.name || '').trim();
      const nonEmptyBullets = proj.bullets.filter((b) => b.trim());

      if (/vercelapp\b/i.test(nameClean) || /vercelapp\b/i.test(proj.url || '')) {
        faults.push({
          id: `proj-url-${proj.id}`,
          kind: 'typo-or-ocr-artifact',
          severity: 'warning',
          location: `Projects • #${pIdx + 1}`,
          title: 'OCR Domain Typo ("verceLapp" / missing dot)',
          evidence: `${proj.name}${proj.url ? ` (${proj.url})` : ''}`,
          explanation: 'PDF extraction occasionally drops or misreads the dot in `.vercel.app`.',
          fixLabel: 'Fix Domain Typo',
          autoFixable: true,
          target: { section: 'projects', itemId: proj.id, projectIndex: pIdx },
        });
      }

      if (
        pIdx > 0 &&
        nonEmptyBullets.length === 0 &&
        !proj.url?.trim() &&
        nameClean.split(/\s+/).length >= 6 &&
        VERB_START_RE.test(nameClean)
      ) {
        faults.push({
          id: `proj-orphan-${proj.id}`,
          kind: 'orphan-bullet-project',
          severity: 'critical',
          location: `Projects • #${pIdx + 1}`,
          title: 'Action Bullet Misclassified as Separate Project Title',
          evidence: nameClean,
          explanation: `"${nameClean.slice(0, 60)}..." starts with an action verb and has 0 bullets—it belongs under the previous project.`,
          fixLabel: 'Merge Into Previous Project',
          autoFixable: true,
          target: { section: 'projects', itemId: proj.id, projectIndex: pIdx },
        });
      }

      if (
        nonEmptyBullets.length > 0 &&
        !proj.techStack?.trim() &&
        nonEmptyBullets[0].split(',').length >= 3 &&
        !/[.!?]$/.test(nonEmptyBullets[0]) &&
        !VERB_START_RE.test(nonEmptyBullets[0])
      ) {
        faults.push({
          id: `proj-stack-${proj.id}`,
          kind: 'techstack-in-project-bullets',
          severity: 'polish',
          location: `Projects • ${nameClean.slice(0, 32)}`,
          title: 'Tech Stack List Parsed as Project Bullet',
          evidence: nonEmptyBullets[0],
          explanation: 'Move comma-separated tech keywords into the project Tech Stack metadata field so bullets stay outcome-focused.',
          fixLabel: 'Move to Tech Stack Field',
          autoFixable: true,
          target: { section: 'projects', itemId: proj.id, projectIndex: pIdx, bulletIndex: 0 },
        });
      }
    });

    // 4. Skill Bloat Check
    const totalSkills = (res.skills || []).reduce((s, g) => s + g.items.length, 0);
    if (totalSkills > 40) {
      faults.push({
        id: 'skills-bloat',
        kind: 'skill-bloat',
        severity: 'polish',
        location: 'Technical Skills',
        title: `${totalSkills} Skills Listed (Keyword Dilution Risk)`,
        evidence: `${totalSkills} items across ${res.skills?.length || 0} groups`,
        explanation: 'Listing 40+ unprioritized tools weakens relevance scores. Keep top 22–32 role-relevant technologies.',
        autoFixable: false,
      });
    }
  } else if (plain) {
    // Plain-text fallback detection for ATS Checker raw uploads/pastes
    const lines = plain.split('\n');
    lines.forEach((line, idx) => {
      const clean = line.trim();
      if (!clean) return;
      const ph = clean.match(PLACEHOLDER_RE);
      if (ph || TYPO_REME_RE.test(clean)) {
        faults.push({
          id: `raw-ph-${idx}`,
          kind: 'placeholder-text',
          severity: 'critical',
          location: `Line ${idx + 1}`,
          title: 'Unresolved Placeholder or OCR Artifact',
          evidence: clean.slice(0, 110),
          explanation: `Detected ${ph?.[0] || 'corrupted token'} in exported/pasted text.`,
          autoFixable: false,
        });
      }
      if (/vercelapp\b/i.test(clean)) {
        faults.push({
          id: `raw-url-${idx}`,
          kind: 'typo-or-ocr-artifact',
          severity: 'warning',
          location: `Line ${idx + 1}`,
          title: 'Malformed `.vercel.app` Link Text',
          evidence: clean.slice(0, 110),
          explanation: 'Detected `verceLapp` / `vercelapp` typo caused by PDF font/glyph extraction.',
          autoFixable: false,
        });
      }
      if (/^[\-•\*▪▸]\s*/.test(clean) && isLocationOrMetadataLine(clean.replace(/^[\-•\*▪▸]\s*(?:delivered\s+)?/i, ''))) {
        faults.push({
          id: `raw-loc-${idx}`,
          kind: 'location-in-bullets',
          severity: 'critical',
          location: `Line ${idx + 1}`,
          title: 'Location String Inside Bullet Point',
          evidence: clean,
          explanation: 'Remove city/remote metadata from bullet list or move it to role header.',
          autoFixable: false,
        });
      }
    });
  }

  const criticalCount = faults.filter((f) => f.severity === 'critical').length;
  const warningCount = faults.filter((f) => f.severity === 'warning').length;
  const polishCount = faults.filter((f) => f.severity === 'polish').length;
  const autoFixableCount = faults.filter((f) => f.autoFixable).length;
  const penalty = criticalCount * 16 + warningCount * 7 + polishCount * 2;
  const healthGrade: ResumeFaultReport['healthGrade'] =
    penalty === 0 ? 'A' : penalty <= 14 ? 'B' : penalty <= 32 ? 'C' : 'D';

  return {
    faults,
    criticalCount,
    warningCount,
    polishCount,
    autoFixableCount,
    healthGrade,
  };
}

export function applyResumeFaultFix(
  resume: MuxaroResume,
  fault: ResumeFault,
  ctx?: { targetTitle?: string; matchedKeywords?: string[] }
): MuxaroResume {
  const next: MuxaroResume = {
    ...resume,
    profile: {
      ...resume.profile,
      links: [...(resume.profile.links || [])],
    },
    experience: resume.experience.map((e) => ({ ...e, bullets: [...e.bullets] })),
    projects: resume.projects.map((p) => ({ ...p, bullets: [...p.bullets] })),
    skills: resume.skills.map((s) => ({ ...s, items: [...s.items] })),
    education: resume.education.map((ed) => ({ ...ed })),
  };

  const t = fault.target;
  if (!t) return next;

  if (t.section === 'summary') {
    if (fault.kind === 'acronym-casing') {
      next.profile.summary = normalizeProseAcronyms(stripUnresolvedPlaceholders(next.profile.summary));
    } else {
      next.profile.summary = generateTailoredSummary(
        next,
        ctx?.targetTitle || next.profile.headline,
        ctx?.matchedKeywords || []
      );
    }
    return next;
  }

  if (t.section === 'links' && t.itemId) {
    const lnk = next.profile.links?.find((l) => l.id === t.itemId);
    if (!lnk) return next;
    const normMain = (next.profile.url || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const normUrl = (lnk.url || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    const earlierSame = (next.profile.links || []).some(
      (other) =>
        other.id !== lnk.id &&
        (other.url || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '') === normUrl
    );
    if (!normUrl || normUrl === normMain || earlierSame || looksLikeGibberishLabel(lnk.label || '')) {
      if (isDupOrEmpty(normUrl, normMain, earlierSame)) {
        next.profile.links = (next.profile.links || []).filter((l) => l.id !== t.itemId);
        return next;
      }
      if (looksLikeGibberishLabel(lnk.label || '')) {
        lnk.label = normUrl.includes('github') ? 'GitHub' : normUrl.includes('linkedin') ? 'LinkedIn' : 'Portfolio';
      }
    }
    lnk.url = (lnk.url || '').replace(/vercelapp\b/gi, 'vercel.app').trim();
    return next;
  }

  if (t.section === 'experience' && t.itemId && typeof t.bulletIndex === 'number') {
    const exp = next.experience.find((e) => e.id === t.itemId);
    if (!exp || t.bulletIndex >= exp.bullets.length) return next;
    const bullet = exp.bullets[t.bulletIndex] || '';

    if (fault.kind === 'location-in-bullets') {
      const cleanLoc = normalizeProseAcronyms(
        stripUnresolvedPlaceholders(bullet)
          .replace(/^delivered\s+/i, '')
          .replace(/\s+using\s+[a-z0-9/+#&.\-\s]{2,40}\.?$/i, '')
          .replace(/\(reme\)/gi, '(Remote)')
          .replace(/\.+$/, '')
          .trim()
      );
      if (!exp.location?.trim()) exp.location = cleanLoc;
      exp.bullets.splice(t.bulletIndex, 1);
      return next;
    }

    if (fault.kind === 'placeholder-text') {
      const cleaned = normalizeProseAcronyms(
        stripUnresolvedPlaceholders(bullet).replace(/\(reme\)/gi, '(Remote)')
      );
      if (isLocationOrMetadataLine(cleaned.replace(/^delivered\s+/i, ''))) {
        if (!exp.location?.trim()) exp.location = cleaned.replace(/^delivered\s+/i, '');
        exp.bullets.splice(t.bulletIndex, 1);
      } else {
        exp.bullets[t.bulletIndex] = rewriteBulletWithXyzCoach(cleaned);
      }
      return next;
    }

    if (fault.kind === 'typo-or-ocr-artifact') {
      exp.bullets[t.bulletIndex] = bullet
        .replace(/\b([a-z]{2,})\s+\1\b/gi, '$1')
        .replace(/\(reme\)/gi, '(Remote)');
      return next;
    }

    if (fault.kind === 'acronym-casing') {
      exp.bullets[t.bulletIndex] = normalizeProseAcronyms(bullet);
      return next;
    }

    if (fault.kind === 'weak-bullet-voice') {
      exp.bullets[t.bulletIndex] = rewriteBulletWithXyzCoach(bullet);
      return next;
    }
  }

  if (t.section === 'projects' && t.itemId) {
    const idx = next.projects.findIndex((p) => p.id === t.itemId);
    if (idx < 0) return next;
    const proj = next.projects[idx];

    if (fault.kind === 'typo-or-ocr-artifact') {
      proj.name = proj.name.replace(/verceLapp|vercelapp/gi, 'vercel.app');
      if (proj.url) proj.url = proj.url.replace(/verceLapp|vercelapp/gi, 'vercel.app');
      return next;
    }

    if (fault.kind === 'orphan-bullet-project' && idx > 0) {
      const prev = next.projects[idx - 1];
      prev.bullets.push(normalizeProseAcronyms(proj.name.trim()));
      next.projects.splice(idx, 1);
      return next;
    }

    if (fault.kind === 'techstack-in-project-bullets' && proj.bullets.length > 0) {
      const first = proj.bullets.shift() || '';
      proj.techStack = proj.techStack ? `${proj.techStack}, ${first}` : first;
      return next;
    }
  }

  if (t.section === 'dates') {
    return normalizeAllResumeDates(next, next.settings.dateFormat || 'Mon YYYY');
  }

  return next;
}

function isDupOrEmpty(normUrl: string, normMain: string, earlierSame: boolean): boolean {
  return !normUrl || normUrl === normMain || earlierSame;
}

/**
 * Runs a bounded multi-pass auto-repair over all safe, deterministic faults without inventing metrics.
 */
export function autoRepairSafeResumeFaults(
  resume: MuxaroResume,
  ctx?: { targetTitle?: string; matchedKeywords?: string[] }
): { resume: MuxaroResume; fixesApplied: number } {
  let current = resume;
  let fixesApplied = 0;

  // Run backward on array-index-sensitive faults via loop re-scan (max 25 passes)
  for (let pass = 0; pass < 25; pass++) {
    const report = detectResumeFaults({
      text: '',
      resume: current,
      targetTitle: ctx?.targetTitle,
      matchedKeywords: ctx?.matchedKeywords,
    });
    const fixable = report.faults.find((f) => f.autoFixable);
    if (!fixable) break;
    const updated = applyResumeFaultFix(current, fixable, ctx);
    if (JSON.stringify(updated) === JSON.stringify(current)) break;
    current = updated;
    fixesApplied += 1;
  }

  return { resume: current, fixesApplied };
}
