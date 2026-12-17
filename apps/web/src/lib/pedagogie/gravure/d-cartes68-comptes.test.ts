import { describe, expect, it } from 'vitest';

import {
  AU_REPOS,
  CASE,
  centPoints,
  centre,
  COTE,
  limite,
  PETIT,
  PLEIN,
} from './d-cartes68-comptes';

/** The points of the line, read back from its path: its straight pieces and its bend, sampled. */
function points(n: number): [number, number][] {
  const v = limite(n)
    .match(/-?[\d.]+/g)!
    .map(Number);
  expect(v).toHaveLength(12);
  const [x0, y0, x1, y1, ax, ay, bx, by, x2, y2, x3, y3] = v as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const trajet: [number, number][] = [];
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const q = 1 - t;
    trajet.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    trajet.push([
      q ** 3 * x1 + 3 * q * q * t * ax + 3 * q * t * t * bx + t ** 3 * x2,
      q ** 3 * y1 + 3 * q * q * t * ay + 3 * q * t * t * by + t ** 3 * y2,
    ]);
    trajet.push([x2 + (x3 - x2) * t, y2 + (y3 - y2) * t]);
  }
  return trajet;
}

describe('les cent comptes sur leur planche', () => {
  it('dix par rang, du coin haut gauche au coin bas droit, jamais hors de la planche', () => {
    expect(centre(1)).toEqual([10, 10]);
    expect(centre(10)).toEqual([190, 10]);
    expect(centre(11)).toEqual([10, 30]);
    expect(centre(100)).toEqual([190, 190]);
    expect(COTE).toBe(10 * CASE);
  });
});

describe('la premiere lumiere de la planche', () => {
  it('elle ne dit aucun nombre : cent points egaux, plus pleins que le vide, jamais autant qu un point compte', () => {
    const rayons = new Set(
      [...centPoints(() => AU_REPOS).matchAll(/a([\d.]+) /g)].map((m) => m[1]),
    );
    expect([...rayons]).toEqual([String(AU_REPOS)]);
    expect(AU_REPOS).toBeGreaterThan(PETIT);
    expect(AU_REPOS).toBeLessThan(PLEIN * 0.75);
  });

  it('cent points ronds en un seul trace, chacun a sa place', () => {
    const d = centPoints(() => 4);
    const departs = [...d.matchAll(/M([\d.]+) ([\d.]+)a4 4 0 1 0 8 0a4 4 0 1 0 -8 0Z/g)];
    expect(departs).toHaveLength(100);
    departs.forEach((m, k) => {
      expect([Number(m[1]) + 4, Number(m[2])]).toEqual([...centre(k + 1)]);
    });
  });
});

describe('la ligne de son estimation', () => {
  it('elle passe sous les comptes comptes et sur les autres, a chaque nombre', () => {
    for (let n = 0; n <= 100; n++) {
      const trajet = points(n);
      for (let i = 1; i <= 100; i++) {
        const [x, y] = centre(i);
        const [, ligne] = trajet.reduce((a, b) =>
          Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a,
        );
        if (i <= n) expect(ligne).toBeGreaterThan(y);
        else expect(ligne).toBeLessThan(y);
      }
    }
  });

  it('elle ne touche aucun point : un point plein et sa moitie de trait tiennent a cote d elle', () => {
    for (let n = 0; n <= 100; n++) {
      const trajet = points(n);
      for (let i = 1; i <= 100; i++) {
        const [x, y] = centre(i);
        const proche = Math.min(...trajet.map(([a, b]) => Math.hypot(a - x, b - y)));
        expect(proche).toBeGreaterThan(6.8 + 1.5);
      }
    }
  });

  it('au bout d un rang, une droite ; au milieu, un seul passage, doux aux deux bouts', () => {
    const hauteurs = (n: number) => [...new Set(points(n).map(([, y]) => Number(y.toFixed(6))))];
    expect(hauteurs(40)).toEqual([80]);
    expect(hauteurs(0)).toEqual([0]);
    const v = limite(63)
      .match(/-?[\d.]+/g)!
      .map(Number);
    // Each end of the bend is level with the straight piece it leaves: no corner.
    expect([v[3], v[5]]).toEqual([140, 140]);
    expect([v[7], v[9]]).toEqual([120, 120]);
  });

  it('toujours les memes morceaux, d un bord a l autre : elle glisse d un nombre a l autre', () => {
    const forme = (d: string) => d.replace(/-?[\d.]+/g, '0');
    expect(new Set(Array.from({ length: 101 }, (_, n) => forme(limite(n))))).toEqual(
      new Set([forme(limite(1))]),
    );
    for (let n = 0; n <= 100; n++) {
      const xs = points(n).map(([x]) => x);
      expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, COTE]);
    }
  });
});
