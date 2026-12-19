# AGENTS.md — tobix-invoice

## Overview
100% client-side B2B estimate, quote, and proforma PDF generator (**InvoicePixel Engine**) for `https://invoice.tobix.app/`, targeting Cloudflare Pages.

## Tech Stack
- React 19, TypeScript (strict), Vite 8, Tailwind CSS v4 (`@tailwindcss/vite`)
- Self-hosted fonts via `@fontsource/*` (UI) and static `.ttf` fonts in `public/fonts/` (PDF embedding via `pdf-lib` + `@pdf-lib/fontkit`)
- Unit tests via `tsx --test` (`node:test`)

## Verification Commands
Run before reporting completion or pushing to `main`:
- `npm run lint` (`tsc --noEmit`)
- `npm test` (`tsx --test src/domain/money.test.ts src/domain/storage.test.ts src/pdf/generatePdf.test.ts`)
- `npm run build` (`vite build`)

## Project Conventions & Guardrails
- **Strict Integer Arithmetic (`src/domain/money.ts`):** All monetary calculations use safe integers (minor units `0..999_999_999`, quantities in milli-units `> 0`, discounts in basis points `0..10000`) and a single `BigInt` rounding helper `roundHalfAwayFromZero(numerator, denominator)`. Never use floating-point math for amounts or rely on `Intl.NumberFormat` separators in PDF output.
- **VAT Reconciliation Invariant:** Global document discounts are applied per active VAT group (`totalDocDiscountMinor === sum(groupDocDiscountMinor)`), and totals always enforce `totalNetMinor + totalVatMinor === totalGrossMinor`.
- **Vector PDF & CSP Hygiene (`src/pdf/generatePdf.ts`):** Use `pdf-lib` + `@pdf-lib/fontkit` with local `.ttf` files (`assetsInlineLimit: 0` in `vite.config.ts`). Do NOT use `html2canvas`, rasterization, `eval`, or external font CDNs. Preserve strict CSP in `public/_headers`.
- **Mandatory KSeF Disclaimer:** Keep the informational/non-tax-invoice KSeF disclaimer (PL and EN) present in both the live A4 preview and every generated PDF document.
- **Strict Local Storage Surface (Exactly 2 Keys):** Persist client state strictly in `invoicepixel_settings_v1` and `invoicepixel_data_v1`. Do NOT add extra storage keys, analytics, backend calls, or tracking scripts.
- **Independent Locales:** Keep `uiLocale` (`pl | en`) and `docLocale` (`pl | en`) decoupled in `src/i18n.ts`.
- **Footer Legal Links:** Preserve outbound links to `https://tobix.app/`, `https://tobix.app/privacy`, and `https://tobix.app/cookies`.
- **SEO & Social Cards:** Preserve `public/og-image.png` (`1200x630`), `public/favicon.svg`, `canonical`, `og:*`, and `twitter:card="summary_large_image"` in `index.html`.
- **Git Hygiene:** Never force-push to `main`.
