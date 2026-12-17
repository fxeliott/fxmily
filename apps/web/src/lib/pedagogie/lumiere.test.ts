import { describe, expect, it } from 'vitest';

import { aire, courbe, hauteurDe, surface, type Point } from '@/lib/pedagogie/lumiere';

const LIGNE: readonly Point[] = [
  [0, 10],
  [10, 30],
  [20, 10],
  [30, 10],
];
const nombres = (d: string) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);

describe('les courbes des dessins', () => {
  it('une courbe passe par chaque point, dans l ordre', () => {
    const d = courbe(LIGNE);
    const v = nombres(d);
    expect(v.slice(0, 2)).toEqual([0, 10]);
    expect([v.slice(6, 8), v.slice(12, 14), v.slice(18, 20)]).toEqual([
      [10, 30],
      [20, 10],
      [30, 10],
    ]);
    expect(d.match(/C/g)).toHaveLength(3);
  });

  it('elle est lisse : a un point, elle arrive et repart dans la meme direction', () => {
    const v = nombres(courbe(LIGNE));
    const arrive = [10 - v[4]!, 30 - v[5]!];
    const repart = [v[8]! - 10, v[9]! - 30];
    expect(arrive[0]! * repart[1]! - arrive[1]! * repart[0]!).toBeCloseTo(0, 1);
    expect(repart[0]).toBeGreaterThan(0);
  });

  it('son sol est ferme au niveau donne ; sous deux points il n y a pas de sol', () => {
    expect(aire(LIGNE, 50)).toBe(`${courbe(LIGNE)}L30 50L0 50Z`);
    expect(aire(LIGNE.slice(0, 1), 50)).toBe('');
    expect(courbe([])).toBe('');
    expect(courbe(LIGNE.slice(0, 1))).toBe('M0 10');
  });

  it('un parcours de compte garde chacun de ses angles', () => {
    expect(surface(LIGNE, 20)).toBe('M0 10L10 30L20 10L30 10L30 20L0 20Z');
    expect(surface(LIGNE.slice(0, 1), 20)).toBe('');
    expect(surface([], 20)).toBe('');
  });

  it('la hauteur de la courbe a une part de sa largeur, d un bout a l autre', () => {
    const d = 'M0 100 C 30 100, 70 0, 100 0';
    expect(hauteurDe(d, 0)).toBe(100);
    expect(hauteurDe(d, 0.5)).toBeCloseTo(50, 0);
    expect(hauteurDe(d, 1)).toBe(0);
    // Several pieces: followed to the end.
    expect(hauteurDe('M0 10 C 1 10, 9 10, 10 10 C 11 10, 19 40, 20 40', 0.25)).toBe(10);
    expect(hauteurDe('M0 10 C 1 10, 9 10, 10 10 C 11 10, 19 40, 20 40', 1)).toBe(40);
    expect(hauteurDe('', 0.5)).toBe(0);
    expect(hauteurDe('M4 4', 0.5)).toBe(0);
  });
});
