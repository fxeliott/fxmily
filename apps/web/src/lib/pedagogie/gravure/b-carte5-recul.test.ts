import { describe, expect, it } from 'vitest';

import { REFLETS, corpsRond, placeDe, type Bougie } from './b-carte5-bougie';
import {
  BOUGIES,
  CHAMP,
  COUPE,
  CREUX,
  ENTREE,
  LIMITE,
  RANGS,
  SCENARIO,
  SORTIE,
  ZONE,
  chaleurA,
  cheminJusqua,
  ecart,
  enCours,
  instant,
  prixA,
  scenario,
} from './b-carte5-recul';

/** The story of card 5 is in its candles: what the drawing claims is judged on the numbers it is drawn from. */

describe('le prix de la carte 5 : une seule histoire', () => {
  it('chaque bougie ouvre ou la precedente a ferme, ses meches tiennent son corps, dans le champ', () => {
    expect(BOUGIES).toHaveLength(24);
    BOUGIES.forEach((b, i) => {
      if (i > 0) expect(b.ouvre).toBe(BOUGIES[i - 1]!.ferme);
      expect(b.haut).toBeLessThan(Math.min(b.ouvre, b.ferme));
      expect(b.bas).toBeGreaterThan(Math.max(b.ouvre, b.ferme));
      expect(b.haut).toBeGreaterThanOrEqual(0);
      expect(b.bas).toBeLessThanOrEqual(CHAMP.hauteur);
      expect(Math.abs(b.ferme - b.ouvre)).toBeGreaterThanOrEqual(2);
    });
  });

  it('apres l entree le prix recule contre lui : aucune cloture ne revient a l entree avant la coupe', () => {
    for (let i = RANGS.entree + 1; i <= RANGS.coupe; i++)
      expect(BOUGIES[i]!.ferme).toBeGreaterThan(ENTREE.y);
  });

  it('« moins 1 % » est atteint pour la premiere fois a la coupe', () => {
    for (let i = RANGS.entree + 1; i < RANGS.coupe; i++)
      expect(BOUGIES[i]!.bas).toBeLessThan(COUPE.y);
    expect(BOUGIES[RANGS.coupe]!.ferme).toBe(COUPE.y);
  });

  it('sa zone n est touchee qu apres la coupe, le creux tombe dedans, puis le prix repasse au-dessus de l entree', () => {
    for (let i = RANGS.entree + 1; i <= RANGS.coupe; i++)
      expect(BOUGIES[i]!.bas).toBeLessThan(ZONE.haut);
    expect(CREUX.y).toBeGreaterThan(ZONE.haut);
    expect(CREUX.y).toBeLessThan(ZONE.bas);
    expect(Math.max(...BOUGIES.slice(RANGS.entree + 1).map((b) => b.ferme))).toBe(CREUX.y);
    expect(SORTIE.y).toBeLessThan(ENTREE.y);
  });

  it('sa zone et sa limite commencent a son entree : rien a acheter avant, dans la bande', () => {
    expect(ZONE.gauche).toBeGreaterThanOrEqual(ENTREE.x);
    expect(ZONE.haut).toBeGreaterThan(ENTREE.y + (COUPE.y - ENTREE.y));
  });

  it('une bougie se voit : au moins 12 px de large sur ordinateur, 8 px au telephone, et de l air entre deux', () => {
    // The field on the page: 470 px on a screen of 1200, 309 px on a phone of 390.
    const large = CHAMP.demi * 2;
    expect((large * 470) / CHAMP.largeur).toBeGreaterThanOrEqual(12);
    expect((large * 309) / CHAMP.largeur).toBeGreaterThanOrEqual(8);
    expect(BOUGIES[1]!.x - BOUGIES[0]!.x - large).toBeGreaterThanOrEqual(large / 2);
  });

  it('sa limite est sous sa zone : le prix l approche, aucune bougie ne la touche', () => {
    expect(LIMITE).toBeGreaterThan(ZONE.bas);
    expect(LIMITE).toBeLessThan(CHAMP.hauteur);
    const plusBas = Math.max(...BOUGIES.map((b) => b.bas));
    expect(plusBas).toBeLessThan(LIMITE - 3);
    expect(plusBas).toBeGreaterThan(LIMITE - 12);
  });

  it('le prix s ecarte franchement deux fois de son scenario, une fois au-dessus, une fois au-dessous, et finit plus bas', () => {
    const scenarioA = (x: number) => {
      const i = Math.max(
        1,
        SCENARIO.findIndex((p) => p[0] >= x),
      );
      const [p, q] = [SCENARIO[i - 1]!, SCENARIO[i]!];
      return p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0]);
    };
    expect(SCENARIO[0]).toEqual([ENTREE.x, ENTREE.y]);
    const creux = Math.max(...SCENARIO.map((p) => p[1]));
    expect(creux).toBeGreaterThan(ZONE.haut);
    expect(creux).toBeLessThan(ZONE.bas);
    const ecarts = BOUGIES.slice(RANGS.entree + 1).map((b) => scenarioA(b.x) - prixA(b.x));
    expect(Math.max(...ecarts)).toBeGreaterThan(20);
    expect(Math.min(...ecarts)).toBeLessThan(-30);
    expect(SORTIE.y).toBeGreaterThan(SCENARIO.at(-1)![1] + 20);
  });

  it('les instants se suivent : entree, coupe, creux, fin', () => {
    expect(instant(ENTREE)).toBe(0.25);
    expect(instant(COUPE)).toBeCloseTo(0.5833, 4);
    expect(instant(CREUX)).toBeGreaterThan(instant(COUPE));
    expect(instant(SORTIE)).toBe(1);
  });

  it('le prix sous la main : les deux bouts, l entree, la coupe, et hors du champ', () => {
    expect(prixA(0)).toBe(BOUGIES[0]!.ouvre);
    expect(prixA(-50)).toBe(BOUGIES[0]!.ouvre);
    expect(prixA(CHAMP.largeur)).toBe(SORTIE.y);
    expect(prixA(CHAMP.largeur + 50)).toBe(SORTIE.y);
    expect(prixA(ENTREE.x)).toBe(ENTREE.y);
    expect(prixA(COUPE.x)).toBe(COUPE.y);
  });
});

describe('la bougie en cours', () => {
  it('elle grandit depuis son ouverture', () => {
    const b = BOUGIES[12]!;
    expect(enCours(12 / 24).bougie).toEqual({
      x: b.x,
      ouvre: b.ouvre,
      ferme: b.ouvre,
      haut: b.ouvre,
      bas: b.ouvre,
    });
    const milieu = enCours(12.5 / 24);
    expect([milieu.rang, milieu.faits]).toEqual([12, 0.5]);
    expect(milieu.bougie?.ferme).toBe((b.ouvre + b.ferme) / 2);
    expect(milieu.bougie?.haut).toBe((b.ouvre + b.haut) / 2);
    expect(milieu.bougie?.bas).toBe((b.ouvre + b.bas) / 2);
  });

  it('au bout, tout est decouvert et plus aucune n est en cours ; hors des bornes, le bout le plus proche', () => {
    expect(enCours(1)).toEqual({ faits: 1, rang: 24, bougie: null });
    expect(enCours(3)).toEqual(enCours(1));
    expect(enCours(-1)).toEqual(enCours(0));
    expect(enCours(0).faits).toBe(0);
  });
});

describe('une bougie dans son champ', () => {
  const lue = (b: Bougie) => placeDe(b, { largeur: 200, hauteur: 100, demi: 5 });

  it('sa meche va de son plus haut a son plus bas, son corps de son ouverture a sa cloture, centre sur elle', () => {
    const baisse = { x: 50, ouvre: 20, ferme: 60, haut: 10, bas: 90 };
    expect(lue(baisse)).toEqual({
      meche: { x1: '25%', x2: '25%', y1: '10%', y2: '90%' },
      corps: { x: '22.5%', y: '20%', width: '5%', height: '40%' },
    });
    expect(lue({ ...baisse, ouvre: 60, ferme: 20 })).toEqual(lue(baisse));
  });

  it('une bougie qui n a pas encore bouge ne donne jamais un nombre illisible', () => {
    const nee = lue({ x: 50, ouvre: 20, ferme: 20, haut: 20, bas: 20 });
    expect(nee.corps).toEqual({ x: '22.5%', y: '20%', width: '5%', height: '0%' });
    expect([nee.meche.y1, nee.meche.y2]).toEqual(['20%', '20%']);
  });
});

describe('une bougie dessinee d un trait', () => {
  const nombres = (d: string) => (d.match(/-?[\d.]+/g) ?? []).map(Number);

  it('son corps a des coins doux, tient entre son ouverture et sa cloture, et n est jamais plus large que lui', () => {
    for (const b of BOUGIES) {
      const d = corpsRond(b, CHAMP.demi);
      expect(d).toMatch(/Q.*Q.*Q.*Q.*Z$/);
      expect(d).not.toContain('NaN');
      const xs = [...d.matchAll(/[MH](-?[\d.]+)/g)].map((m) => Number(m[1]));
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(b.x - CHAMP.demi - 0.01);
      expect(Math.max(...xs)).toBeLessThanOrEqual(b.x + CHAMP.demi + 0.01);
      const ys = [...d.matchAll(/[ V](-?[\d.]+)(?=[QHZ]|$)/g)].map((m) => Number(m[1]));
      expect(Math.max(...ys)).toBeCloseTo(Math.max(b.ouvre, b.ferme), 1);
    }
  });

  it('la lumiere vient d en haut : chaque reflet part du haut du corps et n en descend qu une part', () => {
    expect([...REFLETS]).toEqual([...REFLETS].sort((x, y) => y - x));
    const b = { x: 50, ouvre: 20, ferme: 60, haut: 10, bas: 90 };
    for (const part of REFLETS) {
      const d = corpsRond(b, 5, part);
      expect(d).toContain(`V${20 + 40 * part}H45Z`);
      expect(nombres(d).every((v) => v <= 60)).toBe(true);
    }
  });

  it('une bougie qui vient de naitre reste lisible', () => {
    const d = corpsRond({ x: 50, ouvre: 20, ferme: 20, haut: 20, bas: 20 }, 5);
    expect(d).not.toContain('NaN');
    expect(nombres(d).every((v) => v >= 20 && v <= 55)).toBe(true);
  });
});

describe('les surfaces et la courbe', () => {
  it('le scenario est une courbe lisse, de son entree au bord du champ', () => {
    expect(scenario()).toMatch(/^M75 70C/);
    expect(scenario()).not.toContain('L');
    expect(SCENARIO.at(-1)![0]).toBe(CHAMP.largeur);
    // It bends to its end: each of its last slopes is softer than the one before.
    const pentes = SCENARIO.slice(1).map(
      ([x, y], i) => (SCENARIO[i]![1] - y) / (x - SCENARIO[i]![0]),
    );
    const fin = pentes.slice(-4);
    fin.slice(1).forEach((p, i) => expect(p).toBeLessThan(fin[i]! * 0.85));
  });

  it('le sol du ventre part de son entree, finit net a la coupe, et se referme sur le niveau d entree', () => {
    const chemin = cheminJusqua(RANGS.coupe);
    expect(chemin[0]).toEqual([ENTREE.x, ENTREE.y]);
    expect(chemin.at(-1)).toEqual([COUPE.x, COUPE.y]);
    expect(ecart(RANGS.coupe)).toMatch(
      new RegExp(`L${COUPE.x} ${ENTREE.y}L${ENTREE.x} ${ENTREE.y}Z$`),
    );
  });

  it('la surface suit le prix sans ses dents : jamais a plus de 6 d une cloture', () => {
    const chemin = cheminJusqua(BOUGIES.length - 1);
    expect(chemin).toHaveLength(BOUGIES.length - RANGS.entree);
    chemin.forEach(([x, y]) => expect(Math.abs(y - prixA(x - 0.001))).toBeLessThan(6));
    expect(chemin.at(-1)).toEqual([SORTIE.x, SORTIE.y]);
  });

  it('le ventre chauffe de l entree a la coupe et ne refroidit jamais ; avant et apres, il ne bouge plus', () => {
    let avant = 0;
    for (let x = ENTREE.x; x <= COUPE.x; x += 1.25) {
      expect(chaleurA(x)).toBeGreaterThanOrEqual(avant);
      avant = chaleurA(x);
    }
    expect([chaleurA(0), chaleurA(ENTREE.x)]).toEqual([0, 0]);
    expect([chaleurA(COUPE.x), chaleurA(CREUX.x), chaleurA(CHAMP.largeur)]).toEqual([1, 1, 1]);
  });
});
