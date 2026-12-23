import { describe, expect, it } from 'vitest';

import { creerMesureCarte, INACTIVITE_MS, type EvenementCarte } from './mesure-carte';
import { MODULES } from './parcours';
import { formeDe, TraceSchema, type Trace } from './traces';

// The measure of a card read, a pure machine. Fictitious card, fictitious ids, a past clock only.

const UNITE = `${MODULES[0]}.carte.carte-fictive`;
const VISITE = '00000000-0000-4000-8000-00000000abcd';

const machine = (blocsTotal = 4) => {
  let n = 0;
  return creerMesureCarte({
    unitKey: UNITE,
    visite: VISITE,
    blocsTotal,
    cle: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    heure: () => '2026-01-01T00:00:00.000Z',
  });
};
const jouer = (m: ReturnType<typeof machine>, evenements: readonly EvenementCarte[]): Trace[] =>
  evenements.flatMap((e) => m.recevoir(e));
const mesure = (t: Trace) => (t.kind === 'carte' ? t.mesure : null);
const blocs = (t: number, ...rangs: number[]): EvenementCarte => ({ type: 'blocs', t, rangs });

describe('mesure d une carte : les tranches', () => {
  it('visible puis cachee : une trace, son temps a l ecran, sa carte et sa visite', () => {
    const traces = jouer(machine(), [
      { type: 'visible', t: 1000 },
      { type: 'cachee', t: 4000 },
    ]);
    expect(traces).toHaveLength(1);
    expect(traces[0]).toMatchObject({ kind: 'carte', unitKey: UNITE, visite: VISITE });
    expect(mesure(traces[0]!)?.visibleMs).toBe(3000);
  });

  it('sous des mots qui ne les annoncent pas (forme 1) : ni la cause, ni l heure du dernier geste', () => {
    const jouee = (forme: 1 | 2) => {
      const m = creerMesureCarte({
        forme,
        unitKey: UNITE,
        visite: VISITE,
        blocsTotal: 4,
        cle: () => VISITE,
        heure: () => '2026-01-01T00:00:00.000Z',
      });
      return jouer(m, [
        { type: 'visible', t: 0 },
        { type: 'cachee', t: 1000 },
      ])[0]!;
    };
    expect(formeDe(jouee(1))).toBe(1);
    expect(TraceSchema.safeParse(jouee(1)).success).toBe(true);
    expect(mesure(jouee(2))).toEqual({
      ...mesure(jouee(1)),
      cause: 'cachee',
      dernierGeste: '2026-01-01T00:00:00.000Z',
    });
  });

  it('cachee puis quittee, ou quittee puis cachee : une seule trace', () => {
    for (const [a, b] of [
      ['cachee', 'quittee'],
      ['quittee', 'cachee'],
    ] as const) {
      const traces = jouer(machine(), [
        { type: 'visible', t: 0 },
        { type: a, t: 1000 },
        { type: b, t: 1200 },
      ]);
      expect(traces).toHaveLength(1);
      expect(mesure(traces[0]!)?.visibleMs).toBe(1000);
    }
  });

  it('une page affichee cachee : rien avant le retour visible, puis une tranche qui part de ce retour', () => {
    const m = machine();
    expect(
      jouer(m, [
        { type: 'geste', t: 0 },
        blocs(5, 1),
        { type: 'tic', t: INACTIVITE_MS * 2 },
        { type: 'cachee', t: INACTIVITE_MS * 2 + 10 },
        { type: 'quittee', t: INACTIVITE_MS * 2 + 20 },
      ]),
    ).toEqual([]);
    const traces = jouer(m, [
      { type: 'visible', t: 1_000_000 },
      { type: 'cachee', t: 1_000_500 },
    ]);
    expect(traces).toHaveLength(1);
    expect(mesure(traces[0]!)?.visibleMs).toBe(500);
  });

  it('retour par precedent depuis le cache de page : tranche neuve, cle neuve, meme visite', () => {
    const traces = jouer(machine(), [
      { type: 'visible', t: 0 },
      { type: 'quittee', t: 1000 },
      { type: 'visible', t: 5000 },
      { type: 'visible', t: 5100 },
      { type: 'cachee', t: 7000 },
    ]);
    expect(traces).toHaveLength(2);
    expect(traces[0]!.traceKey).not.toBe(traces[1]!.traceKey);
    expect(traces.map((t) => t.visite)).toEqual([VISITE, VISITE]);
    expect(traces.map((t) => mesure(t)?.visibleMs)).toEqual([1000, 2000]);
  });

  it('aucun signal visible : aucune trace', () => {
    expect(
      jouer(machine(), [
        { type: 'cachee', t: 0 },
        { type: 'quittee', t: 1 },
        { type: 'tic', t: INACTIVITE_MS * 3 },
      ]),
    ).toEqual([]);
  });
});

describe('mesure d une carte : cinq minutes sans geste', () => {
  it('la tranche se ferme a la borne des cinq minutes apres le dernier geste, pas avant', () => {
    const m = machine();
    expect(
      jouer(m, [
        { type: 'visible', t: 0 },
        { type: 'geste', t: 60_000 },
        { type: 'tic', t: 60_000 + INACTIVITE_MS - 1 },
      ]),
    ).toEqual([]);
    const traces = m.recevoir({ type: 'tic', t: 60_000 + INACTIVITE_MS + 25_000 });
    expect(traces).toHaveLength(1);
    // The rule: counted up to the bound of five minutes after the last gesture, never up to the late signal.
    expect(mesure(traces[0]!)?.visibleMs).toBe(60_000 + INACTIVITE_MS);
    // Closed: the page hidden later sends nothing more.
    expect(m.recevoir({ type: 'cachee', t: 60_000 + INACTIVITE_MS * 2 })).toEqual([]);
  });

  it('un signal tardif sans tic ferme aussi a la borne : une heure cachee compte cinq minutes', () => {
    const traces = jouer(machine(), [
      { type: 'visible', t: 0 },
      { type: 'cachee', t: 3_600_000 },
    ]);
    expect(traces.map((t) => mesure(t)?.visibleMs)).toEqual([INACTIVITE_MS]);
  });

  it('un geste apres la fermeture ouvre une tranche neuve, meme visite', () => {
    const m = machine();
    const traces = jouer(m, [
      { type: 'visible', t: 0 },
      { type: 'geste', t: INACTIVITE_MS + 1000 },
      { type: 'cachee', t: INACTIVITE_MS + 1500 },
    ]);
    expect(traces.map((t) => mesure(t)?.visibleMs)).toEqual([INACTIVITE_MS, 500]);
    expect(traces[0]!.traceKey).not.toBe(traces[1]!.traceKey);
    expect(traces[1]!.visite).toBe(VISITE);
  });

  it('un geste juste avant la borne la repousse', () => {
    const traces = jouer(machine(), [
      { type: 'visible', t: 0 },
      { type: 'geste', t: INACTIVITE_MS - 1 },
      { type: 'tic', t: INACTIVITE_MS + 1 },
      { type: 'cachee', t: INACTIVITE_MS + 2000 },
    ]);
    expect(traces.map((t) => mesure(t)?.visibleMs)).toEqual([INACTIVITE_MS + 2000]);
  });
});

describe('mesure d une carte : les blocs', () => {
  it('blocsAtteints ne descend jamais, ignore un rang hors de la carte, et dure d une tranche a l autre', () => {
    const m = machine(4);
    const traces = jouer(m, [
      { type: 'visible', t: 0 },
      blocs(10, 1, 2),
      blocs(20, 3),
      blocs(30, 1),
      blocs(40, 9),
      blocs(50, 0),
      blocs(60, 2.5),
      blocs(70, Number.NaN),
      { type: 'cachee', t: 100 },
      { type: 'visible', t: 200 },
      blocs(210, 2),
      { type: 'cachee', t: 300 },
    ]);
    expect(traces.map((t) => mesure(t)?.blocsAtteints)).toEqual([3, 3]);
    expect(traces.map((t) => mesure(t)?.blocsTotal)).toEqual([4, 4]);
  });

  it('remontees : une par retour vers le haut, jusqu a ce qu il redescende', () => {
    const m = machine(5);
    const traces = jouer(m, [
      { type: 'visible', t: 0 },
      blocs(1, 1, 2),
      blocs(2, 3),
      blocs(3, 4),
      // One rank above the lowest: not a return.
      blocs(4, 3),
      // Two ranks above: one return, counted once while he stays up there.
      blocs(5, 2),
      blocs(6, 1),
      // Back down near the lowest, then up again: a second return.
      blocs(7, 4),
      blocs(8, 2),
      { type: 'cachee', t: 9 },
      // The next slice counts its own returns.
      { type: 'visible', t: 10 },
      { type: 'cachee', t: 11 },
    ]);
    expect(traces.map((t) => mesure(t)?.remontees)).toEqual([2, 0]);
  });

  it('les blocs vus d un meme coup a l ouverture ne sont pas une remontee, quel que soit leur ordre', () => {
    const traces = jouer(machine(4), [
      { type: 'visible', t: 0 },
      blocs(1, 3, 1, 2),
      { type: 'cachee', t: 2 },
    ]);
    expect(mesure(traces[0]!)).toMatchObject({ blocsAtteints: 3, remontees: 0 });
  });
});

describe('mesure d une carte : la trace rendue', () => {
  it('visibleMs est un entier borne : arrondi, jamais negatif, jamais au-dela de trente jours', () => {
    const arrondi = jouer(machine(), [
      { type: 'visible', t: 0.4 },
      { type: 'cachee', t: 1000.9 },
    ]);
    expect(mesure(arrondi[0]!)?.visibleMs).toBe(1001);
    const recule = jouer(machine(), [
      { type: 'visible', t: 5000 },
      { type: 'cachee', t: 1000 },
    ]);
    expect(mesure(recule[0]!)?.visibleMs).toBe(0);
    // A tab left open for more than thirty days, a gesture every four minutes: the bound of the schema.
    const m = machine();
    m.recevoir({ type: 'visible', t: 0 });
    const pas = INACTIVITE_MS - 60_000;
    for (let i = 1; i <= 11_000; i++) m.recevoir({ type: 'geste', t: i * pas });
    const longue = m.recevoir({ type: 'cachee', t: 11_000 * pas });
    expect(mesure(longue[0]!)?.visibleMs).toBe(2_592_000_000);
    expect(TraceSchema.safeParse(longue[0]).success).toBe(true);
  });

  it('chaque trace rendue passe TraceSchema, une carte sans bloc comprise', () => {
    const traces = [
      ...jouer(machine(4), [
        { type: 'visible', t: 0 },
        blocs(1, 1, 2, 3, 4),
        blocs(2, 1),
        { type: 'geste', t: 3 },
        { type: 'quittee', t: 4000 },
        { type: 'visible', t: 5000 },
        { type: 'tic', t: 5000 + INACTIVITE_MS },
      ]),
      ...jouer(machine(0), [{ type: 'visible', t: 0 }, blocs(1, 1), { type: 'cachee', t: 10 }]),
    ];
    expect(traces).toHaveLength(3);
    for (const t of traces) expect(TraceSchema.safeParse(t).error).toBeUndefined();
    expect(mesure(traces[2]!)).toEqual({
      visibleMs: 10,
      blocsAtteints: 0,
      blocsTotal: 0,
      remontees: 0,
      cause: 'cachee',
      dernierGeste: '2026-01-01T00:00:00.000Z',
    });
  });
});

describe('mesure d une carte : pourquoi elle s arrete, et quand etait son dernier geste', () => {
  /** A machine whose hour is the test's: `t` (performance.now) and the hour are set apart, as after a sleep. */
  const avecHeure = (kind?: 'ecran', envoyee?: () => boolean) => {
    let n = 0;
    const montre = { h: '08:00' };
    const m = creerMesureCarte({
      kind,
      unitKey: kind ? `${MODULES[0]}.test-de-notion` : UNITE,
      visite: VISITE,
      blocsTotal: 4,
      envoyee,
      cle: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
      heure: () => `2026-01-01T${montre.h}:00.000Z`,
    });
    const a = (h: string, e: EvenementCarte) => {
      montre.h = h;
      return m.recevoir(e);
    };
    return a;
  };
  const fin = (t: Trace | undefined) =>
    t && t.kind !== 'video' ? [t.mesure.cause, t.mesure.dernierGeste, t.occurredAt] : null;
  const h = (heure: string) => `2026-01-01T${heure}:00.000Z`;

  it('page quittee, page cachee, plus de geste : trois fins, trois causes', () => {
    for (const cause of ['quittee', 'cachee'] as const) {
      const a = avecHeure();
      a('08:00', { type: 'visible', t: 0 });
      a('08:02', { type: 'geste', t: 120_000 });
      expect(fin(a('08:03', { type: cause, t: 180_000 })[0])).toEqual([
        cause,
        h('08:02'),
        h('08:03'),
      ]);
    }
    const a = avecHeure();
    a('08:00', { type: 'visible', t: 0 });
    a('08:02', { type: 'geste', t: 120_000 });
    expect(fin(a('08:08', { type: 'tic', t: 120_000 + INACTIVITE_MS })[0])?.[0]).toBe('inactif');
    // Hidden long after his last gesture: the slice had already ended, without a gesture.
    a('09:00', { type: 'geste', t: 3_600_000 });
    expect(fin(a('09:30', { type: 'cachee', t: 5_400_000 })[0])?.[0]).toBe('inactif');
  });

  it('ses reponses parties : toute fin dit envoyee ; restees la, chaque fin garde sa cause', () => {
    for (const [type, t, sans] of [
      ['quittee', 180_000, 'quittee'],
      ['cachee', 180_000, 'cachee'],
      ['tic', INACTIVITE_MS, 'inactif'],
    ] as const)
      for (const parties of [true, false]) {
        const a = avecHeure('ecran', () => parties);
        a('08:00', { type: 'visible', t: 0 });
        expect(fin(a('08:04', { type, t })[0])?.[0]).toBe(parties ? 'envoyee' : sans);
      }
  });

  it('un ordinateur ferme a 8 h et rouvert a 21 h, sans un geste : la ligne part a 21 h, le dernier geste reste a 8 h', () => {
    const a = avecHeure();
    a('08:00', { type: 'visible', t: 0 });
    a('08:01', { type: 'geste', t: 60_000 });
    // The clock of the page slept too: one second passed for it, thirteen hours for him.
    const traces = a('21:00', { type: 'cachee', t: 61_000 });
    expect(traces.map(fin)).toEqual([['inactif', h('08:01'), h('21:00')]]);
    expect(mesure(traces[0]!)?.visibleMs).toBe(61_000);
  });

  it('ferme a 8 h, rouvert a 21 h, et il touche la page : deux lectures, la premiere garde son 8 h', () => {
    const a = avecHeure();
    a('08:00', { type: 'visible', t: 0 });
    a('08:01', { type: 'geste', t: 60_000 });
    const traces = [
      ...a('21:00', { type: 'geste', t: 61_000 }),
      ...a('21:02', { type: 'quittee', t: 181_000 }),
    ];
    expect(traces.map(fin)).toEqual([
      ['inactif', h('08:01'), h('21:00')],
      ['quittee', h('21:00'), h('21:02')],
    ]);
    expect(traces.map((t) => mesure(t)?.visibleMs)).toEqual([61_000, 120_000]);
  });

  it('une veille de moins de cinq minutes, ou une montre remise en arriere, ne coupe rien', () => {
    const a = avecHeure();
    a('08:00', { type: 'visible', t: 0 });
    a('08:01', { type: 'geste', t: 60_000 });
    expect(a('08:05', { type: 'geste', t: 61_000 })).toEqual([]);
    expect(a('07:00', { type: 'geste', t: 62_000 })).toEqual([]);
    expect(fin(a('07:01', { type: 'cachee', t: 122_000 })[0])).toEqual([
      'cachee',
      h('07:00'),
      h('07:01'),
    ]);
  });

  it('sans aucun geste, l heure est celle ou la tranche s est ouverte ; la tranche suivante a la sienne', () => {
    const a = avecHeure();
    a('08:00', { type: 'visible', t: 0 });
    expect(fin(a('08:04', { type: 'cachee', t: 240_000 })[0])).toEqual([
      'cachee',
      h('08:00'),
      h('08:04'),
    ]);
    a('10:00', { type: 'visible', t: 7_200_000 });
    expect(fin(a('10:01', { type: 'quittee', t: 7_260_000 })[0])?.[1]).toBe(h('10:00'));
  });

  it('le test ou une revision : la meme mesure, sous le genre ecran, et TraceSchema l accepte', () => {
    const a = avecHeure('ecran');
    a('08:00', { type: 'visible', t: 0 });
    const [t] = a('08:01', { type: 'quittee', t: 60_000 });
    expect(t).toMatchObject({ kind: 'ecran', mesure: { visibleMs: 60_000, cause: 'quittee' } });
    expect(TraceSchema.safeParse(t).error).toBeUndefined();
  });
});
