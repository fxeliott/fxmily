import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { clesDuParcours } from './evenements';
import { secondesVues } from './lecture-traces';
import { creerMesure, enTrace, type Entree } from './mesure-video';
import { formeDe, PLAGES_MAX, TraceSchema, type MesureVideo } from './traces';
import { lireMessage, type EvenementLecteur } from './vimeo-messages';

const DUREE = 1131.5;
const CLE = clesDuParcours().find((c) => c.includes('.video.'))!;
const UUID = '00000000-0000-4000-8000-000000000001';

const ev = (
  type: Exclude<EvenementLecteur['type'], 'ready'>,
  seconds: number,
  t: number,
): Entree => ({
  type: 'lecteur',
  t,
  evenement: { type, seconds, duree: DUREE },
});

/** A continuous reading: `play` at `depuisSec`, then one `timeupdate` every 250 ms for `ms`. */
function lecture(depuisSec: number, t0: number, ms: number): Entree[] {
  const out: Entree[] = [ev('play', depuisSec, t0)];
  for (let dt = 250; dt <= ms; dt += 250)
    out.push(ev('timeupdate', depuisSec + dt / 1000, t0 + dt));
  return out;
}

function jouer(entrees: readonly Entree[], visible = true): MesureVideo[] {
  const m = creerMesure(visible);
  return entrees.flatMap((e) => [...m.recevoir(e)]);
}

const trace = (mesure: MesureVideo, forme: 1 | 2 = 2) =>
  enTrace(
    mesure,
    {
      traceKey: UUID,
      occurredAt: new Date(0).toISOString(),
      visite: UUID,
      unitKey: CLE,
    },
    forme,
  );

describe('mesure de la video : plages, tranches, pauses, sauts', () => {
  it('sous des mots qui ne l annoncent pas (forme 1), la trace part sans sa plus longue pause', () => {
    const [m] = jouer([...lecture(0, 0, 1000), { type: 'quitter', t: 1000 }]);
    expect(formeDe(trace(m!, 1))).toBe(1);
    expect(TraceSchema.safeParse(trace(m!, 1)).success).toBe(true);
    expect(trace(m!, 2).mesure).toEqual({ ...trace(m!, 1).mesure, pauseMaxMs: 0 });
  });

  it('lecture continue : une plage, le temps vecu, la pause comptee a la fermeture', () => {
    const mesures = jouer([
      ...lecture(0, 0, 30_000),
      ev('pause', 30, 30_000),
      { type: 'quitter', t: 40_000 },
    ]);
    expect(mesures).toEqual([
      {
        plages: [[0, 30]],
        positionSec: 30,
        dureeSec: 1132,
        lectureMs: 30_000,
        pauses: 1,
        sautsAvant: 0,
        sautsArriere: 0,
        fin: false,
        pageVisible: true,
        pauseMaxMs: 10_000,
      },
    ]);
  });

  it('la plus longue pause : de la pause au play, jamais un saut ni la fin naturelle', () => {
    const [m] = jouer([
      ...lecture(0, 0, 5000),
      ev('pause', 5, 5000),
      ev('play', 5, 8000),
      ev('timeupdate', 5.25, 8250),
      ev('pause', 5.25, 8250),
      // He looks elsewhere in the video while it is paused: still the same pause.
      ev('timeupdate', 60, 9000),
      ev('seeked', 60, 9001),
      ev('play', 60, 20_250),
      ev('timeupdate', 60.25, 20_500),
      { type: 'quitter', t: 21_000 },
    ]);
    expect([m!.pauses, m!.pauseMaxMs]).toEqual([2, 12_000]);
    const [fin] = jouer([
      ...lecture(1100, 0, 5000),
      ev('pause', 1105, 5000),
      ev('ended', 1105, 5008),
      { type: 'quitter', t: 60_000 },
    ]);
    expect([fin!.pauses, fin!.pauseMaxMs]).toEqual([0, 0]);
    const [sans] = jouer([...lecture(0, 0, 5000), { type: 'quitter', t: 5000 }]);
    expect(sans!.pauseMaxMs).toBe(0);
  });

  it('une pause de trois heures, page cachee entre-temps : la tranche ou il reprend la dit entiere', () => {
    const heures = 3 * 3_600_000;
    const mesures = jouer([
      ...lecture(0, 0, 5000),
      ev('pause', 5, 5000),
      { type: 'visibilite', visible: false, t: 7000 },
      { type: 'visibilite', visible: true, t: 5000 + heures - 1000 },
      ev('play', 5, 5000 + heures),
      ev('timeupdate', 5.25, 5250 + heures),
      { type: 'quitter', t: 6000 + heures },
    ]);
    expect(mesures.map((x) => [x.pauses, x.pauseMaxMs])).toEqual([
      [1, 2000],
      [0, heures],
    ]);
  });

  it('une pause de plus de trente jours, ou une horloge qui recule : la borne, jamais une trace refusee', () => {
    const [longue] = jouer([
      ...lecture(0, 0, 5000),
      ev('pause', 5, 5000),
      { type: 'quitter', t: 3_000_000_000 },
    ]);
    expect(longue!.pauseMaxMs).toBe(2_592_000_000);
    expect(TraceSchema.safeParse(trace(longue!)).success).toBe(true);
    const [recule] = jouer([
      ...lecture(0, 0, 5000),
      ev('pause', 5, 5000),
      { type: 'quitter', t: 1000 },
    ]);
    expect(recule!.pauseMaxMs).toBe(0);
  });

  it('position qui saute de 13 s a 300 s sans seeked : plage neuve ; 5 s pile prolonge, 5,5 s coupe', () => {
    const saut = jouer([
      ...lecture(0, 0, 13_000),
      ev('timeupdate', 300, 13_250),
      ev('timeupdate', 300.25, 13_500),
      { type: 'quitter', t: 14_000 },
    ]);
    expect(saut[0]!.plages).toEqual([
      [0, 13],
      [300, 301],
    ]);
    expect(saut[0]!.sautsAvant + saut[0]!.sautsArriere).toBe(0);
    const bornes = jouer([
      ...lecture(0, 0, 10_000),
      ev('timeupdate', 15, 10_250),
      ev('timeupdate', 20.5, 10_500),
      ev('timeupdate', 20.75, 10_750),
      { type: 'quitter', t: 11_000 },
    ]);
    expect(bornes[0]!.plages).toEqual([
      [0, 15],
      [20, 21],
    ]);
  });

  it('seeked : saut compte dans le bon sens, l avancement arrive avant le seeked comme dans la sonde', () => {
    const [m] = jouer([
      ...lecture(0, 0, 13_000),
      ev('timeupdate', 300, 13_011),
      ev('seeked', 300, 13_012),
      ev('timeupdate', 300.25, 13_262),
      ev('timeupdate', 300.5, 13_512),
      ev('timeupdate', 60, 14_000),
      ev('seeked', 60, 14_001),
      ev('timeupdate', 60.25, 14_251),
      ev('seeked', 500, 14_500),
      ev('timeupdate', 500.25, 14_750),
      { type: 'quitter', t: 15_000 },
    ]);
    expect(m!.sautsAvant).toBe(2);
    expect(m!.sautsArriere).toBe(1);
    expect(m!.plages).toEqual([
      [0, 13],
      [300, 301],
      [60, 61],
      [500, 501],
    ]);
  });

  it('seeked de 5 s ou moins en avant : plage neuve, les secondes sautees ne sont pas vues ; 3 s en arriere aussi', () => {
    const [avant] = jouer([
      ...lecture(90, 0, 10_000),
      ev('timeupdate', 105, 10_011),
      ev('seeked', 105, 10_012),
      ev('timeupdate', 105.25, 10_262),
      ev('timeupdate', 105.5, 10_512),
      { type: 'quitter', t: 11_000 },
    ]);
    expect(avant!.sautsAvant).toBe(1);
    expect(avant!.plages).toEqual([
      [90, 100],
      [105, 106],
    ]);
    const [arriere] = jouer([
      ...lecture(90, 0, 10_000),
      ev('timeupdate', 97, 10_011),
      ev('seeked', 97, 10_012),
      ev('timeupdate', 97.25, 10_262),
      ev('timeupdate', 97.5, 10_512),
      { type: 'quitter', t: 11_000 },
    ]);
    expect(arriere!.sautsArriere).toBe(1);
    expect(arriere!.plages).toEqual([
      [90, 100],
      [97, 98],
    ]);
  });

  it('pause 8 ms avant ended non comptee ; 600 ms avant, ou suivie d un play, comptee', () => {
    const fin = jouer([
      ...lecture(1100, 0, 5000),
      ev('pause', 1105, 5000),
      ev('ended', 1105, 5008),
    ]);
    const finQuittee = jouer([
      ...lecture(1100, 0, 5000),
      ev('pause', 1105, 5000),
      ev('ended', 1105, 5008),
      { type: 'quitter', t: 6000 },
    ]);
    expect(fin).toEqual([]);
    expect(finQuittee[0]!.pauses).toBe(0);
    expect(finQuittee[0]!.fin).toBe(true);
    expect(finQuittee[0]!.lectureMs).toBe(5000);
    const tard = jouer([
      ...lecture(1100, 0, 5000),
      ev('pause', 1105, 5000),
      ev('ended', 1105, 5600),
      { type: 'quitter', t: 6000 },
    ]);
    expect(tard[0]!.pauses).toBe(1);
    const reprise = jouer([
      ...lecture(0, 0, 5000),
      ev('pause', 5, 5000),
      ev('play', 5, 7000),
      ev('timeupdate', 5.25, 7250),
      { type: 'quitter', t: 8000 },
    ]);
    expect(reprise[0]!.pauses).toBe(1);
    expect(reprise[0]!.lectureMs).toBe(6000);
  });

  it('120 s de lecture : une trace part et une tranche neuve commence, la ou la premiere s arrete', () => {
    const m = creerMesure(true);
    const avant = lecture(0, 0, 130_000).flatMap((e) => [...m.recevoir(e)]);
    expect(avant).toHaveLength(1);
    expect(avant[0]!.lectureMs).toBe(120_000);
    expect(avant[0]!.plages).toEqual([[0, 120]]);
    const reste = m.recevoir({ type: 'quitter', t: 130_000 });
    expect(reste).toHaveLength(1);
    expect(reste[0]!.plages).toEqual([[120, 130]]);
    expect(reste[0]!.lectureMs).toBe(10_000);
  });

  it('page cachee : la tranche se ferme, la suivante est marquee pageVisible faux, puis se ferme au retour', () => {
    const suite: Entree[] = [
      ...lecture(0, 0, 10_000),
      { type: 'visibilite', visible: false, t: 10_000 },
    ];
    for (let t = 10_250; t <= 20_000; t += 250) suite.push(ev('timeupdate', t / 1000, t));
    suite.push({ type: 'visibilite', visible: true, t: 20_000 }, { type: 'quitter', t: 20_000 });
    const mesures = jouer(suite);
    expect(mesures.map((x) => x.pageVisible)).toEqual([true, false]);
    expect(mesures[1]!.plages).toEqual([[10, 20]]);
    expect(mesures[1]!.lectureMs).toBe(10_000);
  });

  it(`${PLAGES_MAX} plages : la trace part, une neuve commence avec la plage suivante`, () => {
    const suite: Entree[] = [ev('play', 0, 0)];
    for (let k = 0; k <= PLAGES_MAX; k++) {
      suite.push(
        ev('timeupdate', 10 * k, k * 1000 + 1),
        ev('timeupdate', 10 * k + 1, k * 1000 + 251),
      );
    }
    const m = creerMesure(true);
    const parties = suite.flatMap((e) => [...m.recevoir(e)]);
    expect(parties).toHaveLength(1);
    expect(parties[0]!.plages).toHaveLength(PLAGES_MAX);
    const reste = m.recevoir({ type: 'quitter', t: 50_000 });
    expect(reste[0]!.plages).toEqual([[10 * PLAGES_MAX, 10 * PLAGES_MAX + 1]]);
    expect(TraceSchema.safeParse(trace(parties[0]!)).success).toBe(true);
  });

  it('rien recu en 10 s, ou seulement la page cachee puis revenue : aucune trace, aucune erreur', () => {
    expect(jouer([{ type: 'quitter', t: 10_000 }])).toEqual([]);
    expect(
      jouer([
        { type: 'visibilite', visible: false, t: 2000 },
        { type: 'visibilite', visible: true, t: 8000 },
        { type: 'quitter', t: 10_000 },
      ]),
    ).toEqual([]);
  });

  it('le seeked de la reprise n est pas un saut du membre ; un saut du membre ensuite l est', () => {
    const [m] = jouer([
      ev('play', 0, 0),
      ev('timeupdate', 0.25, 250),
      { type: 'reprise', position: 760 },
      ev('timeupdate', 760, 400),
      ev('seeked', 760, 401),
      ev('timeupdate', 760.25, 651),
      ev('timeupdate', 900, 900),
      ev('seeked', 900, 901),
      { type: 'quitter', t: 1000 },
    ]);
    expect(m!.sautsAvant).toBe(1);
    expect(m!.sautsArriere).toBe(0);
    expect(m!.plages).toEqual([
      [0, 1],
      [760, 761],
    ]);
  });

  it('reprise sans seeked : l attente passe 2 s apres le premier evenement, un saut du membre pres de la position compte', () => {
    const [m] = jouer([
      { type: 'reprise', position: 760 },
      ...lecture(0, 1000, 4000),
      ev('timeupdate', 760.5, 5100),
      ev('seeked', 760.5, 5101),
      ev('timeupdate', 760.75, 5351),
      { type: 'quitter', t: 6000 },
    ]);
    expect(m!.sautsAvant).toBe(1);
    expect(m!.sautsArriere).toBe(0);
  });

  it('reprise que le lecteur ne fait qu a son play, 30 s plus tard : son seeked reste la reprise', () => {
    const [m] = jouer([
      { type: 'reprise', position: 760 },
      ev('play', 0, 30_000),
      ev('timeupdate', 760, 30_010),
      ev('seeked', 760, 30_011),
      ev('timeupdate', 760.25, 30_261),
      { type: 'quitter', t: 31_000 },
    ]);
    expect(m!.sautsAvant).toBe(0);
    expect(m!.sautsArriere).toBe(0);
  });

  it('la sonde rejouee en entier : chaque trace passe TraceSchema, l union couvre chaque position lue', () => {
    const sonde = JSON.parse(
      readFileSync(new URL('./sonde-messages-ordinateur.json', import.meta.url), 'utf8'),
    ) as {
      messages: {
        t: number;
        local?: string;
        visible: string;
        origine?: string;
        duCadre?: boolean;
        forme?: string;
        donnee?: unknown;
      }[];
    };
    const cadre = {};
    const m = creerMesure(true);
    const mesures: MesureVideo[] = [];
    const lues: number[] = [];
    for (const x of sonde.messages) {
      if (x.local === 'visibilitychange') {
        mesures.push(
          ...m.recevoir({ type: 'visibilite', visible: x.visible === 'visible', t: x.t }),
        );
        continue;
      }
      const data = x.forme === 'chaine-json' ? JSON.stringify(x.donnee) : x.donnee;
      const lu = lireMessage(
        { data, origin: x.origine ?? '', source: x.duCadre ? cadre : {} },
        cadre,
      );
      if (!lu || lu.type === 'ready') continue;
      if (lu.type === 'timeupdate') lues.push(lu.seconds);
      mesures.push(...m.recevoir({ type: 'lecteur', evenement: lu, t: x.t }));
    }
    mesures.push(...m.recevoir({ type: 'quitter', t: sonde.messages.at(-1)!.t + 1000 }));
    for (const x of mesures) expect(TraceSchema.safeParse(trace(x)).success).toBe(true);
    const plages = mesures.flatMap((x) => x.plages);
    expect(lues.length).toBeGreaterThan(100);
    for (const s of lues) expect(plages.some(([d, f]) => d <= s && s <= f)).toBe(true);
    // Three jumps (to 300 s, back to 60 s, to 1125 s): never counted as watched.
    expect(secondesVues(mesures)).toBeLessThan(120);
    expect(mesures.reduce((s, x) => s + x.sautsAvant, 0)).toBe(2);
    expect(mesures.reduce((s, x) => s + x.sautsArriere, 0)).toBe(1);
    expect(mesures.reduce((s, x) => s + x.pauses, 0)).toBe(1);
    expect(mesures.some((x) => x.fin)).toBe(true);
    expect(mesures.some((x) => !x.pageVisible)).toBe(true);
  });
});
