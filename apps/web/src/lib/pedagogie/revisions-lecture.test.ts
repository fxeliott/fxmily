import { beforeEach, describe, expect, it, vi } from 'vitest';

const { tentatives, banques, refus, journal, servies } = vi.hoisted(() => ({
  tentatives: vi.fn(),
  banques: { tests: [] as unknown[], questions: [] as unknown[], cas: [] as unknown[] },
  refus: vi.fn(),
  /** His journal and the served cards, from which the points he read are known. */
  journal: vi.fn(),
  servies: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  db: {
    learningQuizAttempt: { findMany: tentatives },
    formationContenu: {
      findUnique: vi.fn(
        async (a: { where: { family_contentKey: { family: string; contentKey: string } } }) => {
          const k = a.where.family_contentKey;
          if (k.contentKey !== 'independance-education' || k.family === 'epreuve') return null;
          const items =
            k.family === 'banque-tests'
              ? banques.tests
              : k.family === 'banque-cas'
                ? banques.cas
                : banques.questions;
          return { body: { items }, retiredAt: null };
        },
      ),
    },
  },
}));
vi.mock('@/lib/pedagogie/faits', () => ({ refusAdaptationDe: refus, lireJournal: journal }));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: servies }));
// A video of module 1 marked archived, for these tests only: its questions must never be served.
vi.mock('@/lib/pedagogie/parcours', async (importOriginal) => {
  const reel = await importOriginal<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...reel,
    moduleParcours: (id: Parameters<typeof reel.moduleParcours>[0]) => {
      const m = reel.moduleParcours(id);
      return id === 'independance-education'
        ? {
            ...m,
            videos: [
              ...m.videos,
              { ...m.videos[0]!, vimeoId: '987654321', role: 'archivee' as const },
            ],
          }
        : m;
    },
  };
});

// The recalls of the check are read by controle-lecture.ts, judged in its own tests ; faked here.
// Without it the read reached the fake base above, which has no table of free answers: a TypeError, reported on
// every read, and the recalls never ran in these tests.
const { rappels, rapporter } = vi.hoisted(() => ({ rappels: vi.fn(), rapporter: vi.fn() }));
vi.mock('@/lib/pedagogie/controle-lecture', () => ({ lireRappelsDuControle: rappels }));
// The other exports of rapport-erreur.ts stay real: only the report of a failure is watched.
vi.mock('@/lib/pedagogie/rapport-erreur', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pedagogie/rapport-erreur')>()),
  rapporterErreur: rapporter,
}));
beforeEach(() => {
  rappels.mockReset();
  rappels.mockResolvedValue([]);
  rapporter.mockReset();
});

import { graineMelange } from './empreinte';
import { lireRevisionsDues, questionsDesRevisions } from './revisions-lecture';

const H = 3_600_000;
const MAINTENANT = new Date('2026-01-20T12:00:00Z');
const il = (h: number) => new Date(MAINTENANT.getTime() - h * H);
const NOTION = 'independance-education.notion-fictive';

const question = (id: string, videoId: string | null) => ({
  id,
  notionId: NOTION,
  enonce: `Enonce fictif ${id}`,
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
  reponse: 0,
  explication: 'Explication fictive.',
  ancre: videoId ? { videoId, debutMs: 30_000 } : null,
});

let rang = 0;
const ligne = (itemId: string, h: number, o: { seriesId?: string; choix?: unknown } = {}) => ({
  itemId,
  notionId: NOTION,
  seriesId: o.seriesId ?? 'serie-fictive',
  reussie: false,
  binaire: false,
  contexteNeuf: false,
  ordre: rang++,
  answeredAt: il(h),
  choix: 'choix' in o ? o.choix : ['Option fictive 1'],
});

beforeEach(() => {
  tentatives.mockReset();
  refus.mockReset();
  refus.mockResolvedValue(false);
  journal.mockReset();
  journal.mockResolvedValue([]);
  servies.mockReset();
  servies.mockResolvedValue([]);
  banques.tests = [question('t1', '123456789'), question('t2', '123456789')];
  banques.questions = [question('v1', '123456789')];
  banques.cas = [];
});

describe('lireRevisionsDues : ses tentatives, les deux banques, son refus', () => {
  it('lit les seules tentatives du membre aux modules publies', async () => {
    tentatives.mockResolvedValue([]);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toEqual([]);
    const where = tentatives.mock.calls[0]![0].where;
    expect(where.userId).toBe('membre-fictif');
    expect(where.OR).toEqual([{ notionId: { startsWith: 'independance-education.' } }]);
    expect(refus).toHaveBeenCalledWith('membre-fictif');
  });

  it('melange : la graine du membre et de la question, et le nombre de ses reponses a CETTE question', async () => {
    banques.tests = [question('t1', '123456789')];
    banques.questions = [];
    tentatives.mockResolvedValue([ligne('t1', 200), ligne('ancienne', 150), ligne('t1', 100)]);
    const [due] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(due!.itemId).toBe('t1');
    expect(due!.melange).toEqual({ graine: graineMelange('membre-fictif', 't1'), essai: 2 });
    // Witness: a question he never answered starts at zero, whatever he answered on the same notion.
    banques.questions = [question('v1', '123456789')];
    const [neuve] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(neuve!.itemId).toBe('v1');
    expect(neuve!.melange).toEqual({ graine: graineMelange('membre-fictif', 'v1'), essai: 0 });
  });

  it('refus lu dans sa preference : aucune question (temoin : sans refus, une question)', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toHaveLength(1);
    refus.mockResolvedValue(true);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toEqual([]);
  });

  it('dit l endroit de sa ligne : test, video ou revision, avec l enonce de sa question', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    const [test] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(test).toMatchObject({
      lieu: 'test',
      motifEnonce: 'Enonce fictif t1',
      module: NOTION.split('.')[0],
    });
    tentatives.mockResolvedValue([ligne('v1', 100)]);
    expect((await lireRevisionsDues('membre-fictif', MAINTENANT))[0]!.lieu).toBe('video');
    tentatives.mockResolvedValue([ligne('t1', 100, { seriesId: 'revision.fictive' })]);
    expect((await lireRevisionsDues('membre-fictif', MAINTENANT))[0]!.lieu).toBe('revision');
  });

  it('une question d une video archivee n est jamais servie, meme jamais posee', async () => {
    banques.tests = [question('t1', '123456789')];
    banques.questions = [question('archivee', '987654321')];
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    const dues = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(dues.map((d) => d.itemId)).toEqual(['t1']);
  });

  it('un choix illisible est lu comme absent ; une question sortie de la banque ne se cite pas', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100, { choix: 'texte' })]);
    expect((await lireRevisionsDues('membre-fictif', MAINTENANT))[0]!.motif!.choix).toBeNull();
    tentatives.mockResolvedValue([ligne('t1', 100, { choix: null })]);
    expect((await lireRevisionsDues('membre-fictif', MAINTENANT))[0]!.motif!.choix).toBeNull();
    tentatives.mockResolvedValue([ligne('sortie', 100)]);
    const [d] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(d).toMatchObject({ lieu: null, motifEnonce: null });
  });

  it('rend la question entiere au serveur seulement : la page et l action la projettent', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    const [d] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(d!.item.id).toBe('t2');
    expect(d!.motif!.le).toEqual(il(100));
  });
});

describe('lireRevisionsDues : la reserve de cas', () => {
  const cas = (id: string, o: Record<string, unknown> = {}) => ({
    ...question(id, null),
    difficulte: 1,
    pieges: [null, 'croit-le-premier', 'croit-le-second'],
    ...o,
  });

  it('un cas du module est pose, avec sa famille, la ligne citee restant la sienne', async () => {
    banques.cas = [cas('cas-1')];
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    const [d] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(d).toMatchObject({
      itemId: 'cas-1',
      famille: 'banque-cas',
      module: 'independance-education',
      lieu: 'test',
      motifEnonce: 'Enonce fictif t1',
    });
  });

  it('sans cas, la question des deux banques, avec sa famille', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    const [d] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(d).toMatchObject({ itemId: 't2', famille: 'banque-tests' });
  });

  it('une reserve mal formee se lit vide : les revisions continuent avec les deux banques', async () => {
    for (const casse of [
      cas('cas-1', { pieges: [null, 'croit-le-premier'] }),
      cas('cas-1', { difficulte: 4 }),
      cas('cas-1', { pieges: [null, 'Une phrase', 'croit-le-second'] }),
      cas('cas-1', { pieges: [null, 'x'.repeat(65), 'croit-le-second'] }),
    ]) {
      banques.cas = [casse];
      tentatives.mockResolvedValue([ligne('t1', 100)]);
      expect((await lireRevisionsDues('membre-fictif', MAINTENANT))[0]!.itemId).toBe('t2');
    }
  });

  it('un cas ancre dans une video archivee n est jamais pose', async () => {
    banques.cas = [cas('cas-archive', { ancre: { videoId: '987654321', debutMs: 0 } })];
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    expect((await lireRevisionsDues('membre-fictif', MAINTENANT))[0]!.itemId).toBe('t2');
  });

  it('le code du piege garde avec sa reponse est relu et vise le cas suivant', async () => {
    banques.cas = [
      cas('cas-1'),
      cas('cas-autre', { pieges: [null, 'autre-idee', 'encore-une'] }),
      cas('cas-vise', { pieges: [null, 'autre-idee', 'croit-le-second'] }),
    ];
    tentatives.mockResolvedValue([
      { ...ligne('cas-1', 100, { seriesId: 'revision.fictive' }), piege: 'croit-le-second' },
    ]);
    const [d] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(tentatives.mock.calls[0]![0].select).toMatchObject({ piege: true });
    expect(d!.itemId).toBe('cas-vise');
    // His cited line is a case: answered in a review, and its statement is found in the reserve.
    expect(d).toMatchObject({ lieu: 'revision', motifEnonce: 'Enonce fictif cas-1' });
  });

  it('un cas deja repondu ne revient pas comme une question des deux banques', async () => {
    banques.tests = [question('t1', null)];
    banques.questions = [];
    banques.cas = [cas('cas-1')];
    // The case is the oldest miss: among the bank questions it would come back first.
    tentatives.mockResolvedValue([
      ligne('cas-1', 400, { seriesId: 'revision.fictive' }),
      ligne('t1', 100),
    ]);
    expect((await lireRevisionsDues('membre-fictif', MAINTENANT)).map((d) => d.itemId)).toEqual([
      't1',
    ]);
  });

  it('un renvoi retrouve son cas : la reserve est dans les questions des revisions, apres les banques', async () => {
    banques.cas = [cas('cas-1'), cas('cas-une-option', { options: ['seule'], pieges: [null] })];
    expect((await questionsDesRevisions()).map((q) => [q.famille, q.item.id])).toEqual([
      ['banque-tests', 't1'],
      ['banque-tests', 't2'],
      ['banque-questions', 'v1'],
      ['banque-cas', 'cas-1'],
    ]);
  });
});

describe('lireRevisionsDues : les points lus', () => {
  const LUE = 'independance-education.notion-lue';
  const J = 24;
  const carte = (nom: string, notions: readonly string[]) => ({ lecon: { carte: nom, notions } });
  const franchie = (unitKey: string, jours: number, kind = 'unite_completee') => ({
    kind,
    unitKey,
    premier: il(jours * J),
    dernier: il(0),
  });
  const CARTE = 'independance-education.carte.carte-une';
  beforeEach(() => {
    tentatives.mockResolvedValue([]);
    banques.cas = [
      { ...question('cas-lu', null), notionId: LUE, difficulte: 1, pieges: [null, 'a', 'b'] },
    ];
    servies.mockResolvedValue([carte('carte-une', [NOTION, LUE]), carte('carte-deux', [LUE])]);
  });

  it('la carte franchie depuis sept jours pose le cas de sa notion, sans ligne citee', async () => {
    journal.mockResolvedValue([franchie(CARTE, 7)]);
    const [d, ...reste] = await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(reste).toEqual([]);
    expect(d).toMatchObject({
      notionId: LUE,
      itemId: 'cas-lu',
      famille: 'banque-cas',
      genre: 'lecture',
      motif: null,
      lueLe: il(7 * J),
      lieu: null,
      motifEnonce: null,
      module: 'independance-education',
    });
    expect(journal).toHaveBeenCalledWith('membre-fictif');
    expect(servies).toHaveBeenCalledWith('independance-education');
    journal.mockResolvedValue([franchie(CARTE, 6.9)]);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toEqual([]);
  });

  it('une carte pas franchie, ouverte seulement, ou qui n est plus servie ne compte pas', async () => {
    for (const j of [
      [],
      [franchie(CARTE, 30, 'unite_commencee')],
      [franchie('independance-education.carte.carte-retiree', 30)],
      [franchie('parametres-tradingview.carte.carte-une', 30)],
      [franchie('independance-education.video.carte-une', 30)],
    ]) {
      journal.mockResolvedValue(j);
      expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toEqual([]);
    }
  });

  it('aucune carte franchie dans un module : ses cartes ne sont pas lues', async () => {
    journal.mockResolvedValue([franchie('independance-education.video', 30)]);
    await lireRevisionsDues('membre-fictif', MAINTENANT);
    expect(servies).not.toHaveBeenCalled();
  });

  it('deux cartes portent la notion : le premier passage compte, dans quelque ordre qu il les lise', async () => {
    const deux = [franchie('independance-education.carte.carte-deux', 7), franchie(CARTE, 2)];
    for (const j of [deux, [...deux].reverse()]) {
      journal.mockResolvedValue(j);
      expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toMatchObject([
        { itemId: 'cas-lu', lueLe: il(7 * J) },
      ]);
    }
  });

  it('une lecture des cartes en panne est rapportee par son nom, et les revisions continuent sans elles', async () => {
    const panne = new TypeError('panne fictive');
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    for (const casse of [journal, servies]) {
      journal.mockResolvedValue([franchie(CARTE, 30)]);
      servies.mockResolvedValue([]);
      casse.mockRejectedValue(panne);
      rapporter.mockReset();
      const dues = await lireRevisionsDues('membre-fictif', MAINTENANT);
      expect(dues.map((d) => d.notionId)).toEqual([NOTION]);
      expect(rapporter).toHaveBeenCalledWith('formation.revisions.lues', panne);
    }
  });

  it('refus lu : ni son journal ni les cartes ne se lisent', async () => {
    journal.mockResolvedValue([franchie(CARTE, 30)]);
    refus.mockResolvedValue(true);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toEqual([]);
    expect(journal).not.toHaveBeenCalled();
    expect(servies).not.toHaveBeenCalled();
  });
});

describe('lireRevisionsDues : les rappels du controle', () => {
  it('sans refus, les rappels se lisent une fois, pour ce membre, avec ses tentatives deja lues', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toHaveLength(1);
    expect(rappels).toHaveBeenCalledTimes(1);
    const [membre, modules, lignes] = rappels.mock.calls[0]!;
    expect(membre).toBe('membre-fictif');
    expect(modules).toEqual(['independance-education']);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({ notionId: NOTION });
    expect(rapporter).not.toHaveBeenCalled();
  });

  it('refus lu : les rappels du controle ne se lisent pas', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    refus.mockResolvedValue(true);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toEqual([]);
    expect(rappels).not.toHaveBeenCalled();
  });

  it('une lecture des rappels en panne est rapportee par son nom, et les revisions continuent sans eux', async () => {
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    const panne = new TypeError('panne fictive');
    rappels.mockRejectedValue(panne);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toHaveLength(1);
    expect(rapporter).toHaveBeenCalledWith('formation.revisions.controle', panne);
  });
});

describe('lireRevisionsDues : la question du retour, sur la derniere carte finie', () => {
  const [UNE, DEUX] = ['carte-une', 'carte-deux'].map((c) => `independance-education.${c}`) as [
    string,
    string,
  ];
  const franchie = (carte: string, jours: number) => ({
    kind: 'unite_completee',
    unitKey: `independance-education.carte.${carte}`,
    premier: il(jours * 24),
    dernier: il(0),
  });
  const lire = async () =>
    (await lireRevisionsDues('membre-fictif', MAINTENANT, true)).map((d) => d.itemId);
  beforeEach(() => {
    tentatives.mockResolvedValue([]);
    banques.cas = [UNE, DEUX].map((notionId, i) => ({
      ...question(`cas-${i + 1}`, null),
      notionId,
      difficulte: 1,
      pieges: [null, 'a', 'b'],
    }));
    servies.mockResolvedValue([
      { lecon: { carte: 'carte-une', notions: [UNE] } },
      { lecon: { carte: 'carte-deux', notions: [DEUX] } },
    ]);
  });

  it('la derniere carte finie est la plus recente, dans quelque ordre qu il les ait lues', async () => {
    journal.mockResolvedValue([franchie('carte-une', 20), franchie('carte-deux', 8)]);
    expect(await lireRevisionsDues('membre-fictif', MAINTENANT)).toHaveLength(2);
    expect(await lire()).toEqual(['cas-2']);
    journal.mockResolvedValue([franchie('carte-une', 8), franchie('carte-deux', 20)]);
    expect(await lire()).toEqual(['cas-1']);
  });

  it('finie depuis moins de sept jours, ou aucune carte finie : aucune question', async () => {
    journal.mockResolvedValue([franchie('carte-une', 20), franchie('carte-deux', 6)]);
    expect(await lire()).toEqual([]);
    journal.mockResolvedValue([]);
    expect(await lire()).toEqual([]);
  });

  it('ses cartes illisibles : aucune question, et la panne est rapportee', async () => {
    journal.mockResolvedValue([franchie('carte-une', 20)]);
    tentatives.mockResolvedValue([ligne('t1', 100)]);
    servies.mockRejectedValue(new TypeError('panne fictive'));
    expect(await lire()).toEqual([]);
    expect(rapporter).toHaveBeenCalledWith('formation.revisions.lues', expect.any(TypeError));
  });
});
