import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ItemBanque, ItemCas } from './banques';
import { parFsrs } from './calendrier-fsrs';
import type { Certitude } from './etats';
import { PREFIXE_REVISION, revisionsDues, type LigneRevision } from './revisions';
import { MS_PAR_JOUR } from './seuils';

/** The reviews with the switch on, whatever its value in the code: what the adaptive calendar changes, and what it must not. */
vi.mock('./seuils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./seuils')>()),
  CALENDRIER_ADAPTATIF: true,
}));
vi.mock('./calendrier-fsrs', async (importOriginal) => {
  const m = await importOriginal<typeof import('./calendrier-fsrs')>();
  return { ...m, parFsrs: vi.fn(m.parFsrs) };
});
vi.mock('./rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
// A hook that returns a function has it called as its cleanup: braces, so the spy is never called with nothing.
beforeEach(() => {
  vi.mocked(parFsrs).mockClear();
});

const J0 = Date.UTC(2026, 0, 5, 8);
const jour = (j: number) => new Date(J0 + j * MS_PAR_JOUR);
const item = (id: string, notion: string, options = 3): ItemBanque => ({
  id,
  notionId: `independance-education.${notion}`,
  enonce: `Enonce fictif ${id}`,
  options: Array.from({ length: options }, (_, i) => `Option fictive ${i}`),
  reponse: 0,
  explication: null,
  ancre: null,
});
let rang = 0;
const ligne = (
  q: ItemBanque,
  j: number,
  o: { reussie?: boolean; serie?: string; certitude?: Certitude } = {},
): LigneRevision => ({
  itemId: q.id,
  notionId: q.notionId,
  seriesId: o.serie ?? 'serie-fictive',
  reussie: o.reussie ?? true,
  binaire: q.options.length === 2,
  contexteNeuf: true,
  le: jour(j),
  ordre: rang++,
  choix: null,
  ...(o.certitude ? { certitude: o.certitude } : {}),
});
const Q = item('q', 'n1');
const dues = (lignes: readonly LigneRevision[], j: number, refus = false, questions = [Q]) =>
  revisionsDues({ lignes, questions, maintenant: jour(j), refus });

describe('les revisions au calendrier adaptatif', () => {
  it('un membre qui a refuse les revisions : aucune, et le calendrier adaptatif jamais appele', () => {
    const lignes = [ligne(Q, 0, { certitude: 'certain' })];
    expect(dues(lignes, 10, true)).toEqual([]);
    expect(parFsrs).not.toHaveBeenCalled();
    // Witness: the same answers, not refused, come back through the adaptive calendar.
    expect(dues(lignes, 10)).toMatchObject([{ itemId: 'q', genre: 'rappel' }]);
    expect(parFsrs).toHaveBeenCalled();
  });

  it('juste et sur une fois : la notion revient trois jours apres, pas avant', () => {
    const lignes = [ligne(Q, 0, { certitude: 'certain' })];
    // A second question: the 72 hours before the same question comes again never hide the date.
    const Q2 = item('q2', 'n1');
    expect(dues(lignes, 2.99, false, [Q, Q2])).toEqual([]);
    expect(dues(lignes, 3, false, [Q, Q2])).toMatchObject([{ itemId: 'q2', genre: 'rappel' }]);
  });

  it('seulement des questions a deux choix : aucun rappel ; une carte lue seule : la regle de lecture a sept jours', () => {
    const OUI = item('oui', 'n1', 2);
    expect(dues([ligne(OUI, 0)], 30, false, [Q, OUI])).toEqual([]);
    const C: ItemCas = { ...item('c', 'n2'), difficulte: 1, pieges: [null, 'a', 'b'] };
    const lu = (j: number) =>
      revisionsDues({
        lignes: [],
        questions: [],
        reserve: [C],
        lues: new Map([[C.notionId, jour(0)]]),
        maintenant: jour(j),
        refus: false,
      });
    expect(lu(6.9)).toEqual([]);
    expect(lu(7)).toMatchObject([{ itemId: 'c', genre: 'lecture' }]);
  });

  it('une reponse datee apres l horloge du serveur ne change rien', () => {
    const lignes = [ligne(Q, 0, { certitude: 'certain' })];
    const avecFuture = [...lignes, ligne(Q, 20, { reussie: false })];
    expect(dues(avecFuture, 10)).toEqual(dues(lignes, 10));
  });

  it('la bascule de membres deja en cours : au plus deux par jour, jamais deux fois en 24 heures, aucune notion perdue', () => {
    const notions = Array.from({ length: 20 }, (_, k) => item(`b${k}`, `bascule-${k}`));
    const certitude = (k: number): Certitude => (k % 2 === 0 ? 'certain' : 'plutot');
    // The history of the scale: answers on days 0, 2, 7, 21 and 45, the same for every notion.
    const lignes = notions.flatMap((q, k) =>
      [0, 2, 7, 21, 45].map((j) =>
        ligne(q, j, {
          certitude: certitude(k),
          ...(j > 0 ? { serie: `${PREFIXE_REVISION}${q.id}-${j}` } : {}),
        }),
      ),
    );
    const servis = new Map<string, number[]>();
    let pic = 0;
    for (let j = 46; j <= 220; j++) {
      const d = dues(lignes, j + 0.1, false, notions);
      expect(d.length).toBeLessThanOrEqual(2);
      if (pic === 0 && d.length > 0)
        pic = notions.filter(
          (q) =>
            parFsrs(
              lignes
                .filter((l) => l.itemId === q.id)
                .map((l) => ({
                  note: l.certitude === 'plutot' ? ('hesite' as const) : ('sur' as const),
                  le: l.le,
                })),
              jour(0),
            ).getTime() <= jour(j + 0.1).getTime(),
        ).length;
      d.forEach((x, i) => {
        servis.set(x.notionId, [...(servis.get(x.notionId) ?? []), j]);
        const k = notions.findIndex((q) => q.id === x.itemId);
        lignes.push(
          ligne(notions[k]!, j + 0.1, {
            certitude: certitude(k),
            serie: `${PREFIXE_REVISION}${j}-${i}`,
          }),
        );
      });
    }
    expect(notions.filter((q) => !servis.has(q.notionId)).map((q) => q.id)).toEqual([]);
    for (const jours of servis.values())
      jours.forEach((j, i) => expect(j - (jours[i - 1] ?? -1)).toBeGreaterThanOrEqual(1));
    // The first day of the switch, read once: the notions due together that the cap of two a day spreads.
    expect(pic).toBe(10);
  });

  it('un point lu puis juste au septieme jour garde l echelle depuis sa carte : quatorze jours, pas trois ; rate une fois, le calendrier adaptatif', () => {
    const cas = (id: string, difficulte: 1 | 2): ItemCas => ({
      ...item(id, 'n3'),
      difficulte,
      pieges: [null, 'a', 'b'],
    });
    const [C, C2] = [cas('c3', 1), cas('c4', 2)];
    const lignes = [ligne(C, 7, { serie: `${PREFIXE_REVISION}7` })];
    const lu = (j: number) =>
      revisionsDues({
        lignes,
        questions: [],
        reserve: [C, C2],
        lues: new Map([[C.notionId, jour(0)]]),
        maintenant: jour(j),
        refus: false,
      });
    expect(lu(20.9)).toEqual([]);
    expect(lu(21)).toMatchObject([{ itemId: 'c4', genre: 'rappel' }]);
    expect(parFsrs).not.toHaveBeenCalled();
    // Missed once since: his answers prove the point now, and the adaptive calendar reads them.
    lignes.push(
      ligne(C2, 21, { serie: `${PREFIXE_REVISION}21`, reussie: false }),
      ligne(C, 24, { serie: `${PREFIXE_REVISION}24` }),
      ligne(C2, 27, { serie: `${PREFIXE_REVISION}27` }),
    );
    lu(40);
    expect(parFsrs).toHaveBeenCalled();
  });

  it('cinquante-trois points lus et deux ou trois points toujours rates : chaque point lu est demande avant le quatre-vingtieme jour', () => {
    for (const n of [2, 3]) {
      const reserve: ItemCas[] = Array.from({ length: 53 }, (_, k) => ({
        ...item(`c-lu-${k}`, `lu-${k}`),
        difficulte: ((k % 3) + 1) as 1 | 2 | 3,
        pieges: [null, 'a', `b-${k}`],
      }));
      const sus = Array.from({ length: 5 }, (_, k) => item(`q-su-${k}`, `su-${k}`));
      const rates = Array.from({ length: n }, (_, k) => item(`q-rate-${k}`, `rate-${k}`));
      const questions = [...sus, ...rates];
      const lues = new Map(reserve.map((c) => [c.notionId, jour(0)]));
      const lignes = questions.map((q) => ligne(q, 5, { serie: 'test', reussie: sus.includes(q) }));
      const poses = new Set<string>();
      for (let j = 6; j <= 80; j++)
        revisionsDues({
          lignes,
          questions,
          reserve,
          lues,
          maintenant: jour(j + 0.1),
          refus: false,
        }).forEach((d, k) => {
          poses.add(d.notionId);
          const q = [...questions, ...reserve].find((x) => x.id === d.itemId)!;
          lignes.push(
            ligne(q, j + 0.1, {
              serie: `${PREFIXE_REVISION}${j}-${k}`,
              reussie: !rates.includes(q),
            }),
          );
        });
      expect(
        reserve.filter((c) => !poses.has(c.notionId)).map((c) => c.id),
        `${n} rates`,
      ).toEqual([]);
    }
  }, 60_000);
});
