import { describe, expect, it } from 'vitest';

import { hauteurDe } from '../lumiere';
import {
  BANQUE,
  BOUGIES,
  DEPARTS,
  LONGUEUR,
  MARCHAND,
  MARGE,
  PAS,
  ZONE_A,
  ZONE_B,
  lumiere,
  prix,
  routeDe,
  type Zone,
} from './route-des-pommes';

const dans = (p: number, z: Zone) => p >= z.bas && p <= z.haut;
const fermes = BOUGIES.map((b) => 100 - b.ferme);
const sommet = fermes.indexOf(Math.max(...fermes));
const creux = fermes.indexOf(Math.min(...fermes.slice(sommet)), sommet);

describe('la route devient le prix', () => {
  it('la route est la meme les deux jours : du meme marchand, dans la zone A, a la meme banque, dans la zone B', () => {
    const h = DEPARTS.map((d) =>
      Array.from({ length: 21 }, (_, k) => 100 - hauteurDe(routeDe(d), k / 20)),
    );
    h[0]!.forEach((p, k) => expect(p).toBeCloseTo(h[1]![k]!, 1));
    expect([h[0]![0], h[0]![20]]).toEqual([MARCHAND, BANQUE]);
    expect([dans(MARCHAND, ZONE_A), dans(BANQUE, ZONE_B)]).toEqual([true, true]);
    h[0]!.slice(1).forEach((p, k) => expect(p).toBeGreaterThan(h[0]![k]!));
  });

  it('les bougies se forment sur la route : jamais loin d elle, les deux jours', () => {
    for (const depart of DEPARTS)
      for (const b of BOUGIES.filter((c) => c.x > depart && c.x < depart + LONGUEUR)) {
        const x = Math.min(b.x + PAS / 2, depart + LONGUEUR);
        const route = hauteurDe(routeDe(depart), (x - depart) / LONGUEUR);
        expect([b.x, Math.abs(route - b.ferme) < 9]).toEqual([b.x, true]);
      }
  });

  it('il arrive a la banque au moment ou le prix est dans la zone B', () => {
    expect(BOUGIES[sommet]!.x + PAS / 2).toBeCloseTo(DEPARTS[0] + LONGUEUR, 6);
    expect(dans(fermes[sommet]!, ZONE_B)).toBe(true);
  });

  it('sa seconde route part quand le prix est revenu dans la zone A : le meme marchand, le meme endroit', () => {
    expect(BOUGIES[creux]!.x + PAS / 2).toBeCloseTo(DEPARTS[1], 6);
    expect(dans(fermes[creux]!, ZONE_A)).toBe(true);
    expect(100 - Math.max(...BOUGIES.map((b) => b.bas))).toBeGreaterThanOrEqual(ZONE_A.bas);
  });

  it('le prix revient vers B et n y entre pas : le champ finit avant', () => {
    for (const b of BOUGIES.slice(creux)) expect(100 - b.haut).toBeLessThan(ZONE_B.bas - 10);
    expect(fermes[fermes.length - 1]!).toBeGreaterThan((ZONE_A.haut + ZONE_B.bas) / 2);
    expect(DEPARTS[1] + LONGUEUR).toBeGreaterThan(100);
  });

  it('ce qui redescend a une structure : des bougies dans les deux sens', () => {
    const c = fermes.slice(sommet, creux + 1);
    expect(c.slice(1).filter((v, k) => v > c[k]!).length).toBeGreaterThanOrEqual(3);
    expect(c.length).toBeGreaterThanOrEqual(10);
  });

  it('le marche remplit le temps de la main, d une marge a l autre', () => {
    expect(BOUGIES[0]!.x - PAS / 2).toBeCloseTo(MARGE, 6);
    expect(BOUGIES[BOUGIES.length - 1]!.x + PAS / 2).toBeCloseTo(100 - MARGE, 6);
    expect(prix(100)).toBe(BOUGIES[BOUGIES.length - 1]!.ferme);
  });

  it('une zone n est eclairee que la ou le prix passe : jamais la zone B au depart', () => {
    expect([lumiere(ZONE_A, MARGE), lumiere(ZONE_B, MARGE)]).toEqual([1, 0]);
    const haut = DEPARTS[0] + LONGUEUR;
    expect([lumiere(ZONE_A, haut), lumiere(ZONE_B, haut)]).toEqual([0, 1]);
    expect([lumiere(ZONE_A, DEPARTS[1]), lumiere(ZONE_B, DEPARTS[1])]).toEqual([1, 0]);
    expect(lumiere(ZONE_B, 95)).toBeLessThan(0.4);
  });
});
