import { PDFDocument, PageSizes, StandardFonts, rgb } from 'pdf-lib';
import {
  BUSINESS_DOC_EXT_TITLES,
  type ExtendedBusinessDocKind,
} from './pdf-ext-catalog.ts';
export { BUSINESS_DOC_EXT_TITLES, type ExtendedBusinessDocKind };

export interface BusinessDocLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ExtendedBusinessDocPayload {
  kind: ExtendedBusinessDocKind;
  docNumber: string;
  issueDate: string;
  fromName: string;
  fromDetails: string;
  toName: string;
  toDetails: string;
  currencySymbol: string;
  taxPct: number;
  notes: string;
  items: BusinessDocLineItem[];
}

export async function renderExtendedBusinessDocPdf(
  payload: ExtendedBusinessDocPayload
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage(PageSizes.A4);
  const { width, height } = page.getSize();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const meta = BUSINESS_DOC_EXT_TITLES[payload.kind];

  const draw = (text: string, x: number, y: number, size = 10, bold = false, color = rgb(0.1, 0.12, 0.16)) => {
    page.drawText(text, { x, y, size, font: bold ? fontBold : fontRegular, color });
  };

  draw(meta.title.toUpperCase(), 48, height - 56, 20, true, rgb(0.12, 0.25, 0.56));
  draw(`#${payload.docNumber}   Date: ${payload.issueDate}`, 48, height - 76, 10, false, rgb(0.35, 0.38, 0.45));

  draw('FROM', 48, height - 115, 8.5, true, rgb(0.45, 0.48, 0.54));
  draw(payload.fromName, 48, height - 130, 11, true);
  draw(payload.fromDetails.slice(0, 72), 48, height - 145, 9.5);

  draw('TO', 320, height - 115, 8.5, true, rgb(0.45, 0.48, 0.54));
  draw(payload.toName, 320, height - 130, 11, true);
  draw(payload.toDetails.slice(0, 72), 320, height - 145, 9.5);

  let y = height - 195;
  page.drawRectangle({ x: 48, y: y - 6, width: width - 96, height: 22, color: rgb(0.94, 0.96, 0.99) });
  draw('Item / Description', 56, y, 9.5, true);
  draw(payload.kind === 'invoice-hours' ? 'Hours' : 'Qty', 340, y, 9.5, true);
  if (!meta.hidePrices) {
    draw(payload.kind === 'invoice-hours' ? 'Rate' : 'Unit', 405, y, 9.5, true);
    draw('Amount', 485, y, 9.5, true);
  }
  y -= 26;

  let subtotal = 0;
  for (const item of payload.items.slice(0, 22)) {
    const lineTotal = item.quantity * item.unitPrice;
    subtotal += lineTotal;
    draw(item.description.slice(0, 48), 56, y, 9.5);
    draw(String(item.quantity), 340, y, 9.5);
    if (!meta.hidePrices) {
      draw(`${payload.currencySymbol}${item.unitPrice.toFixed(2)}`, 405, y, 9.5);
      draw(`${payload.currencySymbol}${lineTotal.toFixed(2)}`, 485, y, 9.5);
    }
    y -= 20;
  }

  if (!meta.hidePrices) {
    const taxAmt = subtotal * (payload.taxPct / 100);
    const total = subtotal + taxAmt;
    y -= 14;
    draw(`Subtotal: ${payload.currencySymbol}${subtotal.toFixed(2)}`, 415, y, 10);
    y -= 16;
    draw(`Tax (${payload.taxPct}%): ${payload.currencySymbol}${taxAmt.toFixed(2)}`, 415, y, 10);
    y -= 20;
    draw(`Total: ${payload.currencySymbol}${total.toFixed(2)}`, 415, y, 12, true, rgb(0.12, 0.25, 0.56));
  }

  if (payload.notes.trim()) {
    draw(`Notes: ${payload.notes.slice(0, 95)}`, 48, 56, 9, false, rgb(0.4, 0.44, 0.5));
  }

  return doc.save();
}
