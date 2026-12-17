import { describe, expect, it } from 'vitest';

import { formulesInterdites } from '@/lib/pedagogie/constants';

import { COPY_PRATIQUE, remplir } from './copy-pratique';
import {
  BougiesExerciceSchema,
  ExerciceSchema,
  camera,
  caseDuCadran,
  coupeUnVendredi,
  dureeDesNaissances,
  echelleDe,
  evaluerEtape,
  minuteLue,
  naissance,
  noteDuProcessus,
  pasLePlusDifficile,
  placerBougies,
  placerZone,
  premierPasDivergent,
  rangDepuis,
  texteDuChoix,
  transformDe,
  type Etape,
  type PrixBougie,
} from './exercice';
import { bougiesSynthetiques, exerciceSynthetique } from './exercice-synthetique';

// SYNTHETIC fixtures only (exercice-synthetique.ts): the repository of the app is public.
const plate = (t: string, prix: number): PrixBougie => ({ t, o: prix, h: prix, l: prix, c: prix });
const b = (t: string, o: number, h: number, l: number, c: number): PrixBougie => ({
  t,
  o,
  h,
  l,
  c,
});
const CHAMP = { largeur: 100, hauteur: 50 };
const etape = (i: number): Etape => exerciceSynthetique().etapes[i]!;

describe('le schema de l exercice', () => {
  it('accepte l exercice et ses prix temoins', () => {
    expect(ExerciceSchema.safeParse(exerciceSynthetique()).success).toBe(true);
    expect(BougiesExerciceSchema.safeParse(bougiesSynthetiques()).success).toBe(true);
  });

  it('refuse un champ inconnu, a la racine, dans une etape, dans une citation, dans une bougie', () => {
    const racine = { ...exerciceSynthetique(), solde: 1 };
    expect(ExerciceSchema.safeParse(racine).success).toBe(false);
    const dansEtape = exerciceSynthetique();
    Object.assign(dansEtape.etapes[0]!, { reponse: 'x' });
    expect(ExerciceSchema.safeParse(dansEtape).success).toBe(false);
    const dansCitation = exerciceSynthetique();
    Object.assign(dansCitation.etapes[0]!.eliott![0]!, { auteur: 'x' });
    expect(ExerciceSchema.safeParse(dansCitation).success).toBe(false);
    const prix = bougiesSynthetiques();
    Object.assign(prix.film.bougies[0]!, { v: 10 });
    expect(BougiesExerciceSchema.safeParse(prix).success).toBe(false);
  });

  it('refuse un attendu hors des options, un piege de trop, un piege sur la bonne reponse', () => {
    const hors = exerciceSynthetique();
    hors.etapes[0]!.attendu = 3;
    expect(ExerciceSchema.safeParse(hors).success).toBe(false);
    const pieges = exerciceSynthetique();
    pieges.etapes[0]!.pieges = [null, 'a'];
    expect(ExerciceSchema.safeParse(pieges).success).toBe(false);
    const piegeJuste = exerciceSynthetique();
    piegeJuste.etapes[0]!.pieges = ['a', 'b', 'c'];
    expect(ExerciceSchema.safeParse(piegeJuste).success).toBe(false);
  });

  it('accepte une etape sans attendu (lecture libre) ; refuse une zone a l envers, un estompage inconnu, un film avant la coupe', () => {
    const libre = exerciceSynthetique();
    delete libre.etapes[0]!.attendu;
    expect(ExerciceSchema.safeParse(libre).success).toBe(true);
    const zone = exerciceSynthetique();
    const e2 = zone.etapes[1]!;
    if (e2.type !== 'zone-a-choisir') throw new Error('e2 est une zone');
    e2.zones[0] = { ...e2.zones[0]!, haut: 1.2, bas: 1.21 };
    expect(ExerciceSchema.safeParse(zone).success).toBe(false);
    const estompage = exerciceSynthetique();
    estompage.estompage = ['e9'];
    expect(ExerciceSchema.safeParse(estompage).success).toBe(false);
    const film = exerciceSynthetique();
    film.marche.film.depuis = '2019-01-10T00:00:00Z';
    expect(ExerciceSchema.safeParse(film).success).toBe(false);
  });

  it('les prix : une meche qui ne contient pas son corps, un film avant la coupe, un detail apres elle sont refuses', () => {
    const meche = bougiesSynthetiques();
    meche.detail.bougies[0] = { ...meche.detail.bougies[0]!, h: meche.detail.bougies[0]!.o - 0.01 };
    expect(BougiesExerciceSchema.safeParse(meche).success).toBe(false);
    const film = bougiesSynthetiques();
    film.film.bougies[0] = { ...film.film.bougies[0]!, t: '2019-01-11T05:00:00Z' };
    expect(BougiesExerciceSchema.safeParse(film).success).toBe(false);
    const detail = bougiesSynthetiques();
    detail.detail.bougies.push(plate('2019-01-12T00:00:00Z', 1.2));
    expect(BougiesExerciceSchema.safeParse(detail).success).toBe(false);
  });
});

describe('placer les bougies', () => {
  it('x par rang, jamais par date : trois jours sans bougie ne creusent aucun trou', () => {
    const serie = [
      b('2019-01-04T21:00:00Z', 1, 1.2, 0.9, 1.1),
      b('2019-01-07T21:00:00Z', 1.1, 1.3, 1, 1.2),
      b('2019-01-08T21:00:00Z', 1.2, 1.4, 1.1, 1.3),
    ];
    const { bougies, pas } = placerBougies(serie, { debut: 0, fin: 3 }, CHAMP);
    expect(bougies.map((x) => x.x)).toEqual([pas / 2, pas * 1.5, pas * 2.5]);
  });

  it('l echelle se recale sur la fenetre visible, avec une marge', () => {
    const serie = [
      b('2019-01-01T00:00:00Z', 5, 10, 1, 6),
      b('2019-01-02T00:00:00Z', 2, 3, 1.9, 2.5),
    ];
    const e = echelleDe(serie, { debut: 1, fin: 2 }, [], 0.1);
    expect(e.haut).toBeCloseTo(3.11, 10);
    expect(e.bas).toBeCloseTo(1.79, 10);
    const { bougies } = placerBougies(serie, { debut: 1, fin: 2 }, CHAMP);
    expect(bougies).toHaveLength(1);
    expect(bougies[0]!.haut).toBeGreaterThan(0);
    expect(bougies[0]!.bas).toBeLessThan(CHAMP.hauteur);
  });

  it('un prix a montrer (une zone) agrandit l echelle', () => {
    const serie = [b('2019-01-01T00:00:00Z', 2, 3, 1.9, 2.5)];
    expect(echelleDe(serie, { debut: 0, fin: 1 }, [4], 0).haut).toBe(4);
  });

  it('une fenetre d une seule bougie : au milieu du champ, tout le pas', () => {
    const { bougies, pas, champ } = placerBougies(
      [b('2019-01-01T00:00:00Z', 1, 2, 0.5, 1.5)],
      { debut: 0, fin: 1 },
      CHAMP,
    );
    expect(pas).toBe(100);
    expect(bougies[0]!.x).toBe(50);
    expect(champ.demi).toBeCloseTo(31, 10);
  });

  it('une bougie plate (haut = bas) garde une hauteur, son corps dedans, et l echelle reste finie', () => {
    const { bougies, echelle } = placerBougies(
      [plate('2019-01-01T00:00:00Z', 1.5)],
      { debut: 0, fin: 1 },
      CHAMP,
    );
    const [x] = bougies;
    expect(Number.isFinite(echelle.haut) && Number.isFinite(echelle.bas)).toBe(true);
    expect(echelle.haut).toBeGreaterThan(echelle.bas);
    expect(x!.bas).toBeGreaterThan(x!.haut);
    expect(x!.ouvre).toBeGreaterThanOrEqual(x!.haut);
    expect(x!.ouvre).toBeLessThanOrEqual(x!.bas);
    expect(Number.isFinite((x!.ouvre - x!.haut) / (x!.bas - x!.haut))).toBe(true);
  });

  it('le prix monte quand y descend', () => {
    const { bougies } = placerBougies(
      [b('2019-01-01T00:00:00Z', 1, 2, 0.5, 1.5)],
      { debut: 0, fin: 1 },
      CHAMP,
    );
    expect(bougies[0]!.haut).toBeLessThan(bougies[0]!.ferme);
    expect(bougies[0]!.ferme).toBeLessThan(bougies[0]!.ouvre);
  });

  it('une fenetre vide ou hors de la serie est refusee', () => {
    const serie = [plate('2019-01-01T00:00:00Z', 1)];
    expect(() => echelleDe(serie, { debut: 0, fin: 0 })).toThrow(RangeError);
    expect(() => echelleDe(serie, { debut: 0, fin: 2 })).toThrow(RangeError);
  });

  it('rang depuis un instant : le premier rang a ou apres lui, la longueur quand aucun', () => {
    const { contexte } = bougiesSynthetiques();
    expect(rangDepuis(contexte.bougies, '2019-01-10T22:00:00Z')).toBe(9);
    expect(rangDepuis(contexte.bougies, '2020-01-01T00:00:00Z')).toBe(10);
  });
});

describe('placer une zone', () => {
  const echelle = { haut: 2, bas: 1 };
  it('dedans : ses bords a leur prix', () => {
    expect(placerZone({ haut: 1.75, bas: 1.5 }, echelle, 100)).toEqual({
      haut: 25,
      bas: 50,
      dedans: true,
      coupee: false,
    });
  });
  it('a cheval sur le bord : coupee au champ', () => {
    const z = placerZone({ haut: 2.5, bas: 1.9 }, echelle, 100);
    expect(z.haut).toBe(0);
    expect(z.bas).toBeCloseTo(10, 10);
    expect([z.dedans, z.coupee]).toEqual([true, true]);
  });
  it('hors de la fenetre, au-dessus comme au-dessous : absente', () => {
    expect(placerZone({ haut: 3, bas: 2.5 }, echelle, 100).dedans).toBe(false);
    expect(placerZone({ haut: 0.9, bas: 0.5 }, echelle, 100).dedans).toBe(false);
  });
});

describe('la camera qui descend d une unite', () => {
  it('toute la fenetre a la meme echelle : aucun mouvement', () => {
    const e = { haut: 2, bas: 1 };
    expect(camera(10, { debut: 0, fin: 10 }, e, e)).toEqual({ sx: 1, sy: 1, tx: -0, ty: -0 });
  });
  it('les deux dernieres de dix, sur la moitie haute des prix : la part vient remplir le champ', () => {
    const c = camera(10, { debut: 8, fin: 10 }, { haut: 2, bas: 1 }, { haut: 2, bas: 1.5 });
    expect(c.sx).toBeCloseTo(5, 10);
    expect(c.tx).toBeCloseTo(-4, 10);
    expect(c.sy).toBeCloseTo(2, 10);
    expect(c.ty).toBeCloseTo(0, 10);
    expect(transformDe(c)).toBe('translate(-400%, 0%) scale(5, 2)');
  });
});

describe('evaluer, noter, corriger', () => {
  const ex = exerciceSynthetique();
  const JUSTES = [1, 0, 1, 0];
  const FAUSSES = [0, 2, 3, 1];

  it('une etape : juste, ecart avec son piege, lecture libre quand l attendu est absent', () => {
    expect(evaluerEtape(etape(0), 1)).toEqual({ verdict: 'juste', piege: null });
    expect(evaluerEtape(etape(0), 2)).toEqual({ verdict: 'ecart', piege: 'piege-un-c' });
    const libre = etape(0);
    delete libre.attendu;
    expect(evaluerEtape(libre, 0)).toEqual({ verdict: 'sans-attendu', piege: null });
    expect(() => evaluerEtape(etape(0), 3)).toThrow(RangeError);
    expect(() => evaluerEtape(etape(0), -1)).toThrow(RangeError);
  });

  it('toutes justes : la note est pleine, aucun pas divergent, le cadran dit decision juste', () => {
    const note = noteDuProcessus(ex, JUSTES);
    expect([note.justes, note.jugees]).toEqual([4, 4]);
    expect(note.regles).toEqual(['Regle temoin un', 'Regle temoin deux']);
    expect(premierPasDivergent(ex, JUSTES)).toBeNull();
    expect(caseDuCadran(true, 'baisse')).toEqual({ decision: 'juste', marche: 'a-baisse' });
  });

  it('toutes fausses : note nulle, le premier pas divergent est le premier, jamais le dernier', () => {
    expect(noteDuProcessus(ex, FAUSSES).justes).toBe(0);
    expect(premierPasDivergent(ex, FAUSSES)).toBe(0);
    expect(premierPasDivergent(ex, [1, 0, 0, 1])).toBe(2);
  });

  it('attendu absent : l etape n est pas jugee, ni comptee, ni prise pour un ecart', () => {
    const libre = exerciceSynthetique();
    delete libre.etapes[0]!.attendu;
    const note = noteDuProcessus(libre, [2, 0, 1, 0]);
    expect([note.justes, note.jugees]).toEqual([3, 3]);
    expect(premierPasDivergent(libre, [2, 0, 1, 0])).toBeNull();
  });

  it('une decision par etape, ni plus ni moins', () => {
    expect(() => noteDuProcessus(ex, [1, 0, 1])).toThrow(RangeError);
  });

  it('le pas le plus difficile : le plus de pieges parmi ceux qu il a commentes, le premier a egalite', () => {
    expect(pasLePlusDifficile(ex)).toBe(2);
    const sans = exerciceSynthetique();
    delete sans.etapes[2]!.eliott;
    expect(pasLePlusDifficile(sans)).toBe(0);
  });

  it('le cadran : une mauvaise decision peut gagner, une bonne peut perdre', () => {
    expect(caseDuCadran(false, 'baisse')).toEqual({ decision: 'a-revoir', marche: 'a-baisse' });
    expect(caseDuCadran(true, 'hausse')).toEqual({ decision: 'juste', marche: 'n-a-pas-baisse' });
    expect(caseDuCadran(false, 'range')).toEqual({
      decision: 'a-revoir',
      marche: 'n-a-pas-baisse',
    });
  });
});

describe('textes et temps', () => {
  it('le texte d un choix : l option, ou la zone et ce qu elle est', () => {
    expect(texteDuChoix(etape(0), 1)).toBe('Option un-b');
    expect(texteDuChoix(etape(1), 0)).toBe(`A${String.fromCharCode(0xa0)}: Zone temoin haute`);
  });

  it('une minute se lit sans heure nulle', () => {
    expect(minuteLue('00:24:10')).toBe('24:10');
    expect(minuteLue('01:03:20')).toBe('1:03:20');
  });

  it('les naissances : une a une, chacune bornee entre 0 et 1', () => {
    expect(naissance(0, 0, 40, 240)).toBe(0);
    expect(naissance(0, 120, 40, 240)).toBe(0.5);
    expect(naissance(2, 40, 40, 240)).toBe(0);
    expect(naissance(1, 1000, 40, 240)).toBe(1);
    expect(dureeDesNaissances(120, 40, 240)).toBe(5000);
    expect(dureeDesNaissances(0, 40, 240)).toBe(0);
  });

  it('une coupe un vendredi', () => {
    expect(coupeUnVendredi('2026-10-16T20:59:00Z')).toBe(true);
    expect(coupeUnVendredi('2019-01-11T05:59:00Z')).toBe(true);
    expect(coupeUnVendredi('2019-01-10T05:59:00Z')).toBe(false);
  });

  it('les libelles : aucune formule interdite, aucun montant, chaque nom rempli', () => {
    const textes = Object.values(COPY_PRATIQUE);
    expect(textes.flatMap((t) => formulesInterdites(t))).toEqual([]);
    expect(
      textes.filter((t) => /€|\$|\bsolde\b|\bgains?\b|classement|pr[eê]t pour le r[eé]el/i.test(t)),
    ).toEqual([]);
    expect(remplir(COPY_PRATIQUE['pratique.etape'], { n: 2, total: 4 })).toBe('Décision 2 sur 4');
    expect(remplir('{x} et {y}', { x: 1 })).toBe('1 et {y}');
  });
});
