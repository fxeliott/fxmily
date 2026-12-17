import { describe, expect, it } from 'vitest';

import { contraste, couleur, declarations, lireGlobals, pose, reglesDe } from '@/test/feuille';

/**
 * A16 (product decision: the classic bar, bare): the bottom bar of the whole app is
 * the classic iPhone tab bar. Anchored, lightly translucent, five entries of one size, the current one simply in blue,
 * no signal on any entry. Read on the sheet: the matter, the cell, the current state, the colours. That the five cells
 * come out alike is proved on the rendered shell (app-shell-formation.test.tsx) ; that the bar looks right is judged in
 * the real browser, in both engines.
 */
// The reading of the sheet (its rules, a body's declarations, a colour against a ground) is shared with the Menu's
// test: src/test/feuille.ts, one copy.
const CSS = lireGlobals();
const REGLES = reglesDe(CSS);
const BARRE = "[data-slot='app-bottom-nav']";
const CELLULE = `${BARRE} > :is(a, button)`;
const ICI = `${BARRE} > :is(a[aria-current='page'], button[data-ici])`;
/** The at-rule of a browser with no backdrop-filter at all, prefixed or not. */
const SANS_FLOU =
  '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))';

const corps = (prelude: string, contexte = '') =>
  REGLES.find((r) => r.prelude === prelude && r.contexte === contexte)?.corps ?? '';
/** The rules that dress the bar itself: not the page's clearances, which only test that it is there (`:has`). */
const DE_LA_BARRE = REGLES.filter((r) => r.prelude.includes(BARRE) && !r.prelude.includes(':has('));

describe('la barre du bas, classique (A16)', () => {
  it('ancree au bas de l ecran, cinq colonnes egales, la zone sure du telephone sous les entrees ; absente au grand ecran', () => {
    const b = declarations(corps(BARRE));
    expect(b.position).toBe('fixed');
    expect(b.inset).toBe('auto 0 0');
    expect(b.display).toBe('grid');
    expect(b['grid-template-columns']).toBe('repeat(5, minmax(0, 1fr))');
    expect(b.padding).toBe('0 4px env(safe-area-inset-bottom)');
    // 64rem, the width at which the column appears (Tailwind's `lg`), never 1024px: with a larger browser font the two
    // must still swap together (in px, no navigation at all between 1024 px and 64rem).
    expect(declarations(corps(BARRE, '@media (min-width: 64rem)')).display).toBe('none');
    expect(
      REGLES.filter(
        (r) => r.prelude === BARRE && /@media \((?:min|max)-width: \d+px\)/.test(r.contexte),
      ),
    ).toEqual([]);
  });

  it('sa matiere : un verre opaque a 80 % au moins sans le flou (W1 §6), flou et sature, un filet d un pixel d ecran, aucune ombre', () => {
    const b = declarations(corps(BARRE));
    const clair = declarations(corps(`.light ${BARRE}`));
    for (const jetons of [b, clair]) {
      const verre = couleur(jetons['--nav-verre'] ?? '');
      expect(verre.a).toBeGreaterThanOrEqual(0.8);
      expect(verre.a).toBeLessThan(1);
      expect(couleur(jetons['--nav-filet'] ?? '').a).toBeLessThan(0.3);
      // The same matter, plain: the colour of the glass without its transparency, for where transparency is reduced.
      expect(couleur(jetons['--nav-plein'] ?? '')).toEqual({ ...verre, a: 1 });
    }
    expect(b.background).toBe('var(--nav-verre)');
    expect(b['backdrop-filter']).toBe('saturate(180%) blur(20px)');
    // Safari under 18 reads the prefixed twin only (WebKit, Safari 18.0, 2024-09-16).
    expect(b['-webkit-backdrop-filter']).toBe(b['backdrop-filter']);
    // Half a CSS pixel: one device pixel on every screen, the hairline of the system bars.
    expect(b['border-top']).toBe('0.5px solid var(--nav-filet)');
    expect(
      DE_LA_BARRE.filter((r) => /(?:^|[;\s])box-shadow\s*:(?!\s*none\s*(?:;|$))/.test(r.corps)).map(
        (r) => r.prelude,
      ),
    ).toEqual([]);
    // One shape fills, and one only: an icon made of a single closed path, when its entry is the current one.
    expect(
      DE_LA_BARRE.filter((r) => /(?:^|[;\s])fill(?:-opacity)?\s*:/.test(r.corps)).map((r) => [
        r.prelude,
        r.corps,
      ]),
    ).toEqual([
      [`${BARRE} > a[aria-current='page'] > svg > path:only-child`, 'fill: currentColor;'],
    ]);
  });

  it('une cellule de 56 px, la hauteur que les degagements de la page supposent', () => {
    const c = declarations(corps(CELLULE));
    expect(c.height).toBe('3.5rem');
    expect(c.display).toBe('flex');
    expect(c['flex-direction']).toBe('column');
    expect(c['align-items']).toBe('center');
    expect(c['justify-content']).toBe('center');
    // The room kept under the document and the landing of a scroll name the same height: they move together.
    const degagements = REGLES.filter(
      (r) =>
        r.contexte === '@media (max-width: 1023px)' &&
        r.prelude.includes(`:has(${BARRE})`) &&
        /(?:^|[;\s])(padding-bottom|scroll-padding-bottom)\s*:/.test(r.corps),
    );
    expect(degagements.map((r) => r.prelude)).toEqual([`body:has(${BARRE})`, `html:has(${BARRE})`]);
    for (const r of degagements)
      expect(r.corps).toContain('calc(3.5rem + env(safe-area-inset-bottom))');
  });

  it('une icone de 24 px au trait de 1,75 ; un libelle de 11 px au moins, sur une ligne', () => {
    const icone = declarations(corps(`${CELLULE} > svg`));
    expect([icone.width, icone.height, icone['stroke-width']]).toEqual(['24px', '24px', '1.75']);
    const c = declarations(corps(CELLULE));
    // 11 pt is the floor of the system's text sizes (Apple HIG, Accessibility, 2025-06-09).
    expect(Number(/^(\d+(?:\.\d+)?)px$/.exec(c['font-size'] ?? '')?.[1])).toBeGreaterThanOrEqual(
      11,
    );
    expect(c['font-weight']).toBe('500');
    expect(c['white-space']).toBe('nowrap');
  });

  it('tu es ici : son bleu, un trait et un libelle plus gras, et rien d autre (ni rond, ni trait d accent, ni fond)', () => {
    expect(declarations(corps(ICI))).toEqual({ color: 'var(--nav-actif)', 'font-weight': '600' });
    expect(declarations(corps(`${ICI} > svg`))).toEqual({ 'stroke-width': '2' });
    // Only the bar draws a ground (its glass, and the plain ground when transparency is reduced) ; nothing moves.
    expect(
      DE_LA_BARRE.filter((r) => /(?:^|[;\s])background(?:-color|-image)?\s*:/.test(r.corps)).map(
        (r) => `${r.contexte} ${r.prelude}`.trim(),
      ),
    ).toEqual([
      BARRE,
      `@media (prefers-reduced-transparency: reduce) ${BARRE}`,
      `${SANS_FLOU} ${BARRE}`,
    ]);
    expect(
      DE_LA_BARRE.filter((r) =>
        /(?:^|[;\s])(transform|animation|transition)(?:-[a-z]+)?\s*:/.test(r.corps),
      ).map((r) => r.prelude),
    ).toEqual([]);
    expect(
      DE_LA_BARRE.filter((r) => /::(before|after)/.test(r.prelude)).map((r) => r.prelude),
    ).toEqual([]);
  });

  it('plus rien de propre a l onglet de la formation : aucun selecteur formation-tab dans la feuille', () => {
    expect(CSS).toContain(BARRE);
    expect(CSS).not.toMatch(/formation-tab/);
  });

  it('les libelles tiennent 4,5:1 sur le verre, au repos comme courant, en clair et en sombre (WCAG 1.4.3)', () => {
    // The plainest grounds of each theme under the glass: its canvas and its lightest or darkest card.
    const themes = [
      { nom: 'sombre', jetons: declarations(corps(BARRE)), sols: ['#000000', '#1c1c1e'] },
      {
        nom: 'clair',
        jetons: declarations(corps(`.light ${BARRE}`)),
        sols: ['#ffffff', '#f1f3f7'],
      },
    ];
    const faibles: string[] = [];
    for (const { nom, jetons, sols } of themes)
      for (const sol of sols) {
        const fond = pose(couleur(jetons['--nav-verre'] ?? ''), couleur(sol));
        for (const role of ['--nav-repos', '--nav-actif']) {
          const c = contraste(couleur(jetons[role] ?? ''), fond);
          if (c < 4.5) faibles.push(`${nom} ${role} sur ${sol} : ${c.toFixed(2)}`);
        }
      }
    expect(faibles).toEqual([]);
    // Witness: the system's lighter grey would fail on the light glass.
    expect(
      contraste(couleur('#8e8e93'), pose(couleur('rgba(249, 249, 251, 0.82)'), couleur('#ffffff'))),
    ).toBeLessThan(4.5);
  });

  it('l appui se voit tout de suite, sans mouvement ; le survol seulement ou un pointeur survole', () => {
    expect(declarations(corps(`${CELLULE}:active`))).toEqual({ color: 'var(--nav-actif)' });
    const survols = DE_LA_BARRE.filter((r) => r.prelude.includes(':hover'));
    expect(survols.length).toBeGreaterThan(0);
    expect(
      survols.filter((r) => !r.contexte.includes('@media (hover: hover)')).map((r) => r.prelude),
    ).toEqual([]);
    const c = declarations(corps(CELLULE));
    expect(c['touch-action']).toBe('manipulation');
  });

  it('au clavier, un contour visible, dans la cellule', () => {
    const f = declarations(corps(`${CELLULE}:focus-visible`));
    expect(f.outline).toBe('2px solid var(--nav-actif)');
    expect(f['outline-offset']).toBe('-3px');
    // The app's base ring is a halo of 4 px on every link and button: here it would spill over the neighbours.
    expect(f['box-shadow']).toBe('none');
  });

  it('contraste eleve de Windows : le focus, plus epais et en CanvasText, vient apres « tu es ici » et gagne sur lui', () => {
    const focus = REGLES.findIndex(
      (r) =>
        r.contexte === '@media (forced-colors: active)' && r.prelude === `${CELLULE}:focus-visible`,
    );
    const ici = REGLES.findIndex(
      (r) =>
        r.contexte === '@media (forced-colors: active)' &&
        r.prelude.includes(`${BARRE} a[aria-current='page']`),
    );
    expect(ici).toBeGreaterThan(-1);
    expect(focus).toBeGreaterThan(ici);
    expect(declarations(REGLES[focus]!.corps)).toEqual({
      outline: '3px solid CanvasText',
      'outline-offset': '-3px',
    });
  });

  it('contraste eleve de Windows : tu es ici par un contour systeme, pour le lien courant comme pour le bouton Menu', () => {
    const ici = REGLES.find(
      (r) =>
        r.contexte === '@media (forced-colors: active)' &&
        r.prelude.includes(`${BARRE} a[aria-current='page']`),
    );
    expect(ici?.prelude ?? '').toContain(`${BARRE} button[data-ici]`);
    expect(ici?.corps ?? '').toMatch(/outline: 2px solid Highlight;/);
  });

  it('transparence reduite : un fond plein, sans flou', () => {
    const r = declarations(corps(BARRE, '@media (prefers-reduced-transparency: reduce)'));
    // Never another grey of the app: seen in the workshop, its « elevated » ground drew a band darker
    // than the page (Windows, transparency effects off).
    expect(r.background).toBe('var(--nav-plein)');
    expect(r['backdrop-filter']).toBe('none');
    expect(r['-webkit-backdrop-filter']).toBe('none');
  });

  it('un navigateur qui ne sait pas flouter : le meme fond plein, jamais un verre a travers lequel la page se lit nette', () => {
    expect(declarations(corps(BARRE, SANS_FLOU))).toEqual({ background: 'var(--nav-plein)' });
  });
});
