import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import { formee, marche, prixSous, venu, xDe } from './m25b-marche';

const M = marche(10, 5, 40, [
  [50, 2, 3],
  [45, 1, 4],
]);

describe('les marches des modules 4 et 5', () => {
  it('une bougie ouvre ou la precedente a ferme, et son sens vient de sa cloture', () => {
    expect(M.map((b) => b.x)).toEqual([10, 15]);
    expect(M[0]!.ouvre).toBe(60);
    expect(M[1]!.ouvre).toBe(M[0]!.ferme);
    expect(M.map(sens)).toEqual(['hausse', 'baisse']);
  });

  it('une meche depasse son corps des deux cotes, de ce qui est ecrit', () => {
    expect([M[0]!.haut, M[0]!.bas]).toEqual([48, 63]);
    expect([M[1]!.haut, M[1]!.bas]).toEqual([49, 59]);
  });

  it('une bougie se forme sur son pas, jamais avant, jamais au dela', () => {
    expect([7, 7.5, 10, 12.5, 20].map((x) => formee(M[0]!, 5, x))).toEqual([0, 0, 0.5, 1, 1]);
  });

  it('le prix sous la main va de l ouverture a la cloture, et reste a la derniere', () => {
    expect([0, 10, 12.5, 15, 90].map((x) => prixSous(M, 5, x))).toEqual([60, 55, 50, 52.5, 55]);
    expect(prixSous([], 5, 3)).toBe(0);
  });

  it('la main va d une marge a l autre', () => {
    expect([xDe(0, 4), xDe(0.5, 4), xDe(1, 4)]).toEqual([4, 50, 96]);
  });

  it('ce qui vient vient en fondu, sans saut', () => {
    expect([venu(9, 10), venu(15, 10), venu(20, 10), venu(40, 10)]).toEqual([0, 0.5, 1, 1]);
  });
});
