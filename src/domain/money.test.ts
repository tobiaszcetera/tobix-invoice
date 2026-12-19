import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_MONEY_MINOR,
  MAX_QTY_MILLI,
  MAX_SAFE_TOTAL_MINOR,
  computeDocumentTotals,
  computeLine,
  formatBps,
  formatCurrency,
  formatMinorAmount,
  formatQtyMilli,
  isWithinDocumentTotalsBounds,
  parseMoneyToMinor,
  parsePercentToBps,
  parseQtyToMilli,
  roundHalfAwayFromZero,
} from './money.ts';
import type { LineItem } from './types.ts';

function makeItem(overrides: Partial<LineItem> & { id: string }): LineItem {
  return {
    description: 'Test line',
    qtyMilli: 1000,
    unit: 'szt.',
    unitPriceMinor: 10000,
    discountBps: 0,
    vatRate: '23',
    ...overrides,
  };
}

describe('roundHalfAwayFromZero', () => {
  it('rounds exact halves away from zero for positive and negative values', () => {
    assert.equal(roundHalfAwayFromZero(1n, 2n), 1);
    assert.equal(roundHalfAwayFromZero(3n, 2n), 2);
    assert.equal(roundHalfAwayFromZero(5n, 2n), 3);
    assert.equal(roundHalfAwayFromZero(-1n, 2n), -1);
    assert.equal(roundHalfAwayFromZero(-3n, 2n), -2);
    assert.equal(roundHalfAwayFromZero(499n, 1000n), 0);
    assert.equal(roundHalfAwayFromZero(500n, 1000n), 1);
    assert.equal(roundHalfAwayFromZero(0n, 1000n), 0);
  });

  it('rejects non-positive denominators', () => {
    assert.throws(() => roundHalfAwayFromZero(10n, 0n), RangeError);
    assert.throws(() => roundHalfAwayFromZero(10n, -5n), RangeError);
  });

  it('avoids floating-point drift on 0.1 + 0.2', () => {
    const a = parseMoneyToMinor('0.1');
    const b = parseMoneyToMinor('0.2');
    assert.equal(a, 10);
    assert.equal(b, 20);
    assert.equal((a ?? 0) + (b ?? 0), 30);
    assert.equal(formatMinorAmount((a ?? 0) + (b ?? 0), 'en', { pdfSafe: true }), '0.30');
  });
});

describe('computeLine and fractional quantities', () => {
  it('calculates fractional quantities 1.5 and 0.333 accurately', () => {
    const line1 = computeLine(makeItem({ id: 'l1', qtyMilli: 1500, unitPriceMinor: 3333 }));
    // 1.5 * 3333 = 4999.5 -> rounds half away from zero to 5000
    assert.equal(line1.grossBaseNetMinor, 5000);
    assert.equal(line1.lineDiscountMinor, 0);
    assert.equal(line1.lineNetMinor, 5000);

    const line2 = computeLine(makeItem({ id: 'l2', qtyMilli: 333, unitPriceMinor: 10000 }));
    // 0.333 * 10000 = 3330 exactly
    assert.equal(line2.grossBaseNetMinor, 3330);

    const line3 = computeLine(makeItem({ id: 'l3', qtyMilli: 333, unitPriceMinor: 10005, discountBps: 500 }));
    // 333 * 10005 / 1000 = 3331.665 -> 3332
    // discount 5% of 3332 = 166.6 -> 167
    // net = 3332 - 167 = 3165
    assert.equal(line3.grossBaseNetMinor, 3332);
    assert.equal(line3.lineDiscountMinor, 167);
    assert.equal(line3.lineNetMinor, 3165);
  });

  it('handles maximum unit price and quantity without BigInt intermediate overflow', () => {
    const res = computeLine(makeItem({ id: 'big', qtyMilli: 1000, unitPriceMinor: MAX_MONEY_MINOR, discountBps: 0 }));
    assert.equal(res.lineNetMinor, MAX_MONEY_MINOR);
  });
});

describe('computeDocumentTotals and VAT reconciliation', () => {
  it('reconciles global discount across all VAT rates with zero 1-grosz drift', () => {
    const items: LineItem[] = [
      makeItem({ id: 'v23', qtyMilli: 1000, unitPriceMinor: 101, vatRate: '23' }), // 1.01 -> 1% = 1.01 -> 1
      makeItem({ id: 'v8', qtyMilli: 1000, unitPriceMinor: 101, vatRate: '8' }),
      makeItem({ id: 'v5', qtyMilli: 1000, unitPriceMinor: 101, vatRate: '5' }),
      makeItem({ id: 'v0', qtyMilli: 1000, unitPriceMinor: 101, vatRate: '0' }),
      makeItem({ id: 'vzw', qtyMilli: 1000, unitPriceMinor: 101, vatRate: 'zw' }),
      makeItem({ id: 'vnp', qtyMilli: 1000, unitPriceMinor: 101, vatRate: 'np' }),
    ];

    // Global discount 50% (5000 bps) on 101 minor -> 50.5 -> rounds to 51 per group (total 306).
    // Naive doc-level discount 50% on 606 would give 303 (3 gr mismatch!).
    const totals = computeDocumentTotals(items, 5000);

    assert.equal(totals.vatGroups.length, 6);
    const sumGroupDocDiscounts = totals.vatGroups.reduce((acc, g) => acc + g.groupDocDiscountMinor, 0);
    assert.equal(totals.totalDocDiscountMinor, sumGroupDocDiscounts);
    assert.equal(totals.totalDocDiscountMinor, 306);

    const sumGroupNet = totals.vatGroups.reduce((acc, g) => acc + g.groupNetMinor, 0);
    const sumGroupVat = totals.vatGroups.reduce((acc, g) => acc + g.groupVatMinor, 0);
    const sumGroupGross = totals.vatGroups.reduce((acc, g) => acc + g.groupGrossMinor, 0);

    assert.equal(totals.totalNetMinor, sumGroupNet);
    assert.equal(totals.totalVatMinor, sumGroupVat);
    assert.equal(totals.totalGrossMinor, sumGroupGross);
    assert.equal(totals.totalNetMinor + totals.totalVatMinor, totals.totalGrossMinor);

    // 0, zw, np must always have 0 VAT
    for (const rate of ['0', 'zw', 'np'] as const) {
      const grp = totals.vatGroups.find((g) => g.vatRate === rate);
      assert.ok(grp);
      assert.equal(grp.groupVatMinor, 0);
      assert.equal(grp.groupGrossMinor, grp.groupNetMinor);
    }
  });

  it('handles empty line item list cleanly', () => {
    const totals = computeDocumentTotals([], 1000);
    assert.equal(totals.totalNetMinor, 0);
    assert.equal(totals.totalVatMinor, 0);
    assert.equal(totals.totalGrossMinor, 0);
    assert.equal(totals.totalDocDiscountMinor, 0);
    assert.equal(totals.vatGroups.length, 0);
  });
});

describe('deterministic currency formatters', () => {
  it('formats PL and EN without narrow NBSP \\u202F and respects pdfSafe flag', () => {
    assert.equal(formatCurrency(123456, 'PLN', 'pl', { pdfSafe: true }), '1 234,56 zł');
    assert.equal(formatCurrency(123456, 'PLN', 'pl', { pdfSafe: false }), '1\u00A0234,56\u00A0zł');
    assert.equal(formatCurrency(123456, 'EUR', 'pl', { pdfSafe: true }), '1 234,56 EUR');
    assert.equal(formatCurrency(123456, 'USD', 'pl', { pdfSafe: true }), '1 234,56 USD');

    assert.equal(formatCurrency(123456, 'PLN', 'en', { pdfSafe: true }), 'PLN 1,234.56');
    assert.equal(formatCurrency(123456, 'EUR', 'en', { pdfSafe: true }), '€1,234.56');
    assert.equal(formatCurrency(123456, 'USD', 'en', { pdfSafe: true }), '$1,234.56');
    assert.equal(formatCurrency(-123456, 'EUR', 'en', { pdfSafe: true }), '-€1,234.56');
    assert.equal(formatCurrency(-123456, 'PLN', 'pl', { pdfSafe: true }), '-1 234,56 zł');

    assert.equal(formatCurrency(9999999, 'PLN', 'pl', { pdfSafe: true }).includes('\u202F'), false);
    assert.equal(formatQtyMilli(1500, 'pl', { pdfSafe: true }), '1,5');
    assert.equal(formatQtyMilli(1250000, 'en', { pdfSafe: true }), '1,250');
    assert.equal(formatBps(1050, 'pl'), '10,5%');
    assert.equal(formatBps(1000, 'en'), '10%');
  });
});

describe('input parsing and validation', () => {
  it('accepts comma and dot decimals and rejects malformed or out-of-range input', () => {
    assert.equal(parseMoneyToMinor('123,45'), 12345);
    assert.equal(parseMoneyToMinor('123.45'), 12345);
    assert.equal(parseMoneyToMinor('1 234,5'), 123450);
    assert.equal(parseMoneyToMinor('0'), 0);
    assert.equal(parseMoneyToMinor('12.345'), null);
    assert.equal(parseMoneyToMinor('-5'), null);
    assert.equal(parseMoneyToMinor('1,234.56'), null);
    assert.equal(parseMoneyToMinor('99999999'), null);
    assert.equal(parseMoneyToMinor('abc'), null);

    assert.equal(parseQtyToMilli('1,5'), 1500);
    assert.equal(parseQtyToMilli('0.333'), 333);
    assert.equal(parseQtyToMilli('0'), null);
    assert.equal(parseQtyToMilli('0.1234'), null);

    assert.equal(parsePercentToBps('10'), 1000);
    assert.equal(parsePercentToBps('12,55'), 1255);
    assert.equal(parsePercentToBps('100'), 10000);
    assert.equal(parsePercentToBps('100.01'), null);
    assert.equal(parsePercentToBps('-1'), null);
  });
});

describe('MAX_SAFE_TOTAL_MINOR and isWithinDocumentTotalsBounds', () => {
  it('returns false without throwing for 20 extreme items exceeding safe document total', () => {
    const extremeItems: LineItem[] = Array.from({ length: 20 }, (_, i) =>
      makeItem({
        id: `ext-${i}`,
        qtyMilli: MAX_QTY_MILLI,
        unitPriceMinor: MAX_MONEY_MINOR,
        discountBps: 0,
        vatRate: '23',
      }),
    );
    assert.equal(isWithinDocumentTotalsBounds(extremeItems, 0), false);
    assert.equal(isWithinDocumentTotalsBounds(extremeItems, 5000), false);

    // Single item whose net+VAT equals exactly MAX_SAFE_TOTAL_MINOR boundary check:
    // 1000 * 100_000_000 (1,000,000.00 * 1000) -> 100_000_000_000 net + 23% = 123_000_000_000 <= MAX_SAFE_TOTAL_MINOR
    const safeItems: LineItem[] = Array.from({ length: 5 }, (_, i) =>
      makeItem({
        id: `safe-${i}`,
        qtyMilli: 100_000, // 100
        unitPriceMinor: 100_000_000, // 1,000,000.00 -> 100,000,000.00 each
        vatRate: '23',
      }),
    );
    assert.equal(isWithinDocumentTotalsBounds(safeItems, 0), true);
    const totals = computeDocumentTotals(safeItems, 0);
    assert.ok(totals.totalGrossMinor <= MAX_SAFE_TOTAL_MINOR);
    assert.equal(totals.totalNetMinor + totals.totalVatMinor, totals.totalGrossMinor);

    // Adding enough items to cross MAX_SAFE_TOTAL_MINOR (gross > 999_999_999_999) returns false.
    const overflowingItems: LineItem[] = Array.from({ length: 9 }, (_, i) =>
      makeItem({
        id: `ovf-${i}`,
        qtyMilli: 1_000_000, // 1000
        unitPriceMinor: 100_000_000, // 1,000,000.00 -> 100,000,000,000 minor net each (9 * 100B * 1.23 > 999B)
        vatRate: '23',
      }),
    );
    assert.equal(isWithinDocumentTotalsBounds(overflowingItems, 0), false);
    // With 50% global discount (9 * 50B * 1.23 = 553.5B <= 999.99B) it fits again.
    assert.equal(isWithinDocumentTotalsBounds(overflowingItems, 5000), true);
  });
});
