// test/chargeur-pratique.test.mjs : banc sans framework de la famille pratique (un exercice sur un vrai marche et ses
// bougies), aucun appel modele, aucun reseau, aucune base. Fixtures FICTIVES en memoire (marche, prix et textes
// inventes). Avec PEDAGOGIE_CONTENU (le depot prive du cours), ses exercices de pratique sont charges aussi : zero
// refus attendu ; sans lui, ce cas n'est pas joue et le banc l'ecrit.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as C from '../chargeur.mjs';

const ID = 'eurusd-2030-01-07-fictif';
const H = 3_600_000;
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const serie = (unite, debut, pas, n) => ({
  unite,
  bougies: Array.from({ length: n }, (_, k) => ({
    t: iso(Date.parse(debut) + k * pas),
    o: 1.1,
    h: 1.101,
    l: 1.099,
    c: 1.1005,
  })),
});
const exercice = (o = {}) => ({
  id: ID,
  version: 1,
  famille: 'replay',
  notions: ['1.1'],
  categorie: 'cas-fictif',
  difficulte: 2,
  source: { enregistrement: 'fictif', nature: 'banc', groupe: false, position_eliott: false },
  marche: {
    instrument: 'EURUSD',
    prix: 'prix inventes',
    coupe: '2030-01-04T20:59:00Z',
    contexte: { unite: 'D1', depuis: '2029-12-01T00:00:00Z' },
    detail: { unite: 'H1', depuis: '2030-01-02T00:00:00Z' },
    film: { unite: 'H1', depuis: '2030-01-06T21:00:00Z', jusqua: '2030-01-11T20:59:00Z' },
  },
  contexte: { phrase: 'Phrase fictive.', biais: null },
  etapes: [
    {
      id: 'e1',
      type: 'choix',
      unite: 'H1',
      question: 'Question fictive ?',
      options: ['a', 'b', 'c'],
      attendu: 0,
      pieges: [null, 'piege-b', 'piege-c'],
    },
  ],
  note_processus: { regles: ['Regle fictive.'] },
  issue: { dit_par_eliott: false, sens: 'hausse' },
  estompage: [],
  relecture: { auteur: 'banc', relecteur: null, citations_verifiees: false },
  ...o,
});
const bougies = (o = {}) => ({
  instrument: 'EURUSD',
  coupe: '2030-01-04T20:59:00Z',
  contexte: serie('D1', '2029-12-01T21:00:00Z', 24 * H, 30),
  detail: serie('H1', '2030-01-03T00:00:00Z', H, 30),
  film: serie('H1', '2030-01-06T21:00:00Z', H, 30),
  ...o,
});
const depot = (ex = exercice(), b = bougies(), id = ID) => ({
  [`pratique/${id}.json`]: ex,
  ...(b === null ? {} : { [`pratique/${id}.bougies.json`]: b }),
});
const source = (d) => ({
  commit: 'racine-fictive',
  noms: Object.keys(d),
  lire: (nom) => (typeof d[nom] === 'string' ? d[nom] : JSON.stringify(d[nom])),
  octets: (nom) => Buffer.from(JSON.stringify(d[nom])),
});
const refus = (d) => C.construire(source(d), null).refus;
const un = (raison, id = ID) => [`pratique pratique/${id}.json ${raison}`];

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

t('pratique : un exercice et ses bougies se chargent en une ligne, cle = id, module 5', () => {
  const lot = C.construire(source(depot()), null);
  eq(lot.refus, [], 'refus');
  const l = lot.contenus.filter((c) => c.family === 'pratique');
  eq(
    l.map((c) => [c.content_key, c.module_id, Object.keys(c.body)]),
    [[ID, 'analyse-technique-et-gestion', ['exercice', 'bougies']]],
    'ligne',
  );
  eq(l[0].body.bougies.film.bougies.length, 30, 'bougies portees');
  eq([lot.parIgnore.get('bougies'), lot.parIgnore.get('inconnus')], [1, undefined], 'ignores');
});

t('pratique : hors schema, champ inconnu ou forme fausse', () => {
  eq(refus(depot(exercice({ intrus: 1 }))), un('hors-schema'), 'champ inconnu');
  eq(refus(depot(exercice({ difficulte: 9 }))), un('hors-schema'), 'difficulte');
});

t('pratique : un id hors du nom, puis le meme id dans un second fichier', () => {
  eq(refus(depot(exercice(), bougies(), 'autre-nom')), un('id-hors-nom', 'autre-nom'), 'hors nom');
  const d = { ...depot(), ...depot(exercice(), bougies(), 'zz-second') };
  eq(refus(d), un('id-en-double', 'zz-second'), 'en double');
});

t('pratique : ce que le schema de l app refuse (attendu hors des options) est refuse', () => {
  const etapes = [{ ...exercice().etapes[0], attendu: 5 }];
  eq(refus(depot(exercice({ etapes }))), un('refuse-par-l-app'), 'attendu 5');
});

t('pratique : bougies absentes, illisibles, hors schema', () => {
  eq(refus(depot(exercice(), null)), un('bougies-absentes'), 'absentes');
  eq(refus(depot(exercice(), '{')), un('bougies-illisibles'), 'illisibles');
  eq(refus(depot(exercice(), bougies({ intrus: 1 }))), un('bougies-hors-schema'), 'hors schema');
});

t('pratique : bougies vides ou trop courtes, chaque serie', () => {
  for (const [s, k] of [
    ['film', 0],
    ['film', C.BOUGIES_MIN.film - 1],
    ['detail', C.BOUGIES_MIN.detail - 1],
    ['contexte', C.BOUGIES_MIN.contexte - 1],
  ]) {
    const b = bougies();
    b[s].bougies = b[s].bougies.slice(0, k);
    eq(refus(depot(exercice(), b)), un('bougies-trop-courtes'), `${s} ${k}`);
  }
  const b = bougies();
  b.film.bougies = b.film.bougies.slice(0, C.BOUGIES_MIN.film);
  eq(refus(depot(exercice(), b)), [], 'la borne passe');
});

t('pratique : bougies dans le desordre, ou meche qui ne contient pas le corps', () => {
  const b = bougies();
  [b.detail.bougies[3], b.detail.bougies[4]] = [b.detail.bougies[4], b.detail.bougies[3]];
  eq(refus(depot(exercice(), b)), un('bougies-desordre'), 'ordre');
  const m = bougies();
  m.film.bougies[2] = { ...m.film.bougies[2], h: 1.1001 };
  eq(refus(depot(exercice(), m)), un('bougies-desordre'), 'meche');
});

t('pratique : bougies d un autre marche ou d une autre unite', () => {
  eq(
    refus(depot(exercice(), bougies({ instrument: 'GBPUSD' }))),
    un('bougies-autre-marche'),
    'paire',
  );
  const b = bougies();
  b.detail.unite = 'H4';
  eq(refus(depot(exercice(), b)), un('bougies-autre-marche'), 'unite');
});

t('pratique : la coupe hors des bougies', () => {
  eq(
    refus(depot(exercice(), bougies({ coupe: '2030-01-03T20:59:00Z' }))),
    un('coupe-hors-bougies'),
    'autre coupe',
  );
  const apres = bougies();
  apres.detail = serie('H1', '2030-01-04T00:00:00Z', H, 30);
  eq(refus(depot(exercice(), apres)), un('coupe-hors-bougies'), 'detail apres la coupe');
  const long = bougies();
  long.film = serie('H1', '2030-01-06T21:00:00Z', 24 * H, 30);
  eq(refus(depot(exercice(), long)), un('coupe-hors-bougies'), 'film apres son jusqua');
});

t('pratique : des bougies sans exercice sont refusees, nommees', () => {
  const d = { 'pratique/orpheline.bougies.json': bougies() };
  eq(refus(d), ['pratique pratique/orpheline.bougies.json bougies-sans-exercice'], 'orphelines');
});

const COURS = process.env.PEDAGOGIE_CONTENU;
if (COURS && existsSync(join(COURS, 'pratique'))) {
  t('pratique : le cours prive charge ses exercices sans un refus', () => {
    const noms = readdirSync(join(COURS, 'pratique')).map((f) => `pratique/${f}`);
    const src = {
      commit: 'cours',
      noms,
      lire: (nom) => readFileSync(join(COURS, nom), 'utf8'),
      octets: (nom) => readFileSync(join(COURS, nom)),
    };
    const lot = C.construire(src, null);
    eq(lot.refus, [], 'refus du cours');
    eq(lot.contenus.length * 2, noms.length, 'une ligne par paire de fichiers');
    process.stdout.write(`cours : ${lot.contenus.length} exercices de pratique, 0 refus\n`);
  });
} else process.stdout.write('cours prive : non joue (PEDAGOGIE_CONTENU absent)\n');

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
