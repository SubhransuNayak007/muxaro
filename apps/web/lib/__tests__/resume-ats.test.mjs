import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  analyzeAtsResume,
  auditBullet,
  keywordInText,
  resumeToPlainText,
} from '../resume/ats-engine.ts';
import {
  extractStructuredResumeFromText,
  normalizeJsonImport,
  parseRenderCvYaml,
} from '../resume/parser.ts';
import {
  exportResumeDocx,
  exportResumeJson,
  exportResumeJsonResume,
  exportResumeLatex,
  exportResumeMarkdown,
  exportResumePdfWithMeta,
  exportResumeYaml,
} from '../resume/exporters.ts';
import {
  estimateResumePageBudget,
  generateCoverLetterAndOutreach,
  generateTailoredSummary,
  normalizeAllResumeDates,
  normalizeDateToken,
  rewriteBulletWithXyzCoach,
} from '../resume/tailor.ts';
import {
  autoRepairSafeResumeFaults,
  detectResumeFaults,
} from '../resume/fault-detector.ts';
import {
  appendUtmParams,
  buildOneLinkFromResume,
  buildVCardString,
  decodeOneLinkPayload,
  encodeOneLinkPayload,
  exportOneLinkHtml,
  extractSpotifyEmbedPath,
  extractYouTubeId,
  generateQrDataUrl,
  renderBusinessCardSvg,
} from '../resume/onelink.ts';
import {
  SAMPLE_JOB_DESCRIPTIONS,
  SAMPLE_RESUME_FINANCE,
  SAMPLE_RESUME_SWE,
  normalizeResume,
} from '../resume/types.ts';

test('keywordInText enforces strict token boundaries for tech & domain terms', () => {
  assert.equal(keywordInText('java', 'Senior JavaScript and TypeScript developer'), false);
  assert.equal(keywordInText('java', 'Java 21 microservices engineer'), true);
  assert.equal(keywordInText('c++', 'Built low-latency C++ and Rust engines'), true);
  assert.equal(keywordInText('node.js', 'REST APIs with Node.js and PostgreSQL'), true);
  assert.equal(keywordInText('ci/cd', 'Owned CI/CD via GitHub Actions'), true);
  assert.equal(keywordInText('fp&a', 'Managed enterprise FP&A and budgeting'), true);
});

test('canonical skill aliases resolve Postgres/K8s/Finance synonyms accurately', () => {
  const resumeText = `Aarav Mehta
aarav@example.com | +91 98000 00000
WORK EXPERIENCE
Senior Engineer — CloudCo (Mar 2020 - Present)
- Scaled Postgres queries and K8s deployments on Amazon Web Services with continuous integration.
SKILLS
Stack: Postgres, K8s, TS, JS`;

  const jd = `Looking for a Senior Engineer with 4+ years experience in PostgreSQL, Kubernetes, AWS, TypeScript, JavaScript, CI/CD, and Terraform.`;

  const report = analyzeAtsResume({ text: resumeText, jobDescription: jd, targetTitle: 'Senior Engineer' });
  assert.ok(report.matchedKeywords.includes('postgresql'), 'Postgres should resolve to postgresql');
  assert.ok(report.matchedKeywords.includes('kubernetes'), 'K8s should resolve to kubernetes');
  assert.ok(report.matchedKeywords.includes('aws'), 'Amazon Web Services should resolve to aws');
  assert.ok(report.matchedKeywords.includes('typescript'), 'TS should resolve to typescript');
  assert.ok(report.missingKeywords.includes('terraform'), 'Terraform should be marked missing');
  assert.ok(report.semanticSimilarityPct !== null && report.semanticSimilarityPct > 15);
  assert.equal(report.requiredYears, 4);
});

test('analyzeAtsResume outputs 28 diagnostics, 6 ATS simulators with fields, and timeline interval merging', () => {
  const resumeWithOverlap = normalizeResume({
    ...SAMPLE_RESUME_SWE,
    experience: [
      ...SAMPLE_RESUME_SWE.experience,
      {
        id: 'exp-overlap',
        company: 'Side Venture',
        role: 'Advisor',
        location: 'Remote',
        startDate: 'Jan 2023',
        endDate: 'Dec 2023',
        bullets: ['Advised early architecture decisions cutting cloud waste by 22%.'],
      },
    ],
  });

  const baseReport = analyzeAtsResume({
    text: resumeToPlainText(SAMPLE_RESUME_SWE),
    resume: SAMPLE_RESUME_SWE,
    jobDescription: SAMPLE_JOB_DESCRIPTIONS[0].jd,
    targetTitle: SAMPLE_JOB_DESCRIPTIONS[0].title,
  });

  const overlapReport = analyzeAtsResume({
    text: resumeToPlainText(resumeWithOverlap),
    resume: resumeWithOverlap,
    jobDescription: SAMPLE_JOB_DESCRIPTIONS[0].jd,
    targetTitle: SAMPLE_JOB_DESCRIPTIONS[0].title,
  });

  assert.equal(baseReport.checks.length, 32, `Expected exactly 32 technical checks, got ${baseReport.checks.length}`);
  assert.ok(baseReport.faultReport && typeof baseReport.faultReport.healthGrade === 'string');
  assert.ok(baseReport.readability.fleschEase >= 0 && baseReport.readability.fleschEase <= 100);
  assert.ok(baseReport.contextProofPct !== null && baseReport.contextProofPct > 0);
  assert.equal(baseReport.platformSimulations.length, 6);
  for (const sim of baseReport.platformSimulations) {
    assert.ok(sim.extractedFields.candidateName.includes('Aarav'));
    assert.equal(sim.extractedFields.emailDetected, 'aarav.mehta@example.com');
  }

  // Concurrent advisory gig inside active SWE tenure must NOT falsely add +1 full year
  assert.equal(overlapReport.candidateYears, baseReport.candidateYears);

  // Header trap & table penalties should degrade Workday & Taleo cleanly
  const trapReport = analyzeAtsResume({
    text: resumeToPlainText(SAMPLE_RESUME_SWE),
    parseHints: { multiColumnGapCount: 10, tableCount: 2, contactInHeaderFooter: true, puaGlyphCount: 4 },
  });
  const taleoClean = baseReport.platformSimulations.find((p) => p.name === 'Oracle Taleo')?.score ?? 0;
  const taleoTrap = trapReport.platformSimulations.find((p) => p.name === 'Oracle Taleo')?.score ?? 0;
  assert.ok(taleoTrap < taleoClean - 15);
  assert.equal(
    trapReport.platformSimulations.find((p) => p.name === 'Workday')?.extractedFields.emailDetected,
    'Skipped (header trap)'
  );
});

test('bullet coach, date normalizer, outreach generator, and Finance sample work deterministically', () => {
  const weak = auditBullet('I was responsible for managing backend tasks and team player collaboration');
  assert.equal(weak.hasActionVerb, false);
  assert.ok(weak.weakPhrases.includes('responsible for'));
  assert.ok(weak.firstPersonPronouns.includes('i'));
  assert.ok(weak.cliches.includes('team player'));
  assert.ok(weak.score < 50);

  const improved = rewriteBulletWithXyzCoach('Responsible for building API pipelines using a/b testing', 'sql');
  assert.ok(!improved.toLowerCase().includes('responsible for'));
  assert.ok(improved.includes('SQL'), 'Suggested skill should use crisp uppercase casing');
  assert.ok(improved.includes('A/B Testing'), 'Acronyms in prose should normalize cleanly');
  assert.ok(!improved.includes('[X%]'), 'Default rewrite must never inject unresolved [X%] bracket placeholders');

  const locationUntouched = rewriteBulletWithXyzCoach('Bhubaneswar & Berhampur, Odisha, India (Reme)', 'a/b testing');
  assert.ok(!/^Delivered\b/i.test(locationUntouched), 'Location metadata must not be rewritten as Delivered ...');
  assert.ok(locationUntouched.includes('(Remote)'), 'Common OCR typo (Reme) should clean to (Remote)');

  assert.equal(normalizeDateToken('2022-03', 'Mon YYYY'), 'Mar 2022');
  assert.equal(normalizeDateToken('03/2022', 'YYYY-MM'), '2022-03');
  assert.equal(normalizeDateToken('March 2022', 'MM/YYYY'), '03/2022');
  const unified = normalizeAllResumeDates(SAMPLE_RESUME_SWE, 'YYYY-MM');
  assert.equal(unified.experience[0].startDate, '2022-03');

  const outreach = generateCoverLetterAndOutreach(SAMPLE_RESUME_FINANCE, {
    targetTitle: 'Senior Financial Analyst',
    companyName: 'Apex Capital',
    matchedKeywords: ['fp&a', 'financial modeling'],
  });
  assert.ok(outreach.coverLetter.includes('Rohan Deshmukh'));
  assert.ok(outreach.coverLetter.includes('Apex Capital'));
  assert.ok(outreach.linkedinNote.length <= 280);

  const budget = estimateResumePageBudget(SAMPLE_RESUME_SWE);
  assert.ok(budget.fillPctOfOnePage > 30 && budget.estimatedPages >= 1);
});

test('multi-format importers (RenderCV YAML, JSON Resume, Reactive Resume) & PDF/DOCX/LaTeX exporters produce valid artifacts', async () => {
  // YAML roundtrip
  const yaml = exportResumeYaml(SAMPLE_RESUME_SWE);
  assert.ok(yaml.includes('cv:'));
  const fromYaml = parseRenderCvYaml(yaml);
  assert.equal(fromYaml.profile.name, 'Aarav Mehta');
  assert.ok(fromYaml.experience.length >= 2);

  // JSON Resume roundtrip
  const jrStr = exportResumeJsonResume(SAMPLE_RESUME_SWE);
  const jrParsed = normalizeJsonImport(JSON.parse(jrStr));
  assert.equal(jrParsed.detectedKind, 'json-resume');
  assert.equal(jrParsed.resume.profile.name, 'Aarav Mehta');
  assert.ok(jrParsed.resume.awards?.length);

  // Reactive Resume JSON import
  const reactive = normalizeJsonImport({
    basics: { name: 'Elena Rostova', headline: 'Staff SRE', email: 'elena@example.com' },
    sections: {
      summary: { content: '<p>Reliability engineer across Kubernetes.</p>' },
      experience: { items: [{ company: 'CloudScale', position: 'Staff SRE', date: '2021 - Present', summary: '<li>Cut MTTR by 40%</li>' }] },
      skills: { items: [{ name: 'Kubernetes', keywords: ['Terraform', 'Go'] }] },
    },
  });
  assert.equal(reactive.detectedKind, 'reactive-resume');
  assert.equal(reactive.resume.experience[0].company, 'CloudScale');
  assert.ok(reactive.resume.skills[0].items.includes('Terraform'));

  // Markdown, LaTeX, Raw Text & Muxaro JSON
  assert.ok(exportResumeMarkdown(SAMPLE_RESUME_SWE).includes('## Work Experience'));
  const latex = exportResumeLatex(SAMPLE_RESUME_SWE);
  assert.ok(latex.includes('\\documentclass') && latex.includes('\\section{Work Experience}'));
  assert.equal(JSON.parse(exportResumeJson(SAMPLE_RESUME_SWE)).profile.name, 'Aarav Mehta');
  assert.equal(extractStructuredResumeFromText(resumeToPlainText(SAMPLE_RESUME_SWE)).profile.name, 'Aarav Mehta');

  // Vector PDF export
  const pdfOut = await exportResumePdfWithMeta(SAMPLE_RESUME_SWE);
  assert.ok(pdfOut.bytes.length > 1500);
  assert.ok(pdfOut.pageCount >= 1);
  assert.equal(new TextDecoder().decode(pdfOut.bytes.slice(0, 5)), '%PDF-');

  // Styled DOCX export
  const docxBytes = await exportResumeDocx(SAMPLE_RESUME_SWE);
  const zip = await JSZip.loadAsync(docxBytes);
  const docXml = await zip.file('word/document.xml')?.async('string');
  assert.ok(docXml && docXml.includes('Aarav Mehta') && docXml.includes('<w:pBdr>') && docXml.includes('<w:tabs>'));
});

test('non-hardcoded dynamic acronym discovery, context evidence, custom exports & One-Link/Linktree generator work end-to-end', async () => {
  // Dynamic non-hardcoded acronym pairing (healthcare/industrial phrase absent from static dictionaries)
  const jdDynamic = `Looking for a Specialist experienced with Electronic Health Records (EHR), Good Manufacturing Practice (GMP), and front-end workflow portals.`;
  const resDynamic = `Jane Doe\njane@example.com\nWORK EXPERIENCE\nAnalyst — BioMed Co (Jan 2022 - Present)\n- Audited EHR compliance workflows across frontend dashboards.\nSKILLS\nSystems: GMP`;

  const dynReport = analyzeAtsResume({ text: resDynamic, jobDescription: jdDynamic, targetTitle: 'Specialist' });
  assert.ok(dynReport.discoveredAcronyms.some((a) => a.acronym === 'ehr'));
  assert.ok(dynReport.discoveredAcronyms.some((a) => a.acronym === 'gmp'));
  const ehrItem = dynReport.keywordAnalysis.find((k) => k.term === 'ehr');
  const gmpItem = dynReport.keywordAnalysis.find((k) => k.term === 'gmp');
  assert.ok(ehrItem?.matched && ehrItem.inExperience, 'EHR should match and report Experience proof');
  assert.ok(gmpItem?.matched && gmpItem.inSkillsOnly, 'GMP listed only under Skills should flag inSkillsOnly');

  // Custom resume PDF export with footer page numbers & custom links
  const customized = normalizeResume({
    ...SAMPLE_RESUME_SWE,
    profile: {
      ...SAMPLE_RESUME_SWE.profile,
      links: [{ id: 'l-k', label: 'Kaggle', url: 'https://kaggle.com/aarav' }],
    },
    settings: {
      ...SAMPLE_RESUME_SWE.settings,
      showPageNumbers: true,
      headingCase: 'title',
      bulletStyle: 'dash',
      sectionTitles: { summary: 'Executive Profile' },
    },
  });
  assert.ok(resumeToPlainText(customized).includes('kaggle.com/aarav'));
  const customPdf = await exportResumePdfWithMeta(customized);
  assert.equal(new TextDecoder().decode(customPdf.bytes.slice(0, 5)), '%PDF-');

  // One-Link / Linktree Bio Builder, vCard (.vcf), QR & XSS-safe standalone HTML export
  const olCfg = buildOneLinkFromResume(customized);
  assert.equal(olCfg.displayName, 'Aarav Mehta');
  assert.ok(olCfg.links.some((l) => l.url.includes('kaggle.com/aarav')));
  const vcard = buildVCardString(customized, olCfg);
  assert.ok(vcard.startsWith('BEGIN:VCARD') && vcard.includes('FN:Aarav Mehta') && vcard.includes('END:VCARD'));

  const qrUrl = await generateQrDataUrl(olCfg.publicSiteUrl);
  assert.ok(qrUrl.startsWith('data:image/png;base64,'));
  const html = exportOneLinkHtml(customized, { ...olCfg, displayName: 'Aarav <script>alert(1)</script>' }, qrUrl);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('Save Contact (.vcf)') && html.includes('data:image/png;base64,'));
});

test('Beacons/Bento blocks, public URL codec, UTM builder, embed parsers & Business Card SVG work cleanly', async () => {
  assert.equal(extractYouTubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractYouTubeId('https://www.youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(
    extractSpotifyEmbedPath('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=123'),
    'track/4cOdK2wGLETKBW3PvgPWqT'
  );

  const utm = appendUtmParams('muxaro.vercel.app/tools', {
    source: 'linkedin',
    medium: 'bio',
    campaign: 'launch',
  });
  assert.equal(utm, 'https://muxaro.vercel.app/tools?utm_source=linkedin&utm_medium=bio&utm_campaign=launch');

  const cfg = buildOneLinkFromResume(SAMPLE_RESUME_SWE, {
    layoutMode: 'bento',
    enableSearchBar: true,
    cardTheme: 'blueprint',
    blocks: [
      { id: 'b1', type: 'header', title: 'Store & Media' },
      { id: 'b2', type: 'product', title: 'ATS Template Pack', price: '₹499', url: 'https://example.com/pay', span: 'half' },
      { id: 'b3', type: 'metric', title: 'YouTube Views', metricValue: '1.2M', span: 'half' },
      { id: 'b4', type: 'youtube', title: 'Demo Walkthrough', url: 'https://youtu.be/dQw4w9WgXcQ' },
      { id: 'b5', type: 'spotify', title: 'Tech Podcast', url: 'https://open.spotify.com/episode/4cOdK2wGLETKBW3PvgPWqT' },
      { id: 'b6', type: 'lead-form', title: 'Newsletter', ctaLabel: 'Join' },
    ],
  });

  // Public link Base64URL UTF-8 codec (including Rupee ₹ symbol!)
  const encoded = encodeOneLinkPayload(cfg);
  const decoded = decodeOneLinkPayload(encoded);
  assert.ok(decoded !== null);
  assert.equal(decoded?.displayName, 'Aarav Mehta');
  assert.equal(decoded?.blocks?.[1]?.price, '₹499');
  assert.equal(decoded?.enableSearchBar, true);

  // Business card SVG + QR
  const qr = await generateQrDataUrl(`https://muxaro.vercel.app/tools/one-link/view#p=${encoded.slice(0, 20)}`);
  const svg = renderBusinessCardSvg(cfg, qr);
  assert.ok(svg.startsWith('<svg') && svg.includes('1050') && svg.includes('data:image/png;base64,'));

  // Full Beacons + Bento HTML output
  const fullHtml = exportOneLinkHtml(SAMPLE_RESUME_SWE, cfg, qr);
  assert.ok(fullHtml.includes('₹499') && fullHtml.includes('youtube.com/embed/dQw4w9WgXcQ'));
  assert.ok(fullHtml.includes('open.spotify.com/embed/episode/4cOdK2wGLETKBW3PvgPWqT'));
  assert.ok(fullHtml.includes('<form class="card span-2 lead-form"'));
});

test('advanced fault detector, auto-repair, smart summary synthesis, and parser edge guards work cleanly', () => {
  // 1. Parser must keep role locations out of bullets & keep project action sentences out of project headings
  const messyText = `Subhransu Nayak
subhransu@example.com | +91 90000 00000
WORK EXPERIENCE
Freelance Full-Stack Developer — Independent Delivery (2025 - Present)
Bhubaneswar & Berhampur, Odisha, India (Remote)
- Delivered 3 production platforms using FastAPI and Next.js serving 40k+ monthly requests.
PROJECTS
MUXARO — Private Offline AI Workstation | muxaro.vercel.app
Next.js, TypeScript, Fastify, SQLite, FFmpeg
- Architected an offline media & PDF workstation unifying 14 studio workflows.
Built offline DPDPA reception software managing patient intake queues and printable receipts.
SKILLS
Backend: Node.js, FastAPI, SQL`;

  const parsed = extractStructuredResumeFromText(messyText);
  assert.equal(parsed.experience[0].location, 'Bhubaneswar & Berhampur, Odisha, India (Remote)');
  assert.equal(parsed.experience[0].bullets.length, 1);
  assert.equal(parsed.projects.length, 1, 'Action sentence in projects must not spawn an orphan project');
  assert.ok(parsed.projects[0].techStack?.includes('Next.js'), 'Comma tech stack line should map to techStack');
  assert.equal(parsed.projects[0].bullets.length, 2);

  // 2. Fault detector + multi-pass auto-repair catches and fixes corrupted screenshot-style faults
  const corruptedResume = normalizeResume({
    profile: {
      name: 'Subhransu Nayak',
      headline: 'Senior Full-Stack Engineer',
      email: 'subhransu@example.com',
      phone: '+91 90000 00000',
      location: 'Odisha, India',
      url: 'https://github.com/SubhransuNayak007',
      links: [
        { id: 'l1', label: 'Portfolio', url: 'https://sutranet.thegrowtech.in/' },
        { id: 'l2', label: 'oooe', url: 'https://sutranet.thegrowtech.in/' },
      ],
      summary:
        'Senior Full-Stack Software Engineer specializing in a/b testing, sql, api, engineering. Brings hands-on experience across Independent Delivery. Proven track record: Delivered bhubaneswar & Berhampur, Odisha, India (Remote) using a/b testing, driving [90%] measurable improvement.',
    },
    experience: [
      {
        id: 'exp-1',
        role: 'Freelance Full-Stack Developer & AI Systems Engineer',
        company: 'Independent Delivery',
        location: '',
        startDate: '2025',
        endDate: 'Present',
        bullets: [
          'Delivered bhubaneswar & Berhampur, Odisha, India (Reme) using a/b testing, driving [90%] measurable improvement.',
          'Delivered 3 production platforms alongside Three.js 3D models and FastAPI services cutting latency by 42%.',
        ],
      },
    ],
    projects: [
      {
        id: 'p1',
        name: 'Swasthya Sadan — Clinical Platform | swasthya.vercelapp',
        date: '2025',
        url: '',
        techStack: '',
        bullets: [
          'HTML5, CSS3, JavaScript, Node.js, Vercel',
          'Shipped a 9-page medical web application featuring local SEO and lab scheduling.',
        ],
      },
      {
        id: 'p2',
        name: 'Built offline DPDPA reception software managing patient intake queues and printable receipts.',
        date: '',
        url: '',
        techStack: '',
        bullets: [],
      },
    ],
    skills: [{ id: 'sk-1', group: 'Stack', items: ['TypeScript', 'Next.js', 'FastAPI', 'SQL'] }],
  });

  const faultRep = detectResumeFaults({ text: '', resume: corruptedResume });
  assert.ok(faultRep.criticalCount >= 3, `Expected >= 3 critical faults, got ${faultRep.criticalCount}`);
  assert.ok(faultRep.faults.some((f) => f.kind === 'placeholder-text'));
  assert.ok(faultRep.faults.some((f) => f.kind === 'location-in-bullets'));
  assert.ok(faultRep.faults.some((f) => f.kind === 'orphan-bullet-project'));
  assert.ok(faultRep.faults.some((f) => f.kind === 'link-hygiene'));

  const repaired = autoRepairSafeResumeFaults(corruptedResume, {
    targetTitle: 'Full-Stack Software Engineer',
    matchedKeywords: ['a/b testing', 'sql', 'rest api'],
  });
  assert.ok(repaired.fixesApplied >= 5);
  assert.ok(repaired.resume.experience[0].location.includes('Bhubaneswar'), 'Location should move out of bullets');
  assert.equal(repaired.resume.experience[0].bullets.length, 1);
  assert.equal(repaired.resume.projects.length, 1, 'Orphan bullet project should merge into previous project');
  assert.ok(repaired.resume.projects[0].name.includes('.vercel.app'));
  assert.ok(repaired.resume.projects[0].techStack?.includes('HTML5'));
  assert.equal(repaired.resume.profile.links?.length, 1, 'Duplicate gibberish link should be removed');
  assert.ok(!/\[90%\]|Proven track record|Brings hands-on/i.test(repaired.resume.profile.summary));
  assert.ok(repaired.resume.profile.summary.includes('A/B Testing'));

  // 3. Summary generator stays clean and uses proper casing
  const freshSummary = generateTailoredSummary(repaired.resume, 'Senior AI Systems Engineer', ['llm', 'sql', 'ci/cd']);
  assert.ok(freshSummary.includes('LLM') && freshSummary.includes('SQL') && freshSummary.includes('CI/CD'));
  assert.ok(!/\[.*%\]|Brings hands-on|Proven track record/i.test(freshSummary));
});
