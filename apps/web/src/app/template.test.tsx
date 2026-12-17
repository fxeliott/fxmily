import { readFileSync } from 'node:fs';
import path from 'node:path';

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import RouteTransition from './template';

/**
 * The route fade (S12) never hides a page by itself: its framer version wrote
 * `style="opacity:0"` into the server HTML and, in WebKit with reduced motion, the first page loaded stayed invisible (the
 * formation entry measured at 0.3 % ink in the real browser bench). The server HTML carries no opacity at all ; the fade is
 * a CSS animation that the global reduced-motion rule ends at once, with no fill to keep and no delay, and the wrapper never
 * sets an opacity of its own (an `opacity: 0` next to the animation would empty all 71 routes, and no
 * earlier test would have seen it). Every reading below is made on the code without its comments (the
 * words a comment uses to explain a rule are not the code it forbids), and a name is bounded on both sides, so a neighbour
 * such as `route-fade-out` is neither caught nor confused.
 */
const brut = (fichier: string) => readFileSync(path.join(import.meta.dirname, fichier), 'utf8');
const sansBlocs = (texte: string) => texte.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = sansBlocs(brut('globals.css'));
const FORMATION = sansBlocs(brut('(pedagogie)/formation.css'));
// The source also loses its line comments (a CSS sheet has none: a `//` there belongs to a URL).
const SOURCE = sansBlocs(brut('template.tsx')).replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
const NOM = /(?<![\w-])route-fade(?![\w-])/;

/** Every rule of a sheet whose selector names the fade, wherever it sits (a media block, a second rule further on). */
const reglesDuFondu = (feuille: string) =>
  [...feuille.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .filter(([, selecteur]) => NOM.test(selecteur!) && !/^\s*(from|to)\s*$/.test(selecteur!))
    .map(([, selecteur, corps]) => ({ selecteur: selecteur!.trim(), corps: corps!.trim() }));

describe('app/template.tsx, le fondu d entree des pages', () => {
  it('le HTML du serveur n ecrit aucune opacite : la page atteint sa vraie opacite sans aucun script', () => {
    const html = renderToString(
      <RouteTransition>
        <p>Contenu fictif</p>
      </RouteTransition>,
    );
    expect(html).not.toMatch(/opacity|style=/);
    expect(html).toMatch(/class="route-fade flex min-h-full flex-1 flex-col"/);
    expect(html).toContain('Contenu fictif');
  });

  it('un composant serveur : aucun script client, donc le meme arbre au serveur et chez chaque membre', () => {
    expect(SOURCE).not.toMatch(/^\s*['"]use client['"]/);
    expect(SOURCE).not.toMatch(/from\s+['"]framer-motion['"]/);
    expect(SOURCE).not.toMatch(/\b(?:useReducedMotion|useEffect|useState|useLayoutEffect)\b/);
  });

  it('une seule regle porte le fondu, et elle ne porte que lui : 180 ms, sans remplissage, sans delai, sans opacite', () => {
    // A keyframes block is not a rule here (its frames are read below): what remains are the rules that style the wrapper.
    expect(reglesDuFondu(CSS).map((r) => r.selecteur)).toEqual(['.route-fade']);
    expect(reglesDuFondu(CSS)[0]!.corps).toBe('animation: route-fade 180ms var(--e-smooth);');
    expect(CSS.match(/@keyframes route-fade(?![\w-])/g)).toHaveLength(1);
    expect(CSS).toMatch(/--e-smooth: cubic-bezier\(0\.22, 1, 0\.36, 1\);/);
    // The sheet of the formation, loaded on the very entry that stayed empty, never styles the wrapper.
    expect(reglesDuFondu(FORMATION)).toEqual([]);
  });

  it('les images cles : de l opacite 0 a 1, et rien d autre ne bouge', () => {
    const cles = /@keyframes route-fade \{([\s\S]*?)\n\}/.exec(CSS)?.[1] ?? '';
    expect(cles).toMatch(/^\s*from \{\s*opacity: 0;\s*\}\s*to \{\s*opacity: 1;\s*\}\s*$/);
  });

  it('le mouvement reduit global coupe ce fondu', () => {
    expect(CSS).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{\s*animation-duration: 0\.01ms !important;/,
    );
  });
});
