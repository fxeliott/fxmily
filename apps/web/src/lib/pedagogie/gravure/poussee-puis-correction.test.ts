import { describe, expect, it } from 'vitest';

import {
  CHAMP,
  CORRECTION,
  LUEURS,
  POUSSEE,
  RELANCE,
  REBONDS,
  TRACE,
  aCoups,
} from './poussee-puis-correction';

type Point = readonly [number, number];
/** What the price gains from one point to the next: y goes down when it rises. */
const gagne = (a: Point, b: Point) => a[1] - b[1];
const pas = (points: readonly Point[]) => points.slice(1).map((b, i) => gagne(points[i]!, b));
const debut = (points: readonly Point[]) => points[0]!;
const fin = (points: readonly Point[]) => points[points.length - 1]!;

describe('une poussee, puis sa correction', () => {
  it('la poussee monte d un trait : aucun recul, et droite a un point pres', () => {
    expect(POUSSEE.length).toBeGreaterThanOrEqual(2);
    for (const p of pas(POUSSEE)) expect(p).toBeGreaterThan(0);
    const [a, b] = [debut(POUSSEE), fin(POUSSEE)];
    for (const [x, y] of POUSSEE) {
      const droit = a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
      expect(Math.abs(y - droit)).toBeLessThanOrEqual(1);
    }
  });

  it('la correction avance par a-coups : trois rebonds au moins, chacun plus petit que la baisse d avant', () => {
    const p = pas(CORRECTION);
    expect(aCoups(CORRECTION)).toBeGreaterThanOrEqual(3);
    expect(p[0]!).toBeLessThan(0);
    expect(p[p.length - 1]!).toBeLessThan(0);
    p.forEach((v, i) => {
      if (v > 0) expect(v).toBeLessThan(-p[i - 1]!);
      if (i > 0) expect(Math.sign(v)).not.toBe(Math.sign(p[i - 1]!));
    });
  });

  it('elle rend moins qu elle n a pris, assez pour se voir', () => {
    const pris = gagne(debut(POUSSEE), fin(POUSSEE));
    const rendu = -gagne(debut(CORRECTION), fin(CORRECTION));
    expect(rendu / pris).toBeGreaterThan(0.3);
    expect(rendu / pris).toBeLessThan(0.7);
    for (const [, y] of CORRECTION) expect(y).toBeLessThan(debut(POUSSEE)[1]);
  });

  it('elle dure plus longtemps que la poussee, et descend moins vite qu elle ne montait', () => {
    const duree = (points: readonly Point[]) => fin(points)[0] - debut(points)[0];
    expect(duree(CORRECTION)).toBeGreaterThan(duree(POUSSEE) * 1.5);
    const pente = (points: readonly Point[]) =>
      Math.abs(gagne(debut(points), fin(points))) / duree(points);
    expect(pente(CORRECTION)).toBeLessThan(pente(POUSSEE) / 2);
  });

  it('la nouvelle poussee repart du bas de la correction, ne repasse jamais dessous, et passe le premier sommet', () => {
    const bas = Math.max(...CORRECTION.map(([, y]) => y));
    expect(debut(RELANCE)).toEqual(fin(CORRECTION));
    expect(debut(RELANCE)[1]).toBe(bas);
    for (const p of pas(RELANCE)) expect(p).toBeGreaterThan(0);
    expect(fin(RELANCE)[1]).toBeLessThan(fin(POUSSEE)[1]);
  });

  it('un seul trace, les trois phases bout a bout', () => {
    expect(debut(CORRECTION)).toEqual(fin(POUSSEE));
    expect(TRACE.match(/M/g)?.length).toBe(1);
    expect(TRACE.match(/L/g)?.length).toBe(POUSSEE.length + CORRECTION.length + RELANCE.length - 3);
  });

  it('chaque rebond est un trait a lui, chaque lueur au pied du sien ; tout tient dans le champ', () => {
    expect(REBONDS.length).toBe(aCoups(CORRECTION));
    expect(LUEURS.length).toBe(REBONDS.length);
    for (const [x, y] of [...POUSSEE, ...CORRECTION, ...RELANCE]) {
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(CHAMP.largeur);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(CHAMP.hauteur);
    }
    REBONDS.forEach(([pied, haut], k) => {
      expect(CORRECTION).toContainEqual(pied);
      expect(CORRECTION).toContainEqual(haut);
      expect(gagne(pied, haut)).toBeGreaterThan(0);
      expect(LUEURS[k]).toEqual({
        x: (pied[0] / CHAMP.largeur) * 100,
        y: (pied[1] / CHAMP.hauteur) * 100,
      });
    });
  });
});
