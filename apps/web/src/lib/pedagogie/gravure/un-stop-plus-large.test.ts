import { describe, expect, it } from 'vitest';

import {
  BOUGIES,
  COTES,
  DISTANCE,
  ENTREE,
  FOIS_MECHES,
  FOIS_ZONE,
  PLUS_HAUT,
  RISQUE_MECHES,
  RISQUE_ZONE,
  SORTIE,
  X_ENTREE,
  ZONE,
  audessus,
  places,
  reste,
  risque,
} from './un-stop-plus-large';

const fermes = BOUGIES.map((b) => 100 - b.ferme);
const tiennent = (r: number) =>
  places(r)
    .slice(1)
    .filter((p) => p >= SORTIE.haut - 1e-9).length;

describe('un stop plus large', () => {
  it('la zone est bornee par les clotures du retournement dessine, et le prix en est parti', () => {
    expect([fermes[0], fermes[1]]).toEqual([ZONE.haut, ZONE.bas]);
    expect(Math.min(...fermes.slice(2, 5))).toBeLessThan(ZONE.bas - 20);
  });

  it('le premier stop est au dessus des meches du retour, encore dans la zone ; le second est au dessus de toute la zone', () => {
    expect(ENTREE + RISQUE_MECHES).toBeGreaterThan(PLUS_HAUT);
    expect(ENTREE + RISQUE_MECHES).toBeLessThan(ZONE.haut);
    expect(ENTREE + RISQUE_ZONE).toBeGreaterThan(ZONE.haut);
    expect(ENTREE + RISQUE_ZONE).toBeGreaterThan(Math.max(...BOUGIES.map((b) => 100 - b.haut)));
    expect(PLUS_HAUT).toBeGreaterThan(ZONE.bas);
  });

  it('l entree est la derniere cloture, sous la zone, une vente', () => {
    expect(fermes[fermes.length - 1]).toBe(ENTREE);
    expect(ENTREE).toBeLessThan(ZONE.bas);
    expect(SORTIE.haut).toBeLessThan(ENTREE);
  });

  it('le risque tient moins de fois dans la meme distance quand le stop est plus large', () => {
    expect([tiennent(RISQUE_MECHES), tiennent(RISQUE_ZONE)]).toEqual([FOIS_MECHES, FOIS_ZONE]);
    expect(FOIS_ZONE).toBeLessThan(FOIS_MECHES);
    expect(places(RISQUE_MECHES)[FOIS_MECHES]).toBeCloseTo(SORTIE.haut, 6);
    expect(places(RISQUE_ZONE)[FOIS_ZONE]).toBeCloseTo(SORTIE.haut, 6);
    expect([risque(0), risque(1)]).toEqual([RISQUE_MECHES, RISQUE_ZONE]);
  });

  it('chaque fois a la hauteur du risque, a partir de l entree, sans trou', () => {
    for (const r of [RISQUE_MECHES, 20, RISQUE_ZONE]) {
      const [stop, ...p] = places(r);
      expect(stop! - ENTREE).toBeCloseTo(r, 6);
      [ENTREE, ...p].slice(0, -1).forEach((de, k) => expect(de - p[k]!).toBeCloseTo(r, 6));
    }
  });

  it('la sortie est une zone, jamais un trait ; la derniere fois s eteint a son bord, jamais dedans', () => {
    expect(SORTIE.haut - SORTIE.bas).toBeGreaterThan(10);
    expect(DISTANCE).toBe(ENTREE - SORTIE.haut);
    expect(reste(RISQUE_MECHES)).toBe(1);
    expect(reste(risque(0.03))).toBeLessThan(1);
    expect(reste(RISQUE_ZONE)).toBe(0);
    for (let k = 0; k <= 100; k++) {
      const r = risque(k / 100);
      if (reste(r) > 0) expect(SORTIE.haut - places(r)[FOIS_MECHES]!).toBeLessThan(1.5);
    }
  });

  it('le stop n est au dessus de toute la zone qu une fois au dessus d elle', () => {
    expect([audessus(RISQUE_MECHES), audessus(ZONE.haut - ENTREE)]).toEqual([0, 0]);
    expect(audessus(RISQUE_ZONE)).toBe(1);
  });

  it('les deux mesures sont apres le marche, cote a cote, dans le champ', () => {
    expect(COTES.meches).toBeGreaterThan(X_ENTREE + 4);
    expect(COTES.zone).toBeGreaterThan(COTES.meches + 8);
    expect(COTES.zone).toBeLessThan(97);
  });

  it('le retour a une structure : le prix est refuse plusieurs fois dans la zone avant l entree', () => {
    const c = BOUGIES.slice(5).map((b) => b.ouvre - b.ferme);
    expect(c.slice(1).filter((v, k) => v > 0 !== c[k]! > 0).length).toBeGreaterThanOrEqual(3);
  });
});
