import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PDFDocument, PDFDict, PDFName } from 'pdf-lib';
import { computeDocumentTotals } from '../domain/money.ts';
import { createBlankDocument, createSampleDocument } from '../domain/samples.ts';
import type { LineItem } from '../domain/types.ts';
import { KSEF_DISCLAIMER, getDocCopy, getUiCopy } from '../i18n.ts';
import { A4_HEIGHT, A4_WIDTH, buildDocumentPdfBytes, buildPdfViewModel, type FontProvider } from './generatePdf.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const FONTS_DIR = path.resolve(__dirname, '../../public/fonts');
const DISALLOWED_COPY_CHARS = /[\u2014\u2013\u2026\u2018\u2019\u201C\u201D\u201E\u00D7]/;

function decodeBasicHtmlEntities(value: string): string {
  return value
    .replaceAll('&amp;', '&')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'");
}

function collectStrings(value: unknown, pathPrefix = 'root'): Array<{ path: string; text: string }> {
  if (typeof value === 'string') {
    return [{ path: pathPrefix, text: value }];
  }
  if (typeof value === 'function') {
    return [];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, idx) => collectStrings(entry, `${pathPrefix}[${idx}]`));
  }
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, entry]) =>
      collectStrings(entry, `${pathPrefix}.${key}`),
    );
  }
  return [];
}

function extractMetaContent(html: string, attrName: 'name' | 'property', attrValue: string): string {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `<meta[^>]*${attrName}="${escaped}"[^>]*content="([^"]*)"[^>]*>`,
    'is',
  );
  const match = pattern.exec(html);
  assert.ok(match, `Missing <meta ${attrName}="${attrValue}">`);
  return decodeBasicHtmlEntities(match[1].trim());
}

const diskFontProvider: FontProvider = async () => ({
  regular: new Uint8Array(fs.readFileSync(path.join(FONTS_DIR, 'PlusJakartaSans-Regular.ttf'))),
  bold: new Uint8Array(fs.readFileSync(path.join(FONTS_DIR, 'PlusJakartaSans-Bold.ttf'))),
  monoRegular: new Uint8Array(fs.readFileSync(path.join(FONTS_DIR, 'JetBrainsMono-Regular.ttf'))),
  monoBold: new Uint8Array(fs.readFileSync(path.join(FONTS_DIR, 'JetBrainsMono-Bold.ttf'))),
});

describe('buildPdfViewModel', () => {
  it('includes exact PL KSeF disclaimer, Polish diacritics, euro symbol, and ASCII spaces', () => {
    const doc = createSampleDocument('pl', 'EUR');
    doc.items[0].description = 'Zażółć gęślą jaźń ĄĆĘŁŃÓŚŹŻ €';
    const totals = computeDocumentTotals(doc.items, doc.docDiscountBps);
    const vm = buildPdfViewModel(doc, totals);

    assert.equal(vm.disclaimer, KSEF_DISCLAIMER.pl);
    assert.ok(vm.rows[0].description.includes('Zażółć gęślą jaźń ĄĆĘŁŃÓŚŹŻ €'));
    assert.equal(vm.summary.totalDueValue.includes('\u202F'), false);
    assert.equal(vm.summary.totalDueValue.includes('\u00A0'), false);
    assert.ok(vm.summary.totalDueValue.endsWith(' EUR'));
    assert.equal(vm.filename, `wycena-${doc.number.replaceAll('/', '-')}.pdf`);
  });

  it('includes exact EN KSeF disclaimer and EN currency symbols', () => {
    const doc = createSampleDocument('en', 'EUR');
    doc.type = 'proforma';
    doc.number = 'PRO/2026/042';
    const totals = computeDocumentTotals(doc.items, doc.docDiscountBps);
    const vm = buildPdfViewModel(doc, totals);

    assert.equal(vm.disclaimer, KSEF_DISCLAIMER.en);
    assert.ok(vm.summary.totalDueValue.startsWith('€'));
    assert.equal(vm.filename, 'proforma-PRO-2026-042.pdf');
    assert.equal(vm.pageLabel(2, 3), 'Page 2 / 3');
  });
});

describe('buildDocumentPdfBytes', () => {
  it('generates a valid single-page A4 vector PDF with embedded subset TTF fonts', async () => {
    const doc = createSampleDocument('pl', 'PLN');
    doc.items[0].description = 'Zażółć gęślą jaźń ĄĆĘŁŃÓŚŹŻ € - test 🚀';
    const totals = computeDocumentTotals(doc.items, doc.docDiscountBps);

    const bytes = await buildDocumentPdfBytes(doc, totals, diskFontProvider);
    assert.ok(bytes.length > 5000);

    const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
    assert.equal(header, '%PDF-');

    const loaded = await PDFDocument.load(bytes);
    assert.equal(loaded.getPageCount(), 1);
    const page = loaded.getPage(0);
    const { width, height } = page.getSize();
    assert.ok(Math.abs(width - A4_WIDTH) < 0.5);
    assert.ok(Math.abs(height - A4_HEIGHT) < 0.5);

    // Count embedded font objects (including CIDFont / subset FontFile2).
    let fontObjectCount = 0;
    let fontFile2Count = 0;
    for (const [, obj] of loaded.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFDict) {
        const type = obj.get(PDFName.of('Type'));
        if (type && type.toString() === '/Font') {
          fontObjectCount += 1;
        }
        if (obj.has(PDFName.of('FontFile2'))) {
          fontFile2Count += 1;
        }
      }
    }
    assert.ok(fontObjectCount >= 4, `Expected >= 4 font objects, got ${fontObjectCount}`);
    assert.ok(fontFile2Count >= 4, `Expected >= 4 embedded TTF FontFile2 streams, got ${fontFile2Count}`);
  });

  it('paginates cleanly across multiple A4 pages for 25 line items', async () => {
    const doc = createSampleDocument('en', 'EUR');
    const items: LineItem[] = Array.from({ length: 25 }, (_, i) => ({
      id: `item-${i + 1}`,
      description: `Automated regression suite module #${i + 1} - comprehensive end-to-end validation for Zażółć gęślą jaźń`,
      qtyMilli: (i + 1) * 1000,
      unit: 'hr',
      unitPriceMinor: 25000 + i * 500,
      discountBps: i % 3 === 0 ? 500 : 0,
      vatRate: i % 2 === 0 ? '23' : 'np',
    }));
    doc.items = items;
    const totals = computeDocumentTotals(doc.items, doc.docDiscountBps);

    const bytes = await buildDocumentPdfBytes(doc, totals, diskFontProvider);
    const loaded = await PDFDocument.load(bytes);
    const count = loaded.getPageCount();
    assert.ok(count >= 2, `Expected >= 2 pages for 25 wrapped items, got ${count}`);

    for (let i = 0; i < count; i += 1) {
      const { width, height } = loaded.getPage(i).getSize();
      assert.ok(Math.abs(width - A4_WIDTH) < 0.5);
      assert.ok(Math.abs(height - A4_HEIGHT) < 0.5);
    }
  });

  it('handles extreme field lengths, fractional large qty, and millions with global discount cleanly', async () => {
    const doc = createSampleDocument('pl', 'EUR');
    doc.number = 'WYC/2026/BARDZO-DLUGI-NUMER-DOKUMENTU-ABCDEF-001';
    doc.paymentMethod =
      'Przelew bankowy ekspresowy SEPA/SWIFT w terminie 14 dni kalendarzowych od daty akceptacji kosztorysu z numerem referencyjnym w tytule oraz potwierdzeniem e-mail.'
        .padEnd(160, 'x')
        .slice(0, 160);
    assert.equal(doc.number.length, 48);
    assert.equal(doc.paymentMethod.length, 160);
    doc.docDiscountBps = 1250; // 12.5%
    doc.items = [
      {
        id: 'stress-1',
        description: 'Wdrożenie rozproszonego klastra testów E2E i optymalizacja wydajności - Zażółć gęślą jaźń €',
        qtyMilli: 12_345_678, // 12345.678
        unit: 'jednostkarozlicz', // 16 chars
        unitPriceMinor: 125_000, // 1 250.00 -> ~15.4M net
        discountBps: 750,
        vatRate: '23',
      },
      {
        id: 'stress-2',
        description: 'Licencja utrzymaniowa środowiska testowego (wersja korporacyjna, 12 miesięcy)',
        qtyMilli: 1000,
        unit: 'pakiet-roczny-pl', // 16 chars
        unitPriceMinor: 999_999_999, // 9 999 999.99
        discountBps: 0,
        vatRate: 'np',
      },
    ];
    assert.equal(doc.items[0].unit.length, 16);
    assert.equal(doc.items[1].unit.length, 16);

    const totals = computeDocumentTotals(doc.items, doc.docDiscountBps);
    const bytes = await buildDocumentPdfBytes(doc, totals, diskFontProvider);
    const header = new TextDecoder('ascii').decode(bytes.slice(0, 5));
    assert.equal(header, '%PDF-');
    const loaded = await PDFDocument.load(bytes);
    assert.ok(loaded.getPageCount() >= 1);
  });
});

describe('Indie Craft copy guardrails', () => {
  it('keeps HTML titles, meta descriptions, and JSON-LD clean in EN and PL', () => {
    const pages = [
      { file: 'index.html', locale: 'en' as const },
      { file: 'pl/index.html', locale: 'pl' as const },
    ];

    for (const { file, locale } of pages) {
      const html = fs.readFileSync(path.join(REPO_ROOT, file), 'utf8');
      const titleMatch = /<title>([^<]+)<\/title>/is.exec(html);
      assert.ok(titleMatch, `Missing <title> in ${file}`);
      const title = decodeBasicHtmlEntities(titleMatch[1].trim());
      assert.ok(title.length > 0, `Empty <title> in ${file}`);
      assert.ok(title.includes(' | '), `Expected " | " separator in <title> of ${file}`);
      assert.equal(DISALLOWED_COPY_CHARS.test(title), false, `Disallowed typography char in <title> of ${file}: ${title}`);
      assert.equal(title, getUiCopy(locale).pageTitle, `uiCopy.pageTitle must match <title> in ${file}`);

      const metaValues = [
        extractMetaContent(html, 'name', 'description'),
        extractMetaContent(html, 'property', 'og:title'),
        extractMetaContent(html, 'property', 'og:description'),
        extractMetaContent(html, 'property', 'og:image:alt'),
        extractMetaContent(html, 'name', 'twitter:title'),
        extractMetaContent(html, 'name', 'twitter:description'),
      ];

      for (const value of metaValues) {
        assert.ok(value.length > 0, `Empty meta content in ${file}`);
        assert.equal(DISALLOWED_COPY_CHARS.test(value), false, `Disallowed typography char in ${file}: ${value}`);
      }

      const jsonLdMatch = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/i.exec(html);
      assert.ok(jsonLdMatch, `Missing JSON-LD block in ${file}`);
      const jsonLdText = jsonLdMatch[1].trim();
      assert.equal(DISALLOWED_COPY_CHARS.test(jsonLdText), false, `Disallowed typography char in JSON-LD of ${file}`);
      const parsed = JSON.parse(jsonLdText) as { '@type'?: string };
      assert.equal(parsed['@type'], 'WebApplication');
    }
  });

  it('keeps UI copy, document copy, and PDF view models free of disallowed typography chars', () => {
    for (const locale of ['pl', 'en'] as const) {
      const uiCopy = getUiCopy(locale);
      const docCopy = getDocCopy(locale);

      for (const entry of [
        ...collectStrings(uiCopy, `uiCopy.${locale}`),
        { path: `uiCopy.${locale}.maxItemsReached()`, text: uiCopy.maxItemsReached(50) },
        { path: `uiCopy.${locale}.toastPdfExported()`, text: uiCopy.toastPdfExported('test.pdf') },
        { path: `uiCopy.${locale}.previewOverflowHint()`, text: uiCopy.previewOverflowHint(16) },
        ...collectStrings(docCopy, `docCopy.${locale}`),
        { path: `docCopy.${locale}.pageLabel()`, text: docCopy.pageLabel(1, 2) },
      ]) {
        assert.equal(
          DISALLOWED_COPY_CHARS.test(entry.text),
          false,
          `Disallowed typography char in ${entry.path}: ${entry.text}`,
        );
      }

      assert.ok(uiCopy.pageTitle.includes(' | '));
      assert.ok(docCopy.generatedLocally.includes(' | '));
      assert.equal(uiCopy.templatePlaceholder.includes('\u2014'), false);

      const blank = createBlankDocument(locale, locale === 'pl' ? 'PLN' : 'EUR');
      blank.number = '';
      blank.issueDate = '';
      blank.dueDate = '';
      const blankVm = buildPdfViewModel(blank, computeDocumentTotals(blank.items, blank.docDiscountBps));

      assert.equal(blankVm.number, '-');
      assert.equal(blankVm.metaRows[0].value, '-');
      assert.equal(blankVm.metaRows[1].value, '-');
      assert.equal(blankVm.seller.name, '-');
      assert.equal(blankVm.buyer.name, '-');
      assert.equal(blankVm.rows[0].description, '-');
      assert.equal(blankVm.rows[0].discount, '-');
      blank.items[0].unit = '';
      const blankUnitVm = buildPdfViewModel(blank, computeDocumentTotals(blank.items, blank.docDiscountBps));
      assert.equal(blankUnitVm.rows[0].unit, '-');

      for (const entry of collectStrings(blankUnitVm, `blankPdfVm.${locale}`)) {
        assert.equal(
          DISALLOWED_COPY_CHARS.test(entry.text),
          false,
          `Disallowed typography char in ${entry.path}: ${entry.text}`,
        );
      }
    }
  });

  it('keeps preview, header, footer, and PDF generator source free of disallowed typography chars', () => {
    for (const relPath of [
      'src/components/A4Preview.tsx',
      'src/components/Header.tsx',
      'src/components/Footer.tsx',
      'src/pdf/generatePdf.ts',
    ]) {
      const source = fs.readFileSync(path.join(REPO_ROOT, relPath), 'utf8');
      assert.equal(
        DISALLOWED_COPY_CHARS.test(source),
        false,
        `Disallowed typography char found in ${relPath}`,
      );
    }
  });
});
