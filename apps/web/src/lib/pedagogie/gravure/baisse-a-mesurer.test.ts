import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import { BOUGIES, CHAMP, GRADUATION, TOURNANTS, TRAITS, enPips } from './baisse-a-mesurer';

/** The candles of the pull-backs, in order: from the close of a low to the close of the next high. */
const CORRECTIONS = [1, 3, 5].map((k) => {
  const de = BOUGIES.findIndex((b) => enPips(b.ferme) === TOURNANTS[k]);
  const a = BOUGIES.findIndex((b, i) => i > de && enPips(b.ferme) === TOURNANTS[k + 1]);
  return BOUGIES.slice(de + 1, a + 1);
});
const PARTS = [1, 3, 5].map(
  (k) => (TOURNANTS[k]! - TOURNANTS[k + 1]!) / (TOURNANTS[k]! - TOURNANTS[k - 1]!),
);
const retours = (bougies: typeof BOUGIES) => bougies.filter((b) => sens(b) === 'baisse').length;

describe('la baisse a mesurer', () => {
  it('chaque tournant tombe sur un trait de l echelle', () => {
    const traits = TRAITS.map(({ y }) => enPips(y));
    expect(TOURNANTS.length).toBe(7);
    for (const t of TOURNANTS) expect([t, traits.includes(t)]).toEqual([t, true]);
  });

  it('un trait tous les dix pips, et un plus long tous les cinq depuis le haut de la baisse', () => {
    TRAITS.slice(1).forEach(({ y }, i) => expect(y - TRAITS[i]!.y).toBe(GRADUATION));
    expect(GRADUATION).toBe(10);
    expect(TRAITS.filter((t) => t.long).map(({ y }) => enPips(y))).toEqual([0, 50, 100, 150]);
  });

  it('un tournant est une cloture : aucune meche ne le depasse', () => {
    const bas = Math.max(...TOURNANTS);
    expect(Math.max(...BOUGIES.map((b) => enPips(b.bas)))).toBe(bas);
    expect(Math.min(...BOUGIES.map((b) => enPips(b.haut)))).toBe(0);
    for (const t of TOURNANTS)
      expect([t, BOUGIES.some((b) => enPips(b.ferme) === t)]).toEqual([t, true]);
  });

  it('trois poussees, trois corrections, et chaque correction reprend une part plus grande', () => {
    [1, 3, 5].forEach((k) => {
      const [debut, creux, fin] = [TOURNANTS[k - 1]!, TOURNANTS[k]!, TOURNANTS[k + 1]!];
      expect(creux).toBeGreaterThan(debut);
      expect(fin).toBeLessThan(creux);
      expect(fin).toBeGreaterThan(debut);
    });
    expect([...PARTS].sort((a, b) => a - b)).toEqual(PARTS);
  });

  it('aucune n est une contrainte : ou la correction reprend la moitie, ou elle est construite', () => {
    CORRECTIONS.forEach((bougies, k) => {
      const construite = bougies.length >= 6 && retours(bougies) >= 3;
      expect([k, construite || PARTS[k]! >= 0.5]).toEqual([k, true]);
    });
  });

  it('elles sont de moins en moins construites : un canal, un retour, puis une remontee directe', () => {
    expect(CORRECTIONS.map(retours)).toEqual([3, 1, 0]);
    expect(CORRECTIONS.map((c) => c.length)).toEqual([7, 5, 3]);
  });

  it('la premiere correction se lit : chacune de ses bougies a un vrai corps', () => {
    for (const b of CORRECTIONS[0]!) expect(Math.abs(b.ouvre - b.ferme)).toBeGreaterThanOrEqual(8);
  });

  it('tout tient dans son champ', () => {
    for (const b of BOUGIES) expect([b.haut >= 0, b.bas <= CHAMP.hauteur]).toEqual([true, true]);
  });
});
