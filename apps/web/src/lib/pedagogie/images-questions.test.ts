import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The image of a question, read on the server. Fictive items and cards, a few bytes that say the size of an
 * image, never a real one ; the video ids are read in parcours.ts. Judged here: what reaches a page, and what happens
 * when the image cannot be drawn.
 */
const { findUnique, groupBy, findMany, findFirst, cartesServies, rapporterErreur } = vi.hoisted(
  () => ({
    findUnique: vi.fn(),
    groupBy: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    cartesServies: vi.fn(),
    rapporterErreur: vi.fn(),
  }),
);
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: {
    // A version never seen twice: each test reads its own bank, nothing is kept from the one before.
    $queryRaw: async () => [{ empreinte: crypto.randomUUID() }],
    formationContenu: { findUnique },
    learningQuizAttempt: { groupBy, findMany, findFirst },
  },
}));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur }));
vi.mock('@/lib/pedagogie/faits', () => ({
  refusAdaptationDe: async () => false,
  lireJournal: async () => [],
}));
vi.mock('@/lib/pedagogie/controle-lecture', () => ({ lireRappelsDuControle: async () => [] }));

import { itemsDeLAvantTest, itemsDuTest, lireBanque, questionsDeVisionnage } from './banques';
import { empreinteItem } from './empreinte';
import { correctionsDuDernierTest } from './fin-du-module';
import { lireCarte } from './lecon/schema';
import { moduleParcours, PUBLICATION, type ModuleId } from './parcours';
import { lireRevisionsDues } from './revisions-lecture';

const M = 'independance-education';
const MEMBRE = 'membre-fictif';
const VIDEO = moduleParcours(M).videos[0]!.vimeoId;
const VIDEO_FERMEE = moduleParcours('comprehension-de-marche').videos[0]!.vimeoId;
const LA = `${VIDEO}_591`;
const ABSENTE = `${VIDEO}_9`;

const item = (id: string, image?: string, plus: Record<string, unknown> = {}) => ({
  id,
  notionId: `${M}.notion-fictive`,
  claimId: null,
  forme: 'qcm',
  enonce: `Enonce fictif ${id}`,
  options: ['Option fictive 0', 'Bonne option secrete', 'Option fictive 2'],
  reponse: 1,
  explication: 'Explication secrete.',
  ancre: { videoId: VIDEO, debutMs: 30_000 },
  abstention: false,
  ...(image ? { image } : {}),
  ...plus,
});
const carte = (...blocs: string[]) => [
  { lecon: { carte: 'carte-fictive', notions: [], noeuds: lireCarte(blocs.join('\n\n')) } },
];
const bloc = (id: string, legende = 'Une legende fictive.') =>
  `::: capture id=${id} source=tradingview\n${legende}\n:::`;
const banques = (
  b: Partial<Record<'banque-questions' | 'banque-tests' | 'banque-cas', unknown[]>>,
) =>
  findUnique.mockImplementation(
    async (a: { where: { family_contentKey: { family: string; contentKey: string } } }) => {
      const k = a.where.family_contentKey;
      const items = b[k.family as 'banque-tests'];
      return items && k.contentKey === M ? { body: { items }, retiredAt: null } : null;
    },
  );
const raisons = () => rapporterErreur.mock.calls.map((c) => `${c[0]} ${(c[1] as Error).name}`);

let racine = '';
beforeAll(() => {
  racine = fs.mkdtempSync(path.join(os.tmpdir(), 'images-fictives-'));
  // A lossy WebP that says 1600 x 526, and nothing more: no image of anyone.
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(22, 4);
  b.write('WEBPVP8 ', 8, 'latin1');
  b.writeUIntBE(0x9d012a, 23, 3);
  b.writeUInt16LE(1600, 26);
  b.writeUInt16LE(526, 28);
  for (const [video, id] of [
    [VIDEO, LA],
    [VIDEO_FERMEE, `${VIDEO_FERMEE}_1`],
  ] as const) {
    fs.mkdirSync(path.join(racine, 'captures', video), { recursive: true });
    fs.writeFileSync(path.join(racine, 'captures', video, `${id}.webp`), b);
  }
});
afterAll(() => {
  vi.unstubAllEnvs();
  fs.rmSync(racine, { recursive: true, force: true });
});
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('PEDAGOGIE_MEDIA_RACINE', racine);
  groupBy.mockResolvedValue([]);
  findMany.mockResolvedValue([]);
  findFirst.mockResolvedValue(null);
  cartesServies.mockResolvedValue(carte(bloc(LA)));
});

describe('l image d une question, lue par le serveur', () => {
  it('elle porte l adresse privee, la taille et la legende de sa carte, sans ses minutes', async () => {
    cartesServies.mockResolvedValue(
      carte(bloc(LA, `Une hausse fictive [${VIDEO} 09:14] en marches.`)),
    );
    banques({ 'banque-tests': [item('t-1', LA)] });
    const [servi] = await itemsDuTest(M, MEMBRE);
    expect(servi!.image).toEqual({
      src: `/api/media-pedagogie/captures/${VIDEO}/${LA}.webp`,
      largeur: 1600,
      hauteur: 526,
      legende: 'Une hausse fictive en marches.',
    });
    expect(cartesServies).toHaveBeenCalledWith(M);
    expect(raisons()).toEqual([]);
  });

  it('rien de la reponse ne part avec elle, au test comme a la video', async () => {
    banques({ 'banque-tests': [item('t-1', LA)], 'banque-questions': [item('q-1', LA)] });
    const servis = [
      ...(await itemsDuTest(M, MEMBRE)),
      ...(await questionsDeVisionnage(M, VIDEO, MEMBRE)),
    ];
    expect(servis.map((i) => i.id)).toEqual(['t-1', 'q-1']);
    for (const i of servis) {
      expect(Object.keys(i).sort()).toEqual(['enonce', 'id', 'image', 'melange', 'options']);
      expect(Object.keys(i.image!).sort()).toEqual(['hauteur', 'largeur', 'legende', 'src']);
    }
    for (const mot of ['"reponse"', 'secrete.', 'imageFacultative', 'debutMs'])
      expect(JSON.stringify(servis)).not.toContain(mot);
  });

  it('aucune image nommee : aucune carte n est lue et la projection est celle d avant', async () => {
    banques({ 'banque-tests': [item('t-1')] });
    const [servi] = await itemsDuTest(M, MEMBRE);
    expect(Object.keys(servi!).sort()).toEqual(['enonce', 'id', 'melange', 'options']);
    expect(cartesServies).not.toHaveBeenCalled();
    expect(raisons()).toEqual([]);
  });

  it('une image absente du disque : sa question n est pas posee, les autres le sont, et l absence est dite', async () => {
    cartesServies.mockResolvedValue(carte(bloc(LA), bloc(ABSENTE)));
    banques({
      'banque-tests': [item('t-1', LA), item('t-2', ABSENTE), item('t-3')],
      'banque-questions': [item('q-1', ABSENTE), item('q-2')],
    });
    expect((await itemsDuTest(M, MEMBRE)).map((i) => i.id)).toEqual(['t-1', 't-3']);
    expect((await questionsDeVisionnage(M, VIDEO, MEMBRE)).map((i) => i.id)).toEqual(['q-2']);
    expect(raisons()).toEqual([
      'formation.captures CaptureIntrouvableError',
      'formation.captures CaptureIntrouvableError',
    ]);
  });

  it('son auteur dit que l enonce tient seul : posee sans image, et l absence est dite quand meme', async () => {
    cartesServies.mockResolvedValue(carte(bloc(ABSENTE)));
    banques({ 'banque-tests': [item('t-1', ABSENTE, { imageFacultative: true })] });
    const [servi] = await itemsDuTest(M, MEMBRE);
    expect(Object.keys(servi!).sort()).toEqual(['enonce', 'id', 'melange', 'options']);
    expect(raisons()).toEqual(['formation.captures CaptureIntrouvableError']);
  });

  it('son auteur dit que l enonce tient seul, et l image est la : sa reponse ne l attendra pas', async () => {
    banques({ 'banque-tests': [item('t-1', LA, { imageFacultative: true }), item('t-2', LA)] });
    const [seul, lu] = await itemsDuTest(M, MEMBRE);
    expect(seul!.imageFacultative).toBe(true);
    expect(seul!.image!.src).toBe(lu!.image!.src);
    expect(lu!.imageFacultative).toBeUndefined();
  });

  it('une capture qu aucune carte du module ne porte, ou sans legende, n est jamais servie, et c est dit', async () => {
    banques({ 'banque-tests': [item('t-1', LA)] });
    for (const cartes of [carte('Un texte fictif.'), carte(bloc(LA, ''))]) {
      rapporterErreur.mockClear();
      cartesServies.mockResolvedValue(cartes);
      expect(await itemsDuTest(M, MEMBRE)).toEqual([]);
      expect(raisons()).toEqual(['formation.images ImageHorsModuleError']);
    }
  });

  it('la video d un module qui n est pas publie : son image n est jamais servie', async () => {
    cartesServies.mockResolvedValue(carte(bloc(`${VIDEO_FERMEE}_1`)));
    banques({ 'banque-tests': [item('t-1', `${VIDEO_FERMEE}_1`), item('t-2')] });
    expect((await itemsDuTest(M, MEMBRE)).map((i) => i.id)).toEqual(['t-2']);
    expect(raisons()).toEqual(['formation.captures CaptureNonPublieeError']);
  });

  it('des cartes illisibles : les questions sans image restent posees, et la panne est dite', async () => {
    cartesServies.mockRejectedValue(new Error('panne fictive'));
    banques({ 'banque-tests': [item('t-1', LA), item('t-2')] });
    expect((await itemsDuTest(M, MEMBRE)).map((i) => i.id)).toEqual(['t-2']);
    expect(raisons()).toEqual(['formation.images Error']);
  });
});

describe('l image d une question, dans les revisions et les corrections', () => {
  const MAINTENANT = new Date('2026-01-20T12:00:00Z');
  /** A miss of two days ago on the notion: its question comes back. */
  const ratee = {
    itemId: 't-0',
    notionId: `${M}.notion-fictive`,
    seriesId: 'serie-fictive',
    reussie: false,
    binaire: false,
    contexteNeuf: false,
    ordre: 0,
    answeredAt: new Date(MAINTENANT.getTime() - 48 * 3_600_000),
    choix: ['Option fictive 0'],
    certitude: null,
    piege: null,
  };
  const cas = (id: string, image?: string) =>
    item(id, image, { ancre: null, difficulte: 1, pieges: ['idee-a', null, 'idee-b'] });
  const dues = async (reserve: unknown[]) => {
    findMany.mockResolvedValue([ratee]);
    banques({ 'banque-tests': [item('t-0')], 'banque-cas': reserve });
    return await lireRevisionsDues(MEMBRE, MAINTENANT);
  };

  it('une revision porte l image de sa question', async () => {
    const [due] = await dues([cas('c-1', LA)]);
    expect(due!.itemId).toBe('c-1');
    expect(due!.image!.src).toBe(`/api/media-pedagogie/captures/${VIDEO}/${LA}.webp`);
  });

  it('une revision ne pose jamais une question sans son image : une autre de la notion prend sa place', async () => {
    cartesServies.mockResolvedValue(carte(bloc(ABSENTE)));
    const [due] = await dues([cas('c-1', ABSENTE), cas('c-2')]);
    expect(due!.itemId).toBe('c-2');
    expect(due!.image).toBeUndefined();
    expect(raisons()).toContain('formation.captures CaptureIntrouvableError');
  });

  it('une image perdue ne fait pas sortir une question du test avant le test', async () => {
    const posees = async () => {
      banques({ 'banque-tests': [item('t-0')], 'banque-cas': [cas('c-1', LA)] });
      findMany.mockResolvedValue([
        {
          ...ratee,
          itemId: 'c-1',
          seriesId: 'revision.fictive',
          answeredAt: new Date(MAINTENANT.getTime() - 240 * 3_600_000),
        },
      ]);
      return (await lireRevisionsDues(MEMBRE, MAINTENANT)).map((d) => d.itemId);
    };
    expect(await posees()).toEqual(['c-1']);
    cartesServies.mockResolvedValue([]);
    expect(await posees()).toEqual([]);
  });

  it('la question d un module ne montre jamais la capture d un autre', async () => {
    const N: ModuleId = 'comprehension-de-marche';
    const publies = PUBLICATION as unknown as Set<ModuleId>;
    const deja = publies.has(N);
    publies.add(N);
    try {
      cartesServies.mockImplementation(async (m: string) => (m === M ? carte(bloc(LA)) : []));
      const ailleurs = item('b-1', LA, { notionId: `${N}.notion-fictive` });
      findUnique.mockImplementation(
        async (a: { where: { family_contentKey: { family: string; contentKey: string } } }) => {
          const k = a.where.family_contentKey;
          if (k.family !== 'banque-tests') return null;
          const items =
            k.contentKey === M ? [item('t-1', LA)] : k.contentKey === N ? [ailleurs] : [];
          return { body: { items }, retiredAt: null };
        },
      );
      const revient = async (itemId: string, notionId: string) => {
        findMany.mockResolvedValue([
          {
            ...ratee,
            itemId,
            notionId,
            answeredAt: new Date(MAINTENANT.getTime() - 240 * 3_600_000),
          },
        ]);
        return (await lireRevisionsDues(MEMBRE, MAINTENANT)).map((d) => d.image?.src);
      };
      expect(await revient('t-1', ratee.notionId)).toEqual([
        `/api/media-pedagogie/captures/${VIDEO}/${LA}.webp`,
      ]);
      expect(await revient('b-1', ailleurs.notionId)).toEqual([]);
    } finally {
      if (!deja) publies.delete(N);
    }
  });

  it('une correction du test revient avec l image de sa question', async () => {
    banques({ 'banque-tests': [item('t-1', LA), item('t-2')] });
    findFirst.mockResolvedValue({ seriesId: 'serie-fictive' });
    findMany.mockResolvedValue(
      ['t-1', 't-2'].map((itemId) => ({
        itemId,
        reussie: false,
        attemptKey: `cle-${itemId}`,
        certitude: null,
      })),
    );
    const corrections = await correctionsDuDernierTest(MEMBRE, M);
    expect(corrections.map((c) => c.image?.src)).toEqual([
      `/api/media-pedagogie/captures/${VIDEO}/${LA}.webp`,
      undefined,
    ]);
  });

  it('l empreinte : une autre image est une autre question, sans image elle ne change pas', () => {
    const q = { enonce: 'Enonce fictif', options: ['a', 'b'], reponse: 1 };
    const avant = createHash('sha256')
      .update('{"enonce":"Enonce fictif","options":["a","b"],"reponse":1}', 'utf8')
      .digest('hex');
    expect(empreinteItem(q)).toBe(avant);
    expect(empreinteItem({ ...q, image: LA })).not.toBe(avant);
    expect(empreinteItem({ ...q, image: LA })).not.toBe(empreinteItem({ ...q, image: ABSENTE }));
  });
});

describe('le graphique d une question', () => {
  const BOUGIES =
    '@bougies 100,130,90,120 120,160,110,150 150,190,145,180 180,220,170,210 210,260,200,250 ' +
    '250,255,205,215 215,220,175,180 180,190,140,150 150,155,110,120 120,125,95,100';
  const attributs = { id: 'nom-secret.', paire: 'EURUSD', unite: 'H4', prix: 'video' };
  const juste = { graphique: { attributs, lignes: [BOUGIES, `Vois [${VIDEO} 09:14] la fin.`] } };
  const faux = { graphique: { attributs, lignes: [BOUGIES, '@cercle 4'] } };

  it('il part entier, sans le nom de son auteur, sans minute, et sans rien de la reponse', async () => {
    banques({
      'banque-tests': [item('t-1', undefined, juste)],
      'banque-questions': [item('q-1', undefined, juste)],
    });
    const servis = [
      ...(await itemsDuTest(M, MEMBRE)),
      ...(await questionsDeVisionnage(M, VIDEO, MEMBRE)),
    ];
    expect(servis.map((i) => i.id)).toEqual(['t-1', 'q-1']);
    for (const i of servis) {
      expect(Object.keys(i).sort()).toEqual(['enonce', 'graphique', 'id', 'melange', 'options']);
      expect(i.graphique!.texte).toBe(`${BOUGIES}\nVois la fin.`);
      expect(i.graphique!.attributs).toMatchObject({ paire: 'EURUSD', unite: 'H4' });
    }
    for (const mot of ['"reponse"', 'secrete.', 'nom-secret', 'debutMs', '09:14'])
      expect(JSON.stringify(servis)).not.toContain(mot);
    expect(cartesServies).not.toHaveBeenCalled();
    expect(raisons()).toEqual([]);
  });

  it('un graphique qui ne se lit pas : sa question n existe plus pour personne, les autres restent, et c est dit', async () => {
    banques({
      'banque-tests': [
        item('t-1', undefined, faux),
        item('t-2', undefined, { graphique: null }),
        item('t-3'),
      ],
      'banque-questions': [item('q-1', undefined, faux), item('q-2')],
    });
    expect((await itemsDuTest(M, MEMBRE)).map((i) => i.id)).toEqual(['t-3']);
    expect((await questionsDeVisionnage(M, VIDEO, MEMBRE)).map((i) => i.id)).toEqual(['q-2']);
    // The actions read the same list: the series of the test never waits for it.
    expect((await lireBanque('banque-tests', M)).map((i) => i.id)).toEqual(['t-3']);
    expect(new Set(raisons())).toEqual(new Set(['formation.graphiques GraphiqueIllisibleError']));
  });

  it('les premieres questions d un module n en dessinent pas : une question qui en a un les retire toutes', async () => {
    banques({ 'banque-tests': [item('t-1', undefined, juste), item('t-2')] });
    const items = await lireBanque('banque-tests', M);
    expect(await itemsDeLAvantTest(M, MEMBRE, items)).toEqual([]);
    expect(await itemsDeLAvantTest(M, MEMBRE, items.slice(1))).toHaveLength(1);
  });

  it('une revision le porte ; un cas dont le graphique ne se lit pas laisse sa place a un autre', async () => {
    const cas = (id: string, plus: object) =>
      item(id, undefined, {
        ancre: null,
        difficulte: 1,
        pieges: ['idee-a', null, 'idee-b'],
        ...plus,
      });
    const jour = new Date('2026-01-20T12:00:00Z');
    findMany.mockResolvedValue([
      {
        itemId: 't-0',
        notionId: `${M}.notion-fictive`,
        seriesId: 'serie-fictive',
        reussie: false,
        binaire: false,
        contexteNeuf: false,
        ordre: 0,
        answeredAt: new Date(jour.getTime() - 48 * 3_600_000),
        choix: ['Option fictive 0'],
        certitude: null,
        piege: null,
      },
    ]);
    banques({ 'banque-tests': [item('t-0')], 'banque-cas': [cas('c-1', faux), cas('c-2', juste)] });
    const [due] = await lireRevisionsDues(MEMBRE, jour);
    expect(due!.itemId).toBe('c-2');
    expect(due!.item.graphique!.texte).toContain('@bougies');
  });

  it('une correction du test revient avec lui', async () => {
    banques({ 'banque-tests': [item('t-1', undefined, juste), item('t-2')] });
    findFirst.mockResolvedValue({ seriesId: 'serie-fictive' });
    findMany.mockResolvedValue(
      ['t-1', 't-2'].map((itemId) => ({
        itemId,
        reussie: true,
        attemptKey: `cle-${itemId}`,
        certitude: null,
      })),
    );
    const corrections = await correctionsDuDernierTest(MEMBRE, M);
    expect(corrections.map((c) => c.graphique?.texte.includes('Vois la fin.'))).toEqual([
      true,
      undefined,
    ]);
  });

  it('l empreinte : le meme enonce sur un autre graphique est une autre question', () => {
    const q = { enonce: 'Enonce fictif', options: ['a', 'b'], reponse: 1 };
    const g = (texte: string) => ({ ...q, graphique: { attributs: {}, texte } });
    expect(empreinteItem(g('un'))).not.toBe(empreinteItem(q));
    expect(empreinteItem(g('un'))).not.toBe(empreinteItem(g('deux')));
  });
});
