import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import {
  AVANT,
  CAS,
  CLOTURE,
  OUVERTURE,
  apresA,
  ouvertureA,
  pente,
  vide,
} from './ecart-devient-meche';

const INSTANTS = [0, 0.06, 0.3, 0.5, 0.8, 0.94, 1];

describe('un ecart qui entre dans la bougie', () => {
  it('avant l ecart, chaque bougie ouvre a la cloture de celle d avant, sa meche autour de son corps', () => {
    AVANT.forEach((b, k) => {
      if (k > 0) expect(b.ouvre).toBe(AVANT[k - 1]!.ferme);
      expect(b.haut).toBeLessThan(Math.min(b.ouvre, b.ferme));
      expect(b.bas).toBeGreaterThan(Math.max(b.ouvre, b.ferme));
    });
    expect(AVANT.at(-1)!.ferme).toBe(CLOTURE);
  });

  it('la bougie ouvre sous la cloture d avant, puis a cette cloture', () => {
    expect(OUVERTURE).toBeGreaterThan(CLOTURE);
    expect(ouvertureA(0)).toBe(OUVERTURE);
    expect(ouvertureA(1)).toBe(CLOTURE);
    for (let k = 1; k < INSTANTS.length; k++)
      expect(ouvertureA(INSTANTS[k]!)).toBeLessThanOrEqual(ouvertureA(INSTANTS[k - 1]!));
  });

  it('seule son ouverture bouge : sa cloture, son haut et son bas restent', () => {
    for (const cas of ['meche', 'corps'] as const)
      for (const t of INSTANTS) {
        const { ferme, haut, bas } = apresA(cas, t);
        expect([ferme, haut, bas]).toEqual([CAS[cas].ferme, CAS[cas].haut, CAS[cas].bas]);
      }
  });

  it('celle qui a fini au-dessus reste verte, celle qui a continue vers le bas reste rouge', () => {
    for (const t of INSTANTS) {
      expect(sens(apresA('meche', t))).toBe('hausse');
      expect(sens(apresA('corps', t))).toBe('baisse');
    }
    expect(CAS.meche.ferme).toBeLessThan(CLOTURE);
    expect(CAS.corps.ferme).toBeGreaterThan(OUVERTURE);
  });

  it('la pente tombe tot : a mi-chemin elle a laisse au mot la place de tenir entre les deux prix', () => {
    const [dx, dy, ax, ay, bx, by, fx, fy] = pente(OUVERTURE)
      .match(/[\d.]+/g)!
      .map(Number) as [number, number, number, number, number, number, number, number];
    const a = (u: number, p: readonly number[]) =>
      (1 - u) ** 3 * p[0]! +
      3 * (1 - u) ** 2 * u * p[1]! +
      3 * (1 - u) * u ** 2 * p[2]! +
      u ** 3 * p[3]!;
    const u = Array.from({ length: 101 }, (_, i) => i / 100).find(
      (v) => a(v, [dx, ax, bx, fx]) >= dx + (fx - dx) * 0.5,
    )!;
    expect(a(u, [dy, ay, by, fy]) - dy).toBeGreaterThan((fy - dy) * 0.6);
  });

  it('la pente part de la cloture d avant et finit a l ouverture : a plat quand il n y a plus d ecart', () => {
    expect(pente(OUVERTURE).startsWith(`M49.5 ${CLOTURE}C`)).toBe(true);
    expect(pente(OUVERTURE).endsWith(` ${OUVERTURE}`)).toBe(true);
    expect(pente(CLOTURE).match(/ (46)(?=[C ]|$)/g)!.length).toBe(4);
    expect(vide(OUVERTURE)).toBe(`${pente(OUVERTURE)}V${CLOTURE}Z`);
  });
});
