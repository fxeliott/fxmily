import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import { bougieA, connu, MARCHE, ORDRE, PRIX, prixA, trace } from './une-bougie';

describe('une bougie se fabrique', () => {
  it('la marche passe par les quatre prix, et aucun autre point ne depasse le plus haut ni le plus bas', () => {
    for (const k of ORDRE) expect(prixA(PRIX[k].t)).toBe(PRIX[k].y);
    const ys = MARCHE.map(([, y]) => y);
    expect(Math.min(...ys)).toBe(PRIX.haut.y);
    expect(Math.max(...ys)).toBe(PRIX.bas.y);
    // Each extreme is met once: the member can point at it.
    expect(ys.filter((y) => y === PRIX.haut.y)).toHaveLength(1);
    expect(ys.filter((y) => y === PRIX.bas.y)).toHaveLength(1);
  });

  it('finie, elle garde ses quatre prix, monte, et a une meche de chaque cote', () => {
    const b = bougieA(1);
    expect(b).toMatchObject({
      ouvre: PRIX.ouverture.y,
      ferme: PRIX.cloture.y,
      haut: PRIX.haut.y,
      bas: PRIX.bas.y,
    });
    expect(sens(b)).toBe('hausse');
    expect(b.haut).toBeLessThan(b.ferme);
    expect(b.bas).toBeGreaterThan(b.ouvre);
  });

  it('en route, son corps et sa couleur suivent le prix, et ses meches ne raccourcissent jamais', () => {
    expect(sens(bougieA(PRIX.bas.t))).toBe('baisse');
    expect(bougieA(PRIX.bas.t).ferme).toBe(PRIX.bas.y);
    let avant = bougieA(0);
    expect(avant).toMatchObject({ haut: PRIX.ouverture.y, bas: PRIX.ouverture.y });
    for (let i = 1; i <= 200; i++) {
      const b = bougieA(i / 200);
      expect(b.haut).toBeLessThanOrEqual(avant.haut);
      expect(b.bas).toBeGreaterThanOrEqual(avant.bas);
      expect(b.haut).toBeLessThanOrEqual(Math.min(b.ouvre, b.ferme));
      expect(b.bas).toBeGreaterThanOrEqual(Math.max(b.ouvre, b.ferme));
      avant = b;
    }
  });

  it('un prix n est connu qu a son moment, la cloture a la toute fin', () => {
    expect(ORDRE.filter((k) => connu(k, 0))).toEqual(['ouverture']);
    expect(ORDRE.filter((k) => connu(k, 0.5))).toEqual(['ouverture', 'bas']);
    expect(ORDRE.filter((k) => connu(k, 0.999))).toEqual(['ouverture', 'bas', 'haut']);
    expect(ORDRE.filter((k) => connu(k, 1))).toEqual(ORDRE);
  });

  it('la ligne va de l ouverture au prix d ici, hors de l heure aussi', () => {
    expect(trace(1)).toMatch(/^M0 58L/);
    expect(trace(1)).toMatch(/L100 30$/);
    expect(trace(0)).toBe('M0 58');
    expect(trace(-1)).toBe(trace(0));
    expect(trace(2)).toBe(trace(1));
  });
});
