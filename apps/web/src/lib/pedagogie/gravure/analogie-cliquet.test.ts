import { describe, expect, it } from 'vitest';

import {
  A,
  DE,
  HAUT,
  MARGE,
  PLANCHER,
  PLUS_HAUT,
  RESTE,
  SOMMET,
  TRACE,
  compteA,
  plancherA,
  plusHautA,
} from './analogie-cliquet';

/** In the units of a field: a value goes up when `y` goes down. */
const TEMPS = Array.from({ length: 401 }, (_, i) => i / 400);
const points = (d: string) =>
  d
    .slice(1)
    .split('L')
    .map((p) => p.split(' ').map(Number));

describe('le plancher qui suit, la geometrie', () => {
  it('le plancher monte d autant : toujours aussi loin sous le plus haut du compte', () => {
    let haut = Infinity;
    for (const t of TEMPS) {
      haut = Math.min(haut, compteA(t));
      expect(plancherA(t) - plusHautA(t)).toBeCloseTo(MARGE, 6);
      expect(Math.abs(plusHautA(t) - haut)).toBeLessThan(2.5);
    }
  });

  it('le plancher ne redescend jamais', () => {
    TEMPS.slice(1).forEach((t, i) =>
      expect(plancherA(t)).toBeLessThanOrEqual(plancherA(TEMPS[i]!) + 1e-9),
    );
  });

  it('il avance et il bloque deux fois : il ne bouge que sous un nouveau plus haut', () => {
    let blocages = 0;
    let avant = false;
    TEMPS.slice(1).forEach((t, i) => {
      const bouge = plancherA(TEMPS[i]!) - plancherA(t) > 0.08;
      if (bouge) expect(compteA(t) - plusHautA(t)).toBeLessThan(4);
      if (!bouge && avant) blocages++;
      avant = bouge;
    });
    expect(blocages).toBe(2);
  });

  it('une fois le compte passe par son plus haut, le plancher ne bouge plus du tout', () => {
    expect(compteA(SOMMET)).toBeCloseTo(Math.min(...TEMPS.map(compteA)), 1);
    for (const t of TEMPS.filter((v) => v > SOMMET + 0.02))
      expect(plancherA(t)).toBeCloseTo(plancherA(1), 6);
  });

  it('aucune promesse : le compte finit ou il a commence, sous son plus haut, et ce qu il a perdu se voit', () => {
    expect(compteA(1)).toBeCloseTo(compteA(0), 6);
    const reste = (t: number) => plancherA(t) - compteA(t);
    expect(Math.abs(reste(0) - MARGE)).toBeLessThan(0.5);
    expect(reste(1)).toBeLessThan(MARGE / 3);
  });

  it('le compte ne touche jamais le plancher : aucune regle n est franchie', () => {
    for (const t of TEMPS) expect(plancherA(t) - compteA(t)).toBeGreaterThan(MARGE / 5);
  });

  it('ce qui baisse a une structure : deux jambes, et un souffle entre elles', () => {
    let retours = 0;
    const apres = TEMPS.filter((t) => t > SOMMET + 0.01).map(compteA);
    apres.slice(2).forEach((y, i) => {
      if ((y - apres[i + 1]!) * (apres[i + 1]! - apres[i]!) < 0) retours++;
    });
    expect(retours).toBe(4);
  });

  it('les deux niveaux ont la meme forme, et la lumiere va du compte au plancher', () => {
    const [haut, sol] = [points(PLUS_HAUT), points(PLANCHER)];
    expect(sol.map(([x]) => x)).toEqual(haut.map(([x]) => x));
    sol.forEach(([, y], i) => expect(y! - haut[i]![1]!).toBeCloseTo(MARGE, 1));
    expect(RESTE.startsWith(`${TRACE}L`)).toBe(true);
    const retour = RESTE.slice(TRACE.length + 1, -1).split('L');
    expect([...retour].reverse().join('L')).toBe(PLANCHER.slice(1));
  });

  it('tout tient dans le champ, d un bord a l autre', () => {
    const sol = points(PLANCHER);
    expect([sol[0]![0], sol[sol.length - 1]![0]]).toEqual([DE, A]);
    for (const t of TEMPS) {
      expect(plusHautA(t)).toBeGreaterThan(24);
      expect(plancherA(t)).toBeLessThan(HAUT - 16);
    }
  });
});
