import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * The formation's block in the shell, read on the files.
 * - the shared client code (shell, bar, quick-log button) carries no formation route nor
 *   label: both come from the server, only when the access rule permits it.
 * - in Windows high contrast the block says "you are here" by a border, and its focus outline
 *   passes outside it.
 * Product decision: a classic, bare bottom bar. The
 * formation's tab is no longer a blue round risen above the bar: it is one of five entries of one make. The two
 * tests that pinned the round (its focus over its ring in high contrast ; its label 4 px under its ring, in a 56 px
 * cell) left with it. What replaces them: the rendered bar (components/nav/app-shell-formation.test.tsx) and its
 * sheet (components/nav/barre-du-bas.test.ts), which also refuses any `formation-tab` selector in globals.css.
 */
const SRC = path.resolve(import.meta.dirname, '../..');
const lire = (f: string) => readFileSync(path.join(SRC, f), 'utf8');
const sansCommentairesCss = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '');
const sansCommentairesTs = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const GLOBALS = sansCommentairesCss(lire('app/globals.css'));
/** The section of the shell that dresses the formation's block: from its first rule to the end of the sheet. */
const DEBUT_DE_SECTION = GLOBALS.indexOf("[data-slot='formation-bloc'] {");
const SECTION = DEBUT_DE_SECTION < 0 ? '' : GLOBALS.slice(DEBUT_DE_SECTION);

type Regle = { readonly sel: string; readonly corps: string };
const regles = (css: string): Regle[] =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, corps]) => ({
    sel: sel!.trim().replace(/\s+/g, ' '),
    corps: corps!,
  }));
const corpsDe = (css: string, sel: string) => regles(css).find((r) => r.sel === sel)?.corps ?? '';
const CONTRASTE_ELEVE =
  /@media \(forced-colors: active\) \{([\s\S]*?)\n\}/.exec(SECTION)?.[1] ?? '';

describe('le code commun du client ne porte rien de la formation (MINEUR 6)', () => {
  it('aucune chaine /formation ni Formation dans la coque, la barre et le bouton +', () => {
    const porteurs = [
      'components/nav/app-shell.tsx',
      'components/nav/nav-items.ts',
      'components/track/log-express-fab.tsx',
    ].filter((f) => {
      const code = sansCommentairesTs(lire(f));
      return (
        /['"\x60]\/formation\b/.test(code) ||
        /['"\x60]Formation['"\x60]/.test(code) ||
        />\s*Formation\s*</.test(code)
      );
    });
    expect(SECTION).not.toBe('');
    expect(porteurs).toEqual([]);
  });
});

describe('contraste eleve de Windows (MINEUR 1)', () => {
  it('au bloc, tu es ici sans anneau (visuel p8 §5) : une bordure Highlight en contraste eleve, le focus a l exterieur du bloc', () => {
    expect(corpsDe(SECTION, "[data-slot='formation-bloc'][aria-current='page']::after") ?? '').toBe(
      '',
    );
    const ici = regles(CONTRASTE_ELEVE).find(
      (r) => r.sel === "[data-slot='formation-bloc'][aria-current='page']",
    );
    expect(ici?.corps ?? '').toMatch(/border:\s*\d+px solid Highlight/);
    const focus = corpsDe(SECTION, "[data-slot='formation-bloc']:focus-visible");
    expect(Number(/outline-offset:\s*(\d+)px/.exec(focus)?.[1])).toBeGreaterThan(0);
  });
});

describe('le pied de page legal, sous 640 px', () => {
  it('aucun point median orphelin : le point qui precede la phrase passee a la ligne est cache a cette taille', () => {
    const pied = sansCommentairesTs(lire('components/legal/legal-footer.tsx'));
    const point =
      /<span aria-hidden="true"([^>]*)>\s*·\s*<\/span>\s*<span className="basis-full /.exec(pied);
    expect(point).not.toBeNull();
    expect(point![1]).toMatch(/className="hidden sm:inline"/);
  });
});
