import { useEffect, useMemo, useRef, useState } from 'react';
import { A4Preview } from './components/A4Preview.tsx';
import { EditorPanel } from './components/EditorPanel.tsx';
import { Footer } from './components/Footer.tsx';
import { Header } from './components/Header.tsx';
import { DownloadIcon } from './components/Icons.tsx';
import { computeDocumentTotals, formatCurrency } from './domain/money.ts';
import {
  buildPdfFilename,
  createBlankDocument,
  createSampleDocument,
  getTodayIso,
} from './domain/samples.ts';
import {
  MAX_BACKUP_BYTES,
  deletePartyTemplate,
  getBrowserLanguages,
  getBrowserStorage,
  loadData,
  loadSettings,
  parseAndValidateBackup,
  saveData,
  saveSettings,
  serializeBackup,
  upsertPartyTemplate,
} from './domain/storage.ts';
import type { DataState, InvoiceDocument, Locale, SettingsState } from './domain/types.ts';
import { getUiCopy } from './i18n.ts';

type MobileTab = 'editor' | 'preview';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

export default function App() {
  const storage = useMemo(() => getBrowserStorage(), []);

  const initialSettingsResult = useMemo(
    () =>
      loadSettings(storage, {
        pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
        languages: getBrowserLanguages(),
      }),
    [storage],
  );
  const [settings, setSettings] = useState<SettingsState>(initialSettingsResult.state);

  const initialDataResult = useMemo(
    () => loadData(storage, initialSettingsResult.state.defaultDocLocale, initialSettingsResult.state.defaultCurrency),
    [storage, initialSettingsResult.state.defaultDocLocale, initialSettingsResult.state.defaultCurrency],
  );
  const [data, setData] = useState<DataState>(initialDataResult.state);

  const [selectedSellerId, setSelectedSellerId] = useState<string>(() => {
    const candidate = initialSettingsResult.state.lastSellerId ?? '';
    return candidate && initialDataResult.state.sellers.some((s) => s.id === candidate)
      ? candidate
      : '';
  });
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [mobileTab, setMobileTab] = useState<MobileTab>('editor');
  const [isGenerating, setIsGenerating] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(() =>
    !initialSettingsResult.ok || !initialDataResult.ok
      ? {
          message: getUiCopy(initialSettingsResult.state.uiLocale).toastStorageWarning,
          tone: 'info',
        }
      : null,
  );

  const toastTimerRef = useRef<number | null>(null);
  const uiCopy = getUiCopy(settings.uiLocale);

  const showToast = (message: string, tone: ToastState['tone'] = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  };

  // Pure StrictMode-safe sync of default doc locale and currency from draft.
  useEffect(() => {
    setSettings((prev) => {
      if (
        prev.defaultDocLocale === data.draft.docLocale &&
        prev.defaultCurrency === data.draft.currency
      ) {
        return prev;
      }
      return {
        ...prev,
        defaultDocLocale: data.draft.docLocale,
        defaultCurrency: data.draft.currency,
      };
    });
  }, [data.draft.docLocale, data.draft.currency]);

  // Keep selectedSellerId and lastSellerId consistent with existing templates list.
  useEffect(() => {
    const sellerExists =
      Boolean(selectedSellerId) && data.sellers.some((t) => t.id === selectedSellerId);
    if (selectedSellerId && !sellerExists) {
      setSelectedSellerId('');
    }
    if (
      settings.lastSellerId !== null &&
      !data.sellers.some((t) => t.id === settings.lastSellerId)
    ) {
      setSettings((prev) =>
        prev.lastSellerId === null ? prev : { ...prev, lastSellerId: null },
      );
    }
  }, [data.sellers, selectedSellerId, settings.lastSellerId]);

  useEffect(() => {
    document.documentElement.lang = settings.uiLocale;
    document.title = uiCopy.pageTitle;
    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) {
      canonical.href =
        settings.uiLocale === 'pl'
          ? 'https://invoice.tobix.app/pl/'
          : 'https://invoice.tobix.app/';
    }
  }, [settings.uiLocale, uiCopy.pageTitle]);

  useEffect(() => {
    saveSettings(storage, settings);
  }, [settings, storage]);

  useEffect(() => {
    saveData(storage, data);
  }, [data, storage]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const totals = useMemo(
    () => computeDocumentTotals(data.draft.items, data.draft.docDiscountBps),
    [data.draft.items, data.draft.docDiscountBps],
  );

  const updateDraft = (updater: (prev: InvoiceDocument) => InvoiceDocument) => {
    setData((prev) => ({ ...prev, draft: updater(prev.draft) }));
  };

  const handleUiLocaleChange = (uiLocale: Locale) => {
    setSettings((prev) => ({ ...prev, uiLocale }));
    if (typeof window !== 'undefined') {
      const { pathname, hash } = window.location;
      if (pathname === '/' || pathname === '/pl' || pathname === '/pl/') {
        const nextPath = uiLocale === 'pl' ? '/pl/' : '/';
        if (pathname !== nextPath) {
          window.history.replaceState(null, '', `${nextPath}${hash}`);
        }
      }
    }
  };

  const handleLoadSample = () => {
    const { items, seller, buyer } = data.draft;
    if (items.length > 0 || seller.name.trim() || buyer.name.trim()) {
      if (!window.confirm(uiCopy.confirmLoadSample)) return;
    }
    setData((prev) => ({
      ...prev,
      draft: createSampleDocument(prev.draft.docLocale, prev.draft.currency),
    }));
    showToast(uiCopy.toastSampleLoaded, 'info');
  };

  const handleClearDocument = () => {
    if (data.draft.items.length > 0 || data.draft.buyer.name.trim()) {
      const ok = window.confirm(uiCopy.confirmClear);
      if (!ok) return;
    }
    setData((prev) => ({
      ...prev,
      draft: createBlankDocument(prev.draft.docLocale, prev.draft.currency),
    }));
    setSelectedSellerId('');
    setSelectedClientId('');
    setSettings((prev) => ({ ...prev, lastSellerId: null }));
    showToast(uiCopy.toastCleared, 'info');
  };

  const handleSelectSellerTemplate = (id: string) => {
    setSelectedSellerId(id);
    setSettings((prev) => ({ ...prev, lastSellerId: id || null }));
    if (!id) return;
    const found = data.sellers.find((t) => t.id === id);
    if (!found) return;
    updateDraft((prev) => ({
      ...prev,
      seller: {
        name: found.name,
        taxId: found.taxId,
        address: found.address,
        email: found.email,
        phone: found.phone,
        bankName: found.bankName,
        iban: found.iban,
        swift: found.swift,
      },
    }));
    showToast(uiCopy.toastTemplateLoaded, 'info');
  };

  const handleSaveSellerTemplate = (label: string, overwriteId: string | null) => {
    const fallbackLabel = label.trim() || data.draft.seller.name.trim();
    if (!fallbackLabel) {
      showToast(uiCopy.toastTemplateNameRequired, 'error');
      return;
    }
    const { list, template } = upsertPartyTemplate(
      data.sellers,
      data.draft.seller,
      fallbackLabel,
      overwriteId,
    );
    setData((prev) => ({ ...prev, sellers: list }));
    setSelectedSellerId(template.id);
    setSettings((prev) => ({ ...prev, lastSellerId: template.id }));
    showToast(overwriteId ? uiCopy.toastTemplateUpdated : uiCopy.toastTemplateSaved, 'success');
  };

  const handleDeleteSellerTemplate = (id: string) => {
    setData((prev) => ({ ...prev, sellers: deletePartyTemplate(prev.sellers, id) }));
    if (selectedSellerId === id) {
      setSelectedSellerId('');
      setSettings((prev) => ({ ...prev, lastSellerId: null }));
    }
    showToast(uiCopy.toastTemplateDeleted, 'info');
  };

  const handleSelectClientTemplate = (id: string) => {
    setSelectedClientId(id);
    if (!id) return;
    const found = data.clients.find((t) => t.id === id);
    if (!found) return;
    updateDraft((prev) => ({
      ...prev,
      buyer: {
        name: found.name,
        taxId: found.taxId,
        address: found.address,
        email: found.email,
        phone: found.phone,
        bankName: found.bankName,
        iban: found.iban,
        swift: found.swift,
      },
    }));
    showToast(uiCopy.toastTemplateLoaded, 'info');
  };

  const handleSaveClientTemplate = (label: string, overwriteId: string | null) => {
    const fallbackLabel = label.trim() || data.draft.buyer.name.trim();
    if (!fallbackLabel) {
      showToast(uiCopy.toastTemplateNameRequired, 'error');
      return;
    }
    const { list, template } = upsertPartyTemplate(
      data.clients,
      data.draft.buyer,
      fallbackLabel,
      overwriteId,
    );
    setData((prev) => ({ ...prev, clients: list }));
    setSelectedClientId(template.id);
    showToast(overwriteId ? uiCopy.toastTemplateUpdated : uiCopy.toastTemplateSaved, 'success');
  };

  const handleDeleteClientTemplate = (id: string) => {
    setData((prev) => ({ ...prev, clients: deletePartyTemplate(prev.clients, id) }));
    if (selectedClientId === id) {
      setSelectedClientId('');
    }
    showToast(uiCopy.toastTemplateDeleted, 'info');
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleExportJson = () => {
    const json = serializeBackup(settings, data);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    triggerDownload(blob, `invoicepixel-backup-${getTodayIso()}.json`);
    showToast(uiCopy.toastBackupExported, 'success');
  };

  const handleImportJsonFile = async (file: File) => {
    try {
      if (file.size > MAX_BACKUP_BYTES) {
        showToast(uiCopy.toastBackupError, 'error');
        return;
      }
      const text = await file.text();
      const parsed = parseAndValidateBackup(text);
      if (!parsed) {
        showToast(uiCopy.toastBackupError, 'error');
        return;
      }
      const validSellerId =
        parsed.settings.lastSellerId &&
        parsed.data.sellers.some((s) => s.id === parsed.settings.lastSellerId)
          ? parsed.settings.lastSellerId
          : null;
      setSettings({ ...parsed.settings, lastSellerId: validSellerId });
      setData(parsed.data);
      setSelectedSellerId(validSellerId ?? '');
      setSelectedClientId('');
      showToast(uiCopy.toastBackupImported, 'success');
    } catch {
      showToast(uiCopy.toastBackupError, 'error');
    }
  };

  const handleDownloadPdf = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const { buildDocumentPdfBytes } = await import('./pdf/generatePdf.ts');
      const pdfBytes = await buildDocumentPdfBytes(data.draft, totals);
      const copyBuffer = new Uint8Array(pdfBytes.byteLength);
      copyBuffer.set(pdfBytes);
      const blob = new Blob([copyBuffer], { type: 'application/pdf' });
      const filename = buildPdfFilename(data.draft);
      triggerDownload(blob, filename);
      showToast(uiCopy.toastPdfExported(filename), 'success');
    } catch (err) {
      console.error('PDF generation failed:', err);
      showToast(uiCopy.toastPdfError, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-[#0D1117] text-[#E6EDF3]">
      <Header
        uiLocale={settings.uiLocale}
        copy={uiCopy}
        isGenerating={isGenerating}
        onUiLocaleChange={handleUiLocaleChange}
        onLoadSample={handleLoadSample}
        onClearDocument={handleClearDocument}
        onExportJson={handleExportJson}
        onImportJsonFile={handleImportJsonFile}
        onDownloadPdf={handleDownloadPdf}
      />

      {/* Mobile Tab Switcher (< 1024px) */}
      <div className="mx-auto w-full max-w-[1480px] px-4 pt-3 lg:hidden">
        <div
          className="grid grid-cols-2 gap-1 rounded-lg border border-[#2A3548] bg-[#141923] p-1"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'editor'}
            onClick={() => setMobileTab('editor')}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mobileTab === 'editor'
                ? 'bg-[#FBBF24]/20 text-[#FBBF24]'
                : 'text-[#9BA8BC] hover:text-[#E6EDF3]'
            }`}
          >
            {uiCopy.tabEditor}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileTab === 'preview'}
            onClick={() => setMobileTab('preview')}
            className={`rounded-md py-2 text-xs font-semibold transition-colors ${
              mobileTab === 'preview'
                ? 'bg-[#22D3EE]/20 text-[#22D3EE]'
                : 'text-[#9BA8BC] hover:text-[#E6EDF3]'
            }`}
          >
            {uiCopy.tabPreview}
          </button>
        </div>
      </div>

      {/* Main Two-Column B2B Workspace */}
      <main className="mx-auto w-full max-w-[1480px] flex-1 px-4 py-4 sm:px-6 lg:py-6">
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.02fr)] xl:grid-cols-[minmax(0,560px)_minmax(0,1fr)]">
          <div className={mobileTab === 'editor' ? 'block min-w-0' : 'hidden lg:block min-w-0'}>
            <EditorPanel
              doc={data.draft}
              totals={totals}
              uiLocale={settings.uiLocale}
              copy={uiCopy}
              sellers={data.sellers}
              clients={data.clients}
              selectedSellerId={selectedSellerId}
              selectedClientId={selectedClientId}
              onDocChange={updateDraft}
              onLimitReached={(msg) => showToast(msg, 'error')}
              onSelectSellerTemplate={handleSelectSellerTemplate}
              onSaveSellerTemplate={handleSaveSellerTemplate}
              onDeleteSellerTemplate={handleDeleteSellerTemplate}
              onSelectClientTemplate={handleSelectClientTemplate}
              onSaveClientTemplate={handleSaveClientTemplate}
              onDeleteClientTemplate={handleDeleteClientTemplate}
            />
          </div>

          <div
            className={
              mobileTab === 'preview'
                ? 'block min-w-0'
                : 'hidden lg:sticky lg:top-[82px] lg:block min-w-0'
            }
          >
            <A4Preview doc={data.draft} totals={totals} uiCopy={uiCopy} />
          </div>
        </div>
      </main>

      <Footer uiLocale={settings.uiLocale} copy={uiCopy} />

      {/* Mobile Sticky Bottom Bar (< 1024px) */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#2A3548] bg-[#141923]/95 px-4 py-2.5 backdrop-blur-md lg:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold tracking-wider text-[#9BA8BC] uppercase">
              {uiCopy.summaryBarGross}
            </div>
            <div className="tabular-nums-mono truncate text-sm font-bold text-[#FBBF24]">
              {formatCurrency(totals.totalGrossMinor, data.draft.currency, data.draft.docLocale)}
            </div>
          </div>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isGenerating}
            className="b2b-btn b2b-btn-primary shrink-0"
          >
            <DownloadIcon className="h-4 w-4" />
            <span>{isGenerating ? uiCopy.generatingPdf : uiCopy.downloadPdf}</span>
          </button>
        </div>
      </div>

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed right-4 bottom-20 z-40 max-w-sm rounded-lg border px-3.5 py-2.5 text-xs font-medium shadow-xl lg:bottom-5 ${
            toast.tone === 'error'
              ? 'border-[#F87171]/60 bg-[#2D1418] text-[#FECACA]'
              : toast.tone === 'info'
                ? 'border-[#22D3EE]/50 bg-[#14232B] text-[#CFFAFE]'
                : 'border-[#FBBF24]/50 bg-[#1F1B12] text-[#FEF3C7]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
