import { describe, expect, it } from 'vitest';

import {
  deuxChemins,
  HAUTEUR,
  hauteurA,
  LARGEUR,
  PRODUIT,
  SOMMET,
  VENDRE,
} from './a-carte3-deux-chemins';

const ts = Array.from({ length: 101 }, (_, i) => i / 100);
const v = (t: number) => hauteurA(VENDRE, t);
const p = (t: number) => hauteurA(PRODUIT, t);

describe('les deux chemins', () => {
  it('se calculent une fois pour toutes, au premier regard', () => {
    expect(deuxChemins() === deuxChemins()).toBe(true);
  });

  it('partis du meme point, le rapide est devant a trois mois, derriere a cinq ans, et sous son depart', () => {
    expect(v(0)).toBeCloseTo(p(0), 3);
    expect(v(SOMMET)).toBeLessThan(p(SOMMET) - 30);
    expect(v(1)).toBeGreaterThan(v(0) + 20);
    expect(p(1)).toBeLessThan(v(SOMMET));
  });

  it('les trois mois sont le plus haut du chemin rapide', () => {
    const haut = Math.min(...ts.map(v));
    expect(v(SOMMET)).toBeCloseTo(haut, 0);
    expect(v(SOMMET)).toBeLessThan(Math.min(v(SOMMET - 0.06), v(SOMMET + 0.06)));
  });

  it('ils se croisent une seule fois, apres les trois mois : devant il reste devant', () => {
    const derriere = ts.slice(1).map((t) => v(t) > p(t));
    const croisement = ts[derriere.indexOf(true) + 1]!;
    expect(croisement).toBeGreaterThan(SOMMET + 0.1);
    expect(croisement).toBeLessThan(0.6);
    expect(derriere).toEqual(ts.slice(1).map((t) => t >= croisement));
  });

  it('le meilleur produit ne redescend jamais, et monte de plus en plus vite', () => {
    const pas = ts.slice(1).map((t, i) => p(ts[i]!) - p(t));
    expect(pas.every((m) => m > -0.01)).toBe(true);
    expect(pas[99]).toBeGreaterThan(3 * pas[20]!);
  });

  it('ce sont des courbes : aucun morceau droit, aucun angle', () => {
    const g = deuxChemins();
    for (const d of [g.vendre, g.produit]) expect(d).not.toMatch(/[LHV]/);
    for (const points of [VENDRE, PRODUIT]) {
      const pentes = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]));
      for (let i = 1; i < pentes.length; i++)
        expect(Math.abs(pentes[i]! - pentes[i - 1]!)).toBeLessThan(0.8);
    }
  });

  it('la hauteur lue est celle du trace, a chaque point et hors bornes', () => {
    for (const points of [VENDRE, PRODUIT]) {
      for (const [x, y] of points) expect(hauteurA(points, x / LARGEUR)).toBeCloseTo(y, 1);
      expect(hauteurA(points, -1)).toBeCloseTo(points[0]![1], 3);
      expect(hauteurA(points, 2)).toBeCloseTo(points[points.length - 1]![1], 3);
    }
  });

  it('la surface entre eux va de l un a l autre, fermee, dans la boite', () => {
    const { entre, vendre } = deuxChemins();
    expect(entre.startsWith(vendre)).toBe(true);
    expect(entre.endsWith('Z')).toBe(true);
    // One turn back along the other path, from the last day to the start.
    const retour = entre.slice(vendre.length);
    expect(retour.startsWith(`L${LARGEUR} 18`)).toBe(true);
    expect(retour).toMatch(/0 104Z$/);
    for (const t of ts)
      for (const h of [v(t), p(t)]) {
        expect(h).toBeGreaterThan(0);
        expect(h).toBeLessThan(HAUTEUR);
      }
  });
});
