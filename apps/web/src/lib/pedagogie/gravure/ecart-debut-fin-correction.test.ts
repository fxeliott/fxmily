import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import { BOUGIES_PAR_VAGUE, descente, mesureDe, vagueA } from './ecart-debut-fin-correction';

/** Fictive numbers only. */
const MESURES = [
  { poussee: 50, reprise: 20 },
  { poussee: 40, reprise: 30 },
];
const D = descente(MESURES)!;

describe('l ecart entre le debut d une poussee et la fin de sa correction', () => {
  it('une ligne du bloc donne sa poussee et ce qui en est repris ; une autre ne donne rien', () => {
    expect(mesureDe('Jambe fictive 1 : 50 pips. Elle en rend 20. Reste : 30 sur 50.')).toEqual({
      poussee: 50,
      reprise: 20,
    });
    expect(mesureDe('Une ligne sans nombre.')).toBeNull();
    expect(mesureDe('Jambe : 20 pips. Elle en rend 50.')).toBeNull();
  });

  it('la baisse est a l echelle : chaque ecart est sa poussee moins ce qui en est repris', () => {
    expect(D.vagues.map((v) => Math.round(v.creux - v.debut))).toEqual([50, 40]);
    expect(D.vagues.map((v) => Math.round(v.fin - v.debut))).toEqual([30, 10]);
    expect(D.vagues[1]!.debut).toBe(D.vagues[0]!.fin);
  });

  it('un debut et une fin sont des prix : aucune meche ne les depasse', () => {
    D.vagues.forEach((v, k) => {
      const siennes = D.bougies.slice(k * BOUGIES_PAR_VAGUE, (k + 1) * BOUGIES_PAR_VAGUE);
      const creux = siennes.findIndex((b) => b.ferme === v.creux);
      expect(Math.min(...siennes.map((b) => b.haut))).toBe(v.debut);
      expect(Math.max(...siennes.map((b) => b.bas))).toBe(v.creux);
      expect(siennes[siennes.length - 1]!.ferme).toBe(v.fin);
      expect(Math.min(...siennes.slice(creux + 1).map((b) => b.haut))).toBe(v.fin);
    });
  });

  it('chaque correction a une structure, de moins en moins : deux retours, un, puis aucun', () => {
    const trois = descente([...MESURES, { poussee: 30, reprise: 26 }])!;
    const formes = trois.vagues.map((v, k) => {
      const siennes = trois.bougies.slice(k * BOUGIES_PAR_VAGUE, (k + 1) * BOUGIES_PAR_VAGUE);
      const creux = siennes.findIndex((b) => Math.abs(b.ferme - v.creux) < 1e-9);
      const remonte = siennes.slice(creux + 1);
      return [remonte.length, remonte.filter((b) => sens(b) === 'baisse').length];
    });
    expect(formes).toEqual([
      [6, 2],
      [5, 1],
      [4, 0],
    ]);
  });

  it('sous la main l ecart s ouvre avec la poussee, puis la correction le referme', () => {
    expect(vagueA(D, 1, 0.4)).toBeNull();
    const { debut, creux, fin } = D.vagues[0]!;
    const a = (t: number) => vagueA(D, 0, t)!;
    expect(a(0.1).prix - debut).toBeLessThan(a(0.2).prix - debut);
    expect(a(3 / 18).prix).toBeCloseTo(creux, 6);
    expect(a(0.4).prix).toBeLessThan(creux);
    expect([a(0.5).prix, a(0.9).prix, a(0.9).part]).toEqual([fin, fin, 1]);
  });

  it('sans mesure, pas de dessin ; tout tient dans son champ', () => {
    expect(descente([])).toBeNull();
    for (const b of D.bougies)
      expect([b.haut >= 0, b.bas <= D.champ.hauteur]).toEqual([true, true]);
  });
});
