import { describe, expect, it } from 'vitest';

import type { RangPalier } from './maitrises';
import {
  chuteDesPaliers,
  HAUTEUR,
  LARGEUR,
  leve,
  MINI_HAUTEUR,
  miniRelief,
  PLACES,
  PLAN_CONVERGENCE_PX,
  reglagesFamille,
} from './maitrises-relief';

describe('la convergence : la foule tombe moins a chaque palier gagne', () => {
  it('aucun palier : elle tombe loin ; I : a mi-chemin ; II et plus : elle tient presque le plan', () => {
    expect(chuteDesPaliers(0)).toBe(0.62);
    expect(chuteDesPaliers(1)).toBe(0.34);
    expect(chuteDesPaliers(2)).toBe(0.1);
    expect(chuteDesPaliers(5)).toBe(0.1);
    expect(chuteDesPaliers(-1)).toBe(0.62);
  });

  it('la ligne de plan est dans le dessin, et la lumiere d une famille est celle de la planche choisie', () => {
    expect(PLAN_CONVERGENCE_PX).toBeGreaterThan(0);
    expect(PLAN_CONVERGENCE_PX).toBeLessThan(HAUTEUR);
    // the board he chose: plan line at 13.6 of a 74 px canvas, no bead, 44 lines, a soft halo, the fall by tiers won
    for (const gagnes of [0, 1, 2, 5]) {
      const r = reglagesFamille(gagnes);
      expect(r.horizon).toBeCloseTo(13.6 / 74);
      expect(r.perle).toBeLessThan(0);
      expect([r.lignes, r.halo]).toEqual([44, 0.55]);
      expect(r.chute).toBe(chuteDesPaliers(gagnes));
    }
  });
});

/** Every (x, y) of a path, read back from its text. */
const coords = (d: string) =>
  [...d.matchAll(/[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g)].map((m): [number, number] => [
    Number(m[1]),
    Number(m[2]),
  ]);
const TOUS: readonly RangPalier[] = [1, 2, 3, 4, 5];
const parties = TOUS.reduce<RangPalier[][]>(
  (acc, r) => [...acc, ...acc.map((p) => [...p, r])],
  [[]],
);

describe('le soulevement d un palier (petit relief de l entree)', () => {
  it('II plus haut que I, chacun a sa place ; rien de gagne, rien de souleve', () => {
    expect(leve(PLACES[2], [2])).toBeGreaterThan(leve(PLACES[1], [1]));
    expect(leve(PLACES[1], [1])).toBeGreaterThan(leve(PLACES[2], [1]));
    expect(leve(PLACES[3], [])).toBe(0);
  });

  it('bornes : pour chaque ensemble de paliers, le petit relief reste dans son cadre', () => {
    expect(parties).toHaveLength(32);
    for (const rangs of parties)
      for (const l of miniRelief([rangs]))
        for (const d of [l.masque, l.crete].filter((x): x is string => x !== null))
          for (const [x, y] of coords(d)) {
            expect(x).toBeGreaterThanOrEqual(0);
            expect(x).toBeLessThanOrEqual(LARGEUR);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(MINI_HAUTEUR);
          }
  });
});

describe('le petit relief de l entree', () => {
  it('huit lignes empilees dans leur cadre, une crete seulement la ou un palier est gagne', () => {
    const lignes = miniRelief([[1], [1, 2], [], [], [], [], [], []]);
    expect(lignes).toHaveLength(8);
    expect(lignes.map((l) => l.crete !== null)).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    for (const l of lignes)
      for (const [x, y] of coords(l.masque)) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(LARGEUR);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(MINI_HAUTEUR);
      }
    expect(miniRelief([])).toEqual([]);
  });
});
