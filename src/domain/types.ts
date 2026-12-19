export type DocumentType = 'estimate' | 'quote' | 'proforma';
export type Locale = 'pl' | 'en';
export type Currency = 'PLN' | 'EUR' | 'USD';
export type VatRate = '23' | '8' | '5' | '0' | 'zw' | 'np';

export interface PartyInfo {
  name: string;
  taxId: string;
  address: string;
  email: string;
  phone: string;
  bankName: string;
  iban: string;
  swift: string;
}

export interface PartyTemplate extends PartyInfo {
  id: string;
  label: string;
  updatedAt: string;
}

export interface LineItem {
  id: string;
  description: string;
  qtyMilli: number;
  unit: string;
  unitPriceMinor: number;
  discountBps: number;
  vatRate: VatRate;
}

export interface InvoiceDocument {
  type: DocumentType;
  number: string;
  issueDate: string;
  dueDate: string;
  currency: Currency;
  docLocale: Locale;
  seller: PartyInfo;
  buyer: PartyInfo;
  items: LineItem[];
  docDiscountBps: number;
  paymentMethod: string;
  notes: string;
  showBankDetails: boolean;
}

export interface SettingsState {
  uiLocale: Locale;
  defaultDocLocale: Locale;
  defaultCurrency: Currency;
  lastSellerId: string | null;
}

export interface DataState {
  draft: InvoiceDocument;
  sellers: PartyTemplate[];
  clients: PartyTemplate[];
}

export interface BackupPayload {
  schema: 'invoicepixel-backup';
  version: 1;
  exportedAt: string;
  settings: SettingsState;
  data: DataState;
}

export interface LineCalculation {
  itemId: string;
  grossBaseNetMinor: number;
  lineDiscountMinor: number;
  lineNetMinor: number;
  estimatedVatMinor: number;
  estimatedGrossMinor: number;
}

export interface VatGroupSummary {
  vatRate: VatRate;
  numericRate: number;
  groupNetBeforeDocDiscountMinor: number;
  groupDocDiscountMinor: number;
  groupNetMinor: number;
  groupVatMinor: number;
  groupGrossMinor: number;
}

export interface DocumentTotals {
  lines: LineCalculation[];
  vatGroups: VatGroupSummary[];
  subtotalNetBeforeDocDiscountMinor: number;
  totalLineDiscountMinor: number;
  totalDocDiscountMinor: number;
  totalNetMinor: number;
  totalVatMinor: number;
  totalGrossMinor: number;
}
