import { describe, expect, it } from 'vitest';

import { dimensionsWebp } from './captures';
import { moduleParcours } from './parcours';

/**
 * What the loader accepts of the image of a question, and of its chart. In memory, as the loader's own bench builds a deposit:
 * fictive cards, items and file names, no base, no spawn.
 */
type Chargeur = {
  construire: (
    src: {
      commit: string;
      noms: string[];
      lire: (nom: string) => string;
      octets: (nom: string) => Buffer;
    },
    portee: null,
  ) => { refus: string[] };
  estWebp: (b: Buffer) => boolean;
  questionsDe: (src: {
    commit: string;
    noms: string[];
    lire: (nom: string) => string;
  }) => Map<string, string>;
  nomsRepris: (
    questions: Map<string, string>,
    chargements: { commit: string; portee: string | null; questions: Map<string, string> }[],
  ) => string[];
};
const M = 'prop-firms';
const AUTRE = 'comprehension-de-marche';
const ID = '1000000001_591';
const FICHIER = `captures/1000000001/${ID}.webp`;
const bloc = (legende = 'Une legende fictive.', id = ID) =>
  `::: capture id=${id} source=tradingview\n${legende}\n:::\n`;
/** The first bytes of a WebP of 1600 x 526 in each of its three forms, and nothing more: no image of anyone. */
const webp = (forme: 'VP8X' | 'VP8L' | 'VP8 ' = 'VP8 ') => {
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(22, 4);
  b.write(`WEBP${forme}`, 8, 'latin1');
  if (forme === 'VP8X') {
    b.writeUIntLE(1599, 24, 3);
    b.writeUIntLE(525, 27, 3);
  } else if (forme === 'VP8L') {
    b[20] = 0x2f;
    b.writeUInt32LE(1599 | (525 << 14), 21);
  } else {
    b.writeUIntBE(0x9d012a, 23, 3);
    b.writeUInt16LE(1600, 26);
    b.writeUInt16LE(526, 28);
  }
  return b;
};
const item = (k: number, plus: Record<string, unknown> = {}) => ({
  id: `b-${k}`,
  notionId: `${M}.notion-fictive`,
  claimId: null,
  forme: 'qcm',
  enonce: `Enonce fictif ${k}`,
  options: ['Les Vendeurs fatigués, à la fin', 'Autre option', 'Encore une'],
  reponse: 0,
  explication: 'Explication fictive.',
  ancre: null,
  abstention: false,
  ...plus,
});
const charger = async () => {
  const url = new URL('../../../../../scripts/pedagogie/chargeur.mjs', import.meta.url).href;
  return (await import(/* @vite-ignore */ url)) as Chargeur;
};
const refus = async (depot: Record<string, unknown>) => {
  const lire = (nom: string) => {
    const v = depot[nom];
    return typeof v === 'string' ? v : JSON.stringify(v);
  };
  const octets = (nom: string) => depot[nom] as Buffer;
  const src = { commit: 'racine-fictive', noms: Object.keys(depot), lire, octets };
  return (await charger()).construire(src, null).refus;
};
/** One card of the module that carries the capture, its file, and one question that names it. */
const depot = (
  plus: Record<string, unknown> = {},
  carte = bloc(),
  fichier: Buffer | null = webp(),
) => ({
  [`cours/${M}/carte-fictive.md`]: `Texte fictif.\n\n${carte}`,
  ...(fichier ? { [FICHIER]: fichier } : {}),
  [`banques/questions/${M}.json`]: { items: [item(1), item(2, { image: ID, ...plus })] },
});
const non = (raison: string) => [`banque-questions ${M} ${raison}`];

describe('le chargeur et l image d une question', () => {
  it('une capture d une carte du meme module, son fichier present : acceptee, dans les trois banques', async () => {
    expect(await refus(depot())).toEqual([]);
    expect(await refus(depot({ imageFacultative: true }))).toEqual([]);
    const cas = { image: ID, difficulte: 1, pieges: [null, 'idee-a', 'idee-b'] };
    expect(
      await refus({
        ...depot(),
        [`banques/tests/${M}.json`]: {
          items: Array.from({ length: 8 }, (_, k) => item(10 + k, k === 0 ? { image: ID } : {})),
        },
        [`banques/cas/${M}.json`]: { items: [item(30, cas)] },
      }),
    ).toEqual([]);
  });

  it('un nom qui n a pas la forme d une capture est hors schema', async () => {
    for (const image of ['constructor', '../secret', '123_4', `${ID}.webp`, '', 4])
      expect(await refus(depot({ image })), String(image)).toEqual([
        `banque-questions banques/questions/${M}.json hors-schema`,
      ]);
    expect(await refus(depot({ imageFacultative: 'oui' }))).toEqual([
      `banque-questions banques/questions/${M}.json hors-schema`,
    ]);
  });

  it('une capture qui n est que dans un autre module, dans un commentaire ou sans legende est refusee', async () => {
    const ailleurs = {
      ...depot({}, ''),
      [`cours/${AUTRE}/carte-fictive.md`]: `Texte fictif.\n\n${bloc()}`,
    };
    expect(await refus(ailleurs)).toEqual(non('image-hors-module'));
    for (const carte of [
      '',
      `<!--\n${bloc()}-->\n`,
      bloc(''),
      bloc('Une legende.', '1000000001_59'),
    ])
      expect(await refus(depot({}, carte)), carte).toEqual(non('image-hors-module'));
    // Another block that carries the same id is not a capture.
    expect(await refus(depot({}, bloc().replace('capture', 'citation')))).toEqual(
      non('image-hors-module'),
    );
  });

  it('une capture sans son fichier dans le meme depot est refusee', async () => {
    expect(await refus(depot({}, bloc(), null))).toEqual(non('image-sans-fichier'));
  });

  it('un fichier que l app ne saurait pas dessiner est refuse, ses trois formes entieres passent', async () => {
    const { estWebp } = await charger();
    const abime = (f: (b: Buffer) => unknown, forme?: 'VP8L') => {
      const b = webp(forme);
      f(b);
      return b;
    };
    const lus: readonly [Buffer, boolean][] = [
      [webp(), true],
      [webp('VP8X'), true],
      [webp('VP8L'), true],
      [Buffer.alloc(0), false],
      [webp().subarray(0, 29), false],
      [Buffer.alloc(30), false],
      [abime((b) => b.write('RIFX', 0, 'latin1')), false],
      [abime((b) => b.writeUInt32LE(21, 4)).subarray(0, 29), false],
      [abime((b) => b.write('WAVE', 8, 'latin1')), false],
      [abime((b) => b.write('VP9 ', 12, 'latin1')), false],
      [abime((b) => b.writeUIntBE(0, 23, 3)), false],
      [abime((b) => b.writeUInt16LE(0, 26)), false],
      [abime((b) => b.writeUInt16LE(0, 28)), false],
      [abime((b) => (b[20] = 0), 'VP8L'), false],
    ];
    for (const [k, [b, bon]] of lus.entries()) {
      expect(estWebp(b), String(k)).toBe(bon);
      // The app reads the same bytes the same way.
      expect(dimensionsWebp(b) !== null, String(k)).toBe(bon);
      expect(await refus(depot({}, bloc(), b)), String(k)).toEqual(
        bon ? [] : non('image-illisible'),
      );
    }
    // A copy cut short keeps its head: the size it says is longer than the file.
    expect(
      await refus(
        depot(
          {},
          bloc(),
          abime((b) => b.writeUInt32LE(23, 4)),
        ),
      ),
    ).toEqual(non('image-illisible'));
  });

  it('une carte se lit comme l app la lit : sans son en-tete, son dernier id, une legende sans ses minutes', async () => {
    const AUTRE_ID = '1000000001_59';
    const minute = ' [1000000001 09:14]';
    for (const carte of [bloc(minute.trim()), bloc().replace('source=', `id=${AUTRE_ID} source=`)])
      expect(await refus(depot({}, carte)), carte).toEqual(non('image-hors-module'));
    expect(
      await refus(depot({}, bloc('Une legende.', AUTRE_ID).replace('source=', `id=${ID} source=`))),
    ).toEqual([]);
    expect(await refus(depot({}, bloc(`Une legende${minute}.`)))).toEqual([]);
    // A minute is not shown: what it would write says nothing of the answer.
    expect(
      await refus(depot({ options: ['09:14', 'b', 'c'] }, bloc(`Une legende${minute}.`))),
    ).toEqual([]);
    const dansLEnTete = depot({}, '');
    dansLEnTete[`cours/${M}/carte-fictive.md`] = `---\nnotions: []\n${bloc()}---\nTexte fictif.\n`;
    expect(await refus(dansLEnTete)).toEqual(non('image-hors-module'));
  });

  it('une legende qui contient la bonne option, accents et casse a part, est refusee ; une autre option passe', async () => {
    expect(await refus(depot({}, bloc('Ici les vendeurs fatigues a la fin : regarde.')))).toEqual(
      non('image-donne-la-reponse'),
    );
    expect(
      await refus(depot({ reponse: [1, 'Encore une'] }, bloc('Voici encore une marche.'))),
    ).toEqual(non('image-donne-la-reponse'));
    expect(await refus(depot({}, bloc('Une autre option que la bonne.')))).toEqual([]);
    // A short one is an answer all the same.
    for (const [bonne, legende] of [
      ['Buy', 'Ici un buy, puis une pause.'],
      ['50 %', 'Le retour a 50 % de la jambe.'],
    ] as const)
      expect(await refus(depot({ options: [bonne, 'b', 'c'] }, bloc(legende))), bonne).toEqual(
        non('image-donne-la-reponse'),
      );
    // One letter names nothing: « a » is in every legend.
    expect(await refus(depot({ options: ['a', 'b', 'c'] }, bloc('Il y a une hausse.')))).toEqual(
      [],
    );
  });

  it('une etape doit pouvoir se fermer sans image : un test tout en images est refuse', async () => {
    const tests = (n: number, plus: Record<string, unknown>) => ({
      ...depot(),
      [`banques/tests/${M}.json`]: {
        items: Array.from({ length: 8 }, (_, k) =>
          item(10 + k, k < n ? { image: ID, ...plus } : {}),
        ),
      },
    });
    expect(await refus(tests(8, {}))).toEqual([`banque-tests ${M} test-tout-en-images`]);
    expect(await refus(tests(7, {}))).toEqual([]);
    expect(await refus(tests(8, { imageFacultative: true }))).toEqual([]);
  });

  it('une video dont la seule question demande une image est refusee', async () => {
    const M1 = 'independance-education';
    const VIDEO = moduleParcours(M1).videos.find((v) => v.role === 'principale')!.vimeoId;
    const q = (k: number, plus = {}) =>
      item(k, { notionId: `${M1}.notion-fictive`, ancre: { videoId: VIDEO, debutMs: 0 }, ...plus });
    const d = (...items: unknown[]) => ({
      [`cours/${M1}/carte-fictive.md`]: `Texte fictif.\n\n${bloc()}`,
      [FICHIER]: webp(),
      [`banques/questions/${M1}.json`]: { items },
    });
    expect(await refus(d(q(1, { image: ID })))).toEqual([
      `banque-questions ${M1} video-sans-question`,
    ]);
    expect(await refus(d(q(1, { image: ID }), q(2)))).toEqual([]);
    expect(await refus(d(q(1, { image: ID, imageFacultative: true })))).toEqual([]);
  });
});

describe('le chargeur et le graphique d une question', () => {
  const BOUGIES =
    '@bougies 100,130,90,120 120,160,110,150 150,190,145,180 180,220,170,210 210,260,200,250 ' +
    '250,255,205,215 215,220,175,180 180,190,140,150 150,155,110,120 120,125,95,100';
  const graphique = (...lignes: string[]) => ({
    attributs: { paire: 'EURUSD', unite: 'H4', prix: 'video' },
    lignes: [BOUGIES, ...lignes],
  });
  const avec = (plus: Record<string, unknown>) => ({
    [`cours/${M}/carte-fictive.md`]: 'Texte fictif.\n',
    [`banques/questions/${M}.json`]: { items: [item(1), item(2, plus)] },
  });

  it('un graphique qui se lit : accepte dans les trois banques, un test tout en graphiques compris', async () => {
    const g = { graphique: graphique('@bougie 9-10 la fin') };
    expect(
      await refus({
        ...avec(g),
        [`banques/tests/${M}.json`]: {
          items: Array.from({ length: 8 }, (_, k) => item(10 + k, g)),
        },
        [`banques/cas/${M}.json`]: {
          items: [item(30, { ...g, difficulte: 1, pieges: [null, 'idee-a', 'idee-b'] })],
        },
      }),
    ).toEqual([]);
  });

  it('un graphique qui ne se lit pas est refuse, sa question et sa faute nommees', async () => {
    expect(await refus(avec({ graphique: graphique('@cercle 4') }))).toEqual(
      non('graphique-illisible b-2 : repere inconnu : cercle'),
    );
    const coupe = { ...graphique(), lignes: ['@bougies 1,2,0,1 1,3,0,2'] };
    expect(await refus(avec({ graphique: coupe }))).toEqual(
      non('graphique-illisible b-2 : bougies : 8 a 90'),
    );
  });

  it('une forme qui n est pas celle d un bloc est hors schema', async () => {
    for (const g of ['un-marche', null, { ...graphique(), jusqua: 9 }, { lignes: [BOUGIES] }, []])
      expect(await refus(avec({ graphique: g })), JSON.stringify(g)).toEqual([
        `banque-questions banques/questions/${M}.json hors-schema`,
      ]);
  });

  it('la bonne reponse ecrite sur le dessin ou dans sa legende est refusee', async () => {
    const q = (g: unknown, options: string[]) => avec({ graphique: g, options });
    const dit = non('graphique-donne-la-reponse b-2');
    expect(
      await refus(q(graphique('@bougie 9-10 la correction'), ['La correction', 'b', 'c'])),
    ).toEqual(dit);
    expect(
      await refus(q(graphique('Ici, la correction.'), ['La correction', 'La poussée', 'c'])),
    ).toEqual(dit);
    expect(
      await refus(q(graphique('@bougie 9-10 la correction'), ['La poussée', 'La correction', 'c'])),
    ).toEqual([]);
  });

  it('chaque choix porte son nom sur le dessin : aucun n est montre du doigt', async () => {
    const trois = graphique('@bougie 2 zone 1', '@bougie 5 zone 2', '@bougie 9 zone 3');
    const options = ['Zone 1', 'Zone 2', 'Zone 3'];
    expect(await refus(avec({ graphique: trois, options }))).toEqual([]);
    expect(
      await refus(avec({ graphique: trois, options: ['Zone 1', 'Zone 2', 'Zone 4'] })),
    ).toEqual(non('graphique-donne-la-reponse b-2'));
  });

  it('les premieres questions d un module ne montrent pas de graphique : refuse, jamais retire en silence', async () => {
    const d = (g: Record<string, unknown>) => ({
      ...avec({}),
      [`banques/tests/${M}.json`]: {
        items: Array.from({ length: 8 }, (_, k) => item(10 + k, k === 0 ? g : {})),
      },
      [`avant-tests/${M}.json`]: { items: ['b-10', 'b-11'] },
    });
    expect(await refus(d({}))).toEqual([]);
    expect(await refus(d({ graphique: graphique() }))).toEqual([`avant-test ${M} id-hors-test`]);
  });

  it('un nom retire ne revient pas pour la meme question posee sur un autre graphique', async () => {
    const { questionsDe, nomsRepris } = await charger();
    const lues = (g?: unknown) => {
      const d: Record<string, unknown> = avec(g ? { graphique: g } : {});
      return questionsDe({
        commit: 'c',
        noms: Object.keys(d),
        lire: (n) => (typeof d[n] === 'string' ? (d[n] as string) : JSON.stringify(d[n])),
      });
    };
    const [avant, apres] = [lues(graphique()), lues(graphique('@bougie 9-10 la fin'))];
    const passe = [
      { commit: 'a'.repeat(40), portee: null, questions: avant },
      { commit: 'b'.repeat(40), portee: null, questions: new Map() },
    ];
    expect(nomsRepris(avant, passe)).toEqual([]);
    expect(nomsRepris(apres, passe)).toEqual([
      `nom-de-question-repris ${M}.b-2 (deja charge au ${'a'.repeat(12)})`,
    ]);
  });
});
