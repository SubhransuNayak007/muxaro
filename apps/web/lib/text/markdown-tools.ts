export interface TextToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  panel: 'markdown' | 'fancy' | 'analyze' | 'pii' | 'archive-ext' | 'case-lines' | 'find-replace' | 'latex' | 'bionic' | 'handwriting';
  mode?: string;
  keywords: string[];
}

export const TEXT_TOOL_SPECS: ReadonlyArray<TextToolSpec> = [
  { slug: 'markdown-editor', title: 'Markdown Editor & Live Preview', description: 'Write Markdown with sanitized live HTML preview and export.', tag: 'Markdown', panel: 'markdown', mode: 'editor', keywords: ['markdown editor', 'live preview'] },
  { slug: 'markdown-preview', title: 'Full-Width Markdown Previewer', description: 'Render Markdown documents cleanly with sanitized HTML output.', tag: 'MD Preview', panel: 'markdown', mode: 'preview', keywords: ['markdown preview'] },
  { slug: 'markdown-to-html', title: 'Markdown to Sanitized HTML', description: 'Convert Markdown headings, code blocks, lists and links to clean HTML.', tag: 'MD → HTML', panel: 'markdown', mode: 'to-html', keywords: ['markdown to html'] },
  { slug: 'html-to-markdown', title: 'HTML to Markdown Converter', description: 'Turn sanitized HTML markup cleanly into readable Markdown.', tag: 'HTML → MD', panel: 'markdown', mode: 'from-html', keywords: ['html to markdown'] },
  { slug: 'markdown-toc', title: 'Markdown TOC Generator', description: 'Extract heading hierarchy with GitHub-compatible #anchor links.', tag: 'MD TOC', panel: 'markdown', mode: 'toc', keywords: ['markdown table of contents'] },
  { slug: 'markdown-link-extractor', title: 'Markdown Link & Image Extractor', description: 'List every hyperlink and image URL inside a Markdown file.', tag: 'Links', panel: 'markdown', mode: 'links', keywords: ['markdown links'] },
  { slug: 'markdown-formatter', title: 'Markdown Formatter', description: 'Normalize heading spacing, list bullets and blank lines consistently.', tag: 'Format MD', panel: 'markdown', mode: 'format', keywords: ['markdown formatter'] },
  { slug: 'markdown-diff', title: 'Markdown & Text Diff Checker', description: 'Compare two Markdown documents line by line locally.', tag: 'MD Diff', panel: 'markdown', mode: 'diff', keywords: ['markdown diff'] },
  { slug: 'duplicate-word-finder', title: 'Duplicate Word & Repetition Finder', description: 'Catch accidental doubles ("the the") and most-overused words.', tag: 'Word Check', panel: 'analyze', mode: 'dupes', keywords: ['duplicate word finder'] },
  { slug: 'repeated-phrase-finder', title: 'Repeated Phrase Finder', description: 'Surface 3-word and 4-word phrases repeated across drafts.', tag: 'Phrases', panel: 'analyze', mode: 'phrases', keywords: ['repeated phrase finder'] },
  { slug: 'text-redactor', title: 'Plain-Text PII Redactor', description: 'Mask email addresses, phone numbers, credit cards, IPv4s and custom names.', tag: 'PII Redact', panel: 'pii', keywords: ['text redactor', 'pii scrubber'] },
  { slug: 'fancy-text-generator', title: 'Fancy Unicode Text Generator (30 Styles)', description: 'Convert plain text into 30 Unicode bold, italic, script, bubble and upside-down styles.', tag: '30 Styles', panel: 'fancy', mode: 'all', keywords: ['fancy text generator'] },
  { slug: 'bold-text-generator', title: 'Unicode Bold Text Generator', description: 'Convert text into copyable Mathematical Bold Unicode letters.', tag: 'Bold Text', panel: 'fancy', mode: 'Bold Serif', keywords: ['bold text generator'] },
  { slug: 'italic-text-generator', title: 'Unicode Italic Text Generator', description: 'Convert text into copyable Italic Unicode letters.', tag: 'Italic Text', panel: 'fancy', mode: 'Italic Sans', keywords: ['italic text generator'] },
  { slug: 'cursive-text-generator', title: 'Cursive & Script Text Generator', description: 'Turn words into Mathematical Script Unicode lettering.', tag: 'Script', panel: 'fancy', mode: 'Script Cursive', keywords: ['cursive text'] },
  { slug: 'strikethrough-text', title: 'Unicode Strikethrough Text', description: 'Apply combining U+0336 strikethrough across characters.', tag: 'Strike', panel: 'fancy', mode: 'Strikethrough', keywords: ['strikethrough text'] },
  { slug: 'upside-down-text', title: 'Upside Down Text Flipper', description: 'Flip text upside down for social bios and captions.', tag: 'Upside Down', panel: 'fancy', mode: 'Upside Down', keywords: ['upside down text'] },
  { slug: 'small-caps-text', title: 'Small Caps Unicode Generator', description: 'Transform lowercase text into Small Caps Unicode glyphs.', tag: 'Small Caps', panel: 'fancy', mode: 'Small Caps', keywords: ['small caps text'] },
  { slug: 'bubble-text', title: 'Circled & Squared Bubble Text', description: 'Convert letters to circled or squared Unicode symbols.', tag: 'Bubbles', panel: 'fancy', mode: 'Circled Bubbles', keywords: ['bubble text'] },
  { slug: 'fancy-to-plain-text', title: 'Fancy Unicode to Plain Text', description: 'Normalize stylized Mathematical/Circled Unicode characters back into plain ASCII text.', tag: 'Normalize', panel: 'fancy', mode: 'to-plain', keywords: ['fancy to plain text'] },
  { slug: 'smart-quotes', title: 'Smart Quotes to Straight & Cleanup', description: 'Replace curly quotes, em-dashes and NBSPs with straight ASCII text.', tag: 'Clean Quotes', panel: 'analyze', mode: 'clean', keywords: ['smart quotes'] },
  { slug: 'lorem-ipsum', title: 'Lorem Ipsum Generator', description: 'Generate paragraphs, sentences and lists of placeholder copy.', tag: 'Lorem', panel: 'analyze', mode: 'lorem', keywords: ['lorem ipsum'] },
  { slug: 'batch-rename', title: 'Batch File Renamer to ZIP', description: 'Rename multiple files with prefix, suffix and numbering patterns into a local ZIP.', tag: 'Batch Rename', panel: 'archive-ext', mode: 'rename', keywords: ['batch rename'] },
  { slug: 'file-compare', title: 'Exact Binary File Compare', description: 'Check if two local files are byte-for-byte identical via SHA-256.', tag: 'File Compare', panel: 'archive-ext', mode: 'compare', keywords: ['file compare', 'byte identical'] },
  { slug: 'folder-inspector', title: 'Folder & Disk Size Analyzer', description: 'Inspect total bytes, file counts by extension and largest assets across selected folders.', tag: 'Size Tree', panel: 'archive-ext', mode: 'folder', keywords: ['file size analyzer', 'folder overview'] },
  { slug: 'duplicate-files', title: 'Duplicate File Finder (SHA-256)', description: 'Scan multiple files via WebCrypto SHA-256 to spot exact byte-identical duplicates locally.', tag: 'Dedupe', panel: 'archive-ext', mode: 'duplicates', keywords: ['duplicate file finder', 'sha256 dedupe'] },
  { slug: 'zip-creator', title: 'Create ZIP Archive Locally', description: 'Compress files and folders into a downloadable DEFLATE .zip archive in your browser.', tag: 'Create ZIP', panel: 'archive-ext', mode: 'zip', keywords: ['zip creator', 'compress files'] },
  { slug: 'case-converter', title: 'All-in-One Case Converter', description: 'Convert text instantly between camelCase, PascalCase, snake_case, kebab-case, slugs and title case.', tag: 'Case', panel: 'case-lines', mode: 'all-cases', keywords: ['case converter'] },
  { slug: 'camel-case', title: 'camelCase Converter', description: 'Transform labels and identifiers into clean camelCase strings.', tag: 'camelCase', panel: 'case-lines', mode: 'camel', keywords: ['camel case'] },
  { slug: 'pascal-case', title: 'PascalCase Converter', description: 'Convert identifiers into clean UpperCamelCase / PascalCase.', tag: 'PascalCase', panel: 'case-lines', mode: 'pascal', keywords: ['pascal case'] },
  { slug: 'snake-case', title: 'snake_case Converter', description: 'Format Python/SQL identifiers into clean lowercase snake_case.', tag: 'snake_case', panel: 'case-lines', mode: 'snake', keywords: ['snake case'] },
  { slug: 'kebab-case', title: 'kebab-case Converter', description: 'Convert headings and CSS names into hyphenated kebab-case.', tag: 'kebab-case', panel: 'case-lines', mode: 'kebab', keywords: ['kebab case'] },
  { slug: 'slug-generator', title: 'URL Slug Generator', description: 'Turn titles into clean ASCII SEO URL slugs locally.', tag: 'URL Slug', panel: 'case-lines', mode: 'slug', keywords: ['slug generator'] },
  { slug: 'constant-case', title: 'CONSTANT_CASE Converter', description: 'Format environment variable names into UPPER_SNAKE_CASE.', tag: 'CONST', panel: 'case-lines', mode: 'constant', keywords: ['constant case'] },
  { slug: 'dot-case', title: 'dot.case Converter', description: 'Convert config keys into dot.separated.notation.', tag: 'dot.case', panel: 'case-lines', mode: 'dot', keywords: ['dot case'] },
  { slug: 'path-case', title: 'path/case Converter', description: 'Format words into clean forward-slash path segments.', tag: 'path/case', panel: 'case-lines', mode: 'path', keywords: ['path case'] },
  { slug: 'lowercase', title: 'lowercase Text Converter', description: 'Convert text blocks cleanly to lowercase letters.', tag: 'lower', panel: 'case-lines', mode: 'lower', keywords: ['lowercase'] },
  { slug: 'uppercase', title: 'UPPERCASE Text Converter', description: 'Transform text passages to ALL CAPS locally.', tag: 'UPPER', panel: 'case-lines', mode: 'upper', keywords: ['uppercase'] },
  { slug: 'title-case', title: 'Title Case Formatter', description: 'Capitalize headings neatly using standard English Title Case.', tag: 'Title Case', panel: 'case-lines', mode: 'title', keywords: ['title case'] },
  { slug: 'sentence-case', title: 'Sentence case Formatter', description: 'Normalize shouting or lowercase paragraphs into natural Sentence case.', tag: 'Sentence', panel: 'case-lines', mode: 'sentence', keywords: ['sentence case'] },
  { slug: 'word-counter', title: 'Word & Character Counter', description: 'Count words, characters, sentences, paragraphs and reading time locally.', tag: 'Words', panel: 'case-lines', mode: 'stats', keywords: ['word counter'] },
  { slug: 'character-counter', title: 'Character Length & Byte Counter', description: 'Measure characters with/without spaces and UTF-8 byte length.', tag: 'Chars', panel: 'case-lines', mode: 'stats', keywords: ['character counter'] },
  { slug: 'reading-time', title: 'Reading & Speaking Time Estimator', description: 'Estimate silent reading time (200 wpm) and spoken presentation time (130 wpm).', tag: 'Read Time', panel: 'case-lines', mode: 'stats', keywords: ['reading time'] },
  { slug: 'text-analyzer', title: 'Full Text Complexity Analyzer', description: 'Inspect words, sentences, paragraphs, lines and reading time in one view.', tag: 'Analyzer', panel: 'case-lines', mode: 'stats', keywords: ['text analyzer'] },
  { slug: 'sentence-counter', title: 'Sentence Counter', description: 'Count sentences and average words per sentence locally.', tag: 'Sentences', panel: 'case-lines', mode: 'stats', keywords: ['sentence counter'] },
  { slug: 'paragraph-counter', title: 'Paragraph Counter', description: 'Count non-empty paragraphs across drafts.', tag: 'Paragraphs', panel: 'case-lines', mode: 'stats', keywords: ['paragraph counter'] },
  { slug: 'line-counter', title: 'Line Counter', description: 'Count total lines and non-empty lines locally.', tag: 'Lines', panel: 'case-lines', mode: 'stats', keywords: ['line counter'] },
  { slug: 'remove-duplicate-lines', title: 'Remove Duplicate Lines', description: 'Deduplicate repeated lines cleanly while preserving original line order.', tag: 'Dedupe', panel: 'case-lines', mode: 'dedupe-lines', keywords: ['remove duplicate lines'] },
  { slug: 'sort-lines', title: 'Sort Lines Alphabetically (A–Z / Z–A)', description: 'Sort lists, logs, or keywords alphabetically in one tap.', tag: 'Sort', panel: 'case-lines', mode: 'sort-lines', keywords: ['sort lines'] },
  { slug: 'reverse-lines', title: 'Reverse Line Order', description: 'Flip line order top-to-bottom cleanly in browser memory.', tag: 'Reverse', panel: 'case-lines', mode: 'reverse-lines', keywords: ['reverse lines'] },
  { slug: 'remove-empty-lines', title: 'Remove Blank / Empty Lines', description: 'Strip blank lines and whitespace-only rows from copied lists.', tag: 'No Blanks', panel: 'case-lines', mode: 'no-blanks', keywords: ['remove empty lines'] },
  { slug: 'shuffle-lines', title: 'Shuffle Text Lines (CSPRNG)', description: 'Randomly shuffle lines fairly using WebCrypto CSPRNG.', tag: 'Shuffle', panel: 'case-lines', mode: 'shuffle-lines', keywords: ['shuffle lines'] },
  { slug: 'line-numbers', title: 'Add Line Numbers to Text', description: 'Prepend aligned 1, 2, 3... line numbers to code or prose blocks.', tag: 'Line Nums', panel: 'case-lines', mode: 'line-numbers', keywords: ['line numbers'] },
  { slug: 'trim-whitespace', title: 'Trim Leading & Trailing Whitespace', description: 'Strip leading and trailing spaces/tabs cleanly from every line.', tag: 'Trim', panel: 'case-lines', mode: 'trim-lines', keywords: ['trim whitespace'] },
  { slug: 'remove-extra-spaces', title: 'Collapse Extra Spaces', description: 'Replace multiple consecutive spaces with single spaces cleanly.', tag: 'Clean Spaces', panel: 'case-lines', mode: 'collapse-spaces', keywords: ['remove extra spaces'] },
  { slug: 'text-cleaner', title: 'All-in-One Text Cleaner', description: 'Normalize whitespace, blank lines, quotes and formatting cleanly.', tag: 'Cleaner', panel: 'case-lines', mode: 'collapse-spaces', keywords: ['text cleaner'] },
  { slug: 'whitespace-visualizer', title: 'Invisible Whitespace Visualizer', description: 'Reveal hidden spaces (·), tabs (→), NBSPs and CRLF breaks visually.', tag: 'Whitespace', panel: 'case-lines', mode: 'whitespace-vis', keywords: ['whitespace visualizer'] },
  { slug: 'strip-html-tags', title: 'Strip HTML Tags to Plain Text', description: 'Remove HTML tags cleanly while preserving readable paragraph text.', tag: 'Strip HTML', panel: 'case-lines', mode: 'strip-html', keywords: ['strip html tags'] },
  { slug: 'extract-urls', title: 'Extract HTTP/HTTPS URLs', description: 'Pull all unique URLs out of pasted logs, HTML or articles.', tag: 'URLs', panel: 'case-lines', mode: 'extract-urls', keywords: ['extract urls'] },
  { slug: 'extract-emails', title: 'Extract Email Addresses', description: 'Extract unique valid email addresses cleanly locally.', tag: 'Emails', panel: 'case-lines', mode: 'extract-emails', keywords: ['extract emails'] },
  { slug: 'extract-hashtags', title: 'Extract Social #Hashtags', description: 'Pull unique #hashtags from social drafts or transcripts.', tag: '#Hashtags', panel: 'case-lines', mode: 'extract-hashtags', keywords: ['extract hashtags'] },
  { slug: 'extract-mentions', title: 'Extract @Mentions', description: 'List every @handle mentioned across posts or comments.', tag: '@Mentions', panel: 'case-lines', mode: 'extract-mentions', keywords: ['extract mentions'] },
  { slug: 'extract-numbers', title: 'Extract All Numbers', description: 'Parse integers and decimals cleanly into a one-per-line list.', tag: 'Numbers', panel: 'case-lines', mode: 'extract-numbers', keywords: ['extract numbers'] },
  { slug: 'extract-phone-numbers', title: 'Extract Phone Numbers', description: 'Identify formatted international and domestic phone numbers locally.', tag: 'Phones', panel: 'case-lines', mode: 'extract-phones', keywords: ['extract phone numbers'] },
  { slug: 'find-replace', title: 'Find & Replace (Plain or Regex)', description: 'Run live plain-text or case-insensitive / regex find and replace across text.', tag: 'Find/Replace', panel: 'find-replace', mode: 'find-replace', keywords: ['find replace'] },
  { slug: 'text-diff', title: 'Line-by-Line Text Diff Checker', description: 'Compare two text snippets side by side with exact line change markers.', tag: 'Text Diff', panel: 'markdown', mode: 'diff', keywords: ['text diff'] },
  { slug: 'latex-editor', title: 'LaTeX Math Equation Editor & PNG Exporter', description: 'Write LaTeX math with fractions, roots, integrals, and Greek symbols, preview live, and export SVG/PNG.', tag: 'LaTeX Math', panel: 'latex', keywords: ['latex editor', 'math formula renderer', 'latex to png'] },
  { slug: 'bionic-reading-converter', title: 'Bionic Reading & RSVP Speed Reader', description: 'Convert prose into bold-fixation Bionic Reading HTML and read at 200-800 WPM with RSVP ORP focus.', tag: 'Bionic / RSVP', panel: 'bionic', keywords: ['bionic reading', 'speed reader', 'rsvp reading'] },
  { slug: 'text-to-handwriting', title: 'Text-to-Handwriting Paper Generator', description: 'Render typed notes onto lined, dotted, or graph notebook paper in cursive ink and download high-res PNG.', tag: 'Handwriting', panel: 'handwriting', keywords: ['text to handwriting', 'handwritten note generator', 'lined paper png'] },
];

export const TEXT_TOOL_SPEC_MAP: Record<string, TextToolSpec> = Object.fromEntries(
  TEXT_TOOL_SPECS.map((s) => [s.slug, s])
);

export function sanitizeHtmlSubset(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*["']\s*javascript:[^"']*["']/gi, '$1="#"');
}

export function markdownToSanitizedHtml(md: string): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeMarkdownHref = (rawUrl: string, allowMailto: boolean) => {
    const clean = rawUrl.replace(/&quot;|&#39;/g, '').replace(/[\u0000-\u0020]/g, '').trim();
    if (!clean) return '#';
    if (clean.startsWith('/') || clean.startsWith('#')) return esc(clean);
    if (/^https?:\/\//i.test(clean)) return esc(clean);
    if (allowMailto && /^mailto:/i.test(clean)) return esc(clean);
    return '#';
  };

  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  let inCode = false;
  let inList = false;

  const formatInline = (txt: string) =>
    esc(txt)
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_m, alt: string, src: string) => {
        const safeSrc = safeMarkdownHref(src, false);
        return `<img alt="${alt}" src="${safeSrc}" />`;
      })
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_m, label: string, href: string) => {
        const safeHref = safeMarkdownHref(href, true);
        return `<a href="${safeHref}" rel="noopener noreferrer">${label}</a>`;
      })
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      if (!inCode) {
        inCode = true;
        htmlParts.push('<pre><code>');
      } else {
        inCode = false;
        htmlParts.push('</code></pre>');
      }
      continue;
    }
    if (inCode) {
      htmlParts.push(`${esc(line)}\n`);
      continue;
    }
    const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      const lvl = hMatch[1].length;
      const slug = hMatch[2].toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
      htmlParts.push(`<h${lvl} id="${slug}">${formatInline(hMatch[2])}</h${lvl}>`);
      continue;
    }
    if (/^[-*+]\s+/.test(line.trim())) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${formatInline(line.trim().replace(/^[-*+]\s+/, ''))}</li>`);
      continue;
    }
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
    if (line.trim().startsWith('> ')) {
      htmlParts.push(`<blockquote>${formatInline(line.trim().slice(2))}</blockquote>`);
    } else if (/^---+$/.test(line.trim())) {
      htmlParts.push('<hr />');
    } else if (line.trim()) {
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }
  if (inList) htmlParts.push('</ul>');
  if (inCode) htmlParts.push('</code></pre>');
  return sanitizeHtmlSubset(htmlParts.join('\n'));
}

export function formatMarkdownDocument(md: string): string {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inCode = false;
  let blankRun = 0;

  for (const raw of lines) {
    const trimmedRight = raw.replace(/[ \t]+$/g, '');
    if (trimmedRight.trim().startsWith('```')) {
      inCode = !inCode;
      blankRun = 0;
      out.push(trimmedRight.trim());
      continue;
    }
    if (inCode) {
      out.push(trimmedRight);
      continue;
    }
    if (!trimmedRight.trim()) {
      blankRun += 1;
      if (blankRun <= 1 && out.length > 0) out.push('');
      continue;
    }
    blankRun = 0;
    const h = trimmedRight.match(/^(#{1,6})([^\s#].*)$/);
    if (h) {
      out.push(`${h[1]} ${h[2].trim()}`);
      continue;
    }
    const ul = trimmedRight.match(/^(\s*)[*+]\s+(.*)$/);
    if (ul) {
      out.push(`${ul[1]}- ${ul[2].trim()}`);
      continue;
    }
    out.push(trimmedRight);
  }
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out.join('\n') + (out.length > 0 ? '\n' : '');
}

export function extractMarkdownToc(md: string): { level: number; text: string; anchor: string; markdownLine: string }[] {
  const counts = new Map<string, number>();
  const out: { level: number; text: string; anchor: string; markdownLine: string }[] = [];
  for (const line of md.split(/\r?\n/)) {
    const m = line.match(/^(#{1,6})\s+(.+)$/);
    if (!m) continue;
    const level = m[1].length;
    const text = m[2].trim();
    const base = text.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-');
    const seen = counts.get(base) ?? 0;
    counts.set(base, seen + 1);
    const anchor = seen > 0 ? `${base}-${seen}` : base;
    out.push({
      level,
      text,
      anchor,
      markdownLine: `${'  '.repeat(level - 1)}- [${text}](#${anchor})`,
    });
  }
  return out;
}

export function extractMarkdownLinks(md: string): { kind: 'link' | 'image'; label: string; url: string }[] {
  const out: { kind: 'link' | 'image'; label: string; url: string }[] = [];
  const re = /(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(md)) !== null) {
    out.push({
      kind: m[1] === '!' ? 'image' : 'link',
      label: m[2],
      url: m[3],
    });
  }
  return out;
}

export function simpleHtmlToMarkdown(html: string): string {
  return sanitizeHtmlSubset(html)
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl, inner) => `${'#'.repeat(Number(lvl))} ${inner.replace(/<[^>]+>/g, '').trim()}\n\n`)
    .replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
    .replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<\/?(p|div|section|ul|ol|br)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function findDuplicateWordsAndPhrases(text: string): {
  adjacentDoubles: { word: string; index: number }[];
  repeatedPhrases: { phrase: string; count: number }[];
} {
  const words = text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
  const adjacentDoubles: { word: string; index: number }[] = [];
  for (let i = 1; i < words.length; i += 1) {
    if (words[i] === words[i - 1]) {
      adjacentDoubles.push({ word: words[i], index: i });
    }
  }
  const ngrams = new Map<string, number>();
  for (let i = 0; i <= words.length - 3; i += 1) {
    const tri = `${words[i]} ${words[i + 1]} ${words[i + 2]}`;
    ngrams.set(tri, (ngrams.get(tri) ?? 0) + 1);
  }
  const repeatedPhrases = [...ngrams.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([phrase, count]) => ({ phrase, count }));

  return { adjacentDoubles, repeatedPhrases };
}

export function redactPiiInText(
  text: string,
  options?: { emails?: boolean; phones?: boolean; cards?: boolean; ips?: boolean; customTerms?: string[] }
): { redactedText: string; redactionCount: number } {
  let out = text;
  let redactionCount = 0;
  const sub = (re: RegExp, label: string) => {
    out = out.replace(re, () => {
      redactionCount += 1;
      return `[REDACTED ${label}]`;
    });
  };
  if (options?.emails ?? true) sub(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, 'EMAIL');
  if (options?.cards ?? true) sub(/\b(?:\d[ -]*?){13,16}\b/g, 'CARD');
  if (options?.phones ?? true) sub(/(?:\+\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}\b/g, 'PHONE');
  if (options?.ips ?? true) sub(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, 'IP');
  (options?.customTerms ?? []).filter(Boolean).forEach((term) => {
    const escTerm = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    sub(new RegExp(`\\b${escTerm}\\b`, 'gi'), 'TERM');
  });
  return { redactedText: out, redactionCount };
}

const ASCII_UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const ASCII_LOWER = 'abcdefghijklmnopqrstuvwxyz';
const ASCII_DIGITS = '0123456789';

function mapAlphabet(
  input: string,
  upperOut: string[],
  lowerOut: string[],
  digitOut?: string[]
): string {
  return Array.from(input, (ch) => {
    const ui = ASCII_UPPER.indexOf(ch);
    if (ui >= 0 && upperOut[ui]) return upperOut[ui];
    const li = ASCII_LOWER.indexOf(ch);
    if (li >= 0 && lowerOut[li]) return lowerOut[li];
    const di = ASCII_DIGITS.indexOf(ch);
    if (digitOut && di >= 0 && digitOut[di]) return digitOut[di];
    return ch;
  }).join('');
}

function unicodeRangeArray(startUpper: number, startLower: number, startDigit?: number) {
  const u = Array.from({ length: 26 }, (_, i) => String.fromCodePoint(startUpper + i));
  const l = Array.from({ length: 26 }, (_, i) => String.fromCodePoint(startLower + i));
  const d = startDigit ? Array.from({ length: 10 }, (_, i) => String.fromCodePoint(startDigit + i)) : undefined;
  return { u, l, d };
}

const SMALL_CAPS_MAP: Record<string, string> = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ',
  k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ',
  u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
};

const UPSIDE_DOWN_MAP: Record<string, string> = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ',
  k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ',
  u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: 'ᗺ', C: 'Ɔ', D: 'ᗡ', E: 'Ǝ', F: 'Ⅎ', G: 'פ', H: 'H', I: 'I', J: 'ſ',
  K: 'ʞ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ό', R: 'ᴚ', S: 'S', T: '┴',
  U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6', '0': '0',
};

const FANCY_REVERSE_MAP = new Map<string, string>();

export function generate30FancyTextStyles(input: string): { name: string; output: string }[] {
  const mathRanges: { name: string; startU: number; startL: number; startD?: number }[] = [
    { name: 'Bold Serif', startU: 0x1d400, startL: 0x1d41a, startD: 0x1d7ce },
    { name: 'Italic Serif', startU: 0x1d434, startL: 0x1d44e },
    { name: 'Bold Italic Serif', startU: 0x1d468, startL: 0x1d482 },
    { name: 'Script Cursive', startU: 0x1d49c, startL: 0x1d4b6 },
    { name: 'Bold Script', startU: 0x1d4d0, startL: 0x1d4ea },
    { name: 'Fraktur Gothic', startU: 0x1d504, startL: 0x1d51e },
    { name: 'Double-Struck', startU: 0x1d538, startL: 0x1d552, startD: 0x1d7d8 },
    { name: 'Bold Fraktur', startU: 0x1d56c, startL: 0x1d586 },
    { name: 'Sans Serif', startU: 0x1d5a0, startL: 0x1d5ba, startD: 0x1d7e2 },
    { name: 'Bold Sans', startU: 0x1d5d4, startL: 0x1d5ee, startD: 0x1d7ec },
    { name: 'Italic Sans', startU: 0x1d608, startL: 0x1d622 },
    { name: 'Bold Italic Sans', startU: 0x1d63c, startL: 0x1d656 },
    { name: 'Monospace', startU: 0x1d670, startL: 0x1d68a, startD: 0x1d7f6 },
    { name: 'Fullwidth', startU: 0xff21, startL: 0xff41, startD: 0xff10 },
    { name: 'Circled Bubbles', startU: 0x24b6, startL: 0x24d0 },
    { name: 'Squared Boxes', startU: 0x1f130, startL: 0x1f130 },
    { name: 'Negative Circled', startU: 0x1f150, startL: 0x1f150 },
    { name: 'Negative Squared', startU: 0x1f170, startL: 0x1f170 },
    { name: 'Parenthesized', startU: 0x1f110, startL: 0x249c },
    { name: 'Regional Indicators', startU: 0x1f1e6, startL: 0x1f1e6 },
  ];

  const styles: { name: string; output: string }[] = mathRanges.map((r) => {
    const tbl = unicodeRangeArray(r.startU, r.startL, r.startD);
    return { name: r.name, output: mapAlphabet(input, tbl.u, tbl.l, tbl.d) };
  });

  const combine = (mark: string) =>
    Array.from(input, (c) => (c === ' ' ? ' ' : `${c}${mark}`)).join('');

  styles.push(
    { name: 'Small Caps', output: Array.from(input, (c) => SMALL_CAPS_MAP[c.toLowerCase()] ?? c).join('') },
    { name: 'Upside Down', output: Array.from(input, (c) => UPSIDE_DOWN_MAP[c] ?? c).reverse().join('') },
    { name: 'Strikethrough', output: combine('\u0336') },
    { name: 'Double Underline', output: combine('\u0333') },
    { name: 'Single Underline', output: combine('\u0332') },
    { name: 'Slash Through', output: combine('\u0338') },
    { name: 'Overline', output: combine('\u0305') },
    { name: 'Wide Spaced', output: Array.from(input).join(' ') },
    { name: 'Brackets [a]', output: input.split(/\s+/).map((w) => `[${w}]`).join(' ') },
    { name: 'Stars ★ a ★', output: `★ ${input} ★` }
  );

  return styles;
}

(function initFancyReverseMap() {
  const sampleUpper = ASCII_UPPER;
  const sampleLower = ASCII_LOWER;
  generate30FancyTextStyles(sampleUpper).slice(0, 20).forEach((st) => {
    Array.from(st.output).forEach((ch, idx) => {
      if (ASCII_UPPER[idx] && ch !== ASCII_UPPER[idx]) FANCY_REVERSE_MAP.set(ch, ASCII_UPPER[idx]);
    });
  });
  generate30FancyTextStyles(sampleLower).slice(0, 20).forEach((st) => {
    Array.from(st.output).forEach((ch, idx) => {
      if (ASCII_LOWER[idx] && ch !== ASCII_LOWER[idx]) FANCY_REVERSE_MAP.set(ch, ASCII_LOWER[idx]);
    });
  });
  Object.entries(SMALL_CAPS_MAP).forEach(([ascii, sym]) => FANCY_REVERSE_MAP.set(sym, ascii));
})();

export function fancyUnicodeToPlainText(stylized: string): string {
  const strippedMarks = stylized.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  return Array.from(strippedMarks, (ch) => FANCY_REVERSE_MAP.get(ch) ?? ch).join('');
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const LATEX_SYMBOLS: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
  sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  sum: '∑', prod: '∏', int: '∫', oint: '∮', infty: '∞', partial: '∂', nabla: '∇',
  pm: '±', mp: '∓', times: '×', div: '÷', cdot: '·', ast: '∗', star: '⋆',
  leq: '≤', le: '≤', geq: '≥', ge: '≥', neq: '≠', ne: '≠', approx: '≈', equiv: '≡', sim: '∼',
  to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', cup: '∪', cap: '∩', forall: '∀', exists: '∃',
  therefore: '∴', because: '∵', angle: '∠', deg: '°', prime: '′', cdots: '⋯', ldots: '…',
};

function readBracedGroup(src: string, start: number): { content: string; nextIndex: number } {
  if (src[start] !== '{') {
    const ch = src[start] ?? '';
    return { content: ch, nextIndex: start + (ch ? 1 : 0) };
  }
  let depth = 0;
  let i = start;
  while (i < src.length) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        return { content: src.slice(start + 1, i), nextIndex: i + 1 };
      }
    }
    i += 1;
  }
  return { content: src.slice(start + 1), nextIndex: src.length };
}

export function renderLatexToCleanHtml(tex: string, depth = 0): string {
  if (depth > 8) return escapeHtml(tex);
  let out = '';
  let i = 0;
  const s = tex.trim();
  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') {
      const cmdMatch = s.slice(i + 1).match(/^([A-Za-z]+|[{}$%&_# ])/);
      if (!cmdMatch) {
        out += '\\';
        i += 1;
        continue;
      }
      const cmd = cmdMatch[1];
      i += 1 + cmd.length;
      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        while (s[i] === ' ') i += 1;
        const num = readBracedGroup(s, i);
        i = num.nextIndex;
        while (s[i] === ' ') i += 1;
        const den = readBracedGroup(s, i);
        i = den.nextIndex;
        out += `<span style="display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;margin:0 0.2em;line-height:1.15;"><span style="border-bottom:1px solid currentColor;padding:0 0.25em 0.1em;">${renderLatexToCleanHtml(num.content, depth + 1)}</span><span style="padding:0.1em 0.25em 0;">${renderLatexToCleanHtml(den.content, depth + 1)}</span></span>`;
      } else if (cmd === 'sqrt') {
        let rootIdx = '';
        if (s[i] === '[') {
          const closeIdx = s.indexOf(']', i + 1);
          if (closeIdx > i) {
            rootIdx = s.slice(i + 1, closeIdx);
            i = closeIdx + 1;
          }
        }
        while (s[i] === ' ') i += 1;
        const inner = readBracedGroup(s, i);
        i = inner.nextIndex;
        const prefix = rootIdx ? `<sup style="font-size:0.65em;margin-right:1px;">${renderLatexToCleanHtml(rootIdx, depth + 1)}</sup>` : '';
        out += `${prefix}<span style="display:inline-flex;align-items:baseline;"><span>√</span><span style="border-top:1px solid currentColor;padding:0.05em 0.2em 0;">${renderLatexToCleanHtml(inner.content, depth + 1)}</span></span>`;
      } else if (cmd === 'text' || cmd === 'mathrm' || cmd === 'mathbf') {
        while (s[i] === ' ') i += 1;
        const inner = readBracedGroup(s, i);
        i = inner.nextIndex;
        const style = cmd === 'mathbf' ? 'font-weight:700;font-style:normal;' : 'font-style:normal;';
        out += `<span style="${style}">${escapeHtml(inner.content)}</span>`;
      } else if (cmd === 'hat' || cmd === 'bar' || cmd === 'vec') {
        while (s[i] === ' ') i += 1;
        const inner = readBracedGroup(s, i);
        i = inner.nextIndex;
        const accent = cmd === 'hat' ? '\u0302' : cmd === 'vec' ? '\u20D7' : '\u0304';
        out += `<span>${renderLatexToCleanHtml(inner.content, depth + 1)}${accent}</span>`;
      } else if (cmd === 'left' || cmd === 'right') {
        // pass next delimiter character verbatim
      } else if (cmd === 'lim' || cmd === 'sin' || cmd === 'cos' || cmd === 'tan' || cmd === 'log' || cmd === 'ln' || cmd === 'exp' || cmd === 'max' || cmd === 'min') {
        out += `<span style="font-style:normal;margin:0 0.1em;">${cmd}</span>`;
      } else if (LATEX_SYMBOLS[cmd]) {
        const isLargeOp = cmd === 'sum' || cmd === 'prod' || cmd === 'int' || cmd === 'oint';
        out += isLargeOp ? `<span style="font-size:1.35em;vertical-align:middle;margin:0 0.08em;">${LATEX_SYMBOLS[cmd]}</span>` : LATEX_SYMBOLS[cmd];
      } else if (cmd === ' ') {
        out += '&nbsp;';
      } else {
        out += escapeHtml(cmd);
      }
      continue;
    }

    if (ch === '^' || ch === '_') {
      const tag = ch === '^' ? 'sup' : 'sub';
      i += 1;
      while (s[i] === ' ') i += 1;
      const grp = readBracedGroup(s, i);
      i = grp.nextIndex;
      out += `<${tag} style="font-size:0.72em;">${renderLatexToCleanHtml(grp.content, depth + 1)}</${tag}>`;
      continue;
    }

    if (ch === '{') {
      const grp = readBracedGroup(s, i);
      i = grp.nextIndex;
      out += renderLatexToCleanHtml(grp.content, depth + 1);
      continue;
    }

    if (ch === '}') {
      i += 1;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }
  return out;
}

export function toBionicReadingHtml(text: string, fixationRatio = 0.5): string {
  const ratio = Math.min(0.75, Math.max(0.25, fixationRatio));
  return text
    .split(/(\r?\n)/)
    .map((segment) => {
      if (segment === '\n' || segment === '\r\n') return '<br />';
      return segment
        .split(/(\s+)/)
        .map((token) => {
          if (!token || /^\s+$/.test(token)) return token;
          const m = token.match(/^([^A-Za-z0-9]*)([A-Za-z0-9'-]+)([^A-Za-z0-9]*)$/);
          if (!m) return escapeHtml(token);
          const [, lead, word, trail] = m;
          const boldCount = word.length <= 2 ? 1 : Math.max(1, Math.ceil(word.length * ratio));
          const head = escapeHtml(word.slice(0, boldCount));
          const tail = escapeHtml(word.slice(boldCount));
          return `${escapeHtml(lead)}<strong>${head}</strong>${tail}${escapeHtml(trail)}`;
        })
        .join('');
    })
    .join('');
}
