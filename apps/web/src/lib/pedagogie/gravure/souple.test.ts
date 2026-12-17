import { describe, expect, it } from 'vitest';

import { hauteurDe, type Point } from '@/lib/pedagogie/lumiere';

import { sous, souple } from './souple';

const POINTS: readonly Point[] = [
  [0, 50],
  [10, 80],
  [40, 10],
  [50, 10],
  [60, 10],
  [100, 90],
];

/** A soft line that never goes past its own points. */
describe('une ligne souple', () => {
  it('passe par chacun de ses points, dans l ordre', () => {
    const d = souple(POINTS);
    expect(d.startsWith('M0 50C')).toBe(true);
    for (const [x, y] of POINTS.slice(1)) expect(d).toContain(` ${x} ${y}`);
    expect(d.split('C').length).toBe(POINTS.length);
  });

  it('ne depasse jamais ses points : ce qu elle frole, elle ne le franchit pas', () => {
    for (let i = 0; i <= 200; i++) {
      const y = hauteurDe(souple(POINTS), i / 200);
      expect(y).toBeGreaterThan(10 - 1e-6);
      expect(y).toBeLessThan(90 + 1e-6);
    }
  });

  it('reste plate entre deux points a la meme hauteur', () => {
    for (const x of [0.42, 0.47, 0.53, 0.58])
      expect(hauteurDe(souple(POINTS), x)).toBeCloseTo(10, 6);
  });

  it('la lumiere dessous est fermee sur son niveau, et rien ne sort de rien', () => {
    expect(sous(POINTS, 120)).toBe(`${souple(POINTS)}L100 120L0 120Z`);
    expect([souple([]), sous([], 120)]).toEqual(['', '']);
  });
});
