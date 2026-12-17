import { describe, expect, it } from 'vitest';

import {
  pointsAReprendre,
  type Entrees,
  type Lecture,
  type Reponse,
  type TraceDeCarte,
} from './avant-appel';
import { cleCarte, cleEtape, cleVideo, type RaisonErreur } from './evenements';
import type { TraceVideoLue } from './lecture-traces';
import { moduleParcours } from './parcours';
import type { MesureCarte, MesureVideo } from './traces';

/**
 * The points to take up with one member before a call: each sign on fictive answers and fictive traces, then what
 * makes it go. Dates from one past Monday. Fictive member, fictive questions only.
 */
const M1 = 'independance-education' as const;
const N = `${M1}.notion-fictive`;
const VIDEO = moduleParcours(M1).videos[0]!;
const CLE_VIDEO = cleVideo(M1, VIDEO);
const CARTE = { carte: 'carte-fictive', videoId: VIDEO.vimeoId, notions: [N] };
const CLE_CARTE = cleCarte(M1, CARTE.carte);
const J0 = new Date('2026-01-05T09:00:00Z').getTime();
const a = (heures: number) => new Date(J0 + heures * 3_600_000);

function rep(itemId: string, heures: number, o: Partial<Reponse> = {}): Reponse {
  return {
    itemId,
    notionId: N,
    seriesId: `serie-${heures}`,
    reussie: false,
    binaire: false,
    contexteNeuf: false,
    le: a(heures),
    ordre: 0,
    choix: null,
    attemptKey: `${itemId}@${heures}`,
    ...o,
  };
}
const juste = (itemId: string, heures: number, o: Partial<Reponse> = {}) =>
  rep(itemId, heures, { reussie: true, certitude: 'certain', ...o });
const dit = (r: Reponse, raison: RaisonErreur) => ({ attemptKey: r.attemptKey, raison });

function entrees(o: Partial<Entrees>): Entrees {
  return {
    module: M1,
    reponses: [],
    raisons: [],
    cartes: [CARTE],
    ancres: new Map(),
    lecture: null,
    ...o,
  };
}
const tous = (o: Partial<Entrees>) =>
  pointsAReprendre(entrees(o)).map((p) => p.signaux.map((s) => s.genre));
/** The signs, without the points missed once only: these have their own tests, below. */
const genres = (o: Partial<Entrees>) => tous(o).filter((g) => !g.includes('une-fois'));

function carte(
  heures: number,
  m: Partial<MesureCarte>,
  o: Partial<TraceDeCarte> = {},
): TraceDeCarte {
  return {
    visite: `visite-${heures}`,
    recordedAt: a(heures),
    notions: [N],
    mesure: { visibleMs: 60_000, blocsAtteints: 10, blocsTotal: 10, remontees: 0, ...m },
    ...o,
  };
}
function video(heures: number, m: Partial<MesureVideo>): TraceVideoLue {
  return {
    visite: `visite-${heures}`,
    recordedAt: a(heures),
    mesure: {
      plages: [],
      positionSec: 0,
      dureeSec: VIDEO.dureeSec,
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
type Dates = readonly (readonly [string, Date])[];
/** Accepted, then entered, then the card crossed at 9 h 30: everything he read was noted. */
const lecture = (
  cartes: readonly TraceDeCarte[],
  videos: readonly TraceVideoLue[],
  o: { declarees?: Dates; franchies?: Dates } & Partial<Pick<Lecture, 'entree' | 'accord'>> = {},
): Lecture => ({
  cartes: new Map([[CLE_CARTE, cartes]]),
  videos: new Map([[CLE_VIDEO, videos]]),
  declarees: new Map(o.declarees ?? []),
  franchies: new Map(o.franchies ?? [[CLE_CARTE, a(9.5)]]),
  entree: o.entree === undefined ? a(-100) : o.entree,
  accord: o.accord === undefined ? a(-101) : o.accord,
});
const TOUTE: Partial<MesureVideo> = { plages: [[0, VIDEO.dureeSec]] };

describe('les signes de ses reponses, sans rien de sa lecture', () => {
  it('rien fait, ou tout juste : aucun point', () => {
    expect(genres({})).toEqual([]);
    expect(genres({ reponses: [juste('q1', 0), juste('q2', 0), juste('q3', 1)] })).toEqual([]);
  });

  it('sur et faux : deux des trois dernieres reponses comptees, fausses et certaines', () => {
    const reponses = [
      rep('q1', 0, { certitude: 'certain' }),
      juste('q2', 24),
      rep('q3', 48, { certitude: 'certain' }),
    ];
    expect(genres({ reponses })[0]).toContain('sur-et-faux');
  });

  it('sur et faux : une seule, ou une ancienne sortie des trois dernieres, ne suffit pas', () => {
    const sure = (id: string, h: number) => rep(id, h, { certitude: 'certain' });
    expect(genres({ reponses: [sure('q1', 0), rep('q2', 24)] }).flat()).not.toContain(
      'sur-et-faux',
    );
    const ancienne = [sure('q1', 0), sure('q2', 24), juste('q3', 48), juste('q4', 72)];
    expect(genres({ reponses: ancienne }).flat()).not.toContain('sur-et-faux');
    const encoreRatee = [sure('q1', 0), sure('q2', 24), juste('q3', 48), rep('q4', 72)];
    expect(genres({ reponses: encoreRatee }).flat()).not.toContain('sur-et-faux');
  });

  it('une question a deux options ne compte ni pour sur et faux ni pour la meme idee', () => {
    const oui = (h: number) =>
      rep('q1', h, { binaire: true, certitude: 'certain', choix: ['Oui fictif'] });
    // Missed three times all the same: the point is said, under neither of these two signs.
    expect(genres({ reponses: [oui(0), oui(24), oui(48)] })).toEqual([['pas-encore']]);
  });

  it('la meme idee : le meme piege dans deux cas differents', () => {
    const reponses = [
      rep('cas-1', 0, { piege: 'idee-fictive', choix: ['Texte un'] }),
      rep('cas-2', 24, { piege: 'idee-fictive', choix: ['Texte deux'] }),
    ];
    const [point] = pointsAReprendre(entrees({ reponses }));
    const signe = point!.signaux.find((s) => s.genre === 'meme-idee');
    expect(signe!.reponses.map((r) => r.choix)).toEqual([['Texte deux'], ['Texte un']]);
  });

  it('la meme idee : la meme option fausse de la meme question, deux fois', () => {
    const reponses = [rep('q1', 0, { choix: ['B'] }), rep('q1', 24, { choix: ['B'] })];
    expect(genres({ reponses })).toEqual([['meme-idee']]);
  });

  it('deux options differentes, ou un choix non garde, ne font pas une idee', () => {
    const autre = [rep('q1', 0, { choix: ['B'] }), rep('q1', 24, { choix: ['C'] })];
    expect(genres({ reponses: autre })).toEqual([['pas-encore']]);
    const vide = [rep('q1', 0, { choix: [] }), rep('q1', 24, { choix: null })];
    expect(genres({ reponses: vide })).toEqual([['pas-encore']]);
  });

  it('la meme idee s efface par une reponse juste et sure depuis, jamais par une reponse devinee', () => {
    const deux = [rep('q1', 0, { choix: ['B'] }), rep('q1', 24, { choix: ['B'] })];
    expect(genres({ reponses: [...deux, juste('q1', 48)] })).toEqual([]);
    expect(genres({ reponses: [...deux, juste('q1', 48, { certitude: 'devine' })] })).toEqual([
      ['meme-idee'],
    ]);
  });

  it('la meme idee dans deux notions : le point est celui de la derniere', () => {
    const autre = `${M1}.autre-fictive`;
    const reponses = [
      rep('cas-1', 0, { piege: 'idee-fictive' }),
      rep('cas-2', 24, { piege: 'idee-fictive', notionId: autre }),
    ];
    expect(
      pointsAReprendre(entrees({ reponses })).map((p) => [p.notionId, p.signaux[0]!.genre]),
    ).toEqual([
      [autre, 'meme-idee'],
      [N, 'une-fois'],
    ]);
  });

  it('deux onglets : la meme question repondue deux fois en une minute ne compte qu une fois', () => {
    const sure = { certitude: 'certain', choix: ['B'] } as const;
    const presque = a(24 + 59 / 3600);
    const deux = [rep('q1', 24, sure), rep('q1', 24, { ...sure, le: presque, ordre: 1 })];
    expect(genres({ reponses: deux })).toEqual([]);
    const plusTard = a(24 + 61 / 3600);
    const vrai = [rep('q1', 24, sure), rep('q1', 24, { ...sure, le: plusTard, ordre: 1 })];
    expect(genres({ reponses: vrai })).toEqual([['sur-et-faux', 'meme-idee']]);
  });

  it('pas compris et pas d accord : sa raison, sur sa reponse fausse', () => {
    const [x, y] = [rep('q1', 0), rep('q2', 1)];
    const raisons = [dit(x, 'pas-compris'), dit(y, 'pas-d-accord')];
    expect(genres({ reponses: [x, y], raisons })).toEqual([['pas-compris', 'pas-d-accord']]);
    // A reason that names no answer of his, or another reason, says nothing here.
    expect(genres({ reponses: [x], raisons: [dit(y, 'pas-compris')] })).toEqual([]);
    expect(genres({ reponses: [x], raisons: [dit(x, 'trop-vite')] })).toEqual([]);
  });

  it('une raison s efface quand il tient le point, jamais sur une reponse devinee ni de la meme serie', () => {
    const x = rep('q1', 0);
    const raisons = [dit(x, 'pas-compris')];
    expect(genres({ reponses: [x, juste('q2', 24)], raisons })).toEqual([]);
    const devinee = juste('q2', 24, { certitude: 'devine' });
    expect(genres({ reponses: [x, devinee], raisons })).toEqual([['pas-compris']]);
    expect(genres({ reponses: [x, juste('q2', 0)], raisons })).toEqual([['pas-compris']]);
  });

  it('une reponse a deux options n efface que la raison d une question a deux options', () => {
    const oui = juste('q2', 24, { binaire: true });
    const choix = rep('q1', 0);
    expect(genres({ reponses: [choix, oui], raisons: [dit(choix, 'pas-compris')] })).toEqual([
      ['pas-compris'],
    ]);
    const non = rep('q1', 0, { binaire: true });
    expect(genres({ reponses: [non, oui], raisons: [dit(non, 'pas-compris')] })).toEqual([]);
  });

  it('juste en devinant : deux questions differentes, sur la derniere reponse de chacune', () => {
    const d = (id: string, h: number) => juste(id, h, { certitude: 'devine' });
    expect(genres({ reponses: [d('q1', 0), d('q2', 1)] })).toEqual([['juste-en-devinant']]);
    expect(genres({ reponses: [d('q1', 0), d('q1', 24)] })).toEqual([]);
    // Guessed, then known: no longer guessed.
    expect(genres({ reponses: [d('q1', 0), d('q2', 1), juste('q1', 24)] })).toEqual([]);
    // Guessed, then missed: only one question is still guessed right.
    expect(genres({ reponses: [d('q1', 0), d('q2', 1), rep('q1', 24)] })).toEqual([]);
  });

  it('le point retombe : deux oublis dits, le dernier pas encore repris', () => {
    const [x, y] = [rep('q1', 0), rep('q2', 48)];
    const raisons = [dit(x, 'oublie'), dit(y, 'oublie')];
    const milieu = juste('q3', 24);
    expect(genres({ reponses: [x, milieu, y], raisons })).toEqual([['retombe']]);
    expect(genres({ reponses: [x, milieu, y, juste('q3', 72)], raisons })).toEqual([]);
    expect(genres({ reponses: [x, milieu], raisons: [dit(x, 'oublie')] })).toEqual([]);
  });

  it('le point retombe : a revoir deux fois sans etre acquis, et pas tenu aujourd hui', () => {
    const suite = [
      rep('q1', 0),
      rep('q2', 24),
      juste('q3', 48),
      juste('q1', 72),
      rep('q2', 96),
      rep('q3', 120),
    ];
    const [point] = pointsAReprendre(entrees({ reponses: suite }));
    expect(point!.signaux.map((s) => s.genre)).toEqual(['retombe']);
    expect(point!.signaux[0]!.reponses.map((r) => r.itemId)).toEqual(['q3', 'q2', 'q2']);
    // Held again: the signal of the states stays true, the point leaves the view.
    expect(genres({ reponses: [...suite, juste('q3', 144)] })).toEqual([]);
    // One cycle only: missed, not falling back.
    expect(genres({ reponses: suite.slice(0, 2) })).toEqual([['pas-encore']]);
  });

  it('une reponse d une autre notion n entre jamais dans le point', () => {
    const autre = `${M1}.autre-fictive`;
    const reponses = [
      rep('q1', 0, { certitude: 'certain' }),
      rep('q2', 24, { certitude: 'certain', notionId: autre }),
    ];
    expect(genres({ reponses })).toEqual([]);
  });
});

describe('les signes de sa lecture, sous son accord seulement', () => {
  const ratee = rep('q1', 10);
  const deuxFois = [rep('q0', 9), ratee];

  it('sans l accord, aucun signe de lecture, meme avec les memes reponses', () => {
    const l = lecture([carte(1, {})], [video(1, TOUTE)]);
    expect(genres({ reponses: deuxFois, lecture: l })).toEqual([['vu-pas-compris']]);
    expect(genres({ reponses: deuxFois, lecture: null })).toEqual([['pas-encore']]);
  });

  it('vu mais pas compris : la carte lue au bout, la video entiere, puis a revoir ou « Pas compris »', () => {
    const l = lecture([carte(1, {})], [video(1, TOUTE)]);
    const [point] = pointsAReprendre(
      entrees({ reponses: [ratee], raisons: [dit(ratee, 'pas-compris')], lecture: l }),
    );
    expect(point!.signaux.map((s) => s.genre)).toEqual(['pas-compris', 'vu-pas-compris']);
    expect(point!.signaux[1]!.lectures).toEqual([{ type: 'tout-vu', video: true }]);
    // One miss, not to review yet, and no reason: not a block.
    expect(genres({ reponses: [ratee], lecture: l })).toEqual([]);
  });

  it('une carte sans video : la carte lue au bout suffit, et la preuve ne parle pas de video', () => {
    const [point] = pointsAReprendre(
      entrees({
        reponses: deuxFois,
        cartes: [{ ...CARTE, videoId: null }],
        lecture: lecture([carte(1, {})], []),
      }),
    );
    expect(point!.signaux[0]!.lectures).toEqual([{ type: 'tout-vu', video: false }]);
  });

  it('vu mais pas compris : jamais page cachee, carte non finie, video coupee, ou lu apres l erreur', () => {
    const avec = (l: Lecture) => genres({ reponses: deuxFois, lecture: l }).flat();
    const rien = (l: Lecture) => expect(avec(l)).not.toContain('vu-pas-compris');
    rien(lecture([carte(1, {})], [video(1, { ...TOUTE, pageVisible: false })]));
    rien(lecture([carte(1, { blocsAtteints: 9 })], [video(1, TOUTE)]));
    rien(lecture([carte(1, { blocsAtteints: 0, blocsTotal: 0 })], [video(1, TOUTE)]));
    rien(lecture([carte(1, {})], [video(1, { plages: [[0, Math.floor(0.98 * VIDEO.dureeSec)]] })]));
    rien(lecture([carte(11, {})], [video(1, TOUTE)]));
    rien(lecture([carte(1, {})], [video(11, TOUTE)]));
    rien(lecture([], [video(1, TOUTE)]));
  });

  it('deux cartes portent le point : les deux doivent etre lues', () => {
    const seconde = { carte: 'seconde-fictive', videoId: null, notions: [N] };
    const l = lecture([carte(1, {})], [video(1, TOUTE)]);
    expect(
      genres({ reponses: deuxFois, cartes: [CARTE, seconde], lecture: l }).flat(),
    ).not.toContain('vu-pas-compris');
  });

  it('passe vite : moins de la moitie de la carte, puis le point rate', () => {
    const l = lecture([carte(1, { blocsAtteints: 2 }), carte(2, { blocsAtteints: 4 })], []);
    const [point] = pointsAReprendre(entrees({ reponses: [ratee], lecture: l }));
    expect(point!.signaux).toEqual([
      {
        genre: 'passe-sans-lire',
        reponses: [ratee],
        lectures: [{ type: 'carte-survolee', carte: 'carte-fictive', atteints: 4, total: 10 }],
      },
    ]);
  });

  it('passe vite : la moitie juste, relu depuis, reussi depuis, ou ouvert apres l erreur : rien', () => {
    const peu = carte(1, { blocsAtteints: 4 });
    const rien = (o: Partial<Entrees>) => expect(genres(o)).toEqual([]);
    rien({ reponses: [ratee], lecture: lecture([carte(1, { blocsAtteints: 5 })], []) });
    rien({ reponses: [ratee], lecture: lecture([peu, carte(20, {})], []) });
    rien({ reponses: [ratee, juste('q2', 20)], lecture: lecture([peu], []) });
    const apres = { franchies: [[CLE_CARTE, a(12)]] } as const;
    rien({ reponses: [ratee], lecture: lecture([carte(11, { blocsAtteints: 4 })], [], apres) });
    // Opened before the error, received after it: it counts.
    const tardive = carte(10, { blocsAtteints: 4 }, { recordedAt: a(10 + 30 / 3600) });
    expect(genres({ reponses: [ratee], lecture: lecture([tardive], [], apres) })).toEqual([
      ['passe-sans-lire'],
    ]);
    rien({ reponses: [ratee], lecture: lecture([], []) });
  });

  it('passe vite : la video sautee, jamais celle qu il a declaree vue avant de l ouvrir', () => {
    const sautee = [
      video(1, { plages: [[0, 100]], sautsAvant: 2 }),
      video(2, { plages: [[50, 566]], sautsAvant: 1 }),
    ];
    const [point] = pointsAReprendre(entrees({ reponses: [ratee], lecture: lecture([], sautee) }));
    expect(point!.signaux[0]!.lectures).toEqual([
      { type: 'video-survolee', part: 566 / VIDEO.dureeSec, sautsAvant: 3 },
    ]);
    const declaree = (h: number) => lecture([], sautee, { declarees: [[CLE_VIDEO, a(h)]] });
    expect(genres({ reponses: [ratee], lecture: declaree(0.5) })).toEqual([]);
    // Opened here first: the gate writes the declaration with every answer, and it excuses nothing.
    expect(genres({ reponses: [ratee], lecture: declaree(3) })).toEqual([['passe-sans-lire']]);
    // Two jumps only, or enough of it seen, is no skimming.
    expect(genres({ reponses: [ratee], lecture: lecture([], [sautee[0]!]) })).toEqual([]);
    const assez = [video(1, { plages: [[0, 700]], sautsAvant: 5 })];
    expect(genres({ reponses: [ratee], lecture: lecture([], assez) })).toEqual([]);
  });

  const ancres = new Map([['q1', { videoId: VIDEO.vimeoId, debutMs: 600_500 }]]);
  const trois = (plage: [number, number]) => [1, 2, 3].map((h) => video(h, { plages: [plage] }));

  it('revient : le passage de la question vu trois fois, avec une erreur', () => {
    const l = lecture([carte(1, {})], trois([590, 640]));
    const [point] = pointsAReprendre(entrees({ reponses: [ratee], ancres, lecture: l }));
    expect(point!.signaux).toEqual([
      {
        genre: 'revient',
        reponses: [ratee],
        lectures: [
          { type: 'passage', videoId: VIDEO.vimeoId, debutSec: 590, finSec: 640, fois: 3 },
        ],
      },
    ]);
  });

  it('revient : une reponse juste mais devinee compte, une reponse sue non', () => {
    const l = lecture([carte(1, {})], trois([590, 640]));
    const devinee = juste('q1', 10, { certitude: 'devine' });
    expect(genres({ reponses: [devinee], ancres, lecture: l })).toEqual([['revient']]);
    expect(genres({ reponses: [juste('q1', 10)], ancres, lecture: l })).toEqual([]);
    expect(genres({ reponses: [ratee, juste('q1', 20)], ancres, lecture: l })).toEqual([]);
  });

  it('revient : vu deux fois, loin de la minute, avant elle, ou moins de cinq secondes : rien', () => {
    const avec = (v: readonly TraceVideoLue[]) =>
      genres({ reponses: [ratee], ancres, lecture: lecture([carte(1, {})], v) });
    expect(avec(trois([590, 640]).slice(1))).toEqual([]);
    expect(avec(trois([661, 700]))).toEqual([]);
    expect(avec(trois([660, 700]))).toEqual([['revient']]);
    expect(avec(trois([500, 600]))).toEqual([]);
    expect(avec(trois([600, 604]))).toEqual([]);
    expect(avec(trois([600, 605]))).toEqual([['revient']]);
  });

  it('remonte : trois remontees en deux visites, jamais en une seule', () => {
    const r = (h: number, remontees: number) => carte(h, { remontees });
    const avec = (c: readonly TraceDeCarte[]) =>
      pointsAReprendre(entrees({ reponses: [ratee], lecture: lecture(c, []) }));
    const rien = (c: readonly TraceDeCarte[]) =>
      expect(avec(c)[0]!.signaux.map((s) => s.genre)).toEqual(['une-fois']);
    expect(avec([r(1, 2), r(2, 1)])[0]!.signaux).toEqual([
      {
        genre: 'remonte',
        reponses: [ratee],
        lectures: [{ type: 'remontees', carte: 'carte-fictive', remontees: 3, visites: 2 }],
      },
    ]);
    rien([r(1, 3)]);
    rien([r(1, 3), r(2, 0)]);
    rien([r(1, 1), r(2, 1)]);
  });

  it('une trace de carte ne compte que pour les notions qu elle portait', () => {
    const autre = carte(1, { blocsAtteints: 2 }, { notions: [`${M1}.autre-fictive`] });
    expect(genres({ reponses: [ratee], lecture: lecture([autre], []) })).toEqual([]);
  });
});

describe('le point le plus rate n est jamais tu', () => {
  const plutot = { certitude: 'plutot' } as const;
  const quatre = (o: Partial<Reponse>, n: string = N) =>
    [0, 48, 96, 144].map((h) => rep(`q${h}-${n}`, h, { ...o, notionId: n }));

  it('tout rate sans jamais etre certain ni donner de raison : le point sort, avec ses dernieres erreurs', () => {
    const [point] = pointsAReprendre(entrees({ reponses: quatre(plutot) }));
    expect(point!.toutRate).toBe(true);
    expect(point!.signaux.map((s) => s.genre)).toEqual(['pas-encore']);
    expect(point!.signaux[0]!.reponses.map((r) => r.le)).toEqual([a(144), a(96), a(48)]);
    // The rows written before the certitude.
    expect(genres({ reponses: quatre({}) })).toEqual([['pas-encore']]);
  });

  it('pas encore repris : un signe de secours seulement, jamais apres une reponse sure, jamais pour une seule erreur', () => {
    const sures = [rep('q1', 0, { certitude: 'certain' }), rep('q2', 24, { certitude: 'certain' })];
    expect(genres({ reponses: sures })).toEqual([['sur-et-faux']]);
    expect(genres({ reponses: [...quatre(plutot), juste('q9', 200)] })).toEqual([]);
    expect(genres({ reponses: [rep('q1', 0)] })).toEqual([]);
    // Right by guessing holds nothing, and it is never in the proof of what he missed.
    const devinee = juste('q9', 200, { certitude: 'devine' });
    const [point] = pointsAReprendre(entrees({ reponses: [...quatre(plutot), devinee] }));
    expect(point!.signaux.map((s) => s.genre)).toEqual(['pas-encore']);
    expect(point!.signaux[0]!.reponses.map((r) => r.le)).toEqual([a(144), a(96), a(48)]);
  });

  it('pas encore repris : rate, tenu, puis rate encore, sur ses trois dernieres reponses', () => {
    const suite = [rep('q1', 0), juste('q2', 24), rep('q3', 48)];
    const [point] = pointsAReprendre(entrees({ reponses: suite }));
    expect(point!.signaux).toEqual([
      { genre: 'pas-encore', reponses: [suite[2], suite[0]], lectures: [] },
    ]);
  });

  it('pas encore repris : deux erreurs que seules des reponses devinees separent', () => {
    const d = (h: number) => juste('q2', h, { certitude: 'devine' });
    const reponses = [rep('q1', 0), d(24), d(48), rep('q3', 72)];
    expect(genres({ reponses })).toEqual([['pas-encore']]);
    expect(genres({ reponses: [rep('q1', 0), juste('q2', 24), d(48), rep('q3', 72)] })).toEqual([]);
  });

  it('celui qu il rate a chaque fois passe en premier, meme devant un signe plus fort ou plus recent', () => {
    const autre = `${M1}.autre-fictive`;
    const sur = (id: string, h: number) => rep(id, h, { notionId: autre, certitude: 'certain' });
    const reponses = [
      ...quatre(plutot),
      sur('s1', 200),
      juste('s2', 224, { notionId: autre }),
      sur('s3', 248),
    ];
    const points = pointsAReprendre(entrees({ reponses }));
    expect(points.map((p) => [p.notionId, p.toutRate, p.signaux[0]!.genre])).toEqual([
      [N, true, 'pas-encore'],
      [autre, false, 'sur-et-faux'],
    ]);
  });

  it('rate a chaque fois : ses trois dernieres reponses, jamais une seule', () => {
    const tout = (reponses: readonly Reponse[], raisons: Entrees['raisons'] = []) =>
      pointsAReprendre(entrees({ reponses, raisons }))[0]!.toutRate;
    expect(tout([juste('q0', 0), rep('q1', 24), rep('q2', 48), rep('q3', 72)])).toBe(true);
    expect(tout([rep('q1', 24), juste('q2', 48), rep('q3', 72)])).toBe(false);
    const seule = rep('q1', 0);
    expect(tout([seule], [dit(seule, 'pas-compris')])).toBe(false);
  });
});

describe('un point rate une fois', () => {
  const sure = { certitude: 'certain' } as const;

  it('chaque erreur en cours sort, une par point, meme quand rien d autre ne la signale', () => {
    const reponses = Array.from({ length: 12 }, (_, i) =>
      rep(`q${i}`, i, { ...sure, notionId: `${M1}.notion-${i}` }),
    );
    const points = pointsAReprendre(entrees({ reponses }));
    expect(points.map((p) => p.notionId).sort()).toEqual(reponses.map((r) => r.notionId).sort());
    expect(points.flatMap((p) => p.signaux.map((s) => s.genre))).toEqual(
      Array.from({ length: 12 }, () => 'une-fois'),
    );
  });

  it('rate de nouveau apres l avoir tenu : la seule erreur en cours fait la preuve', () => {
    const suite = [rep('q1', 0, sure), juste('q2', 1), juste('q3', 2), rep('q4', 3, sure)];
    const [point] = pointsAReprendre(entrees({ reponses: suite }));
    expect(point!.signaux).toEqual([{ genre: 'une-fois', reponses: [suite[3]], lectures: [] }]);
    expect(point!.toutRate).toBe(false);
  });

  it('il s en va des qu il tient le point, jamais sur une reponse devinee', () => {
    const x = rep('q1', 0);
    expect(tous({ reponses: [x] })).toEqual([['une-fois']]);
    expect(tous({ reponses: [x, juste('q2', 24)] })).toEqual([]);
    expect(tous({ reponses: [x, juste('q2', 24, { certitude: 'devine' })] })).toEqual([
      ['une-fois'],
    ]);
  });

  it('une question a deux options ratee une fois compte aussi', () => {
    const non = rep('q1', 0, { binaire: true });
    expect(tous({ reponses: [non] })).toEqual([['une-fois']]);
    expect(tous({ reponses: [non, juste('q2', 24, { binaire: true })] })).toEqual([]);
  });

  it('il ne s ajoute jamais a un signe, et passe apres tous les autres points', () => {
    const x = rep('q1', 0);
    expect(tous({ reponses: [x], raisons: [dit(x, 'pas-compris')] })).toEqual([['pas-compris']]);
    const recente = rep('q9', 500, { notionId: `${M1}.autre-fictive` });
    expect(tous({ reponses: [x, recente], raisons: [dit(x, 'pas-compris')] })).toEqual([
      ['pas-compris'],
      ['une-fois'],
    ]);
  });
});

describe('un point s en va quand c est regle', () => {
  it('sur et faux s efface par une reponse juste et sure, jamais par une reponse devinee', () => {
    const deux = [rep('q1', 0, { certitude: 'certain' }), rep('q2', 48, { certitude: 'certain' })];
    expect(genres({ reponses: [...deux, juste('q3', 96)] })).toEqual([]);
    expect(genres({ reponses: [...deux, juste('q3', 96, { certitude: 'devine' })] })).toEqual([
      ['sur-et-faux'],
    ]);
  });

  it('juste en devinant s efface quand il sait le point, sur d autres questions', () => {
    const d = (id: string, h: number) => juste(id, h, { certitude: 'devine' });
    expect(genres({ reponses: [d('q1', 0), d('q2', 1), juste('k1', 60)] })).toEqual([]);
    expect(genres({ reponses: [d('q1', 0), d('q2', 1), d('k1', 60)] })).toEqual([
      ['juste-en-devinant'],
    ]);
  });

  it('vu mais pas compris s efface par une reponse juste, meme apres un « Pas compris »', () => {
    const l = lecture([carte(1, {})], [video(1, TOUTE)]);
    const deux = [rep('q0', 9), rep('q1', 10)];
    expect(genres({ reponses: [...deux, juste('q2', 20)], lecture: l })).toEqual([]);
    const raisons = [dit(deux[1]!, 'pas-compris')];
    expect(genres({ reponses: [deux[1]!, juste('q2', 20)], raisons, lecture: l })).toEqual([]);
  });

  it('une question reecrite entre deux reponses ne fait pas deux fois la meme idee', () => {
    const b = (h: number, contentHash: string | null) =>
      rep('q1', h, { choix: ['B'], contentHash });
    expect(genres({ reponses: [b(0, 'h1'), b(400, 'h2')] })).toEqual([['pas-encore']]);
    expect(genres({ reponses: [b(0, 'h1'), b(400, 'h1')] })).toEqual([['meme-idee']]);
  });

  it('une ligne ecrite avant l empreinte se lit sous la derniere question servie', () => {
    const b = (h: number, contentHash: string | null) =>
      rep('q1', h, { choix: ['B'], contentHash });
    expect(genres({ reponses: [b(0, null), b(400, 'h1')] })).toEqual([['meme-idee']]);
    expect(genres({ reponses: [b(0, null), b(200, 'h1'), b(400, 'h2')] })).toEqual([['meme-idee']]);
    const [point] = pointsAReprendre(
      entrees({ reponses: [b(0, null), b(200, 'h1'), b(400, 'h2')] }),
    );
    expect(point!.signaux[0]!.reponses.map((r) => r.contentHash)).toEqual(['h2', null]);
    // Another option is another idea, fingerprint or not.
    const autre = rep('q1', 400, { choix: ['C'], contentHash: 'h1' });
    expect(genres({ reponses: [b(0, null), autre] })).toEqual([['pas-encore']]);
  });

  it('trop vite : dit deux fois, la derniere pas encore reprise', () => {
    const [x, y] = [rep('q1', 0), rep('q2', 48)];
    const raisons = [dit(x, 'trop-vite'), dit(y, 'trop-vite')];
    expect(genres({ reponses: [x, juste('q3', 24), y], raisons })).toEqual([['trop-vite']]);
    expect(genres({ reponses: [x, y, juste('q3', 72)], raisons })).toEqual([]);
    expect(genres({ reponses: [x], raisons: [raisons[0]!] })).toEqual([]);
  });

  it('une seule fois « Oublié », ou une raison posee sur une reponse juste : rien', () => {
    const x = rep('q1', 0);
    expect(genres({ reponses: [x], raisons: [dit(x, 'oublie')] })).toEqual([]);
    const bonne = juste('q1', 0);
    expect(genres({ reponses: [bonne], raisons: [dit(bonne, 'pas-compris')] })).toEqual([]);
  });

  it('deux idees fausses sur un point : les deux sont dans la preuve', () => {
    const b = (id: string, h: number) => rep(id, h, { choix: [`Option ${id}`] });
    const reponses = [b('q1', 0), b('q1', 24), b('q2', 48), b('q2', 72)];
    const [signe] = pointsAReprendre(entrees({ reponses }))[0]!.signaux;
    expect(signe!.reponses.map((r) => r.itemId)).toEqual(['q2', 'q2', 'q1', 'q1']);
  });

  it('les signes d un point sortent dans leur ordre, quel que soit celui du calcul', () => {
    const b = (h: number) => rep('q1', h, { choix: ['B'] });
    const reponses = [b(0), b(24)];
    expect(genres({ reponses, raisons: [dit(reponses[1]!, 'pas-compris')] })).toEqual([
      ['meme-idee', 'pas-compris'],
    ]);
  });
});

describe('deux onglets', () => {
  const plus = (s: number) => new Date(a(24).getTime() + s * 1000);
  const b = (s: number, o: Partial<Reponse> = {}) =>
    rep('q1', 24, {
      choix: ['B'],
      certitude: 'certain',
      le: plus(s),
      ordre: s,
      attemptKey: `q1+${s}`,
      ...o,
    });

  it('a soixante secondes juste c est encore la meme reponse', () => {
    expect(genres({ reponses: [b(0), b(60)] })).toEqual([]);
  });

  it('le delai part de la premiere : trois envois a cinquante secondes font deux reponses', () => {
    expect(genres({ reponses: [b(0), b(50), b(100)] })).toEqual([['sur-et-faux', 'meme-idee']]);
  });

  it('une autre option, ou une reponse juste apres une fausse, n est jamais un doublon', () => {
    expect(genres({ reponses: [b(0), b(30, { choix: ['C'] })] })).toEqual([['sur-et-faux']]);
    const x = b(0);
    const raisons = [dit(x, 'pas-compris')];
    const bonne = b(30, { reussie: true, choix: ['A'] });
    expect(genres({ reponses: [x, bonne], raisons })).toEqual([]);
    // The same text of option, right this time (the question was corrected): another answer still.
    expect(genres({ reponses: [x, b(30, { reussie: true })], raisons })).toEqual([]);
  });

  it('une seule erreur envoyee deux fois ne met pas le point a revoir, et une raison dite deux fois compte une fois', () => {
    const l = lecture([carte(1, {})], [video(1, TOUTE)]);
    expect(genres({ reponses: [b(0), b(1)], lecture: l })).toEqual([]);
    const [x, y] = [b(0), b(1)];
    expect(genres({ reponses: [x, y], raisons: [dit(x, 'oublie'), dit(y, 'oublie')] })).toEqual([]);
  });

  it('un cycle fait de doublons ne fait pas retomber le point', () => {
    const f = (id: string, h: number, s = 0) =>
      rep(id, h, { le: a(h + s / 3600), ordre: s, attemptKey: `${id}@${h}+${s}` });
    const suite = [f('q1', 0), f('q1', 0, 1), juste('q2', 24), juste('q3', 48), f('q4', 72)];
    expect(genres({ reponses: [...suite, f('q5', 96)] })).toEqual([['pas-encore']]);
  });
});

describe('sa lecture ne dit que ce qui a ete note', () => {
  const ratee = rep('q1', 100);
  const peu = (h: number) => carte(h, { blocsAtteints: 2, visibleMs: 8_000 });
  const avec = (l: Lecture, o: Partial<Entrees> = {}) =>
    genres({ reponses: [ratee], lecture: l, ...o });

  const a50 = { franchies: [[CLE_CARTE, a(50)]] } as const;

  it('une carte franchie avant sa premiere trace ne dit rien', () => {
    expect(avec(lecture([peu(99)], [], a50))).toEqual([]);
    expect(avec(lecture([peu(40), peu(99)], [], a50))).toEqual([['passe-sans-lire']]);
    // Opened at the very second it was crossed: noted from its start.
    const pile = carte(
      50,
      { blocsAtteints: 2 },
      { recordedAt: new Date(a(50).getTime() + 60_000) },
    );
    expect(avec(lecture([pile], [], a50))).toEqual([['passe-sans-lire']]);
  });

  it('une carte pas encore franchie ne dit rien : il est en train de la lire', () => {
    expect(avec(lecture([peu(40)], [], { franchies: [] }))).toEqual([]);
    expect(avec(lecture([carte(40, { visibleMs: 1_000 })], [], { franchies: [] }))).toEqual([]);
  });

  it('accord donne au milieu d une carte : ce qu il a lu avant n est pas note, donc rien', () => {
    const etape = cleEtape(M1, 'video');
    const franchies = [
      [etape, a(20)],
      [CLE_CARTE, a(50)],
    ] as const;
    const accord = (h: number) => lecture([peu(40)], [], { franchies, accord: a(h) });
    // The card opened when the video step ended, at 20 h: accepted at 30 h, in the middle of it.
    expect(avec(accord(30))).toEqual([]);
    expect(avec(accord(20))).toEqual([['passe-sans-lire']]);
    expect(avec(accord(10))).toEqual([['passe-sans-lire']]);
    // Unknown dates are never a reason to say it.
    expect(avec(lecture([peu(40)], [], { franchies, accord: null }))).toEqual([]);
    expect(avec(lecture([peu(40)], [], { ...a50, entree: null }))).toEqual([]);
    // What he completed after this card opened nothing for it.
    const plusTard = [...franchies, [cleCarte(M1, 'plus-loin'), a(90)]] as const;
    expect(avec(lecture([peu(40)], [], { franchies: plusTard, accord: a(30) }))).toEqual([]);
  });

  it('accord donne au milieu de la video : rien, meme une fois l etape finie', () => {
    const sautee = video(40, { plages: [[0, 60]], sautsAvant: 3, lectureMs: 60_000 });
    const etape = cleEtape(M1, 'video');
    const franchies = [
      [CLE_VIDEO, a(50)],
      [etape, a(50.001)],
      [cleCarte(M1, 'plus-loin'), a(90)],
    ] as const;
    const accord = (h: number, f: typeof franchies | readonly [] = franchies) =>
      lecture([], [sautee], { franchies: f, accord: a(h) });
    expect(avec(accord(-50))).toEqual([]);
    expect(avec(accord(-50, []))).toEqual([]);
    expect(avec(accord(-100))).toEqual([['passe-sans-lire']]);
  });

  it('survole puis rate la question de la video : la declaration que la porte ecrit n excuse rien', () => {
    // 40 s played, a pause to answer, the answer (wrong) at 100 h, the page left a minute later.
    const tranche = {
      ...video(100, { plages: [[0, 40]], sautsAvant: 6, lectureMs: 40_000, pauses: 1 }),
      recordedAt: a(100 + 60 / 3600),
    };
    const porte = { declarees: [[CLE_VIDEO, a(100)]], franchies: [] } as const;
    const [point] = pointsAReprendre(
      entrees({ reponses: [ratee], lecture: lecture([], [tranche], porte) }),
    );
    expect(point!.signaux[0]).toEqual({
      genre: 'passe-sans-lire',
      reponses: [ratee],
      lectures: [{ type: 'video-survolee', part: 40 / VIDEO.dureeSec, sautsAvant: 6 }],
    });
  });

  it('une tranche restee en pause arrive plus tard : elle compte jusqu a cinq minutes, jamais sans pause', () => {
    const tranche = (pauses: number, apresMin: number) => ({
      ...video(50, { plages: [[0, 100]], sautsAvant: 3, lectureMs: 100_000, pauses }),
      recordedAt: new Date(a(50).getTime() + apresMin * 60_000),
    });
    const etape = { franchies: [[cleEtape(M1, 'video'), a(50)]] } as const;
    const recue = (pauses: number, apresMin: number) =>
      avec(lecture([], [tranche(pauses, apresMin)], etape));
    expect(recue(1, 3)).toEqual([['passe-sans-lire']]);
    expect(recue(0, 3)).toEqual([]);
    expect(recue(0, 1)).toEqual([['passe-sans-lire']]);
    expect(recue(1, 6)).toEqual([['passe-sans-lire']]);
    expect(recue(1, 7)).toEqual([]);
  });

  it('deux videos dans un module : la premiere, finie sous sa propre cle avant d etre rouverte, ne dit rien', () => {
    const m5 = 'analyse-technique-et-gestion' as const;
    const [une, deux] = moduleParcours(m5).videos;
    const n = `${m5}.notion-fictive`;
    const jeu = (franchies: Dates) =>
      genres({
        module: m5,
        reponses: [rep('q1', 100, { notionId: n })],
        cartes: [{ carte: 'carte-fictive', videoId: une!.vimeoId, notions: [n] }],
        lecture: {
          cartes: new Map(),
          videos: new Map([
            [
              cleVideo(m5, une!),
              [video(60, { plages: [[0, 40]], sautsAvant: 6, lectureMs: 40_000 })],
            ],
          ]),
          declarees: new Map(),
          franchies: new Map(franchies),
          entree: a(-100),
          accord: a(-101),
        },
      });
    expect(jeu([[cleVideo(m5, une!), a(50)]])).toEqual([]);
    expect(jeu([[cleVideo(m5, deux!), a(50)]])).toEqual([['passe-sans-lire']]);
    expect(jeu([[cleVideo(m5, une!), a(70)]])).toEqual([['passe-sans-lire']]);
  });

  it('une carte franchie pendant sa premiere trace compte : la trace part quand il quitte la page', () => {
    // Opened at 49:59:00, crossed at 50:00:00, left at 50:00:30: the slice of 90 s reaches the server after.
    const tranche = carte(
      50,
      { blocsAtteints: 2, visibleMs: 90_000 },
      { recordedAt: a(50 + 30 / 3600) },
    );
    expect(avec(lecture([tranche], [], a50))).toEqual([['passe-sans-lire']]);
  });

  it('une video dont l etape etait franchie avant sa premiere trace ne dit rien', () => {
    const sautee = (h: number) => video(h, { plages: [[0, 60]], sautsAvant: 3, lectureMs: 60_000 });
    const etape = { franchies: [[cleEtape(M1, 'video'), a(50)]] } as const;
    expect(avec(lecture([], [sautee(99)], etape))).toEqual([]);
    expect(avec(lecture([], [sautee(49)], etape))).toEqual([['passe-sans-lire']]);
    const pendant = { ...sautee(50), recordedAt: a(50 + 30 / 3600) };
    expect(avec(lecture([], [pendant], etape))).toEqual([['passe-sans-lire']]);
  });

  it('une video ouverte seulement apres l erreur ne dit rien', () => {
    const sautee = video(101, { plages: [[0, 60]], sautsAvant: 3 });
    expect(avec(lecture([], [sautee]))).toEqual([]);
  });

  it('une carte descendue en trois secondes n est pas lue, et le fait dit son temps', () => {
    const deux = { reponses: [rep('q0', 90), ratee] };
    const vite = carte(1, { visibleMs: 3_000 });
    const [point] = pointsAReprendre(
      entrees({ ...deux, lecture: lecture([vite], [video(1, TOUTE)]) }),
    );
    expect(point!.signaux).toEqual([
      {
        genre: 'passe-sans-lire',
        reponses: [ratee],
        lectures: [
          {
            type: 'carte-vite',
            carte: 'carte-fictive',
            atteints: 10,
            total: 10,
            visibleMs: 3_000,
          },
        ],
      },
    ]);
  });

  it('le temps d une carte se compte sur toutes ses visites, vingt secondes pour dix blocs suffisent', () => {
    const deux = [rep('q0', 90), ratee];
    const t = (h: number, visibleMs: number) => carte(h, { visibleMs });
    const avecCartes = (c: readonly TraceDeCarte[]) =>
      genres({ reponses: deux, lecture: lecture(c, [video(1, TOUTE)]) });
    expect(avecCartes([t(1, 12_000), t(2, 8_000)])).toEqual([['vu-pas-compris']]);
    expect(avecCartes([t(1, 12_000), t(2, 7_999)])).toEqual([['passe-sans-lire']]);
    // Read since the error: no longer quick, and it was not read before it.
    expect(avecCartes([t(1, 3_000), t(101, 60_000)])).toEqual([['pas-encore']]);
  });

  it('une carte descendue presque au bout en une seconde est dite vite, sur les parties atteintes', () => {
    const vite = (blocsAtteints: number, visibleMs: number) =>
      pointsAReprendre(
        entrees({
          reponses: [ratee],
          lecture: lecture([carte(1, { blocsAtteints, visibleMs })], []),
        }),
      )[0]!.signaux[0]!;
    expect(vite(9, 1_000).lectures).toEqual([
      { type: 'carte-vite', carte: 'carte-fictive', atteints: 9, total: 10, visibleMs: 1_000 },
    ]);
    // Two seconds for each part reached, not for the whole card.
    expect(vite(9, 17_999).genre).toBe('passe-sans-lire');
    expect(vite(9, 18_000).genre).toBe('une-fois');
  });

  it('une carte dont la video n est pas du module n est jamais toute vue', () => {
    const inconnue = [{ ...CARTE, videoId: 'video-inconnue' }];
    expect(
      genres({
        reponses: [rep('q0', 90), ratee],
        cartes: inconnue,
        lecture: lecture([carte(1, {})], [video(1, TOUTE)]),
      }),
    ).toEqual([['pas-encore']]);
  });

  it('le passage d une reponse sue ne fait pas revenir le point', () => {
    const ancres = new Map([['su', { videoId: VIDEO.vimeoId, debutMs: 600_500 }]]);
    const trois = [1, 2, 3].map((h) => video(h, { plages: [[590, 640]] }));
    const l = lecture([], trois);
    expect(avec(l, { reponses: [juste('su', 50), ratee], ancres })).toEqual([]);
  });

  it('les remontees d une carte se disent une fois, sur la notion ratee en dernier', () => {
    const [n1, n2, n3] = ['une', 'deux', 'trois'].map((x) => `${M1}.${x}`) as [
      string,
      string,
      string,
    ];
    const toutes = { notions: [n1, n2, n3] };
    const cartes = [{ ...CARTE, notions: [n1, n2, n3] }];
    const l = lecture([carte(1, { remontees: 2 }, toutes), carte(5, { remontees: 1 }, toutes)], []);
    const f = (id: string, h: number, n: string) => rep(id, h, { notionId: n });
    const ou = (reponses: readonly Reponse[]) =>
      pointsAReprendre(entrees({ reponses, cartes, lecture: l }))
        .map((p) => [p.notionId, p.signaux.map((s) => s.genre)])
        .filter(([, g]) => !g!.includes('une-fois'));
    const trois = [f('a', 100, n1), f('b', 120, n2), f('c', 110, n3)];
    expect(ou(trois)).toEqual([[n2, ['remonte']]]);
    // Held since: the next one missed last says them.
    expect(ou([...trois, juste('b2', 130, { notionId: n2 })])).toEqual([[n3, ['remonte']]]);
  });
});

describe('l ordre : le plus utile d abord', () => {
  it('les points par leur meilleur signe, puis par leur preuve la plus recente', () => {
    const n = (x: string) => `${M1}.${x}`;
    const pc = (nom: string, h: number) => rep(`q-${nom}`, h, { notionId: n(nom) });
    const [vieux, neuf, sur1, sur2] = [
      pc('vieux', 5),
      pc('neuf', 50),
      rep('s1', 1, { notionId: n('sur'), certitude: 'certain' }),
      rep('s2', 2, { notionId: n('sur'), certitude: 'certain' }),
    ];
    const points = pointsAReprendre(
      entrees({
        reponses: [vieux, neuf, sur1, sur2],
        raisons: [dit(vieux, 'pas-compris'), dit(neuf, 'pas-compris')],
      }),
    );
    expect(points.map((p) => p.notionId)).toEqual([n('sur'), n('neuf'), n('vieux')]);
    // A weaker sign, more recent, comes after.
    const devine = (id: string, h: number) =>
      juste(id, h, { notionId: n('devine'), certitude: 'devine' });
    const deux = pointsAReprendre(
      entrees({
        reponses: [vieux, devine('d1', 60), devine('d2', 61)],
        raisons: [dit(vieux, 'pas-compris')],
      }),
    );
    expect(deux.map((p) => p.notionId)).toEqual([n('vieux'), n('devine')]);
  });

  it('les preuves d un signe : la plus recente d abord, dans n importe quel ordre de lecture', () => {
    const deux = [rep('q1', 0, { certitude: 'certain' }), rep('q2', 24, { certitude: 'certain' })];
    const ordre = (t: Reponse[]) =>
      pointsAReprendre(entrees({ reponses: t }))[0]!.signaux[0]!.reponses.map((r) => r.itemId);
    expect(ordre(deux)).toEqual(['q2', 'q1']);
    expect(ordre([...deux].reverse())).toEqual(['q2', 'q1']);
  });
});
