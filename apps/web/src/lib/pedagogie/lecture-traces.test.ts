import { describe, expect, it } from 'vitest';

import { etatModule } from './etats';
import {
  dernierePosition,
  joursDePresence,
  passagesRevus,
  passeeVite,
  secondesVues,
  tempsALEcran,
  unionDesPlages,
  visionnages,
  vueEnEntier,
  type TraceCarteLue,
  type TraceVideoLue,
} from './lecture-traces';
import { moduleParcours, type TypeEtape } from './parcours';
import type { MesureVideo } from './traces';

/** A fictitious video of ten minutes, and fictitious slices dated from one past Monday. */
const DUREE = 600;
const J0 = new Date('2026-01-05T09:00:00Z');
const MS_HEURE = 3_600_000;
const a = (heures: number) => new Date(J0.getTime() + heures * MS_HEURE);

function video(visite: string, recordedAt: Date, m: Partial<MesureVideo> = {}): TraceVideoLue {
  return {
    visite,
    recordedAt,
    mesure: {
      plages: [],
      positionSec: 0,
      dureeSec: DUREE,
      lectureMs: 0,
      pauses: 0,
      sautsAvant: 0,
      sautsArriere: 0,
      fin: false,
      pageVisible: true,
      ...m,
    },
  };
}

function carte(visite: string, recordedAt: Date, visibleMs: number): TraceCarteLue {
  return {
    visite,
    recordedAt,
    mesure: { visibleMs, blocsAtteints: 1, blocsTotal: 3, remontees: 0 },
  };
}

const jourUtc = (d: Date) => d.toISOString().slice(0, 10);
const mesures = (t: readonly TraceVideoLue[]) => t.map((x) => x.mesure);

describe('les passages revus', () => {
  const vus = (plages: [number, number][], fois: number) =>
    passagesRevus(
      plages.map((p, i) => video(`visite-${i}`, a(i), { plages: [p] })),
      fois,
    );

  it('un passage vu trois fois, ses bornes exactes, quel que soit l ordre des tranches', () => {
    const plages: [number, number][] = [
      [100, 200],
      [0, 150],
      [120, 300],
    ];
    expect(vus(plages, 3)).toEqual([{ debutSec: 120, finSec: 150, fois: 3 }]);
    expect(vus([...plages].reverse(), 3)).toEqual([{ debutSec: 120, finSec: 150, fois: 3 }]);
  });

  it('deux passages qui se touchent n en font qu un, au plus petit des deux comptes', () => {
    expect(
      vus(
        [
          [0, 20],
          [0, 20],
          [0, 10],
        ],
        2,
      ),
    ).toEqual([{ debutSec: 0, finSec: 20, fois: 2 }]);
  });

  it('deux passages separes restent deux, et rien de vu ne donne rien', () => {
    const deux: [number, number][] = [
      [0, 10],
      [0, 10],
      [50, 60],
      [50, 60],
    ];
    expect(vus(deux, 2).map((p) => [p.debutSec, p.finSec])).toEqual([
      [0, 10],
      [50, 60],
    ]);
    expect(vus(deux, 3)).toEqual([]);
    expect(vus([], 1)).toEqual([]);
  });
});

describe('les cinq questions du suivi, sur des traces d essai', () => {
  it('toute la video vue : vueEnEntier vrai, secondesVues egal a la duree', () => {
    const t = [
      video('visite-a', a(0), { plages: [[0, 300]], positionSec: 300 }),
      video('visite-a', a(1), { plages: [[300, 600]], positionSec: 600, fin: true }),
    ];
    expect(vueEnEntier(t, DUREE)).toBe(true);
    expect(secondesVues(mesures(t))).toBe(DUREE);
  });

  it('video sautee : trois plages courtes, deux sauts en avant', () => {
    const t = [
      video('visite-a', a(0), {
        plages: [
          [0, 20],
          [200, 215],
        ],
        sautsAvant: 1,
        lectureMs: 35_000,
      }),
      video('visite-a', a(0.5), { plages: [[580, 600]], sautsAvant: 1, lectureMs: 20_000 }),
    ];
    expect(vueEnEntier(t, DUREE)).toBe(false);
    expect(passeeVite(t)).toEqual({ sautsAvant: 2, secondesVues: 55, lectureMs: 55_000 });
  });

  it('video vue deux fois : deux visites, et les secondes revues', () => {
    // Three slices, two visits: the first visit was cut in two slices.
    const t = [
      video('visite-a', a(0), { plages: [[0, 300]] }),
      video('visite-a', a(1), { plages: [[300, 600]], fin: true }),
      video('visite-b', a(26), { plages: [[0, 600]], fin: true }),
    ];
    expect(visionnages(t)).toEqual({ visites: 2, secondesRevues: 600 });
    expect(secondesVues(mesures(t))).toBe(DUREE);
  });

  it('trois jours de presence : des traces sur trois jours, dont deux le meme jour', () => {
    const t = [
      carte('visite-a', a(0), 40_000),
      video('visite-b', a(9), { plages: [[0, 60]] }),
      carte('visite-c', a(24), 30_000),
      video('visite-d', a(72), { plages: [[60, 120]] }),
    ];
    const jours = joursDePresence(t, jourUtc);
    expect(jours).toEqual(['2026-01-05', '2026-01-06', '2026-01-08']);
    expect(jours).toHaveLength(3);
  });

  it('un module incomplet se lit dans le journal des etapes, pas dans les traces', () => {
    const ie = moduleParcours('independance-education');
    const traces = [video('visite-a', a(0), { plages: [[0, DUREE]], fin: true })];
    expect(vueEnEntier(traces, DUREE)).toBe(true);
    // The same traces, two journals: only the steps submitted move the state of the module.
    const seuleLaVideo = new Set<TypeEtape>(['video']);
    const tout = new Set<TypeEtape>(ie.etapes.map((e) => e.type));
    expect(etatModule(ie, { soumis: seuleLaVideo, videoValidee: true })).toBe('en-cours');
    expect(etatModule(ie, { soumis: tout, videoValidee: true })).toBe('valide');
  });
});

describe('cas limites des lectures', () => {
  it('liste vide partout', () => {
    expect(unionDesPlages([])).toBe(0);
    expect(secondesVues([])).toBe(0);
    expect(vueEnEntier([], DUREE)).toBe(false);
    expect(passeeVite([])).toEqual({ sautsAvant: 0, secondesVues: 0, lectureMs: 0 });
    expect(visionnages([])).toEqual({ visites: 0, secondesRevues: 0 });
    expect(joursDePresence([], jourUtc)).toEqual([]);
    expect(dernierePosition([], DUREE)).toBeNull();
    expect(tempsALEcran([])).toEqual({ visibleMs: 0, visites: 0 });
  });

  it('une plage d une seconde compte une seconde, une plage vide aucune', () => {
    expect(unionDesPlages([[10, 11]])).toBe(1);
    expect(unionDesPlages([[5, 5]])).toBe(0);
  });

  it('des plages identiques comptent une fois', () => {
    expect(
      unionDesPlages([
        [10, 20],
        [10, 20],
      ]),
    ).toBe(10);
    const t = [
      video('visite-a', a(0), { plages: [[10, 20]] }),
      video('visite-a', a(1), { plages: [[10, 20]] }),
    ];
    expect(visionnages(t)).toEqual({ visites: 1, secondesRevues: 10 });
  });

  it('des plages qui se recouvrent, se touchent et arrivent dans le desordre', () => {
    expect(
      unionDesPlages([
        [50, 60],
        [0, 10],
        [5, 15],
        [15, 20],
        [55, 58],
      ]),
    ).toBe(30);
  });

  it('tolerance : deux secondes par defaut, et celle que donne l appelant', () => {
    const vu = (fin: number) => [video('visite-a', a(0), { plages: [[0, fin]] })];
    expect(vueEnEntier(vu(598), DUREE)).toBe(true);
    expect(vueEnEntier(vu(597), DUREE)).toBe(false);
    expect(vueEnEntier(vu(599), DUREE, 0)).toBe(false);
    expect(vueEnEntier(vu(600), DUREE, 0)).toBe(true);
    expect(vueEnEntier(vu(590), DUREE, 10)).toBe(true);
  });

  it('duree nulle : jamais vue en entier, et la tolerance seule ne suffit pas', () => {
    expect(vueEnEntier([video('visite-a', a(0), { plages: [[0, 10]] })], 0)).toBe(false);
    expect(vueEnEntier([], 1)).toBe(false);
  });

  it('le jour est celui que rend l appelant : ce fichier ne choisit aucun fuseau', () => {
    const tard = [carte('visite-a', new Date('2026-01-05T23:30:00Z'), 1_000)];
    const uneHeurePlusLoin = (d: Date) => jourUtc(new Date(d.getTime() + MS_HEURE));
    expect(joursDePresence(tard, jourUtc)).toEqual(['2026-01-05']);
    expect(joursDePresence(tard, uneHeurePlusLoin)).toEqual(['2026-01-06']);
  });

  it('temps a l ecran des cartes : la somme des visibleMs, et les visites', () => {
    const t = [
      carte('visite-a', a(0), 40_000),
      carte('visite-a', a(0.1), 15_000),
      carte('visite-b', a(30), 20_000),
    ];
    expect(tempsALEcran(t)).toEqual({ visibleMs: 75_000, visites: 2 });
  });
});

describe('dernierePosition : reprendre la video ou il l a laissee', () => {
  const reprise = (positionSec: number, fin = false) =>
    dernierePosition([video('visite-a', a(0), { positionSec, fin })], DUREE);

  it('reprise a 29 s : nulle', () => {
    expect(reprise(29)).toBeNull();
  });

  it('reprise a 30 s : rendue', () => {
    expect(reprise(30)).toBe(30);
  });

  it('reprise a la duree moins 30 s : rendue', () => {
    expect(reprise(570)).toBe(570);
  });

  it('reprise a la duree moins 29 s : nulle', () => {
    expect(reprise(571)).toBeNull();
  });

  it('reprise apres fin : nulle', () => {
    expect(reprise(300, true)).toBeNull();
  });

  it('la plus recente gagne meme si elle arrive en premier dans la liste', () => {
    const recente = video('visite-b', a(26), { positionSec: 400 });
    const ancienne = video('visite-a', a(0), { positionSec: 100 });
    expect(dernierePosition([recente, ancienne], DUREE)).toBe(400);
    expect(dernierePosition([ancienne, recente], DUREE)).toBe(400);
  });

  it('une fin dans une visite plus ancienne n empeche pas la reprise de la plus recente', () => {
    const finie = video('visite-a', a(0), { positionSec: 600, fin: true });
    const recente = video('visite-b', a(26), { positionSec: 200 });
    expect(dernierePosition([finie, recente], DUREE)).toBe(200);
  });
});

describe('des passages revus, au compte de chaque seconde', () => {
  it('le meme resultat qu un compte seconde par seconde, sur des centaines de tranches melees', () => {
    // A fixed sequence, no draw: ranges that overlap, touch, repeat, and empty ones.
    const plages = Array.from({ length: 400 }, (_, i): [number, number] => {
      const debut = (i * 37) % 240;
      return [debut, debut + ((i * 11) % 23)];
    });
    const traces = plages.map((plage, i) => ({
      visite: `v-${i}`,
      recordedAt: new Date(0),
      mesure: { plages: [plage] } as unknown as MesureVideo,
    }));
    const compte = (seconde: number) =>
      plages.filter(([d, f]) => d <= seconde && seconde < f).length;
    for (const fois of [1, 15, 19, 21]) {
      const passages = passagesRevus(traces, fois);
      const dedans = (x: number) => passages.some((p) => p.debutSec <= x && x < p.finSec);
      for (let x = 0; x < 270; x++) expect(dedans(x), `${fois} ${x}`).toBe(compte(x) >= fois);
      for (const p of passages) {
        const comptes = Array.from({ length: p.finSec - p.debutSec }, (_, k) =>
          compte(p.debutSec + k),
        );
        expect(p.fois).toBe(Math.min(...comptes));
      }
    }
    expect(passagesRevus(traces, 19).length).toBeGreaterThan(1);
  });
});
