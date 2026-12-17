import { describe, expect, it } from 'vitest';

import {
  dateDuMoment,
  departDe,
  dureeDesNaissances,
  ExerciceSchema,
  jourDeLaCoupe,
  jourDeMarche,
  naissance,
  niveauxDePrix,
  phraseDOuverture,
  reperesDeTemps,
  type PrixBougie,
} from './exercice';
import { exerciceSynthetique } from './exercice-synthetique';

// SYNTHETIC fixtures only (the repository of the app is public): invented dates and prices, no phrase of his.

const serie = (depuis: string, n: number, pasHeures: number): PrixBougie[] =>
  Array.from({ length: n }, (_, i) => ({
    t: new Date(Date.parse(depuis) + i * pasHeures * 3_600_000).toISOString().replace('.000', ''),
    o: 1.1,
    h: 1.2,
    l: 1,
    c: 1.15,
  }));

const avecOuverture = (minute: string, mots?: number) => {
  const ex = exerciceSynthetique();
  return {
    ...ex,
    marche: {
      ...ex.marche,
      film: { ...ex.marche.film, ouverture: mots === undefined ? { minute } : { minute, mots } },
    },
  };
};

describe('niveauxDePrix', () => {
  it('des prix ronds a l interieur de l echelle, du haut vers le bas, avec la virgule', () => {
    expect(niveauxDePrix({ haut: 1.2, bas: 1 }).map((n) => n.texte)).toEqual([
      '1,16',
      '1,12',
      '1,08',
      '1,04',
    ]);
  });

  it('quatre ou cinq niveaux quand un pas rond les donne, jamais moins de trois ni plus de six, jamais au bord', () => {
    let quatreOuCinq = 0;
    for (let i = 0; i < 400; i += 1) {
      const amplitude = 10 ** (-4 + (i / 400) * 5);
      const bas = 0.5 + (i % 7) * 0.13;
      const haut = bas + amplitude;
      const niveaux = niveauxDePrix({ haut, bas });
      expect(niveaux.length).toBeGreaterThanOrEqual(3);
      expect(niveaux.length).toBeLessThanOrEqual(6);
      if (niveaux.length === 4 || niveaux.length === 5) quatreOuCinq += 1;
      niveaux.forEach((n, j) => {
        expect(n.prix).toBeGreaterThan(bas + amplitude * 0.049);
        expect(n.prix).toBeLessThan(haut - amplitude * 0.049);
        if (j > 0) expect(n.prix).toBeLessThan(niveaux[j - 1]!.prix);
        expect(Number(n.texte.replace(',', '.'))).toBeCloseTo(n.prix, 10);
      });
    }
    expect(quatreOuCinq / 400).toBeGreaterThan(0.85);
  });

  it('une echelle plate ou renversee ne porte aucun niveau', () => {
    expect(niveauxDePrix({ haut: 1, bas: 1 })).toEqual([]);
    expect(niveauxDePrix({ haut: 1, bas: 2 })).toEqual([]);
  });
});

describe('le temps du marche', () => {
  it('un jour du marche s ouvre a 17 h a New York : l ouverture du dimanche soir est deja lundi, ete comme hiver', () => {
    const jour = (t: string) => jourDeMarche(t).toISOString().slice(0, 10);
    expect(jour('2026-10-18T21:00:00Z')).toBe('2026-10-19');
    expect(jour('2026-10-16T20:00:00Z')).toBe('2026-10-16');
    expect(jour('2026-01-11T22:00:00Z')).toBe('2026-01-12');
    expect(jour('2026-01-11T21:00:00Z')).toBe('2026-01-11');
  });

  it('les reperes d un graphique en heures : un par jour du marche, a sa premiere bougie', () => {
    expect(reperesDeTemps(serie('2026-01-05T22:00:00Z', 96, 1), 'H1')).toEqual([
      { rang: 0, texte: 'mar. 6' },
      { rang: 24, texte: 'mer. 7' },
      { rang: 48, texte: 'jeu. 8' },
      { rang: 72, texte: 'ven. 9' },
    ]);
  });

  it('un repere trop proche du precedent, ou du bord droit, se tait', () => {
    // Days change at rank 3 of 28 (too close to the first mark) and at rank 27 (too near the right edge).
    expect(reperesDeTemps(serie('2026-01-06T19:00:00Z', 28, 1), 'H1').map((r) => r.rang)).toEqual([
      0,
    ]);
    expect(reperesDeTemps(serie('2026-01-27T22:00:00Z', 40, 24), 'D1')).toEqual([
      { rang: 0, texte: 'janv.' },
      { rang: 32, texte: 'mars' },
    ]);
  });

  it('la coupe et le moment se disent en francais', () => {
    expect(jourDeLaCoupe('2026-01-09T21:59:00Z')).toBe('Vendredi 9');
    expect(dateDuMoment('2026-01-11T22:00:00Z')).toBe('dimanche 11 janvier');
  });
});

describe('naissances avec une pause', () => {
  it('a partir du rang de la pause, chaque bougie part plus tard ; avant, rien ne change', () => {
    const pause = { apres: 1, ms: 3000 };
    expect(departDe(0, 40, pause)).toBe(0);
    expect(departDe(1, 40, pause)).toBe(3040);
    expect(naissance(1, 3040 + 120, 40, 240, pause)).toBe(0.5);
    expect(naissance(1, 3000, 40, 240, pause)).toBe(0);
    expect(naissance(0, 240, 40, 240, pause)).toBe(1);
    expect(dureeDesNaissances(3, 40, 240, pause)).toBe(3320);
    expect(dureeDesNaissances(3, 40, 240)).toBe(320);
    expect(dureeDesNaissances(0, 40, 240, pause)).toBe(0);
  });
});

describe('phraseDOuverture', () => {
  it('la citation que sa minute nomme, coupee apres ses premiers mots par [...]', () => {
    expect(phraseDOuverture(avecOuverture('01:03:20', 3))).toEqual({
      texte: 'Citation temoin trois [...]',
      minute: '01:03:20',
    });
  });

  it('sans coupe, ou une coupe plus longue que la phrase : la phrase entiere ; sans ouverture : rien', () => {
    expect(phraseDOuverture(avecOuverture('01:03:20'))?.texte).toBe(
      'Citation temoin trois, seconde.',
    );
    expect(phraseDOuverture(avecOuverture('01:03:20', 40))?.texte).toBe(
      'Citation temoin trois, seconde.',
    );
    expect(phraseDOuverture(exerciceSynthetique())).toBeNull();
  });

  it('le schema refuse une ouverture qui ne nomme aucune citation, et un champ inconnu dans elle', () => {
    expect(ExerciceSchema.safeParse(avecOuverture('01:03:20', 3)).success).toBe(true);
    expect(ExerciceSchema.safeParse(avecOuverture('09:09:09', 3)).success).toBe(false);
    const inconnu = avecOuverture('01:03:20');
    expect(
      ExerciceSchema.safeParse({
        ...inconnu,
        marche: {
          ...inconnu.marche,
          film: { ...inconnu.marche.film, ouverture: { minute: '01:03:20', duree: 3 } },
        },
      }).success,
    ).toBe(false);
  });
});
