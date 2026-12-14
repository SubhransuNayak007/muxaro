export type ExtendedBusinessDocKind =
  | 'expense-report'
  | 'packing-slip'
  | 'purchase-order'
  | 'proforma-invoice'
  | 'credit-note'
  | 'invoice-hours'
  | 'bill-generator';

export const BUSINESS_DOC_EXT_TITLES: Record<
  ExtendedBusinessDocKind,
  { title: string; badge: string; hidePrices?: boolean }
> = {
  'expense-report': { title: 'Expense Report', badge: 'Reimbursement' },
  'packing-slip': { title: 'Packing Slip', badge: 'Shipment', hidePrices: true },
  'purchase-order': { title: 'Purchase Order', badge: 'Procurement' },
  'proforma-invoice': { title: 'Proforma Invoice', badge: 'Customs & Quote' },
  'credit-note': { title: 'Credit Note', badge: 'Refund / Adjustment' },
  'invoice-hours': { title: 'Timesheet Invoice', badge: 'Hours × Rate' },
  'bill-generator': { title: 'Customer Bill', badge: 'Quick Bill' },
};

export interface PdfExtToolSpec {
  slug: string;
  title: string;
  description: string;
  tag: string;
  mode:
    | 'bates'
    | 'n-up'
    | 'booklet'
    | 'interleave'
    | 'odd-even'
    | 'duplicate'
    | 'margins'
    | 'resize'
    | 'date'
    | 'analyzer'
    | 'pdf-to-html'
    | 'presentation'
    | 'screenshot'
    | 'attachments'
    | 'word-counter'
    | 'restrict'
    | 'change-password'
    | 'compress-kb'
    | 'cbz-to-pdf'
    | 'pdf-to-epub'
    | 'pdf-to-images-batch'
    | 'pdf-dark-mode'
    | 'pdf-grayscale'
    | 'pdf-scan-enhance'
    | 'pdf-bookmarks'
    | 'business';
  businessKind?: ExtendedBusinessDocKind;
}

export const PDF_EXTRA_TOOL_SPECS: ReadonlyArray<PdfExtToolSpec> = [
  { slug: 'pdf-bates', title: 'Bates Numbering Stamp', description: 'Apply sequential legal Bates identifiers (e.g., ACME-000001) across pages.', tag: 'Bates', mode: 'bates' },
  { slug: 'pdf-n-up', title: 'N-up Pages per Sheet', description: 'Impose 2, 4, 6, 9 or 16 pages per sheet to condense handouts.', tag: 'N-up', mode: 'n-up' },
  { slug: 'pdf-booklet', title: 'PDF Booklet Imposition', description: 'Arrange pages onto folding 2-up landscape spreads for saddle-stitch booklets.', tag: 'Booklet', mode: 'booklet' },
  { slug: 'pdf-interleave', title: 'Interleave Front & Back Scans', description: 'Merge simplex front and back scan PDFs cleanly in alternating order.', tag: 'Duplex', mode: 'interleave' },
  { slug: 'pdf-extract-odd-even', title: 'Extract Odd or Even Pages', description: 'Separate odd or even pages from double-sided PDF scans.', tag: 'Odd / Even', mode: 'odd-even' },
  { slug: 'pdf-duplicate', title: 'Duplicate PDF Pages', description: 'Clone selected page numbers inside any PDF document.', tag: 'Duplicate', mode: 'duplicate' },
  { slug: 'pdf-margins', title: 'Add Binding Margins', description: 'Add extra white space around every PDF page for binding or notes.', tag: 'Margins', mode: 'margins' },
  { slug: 'pdf-resize', title: 'Resize PDF Page Sizes', description: 'Normalize pages proportionally to A4, Letter, A3, A5 or Legal.', tag: 'Resize', mode: 'resize' },
  { slug: 'pdf-add-date', title: 'Stamp Date on PDF', description: 'Add today’s or a custom date stamp to every page.', tag: 'Date Stamp', mode: 'date' },
  { slug: 'pdf-size-analyzer', title: 'PDF Size, Font & Structure Analyzer', description: 'Inspect PDF header version, paper sizes, media/crop boxes and font/image counts.', tag: 'Inspect', mode: 'analyzer' },
  { slug: 'pdf-to-html', title: 'PDF Text to Semantic HTML', description: 'Turn extracted PDF page text into clean semantic HTML5 markup.', tag: 'PDF → HTML', mode: 'pdf-to-html' },
  { slug: 'pdf-presentation', title: 'PDF Slide Deck Mode', description: 'Preview PDF pages cleanly in keyboard-navigable full-screen slide mode.', tag: 'Slides', mode: 'presentation' },
  { slug: 'pdf-screenshot', title: 'PDF Region Screenshot', description: 'Render any PDF page at crisp resolution and crop or capture any region to PNG.', tag: 'Capture', mode: 'screenshot' },
  { slug: 'pdf-attachments', title: 'Extract PDF Embedded Attachments', description: 'Inspect and download embedded /Filespec attachments packaged inside any PDF.', tag: 'Attachments', mode: 'attachments' },
  { slug: 'pdf-word-counter', title: 'PDF Word & Reading-Time Counter', description: 'Count words, characters and estimated reading time per PDF page locally.', tag: 'Word Count', mode: 'word-counter' },
  { slug: 'pdf-restrict', title: 'Restrict PDF Permissions', description: 'Lock PDF printing, text copying, annotations, and editing with 256-bit encryption.', tag: 'Permissions', mode: 'restrict' },
  { slug: 'pdf-change-password', title: 'Change PDF Password', description: 'Unlock an encrypted PDF with its current password and re-seal it with a new one.', tag: 'Re-encrypt', mode: 'change-password' },
  { slug: 'pdf-to-png', title: 'PDF Pages to PNG Images (Batch ZIP)', description: 'Render any or all PDF pages to crisp PNG at 72/150/300 DPI locally and download ZIP or PNG.', tag: 'PDF → PNG', mode: 'pdf-to-images-batch' },
  { slug: 'pdf-to-webp', title: 'PDF Pages to WebP Images (Batch ZIP)', description: 'Render any or all PDF pages to lightweight WebP at custom DPI & quality locally in browser memory.', tag: 'PDF → WebP', mode: 'pdf-to-images-batch' },
  { slug: 'pdf-version', title: 'PDF Header Version Checker', description: 'Inspect exact %PDF header version, encryption flags and producer tags locally.', tag: 'PDF Version', mode: 'analyzer' },
  { slug: 'pdf-fonts', title: 'PDF Embedded Fonts Counter', description: 'Count embedded /Font objects and structural resources inside PDFs.', tag: 'PDF Fonts', mode: 'analyzer' },
  { slug: 'pdf-color-space', title: 'PDF Image & Object Inspector', description: 'Inspect PDF image XObjects, annotations and media boxes locally.', tag: 'Objects', mode: 'analyzer' },
  { slug: 'pdf-structure', title: 'PDF Cross-Reference & Structure Audit', description: 'Audit PDF total object counts, embedded files and metadata.', tag: 'Structure', mode: 'analyzer' },
  { slug: 'pdf-page-counter', title: 'PDF Page Count & Orientation Audit', description: 'Verify total page count and per-page Portrait/Landscape layout.', tag: 'Page Count', mode: 'analyzer' },
  { slug: 'pdf-page-dimensions', title: 'PDF Page Dimensions (pt & Paper)', description: 'Measure exact MediaBox and CropBox points and A4/Letter matches per page.', tag: 'Dimensions', mode: 'analyzer' },
  { slug: 'compress-pdf-to-kb', title: 'Compress PDF to Exact KB', description: 'Optimize PDF page streams and JPEG quality locally to fit under 100 KB, 200 KB, or 500 KB.', tag: 'Target KB', mode: 'compress-kb' },
  { slug: 'cbz-to-pdf', title: 'CBZ Comic Archive to PDF', description: 'Convert .cbz / .zip comic image archives cleanly into an ordered PDF document.', tag: 'CBZ → PDF', mode: 'cbz-to-pdf' },
  { slug: 'pdf-to-epub', title: 'PDF to EPUB 3 Ebook', description: 'Convert PDF text pages into a valid reflowable EPUB 3 ebook locally.', tag: 'PDF → EPUB', mode: 'pdf-to-epub' },
  { slug: 'pdf-dark-mode', title: 'PDF to Dark Mode & Night Reader', description: 'Convert bright white PDFs into night-friendly dark pages locally with saturation-aware photo preservation, Okular color mapping, split preview, and searchable export.', tag: 'Dark Mode', mode: 'pdf-dark-mode' },
  { slug: 'pdf-grayscale', title: 'Convert PDF to Black & White Grayscale', description: 'Strip color channels from PDF pages locally to save printer ink and shrink file size.', tag: 'Grayscale', mode: 'pdf-grayscale' },
  { slug: 'pdf-scan-enhance', title: 'PDF Scan Cleaner & Contrast Booster', description: 'Whiten yellowed paper shadows and sharpen scanned PDFs cleanly inside browser memory.', tag: 'Scan Clean', mode: 'pdf-scan-enhance' },
  { slug: 'pdf-bookmarks', title: 'PDF Bookmarks / Table of Contents Editor', description: 'Add and embed clickable /Outlines chapter bookmarks into any PDF document locally.', tag: 'Bookmarks', mode: 'pdf-bookmarks' },
  ...((Object.keys(BUSINESS_DOC_EXT_TITLES) as ExtendedBusinessDocKind[]).map((kind) => ({
    slug: kind,
    title: BUSINESS_DOC_EXT_TITLES[kind].title,
    description: `Generate crisp printable ${BUSINESS_DOC_EXT_TITLES[kind].title} PDFs cleanly in browser memory.`,
    tag: BUSINESS_DOC_EXT_TITLES[kind].badge,
    mode: 'business' as const,
    businessKind: kind,
  }))),
];

export const PDF_EXTRA_SPEC_MAP: Record<string, PdfExtToolSpec> = Object.fromEntries(
  PDF_EXTRA_TOOL_SPECS.map((s) => [s.slug, s])
);
