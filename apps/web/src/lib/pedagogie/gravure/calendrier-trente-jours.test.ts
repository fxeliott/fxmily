import { describe, expect, it } from 'vitest';

import {
  DERNIER,
  JOURS,
  REGLES,
  JOURNEES,
  ZERO,
  calmes,
  compteurs,
  estProfitable,
  fil,
  partDuJour,
  plafond,
  tenu,
  total,
  xDe,
} from './calendrier-trente-jours';

const auSoirDe = (jour: number) => jour / JOURS;

describe('calendrier de trente jours, les compteurs', () => {
  it('le dernier trade cloture laisse exactement le delai dit avant la fermeture', () => {
    expect(JOURNEES[JOURNEES.length - 1]!.jour).toBe(DERNIER);
    expect(DERNIER + REGLES.inactivite).toBe(JOURS);
  });

  it('trente perles a distance egale ; un jour trade n a pas de seconde perle', () => {
    const xs = [...calmes().matchAll(/M([\d.]+) 200h/g)].map((m) => Number(m[1]));
    const libres = Array.from({ length: JOURS - 1 }, (_, k) => k + 1).filter(
      (jour) => !JOURNEES.some((j) => j.jour === jour),
    );
    expect(xs.length + JOURNEES.length + 1).toBe(JOURS);
    xs.forEach((x, k) => expect(x).toBeCloseTo(xDe(libres[k]!), 2));
    expect([xDe(0), xDe(JOURS)]).toEqual([30, 970]);
  });

  it('le fil passe par chaque perle, et reste plat apres le dernier trade', () => {
    const points = fil(1);
    expect(points.length).toBe(JOURS + 1);
    for (const j of JOURNEES)
      expect(points[j.jour]).toEqual([xDe(j.jour), ZERO - 100 * j.resultat]);
    for (const [, y] of points.slice(DERNIER + 1)) expect(y).toBe(ZERO);
    expect(fil(0).every(([, y]) => y === ZERO)).toBe(true);
  });

  it('un jour se souleve quand la main arrive a son soir, pas avant', () => {
    const jour = JOURNEES[2]!;
    expect(fil(auSoirDe(jour.jour - 1))[jour.jour]![1]).toBeCloseTo(ZERO, 6);
    expect(fil(auSoirDe(jour.jour))[jour.jour]![1]).toBeCloseTo(ZERO - 100 * jour.resultat, 6);
  });

  it('le rond est sur la perle au soir de son jour, et revient au niveau apres le dernier, sans saut', () => {
    for (const j of JOURNEES) expect(tenu(auSoirDe(j.jour))).toBeCloseTo(j.resultat, 2);
    for (const t of [0, auSoirDe(DERNIER + 1), 0.7, 1]) expect(tenu(t)).toBeCloseTo(0, 3);
    let avant = tenu(0);
    for (let i = 1; i <= 600; i++) {
      const v = tenu(i / 600);
      expect(Math.abs(v - avant)).toBeLessThan(0.16);
      avant = v;
    }
  });

  it('trois jours perdent, cinq gagnent : la suite ne monte pas toute seule', () => {
    const pertes = JOURNEES.filter((j) => j.resultat < 0);
    expect(pertes.length).toBeGreaterThanOrEqual(3);
    expect(JOURNEES.filter(({ resultat }) => resultat > 0).length).toBeLessThanOrEqual(5);
    JOURNEES.slice(1).forEach((j, i) => expect(j.jour).toBeGreaterThan(JOURNEES[i]!.jour));
  });

  it('un jour avance avec la main, du debut a la fin de sa case', () => {
    expect(partDuJour(0, 1)).toBe(0);
    expect(partDuJour(auSoirDe(1) / 2, 1)).toBeCloseTo(0.5, 6);
    expect(partDuJour(auSoirDe(1), 1)).toBeCloseTo(1, 6);
    expect(partDuJour(1, 1)).toBe(1);
    expect(partDuJour(auSoirDe(3), 8)).toBe(0);
  });

  it('le gain total compte les pertes : il baisse le jour de la perte', () => {
    const perte = JOURNEES.find((j) => j.resultat < 0)!;
    expect(total(auSoirDe(perte.jour))).toBeLessThan(total(auSoirDe(perte.jour - 1)));
    expect(total(1)).toBeCloseTo(
      JOURNEES.reduce((s, j) => s + j.resultat, 0),
      6,
    );
  });

  it('le plafond est la part dite du gain total, et jamais sous zero', () => {
    for (const t of [0, 0.02, 0.1, 0.2, 0.5, 1]) {
      expect(plafond(t)).toBeGreaterThanOrEqual(0);
      expect(plafond(t)).toBeCloseTo(Math.max(0, total(t) * 0.4), 6);
    }
  });

  it('la constance manque au debut, et tient a la fin : aucun jour au-dessus du plafond', () => {
    for (const jour of [1, 2, 3]) expect(compteurs(auSoirDe(jour))[2]).toBe(0);
    for (const j of JOURNEES) expect(j.resultat).toBeLessThan(plafond(1));
    expect(compteurs(1)[2]).toBe(1);
  });

  it('le quatrieme jour trade remplit le premier compteur, une perte comprise', () => {
    const quatre = JOURNEES.slice(0, REGLES.joursTrades);
    expect(quatre.some((j) => j.resultat < 0)).toBe(true);
    expect(compteurs(auSoirDe(quatre[3]!.jour - 1))[0]).toBe(0);
    expect(compteurs(auSoirDe(quatre[3]!.jour))[0]).toBeCloseTo(1, 6);
  });

  it('un jour sous le seuil ne compte pas comme profitable', () => {
    expect([estProfitable(0.99), estProfitable(1), estProfitable(-1)]).toEqual([
      false,
      true,
      false,
    ]);
    expect(JOURNEES.some((j) => j.resultat > 0 && !estProfitable(j.resultat))).toBe(true);
  });

  it('l inactivite ne commence qu apres le dernier trade cloture', () => {
    expect(compteurs(auSoirDe(DERNIER))[3]).toBe(0);
    expect(compteurs(auSoirDe(DERNIER + 10))[3]).toBeCloseTo(0.5, 6);
    expect(compteurs(0)).toEqual([0, 0, 0, 0]);
    expect(compteurs(1)).toEqual([1, 1, 1, 1]);
  });
});
