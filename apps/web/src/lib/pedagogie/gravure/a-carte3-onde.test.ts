import { describe, expect, it } from 'vitest';

import { DEMI, faisceau, FIL, FILS, force, largeur, LONG, perdu, voile } from './a-carte3-onde';

/** The points a line goes through, in the units of its box. */
const points = (d: string) =>
  d
    .split(/[MC]/)
    .slice(1)
    .map((m) => m.trim().split(/\s+/).slice(-2).map(Number) as [number, number]);
const TRONCONS = [0, 1, 2];
const fil = (i: number) => points(faisceau(i, 3)[FIL]!);

describe('la chaine, un fil qui s ouvre', () => {
  it('elle part d un seul fil et s ouvre de maillon en maillon, sans un noeud : jamais plus etroite plus bas', () => {
    const larges = Array.from({ length: 31 }, (_, k) => largeur(k / 30));
    expect(larges[0]!).toBeLessThan(1.5);
    larges.slice(1).forEach((l, k) => expect(l).toBeGreaterThan(larges[k]!));
    expect(larges[30]!).toBeGreaterThan(12 * larges[0]!);
  });

  it('la force grandit jusque pres du bout, puis elle cede : le dernier maillon n est pas le plus fort', () => {
    const forces = Array.from({ length: 41 }, (_, k) => force(k / 40));
    const sommet = forces.indexOf(Math.max(...forces));
    expect(sommet / 40).toBeGreaterThan(0.75);
    expect(sommet / 40).toBeLessThan(0.95);
    forces.slice(1, sommet + 1).forEach((f, k) => expect(f).toBeGreaterThanOrEqual(forces[k]!));
    expect(force(1)).toBeLessThan(0.85 * forces[sommet]!);
    expect(forces[0]! > 0 && forces[0]! < 0.2).toBe(true);
    expect([force(-1), force(2)]).toEqual([force(0), force(1)]);
  });

  it('de troncon en troncon elle bat plus large et plus serre, sans sortir de sa boite', () => {
    const chemin = TRONCONS.map((i) =>
      fil(i)
        .slice(1)
        .reduce((s, [x], k) => s + Math.abs(x - fil(i)[k]![0]), 0),
    );
    expect(chemin[1]!).toBeGreaterThan(1.5 * chemin[0]!);
    expect(chemin[2]!).toBeGreaterThan(1.5 * chemin[1]!);
    for (const i of TRONCONS)
      for (const d of faisceau(i, 3))
        for (const [x] of points(d)) expect(Math.abs(x)).toBeLessThanOrEqual(DEMI);
  });

  it('deux troncons se rejoignent sans angle : chaque ligne y est droite, quelle que soit la place de chacun', () => {
    for (const i of [0, 1])
      FILS.forEach((_, k) => {
        const [haut, bas] = [points(faisceau(i, 3)[k]!), points(faisceau(i + 1, 3)[k]!)];
        expect(haut.at(-1)![0]).toBeCloseTo(bas[0]![0], 1);
        expect(Math.abs(haut.at(-1)![0] - haut.at(-2)![0])).toBeLessThan(0.7);
        expect(Math.abs(bas[1]![0] - bas[0]![0])).toBeLessThan(0.7);
      });
    expect(fil(0)[0]).toEqual([0, 0]);
    for (const i of TRONCONS) expect(fil(i).at(-1)![1]).toBe(LONG);
  });

  it('sous la main tout est serre sur l axe, et rien n est trace plus loin', () => {
    for (const u of [0.2, 0.5, 0.93])
      for (const d of faisceau(2, 3, u, 0.39)) {
        const p = points(d);
        expect(Math.abs(p.at(-1)![0])).toBeLessThan(0.01);
        expect(p.at(-1)![1]).toBeCloseTo(u * LONG, 1);
        expect(Math.max(...p.map(([, y]) => y))).toBe(p.at(-1)![1]);
      }
  });

  it('la main qui vient de passer un maillon serre encore des deux cotes : rien ne saute a son passage', () => {
    FILS.forEach((_, k) => {
      const haut = points(faisceau(1, 3, 1.1, 0.39)[k]!).at(-1)!;
      const bas = points(faisceau(2, 3, 0.1, 0.39)[k]!)[0]!;
      expect(haut[0]).toBeCloseTo(bas[0], 1);
    });
    // Once it is far enough, the stretch is whole.
    expect(faisceau(1, 3, 1.4, 0.39)).toEqual(faisceau(1, 3));
  });

  it('elle suit la main sans saut : un pas de plus ne la deplace presque pas', () => {
    for (let u = 0.1; u < 0.99; u += 0.01)
      FILS.forEach((_, k) => {
        const [a, b] = [u, u + 0.004].map((v) => points(faisceau(2, 3, v, 0.39)[k]!));
        for (let n = 0; n < Math.min(a!.length, b!.length) - 1; n++)
          expect(Math.abs(a![n]![0] - b![n]![0])).toBeLessThan(1.5);
      });
  });

  it('passe le dernier maillon elle s ouvre encore, des deux cotes, et ne revient pas : la force se perd', () => {
    const p = perdu().map(points);
    FILS.forEach((_, k) => {
      const dernier = points(faisceau(2, 3)[k]!).at(-1)!;
      expect(p[k]![0]![0]).toBeCloseTo(dernier[0], 1);
    });
    const bord = (k: number) => p[k]!.at(-1)![0];
    expect(bord(0)).toBeLessThan(-18);
    expect(bord(4)).toBeGreaterThan(18);
    for (const l of p) for (const [x] of l) expect(Math.abs(x)).toBeLessThan(31);
  });

  it('un corps est ferme, entre ses deux bords ; sans ligne il n y a pas de corps', () => {
    for (const rang of [0, 1] as const) {
      const d = voile(faisceau(1, 3), rang);
      expect(d).toMatch(/^M[^Z]*Z$/);
      expect(d.startsWith(faisceau(1, 3)[rang]!)).toBe(true);
      const premier = faisceau(1, 3)[4 - rang]!.slice(1).split('C')[0]!;
      expect(d.slice(0, -1).endsWith(premier)).toBe(true);
    }
    expect(voile(faisceau(1, 3), 0)).not.toBe(voile(faisceau(1, 3), 1));
    expect(voile(faisceau(1, 3, 0), 0)).toBe('');
    expect(voile([], 0)).toBe('');
  });

  it('avant elle, rien ; une part hors bornes est ramenee ; aucun nombre illisible, meme sur un seul troncon', () => {
    expect([...faisceau(0, 3, 0), ...faisceau(0, 3, -1)].join('')).toBe('');
    expect(faisceau(0, 3, 2)).toEqual(faisceau(0, 3));
    for (const total of [0, 1, 2])
      for (const d of [...faisceau(0, total), ...perdu()]) expect(d).not.toMatch(/NaN|Infinity/);
  });
});
