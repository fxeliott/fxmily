import { describe, expect, it } from 'vitest';

import { bougieA, enPart, faite, marche, prixA, sansBout } from './m4a-marche';

const M = marche(
  10,
  [
    [20, 40],
    [30, 25],
  ],
  { pas: 10, meche: 60 },
);

describe('le marche tenu du module 4', () => {
  it('une part se dit de son tout, en pour cent', () => {
    expect([enPart(64, 100), enPart(0.06, 1), enPart(90, 360)]).toEqual([
      '64.00%',
      '6.00%',
      '25.00%',
    ]);
  });

  it('chaque bougie ouvre ou la precedente a ferme, et chaque jambe finit a son prix', () => {
    expect(M.map((b) => [b.ouvre, b.ferme])).toEqual([
      [10, 20],
      [20, 40],
      [40, 30],
      [30, 25],
    ]);
    expect(M.map((b) => b.x)).toEqual([5, 15, 25, 35]);
  });

  it('aucune meche ne sort des prix de sa jambe : un tournant est un prix', () => {
    expect([M[0]!.haut, M[1]!.bas]).toEqual([10, 40]);
    expect([M[2]!.bas, M[3]!.haut]).toEqual([40, 25]);
  });

  it('sous la main une bougie part de son ouverture, celles d apres ne sont pas la', () => {
    expect([0, 1, 2, 3].map((r) => faite(M, r, 0.375))).toEqual([1, 0.5, 0, 0]);
    expect(bougieA(M[1]!, 0).ferme).toBe(20);
    expect(bougieA(M[1]!, 1)).toEqual(M[1]!);
    expect([0, 0.375, 0.5, 1].map((t) => prixA(M, t))).toEqual([10, 30, 40, 25]);
  });

  it('une bougie sans meche n en montre aucune, une vraie meche reste', () => {
    const nue = sansBout({ x: 0, ouvre: 10, ferme: 20, haut: 10, bas: 20 });
    expect([nue.haut > 10, nue.bas < 20]).toEqual([true, true]);
    const vraie = { x: 0, ouvre: 10, ferme: 20, haut: 6, bas: 27 };
    expect(sansBout(vraie)).toEqual(vraie);
  });
});
