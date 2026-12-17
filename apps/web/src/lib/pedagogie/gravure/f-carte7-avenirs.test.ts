import { describe, expect, it } from 'vitest';

import { adoucir, ecarter, horizon, souple } from './f-carte7-avenirs';

/** Twenty walks made here, each stopped on the level it touches first: 0 at the top, 100 at the bottom, from 58. */
function marches(): (readonly [number, number])[][] {
  let a = 7;
  const hasard = () => {
    a = (a * 16807) % 2147483647;
    return a / 2147483647;
  };
  return Array.from({ length: 20 }, () => {
    const l: [number, number][] = [[0, 58]];
    let y = 58;
    for (let k = 1; y > 0 && y < 100; k += 1) {
      y = Math.max(0, Math.min(100, y + (hasard() - 0.5) * 26));
      l.push([k * 9, y]);
    }
    return l;
  });
}

describe('les vingt avenirs, leur place', () => {
  it('pres de l entree le temps a le pas des bougies, puis il se resserre ; le plus long finit juste au bord', () => {
    const x = horizon(11, 350, 108);
    expect(x(0)).toBe(0);
    expect(x(1)).toBeGreaterThan(10);
    expect(x(1)).toBeLessThanOrEqual(11);
    expect(x(108)).toBeCloseTo(350, 3);
    for (let k = 1; k < 108; k += 1) {
      expect(x(k + 1)).toBeGreaterThan(x(k));
      expect(x(k + 1) - x(k)).toBeLessThan(x(k) - x(k - 1));
    }
    // When everything fits, nothing is closed up.
    expect(horizon(5, 100, 20)(20)).toBe(100);
    expect(horizon(5, 100, 10)(4)).toBe(20);
  });

  it('un avenir adouci part de l entree, finit sur son niveau, et n en touche aucun autre en chemin', () => {
    for (const l of marches()) {
      const doux = adoucir(l, 18, 48);
      expect(doux[0]).toEqual(l[0]);
      expect(doux.at(-1)).toEqual(l.at(-1));
      const entre = doux.slice(1, -1).map(([, y]) => y);
      expect(entre.every((y) => y > 0 && y < 100)).toBe(true);
      expect(doux.length).toBeGreaterThan(2);
    }
  });

  it('il tremble moins que ses prix, et arrive sans coude', () => {
    const long = (p: readonly (readonly [number, number])[]) =>
      p.slice(1).reduce((s, [, y], i) => s + Math.abs(y - p[i]![1]), 0);
    for (const l of marches().filter((m) => m.length > 12)) {
      const doux = adoucir(l, 10, 22);
      expect(long(doux)).toBeLessThan(0.8 * long(l));
    }
    // Straight to its level: the mean is the line itself, its two ends included.
    const droit = Array.from({ length: 12 }, (_, k) => [k * 10, 60 - k * 5] as const);
    for (const [x, y] of adoucir(droit, 10, 30)) expect(y).toBeCloseTo(60 - x / 2, 6);
  });

  it('la ligne souple passe par chaque point et ne sort jamais de leur hauteur', () => {
    const p = adoucir(marches()[3]!, 18, 48);
    const pieces = souple(p);
    expect(pieces).toHaveLength(p.length - 1);
    pieces.forEach(([, c1, , c2, x, y], i) => {
      expect([x, y]).toEqual(p[i + 1]);
      const [bas, haut] = [p[i]![1], p[i + 1]![1]].sort((m, n) => m - n) as [number, number];
      for (const c of [c1, c2]) {
        expect(c).toBeGreaterThanOrEqual(bas - 1e-9);
        expect(c).toBeLessThanOrEqual(haut + 1e-9);
      }
    });
    expect(souple([[0, 0]])).toEqual([]);
  });

  it('deux arrivees du meme niveau ne se touchent jamais, gardent leur ordre et restent avant le bord', () => {
    const x = ecarter([30, 31, 90, 98, 99, 100], 8, 100);
    const tries = [...x].sort((a, b) => a - b);
    expect(x).toEqual(tries);
    // Where there is room, the first one stays and the next one goes on, never back toward the entry.
    expect(x.slice(0, 2)).toEqual([30, 38]);
    for (let k = 1; k < tries.length; k += 1)
      expect(tries[k]! - tries[k - 1]!).toBeGreaterThanOrEqual(8);
    expect(tries.at(-1)).toBe(100);
    expect(ecarter([50, 10], 8, 100)).toEqual([50, 10]);
  });
});
