import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createBlankDocument } from '../domain/samples.ts';
import { getBrowserStorage, loadData, saveData, saveSettings, getDefaultSettings } from '../domain/storage.ts';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('InvoicePixel UI error caught by ErrorBoundary:', error, info.componentStack);
  }

  private handleResetDraft = (): void => {
    const storage = getBrowserStorage();
    const loaded = loadData(storage);
    const nextData = {
      draft: createBlankDocument('pl', 'PLN'),
      sellers: loaded.state.sellers,
      clients: loaded.state.clients,
    };
    const saved = saveData(storage, nextData);
    if (!saved) {
      saveSettings(storage, getDefaultSettings());
    }
    this.setState({ hasError: false });
    window.location.reload();
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#0D1117] p-6 text-[#E6EDF3]">
        <div className="surface-card max-w-md space-y-4 p-6 text-center">
          <div className="font-pixel text-2xl font-bold text-[#FBBF24]">InvoicePixel</div>
          <h1 className="text-base font-semibold">
            Wystąpił nieoczekiwany błąd / Unexpected UI error
          </h1>
          <p className="text-xs leading-relaxed text-[#9BA8BC]">
            Nie udało się wyrenderować bieżącego szkicu dokumentu. Możesz bezpiecznie zresetować szkic do pustego formularza (zapisane szablony pozostaną zachowane).
          </p>
          <button
            type="button"
            onClick={this.handleResetDraft}
            className="b2b-btn b2b-btn-primary w-full justify-center"
          >
            Zresetuj szkic / Reset draft
          </button>
        </div>
      </div>
    );
  }
}
