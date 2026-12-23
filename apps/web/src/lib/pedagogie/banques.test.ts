import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The banks read for a page project `{ id, enonce, options, melange }` and nothing else ; the
 * actions read the whole item. Database mocked ; fictive items, video 1000000001, invented texts.
 */

const findUniqueMock = vi.fn();
const groupByMock = vi.fn();
const rapportMock = vi.fn();
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: {
    formationContenu: { findUnique: findUniqueMock },
    learningQuizAttempt: { groupBy: groupByMock },
  },
}));
vi.mock('@/lib/observability', () => ({ reportError: rapportMock, reportWarning: vi.fn() }));

const { FAMILLES_BANQUE, itemsDuTest, lireBanque, lireReserve, questionsDeVisionnage, servable } =
  await import('./banques');

const { graineMelange } = await import('./empreinte');
const { FAMILLES_DE_PIEGE } = await import('./familles-de-piege');

const M = 'independance-education';
const MEMBRE = 'membre-fictif';
const VIDEO = '1000000001';

const item = (
  id: string,
  ancre: { videoId: string; debutMs: number } | null,
  options = ['a', 'b'],
) => ({
  id,
  notionId: `${M}.notion-fictive`,
  claimId: null,
  forme: 'choix',
  enonce: `Énoncé inventé ${id} ?`,
  options,
  reponse: 1,
  explication: `Explication inventée ${id}.`,
  ancre,
  abstention: false,
});

const BANQUE = {
  items: [
    item('item-sans-ancre', null),
    item('item-une-option', { videoId: VIDEO, debutMs: 1000 }, ['seule']),
    item('item-ancre-1', { videoId: VIDEO, debutMs: 2000 }),
    item('item-ancre-2', { videoId: VIDEO, debutMs: 3000 }),
    { ...item('item-autre-module', { videoId: VIDEO, debutMs: 0 }), notionId: 'prop-firms.x' },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  findUniqueMock.mockResolvedValue({ body: BANQUE, retiredAt: null });
  groupByMock.mockResolvedValue([]);
});

describe('banques lues pour une page', () => {
  it('les questions de visionnage sont les items servables ancrés dans la vidéo, dans l ordre', async () => {
    const q = await questionsDeVisionnage(M, VIDEO, MEMBRE);
    expect(q.map((i) => i.id)).toEqual(['item-ancre-1', 'item-ancre-2']);
    expect(q[0]).toEqual({
      id: 'item-ancre-1',
      enonce: 'Énoncé inventé item-ancre-1 ?',
      options: ['a', 'b'],
      melange: { graine: graineMelange(MEMBRE, 'item-ancre-1'), essai: 0 },
    });
    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { family_contentKey: { family: 'banque-questions', contentKey: M } },
      select: { body: true, retiredAt: true },
    });
  });

  it('la projection ne porte que id, enonce, options et melange : jamais la réponse ni l explication', async () => {
    const q = await questionsDeVisionnage(M, VIDEO, MEMBRE);
    const t = await itemsDuTest(M, MEMBRE);
    for (const i of [...q, ...t]) {
      expect(Object.keys(i).sort()).toEqual(['enonce', 'id', 'melange', 'options']);
      expect(Object.keys(i.melange!).sort()).toEqual(['essai', 'graine']);
    }
    expect(JSON.stringify([q, t])).not.toContain(MEMBRE);
    expect(JSON.stringify([q, t])).not.toContain('Explication inventée');
    expect(JSON.stringify([q, t])).not.toContain('"reponse"');
  });

  it('le test lit banque-tests, dans l ordre de la banque, sans item d un autre module', async () => {
    const t = await itemsDuTest(M, MEMBRE);
    expect(findUniqueMock.mock.calls[0]![0]).toMatchObject({
      where: { family_contentKey: { family: 'banque-tests', contentKey: M } },
    });
    expect(t.map((i) => i.id)).toEqual(['item-sans-ancre', 'item-ancre-1', 'item-ancre-2']);
  });

  it('une autre vidéo, une banque absente, retirée ou mal formée ne servent rien', async () => {
    expect(await questionsDeVisionnage(M, '1000000002', MEMBRE)).toEqual([]);
    findUniqueMock.mockResolvedValueOnce(null);
    expect(await itemsDuTest(M, MEMBRE)).toEqual([]);
    findUniqueMock.mockResolvedValueOnce({ body: BANQUE, retiredAt: new Date() });
    expect(await itemsDuTest(M, MEMBRE)).toEqual([]);
    findUniqueMock.mockResolvedValueOnce({ body: { items: [{ id: 'x' }] }, retiredAt: null });
    expect(await questionsDeVisionnage(M, VIDEO, MEMBRE)).toEqual([]);
    // Nothing to serve: his answers are not read.
    expect(groupByMock).not.toHaveBeenCalled();
  });

  it('melange : les réponses déjà gardées de CE membre à chaque question, et les options restent dans l ordre de la banque', async () => {
    groupByMock.mockResolvedValue([{ itemId: 'item-ancre-2', _count: { _all: 3 } }]);
    const q = await questionsDeVisionnage(M, VIDEO, MEMBRE);
    expect(q.map((i) => i.melange!.essai)).toEqual([0, 3]);
    expect(q.map((i) => i.options)).toEqual([
      ['a', 'b'],
      ['a', 'b'],
    ]);
    expect(groupByMock).toHaveBeenCalledWith({
      by: ['itemId'],
      where: { userId: MEMBRE, itemId: { in: ['item-ancre-1', 'item-ancre-2'] } },
      _count: { _all: true },
    });
    const autre = await questionsDeVisionnage(M, VIDEO, 'membre-autre');
    expect(autre[0]!.melange!.graine).not.toBe(q[0]!.melange!.graine);
  });

  it('melange : ses réponses illisibles ne ferment jamais une question ; la panne est dite, sans le membre', async () => {
    groupByMock.mockRejectedValue(new Error(`panne fictive de ${MEMBRE}`));
    const t = await itemsDuTest(M, MEMBRE);
    expect(t.map((i) => i.melange!.essai)).toEqual([0, 0, 0]);
    expect(rapportMock).toHaveBeenCalledTimes(1);
    expect(rapportMock.mock.calls[0]![0]).toBe('formation.melange');
    expect(String(rapportMock.mock.calls[0]![1])).not.toContain(MEMBRE);
  });

  it('les actions lisent l item entier, réponse et explication comprises', async () => {
    const items = await lireBanque('banque-questions', M);
    expect(items[0]).toMatchObject({
      reponse: 1,
      explication: 'Explication inventée item-sans-ancre.',
    });
  });

  it('un item ancré dans une vidéo archivée du module n est jamais servi', async () => {
    const { moduleParcours } = await import('./parcours');
    const archivee = moduleParcours('prop-firms').videos.find((v) => v.role === 'archivee')!;
    const p = (id: string, ancre: { videoId: string; debutMs: number } | null) => ({
      ...item(id, ancre, ['a', 'b', 'c']),
      notionId: 'prop-firms.notion-fictive',
    });
    findUniqueMock.mockResolvedValueOnce({
      body: {
        items: [
          p('item-sur-archivee', { videoId: archivee.vimeoId, debutMs: 1000 }),
          p('item-sans-ancre-3', null),
        ],
      },
      retiredAt: null,
    });
    expect((await lireBanque('banque-tests', 'prop-firms')).map((i) => i.id)).toEqual([
      'item-sans-ancre-3',
    ]);
  });
});

describe('la réserve de cas : les révisions, puis les passages suivants d une épreuve', () => {
  const casDe = (id: string) => ({
    ...item(id, { videoId: VIDEO, debutMs: 1000 }, ['a', 'b', 'c']),
    difficulte: 2,
    pieges: ['croit-le-premier', null, 'croit-le-dernier'],
  });
  const parFamille = (cas: unknown) =>
    findUniqueMock.mockImplementation(
      async (a: { where: { family_contentKey: { family: string } } }) => ({
        body: a.where.family_contentKey.family === 'banque-cas' ? cas : BANQUE,
        retiredAt: null,
      }),
    );
  const famillesLues = () =>
    findUniqueMock.mock.calls.map(
      (c) =>
        (c[0] as { where: { family_contentKey: { family: string } } }).where.family_contentKey
          .family,
    );

  it('un cas n entre jamais au test de fin ni aux questions après la vidéo, même ancré dans elle', async () => {
    parFamille({ items: [casDe('cas-1')] });
    const ids = [
      ...(await itemsDuTest(M, MEMBRE)),
      ...(await questionsDeVisionnage(M, VIDEO, MEMBRE)),
    ].map((i) => i.id);
    expect(ids).toContain('item-ancre-1');
    expect(ids).not.toContain('cas-1');
    expect(famillesLues()).not.toContain('banque-cas');
    // Witness: the reviews do read it.
    expect((await lireReserve(M)).map((i) => i.id)).toEqual(['cas-1']);
    expect(famillesLues()).toContain('banque-cas');
  });

  // A case is read by the reviews and, for a module with an exam, by a passage after the first. What must stay true of it is
  // played in epreuve/attaques.test.ts (never in a first passage ; none in the check nor the end of a module without an exam)
  // and above (never in the test, nor after the video). Here, every road to the reserve has a name: a file that takes one, by
  // its own reader or through the exam, is added to this list by hand, or this test fails.
  it('les chemins vers la réserve sont comptés : les révisions, et les trois appelants de l épreuve', () => {
    const racine = fileURLToPath(new URL('../..', import.meta.url));
    const sources = readdirSync(racine, { recursive: true, encoding: 'utf8' })
      .map((f) => f.replaceAll('\\', '/'))
      .filter((f) => /\.tsx?$/.test(f) && !/\.test(-aide)?\.tsx?$/.test(f))
      .map((f) => [f, readFileSync(`${racine}/${f}`, 'utf8')] as const);
    const nomment = (nom: string) =>
      sources.flatMap(([f, texte]) => (texte.includes(nom) ? [f] : [])).sort();
    expect(nomment('lireReserve')).toEqual([
      'lib/pedagogie/banques.ts',
      'lib/pedagogie/epreuve/reserve.ts',
      'lib/pedagogie/revisions-lecture.ts',
    ]);
    expect(nomment('casDeLEpreuve')).toEqual([
      // The check judges the series the server drew, no other (`reserve: true`).
      'lib/pedagogie/controle-lecture.ts',
      // The draw of a passage after the first.
      'lib/pedagogie/epreuve/questions.ts',
      'lib/pedagogie/epreuve/reserve.ts',
      // The corrections of that series, after its last act.
      'lib/pedagogie/fin-du-module.ts',
    ]);
  });

  it('un cas est lu entier pour les révisions : sa difficulté, ses pièges, sa réponse', async () => {
    parFamille({ items: [casDe('cas-1')] });
    expect(await lireReserve(M)).toMatchObject([
      { id: 'cas-1', difficulte: 2, pieges: ['croit-le-premier', null, 'croit-le-dernier'] },
    ]);
  });

  it('la famille de chaque piège se lit ; mal formée, elle tombe et le cas reste posé', async () => {
    const familles = ['force', null, 'savoir'];
    parFamille({ items: [{ ...casDe('cas-1'), familles }] });
    expect(await lireReserve(M)).toMatchObject([{ id: 'cas-1', familles }]);
    parFamille({ items: [{ ...casDe('cas-1'), familles: ['inconnue', null, 'force'] }] });
    const [cas] = await lireReserve(M);
    expect(cas).toMatchObject({ id: 'cas-1' });
    expect(cas?.familles).toBeUndefined();
  });

  it('une réserve absente, retirée, vide ou mal formée se lit vide', async () => {
    findUniqueMock.mockResolvedValueOnce(null);
    expect(await lireReserve(M)).toEqual([]);
    findUniqueMock.mockResolvedValueOnce({
      body: { items: [casDe('cas-1')] },
      retiredAt: new Date(),
    });
    expect(await lireReserve(M)).toEqual([]);
    for (const items of [
      [],
      [{ ...casDe('cas-1'), pieges: ['croit-le-premier', null] }],
      [{ ...casDe('cas-1'), difficulte: 0 }],
      [item('cas-sans-pieges', null, ['a', 'b', 'c'])],
    ]) {
      parFamille({ items });
      expect(await lireReserve(M), JSON.stringify(items)).toEqual([]);
    }
  });

  it('les familles de pièges de l app sont exactement celles du schéma du chargeur', () => {
    const url = new URL(
      '../../../../../scripts/pedagogie/schemas/banque-cas.schema.json',
      import.meta.url,
    );
    const schema = JSON.parse(readFileSync(url, 'utf8')) as {
      properties: {
        items: { items: { properties: { familles: { items: { enum: (string | null)[] } } } } };
      };
    };
    expect(schema.properties.items.items.properties.familles.items.enum).toEqual([
      ...FAMILLES_DE_PIEGE,
      null,
    ]);
  });

  it('les familles de banque de l app sont exactement celles du chargeur', async () => {
    const url = new URL('../../../../../scripts/pedagogie/chargeur.mjs', import.meta.url).href;
    const { FAMILLES } = (await import(/* @vite-ignore */ url)) as {
      FAMILLES: { famille: string }[];
    };
    const duChargeur = FAMILLES.map((f) => f.famille).filter((f) => f.startsWith('banque-'));
    expect([...FAMILLES_BANQUE].sort()).toEqual(duChargeur.sort());
  });
});

describe('le chargeur juge la réserve de cas', () => {
  type Chargeur = {
    construire: (
      src: { commit: string; noms: string[]; lire: (nom: string) => string },
      portee: null,
    ) => { refus: string[]; contenus: { family: string; content_key: string }[] };
  };
  const MC = 'prop-firms';
  const CHEMIN = `banques/cas/${MC}.json`;
  const casC = (k: number, o: Record<string, unknown> = {}) => ({
    id: `cas-${k}`,
    notionId: `${MC}.notion-fictive`,
    claimId: null,
    forme: 'qcm',
    enonce: `Énoncé inventé ${k}`,
    options: ['a', 'b', 'c'],
    reponse: 1,
    explication: 'Explication inventée.',
    ancre: null,
    abstention: false,
    difficulte: 1,
    pieges: ['croit-le-premier', null, 'croit-le-dernier'],
    ...o,
  });
  const question = (id: string) => {
    const { difficulte: _d, pieges: _p, ...q } = casC(0);
    return { ...q, id };
  };
  const charger = async (items: unknown[], autres: Record<string, unknown> = {}) => {
    const url = new URL('../../../../../scripts/pedagogie/chargeur.mjs', import.meta.url).href;
    const C = (await import(/* @vite-ignore */ url)) as Chargeur;
    const depot: Record<string, unknown> = {
      // The card carries the notion of the cases: without it, no review would ever ask them.
      [`cours/${MC}/carte-fictive.md`]: `---\nnotions: [${MC}.notion-fictive]\n---\nTexte inventé.\n`,
      [CHEMIN]: { items },
      ...autres,
    };
    const lire = (nom: string) => {
      const v = depot[nom];
      return typeof v === 'string' ? v : JSON.stringify(v);
    };
    const source = {
      commit: 'racine-fictive',
      noms: Object.keys(depot),
      lire,
      octets: (nom: string) => Buffer.from(lire(nom)),
    };
    return C.construire(source, null);
  };
  const refus = async (items: unknown[], autres?: Record<string, unknown>) =>
    (await charger(items, autres)).refus;

  it('une réserve saine se charge, sous sa famille et son module', async () => {
    const lot = await charger([casC(1), casC(2)]);
    expect(lot.refus).toEqual([]);
    expect(lot.contenus).toContainEqual(
      expect.objectContaining({ family: 'banque-cas', content_key: MC }),
    );
  });

  it('une réserve vide se charge, même dans un module à cartes : les révisions posent les autres questions', async () => {
    expect(await refus([])).toEqual([]);
  });

  it('une difficulté hors de 1 à 3, un code mal écrit ou absent sont hors schéma', async () => {
    for (const o of [
      { difficulte: 4 },
      { difficulte: 0 },
      { pieges: ['Une phrase', null, 'croit-le-dernier'] },
      { pieges: ['croit_le_premier', null, 'croit-le-dernier'] },
      { pieges: undefined },
      { difficulte: undefined },
    ])
      expect(await refus([casC(1, o)]), JSON.stringify(o)).toEqual([
        `banque-cas ${CHEMIN} hors-schema`,
      ]);
  });

  it('des pièges trop courts, vides ailleurs qu à la bonne réponse ou posés sur elle : pieges-mal-ranges', async () => {
    for (const pieges of [
      ['croit-le-premier', null],
      ['croit-le-premier', null, null],
      [null, 'croit-le-second', 'croit-le-dernier'],
      ['croit-le-premier', 'croit-le-second', 'croit-le-dernier'],
    ])
      expect(await refus([casC(1), casC(2, { pieges })]), JSON.stringify(pieges)).toEqual([
        `banque-cas ${CHEMIN} pieges-mal-ranges`,
      ]);
  });

  it('un cas qu aucune révision ne poserait est refusé : cas-jamais-servi', async () => {
    const deux = { options: ['a', 'b'], pieges: ['croit-le-premier', null] };
    for (const o of [deux, { notionId: 'sites-importants.notion-fictive' }])
      expect(await refus([casC(1), casC(2, o)]), JSON.stringify(o)).toEqual([
        `banque-cas ${MC} cas-jamais-servi`,
      ]);
  });

  it('un identifiant de cas déjà pris par une autre banque du module est refusé', async () => {
    const r = await refus([casC(1)], {
      [`banques/questions/${MC}.json`]: { items: [question('cas-1')] },
    });
    expect([...r].sort()).toEqual([
      `banque-cas ${MC} id-dans-deux-banques`,
      `banque-questions ${MC} id-dans-deux-banques`,
    ]);
  });

  it('deux cas du même identifiant, ou deux options pareilles, sont refusés comme dans toute banque', async () => {
    expect(await refus([casC(1), casC(1)])).toEqual([`banque-cas ${MC} id-en-double`]);
    expect(await refus([casC(1, { options: ['a', 'b', 'b '] })])).toEqual([
      `banque-cas ${CHEMIN} option-en-double`,
    ]);
  });
});

describe('servable : une seule règle, dans banques.ts et dans le chargeur', () => {
  it('le chargeur compte servi exactement ce que la page sert, pour chaque nombre d options', async () => {
    // The loader keeps its own copy of the rule (scripts/pedagogie/chargeur.mjs, `servable`): it
    // refuses a bank whose served count is wrong, so a drift between the two copies would let a bank
    // pass the loader and serve nothing. A computed URL, never a literal: tsc does not type the .mjs.
    const url = new URL('../../../../../scripts/pedagogie/chargeur.mjs', import.meta.url).href;
    const chargeur = (await import(/* @vite-ignore */ url)) as {
      servable: (i: unknown) => boolean;
    };
    for (const options of [[], ['seule'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd', 'e']]) {
      const i = item(`item-${options.length}-options`, null, options) as Parameters<
        typeof servable
      >[0];
      expect(servable(i), `${options.length} options`).toBe(options.length >= 2);
      expect(chargeur.servable(i), `${options.length} options`).toBe(servable(i));
    }
  });
});

describe('le chargeur refuse une banque fautive', () => {
  // In memory, as the loader's own bench builds a deposit (scripts/pedagogie/test/chargeur-statut.test.mjs): one
  // fictive card so the module serves something, fictive items with invented texts, no base, no spawn.
  type Chargeur = {
    construire: (
      src: { commit: string; noms: string[]; lire: (nom: string) => string },
      portee: null,
    ) => { refus: string[] };
  };
  const MB = 'prop-firms';
  const itemB = (k: number, options: unknown[] = ['a', 'b'], reponse: unknown = 0) => ({
    id: `b-${k}`,
    notionId: `${MB}.notion-fictive`,
    claimId: null,
    forme: 'qcm',
    enonce: `Énoncé inventé ${k}`,
    options,
    reponse,
    explication: 'Explication inventée.',
    ancre: null,
    abstention: false,
  });
  const refus = async (items: unknown[]) => {
    const url = new URL('../../../../../scripts/pedagogie/chargeur.mjs', import.meta.url).href;
    const C = (await import(/* @vite-ignore */ url)) as Chargeur;
    const depot: Record<string, unknown> = {
      [`cours/${MB}/carte-fictive.md`]: 'Texte inventé.\n',
      [`banques/questions/${MB}.json`]: { items },
    };
    const lire = (nom: string) => {
      const v = depot[nom];
      return typeof v === 'string' ? v : JSON.stringify(v);
    };
    const source = {
      commit: 'racine-fictive',
      noms: Object.keys(depot),
      lire,
      octets: (nom: string) => Buffer.from(lire(nom)),
    };
    return C.construire(source, null).refus;
  };
  // A bank refused as a file is named by its path, as every file-level reason of the loader (hors-schema...).
  const refusee = (raison: string) => [`banque-questions banques/questions/${MB}.json ${raison}`];

  it('deux options du même texte, à un espace près, sont refusées : option-en-double', async () => {
    expect(await refus([itemB(1), itemB(2, ['oui', 'non', 'oui'])])).toEqual(
      refusee('option-en-double'),
    );
    expect(await refus([itemB(1, [' oui', 'oui ', 'non'])])).toEqual(refusee('option-en-double'));
    expect(await refus([itemB(1), itemB(2, ['oui', 'non', 'peut-être'])])).toEqual([]);
  });

  it('une bonne réponse qui ne nomme aucune option, lue comme l action la lit, est refusée : reponse-hors-options', async () => {
    for (const reponse of [2, -1, 'c', 'A', [], [0, 5], [1, 1]])
      expect(
        await refus([itemB(1), itemB(2, ['a', 'b'], reponse)]),
        JSON.stringify(reponse),
      ).toEqual(refusee('reponse-hors-options'));
    // By its rank, by its text, two options at once ; an item that serves nothing keeps the one rule of the served.
    const saines = [itemB(1), itemB(2, ['a', 'b', 'c'], 'c'), itemB(3, ['a', 'b', 'c'], [0, 'c'])];
    expect(await refus([...saines, itemB(4, ['a'], 3)])).toEqual([]);
  });

  // Restes 3 (CHIFFRES-1): the rule judges every item of two options or more, served today or not. The base keeps the
  // whole bank and `lireBanque` filters at the read, by parcours.ts: a video taken out of the archive would otherwise
  // serve, with no reload, an item nothing ever judged. The archived video is READ in parcours.ts, never copied.
  it('un item fautif que l app ne sert pas aujourd hui (ancré dans une vidéo archivée) fait refuser la banque quand même', async () => {
    const { moduleParcours } = await import('./parcours');
    const archivee = moduleParcours(MB).videos.find((v) => v.role === 'archivee')!;
    const ancre = { videoId: archivee.vimeoId, debutMs: 1000 };
    expect(await refus([itemB(1), { ...itemB(2), ancre }])).toEqual([]);
    expect(await refus([itemB(1), { ...itemB(2, ['a', 'b'], 5), ancre }])).toEqual(
      refusee('reponse-hors-options'),
    );
    expect(await refus([itemB(1), { ...itemB(2, ['a', 'a ']), ancre }])).toEqual(
      refusee('option-en-double'),
    );
  });
});
