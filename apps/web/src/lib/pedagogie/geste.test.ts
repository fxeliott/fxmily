import { describe, expect, it } from 'vitest';

import { deCote, departDe } from './geste';

const de = departDe({ clientX: 100, clientY: 200 });
/** A finger gone `px` away, leaning `degres` from the vertical. */
const penche = (degres: number, px: number) =>
  deCote(de, {
    clientX: 100 + px * Math.sin((degres * Math.PI) / 180),
    clientY: 200 - px * Math.cos((degres * Math.PI) / 180),
  });

describe('un doigt parti de cote', () => {
  it('tient des 6 px, d un cote comme de l autre, et pas avant', () => {
    expect(deCote(de, { clientX: 105, clientY: 200 })).toBe(false);
    expect(deCote(de, { clientX: 106, clientY: 200 })).toBe(true);
    expect(deCote(de, { clientX: 94, clientY: 200 })).toBe(true);
  });

  it('un pouce penche qui fait defiler ne tient jamais, vers le haut comme vers le bas', () => {
    for (const degres of [0, 10, 20, 35, 42, 138, 160])
      for (const px of [8, 40, 300])
        expect([degres, px, penche(degres, px)]).toEqual([degres, px, false]);
    for (const degres of [48, 60, 90, 120])
      expect([degres, penche(degres, 40)]).toEqual([degres, true]);
  });
});
