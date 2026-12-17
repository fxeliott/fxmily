import { describe, expect, it } from 'vitest';

import type { Bougie } from './b-carte5-bougie';
import { AVANT, DEMI, MARCHES, MARGE, PAS, TRAITS, W, X0, prix } from './trois-double-bottoms';

const corps = (b: Bougie) => Math.abs(b.ferme - b.ouvre);
const enBas = (b: Bougie) => b.bas - Math.max(b.ouvre, b.ferme);
const enHaut = (b: Bougie) => Math.min(b.ouvre, b.ferme) - b.haut;
const prixDe = (b: Bougie) => 100 - b.ferme;

describe('trois W', () => {
  it('les trois ont autant de bougies, aux memes places, dans leur champ', () => {
    expect(MARCHES.map((m) => m.length)).toEqual([23, 23, 23]);
    for (const m of MARCHES) {
      expect(m[0]!.x).toBe(X0);
      expect(m[22]!.x + PAS / 2).toBeLessThan(100 - MARGE + 0.01);
      for (const b of m) {
        expect(b.haut).toBeGreaterThanOrEqual(0);
        expect(b.bas).toBeLessThanOrEqual(100);
      }
    }
  });

  it('c est le meme W : deux creux au meme prix, un sommet entre les deux, aux memes bougies', () => {
    const noeud = (rang: number) => MARCHES.map((m) => prixDe(m[rang]!));
    for (const [a, b] of [
      [9, 17],
      [13, 13],
    ] as const) {
      const v = [...noeud(a), ...noeud(b)];
      expect(Math.max(...v) - Math.min(...v)).toBeLessThan(6);
    }
    noeud(13).forEach((s, k) => expect(s - noeud(9)[k]!).toBeGreaterThan(30));
    expect(W.startsWith('M')).toBe(true);
  });

  it('les trois remplissent leur champ : un corps prend 72 % de son pas, aucun vide en haut ni en bas', () => {
    expect((DEMI * 2) / PAS).toBeCloseTo(0.72, 6);
    const tout = MARCHES.flat();
    expect(Math.min(...tout.map((b) => b.haut))).toBeLessThan(5);
    expect(Math.max(...tout.map((b) => b.bas))).toBeGreaterThan(95);
    for (const m of MARCHES)
      expect(Math.max(...m.map((b) => b.bas)) - Math.min(...m.map((b) => b.haut))).toBeGreaterThan(
        70,
      );
  });

  it('chaque bougie est dans un trait de son sens, son corps entier, sous sa lumiere', () => {
    TRAITS.forEach((t, k) => {
      for (const sorte of ['hausse', 'baisse'] as const) {
        const siennes = MARCHES[k]!.filter(
          (b) => (b.ferme < b.ouvre ? 'hausse' : 'baisse') === sorte,
        );
        const corps = t[sorte].filter((x) => x.part === 'corps');
        expect(corps.map((x) => x.d.split('Z').length - 1)).toEqual([siennes.length]);
        // y goes down to the lower of its open and its close, never further
        const bas = [...corps[0]!.d.matchAll(/Q[\d.]+ ([\d.]+) /g)].map((x) => Number(x[1]));
        expect(Math.max(...bas)).toBeCloseTo(
          Math.max(...siennes.map((b) => Math.max(b.ouvre, b.ferme))),
          1,
        );
        expect(t[sorte].filter((x) => x.part === 'reflet').length).toBe(8);
      }
    });
  });

  it('ce qui precede n est pas le meme : une baisse, rien de decide, une poussee partie du bas', () => {
    const [un, deux, trois] = MARCHES.map((m) => m.slice(0, AVANT));
    expect(prixDe(un![4]!)).toBeLessThan(prixDe(un![0]!) - 15);
    expect(Math.abs(prixDe(deux![4]!) - (100 - deux![0]!.ouvre))).toBeLessThan(5);
    expect(prixDe(trois![4]!)).toBeGreaterThan(prixDe(trois![0]!) + 35);
  });

  it('les chutes du premier prennent de la force, celles du troisieme la perdent et sont rejetees en bas', () => {
    const [un, , trois] = MARCHES;
    expect(corps(un![9]!)).toBeGreaterThan(corps(un![5]!));
    expect(corps(un![17]!)).toBeGreaterThan(enBas(un![17]!) * 2);
    expect(corps(trois![17]!)).toBeLessThan(corps(trois![14]!));
    for (const r of [9, 17]) expect(enBas(trois![r]!)).toBeGreaterThan(corps(trois![r]!) * 2);
  });

  it('a la fin : le premier est rejete et les vendeurs ferment, le troisieme monte en bougies pleines', () => {
    const [un, , trois] = MARCHES;
    expect(un![22]!.ferme).toBeGreaterThan(un![22]!.ouvre);
    expect(enHaut(un![22]!)).toBeGreaterThan(corps(un![22]!) * 2);
    for (const b of trois!.slice(19)) {
      expect(b.ferme).toBeLessThan(b.ouvre);
      expect(corps(b)).toBeGreaterThan((enBas(b) + enHaut(b)) * 2);
    }
    expect(prix(2, 100)).toBe(trois![22]!.ferme);
  });

  it('aucun des trois ne finit au dessus de son sommet : aucun n a deja gagne', () => {
    for (const m of MARCHES) expect(prixDe(m[22]!)).toBeLessThanOrEqual(prixDe(m[13]!) + 1e-9);
  });
});
