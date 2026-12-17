import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import { BAS, BORD, BOUGIES, prixA } from './alerte-sur-ta-zone';

describe('un prix qui descend vers une zone', () => {
  it('chaque bougie ouvre a la cloture d avant, sa meche autour de son corps, et tient dans sa place', () => {
    BOUGIES.forEach((b, k) => {
      if (k > 0) expect(b.ouvre).toBe(BOUGIES[k - 1]!.ferme);
      expect(b.haut).toBeLessThan(Math.min(b.ouvre, b.ferme));
      expect(b.bas).toBeGreaterThan(Math.max(b.ouvre, b.ferme));
      expect(b.x).toBeCloseTo((100 / BOUGIES.length) * (k + 0.5));
    });
    expect(new Set(BOUGIES.map(sens)).size).toBe(2);
  });

  it('la zone est sous le prix, et la premiere chose croisee est son bord haut, par la derniere bougie seule', () => {
    expect(BAS).toBeGreaterThan(BORD);
    for (const b of BOUGIES.slice(0, -1)) expect(b.bas).toBeLessThan(BORD);
    expect(BOUGIES.at(-1)!.bas).toBeGreaterThan(BORD);
    expect(BOUGIES.at(-1)!.bas).toBeLessThan(BAS);
  });

  it('le prix part de la premiere ouverture et s arrete pile sur l alerte, sans saut', () => {
    expect(prixA(0)).toBe(BOUGIES[0]!.ouvre);
    expect(prixA(1)).toBe(BORD);
    for (let i = 1; i <= 200; i++)
      expect(Math.abs(prixA(i / 200) - prixA((i - 1) / 200))).toBeLessThan(1);
    BOUGIES.forEach((b, k) => expect(prixA((k + 0.5) / 10)).toBeCloseTo((b.ouvre + b.ferme) / 2));
  });
});
