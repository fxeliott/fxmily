// test/chargeur-statut.test.mjs : banc sans framework du statut des notions, aucun appel modele, aucun reseau,
// aucune base. Une occurrence retenue (elle porte un chiffre de risque), dans n'importe quelle video, sort la notion
// entiere, comptee, jamais refusee ; une occurrence retiree (etat PAR VIDEO) tombe seule, et la notion reste tant qu'une
// autre video l'enseigne ; sans occurrence active, elle sort entiere. Le lecteur des fiches
// (chaine privee de fabrication) ne sert qu'une entree active : son cas n'est joue que la ou fiches.mjs existe. Fixtures
// FICTIVES en memoire (ids 100000000x, textes inventes) ; les seules ecritures, celle du lecteur des fiches, une copie
// des schemas et le cours ecrit fictif (B10), se font dans des dossiers temporaires, jamais sous test/.
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// import par espace de noms : une fonction absente rend KO dans son test au lieu de tuer tout le banc
import * as C from '../chargeur.mjs';

// fiches.mjs est de la chaine privee de fabrication : une copie de travail la porte, le depot publie non. La ou
// elle manque, son cas n'est pas joue et le banc l'ecrit ("non joue").
const F = existsSync(new URL('../fiches.mjs', import.meta.url))
  ? await import('../fiches.mjs')
  : null;

const MOD = 'gestion-du-risque';
const A = '1000000001';
const B = '1000000002';
const notion = (slug, statut, video) => ({
  notionId: `${MOD}.${slug}`,
  libelle: `Notion fictive ${slug}`,
  cadre: 'autre',
  claims: [`${video}-c001`],
  enonces: [{ claimId: `${video}-c001`, texte: 'Enonce fictif du banc.', marque: 'FAIT' }],
  alias: [],
  ancres: [{ debutMs: 0, finMs: 1000 }],
  referenceMinutee: { claimId: `${video}-c001`, debutMs: 0 },
  relations: [],
  statut,
});
const doc = (video, notions) => ({
  videoId: video,
  module: MOD,
  produitPar: 'banc-fictif',
  notions,
  ecartes: [],
});
// A porte N retenue et K active ; B porte N active (meme notionId : la retenue de A la sort entiere), R retiree, J active.
const DOC_A = doc(A, [notion('n-retenue', 'retenue', A), notion('k-active', 'active', A)]);
const DOC_B = doc(B, [
  notion('n-retenue', 'active', B),
  notion('r-retiree', 'retiree', B),
  notion('j-active', 'active', B),
]);
const DEPOT = { [`notions/${A}.json`]: DOC_A, [`notions/${B}.json`]: DOC_B };
const source = (depot) => ({
  commit: 'racine-fictive',
  noms: Object.keys(depot),
  lire: (nom) => JSON.stringify(depot[nom]),
  octets: (nom) => Buffer.from(JSON.stringify(depot[nom])),
});
const ecrites = (lot) => lot.notions.map((x) => x.notion_id).sort();

let n = 0;
const ko = [];
function t(nom, fn) {
  n++;
  try {
    fn();
  } catch (e) {
    ko.push(`${nom} : ${e?.message ?? e}`);
  }
}
function eq(vu, attendu, quoi) {
  const v = JSON.stringify(vu);
  const a = JSON.stringify(attendu);
  if (v !== a) throw new Error(`${quoi} : vu ${v}, attendu ${a}`);
}

t('K11-12 chargeur : un fichier qui porte une retenue est lu, aucun refus', () => {
  eq(C.construire(source(DEPOT), null).refus, [], 'refus');
});

t('K11-12 chargeur : une notion retenue ou retiree n a aucune ligne, les actives restent', () => {
  eq(
    ecrites(C.construire(source(DEPOT), null)),
    [`${MOD}.j-active`, `${MOD}.k-active`],
    'notions ecrites',
  );
});

t(
  'K11-12 chargeur : les notions ecartees sont comptees, la famille ne compte que ses lignes ecrites',
  () => {
    const lot = C.construire(source(DEPOT), null);
    eq(lot.notionsEcartees, 2, 'notions ecartees');
    eq(lot.parFamille.get('notion'), { fichiers: 2, lignes: 2, refus: 0 }, 'famille notion');
  },
);

t('K11-12 chargeur : la portee filtre le compte des ecartees comme les lignes', () => {
  const dedans = C.construire(source(DEPOT), MOD);
  eq(
    [ecrites(dedans), dedans.notionsEcartees],
    [[`${MOD}.j-active`, `${MOD}.k-active`], 2],
    'portee du module',
  );
  const dehors = C.construire(source(DEPOT), 'prop-firms');
  eq(
    [ecrites(dehors), dehors.notionsEcartees, dehors.refus],
    [[], 0, []],
    'portee d un autre module',
  );
});

t('le chemin du cours : la variable passe avant la ligne de ETAT.md', () => {
  const etat = () => 'x\ncontenu@ = /d/prive/cours\n';
  eq(
    [C.cheminContenu({ PEDAGOGIE_CONTENU: 'D:/ailleurs' }, etat), C.cheminContenu({}, etat)],
    ['D:/ailleurs', '/d/prive/cours'],
    'chemin lu',
  );
});

if (F) {
  t('K11-12 fiches : le lecteur des notions ne sert qu une entree active', () => {
    const r = mkdtempSync(join(tmpdir(), 'chargeur-statut-test-'));
    mkdirSync(join(r, 'notions'));
    writeFileSync(join(r, 'notions', `${A}.json`), JSON.stringify(DOC_A));
    eq(
      F.lireNotions(r).map((x) => `${x.videoId} ${x.notionId}`),
      [`${A} ${MOD}.k-active`],
      'entrees servies',
    );
  });
} else {
  process.stdout.write('non joue : K11-12 fiches (fiches.mjs absent)\n');
}

// Le generateur pose retiree quand une notion disparait du fichier d'UNE video, alors qu'un
// notionId est partage par les videos du module. M est retiree en V3 et active en V4 : elle reste, enseignee par V4 seule.
// P est retenue en V3 et active en V4 : elle sort entiere (depot a part, pour que son compte ne depende pas de M).
const V3 = '1000000003';
const V4 = '1000000004';
const deux = (slug, statutV3, statutV4) => ({
  [`notions/${V3}.json`]: doc(V3, [notion(slug, statutV3, V3)]),
  [`notions/${V4}.json`]: doc(V4, [notion(slug, statutV4, V4)]),
});

t(
  'M1 chargeur : retiree dans une video, active dans une autre, la notion reste sans l occurrence retiree',
  () => {
    const lot = C.construire(source(deux('m-partagee', 'retiree', 'active')), null);
    eq(
      [lot.refus, ecrites(lot), lot.notionsEcartees],
      [[], [`${MOD}.m-partagee`], 0],
      'refus, notions ecrites, ecartees',
    );
    eq(
      lot.notions[0]?.body.occurrences.map((o) => `${o.videoId} ${o.statut}`),
      [`${V4} active`],
      'occurrences ecrites',
    );
  },
);

t(
  'M1 chargeur : retenue dans une video, active dans une autre, la notion sort entiere, comptee',
  () => {
    const lot = C.construire(source(deux('p-retenue', 'retenue', 'active')), null);
    eq(
      [lot.refus, ecrites(lot), lot.notionsEcartees],
      [[], [], 1],
      'refus, notions ecrites, ecartees',
    );
  },
);

// Liste blanche : un statut que le schema accepterait demain (ici « suspendue », ajoute a une COPIE des schemas) sort la
// notion entiere, comme une retenue ; une liste noire (« tout sauf retenue ») la garderait.
t('M1 chargeur : un statut ni active ni retiree sort la notion entiere (liste blanche)', () => {
  const de = fileURLToPath(new URL('../schemas/', import.meta.url));
  const vers = mkdtempSync(join(tmpdir(), 'chargeur-statut-schemas-'));
  const avant = '"enum": ["active", "retenue", "retiree"]';
  for (const f of readdirSync(de)) {
    const s = readFileSync(join(de, f), 'utf8');
    if (f === 'notions.schema.json' && !s.includes(avant))
      throw new Error('enum du statut introuvable');
    writeFileSync(
      join(vers, f),
      s.replace(avant, () => avant.replaceAll(']', ', "suspendue"]')),
    );
  }
  const lot = C.construire(source(deux('s-suspendue', 'suspendue', 'active')), null, vers);
  eq(
    [lot.refus, ecrites(lot), lot.notionsEcartees],
    [[], [], 1],
    'refus, notions ecrites, ecartees',
  );
});

// Le cas exact : une notion enseignee par TROIS videos. Retiree en V6,
// active en V5 et V7 : elle reste avec ses DEUX occurrences actives (un filtre qui n'en garderait qu'une, la premiere ou
// la derniere, passait les huit cas d'avant). Retiree aussi en V5 et V7 : plus aucune video ne l'enseigne, elle sort.
const V5 = '1000000005';
const V6 = '1000000006';
const V7 = '1000000007';
const trois = (slug, s5, s6, s7) => ({
  [`notions/${V5}.json`]: doc(V5, [notion(slug, s5, V5)]),
  [`notions/${V6}.json`]: doc(V6, [notion(slug, s6, V6)]),
  [`notions/${V7}.json`]: doc(V7, [notion(slug, s7, V7)]),
});

t(
  'M1 chargeur : retiree dans une video, active dans les deux autres, la notion garde les deux',
  () => {
    const lot = C.construire(source(trois('t-partagee', 'active', 'retiree', 'active')), null);
    eq(
      [lot.refus, ecrites(lot), lot.notionsEcartees],
      [[], [`${MOD}.t-partagee`], 0],
      'refus, notions ecrites, ecartees',
    );
    eq(
      lot.notions[0]?.body.occurrences.map((o) => `${o.videoId} ${o.statut}`),
      [`${V5} active`, `${V7} active`],
      'occurrences ecrites',
    );
  },
);

t('M1 chargeur : retiree dans les trois videos, la notion sort entiere, comptee', () => {
  const lot = C.construire(source(trois('u-retiree', 'retiree', 'retiree', 'retiree')), null);
  eq(
    [lot.refus, ecrites(lot), lot.notionsEcartees],
    [[], [], 1],
    'refus, notions ecrites, ecartees',
  );
});

// B1 : les banques. Une banque vide d'un module dont le depot sert une carte est refusee (banque-vide :
// l'etape video ou le test ne se fermerait jamais) ; une banque de tests non vide sert 8 items au moins, 12 au plus
// (test-hors-bornes, REGLES §8 quinquies ③), comptes par la regle du servi (deux options au moins, banques.ts) ;
// l'amorce vide d'un module sans carte reste lue ; une banque d'un module inconnu reste module-inconnu (critere 15 de la
// phase 04). Cartes et items FICTIFS (textes inventes), en memoire.
const MB = 'prop-firms';
const itemB = (k, options = ['a', 'b']) => ({
  id: `b-${k}`,
  notionId: `${MB}.notion-fictive`,
  claimId: null,
  forme: 'qcm',
  enonce: `Enonce fictif ${k}`,
  options,
  reponse: 0,
  explication: 'Explication fictive.',
  ancre: null,
  abstention: false,
});
const itemsB = (n) => Array.from({ length: n }, (_, k) => itemB(k));
const depotB = (banques, avecCarte = true) => ({
  ...banques,
  ...(avecCarte ? { [`cours/${MB}/carte-fictive.md`]: 'Texte fictif.\n' } : {}),
});
const refusB = (depot) =>
  C.construire(
    {
      commit: 'racine-fictive',
      noms: Object.keys(depot),
      lire: (nom) => (typeof depot[nom] === 'string' ? depot[nom] : JSON.stringify(depot[nom])),
      octets: (nom) =>
        Buffer.from(typeof depot[nom] === 'string' ? depot[nom] : JSON.stringify(depot[nom])),
    },
    null,
  ).refus;
const QB = `banques/questions/${MB}.json`;
const TB = `banques/tests/${MB}.json`;

t(
  'B1 chargeur : une banque vide d un module a carte est refusee, banque-vide, chaque famille',
  () => {
    eq(
      refusB(depotB({ [QB]: { items: [] } })),
      [`banque-questions ${MB} banque-vide`],
      'questions',
    );
    eq(refusB(depotB({ [TB]: { items: [] } })), [`banque-tests ${MB} banque-vide`], 'tests');
  },
);

t('B1 chargeur : des items sans deux options ne servent rien, la banque reste vide', () => {
  eq(
    refusB(depotB({ [QB]: { items: [itemB(1, ['a']), itemB(2, [])] } })),
    [`banque-questions ${MB} banque-vide`],
    'questions sans item servi',
  );
});

t('B1 chargeur : l amorce vide d un module sans carte reste lue, sans refus', () => {
  eq(refusB(depotB({ [QB]: { items: [] }, [TB]: { items: [] } }, false)), [], 'amorce');
});

t(
  'B1 chargeur : une banque de tests de 7 ou de 13 items servis est refusee, test-hors-bornes',
  () => {
    for (const n of [7, 13])
      eq(
        refusB(depotB({ [TB]: { items: itemsB(n) } })),
        [`banque-tests ${MB} test-hors-bornes`],
        `${n}`,
      );
  },
);

t('B1 chargeur : 8 et 12 items servis passent, bornes comprises', () => {
  for (const n of [8, 12]) eq(refusB(depotB({ [TB]: { items: itemsB(n) } })), [], `${n}`);
});

t('B1 chargeur : 8 items dont un a une seule option ne font que 7 servis, refuses', () => {
  const items = [...itemsB(7), itemB(7, ['a'])];
  eq(
    refusB(depotB({ [TB]: { items } })),
    [`banque-tests ${MB} test-hors-bornes`],
    '7 servis sur 8',
  );
});

t(
  'B1 chargeur : les bornes jugent aussi un module sans carte, jamais une banque de questions',
  () => {
    eq(
      refusB(depotB({ [TB]: { items: itemsB(3) } }, false)),
      [`banque-tests ${MB} test-hors-bornes`],
      'tests',
    );
    eq(refusB(depotB({ [QB]: { items: itemsB(1) } })), [], 'une question suffit');
    eq(refusB(depotB({ [QB]: { items: itemsB(30) } })), [], 'trente questions');
  },
);

t('B1 chargeur : une banque vide d un module inconnu reste module-inconnu, un seul refus', () => {
  eq(
    refusB(depotB({ 'banques/questions/module-fictif.json': { items: [] } })),
    ['banque-questions module-fictif module-inconnu'],
    'module inconnu',
  );
});

// Le servi se compte comme l'app le lit (lireBanque puis servable : notion du
// module, ancre hors des videos archivees) ; une banque de questions d'un module a cartes sert sa video principale ; un
// identifiant une fois par banque. 1136399814 est la video archivee de prop-firms, 1224381885 la video principale du
// module 1, toutes deux lues dans parcours.ts.
const M1 = 'independance-education';
const itemM = (k, ancre) => ({ ...itemB(k), notionId: `${M1}.notion-fictive`, ancre });
const QM1 = `banques/questions/${M1}.json`;
const depotM1 = (banques) => ({ ...banques, [`cours/${M1}/carte-fictive.md`]: 'Texte fictif.\n' });

t(
  'B1 chargeur : un item d une autre notion de module ou ancre dans une video archivee n est pas servi',
  () => {
    const autre = { ...itemB(7), notionId: 'sites-importants.notion-fictive' };
    const archivee = { ...itemB(7), ancre: { videoId: '1136399814', debutMs: 0 } };
    for (const [nom, x] of [
      ['notion d un autre module', autre],
      ['ancre archivee', archivee],
    ])
      eq(
        refusB(depotB({ [TB]: { items: [...itemsB(7), x] } })),
        [`banque-tests ${MB} test-hors-bornes`],
        nom,
      );
    const neuvieme = { ...archivee, id: 'b-archivee' };
    eq(refusB(depotB({ [TB]: { items: [...itemsB(8), neuvieme] } })), [], 'huit servis sur neuf');
  },
);

t(
  'B1 chargeur : une banque de questions sans question dans la video principale est refusee',
  () => {
    for (const [nom, ancre] of [
      ['hors video', { videoId: '999', debutMs: 0 }],
      ['sans ancre', null],
    ])
      eq(
        refusB(depotM1({ [QM1]: { items: [itemM(1, ancre)] } })),
        [`banque-questions ${M1} video-sans-question`],
        nom,
      );
    const ancree = itemM(2, { videoId: '1224381885', debutMs: 0 });
    eq(refusB(depotM1({ [QM1]: { items: [itemM(1, null), ancree] } })), [], 'une ancree suffit');
    eq(refusB({ [QM1]: { items: [itemM(1, null)] } }), [], 'module sans carte');
  },
);

t('B1 chargeur : un identifiant repete dans une banque est refuse, id-en-double', () => {
  eq(
    refusB(depotB({ [TB]: { items: [...itemsB(8), itemB(0)] } })),
    [`banque-tests ${MB} id-en-double`],
    'tests',
  );
  eq(
    refusB(depotB({ [QB]: { items: [itemB(1), itemB(1)] } })),
    [`banque-questions ${MB} id-en-double`],
    'questions',
  );
});

t(
  'B1 chargeur : un identifiant present dans les deux banques d un module est refuse, id-dans-deux-banques',
  () => {
    // Its exchange name is question/<module>/<item_id> (CONTRAT-DONNEES, point 11): one id names one question of
    // its module, its two banks together ; the module being in the name, two modules may share an id.
    eq(
      refusB(depotB({ [QB]: { items: [itemB(1)] }, [TB]: { items: itemsB(8) } })).sort(),
      [`banque-questions ${MB} id-dans-deux-banques`, `banque-tests ${MB} id-dans-deux-banques`],
      'les deux banques du module',
    );
    eq(
      refusB(depotB({ [QB]: { items: [itemB(20)] }, [TB]: { items: itemsB(8) } })),
      [],
      'distincts',
    );
    const AUTRE = 'parametres-tradingview';
    const TA = `banques/tests/${AUTRE}.json`;
    const itemsAutre = itemsB(8).map((i) => ({ ...i, notionId: `${AUTRE}.notion-fictive` }));
    eq(
      refusB(depotB({ [QB]: { items: [itemB(1)] }, [TA]: { items: itemsAutre } })),
      [],
      'un autre module',
    );
  },
);

// V7 : the reserve of cases (banques/cas/<module>.json), read by the reviews only. Fictive items, in memory.
const CB = `banques/cas/${MB}.json`;
const casB = (k, o = {}) => ({
  ...itemB(`cas-${k}`, ['a', 'b', 'c']),
  difficulte: 2,
  pieges: [null, 'croit-le-second', 'croit-le-dernier'],
  ...o,
});

// A question of two options is never asked by a review: three here, so the notion of the cases comes back by the test.
const itemsTrois = (n) => Array.from({ length: n }, (_, k) => itemB(k, ['a', 'b', 'c']));

t('V7 chargeur : une reserve de cas se charge, vide ou pleine, avec les autres banques', () => {
  eq(refusB(depotB({ [CB]: { items: [] } })), [], 'vide');
  const items = [casB(1), casB(2, { difficulte: 3 })];
  eq(refusB(depotB({ [CB]: { items }, [TB]: { items: itemsTrois(8) } })), [], 'pleine');
});

t('V7 chargeur : un cas mal forme est hors schema ; des pieges mal ranges ont leur motif', () => {
  for (const o of [{ difficulte: 4 }, { pieges: ['Majuscule', null, 'b'] }, { reponse: 'a' }])
    eq(
      refusB(depotB({ [CB]: { items: [casB(1, o)] } })),
      [`banque-cas ${CB} hors-schema`],
      JSON.stringify(o),
    );
  for (const pieges of [
    [null, 'b'],
    [null, null, 'c'],
    ['a', null, 'c'],
  ])
    eq(
      refusB(depotB({ [CB]: { items: [casB(1, { pieges })] } })),
      [`banque-cas ${CB} pieges-mal-ranges`],
      JSON.stringify(pieges),
    );
});

t('chargeur : les familles des pieges se rangent comme eux, ou le cas est refuse', () => {
  const avec = (familles) => refusB(depotB({ [CB]: { items: [casB(1, { familles })] } }));
  const bonnes = { items: [casB(1, { familles: [null, 'force', 'savoir'] }), casB(2)] };
  eq(refusB(depotB({ [CB]: bonnes, [TB]: { items: itemsTrois(8) } })), [], 'rangees, ou absentes');
  eq(avec([null, 'inconnue', 'force']), [`banque-cas ${CB} hors-schema`], 'inconnue');
  for (const f of [
    [null, 'force'],
    ['force', null, 'savoir'],
    [null, null, 'force'],
  ])
    eq(avec(f), [`banque-cas ${CB} familles-mal-rangees`], JSON.stringify(f));
});

t('V7 chargeur : un cas jamais pose et un identifiant pris ailleurs sont refuses', () => {
  for (const o of [
    { options: ['a', 'b'], pieges: [null, 'croit-le-second'] },
    { notionId: 'sites-importants.notion-fictive' },
    { ancre: { videoId: '1136399814', debutMs: 0 } },
  ])
    eq(
      refusB(depotB({ [CB]: { items: [casB(1, o)] } })),
      [`banque-cas ${MB} cas-jamais-servi`],
      JSON.stringify(o),
    );
  const memeId = { [CB]: { items: [casB(1, { id: 'b-1' })] }, [TB]: { items: itemsB(8) } };
  eq(
    refusB(depotB(memeId)).sort(),
    [`banque-cas ${MB} id-dans-deux-banques`, `banque-tests ${MB} id-dans-deux-banques`],
    'cas et test',
  );
});

t('V7 chargeur : un cas d un point que rien n amene en revision est refuse', () => {
  const N = `${MB}.notion-lue`;
  const carte = (notions) => `---\nnotions: [${notions.join(', ')}]\n---\nTexte fictif.\n`;
  const items = [casB(1, { notionId: N })];
  const jamais = [`banque-cas ${MB} cas-jamais-servi`];
  const avec = (texte) =>
    refusB(depotB({ [CB]: { items }, [`cours/${MB}/carte-des-notions.md`]: texte }));
  eq(refusB(depotB({ [CB]: { items } })), jamais, 'aucune carte, aucune question');
  eq(avec(carte([`${MB}.autre`])), jamais, 'carte sans elle');
  eq(avec(carte([`${MB}.autre`, N])), [], 'carte avec elle');
  // Out of the front matter, the same line is a text of the course, not a notion it carries.
  eq(avec(`Texte.\nnotions: [${N}]\n`), jamais, 'ligne hors de l en-tete');
  const autre = { [`cours/parametres-tradingview/carte.md`]: carte([N]) };
  eq(refusB(depotB({ [CB]: { items }, ...autre })), jamais, 'carte d un autre module');
  const tests = (options) => ({ items: itemsB(8).map((i) => ({ ...i, notionId: N, options })) });
  eq(refusB(depotB({ [CB]: { items }, [TB]: tests(['a', 'b', 'c']) })), [], 'question du test');
  eq(
    refusB(depotB({ [CB]: { items }, [TB]: tests(['a', 'b']) })),
    jamais,
    'question a deux choix, jamais posee en revision',
  );
});

t('V7 chargeur : trois cas sur un meme point, crans 1 a 3, se chargent', () => {
  const items = [1, 2, 3].map((k) =>
    casB(k, { difficulte: k, pieges: [null, 'idee-commune', `idee-${k}`] }),
  );
  eq(refusB(depotB({ [CB]: { items }, [TB]: { items: itemsTrois(8) } })), [], 'trois cas');
});

// B10 : a written course (a module without video) keeps its notions in notions/cours-ecrit-<words>.json, videoId null,
// nothing a video gives (no claim, statement, anchor, timed reference, set-aside claim) ; any other name under
// notions/ stays counted unknown. The fictive course is written to a temporary folder and read as --racine reads it
// (sourceDisque).
const ecrite = (slug) => ({
  notionId: `${MOD}.${slug}`,
  libelle: null,
  cadre: 'autre',
  claims: [],
  enonces: [],
  alias: [],
  ancres: [],
  referenceMinutee: null,
  relations: [],
  statut: 'active',
});
const ecrit = (notions) => ({
  videoId: null,
  module: MOD,
  produitPar: 'banc-fictif',
  notions,
  ecartes: [],
});
const DOC_ECRIT = ecrit([ecrite('ecrite-a'), ecrite('ecrite-b')]);
const surDisque = (fichiers) => {
  const r = mkdtempSync(join(tmpdir(), 'chargeur-cours-ecrit-'));
  mkdirSync(join(r, 'notions'));
  for (const [nom, d] of Object.entries(fichiers)) writeFileSync(join(r, nom), JSON.stringify(d));
  return C.construire(C.sourceDisque(r), null);
};
const inconnus = (lot) => lot.parIgnore.get('inconnus') ?? 0;
const ECRIT = 'notions/cours-ecrit-fictif.json';

t('B10 chargeur : un cours ecrit est charge, aucun inconnu, ses deux notions comptees', () => {
  const lot = surDisque({ [ECRIT]: DOC_ECRIT });
  eq(
    [lot.refus, inconnus(lot), ecrites(lot), lot.parFamille.get('notion')],
    [[], 0, [`${MOD}.ecrite-a`, `${MOD}.ecrite-b`], { fichiers: 1, lignes: 2, refus: 0 }],
    'refus, inconnus, notions ecrites, famille notion',
  );
  eq(
    lot.notions.map((x) => x.body.occurrences.map((o) => o.videoId)),
    [[null], [null]],
    'occurrences sans video',
  );
});

t(
  'chargeur : le parcours du banc d une carte est connu, jamais charge ; ailleurs ou autrement nomme, inconnu',
  () => {
    const lire = (noms) =>
      C.construire({
        commit: 'fictif',
        noms,
        lire: () => 'export {};',
        octets: () => Buffer.alloc(0),
      });
    const lot = lire([`cours/${MOD}/carte-fictive.parcours.mjs`]);
    eq(
      [lot.refus, inconnus(lot), lot.parIgnore.get('parcours'), lot.contenus],
      [[], 0, 1, []],
      'refus, inconnus, parcours, contenus',
    );
    eq(
      inconnus(lire([`cours/${MOD}/carte-fictive.mjs`, `exercices/${MOD}/x.parcours.mjs`])),
      2,
      'inconnus',
    );
  },
);

t('B10 chargeur : un autre nom sous notions reste compte inconnu, jamais charge', () => {
  const lot = surDisque({ 'notions/autre-nom.json': DOC_ECRIT });
  eq([inconnus(lot), ecrites(lot), lot.refus], [1, [], []], 'inconnus, notions ecrites, refus');
});

t('B10 chargeur : un nom de cours ecrit mal forme reste compte inconnu', () => {
  const lot = surDisque({
    'notions/cours-ecrit-.json': DOC_ECRIT,
    'notions/cours-ecrit-Fictif.json': DOC_ECRIT,
    'notions/cours-ecrit--fictif.json': DOC_ECRIT,
    'notions/cours-ecrit-fictif-.json': DOC_ECRIT,
  });
  eq([inconnus(lot), ecrites(lot)], [4, []], 'inconnus, notions ecrites');
});

t('B10 chargeur : un fichier video a videoId null est refuse, video-hors-nom', () => {
  eq(
    surDisque({ [`notions/${A}.json`]: DOC_ECRIT }).refus,
    [`notion notions/${A}.json video-hors-nom`],
    'refus',
  );
});

t('B10 chargeur : un cours ecrit qui nomme une video est refuse, video-hors-nom', () => {
  eq(
    surDisque({ [ECRIT]: doc(A, [notion('k-video', 'active', A)]) }).refus,
    [`notion ${ECRIT} video-hors-nom`],
    'refus',
  );
});

// The statement has the shape of the video fixture (notion() above) ; the set-aside claim follows notions.schema.json
// (ecartes : claimId, raison) : each case is valid for the base schema, only the written-course rule refuses it.
t('B10 schema : un cours ecrit ne porte ni claim, enonce, ancre, reference ni ecarte', () => {
  for (const [quoi, change, ecartes = []] of [
    ['claim', { claims: [`${A}-c001`] }],
    ['enonce', { enonces: notion('k-video', 'active', A).enonces }],
    ['ancre', { ancres: [{ debutMs: 0, finMs: 1000 }] }],
    ['reference', { referenceMinutee: { claimId: `${A}-c001`, debutMs: 0 } }],
    ['ecarte', {}, [{ claimId: `${A}-c001`, raison: 'Ecarte fictif du banc.' }]],
  ]) {
    const d = { ...ecrit([{ ...ecrite('ecrite-a'), ...change }]), ecartes };
    eq(surDisque({ [ECRIT]: d }).refus, [`notion ${ECRIT} hors-schema`], quoi);
  }
});

t('B10 schema : un fichier video garde sa reference minutee objet', () => {
  const sansReference = { ...notion('k-video', 'active', A), referenceMinutee: null };
  eq(
    surDisque({ [`notions/${A}.json`]: doc(A, [sansReference]) }).refus,
    [`notion notions/${A}.json hors-schema`],
    'refus',
  );
});

// B2 : the before-test of a module (avant-tests/<module>.json, { items: [ids] }), read by the app
// (apps/web/src/lib/pedagogie/avant-test.ts, `lireAvantTest` through banques.ts `idsDeLAvantTest`: family avant-test,
// key <module>, body { items }). Each id is a served item of the test bank of the SAME module ; an empty list, more
// than 6 ids, an id twice or an unknown field are refused. FICTIONAL items, in memory.
const AT = `avant-tests/${MB}.json`;
const depotAT = (avant, items = itemsB(8)) => depotB({ [TB]: { items }, [AT]: avant });
const lotAT = (depot) =>
  C.construire(
    {
      commit: 'racine-fictive',
      noms: Object.keys(depot),
      lire: (nom) => (typeof depot[nom] === 'string' ? depot[nom] : JSON.stringify(depot[nom])),
      octets: (nom) =>
        Buffer.from(typeof depot[nom] === 'string' ? depot[nom] : JSON.stringify(depot[nom])),
    },
    null,
  );

t(
  'B2 chargeur : an avant-test of served test items enters, family avant-test, key of the module',
  () => {
    const ids = ['b-0', 'b-1', 'b-2', 'b-3'];
    const lot = lotAT(depotAT({ items: ids }));
    eq(lot.refus, [], 'refus');
    eq(
      lot.contenus
        .filter((c) => c.family === 'avant-test')
        .map((c) => [c.content_key, c.module_id, c.body]),
      [[MB, MB, { items: ids }]],
      'row read by lireAvantTest',
    );
    eq(lotAT(depotAT({ items: itemsB(6).map((i) => i.id) })).refus, [], 'six ids, bound included');
  },
);

t('B2 chargeur : an id outside the served test of the same module is refused, id-hors-test', () => {
  const refus = [`avant-test ${MB} id-hors-test`];
  eq(lotAT(depotAT({ items: ['b-0', 'b-inconnu'] })).refus, refus, 'unknown id');
  const items = [...itemsB(8), itemB(8, ['a'])];
  eq(lotAT(depotAT({ items: ['b-0', 'b-8'] }, items)).refus, refus, 'id of an item never served');
  eq(lotAT(depotB({ [AT]: { items: ['b-0'] } })).refus, refus, 'module without a test bank');
});

t('B2 chargeur : empty, more than 6, an id twice, an unknown field are refused', () => {
  const r = (raison) => [`avant-test ${AT} ${raison}`];
  eq(lotAT(depotAT({ items: [] })).refus, r('avant-test-vide'), 'empty');
  eq(lotAT(depotAT({ items: itemsB(7).map((i) => i.id) })).refus, r('items-hors-bornes'), 'seven');
  eq(lotAT(depotAT({ items: ['b-0', 'b-1', 'b-0'] })).refus, r('id-en-double'), 'twice');
  eq(lotAT(depotAT({ items: ['b-0'], intrus: 1 })).refus, r('hors-schema'), 'unknown field');
  eq(
    lotAT(depotB({ 'avant-tests/module-fictif.json': { items: ['b-0'] } })).refus,
    ['avant-test module-fictif module-inconnu'],
    'unknown module',
  );
});

// A question keeps its name for life: once retired, the name never comes back for another question, or a member's
// history would mix the two. Judged against the loads really played (`--chargements`, the journal of charger-cours.sh).
const passe = (portee, items) => ({
  commit: 'c'.repeat(40),
  portee,
  questions: C.questionsDe({
    noms: Object.keys(items),
    lire: (nom) => JSON.stringify({ items: items[nom] }),
  }),
});
const repris = (maintenant, ...chargements) =>
  C.nomsRepris(passe(null, maintenant).questions, chargements);
const AUTRE = 'parametres-tradingview';

t('noms : une question retiree qui revient avec un autre enonce est refusee, nommee', () => {
  const autre = { ...itemB(1), enonce: 'Un autre enonce fictif' };
  eq(
    repris(
      { [TB]: [itemB(0), autre] },
      passe(null, { [TB]: itemsB(2) }),
      passe(null, { [TB]: [itemB(0)] }),
    ),
    [`nom-de-question-repris ${MB}.b-1 (deja charge au ${'c'.repeat(12)})`],
    'autre enonce',
  );
  const options = { ...itemB(1), options: ['a', 'c'] };
  eq(
    repris({ [QB]: [options] }, passe(null, { [TB]: itemsB(2) }), passe(null, { [TB]: [itemB(0)] }))
      .length,
    1,
    'le meme enonce, d autres options, dans une autre banque du module',
  );
});

t(
  'noms : la meme question revient, une question en service se corrige, un nom neuf : rien a dire',
  () => {
    const [avant, apres] = [passe(null, { [TB]: itemsB(2) }), passe(null, { [TB]: [itemB(0)] })];
    eq(repris({ [TB]: itemsB(2) }, avant, apres), [], 'la meme question');
    eq(repris({ [TB]: [{ ...itemB(1), enonce: 'Corrige' }] }, avant), [], 'jamais retiree');
    eq(repris({ [TB]: itemsB(9) }, avant, apres), [], 'noms neufs');
    // Corrected while it served, then retired: it comes back as he last read it, not as it was first written.
    const corrige = { [TB]: [itemB(0), { ...itemB(1), enonce: 'Corrige' }] };
    eq(repris(corrige, avant, passe(null, corrige), apres), [], 'sa derniere version chargee');
    eq(
      repris({ [TB]: itemsB(2) }, avant, passe(null, corrige), apres).length,
      1,
      'sa premiere version',
    );
    eq(repris({ [TB]: itemsB(2) }), [], 'aucun chargement encore');
  },
);

t(
  'noms : un module charge seul ne retire rien aux autres, et le meme nom vit dans deux modules',
  () => {
    const change = { ...itemB(1), enonce: 'Un autre enonce fictif' };
    const seul = passe(AUTRE, { [`banques/tests/${AUTRE}.json`]: itemsB(1) });
    eq(
      repris({ [TB]: [change] }, passe(null, { [TB]: itemsB(2) }), seul),
      [],
      'autre module charge',
    );
    eq(
      repris(
        { [TB]: [change] },
        passe(null, { [`banques/tests/${AUTRE}.json`]: itemsB(2) }),
        passe(null, {}),
      ),
      [],
      'le nom d un autre module',
    );
  },
);

// The program, on a throwaway git repository: the journal names the whole commit, --sql writes it too, and a reused
// name writes no file.
t(
  'noms : le programme lit --chargements, garde le commit entier, et n ecrit aucun SQL sur un nom repris',
  () => {
    const d = mkdtempSync(join(tmpdir(), 'chargeur-noms-test-'));
    const depot = join(d, 'cours');
    mkdirSync(join(depot, 'banques', 'tests'), { recursive: true });
    const git = (...a) => {
      const r = spawnSync(
        'git',
        [
          '-C',
          depot,
          '-c',
          'user.name=banc',
          '-c',
          'user.email=banc@exemple.invalid',
          '-c',
          'commit.gpgsign=false',
          ...a,
        ],
        { encoding: 'utf8' },
      );
      if (r.status !== 0) throw new Error(`git ${a[0]} : ${r.stderr}`);
      return r.stdout.trim();
    };
    git('init', '-q');
    const version = (items) => {
      writeFileSync(join(depot, ...TB.split('/')), JSON.stringify({ items }));
      git('add', '-A');
      git('commit', '-q', '-m', 'cours fictif');
      return git('rev-parse', 'HEAD');
    };
    const v1 = version(itemsB(9));
    const v2 = version(itemsB(8));
    const v3 = version([...itemsB(8), { ...itemB(8), enonce: 'Un autre enonce fictif' }]);
    const v4 = version([...itemsB(8), { ...itemB(9), enonce: 'Un autre enonce fictif' }]);
    const jamaisServi = version([...itemsB(8), { ...itemB(9), enonce: 'Un enonce de repetition' }]);
    const chargements = join(d, 'chargements.tsv');
    // As charger-cours.sh writes it: hour, commit of the course repository, scope, file, base, kb_version.
    const ligne = (commit, base = 'fxmily-postgres/fxmily') =>
      `2026-01-01T00:00:00Z\t${commit}\ttous\t${'0'.repeat(64)}\t${base}\t${'e'.repeat(40)}\n`;
    const essai = (commit) => ligne(commit, 'fxmily-postgres/repetition');
    const jouer = (commit, lus) => {
      const [sql, journal] = [join(d, `${commit}.sql`), join(d, `${commit}.txt`)];
      const r = spawnSync(
        process.execPath,
        [
          fileURLToPath(new URL('../chargeur.mjs', import.meta.url)),
          ...['--tous', '--commit', commit, '--sql', sql, '--journal', journal],
          ...(lus ? ['--chargements', chargements] : []),
        ],
        {
          encoding: 'utf8',
          env: { ...process.env, PEDAGOGIE_CONTENU: depot.replaceAll('\\', '/') },
        },
      );
      return {
        code: r.status,
        sortie: r.stdout + r.stderr,
        sql: existsSync(sql),
        journal: existsSync(journal) ? readFileSync(journal, 'utf8').split('\n') : [],
      };
    };
    writeFileSync(chargements, `# journal fictif\n${ligne(v1)}${ligne(v2)}`);
    const refuse = jouer(v3, true);
    eq([refuse.code, refuse.sql], [1, false], `nom repris : ${refuse.sortie}`);
    const motif = `REFUS-DETAIL nom-de-question-repris ${MB}.b-8 (deja charge au ${v1.slice(0, 12)})`;
    eq(refuse.journal.includes(motif), true, 'le refus nomme');
    const juste = jouer(v4, true);
    eq([juste.code, juste.sql], [0, true], `nom neuf : ${juste.sortie}`);
    eq(juste.journal.includes(`COMMIT=${v4}`), true, 'le commit entier au journal');
    eq(juste.journal.includes('CHARGEMENTS 2 lus'), true, 'les chargements comptes');
    // A rehearsal on another base served nobody: its last load hides no retired name, its names stay free.
    writeFileSync(chargements, `${ligne(v1)}${ligne(v2)}${essai(v1)}`);
    const cache = jouer(v3, true);
    eq(
      [cache.code, cache.journal.includes(motif)],
      [1, true],
      `repetition apres : ${cache.sortie}`,
    );
    writeFileSync(chargements, `${ligne(v1)}${essai(jamaisServi)}${ligne(v2)}`);
    const libre = jouer(v4, true);
    eq(libre.code, 0, `nom de repetition : ${libre.sortie}`);
    eq(libre.journal.includes('CHARGEMENTS 2 lus'), true, 'la repetition n est pas comptee');
    // No load of production at all: not the journal of the server, and nothing could be judged.
    writeFileSync(chargements, essai(v1));
    const aucun = jouer(v4, true);
    eq([aucun.code, /aucun chargement/.test(aucun.sortie)], [2, true], 'que des repetitions');
    writeFileSync(chargements, `2026-01-01T00:00:00Z\t${v1}\ttous\t${'0'.repeat(64)}\n`);
    const sansBase = jouer(v4, true);
    eq([sansBase.code, /ligne 1 illisible/.test(sansBase.sortie)], [2, true], 'ligne sans base');
    // Without the journal of the loads the names are not judged, and it is said.
    const sans = jouer(v3, false);
    eq(sans.code, 0, 'sans --chargements');
    eq(/CHARGEMENTS non lus/.test(sans.sortie), true, 'dit au lieu de se taire');
    writeFileSync(chargements, 'une ligne qui ne nomme aucun commit\n');
    eq(jouer(v4, true).code, 2, 'journal illisible : aveugle, jamais un refus ni un vert');
    // A line cut before its scope would name no module: every reused name would pass in silence.
    writeFileSync(chargements, `2026-01-01T00:00:00Z\t${v1}\n`);
    const coupe = jouer(v4, true);
    eq([coupe.code, /ligne 1 illisible/.test(coupe.sortie)], [2, true], 'ligne sans portee');
    writeFileSync(chargements, ligne('f'.repeat(40)));
    eq(jouer(v4, true).code, 2, 'commit absent du depot du cours');
    rmSync(chargements);
    eq(jouer(v4, true).code, 2, 'journal absent');
  },
);

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
