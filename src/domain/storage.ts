import {
  MAX_DISCOUNT_BPS,
  MAX_MONEY_MINOR,
  MAX_QTY_MILLI,
  isValidCurrency,
  isValidVatRate,
  isWithinDocumentTotalsBounds,
} from './money.ts';
import { createBlankDocument, createEmptyParty, createSampleDocument } from './samples.ts';
import type {
  BackupPayload,
  Currency,
  DataState,
  DocumentType,
  InvoiceDocument,
  LineItem,
  Locale,
  PartyInfo,
  PartyTemplate,
  SettingsState,
} from './types.ts';

export const SETTINGS_KEY = 'invoicepixel_settings_v1';
export const DATA_KEY = 'invoicepixel_data_v1';

export const MAX_TEXT = 240;
export const MAX_DOC_NUMBER = 48;
export const MAX_UNIT = 16;
export const MAX_PAYMENT_METHOD = 160;
export const MAX_DESC = 600;
export const MAX_NOTES = 2000;
export const MAX_TAX_ID = 80;
export const MAX_PHONE = 64;
export const MAX_IBAN = 80;
export const MAX_SWIFT = 32;
export const MAX_TEMPLATES = 100;
export const MAX_ITEMS = 250;
export const MAX_BACKUP_BYTES = 2 * 1024 * 1024;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const probeKey = SETTINGS_KEY;
    // Probe read-only to avoid polluting storage keys.
    void window.localStorage.getItem(probeKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface ResolveLocaleInput {
  pathname: string;
  savedLocale?: string | null;
  languages?: readonly string[] | null;
}

export function resolveInitialLocale({
  pathname,
  savedLocale,
  languages,
}: ResolveLocaleInput): Locale {
  if (pathname === '/pl' || pathname.startsWith('/pl/')) {
    return 'pl';
  }
  if (savedLocale === 'pl' || savedLocale === 'en') {
    return savedLocale;
  }
  const preferred = languages?.find((lang) => typeof lang === 'string' && lang.trim().length > 0);
  return preferred?.trim().toLowerCase().startsWith('pl') ? 'pl' : 'en';
}

export function getBrowserLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') {
    return [];
  }
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return typeof navigator.language === 'string' && navigator.language.trim()
    ? [navigator.language]
    : [];
}

export function getDefaultCurrencyForLocale(locale: Locale): Currency {
  return locale === 'pl' ? 'PLN' : 'EUR';
}

export function getDefaultSettings(locale: Locale = 'pl'): SettingsState {
  return {
    uiLocale: locale,
    defaultDocLocale: locale,
    defaultCurrency: getDefaultCurrencyForLocale(locale),
    lastSellerId: null,
  };
}

export function getDefaultData(docLocale: Locale = 'pl', currency: Currency = 'PLN'): DataState {
  return {
    draft: createSampleDocument(docLocale, currency),
    sellers: [],
    clients: [],
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.replace(/\r\n/g, '\n').replace(/\u0000/g, '').slice(0, maxLen);
}

function sanitizeLocale(value: unknown, fallback: Locale): Locale {
  return value === 'pl' || value === 'en' ? value : fallback;
}

function sanitizeDocumentType(value: unknown, fallback: DocumentType): DocumentType {
  return value === 'estimate' || value === 'quote' || value === 'proforma' ? value : fallback;
}

function sanitizeIsoDate(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return value;
  }
  return fallback;
}

function sanitizeIntInRange(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max) {
    return value;
  }
  return fallback;
}

function sanitizeParty(raw: unknown): PartyInfo {
  const empty = createEmptyParty();
  if (!isPlainObject(raw)) return empty;
  return {
    name: sanitizeString(raw.name, MAX_TEXT),
    taxId: sanitizeString(raw.taxId, MAX_TAX_ID),
    address: sanitizeString(raw.address, MAX_DESC),
    email: sanitizeString(raw.email, MAX_TEXT),
    phone: sanitizeString(raw.phone, MAX_PHONE),
    bankName: sanitizeString(raw.bankName, MAX_TEXT),
    iban: sanitizeString(raw.iban, MAX_IBAN),
    swift: sanitizeString(raw.swift, MAX_SWIFT),
  };
}

function sanitizePartyTemplate(raw: unknown): PartyTemplate | null {
  if (!isPlainObject(raw)) return null;
  const id = sanitizeString(raw.id, 80).trim();
  const label = sanitizeString(raw.label, MAX_TEXT).trim();
  if (!id || !label) return null;
  const party = sanitizeParty(raw);
  const updatedAt = sanitizeString(raw.updatedAt, 40, new Date().toISOString());
  return { id, label, updatedAt, ...party };
}

function sanitizeLineItem(raw: unknown, idx: number): LineItem | null {
  if (!isPlainObject(raw)) return null;
  const id = sanitizeString(raw.id, 80).trim() || `item-${idx + 1}`;
  const description = sanitizeString(raw.description, MAX_DESC);
  const qtyMilli = sanitizeIntInRange(raw.qtyMilli, 1, MAX_QTY_MILLI, 1000);
  const unit = sanitizeString(raw.unit, MAX_UNIT, 'szt.');
  const unitPriceMinor = sanitizeIntInRange(raw.unitPriceMinor, 0, MAX_MONEY_MINOR, 0);
  const discountBps = sanitizeIntInRange(raw.discountBps, 0, MAX_DISCOUNT_BPS, 0);
  const vatRate = isValidVatRate(raw.vatRate) ? raw.vatRate : '23';
  return { id, description, qtyMilli, unit, unitPriceMinor, discountBps, vatRate };
}

export function validateSettings(raw: unknown): SettingsState | null {
  if (!isPlainObject(raw)) return null;
  const defaults = getDefaultSettings();
  return {
    uiLocale: sanitizeLocale(raw.uiLocale, defaults.uiLocale),
    defaultDocLocale: sanitizeLocale(raw.defaultDocLocale, defaults.defaultDocLocale),
    defaultCurrency: isValidCurrency(raw.defaultCurrency) ? raw.defaultCurrency : defaults.defaultCurrency,
    lastSellerId: typeof raw.lastSellerId === 'string' && raw.lastSellerId.trim() ? raw.lastSellerId.trim().slice(0, 80) : null,
  };
}

export function validateDocument(raw: unknown): InvoiceDocument | null {
  if (!isPlainObject(raw)) return null;
  const docLocale = sanitizeLocale(raw.docLocale, 'pl');
  const currency = isValidCurrency(raw.currency) ? raw.currency : 'PLN';
  const fallbackDoc = createSampleDocument(docLocale, currency);

  const itemsRaw = Array.isArray(raw.items) ? raw.items.slice(0, MAX_ITEMS) : [];
  const items: LineItem[] = [];
  for (let i = 0; i < itemsRaw.length; i += 1) {
    const parsed = sanitizeLineItem(itemsRaw[i], i);
    if (parsed) items.push(parsed);
  }

  const docDiscountBps = sanitizeIntInRange(raw.docDiscountBps, 0, MAX_DISCOUNT_BPS, 0);
  if (!isWithinDocumentTotalsBounds(items, docDiscountBps)) {
    return null;
  }

  return {
    type: sanitizeDocumentType(raw.type, fallbackDoc.type),
    number: sanitizeString(raw.number, MAX_DOC_NUMBER, fallbackDoc.number),
    issueDate: sanitizeIsoDate(raw.issueDate, fallbackDoc.issueDate),
    dueDate: sanitizeIsoDate(raw.dueDate, fallbackDoc.dueDate),
    currency,
    docLocale,
    seller: sanitizeParty(raw.seller),
    buyer: sanitizeParty(raw.buyer),
    items,
    docDiscountBps,
    paymentMethod: sanitizeString(raw.paymentMethod, MAX_PAYMENT_METHOD, fallbackDoc.paymentMethod),
    notes: sanitizeString(raw.notes, MAX_NOTES),
    showBankDetails: typeof raw.showBankDetails === 'boolean' ? raw.showBankDetails : true,
  };
}

function sanitizeTemplatesArray(raw: unknown): PartyTemplate[] {
  if (!Array.isArray(raw)) return [];
  const out: PartyTemplate[] = [];
  const seenIds = new Set<string>();
  for (const entry of raw.slice(0, MAX_TEMPLATES)) {
    const tpl = sanitizePartyTemplate(entry);
    if (!tpl || seenIds.has(tpl.id)) continue;
    seenIds.add(tpl.id);
    out.push(tpl);
  }
  return out;
}

export function validateData(raw: unknown): DataState | null {
  if (!isPlainObject(raw)) return null;
  const draft = validateDocument(raw.draft);
  if (!draft) return null;
  return {
    draft,
    sellers: sanitizeTemplatesArray(raw.sellers),
    clients: sanitizeTemplatesArray(raw.clients),
  };
}

interface LoadSettingsOptions {
  pathname?: string;
  languages?: readonly string[] | null;
}

export function loadSettings(
  storage: StorageLike | null,
  options?: LoadSettingsOptions,
): { state: SettingsState; ok: boolean } {
  const pathname = options?.pathname ?? '';
  const languages = options?.languages;
  const fallbackLocale =
    options !== undefined ? resolveInitialLocale({ pathname, languages }) : 'pl';
  const defaults = getDefaultSettings(fallbackLocale);

  if (!storage) return { state: defaults, ok: false };
  try {
    const raw = storage.getItem(SETTINGS_KEY);
    if (!raw) return { state: defaults, ok: true };
    const parsed: unknown = JSON.parse(raw);
    const validated = validateSettings(parsed);
    if (!validated) return { state: defaults, ok: true };
    if (options !== undefined) {
      const uiLocale = resolveInitialLocale({
        pathname,
        savedLocale: validated.uiLocale,
        languages,
      });
      return { state: { ...validated, uiLocale }, ok: true };
    }
    return { state: validated, ok: true };
  } catch {
    return { state: defaults, ok: false };
  }
}

export function saveSettings(storage: StorageLike | null, settings: SettingsState): boolean {
  if (!storage) return false;
  try {
    const safe = validateSettings(settings) ?? getDefaultSettings();
    storage.setItem(SETTINGS_KEY, JSON.stringify(safe));
    return true;
  } catch {
    return false;
  }
}

export function loadData(
  storage: StorageLike | null,
  fallbackLocale: Locale = 'pl',
  fallbackCurrency: Currency = 'PLN',
): { state: DataState; ok: boolean } {
  const defaults = getDefaultData(fallbackLocale, fallbackCurrency);
  if (!storage) return { state: defaults, ok: false };
  try {
    const raw = storage.getItem(DATA_KEY);
    if (!raw) return { state: defaults, ok: true };
    const parsed: unknown = JSON.parse(raw);
    const validated = validateData(parsed);
    return { state: validated ?? defaults, ok: true };
  } catch {
    return { state: defaults, ok: false };
  }
}

export function saveData(storage: StorageLike | null, data: DataState): boolean {
  if (!storage) return false;
  try {
    const safe = validateData(data);
    if (!safe) return false;
    storage.setItem(DATA_KEY, JSON.stringify(safe));
    return true;
  } catch {
    return false;
  }
}

export function resetDraftInStorage(storage: StorageLike | null, options: LoadSettingsOptions): void {
  const { state: settings } = loadSettings(storage, options);
  const { defaultDocLocale, defaultCurrency } = settings;
  const { state: data } = loadData(storage, defaultDocLocale, defaultCurrency);
  const saved = saveData(storage, {
    ...data,
    draft: createBlankDocument(defaultDocLocale, defaultCurrency),
  });
  if (!saved) {
    saveSettings(storage, settings);
  }
}

export function generateTemplateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function upsertPartyTemplate(
  list: readonly PartyTemplate[],
  party: PartyInfo,
  label: string,
  existingId?: string | null,
  nowIso: string = new Date().toISOString(),
): { list: PartyTemplate[]; template: PartyTemplate } {
  const cleanLabel = label.trim().slice(0, MAX_TEXT) || party.name.trim().slice(0, MAX_TEXT);
  if (!cleanLabel) {
    throw new Error('Template label is required');
  }
  const safeParty = sanitizeParty(party);

  if (existingId) {
    const idx = list.findIndex((item) => item.id === existingId);
    if (idx !== -1) {
      const updated: PartyTemplate = {
        ...safeParty,
        id: existingId,
        label: cleanLabel,
        updatedAt: nowIso,
      };
      const next = [...list];
      next[idx] = updated;
      return { list: next, template: updated };
    }
  }

  const created: PartyTemplate = {
    ...safeParty,
    id: generateTemplateId('tpl'),
    label: cleanLabel,
    updatedAt: nowIso,
  };
  return { list: [created, ...list].slice(0, MAX_TEMPLATES), template: created };
}

export function deletePartyTemplate(list: readonly PartyTemplate[], id: string): PartyTemplate[] {
  return list.filter((item) => item.id !== id);
}

export function serializeBackup(settings: SettingsState, data: DataState): string {
  const payload: BackupPayload = {
    schema: 'invoicepixel-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: validateSettings(settings) ?? getDefaultSettings(),
    data: validateData(data) ?? getDefaultData(),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function parseAndValidateBackup(rawJson: string): { settings: SettingsState; data: DataState } | null {
  if (typeof rawJson !== 'string' || rawJson.length === 0 || rawJson.length > MAX_BACKUP_BYTES) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isPlainObject(parsed)) return null;
    if (parsed.schema !== 'invoicepixel-backup' || parsed.version !== 1) return null;
    const settings = validateSettings(parsed.settings);
    const data = validateData(parsed.data);
    if (!settings || !data) return null;
    return { settings, data };
  } catch {
    return null;
  }
}
