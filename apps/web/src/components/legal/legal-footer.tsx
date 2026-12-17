'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';

import { useBottomSlotReservation } from '@/components/ui/use-bottom-slot-reservation';

/**
 * Global footer wired from `app/layout.tsx`. Surfaces the three RGPD legal
 * pages required by SPEC §15 J10 + §16 :
 *
 *  - `/legal/privacy` — Politique de confidentialité (RGPD)
 *  - `/legal/terms`   — CGU
 *  - `/legal/mentions` — Mentions légales
 *
 * V4 refonte : self-hide sur la landing publique `/` UNIQUEMENT — cet accueil
 * est un écran unique (100dvh) qui porte son propre pied de page minimal avec
 * les mêmes liens légaux (splash-hero), donc le footer global y créerait un 2e
 * écran résiduel « allure d'app ». Il reste rendu partout ailleurs (RGPD : les
 * liens légaux restent à un clic de toute autre page). Client minimal pour lire
 * le pathname (même pattern que LogExpressFab), zéro logique au-delà.
 */
export function LegalFooter(): React.ReactElement | null {
  const pathname = usePathname();
  const footerRef = useRef<HTMLElement | null>(null);

  // This footer publishes its height for the SAME reason the fixed islands
  // publish theirs — and closing a defect the first reservation created.
  //
  // Measured on the deployed build at 1440x900, `/login`: shrinking `<main>` by
  // the banner's band freed exactly that band at the bottom of the viewport, and
  // this footer, being the next element in the flow, moved straight into it. The
  // legal links landed at y=819..847 under a banner occupying 810..888 — so the
  // reservation had MOVED the occlusion onto the very links the banner points
  // at, instead of removing it. A viewport-locked box must therefore give back
  // the band AND whatever follows it in the flow.
  useBottomSlotReservation(footerRef, pathname !== '/', 'legal-footer');

  if (pathname === '/') return null;
  const year = new Date().getFullYear();
  return (
    <footer
      ref={footerRef}
      data-slot="legal-footer"
      role="contentinfo"
      className="mt-auto border-t border-[var(--b-subtle)] bg-[var(--bg-1)]/40 backdrop-blur-sm"
    >
      <div
        data-slot="legal-footer-inner"
        className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-5 text-xs text-[var(--t-3)] sm:flex-row sm:items-center sm:justify-between"
      >
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-medium text-[var(--t-2)]">Fxmily</span>
          <span aria-hidden="true">·</span>
          <span>© {year}</span>
          {/* Below 640 px the sentence takes its own line: no dot left alone at the end of a line (S2-15). */}
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span className="basis-full sm:basis-auto">
            Suivi comportemental, pas de conseil de trade.
          </span>
        </p>
        {/*
          Touch target ≥ 24×24 (WCAG 2.5.8 AA — J10 Phase G a11y B3).
          `py-1.5` (12px vertical padding) gives ~24px hit-area on the
          ~12px line-height links. Inline focus-ring for clarity (the
          global `*:focus-visible` ring still applies via cascade — kept
          here explicit for immediate intent).
        */}
        <nav aria-label="Liens légaux" className="flex flex-wrap items-center gap-x-1 gap-y-1">
          <Link
            href="/legal/privacy"
            className="inline-flex min-h-6 items-center rounded px-2 py-1.5 hover:text-[var(--t-1)] focus-visible:text-[var(--t-1)]"
          >
            Confidentialité
          </Link>
          <span aria-hidden="true" className="text-[var(--t-4)]">
            ·
          </span>
          <Link
            href="/legal/terms"
            className="inline-flex min-h-6 items-center rounded px-2 py-1.5 hover:text-[var(--t-1)] focus-visible:text-[var(--t-1)]"
          >
            CGU
          </Link>
          <span aria-hidden="true" className="text-[var(--t-4)]">
            ·
          </span>
          <Link
            href="/legal/mentions"
            className="inline-flex min-h-6 items-center rounded px-2 py-1.5 hover:text-[var(--t-1)] focus-visible:text-[var(--t-1)]"
          >
            Mentions légales
          </Link>
        </nav>
      </div>
    </footer>
  );
}
