import { describe, expect, it } from 'vitest';

import { etatPousse, placeDuMot, poseDe } from '../arche-en-scene';
import { cote, coupeDe, entreCoupes, MAX_PIERRES, ordreDePose, pan } from './arche';

const suite = (n: number) => Array.from({ length: n }, (_, i) => i);

describe('the ring cut in as many stones as the module has objectives', () => {
  it('from two to nine, the stones have the same width and fill the ring, none over', () => {
    for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
      const c = coupeDe(n);
      const larges = suite(MAX_PIERRES).map((i) => pan(c, i)[1] - pan(c, i)[0]);
      expect(larges.slice(0, n).every((l) => Math.abs(l - Math.PI / n) < 1e-9)).toBe(true);
      expect(larges.slice(n).every((l) => Math.abs(l) < 1e-9)).toBe(true);
    }
  });

  it('an even ring has two equal halves ; his sentence stands on them', () => {
    for (const n of [2, 4, 6, 8]) {
      const c = coupeDe(n);
      expect(suite(n).filter((i) => cote(c, i) === 'g')).toHaveLength(n / 2);
    }
  });

  it('more objectives than the shader holds never break the ring', () => {
    expect(coupeDe(14)).toEqual(coupeDe(MAX_PIERRES));
    expect(coupeDe(0)).toEqual(coupeDe(1));
  });

  it('cut again, the ring goes from one to the other and stays whole all the way', () => {
    const [a, b] = [coupeDe(6), coupeDe(4)];
    expect(entreCoupes(a, b, 0)).toEqual(a);
    expect(entreCoupes(a, b, 1)).toEqual(b);
    const m = entreCoupes(a, b, 0.4);
    expect(m.at(-1)).toBe(1);
    expect(m.every((v, i) => i === 0 || v >= m[i - 1]!)).toBe(true);
  });

  it('he lays every stone once: both feet first, the top one last', () => {
    for (const n of [2, 5, 7, 9]) {
      const o = ordreDePose(n);
      expect([...o].sort((x, y) => x - y)).toEqual(suite(n));
      expect(o.slice(0, 2)).toEqual([0, n - 1]);
      expect(Math.abs(o.at(-1)! - (n - 1) / 2)).toBeLessThanOrEqual(0.5);
    }
  });
});

describe('what the hand says, and what the rail shows of it', () => {
  // The order of the words on the screen (auto-evaluation.tsx, `ETATS`).
  const MOTS = ['je-sais-le-faire', 'pas-encore', 'je-ne-sais-pas'] as const;

  it('a stone pushed to its place says « Je sais le faire », half way « Pas encore », left out « Je ne sais pas »', () => {
    expect([0, 0.2, 0.5].map(etatPousse)).toEqual(MOTS);
  });

  it('the light of the rail stands under the very word the stone says', () => {
    for (const m of MOTS) {
      const { e } = poseDe(m);
      expect(etatPousse(e)).toBe(m);
      expect(MOTS[Math.round(placeDuMot(e))]).toBe(m);
    }
  });

  it('what his answers prove lights the stone ; what is not there yet stays dark, and only « Je ne sais pas » leaves the place empty', () => {
    expect(poseDe('acquis')).toEqual({ e: 0, l: 1, o: 1 });
    expect(poseDe('pas-encore').l).toBe(0);
    expect(poseDe('pas-encore').o).toBe(1);
    expect(poseDe('je-ne-sais-pas').o).toBe(0);
    expect(poseDe(null).o).toBe(0);
  });
});
