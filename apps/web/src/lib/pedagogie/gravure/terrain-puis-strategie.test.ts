import { describe, expect, it } from 'vitest';

import { hauteurDe } from '../lumiere';
import {
  BOUGIES,
  BOUTS,
  CONFIRMATIONS,
  CONFIRMENT,
  FLOU,
  PAS,
  X0,
  X_BOUTS,
  X_FIN,
  luA,
  prix,
} from './terrain-puis-strategie';

const fermes = BOUGIES.map((b) => 100 - b.ferme);

describe('comprendre, puis la strategie', () => {
  it('le marche baisse, ralentit, puis se retourne', () => {
    const creux = fermes.indexOf(Math.min(...fermes));
    expect(creux).toBeGreaterThan(5);
    expect(fermes[0]! - fermes[creux]!).toBeGreaterThan(30);
    expect(fermes[1]! - fermes[0]!).toBeLessThan(fermes[creux]! - fermes[creux - 1]!);
    expect(fermes[fermes.length - 1]! - fermes[creux]!).toBeGreaterThan(25);
  });

  it('chaque confirmation est posee sur sa bougie : le bout d une meche, ou une cloture', () => {
    const [m, r, e] = [CONFIRMENT.meche, CONFIRMENT.recul, CONFIRMENT.engagement].map(
      (k) => BOUGIES[k]!,
    );
    expect(CONFIRMATIONS).toEqual([
      [m!.x, m!.bas],
      [r!.x, r!.bas],
      [e!.x, e!.ferme],
    ]);
  });

  it('la meche du bas est la plus basse, le recul ne va pas plus bas, l engagement ferme au dessus du sommet d avant', () => {
    const bas = BOUGIES.map((b) => 100 - b.bas);
    expect(bas[CONFIRMENT.meche]).toBe(Math.min(...bas));
    expect(bas[CONFIRMENT.recul]!).toBeGreaterThan(bas[CONFIRMENT.meche]! + 10);
    expect(bas[CONFIRMENT.recul]).toBe(Math.min(...bas.slice(14)));
    const avant = Math.max(
      ...BOUGIES.slice(CONFIRMENT.meche, CONFIRMENT.engagement).map((b) => 100 - b.haut),
    );
    expect(fermes[CONFIRMENT.engagement]!).toBeGreaterThan(avant);
  });

  it('le recul a une structure : plusieurs bougies, dans les deux sens', () => {
    const recul = BOUGIES.slice(15, CONFIRMENT.recul);
    const hausses = recul.filter((b) => b.ferme < b.ouvre).length;
    expect(recul.length).toBeGreaterThanOrEqual(4);
    expect(hausses).toBeGreaterThan(0);
    expect(hausses).toBeLessThan(recul.length);
  });

  it('une confirmation ne vient qu apres que sa bougie est lue, et elles viennent l une apres l autre', () => {
    const x = CONFIRMATIONS.map((c) => c[0]);
    expect([...x].sort((a, b) => a - b)).toEqual(x);
    x.forEach((v) => expect(luA(v)).toBeGreaterThan(v + PAS / 2));
  });

  it('apres l engagement le prix ne paie personne', () => {
    const suite = fermes.slice(CONFIRMENT.engagement + 1);
    for (const f of suite) expect(f).toBeLessThanOrEqual(fermes[CONFIRMENT.engagement]!);
    for (const f of suite) expect(f).toBeGreaterThan(fermes[CONFIRMENT.recul]!);
    expect(suite.length).toBeGreaterThanOrEqual(5);
  });

  it('les deux bouts sont sous le marche, loin du dernier prix, et viennent quand tout est dit', () => {
    expect(BOUTS.length).toBe(2);
    const bas = Math.max(...BOUGIES.filter((b) => b.x > 58).map((b) => b.bas));
    for (const y of BOUTS) expect(y).toBeGreaterThan(bas + 12);
    expect(BOUTS[1]).toBeLessThan(96);
    expect(X_BOUTS).toBeGreaterThan(luA(CONFIRMATIONS[2]![0]));
  });

  it('la main a du marche a lire presque jusqu au bout', () => {
    expect(X_FIN).toBeGreaterThan(88);
    expect(prix(X_FIN)).toBe(BOUGIES[BOUGIES.length - 1]!.ferme);
  });

  it('le marche pas encore lu est un seul fil, qui en suit le sens sans ses bougies', () => {
    expect(FLOU.startsWith('M')).toBe(true);
    expect(FLOU.split('M').length).toBe(2);
    expect(FLOU.split('C').length - 1).toBeLessThan(BOUGIES.length / 2);
    const de = X0 - PAS / 2;
    for (const b of BOUGIES) {
      const ecart = hauteurDe(FLOU, (b.x - de) / (X_FIN - de)) - prix(b.x);
      expect([b.x, Math.abs(ecart) < 9]).toEqual([b.x, true]);
    }
  });
});
