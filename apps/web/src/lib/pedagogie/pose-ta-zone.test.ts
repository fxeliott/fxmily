import { describe, expect, it } from 'vitest';

import {
  dessinDe,
  depart,
  finie,
  hauteurDe,
  juger,
  marcheAPoser,
  MAX,
  sait,
  TOLERANCE,
  type MarcheAPoser,
} from './pose-ta-zone';

const GRAINES = Array.from({ length: 400 }, (_, i) => i * 7919 + 13);
const MARCHES = GRAINES.map((g) => [g, marcheAPoser(g)] as const);
const vers = (m: MarcheAPoser) => (m.sens === 'vente' ? 1 : -1);

describe('a market to lay a zone on', () => {
  it('is the same one for a seed, a sale or a purchase about as often', () => {
    expect(marcheAPoser(5)).toEqual(marcheAPoser(5));
    const ventes = MARCHES.filter(([, m]) => m.sens === 'vente').length;
    expect(ventes).toBeGreaterThan(160);
    expect(ventes).toBeLessThan(240);
  });

  it('every market holds three origins: each a turn of the price, its wick long and on its side', () => {
    for (const [g, m] of MARCHES) {
      expect(
        m.origines.map((o) => o.loin),
        `seed ${g}`,
      ).toEqual([true, false, false]);
      for (const o of m.origines) {
        const [avant, ici, apres] = [m.cours[o.rang - 1], m.cours[o.rang]!, m.cours[o.rang + 1]!];
        expect(ici.ferme).toBe(o.cloture);
        // The move of the camp leaves from there, and the one before came to it.
        expect(Math.sign(ici.ferme - ici.ouvre)).toBe(vers(m));
        expect(Math.sign(apres.ferme - apres.ouvre)).toBe(-vers(m));
        if (avant) expect((o.cloture - avant.ferme) * vers(m)).toBeGreaterThan(0);
        expect((o.meche - o.cloture) * vers(m)).toBeGreaterThan(3 * TOLERANCE);
        expect(m.sens === 'vente' ? ici.haut : ici.bas).toBe(o.meche);
      }
    }
  });

  it('every market has one answer: the two kept closes are apart, the far one out of reach, the present outside', () => {
    for (const [g, m] of MARCHES) {
      const { haut, bas } = m.zone;
      expect(haut - bas, `seed ${g}`).toBeGreaterThan(4 * TOLERANCE);
      const loin = m.origines[0]!.cloture;
      expect(m.sens === 'vente' ? loin - haut : bas - loin).toBeGreaterThan(20);
      const prix = m.cours.at(-1)!.ferme;
      expect(m.sens === 'vente' ? bas - prix : prix - haut).toBeGreaterThan(4);
      // Between two kept origins the price left the zone: they are two, not one.
      const entre = m.cours.slice(m.origines[1]!.rang + 1, m.origines[2]!.rang);
      expect(entre.some((c) => (m.sens === 'vente' ? c.ferme < bas - 5 : c.ferme > haut + 5))).toBe(
        true,
      );
    }
  });

  it('the chart holds every wick, and a price stands where its candle does', () => {
    for (const [, m] of MARCHES) {
      const d = dessinDe(m);
      for (const [i, b] of d.bougies.entries()) {
        expect(b.haut).toBeGreaterThan(0);
        expect(b.bas).toBeLessThan(100);
        expect(b.ferme).toBe(hauteurDe(m.cours[i]!.ferme, m.vu));
      }
      expect(d.x(m.cours.length - 1)).toBeLessThan(100);
    }
  });
});

describe('what his zone does', () => {
  it.each(MARCHES.slice(0, 60))('seed %i: one sentence for each way to be wrong', (_, m) => {
    const { haut, bas } = m.zone;
    const s = vers(m);
    /** Moves the edge on the side of the wicks by this much, toward them. */
    const dehors = (de: number) => (s > 0 ? { haut: haut + de, bas } : { haut, bas: bas - de });
    const dedans = (de: number) => (s > 0 ? { haut, bas: bas + de } : { haut: haut - de, bas });
    expect(juger({ haut, bas }, m)).toBe('juste');
    expect(juger(dehors(TOLERANCE * 0.9), m)).toBe('juste');
    expect(juger(dehors(-TOLERANCE * 0.9), m)).toBe('juste');
    const bout = m.origines.find((o) => o.cloture === (s > 0 ? haut : bas))!;
    expect(juger(dehors(Math.abs(bout.meche - bout.cloture)), m)).toBe('meche');
    expect(juger(dehors(12), m)).toBe('large');
    expect(juger(dehors(Math.abs(m.origines[0]!.cloture - bout.cloture)), m)).toBe('lointaine');
    expect(juger(dedans(4), m)).toBe('manque');
    // The edge on the other side, far past the last kept close.
    expect(juger(s > 0 ? { haut, bas: bas - 6 } : { haut: haut + 6, bas }, m)).toBe('large');
    expect(juger(depart(m), m)).toBe('ailleurs');
  });

  it('two right in a row and he has it ; a miss starts again ; past the most it stops anyway', () => {
    expect(sait(['juste'])).toBe(false);
    expect(sait(['meche', 'juste', 'juste'])).toBe(true);
    expect(finie(['juste', 'meche', 'juste'])).toBe(false);
    expect(finie(Array.from({ length: MAX }, () => 'large' as const))).toBe(true);
    expect(sait(Array.from({ length: MAX }, () => 'large' as const))).toBe(false);
  });
});
