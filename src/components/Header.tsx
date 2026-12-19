import { useRef } from 'react';
import type { Locale } from '../domain/types.ts';
import type { UiCopy } from '../i18n.ts';
import {
  DownloadIcon,
  RefreshIcon,
  ShieldIcon,
  SparkleDocIcon,
  UploadIcon,
} from './Icons.tsx';

interface HeaderProps {
  uiLocale: Locale;
  copy: UiCopy;
  isGenerating: boolean;
  onUiLocaleChange: (locale: Locale) => void;
  onLoadSample: () => void;
  onClearDocument: () => void;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => void;
  onDownloadPdf: () => void;
}

export function Header({
  uiLocale,
  copy,
  isGenerating,
  onUiLocaleChange,
  onLoadSample,
  onClearDocument,
  onExportJson,
  onImportJsonFile,
  onDownloadPdf,
}: HeaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <>
      {/* Sticky single-row top brand bar */}
      <header className="sticky top-0 z-30 border-b border-[#2A3548] bg-[#0D1117]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1480px] flex-nowrap items-center justify-between gap-2 px-4 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
          {/* Brand */}
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#FBBF24]/50 bg-[#141923] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] sm:h-9 sm:w-9">
              <img src="/favicon.svg" alt="" className="h-5 w-5 sm:h-6 sm:w-6" width="24" height="24" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
                <h1 className="font-pixel truncate text-lg leading-none font-bold tracking-tight text-[#E6EDF3] sm:text-2xl">
                  InvoicePixel
                </h1>
                <span className="font-pixel shrink-0 rounded border border-[#FBBF24]/45 bg-[#FBBF24]/10 px-1.5 py-0.5 text-[10px] leading-none font-semibold tracking-wider text-[#FBBF24]">
                  B2B-06
                </span>
                <span className="font-pixel hidden shrink-0 rounded border border-[#22D3EE]/40 bg-[#22D3EE]/10 px-1.5 py-0.5 text-[10px] leading-none font-semibold tracking-wider text-[#22D3EE] sm:inline-block">
                  {copy.clientSideBadge}
                </span>
              </div>
              <p className="mt-0.5 hidden truncate text-xs text-[#9BA8BC] sm:block">{copy.brandSubtitle}</p>
            </div>
          </div>

          {/* Right Controls (stays single-row with logo at 375px) */}
          <div className="flex shrink-0 flex-nowrap items-center gap-2">
            <div
              className="inline-flex shrink-0 items-center rounded-lg border border-[#2A3548] bg-[#141923] p-0.5"
              role="group"
              aria-label={copy.uiLangLabel}
            >
              {(['pl', 'en'] as const).map((loc) => {
                const active = uiLocale === loc;
                return (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => onUiLocaleChange(loc)}
                    className={`rounded-md px-2 py-1 text-xs font-semibold uppercase transition-colors sm:px-2.5 ${
                      active
                        ? 'bg-[#22D3EE]/20 text-[#22D3EE]'
                        : 'text-[#9BA8BC] hover:text-[#E6EDF3]'
                    }`}
                    aria-pressed={active}
                  >
                    {loc}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onDownloadPdf}
              disabled={isGenerating}
              className="b2b-btn b2b-btn-primary hidden sm:inline-flex"
            >
              <DownloadIcon className="h-4 w-4" />
              <span>{isGenerating ? copy.generatingPdf : copy.downloadPdf}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-sticky local-first notice & quick actions bar */}
      <div className="border-b border-[#1E2636] bg-[#111620]">
        <div className="mx-auto flex max-w-[1480px] flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 text-xs text-[#9BA8BC]">
            <ShieldIcon className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
            <span className="truncate font-semibold text-[#E6EDF3]">{copy.localBannerTitle}</span>
            <span className="hidden text-[#9BA8BC] 2xl:inline">— {copy.localBannerBody}</span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={onLoadSample} className="b2b-btn px-2.5 py-1.5 text-xs">
              <SparkleDocIcon className="h-3.5 w-3.5 text-[#FBBF24]" />
              <span>{copy.loadSample}</span>
            </button>
            <button type="button" onClick={onClearDocument} className="b2b-btn px-2.5 py-1.5 text-xs">
              <RefreshIcon className="h-3.5 w-3.5 text-[#9BA8BC]" />
              <span>{copy.clearDocument}</span>
            </button>
            <button type="button" onClick={onExportJson} className="b2b-btn px-2.5 py-1.5 text-xs">
              <DownloadIcon className="h-3.5 w-3.5 text-[#22D3EE]" />
              <span className="hidden sm:inline">{copy.exportJson}</span>
              <span className="sm:hidden">JSON</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="b2b-btn px-2.5 py-1.5 text-xs"
            >
              <UploadIcon className="h-3.5 w-3.5 text-[#22D3EE]" />
              <span className="hidden sm:inline">{copy.importJson}</span>
              <span className="sm:hidden">Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportJsonFile(file);
                e.currentTarget.value = '';
              }}
            />
          </div>
        </div>
      </div>
    </>
  );
}
