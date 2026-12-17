import { describe, expect, it } from 'vitest';

import { hauteurDe } from '../lumiere';
import {
  A,
  AIRE,
  COURBE,
  DE,
  HAUT,
  LARGE,
  LIGNE,
  place,
  plafond,
  TOI,
  venue,
} from './carte4-place';

const TEMPS = Array.from({ length: 41 }, (_, i) => i / 40);
/** The points a trace goes through. */
const points = (d: string) =>
  d
    .split(/[MLC]/)
    .slice(1)
    .map((m) => m.replace('Z', '').trim().split(/\s+/).slice(-2).map(Number) as [number, number]);
/** The top and the bottom of each band where its name stands, from the top down. */
const bandes = (t: number) =>
  place(t).bandes.map(({ d }) => {
    const p = points(d);
    const ici = p.filter(([x]) => Math.abs(x - 266.67) < 0.01).map(([, y]) => y);
    return [Math.min(...ici), Math.max(...ici)] as const;
  });

describe('le trading : eux prennent la place', () => {
  it('ils appuient l un apres l autre ; a la fin ils appuient tous', () => {
    expect([0, 1, 2, 3].map((k) => venue(k, 0))).toEqual([0, 0, 0, 0]);
    expect([0, 1, 2, 3].map((k) => venue(k, 1))).toEqual([1, 1, 1, 1]);
    for (const k of [0, 1, 2]) {
      const debut = (b: number) => TEMPS.find((t) => venue(b, t) > 0)!;
      expect(debut(k + 1)).toBeGreaterThan(debut(k) + 0.1);
    }
    for (const t of TEMPS)
      for (const k of [0, 1, 2]) expect(venue(k, t)).toBeGreaterThanOrEqual(venue(k + 1, t));
  });

  it('ils sont la avant lui : des le premier instant, les quatre, et bien plus gros que sa ligne', () => {
    for (const [h, f] of bandes(0)) expect(f - h).toBeGreaterThan(15);
  });

  it('plus le temps avance, plus sa place se resserre, sans jamais se rouvrir', () => {
    const reste = TEMPS.map((t) => TOI - bandes(t)[3]![1]);
    reste.slice(1).forEach((r, i) => expect(r).toBeLessThanOrEqual(reste[i]! + 0.01));
    expect(reste[40]!).toBeLessThan(0.4 * reste[0]!);
    // What closes down is not him: there is still room for his mark.
    expect(reste[40]!).toBeGreaterThan(10);
  });

  it('sa ligne est plate : ni un prix, ni un compte ; elle ne monte ni ne descend jamais', () => {
    for (const [, y] of points(LIGNE)) expect(y).toBe(TOI);
    expect([points(LIGNE)[0]![0], points(LIGNE).at(-1)![0]]).toEqual([DE, A]);
    for (const t of TEMPS)
      expect(Object.keys(place(t)).sort()).toEqual(['bandes', 'lumiere', 'rond']);
    // The lowest of all, at every moment, its word under it in the field.
    expect(TOI).toBeLessThan(HAUT - 30);
    for (const t of TEMPS)
      for (const x of [DE, 100, 180, A]) expect(TOI - plafond(x, t)).toBeGreaterThan(10);
  });

  it('la premiere est la plus grosse, chacune est plus fine que celle du dessus, aucune n en touche une autre', () => {
    const b = bandes(1);
    const epais = b.map(([h, f]) => f - h);
    expect(epais).toEqual([...epais].sort((a, c) => c - a));
    expect(epais[3]!).toBeGreaterThan(20);
    for (const k of [1, 2, 3]) expect(b[k]![0] - b[k - 1]![1]).toBeGreaterThan(3);
  });

  it('elles arrivent fines de la gauche : c est a droite, au bout du temps, qu elles pesent', () => {
    for (const { d } of place(1).bandes) {
      const p = points(d);
      const epais = (x: number) => {
        const ys = p.filter(([a]) => Math.abs(a - x) < 0.01).map(([, y]) => y);
        return Math.max(...ys) - Math.min(...ys);
      };
      expect(epais(0)).toBeLessThan(epais(LARGE) / 2);
    }
  });

  it('un nom se tient dans sa bande, des le premier instant : elle est assez epaisse et assez droite pour lui', () => {
    for (const t of TEMPS) {
      const p = place(t).bandes;
      bandes(t).forEach(([h, b], k) => {
        expect(p[k]!.y * HAUT).toBeGreaterThan(h);
        expect(p[k]!.y * HAUT).toBeLessThan(b);
        expect(b - h).toBeGreaterThan(15);
      });
      // Where the longest name stands, from 190 on, the edges of a band hardly move: no letter is out of it.
      for (const { d } of p) {
        const ici = points(d).filter(([x]) => x > 186);
        const milieu = ici.reduce((s, [, y]) => s + y, 0) / ici.length;
        const hauts = ici.filter(([, y]) => y < milieu).map(([, y]) => y);
        expect(Math.max(...hauts) - Math.min(...hauts)).toBeLessThan(6);
      }
    }
  });

  it('la lumiere de sa place commence sous la derniere bande, jamais sur elle', () => {
    for (const t of [0, 0.3, 0.7, 1]) {
      const dessus = points(place(t).lumiere).filter(([x, y]) => x >= 0 && x <= LARGE && y < TOI);
      expect(dessus.length).toBeGreaterThan(8);
      for (const [x, y] of dessus) expect(Math.abs(y - plafond(x, t))).toBeLessThan(0.02);
    }
  });

  it('la lumiere est autour de lui, ou qu il soit, et se resserre avec sa place', () => {
    const ronds = TEMPS.map((t) =>
      place(t)
        .rond.match(/-?[\d.]+/g)!
        .map(Number),
    );
    ronds.forEach(([x, y, rx, ry], k) => {
      expect(Math.abs(x! - (DE + (A - DE) * TEMPS[k]!))).toBeLessThan(0.01);
      expect(Math.abs(y! - TOI)).toBeLessThan(10);
      // Never cut under the field, never wider than half of it on one side.
      expect(y! + ry!).toBeLessThanOrEqual(HAUT);
      expect(rx!).toBeLessThan(LARGE / 2);
    });
    const [debut, fin] = [ronds[0]!, ronds[40]!];
    expect(fin[2]! * fin[3]!).toBeLessThan(0.7 * debut[2]! * debut[3]!);
  });

  it('au bout du temps, sa lumiere tient entiere dans le champ : elle est centree sur lui, pas a cote', () => {
    const ronds = TEMPS.map((t) =>
      place(t)
        .rond.match(/-?[\d.]+/g)!
        .map(Number),
    );
    // The field melts on DE past its edge: a light that goes further is cut on that side, and reads as if it were elsewhere.
    for (const [x, , rx] of ronds) expect(x! + rx!).toBeLessThanOrEqual(LARGE + DE);
    ronds.slice(1).forEach(([, , rx], k) => expect(rx!).toBeLessThanOrEqual(ronds[k]![2]!));
    // Still a light round his mark, never a point.
    expect(ronds[40]![2]!).toBeGreaterThan(36);
  });

  it('un front est le bas de sa masse, d un bord a l autre ; aucun nom ne descend dessus', () => {
    for (const t of TEMPS)
      place(t).bandes.forEach(({ d, front, y }, k) => {
        const bas = points(front);
        expect([bas[0]![0], bas.at(-1)![0]]).toEqual([0, LARGE]);
        // The lowest point of its mass there, never its top.
        for (const [x, v] of bas) {
          const ici = points(d).filter(([a]) => Math.abs(a - x) < 0.02);
          expect(ici.length).toBeGreaterThan(1);
          expect(Math.abs(Math.max(...ici.map(([, b]) => b)) - v)).toBeLessThan(0.02);
        }
        // 200 px of field at least: a unit is a pixel, and half a line of 17 px has 10 of them.
        expect(bandes(t)[k]![1] - y * HAUT).toBeGreaterThan(10);
      });
  });

  it('aucun angle, aucun nombre illisible, hors bornes aussi', () => {
    for (const t of [-1, 0, 0.5, 1, 2]) {
      const p = place(t);
      for (const d of [p.lumiere, ...p.bandes.map((b) => b.d)])
        expect(d).not.toMatch(/NaN|Infinity|undefined/);
    }
    expect(place(2).lumiere).toBe(place(1).lumiere);
    expect(place(-1).lumiere).toBe(place(0).lumiere);
    expect(LIGNE).toMatch(/^M24 [\d.]+C[^LHV]*$/);
  });
});

describe('le placement : le temps travaille', () => {
  const y = (t: number) => hauteurDe(COURBE, t);

  it('il recule deux fois, passe au-dessus et sous son depart, et finit a sa hauteur : aucun gain promis', () => {
    let reculs = 0;
    let recule = false;
    for (const t of TEMPS.slice(1)) {
      const descend = y(t) > y(t - 0.025) + 0.05;
      if (descend && !recule) reculs++;
      recule = descend;
    }
    expect(reculs).toBe(2);
    expect(Math.abs(y(1) - y(0))).toBeLessThan(8);
    expect(Math.max(...TEMPS.map(y))).toBeGreaterThan(y(0) + 10);
    expect(Math.min(...TEMPS.map(y))).toBeLessThan(y(0) - 10);
    // Its end is no summit.
    expect(y(1)).toBeGreaterThan(Math.min(...TEMPS.map(y)) + 10);
  });

  it('il finit en douceur : sa derniere pente n est pas la plus raide', () => {
    const pentes = TEMPS.slice(1).map((t) => y(t - 0.025) - y(t));
    expect(pentes[39]!).toBeGreaterThan(0);
    expect(pentes[39]!).toBeLessThan(0.6 * Math.max(...pentes));
  });

  it('sa ligne et sa lumiere sont celles du champ : de la meme marge a la meme marge', () => {
    const p = points(COURBE);
    expect([p[0]![0], p[p.length - 1]![0]]).toEqual([DE, A]);
    expect(AIRE.startsWith(COURBE)).toBe(true);
    expect(AIRE.endsWith('Z')).toBe(true);
  });
});
