import { useEffect, useRef, useState } from 'react';
import {
  CURRENCIES,
  VAT_RATES,
  formatBpsToInput,
  formatCurrency,
  formatMinorToInput,
  formatQtyToInput,
  isWithinDocumentTotalsBounds,
  parseMoneyToMinor,
  parsePercentToBps,
  parseQtyToMilli,
} from '../domain/money.ts';
import { buildDefaultDocumentNumber, getDocumentPrefix } from '../domain/samples.ts';
import {
  MAX_DESC,
  MAX_DOC_NUMBER,
  MAX_IBAN,
  MAX_ITEMS,
  MAX_NOTES,
  MAX_PAYMENT_METHOD,
  MAX_PHONE,
  MAX_SWIFT,
  MAX_TAX_ID,
  MAX_TEXT,
  MAX_UNIT,
} from '../domain/storage.ts';
import type {
  Currency,
  DocumentTotals,
  DocumentType,
  InvoiceDocument,
  LineItem,
  Locale,
  PartyInfo,
  PartyTemplate,
  VatRate,
} from '../domain/types.ts';
import type { UiCopy } from '../i18n.ts';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CopyIcon,
  PlusIcon,
  RefreshIcon,
  SaveIcon,
  TrashIcon,
} from './Icons.tsx';

function isIntermediateNumericDraft(raw: string): boolean {
  const trimmed = raw.trim().replace(/[\s\u00A0\u202F]/g, '');
  if (trimmed === '') return true;
  return /^\d+[,.]$/.test(trimmed);
}

interface NumericDraftInputProps {
  id?: string;
  value: string;
  placeholder?: string;
  ariaLabel?: string;
  invalid: boolean;
  maxLength?: number;
  onChange: (raw: string) => void;
  onFocus: () => void;
  onBlur: () => void;
}

function NumericDraftInput({
  id,
  value,
  placeholder,
  ariaLabel,
  invalid,
  maxLength = 20,
  onChange,
  onFocus,
  onBlur,
}: NumericDraftInputProps) {
  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={invalid}
      onChange={(e) => onChange(e.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
      className={`b2b-input tabular-nums-mono text-right ${invalid ? 'b2b-input-invalid' : ''}`}
    />
  );
}

interface PartySectionProps {
  sectionTitle: string;
  party: PartyInfo;
  templates: readonly PartyTemplate[];
  selectedTemplateId: string;
  showBankToggle?: boolean;
  showBankDetails?: boolean;
  accentClass: string;
  copy: UiCopy;
  onPartyChange: (next: PartyInfo) => void;
  onToggleBankDetails?: (show: boolean) => void;
  onSelectTemplate: (templateId: string) => void;
  onSaveTemplate: (label: string, overwriteId: string | null) => void;
  onDeleteTemplate: (templateId: string) => void;
}

function PartySection({
  sectionTitle,
  party,
  templates,
  selectedTemplateId,
  showBankToggle = false,
  showBankDetails = false,
  accentClass,
  copy,
  onPartyChange,
  onToggleBankDetails,
  onSelectTemplate,
  onSaveTemplate,
  onDeleteTemplate,
}: PartySectionProps) {
  const [tplLabel, setTplLabel] = useState('');

  const updateField = (key: keyof PartyInfo, val: string) => {
    onPartyChange({ ...party, [key]: val });
  };

  return (
    <section className="surface-card overflow-hidden">
      <div className={`flex items-center justify-between gap-2 border-b border-[#2A3548] px-4 py-3 border-l-4 ${accentClass}`}>
        <h2 className="text-sm font-semibold text-[#E6EDF3]">{sectionTitle}</h2>
        <span className="font-mono text-[10px] text-[#9BA8BC]">
          {templates.length > 0 ? `[${templates.length}]` : ''}
        </span>
      </div>

      <div className="space-y-3 p-4">
        {/* Template Controls */}
        <div className="rounded-lg border border-[#2A3548] bg-[#0D1117]/60 p-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr]">
            <select
              value={selectedTemplateId}
              onChange={(e) => onSelectTemplate(e.target.value)}
              className="b2b-input text-xs"
              aria-label={sectionTitle}
            >
              <option value="">{copy.templatePlaceholder}</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={tplLabel}
              maxLength={MAX_TEXT}
              onChange={(e) => setTplLabel(e.target.value)}
              placeholder={copy.templateNamePlaceholder}
              className="b2b-input text-xs"
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                onSaveTemplate(tplLabel, null);
                setTplLabel('');
              }}
              className="b2b-btn px-2.5 py-1 text-xs"
            >
              <SaveIcon className="h-3.5 w-3.5 text-[#FBBF24]" />
              <span>{copy.saveTemplate}</span>
            </button>
            <button
              type="button"
              disabled={!selectedTemplateId}
              onClick={() => onSaveTemplate(tplLabel, selectedTemplateId)}
              className="b2b-btn px-2.5 py-1 text-xs"
            >
              <span>{copy.overwriteTemplate}</span>
            </button>
            <button
              type="button"
              disabled={!selectedTemplateId}
              onClick={() => {
                onDeleteTemplate(selectedTemplateId);
                setTplLabel('');
              }}
              className="b2b-btn b2b-btn-danger px-2.5 py-1 text-xs"
            >
              <TrashIcon className="h-3 w-3" />
              <span>{copy.deleteTemplate}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="b2b-label">{copy.fieldName}</label>
            <input
              type="text"
              value={party.name}
              maxLength={MAX_TEXT}
              onChange={(e) => updateField('name', e.target.value)}
              className="b2b-input"
            />
          </div>
          <div>
            <label className="b2b-label">{copy.fieldTaxId}</label>
            <input
              type="text"
              value={party.taxId}
              maxLength={MAX_TAX_ID}
              onChange={(e) => updateField('taxId', e.target.value)}
              className="b2b-input font-mono text-xs"
            />
          </div>
          <div>
            <label className="b2b-label">{copy.fieldPhone}</label>
            <input
              type="text"
              value={party.phone}
              maxLength={MAX_PHONE}
              onChange={(e) => updateField('phone', e.target.value)}
              className="b2b-input font-mono text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="b2b-label">{copy.fieldAddress}</label>
            <textarea
              rows={2}
              value={party.address}
              maxLength={MAX_DESC}
              onChange={(e) => updateField('address', e.target.value)}
              className="b2b-input resize-y"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="b2b-label">{copy.fieldEmail}</label>
            <input
              type="email"
              value={party.email}
              maxLength={MAX_TEXT}
              onChange={(e) => updateField('email', e.target.value)}
              className="b2b-input"
            />
          </div>
        </div>

        {showBankToggle && onToggleBankDetails && (
          <div className="border-t border-[#2A3548] pt-3">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#E6EDF3]">
              <input
                type="checkbox"
                checked={showBankDetails}
                onChange={(e) => onToggleBankDetails(e.target.checked)}
                className="h-4 w-4 rounded border-[#2A3548] bg-[#0D1117] accent-[#FBBF24]"
              />
              <span>{copy.showBankDetails}</span>
            </label>

            {showBankDetails && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="b2b-label">{copy.fieldBankName}</label>
                  <input
                    type="text"
                    value={party.bankName}
                    maxLength={MAX_TEXT}
                    onChange={(e) => updateField('bankName', e.target.value)}
                    className="b2b-input"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="b2b-label">{copy.fieldIban}</label>
                  <input
                    type="text"
                    value={party.iban}
                    maxLength={MAX_IBAN}
                    onChange={(e) => updateField('iban', e.target.value)}
                    className="b2b-input font-mono text-xs"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label className="b2b-label">{copy.fieldSwift}</label>
                  <input
                    type="text"
                    value={party.swift}
                    maxLength={MAX_SWIFT}
                    onChange={(e) => updateField('swift', e.target.value)}
                    className="b2b-input font-mono text-xs uppercase"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

type ValidationErrorKind = null | 'format' | 'totalsLimit';

interface LineItemRowEditorProps {
  index: number;
  totalCount: number;
  canDuplicate: boolean;
  item: LineItem;
  allItems: readonly LineItem[];
  docDiscountBps: number;
  currency: Currency;
  uiLocale: Locale;
  docLocale: Locale;
  lineNetMinor: number;
  lineGrossEstMinor: number;
  copy: UiCopy;
  onChange: (next: LineItem) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onMove: (delta: -1 | 1) => void;
}

function LineItemRowEditor({
  index,
  totalCount,
  canDuplicate,
  item,
  allItems,
  docDiscountBps,
  currency,
  uiLocale,
  docLocale,
  lineNetMinor,
  lineGrossEstMinor,
  copy,
  onChange,
  onDuplicate,
  onRemove,
  onMove,
}: LineItemRowEditorProps) {
  const [qtyRaw, setQtyRaw] = useState(() => formatQtyToInput(item.qtyMilli, uiLocale));
  const [priceRaw, setPriceRaw] = useState(() => formatMinorToInput(item.unitPriceMinor, uiLocale));
  const [discRaw, setDiscRaw] = useState(() => formatBpsToInput(item.discountBps, uiLocale));
  const [qtyError, setQtyError] = useState<ValidationErrorKind>(null);
  const [priceError, setPriceError] = useState<ValidationErrorKind>(null);
  const [discError, setDiscError] = useState<ValidationErrorKind>(null);

  const qtyFocusedRef = useRef(false);
  const priceFocusedRef = useRef(false);
  const discFocusedRef = useRef(false);
  const prevItemIdRef = useRef(item.id);
  const prevLocaleRef = useRef(uiLocale);

  // Sync draft buffers ONLY when field is unfocused, or when item identity / UI locale changes.
  useEffect(() => {
    const identityChanged = prevItemIdRef.current !== item.id || prevLocaleRef.current !== uiLocale;
    if (!qtyFocusedRef.current || identityChanged) {
      setQtyRaw(formatQtyToInput(item.qtyMilli, uiLocale));
      setQtyError(null);
    }
  }, [item.id, item.qtyMilli, uiLocale]);

  useEffect(() => {
    const identityChanged = prevItemIdRef.current !== item.id || prevLocaleRef.current !== uiLocale;
    if (!priceFocusedRef.current || identityChanged) {
      setPriceRaw(formatMinorToInput(item.unitPriceMinor, uiLocale));
      setPriceError(null);
    }
  }, [item.id, item.unitPriceMinor, uiLocale]);

  useEffect(() => {
    const identityChanged = prevItemIdRef.current !== item.id || prevLocaleRef.current !== uiLocale;
    if (!discFocusedRef.current || identityChanged) {
      setDiscRaw(formatBpsToInput(item.discountBps, uiLocale));
      setDiscError(null);
    }
  }, [item.id, item.discountBps, uiLocale]);

  useEffect(() => {
    prevItemIdRef.current = item.id;
    prevLocaleRef.current = uiLocale;
  }, [item.id, uiLocale]);

  const tryCommit = (candidate: LineItem): boolean => {
    const nextItems = [...allItems];
    nextItems[index] = candidate;
    if (!isWithinDocumentTotalsBounds(nextItems, docDiscountBps)) {
      return false;
    }
    onChange(candidate);
    return true;
  };

  const hasTotalsError = qtyError === 'totalsLimit' || priceError === 'totalsLimit' || discError === 'totalsLimit';
  const hasFormatError = qtyError === 'format' || priceError === 'format' || discError === 'format';

  return (
    <div className="rounded-lg border border-[#2A3548] bg-[#0D1117]/75 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-[#FBBF24]">#{index + 1}</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => onMove(-1)}
            title={copy.moveUp}
            aria-label={copy.moveUp}
            className="b2b-btn p-1.5"
          >
            <ArrowUpIcon />
          </button>
          <button
            type="button"
            disabled={index === totalCount - 1}
            onClick={() => onMove(1)}
            title={copy.moveDown}
            aria-label={copy.moveDown}
            className="b2b-btn p-1.5"
          >
            <ArrowDownIcon />
          </button>
          <button
            type="button"
            disabled={!canDuplicate}
            onClick={onDuplicate}
            title={canDuplicate ? copy.duplicateItem : copy.maxItemsReached(MAX_ITEMS)}
            aria-label={copy.duplicateItem}
            className="b2b-btn p-1.5"
          >
            <CopyIcon />
          </button>
          <button
            type="button"
            onClick={onRemove}
            title={copy.removeItem}
            aria-label={copy.removeItem}
            className="b2b-btn b2b-btn-danger p-1.5"
          >
            <TrashIcon />
          </button>
        </div>
      </div>

      <div className="mb-2.5">
        <textarea
          rows={2}
          value={item.description}
          maxLength={MAX_DESC}
          placeholder={copy.itemDescriptionPlaceholder}
          onChange={(e) => onChange({ ...item, description: e.target.value })}
          className="b2b-input resize-y text-sm"
        />
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <div>
          <label className="b2b-label">{copy.itemQty}</label>
          <NumericDraftInput
            value={qtyRaw}
            invalid={qtyError !== null}
            ariaLabel={copy.itemQty}
            onFocus={() => {
              qtyFocusedRef.current = true;
            }}
            onChange={(raw) => {
              setQtyRaw(raw);
              if (isIntermediateNumericDraft(raw)) {
                setQtyError(null);
                return;
              }
              const parsed = parseQtyToMilli(raw);
              if (parsed === null) {
                setQtyError('format');
                return;
              }
              if (!tryCommit({ ...item, qtyMilli: parsed })) {
                setQtyError('totalsLimit');
                return;
              }
              setQtyError(null);
            }}
            onBlur={() => {
              qtyFocusedRef.current = false;
              setQtyRaw(formatQtyToInput(item.qtyMilli, uiLocale));
              setQtyError(null);
            }}
          />
        </div>
        <div>
          <label className="b2b-label">{copy.itemUnit}</label>
          <input
            type="text"
            value={item.unit}
            maxLength={MAX_UNIT}
            onChange={(e) => onChange({ ...item, unit: e.target.value })}
            className="b2b-input text-center"
          />
        </div>
        <div>
          <label className="b2b-label">{copy.itemUnitPrice}</label>
          <NumericDraftInput
            value={priceRaw}
            invalid={priceError !== null}
            ariaLabel={copy.itemUnitPrice}
            onFocus={() => {
              priceFocusedRef.current = true;
            }}
            onChange={(raw) => {
              setPriceRaw(raw);
              if (isIntermediateNumericDraft(raw)) {
                setPriceError(null);
                return;
              }
              const parsed = parseMoneyToMinor(raw);
              if (parsed === null) {
                setPriceError('format');
                return;
              }
              if (!tryCommit({ ...item, unitPriceMinor: parsed })) {
                setPriceError('totalsLimit');
                return;
              }
              setPriceError(null);
            }}
            onBlur={() => {
              priceFocusedRef.current = false;
              setPriceRaw(formatMinorToInput(item.unitPriceMinor, uiLocale));
              setPriceError(null);
            }}
          />
        </div>
        <div>
          <label className="b2b-label">{copy.itemDiscount}</label>
          <NumericDraftInput
            value={discRaw}
            invalid={discError !== null}
            ariaLabel={copy.itemDiscount}
            onFocus={() => {
              discFocusedRef.current = true;
            }}
            onChange={(raw) => {
              setDiscRaw(raw);
              if (isIntermediateNumericDraft(raw)) {
                setDiscError(null);
                return;
              }
              const parsed = parsePercentToBps(raw);
              if (parsed === null) {
                setDiscError('format');
                return;
              }
              if (!tryCommit({ ...item, discountBps: parsed })) {
                setDiscError('totalsLimit');
                return;
              }
              setDiscError(null);
            }}
            onBlur={() => {
              discFocusedRef.current = false;
              setDiscRaw(formatBpsToInput(item.discountBps, uiLocale));
              setDiscError(null);
            }}
          />
        </div>
        <div className="col-span-2 sm:col-span-1">
          <label className="b2b-label">{copy.itemVat}</label>
          <select
            value={item.vatRate}
            onChange={(e) => {
              const nextRate = e.target.value as VatRate;
              if (tryCommit({ ...item, vatRate: nextRate })) {
                setPriceError(null);
              } else {
                setPriceError('totalsLimit');
              }
            }}
            className="b2b-input font-mono text-xs"
          >
            {VAT_RATES.map((rate) => (
              <option key={rate} value={rate}>
                {copy.vatRateOption[rate]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {hasFormatError && (
        <p className="mt-1.5 text-[11px] text-[#FCA5A5]">{copy.invalidNumberHint}</p>
      )}
      {hasTotalsError && (
        <p className="mt-1.5 text-[11px] text-[#FCA5A5]">{copy.totalsLimitHint}</p>
      )}

      <div className="mt-2.5 flex flex-wrap items-center justify-end gap-x-4 gap-y-1 border-t border-[#1E2636] pt-2 text-xs">
        <span className="text-[#9BA8BC]">
          {copy.itemLineNet}:{' '}
          <strong className="tabular-nums-mono text-[#E6EDF3]">
            {formatCurrency(lineNetMinor, currency, docLocale)}
          </strong>
        </span>
        <span className="text-[#9BA8BC]">
          {copy.itemLineGrossEst}:{' '}
          <strong className="tabular-nums-mono text-[#22D3EE]">
            {formatCurrency(lineGrossEstMinor, currency, docLocale)}
          </strong>
        </span>
      </div>
    </div>
  );
}

interface EditorPanelProps {
  doc: InvoiceDocument;
  totals: DocumentTotals;
  uiLocale: Locale;
  copy: UiCopy;
  sellers: readonly PartyTemplate[];
  clients: readonly PartyTemplate[];
  selectedSellerId: string;
  selectedClientId: string;
  onDocChange: (updater: (prev: InvoiceDocument) => InvoiceDocument) => void;
  onLimitReached: (message: string) => void;
  onSelectSellerTemplate: (id: string) => void;
  onSaveSellerTemplate: (label: string, overwriteId: string | null) => void;
  onDeleteSellerTemplate: (id: string) => void;
  onSelectClientTemplate: (id: string) => void;
  onSaveClientTemplate: (label: string, overwriteId: string | null) => void;
  onDeleteClientTemplate: (id: string) => void;
}

export function EditorPanel({
  doc,
  totals,
  uiLocale,
  copy,
  sellers,
  clients,
  selectedSellerId,
  selectedClientId,
  onDocChange,
  onLimitReached,
  onSelectSellerTemplate,
  onSaveSellerTemplate,
  onDeleteSellerTemplate,
  onSelectClientTemplate,
  onSaveClientTemplate,
  onDeleteClientTemplate,
}: EditorPanelProps) {
  const [globalDiscRaw, setGlobalDiscRaw] = useState(() => formatBpsToInput(doc.docDiscountBps, uiLocale));
  const [globalDiscError, setGlobalDiscError] = useState<ValidationErrorKind>(null);
  const globalDiscFocusedRef = useRef(false);
  const prevGlobalLocaleRef = useRef(uiLocale);

  useEffect(() => {
    const localeChanged = prevGlobalLocaleRef.current !== uiLocale;
    prevGlobalLocaleRef.current = uiLocale;
    if (!globalDiscFocusedRef.current || localeChanged) {
      setGlobalDiscRaw(formatBpsToInput(doc.docDiscountBps, uiLocale));
      setGlobalDiscError(null);
    }
  }, [doc.docDiscountBps, uiLocale]);

  const handleTypeChange = (nextType: DocumentType) => {
    onDocChange((prev) => {
      const oldPrefix = getDocumentPrefix(prev.type, prev.docLocale);
      const newPrefix = getDocumentPrefix(nextType, prev.docLocale);
      const numberMatchesOldPrefix = prev.number.startsWith(`${oldPrefix}/`);
      return {
        ...prev,
        type: nextType,
        number: numberMatchesOldPrefix ? `${newPrefix}${prev.number.slice(oldPrefix.length)}` : prev.number,
      };
    });
  };

  const handleDocLocaleChange = (nextLocale: Locale) => {
    onDocChange((prev) => {
      const oldPrefix = getDocumentPrefix(prev.type, prev.docLocale);
      const newPrefix = getDocumentPrefix(prev.type, nextLocale);
      const numberMatchesOldPrefix = prev.number.startsWith(`${oldPrefix}/`);
      return {
        ...prev,
        docLocale: nextLocale,
        number: numberMatchesOldPrefix ? `${newPrefix}${prev.number.slice(oldPrefix.length)}` : prev.number,
      };
    });
  };

  const canAddMore = doc.items.length < MAX_ITEMS;

  const handleAddItem = () => {
    if (!canAddMore) {
      onLimitReached(copy.maxItemsReached(MAX_ITEMS));
      return;
    }
    onDocChange((prev) => {
      if (prev.items.length >= MAX_ITEMS) return prev;
      const id = `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const newItem: LineItem = {
        id,
        description: '',
        qtyMilli: 1000,
        unit: prev.docLocale === 'pl' ? 'szt.' : 'pcs',
        unitPriceMinor: 0,
        discountBps: 0,
        vatRate: prev.docLocale === 'pl' ? '23' : 'np',
      };
      return { ...prev, items: [...prev.items, newItem] };
    });
  };

  return (
    <div className="space-y-4">
      {/* 1. Document Parameters */}
      <section className="surface-card overflow-hidden">
        <div className="border-b border-[#2A3548] border-l-4 border-l-[#FBBF24] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{copy.sectionDoc}</h2>
        </div>

        <div className="space-y-3 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="b2b-label">{copy.docTypeLabel}</label>
              <div className="grid grid-cols-3 gap-1 rounded-lg border border-[#2A3548] bg-[#0D1117] p-0.5">
                {(['estimate', 'quote', 'proforma'] as const).map((t) => {
                  const active = doc.type === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => handleTypeChange(t)}
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#FBBF24]/20 text-[#FBBF24]'
                          : 'text-[#9BA8BC] hover:text-[#E6EDF3]'
                      }`}
                      aria-pressed={active}
                    >
                      {copy.docTypeOptions[t]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="b2b-label">{copy.docLocaleLabel}</label>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#2A3548] bg-[#0D1117] p-0.5">
                {(['pl', 'en'] as const).map((loc) => {
                  const active = doc.docLocale === loc;
                  return (
                    <button
                      key={loc}
                      type="button"
                      onClick={() => handleDocLocaleChange(loc)}
                      className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[#22D3EE]/20 text-[#22D3EE]'
                          : 'text-[#9BA8BC] hover:text-[#E6EDF3]'
                      }`}
                      aria-pressed={active}
                    >
                      {copy.docLocaleOptions[loc]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="b2b-label" htmlFor="doc-number">
                {copy.docNumberLabel}
              </label>
              <div className="flex gap-1.5">
                <input
                  id="doc-number"
                  type="text"
                  value={doc.number}
                  maxLength={MAX_DOC_NUMBER}
                  onChange={(e) => onDocChange((prev) => ({ ...prev, number: e.target.value }))}
                  className="b2b-input font-mono text-xs"
                />
                <button
                  type="button"
                  title={copy.applyPrefixTitle}
                  aria-label={copy.applyPrefixTitle}
                  onClick={() =>
                    onDocChange((prev) => ({
                      ...prev,
                      number: buildDefaultDocumentNumber(prev.type, prev.docLocale, prev.issueDate.slice(0, 4)),
                    }))
                  }
                  className="b2b-btn px-2.5"
                >
                  <RefreshIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="b2b-label" htmlFor="doc-currency">
                  {copy.currencyLabel}
                </label>
                <select
                  id="doc-currency"
                  value={doc.currency}
                  onChange={(e) =>
                    onDocChange((prev) => ({ ...prev, currency: e.target.value as Currency }))
                  }
                  className="b2b-input font-mono text-xs"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="b2b-label" htmlFor="doc-discount">
                  {copy.globalDiscountLabel}
                </label>
                <NumericDraftInput
                  id="doc-discount"
                  value={globalDiscRaw}
                  invalid={globalDiscError !== null}
                  onFocus={() => {
                    globalDiscFocusedRef.current = true;
                  }}
                  onChange={(raw) => {
                    setGlobalDiscRaw(raw);
                    if (isIntermediateNumericDraft(raw)) {
                      setGlobalDiscError(null);
                      return;
                    }
                    const parsed = parsePercentToBps(raw);
                    if (parsed === null) {
                      setGlobalDiscError('format');
                      return;
                    }
                    if (!isWithinDocumentTotalsBounds(doc.items, parsed)) {
                      setGlobalDiscError('totalsLimit');
                      return;
                    }
                    setGlobalDiscError(null);
                    onDocChange((prev) => ({ ...prev, docDiscountBps: parsed }));
                  }}
                  onBlur={() => {
                    globalDiscFocusedRef.current = false;
                    setGlobalDiscRaw(formatBpsToInput(doc.docDiscountBps, uiLocale));
                    setGlobalDiscError(null);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="b2b-label" htmlFor="doc-issue-date">
                {copy.issueDateLabel}
              </label>
              <input
                id="doc-issue-date"
                type="date"
                value={doc.issueDate}
                onChange={(e) => onDocChange((prev) => ({ ...prev, issueDate: e.target.value }))}
                className="b2b-input font-mono text-xs"
              />
            </div>
            <div>
              <label className="b2b-label" htmlFor="doc-due-date">
                {copy.dueDateLabel}
              </label>
              <input
                id="doc-due-date"
                type="date"
                value={doc.dueDate}
                onChange={(e) => onDocChange((prev) => ({ ...prev, dueDate: e.target.value }))}
                className="b2b-input font-mono text-xs"
              />
            </div>
          </div>
          {globalDiscError === 'format' && (
            <p className="text-[11px] text-[#FCA5A5]">{copy.invalidNumberHint}</p>
          )}
          {globalDiscError === 'totalsLimit' && (
            <p className="text-[11px] text-[#FCA5A5]">{copy.totalsLimitHint}</p>
          )}
        </div>
      </section>

      {/* 2. Seller */}
      <PartySection
        sectionTitle={copy.sectionSeller}
        party={doc.seller}
        templates={sellers}
        selectedTemplateId={selectedSellerId}
        showBankToggle
        showBankDetails={doc.showBankDetails}
        accentClass="border-l-[#FBBF24]"
        copy={copy}
        onPartyChange={(seller) => onDocChange((prev) => ({ ...prev, seller }))}
        onToggleBankDetails={(showBankDetails) => onDocChange((prev) => ({ ...prev, showBankDetails }))}
        onSelectTemplate={onSelectSellerTemplate}
        onSaveTemplate={onSaveSellerTemplate}
        onDeleteTemplate={onDeleteSellerTemplate}
      />

      {/* 3. Buyer */}
      <PartySection
        sectionTitle={copy.sectionBuyer}
        party={doc.buyer}
        templates={clients}
        selectedTemplateId={selectedClientId}
        accentClass="border-l-[#22D3EE]"
        copy={copy}
        onPartyChange={(buyer) => onDocChange((prev) => ({ ...prev, buyer }))}
        onSelectTemplate={onSelectClientTemplate}
        onSaveTemplate={onSaveClientTemplate}
        onDeleteTemplate={onDeleteClientTemplate}
      />

      {/* 4. Line Items */}
      <section className="surface-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A3548] border-l-4 border-l-[#FBBF24] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">
            {copy.sectionItems} ({doc.items.length})
          </h2>
          <button
            type="button"
            disabled={!canAddMore}
            title={canAddMore ? undefined : copy.maxItemsReached(MAX_ITEMS)}
            onClick={handleAddItem}
            className="b2b-btn px-2.5 py-1.5 text-xs"
          >
            <PlusIcon className="h-3.5 w-3.5 text-[#FBBF24]" />
            <span>{copy.addItem.replace(/^\+\s*/, '')}</span>
          </button>
        </div>

        <div className="space-y-3 p-4">
          {!canAddMore && (
            <p className="rounded-lg border border-[#FBBF24]/40 bg-[#1F1B12] px-3 py-2 text-xs text-[#FEF3C7]">
              {copy.maxItemsReached(MAX_ITEMS)}
            </p>
          )}
          {doc.items.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#2A3548] px-3 py-6 text-center text-xs text-[#9BA8BC]">
              {copy.noItemsWarning}
            </p>
          ) : (
            doc.items.map((item, idx) => {
              const calc = totals.lines[idx];
              return (
                <LineItemRowEditor
                  key={item.id}
                  index={idx}
                  totalCount={doc.items.length}
                  canDuplicate={canAddMore}
                  item={item}
                  allItems={doc.items}
                  docDiscountBps={doc.docDiscountBps}
                  currency={doc.currency}
                  uiLocale={uiLocale}
                  docLocale={doc.docLocale}
                  lineNetMinor={calc ? calc.lineNetMinor : 0}
                  lineGrossEstMinor={calc ? calc.estimatedGrossMinor : 0}
                  copy={copy}
                  onChange={(updated) =>
                    onDocChange((prev) => {
                      const items = [...prev.items];
                      items[idx] = updated;
                      return { ...prev, items };
                    })
                  }
                  onDuplicate={() => {
                    if (doc.items.length >= MAX_ITEMS) {
                      onLimitReached(copy.maxItemsReached(MAX_ITEMS));
                      return;
                    }
                    if (!isWithinDocumentTotalsBounds([...doc.items, item], doc.docDiscountBps)) {
                      onLimitReached(copy.totalsLimitHint);
                      return;
                    }
                    onDocChange((prev) => {
                      if (prev.items.length >= MAX_ITEMS) return prev;
                      const clone: LineItem = {
                        ...item,
                        id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
                      };
                      const items = [...prev.items];
                      if (!isWithinDocumentTotalsBounds([...items, clone], prev.docDiscountBps)) {
                        return prev;
                      }
                      items.splice(idx + 1, 0, clone);
                      return { ...prev, items };
                    });
                  }}
                  onRemove={() =>
                    onDocChange((prev) => ({
                      ...prev,
                      items: prev.items.filter((_, i) => i !== idx),
                    }))
                  }
                  onMove={(delta) =>
                    onDocChange((prev) => {
                      const target = idx + delta;
                      if (target < 0 || target >= prev.items.length) return prev;
                      const items = [...prev.items];
                      const [moved] = items.splice(idx, 1);
                      items.splice(target, 0, moved);
                      return { ...prev, items };
                    })
                  }
                />
              );
            })
          )}
        </div>
      </section>

      {/* 5. Payment & Notes */}
      <section className="surface-card overflow-hidden">
        <div className="border-b border-[#2A3548] border-l-4 border-l-[#22D3EE] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#E6EDF3]">{copy.sectionPayment}</h2>
        </div>
        <div className="space-y-3 p-4">
          <div>
            <label className="b2b-label" htmlFor="payment-method">
              {copy.paymentMethodLabel}
            </label>
            <input
              id="payment-method"
              type="text"
              value={doc.paymentMethod}
              maxLength={MAX_PAYMENT_METHOD}
              onChange={(e) => onDocChange((prev) => ({ ...prev, paymentMethod: e.target.value }))}
              className="b2b-input"
            />
          </div>
          <div>
            <label className="b2b-label" htmlFor="doc-notes">
              {copy.notesLabel}
            </label>
            <textarea
              id="doc-notes"
              rows={3}
              value={doc.notes}
              maxLength={MAX_NOTES}
              onChange={(e) => onDocChange((prev) => ({ ...prev, notes: e.target.value }))}
              className="b2b-input resize-y"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
