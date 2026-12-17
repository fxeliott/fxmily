import { describe, expect, it } from 'vitest';

import { sens, type Bougie } from './b-carte5-bougie';
import { FORCES, TAILLES, type Petit } from './tableau-deux-camps';

const taille = (p: Petit, de: number, a: number) =>
  Math.round((p.bougies[a]!.ferme - p.bougies[de]!.ouvre) * 100) / 100;
const hausses = (b: readonly Bougie[]) => b.filter((x) => sens(x) === 'hausse').length;
/** Where the pushes are: two candles, a pull-back of two, and so on ; longer where a push is built. */
const DROITES = [
  [0, 1],
  [4, 5],
  [8, 9],
] as const;
const CONSTRUITES = [
  [0, 1],
  [4, 6],
  [9, 13],
] as const;
const tailles = (p: Petit, ou: readonly (readonly [number, number])[] = DROITES) =>
  ou.map(([de, a]) => taille(p, de, a));

describe('les petits marches du tableau', () => {
  it('plus grandes, egales, moins grandes : trois poussees comparees dans l ordre', () => {
    const [a1, a2, a3] = tailles(TAILLES[0]!) as [number, number, number];
    expect(a1 < a2 && a2 < a3).toBe(true);
    const [b1, b2, b3] = tailles(TAILLES[1]!) as [number, number, number];
    expect([b2, b3]).toEqual([b1, b1]);
    const [c1, c2, c3] = tailles(TAILLES[2]!) as [number, number, number];
    expect(c1 > c2 && c2 > c3).toBe(true);
  });

  it('chaque poussee fait un nouveau plus bas, meme la plus petite', () => {
    for (const p of TAILLES) {
      const [a, b, c] = DROITES.map(([, i]) => p.bougies[i]!.ferme) as [number, number, number];
      expect([b > a, c > b]).toEqual([true, true]);
    }
  });

  it('une correction n est jamais une bougie seule : deux, qui reprennent la moitie de la poussee', () => {
    const lues: (readonly [Petit, readonly (readonly [number, number])[]])[] = [
      ...TAILLES.map((p) => [p, DROITES] as const),
      [FORCES[0]!, DROITES],
      [FORCES[1]!, CONSTRUITES],
    ];
    for (const [p, ou] of lues)
      for (const k of [0, 1]) {
        const siennes = p.bougies.slice(ou[k]![1] + 1, ou[k + 1]![0]);
        expect(siennes.map(sens)).toEqual(['hausse', 'hausse']);
        const reprise = siennes[0]!.ouvre - siennes[1]!.ferme;
        expect(reprise / tailles(p, ou)[k]!).toBeCloseTo(0.5, 2);
      }
  });

  it('de plus en plus structurees : un recul de plus a chaque poussee, pour la meme taille', () => {
    const p = FORCES[1]!;
    expect(CONSTRUITES.map(([de, a]) => hausses(p.bougies.slice(de, a + 1)))).toEqual([0, 1, 2]);
    expect(tailles(p, CONSTRUITES)).toEqual([42, 42, 42]);
    expect(tailles(FORCES[0]!)).toEqual([42, 42, 42]);
  });

  it('un recul ne se prend pas pour une correction : il est deux fois plus court', () => {
    const p = FORCES[1]!;
    const recul = p.bougies[5]!;
    expect(sens(recul)).toBe('hausse');
    expect((recul.ouvre - recul.ferme) * 2).toBeLessThanOrEqual(21);
  });

  it('chaque petit marche tient dans son champ', () => {
    for (const p of [...TAILLES, ...FORCES])
      for (const b of p.bougies)
        expect([b.haut >= 0, b.bas <= p.champ.hauteur, b.x < p.champ.largeur]).toEqual([
          true,
          true,
          true,
        ]);
  });
});
