// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DESCRIPTION, LEGENDE, PERIODE, Schema } from './ref-reminiscences';

const ID = 'ref-reminiscences';
const C = 'fx-ref-reminiscences';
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
const lire = (e: Element) =>
  e
    .getAttribute('points')!
    .split(' ')
    .map((p) => p.split(',').map(Number));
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
    // A fill that names a gradient of the drawing is no colour ; its stops say how opaque, never which colour.
    expect(
      c
        .querySelector('svg')!
        .querySelectorAll(
          'image, img, [fill]:not([fill^="url(#"]), [stroke], [style], [stop-color], [stop-opacity=""]',
        ).length,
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

describe('reference : Reminiscences of a Stock Operator et son ruban', () => {
  it('le titre est pose dans la lumiere : titre, auteur, annee, aucune image, aucun cadre', () => {
    const c = poser();
    expect(mots(c, `svg.${C}-dessin > text`)).toEqual([
      'Reminiscences',
      'of a Stock Operator',
      'Edwin Lefèvre, 1923',
    ]);
    expect(c.querySelectorAll(`svg.${C}-dessin rect:not(mask rect)`).length).toBe(0);
  });

  it('le ruban repasse le meme retournement : trois fois la meme forme, a une periode d ecart, sur la ligne des cotations', () => {
    const c = poser();
    const groupes = [...c.querySelectorAll(`.${C}-motif`)];
    const motifs = groupes.map((g) => lire(g.querySelector('polyline')!));
    // The glow under each reversal is the same line, never another shape.
    for (const [i, g] of groupes.entries())
      for (const l of g.querySelectorAll('polyline')) expect(lire(l)).toEqual(motifs[i]);
    const cours = lire(c.querySelector(`.${C}-cours`)!);
    expect(motifs.length).toBe(3);
    const forme = (m: number[][]) => m.map(([x, y]) => [x! - m[0]![0]!, y]);
    for (const m of motifs) {
      expect(forme(m)).toEqual(forme(motifs[0]!));
      for (const p of m) expect(cours).toContainEqual(p);
      for (const [x] of m) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(300);
      }
    }
    expect(motifs[1]![0]![0]! - motifs[0]![0]![0]!).toBe(PERIODE);
    expect(motifs[2]![0]![0]! - motifs[1]![0]![0]!).toBe(PERIODE);
    expect(cours[0]![0]).toBeLessThanOrEqual(-PERIODE);
    expect(cours.at(-1)![0]).toBeGreaterThanOrEqual(300);
  });

  it('la legende fait parler le narrateur, inspire de Livermore, jamais Livermore lui-meme', () => {
    for (const f of [
      'Reminiscences of a Stock Operator',
      'Edwin Lefèvre',
      '1923',
      'narrateur, inspiré de Jesse Livermore',
    ])
      expect(LEGENDE).toContain(f);
    expect(LEGENDE).not.toMatch(/Livermore (a )?dit|selon Livermore|Livermore :/);
  });

  communs(C, DESCRIPTION, LEGENDE);
});
