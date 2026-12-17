import { describe, expect, it } from 'vitest';

import { ACCUSER, boutA, JUGER, JUGER_ETROIT, traceDe, type Ligne } from './c-cartes12-lignes';

/** Many places of a line, from its start to its end, in a box as wide as it is high on the page. */
const lieux = (l: Ligne) => Array.from({ length: 101 }, (_, i) => boutA(l, i / 100, 300, 360).lieu);

describe('les deux lignes qui partent de la perte', () => {
  it('chacune est un seul trait souple, sans angle ni droite', () => {
    for (const l of [ACCUSER, JUGER, JUGER_ETROIT]) {
      const d = traceDe(l);
      expect(d.match(/M/g)).toHaveLength(1);
      expect(d).toMatch(/^M[\d.]+ 0C[^LHVZ]+$/);
      // Where two pieces meet, the line keeps its direction.
      l.morceaux.slice(1).forEach(([p], i) => {
        const [, q, vers] = l.morceaux[i]!;
        const entre = [vers[0] - q[0], vers[1] - q[1]] as const;
        const sort = [p[0] - vers[0], p[1] - vers[1]] as const;
        expect(entre[0] * sort[1] - entre[1] * sort[0]).toBeCloseTo(0, 6);
        expect(entre[0] * sort[0] + entre[1] * sort[1]).toBeGreaterThan(0);
      });
    }
  });

  it('chacune part de la perte et finit debout, sur sa colonne', () => {
    expect([ACCUSER.depart, ACCUSER.morceaux.at(-1)![2]]).toEqual([
      [100, 0],
      [0, 100],
    ]);
    expect([JUGER.depart, JUGER.morceaux.at(-1)![2]]).toEqual([
      [0, 0],
      [100, 100],
    ]);
    expect([JUGER_ETROIT.depart, JUGER_ETROIT.morceaux.at(-1)![2]]).toEqual([
      [65, 0],
      [0, 100],
    ]);
    for (const l of [ACCUSER, JUGER, JUGER_ETROIT]) {
      const [, q, vers] = l.morceaux.at(-1)!;
      expect(q[0]).toBe(vers[0]);
    }
  });

  it('elles descendent toujours : jamais une boucle', () => {
    for (const l of [ACCUSER, JUGER, JUGER_ETROIT])
      lieux(l)
        .slice(1)
        .forEach(([, y], i) => expect(y).toBeGreaterThan(lieux(l)[i]![1]));
  });

  it('au telephone, le ruban passe a droite des mots et ne longe pas le bord : il n y touche qu en un lieu', () => {
    // The title ends at a tenth of the box from the right ; « Rien a apprendre », three quarters down, past its middle.
    const a = (y: number) => lieux(JUGER_ETROIT).find((p) => p[1] >= y)![0];
    expect(a(22)).toBeGreaterThan(93);
    expect(a(73)).toBeGreaterThan(78);
    const bord = lieux(JUGER_ETROIT).filter(([x]) => x > 98);
    expect(bord.at(-1)![1] - bord[0]![1]).toBeLessThan(32);
  });

  it('le bout d une ligne : ses deux bouts, hors des bornes, et une vitesse egale sur la page', () => {
    for (const l of [ACCUSER, JUGER, JUGER_ETROIT]) {
      expect(boutA(l, 0, 300, 360)).toEqual({ lieu: l.depart, long: 0 });
      expect(boutA(l, -1, 300, 360)).toEqual(boutA(l, 0, 300, 360));
      const fin = boutA(l, 1, 300, 360);
      expect(fin.lieu[0]).toBeCloseTo(l.morceaux.at(-1)![2][0], 6);
      expect(fin.lieu[1]).toBeCloseTo(100, 6);
      expect(boutA(l, 2, 300, 360)).toEqual(fin);
      expect(boutA(l, 0.25, 300, 360).long).toBeCloseTo(fin.long / 4, 6);
      const pas = lieux(l)
        .slice(1)
        .map(([x, y], i) => {
          const [xa, ya] = lieux(l)[i]!;
          return Math.hypot((x - xa) * 3, (y - ya) * 3.6);
        });
      for (const p of pas) expect(Math.abs(p - fin.long / 100)).toBeLessThan(fin.long / 1000);
    }
  });

  it('une boite qui n a pas encore de taille ne donne jamais un nombre illisible', () => {
    const { lieu, long } = boutA(JUGER_ETROIT, 0.5, 0, 0);
    expect([...lieu, long].every(Number.isFinite)).toBe(true);
  });
});
