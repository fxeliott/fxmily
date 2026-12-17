import { describe, expect, it } from 'vitest';

import { mecheDe, sens, type Bougie } from './b-carte5-bougie';
import {
  APRES,
  AVANT,
  CHAMP,
  ENTREE,
  momentDe,
  PERTE,
  PETITE,
  petitePerte,
  prixAvant,
  prixDuTrade,
  RANG_ENTREE,
  STOP,
  TRADE,
} from './c-cartes12-bougies';

/** The places a curve goes through: its start, then the end of each of its pieces. */
const lieux = (d: string) => {
  const v = (d.match(/-?[0-9.]+/g) ?? []).map(Number);
  const out: [number, number][] = [[v[0]!, v[1]!]];
  for (let i = 2; i + 5 < v.length; i += 6) out.push([v[i + 4]!, v[i + 5]!]);
  return out;
};

describe('le trade perdu de la carte 1', () => {
  it('chaque bougie ouvre ou la precedente a ferme, jusque dans la suite du marche', () => {
    const toutes = [...TRADE, ...APRES];
    toutes.slice(1).forEach((b, i) => expect(b.ouvre).toBe(toutes[i]!.ferme));
  });

  it('avant son entree le prix va de cloture en cloture, et arrive juste a son entree', () => {
    for (let k = 0; k <= RANG_ENTREE; k++)
      expect(prixAvant(k / RANG_ENTREE)).toBeCloseTo(TRADE[k]!.ferme, 6);
    expect(prixAvant(1)).toBe(ENTREE.y);
    expect([prixAvant(-1), prixAvant(2)]).toEqual([prixAvant(0), ENTREE.y]);
    // It starts at the first candle, by the left edge of the plate, where the hand does.
    expect(ENTREE.x + AVANT * (PERTE - ENTREE.x)).toBe(TRADE[0]!.x);
  });

  it('une meche n est jamais plus courte que son corps', () => {
    for (const b of [...TRADE, ...APRES]) {
      expect(b.haut).toBeLessThanOrEqual(Math.min(b.ouvre, b.ferme));
      expect(b.bas).toBeGreaterThanOrEqual(Math.max(b.ouvre, b.ferme));
    }
  });

  it('il entre a la cloture d une bougie de son trade, au prix de son entree', () => {
    expect(TRADE[RANG_ENTREE]!.x).toBe(ENTREE.x);
    expect(TRADE[RANG_ENTREE]!.ferme).toBe(ENTREE.y);
  });

  it('la meche de la derniere bougie touche le stop, et elle est la seule', () => {
    const touche = TRADE.filter((b) => b.bas >= STOP);
    expect(touche.map((b) => b.x)).toEqual([PERTE]);
    expect(touche[0]!.bas).toBe(STOP);
    expect(touche[0]!.ferme).toBeLessThan(STOP);
  });

  it('apres la perte, le marche reste a plat autour du stop : il ne donne raison a personne', () => {
    expect(APRES[0]!.x).toBeGreaterThan(PERTE);
    for (const b of APRES) {
      expect(Math.abs(b.ferme - STOP)).toBeLessThan((STOP - ENTREE.y) / 4);
      expect(b.bas).toBeLessThan(STOP + (STOP - ENTREE.y) / 4);
      expect(b.haut).toBeGreaterThan(ENTREE.y + (STOP - ENTREE.y) / 2);
    }
    expect(APRES.some((b) => b.ferme > STOP)).toBe(true);
    expect(APRES.some((b) => b.ferme < STOP)).toBe(true);
    expect(Math.abs(APRES.at(-1)!.ferme - APRES[0]!.ouvre)).toBeLessThan(10);
  });

  it('tout tient dans la planche', () => {
    for (const b of [...TRADE, ...APRES]) {
      expect(b.haut).toBeGreaterThanOrEqual(0);
      expect(b.bas).toBeLessThanOrEqual(CHAMP.hauteur);
      expect(b.x).toBeLessThan(CHAMP.largeur);
    }
  });

  it('la marque part de son entree, suit chaque cloture et finit sur son stop', () => {
    const vecues = TRADE.slice(RANG_ENTREE + 1);
    expect([prixDuTrade(0), prixDuTrade(-1)]).toEqual([ENTREE.y, ENTREE.y]);
    expect([prixDuTrade(1), prixDuTrade(9)]).toEqual([STOP, STOP]);
    vecues.slice(0, -1).forEach((b, i) => {
      const { de, duree } = momentDe(i);
      expect(prixDuTrade(de + duree)).toBeCloseTo(b.ferme, 6);
    });
  });

  it('une bougie se fait pendant que la marque la traverse : elles se suivent, la derniere finit sur le stop', () => {
    const n = TRADE.length - RANG_ENTREE - 1;
    for (let i = 0; i < n; i++) {
      const { de, duree } = momentDe(i);
      expect(de).toBeLessThan((i + 1) / n);
      expect(de + duree).toBeGreaterThanOrEqual((i + 1) / n);
      if (i > 0) expect(de).toBeCloseTo(momentDe(i - 1).de + momentDe(i - 1).duree, 9);
    }
    expect(momentDe(n - 1).de + momentDe(n - 1).duree).toBe(1);
  });
});

describe('la bougie, la meme aux deux cartes', () => {
  const baisse: Bougie = { x: 100, ouvre: 20, ferme: 60, haut: 10, bas: 70 };
  const hausse: Bougie = { x: 100, ouvre: 60, ferme: 20, haut: 10, bas: 70 };

  it('le sens d une bougie est sa cloture contre son ouverture', () => {
    expect([sens(hausse), sens(baisse)]).toEqual(['hausse', 'baisse']);
  });

  it('la meche ne traverse jamais le corps', () => {
    expect(mecheDe(baisse)).toBe('M100 10V20M100 60V70');
    expect(mecheDe(hausse)).toBe('M100 10V20M100 60V70');
  });
});

describe('la meme perte, dessinee deux fois en petit', () => {
  it('la meme chute des deux cotes, de l entree au stop, jamais plus haut que l entree de plus de 3', () => {
    const [suivi, ecart] = [petitePerte('suivi'), petitePerte('ecart')];
    expect(ecart.chute).toBe(suivi.chute);
    const places = lieux(suivi.chute);
    expect(places[0]![1]).toBe(PETITE.entree);
    expect(places.at(-1)).toEqual([PETITE.perte, PETITE.stop]);
    for (const [, y] of places) expect(y).toBeGreaterThan(PETITE.entree - 3);
    expect(suivi.chute).not.toContain('L');
  });

  it('ce qu il acceptait de perdre est entre sa chute et son stop, et se referme en pointe sur le stop, des deux cotes', () => {
    const [suivi, ecart] = [petitePerte('suivi'), petitePerte('ecart')];
    expect(ecart.enjeu).toBe(suivi.enjeu);
    expect(suivi.enjeu.startsWith(suivi.chute)).toBe(true);
    expect(suivi.enjeu).toMatch(
      new RegExp(`L${PETITE.perte} ${PETITE.stop}L${PETITE.depart} ${PETITE.stop}Z$`),
    );
  });

  it('plan suivi : le trait s arrete net sur le stop, rien au dela', () => {
    const d = petitePerte('suivi');
    expect([d.suite, d.trop]).toEqual(['', '']);
    expect(d.bout).toEqual([PETITE.perte, PETITE.stop]);
    expect(Math.max(...lieux(d.chute).map(([, y]) => y))).toBe(PETITE.stop);
  });

  it('ecart au plan : le trait repart du stop, finit bien plus bas, et tout ce qui depasse a son ombre', () => {
    const d = petitePerte('ecart');
    expect(lieux(d.suite)[0]).toEqual([PETITE.perte, PETITE.stop]);
    expect(d.bout).toEqual(lieux(d.suite).at(-1));
    expect(d.bout[1]).toBeGreaterThan(PETITE.stop + 12);
    expect(d.bout[1]).toBeLessThanOrEqual(PETITE.hauteur);
    expect(d.bout[0]).toBeLessThanOrEqual(PETITE.largeur);
    expect(d.trop.startsWith(d.suite)).toBe(true);
    expect(d.trop).toMatch(
      new RegExp(`L${d.bout[0]} ${PETITE.stop}L${PETITE.perte} ${PETITE.stop}Z$`),
    );
  });
});
