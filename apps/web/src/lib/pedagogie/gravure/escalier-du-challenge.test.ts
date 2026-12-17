import { describe, expect, it } from 'vitest';

import { hauteurDe } from '@/lib/pedagogie/lumiere';

import {
  A,
  DE,
  EPREUVES,
  HAUT,
  JAMAIS,
  LARGE,
  hauteur,
  marches,
  masque,
  partDuTemps,
  passages,
  passes,
  sol,
} from './escalier-du-challenge';
import { souple } from './souple';

const fin = <T>(l: readonly T[]): T => l[l.length - 1]!;
const AVEC = EPREUVES.filter((n) => n > 0);

/** The stairs of a challenge: each step is an account of its own, between its own two threads. */
describe('escalier du challenge, la geometrie', () => {
  it('une seule ligne par marche : un compte n a jamais deux avenirs a la fois', () => {
    for (const n of EPREUVES) {
      expect(passes(n).length).toBe(Math.max(1, n));
      expect(marches(n).length).toBe(n + 1);
      for (const ligne of passes(n))
        ligne.slice(1).forEach(([x], i) => expect(x).toBeGreaterThan(ligne[i]![0]));
    }
  });

  it('la derniere epreuve reste ouverte : elle a frole ses deux fils, et finit loin des deux', () => {
    for (const n of AVEC) {
      const m = marches(n)[n - 1]!;
      const ys = fin(passes(n)).map(([, y]) => y);
      const part = (y: number) => (m.limite - y) / (m.limite - m.objectif!);
      expect(part(fin(ys))).toBeGreaterThan(0.4);
      expect(part(fin(ys))).toBeLessThan(0.6);
      expect(part(Math.max(...ys))).toBeLessThan(0.2);
      expect(part(Math.min(...ys))).toBeGreaterThan(0.65);
      expect(fin(fin(passes(n)))[0]).toBe(A);
      expect(m.passe).toBe(JAMAIS);
    }
  });

  it('le compte de recompenses n est jamais gagne d avance : pas de ligne apres des epreuves, ouvert quand il est seul', () => {
    for (const n of AVEC) {
      const haut = marches(n)[n]!;
      expect([haut.objectif, haut.nait, haut.passe]).toEqual([null, JAMAIS, JAMAIS]);
    }
    const seul = marches(0)[0]!;
    const ligne = passes(0)[0]!;
    expect([seul.objectif, seul.nait, ligne[0]]).toEqual([null, 0, [DE, seul.depart]]);
    expect(fin(ligne)[1]).toBeGreaterThan(seul.depart);
    expect(fin(ligne)[1]).toBeLessThan(seul.limite);
  });

  it('il est tout en haut, au-dessus du dernier objectif, et sa limite finit au bord', () => {
    for (const n of AVEC) {
      const ms = marches(n);
      expect(ms[n]!.limite).toBeLessThan(ms[n - 1]!.objectif! - 40);
      expect(ms[n]!.a).toBe(LARGE);
      expect(ms[n]!.limite).toBeGreaterThan(60);
    }
  });

  it('chaque compte repart du milieu de son couloir, plus bas que l objectif atteint', () => {
    for (const n of EPREUVES) {
      const ms = marches(n);
      ms.slice(0, n).forEach((m, k) => {
        expect(m.limite - m.depart).toBeCloseTo(ms[0]!.limite - ms[0]!.depart, 6);
        expect(m.depart - m.objectif!).toBeCloseTo(ms[0]!.depart - ms[0]!.objectif!, 6);
        expect(Math.abs(m.limite + m.objectif! - 2 * m.depart)).toBeLessThan(10);
        const suivante = ms[k + 1]!;
        if (suivante.objectif === null) return;
        expect(suivante.limite).toBeLessThan(m.limite - 36);
        expect(suivante.depart).toBeGreaterThan(m.objectif! + 15);
      });
    }
  });

  it('les marches tiennent dans le champ, la place des mots comprise', () => {
    for (const n of EPREUVES) {
      const ms = marches(n);
      for (const m of ms) {
        expect(m.de).toBeGreaterThanOrEqual(0);
        expect(m.a).toBeLessThanOrEqual(LARGE);
        expect(m.limite).toBeLessThan(HAUT - 30);
      }
      expect([ms[0]!.debut, Math.max(...ms.map((m) => m.fin))]).toEqual([DE, A]);
    }
  });

  it('une ligne reste entre ses deux fils ; reussie, elle finit sur son objectif', () => {
    for (const n of EPREUVES) {
      const ms = marches(n);
      passes(n).forEach((ligne, k) => {
        const m = ms[k]!;
        expect(ligne[0]).toEqual([m.debut, m.depart]);
        for (let i = 0; i <= 60; i++) {
          const y = hauteurDe(souple(ligne), i / 60);
          expect(y).toBeLessThan(m.limite - 10);
          expect(y).toBeGreaterThan((m.objectif ?? 0) - 0.02);
        }
        if (k < n - 1) expect(fin(ligne)).toEqual([m.fin, m.objectif]);
      });
    }
  });

  it('aucune ligne ne court d une marche a la suivante : le passage descend, ce n est pas une courbe de gains', () => {
    for (const n of EPREUVES) {
      const lignes = passes(n);
      expect(passages(n).length).toBe(Math.max(0, n - 1));
      passages(n).forEach(([de, a], k) => {
        expect(de).toEqual(fin(lignes[k]!));
        expect(a).toEqual(lignes[k + 1]![0]);
        expect(a![0]).toBeGreaterThan(de![0] + 20);
        expect(a![1]).toBeGreaterThan(de![1] + 15);
      });
    }
  });

  it('un couloir s allume quand la main y arrive, et s eteint a son objectif, l un apres l autre', () => {
    for (const n of AVEC) {
      const ms = marches(n).slice(0, n);
      ms.forEach((m, k) => {
        expect(m.nait).toBeCloseTo(partDuTemps(m.debut), 6);
        if (k < n - 1) {
          expect(m.passe).toBeCloseTo(partDuTemps(m.fin), 6);
          expect(m.passe).toBeLessThan(ms[k + 1]!.nait);
        }
      });
      expect(ms[0]!.nait).toBe(0);
    }
  });

  it('la main est sur la ligne de sa marche, et glisse de l objectif au depart suivant sans saut', () => {
    for (const n of EPREUVES) {
      passes(n).forEach((ligne, k) => {
        const m = marches(n)[k]!;
        expect(hauteur(n, partDuTemps(m.debut))).toBeCloseTo(m.depart, 4);
        expect(hauteur(n, partDuTemps((m.debut + m.fin) / 2))).toBeCloseTo(
          hauteurDe(souple(ligne), 0.5),
          4,
        );
      });
      let avant = hauteur(n, 0);
      for (let i = 1; i <= 400; i++) {
        const y = hauteur(n, i / 400);
        expect(Math.abs(y - avant)).toBeLessThan(5);
        avant = y;
      }
      expect(hauteur(n, 1)).toBeCloseTo(fin(fin(passes(n)))[1], 6);
    }
  });

  it('le faisceau s arrete sur la limite de la marche ou est la main, sans saut entre deux marches', () => {
    for (const n of EPREUVES) {
      passes(n).forEach((_, k) => {
        const m = marches(n)[k]!;
        expect(sol(n, partDuTemps((m.debut + m.fin) / 2))).toBeCloseTo(m.limite, 6);
      });
      expect(sol(n, 1)).toBeCloseTo(marches(n)[Math.max(0, n - 1)]!.limite, 6);
      let avant = sol(n, 0);
      for (let i = 1; i <= 400; i++) {
        const y = sol(n, i / 400);
        expect(Math.abs(y - avant)).toBeLessThan(8);
        avant = y;
      }
    }
  });

  it('la lumiere nait et finit en fondu sous chaque ligne, eteinte entre deux', () => {
    for (const n of EPREUVES) {
      const m = masque(n);
      expect(m.split('transparent').length - 1).toBe(2 * passes(n).length);
      const parts = [...m.matchAll(/([\d.]+)%/g)].map((p) => Number(p[1]));
      parts.slice(1).forEach((p, i) => expect(p).toBeGreaterThan(parts[i]!));
    }
  });

  it('un nombre hors des modeles rentre dans leurs bornes', () => {
    expect(marches(-2)).toEqual(marches(0));
    expect(marches(9)).toEqual(marches(3));
  });
});
