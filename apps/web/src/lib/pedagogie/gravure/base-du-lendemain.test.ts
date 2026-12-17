import { describe, expect, it } from 'vitest';

import { A, BASCULE, HAUT, tracer } from './base-du-lendemain';

/** Fictional numbers: what is drawn is computed from what is said. */
const NOMBRES = { solde: 200, equite: 206, base: 206, matin: 200 };

describe('base du lendemain, la geometrie', () => {
  it('l equite est au plus haut a la remise a zero, et la base garde ce niveau', () => {
    const t = tracer(NOMBRES)!;
    const haut = Math.min(...t.equite.map(([, y]) => y));
    expect(t.equite.find(([, y]) => y === haut)![0]).toBe(BASCULE);
    expect(haut).toBeCloseTo(t.yBase, 6);
  });

  it('apres la remise a zero l equite ne remonte jamais, et finit au niveau dit pour le matin', () => {
    const t = tracer(NOMBRES)!;
    expect(t.apres[0]![0]).toBe(BASCULE);
    t.apres.slice(1).forEach(([, y], i) => expect(y).toBeGreaterThanOrEqual(t.apres[i]![1]));
    const [x, y] = t.apres[t.apres.length - 1]!;
    expect([x, y]).toEqual([A, t.yMatin]);
    expect(t.yMatin).toBeCloseTo(t.ySolde, 6);
  });

  it('la part de la marge deja partie est a l echelle : l ecart sur cinq pour cent de la base', () => {
    const t = tracer(NOMBRES)!;
    const partie = (t.yMatin - t.yBase) / (t.yLimite - t.yBase);
    expect(partie).toBeCloseTo(6 / (206 * 0.05), 4);
    expect(t.yLimite).toBeLessThan(HAUT);
  });

  it('un matin qui ne revient pas tout a fait au solde se dessine ou il est', () => {
    const t = tracer({ ...NOMBRES, matin: 203 })!;
    expect(t.yMatin).toBeLessThan(t.ySolde);
    expect(t.yMatin).toBeGreaterThan(t.yBase);
  });

  it('des nombres qui racontent autre chose ne se dessinent pas', () => {
    expect(tracer({ ...NOMBRES, equite: 200 })).toBeNull();
    expect(tracer({ ...NOMBRES, base: 200 })).toBeNull();
    expect(tracer({ ...NOMBRES, base: 203 })).toBeNull();
    expect(tracer({ ...NOMBRES, matin: 206 })).toBeNull();
    expect(tracer({ ...NOMBRES, matin: 190 })).toBeNull();
    expect(tracer({ ...NOMBRES, matin: Number.NaN })).toBeNull();
  });
});
