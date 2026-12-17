import { describe, expect, it } from 'vitest';

import {
  BAS_1,
  BOUGIES,
  DEBUT,
  HAUT_2,
  MILIEU,
  PAS,
  TAILLE,
  X_BAS,
  X_FIN,
  X_SUIVANTE,
  ZONE_HAUT,
  mesure,
  prix,
} from './poussee-reportee';

const entre = (a: number, b: number) =>
  BOUGIES.filter((m) => m.x > a && m.x < b).map((m) => m.ouvre - m.ferme);

describe('la poussee reportee', () => {
  it('la taille est celle de la poussee : de son ouverture a son dernier prix', () => {
    expect(100 - BOUGIES[0]!.ouvre).toBe(DEBUT.prix);
    expect(100 - prix(X_BAS)).toBe(BAS_1);
    expect(TAILLE).toBe(DEBUT.prix - BAS_1);
  });

  it('la suivante part plus bas que la premiere, apres une correction qui remonte', () => {
    expect(100 - prix(X_SUIVANTE)).toBe(HAUT_2);
    expect(HAUT_2).toBeGreaterThan(BAS_1);
    expect(HAUT_2).toBeLessThan(DEBUT.prix);
  });

  it('la correction a une structure : plusieurs bougies, des allers et des retours', () => {
    const c = entre(X_BAS, X_SUIVANTE);
    expect(c.length).toBeGreaterThanOrEqual(6);
    const tours = c.slice(1).filter((v, k) => v > 0 !== c[k]! > 0).length;
    expect(tours).toBeGreaterThanOrEqual(3);
  });

  it('la suivante ne refait pas la premiere, bougie par bougie', () => {
    const [un, deux] = [entre(0, X_BAS), entre(X_SUIVANTE, X_FIN)];
    expect(un.every((v) => v < 0)).toBe(true);
    expect(deux.some((v) => v > 0)).toBe(true);
    const pareilles = deux.filter((v, k) => Math.abs(v - (un[k] ?? 99)) < 1.5).length;
    expect(pareilles).toBeLessThanOrEqual(2);
  });

  it('la zone est large autour de la meme taille, et le marche s arrete avant elle, meche comprise', () => {
    expect(MILIEU).toBe(HAUT_2 - TAILLE);
    expect(ZONE_HAUT - MILIEU).toBeGreaterThanOrEqual(TAILLE / 4);
    const plusBas = Math.min(...BOUGIES.map((b) => 100 - b.bas));
    expect(plusBas).toBeGreaterThan(ZONE_HAUT + 3);
    expect(X_FIN).toBeCloseTo(BOUGIES[BOUGIES.length - 1]!.x + PAS / 2, 6);
    expect(prix(100)).toBe(prix(X_FIN));
  });

  it('la mesure descend avec la poussee, puis part, et se pose au debut de la suivante', () => {
    expect(mesure(0).prise).toBe(100 - DEBUT.prix);
    expect(mesure(X_BAS).prise).toBe(100 - BAS_1);
    expect(mesure(100).prise).toBe(100 - BAS_1);
    expect([mesure(X_BAS).x, mesure(X_BAS).haut, mesure(X_BAS).posee]).toEqual([
      DEBUT.x,
      100 - DEBUT.prix,
      0,
    ]);
    expect(mesure(X_SUIVANTE).x).toBeCloseTo(X_SUIVANTE, 6);
    expect(mesure(X_SUIVANTE).haut).toBe(100 - HAUT_2);
    expect(mesure(100)).toEqual({ ...mesure(X_SUIVANTE), posee: 1 });
  });

  it('la mesure reportee garde sa taille a chaque instant', () => {
    for (let x = 0; x <= 100; x += 2) expect(mesure(x).bas - mesure(x).haut).toBeCloseTo(TAILLE, 6);
  });
});
