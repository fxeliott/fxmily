import { describe, expect, it } from 'vitest';

import {
  A,
  BASCULE,
  CHAMP_JOUR,
  DE,
  EQUITE,
  MIDI,
  MOMENT,
  NIVEAU,
  SOLDE,
  APRES,
  COMPTE,
  PLANCHERS,
  SOIRS_X,
  VUES,
  bande,
  cliquet,
  couper,
  disent,
  margeA,
  margeAuSoir,
  nombresDe,
  nombresDuJour,
  nombresDuPlancher,
  placeY,
  plancherAuSoir,
  soirA,
  unChiffre,
  valeurA,
  xDuSoir,
  type Point,
} from './marge';

describe('marge : lire une ligne dessinée', () => {
  const escalier: Point[] = [
    [0, 10],
    [50, 10],
    [50, 20],
    [100, 30],
  ];

  it('entre deux points, la droite ; à une marche, la valeur d après', () => {
    expect(valeurA(escalier, 25)).toBe(10);
    expect(valeurA(escalier, 50)).toBe(20);
    expect(valeurA(escalier, 75)).toBe(25);
    expect(valeurA(escalier, -5)).toBe(10);
    expect(valeurA(escalier, 120)).toBe(30);
  });

  it('couper garde ce que la main a passé, marche comprise, et finit sous la main', () => {
    expect(couper(escalier, 50)).toEqual([
      [0, 10],
      [50, 10],
      [50, 20],
    ]);
    expect(couper(escalier, 75)).toEqual([
      [0, 10],
      [50, 10],
      [50, 20],
      [75, 25],
    ]);
    expect(couper(escalier, 100)).toEqual(escalier);
  });

  it('le haut et le bas du champ sont à 10 % et 90 % de la hauteur', () => {
    expect(placeY(CHAMP_JOUR, CHAMP_JOUR.haut)).toBe(10);
    expect(placeY(CHAMP_JOUR, CHAMP_JOUR.bas)).toBe(90);
  });

  it('une bande se ferme, et il en faut deux lignes d au moins deux points', () => {
    expect(bande(CHAMP_JOUR, couper(EQUITE, A), couper(NIVEAU, A))).toMatch(/^M5 .*Z$/u);
    expect(bande(CHAMP_JOUR, [[5, 100]], NIVEAU)).toBe('');
  });

  it('les nombres d une phrase, virgule française comprise', () => {
    expect(nombresDe('jours 1 à 4 : 96,5 puis 4,9.')).toEqual([1, 4, 96.5, 4.9]);
    expect(unChiffre(98 - 93.1)).toBe('4,9');
    expect(unChiffre(5)).toBe('5');
  });

  it('une phrase qui dit un nombre de trop, de moins ou dans un autre ordre ne passe pas', () => {
    expect(disent(['3 et 4'], [[3, 4]])).toBe(true);
    expect(disent(['3 et 4 et 5'], [[3, 4]])).toBe(false);
    expect(disent(['3'], [[3, 4]])).toBe(false);
    expect(disent(['4 et 3'], [[3, 4]])).toBe(false);
    expect(disent(['3 et 4', 'encore'], [[3, 4]])).toBe(false);
  });
});

describe('marge : la journée de la carte « la perte du jour »', () => {
  it('chaque nombre des cinq phrases se lit sur les lignes dessinées', () => {
    const attendus = [
      [100, 100, 5, 95, 5],
      [2, 98],
      [1.5, 96.5, 1.5, 3],
      [1, 97, 1, 98, 3],
      [98, 97, 4.9, 93.1, 4.9],
    ];
    const lus = nombresDuJour();
    expect(lus.map((l) => l.length)).toEqual(attendus.map((l) => l.length));
    lus.forEach((ligne, i) => ligne.forEach((v, j) => expect(v).toBeCloseTo(attendus[i]![j]!, 9)));
  });

  it('le solde ne bouge qu à une clôture : deux marches, à midi et l après-midi', () => {
    const marches = SOLDE.filter((p, i) => i > 0 && p[0] === SOLDE[i - 1]![0]).map((p) => p[0]);
    expect(marches).toEqual([MIDI, APRES]);
    SOLDE.forEach((p, i) => {
      if (i === 0) return;
      const [x0, v0] = SOLDE[i - 1]!;
      expect(p[0] === x0 || p[1] === v0).toBe(true);
    });
  });

  it('sans trade ouvert, l équité est le solde : à chaque clôture et juste après', () => {
    for (const x of [DE, MIDI, 32, APRES, 62])
      expect(valeurA(EQUITE, x)).toBeCloseTo(valeurA(SOLDE, x), 9);
  });

  it('la marge ne passe jamais sous 1,5, et c est au moment de l exercice', () => {
    const marges = Array.from({ length: 181 }, (_, i) => margeA(DE + i * 0.5));
    expect(Math.min(...marges)).toBeCloseTo(1.5, 9);
    expect(margeA(MOMENT)).toBeCloseTo(1.5, 9);
    expect(marges.every((m) => m > 0)).toBe(true);
  });

  it('à la remise à zéro, le niveau descend de 95 à 93,1 et la marge repart de 3 à 4,9', () => {
    expect(valeurA(NIVEAU, BASCULE - 0.01)).toBe(95);
    expect(valeurA(NIVEAU, BASCULE)).toBeCloseTo(93.1, 9);
    expect(margeA(BASCULE - 0.01)).toBeCloseTo(3, 2);
    expect(margeA(BASCULE)).toBeCloseTo(4.9, 9);
    expect(margeA(A)).toBeCloseTo(4.9, 9);
  });
});

describe('marge : les quatre soirs de la carte « le plancher qui suit »', () => {
  it('chaque nombre des quatre phrases se lit sur les lignes dessinées', () => {
    expect(nombresDuPlancher()).toEqual([
      [1, 4, 100, 103, 101, 104, 4, 106, 6],
      [94, 4, 10],
      [94, 97, 97, 98, 3, 4, 6],
      [100, 4, 104, 4],
    ]);
  });

  it('aucun plancher ne redescend jamais', () => {
    for (const vue of VUES) {
      const valeurs = PLANCHERS[vue].map(([, v]) => v);
      expect(valeurs.every((v, i) => i === 0 || v >= valeurs[i - 1]!)).toBe(true);
      const xs = PLANCHERS[vue].map(([x]) => x);
      expect(xs.every((x, i) => i === 0 || x >= xs[i - 1]!)).toBe(true);
    }
  });

  it('soir par soir : fixe 94, il suit tes soirs 94 97 97 98, il suit ton équité 94 97 97 100', () => {
    const soirs = (vue: (typeof VUES)[number]) => [1, 2, 3, 4].map((k) => plancherAuSoir(vue, k));
    expect(soirs('fixe')).toEqual([94, 94, 94, 94]);
    expect(soirs('soirs')).toEqual([94, 97, 97, 98]);
    expect(soirs('equite')).toEqual([94, 97, 97, 100]);
    expect([0, 1, 2, 3, 4].map((k) => margeAuSoir('fixe', k))).toEqual([6, 6, 9, 7, 10]);
    expect([0, 1, 2, 3, 4].map((k) => margeAuSoir('soirs', k))).toEqual([6, 6, 6, 4, 6]);
    expect([0, 1, 2, 3, 4].map((k) => margeAuSoir('equite', k))).toEqual([6, 6, 6, 4, 4]);
  });

  it('le suiveur de l équité ne marche qu au jour 4 : il part au moment où le compte passe 103', () => {
    const plats = PLANCHERS.equite.filter(
      ([x, v]) => x > SOIRS_X[2]! && x < SOIRS_X[3]! && v === 97,
    );
    expect(plats.at(-1)?.[0]).toBeCloseTo(70 + (4 * 0.6) / 2.2, 9);
    expect(valeurA(PLANCHERS.equite, 78)).toBe(100);
    expect(valeurA(PLANCHERS.soirs, 84.9)).toBe(97);
    expect(valeurA(PLANCHERS.soirs, 85)).toBe(98);
  });

  it('la main va de soir en soir, jamais entre deux', () => {
    expect([0, 0.3, 0.5, 0.6, 0.63, 1].map(soirA)).toEqual([0, 1, 2, 2, 3, 4]);
    expect([0, 1, 4].map(xDuSoir)).toEqual([DE, 25, 85]);
    expect(cliquet(COMPTE, 0).every(([x, v]) => v >= valeurA(COMPTE, x) - 1e-9)).toBe(true);
  });
});
