import { describe, expect, it } from 'vitest';

import {
  A,
  BRINS,
  COMPTE,
  CYCLE,
  DE,
  DEMANDE,
  ECART,
  FONDS,
  GARDE,
  GARDEE,
  GARDEE_AVANT,
  HAUT,
  MILIEU,
  MINIMUM,
  PART,
  PLAFOND,
  PORTE,
  UNITE,
  VERSES,
  Y_JOUR,
  Y_PLANCHER,
  compteA,
  hauteurDuFlot,
  partDuBrin,
  y,
} from './chemin-d-un-retrait';

const marge = (x: number) => Y_PLANCHER - COMPTE.find(([px]) => px === x)![1];
const nombres = (d: string) => d.match(/-?[\d.]+/g)!.map(Number);
const bout = (d: string) => nombres(d).slice(-2);
const debut = (d: string) => nombres(d).slice(0, 2);
const SUITE = Array.from({ length: 60 }, (_, k) => CYCLE + ((A - CYCLE) * (k + 1)) / 60);

describe('chemin d un retrait, la geometrie', () => {
  it('le compte est au plus haut le jour du cycle, et repart plus pres du plancher', () => {
    const haut = Math.min(...COMPTE.map(([, py]) => py));
    expect(COMPTE.find(([, py]) => py === haut)![0]).toBe(CYCLE);
    expect(haut).toBeCloseTo(Y_JOUR, 6);
    expect(marge(CYCLE) / UNITE).toBeCloseTo(15, 6);
    expect(marge(A) / UNITE).toBeCloseTo(11, 6);
    for (const [, py] of COMPTE) expect(py).toBeLessThan(Y_PLANCHER - 10 * UNITE);
  });

  it('dix brins : la societe en garde un, les neuf autres sont verses', () => {
    expect(VERSES.length / BRINS).toBeCloseTo(FONDS.part, 6);
    expect(new Set(VERSES).size).toBe(BRINS - 1);
    for (const d of [...VERSES, GARDEE_AVANT])
      expect(debut(d)).toEqual([CYCLE, Number(Y_JOUR.toFixed(2))]);
    for (const d of VERSES) expect(bout(d)[0]).toBe(A);
  });

  it('la part ne monte pas : aucun brin ne passe au dessus de la hauteur du jour', () => {
    for (const x of SUITE)
      for (const part of [0, 0.5, 1])
        expect([x, hauteurDuFlot(x, part) >= Y_JOUR - 1]).toEqual([x, true]);
    for (const part of [0, 0.5, 1])
      expect(hauteurDuFlot(A, part)).toBeCloseTo(hauteurDuFlot(PART, part), 0);
  });

  it('les brins quittent le compte l un apres l autre, de sa hauteur du jour a sa hauteur d apres', () => {
    const quitte = (part: number) => SUITE.find((x) => compteA(x) - hauteurDuFlot(x, part) > 3)!;
    const x = [1, 0.75, 0.5, 0.25, 0].map(quitte);
    expect([...x].sort((a, b) => a - b)).toEqual(x);
    expect(x[4]! - x[0]!).toBeGreaterThan(50);
    expect(y(FONDS.depart) - Y_JOUR).toBeCloseTo(DEMANDE * UNITE, 6);
  });

  it('un brin ne touche plus le compte apres la porte, et les brins ne se croisent jamais', () => {
    for (const x of SUITE) {
      const h = Array.from({ length: BRINS }, (_, k) => hauteurDuFlot(x, partDuBrin(k)));
      h.slice(1).forEach((v, k) => expect(v).toBeLessThanOrEqual(h[k]! + 0.01));
      if (x >= PORTE) expect(compteA(x) - h[0]!).toBeGreaterThan(18);
    }
  });

  it('entre deux brins il y a de l air, et leur nom est au milieu de ceux qui sont verses', () => {
    const h = Array.from({ length: BRINS }, (_, k) => hauteurDuFlot(A, partDuBrin(k)));
    h.slice(1).forEach((v, k) => expect(h[k]! - v).toBeGreaterThan(3.7));
    expect(hauteurDuFlot(A, MILIEU)).toBeCloseTo((h[1]! + h[BRINS - 1]!) / 2, 0);
  });

  it('le brin garde suit les autres jusqu a la part, puis les quitte vers le bas sans toucher le compte', () => {
    expect(bout(GARDEE_AVANT)).toEqual(debut(GARDEE));
    expect(debut(GARDEE)[0]).toBe(PART);
    expect(bout(GARDEE)[0]).toBe(GARDE);
    expect(bout(GARDEE)[1]!).toBeGreaterThan(hauteurDuFlot(GARDE, partDuBrin(0)) + 15);
    expect(bout(GARDEE)[1]!).toBeLessThan(compteA(GARDE) - 4);
  });

  it('la porte se resserre sur les brins : le plafond au dessus, le minimum dessous, jamais dedans', () => {
    const haut = PLAFOND.map(([x, v]) => hauteurDuFlot(Math.max(CYCLE, x), 1) - v);
    const bas = MINIMUM.map(([x, v]) => v - hauteurDuFlot(x, 0));
    haut.slice(1).forEach((e, k) => expect(e).toBeLessThanOrEqual(haut[k]! + 1));
    for (const e of haut) expect(e).toBeGreaterThan(ECART - 1);
    expect(haut[0]!).toBeGreaterThan(3 * ECART);
    MINIMUM.forEach(([x], k) => {
      if (x >= PORTE) expect(bas[k]!).toBeCloseTo(ECART, 0);
    });
    for (const [x, v] of MINIMUM) expect(v).toBeLessThan(compteA(x) - 4);
  });

  it('la porte puis la part, dans cet ordre, apres le jour du cycle', () => {
    const ordre = [DE, CYCLE, PORTE, PLAFOND[PLAFOND.length - 1]![0], PART, GARDE, A];
    ordre.slice(1).forEach((x, i) => expect(x).toBeGreaterThan(ordre[i]!));
    expect(Y_PLANCHER).toBeLessThan(HAUT - 30);
    expect(PLAFOND[0]![1]).toBeGreaterThan(30);
  });
});
