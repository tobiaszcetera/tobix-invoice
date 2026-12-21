import type { DocumentType, Locale, VatRate } from './domain/types.ts';

export const KSEF_DISCLAIMER: Record<Locale, string> = {
  pl: 'Dokument ma charakter informacyjny / handlowy (wycena, kosztorys lub proforma) i nie stanowi faktury VAT ani nie zastępuje faktury ustrukturyzowanej wystawianej w Krajowym Systemie e-Faktur (KSeF).',
  en: "This document is for commercial/informational purposes only (estimate, quote, or proforma) and is neither a tax VAT invoice nor a substitute for a structured invoice issued via Poland's National e-Invoicing System (KSeF).",
};

export interface DocCopy {
  typeTitle: Record<DocumentType, string>;
  typeFilenameSlug: Record<DocumentType, string>;
  typeBadge: Record<DocumentType, string>;
  issueDate: string;
  dueDate: Record<DocumentType, string>;
  currency: string;
  seller: string;
  buyer: string;
  taxId: string;
  email: string;
  phone: string;
  bankDetails: string;
  iban: string;
  swift: string;
  colNo: string;
  colDescription: string;
  colQty: string;
  colUnit: string;
  colUnitPrice: string;
  colDiscount: string;
  colVat: string;
  colNet: string;
  vatSummaryTitle: string;
  vatRateCol: string;
  netBeforeDiscountCol: string;
  docDiscountCol: string;
  netCol: string;
  vatAmountCol: string;
  grossCol: string;
  subtotalNet: string;
  lineDiscountsInfo: string;
  globalDiscountLabel: string;
  totalNet: string;
  totalVat: string;
  totalDue: string;
  paymentMethod: string;
  notes: string;
  disclaimerLabel: string;
  disclaimer: string;
  pageLabel: (current: number, total: number) => string;
  emptyItems: string;
  vatRateShort: Record<VatRate, string>;
  vatRateNote: Record<VatRate, string>;
  defaultPaymentMethod: string;
  generatedLocally: string;
}

const DOC_COPY_PL: DocCopy = {
  typeTitle: {
    estimate: 'Wycena',
    quote: 'Kosztorys',
    proforma: 'Faktura Proforma',
  },
  typeFilenameSlug: {
    estimate: 'wycena',
    quote: 'kosztorys',
    proforma: 'proforma',
  },
  typeBadge: {
    estimate: 'DOKUMENT HANDLOWY',
    quote: 'KOSZTORYS B2B',
    proforma: 'PROFORMA (NIE-VAT)',
  },
  issueDate: 'Data wystawienia',
  dueDate: {
    estimate: 'Ważna do',
    quote: 'Ważny do',
    proforma: 'Termin płatności',
  },
  currency: 'Waluta',
  seller: 'Sprzedawca',
  buyer: 'Nabywca',
  taxId: 'NIP / VAT ID',
  email: 'E-mail',
  phone: 'Tel.',
  bankDetails: 'Dane bankowe',
  iban: 'IBAN / Nr rachunku',
  swift: 'SWIFT / BIC',
  colNo: 'Lp.',
  colDescription: 'Nazwa usługi / towaru',
  colQty: 'Ilość',
  colUnit: 'Jm.',
  colUnitPrice: 'Cena netto',
  colDiscount: 'Rabat',
  colVat: 'VAT',
  colNet: 'Wartość netto',
  vatSummaryTitle: 'Podsumowanie wg stawek VAT',
  vatRateCol: 'Stawka',
  netBeforeDiscountCol: 'Przed rab.',
  docDiscountCol: 'Rabat gł.',
  netCol: 'Netto',
  vatAmountCol: 'Kwota VAT',
  grossCol: 'Brutto',
  subtotalNet: 'Suma netto (przed rabatem gł.)',
  lineDiscountsInfo: 'W tym rabaty pozycyjne',
  globalDiscountLabel: 'Rabat globalny',
  totalNet: 'Razem netto',
  totalVat: 'Razem VAT',
  totalDue: 'Razem do zapłaty',
  paymentMethod: 'Metoda płatności',
  notes: 'Uwagi / warunki płatności',
  disclaimerLabel: 'Nota prawna (KSeF)',
  disclaimer: KSEF_DISCLAIMER.pl,
  pageLabel: (current, total) => `Strona ${current} / ${total}`,
  emptyItems: 'Brak pozycji na dokumencie.',
  vatRateShort: {
    '23': '23%',
    '8': '8%',
    '5': '5%',
    '0': '0%',
    zw: 'zw.',
    np: 'np.',
  },
  vatRateNote: {
    '23': '23%',
    '8': '8%',
    '5': '5%',
    '0': '0%',
    zw: 'zw. (zwolniony)',
    np: 'np. (odwrotne obciążenie / poza terytorium)',
  },
  defaultPaymentMethod: 'Przelew bankowy (14 dni)',
  generatedLocally: 'Wygenerowano lokalnie — InvoicePixel Engine (invoice.tobix.app)',
};

const DOC_COPY_EN: DocCopy = {
  typeTitle: {
    estimate: 'Estimate',
    quote: 'Quote',
    proforma: 'Proforma Invoice',
  },
  typeFilenameSlug: {
    estimate: 'estimate',
    quote: 'quote',
    proforma: 'proforma',
  },
  typeBadge: {
    estimate: 'COMMERCIAL ESTIMATE',
    quote: 'B2B QUOTE',
    proforma: 'PROFORMA (NON-TAX)',
  },
  issueDate: 'Issue Date',
  dueDate: {
    estimate: 'Valid Until',
    quote: 'Valid Until',
    proforma: 'Payment Due',
  },
  currency: 'Currency',
  seller: 'Seller',
  buyer: 'Buyer',
  taxId: 'Tax / VAT ID',
  email: 'Email',
  phone: 'Phone',
  bankDetails: 'Bank Details',
  iban: 'IBAN / Account',
  swift: 'SWIFT / BIC',
  colNo: '#',
  colDescription: 'Description',
  colQty: 'Qty',
  colUnit: 'Unit',
  colUnitPrice: 'Unit Net',
  colDiscount: 'Disc.',
  colVat: 'VAT',
  colNet: 'Line Net',
  vatSummaryTitle: 'VAT Breakdown',
  vatRateCol: 'Rate',
  netBeforeDiscountCol: 'Net Before Disc.',
  docDiscountCol: 'Global Disc.',
  netCol: 'Net',
  vatAmountCol: 'VAT Amount',
  grossCol: 'Gross',
  subtotalNet: 'Subtotal net (before global disc.)',
  lineDiscountsInfo: 'Includes line discounts',
  globalDiscountLabel: 'Global discount',
  totalNet: 'Total Net',
  totalVat: 'Total VAT',
  totalDue: 'Total Due',
  paymentMethod: 'Payment Method',
  notes: 'Notes / Payment Terms',
  disclaimerLabel: 'Legal Notice (KSeF)',
  disclaimer: KSEF_DISCLAIMER.en,
  pageLabel: (current, total) => `Page ${current} / ${total}`,
  emptyItems: 'No line items added.',
  vatRateShort: {
    '23': '23%',
    '8': '8%',
    '5': '5%',
    '0': '0%',
    zw: 'exempt',
    np: 'RC (np)',
  },
  vatRateNote: {
    '23': '23%',
    '8': '8%',
    '5': '5%',
    '0': '0%',
    zw: 'exempt (zw.)',
    np: 'reverse charge (np.)',
  },
  defaultPaymentMethod: 'Bank transfer (14 days)',
  generatedLocally: 'Generated locally — InvoicePixel Engine (invoice.tobix.app)',
};

export function getDocCopy(locale: Locale): DocCopy {
  return locale === 'pl' ? DOC_COPY_PL : DOC_COPY_EN;
}

export interface UiCopy {
  pageTitle: string;
  brandSubtitle: string;
  clientSideBadge: string;
  uiLangLabel: string;
  loadSample: string;
  clearDocument: string;
  exportJson: string;
  importJson: string;
  downloadPdf: string;
  generatingPdf: string;
  localBannerTitle: string;
  localBannerBody: string;
  tabEditor: string;
  tabPreview: string;
  previewHeader: string;
  previewHint: string;
  sectionDoc: string;
  docTypeLabel: string;
  docTypeOptions: Record<DocumentType, string>;
  docLocaleLabel: string;
  docLocaleOptions: Record<Locale, string>;
  docNumberLabel: string;
  applyPrefixTitle: string;
  issueDateLabel: string;
  dueDateLabel: string;
  currencyLabel: string;
  globalDiscountLabel: string;
  sectionSeller: string;
  sectionBuyer: string;
  templatePlaceholder: string;
  saveTemplate: string;
  overwriteTemplate: string;
  deleteTemplate: string;
  templateNamePlaceholder: string;
  showBankDetails: string;
  fieldName: string;
  fieldTaxId: string;
  fieldAddress: string;
  fieldEmail: string;
  fieldPhone: string;
  fieldBankName: string;
  fieldIban: string;
  fieldSwift: string;
  sectionItems: string;
  addItem: string;
  itemDescriptionPlaceholder: string;
  itemQty: string;
  itemUnit: string;
  itemUnitPrice: string;
  itemDiscount: string;
  itemVat: string;
  itemLineNet: string;
  itemLineGrossEst: string;
  duplicateItem: string;
  removeItem: string;
  moveUp: string;
  moveDown: string;
  invalidNumberHint: string;
  totalsLimitHint: string;
  maxItemsReached: (max: number) => string;
  sectionPayment: string;
  paymentMethodLabel: string;
  notesLabel: string;
  summaryBarNet: string;
  summaryBarVat: string;
  summaryBarGross: string;
  footerHome: string;
  footerPrivacy: string;
  footerCookies: string;
  footerLocalNote: string;
  toastSampleLoaded: string;
  toastCleared: string;
  toastTemplateSaved: string;
  toastTemplateUpdated: string;
  toastTemplateDeleted: string;
  toastTemplateLoaded: string;
  toastTemplateNameRequired: string;
  toastPdfExported: (filename: string) => string;
  toastPdfError: string;
  toastBackupExported: string;
  toastBackupImported: string;
  toastBackupError: string;
  toastStorageWarning: string;
  vatRateOption: Record<VatRate, string>;
  noItemsWarning: string;
  previewOverflowHint: (count: number) => string;
  confirmLoadSample: string;
  confirmClear: string;
}

const UI_COPY_PL: UiCopy = {
  pageTitle: 'InvoicePixel Engine — Darmowy generator wycen, kosztorysów i proform PDF online | Tobix.app',
  brandSubtitle: 'Wyceny, kosztorysy i proformy PDF',
  clientSideBadge: '100% CLIENT-SIDE',
  uiLangLabel: 'UI',
  loadSample: 'Wczytaj przykład',
  clearDocument: 'Nowy / Wyczyść',
  exportJson: 'Eksport JSON',
  importJson: 'Import JSON',
  downloadPdf: 'Pobierz PDF',
  generatingPdf: 'Generuję PDF…',
  localBannerTitle: '100% lokalne przetwarzanie • Zero backendu',
  localBannerBody:
    'Dane kontrahentów, kwoty i pliki PDF powstają wyłącznie w Twojej przeglądarce (2 klucze localStorage).',
  tabEditor: 'Edytor',
  tabPreview: 'Podgląd A4',
  previewHeader: 'Podgląd kartki A4 na żywo',
  previewHint: 'Wektorowy PDF 1:1 • Polskie znaki (TTF)',
  sectionDoc: '1. Parametry dokumentu',
  docTypeLabel: 'Typ dokumentu',
  docTypeOptions: {
    estimate: 'Wycena',
    quote: 'Kosztorys',
    proforma: 'Proforma',
  },
  docLocaleLabel: 'Język dokumentu (PDF)',
  docLocaleOptions: {
    pl: 'Polski (PL)',
    en: 'English (EN)',
  },
  docNumberLabel: 'Numer dokumentu',
  applyPrefixTitle: 'Ustaw domyślny numer dla typu i języka',
  issueDateLabel: 'Data wystawienia',
  dueDateLabel: 'Ważność / termin płatności',
  currencyLabel: 'Waluta',
  globalDiscountLabel: 'Rabat globalny (%)',
  sectionSeller: '2. Sprzedawca',
  sectionBuyer: '3. Nabywca',
  templatePlaceholder: '— Wybierz szablon —',
  saveTemplate: 'Zapisz nowy',
  overwriteTemplate: 'Nadpisz',
  deleteTemplate: 'Usuń',
  templateNamePlaceholder: 'Nazwa szablonu (opcjonalnie)',
  showBankDetails: 'Pokaż rachunek bankowy na dokumencie',
  fieldName: 'Nazwa firmy / Imię i nazwisko',
  fieldTaxId: 'NIP / VAT ID',
  fieldAddress: 'Adres',
  fieldEmail: 'E-mail',
  fieldPhone: 'Telefon',
  fieldBankName: 'Nazwa banku',
  fieldIban: 'IBAN / Numer rachunku',
  fieldSwift: 'SWIFT / BIC',
  sectionItems: '4. Pozycje dokumentu',
  addItem: '+ Dodaj pozycję',
  itemDescriptionPlaceholder: 'Np. Audyt automatyzacji testów Playwright (E2E)',
  itemQty: 'Ilość',
  itemUnit: 'Jm.',
  itemUnitPrice: 'Cena netto',
  itemDiscount: 'Rabat (%)',
  itemVat: 'Stawka VAT',
  itemLineNet: 'Netto',
  itemLineGrossEst: 'Brutto (szac.)',
  duplicateItem: 'Duplikuj',
  removeItem: 'Usuń',
  moveUp: 'W górę',
  moveDown: 'W dół',
  invalidNumberHint: 'Wpisz poprawną wartość liczbową (przecinek lub kropka).',
  totalsLimitHint: 'Wartość przekracza bezpieczny limit sumy dokumentu (9 999 999 999,99).',
  maxItemsReached: (max) => `Osiągnięto maksymalną liczbę pozycji (${max}).`,
  sectionPayment: '5. Płatność i uwagi',
  paymentMethodLabel: 'Metoda płatności',
  notesLabel: 'Uwagi / warunki realizacji',
  summaryBarNet: 'Netto',
  summaryBarVat: 'VAT',
  summaryBarGross: 'Do zapłaty',
  footerHome: 'Tobix.app',
  footerPrivacy: 'Prywatność',
  footerCookies: 'Cookies',
  footerLocalNote: 'Zero backendu • Zero trackerów • Wyłącznie 2 klucze localStorage',
  toastSampleLoaded: 'Wczytano przykładowy dokument B2B.',
  toastCleared: 'Utworzono czysty szkic dokumentu.',
  toastTemplateSaved: 'Zapisano nowy szablon lokalnie.',
  toastTemplateUpdated: 'Zaktualizowano zaznaczony szablon.',
  toastTemplateDeleted: 'Usunięto szablon.',
  toastTemplateLoaded: 'Wczytano dane z szablonu.',
  toastTemplateNameRequired: 'Podaj nazwę firmy lub etykietę szablonu.',
  toastPdfExported: (filename) => `Wygenerowano ${filename}`,
  toastPdfError: 'Nie udało się wygenerować pliku PDF.',
  toastBackupExported: 'Wyeksportowano lokalny backup JSON.',
  toastBackupImported: 'Zaimportowano backup JSON.',
  toastBackupError: 'Nieprawidłowy lub uszkodzony plik backupu JSON.',
  toastStorageWarning: 'Tryb prywatny lub brak dostępu do localStorage — zmiany działają w pamięci sesji.',
  vatRateOption: {
    '23': '23%',
    '8': '8%',
    '5': '5%',
    '0': '0%',
    zw: 'zw. (zwolniony)',
    np: 'np. (reverse charge)',
  },
  noItemsWarning: 'Dodaj co najmniej jedną pozycję, aby wygenerować pełny kosztorys.',
  previewOverflowHint: (count) =>
    `Przy ${count} pozycjach eksport PDF automatycznie podzieli dokument na kolejne strony A4 z powtórzonym nagłówkiem tabeli.`,
  confirmLoadSample: 'Czy zastąpić bieżący szkic przykładowym dokumentem?',
  confirmClear: 'Czy wyczyścić bieżący szkic i rozpocząć nowy dokument?',
};

const UI_COPY_EN: UiCopy = {
  pageTitle: 'InvoicePixel Engine — Free Client-Side Estimate, Quote & Proforma PDF Generator | Tobix.app',
  brandSubtitle: 'Client-side PDF estimates, quotes & proformas',
  clientSideBadge: '100% CLIENT-SIDE',
  uiLangLabel: 'UI',
  loadSample: 'Load Sample',
  clearDocument: 'New / Clear',
  exportJson: 'Export JSON',
  importJson: 'Import JSON',
  downloadPdf: 'Download PDF',
  generatingPdf: 'Generating PDF…',
  localBannerTitle: '100% local processing • Zero backend',
  localBannerBody:
    'Client details, amounts, and PDF files are processed solely in your browser (2 localStorage keys).',
  tabEditor: 'Editor',
  tabPreview: 'A4 Preview',
  previewHeader: 'Live A4 Preview',
  previewHint: 'Vector PDF 1:1 • Embedded TTF glyphs',
  sectionDoc: '1. Document Details',
  docTypeLabel: 'Document Type',
  docTypeOptions: {
    estimate: 'Estimate',
    quote: 'Quote',
    proforma: 'Proforma',
  },
  docLocaleLabel: 'Document Language (PDF)',
  docLocaleOptions: {
    pl: 'Polski (PL)',
    en: 'English (EN)',
  },
  docNumberLabel: 'Document Number',
  applyPrefixTitle: 'Apply default numbering for type and language',
  issueDateLabel: 'Issue Date',
  dueDateLabel: 'Valid Until / Payment Due',
  currencyLabel: 'Currency',
  globalDiscountLabel: 'Global Discount (%)',
  sectionSeller: '2. Seller',
  sectionBuyer: '3. Buyer',
  templatePlaceholder: '— Select template —',
  saveTemplate: 'Save New',
  overwriteTemplate: 'Overwrite',
  deleteTemplate: 'Delete',
  templateNamePlaceholder: 'Template label (optional)',
  showBankDetails: 'Show bank details on document',
  fieldName: 'Company / Full Name',
  fieldTaxId: 'Tax / VAT ID',
  fieldAddress: 'Address',
  fieldEmail: 'Email',
  fieldPhone: 'Phone',
  fieldBankName: 'Bank Name',
  fieldIban: 'IBAN / Account Number',
  fieldSwift: 'SWIFT / BIC',
  sectionItems: '4. Line Items',
  addItem: '+ Add Item',
  itemDescriptionPlaceholder: 'e.g. Playwright E2E test automation audit',
  itemQty: 'Qty',
  itemUnit: 'Unit',
  itemUnitPrice: 'Unit Net',
  itemDiscount: 'Disc. (%)',
  itemVat: 'VAT Rate',
  itemLineNet: 'Net',
  itemLineGrossEst: 'Gross (est.)',
  duplicateItem: 'Duplicate',
  removeItem: 'Remove',
  moveUp: 'Move up',
  moveDown: 'Move down',
  invalidNumberHint: 'Enter a valid number (comma or dot accepted).',
  totalsLimitHint: 'Value exceeds the safe document total limit (9,999,999,999.99).',
  maxItemsReached: (max) => `Maximum number of line items reached (${max}).`,
  sectionPayment: '5. Payment & Notes',
  paymentMethodLabel: 'Payment Method',
  notesLabel: 'Notes / Terms',
  summaryBarNet: 'Net',
  summaryBarVat: 'VAT',
  summaryBarGross: 'Total Due',
  footerHome: 'Tobix.app',
  footerPrivacy: 'Privacy',
  footerCookies: 'Cookies',
  footerLocalNote: 'Zero backend • Zero trackers • Strictly 2 localStorage keys',
  toastSampleLoaded: 'Loaded sample B2B document.',
  toastCleared: 'Started a clean document draft.',
  toastTemplateSaved: 'Saved new local template.',
  toastTemplateUpdated: 'Updated selected template.',
  toastTemplateDeleted: 'Template deleted.',
  toastTemplateLoaded: 'Template applied.',
  toastTemplateNameRequired: 'Enter a company name or template label first.',
  toastPdfExported: (filename) => `Generated ${filename}`,
  toastPdfError: 'Failed to generate PDF file.',
  toastBackupExported: 'Exported local JSON backup.',
  toastBackupImported: 'Imported JSON backup.',
  toastBackupError: 'Invalid or corrupted JSON backup file.',
  toastStorageWarning: 'Private browsing or unavailable localStorage — keeping changes in memory for this session.',
  vatRateOption: {
    '23': '23%',
    '8': '8%',
    '5': '5%',
    '0': '0%',
    zw: 'exempt (zw.)',
    np: 'reverse charge (np.)',
  },
  noItemsWarning: 'Add at least one line item to generate a complete quote.',
  previewOverflowHint: (count) =>
    `With ${count} items, PDF export automatically paginates onto multiple A4 pages with repeated table headers.`,
  confirmLoadSample: 'Replace the current draft with the sample document?',
  confirmClear: 'Clear the current draft and start a new document?',
};

export function getUiCopy(locale: Locale): UiCopy {
  return locale === 'pl' ? UI_COPY_PL : UI_COPY_EN;
}
