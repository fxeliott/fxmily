import { describe, expect, it } from 'vitest';

import { SYSTEME_IMAGINAIRE, simuler } from '../simulateur';
import { pireBaisse } from '../simulateur-lecture';
import {
  corpsEnJeu,
  creuxDe,
  echelle,
  enJeu,
  grain,
  placeDuGrain,
  PLANCHER,
  sorts,
} from './f-carte7-mise';

const GAIN = SYSTEME_IMAGINAIRE.gainEnR;
const jouer = (double: boolean, risquePct: number, graine: number) =>
  simuler({
    ...SYSTEME_IMAGINAIRE,
    risquePct,
    graine,
    dimensionnement: double ? 'double-apres-perte' : 'fixe',
  });
const x = (j: number) => j * 10;
const y = (v: number) => 500 - v;
const points = (d: string) =>
  [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);

describe('carte 7, ce qui est en jeu', () => {
  it('chaque trade finit a l un des deux bouts de ce qui etait en jeu, aux deux tailles', () => {
    for (const double of [false, true])
      for (const graine of [1, 42, 236223201, 1653562408])
        for (const risque of [0.1, 2, 25]) {
          const t = jouer(double, risque, graine);
          const jeu = enJeu(t.capital, t.issues, risque, GAIN, double);
          expect(jeu).toHaveLength(t.issues.length);
          t.issues.forEach((gagne, i) => {
            expect(t.capital[i + 1]! - (gagne ? jeu[i]!.haut : jeu[i]!.bas)).toBeCloseTo(0, 8);
          });
        }
  });

  it('apres une perte la part en jeu double, apres un gain elle revient ; a taille fixe elle ne change pas', () => {
    const issues = [false, false, true, true];
    const capital = [100, 98, 94.08, 103.1, 105.6];
    const part = (double: boolean) =>
      enJeu(capital, issues, 2, GAIN, double).map((m, i) =>
        Math.round(((capital[i]! - m.bas) / capital[i]!) * 100),
      );
    expect(part(true)).toEqual([2, 4, 8, 2]);
    expect(part(false)).toEqual([2, 2, 2, 2]);
  });

  it('jamais plus que tout le compte en jeu', () => {
    const jeu = enJeu([100, 75, 37.5, 10], [false, false, false, false], 25, GAIN, true);
    expect(jeu.map((m) => m.bas)).toEqual([75, 37.5, 0, 0]);
  });

  it('la matiere ne montre que les trades deja joues, et se ferme sur le compte', () => {
    const t = jouer(true, 2, 42);
    const jeu = enJeu(t.capital, t.issues, 2, GAIN, true);
    const p = points(corpsEnJeu(jeu, t.capital, x, y, 3));
    // The account before, three tops, the account after the third trade, then the three bottoms backwards: the body is
    // closed on the path at both ends, never on a wall.
    expect(p).toHaveLength(8);
    expect(Math.max(...p.map(([px]) => px!))).toBe(30);
    expect(p[0]).toEqual([0, y(t.capital[0]!)]);
    expect(p[4]![1]).toBeCloseTo(y(t.capital[3]!), 1);
    expect([p[1]![0], p[7]![0]]).toEqual([5, 5]);
    expect(corpsEnJeu(jeu, t.capital, x, y, 9999)).toBe(
      corpsEnJeu(jeu, t.capital, x, y, t.issues.length),
    );
  });

  it('aucune matiere avant le premier trade', () => {
    expect(corpsEnJeu([{ bas: 98, haut: 102.4 }], [100, 98], x, y, 0)).toBe('');
    expect(corpsEnJeu([], [100], x, y, 5)).toBe('');
  });
});

describe('carte 7, la hauteur d un compte', () => {
  it('une meme baisse a la meme hauteur, en haut comme en bas ; tout tient entre le dessus et le sol', () => {
    const h = echelle([40, 100, 1600], 34, 202);
    expect(h(1600)).toBeCloseTo(34, 8);
    expect(h(40)).toBeCloseTo(202, 8);
    expect(h(800) - h(1600)).toBeCloseTo(h(50) - h(100), 8);
    expect(h(100)).toBeGreaterThan(34);
    for (const graine of [1, 42, 236223201])
      for (const risque of [0.1, 2, 25]) {
        const t = jouer(true, risque, graine);
        const valeurs = [
          ...t.capital,
          ...enJeu(t.capital, t.issues, risque, GAIN, true).flatMap((m) => [m.haut, m.bas]),
        ];
        const e = echelle(valeurs, 34, 202);
        expect(valeurs.filter((v) => e(v) < 33.99 || e(v) > 202.01)).toEqual([]);
      }
  });

  it('un compte vide est sur le sol, et le depart est toujours dans le dessin', () => {
    const h = echelle([100, 150, 0.5], 34, 202);
    expect(h(0)).toBe(h(PLANCHER));
    expect(h(0)).toBeCloseTo(202, 8);
    expect(echelle([], 34, 202)(100)).toBe(34);
    expect(echelle([200, 300], 34, 202)(100)).toBeCloseTo(202, 8);
  });
});

describe('carte 7, ce que deviennent cent comptes', () => {
  it('un rond par compte, les vides d abord, le sien au bord de son cote, aucun ne se touche, du telephone au grand ecran', () => {
    const cas: readonly (readonly [number, boolean])[] = [
      [0, false],
      [1, true],
      [61, true],
      [61, false],
      [100, true],
    ];
    for (const largeur of [240, 288, 326, 560, 720, 960])
      for (const [vides, tienVide] of cas) {
        const l = sorts(vides, tienVide, largeur);
        expect(l).toHaveLength(100);
        expect(l.filter((p) => p.vide)).toHaveLength(vides);
        const tien = l.filter((p) => p.tien);
        expect([tien.length, tien[0]!.vide]).toEqual([1, tienVide]);
        // Read from the left, the emptied ones first: their share of the width is their share of the hundred.
        const fin = Math.max(0, ...l.filter((p) => p.vide).map((p) => p.cx));
        expect(l.every((p) => p.vide || p.cx >= fin)).toBe(true);
        expect(l.every((p) => p.cx > 0 && p.cx < largeur)).toBe(true);
        expect(new Set(l.map((p) => `${p.cx}/${p.cy}`)).size).toBe(100);
      }
  });
});

describe('carte 7, le creux de la pire baisse', () => {
  it('le creux va du sommet au retour a ce niveau, pas plus loin', () => {
    const capital = [100, 110, 90, 95, 112, 120];
    const { sommet, creux } = pireBaisse(capital);
    const p = points(creuxDe(capital, sommet, creux, x, y));
    expect(p).toEqual([
      [10, y(110)],
      [20, y(90)],
      [30, y(95)],
      [40, y(110)],
    ]);
  });

  it('un compte qui ne revient pas garde son creux ouvert jusqu au bout ; rien quand rien n a baisse', () => {
    expect(points(creuxDe([100, 80, 90], 0, 1, x, y))).toEqual([
      [0, y(100)],
      [10, y(80)],
      [20, y(90)],
      [20, y(100)],
    ]);
    expect(creuxDe([100, 110], 0, 0, x, y)).toBe('');
  });
});

describe('carte 7, les cent points', () => {
  it('ils restent separes et dans leur colonne, du telephone au grand ecran, meme tous dans une colonne', () => {
    for (const largeur of [280, 350, 640, 704, 960])
      for (const pile of [1, 4, 16, 61, 100]) {
        const { r, pas, parRang } = grain(largeur, pile);
        const colonne = largeur / 50;
        expect(2 * r).toBeLessThanOrEqual(colonne / parRang);
        expect(2 * r).toBeLessThanOrEqual(pas);
        expect(r).toBeGreaterThan(largeur >= 640 ? 2 : 0.9);
        expect(Math.ceil(pile / parRang) * pas).toBeLessThanOrEqual(220.01);
        const vus = new Set<string>();
        for (let rang = 0; rang < pile; rang++) {
          const { part, rangee } = placeDuGrain(rang, parRang);
          expect(part * colonne - r).toBeGreaterThanOrEqual(0);
          expect(part * colonne + r).toBeLessThanOrEqual(colonne);
          vus.add(`${part}/${rangee}`);
        }
        expect(vus.size).toBe(pile);
      }
  });

  it('une pile basse reste d un seul point de large', () => {
    expect(grain(960, 4).parRang).toBe(1);
    expect(grain(960, 100).parRang).toBeGreaterThan(1);
  });
});
