import { getDocCopy } from '../i18n.ts';
import type { Currency, DocumentType, InvoiceDocument, Locale, PartyInfo } from './types.ts';

export function getTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + days);
    return getTodayIso(fallback);
  }
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  dt.setUTCDate(dt.getUTCDate() + days);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDocumentPrefix(type: DocumentType, docLocale: Locale): string {
  if (type === 'proforma') return 'PRO';
  if (docLocale === 'pl') {
    return type === 'estimate' ? 'WYC' : 'KOS';
  }
  return type === 'estimate' ? 'EST' : 'QTE';
}

export function buildDefaultDocumentNumber(type: DocumentType, docLocale: Locale, year?: string): string {
  const prefix = getDocumentPrefix(type, docLocale);
  const safeYear = year && /^\d{4}$/.test(year) ? year : String(new Date().getFullYear());
  return `${prefix}/${safeYear}/001`;
}

export function buildPdfFilename(doc: Pick<InvoiceDocument, 'type' | 'number' | 'docLocale'>): string {
  const slug = getDocCopy(doc.docLocale).typeFilenameSlug[doc.type];
  const rawNumber = doc.number.trim() || buildDefaultDocumentNumber(doc.type, doc.docLocale);
  // Replace Polish diacritics softly and strip unsafe filename chars.
  const sanitized = rawNumber
    .replace(/[ąĄ]/g, 'a')
    .replace(/[ćĆ]/g, 'c')
    .replace(/[ęĘ]/g, 'e')
    .replace(/[łŁ]/g, 'l')
    .replace(/[ńŃ]/g, 'n')
    .replace(/[óÓ]/g, 'o')
    .replace(/[śŚ]/g, 's')
    .replace(/[źŹżŻ]/g, 'z')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return `${slug}-${sanitized || 'document'}.pdf`;
}

export function createEmptyParty(): PartyInfo {
  return {
    name: '',
    taxId: '',
    address: '',
    email: '',
    phone: '',
    bankName: '',
    iban: '',
    swift: '',
  };
}

export function createBlankDocument(docLocale: Locale = 'pl', currency: Currency = 'PLN'): InvoiceDocument {
  const today = getTodayIso();
  const due = addDaysIso(today, 14);
  const year = today.slice(0, 4);
  return {
    type: 'estimate',
    number: buildDefaultDocumentNumber('estimate', docLocale, year),
    issueDate: today,
    dueDate: due,
    currency,
    docLocale,
    seller: createEmptyParty(),
    buyer: createEmptyParty(),
    items: [
      {
        id: 'item-1',
        description: '',
        qtyMilli: 1000,
        unit: docLocale === 'pl' ? 'szt.' : 'pcs',
        unitPriceMinor: 0,
        discountBps: 0,
        vatRate: docLocale === 'pl' ? '23' : 'np',
      },
    ],
    docDiscountBps: 0,
    paymentMethod: getDocCopy(docLocale).defaultPaymentMethod,
    notes: '',
    showBankDetails: true,
  };
}

export function createSampleDocument(docLocale: Locale = 'pl', currency: Currency = 'PLN'): InvoiceDocument {
  const today = getTodayIso();
  const due = addDaysIso(today, 14);
  const year = today.slice(0, 4);

  if (docLocale === 'en') {
    return {
      type: 'estimate',
      number: buildDefaultDocumentNumber('estimate', 'en', year),
      issueDate: today,
      dueDate: due,
      currency,
      docLocale: 'en',
      seller: {
        name: 'Tobix QA Engineering Studio',
        taxId: 'PL5210000000',
        address: 'ul. Świętokrzyska 18/4, 00-052 Warszawa, Poland',
        email: 'billing@example.com',
        phone: '+48 500 000 000',
        bankName: 'Example Bank PL',
        iban: 'PL61 1090 1014 0000 0712 1981 2874',
        swift: 'WBKPPLPP',
      },
      buyer: {
        name: 'Nordic Commerce GmbH',
        taxId: 'DE123456789',
        address: 'Friedrichstraße 114A, 10117 Berlin, Germany',
        email: 'ap@nordic-example.de',
        phone: '+49 30 0000 000',
        bankName: '',
        iban: '',
        swift: '',
      },
      items: [
        {
          id: 'sample-1',
          description: 'Playwright & Java E2E Test Automation Audit (checkout, auth, CI pipeline)',
          qtyMilli: 1000,
          unit: 'service',
          unitPriceMinor: currency === 'PLN' ? 680000 : 160000,
          discountBps: 0,
          vatRate: currency === 'PLN' ? '23' : 'np',
        },
        {
          id: 'sample-2',
          description: 'Implementation of smoke suite & GitHub Actions parallel shards',
          qtyMilli: 24000,
          unit: 'hr',
          unitPriceMinor: currency === 'PLN' ? 32000 : 7500,
          discountBps: 1000,
          vatRate: currency === 'PLN' ? '23' : 'np',
        },
        {
          id: 'sample-3',
          description: 'Technical workshop & flaky-test remediation playbook',
          qtyMilli: 1500,
          unit: 'day',
          unitPriceMinor: currency === 'PLN' ? 180000 : 42000,
          discountBps: 0,
          vatRate: currency === 'PLN' ? '8' : 'np',
        },
      ],
      docDiscountBps: 500,
      paymentMethod: 'Bank transfer (14 days)',
      notes: 'Scope covers advisory and repository delivery. Estimate valid for 14 calendar days.',
      showBankDetails: true,
    };
  }

  return {
    type: 'estimate',
    number: buildDefaultDocumentNumber('estimate', 'pl', year),
    issueDate: today,
    dueDate: due,
    currency,
    docLocale: 'pl',
    seller: {
      name: 'Tobix Usługi Inżynieryjne QA',
      taxId: 'PL5210000000',
      address: 'ul. Świętokrzyska 18/4, 00-052 Warszawa',
      email: 'biuro@example.pl',
      phone: '+48 500 000 000',
      bankName: 'Bank Przykładowy SA',
      iban: 'PL61 1090 1014 0000 0712 1981 2874',
      swift: 'WBKPPLPP',
    },
    buyer: {
      name: 'Przykładowa Spółka Łódź Sp. z o.o.',
      taxId: '7250000000',
      address: 'ul. Piotrkowska 104, 90-004 Łódź',
      email: 'finanse@przyklad-klient.pl',
      phone: '+48 42 000 00 00',
      bankName: '',
      iban: '',
      swift: '',
    },
    items: [
      {
        id: 'sample-1',
        description: 'Audyt automatyzacji testów QA (Playwright + TypeScript) oraz przegląd architektury CI/CD',
        qtyMilli: 1000,
        unit: 'usł.',
        unitPriceMinor: currency === 'PLN' ? 680000 : 160000,
        discountBps: 0,
        vatRate: '23',
      },
      {
        id: 'sample-2',
        description: 'Wdrożenie zestawu testów E2E i optymalizacja równoległych przebiegów',
        qtyMilli: 16500,
        unit: 'godz.',
        unitPriceMinor: currency === 'PLN' ? 32000 : 7500,
        discountBps: 1000,
        vatRate: '23',
      },
      {
        id: 'sample-3',
        description: 'Szkolenie zespołu oraz dokumentacja utrzymaniowa (język polski)',
        qtyMilli: 1000,
        unit: 'dniówka',
        unitPriceMinor: currency === 'PLN' ? 185000 : 42000,
        discountBps: 0,
        vatRate: '8',
      },
    ],
    docDiscountBps: 500,
    paymentMethod: 'Przelew bankowy (14 dni)',
    notes: 'Zakres obejmuje konsultacje oraz przekazanie repozytorium testów. Wycena ważna 14 dni od daty wystawienia.',
    showBankDetails: true,
  };
}
