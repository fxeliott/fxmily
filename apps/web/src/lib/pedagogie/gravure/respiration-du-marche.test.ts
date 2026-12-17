import { describe, expect, it } from 'vitest';

import {
  BOUGIES,
  CHAMP,
  COURANTS,
  FINS,
  PARTS,
  SOUFFLE,
  air,
  hauteurDuSouffle,
} from './respiration-du-marche';
import { prixA } from './m4a-marche';

const [SOMMET, CREUX] = FINS;

describe('la respiration du marche', () => {
  it('l air est plein au depart, parti ou la poussee finit, revenu ou la correction finit', () => {
    expect(air(0)).toBe(1);
    expect(air(SOMMET)).toBeLessThan(0.05);
    expect(air(CREUX)).toBeGreaterThan(0.9);
  });

  it('il ne fait que partir pendant une poussee, et que revenir pendant la correction', () => {
    for (let t = 0.02; t < 1; t += 0.02) {
      const d = air(t) - air(t - 0.02);
      if (t <= SOMMET || t - 0.02 >= CREUX) expect(d).toBeLessThanOrEqual(0);
      else if (t - 0.02 >= SOMMET && t <= CREUX) expect(d).toBeGreaterThan(0);
    }
  });

  it('la derniere poussee s arrete alors qu il reste de l air : sa fin n est pas connue', () => {
    expect(air(1)).toBeGreaterThan(0.2);
    expect(air(1)).toBeLessThan(0.7);
  });

  it('le prix monte, recule sans tout rendre, et repart plus haut', () => {
    const [depart, sommet, creux, fin] = [0, SOMMET, CREUX, 1].map((t) => prixA(BOUGIES, t));
    expect(sommet!).toBeLessThan(depart!);
    expect(creux!).toBeGreaterThan(sommet!);
    expect(creux!).toBeLessThan(depart!);
    expect(fin!).toBeLessThan(sommet!);
  });

  it('la poussee perd sa force la ou l air finit : ses deux dernieres bougies sont les plus courtes', () => {
    const corps = BOUGIES.slice(0, Math.round(SOMMET * BOUGIES.length)).map((b) =>
      Math.abs(b.ferme - b.ouvre),
    );
    const fin = corps.slice(-2);
    expect(Math.max(...fin)).toBeLessThan(Math.max(...corps.slice(3, 6)) / 2);
    expect(corps[corps.length - 1]!).toBeLessThanOrEqual(Math.min(...corps));
  });

  it('tout tient dans son champ', () => {
    for (const b of BOUGIES)
      expect([b.haut >= 0, b.bas <= CHAMP.hauteur, b.x < CHAMP.largeur]).toEqual([
        true,
        true,
        true,
      ]);
    for (let t = 0; t <= 1; t += 0.05) {
      expect(hauteurDuSouffle(t)).toBeGreaterThan(5);
      expect(hauteurDuSouffle(t)).toBeLessThan(SOUFFLE.hauteur);
    }
  });

  it('les courants du souffle sont ouverts quand l air est la, et n en font plus qu un quand il est parti', () => {
    const ecarts = (t: number) => {
      const y = PARTS.map((part) => hauteurDuSouffle(t, part));
      return y.slice(1).map((v, i) => v - y[i]!);
    };
    expect(Math.min(...ecarts(0))).toBeGreaterThan(8);
    expect(Math.max(...ecarts(SOMMET))).toBeLessThan(0.6);
    expect(Math.min(...ecarts(CREUX))).toBeGreaterThan(7);
    expect([PARTS[0], new Set(COURANTS).size]).toEqual([1, PARTS.length]);
  });
});
