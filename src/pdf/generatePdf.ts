import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import {
  formatBps,
  formatCurrency,
  formatMinorAmount,
  formatQtyMilli,
} from '../domain/money.ts';
import { buildPdfFilename } from '../domain/samples.ts';
import type { DocumentTotals, InvoiceDocument, Locale, PartyInfo } from '../domain/types.ts';
import { getDocCopy } from '../i18n.ts';

export const A4_WIDTH = 595.28;
export const A4_HEIGHT = 841.89;
const MARGIN_X = 40;
const CONTENT_WIDTH = A4_WIDTH - MARGIN_X * 2; // 515.28
const TOP_START_Y = A4_HEIGHT - 36;
const FOOTER_SAFE_Y = 66;

export interface PdfFontSet {
  regular: Uint8Array;
  bold: Uint8Array;
  monoRegular?: Uint8Array;
  monoBold?: Uint8Array;
}

export type FontProvider = () => Promise<PdfFontSet>;

export interface PdfPartyViewModel {
  heading: string;
  name: string;
  taxIdLine: string | null;
  addressLines: string[];
  emailLine: string | null;
  phoneLine: string | null;
  bankName: string | null;
  ibanLabel: string | null;
  ibanValue: string | null;
  swiftLine: string | null;
  bankLines: string[];
}

export interface PdfLineRow {
  index: string;
  description: string;
  qty: string;
  unit: string;
  unitPrice: string;
  discount: string;
  vatRate: string;
  lineNet: string;
}

export interface PdfVatRow {
  vatRate: string;
  netBeforeDiscount: string;
  docDiscount: string;
  net: string;
  vatAmount: string;
  gross: string;
}

export interface PdfViewModel {
  docLocale: Locale;
  filename: string;
  title: string;
  badge: string;
  number: string;
  metaRows: Array<{ label: string; value: string }>;
  seller: PdfPartyViewModel;
  buyer: PdfPartyViewModel;
  tableHeaders: {
    index: string;
    description: string;
    qty: string;
    unit: string;
    unitPrice: string;
    discount: string;
    vatRate: string;
    lineNet: string;
  };
  rows: PdfLineRow[];
  emptyItemsText: string;
  vatSummaryTitle: string;
  vatHeaders: {
    rate: string;
    netBeforeDiscount: string;
    docDiscount: string;
    net: string;
    vatAmount: string;
    gross: string;
  };
  vatRows: PdfVatRow[];
  hasDocDiscount: boolean;
  hasLineDiscount: boolean;
  summary: {
    subtotalLabel: string;
    subtotalValue: string;
    lineDiscountsLabel: string;
    lineDiscountsValue: string;
    globalDiscountLabel: string;
    globalDiscountValue: string;
    totalNetLabel: string;
    totalNetValue: string;
    totalVatLabel: string;
    totalVatValue: string;
    totalDueLabel: string;
    totalDueValue: string;
  };
  paymentMethodLabel: string;
  paymentMethodValue: string | null;
  notesLabel: string;
  notesLines: string[];
  disclaimerLabel: string;
  disclaimer: string;
  footerLeft: string;
  pageLabel: (current: number, total: number) => string;
}

function buildPartyViewModel(
  heading: string,
  party: PartyInfo,
  copy: ReturnType<typeof getDocCopy>,
  includeBank: boolean,
): PdfPartyViewModel {
  const bankName = includeBank && party.bankName.trim() ? party.bankName.trim() : null;
  const ibanValue = includeBank && party.iban.trim() ? party.iban.trim() : null;
  const ibanLabel = ibanValue ? `${copy.iban}:` : null;
  const swiftLine = includeBank && party.swift.trim() ? `${copy.swift}: ${party.swift.trim()}` : null;

  const bankLines: string[] = [];
  if (bankName) bankLines.push(bankName);
  if (ibanLabel && ibanValue) {
    bankLines.push(ibanLabel);
    bankLines.push(ibanValue);
  }
  if (swiftLine) bankLines.push(swiftLine);

  const addressLines = party.address
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  return {
    heading,
    name: party.name.trim() || '—',
    taxIdLine: party.taxId.trim() ? `${copy.taxId}: ${party.taxId.trim()}` : null,
    addressLines,
    emailLine: party.email.trim() ? `${copy.email}: ${party.email.trim()}` : null,
    phoneLine: party.phone.trim() ? `${copy.phone}: ${party.phone.trim()}` : null,
    bankName,
    ibanLabel,
    ibanValue,
    swiftLine,
    bankLines,
  };
}

/**
 * Pure, testable view-model builder run before any PDF drawing.
 * Uses strictly pdfSafe ASCII spaces to avoid missing-glyph boxes in embedded fonts.
 */
export function buildPdfViewModel(doc: InvoiceDocument, totals: DocumentTotals): PdfViewModel {
  const copy = getDocCopy(doc.docLocale);
  const pdfSafe = { pdfSafe: true } as const;
  const hasDocDiscount = doc.docDiscountBps > 0 && totals.totalDocDiscountMinor > 0;
  const hasLineDiscount = totals.totalLineDiscountMinor > 0;

  const rows: PdfLineRow[] = doc.items.map((item, idx) => {
    const calc = totals.lines[idx];
    return {
      index: String(idx + 1),
      description: item.description.trim() || '—',
      qty: formatQtyMilli(item.qtyMilli, doc.docLocale, pdfSafe),
      unit: item.unit.trim() || '—',
      unitPrice: formatMinorAmount(item.unitPriceMinor, doc.docLocale, pdfSafe),
      discount: item.discountBps > 0 ? formatBps(item.discountBps, doc.docLocale) : '—',
      vatRate: copy.vatRateShort[item.vatRate],
      lineNet: formatMinorAmount(calc ? calc.lineNetMinor : 0, doc.docLocale, pdfSafe),
    };
  });

  const vatRows: PdfVatRow[] = totals.vatGroups.map((group) => ({
    vatRate: copy.vatRateShort[group.vatRate],
    netBeforeDiscount: formatMinorAmount(group.groupNetBeforeDocDiscountMinor, doc.docLocale, pdfSafe),
    docDiscount:
      group.groupDocDiscountMinor > 0
        ? `-${formatMinorAmount(group.groupDocDiscountMinor, doc.docLocale, pdfSafe)}`
        : formatMinorAmount(0, doc.docLocale, pdfSafe),
    net: formatMinorAmount(group.groupNetMinor, doc.docLocale, pdfSafe),
    vatAmount: formatMinorAmount(group.groupVatMinor, doc.docLocale, pdfSafe),
    gross: formatMinorAmount(group.groupGrossMinor, doc.docLocale, pdfSafe),
  }));

  const notesLines = doc.notes
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l, idx, arr) => l.length > 0 || (idx > 0 && idx < arr.length - 1));

  return {
    docLocale: doc.docLocale,
    filename: buildPdfFilename(doc),
    title: copy.typeTitle[doc.type],
    badge: copy.typeBadge[doc.type],
    number: doc.number.trim() || '—',
    metaRows: [
      { label: copy.issueDate, value: doc.issueDate || '—' },
      { label: copy.dueDate[doc.type], value: doc.dueDate || '—' },
      { label: copy.currency, value: doc.currency },
    ],
    seller: buildPartyViewModel(copy.seller, doc.seller, copy, doc.showBankDetails),
    buyer: buildPartyViewModel(copy.buyer, doc.buyer, copy, false),
    tableHeaders: {
      index: copy.colNo,
      description: copy.colDescription,
      qty: copy.colQty,
      unit: copy.colUnit,
      unitPrice: copy.colUnitPrice,
      discount: copy.colDiscount,
      vatRate: copy.colVat,
      lineNet: copy.colNet,
    },
    rows,
    emptyItemsText: copy.emptyItems,
    vatSummaryTitle: copy.vatSummaryTitle,
    vatHeaders: {
      rate: copy.vatRateCol,
      netBeforeDiscount: copy.netBeforeDiscountCol,
      docDiscount: copy.docDiscountCol,
      net: copy.netCol,
      vatAmount: copy.vatAmountCol,
      gross: copy.grossCol,
    },
    vatRows,
    hasDocDiscount,
    hasLineDiscount,
    summary: {
      subtotalLabel: copy.subtotalNet,
      subtotalValue: formatCurrency(totals.subtotalNetBeforeDocDiscountMinor, doc.currency, doc.docLocale, pdfSafe),
      lineDiscountsLabel: copy.lineDiscountsInfo,
      lineDiscountsValue: `-${formatCurrency(totals.totalLineDiscountMinor, doc.currency, doc.docLocale, pdfSafe)}`,
      globalDiscountLabel: `${copy.globalDiscountLabel} (${formatBps(doc.docDiscountBps, doc.docLocale)})`,
      globalDiscountValue: `-${formatCurrency(totals.totalDocDiscountMinor, doc.currency, doc.docLocale, pdfSafe)}`,
      totalNetLabel: copy.totalNet,
      totalNetValue: formatCurrency(totals.totalNetMinor, doc.currency, doc.docLocale, pdfSafe),
      totalVatLabel: copy.totalVat,
      totalVatValue: formatCurrency(totals.totalVatMinor, doc.currency, doc.docLocale, pdfSafe),
      totalDueLabel: copy.totalDue,
      totalDueValue: formatCurrency(totals.totalGrossMinor, doc.currency, doc.docLocale, pdfSafe),
    },
    paymentMethodLabel: copy.paymentMethod,
    paymentMethodValue: doc.paymentMethod.trim() || null,
    notesLabel: copy.notes,
    notesLines,
    disclaimerLabel: copy.disclaimerLabel,
    disclaimer: copy.disclaimer,
    footerLeft: copy.generatedLocally,
    pageLabel: copy.pageLabel,
  };
}

let cachedFontSetPromise: Promise<PdfFontSet> | null = null;

async function fetchFontBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url, { credentials: 'same-origin' });
  if (!response.ok) {
    throw new Error(`Failed to fetch font ${url}: HTTP ${response.status}`);
  }
  const buffer = await response.arrayBuffer();
  return new Uint8Array(buffer);
}

/**
 * Loads self-hosted TTF fonts strictly from same-origin ('self').
 */
export function fetchLocalFonts(): Promise<PdfFontSet> {
  if (!cachedFontSetPromise) {
    cachedFontSetPromise = Promise.all([
      fetchFontBytes('/fonts/PlusJakartaSans-Regular.ttf'),
      fetchFontBytes('/fonts/PlusJakartaSans-Bold.ttf'),
      fetchFontBytes('/fonts/JetBrainsMono-Regular.ttf'),
      fetchFontBytes('/fonts/JetBrainsMono-Bold.ttf'),
    ])
      .then(([regular, bold, monoRegular, monoBold]) => ({
        regular,
        bold,
        monoRegular,
        monoBold,
      }))
      .catch((err) => {
        cachedFontSetPromise = null;
        throw err;
      });
  }
  return cachedFontSetPromise;
}

const COLORS = {
  ink: rgb(15 / 255, 23 / 255, 42 / 255), // #0F172A
  text: rgb(30 / 255, 41 / 255, 59 / 255), // #1E293B
  muted: rgb(71 / 255, 85 / 255, 105 / 255), // #475569
  subtle: rgb(100 / 255, 116 / 255, 139 / 255), // #64748B
  border: rgb(226 / 255, 232 / 255, 240 / 255), // #E2E8F0
  borderStrong: rgb(203 / 255, 213 / 255, 225 / 255), // #CBD5E1
  surface: rgb(248 / 255, 250 / 255, 252 / 255), // #F8FAFC
  amber: rgb(217 / 255, 119 / 255, 6 / 255), // #D97706
  amberBright: rgb(251 / 255, 191 / 255, 36 / 255), // #FBBF24
  amberBg: rgb(255 / 255, 251 / 255, 235 / 255), // #FFFBEB
  cyan: rgb(8 / 255, 145 / 255, 178 / 255), // #0891B2
  white: rgb(1, 1, 1),
};

function makeGlyphSanitizer(font: PDFFont): (input: string) => string {
  const supported = new Set<number>(font.getCharacterSet());
  return (input: string) => {
    const normalized = input.replace(/[\u00A0\u202F\u2007]/g, ' ').replace(/\t/g, '  ');
    let out = '';
    for (const ch of normalized) {
      if (ch === '\n' || ch === '\r') continue;
      const cp = ch.codePointAt(0);
      if (cp !== undefined && supported.has(cp)) {
        out += ch;
      } else {
        out += '?';
      }
    }
    return out;
  };
}

/**
 * Smoothly shrinks font size from maxSize down to minSize in 0.25pt steps
 * until text fits within maxWidth. If it still overflows at minSize, truncates with ellipsis.
 */
function fitTextToWidth(
  text: string,
  font: PDFFont,
  maxSize: number,
  minSize: number,
  maxWidth: number,
  sanitize: (s: string) => string,
): { text: string; size: number } {
  const clean = sanitize(text);
  const safeMaxWidth = Math.max(4, maxWidth);
  if (!clean) return { text: '', size: maxSize };

  let size = maxSize;
  while (size > minSize && font.widthOfTextAtSize(clean, size) > safeMaxWidth) {
    size = Math.max(minSize, Math.round((size - 0.25) * 100) / 100);
  }

  if (font.widthOfTextAtSize(clean, size) <= safeMaxWidth) {
    return { text: clean, size };
  }

  const rawEllipsis = sanitize('…');
  const ellipsis = rawEllipsis === '?' ? '...' : rawEllipsis;
  const chars = [...clean];
  let truncated = '';
  for (const ch of chars) {
    const candidate = `${truncated}${ch}${ellipsis}`;
    if (font.widthOfTextAtSize(candidate, size) > safeMaxWidth) {
      break;
    }
    truncated += ch;
  }

  return { text: truncated ? `${truncated}${ellipsis}` : ellipsis, size };
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number, sanitize: (s: string) => string): string[] {
  const clean = sanitize(text).trim();
  if (!clean) return [''];
  if (maxWidth <= 4) return [clean];

  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];

  for (const rawParagraph of paragraphs) {
    const paragraph = sanitize(rawParagraph).trim();
    if (!paragraph) {
      lines.push('');
      continue;
    }
    const words = paragraph.split(/\s+/);
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) {
        lines.push(current);
        current = '';
      }
      if (font.widthOfTextAtSize(word, size) <= maxWidth) {
        current = word;
      } else {
        // Hard-break unusually long tokens (URLs, IBANs, long identifiers).
        let chunk = '';
        for (const ch of word) {
          const next = chunk + ch;
          if (chunk && font.widthOfTextAtSize(next, size) > maxWidth) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk = next;
          }
        }
        current = chunk;
      }
    }
    if (current) {
      lines.push(current);
    }
  }

  return lines.length > 0 ? lines : [''];
}

function drawRightText(page: PDFPage, text: string, rightX: number, y: number, font: PDFFont, size: number, color = COLORS.text): void {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: rightX - width, y, size, font, color });
}

interface ColumnSpec {
  key: keyof PdfLineRow;
  x: number;
  width: number;
  align: 'left' | 'right' | 'center';
}

// Rebalanced column widths summing to CONTENT_WIDTH (515.28 pt).
const ITEM_COLUMNS: readonly ColumnSpec[] = [
  { key: 'index', x: MARGIN_X, width: 24, align: 'center' },
  { key: 'description', x: MARGIN_X + 24, width: 175.28, align: 'left' },
  { key: 'qty', x: MARGIN_X + 199.28, width: 46, align: 'right' },
  { key: 'unit', x: MARGIN_X + 245.28, width: 40, align: 'center' },
  { key: 'unitPrice', x: MARGIN_X + 285.28, width: 68, align: 'right' },
  { key: 'discount', x: MARGIN_X + 353.28, width: 38, align: 'right' },
  { key: 'vatRate', x: MARGIN_X + 391.28, width: 40, align: 'center' },
  { key: 'lineNet', x: MARGIN_X + 431.28, width: 84, align: 'right' },
];

/**
 * Generates a 100% vector A4 PDF with embedded TTF fonts (Polish diacritics + €).
 * Runs identically in browser and Node.js tests via injectable FontProvider.
 */
export async function buildDocumentPdfBytes(
  doc: InvoiceDocument,
  totals: DocumentTotals,
  fontProvider: FontProvider = fetchLocalFonts,
): Promise<Uint8Array> {
  const vm = buildPdfViewModel(doc, totals);
  const fonts = await fontProvider();

  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  pdfDoc.setTitle(`${vm.title} ${vm.number}`);
  pdfDoc.setSubject(vm.badge);
  pdfDoc.setProducer('InvoicePixel Engine (pdf-lib + fontkit)');
  pdfDoc.setCreator('invoice.tobix.app');

  const regular = await pdfDoc.embedFont(fonts.regular, { subset: true });
  const bold = await pdfDoc.embedFont(fonts.bold, { subset: true });
  const monoRegular = fonts.monoRegular
    ? await pdfDoc.embedFont(fonts.monoRegular, { subset: true })
    : regular;
  const monoBold = fonts.monoBold
    ? await pdfDoc.embedFont(fonts.monoBold, { subset: true })
    : bold;

  const sanitizeSans = makeGlyphSanitizer(regular);
  const sanitizeSansBold = makeGlyphSanitizer(bold);
  const sanitizeMono = makeGlyphSanitizer(monoRegular);
  const sanitizeMonoBold = makeGlyphSanitizer(monoBold);

  const pages: PDFPage[] = [];
  let page: PDFPage;
  let cursorY = TOP_START_Y;

  const drawTopAccentBar = (target: PDFPage) => {
    target.drawRectangle({ x: 0, y: A4_HEIGHT - 7, width: A4_WIDTH, height: 7, color: COLORS.ink });
    target.drawRectangle({ x: 0, y: A4_HEIGHT - 7, width: 140, height: 7, color: COLORS.amber });
    target.drawRectangle({ x: 140, y: A4_HEIGHT - 7, width: 46, height: 7, color: COLORS.cyan });
  };

  const drawContinuationHeader = (target: PDFPage): number => {
    drawTopAccentBar(target);
    const y = A4_HEIGHT - 34;
    const titleStr = sanitizeSansBold(vm.title);
    const titleWidth = bold.widthOfTextAtSize(titleStr, 11);
    target.drawText(titleStr, { x: MARGIN_X, y, size: 11, font: bold, color: COLORS.ink });

    const maxNumW = Math.max(80, CONTENT_WIDTH - titleWidth - 16);
    const fittedNum = fitTextToWidth(vm.number, monoBold, 9.5, 5.8, maxNumW, sanitizeMonoBold);
    drawRightText(
      target,
      fittedNum.text,
      MARGIN_X + CONTENT_WIDTH,
      y,
      monoBold,
      fittedNum.size,
      COLORS.muted,
    );
    target.drawLine({
      start: { x: MARGIN_X, y: y - 9 },
      end: { x: MARGIN_X + CONTENT_WIDTH, y: y - 9 },
      thickness: 0.75,
      color: COLORS.border,
    });
    return y - 24;
  };

  const drawTableHeader = (target: PDFPage, yTop: number): number => {
    const h = 23;
    target.drawRectangle({
      x: MARGIN_X,
      y: yTop - h,
      width: CONTENT_WIDTH,
      height: h,
      color: COLORS.ink,
    });
    const textY = yTop - 15;
    for (const col of ITEM_COLUMNS) {
      const fitted = fitTextToWidth(
        vm.tableHeaders[col.key],
        bold,
        7.2,
        5.6,
        col.width - 8,
        sanitizeSansBold,
      );
      if (col.align === 'right') {
        drawRightText(target, fitted.text, col.x + col.width - 4, textY, bold, fitted.size, COLORS.white);
      } else if (col.align === 'center') {
        const w = bold.widthOfTextAtSize(fitted.text, fitted.size);
        target.drawText(fitted.text, {
          x: col.x + (col.width - w) / 2,
          y: textY,
          size: fitted.size,
          font: bold,
          color: COLORS.white,
        });
      } else {
        target.drawText(fitted.text, { x: col.x + 5, y: textY, size: fitted.size, font: bold, color: COLORS.white });
      }
    }
    return yTop - h;
  };

  const addNewPage = (continuation: boolean): void => {
    page = pdfDoc.addPage([A4_WIDTH, A4_HEIGHT]);
    pages.push(page);
    if (continuation) {
      cursorY = drawContinuationHeader(page);
    } else {
      drawTopAccentBar(page);
      cursorY = TOP_START_Y;
    }
  };

  const ensureSpace = (neededHeight: number, repeatTableHeader = false): void => {
    if (cursorY - neededHeight < FOOTER_SAFE_Y) {
      addNewPage(true);
      if (repeatTableHeader) {
        cursorY = drawTableHeader(page, cursorY);
      }
    }
  };

  // --- PAGE 1 HEADER ---
  addNewPage(false);
  page = pages[0];

  const metaW = 192;
  const metaX = MARGIN_X + CONTENT_WIDTH - metaW;
  const leftHeaderMaxW = metaX - MARGIN_X - 12;

  const badgeText = sanitizeMonoBold(vm.badge);
  const badgeW = Math.min(leftHeaderMaxW, monoBold.widthOfTextAtSize(badgeText, 7) + 12);
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - 14,
    width: badgeW,
    height: 15,
    color: COLORS.amberBg,
    borderColor: COLORS.amber,
    borderWidth: 0.75,
  });
  page.drawText(badgeText, { x: MARGIN_X + 6, y: cursorY - 9.5, size: 7, font: monoBold, color: COLORS.amber });

  const fittedTitle = fitTextToWidth(vm.title, bold, 21, 14, leftHeaderMaxW, sanitizeSansBold);
  page.drawText(fittedTitle.text, { x: MARGIN_X, y: cursorY - 39, size: fittedTitle.size, font: bold, color: COLORS.ink });

  const fittedNum = fitTextToWidth(vm.number, monoBold, 11, 6.2, leftHeaderMaxW, sanitizeMonoBold);
  page.drawText(fittedNum.text, { x: MARGIN_X, y: cursorY - 56, size: fittedNum.size, font: monoBold, color: COLORS.muted });

  // Meta box on the right
  const metaH = 56;
  page.drawRectangle({
    x: metaX,
    y: cursorY - metaH,
    width: metaW,
    height: metaH,
    color: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 0.75,
  });
  let metaY = cursorY - 16;
  for (const row of vm.metaRows) {
    const fittedVal = fitTextToWidth(row.value, monoBold, 8.2, 6, 86, sanitizeMonoBold);
    const valW = monoBold.widthOfTextAtSize(fittedVal.text, fittedVal.size);
    const fittedLbl = fitTextToWidth(row.label, regular, 8, 6, metaW - valW - 26, sanitizeSans);
    page.drawText(fittedLbl.text, { x: metaX + 10, y: metaY, size: fittedLbl.size, font: regular, color: COLORS.muted });
    drawRightText(page, fittedVal.text, metaX + metaW - 10, metaY, monoBold, fittedVal.size, COLORS.ink);
    metaY -= 15;
  }

  cursorY -= 72;
  page.drawLine({
    start: { x: MARGIN_X, y: cursorY },
    end: { x: MARGIN_X + CONTENT_WIDTH, y: cursorY },
    thickness: 1,
    color: COLORS.border,
  });
  cursorY -= 16;

  // --- TWO-COLUMN PARTIES ---
  const gap = 16;
  const cardW = (CONTENT_WIDTH - gap) / 2;

  interface BankRenderEntry {
    text: string;
    size: number;
    mutedLabel?: boolean;
  }

  const measurePartyLines = (party: PdfPartyViewModel) => {
    const innerW = cardW - 20;
    const nameLines = wrapText(party.name, bold, 9.5, innerW, sanitizeSansBold);
    const detailLines: Array<{ text: string; mono: boolean }> = [];
    if (party.taxIdLine) {
      for (const l of wrapText(party.taxIdLine, monoRegular, 8, innerW, sanitizeMono)) {
        detailLines.push({ text: l, mono: true });
      }
    }
    for (const addr of party.addressLines) {
      for (const l of wrapText(addr, regular, 8, innerW, sanitizeSans)) {
        detailLines.push({ text: l, mono: false });
      }
    }
    if (party.emailLine) {
      for (const l of wrapText(party.emailLine, regular, 8, innerW, sanitizeSans)) {
        detailLines.push({ text: l, mono: false });
      }
    }
    if (party.phoneLine) {
      for (const l of wrapText(party.phoneLine, regular, 8, innerW, sanitizeSans)) {
        detailLines.push({ text: l, mono: false });
      }
    }

    const bankEntries: BankRenderEntry[] = [];
    if (party.bankName) {
      for (const l of wrapText(party.bankName, monoRegular, 7.1, innerW, sanitizeMono)) {
        bankEntries.push({ text: l, size: 7.1 });
      }
    }
    if (party.ibanLabel && party.ibanValue) {
      bankEntries.push({
        text: fitTextToWidth(party.ibanLabel, monoRegular, 6.8, 5.8, innerW, sanitizeMono).text,
        size: 6.8,
        mutedLabel: true,
      });
      // Standard IBAN (up to ~38 chars) stays cleanly on one line via fitTextToWidth.
      if (party.ibanValue.length <= 40) {
        const fittedIban = fitTextToWidth(party.ibanValue, monoRegular, 7.4, 5.6, innerW, sanitizeMono);
        bankEntries.push({ text: fittedIban.text, size: fittedIban.size });
      } else {
        for (const l of wrapText(party.ibanValue, monoRegular, 7.0, innerW, sanitizeMono)) {
          bankEntries.push({ text: l, size: 7.0 });
        }
      }
    }
    if (party.swiftLine) {
      const fittedSwift = fitTextToWidth(party.swiftLine, monoRegular, 7.1, 5.8, innerW, sanitizeMono);
      bankEntries.push({ text: fittedSwift.text, size: fittedSwift.size });
    }

    const height =
      26 +
      nameLines.length * 12.5 +
      detailLines.length * 11 +
      (bankEntries.length > 0 ? 10 + bankEntries.length * 10 : 0) +
      10;
    return { nameLines, detailLines, bankEntries, height };
  };

  const sellerMeasured = measurePartyLines(vm.seller);
  const buyerMeasured = measurePartyLines(vm.buyer);
  const cardH = Math.max(sellerMeasured.height, buyerMeasured.height, 92);

  const drawPartyCard = (
    x: number,
    yTop: number,
    accent: ReturnType<typeof rgb>,
    heading: string,
    measured: ReturnType<typeof measurePartyLines>,
  ) => {
    page.drawRectangle({
      x,
      y: yTop - cardH,
      width: cardW,
      height: cardH,
      color: COLORS.surface,
      borderColor: COLORS.border,
      borderWidth: 0.75,
    });
    page.drawRectangle({ x, y: yTop - 2.5, width: cardW, height: 2.5, color: accent });

    let py = yTop - 16;
    page.drawText(sanitizeMonoBold(heading.toUpperCase()), {
      x: x + 10,
      y: py,
      size: 6.8,
      font: monoBold,
      color: COLORS.subtle,
    });
    py -= 13;

    for (const nl of measured.nameLines) {
      page.drawText(nl, { x: x + 10, y: py, size: 9.5, font: bold, color: COLORS.ink });
      py -= 12.5;
    }

    for (const dl of measured.detailLines) {
      page.drawText(dl.text, {
        x: x + 10,
        y: py,
        size: dl.mono ? 7.8 : 8,
        font: dl.mono ? monoRegular : regular,
        color: COLORS.text,
      });
      py -= 11;
    }

    if (measured.bankEntries.length > 0) {
      py -= 4;
      page.drawLine({
        start: { x: x + 10, y: py + 4 },
        end: { x: x + cardW - 10, y: py + 4 },
        thickness: 0.5,
        color: COLORS.border,
      });
      py -= 6;
      for (const be of measured.bankEntries) {
        page.drawText(be.text, {
          x: x + 10,
          y: py,
          size: be.size,
          font: monoRegular,
          color: be.mutedLabel ? COLORS.subtle : COLORS.muted,
        });
        py -= be.mutedLabel ? 9 : 10.5;
      }
    }
  };

  drawPartyCard(MARGIN_X, cursorY, COLORS.ink, vm.seller.heading, sellerMeasured);
  drawPartyCard(MARGIN_X + cardW + gap, cursorY, COLORS.cyan, vm.buyer.heading, buyerMeasured);

  cursorY -= cardH + 20;

  // --- LINE ITEMS TABLE ---
  cursorY = drawTableHeader(page, cursorY);

  if (vm.rows.length === 0) {
    const emptyH = 30;
    page.drawRectangle({
      x: MARGIN_X,
      y: cursorY - emptyH,
      width: CONTENT_WIDTH,
      height: emptyH,
      color: COLORS.white,
      borderColor: COLORS.border,
      borderWidth: 0.6,
    });
    page.drawText(sanitizeSans(vm.emptyItemsText), {
      x: MARGIN_X + 10,
      y: cursorY - 19,
      size: 8.5,
      font: regular,
      color: COLORS.muted,
    });
    cursorY -= emptyH;
  } else {
    const descCol = ITEM_COLUMNS[1];
    const lineHeight = 11.2;

    vm.rows.forEach((row, idx) => {
      const descLines = wrapText(row.description, regular, 8, descCol.width - 10, sanitizeSans);
      const rowHeight = Math.max(24, descLines.length * lineHeight + 11);

      ensureSpace(rowHeight, true);

      const bg = idx % 2 === 1 ? COLORS.surface : COLORS.white;
      page.drawRectangle({
        x: MARGIN_X,
        y: cursorY - rowHeight,
        width: CONTENT_WIDTH,
        height: rowHeight,
        color: bg,
      });

      const firstLineY = cursorY - 14;
      for (const col of ITEM_COLUMNS) {
        if (col.key === 'description') {
          let ly = firstLineY;
          for (const dline of descLines) {
            page.drawText(dline, { x: col.x + 5, y: ly, size: 8, font: regular, color: COLORS.ink });
            ly -= lineHeight;
          }
          continue;
        }
        const useMono = col.key !== 'unit';
        const fnt = col.key === 'lineNet' ? monoBold : useMono ? monoRegular : regular;
        const san = col.key === 'lineNet' ? sanitizeMonoBold : useMono ? sanitizeMono : sanitizeSans;
        const baseSize = col.key === 'unit' ? 7.6 : 7.8;
        const fitted = fitTextToWidth(row[col.key], fnt, baseSize, 5.6, col.width - 7, san);

        if (col.align === 'right') {
          drawRightText(page, fitted.text, col.x + col.width - 4, firstLineY, fnt, fitted.size, COLORS.text);
        } else if (col.align === 'center') {
          const w = fnt.widthOfTextAtSize(fitted.text, fitted.size);
          page.drawText(fitted.text, {
            x: col.x + (col.width - w) / 2,
            y: firstLineY,
            size: fitted.size,
            font: fnt,
            color: COLORS.muted,
          });
        } else {
          page.drawText(fitted.text, { x: col.x + 4, y: firstLineY, size: fitted.size, font: fnt, color: COLORS.text });
        }
      }

      page.drawLine({
        start: { x: MARGIN_X, y: cursorY - rowHeight },
        end: { x: MARGIN_X + CONTENT_WIDTH, y: cursorY - rowHeight },
        thickness: 0.5,
        color: COLORS.border,
      });

      cursorY -= rowHeight;
    });
  }

  cursorY -= 18;

  // --- VAT BREAKDOWN + TOTALS BLOCK (keep together) ---
  const vatRowH = 18;
  const vatBlockH = 18 + 20 + Math.max(1, vm.vatRows.length) * vatRowH;
  const summaryLinesCount =
    2 + (vm.hasDocDiscount ? 2 : 0) + (vm.hasLineDiscount ? 1 : 0);
  const totalsBlockH = summaryLinesCount * 15 + 48;
  const combinedH = Math.max(vatBlockH, totalsBlockH) + 8;

  ensureSpace(combinedH, false);

  const summaryTopY = cursorY;
  const leftW = 312;
  const rightW = CONTENT_WIDTH - leftW - 12;
  const rightX = MARGIN_X + leftW + 12;

  // Left: VAT Breakdown table
  page.drawText(sanitizeSansBold(vm.vatSummaryTitle), {
    x: MARGIN_X,
    y: summaryTopY - 10,
    size: 8.5,
    font: bold,
    color: COLORS.ink,
  });

  const vatHeaderY = summaryTopY - 16;
  const vatCols = vm.hasDocDiscount
    ? [
        { label: vm.vatHeaders.rate, w: 36, align: 'left' as const, key: 'vatRate' as const },
        { label: vm.vatHeaders.netBeforeDiscount, w: 60, align: 'right' as const, key: 'netBeforeDiscount' as const },
        { label: vm.vatHeaders.docDiscount, w: 54, align: 'right' as const, key: 'docDiscount' as const },
        { label: vm.vatHeaders.net, w: 54, align: 'right' as const, key: 'net' as const },
        { label: vm.vatHeaders.vatAmount, w: 50, align: 'right' as const, key: 'vatAmount' as const },
        { label: vm.vatHeaders.gross, w: 58, align: 'right' as const, key: 'gross' as const },
      ]
    : [
        { label: vm.vatHeaders.rate, w: 52, align: 'left' as const, key: 'vatRate' as const },
        { label: vm.vatHeaders.net, w: 86, align: 'right' as const, key: 'net' as const },
        { label: vm.vatHeaders.vatAmount, w: 86, align: 'right' as const, key: 'vatAmount' as const },
        { label: vm.vatHeaders.gross, w: 88, align: 'right' as const, key: 'gross' as const },
      ];

  page.drawRectangle({
    x: MARGIN_X,
    y: vatHeaderY - 19,
    width: leftW,
    height: 19,
    color: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 0.6,
  });
  let vx = MARGIN_X;
  for (const col of vatCols) {
    const baseSize = vm.hasDocDiscount ? 6.1 : 6.9;
    const fitted = fitTextToWidth(col.label, bold, baseSize, 5.4, col.w - 6, sanitizeSansBold);
    if (col.align === 'right') {
      drawRightText(page, fitted.text, vx + col.w - 3, vatHeaderY - 12.5, bold, fitted.size, COLORS.muted);
    } else {
      page.drawText(fitted.text, { x: vx + 4, y: vatHeaderY - 12.5, size: fitted.size, font: bold, color: COLORS.muted });
    }
    vx += col.w;
  }

  let vy = vatHeaderY - 19;
  for (const vr of vm.vatRows) {
    page.drawRectangle({
      x: MARGIN_X,
      y: vy - vatRowH,
      width: leftW,
      height: vatRowH,
      color: COLORS.white,
      borderColor: COLORS.border,
      borderWidth: 0.5,
    });
    let rx = MARGIN_X;
    for (const col of vatCols) {
      const fnt = col.key === 'vatRate' ? bold : monoRegular;
      const san = col.key === 'vatRate' ? sanitizeSansBold : sanitizeMono;
      const baseSize = vm.hasDocDiscount ? 6.8 : 7.4;
      const fitted = fitTextToWidth(vr[col.key], fnt, baseSize, 5.4, col.w - 6, san);
      if (col.align === 'right') {
        drawRightText(page, fitted.text, rx + col.w - 3, vy - 12, fnt, fitted.size, COLORS.text);
      } else {
        page.drawText(fitted.text, { x: rx + 4, y: vy - 12, size: fitted.size, font: fnt, color: COLORS.ink });
      }
      rx += col.w;
    }
    vy -= vatRowH;
  }

  // Right: Totals & Total Due Card (guaranteed separation between label and amount)
  let ty = summaryTopY - 11;
  const drawSummaryRow = (label: string, value: string, boldRow = false, color = COLORS.text) => {
    const valFont = boldRow ? monoBold : monoRegular;
    const valSan = boldRow ? sanitizeMonoBold : sanitizeMono;
    const lblFont = boldRow ? bold : regular;
    const lblSan = boldRow ? sanitizeSansBold : sanitizeSans;
    const valBase = boldRow ? 8.2 : 7.8;
    const lblBase = boldRow ? 8.2 : 7.7;

    const fittedVal = fitTextToWidth(value, valFont, valBase, 5.4, Math.floor(rightW * 0.56), valSan);
    const valWidth = valFont.widthOfTextAtSize(fittedVal.text, fittedVal.size);
    const maxLabelW = Math.max(36, rightW - valWidth - 16);
    const fittedLbl = fitTextToWidth(label, lblFont, lblBase, 5.4, maxLabelW, lblSan);

    page.drawText(fittedLbl.text, {
      x: rightX + 4,
      y: ty,
      size: fittedLbl.size,
      font: lblFont,
      color: boldRow ? COLORS.ink : COLORS.muted,
    });
    drawRightText(
      page,
      fittedVal.text,
      rightX + rightW - 4,
      ty,
      valFont,
      fittedVal.size,
      color,
    );
    ty -= 14.5;
  };

  if (vm.hasDocDiscount) {
    drawSummaryRow(vm.summary.subtotalLabel, vm.summary.subtotalValue);
    drawSummaryRow(vm.summary.globalDiscountLabel, vm.summary.globalDiscountValue, false, COLORS.amber);
  }
  if (vm.hasLineDiscount) {
    drawSummaryRow(vm.summary.lineDiscountsLabel, vm.summary.lineDiscountsValue, false, COLORS.subtle);
  }
  drawSummaryRow(vm.summary.totalNetLabel, vm.summary.totalNetValue, true);
  drawSummaryRow(vm.summary.totalVatLabel, vm.summary.totalVatValue, false);

  ty -= 4;
  const dueBoxH = 38;
  page.drawRectangle({
    x: rightX,
    y: ty - dueBoxH + 10,
    width: rightW,
    height: dueBoxH,
    color: COLORS.ink,
  });
  page.drawRectangle({
    x: rightX,
    y: ty - dueBoxH + 10,
    width: 4,
    height: dueBoxH,
    color: COLORS.amberBright,
  });
  page.drawText(sanitizeMonoBold(vm.summary.totalDueLabel.toUpperCase()), {
    x: rightX + 11,
    y: ty - 3,
    size: 6.5,
    font: monoBold,
    color: COLORS.amberBright,
  });
  const fittedDue = fitTextToWidth(vm.summary.totalDueValue, monoBold, 13.5, 7.2, rightW - 20, sanitizeMonoBold);
  drawRightText(page, fittedDue.text, rightX + rightW - 10, ty - 20, monoBold, fittedDue.size, COLORS.white);

  cursorY = Math.min(vy, ty - dueBoxH + 10) - 20;

  // --- PAYMENT METHOD (multi-line wrapped) & NOTES ---
  if (vm.paymentMethodValue || vm.notesLines.length > 0) {
    const paymentTextLines = vm.paymentMethodValue
      ? wrapText(`${vm.paymentMethodLabel}: ${vm.paymentMethodValue}`, regular, 8.1, CONTENT_WIDTH - 4, sanitizeSans)
      : [];
    const wrappedNotes: string[] = [];
    for (const nl of vm.notesLines) {
      wrappedNotes.push(...wrapText(nl, regular, 8, CONTENT_WIDTH - 4, sanitizeSans));
    }
    const paymentH = paymentTextLines.length > 0 ? paymentTextLines.length * 11.8 + 8 : 0;
    const notesH = wrappedNotes.length > 0 ? 18 + wrappedNotes.length * 11.5 : 0;
    const blockH = paymentH + notesH + 8;

    if (blockH <= A4_HEIGHT - 140) {
      ensureSpace(blockH, false);
    } else {
      ensureSpace(36, false);
    }

    if (paymentTextLines.length > 0) {
      const labelPrefix = sanitizeSansBold(`${vm.paymentMethodLabel}: `);
      const labelW = bold.widthOfTextAtSize(labelPrefix, 8.1);
      const firstLineMaxW = CONTENT_WIDTH - labelW - 4;
      const valWrapped = firstLineMaxW > 80
        ? wrapText(vm.paymentMethodValue ?? '', regular, 8.1, firstLineMaxW, sanitizeSans)
        : [];

      if (valWrapped.length === 1) {
        ensureSpace(14, false);
        page.drawText(labelPrefix, { x: MARGIN_X, y: cursorY, size: 8.1, font: bold, color: COLORS.ink });
        page.drawText(valWrapped[0], { x: MARGIN_X + labelW, y: cursorY, size: 8.1, font: regular, color: COLORS.text });
        cursorY -= 16;
      } else {
        ensureSpace(14, false);
        page.drawText(sanitizeSansBold(`${vm.paymentMethodLabel}:`), {
          x: MARGIN_X,
          y: cursorY,
          size: 8.1,
          font: bold,
          color: COLORS.ink,
        });
        cursorY -= 12;
        const wrappedValOnly = wrapText(vm.paymentMethodValue ?? '', regular, 8.0, CONTENT_WIDTH - 4, sanitizeSans);
        for (const pLine of wrappedValOnly) {
          ensureSpace(13, false);
          page.drawText(pLine, { x: MARGIN_X, y: cursorY, size: 8.0, font: regular, color: COLORS.text });
          cursorY -= 11.5;
        }
        cursorY -= 6;
      }
    }

    if (wrappedNotes.length > 0) {
      ensureSpace(18, false);
      page.drawText(sanitizeSansBold(vm.notesLabel), {
        x: MARGIN_X,
        y: cursorY,
        size: 8.2,
        font: bold,
        color: COLORS.ink,
      });
      cursorY -= 13;
      for (const nline of wrappedNotes) {
        ensureSpace(14, false);
        page.drawText(nline, {
          x: MARGIN_X,
          y: cursorY,
          size: 8,
          font: regular,
          color: COLORS.muted,
        });
        cursorY -= 11.5;
      }
      cursorY -= 8;
    }
  }

  // --- MANDATORY KSeF DISCLAIMER BOX ---
  const disclaimerLines = wrapText(vm.disclaimer, regular, 7.6, CONTENT_WIDTH - 24, sanitizeSans);
  const disclaimerH = 22 + disclaimerLines.length * 10.6;
  ensureSpace(disclaimerH + 10, false);

  const preferredBottomY = FOOTER_SAFE_Y + 12 + disclaimerH;
  const disclaimerTopY = cursorY - disclaimerH > FOOTER_SAFE_Y + 12
    ? Math.min(cursorY, preferredBottomY)
    : cursorY;

  page.drawRectangle({
    x: MARGIN_X,
    y: disclaimerTopY - disclaimerH,
    width: CONTENT_WIDTH,
    height: disclaimerH,
    color: COLORS.surface,
    borderColor: COLORS.borderStrong,
    borderWidth: 0.75,
  });
  page.drawRectangle({
    x: MARGIN_X,
    y: disclaimerTopY - disclaimerH,
    width: 3.5,
    height: disclaimerH,
    color: COLORS.amber,
  });
  page.drawText(sanitizeMonoBold(vm.disclaimerLabel.toUpperCase()), {
    x: MARGIN_X + 12,
    y: disclaimerTopY - 12,
    size: 6.4,
    font: monoBold,
    color: COLORS.amber,
  });
  let dy = disclaimerTopY - 23;
  for (const dl of disclaimerLines) {
    page.drawText(dl, { x: MARGIN_X + 12, y: dy, size: 7.6, font: regular, color: COLORS.muted });
    dy -= 10.6;
  }

  // --- PAGE FOOTERS (Strona X / Y) ---
  const totalPages = pages.length;
  pages.forEach((p, idx) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 46 },
      end: { x: MARGIN_X + CONTENT_WIDTH, y: 46 },
      thickness: 0.6,
      color: COLORS.border,
    });
    p.drawText(sanitizeSans(vm.footerLeft), {
      x: MARGIN_X,
      y: 33,
      size: 7.2,
      font: regular,
      color: COLORS.subtle,
    });
    drawRightText(
      p,
      sanitizeMonoBold(vm.pageLabel(idx + 1, totalPages)),
      MARGIN_X + CONTENT_WIDTH,
      33,
      monoBold,
      7.4,
      COLORS.muted,
    );
  });

  return pdfDoc.save();
}
