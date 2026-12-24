import { describe, expect, it } from 'vitest';

import { lireDireNon } from './dire-non';
import { dessiner, joursDe, lireGraphique, type Graphique } from './dire-non-graphique';

/** Fictitious words only: no word of a real card. */
const LIGNES = [
  'Graphique : 20 ; 50 en 5 ; 40 en 3 ; 80 en 6 ; 45 en 5 ; 55 en 1',
  'Zone : acheteuse 36 à 44 dès 8',
  'Zone : cible 85 à 92 dès 0',
  'Vu : Le prix revient.',
  'Montre : écart 2 ; Ce qui reste.',
];
const lire = (lignes: readonly string[]) =>
  lireGraphique(
    lignes.map((l) => {
      const [champ, ...valeur] = l.split(' : ');
      return { champ: champ!, valeur: valeur.join(' : ') };
    }),
  );
const remplace = (de: string, par: string) => LIGNES.map((l) => l.replace(de, par));
const G = lire(LIGNES)!;

describe('the chart of a situation, read from its block', () => {
  it('reads the turns of the price, its zones, what it shows in words and what to point at', () => {
    expect(G).toEqual({
      depart: 20,
      jambes: [
        { prix: 50, n: 5 },
        { prix: 40, n: 3 },
        { prix: 80, n: 6 },
        { prix: 45, n: 5 },
        { prix: 55, n: 1 },
      ],
      zones: [
        { camp: 'acheteuse', bas: 36, haut: 44, des: 8 },
        { camp: 'cible', bas: 85, haut: 92, des: 0 },
      ],
      vu: ['Le prix revient.'],
      montre: { sorte: 'ecart', zone: 1, mot: 'Ce qui reste.' },
    });
  });

  it.each([
    ['no words for who cannot see it', LIGNES.filter((l) => !l.startsWith('Vu'))],
    ['no price', LIGNES.filter((l) => !l.startsWith('Graphique'))],
    ['two prices', [...LIGNES, LIGNES[0]!]],
    ['a price off the field', remplace('80 en 6', '101 en 6')],
    ['a turn that goes nowhere', remplace('50 en 5', '20 en 5')],
    ['a turn in no candle', remplace('40 en 3', '40 en 0')],
    ['too few candles', ['Graphique : 20 ; 50 en 5 ; 40 en 3', 'Vu : Rien.']],
    ['too many for a phone', remplace('80 en 6', '80 en 17')],
    ['a zone of no known camp', remplace('cible', 'magique')],
    ['a zone upside down', remplace('85 à 92', '92 à 85')],
    ['a zone that starts after the last candle', remplace('dès 0', 'dès 20')],
    ['an origin where the price did not turn', remplace('dès 8', 'dès 7')],
    ['an origin the turn does not reach', remplace('36 à 44', '30 à 38')],
    ['an origin the turn went through', remplace('36 à 44', '42 à 50')],
    ['an origin whose move went the other way', remplace('acheteuse', 'vendeuse')],
    ['a mark on a zone that is not there', remplace('écart 2', 'écart 3')],
    ['a mark on candles that are not there', remplace('écart 2', 'bougies 19 à 21')],
    ['a mark that says nothing', remplace('écart 2 ; Ce qui reste.', 'écart 2')],
  ])('refuses %s', (_, lignes) => {
    expect(lire(lignes)).toBeNull();
  });

  it('a zone of his own can stand where nothing ever turned: that is what its gate is about', () => {
    expect(
      lire(remplace('acheteuse', 'tienne').map((l) => l.replace('dès 8', 'dès 4'))),
    ).not.toBeNull();
  });
});

describe('the block of « Dire non » with its charts', () => {
  const situation = (graphe: readonly string[]) => [
    'Situation : Achat AAABBB, H4',
    ...graphe,
    '- Un fait.',
    'Porte : Bleue',
    'Pourquoi : parce que.',
  ];
  it('every situation has one, or none has', () => {
    const portes = 'Portes : Rouge ; Bleue';
    expect(lireDireNon([portes, ...situation(LIGNES), ...situation(LIGNES)])).not.toBeNull();
    expect(lireDireNon([portes, ...situation([]), ...situation([])])).not.toBeNull();
    expect(lireDireNon([portes, ...situation(LIGNES), ...situation([])])).toBeNull();
    expect(lireDireNon([portes, ...situation(LIGNES.slice(0, 3))])).toBeNull();
  });
});

describe('the chart, drawn', () => {
  const d = dessiner(G, 4);
  const prixA = (y: number, g: Graphique) => {
    // Two heights known by construction give the scale back.
    const z = dessiner(g, 4).zones;
    const [bas, haut] = [z[0]!.y + z[0]!.haut, z[1]!.y];
    return 36 + ((bas - y) / (bas - haut)) * (92 - 36);
  };

  it('is the same one each time for a seed, and goes exactly through its turns', () => {
    expect(dessiner(G, 4)).toEqual(d);
    expect(d.bougies).toHaveLength(20);
    for (const [rang, prix] of [
      [5, 50],
      [8, 40],
      [14, 80],
      [19, 45],
      [20, 55],
    ] as const)
      expect(prixA(d.bougies[rang - 1]!.ferme, G)).toBeCloseTo(prix, 6);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])(
    'seed %i: every candle goes the way of its leg, opens where the last one closed, and its wicks hold it',
    (graine) => {
      const { bougies } = dessiner(G, graine);
      let rang = 0;
      let avant = G.depart;
      for (const j of G.jambes) {
        for (let i = 0; i < j.n; i++, rang++) {
          const b = bougies[rang]!;
          expect(b.ferme < b.ouvre).toBe(j.prix > avant);
          if (rang > 0) expect(b.ouvre).toBeCloseTo(bougies[rang - 1]!.ferme, 9);
          expect(b.haut).toBeLessThan(Math.min(b.ouvre, b.ferme));
          expect(b.bas).toBeGreaterThan(Math.max(b.ouvre, b.ferme));
          expect(b.haut).toBeGreaterThanOrEqual(0);
          expect(b.bas).toBeLessThanOrEqual(100);
        }
        avant = j.prix;
      }
    },
  );

  it('he would go in at the last close, and the market to come stays empty', () => {
    expect(d.entree.y).toBe(d.bougies.at(-1)!.ferme);
    expect(d.entree.x).toBeLessThan(93);
  });

  it('the way left goes from his entry to the near edge of the zone, over it or under it', () => {
    const cible = d.zones[1]!;
    expect(d.montre!.y).toBeCloseTo(cible.y + cible.haut, 9);
    expect(d.montre!.y + d.montre!.haut).toBeCloseTo(d.entree.y, 9);
    const dessous = dessiner(lire(remplace('écart 2', 'écart 1'))!, 4);
    expect(dessous.montre!.y).toBeCloseTo(dessous.entree.y, 9);
    expect(dessous.montre!.y + dessous.montre!.haut).toBeCloseTo(dessous.zones[0]!.y, 9);
  });

  it('a mark on candles holds them all, wicks too, and not one more', () => {
    const m = dessiner(lire(remplace('écart 2', 'bougies 9 à 14'))!, 4);
    for (const [i, b] of m.bougies.entries()) {
      const dedans = b.x > m.montre!.x && b.x < m.montre!.x + m.montre!.large;
      expect(dedans).toBe(i >= 8 && i <= 13);
      if (!dedans) continue;
      expect(b.haut).toBeGreaterThanOrEqual(m.montre!.y);
      expect(b.bas).toBeLessThanOrEqual(m.montre!.y + m.montre!.haut);
    }
  });
});

describe('the days under the market', () => {
  it('six candles a day, the last one closed before the hour of the trade, Monday after Friday', () => {
    expect(joursDe('Achat AAABBB, H4, mardi 10 h 20', 20)).toEqual([
      { rang: 0, jour: 'jeudi' },
      { rang: 6, jour: 'vendredi' },
      { rang: 12, jour: 'lundi' },
      { rang: 18, jour: 'mardi' },
    ]);
    expect(joursDe('Vente AAABBB, H4, lundi 17 h', 12)).toEqual([
      { rang: 0, jour: 'jeudi' },
      { rang: 2, jour: 'vendredi' },
      { rang: 8, jour: 'lundi' },
    ]);
  });
  it('nothing of today is closed yet: the market stops at yesterday', () => {
    expect(joursDe('Achat AAABBB, H4, mercredi 3 h', 12).map((j) => j.jour)).toEqual([
      'lundi',
      'mardi',
    ]);
  });
  it('a trade without its hour has no days', () => {
    expect(joursDe('Achat AAABBB, H4', 20)).toEqual([]);
  });
});
