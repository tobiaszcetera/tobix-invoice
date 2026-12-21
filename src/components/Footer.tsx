import type { Locale } from '../domain/types.ts';
import type { UiCopy } from '../i18n.ts';

interface FooterProps {
  uiLocale: Locale;
  copy: UiCopy;
}

export function Footer({ uiLocale, copy }: FooterProps) {
  return (
    <footer className="mt-8 border-t border-[#2A3548] bg-[#0D1117]/90 pb-24 lg:pb-8">
      <div className="mx-auto flex max-w-[1480px] flex-col items-center justify-between gap-3 px-4 py-6 text-xs text-[#9BA8BC] sm:flex-row sm:px-6">
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:justify-start">
          <span className="font-pixel text-sm font-semibold text-[#E6EDF3]">InvoicePixel</span>
          <span className="text-[#475569]">•</span>
          <span>{copy.footerLocalNote}</span>
        </div>
        <nav className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1" aria-label="Footer links">
          <a
            href={uiLocale === 'pl' ? 'https://tobix.app/pl/' : 'https://tobix.app/'}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#E6EDF3] underline decoration-[#2A3548] underline-offset-4 transition-colors hover:text-[#FBBF24] hover:decoration-[#FBBF24]"
          >
            {copy.footerHome}
          </a>
          <a
            href="https://tobix.app/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-[#22D3EE]"
          >
            {copy.footerPrivacy}
          </a>
          <a
            href="https://tobix.app/cookies"
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-[#22D3EE]"
          >
            {copy.footerCookies}
          </a>
        </nav>
      </div>
    </footer>
  );
}
