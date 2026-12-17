import { describe, expect, it } from 'vitest';

import { sens } from './b-carte5-bougie';
import {
  BOUGIES,
  CHAMP,
  CHAMP_WEEKLY,
  NOMBRE,
  SEMAINES,
  epaisse,
  partDeSemaine,
  prixA,
  semaineA,
  semaineDe,
} from './droite-puis-escalier';

const corps = (b: { ouvre: number; ferme: number }) => b.ouvre - b.ferme;
const PAR_SEMAINE = BOUGIES.length / NOMBRE;

/** The legs of the small candles: a push up to a top that three candles do not pass again, its pull-back, and so on. */
function jambes() {
  const ferme = BOUGIES.map((b) => b.ferme);
  const tours: number[] = [];
  ferme.forEach((y, i) => {
    const pres = ferme.slice(Math.max(0, i - 4), i + 5);
    const bord = i < 4 || i > ferme.length - 5;
    if (!bord && (y === Math.min(...pres) || y === Math.max(...pres))) tours.push(i);
  });
  return tours;
}

describe('un mouvement vu deux fois', () => {
  it('en weekly il parait droit : huit hausses de suite, chacune ouvre ou l autre a ferme', () => {
    expect(SEMAINES.map(sens)).toEqual(Array.from({ length: 8 }, () => 'hausse'));
    SEMAINES.slice(1).forEach((b, i) => expect(b.ouvre).toBeCloseTo(SEMAINES[i]!.ferme, 6));
  });

  it('en weekly aucune cloture ne s ecarte d une droite de plus d une demi-bougie', () => {
    const depart = SEMAINES[0]!.ouvre;
    const monte = depart - SEMAINES[NOMBRE - 1]!.ferme;
    SEMAINES.forEach((b, i) => {
      const droit = depart - (monte * (i + 1)) / NOMBRE;
      expect(Math.abs(b.ferme - droit)).toBeLessThan(monte / NOMBRE / 2);
    });
  });

  it('une bougie weekly est plus haute que large, et touche presque sa voisine : jamais une marche', () => {
    // In the sheet the weekly field is 144 by 236, then 168 by 360: the tighter of the two.
    const [large, haute] = [144, 236];
    const largeur = ((CHAMP_WEEKLY.demi * 2) / CHAMP_WEEKLY.largeur) * large;
    for (const b of SEMAINES)
      expect((corps(b) / CHAMP_WEEKLY.hauteur) * haute).toBeGreaterThan(largeur * 1.2);
    expect((CHAMP_WEEKLY.demi * 2 * NOMBRE) / CHAMP_WEEKLY.largeur).toBeGreaterThanOrEqual(0.7);
  });

  it('en H1 c est un escalier : quatre poussees, trois corrections, rien d autre', () => {
    const tours = jambes();
    expect(tours.length).toBe(6);
    const prix = [BOUGIES[0]!.ouvre, ...tours.map((i) => BOUGIES[i]!.ferme), prixA(1)];
    expect(prix.slice(1).map((y, i) => Math.sign(y - prix[i]!))).toEqual([-1, 1, -1, 1, -1, 1, -1]);
    for (let k = 2; k < prix.length - 1; k += 2) expect(prix[k]!).toBeLessThan(prix[k - 2]!);
  });

  it('une correction se voit : elle rend un quart de sa poussee au moins', () => {
    const prix = [BOUGIES[0]!.ouvre, ...jambes().map((i) => BOUGIES[i]!.ferme)];
    for (let k = 1; k + 1 < prix.length; k += 2)
      expect((prix[k + 1]! - prix[k]!) / (prix[k - 1]! - prix[k]!)).toBeGreaterThanOrEqual(0.25);
  });

  it('une correction a une structure : cinq bougies au moins, des allers et des retours', () => {
    const tours = jambes();
    for (let k = 0; k + 1 < tours.length; k += 2) {
      const siennes = BOUGIES.slice(tours[k]! + 1, tours[k + 1]! + 1).map(sens);
      expect(siennes.length).toBeGreaterThanOrEqual(5);
      expect(siennes.filter((s) => s === 'hausse').length).toBeGreaterThanOrEqual(2);
      expect(siennes.filter((s) => s === 'baisse').length).toBeGreaterThanOrEqual(3);
    }
  });

  it('une bougie weekly est faite des petites : ses bouts sont les extremes de sa semaine', () => {
    SEMAINES.forEach((b, k) => {
      const siennes = BOUGIES.slice(k * PAR_SEMAINE, (k + 1) * PAR_SEMAINE);
      expect([b.ouvre, b.ferme]).toEqual([siennes[0]!.ouvre, siennes[PAR_SEMAINE - 1]!.ferme]);
      expect([b.haut, b.bas]).toEqual([
        Math.min(...siennes.map((x) => x.haut)),
        Math.max(...siennes.map((x) => x.bas)),
      ]);
    });
  });

  it('une correction se cache dans les meches : la ou elle est, la bougie weekly en a une', () => {
    const tours = jambes();
    for (let k = 0; k + 1 < tours.length; k += 2) {
      const haut = SEMAINES[Math.floor(tours[k]! / PAR_SEMAINE)]!;
      const bas = SEMAINES[Math.floor(tours[k + 1]! / PAR_SEMAINE)]!;
      expect(haut.ferme - haut.haut).toBeGreaterThan(5);
      expect(bas.bas - bas.ouvre).toBeGreaterThan(5);
    }
  });

  it('sous la main, la bougie de la semaine baisse pendant la correction puis reprend tout', () => {
    const basse = (jambes()[1]! + 1) / BOUGIES.length;
    const rang = semaineDe(basse - 0.001);
    expect(sens(semaineA(rang, basse))).toBe('baisse');
    expect(semaineA(rang, basse).ferme).toBeCloseTo(prixA(basse), 6);
    expect(sens(semaineA(rang, 1))).toBe('hausse');
    expect([0, 0.2, 0.5, 0.999, 1].map(semaineDe)).toEqual([0, 1, 4, 7, 7]);
    expect([0, 0.0625, 0.125, 1].map(partDeSemaine)).toEqual([0, 0.5, 0, 1]);
  });

  it('la semaine qui se fait est toujours une bougie : sept pixels de corps au moins, jamais une croix', () => {
    let minces = 0;
    for (let t = 0.001; t < 1; t += 0.002) {
      const b = semaineA(semaineDe(t), t);
      const vue = epaisse(b);
      if (Math.abs(corps(b)) < 4.9) minces++;
      expect((Math.abs(corps(vue)) / CHAMP.hauteur) * 236).toBeGreaterThan(6.99);
      expect(sens(vue)).toBe(sens(b));
      expect((vue.ouvre + vue.ferme) / 2).toBeCloseTo((b.ouvre + b.ferme) / 2, 6);
      expect(
        vue.haut <= Math.min(vue.ouvre, vue.ferme) && vue.bas >= Math.max(vue.ouvre, vue.ferme),
      ).toBe(true);
    }
    expect(minces).toBeGreaterThan(10);
  });

  it('tout tient dans son champ', () => {
    for (const b of [...BOUGIES, ...SEMAINES])
      expect([b.haut >= 0, b.bas <= CHAMP.hauteur]).toEqual([true, true]);
  });
});
