import { describe, expect, it } from 'vitest';

import {
  BAS,
  DE,
  HAUT,
  PERTES,
  aRegagner,
  compteApres,
  enNombre,
  ligneDuJour,
  pas,
  perles,
  pertesAvantLimite,
  place,
  sousLaLigne,
  tel,
} from './ton-risque';

describe('le compte après des pertes de suite', () => {
  it('part de 100, puis 100 x (1 - r)^n, dix perles', () => {
    const p = perles(2);
    expect(p).toHaveLength(PERTES + 1);
    expect(p[0]).toBe(100);
    expect(p[1]).toBeCloseTo(98, 10);
    expect(p[5]).toBeCloseTo(100 * 0.98 ** 5, 10);
    expect(p[10]).toBeCloseTo(81.7073, 4);
  });

  it('chaque perte prend sa part de ce qui reste, pas de 100 (5 pertes à 10 % ne font pas 50)', () => {
    expect(compteApres(10, 5)).toBeCloseTo(59.049, 6);
    expect(compteApres(25, 10)).toBeCloseTo(5.6314, 4);
  });

  it('ce qu il faut regagner se compte sur ce qui reste', () => {
    expect(aRegagner(50)).toBeCloseTo(100, 10);
    expect(aRegagner(80)).toBeCloseTo(25, 10);
    expect(aRegagner(100)).toBe(0);
  });
});

describe('la ligne de la perte du jour', () => {
  it('est à 100 moins la limite', () => {
    expect(ligneDuJour(5)).toBe(95);
    expect(ligneDuJour(4.5)).toBe(95.5);
  });

  it('une perle sur la ligne la touche, une perle au-dessus non (bord compris malgré la virgule flottante)', () => {
    expect(sousLaLigne(compteApres(5, 1), 5)).toBe(true);
    expect(sousLaLigne(95.0000001, 5)).toBe(false);
    expect(sousLaLigne(94.9, 5)).toBe(true);
    expect(sousLaLigne(compteApres(0.1, 1), 0.1)).toBe(true);
  });

  it('compte les pertes du même jour avant de la toucher', () => {
    // 1 % : 99, 98,01, 97,03, 96,06, 95,10 restent au-dessus de 95 ; la sixième (94,15) la touche.
    expect(pertesAvantLimite(1, 5)).toBe(5);
    // 2,5 % : 97,5 et 95,06 au-dessus, 92,69 dessous.
    expect(pertesAvantLimite(2.5, 5)).toBe(2);
    expect(pertesAvantLimite(0.1, 25)).toBe(287);
  });

  it('vaut 0 quand UNE SEULE perte touche ou dépasse la limite', () => {
    expect(pertesAvantLimite(5, 5)).toBe(0);
    expect(pertesAvantLimite(6, 5)).toBe(0);
    expect(pertesAvantLimite(4.9, 5)).toBe(1);
  });

  it('une entrée hors du domaine ne boucle jamais', () => {
    expect(pertesAvantLimite(0, 5)).toBe(0);
    expect(pertesAvantLimite(Number.NaN, 5)).toBe(0);
    expect(pertesAvantLimite(1, 0)).toBe(0);
    expect(pertesAvantLimite(1, 100)).toBe(0);
  });
});

describe('le doigt et la place des perles', () => {
  it('le doigt va de perte en perte, jamais entre deux', () => {
    expect(pas(0)).toBe(0);
    expect(pas(0.04)).toBe(0);
    expect(pas(0.06)).toBe(1);
    expect(pas(0.5)).toBe(5);
    expect(pas(1)).toBe(10);
    expect(pas(1.4)).toBe(10);
    expect(pas(-1)).toBe(0);
  });

  it('100 en haut, 0 en bas, de bord à bord sans toucher les bords', () => {
    expect(place(0, 100)).toEqual([DE, HAUT]);
    expect(place(PERTES, 0)).toEqual([100 - DE, BAS]);
    expect(place(5, 50)).toEqual([50, (HAUT + BAS) / 2]);
    expect(place(1, 120)[1]).toBe(HAUT);
  });
});

describe('les nombres lus', () => {
  it('une virgule, un chiffre après, une espace insécable entre les milliers', () => {
    expect(enNombre(77.378)).toBe('77,4');
    expect(enNombre(90)).toBe('90,0');
    expect(enNombre(1676.08)).toBe(`1${String.fromCharCode(0xa0)}676,1`);
    expect(enNombre(12, 0)).toBe('12');
  });

  it('ce qu il a tapé, sans zéro de trop', () => {
    expect(tel(95)).toBe('95');
    expect(tel(95.5)).toBe('95,5');
    expect(tel(97.75)).toBe('97,75');
    expect(tel(0.1)).toBe('0,1');
  });
});
