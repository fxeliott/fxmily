import { describe, expect, it } from 'vitest';

import {
  BOUGIES,
  COLONNES,
  COURT,
  COURTES,
  ENTREE,
  LARGE,
  RISQUE,
  X_ENTREE,
  ZONE,
  perles,
  positionA,
  yPerle,
  yStop,
} from './meme-risque-deux-stops';

const INSTANTS = Array.from({ length: 201 }, (_, k) => k / 200);
const cle = (p: readonly (readonly [number, number])[]) =>
  [...new Set(p.map(([c, r]) => `${c.toFixed(2)} ${r.toFixed(2)}`))].sort();
/** A whole layout: so many side by side, so many rows. */
const grille = (colonnes: number, rangs: number) =>
  Array.from(
    { length: colonnes * rangs },
    (_, k) => [k % colonnes, Math.floor(k / colonnes)] as const,
  );

describe('un meme risque, deux stops', () => {
  it('le risque ne change jamais : la distance du stop fois la taille, a chaque instant', () => {
    for (const t of INSTANTS) {
      const { rangs, taille } = positionA(t);
      expect(rangs * taille).toBeCloseTo(RISQUE, 6);
      expect(perles(rangs).length).toBe(RISQUE);
    }
    expect(COURTES.length).toBe(RISQUE);
  });

  it('les memes perles, rangees par chaque stop : six de front, puis quatre, trois, deux', () => {
    expect(cle(COURTES)).toEqual(cle(grille(6, 2)));
    expect(cle(perles(3))).toEqual(cle(grille(4, 3)));
    expect(cle(perles(4))).toEqual(cle(grille(3, 4)));
    expect(cle(perles(6))).toEqual(cle(grille(2, 6)));
  });

  it('une perle glisse, elle ne saute jamais, et aucune ne passe sous le stop', () => {
    let avant = perles(LARGE.de);
    for (const t of INSTANTS) {
      const { rangs } = positionA(t);
      const la = perles(rangs);
      la.forEach(([c, r], k) => {
        expect(Math.hypot(c - avant[k]![0], r - avant[k]![1])).toBeLessThan(0.3);
        expect(r).toBeLessThanOrEqual(rangs - 1 + 1e-9);
        expect(yPerle(r)).toBeLessThan(yStop(rangs));
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(3);
      });
      avant = la;
    }
  });

  it('des le premier instant le stop de droite est deja plus large : son nom ne ment jamais', () => {
    expect(positionA(0).rangs).toBeGreaterThan(COURT * 1.2);
    expect(positionA(0).taille).toBeLessThan((RISQUE / COURT) * 0.85);
    expect(positionA(1).rangs).toBe(LARGE.a);
  });

  it('plus le stop s eloigne, plus la taille est petite', () => {
    for (let k = 1; k < INSTANTS.length; k++) {
      const [avant, apres] = [positionA(INSTANTS[k - 1]!), positionA(INSTANTS[k]!)];
      expect(apres.rangs).toBeGreaterThan(avant.rangs);
      expect(apres.taille).toBeLessThan(avant.taille);
    }
  });

  it('la meme zone pour les deux : l entree dedans, chaque stop dessous, et rien ne sort du champ', () => {
    expect(ENTREE).toBeLessThan(ZONE.haut);
    expect(ENTREE).toBeGreaterThan(ZONE.bas);
    for (const rangs of [COURT, LARGE.de, LARGE.a]) {
      expect(yStop(rangs)).toBeGreaterThan(100 - ZONE.bas);
      expect(yStop(rangs)).toBeLessThan(90);
    }
    expect(COLONNES.court).toBeGreaterThan(X_ENTREE + 4);
    expect(COLONNES.large - COLONNES.court).toBeGreaterThan(6 * 4.4 + 4);
  });

  it('l entree vient apres un retournement : le prix est refuse deux fois dans la zone, la seconde moins bas', () => {
    const bas = BOUGIES.map((b) => 100 - b.bas);
    const creux = bas.filter(
      (v, k) => v < (bas[k - 1] ?? -1) && v < (bas[k + 1] ?? 999) && v < ZONE.haut,
    );
    expect(creux.length).toBe(2);
    expect(creux[1]!).toBeGreaterThan(creux[0]!);
    for (const v of creux) {
      expect(v).toBeLessThan(ENTREE);
      expect(v).toBeGreaterThan(ZONE.bas);
    }
    expect(100 - BOUGIES.at(-1)!.ferme).toBe(ENTREE);
  });
});
