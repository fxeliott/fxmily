import { describe, expect, it } from 'vitest';

import type { ItemBanque, ItemCas } from './banques';
import { etatNotion } from './etats';
import { MODULES } from './parcours';
import {
  notionsSansAcquisition,
  PREFIXE_REVISION,
  PROTEGE_TON_COMPTE,
  revisionsDues,
  type LigneRevision,
} from './revisions';

const H = 3_600_000;
// A fixed past clock: every line of these tests is dated from it, never from the real clock.
const MAINTENANT = new Date('2026-01-20T12:00:00Z');
const il = (h: number) => new Date(MAINTENANT.getTime() - h * H);

/** A fictive servable item: three options by default (never yes/no), anchored in a fictive video. */
function item(
  id: string,
  notion: string,
  o: { readonly options?: number; readonly horsVideo?: boolean } = {},
): ItemBanque {
  return {
    id,
    notionId: `independance-education.${notion}`,
    enonce: `Enonce fictif ${id}`,
    options: Array.from({ length: o.options ?? 3 }, (_, i) => `Option fictive ${i}`),
    reponse: 0,
    explication: null,
    ancre: o.horsVideo ? null : { videoId: '123456789', debutMs: 60_000 },
  };
}

let rang = 0;
function ligne(
  q: ItemBanque,
  reussie: boolean,
  h: number,
  seriesId = 'serie-fictive',
): LigneRevision {
  return {
    itemId: q.id,
    notionId: q.notionId,
    seriesId,
    reussie,
    binaire: q.options.length === 2,
    contexteNeuf: q.ancre === null,
    le: il(h),
    ordre: rang++,
    choix: [`Option fictive ${reussie ? 0 : 1}`],
  };
}

/** A fictive case of the reserve: a question with its level and the code of the trap of each wrong option. */
const cas = (
  id: string,
  notion: string,
  difficulte: 1 | 2 | 3 = 1,
  o: { readonly options?: number; readonly codes?: readonly string[] } = {},
): ItemCas => ({
  ...item(id, notion, { options: o.options ?? 3 }),
  difficulte,
  pieges: Array.from({ length: o.options ?? 3 }, (_, i) =>
    i === 0 ? null : (o.codes?.[i - 1] ?? `code-${id}-${i}`),
  ),
});

const dues = (lignes: readonly LigneRevision[], questions: readonly ItemBanque[], refus = false) =>
  revisionsDues({ lignes, questions, maintenant: MAINTENANT, refus });

const A = item('a', 'n1');
const B = item('b', 'n1');
const S = item('s', 'seule');

describe('revisionsDues : les revisions propres a chacun, regle fixe, sans IA', () => {
  it('refus pose : liste vide (temoin : sans refus, la notion revient)', () => {
    const l = [ligne(A, false, 49)];
    expect(dues(l, [A, B], true)).toEqual([]);
    expect(dues(l, [A, B])).toHaveLength(1);
  });

  it('aucune tentative : liste vide', () => {
    expect(dues([], [A, B])).toEqual([]);
  });

  it('echec il y a 47 h : vide ; il y a 49 h : la notion revient, faible', () => {
    expect(dues([ligne(A, false, 47)], [A, B])).toEqual([]);
    const r = dues([ligne(A, false, 49)], [A, B]);
    expect(r.map((d) => [d.notionId, d.itemId, d.genre])).toEqual([[A.notionId, 'b', 'faible']]);
  });

  it('borne : un echec il y a 48 h pile revient (le premier ecart des rappels, deux jours)', () => {
    expect(dues([ligne(A, false, 48)], [A, B])).toHaveLength(1);
  });

  it('meme question : a 71 h non reposee ; a 73 h possible, et dite la meme', () => {
    expect(dues([ligne(S, false, 71)], [S])).toEqual([]);
    const r = dues([ligne(S, false, 73)], [S]);
    expect(r.map((d) => [d.itemId, d.memeQuestion])).toEqual([['s', true]]);
  });

  it('borne : une question posee il y a 72 h pile peut revenir', () => {
    expect(dues([ligne(S, false, 72)], [S])).toHaveLength(1);
  });

  it('une notion de plusieurs questions ne dit jamais que c est la meme', () => {
    expect(dues([ligne(A, false, 100)], [A, B])[0]!.memeQuestion).toBe(false);
  });

  const faibles = ['n1', 'n2', 'n3'].map((n) => item(`q-${n}`, n));
  const echecs = () => faibles.map((q) => ligne(q, false, 100));
  const R = item('r', 'n9');

  it('deux revisions dans les 24 h glissantes : vide ; une : une seule question ; aucune : deux au plus', () => {
    const deux = [
      ligne(R, true, 5, `${PREFIXE_REVISION}fictive-un`),
      ligne(R, true, 10, `${PREFIXE_REVISION}fictive-deux`),
    ];
    expect(dues([...echecs(), ...deux], faibles)).toEqual([]);
    expect(dues([...echecs(), deux[0]!], faibles)).toHaveLength(1);
    expect(dues(echecs(), faibles)).toHaveLength(2);
  });

  it('une revision d il y a 25 h ne compte plus ; une serie sans le prefixe n est pas une revision', () => {
    const vieilles = [
      ligne(R, true, 25, `${PREFIXE_REVISION}fictive-vieille`),
      ligne(R, true, 26, `${PREFIXE_REVISION}fictive-vieille-2`),
    ];
    expect(dues([...echecs(), ...vieilles], faibles)).toHaveLength(2);
    const tests = [ligne(R, true, 5, 'serie-du-test'), ligne(R, true, 6, 'autre-serie-du-test')];
    expect(dues([...echecs(), ...tests], faibles)).toHaveLength(2);
  });

  it('une seule question par notion, meme quand plusieurs sont ratees', () => {
    const C = item('c', 'n1');
    const r = dues([ligne(A, false, 200), ligne(B, false, 150), ligne(C, false, 100)], [A, B, C]);
    expect(r.map((d) => d.itemId)).toEqual(['a']);
  });

  it('choix : jamais posee, puis la plus anciennement ratee, puis la plus ancienne', () => {
    const C = item('c', 'n1');
    const D = item('d', 'n1');
    expect(dues([ligne(A, false, 100), ligne(B, true, 200)], [A, B, D])[0]!.itemId).toBe('d');
    expect(dues([ligne(A, false, 100), ligne(B, true, 200)], [A, B])[0]!.itemId).toBe('a');
    expect(dues([ligne(A, false, 100), ligne(C, false, 150)], [A, C])[0]!.itemId).toBe('c');
  });

  it('une question binaire n est jamais servie, et un echec sur elle seule ne rend pas la notion faible', () => {
    const OUI = item('oui-non', 'n1', { options: 2 });
    expect(dues([ligne(A, false, 100)], [OUI, A]).map((d) => d.itemId)).toEqual(['a']);
    expect(dues([ligne(OUI, false, 100)], [OUI, A])).toEqual([]);
  });

  it('delai : un echec il y a 72 h puis une reponse binaire il y a 24 h, rien ne revient (sa derniere tentative)', () => {
    const OUI = item('oui-non', 'n1', { options: 2 });
    expect(dues([ligne(A, false, 72), ligne(OUI, true, 24)], [OUI, A, B])).toEqual([]);
    expect(dues([ligne(A, false, 72)], [OUI, A, B])).toHaveLength(1);
  });

  it('une notion epuisee sort, meme si « acquise » reste hors d atteinte (temoin : une question de plus)', () => {
    const l = [ligne(A, false, 300), ligne(A, true, 200), ligne(B, true, 100)];
    expect(etatNotion(l)).toBe('en-cours');
    expect(dues(l, [A, B])).toEqual([]);
    expect(dues(l, [A, B, item('c', 'n1')]).map((d) => d.itemId)).toEqual(['c']);
  });

  const H1 = item('h', 'n2', { horsVideo: true });
  const N2 = [item('x', 'n2'), item('y', 'n2'), H1];
  const N2_BANQUE = [...N2, item('z', 'n2')];

  it('acquise sans rappel du : sort ; rappel du : revient, motif sa derniere reponse juste', () => {
    const recente = N2.map((q, i) => ligne(q, true, 32 - i));
    expect(etatNotion(recente)).toBe('acquise');
    expect(dues(recente, N2_BANQUE)).toEqual([]);
    const ancienne = N2.map((q, i) => ligne(q, true, 100 - i));
    const r = dues(ancienne, N2_BANQUE);
    expect(r.map((d) => [d.notionId, d.genre])).toEqual([[H1.notionId, 'rappel']]);
    expect(r[0]!.motif).toMatchObject({ itemId: 'h', reussie: true, le: il(98) });
  });

  it('ordre : les faibles avant les rappels, puis la plus ancienne d abord', () => {
    const ancienne = N2.map((q, i) => ligne(q, true, 100 - i));
    const r = dues([...ancienne, ligne(A, false, 60)], [...N2_BANQUE, A, B]);
    expect(r.map((d) => d.genre)).toEqual(['faible', 'rappel']);
    const P = item('p', 'n3');
    const r2 = dues([ligne(A, false, 60), ligne(P, false, 90)], [A, B, P, item('q', 'n3')]);
    expect(r2.map((d) => d.notionId)).toEqual([P.notionId, A.notionId]);
  });

  it('une question absente des questions servables (video archivee, banque retiree) n est jamais servie', () => {
    expect(dues([ligne(A, false, 100)], [])).toEqual([]);
    expect(dues([ligne(A, false, 100)], [B]).map((d) => d.itemId)).toEqual(['b']);
  });

  it('une question hors video d abord quand la notion n en a aucune juste', () => {
    const HV = item('hv', 'n1', { horsVideo: true });
    expect(dues([ligne(A, false, 100)], [A, B, HV])[0]!.itemId).toBe('hv');
    const HV2 = item('hv2', 'n1', { horsVideo: true });
    const l = [ligne(A, false, 100), ligne(HV2, true, 100)];
    expect(dues(l, [A, B, HV, HV2])[0]!.itemId).toBe('b');
  });

  it('une ligne datee apres l heure du serveur n est jamais lue : aucune date a venir n est citee', () => {
    expect(dues([ligne(A, false, -5)], [A, B])).toEqual([]);
    const r = dues([ligne(A, false, 100), ligne(B, false, -5)], [A, B]);
    expect(r.map((d) => d.motif?.itemId)).toEqual(['a']);
  });

  it('le motif d une notion faible est sa derniere reponse ratee, avec son choix d alors', () => {
    const r = dues([ligne(A, false, 200), ligne(B, false, 100)], [A, B, item('c', 'n1')]);
    expect(r[0]!.motif).toMatchObject({ itemId: 'b', reussie: false, choix: ['Option fictive 1'] });
  });
});

describe('la reserve de cas : une situation neuve a chaque retour d une notion', () => {
  const avec = (
    lignes: readonly LigneRevision[],
    questions: readonly ItemBanque[],
    reserve: readonly ItemCas[],
    refus = false,
  ) => revisionsDues({ lignes, questions, reserve, maintenant: MAINTENANT, refus });
  const C1 = cas('cas-1', 'n1');
  const C2 = cas('cas-2', 'n1', 2);

  it('une notion due pose un cas jamais vu, avant toute question des deux banques', () => {
    const r = avec([ligne(A, false, 49)], [A, B], [C1]);
    expect(r).toMatchObject([
      { notionId: A.notionId, itemId: 'cas-1', genre: 'faible', memeQuestion: false },
    ]);
    // Witness: without the reserve, the question of today.
    expect(dues([ligne(A, false, 49)], [A, B])[0]!.itemId).toBe('b');
  });

  it('reserve vide, absente ou d une autre notion : la question d aujourd hui', () => {
    const l = [ligne(A, false, 49)];
    for (const reserve of [[], [cas('cas-x', 'n2')]])
      expect(avec(l, [A, B], reserve).map((d) => d.itemId)).toEqual(['b']);
  });

  it('une question qui ne peut pas se poser laisse sa place, sans faire sortir une question du test', () => {
    const posees = (
      lignes: readonly LigneRevision[],
      reserve: readonly ItemCas[],
      sans: string[],
    ) =>
      revisionsDues({
        lignes,
        questions: [A, B],
        reserve,
        posable: (q) => !sans.includes(q.id),
        maintenant: MAINTENANT,
        refus: false,
      }).map((d) => d.itemId);
    const duCours = [ligne(A, false, 400)];
    expect(posees(duCours, [C1, C2], ['cas-1'])).toEqual(['cas-2']);
    expect(posees(duCours, [C1], ['cas-1'])).toEqual(['b']);
    expect(posees(duCours, [], ['b'])).toEqual(['a']);
    // Only the reviews ever asked this point: its one case missing, the test keeps its questions.
    const desRevisions = [ligne(C1, false, 400, `${PREFIXE_REVISION}1`)];
    expect(posees(desRevisions, [C1], [])).toEqual(['cas-1']);
    expect(posees(desRevisions, [C1], ['cas-1'])).toEqual([]);
  });

  it('tout vu : la question d aujourd hui revient, aucun cas deux fois', () => {
    const l = [
      ligne(A, false, 400),
      ligne(C1, false, 300, `${PREFIXE_REVISION}1`),
      ligne(C2, false, 200, `${PREFIXE_REVISION}2`),
    ];
    expect(avec(l, [A, B], [C1, C2]).map((d) => d.itemId)).toEqual(['b']);
  });

  it('un cas repondu sous une autre notion, ou date apres l heure du serveur, n est plus neuf', () => {
    const ailleurs = { ...ligne(C1, true, 100), notionId: 'independance-education.n9' };
    expect(avec([ligne(A, false, 49), ailleurs], [A, B], [C1])[0]!.itemId).toBe('b');
    const avance = ligne(C1, true, -5);
    expect(avec([ligne(A, false, 49), avance], [A, B], [C1])[0]!.itemId).toBe('b');
  });

  it('le membre a refuse les revisions : rien, meme avec une reserve pleine', () => {
    expect(avec([ligne(A, false, 49)], [A, B], [C1], true)).toEqual([]);
  });

  it('une notion retiree des deux banques ne pose plus rien, sa reserve non plus', () => {
    expect(avec([ligne(A, false, 100)], [], [C1])).toEqual([]);
  });

  it('un cas ne rend aucune notion due : il attend le jour de la notion, jamais avant', () => {
    expect(avec([ligne(A, true, 71)], [A, B], [C1])).toEqual([]);
    expect(avec([ligne(A, true, 73)], [A, B], [C1])).toMatchObject([
      { itemId: 'cas-1', genre: 'rappel', dejaPosee: false },
    ]);
    expect(avec([ligne(A, false, 47)], [A, B], [C1])).toEqual([]);
    expect(avec([], [A, B], [C1])).toEqual([]);
  });

  it('deux onglets : la meme entree nomme le meme cas, et un cas repondu quitte la liste', () => {
    const l = [ligne(A, false, 49)];
    const premier = avec(l, [A, B], [C1, C2]);
    expect(avec(l, [A, B], [C1, C2])).toEqual(premier);
    // Answered in the other tab: the point waits again, the case of the first tab is no longer due.
    const apres = [...l, ligne(C1, true, 0, `${PREFIXE_REVISION}1`)];
    expect(avec(apres, [A, B], [C1, C2])).toEqual([]);
  });

  it('un cas rate ramene sa notion, et le suivant vise le piege qu il vient de choisir', () => {
    const vise = cas('cas-vise', 'n1', 1, { codes: ['autre-idee', 'idee-fausse'] });
    const voisin = cas('cas-voisin', 'n1', 1, { codes: ['autre-idee', 'encore-une'] });
    const rate = {
      ...ligne(C1, false, 49, `${PREFIXE_REVISION}1`),
      piege: 'idee-fausse',
    };
    const l = [ligne(A, true, 300), rate];
    expect(avec(l, [A, B], [C1, voisin, vise])[0]!.itemId).toBe('cas-vise');
  });

  it('le plafond de deux par jour et le delai de deux jours valent pour les cas', () => {
    const N = ['n1', 'n2', 'n3'].map((n) => item(`q-${n}`, n));
    const reserve = ['n1', 'n2', 'n3'].map((n) => cas(`cas-${n}`, n));
    const l = N.map((q) => ligne(q, false, 100));
    expect(avec(l, N, reserve).map((d) => d.itemId)).toEqual(['cas-n1', 'cas-n2']);
    const faits = [1, 2].map((k) => ligne(S, true, k, `${PREFIXE_REVISION}${k}`));
    expect(avec([...l, ...faits], N, reserve)).toEqual([]);
  });
});

describe('le calendrier d un point : un seul, et un point su ne quitte jamais les revisions', () => {
  const J = 24;
  const HV = item('hv', 'n5', { horsVideo: true });
  const N5 = [item('p', 'n5'), item('q', 'n5'), HV];
  const RESTE = item('z', 'n5');
  const acquise = (jours: number) => N5.map((q) => ligne(q, true, jours * J));
  const genres = (
    lignes: readonly LigneRevision[],
    controles?: readonly { notions: readonly string[]; depuis: Date }[],
  ) =>
    revisionsDues({
      lignes,
      questions: [...N5, RESTE],
      maintenant: MAINTENANT,
      refus: false,
      ...(controles ? { controles } : {}),
    }).map((d) => d.genre);
  const rappels = (...jours: number[]) =>
    jours.map((j) => ligne(RESTE, true, j * J, `${PREFIXE_REVISION}${j}`));

  it('une notion acquise, rappelee aux jours 2, 7 et 21, revient encore au quatre-vingt-seizieme jour', () => {
    expect(genres([...acquise(95), ...rappels(93, 88, 74)])).toEqual([]);
    expect(genres([...acquise(96), ...rappels(94, 89, 75)])).toEqual(['rappel']);
  });

  it('un controle reussi apres l acquisition ne recommence pas le calendrier du point', () => {
    const lignes = [...acquise(30), ...rappels(28, 23, 9)];
    // The end-of-module test of 4 days ago: a second calendar would bring the point back 2 days after it.
    const controles = [{ notions: [HV.notionId], depuis: il(4 * J) }];
    expect(genres(lignes, controles)).toEqual([]);
    // Witness: the same test, on a point no longer acquired and with nothing since, does bring it back.
    expect(genres([ligne(RESTE, true, 4 * J)], controles)).toEqual(['rappel']);
  });

  it('un test refait ne recommence pas le calendrier d un point su, meme jamais acquis', () => {
    const Q = item('seule', 'n5');
    const lignes = [ligne(Q, true, 33 * J), ...rappels(31, 26, 12), ligne(Q, true, 3 * J)];
    // The test redone on day 30 is one more review: it moves the date on, to day 134, and never starts the calendar
    // again (nothing 3 days after it, whatever the test of that day says).
    const controles = [{ notions: [Q.notionId], depuis: il(3 * J) }];
    expect(genres(lignes, controles)).toEqual([]);
    // Witness: the same answers and the same test, on day 134: the point is due.
    const plusTard = [ligne(Q, true, 134 * J), ...rappels(132, 127, 113), ligne(Q, true, 104 * J)];
    expect(genres(plusTard, [{ notions: [Q.notionId], depuis: il(104 * J) }])).toEqual(['rappel']);
  });

  it('un point acquis puis devine puis juste garde son premier calendrier', () => {
    const devine = (j: number): LigneRevision => ({
      ...ligne(RESTE, true, j * J, `${PREFIXE_REVISION}d`),
      certitude: 'devine',
    });
    // Right on day 0, guessed on day 4, right and sure on day 7: one calendar replays the three answers, acquired or
    // not, and brings the point back on day 11, never 2 days after that right answer.
    expect(genres([...acquise(10), devine(6), ...rappels(3)])).toEqual([]);
    expect(genres([ligne(RESTE, true, 10 * J), devine(6), ...rappels(3)])).toEqual([]);
    // Witness: on day 11, it is due.
    expect(genres([...acquise(11), devine(7), ...rappels(4)])).toEqual(['rappel']);
  });

  it('un objectif acquis au controle puis devine puis juste garde son premier calendrier', () => {
    const devine: LigneRevision = {
      ...ligne(RESTE, true, 6 * J, `${PREFIXE_REVISION}d`),
      certitude: 'devine',
    };
    const lignes = [ligne(RESTE, true, 10 * J), devine, ...rappels(3)];
    expect(genres(lignes, [{ notions: [HV.notionId], depuis: il(10 * J) }])).toEqual([]);
  });
});

describe('un point repondu ne quitte jamais les revisions', () => {
  const J = 24;
  const C = cas('cas-s', 'seule');
  const vu = (reserve: readonly ItemCas[], lignes: readonly LigneRevision[]) =>
    revisionsDues({ lignes, questions: [S], reserve, maintenant: MAINTENANT, refus: false });
  /** Right at the test, the case missed at a review, then right on the question: its history, the last one `j` days ago. */
  const histoire = (j: number) => [
    ligne(S, true, (j + 4) * J),
    ligne(C, false, (j + 2) * J, `${PREFIXE_REVISION}1`),
    ligne(S, true, j * J, `${PREFIXE_REVISION}2`),
  ];

  it('ratee en revision puis juste, objectif pas encore : la notion revient encore', () => {
    expect(vu([C], histoire(200))).toMatchObject([
      {
        itemId: 's',
        genre: 'rappel',
        memeQuestion: true,
        dejaPosee: true,
        motif: { le: il(200 * J) },
      },
    ]);
    // Two days after that right answer at the earliest, and 72 hours for the same question.
    expect(vu([C], histoire(1.9))).toEqual([]);
    expect(vu([C], histoire(2.9))).toEqual([]);
    expect(vu([C], histoire(3))).toHaveLength(1);
  });

  it('avec cinq cas en reserve, elle revient aussi, par un cas jamais vu', () => {
    const cinq = [C, ...[2, 3, 4, 5].map((k) => cas(`cas-${k}`, 'seule'))];
    expect(vu(cinq, histoire(2.9))).toEqual([]);
    expect(vu(cinq, histoire(3))).toMatchObject([
      { itemId: 'cas-2', genre: 'rappel', memeQuestion: false, dejaPosee: false },
    ]);
  });

  it('juste une fois, jamais acquise, sans controle : elle revient trois jours apres, puis s espace', () => {
    expect(vu([], [ligne(S, true, 3 * J)])).toMatchObject([{ itemId: 's', genre: 'rappel' }]);
    const apres = (j: number) => [
      ligne(S, true, (j + 3) * J),
      ligne(S, true, j * J, `${PREFIXE_REVISION}1`),
    ];
    expect(vu([], apres(13.9))).toEqual([]);
    expect(vu([], apres(14))).toHaveLength(1);
  });

  it('une question jamais posee n empeche pas un point juste de revenir', () => {
    expect(dues([ligne(A, true, 73)], [A, B])).toMatchObject([
      { itemId: 'b', genre: 'rappel', motif: { itemId: 'a' } },
    ]);
  });

  it('un point ne revient jamais deux fois en moins de 24 heures, meme pour une verification', () => {
    const certaine = (h: number): LigneRevision => ({
      ...ligne(A, false, h),
      certitude: 'certain',
    });
    const juste = (h: number) => [ligne(A, true, 100), ligne(B, true, h)];
    expect(dues([certaine(175), ...juste(10)], [A, B])).toEqual([]);
    expect(dues([certaine(189), ...juste(24)], [A, B])).toMatchObject([{ genre: 'verification' }]);
  });
});

describe('la deuxieme place du jour : les points rates ne bloquent pas les rappels', () => {
  const RATES = ['n1', 'n2', 'n3'].map((n) => item(`q-${n}`, n));
  const SU = item('su', 'n8');
  const AUTRE = item('autre', 'n9');
  const BANQUE = [...RATES, SU, AUTRE];
  const rates = () => RATES.map((q) => ligne(q, false, 100));
  const genres = (lignes: readonly LigneRevision[]) => dues(lignes, BANQUE).map((d) => d.genre);

  it('un point rate d abord, puis un rappel s il en attend un, meme derriere deux points rates', () => {
    expect(genres([...rates(), ligne(SU, true, 80)])).toEqual(['faible', 'rappel']);
    // Witness: no recall waits, two missed points.
    expect(genres(rates())).toEqual(['faible', 'faible']);
  });

  it('un point rate repondu aujourd hui : la place qui reste va au rappel', () => {
    const fait = ligne(RATES[0]!, false, 5, `${PREFIXE_REVISION}1`);
    expect(genres([...rates(), ligne(SU, true, 80), fait])).toEqual(['rappel']);
  });

  it('un rappel repondu aujourd hui : la place qui reste va au point rate', () => {
    const fait = [ligne(AUTRE, true, 100), ligne(AUTRE, true, 5, `${PREFIXE_REVISION}1`)];
    expect(genres([...rates(), ligne(SU, true, 80), ...fait])).toEqual(['faible']);
  });

  it('un point rate repondu hier : sa premiere question du jour est un rappel', () => {
    const fait = ligne(RATES[0]!, false, 30, `${PREFIXE_REVISION}1`);
    expect(genres([...rates(), ligne(SU, true, 80), fait])).toEqual(['rappel', 'faible']);
    // Witness: no recall waits, the missed points keep both places.
    expect(genres([...rates(), fait])).toEqual(['faible', 'faible']);
  });
});

describe('le tour des quatre genres : le genre pose il y a le plus longtemps passe d abord', () => {
  const J = 24;
  // Two points of each kind: the first one is answered in the history below, the second one still waits.
  const RATES = ['r1', 'r2', 'r3'].map((n) => item(`q-${n}`, n));
  const SUS = ['s1', 's2', 's3'].map((n) => item(`q-${n}`, n));
  const VERIFIES = ['v1', 'v2'].map((n) => item(`q-${n}`, n));
  const LUS = ['l1', 'l2', 'l3'].map((n) => cas(`cas-${n}`, n));
  const sure = (l: LigneRevision): LigneRevision => ({ ...l, certitude: 'certain' });
  const depart = () => [
    ...RATES.map((q) => ligne(q, false, 30 * J)),
    ...SUS.map((q) => ligne(q, true, 30 * J)),
    ...VERIFIES.flatMap((q) => [sure(ligne(q, false, 30 * J)), sure(ligne(q, true, 29 * J))]),
  ];
  type Genre = 'faible' | 'verification' | 'rappel' | 'lecture';
  const PREMIER: Readonly<Record<Genre, ItemBanque>> = {
    faible: RATES[0]!,
    verification: VERIFIES[0]!,
    rappel: SUS[0]!,
    lecture: LUS[0]!,
  };
  /** His last reviews, the oldest first, the last one 30 hours ago ; what is asked now. */
  const apres = (...faits: readonly Genre[]) => {
    const lignes = [
      ...depart(),
      ...faits.map((g, i) =>
        ligne(
          PREMIER[g],
          g !== 'faible',
          30 + (faits.length - 1 - i) * J,
          `${PREFIXE_REVISION}${i}`,
        ),
      ),
    ];
    return revisionsDues({
      lignes,
      questions: [...RATES, ...SUS, ...VERIFIES],
      reserve: LUS,
      lues: new Map(LUS.map((c) => [c.notionId, il(20 * J)])),
      maintenant: MAINTENANT,
      refus: false,
    }).map((d) => d.genre);
  };

  it('aucune revision faite : le point rate, puis la verification d une erreur sure', () => {
    expect(apres()).toEqual(['faible', 'verification']);
  });

  it('jamais deux fois le meme genre de suite quand un autre attend', () => {
    expect(apres('faible')).toEqual(['verification', 'rappel']);
    expect(apres('verification')).toEqual(['faible', 'rappel']);
    expect(apres('rappel')).toEqual(['faible', 'verification']);
    expect(apres('lecture')).toEqual(['faible', 'verification']);
  });

  it('trois genres servis : le quatrieme passe, puis celui qui attend depuis le plus longtemps', () => {
    expect(apres('faible', 'rappel', 'lecture')).toEqual(['verification', 'faible']);
    expect(apres('faible', 'verification', 'rappel')).toEqual(['lecture', 'faible']);
    expect(apres('verification', 'faible', 'lecture')).toEqual(['rappel', 'verification']);
    expect(apres('lecture', 'rappel', 'verification')).toEqual(['faible', 'lecture']);
  });
});

describe('a genre egal : ce qui protege le compte, puis chaque module a son tour, le plus haut d abord', () => {
  const J = 24;
  const RISQUE = 'analyse-technique-et-gestion.ton-risque-avant-d-entrer';
  const point = (notionId: string): ItemCas => ({ ...cas(`cas-${notionId}`, 'x'), notionId });
  const revue = (notionId: string, reussie: boolean, jours: number): LigneRevision =>
    ligne(point(notionId), reussie, jours * J, `${PREFIXE_REVISION}${notionId}-${jours}`);
  /** The points read, each with the days since its card ; what is asked now, in order. */
  const poses = (
    lus: Readonly<Record<string, number>>,
    lignes: readonly LigneRevision[] = [],
    questions: readonly ItemBanque[] = [],
  ) =>
    revisionsDues({
      lignes,
      questions,
      reserve: Object.keys(lus).map(point),
      lues: new Map(Object.entries(lus).map(([n, jours]) => [n, il(jours * J)])),
      maintenant: MAINTENANT,
      refus: false,
    }).map((d) => d.notionId);
  const M1 = 'independance-education.m1';
  const M1B = 'independance-education.m1-b';
  const M4 = 'comprehension-de-marche.m4';
  const M5 = 'analyse-technique-et-gestion.m5';

  it('la liste est courte, sans doublon, et chaque point est dans un module qui existe', () => {
    expect(PROTEGE_TON_COMPTE.size).toBeGreaterThan(0);
    expect(PROTEGE_TON_COMPTE.size).toBeLessThanOrEqual(12);
    for (const n of PROTEGE_TON_COMPTE) expect(MODULES).toContain(n.slice(0, n.indexOf('.')));
    expect(PROTEGE_TON_COMPTE.has(RISQUE)).toBe(true);
  });

  it('le risque par trade, lu il y a huit jours, passe devant des points lus il y a des mois', () => {
    expect(poses({ [M1]: 200, [M4]: 100, [M5]: 60, [RISQUE]: 8 })[0]).toBe(RISQUE);
    // Witness: read six days ago, nothing of it is due yet.
    expect(poses({ [M1]: 200, [RISQUE]: 6 })).toEqual([M1]);
  });

  it('rate en revision, il repasse devant ; su et deja revu, il attend son tour comme les autres', () => {
    const lus = { [M1]: 200, [M5]: 200, [RISQUE]: 200 };
    const autres = [revue(M1, false, 20), revue(M5, false, 30)];
    expect(poses(lus, [...autres, revue(RISQUE, false, 10)])[0]).toBe(RISQUE);
    const sus = [revue(M1, true, 100), revue(M5, true, 110)];
    // Known points: the longest wait alone, never the turn of the modules.
    expect(poses(lus, [...sus, revue(RISQUE, true, 95)])).toEqual([M5, M1]);
  });

  it('parmi ses points rates, la liste ne passe jamais deux fois de suite devant les autres', () => {
    const LIMITE = 'prop-firms.limite-du-jour';
    const autres = [1, 2, 3].map((k) => `${M4}-${k}`);
    const lus = Object.fromEntries([M1, M5, RISQUE, LIMITE, ...autres].map((n) => [n, 200]));
    const rate = (n: string, jours: number) => ligne(point(n), false, jours * J, 'test');
    const test = [rate(RISQUE, 160), rate(M1, 150), rate(M5, 140), rate(LIMITE, 130)];
    // His last weak review was a point of the list: the longest wait decides, then the list again.
    const risque = [...test, revue(RISQUE, false, 10)];
    const sansLus = { [M1]: 200, [M5]: 200, [RISQUE]: 200, [LIMITE]: 200 };
    expect(poses(sansLus, risque)).toEqual([M1, LIMITE]);
    expect(poses(sansLus, [...risque, revue(M5, false, 9)])).toEqual([LIMITE, M1]);
    // Three reviews of another kind since: it is still remembered.
    const entre = autres.map((n, k) => revue(n, true, 9 - k));
    expect(poses(lus, [...risque, ...entre])[0]).toBe(M1);
  });

  it('su depuis le test et jamais revu, il passe devant ; il ne passe jamais devant un autre genre', () => {
    const test = (n: string, reussie: boolean, jours: number) =>
      ligne(point(n), reussie, jours * J, 'test');
    const questions = [RISQUE, M1, M4].map((n) => ({ ...item(`q-${n}`, 'x'), notionId: n }));
    const lignes = [test(M4, true, 200), test(RISQUE, true, 60)];
    expect(poses({}, lignes, questions)[0]).toBe(RISQUE);
    expect(poses({}, [...lignes, test(M1, false, 30)], questions)).toEqual([M1, RISQUE]);
  });

  it('aucune revision faite : le module le plus haut d abord, puis un autre module', () => {
    expect(poses({ [M1]: 200, [M1B]: 190, [M4]: 100, [M5]: 60 })).toEqual([M5, M4]);
  });

  it('le module demande il y a le plus longtemps passe : les premiers modules gardent leur tour', () => {
    const lus = { [M1]: 200, [M4]: 100, [M5]: 60, [`${M5}-b`]: 60, [`${M4}-b`]: 100 };
    const faites = [revue(M4, true, 3), revue(M5, true, 2)];
    expect(poses(lus, faites)).toEqual([M1, `${M4}-b`]);
  });

  it('un seul module : le point qui attend depuis le plus longtemps, comme avant', () => {
    expect(poses({ [M1]: 100, [M1B]: 190 })).toEqual([M1B, M1]);
  });
});

describe('un point lu et jamais demande : son cas arrive le septieme jour apres sa carte', () => {
  const J = 24;
  const N7 = 'independance-education.n7';
  const C1 = cas('cas-7', 'n7');
  const V7 = item('video-7', 'n7');
  const lu = (
    jours: number,
    o: {
      readonly lignes?: readonly LigneRevision[];
      readonly questions?: readonly ItemBanque[];
      readonly reserve?: readonly ItemCas[];
      readonly refus?: boolean;
    } = {},
  ) =>
    revisionsDues({
      lignes: o.lignes ?? [],
      questions: o.questions ?? [],
      reserve: o.reserve ?? [C1],
      lues: new Map([[N7, il(jours * J)]]),
      maintenant: MAINTENANT,
      refus: o.refus ?? false,
    });
  const enRevision = (q: ItemBanque, reussie: boolean, jours: number) =>
    ligne(q, reussie, jours * J, `${PREFIXE_REVISION}${q.id}`);

  it('sept jours pile apres sa carte : son cas, sans ligne citee, meme sans question du cours', () => {
    expect(lu(6.99)).toEqual([]);
    expect(lu(7)).toEqual([
      {
        notionId: N7,
        itemId: 'cas-7',
        genre: 'lecture',
        motif: null,
        lueLe: il(7 * J),
        memeQuestion: false,
        dejaPosee: false,
      },
    ]);
    // Witness: the card not crossed, nothing.
    expect(
      revisionsDues({
        lignes: [],
        questions: [],
        reserve: [C1],
        maintenant: MAINTENANT,
        refus: false,
      }),
    ).toEqual([]);
  });

  it('sans cas en reserve, ou a deux choix seulement, un point lu ne se demande pas', () => {
    expect(lu(30, { reserve: [], questions: [V7] })).toEqual([]);
    expect(lu(30, { reserve: [cas('cas-oui', 'n7', 1, { options: 2 })] })).toEqual([]);
  });

  it('le refus des revisions l arrete, et une carte datee apres l heure du serveur n est pas lue', () => {
    expect(lu(30, { refus: true })).toEqual([]);
    expect(lu(-1)).toEqual([]);
    // Asked by the course once, which asks it no longer: no card read yet, so no case.
    const demande = [ligne(V7, true, 50 * J)];
    expect(lu(-1, { lignes: demande })).toEqual([]);
    expect(lu(60, { lignes: demande })).toMatchObject([{ itemId: 'cas-7' }]);
    // A case answered: the point was read, whatever its card says now.
    expect(lu(-1, { lignes: [enRevision(C1, true, 30)], questions: [] })).toMatchObject([
      { itemId: 'cas-7', genre: 'rappel', lueLe: null },
    ]);
  });

  it('carte datee apres l heure du serveur, objectif acquis, aucune reponse : rien, sans erreur', () => {
    const objectif = (carte: Date) =>
      revisionsDues({
        lignes: [],
        questions: [V7],
        reserve: [C1],
        lues: new Map([[N7, carte]]),
        controles: [{ notions: [N7], depuis: il(30 * J) }],
        maintenant: MAINTENANT,
        refus: false,
      });
    expect(objectif(il(-J))).toEqual([]);
    // Witness: the same card crossed eight days ago, its case.
    expect(objectif(il(8 * J))).toMatchObject([{ itemId: 'cas-7', genre: 'lecture' }]);
  });

  it('sa carte renommee ou illisible : un point repondu par un cas revient encore, et par ses cas', () => {
    const lignes = [enRevision(C1, true, 50)];
    const sansCarte = (questions: readonly ItemBanque[]) =>
      revisionsDues({ lignes, questions, reserve: [C1], maintenant: MAINTENANT, refus: false });
    for (const questions of [[], [V7]]) {
      expect(sansCarte(questions)).toMatchObject([
        { itemId: 'cas-7', genre: 'rappel', memeQuestion: questions.length === 0 },
      ]);
    }
    // Witness: never answered and no card, nothing is asked.
    expect(
      revisionsDues({
        lignes: [],
        questions: [],
        reserve: [C1],
        maintenant: MAINTENANT,
        refus: false,
      }),
    ).toEqual([]);
  });

  it('un cas, et une question gardee pour le test : jamais dit que c est la seule', () => {
    const lignes = [enRevision(C1, true, 50)];
    expect(lu(60, { lignes, questions: [V7] })).toMatchObject([
      { itemId: 'cas-7', memeQuestion: false, dejaPosee: true },
    ]);
    // Witness: no other question anywhere.
    expect(lu(60, { lignes })).toMatchObject([{ itemId: 'cas-7', memeQuestion: true }]);
  });

  it('juste et sur le septieme jour : elle revient quatorze jours plus tard, depuis sa lecture', () => {
    const lignes = (j: number) => [enRevision(C1, true, j)];
    expect(lu(20.9, { lignes: lignes(13.9) })).toEqual([]);
    expect(lu(21, { lignes: lignes(14) })).toMatchObject([
      { itemId: 'cas-7', genre: 'rappel', memeQuestion: true, dejaPosee: true },
    ]);
  });

  it('tant que le cours ne l a pas demandee, aucune question du test ni de la video ne sort en revision', () => {
    const lignes = [enRevision(C1, true, 50)];
    expect(lu(60, { lignes, questions: [V7] }).map((d) => d.itemId)).toEqual(['cas-7']);
    // Asked by the course since: the question of the course, as for any point.
    const depuis = [...lignes, ligne(V7, true, 40 * J)];
    expect(lu(60, { lignes: depuis, questions: [V7] }).map((d) => d.itemId)).toEqual(['video-7']);
  });

  it('son cas rate : elle revient 72 heures apres, comme un point rate', () => {
    expect(lu(20, { lignes: [enRevision(C1, false, 2.9)] })).toEqual([]);
    expect(lu(20, { lignes: [enRevision(C1, false, 3)] })).toMatchObject([
      { itemId: 'cas-7', genre: 'faible', memeQuestion: true, dejaPosee: true },
    ]);
  });

  it('deux cas deja vus : le plus anciennement rate revient, sans dire que c est le seul', () => {
    const C2 = cas('cas-7b', 'n7', 2);
    const lignes = [enRevision(C1, false, 20), enRevision(C2, false, 10)];
    expect(lu(40, { lignes, reserve: [C1, C2] })).toMatchObject([
      { itemId: 'cas-7', genre: 'faible', memeQuestion: false, dejaPosee: true },
    ]);
  });

  it('sa reserve retiree depuis : un point deja repondu revient par la question du cours', () => {
    const lignes = [enRevision(C1, true, 50)];
    expect(lu(60, { lignes, questions: [V7], reserve: [] }).map((d) => d.itemId)).toEqual([
      'video-7',
    ]);
  });

  it('le cours ne demande plus un point lu : ses cas deviennent ses questions', () => {
    // Asked by the course once, its case answered since, then its question left the course.
    const lignes = [ligne(V7, true, 50 * J), enRevision(C1, true, 40)];
    expect(lu(60, { lignes, questions: [] })).toMatchObject([
      { itemId: 'cas-7', genre: 'rappel', dejaPosee: true },
    ]);
    // Witness: the course still asks it, the question of the course.
    expect(lu(60, { lignes, questions: [V7] })).toMatchObject([{ itemId: 'video-7' }]);
  });

  it('un point deja demande au cours garde son calendrier : la carte n y change rien', () => {
    const lignes = [ligne(V7, true, 2.9 * J)];
    expect(lu(30, { lignes, questions: [V7] })).toEqual([]);
    expect(lu(30, { lignes: [ligne(V7, true, 3 * J)], questions: [V7] })).toMatchObject([
      { itemId: 'cas-7', genre: 'rappel' },
    ]);
  });

  it('apres un premier cas sur un point lu, un point deja repondu passe d abord', () => {
    const points = ['l1', 'l2', 'l3'];
    const reserve = points.map((n) => cas(`cas-${n}`, n));
    const SU = item('su', 'n8');
    const jour = (lignes: readonly LigneRevision[]) =>
      revisionsDues({
        lignes,
        questions: [SU],
        reserve,
        lues: new Map(points.map((n) => [`independance-education.${n}`, il(20 * J)])),
        maintenant: MAINTENANT,
        refus: false,
      }).map((d) => d.itemId);
    const su = ligne(SU, true, 4 * J);
    // Both places: the point waiting the longest, then the point he already answered, before the other points read.
    expect(jour([su])).toEqual(['cas-l1', 'su']);
    // One first case answered today: the place left goes to the point he already answered.
    expect(jour([su, enRevision(reserve[0]!, true, 0.2)])).toEqual(['su']);
    // A recall answered last: the point waiting the longest again, a point read.
    expect(jour([su, enRevision(SU, true, 2)])).toEqual(['cas-l1', 'cas-l2']);
    // Witness: no point answered waits, the points read take both places.
    expect(jour([])).toEqual(['cas-l1', 'cas-l2']);
  });
});

describe('plusieurs cas par point : trois cas, trois crans, un piege vise', () => {
  const J = 24;
  const T1 = cas('t-1', 'n1', 1, { codes: ['idee-a', 'idee-b'] });
  const T2 = cas('t-2', 'n1', 2, { codes: ['idee-c', 'idee-d'] });
  const T3 = cas('t-3', 'n1', 3, { codes: ['idee-a', 'idee-e'] });
  const TROIS = [T3, T2, T1];
  const suivant = (lignes: readonly LigneRevision[], reserve: readonly ItemCas[] = TROIS) =>
    revisionsDues({
      lignes,
      questions: [A],
      reserve,
      maintenant: MAINTENANT,
      refus: false,
    }).map((d) => d.itemId);
  const rev = (c: ItemCas, reussie: boolean, jours: number, piege?: string): LigneRevision => ({
    ...ligne(c, reussie, jours * J, `${PREFIXE_REVISION}${c.id}`),
    ...(piege ? { piege } : {}),
  });

  it('juste et sur, retour apres retour : un cran plus difficile, puis la question du cours', () => {
    const test = ligne(A, false, 200 * J);
    expect(suivant([test])).toEqual(['t-1']);
    expect(suivant([test, rev(T1, true, 150)])).toEqual(['t-2']);
    expect(suivant([test, rev(T1, true, 150), rev(T2, true, 120)])).toEqual(['t-3']);
    const tous = [test, rev(T1, true, 150), rev(T2, true, 120), rev(T3, true, 100)];
    expect(suivant(tous)).toEqual(['a']);
  });

  it('un cas rate : le suivant vise le piege choisi, sinon le cran le plus proche', () => {
    const test = ligne(A, false, 200 * J);
    expect(suivant([test, rev(T1, false, 100, 'idee-a')])).toEqual(['t-3']);
    expect(suivant([test, rev(T1, false, 100, 'idee-b')])).toEqual(['t-2']);
    // A simpler case is left: never a harder one for the trap.
    expect(suivant([test, rev(T2, false, 100, 'idee-a')])).toEqual(['t-1']);
  });

  it('un point lu, trois cas, aucun oubli : apres un seul cas juste il revient par le suivant', () => {
    const jours = (lignes: readonly LigneRevision[]) =>
      revisionsDues({
        lignes,
        questions: [],
        reserve: TROIS,
        lues: new Map([[T1.notionId, il(300 * J)]]),
        maintenant: MAINTENANT,
        refus: false,
      }).map((d) => [d.itemId, d.genre]);
    expect(jours([])).toEqual([['t-1', 'lecture']]);
    expect(jours([rev(T1, true, 290)])).toEqual([['t-2', 'rappel']]);
    expect(jours([rev(T1, true, 290), rev(T2, true, 270)])).toEqual([['t-3', 'rappel']]);
    const tous = [rev(T1, true, 290), rev(T2, true, 270), rev(T3, true, 240)];
    expect(jours(tous)).toEqual([['t-1', 'rappel']]);
  });
});

describe('notionsSansAcquisition : le test de contenu d une banque trop petite', () => {
  it('nomme les notions ou « acquise » est impossible : moins de trois questions comptees, ou aucune hors video', () => {
    const pleine = [
      item('p1', 'pleine'),
      item('p2', 'pleine'),
      item('p3', 'pleine', { horsVideo: true }),
    ];
    const sansHors = [item('s1', 'sans'), item('s2', 'sans'), item('s3', 'sans')];
    const courte = [
      item('c1', 'courte', { horsVideo: true }),
      item('c2', 'courte'),
      item('c3', 'courte', { options: 2 }),
    ];
    expect(notionsSansAcquisition([...pleine, ...sansHors, ...courte])).toEqual([
      'independance-education.courte',
      'independance-education.sans',
    ]);
    expect(notionsSansAcquisition([])).toEqual([]);
  });
});

describe('certitude (K2C) : les revisions la lisent, regle fixe', () => {
  const sur = (l: LigneRevision, certitude: 'devine' | 'plutot' | 'certain'): LigneRevision => ({
    ...l,
    certitude,
  });
  const genres = (lignes: readonly LigneRevision[], questions: readonly ItemBanque[] = [A, B]) =>
    dues(lignes, questions).map((d) => d.genre);

  it('juste et devine revient comme un point rate', () => {
    expect(genres([sur(ligne(A, true, 72), 'devine')])).toEqual(['faible']);
  });

  it.each(['plutot', 'certain'] as const)('juste et %s ne revient pas comme un point rate', (c) => {
    expect(genres([sur(ligne(A, true, 72), c)])).not.toContain('faible');
  });

  it('sortie de la file au premier juste non devine, retour au juste devine suivant', () => {
    const devinee = sur(ligne(A, true, 120), 'devine');
    expect(genres([devinee, sur(ligne(A, true, 72), 'plutot')])).not.toContain('faible');
    expect(
      genres([devinee, sur(ligne(A, true, 96), 'plutot'), sur(ligne(A, true, 72), 'devine')]),
    ).toEqual(['faible']);
  });

  it('faux et certain revient comme tout rate, puis une verification vers sept jours, meme reussie entre-temps', () => {
    expect(genres([sur(ligne(A, false, 72), 'certain')])).toEqual(['faible']);
    const r = dues(
      [
        sur(ligne(A, false, 192), 'certain'),
        sur(ligne(A, true, 120), 'certain'),
        sur(ligne(B, true, 100), 'plutot'),
      ],
      [A, B],
    );
    expect(r).toMatchObject([
      { genre: 'verification', motif: { itemId: 'a', reussie: false, certitude: 'certain' } },
    ]);
  });

  it('une erreur plutot sure ne declenche aucune verification (temoin)', () => {
    const lignes = [
      sur(ligne(A, false, 192), 'plutot'),
      sur(ligne(A, true, 120), 'certain'),
      sur(ligne(B, true, 100), 'plutot'),
    ];
    expect(genres(lignes)).not.toContain('verification');
  });

  it('la verification ne revient qu une fois : une reponse posee apres le creneau la clot', () => {
    const lignes = [
      sur(ligne(A, false, 192), 'certain'),
      sur(ligne(A, true, 120), 'certain'),
      sur(ligne(B, true, 12), 'plutot'),
    ];
    expect(genres(lignes)).not.toContain('verification');
  });

  it('avant sept jours, aucune verification', () => {
    const lignes = [
      sur(ligne(A, false, 160), 'certain'),
      sur(ligne(A, true, 120), 'certain'),
      sur(ligne(B, true, 100), 'plutot'),
    ];
    expect(genres(lignes)).not.toContain('verification');
  });

  it('les points faibles d abord, puis la verification, puis les rappels', () => {
    const lignes = [
      sur(ligne(S, false, 200), 'certain'),
      sur(ligne(S, true, 150), 'certain'),
      sur(ligne(A, true, 72), 'devine'),
    ];
    expect(genres(lignes, [A, B, S])).toEqual(['faible', 'verification']);
  });

  it('plafond de deux par 24 heures inchange : deux revisions faites, rien de plus, meme devine', () => {
    const faites = [
      ligne(S, true, 5, `${PREFIXE_REVISION}1`),
      ligne(S, true, 4, `${PREFIXE_REVISION}2`),
    ];
    const devinee = sur(ligne(A, true, 72), 'devine');
    expect(dues([devinee, ...faites], [A, B, S])).toEqual([]);
    // Witness: one review made, the guessed point comes back.
    expect(genres([devinee, faites[0]!], [A, B, S])).toContain('faible');
  });

  it('la question du cours revenue apres un cas : la phrase cite le cas, jamais « la meme question »', () => {
    const Q = item('q', 'solo');
    const K = cas('k', 'solo');
    const lignes = [ligne(Q, false, 97), ligne(K, false, 49, `${PREFIXE_REVISION}1`)];
    expect(
      revisionsDues({ lignes, questions: [Q], reserve: [K], maintenant: MAINTENANT, refus: false }),
    ).toMatchObject([{ itemId: 'q', memeQuestion: false, motif: { itemId: 'k' } }]);
    // Witness: without the case, the question that comes back is the one he missed.
    expect(
      revisionsDues({
        lignes: [ligne(Q, false, 97)],
        questions: [Q],
        maintenant: MAINTENANT,
        refus: false,
      }),
    ).toMatchObject([{ itemId: 'q', memeQuestion: true, motif: { itemId: 'q' } }]);
  });

  it('le genre d une revision passee se relit a l heure ou elle a ete faite, jamais a celle d aujourd hui', () => {
    const [a, b, c] = [item('pa', 'na'), item('pb', 'nb'), item('pc', 'nc')] as const;
    const lignes = [
      sur(ligne(a, false, 197), 'certain'),
      sur(ligne(a, true, 173), 'plutot'),
      sur(ligne(b, false, 173), 'certain'),
      sur(ligne(b, true, 149), 'plutot'),
      sur(ligne(a, true, 113, `${PREFIXE_REVISION}1`), 'plutot'),
      sur(ligne(c, true, 77), 'plutot'),
    ];
    expect(dues(lignes, [a, b, c])).toMatchObject([
      { itemId: 'pb', genre: 'verification' },
      { itemId: 'pc', genre: 'rappel' },
    ]);
  });

  it('revisions arretees : liste vide, meme avec un juste devine et une erreur certaine', () => {
    const lignes = [
      sur(ligne(A, true, 72), 'devine'),
      sur(ligne(S, false, 200), 'certain'),
      sur(ligne(S, true, 150), 'certain'),
    ];
    expect(dues(lignes, [A, B, S], true)).toEqual([]);
    expect(dues(lignes, [A, B, S]).length).toBeGreaterThan(0);
  });
});

describe('la question du retour : les points d une seule carte, dans les places du jour', () => {
  const entrees = (lignes: readonly LigneRevision[], notions: readonly string[]) => ({
    lignes,
    questions: [A, B, S],
    maintenant: MAINTENANT,
    refus: false,
    seulement: new Set(notions),
  });
  const deux = () => [ligne(S, false, 300), ligne(A, false, 200)];

  it('ne pose qu un point de cette carte, meme quand un autre attend depuis plus longtemps', () => {
    expect(dues(deux(), [A, B, S]).map((d) => d.notionId)).toEqual([S.notionId, A.notionId]);
    expect(revisionsDues(entrees(deux(), [A.notionId])).map((d) => d.notionId)).toEqual([
      A.notionId,
    ]);
  });

  it('rien de du sur cette carte : rien, jamais la question d une autre', () => {
    expect(revisionsDues(entrees(deux(), ['independance-education.n9']))).toEqual([]);
    expect(revisionsDues(entrees(deux(), []))).toEqual([]);
  });

  it('elle prend une des deux places des 24 heures : deux revisions faites, plus de question', () => {
    const faite = (n: number) =>
      ligne(item(`fait-${n}`, `fait-${n}`), true, n, `${PREFIXE_REVISION}${n}`);
    expect(revisionsDues(entrees([...deux(), faite(1)], [A.notionId]))).toHaveLength(1);
    expect(revisionsDues(entrees([...deux(), faite(1), faite(2)], [A.notionId]))).toEqual([]);
  });

  it('revisions arretees : aucune question', () => {
    expect(revisionsDues({ ...entrees(deux(), [A.notionId]), refus: true })).toEqual([]);
  });
});
