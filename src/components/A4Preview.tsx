import {
  formatBps,
  formatCurrency,
  formatMinorAmount,
  formatQtyMilli,
} from '../domain/money.ts';
import type { DocumentTotals, InvoiceDocument } from '../domain/types.ts';
import { getDocCopy, type UiCopy } from '../i18n.ts';

interface A4PreviewProps {
  doc: InvoiceDocument;
  totals: DocumentTotals;
  uiCopy: UiCopy;
}

function renderIbanGroups(iban: string) {
  const parts = iban.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return <span className="break-all">{iban.trim()}</span>;
  }
  return parts.map((group, idx) => (
    <span key={idx} className="inline-block whitespace-nowrap">
      {group}
      {idx < parts.length - 1 ? '\u00A0' : ''}
    </span>
  ));
}

export function A4Preview({ doc, totals, uiCopy }: A4PreviewProps) {
  const copy = getDocCopy(doc.docLocale);
  const hasDocDiscount = doc.docDiscountBps > 0 && totals.totalDocDiscountMinor > 0;
  const hasLineDiscount = totals.totalLineDiscountMinor > 0;
  const hasBankInfo =
    doc.showBankDetails &&
    Boolean(doc.seller.bankName.trim() || doc.seller.iban.trim() || doc.seller.swift.trim());

  const sellerAddressLines = doc.seller.address.split('\n').map((s) => s.trim()).filter(Boolean);
  const buyerAddressLines = doc.buyer.address.split('\n').map((s) => s.trim()).filter(Boolean);
  const notesLines = doc.notes.split('\n');

  return (
    <div className="min-w-0">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-0.5">
        <span className="text-xs font-semibold text-[#E6EDF3]">{uiCopy.previewHeader}</span>
        <span className="font-mono text-[11px] text-[#9BA8BC]">{uiCopy.previewHint}</span>
      </div>

      {/* Crisp White A4 Paper Card (1:1 visual parity with vector PDF) */}
      <article className="a4-paper flex min-h-[680px] flex-col text-[#0F172A]">
        {/* Top Accent Strip */}
        <div className="flex h-[7px] w-full shrink-0" aria-hidden="true">
          <div className="w-[24%] bg-[#D97706]" />
          <div className="w-[8%] bg-[#0891B2]" />
          <div className="flex-1 bg-[#0F172A]" />
        </div>

        <div className="flex flex-1 flex-col p-5 sm:p-7">
          {/* Header Row */}
          <div className="flex flex-col justify-between gap-4 border-b border-[#E2E8F0] pb-4 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <span className="inline-block rounded border border-[#D97706] bg-[#FFFBEB] px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider text-[#B45309]">
                {copy.typeBadge[doc.type]}
              </span>
              <h3 className="mt-2 break-words text-2xl leading-tight font-bold tracking-tight text-[#0F172A]">
                {copy.typeTitle[doc.type]}
              </h3>
              <p className="mt-0.5 break-all font-mono text-xs font-bold text-[#475569]">
                {doc.number.trim() || '—'}
              </p>
            </div>

            <dl className="w-full shrink-0 rounded border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-[11px] sm:w-[215px]">
              <div className="flex items-center justify-between gap-2 py-0.5">
                <dt className="text-[#475569]">{copy.issueDate}</dt>
                <dd className="tabular-nums-mono font-bold text-[#0F172A]">{doc.issueDate || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-0.5">
                <dt className="text-[#475569]">{copy.dueDate[doc.type]}</dt>
                <dd className="tabular-nums-mono font-bold text-[#0F172A]">{doc.dueDate || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-0.5">
                <dt className="text-[#475569]">{copy.currency}</dt>
                <dd className="tabular-nums-mono font-bold text-[#0F172A]">{doc.currency}</dd>
              </div>
            </dl>
          </div>

          {/* Seller & Buyer */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0 rounded border border-[#E2E8F0] border-t-[3px] border-t-[#0F172A] bg-[#F8FAFC] p-3">
              <div className="font-mono text-[9.5px] font-bold tracking-wider text-[#64748B] uppercase">
                {copy.seller}
              </div>
              <div className="mt-1.5 break-words text-[13px] font-bold text-[#0F172A]">
                {doc.seller.name.trim() || '—'}
              </div>
              <div className="mt-1 space-y-0.5 text-[11px] text-[#1E293B]">
                {doc.seller.taxId.trim() && (
                  <p className="tabular-nums-mono break-all text-[10.5px]">
                    {copy.taxId}: {doc.seller.taxId.trim()}
                  </p>
                )}
                {sellerAddressLines.map((line, i) => (
                  <p key={i} className="break-words">
                    {line}
                  </p>
                ))}
                {doc.seller.email.trim() && (
                  <p className="break-all">
                    {copy.email}: {doc.seller.email.trim()}
                  </p>
                )}
                {doc.seller.phone.trim() && (
                  <p className="break-words">
                    {copy.phone}: {doc.seller.phone.trim()}
                  </p>
                )}
              </div>
              {hasBankInfo && (
                <div className="mt-2 space-y-1 border-t border-[#E2E8F0] pt-1.5 font-mono text-[9.5px] text-[#475569]">
                  {doc.seller.bankName.trim() && (
                    <p className="break-words">{doc.seller.bankName.trim()}</p>
                  )}
                  {doc.seller.iban.trim() && (
                    <div>
                      <p className="text-[8.5px] font-semibold tracking-wide text-[#64748B] uppercase">
                        {copy.iban}:
                      </p>
                      <p className="leading-snug text-[#1E293B]">
                        {renderIbanGroups(doc.seller.iban)}
                      </p>
                    </div>
                  )}
                  {doc.seller.swift.trim() && (
                    <p className="break-words">
                      {copy.swift}: {doc.seller.swift.trim()}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="min-w-0 rounded border border-[#E2E8F0] border-t-[3px] border-t-[#0891B2] bg-[#F8FAFC] p-3">
              <div className="font-mono text-[9.5px] font-bold tracking-wider text-[#64748B] uppercase">
                {copy.buyer}
              </div>
              <div className="mt-1.5 break-words text-[13px] font-bold text-[#0F172A]">
                {doc.buyer.name.trim() || '—'}
              </div>
              <div className="mt-1 space-y-0.5 text-[11px] text-[#1E293B]">
                {doc.buyer.taxId.trim() && (
                  <p className="tabular-nums-mono break-all text-[10.5px]">
                    {copy.taxId}: {doc.buyer.taxId.trim()}
                  </p>
                )}
                {buyerAddressLines.map((line, i) => (
                  <p key={i} className="break-words">
                    {line}
                  </p>
                ))}
                {doc.buyer.email.trim() && (
                  <p className="break-all">
                    {copy.email}: {doc.buyer.email.trim()}
                  </p>
                )}
                {doc.buyer.phone.trim() && (
                  <p className="break-words">
                    {copy.phone}: {doc.buyer.phone.trim()}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="mt-4 overflow-x-auto rounded border border-[#E2E8F0]">
            <table className="w-full border-collapse text-[10.5px]">
              <thead>
                <tr className="bg-[#0F172A] text-white">
                  <th className="w-7 px-1.5 py-2 text-center font-semibold">{copy.colNo}</th>
                  <th className="px-2 py-2 text-left font-semibold">{copy.colDescription}</th>
                  <th className="px-1.5 py-2 text-right font-semibold">{copy.colQty}</th>
                  <th className="px-1.5 py-2 text-center font-semibold">{copy.colUnit}</th>
                  <th className="px-1.5 py-2 text-right font-semibold">{copy.colUnitPrice}</th>
                  <th className="px-1.5 py-2 text-right font-semibold">{copy.colDiscount}</th>
                  <th className="px-1.5 py-2 text-center font-semibold">{copy.colVat}</th>
                  <th className="px-2 py-2 text-right font-semibold">{copy.colNet}</th>
                </tr>
              </thead>
              <tbody>
                {doc.items.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-3 py-5 text-center text-[#64748B]">
                      {copy.emptyItems}
                    </td>
                  </tr>
                ) : (
                  doc.items.map((item, idx) => {
                    const calc = totals.lines[idx];
                    return (
                      <tr
                        key={item.id}
                        className={`border-t border-[#E2E8F0] align-top ${
                          idx % 2 === 1 ? 'bg-[#F8FAFC]' : 'bg-white'
                        }`}
                      >
                        <td className="tabular-nums-mono px-1.5 py-2 text-center text-[#64748B]">
                          {idx + 1}
                        </td>
                        <td className="max-w-[200px] px-2 py-2 text-[#0F172A] break-words">
                          {item.description.trim() || '—'}
                        </td>
                        <td className="tabular-nums-mono px-1.5 py-2 text-right whitespace-nowrap text-[#1E293B]">
                          {formatQtyMilli(item.qtyMilli, doc.docLocale)}
                        </td>
                        <td className="px-1.5 py-2 text-center whitespace-nowrap text-[#475569]">
                          {item.unit.trim() || '—'}
                        </td>
                        <td className="tabular-nums-mono px-1.5 py-2 text-right whitespace-nowrap text-[#1E293B]">
                          {formatMinorAmount(item.unitPriceMinor, doc.docLocale)}
                        </td>
                        <td className="tabular-nums-mono px-1.5 py-2 text-right whitespace-nowrap text-[#64748B]">
                          {item.discountBps > 0 ? formatBps(item.discountBps, doc.docLocale) : '—'}
                        </td>
                        <td className="tabular-nums-mono px-1.5 py-2 text-center whitespace-nowrap text-[#475569]">
                          {copy.vatRateShort[item.vatRate]}
                        </td>
                        <td className="tabular-nums-mono px-2 py-2 text-right font-bold whitespace-nowrap text-[#0F172A]">
                          {formatMinorAmount(calc ? calc.lineNetMinor : 0, doc.docLocale)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {doc.items.length >= 14 && (
            <p className="mt-2 rounded border border-[#22D3EE]/35 bg-[#ECFEFF] px-2.5 py-1.5 text-[10.5px] text-[#0E7490]">
              {uiCopy.previewOverflowHint(doc.items.length)}
            </p>
          )}

          {/* VAT Breakdown & Total Due */}
          <div className="mt-5 grid grid-cols-1 gap-4 2xl:grid-cols-[1.35fr_1fr]">
            <div className="min-w-0">
              <h4 className="mb-1.5 text-[11px] font-bold text-[#0F172A]">
                {copy.vatSummaryTitle}
              </h4>
              <div className="overflow-x-auto rounded border border-[#CBD5E1]">
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-[#F8FAFC] text-[#475569]">
                      <th className="px-2 py-1.5 text-left font-bold">{copy.vatRateCol}</th>
                      {hasDocDiscount && (
                        <>
                          <th className="px-1.5 py-1.5 text-right font-bold whitespace-nowrap">
                            {copy.netBeforeDiscountCol}
                          </th>
                          <th className="px-1.5 py-1.5 text-right font-bold whitespace-nowrap">
                            {copy.docDiscountCol}
                          </th>
                        </>
                      )}
                      <th className="px-1.5 py-1.5 text-right font-bold">{copy.netCol}</th>
                      <th className="px-1.5 py-1.5 text-right font-bold">{copy.vatAmountCol}</th>
                      <th className="px-2 py-1.5 text-right font-bold">{copy.grossCol}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.vatGroups.length === 0 ? (
                      <tr className="border-t border-[#E2E8F0]">
                        <td
                          colSpan={hasDocDiscount ? 6 : 4}
                          className="px-2 py-2 text-center text-[#64748B]"
                        >
                          —
                        </td>
                      </tr>
                    ) : (
                      totals.vatGroups.map((group) => (
                        <tr key={group.vatRate} className="border-t border-[#E2E8F0] bg-white">
                          <td className="px-2 py-1.5 font-bold text-[#0F172A]">
                            {copy.vatRateShort[group.vatRate]}
                          </td>
                          {hasDocDiscount && (
                            <>
                              <td className="tabular-nums-mono px-1.5 py-1.5 text-right whitespace-nowrap text-[#475569]">
                                {formatMinorAmount(group.groupNetBeforeDocDiscountMinor, doc.docLocale)}
                              </td>
                              <td className="tabular-nums-mono px-1.5 py-1.5 text-right whitespace-nowrap text-[#B45309]">
                                {group.groupDocDiscountMinor > 0
                                  ? `-${formatMinorAmount(group.groupDocDiscountMinor, doc.docLocale)}`
                                  : formatMinorAmount(0, doc.docLocale)}
                              </td>
                            </>
                          )}
                          <td className="tabular-nums-mono px-1.5 py-1.5 text-right whitespace-nowrap text-[#1E293B]">
                            {formatMinorAmount(group.groupNetMinor, doc.docLocale)}
                          </td>
                          <td className="tabular-nums-mono px-1.5 py-1.5 text-right whitespace-nowrap text-[#1E293B]">
                            {formatMinorAmount(group.groupVatMinor, doc.docLocale)}
                          </td>
                          <td className="tabular-nums-mono px-2 py-1.5 text-right font-bold whitespace-nowrap text-[#0F172A]">
                            {formatMinorAmount(group.groupGrossMinor, doc.docLocale)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-1.5 text-[11px]">
              {hasDocDiscount && (
                <>
                  <div className="flex items-center justify-between gap-2 text-[#475569]">
                    <span>{copy.subtotalNet}</span>
                    <span className="tabular-nums-mono whitespace-nowrap">
                      {formatCurrency(totals.subtotalNetBeforeDocDiscountMinor, doc.currency, doc.docLocale)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[#B45309]">
                    <span>
                      {copy.globalDiscountLabel} ({formatBps(doc.docDiscountBps, doc.docLocale)})
                    </span>
                    <span className="tabular-nums-mono whitespace-nowrap">
                      -{formatCurrency(totals.totalDocDiscountMinor, doc.currency, doc.docLocale)}
                    </span>
                  </div>
                </>
              )}
              {hasLineDiscount && (
                <div className="flex items-center justify-between gap-2 text-[#64748B]">
                  <span>{copy.lineDiscountsInfo}</span>
                  <span className="tabular-nums-mono whitespace-nowrap">
                    -{formatCurrency(totals.totalLineDiscountMinor, doc.currency, doc.docLocale)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2 font-bold text-[#0F172A]">
                <span>{copy.totalNet}</span>
                <span className="tabular-nums-mono whitespace-nowrap">
                  {formatCurrency(totals.totalNetMinor, doc.currency, doc.docLocale)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-[#475569]">
                <span>{copy.totalVat}</span>
                <span className="tabular-nums-mono whitespace-nowrap">
                  {formatCurrency(totals.totalVatMinor, doc.currency, doc.docLocale)}
                </span>
              </div>

              <div className="mt-2 rounded border-l-4 border-l-[#FBBF24] bg-[#0F172A] px-3.5 py-2.5 text-white">
                <div className="font-mono text-[9px] font-bold tracking-wider text-[#FBBF24] uppercase">
                  {copy.totalDue}
                </div>
                <div className="tabular-nums-mono mt-0.5 text-right text-lg leading-tight font-bold">
                  {formatCurrency(totals.totalGrossMinor, doc.currency, doc.docLocale)}
                </div>
              </div>
            </div>
          </div>

          {/* Payment & Notes */}
          {(doc.paymentMethod.trim() || doc.notes.trim()) && (
            <div className="mt-5 space-y-2 border-t border-[#E2E8F0] pt-3 text-[11px]">
              {doc.paymentMethod.trim() && (
                <p className="break-words text-[#1E293B]">
                  <strong className="text-[#0F172A]">{copy.paymentMethod}:</strong>{' '}
                  {doc.paymentMethod.trim()}
                </p>
              )}
              {doc.notes.trim() && (
                <div>
                  <div className="font-bold text-[#0F172A]">{copy.notes}</div>
                  <div className="mt-0.5 space-y-0.5 break-words text-[#475569]">
                    {notesLines.map((line, i) => (
                      <p key={i}>{line || '\u00A0'}</p>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Mandatory KSeF Notice (anchored at bottom) */}
          <div className="mt-auto pt-6">
            <div className="rounded border border-[#CBD5E1] border-l-[3.5px] border-l-[#D97706] bg-[#F8FAFC] px-3 py-2">
              <div className="font-mono text-[8.5px] font-bold tracking-wider text-[#B45309] uppercase">
                {copy.disclaimerLabel}
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-[#475569]">{copy.disclaimer}</p>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2 text-[9.5px] text-[#64748B]">
              <span>{copy.generatedLocally}</span>
              <span className="font-mono font-bold text-[#475569]">{copy.pageLabel(1, 1)}</span>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
