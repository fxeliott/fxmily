import { describe, expect, it } from 'vitest';

import {
  dessinDe,
  finie,
  ligneFaible,
  marcheAComparer,
  MAX,
  prochaine,
  sait,
  SORTES,
  TAILLES,
  type MarcheAComparer,
  type Reponse,
  type Vu,
} from './compare-les-poussees';

const PAIRES: readonly Reponse[] = TAILLES.flatMap((taille) =>
  SORTES.map((forme) => ({ taille, forme })),
);
const GRAINES = Array.from({ length: 150 }, (_, i) => i * 7919 + 5);
const TOUS = PAIRES.flatMap((p) => GRAINES.map((g) => [p, g, marcheAComparer(p, g)] as const));

/**
 * A second reader, who knows nothing of how the market was made: he reads the closes alone. A move turns when the price
 * gives back more than an eighth of the whole market ; the pushes are the moves of the camp that gains ground in the end.
 */
function relire(m: MarcheAComparer) {
  const prix = [m.cours[0]!.ouvre, ...m.cours.map((c) => c.ferme)];
  const seuil = (Math.max(...prix) - Math.min(...prix)) * 0.12;
  const bouts = [0];
  let sens = Math.sign(prix[1]! - prix[0]!);
  let extreme = 1;
  for (let i = 2; i < prix.length; i++) {
    if ((prix[i]! - prix[extreme]!) * sens > 0) extreme = i;
    else if (Math.abs(prix[i]! - prix[extreme]!) > seuil) {
      bouts.push(extreme);
      sens = -sens;
      extreme = i;
    }
  }
  bouts.push(extreme);
  const jambes = bouts
    .slice(1)
    .map((b, i) => ({ de: bouts[i]!, a: b, t: prix[b]! - prix[bouts[i]!]! }));
  const dernier = Math.sign(jambes.at(-1)!.t);
  const poussees = jambes.filter((j) => Math.sign(j.t) === dernier);
  const tailles = poussees.map((j) => Math.abs(j.t));
  const contre = poussees.map(
    (j) => m.cours.slice(j.de, j.a).filter((c) => Math.sign(c.ferme - c.ouvre) === -dernier).length,
  );
  const [un, deux, trois] = tailles as [number, number, number];
  const taille =
    Math.max(...tailles) / Math.min(...tailles) < 1.1
      ? 'egales'
      : un > deux && deux > trois
        ? 'moins'
        : un < deux && deux < trois
          ? 'plus'
          : 'rien';
  return {
    n: poussees.length,
    taille,
    forme: contre.some((c) => c > 0) ? 'structurees' : 'directes',
    contre,
    camp: dernier > 0 ? 'acheteurs' : 'vendeurs',
  };
}

describe('three pushes to compare', () => {
  it('a second reader, from the closes alone, finds three pushes and gives the same two answers, every time', () => {
    for (const [p, g, m] of TOUS) {
      const lu = relire(m);
      const ici = `${p.taille} ${p.forme} seed ${g}`;
      expect(lu.n, ici).toBe(3);
      expect(lu.taille, ici).toBe(p.taille);
      expect(lu.forme, ici).toBe(p.forme);
      expect(lu.contre, ici).toEqual(p.forme === 'directes' ? [0, 0, 0] : [0, 1, 2]);
      expect(lu.camp, ici).toBe(m.camp);
    }
  });

  it('the size is written as it is drawn, and a smaller one is smaller by a step the eye sees', () => {
    for (const [p, g, m] of TOUS) {
      for (const x of m.poussees) {
        expect(Math.abs(x.fin - x.depart), `seed ${g}`).toBeCloseTo(x.pips, 9);
        expect(m.cours[x.a]!.ferme).toBeCloseTo(x.fin, 9);
        expect(m.cours[x.de]!.ouvre).toBeCloseTo(x.depart, 9);
      }
      const [a, b, c] = m.poussees.map((x) => x.pips) as [number, number, number];
      if (p.taille === 'moins') expect(Math.max(b / a, c / b)).toBeLessThan(0.8);
      if (p.taille === 'plus') expect(Math.max(a / b, b / c)).toBeLessThan(0.8);
      if (p.taille === 'egales')
        expect(Math.min(a, b, c) / Math.max(a, b, c)).toBeGreaterThan(0.93);
    }
  });

  it('the size never tells the shape, nor the camp, and the two camps come as often', () => {
    const ventes = TOUS.filter(([, , m]) => m.camp === 'vendeurs').length;
    expect(ventes / TOUS.length).toBeGreaterThan(0.4);
    expect(ventes / TOUS.length).toBeLessThan(0.6);
    // The same seed gives the same sizes whatever the shape.
    for (const g of GRAINES.slice(0, 20))
      expect(marcheAComparer({ taille: 'moins', forme: 'directes' }, g).camp).toBe(
        marcheAComparer({ taille: 'plus', forme: 'structurees' }, g).camp,
      );
  });

  it('everything stays inside the box, the measure of the first push too', () => {
    for (const [, g, m] of TOUS) {
      const d = dessinDe(m);
      for (const b of d.bougies) {
        expect(b.haut, `seed ${g}`).toBeGreaterThan(0);
        expect(b.bas).toBeLessThan(100);
        expect(b.x - d.pas / 2).toBeGreaterThan(0);
        expect(b.x + d.pas / 2).toBeLessThan(100);
      }
      for (const p of d.poussees) {
        expect(p.gauche).toBeGreaterThan(0);
        expect(p.haut).toBeLessThan(p.bas);
      }
      // A measure never lies on the candles of another push.
      expect(d.poussees[0]!.x).toBeLessThan(d.poussees[1]!.gauche);
      expect(d.poussees[1]!.x).toBeLessThan(d.poussees[2]!.gauche);
    }
  });
});

describe('the session', () => {
  const vu = (j: Reponse, d: Partial<Reponse> = {}): Vu => ({ juste: j, dite: { ...j, ...d } });
  const A = PAIRES[0]!;
  const B = PAIRES[3]!;

  it('three in a row, both lines right, and he has it ; one line wrong starts again', () => {
    expect(sait([vu(A), vu(B)])).toBe(false);
    expect(sait([vu(A, { taille: 'plus' }), vu(A), vu(B), vu(A)])).toBe(true);
    expect(sait([vu(A), vu(B), vu(A, { forme: 'structurees' })])).toBe(false);
    const jamais = Array.from({ length: MAX }, () => vu(A, { taille: 'plus' }));
    expect(finie(jamais.slice(1))).toBe(false);
    expect(finie(jamais)).toBe(true);
    expect(sait(jamais)).toBe(false);
  });

  it('names the line he misses most, or none', () => {
    expect(ligneFaible([vu(A), vu(B)])).toBeNull();
    expect(ligneFaible([vu(A, { forme: 'structurees' }), vu(B)])).toBe('forme');
    expect(ligneFaible([vu(A, { taille: 'plus' }), vu(B, { forme: 'directes' })])).toBe('taille');
  });

  it('never asks the same pair twice in a row, can ask each of the others, and goes back to what he misses', () => {
    const compte = (vus: readonly Vu[]) => {
      const c = new Map<string, number>();
      for (let i = 0; i < 2000; i++) {
        const p = prochaine(vus, i / 2000);
        const cle = `${p.taille} ${p.forme}`;
        c.set(cle, (c.get(cle) ?? 0) + 1);
      }
      return c;
    };
    const libre = compte([vu(A)]);
    expect(libre.has(`${A.taille} ${A.forme}`)).toBe(false);
    expect(libre.size).toBe(5);
    const rate = compte([
      vu({ taille: 'plus', forme: 'structurees' }, { taille: 'egales' }),
      vu(A),
    ]);
    expect(rate.get('plus directes')!).toBeGreaterThan(1.5 * rate.get('egales directes')!);
    expect(prochaine([], 0)).toEqual(PAIRES[0]);
    expect(prochaine([], 1)).toEqual(PAIRES.at(-1));
  });
});
