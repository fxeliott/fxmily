// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BALLON,
  CASES,
  DESCRIPTION,
  EN_BUT_X,
  INTERCEPTION,
  LEGENDE,
  LOGO,
  MELEE_X,
  MOTS,
  Schema,
  YARD,
} from './ref-resulting-super-bowl';

const ID = 'ref-resulting-super-bowl';
const C = 'fx-ref-resulting-super-bowl';
/** The sheet without its comments, every run of white space made one space. */
const CSS = readFileSync(
  path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ');

function poser() {
  return render(<Schema id={ID} lignes={[]} texte="" attributs={{}} carte={1} videoId={null} />)
    .container;
}
function mouvement(permis: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: !permis && q.includes('reduce'),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  if (permis)
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => mouvement(false));

describe('reference : le resulting, Super Bowl XLIX', () => {
  it('quatre cases, une seule allumee : bonne decision, mauvais resultat', () => {
    const c = poser();
    const cases = [...c.querySelectorAll(`.${C}-cases li`)];
    expect(cases.length).toBe(4);
    expect(
      cases.filter((li) => li.getAttribute('aria-current') === 'true').map((li) => li.textContent),
    ).toEqual(['Bonne décision,mauvais résultat']);
    expect(CASES.filter((k) => k.allumee).length).toBe(1);
  });

  it('la ligne de mêlée est a un yard de l en-but ; le ballon finit dans les mains du defenseur, dans l en-but', () => {
    expect(EN_BUT_X - MELEE_X).toBe(YARD);
    const c = poser();
    expect(Number(c.querySelector(`.${C}-melee`)!.getAttribute('x1'))).toBe(MELEE_X);
    expect(Number(c.querySelector(`.${C}-but`)!.getAttribute('x1'))).toBe(EN_BUT_X);
    const ballon = c.querySelector(`.${C}-ballon`)!;
    const defenseur = c.querySelector(`.${C}-defenseur circle`)!;
    expect([ballon.getAttribute('cx'), ballon.getAttribute('cy')]).toEqual([
      defenseur.getAttribute('cx'),
      defenseur.getAttribute('cy'),
    ]);
    expect(INTERCEPTION.x).toBeGreaterThan(EN_BUT_X);
    expect(
      c
        .querySelector(`.${C}-passe`)!
        .getAttribute('d')!
        .endsWith(`${INTERCEPTION.x} ${INTERCEPTION.y}`),
    ).toBe(true);
  });

  it('les mots du dessin : le logo du match, puis 1 yard et en-but ; aucune equipe ni ligue nommee, aucune image', () => {
    const c = poser();
    expect([...c.querySelectorAll('svg text')].map((t) => t.textContent)).toEqual([
      'SUPER BOWL',
      'XLIX',
      '1 yard',
      'en-but',
    ]);
    expect(c.querySelector('svg')!.textContent).not.toMatch(/Seahawks|Patriots|NFL/);
    expect(c.querySelectorAll('image, img, [fill], [stroke], [style]').length).toBe(0);
  });

  it('le logo du Super Bowl XLIX en tete, une fois : chaque piece dans sa boite, la boite dans le dessin, loin de 1 yard', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    const n = (e: Element, a: string) => Number(e.getAttribute(a));
    const logos = [...svg.querySelectorAll(`.${C}-logo`)];
    expect(logos.length).toBe(1);
    const logo = logos[0]!;
    expect(svg.firstElementChild).toBe(logo);
    expect(logo.getAttribute('transform')).toBe(`translate(${LOGO.x} ${LOGO.y})`);
    // Its pieces live in the mark only: none is painted on the field.
    expect([...svg.querySelectorAll(`.${C}-trophee`)].map((e) => e.tagName.toLowerCase())).toEqual([
      'ellipse',
      'path',
      'rect',
    ]);
    expect(svg.querySelectorAll(`.${C}-lacet`).length).toBe(1);
    for (const e of svg.querySelectorAll(`.${C}-trophee, .${C}-lacet`))
      expect(e.closest(`.${C}-logo`)).toBe(logo);

    const xs: number[] = [];
    const ys: number[] = [];
    // The ball, turned around its own centre: the box of the turned ellipse ; its laces turn with it, inside it.
    const ballon = logo.querySelector('ellipse')!;
    expect(ballon.parentElement!.getAttribute('transform')).toBe(
      `rotate(${BALLON.angle} ${BALLON.cx} ${BALLON.cy})`,
    );
    expect(['cx', 'cy', 'rx', 'ry'].map((a) => n(ballon, a))).toEqual([
      BALLON.cx,
      BALLON.cy,
      BALLON.rx,
      BALLON.ry,
    ]);
    const a = (BALLON.angle * Math.PI) / 180;
    const demiL = Math.hypot(BALLON.rx * Math.cos(a), BALLON.ry * Math.sin(a));
    const demiH = Math.hypot(BALLON.rx * Math.sin(a), BALLON.ry * Math.cos(a));
    xs.push(BALLON.cx - demiL, BALLON.cx + demiL);
    ys.push(BALLON.cy - demiH, BALLON.cy + demiH);
    const lacet = logo.querySelector(`.${C}-lacet`)!;
    expect(lacet.parentElement).toBe(ballon.parentElement);
    for (const [x, y] of [
      [n(lacet, 'x1'), n(lacet, 'y1')],
      [n(lacet, 'x2'), n(lacet, 'y2')],
    ] as const)
      expect(((x - BALLON.cx) / BALLON.rx) ** 2 + ((y - BALLON.cy) / BALLON.ry) ** 2).toBeLessThan(
        1,
      );
    // The stand: every point of its path ; the foot: its rectangle.
    const jetons = logo
      .querySelector('path')!
      .getAttribute('d')!
      .match(/[MLHVZ]|-?\d*\.?\d+/g)!;
    const pied: [number, number][] = [];
    let ordre = '';
    for (let k = 0; k < jetons.length; k++) {
      const j = jetons[k]!;
      if (/[MLHVZ]/.test(j)) ordre = j;
      else if (ordre === 'H') pied.push([Number(j), pied.at(-1)![1]]);
      else if (ordre === 'V') pied.push([pied.at(-1)![0], Number(j)]);
      else pied.push([Number(j), Number(jetons[++k])]);
    }
    for (const [x, y] of pied) {
      xs.push(x);
      ys.push(y);
    }
    const socle = logo.querySelector('rect')!;
    xs.push(n(socle, 'x'), n(socle, 'x') + n(socle, 'width'));
    ys.push(n(socle, 'y'), n(socle, 'y') + n(socle, 'height'));
    // The words: one given width each (textLength) ; their top, the baseline less three quarters of the size the
    // sheet gives them. XLIX is the larger, as in the logo.
    const tailles = {
      // SUPER BOWL takes the size of the drawing's words, read in the sheet (17: 14 px at 320 px).
      marque: Number(
        /\.fx-ref-resulting-super-bowl-dessin \) text \{[^}]*?font: 600 (\d+)px\//.exec(CSS)?.[1],
      ),
      chiffres: Number(
        /fx-ref-resulting-super-bowl-chiffres \{ font-size: (\d+)px;/.exec(CSS)?.[1],
      ),
    };
    expect(tailles.chiffres).toBeGreaterThanOrEqual(2 * tailles.marque);
    const [marque, chiffres] = [...logo.querySelectorAll('text')];
    expect([marque!.textContent, chiffres!.textContent]).toEqual(['SUPER BOWL', 'XLIX']);
    for (const [t, taille] of [
      [marque!, tailles.marque],
      [chiffres!, tailles.chiffres],
    ] as const) {
      expect(n(t, 'textLength')).toBe(MOTS.largeur);
      xs.push(n(t, 'x'), n(t, 'x') + n(t, 'textLength'));
      ys.push(n(t, 'y') - taille * 0.75, n(t, 'y'));
    }
    expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...xs)).toBeLessThanOrEqual(LOGO.largeur);
    expect(Math.max(...ys)).toBeLessThanOrEqual(LOGO.hauteur);

    // The box in the drawing: within its width, below its top, its foot on the left edge of the field ; its bottom
    // above the field and 8 units above the top of "1 yard" (its baseline less its size), so the measure is not a 3rd
    // line.
    const [, minY, largeur] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    expect(LOGO.x).toBeGreaterThanOrEqual(0);
    expect(LOGO.x + LOGO.largeur).toBeLessThanOrEqual(largeur!);
    expect(minY!).toBeLessThanOrEqual(LOGO.y);
    const terrain = svg.querySelector(`.${C}-terrain`)!;
    expect(LOGO.x + n(socle, 'x')).toBeCloseTo(n(terrain, 'x'), 6);
    const unYard = [...svg.querySelectorAll('text')].find((t) => t.textContent === '1 yard')!;
    expect(LOGO.y + LOGO.hauteur).toBeLessThanOrEqual(n(unYard, 'y') - tailles.marque - 8);
    expect(LOGO.y + LOGO.hauteur).toBeLessThanOrEqual(n(terrain, 'y'));
    // The pieces do not overlap: the words start right of the trophy, SUPER BOWL sits above the top of XLIX.
    const trophee = { droite: Math.max(BALLON.cx + demiL, n(socle, 'x') + n(socle, 'width')) };
    expect(MOTS.x).toBeGreaterThanOrEqual(trophee.droite + 4);
    expect(n(marque!, 'y') + 3).toBeLessThanOrEqual(n(chiffres!, 'y') - tailles.chiffres * 0.75);
    // The shape of the trophy: a ball longer than wide, a stand wider at its foot than at its neck.
    expect(BALLON.rx / BALLON.ry).toBeGreaterThanOrEqual(1.4);
    const largeurA = (y: number) => {
      const r = pied.filter(([, py]) => py === y).map(([x]) => x);
      return Math.max(...r) - Math.min(...r);
    };
    const rangs = [...new Set(pied.map(([, y]) => y))].sort((p, q) => p - q);
    expect(rangs.length).toBeGreaterThanOrEqual(3);
    expect(largeurA(rangs.at(-1)!)).toBeGreaterThan(largeurA(rangs.at(-2)!));
    expect(DESCRIPTION.startsWith('Le logo du Super Bowl XLIX redessiné')).toBe(true);
  });

  it('la feuille peint le logo d une seule encre, plus fort que la regle commune des traits, et du texte du systeme en couleurs forcees', () => {
    expect(CSS).toContain(
      '[data-formation] .fx-ref-resulting-super-bowl-dessin .fx-ref-resulting-super-bowl-trophee { fill: var(--fx-t2); stroke: none; }',
    );
    expect(CSS).toContain(
      '[data-formation] .fx-ref-resulting-super-bowl-dessin .fx-ref-resulting-super-bowl-lacet { stroke: var(--fx-matiere); }',
    );
    expect(CSS).toContain(
      '@media (forced-colors: active) { [data-formation] .fx-ref-resulting-super-bowl-dessin :is(.fx-ref-resulting-super-bowl-trophee, .fx-ref-resulting-super-bowl-logo text) { fill: CanvasText; } [data-formation] .fx-ref-resulting-super-bowl-dessin .fx-ref-resulting-super-bowl-lacet { stroke: Canvas; } }',
    );
    // The two words, whole rules: XLIX at 42 and heavier, SUPER BOWL at the size of the drawing's words.
    expect(CSS).toContain(
      '[data-formation] .fx-ref-resulting-super-bowl-dessin .fx-ref-resulting-super-bowl-marque { font-weight: 700; }',
    );
    expect(CSS).toContain(
      '[data-formation] .fx-ref-resulting-super-bowl-dessin .fx-ref-resulting-super-bowl-chiffres { font-size: 42px; font-weight: 800; }',
    );
    // No rule reaches the mark without naming it (a child group, a first child, every g of the drawing).
    expect(CSS).not.toMatch(/fx-ref-resulting-super-bowl-dessin\s*(?:>|:first-child|g\b)/);
    // No other rule names a piece of the mark: nothing repaints it elsewhere.
    expect(
      CSS.match(/fx-ref-resulting-super-bowl-(?:trophee|lacet|marque|chiffres|logo)\b/g)!.length,
    ).toBe(7);
  });

  it('son texte alternatif dit ce qu il montre ; la legende : le match date, la situation, Annie Duke et le resulting', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(DESCRIPTION);
    expect(c.querySelector(`p.${C}-legende`)!.textContent).toBe(LEGENDE);
    for (const f of [
      'Super Bowl XLIX',
      '1er février 2015',
      'un yard',
      '26 secondes',
      'Pete Carroll',
      'interceptée',
      'Annie Duke',
      'Thinking in Bets',
      '2018',
      'resulting',
    ])
      expect(LEGENDE).toContain(f);
  });

  it('mouvement reduit : le dessin est final, sans Rejouer ; permis : Rejouer le joue', () => {
    let c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    expect(c.querySelectorAll('[data-rejouer] button').length).toBe(0);
    cleanup();
    mouvement(true);
    c = poser();
    fireEvent.click(c.querySelector('[data-rejouer] button')!);
    expect(c.querySelector(`.${C}-jeu`)!.getAttribute('data-joue')).toBe('');
  });
});
