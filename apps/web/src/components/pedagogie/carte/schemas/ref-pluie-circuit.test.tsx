// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BANDES_F1,
  DESCRIPTION,
  GERBES,
  LEGENDE,
  LOGO,
  RAYON_PNEU,
  ROUES,
  Schema,
  SOL,
} from './ref-pluie-circuit';

const ID = 'ref-pluie-circuit';
const C = 'fx-ref-pluie-circuit';
/** The sheet without its comments, every run of white space made one space. */
const CSS = readFileSync(
  path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
)
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ');
/** The corners of a band, in order: M and L give a point, H moves along its row. */
function sommets(d: string) {
  const jetons = d.match(/[MLHCZ]|-?\d*\.?\d+/g)!;
  const points: { ordre: string; x: number; y: number }[] = [];
  let ordre = '';
  for (let k = 0; k < jetons.length; k++) {
    const j = jetons[k]!;
    if (/[MLHCZ]/.test(j)) ordre = j;
    else if (ordre === 'H') points.push({ ordre, x: Number(j), y: points.at(-1)!.y });
    else {
      points.push({ ordre, x: Number(j), y: Number(jetons[++k]) });
      if (ordre === 'C') points.at(-1)!.ordre = 'c';
    }
  }
  return points;
}
function poser() {
  return render(<Schema id={ID} lignes={[]} texte="" attributs={{}} carte={4} videoId={null} />)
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
const mots = (c: Element, sel: string) => [...c.querySelectorAll(sel)].map((t) => t.textContent);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => mouvement(false));

function communs(C: string, DESCRIPTION: string, LEGENDE: string) {
  it('son texte alternatif dit ce qu il montre ; la legende est sous le dessin ; aucune image, aucune couleur ecrite', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(DESCRIPTION);
    expect(c.querySelector(`p.${C}-legende`)!.textContent).toBe(LEGENDE);
    expect(
      c.querySelector('svg')!.querySelectorAll('image, img, [fill], [stroke], [style]').length,
    ).toBe(0);
  });

  it('mouvement reduit : le dessin est final, sans Rejouer ; permis : Rejouer le joue', () => {
    let c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    expect(c.querySelectorAll('[data-rejouer] button').length).toBe(0);
    cleanup();
    mouvement(true);
    c = poser();
    expect(c.querySelector(`.${C}-jeu`)!.hasAttribute('data-joue')).toBe(false);
    fireEvent.click(c.querySelector('[data-rejouer] button')!);
    expect(c.querySelector(`.${C}-jeu`)!.getAttribute('data-joue')).toBe('');
  });
}

describe('reference : le meme circuit, sous la pluie puis sous le soleil', () => {
  it('la meme monoplace sur le meme circuit ; la pluie dans la premiere scene, le soleil dans la seconde', () => {
    const c = poser();
    const [pluie, soleil] = [...c.querySelectorAll(`.${C}-temps`)];
    expect([pluie, soleil].map((s) => s!.getAttribute('data-meteo'))).toEqual(['pluie', 'soleil']);
    expect(pluie!.querySelector(`.${C}-trace`)!.getAttribute('d')).toBe(
      soleil!.querySelector(`.${C}-trace`)!.getAttribute('d'),
    );
    expect(pluie!.querySelector(`.${C}-voiture`)!.innerHTML).toBe(
      soleil!.querySelector(`.${C}-voiture`)!.innerHTML,
    );
    expect(pluie!.querySelectorAll(`.${C}-goutte`).length).toBeGreaterThanOrEqual(10);
    expect(pluie!.querySelectorAll(`.${C}-gerbe`).length).toBeGreaterThan(0);
    expect(pluie!.querySelector(`.${C}-astre`)).toBeNull();
    expect(soleil!.querySelectorAll(`.${C}-goutte, .${C}-gerbe`).length).toBe(0);
    expect(soleil!.querySelector(`.${C}-astre`)).not.toBeNull();
    expect(mots(c, 'svg text')).toEqual(['Sous la pluie', 'Sous le soleil']);
  });

  it('la monoplace se lit de profil : deux roues posees au sol avec flanc et jante, ailerons avant et arriere, casque', () => {
    const v = poser().querySelector(`.${C}-voiture`)!;
    const roues = [...v.querySelectorAll(`.${C}-roue`)];
    expect(roues.length).toBe(2);
    for (const roue of roues) {
      const r = (p: string) => Number(roue.querySelector(`.${C}-${p}`)!.getAttribute('r'));
      expect(r('pneu')).toBe(RAYON_PNEU);
      expect(r('flanc')).toBeLessThan(r('pneu'));
      expect(r('disque')).toBeLessThan(r('flanc'));
      expect(r('moyeu')).toBeLessThan(r('disque'));
      expect(roue.querySelectorAll(`.${C}-jante .${C}-branche`).length).toBe(5);
    }
    for (const { cy } of ROUES) expect(cy + RAYON_PNEU).toBe(SOL);
    expect(ROUES[1].cx - ROUES[0].cx).toBeGreaterThan(8 * RAYON_PNEU);
    for (const p of ['aileron-avant', 'aileron-arriere', 'casque', 'visiere', 'prise'])
      expect(v.querySelectorAll(`.${C}-${p}`).length).toBeGreaterThan(0);
  });

  it('sous la pluie, l eau part de l arriere de chaque roue et file vers l arriere', () => {
    const pluie = poser().querySelector(`[data-meteo='pluie']`)!;
    const gerbes = [...pluie.querySelectorAll(`path.${C}-gerbe`)].map((g) =>
      g.getAttribute('d')!.replace('M', '').replace('Q', '').split(' ').filter(Boolean).map(Number),
    );
    expect(gerbes.length).toBe(GERBES.length);
    const servies = new Set<number>();
    for (const [x0, y0, , , x1] of gerbes) {
      expect(x1!).toBeLessThan(x0!);
      const roue = ROUES.findIndex(
        ({ cx, cy }) => Math.abs(x0! - (cx - RAYON_PNEU)) <= 3 && y0! >= cy && y0! <= SOL,
      );
      expect(roue).toBeGreaterThanOrEqual(0);
      servies.add(roue);
    }
    expect(servies.size).toBe(2);
  });

  it('le logo de la Formule 1, une fois, au-dessus des deux scenes : trois bandes posees sur une ligne de base, aucun mot', () => {
    const c = poser();
    const svg = c.querySelector(`svg.${C}-dessin`)!;
    const logos = [...svg.querySelectorAll(`.${C}-logo`)];
    expect(logos.length).toBe(1);
    const logo = logos[0]!;
    expect(logo.closest(`.${C}-temps`)).toBeNull();
    expect(svg.firstElementChild).toBe(logo);
    expect(logo.getAttribute('transform')).toBe(`translate(${LOGO.x} ${LOGO.y})`);
    // The box in the drawing: within its width, below its top, above the first scene (whose top is at 0).
    const [, minY, largeur] = svg.getAttribute('viewBox')!.split(' ').map(Number);
    expect(LOGO.x).toBeGreaterThanOrEqual(0);
    expect(LOGO.x + LOGO.largeur).toBeLessThanOrEqual(largeur!);
    expect(minY!).toBeLessThanOrEqual(LOGO.y);
    expect(LOGO.y + LOGO.hauteur).toBeLessThanOrEqual(0);
    // Three bands, in the mark only: none on the car, none on the track.
    expect(BANDES_F1).toHaveLength(3);
    const bandes = [...svg.querySelectorAll(`.${C}-bande`)];
    expect(bandes.map((p) => p.getAttribute('d'))).toEqual([...BANDES_F1]);
    for (const b of bandes) expect(b.closest(`.${C}-logo`)).toBe(logo);
    expect(logo.querySelectorAll('text').length).toBe(0);
    for (const d of BANDES_F1) {
      const p = sommets(d);
      // On the baseline, in the box of the mark, and each band rises at one slant of 45 degrees.
      expect(p[0]!.y).toBe(LOGO.hauteur);
      expect(Math.min(...p.map((q) => Math.min(q.x, q.y)))).toBeGreaterThanOrEqual(0);
      expect(Math.max(...p.map((q) => q.x))).toBeLessThanOrEqual(LOGO.largeur);
      expect(Math.max(...p.map((q) => q.y))).toBeLessThanOrEqual(LOGO.hauteur);
      // Its straight sides: each L from the corner before it, and the Z, which draws a straight line back to the
      // start (the official path closes the second side of the 1 that way). A side of no length draws nothing.
      const cotes = [
        ...p.flatMap((q, i) => (i > 0 && q.ordre === 'L' ? [[p[i - 1]!, q] as const] : [])),
        ...(d.trimEnd().endsWith('Z') ? [[p.at(-1)!, p[0]!] as const] : []),
      ].filter(([a, b]) => a.x !== b.x || a.y !== b.y);
      const pentes = cotes.map(([a, b]) => Math.round(((b.x - a.x) / (b.y - a.y)) * 1000) / 1000);
      // A band, not a box: at least two slanted sides, and none upright nor flat among them.
      expect(pentes.length).toBeGreaterThanOrEqual(2);
      // The official mark (2018), scaled by 0.2 and rounded to the hundredth: slopes 1 to 1.032, never an exact 45.
      for (const pente of pentes) expect(Math.abs(pente + 1)).toBeLessThan(0.05);
    }
    // The 1: a parallelogram of four corners (bottom right, bottom left, top left, top right), the full height of the
    // mark, its foot and its head flat and as wide as each other.
    const un = sommets(BANDES_F1[2]);
    expect(un).toHaveLength(4);
    expect(un.map((q) => q.y)).toEqual([LOGO.hauteur, LOGO.hauteur, 0, 0]);
    expect(Math.abs(un[0]!.x - un[1]!.x - (un[3]!.x - un[2]!.x))).toBeLessThan(0.05);
    // The F: two stacked strokes, the upper one at the top of the mark and longer, the lower one below it.
    const [haut, bas] = [BANDES_F1[0], BANDES_F1[1]].map((d) =>
      sommets(d).filter((q) => q.ordre !== 'c'),
    );
    expect(Math.min(...haut!.map((q) => q.y))).toBe(0);
    expect(Math.min(...bas!.map((q) => q.y))).toBeGreaterThan(0);
    const bout = (s: typeof haut) => s!.reduce((a, b) => (b.x > a.x ? b : a));
    expect(bout(haut).x).toBeGreaterThan(bout(bas).x);
    // One even notch between the end of each stroke of the F and the left side of the 1, along the row of that end.
    const bordDu1 = (y: number) =>
      un[1]!.x + ((un[1]!.y - y) * (un[2]!.x - un[1]!.x)) / (un[1]!.y - un[2]!.y);
    const encoche = (s: typeof haut) => bordDu1(bout(s).y) - bout(s).x;
    // Present (the F never runs into the 1, which one ink would weld) and even.
    expect(encoche(haut)).toBeGreaterThanOrEqual(1);
    expect(encoche(bas)).toBeGreaterThanOrEqual(1);
    expect(Math.abs(encoche(haut) - encoche(bas))).toBeLessThanOrEqual(0.1);
    expect(DESCRIPTION.startsWith('Sous le logo de la Formule 1')).toBe(true);
  });

  it('la feuille peint le logo d une seule encre, plus fort que la regle commune des traits, et du texte du systeme en couleurs forcees', () => {
    expect(CSS).toContain(
      '[data-formation] .fx-ref-pluie-circuit-dessin .fx-ref-pluie-circuit-bande { fill: var(--fx-t2); stroke: none; }',
    );
    expect(CSS).toContain(
      '@media (forced-colors: active) { [data-formation] .fx-ref-pluie-circuit-dessin .fx-ref-pluie-circuit-bande { fill: CanvasText; } }',
    );
    // No rule reaches the mark without naming it (a child group, a first child, every g of the drawing).
    expect(CSS).not.toMatch(/fx-ref-pluie-circuit-dessin\s*(?:>|:first-child|g\b)/);
    // No other rule names a piece of the mark: nothing repaints it elsewhere.
    expect(CSS.match(/fx-ref-pluie-circuit-(?:bande|logo)\b/g)!.length).toBe(2);
  });

  it('la legende nomme Senna pour sa reputation sous la pluie, sans exploit chiffre', () => {
    for (const f of ['Ayrton Senna', 'réputé', 'pluie', 'soleil', 'même circuit'])
      expect(LEGENDE).toContain(f);
    expect(LEGENDE).not.toMatch(/[0-9]/);
  });

  communs(C, DESCRIPTION, LEGENDE);
});
