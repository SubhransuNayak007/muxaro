import type { MuxaroResume } from './types.ts';

function getBulletChar(style?: 'disc' | 'dash' | 'square' | 'arrow'): string {
  if (style === 'dash') return '-';
  if (style === 'arrow') return '>';
  if (style === 'square') return '*';
  return '•';
}

function formatHeadingText(
  key: 'summary' | 'experience' | 'projects' | 'skills' | 'education' | 'certifications' | 'awards' | 'publications',
  defaultTitle: string,
  settings: MuxaroResume['settings']
): string {
  const custom = settings.sectionTitles?.[key]?.trim();
  const base = custom || defaultTitle;
  return settings.headingCase === 'title' ? base : base.toUpperCase();
}

function toWinAnsiSafe(input: string): string {
  return (input || '')
    .replace(/₹/g, 'Rs.')
    .replace(/[▪▸]/g, '•')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [0.118, 0.306, 0.847];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function escapeXml(str: string): string {
  return (str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeLatex(str: string): string {
  return (str || '')
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/&/g, '\\&')
    .replace(/%/g, '\\%')
    .replace(/\$/g, '\\$')
    .replace(/#/g, '\\#')
    .replace(/_/g, '\\_')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}');
}

/**
 * Exports a genuine, ATS-parseable vector PDF using pdf-lib (selectable text,
 * zero rasterization, clickable mailto/URL annotations, and Letter/A4 pagination).
 */
export async function exportResumePdfWithMeta(resume: MuxaroResume): Promise<{
  bytes: Uint8Array;
  pageCount: number;
}> {
  const { PDFDocument, PDFName, PDFString, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(`${resume.profile.name || 'Resume'} — Muxaro ATS Resume`);
  doc.setAuthor(resume.profile.name || 'Candidate');
  doc.setCreator('Muxaro Resume Studio');

  const tpl = resume.settings.template || 'jake';
  const useSerif = resume.settings.fontFamily === 'serif' || tpl === 'ivy' || tpl === 'academic';
  const fontRegular = await doc.embedFont(
    useSerif ? StandardFonts.TimesRoman : StandardFonts.Helvetica
  );
  const fontBold = await doc.embedFont(
    useSerif ? StandardFonts.TimesRomanBold : StandardFonts.HelveticaBold
  );

  const pageSize: [number, number] =
    resume.settings.pageFormat === 'letter' ? [612, 792] : [595.28, 841.89];

  const marginPreset = resume.settings.marginPreset || (tpl === 'compact' ? 'narrow' : 'balanced');
  const marginX = marginPreset === 'narrow' ? 32 : marginPreset === 'wide' ? 54 : 44;
  const marginTop = marginPreset === 'narrow' ? 34 : marginPreset === 'wide' ? 52 : 42;
  const marginBottom = marginPreset === 'narrow' ? 30 : 38;
  const maxWidth = pageSize[0] - marginX * 2;

  const baseSize =
    resume.settings.fontSizePt ??
    (resume.settings.fontSize === 'sm' ? 9.5 : resume.settings.fontSize === 'lg' ? 11 : 10);
  const lhFactor = resume.settings.lineHeight ?? 1.36;
  const lineH = baseSize * lhFactor;
  const sectionPadBefore =
    resume.settings.sectionSpacing === 'tight' ? 4 : resume.settings.sectionSpacing === 'airy' ? 10 : 6;

  const [ar, ag, ab] = hexToRgbTuple(resume.settings.accentColor || '#1E4ED8');
  const accent = rgb(ar, ag, ab);
  const ink = rgb(0.08, 0.1, 0.14);
  const muted = rgb(0.32, 0.36, 0.42);
  const ruleColor = rgb(0.8, 0.83, 0.87);

  let page = doc.addPage(pageSize);
  let y = pageSize[1] - marginTop;

  const addLinkAnnotation = (x: number, rectY: number, w: number, h: number, uri: string) => {
    try {
      const normalizedUri = uri.includes('@') && !uri.startsWith('mailto:')
        ? `mailto:${uri}`
        : /^https?:\/\//i.test(uri)
          ? uri
          : `https://${uri}`;
      const annot = doc.context.obj({
        Type: 'Annot',
        Subtype: 'Link',
        Rect: [x, rectY - 2, x + w, rectY + h + 2],
        Border: [0, 0, 0],
        A: {
          Type: 'Action',
          S: 'URI',
          URI: PDFString.of(normalizedUri),
        },
      });
      const ref = doc.context.register(annot);
      page.node.addAnnot(ref);
    } catch {
      // ignore invalid URLs safely
    }
  };

  const ensureSpace = (needed: number) => {
    if (y - needed < marginBottom) {
      page = doc.addPage(pageSize);
      y = pageSize[1] - marginTop;
    }
  };

  const wrapText = (text: string, font: typeof fontRegular, size: number, widthLimit: number): string[] => {
    const clean = toWinAnsiSafe(text);
    if (!clean) return [];
    const words = clean.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) <= widthLimit) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = w;
      }
    }
    if (current) lines.push(current);
    return lines;
  };

  const drawWrapped = (
    text: string,
    opts: { size: number; bold?: boolean; color?: ReturnType<typeof rgb>; indent?: number; gapAfter?: number }
  ) => {
    const f = opts.bold ? fontBold : fontRegular;
    const indent = opts.indent || 0;
    const lines = wrapText(text, f, opts.size, maxWidth - indent);
    const lh = opts.size * lhFactor;
    for (const line of lines) {
      ensureSpace(lh);
      page.drawText(line, {
        x: marginX + indent,
        y,
        size: opts.size,
        font: f,
        color: opts.color || ink,
      });
      y -= lh;
    }
    if (opts.gapAfter) y -= opts.gapAfter;
  };

  const showRules = resume.settings.showSectionRules ?? tpl !== 'minimal';
  const bulletGlyph = getBulletChar(resume.settings.bulletStyle);

  const drawSectionHeader = (
    secKey: 'summary' | 'experience' | 'projects' | 'skills' | 'education' | 'certifications' | 'awards' | 'publications',
    defaultTitle: string
  ) => {
    ensureSpace(lineH * 2.2);
    y -= sectionPadBefore;
    const headingLabel = formatHeadingText(secKey, defaultTitle, resume.settings);
    page.drawText(toWinAnsiSafe(headingLabel), {
      x: marginX,
      y,
      size: baseSize + 0.4,
      font: fontBold,
      color: tpl === 'ivy' || tpl === 'jake' || tpl === 'academic' ? ink : accent,
    });
    y -= 4.5;
    if (showRules) {
      page.drawLine({
        start: { x: marginX, y },
        end: { x: pageSize[0] - marginX, y },
        thickness: tpl === 'modern' ? 1.25 : 0.75,
        color: tpl === 'modern' ? accent : tpl === 'jake' ? ink : ruleColor,
      });
    }
    y -= lineH;
  };

  // Header Profile (auto or explicit left/center override)
  const alignPref = resume.settings.headerAlign || 'auto';
  const centeredHeader =
    alignPref === 'center' ? true : alignPref === 'left' ? false : tpl === 'jake' || tpl === 'ivy' || tpl === 'academic';
  const nameText = toWinAnsiSafe(resume.profile.name || 'Your Name');
  const nameSize = tpl === 'compact' ? 18 : 21;
  const nameW = fontBold.widthOfTextAtSize(nameText, nameSize);
  const nameX = centeredHeader ? Math.max(marginX, (pageSize[0] - nameW) / 2) : marginX;

  page.drawText(nameText, { x: nameX, y, size: nameSize, font: fontBold, color: ink });
  y -= nameSize * 1.15;

  if (resume.profile.headline) {
    const hl = toWinAnsiSafe(resume.profile.headline);
    const hlSize = baseSize + 1.2;
    const hlW = fontBold.widthOfTextAtSize(hl, hlSize);
    if (centeredHeader && hlW < maxWidth) {
      page.drawText(hl, {
        x: Math.max(marginX, (pageSize[0] - hlW) / 2),
        y,
        size: hlSize,
        font: fontBold,
        color: tpl === 'ivy' || tpl === 'jake' ? muted : accent,
      });
      y -= hlSize * lhFactor + 2;
    } else {
      drawWrapped(hl, {
        size: hlSize,
        bold: true,
        color: tpl === 'ivy' || tpl === 'jake' ? muted : accent,
        gapAfter: 2,
      });
    }
  }

  const customLinkUrls = (resume.profile.links || []).map((l) => l.url).filter(Boolean);
  const contactItems = [
    resume.profile.email,
    resume.settings.hidePhone ? '' : resume.profile.phone,
    resume.settings.hideLocation ? '' : resume.profile.location,
    resume.profile.url,
    resume.profile.linkedin && resume.profile.linkedin !== resume.profile.url ? resume.profile.linkedin : '',
    resume.profile.github && resume.profile.github !== resume.profile.url ? resume.profile.github : '',
    ...customLinkUrls,
  ].filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx);

  if (contactItems.length) {
    const contactLine = toWinAnsiSafe(contactItems.join('  |  '));
    const cSize = baseSize - 0.6;
    const cW = fontRegular.widthOfTextAtSize(contactLine, cSize);
    if (centeredHeader && cW < maxWidth) {
      const startX = Math.max(marginX, (pageSize[0] - cW) / 2);
      page.drawText(contactLine, { x: startX, y, size: cSize, font: fontRegular, color: muted });
      let cursorX = startX;
      for (let i = 0; i < contactItems.length; i++) {
        const piece = toWinAnsiSafe(contactItems[i]);
        const pw = fontRegular.widthOfTextAtSize(piece, cSize);
        if (piece.includes('@') || piece.includes('.com') || piece.includes('.io') || piece.includes('.dev') || piece.includes('http')) {
          addLinkAnnotation(cursorX, y, pw, cSize, piece);
        }
        cursorX += pw + fontRegular.widthOfTextAtSize('  |  ', cSize);
      }
      y -= cSize * lhFactor + 5;
    } else {
      drawWrapped(contactLine, { size: cSize, color: muted, gapAfter: 5 });
    }
  }

  void PDFName.of('URI');

  const hidden = new Set(resume.settings.hiddenSections);
  for (const sec of resume.settings.sectionOrder) {
    if (hidden.has(sec)) continue;

    if (sec === 'summary' && resume.profile.summary.trim()) {
      drawSectionHeader('summary', 'Summary');
      drawWrapped(resume.profile.summary, { size: baseSize, color: ink, gapAfter: 3 });
    }

    if (sec === 'experience') {
      const activeExp = resume.experience.filter((e) => !e.disabled);
      if (activeExp.length) {
        drawSectionHeader('experience', 'Work Experience');
        const stacked = resume.settings.experienceLayout === 'stacked';
        for (const exp of activeExp) {
          ensureSpace(lineH * (stacked ? 2.8 : 2));
          if (stacked) {
            const rLeft = toWinAnsiSafe(exp.role || 'Role');
            const rRight = toWinAnsiSafe([exp.startDate, exp.endDate].filter(Boolean).join(' - '));
            page.drawText(rLeft, { x: marginX, y, size: baseSize + 0.3, font: fontBold, color: ink });
            if (rRight) {
              const rw = fontRegular.widthOfTextAtSize(rRight, baseSize - 0.5);
              page.drawText(rRight, { x: pageSize[0] - marginX - rw, y, size: baseSize - 0.5, font: fontRegular, color: muted });
            }
            y -= lineH * 0.92;
            const cLeft = toWinAnsiSafe(exp.company || '');
            const cRight = toWinAnsiSafe(exp.location || '');
            if (cLeft) page.drawText(cLeft, { x: marginX, y, size: baseSize - 0.2, font: fontRegular, color: accent });
            if (cRight) {
              const cw = fontRegular.widthOfTextAtSize(cRight, baseSize - 0.6);
              page.drawText(cRight, { x: pageSize[0] - marginX - cw, y, size: baseSize - 0.6, font: fontRegular, color: muted });
            }
            if (cLeft || cRight) y -= lineH;
          } else {
            const left = toWinAnsiSafe(`${exp.role || 'Role'}${exp.company ? ` - ${exp.company}` : ''}`);
            const right = toWinAnsiSafe(
              [exp.startDate, exp.endDate].filter(Boolean).join(' - ') +
                (exp.location ? ` | ${exp.location}` : '')
            );
            page.drawText(left, { x: marginX, y, size: baseSize + 0.3, font: fontBold, color: ink });
            if (right) {
              const rw = fontRegular.widthOfTextAtSize(right, baseSize - 0.5);
              page.drawText(right, {
                x: Math.max(marginX + 190, pageSize[0] - marginX - rw),
                y,
                size: baseSize - 0.5,
                font: fontRegular,
                color: muted,
              });
            }
            y -= lineH;
          }
          const disabledSet = new Set(exp.disabledBulletIndexes || []);
          for (let i = 0; i < exp.bullets.length; i++) {
            if (disabledSet.has(i)) continue;
            const bullet = exp.bullets[i];
            if (!bullet.trim()) continue;
            drawWrapped(`${bulletGlyph} ${bullet.trim()}`, { size: baseSize, indent: 8, gapAfter: 1.4 });
          }
          y -= 3.5;
        }
      }
    }

    if (sec === 'projects') {
      const activeProj = resume.projects.filter((p) => !p.disabled);
      if (activeProj.length) {
        drawSectionHeader('projects', 'Projects');
        for (const proj of activeProj) {
          ensureSpace(lineH * 1.5);
          const title = toWinAnsiSafe(
            `${proj.name}${proj.techStack ? ` [${proj.techStack}]` : ''}${proj.url ? ` (${proj.url})` : ''}${proj.date ? ` - ${proj.date}` : ''}`
          );
          drawWrapped(title, { size: baseSize + 0.1, bold: true, gapAfter: 1 });
          for (const bullet of proj.bullets) {
            if (!bullet.trim()) continue;
            drawWrapped(`${bulletGlyph} ${bullet.trim()}`, { size: baseSize, indent: 8, gapAfter: 1.4 });
          }
          y -= 2.5;
        }
      }
    }

    if (sec === 'skills' && resume.skills.some((s) => s.items.length > 0)) {
      drawSectionHeader('skills', 'Technical Skills');
      const sLayout = resume.settings.skillsLayout || 'grouped-lines';
      if (sLayout === 'inline-tags') {
        const allItems = resume.skills.flatMap((g) => g.items);
        drawWrapped(allItems.join('  •  '), { size: baseSize, gapAfter: 2.5 });
      } else {
        for (const grp of resume.skills) {
          if (!grp.items.length) continue;
          drawWrapped(`${grp.group}: ${grp.items.join(', ')}`, { size: baseSize, gapAfter: 1.8 });
        }
      }
    }

    if (sec === 'education' && resume.education.length) {
      drawSectionHeader('education', 'Education');
      for (const ed of resume.education) {
        ensureSpace(lineH * 1.3);
        const left = toWinAnsiSafe(
          `${ed.degree}${ed.field ? ` in ${ed.field}` : ''}${ed.school ? ` - ${ed.school}` : ''}${ed.gpa ? ` | ${ed.gpa}` : ''}`
        );
        const right = toWinAnsiSafe([ed.date, ed.location].filter(Boolean).join(' | '));
        if (right && fontRegular.widthOfTextAtSize(left, baseSize) < maxWidth * 0.72) {
          page.drawText(left, { x: marginX, y, size: baseSize, font: fontRegular, color: ink });
          const rw = fontRegular.widthOfTextAtSize(right, baseSize - 0.5);
          page.drawText(right, { x: pageSize[0] - marginX - rw, y, size: baseSize - 0.5, font: fontRegular, color: muted });
          y -= lineH + 2;
        } else {
          drawWrapped(`${left}${right ? ` (${right})` : ''}`, { size: baseSize, gapAfter: 2.5 });
        }
      }
    }

    if (sec === 'certifications' && resume.certifications.filter(Boolean).length) {
      drawSectionHeader('certifications', 'Certifications');
      for (const c of resume.certifications) {
        if (!c.trim()) continue;
        drawWrapped(`${bulletGlyph} ${c.trim()}`, { size: baseSize, indent: 8, gapAfter: 1.5 });
      }
    }

    if (sec === 'awards' && (resume.awards || []).filter(Boolean).length) {
      drawSectionHeader('awards', 'Honors & Awards');
      for (const a of resume.awards || []) {
        if (!a.trim()) continue;
        drawWrapped(`${bulletGlyph} ${a.trim()}`, { size: baseSize, indent: 8, gapAfter: 1.5 });
      }
    }

    if (sec === 'publications' && (resume.publications || []).length) {
      drawSectionHeader('publications', 'Publications');
      for (const pub of resume.publications || []) {
        drawWrapped(
          `${bulletGlyph} ${pub.title}${pub.venue ? ` — ${pub.venue}` : ''}${pub.date ? ` (${pub.date})` : ''}${pub.url ? ` | ${pub.url}` : ''}`,
          { size: baseSize, indent: 8, gapAfter: 1.5 }
        );
      }
    }
  }

  if (resume.settings.showPageNumbers) {
    const allPages = doc.getPages();
    for (let i = 0; i < allPages.length; i++) {
      const lbl = `Page ${i + 1} of ${allPages.length}`;
      const lw = fontRegular.widthOfTextAtSize(lbl, 8);
      allPages[i].drawText(lbl, {
        x: (pageSize[0] - lw) / 2,
        y: 18,
        size: 8,
        font: fontRegular,
        color: muted,
      });
    }
  }

  return { bytes: await doc.save(), pageCount: doc.getPageCount() };
}

export async function exportResumePdf(resume: MuxaroResume): Promise<Uint8Array> {
  const res = await exportResumePdfWithMeta(resume);
  return res.bytes;
}

/**
 * Styled OpenXML `.docx` exporter with Letter/A4 size, margins, right-aligned
 * date tab stops, accent bottom section rules, and disabled-item filtering.
 */
export async function exportResumeDocx(resume: MuxaroResume): Promise<Uint8Array> {
  const JSZip = (await import('jszip')).default;
  const zip = new JSZip();

  const isLetter = resume.settings.pageFormat === 'letter';
  const pgW = isLetter ? 12240 : 11906;
  const pgH = isLetter ? 15840 : 16838;
  const mar =
    resume.settings.marginPreset === 'narrow' ? 720 : resume.settings.marginPreset === 'wide' ? 1296 : 1008;
  const contentWidthTwips = pgW - mar * 2;
  const accentHex = (resume.settings.accentColor || '#1E4ED8').replace('#', '').toUpperCase();

  const pXml = (
    text: string,
    opts?: {
      bold?: boolean;
      sizeHalfPt?: number;
      spaceAfter?: number;
      colorHex?: string;
      bottomBorder?: boolean;
      rightText?: string;
    }
  ) => {
    const rPr = [
      opts?.bold ? '<w:b/>' : '',
      opts?.sizeHalfPt ? `<w:sz w:val="${opts.sizeHalfPt}"/>` : '',
      opts?.colorHex ? `<w:color w:val="${opts.colorHex}"/>` : '',
    ].join('');

    const pBdr = opts?.bottomBorder
      ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="3" w:color="${accentHex}"/></w:pBdr>`
      : '';
    const tabs = opts?.rightText
      ? `<w:tabs><w:tab w:val="right" w:pos="${contentWidthTwips}"/></w:tabs>`
      : '';
    const spacing = opts?.spaceAfter !== undefined ? `<w:spacing w:after="${opts.spaceAfter}"/>` : '';
    const pPr = pBdr || tabs || spacing ? `<w:pPr>${pBdr}${tabs}${spacing}</w:pPr>` : '';

    const rightRun = opts?.rightText
      ? `<w:r><w:rPr><w:sz w:val="${Math.max(18, (opts.sizeHalfPt || 20) - 2)}"/><w:color w:val="475569"/></w:rPr><w:tab/><w:t xml:space="preserve">${escapeXml(opts.rightText)}</w:t></w:r>`
      : '';

    return `<w:p>${pPr}<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>${rightRun}</w:p>`;
  };

  const blocks: string[] = [];
  blocks.push(pXml(resume.profile.name || 'Your Name', { bold: true, sizeHalfPt: 38, spaceAfter: 30, colorHex: '0F172A' }));
  if (resume.profile.headline) {
    blocks.push(pXml(resume.profile.headline, { bold: true, sizeHalfPt: 23, spaceAfter: 40, colorHex: accentHex }));
  }
  const contact = [
    resume.profile.email,
    resume.profile.phone,
    resume.profile.location,
    resume.profile.url,
    resume.profile.linkedin && resume.profile.linkedin !== resume.profile.url ? resume.profile.linkedin : '',
  ]
    .filter(Boolean)
    .join(' | ');
  if (contact) blocks.push(pXml(contact, { sizeHalfPt: 19, spaceAfter: 130, colorHex: '475569' }));

  const hidden = new Set(resume.settings.hiddenSections);
  for (const sec of resume.settings.sectionOrder) {
    if (hidden.has(sec)) continue;
    if (sec === 'summary' && resume.profile.summary.trim()) {
      blocks.push(pXml('SUMMARY', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
      blocks.push(pXml(resume.profile.summary, { sizeHalfPt: 20, spaceAfter: 120 }));
    } else if (sec === 'experience') {
      const activeExp = resume.experience.filter((e) => !e.disabled);
      if (activeExp.length) {
        blocks.push(pXml('WORK EXPERIENCE', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
        for (const exp of activeExp) {
          const right = [exp.startDate, exp.endDate].filter(Boolean).join(' – ') + (exp.location ? ` | ${exp.location}` : '');
          blocks.push(
            pXml(`${exp.role} — ${exp.company}`, {
              bold: true,
              sizeHalfPt: 21,
              spaceAfter: 35,
              rightText: right,
            })
          );
          const disabledIdx = new Set(exp.disabledBulletIndexes || []);
          for (let i = 0; i < exp.bullets.length; i++) {
            if (disabledIdx.has(i)) continue;
            const b = exp.bullets[i];
            if (b.trim()) blocks.push(pXml(`• ${b.trim()}`, { sizeHalfPt: 20, spaceAfter: 35 }));
          }
        }
      }
    } else if (sec === 'projects') {
      const activeProj = resume.projects.filter((p) => !p.disabled);
      if (activeProj.length) {
        blocks.push(pXml('PROJECTS', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
        for (const pr of activeProj) {
          blocks.push(
            pXml(`${pr.name}${pr.techStack ? ` [${pr.techStack}]` : ''}`, {
              bold: true,
              sizeHalfPt: 20,
              spaceAfter: 30,
              rightText: [pr.url, pr.date].filter(Boolean).join(' | '),
            })
          );
          for (const b of pr.bullets) {
            if (b.trim()) blocks.push(pXml(`• ${b.trim()}`, { sizeHalfPt: 20, spaceAfter: 35 }));
          }
        }
      }
    } else if (sec === 'skills' && resume.skills.some((s) => s.items.length > 0)) {
      blocks.push(pXml('SKILLS', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
      for (const s of resume.skills) {
        if (s.items.length) blocks.push(pXml(`${s.group}: ${s.items.join(', ')}`, { sizeHalfPt: 20, spaceAfter: 50 }));
      }
    } else if (sec === 'education' && resume.education.length) {
      blocks.push(pXml('EDUCATION', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
      for (const ed of resume.education) {
        blocks.push(
          pXml(`${ed.degree}${ed.field ? ` in ${ed.field}` : ''} — ${ed.school}${ed.gpa ? ` (${ed.gpa})` : ''}`, {
            sizeHalfPt: 20,
            spaceAfter: 50,
            rightText: ed.date,
          })
        );
      }
    } else if (sec === 'certifications' && resume.certifications.filter(Boolean).length) {
      blocks.push(pXml('CERTIFICATIONS', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
      for (const c of resume.certifications) {
        if (c.trim()) blocks.push(pXml(`• ${c.trim()}`, { sizeHalfPt: 20, spaceAfter: 35 }));
      }
    } else if (sec === 'awards' && (resume.awards || []).filter(Boolean).length) {
      blocks.push(pXml('HONORS & AWARDS', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
      for (const a of resume.awards || []) {
        if (a.trim()) blocks.push(pXml(`• ${a.trim()}`, { sizeHalfPt: 20, spaceAfter: 35 }));
      }
    } else if (sec === 'publications' && (resume.publications || []).length) {
      blocks.push(pXml('PUBLICATIONS', { bold: true, sizeHalfPt: 21, spaceAfter: 60, bottomBorder: true, colorHex: accentHex }));
      for (const pub of resume.publications || []) {
        blocks.push(
          pXml(`• ${pub.title}${pub.venue ? ` — ${pub.venue}` : ''}`, {
            sizeHalfPt: 20,
            spaceAfter: 35,
            rightText: pub.date,
          })
        );
      }
    }
  }

  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${blocks.join('')}<w:sectPr><w:pgSz w:w="${pgW}" w:h="${pgH}"/><w:pgMar w:top="${mar}" w:right="${mar}" w:bottom="${mar}" w:left="${mar}"/></w:sectPr></w:body>
</w:document>`
  );

  return zip.generateAsync({ type: 'uint8array' });
}

export function exportResumeMarkdown(resume: MuxaroResume): string {
  const lines: string[] = [];
  lines.push(`# ${resume.profile.name}`);
  if (resume.profile.headline) lines.push(`**${resume.profile.headline}**`);
  const contact = [resume.profile.email, resume.profile.phone, resume.profile.location, resume.profile.url]
    .filter(Boolean)
    .join(' | ');
  if (contact) lines.push(contact);
  lines.push('');

  const hidden = new Set(resume.settings.hiddenSections);
  for (const sec of resume.settings.sectionOrder) {
    if (hidden.has(sec)) continue;
    if (sec === 'summary' && resume.profile.summary) {
      lines.push('## Summary', resume.profile.summary, '');
    } else if (sec === 'experience' && resume.experience.some((e) => !e.disabled)) {
      lines.push('## Work Experience');
      for (const e of resume.experience.filter((x) => !x.disabled)) {
        lines.push(`### ${e.role} — ${e.company} (${e.startDate} – ${e.endDate})`);
        const disabledIdx = new Set(e.disabledBulletIndexes || []);
        e.bullets.forEach((b, i) => {
          if (!disabledIdx.has(i) && b.trim()) lines.push(`- ${b}`);
        });
        lines.push('');
      }
    } else if (sec === 'projects' && resume.projects.some((p) => !p.disabled)) {
      lines.push('## Projects');
      for (const p of resume.projects.filter((x) => !x.disabled)) {
        lines.push(`### ${p.name}${p.date ? ` (${p.date})` : ''}`);
        for (const b of p.bullets) if (b.trim()) lines.push(`- ${b}`);
        lines.push('');
      }
    } else if (sec === 'skills' && resume.skills.some((s) => s.items.length > 0)) {
      lines.push('## Skills');
      for (const s of resume.skills) if (s.items.length) lines.push(`- **${s.group}:** ${s.items.join(', ')}`);
      lines.push('');
    } else if (sec === 'education' && resume.education.length) {
      lines.push('## Education');
      for (const ed of resume.education) {
        lines.push(`- **${ed.degree}** — ${ed.school} (${ed.date})${ed.gpa ? ` | ${ed.gpa}` : ''}`);
      }
      lines.push('');
    } else if (sec === 'certifications' && resume.certifications.filter(Boolean).length) {
      lines.push('## Certifications');
      for (const c of resume.certifications.filter(Boolean)) lines.push(`- ${c}`);
      lines.push('');
    } else if (sec === 'awards' && (resume.awards || []).filter(Boolean).length) {
      lines.push('## Honors & Awards');
      for (const a of (resume.awards || []).filter(Boolean)) lines.push(`- ${a}`);
      lines.push('');
    } else if (sec === 'publications' && (resume.publications || []).length) {
      lines.push('## Publications');
      for (const pub of resume.publications || []) {
        lines.push(`- **${pub.title}** — ${pub.venue} (${pub.date})`);
      }
      lines.push('');
    }
  }
  return lines.join('\n');
}

/**
 * Compilable Jake's Resume style LaTeX `.tex` source export.
 */
export function exportResumeLatex(resume: MuxaroResume): string {
  const paper = resume.settings.pageFormat === 'letter' ? 'letterpaper' : 'a4paper';
  const lines: string[] = [
    `% Generated cleanly by Muxaro Resume Studio`,
    `\\documentclass[${paper},10.5pt]{article}`,
    `\\usepackage[empty]{fullpage}`,
    `\\usepackage{titlesec}`,
    `\\usepackage{enumitem}`,
    `\\usepackage[hidelinks]{hyperref}`,
    `\\titleformat{\\section}{\\vspace{-4pt}\\scshape\\raggedright\\large\\bfseries}{}{0em}{}[\\color{black}\\titlerule\\vspace{-4pt}]`,
    `\\begin{document}`,
    `\\begin{center}`,
    `  {\\Huge \\scshape ${escapeLatex(resume.profile.name || 'Your Name')}} \\\\ \\vspace{3pt}`,
    resume.profile.headline ? `  \\textbf{${escapeLatex(resume.profile.headline)}} \\\\ \\vspace{2pt}` : '',
    `  \\small ${[resume.profile.phone, resume.profile.email, resume.profile.location, resume.profile.url].filter(Boolean).map(escapeLatex).join(' $|$ ')}`,
    `\\end{center}`,
    '',
  ];

  const hidden = new Set(resume.settings.hiddenSections);
  for (const sec of resume.settings.sectionOrder) {
    if (hidden.has(sec)) continue;
    if (sec === 'summary' && resume.profile.summary.trim()) {
      lines.push(`\\section{Summary}`, escapeLatex(resume.profile.summary), '');
    } else if (sec === 'experience' && resume.experience.some((e) => !e.disabled)) {
      lines.push(`\\section{Work Experience}`, `\\begin{itemize}[leftmargin=0.15in, label={}]`);
      for (const e of resume.experience.filter((x) => !x.disabled)) {
        lines.push(
          `  \\item \\textbf{${escapeLatex(e.role)}} \\hfill ${escapeLatex([e.startDate, e.endDate].filter(Boolean).join(' -- '))} \\\\`,
          `  \\textit{${escapeLatex(e.company)}} \\hfill \\textit{${escapeLatex(e.location)}}`,
          `  \\begin{itemize}[leftmargin=0.18in]`
        );
        const disabledIdx = new Set(e.disabledBulletIndexes || []);
        e.bullets.forEach((b, i) => {
          if (!disabledIdx.has(i) && b.trim()) lines.push(`    \\item \\small{${escapeLatex(b)}}`);
        });
        lines.push(`  \\end{itemize}`);
      }
      lines.push(`\\end{itemize}`, '');
    } else if (sec === 'projects' && resume.projects.some((p) => !p.disabled)) {
      lines.push(`\\section{Projects}`, `\\begin{itemize}[leftmargin=0.15in, label={}]`);
      for (const p of resume.projects.filter((x) => !x.disabled)) {
        lines.push(`  \\item \\textbf{${escapeLatex(p.name)}} \\hfill ${escapeLatex(p.date)}`, `  \\begin{itemize}[leftmargin=0.18in]`);
        for (const b of p.bullets) if (b.trim()) lines.push(`    \\item \\small{${escapeLatex(b)}}`);
        lines.push(`  \\end{itemize}`);
      }
      lines.push(`\\end{itemize}`, '');
    } else if (sec === 'skills' && resume.skills.some((s) => s.items.length > 0)) {
      lines.push(`\\section{Technical Skills}`, `\\begin{itemize}[leftmargin=0.15in, label={}]`);
      for (const s of resume.skills) {
        if (s.items.length) lines.push(`  \\item \\textbf{${escapeLatex(s.group)}}: ${escapeLatex(s.items.join(', '))}`);
      }
      lines.push(`\\end{itemize}`, '');
    } else if (sec === 'education' && resume.education.length) {
      lines.push(`\\section{Education}`, `\\begin{itemize}[leftmargin=0.15in, label={}]`);
      for (const ed of resume.education) {
        lines.push(`  \\item \\textbf{${escapeLatex(ed.school)}} \\hfill ${escapeLatex(ed.date)} \\\\ \\textit{${escapeLatex(ed.degree)}${ed.gpa ? ` (${escapeLatex(ed.gpa)})` : ''}}`);
      }
      lines.push(`\\end{itemize}`, '');
    }
  }

  lines.push(`\\end{document}`);
  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}

export function exportResumeYaml(resume: MuxaroResume): string {
  const esc = (s: string) => `"${(s || '').replace(/"/g, '\\"')}"`;
  const out: string[] = [
    'cv:',
    `  name: ${esc(resume.profile.name)}`,
    `  headline: ${esc(resume.profile.headline)}`,
    `  email: ${esc(resume.profile.email)}`,
    `  phone: ${esc(resume.profile.phone)}`,
    `  location: ${esc(resume.profile.location)}`,
    `  website: ${esc(resume.profile.url)}`,
    `  summary: ${esc(resume.profile.summary)}`,
    '  sections:',
    '    experience:',
    ...resume.experience
      .filter((e) => !e.disabled)
      .flatMap((e) => [
        `      - company: ${esc(e.company)}`,
        `        position: ${esc(e.role)}`,
        `        location: ${esc(e.location)}`,
        `        start_date: ${esc(e.startDate)}`,
        `        end_date: ${esc(e.endDate)}`,
        '        highlights:',
        ...e.bullets.map((b) => `          - ${esc(b)}`),
      ]),
    '    skills:',
    ...resume.skills.map((s) => `      - label: ${esc(s.group)}\n        details: ${esc(s.items.join(', '))}`),
    '    education:',
    ...resume.education.map(
      (ed) =>
        `      - institution: ${esc(ed.school)}\n        degree: ${esc(ed.degree)}\n        date: ${esc(ed.date)}${ed.gpa ? `\n        gpa: ${esc(ed.gpa)}` : ''}`
    ),
    ...(resume.certifications.filter(Boolean).length
      ? ['    certifications:', ...resume.certifications.filter(Boolean).map((c) => `      - ${esc(c)}`)]
      : []),
  ];
  return out.join('\n');
}

/**
 * Standard https://jsonresume.org/schema export compatible with resume-cli & community themes.
 */
export function exportResumeJsonResume(resume: MuxaroResume): string {
  const payload = {
    $schema: 'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: resume.profile.name,
      label: resume.profile.headline,
      email: resume.profile.email,
      phone: resume.profile.phone,
      url: resume.profile.url,
      summary: resume.profile.summary,
      location: { city: resume.profile.location },
      profiles: [
        ...(resume.profile.linkedin ? [{ network: 'LinkedIn', url: resume.profile.linkedin }] : []),
        ...(resume.profile.github ? [{ network: 'GitHub', url: resume.profile.github }] : []),
      ],
    },
    work: resume.experience
      .filter((e) => !e.disabled)
      .map((e) => ({
        name: e.company,
        position: e.role,
        location: e.location,
        startDate: e.startDate,
        endDate: e.endDate,
        highlights: e.bullets.filter((_, i) => !(e.disabledBulletIndexes || []).includes(i)),
      })),
    education: resume.education.map((ed) => ({
      institution: ed.school,
      studyType: ed.degree,
      area: ed.field,
      endDate: ed.date,
      score: ed.gpa,
    })),
    skills: resume.skills.map((sk) => ({
      name: sk.group,
      keywords: sk.items,
    })),
    projects: resume.projects
      .filter((p) => !p.disabled)
      .map((p) => ({
        name: p.name,
        url: p.url,
        endDate: p.date,
        highlights: p.bullets,
      })),
    certificates: resume.certifications.filter(Boolean).map((c) => ({ name: c })),
    awards: (resume.awards || []).filter(Boolean).map((a) => ({ title: a })),
    publications: (resume.publications || []).map((pb) => ({
      name: pb.title,
      publisher: pb.venue,
      releaseDate: pb.date,
      url: pb.url,
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function exportResumeJson(resume: MuxaroResume): string {
  return JSON.stringify(resume, null, 2);
}
