import { describe, expect, it } from 'vitest';

import {
  BOUGIES,
  HAUT,
  LARGE,
  NIVEAU,
  ORIGINE,
  debutDe,
  enPc,
  sens,
  traversees,
  xDe,
  yDe,
} from './rayon-ou-ligne';

describe('le petit marché du dessin', () => {
  it('chaque bougie est une bougie : son haut au-dessus de tout, son bas au-dessous', () => {
    for (const x of BOUGIES) {
      expect(x.haut).toBeGreaterThanOrEqual(Math.max(x.ouvre, x.ferme));
      expect(x.bas).toBeLessThanOrEqual(Math.min(x.ouvre, x.ferme));
    }
    // Each candle opens where the previous one closed: one market, no gap.
    BOUGIES.slice(1).forEach((x, i) => expect(x.ouvre).toBe(BOUGIES[i]!.ferme));
    expect(new Set(BOUGIES.map(sens))).toEqual(new Set(['hausse', 'baisse']));
    // The first candle closes under its open, the ninth above: their colour says it.
    expect(sens(BOUGIES[0]!)).toBe('baisse');
    expect(sens(BOUGIES[8]!)).toBe('hausse');
  });

  it('le niveau est le haut de la bougie qui le justifie, le plus haut depuis le creux qui la précède', () => {
    expect(NIVEAU).toBe(BOUGIES[ORIGINE]!.haut);
    const depuis = BOUGIES.slice(7);
    expect(Math.max(...depuis.map((x) => x.haut))).toBe(NIVEAU);
    expect(Math.min(...BOUGIES.slice(0, ORIGINE).map((x) => x.bas))).toBe(BOUGIES[7]!.bas);
  });

  it('à gauche, des bougies plus anciennes traversent le niveau, loin de son point : là, il ne veut rien dire', () => {
    const gauche = traversees().filter((i) => i < ORIGINE - 5);
    expect(gauche.length).toBeGreaterThanOrEqual(3);
  });

  it('à droite, le prix revient au niveau sans le franchir, puis se retourne dessous', () => {
    const apres = BOUGIES.slice(ORIGINE + 1);
    expect(apres.every((x) => x.haut < NIVEAU && x.ferme < NIVEAU)).toBe(true);
    const retour = BOUGIES.findIndex((x, i) => i > ORIGINE + 5 && NIVEAU - x.haut <= 0.2);
    expect(retour).toBeGreaterThan(ORIGINE + 5);
    expect(BOUGIES[retour + 1]!.ferme).toBeLessThan(BOUGIES[retour]!.ferme);
    expect(traversees().filter((i) => i > ORIGINE)).toEqual([]);
  });

  it('traversees juge le niveau donné, bord exclu', () => {
    expect(traversees([{ ouvre: 1, haut: 2, bas: 0, ferme: 1 }], 2)).toEqual([]);
    expect(traversees([{ ouvre: 1, haut: 2, bas: 0, ferme: 1 }], 1)).toEqual([0]);
  });
});

describe('la place des choses', () => {
  it('les bougies vont de bord à bord, le plus haut en haut, le plus bas en bas, dans la boîte', () => {
    expect(xDe(0)).toBeGreaterThan(0);
    expect(xDe(BOUGIES.length - 1)).toBeLessThan(LARGE);
    const hauts = BOUGIES.map((x) => yDe(x.haut));
    const bas = BOUGIES.map((x) => yDe(x.bas));
    expect(Math.min(...hauts)).toBeGreaterThan(0);
    expect(Math.max(...bas)).toBeLessThan(HAUT);
    expect(yDe(NIVEAU)).toBeLessThan(yDe(NIVEAU - 1));
  });

  it('la ligne part du bord gauche, le rayon du milieu de la bougie qui le justifie', () => {
    expect(debutDe('ligne')).toBe(0);
    expect(debutDe('rayon')).toBe(enPc(xDe(ORIGINE), LARGE));
    expect(debutDe('rayon')).toBeGreaterThan(45);
    expect(debutDe('rayon')).toBeLessThan(60);
  });
});
