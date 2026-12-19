import type {
  Currency,
  DocumentTotals,
  LineCalculation,
  LineItem,
  Locale,
  VatGroupSummary,
  VatRate,
} from './types.ts';

export const MAX_MONEY_MINOR = 999_999_999; // 9 999 999.99
export const MAX_QTY_MILLI = 999_999_000; // 999 999.000
export const MAX_DISCOUNT_BPS = 10_000; // 100.00%
export const MAX_SAFE_TOTAL_MINOR = 999_999_999_999; // 9 999 999 999.99

const MAX_SAFE_TOTAL_BIG = BigInt(MAX_SAFE_TOTAL_MINOR);
const MAX_JS_SAFE_BIG = BigInt(Number.MAX_SAFE_INTEGER);

export const VAT_RATES: readonly VatRate[] = ['23', '8', '5', '0', 'zw', 'np'] as const;

export const CURRENCIES: readonly Currency[] = ['PLN', 'EUR', 'USD'] as const;

export function getVatNumericRate(rate: VatRate): number {
  switch (rate) {
    case '23':
      return 23;
    case '8':
      return 8;
    case '5':
      return 5;
    case '0':
    case 'zw':
    case 'np':
      return 0;
  }
}

export function isValidVatRate(value: unknown): value is VatRate {
  return typeof value === 'string' && (VAT_RATES as readonly string[]).includes(value);
}

export function isValidCurrency(value: unknown): value is Currency {
  return typeof value === 'string' && (CURRENCIES as readonly string[]).includes(value);
}

/**
 * Deterministic BigInt rounding: half away from zero.
 * Avoids all floating-point drift and intermediate overflow.
 */
export function roundHalfAwayFromZero(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) {
    throw new RangeError(`Denominator must be a positive BigInt, received ${denominator.toString()}`);
  }
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const roundedAbs = remainder * 2n >= denominator ? quotient + 1n : quotient;
  const signed = negative ? -roundedAbs : roundedAbs;

  if (signed > BigInt(Number.MAX_SAFE_INTEGER) || signed < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`Rounded integer exceeds JS safe integer bounds: ${signed.toString()}`);
  }
  return signed === 0n ? 0 : Number(signed);
}

function assertSafeInteger(value: number, label: string): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a safe integer, received ${String(value)}`);
  }
}

export function assertValidMinorAmount(minor: number, label = 'amountMinor'): number {
  assertSafeInteger(minor, label);
  if (minor < 0 || minor > MAX_MONEY_MINOR) {
    throw new RangeError(`${label} must be within 0..${MAX_MONEY_MINOR}, received ${minor}`);
  }
  return minor;
}

export function assertValidQtyMilli(qtyMilli: number): number {
  assertSafeInteger(qtyMilli, 'qtyMilli');
  if (qtyMilli <= 0 || qtyMilli > MAX_QTY_MILLI) {
    throw new RangeError(`qtyMilli must be within 1..${MAX_QTY_MILLI}, received ${qtyMilli}`);
  }
  return qtyMilli;
}

export function assertValidDiscountBps(discountBps: number, label = 'discountBps'): number {
  assertSafeInteger(discountBps, label);
  if (discountBps < 0 || discountBps > MAX_DISCOUNT_BPS) {
    throw new RangeError(`${label} must be within 0..${MAX_DISCOUNT_BPS}, received ${discountBps}`);
  }
  return discountBps;
}

export function computeLine(item: Pick<LineItem, 'id' | 'qtyMilli' | 'unitPriceMinor' | 'discountBps' | 'vatRate'>): LineCalculation {
  const qtyMilli = assertValidQtyMilli(item.qtyMilli);
  const unitPriceMinor = assertValidMinorAmount(item.unitPriceMinor, 'unitPriceMinor');
  const discountBps = assertValidDiscountBps(item.discountBps, 'lineDiscountBps');
  if (!isValidVatRate(item.vatRate)) {
    throw new RangeError(`Unsupported VAT rate: ${String(item.vatRate)}`);
  }

  const grossBaseNetMinor = roundHalfAwayFromZero(BigInt(qtyMilli) * BigInt(unitPriceMinor), 1000n);
  const lineDiscountMinor = roundHalfAwayFromZero(BigInt(grossBaseNetMinor) * BigInt(discountBps), 10000n);
  const lineNetMinor = grossBaseNetMinor - lineDiscountMinor;

  const numericRate = getVatNumericRate(item.vatRate);
  const estimatedVatMinor =
    numericRate > 0 ? roundHalfAwayFromZero(BigInt(lineNetMinor) * BigInt(numericRate), 100n) : 0;
  const estimatedGrossMinor = lineNetMinor + estimatedVatMinor;

  assertSafeInteger(lineNetMinor, 'lineNetMinor');
  assertSafeInteger(estimatedGrossMinor, 'estimatedGrossMinor');

  return {
    itemId: item.id,
    grossBaseNetMinor,
    lineDiscountMinor,
    lineNetMinor,
    estimatedVatMinor,
    estimatedGrossMinor,
  };
}

/**
 * Computes document totals with strict per-VAT-group reconciliation:
 * - Global discount is applied per active VAT group independently.
 * - totalDocDiscountMinor === sum(groupDocDiscountMinor).
 * - totalNetMinor + totalVatMinor === totalGrossMinor (hard invariant).
 */
export function computeDocumentTotals(items: readonly LineItem[], docDiscountBps: number): DocumentTotals {
  const safeDocDiscountBps = assertValidDiscountBps(docDiscountBps, 'docDiscountBps');

  const lines: LineCalculation[] = [];
  const groupNetBeforeMap = new Map<VatRate, bigint>();
  let totalLineDiscountBig = 0n;

  for (const item of items) {
    const calc = computeLine(item);
    lines.push(calc);
    totalLineDiscountBig += BigInt(calc.lineDiscountMinor);
    const prev = groupNetBeforeMap.get(item.vatRate) ?? 0n;
    groupNetBeforeMap.set(item.vatRate, prev + BigInt(calc.lineNetMinor));
  }

  const vatGroups: VatGroupSummary[] = [];
  let subtotalBeforeBig = 0n;
  let totalDocDiscountBig = 0n;
  let totalNetBig = 0n;
  let totalVatBig = 0n;
  let totalGrossBig = 0n;

  for (const rate of VAT_RATES) {
    const groupBeforeBig = groupNetBeforeMap.get(rate);
    if (groupBeforeBig === undefined) continue;

    const groupDocDiscountMinor = roundHalfAwayFromZero(groupBeforeBig * BigInt(safeDocDiscountBps), 10000n);
    const groupBeforeMinor = safeBigIntToNumber(groupBeforeBig, 'groupNetBeforeDocDiscountMinor');
    const groupNetMinor = groupBeforeMinor - groupDocDiscountMinor;
    const numericRate = getVatNumericRate(rate);
    const groupVatMinor =
      numericRate > 0 ? roundHalfAwayFromZero(BigInt(groupNetMinor) * BigInt(numericRate), 100n) : 0;
    const groupGrossMinor = groupNetMinor + groupVatMinor;

    assertSafeInteger(groupNetMinor, 'groupNetMinor');
    assertSafeInteger(groupGrossMinor, 'groupGrossMinor');

    vatGroups.push({
      vatRate: rate,
      numericRate,
      groupNetBeforeDocDiscountMinor: groupBeforeMinor,
      groupDocDiscountMinor,
      groupNetMinor,
      groupVatMinor,
      groupGrossMinor,
    });

    subtotalBeforeBig += groupBeforeBig;
    totalDocDiscountBig += BigInt(groupDocDiscountMinor);
    totalNetBig += BigInt(groupNetMinor);
    totalVatBig += BigInt(groupVatMinor);
    totalGrossBig += BigInt(groupGrossMinor);
  }

  const subtotalNetBeforeDocDiscountMinor = safeBigIntToNumber(subtotalBeforeBig, 'subtotalNetBeforeDocDiscountMinor');
  const totalLineDiscountMinor = safeBigIntToNumber(totalLineDiscountBig, 'totalLineDiscountMinor');
  const totalDocDiscountMinor = safeBigIntToNumber(totalDocDiscountBig, 'totalDocDiscountMinor');
  const totalNetMinor = safeBigIntToNumber(totalNetBig, 'totalNetMinor');
  const totalVatMinor = safeBigIntToNumber(totalVatBig, 'totalVatMinor');
  const totalGrossMinor = safeBigIntToNumber(totalGrossBig, 'totalGrossMinor');

  if (totalNetMinor + totalVatMinor !== totalGrossMinor) {
    throw new Error('VAT reconciliation invariant violated: totalNet + totalVat !== totalGross');
  }

  return {
    lines,
    vatGroups,
    subtotalNetBeforeDocDiscountMinor,
    totalLineDiscountMinor,
    totalDocDiscountMinor,
    totalNetMinor,
    totalVatMinor,
    totalGrossMinor,
  };
}

function roundHalfAwayFromZeroBigInt(numerator: bigint, denominator: bigint): bigint {
  const negative = numerator < 0n;
  const absNum = negative ? -numerator : numerator;
  const quotient = absNum / denominator;
  const remainder = absNum % denominator;
  const roundedAbs = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return negative ? -roundedAbs : roundedAbs;
}

/**
 * Pure BigInt non-throwing guard checking whether all intermediate line totals,
 * VAT group totals, and document totals remain within MAX_SAFE_TOTAL_MINOR.
 */
export function isWithinDocumentTotalsBounds(items: readonly LineItem[], docDiscountBps: number): boolean {
  if (!Number.isSafeInteger(docDiscountBps) || docDiscountBps < 0 || docDiscountBps > MAX_DISCOUNT_BPS) {
    return false;
  }

  const groupNetBeforeMap = new Map<VatRate, bigint>();
  let totalLineDiscountBig = 0n;

  for (const item of items) {
    if (
      !Number.isSafeInteger(item.qtyMilli) ||
      item.qtyMilli <= 0 ||
      item.qtyMilli > MAX_QTY_MILLI ||
      !Number.isSafeInteger(item.unitPriceMinor) ||
      item.unitPriceMinor < 0 ||
      item.unitPriceMinor > MAX_MONEY_MINOR ||
      !Number.isSafeInteger(item.discountBps) ||
      item.discountBps < 0 ||
      item.discountBps > MAX_DISCOUNT_BPS ||
      !isValidVatRate(item.vatRate)
    ) {
      return false;
    }

    const grossBaseBig = roundHalfAwayFromZeroBigInt(BigInt(item.qtyMilli) * BigInt(item.unitPriceMinor), 1000n);
    const lineDiscountBig = roundHalfAwayFromZeroBigInt(grossBaseBig * BigInt(item.discountBps), 10000n);
    const lineNetBig = grossBaseBig - lineDiscountBig;

    if (
      grossBaseBig < 0n ||
      grossBaseBig > MAX_SAFE_TOTAL_BIG ||
      lineNetBig < 0n ||
      lineNetBig > MAX_SAFE_TOTAL_BIG
    ) {
      return false;
    }

    totalLineDiscountBig += lineDiscountBig;
    if (totalLineDiscountBig > MAX_SAFE_TOTAL_BIG || totalLineDiscountBig > MAX_JS_SAFE_BIG) {
      return false;
    }

    const prev = groupNetBeforeMap.get(item.vatRate) ?? 0n;
    const nextGroup = prev + lineNetBig;
    if (nextGroup > MAX_SAFE_TOTAL_BIG) {
      return false;
    }
    groupNetBeforeMap.set(item.vatRate, nextGroup);
  }

  let subtotalBeforeBig = 0n;
  let totalDocDiscountBig = 0n;
  let totalNetBig = 0n;
  let totalVatBig = 0n;
  let totalGrossBig = 0n;

  for (const rate of VAT_RATES) {
    const groupBeforeBig = groupNetBeforeMap.get(rate);
    if (groupBeforeBig === undefined) continue;

    const groupDocDiscountBig = roundHalfAwayFromZeroBigInt(groupBeforeBig * BigInt(docDiscountBps), 10000n);
    const groupNetBig = groupBeforeBig - groupDocDiscountBig;
    const numericRate = getVatNumericRate(rate);
    const groupVatBig =
      numericRate > 0 ? roundHalfAwayFromZeroBigInt(groupNetBig * BigInt(numericRate), 100n) : 0n;
    const groupGrossBig = groupNetBig + groupVatBig;

    if (groupNetBig < 0n || groupVatBig < 0n || groupGrossBig > MAX_SAFE_TOTAL_BIG) {
      return false;
    }

    subtotalBeforeBig += groupBeforeBig;
    totalDocDiscountBig += groupDocDiscountBig;
    totalNetBig += groupNetBig;
    totalVatBig += groupVatBig;
    totalGrossBig += groupGrossBig;

    if (
      subtotalBeforeBig > MAX_SAFE_TOTAL_BIG ||
      totalDocDiscountBig > MAX_SAFE_TOTAL_BIG ||
      totalNetBig > MAX_SAFE_TOTAL_BIG ||
      totalVatBig > MAX_SAFE_TOTAL_BIG ||
      totalGrossBig > MAX_SAFE_TOTAL_BIG
    ) {
      return false;
    }
  }

  return totalGrossBig <= MAX_JS_SAFE_BIG && totalNetBig + totalVatBig === totalGrossBig;
}

function safeBigIntToNumber(value: bigint, label: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`${label} exceeds safe integer bounds: ${value.toString()}`);
  }
  return value === 0n ? 0 : Number(value);
}

function groupDigits(digits: string, separator: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * Deterministic amount formatter without Intl.NumberFormat separators.
 * Prevents missing-glyph issues with \u202F narrow NBSP in PDF fonts.
 */
export function formatMinorAmount(
  minor: number,
  locale: Locale,
  options?: { pdfSafe?: boolean },
): string {
  assertSafeInteger(minor, 'minor');
  const pdfSafe = options?.pdfSafe ?? false;
  const negative = minor < 0;
  const absBig = negative ? -BigInt(minor) : BigInt(minor);
  const whole = (absBig / 100n).toString();
  const frac = (absBig % 100n).toString().padStart(2, '0');

  const thousandsSep = locale === 'pl' ? (pdfSafe ? ' ' : '\u00A0') : ',';
  const decimalSep = locale === 'pl' ? ',' : '.';
  const sign = negative ? '-' : '';

  return `${sign}${groupDigits(whole, thousandsSep)}${decimalSep}${frac}`;
}

export function formatCurrency(
  minor: number,
  currency: Currency,
  locale: Locale,
  options?: { pdfSafe?: boolean },
): string {
  assertSafeInteger(minor, 'minor');
  const pdfSafe = options?.pdfSafe ?? false;
  const negative = minor < 0;
  const absMinor = negative ? -minor : minor;
  const formattedAbs = formatMinorAmount(absMinor, locale, { pdfSafe });
  const sign = negative ? '-' : '';
  const unitSep = pdfSafe ? ' ' : '\u00A0';

  if (locale === 'pl') {
    const suffix = currency === 'PLN' ? 'zł' : currency;
    return `${sign}${formattedAbs}${unitSep}${suffix}`;
  }

  switch (currency) {
    case 'PLN':
      return `${sign}PLN${unitSep}${formattedAbs}`;
    case 'EUR':
      return `${sign}€${formattedAbs}`;
    case 'USD':
      return `${sign}$${formattedAbs}`;
  }
}

export function formatQtyMilli(qtyMilli: number, locale: Locale, options?: { pdfSafe?: boolean }): string {
  assertSafeInteger(qtyMilli, 'qtyMilli');
  const pdfSafe = options?.pdfSafe ?? false;
  const negative = qtyMilli < 0;
  const abs = negative ? -BigInt(qtyMilli) : BigInt(qtyMilli);
  const whole = (abs / 1000n).toString();
  const fracRaw = (abs % 1000n).toString().padStart(3, '0').replace(/0+$/, '');
  const thousandsSep = locale === 'pl' ? (pdfSafe ? ' ' : '\u00A0') : ',';
  const decimalSep = locale === 'pl' ? ',' : '.';
  const sign = negative ? '-' : '';
  return fracRaw.length > 0
    ? `${sign}${groupDigits(whole, thousandsSep)}${decimalSep}${fracRaw}`
    : `${sign}${groupDigits(whole, thousandsSep)}`;
}

export function formatBps(bps: number, locale: Locale): string {
  assertSafeInteger(bps, 'bps');
  const negative = bps < 0;
  const abs = negative ? -bps : bps;
  const whole = Math.floor(abs / 100);
  const fracRaw = String(abs % 100).padStart(2, '0').replace(/0+$/, '');
  const decimalSep = locale === 'pl' ? ',' : '.';
  const sign = negative ? '-' : '';
  return fracRaw.length > 0 ? `${sign}${whole}${decimalSep}${fracRaw}%` : `${sign}${whole}%`;
}

export function formatMinorToInput(minor: number, locale: Locale): string {
  const safe = assertValidMinorAmount(minor);
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, '0');
  const decimalSep = locale === 'pl' ? ',' : '.';
  return `${whole}${decimalSep}${frac}`;
}

export function formatQtyToInput(qtyMilli: number, locale: Locale): string {
  const safe = assertValidQtyMilli(qtyMilli);
  const whole = Math.floor(safe / 1000);
  const frac = String(safe % 1000).padStart(3, '0').replace(/0+$/, '');
  const decimalSep = locale === 'pl' ? ',' : '.';
  return frac.length > 0 ? `${whole}${decimalSep}${frac}` : String(whole);
}

export function formatBpsToInput(bps: number, locale: Locale): string {
  const safe = assertValidDiscountBps(bps);
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, '0').replace(/0+$/, '');
  const decimalSep = locale === 'pl' ? ',' : '.';
  return frac.length > 0 ? `${whole}${decimalSep}${frac}` : String(whole);
}

function normalizeDecimalInput(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\u00A0\u202F]/g, '');
  if (!cleaned) return null;

  // Accept either comma or dot as decimal separator. Reject ambiguous multi-separators.
  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');
  let normalized = cleaned;
  if (hasComma && hasDot) {
    // Reject mixed separators to avoid silent misinterpretation of 1,234 vs 1.234.
    return null;
  }
  if (hasComma) {
    normalized = cleaned.replace(/,/g, '.');
  }
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) {
    return null;
  }
  return normalized;
}

function parseScaledInteger(raw: string, scaleDecimals: number): number | null {
  const normalized = normalizeDecimalInput(raw);
  if (normalized === null) return null;

  const parts = normalized.split('.');
  const wholePart = parts[0];
  const fracPart = parts[1] ?? '';

  if (fracPart.length > scaleDecimals) {
    return null;
  }

  const paddedFrac = fracPart.padEnd(scaleDecimals, '0');
  const scaleFactor = 10n ** BigInt(scaleDecimals);
  const totalBig = BigInt(wholePart) * scaleFactor + BigInt(paddedFrac || '0');
  if (totalBig > BigInt(Number.MAX_SAFE_INTEGER)) {
    return null;
  }
  return Number(totalBig);
}

export function parseMoneyToMinor(raw: string): number | null {
  const parsed = parseScaledInteger(raw, 2);
  if (parsed === null || parsed < 0 || parsed > MAX_MONEY_MINOR) {
    return null;
  }
  return parsed;
}

export function parseQtyToMilli(raw: string): number | null {
  const parsed = parseScaledInteger(raw, 3);
  if (parsed === null || parsed <= 0 || parsed > MAX_QTY_MILLI) {
    return null;
  }
  return parsed;
}

export function parsePercentToBps(raw: string): number | null {
  const parsed = parseScaledInteger(raw, 2);
  if (parsed === null || parsed < 0 || parsed > MAX_DISCOUNT_BPS) {
    return null;
  }
  return parsed;
}
