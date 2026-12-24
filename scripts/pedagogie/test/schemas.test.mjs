// test/schemas.test.mjs : banc des schemas (schemas/*.schema.json) et des patrons (patrons/*.md).
// contrat : REGLES §14, section Generateurs
// Sans framework ni dependance : `node test/schemas.test.mjs` imprime `OK n/n` et sort 0, ou `KO ...` et sort 1.
// Le validateur ci-dessous est ecrit a la main (sous-ensemble de lib/schema.mjs, additionalProperties compris) ;
// chaque famille a un exemple FICTIF valide, puis des mutations qui doivent rougir (sinon le schema ne mord pas).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const SCHEMAS = join(ICI, '..', 'schemas');
const PATRONS = join(ICI, '..', 'patrons');

const FAMILLES = [
  'manifeste',
  'asr',
  'cues',
  'chapitres',
  'satellites',
  'claims',
  'verdicts',
  'notions',
  'banque',
  'banque-cas',
  'remarques',
  'repli-ia',
  'captures',
  'plaques',
  'attendus',
  'avant-test',
  'epreuve',
  'pratique',
  'pratique-bougies',
  'sous-titres',
];
const SORTIES = ['chapitreur.sortie', 'redacteur.sortie', 'verificateur.sortie'];
const MOTS_CLES = [
  'type',
  'required',
  'properties',
  'additionalProperties',
  'enum',
  'items',
  'minLength',
  'maxLength',
  'pattern',
  'minimum',
  'if',
  'then',
  'else',
];
const ANNOTATIONS = ['$schema', '$id', '$comment', 'title', 'description', 'examples', 'default'];
// sorties modele : mots-cles minimaux (les contraintes de longueur, de motif et de borne vivent dans le code appelant)
const MOTS_SORTIE = [
  'type',
  'properties',
  'required',
  'additionalProperties',
  'enum',
  'items',
  'description',
];

let n = 0;
const ko = [];
function verifier(nom, ok, detail = '') {
  n++;
  if (!ok) ko.push(`${nom}${detail ? ` : ${detail}` : ''}`);
}

// ---------- validateur maison ----------
const typeDe = (v) =>
  v === null
    ? 'null'
    : Array.isArray(v)
      ? 'array'
      : typeof v === 'number'
        ? Number.isInteger(v)
          ? 'integer'
          : 'number'
        : typeof v;
const accepte = (t, v) => t === typeDe(v) || (t === 'number' && typeDe(v) === 'integer');
function valider(s, v, ch = '$', e = []) {
  if (s === true) return e;
  if (s === false) {
    e.push(`${ch} interdit`);
    return e;
  }
  if ('type' in s) {
    const t = [].concat(s.type);
    if (!t.some((x) => accepte(x, v))) {
      e.push(`${ch} type ${t.join('|')} attendu`);
      return e;
    }
  }
  if (s.enum && !s.enum.some((x) => JSON.stringify(x) === JSON.stringify(v)))
    e.push(`${ch} hors enum`);
  if (typeof v === 'string') {
    if ('minLength' in s && [...v].length < s.minLength) e.push(`${ch} minLength`);
    if ('maxLength' in s && [...v].length > s.maxLength) e.push(`${ch} maxLength`);
    if ('pattern' in s && !new RegExp(s.pattern, 'u').test(v)) e.push(`${ch} pattern`);
  }
  if (typeof v === 'number' && 'minimum' in s && v < s.minimum) e.push(`${ch} minimum`);
  if (Array.isArray(v) && s.items) v.forEach((x, i) => valider(s.items, x, `${ch}[${i}]`, e));
  if (typeDe(v) === 'object') {
    for (const k of s.required || [])
      if (!Object.prototype.hasOwnProperty.call(v, k)) e.push(`${ch}.${k} requis`);
    const p = s.properties || {};
    for (const [k, x] of Object.entries(v)) {
      if (Object.prototype.hasOwnProperty.call(p, k)) valider(p[k], x, `${ch}.${k}`, e);
      else if ('additionalProperties' in s) valider(s.additionalProperties, x, `${ch}.${k}`, e);
    }
  }
  if ('if' in s) {
    const branche = valider(s.if, v, ch, []).length === 0 ? s.then : s.else;
    if (branche !== undefined) valider(branche, v, ch, e);
  }
  return e;
}
/** Parcourt chaque noeud de schema : fn(noeud, chemin). */
function parcourir(s, fn, ch = '#') {
  if (!s || typeof s !== 'object') return;
  fn(s, ch);
  for (const [k, x] of Object.entries(s.properties || {}))
    parcourir(x, fn, `${ch}/properties/${k}`);
  if (s.items && typeof s.items === 'object') parcourir(s.items, fn, `${ch}/items`);
  if (s.additionalProperties && typeof s.additionalProperties === 'object')
    parcourir(s.additionalProperties, fn, `${ch}/additionalProperties`);
  for (const k of ['if', 'then', 'else'])
    if (s[k] && typeof s[k] === 'object') parcourir(s[k], fn, `${ch}/${k}`);
}

// ---------- exemples fictifs (identifiant 1000000001, texte invente) ----------
const V = '1000000001';
const C1 = `${V}-c001`;
const H = (c) => c.repeat(64);
const cues = [
  { i: 0, debutMs: 0, finMs: 4000, texte: 'On regarde la tendance de fond avant tout.' },
  {
    i: 1,
    debutMs: 4000,
    finMs: 95000,
    texte: 'Ensuite on attend que le prix revienne sur la zone.',
  },
];
const claim = {
  id: C1,
  cueIndex: 0,
  cueFin: 0,
  verbatim: 'on regarde la tendance de fond avant tout',
  texte: 'On regarde la tendance de fond avant tout.',
  type: 'CADRE',
  notion: 'tendance-de-fond',
  cadre: 'technique',
  confiance: 'SUR',
  abandonne: false,
};
const NID = 'comprehension-de-marche.tendance-de-fond';
const EX = {
  // Les bruts restent a l'abri (cle abri), le rendu et la sortie ASR y sont empreintes.
  manifeste: {
    produitPar: 'fictif',
    abri: '/abri-fictif',
    ids: {
      [V]: {
        role: 'principale',
        module: 'comprehension-de-marche',
        servi: true,
        alias: null,
        dureeSec: 95,
        rendu: {
          fichier: `rendus/${V}.mp4`,
          octets: 1000,
          dureeFfprobeMs: 95000,
          hauteur: 1080,
          sha256: H('b'),
        },
        asr: { fichier: `asr/${V}.asr.json`, sha256: H('c') },
        pistes: [
          {
            role: 'reference',
            origine: 'asr-local',
            fichier: `corpus/norm/${V}.cues.json`,
            nbCues: 2,
            langueMesuree: 'fr',
            sha256: H('a'),
          },
        ],
        lexical: [],
        zonesCassees: [],
      },
    },
  },
  asr: {
    id: V,
    produitPar: `asr-local.py --id ${V}`,
    modele: 'large-v3',
    device: 'cpu',
    computeType: 'int8',
    // Champs que asr-local.py ecrit toujours, exiges par le schema
    snapshot: 'a'.repeat(40),
    resegment: true,
    sha256Entree: 'b'.repeat(64),
    sha256Termes: 'c'.repeat(64),
    parametres: { beam: 5 },
    langueDetectee: 'fr',
    dureeMs: 95000,
    cues,
    mots: [{ w: 'On', debutMs: 0, finMs: 300, p: 0.91 }],
  },
  cues: { videoId: V, produitPar: 'fictif', origine: 'asr-local', cues },
  chapitres: {
    videoId: V,
    patron: 'chapitreur',
    produitPar: 'fictif',
    chapitres: [
      {
        index: 1,
        cueDebut: 0,
        cueFin: 1,
        debutMs: 0,
        finMs: 95000,
        titre: 'la tendance de fond',
        gestes: ['ouvrir l unite de temps superieure'],
        couche: 'enseignable',
        notions: ['comprehension-de-marche.tendance-de-fond'],
        claimIds: [C1],
      },
    ],
  },
  satellites: {
    videoId: V,
    produitPar: 'fictif',
    couches: {
      enseignable: [1],
      'contextuel-jete': [],
      'correction-en-direct-avant': [],
      'correction-en-direct-apres': [],
    },
    gestes: [{ chapitre: 1, geste: 'ouvrir l unite de temps superieure' }],
  },
  claims: { videoId: V, patron: 'redacteur-claims', produitPar: 'fictif', claims: [claim] },
  verdicts: {
    videoId: V,
    produitPar: 'fictif',
    // Cinq familles, direction comprise (verifier-claims.mjs FAMILLES).
    contreEpreuve: {
      semes: 5,
      rejetes: 5,
      familles: {
        negation: 'rejete',
        chiffre: 'rejete',
        entite: 'rejete',
        ajout: 'rejete',
        direction: 'rejete',
      },
    },
    verdicts: [
      {
        claimId: C1,
        A: { verdict: 'SOUTENU', raisons: [] },
        B: { verdict: 'SOUTENU', preuve: 'la tendance de fond', motif: 'porte par le cue' },
        final: 'SOUTENU',
        couche: 'enseignable',
      },
    ],
  },
  notions: {
    videoId: V,
    module: 'comprehension-de-marche',
    produitPar: 'fictif',
    notions: [
      {
        notionId: NID,
        libelle: 'Tendance de fond',
        cadre: 'technique',
        claims: [C1],
        // Enonces marques et alias, lus par la phase 12.
        enonces: [
          {
            claimId: C1,
            texte: 'La tendance de fond se lit avant tout le reste.',
            marque: 'CADRE',
          },
        ],
        alias: [],
        ancres: [{ debutMs: 0, finMs: 4000 }],
        referenceMinutee: { claimId: C1, debutMs: 0 },
        relations: [],
        statut: 'active',
      },
    ],
    ecartes: [],
  },
  banque: {
    items: [
      {
        id: 'q1',
        notionId: NID,
        claimId: C1,
        forme: 'choix',
        enonce: 'Que regarde-t-on en premier ?',
        options: ['la tendance', 'le volume'],
        reponse: 0,
        explication: 'Voir la minute citee.',
        ancre: { videoId: V, debutMs: 0 },
        abstention: false,
      },
    ],
  },
  'banque-cas': {
    items: [
      {
        id: 'cas-1',
        notionId: NID,
        claimId: null,
        forme: 'qcm',
        enonce: 'Cas fictif : que fais-tu ?',
        options: ['le premier choix', 'le second choix', 'le dernier choix'],
        reponse: 1,
        explication: 'Explication fictive.',
        ancre: null,
        abstention: false,
        difficulte: 2,
        pieges: ['croit-le-premier', null, 'croit-le-dernier'],
      },
    ],
  },
  remarques: {
    remarques: [{ id: 'r1', claimId: C1, videoId: V, debutMs: 0, texte: 'Remarque fictive.' }],
  },
  'repli-ia': {
    items: [
      { id: 'p1', notionId: NID, pointeur: { videoId: V, tDebut: 0, tFin: 4, notionId: NID } },
    ],
  },
  captures: [
    {
      id: `${V}_12`,
      fichier: `captures/${V}/${V}_12.webp`,
      avif: `captures/${V}/${V}_12.avif`,
      instantMs: 12000,
      rendition: { hauteur: 1080, maximale: true },
      bulle: { x: 1500, y: 0, w: 420, h: 300 },
      zonesPrivees: [{ x: 1500, y: 0, w: 420, h: 300 }],
      cadreDeclare: false,
      recadrage: { x: 0, y: 0, w: 1500, h: 1080 },
      largeurSource: 1920,
      hauteurSource: 1080,
      alt: '',
      zonesMasquees: [],
      releve: { paire: null, uniteDeTemps: null, date: null },
      claimId: null,
      octets: 120000,
    },
  ],
  plaques: {
    produitPar: 'fictif',
    plaques: [
      {
        slug: 'prop-firms',
        fichier: 'plaques/prop-firms.webp',
        avif: 'plaques/prop-firms.avif',
        octets: 150000,
        outil: null,
        modele: null,
        jobId: null,
        prompt: null,
        date: null,
        sha256Original: H('b'),
        c2paOriginal: false,
        provenanceWebp: 'plaques.json',
        // Le choix vient toujours de plaques/choix.json, jamais null.
        choixEliott: {
          date: '2026-09-24',
          reponse: 'Reponse fictive : je garde la P02.',
          proposition: 'P02',
        },
        // Le droit d'usage de l'image generee se trace.
        licence: {
          fournisseur: 'fournisseur-fictif',
          plan: 'plan-fictif',
          conditions: 'https://exemple.invalid/conditions',
          luLe: '2026-09-24',
        },
      },
    ],
  },
  attendus: {
    enonceSha256: H('c'),
    criteres: [
      {
        id: 'c1',
        idee: 'Idee fictive une.',
        etats: {
          present: 'Fictif, present.',
          partiel: 'Fictif, en partie.',
          absent: 'Fictif, absent.',
        },
        pointeur: `vimeo:${V} 00:01:30`,
      },
      {
        id: 'c2',
        idee: 'Idee fictive deux.',
        etats: { present: 'Fictif, present.', absent: 'Fictif, absent.' },
        pointeur: null,
      },
    ],
    erreurTypique: { critere: 'c2', descripteur: 'Erreur fictive.' },
  },
  'sous-titres': {
    videoId: '1000000001',
    produitPar: 'fictif',
    retires: [{ debutMs: 6000, finMs: 9000 }],
    membres: [{ debutMs: 2000, finMs: 4000, dit: 'question' }],
    lignes: [
      { debutMs: 0, finMs: 2000, texte: 'Une phrase fictive.' },
      { debutMs: 2000, finMs: 4000, texte: 'Un membre pose une question.', membre: true },
    ],
  },
  'chapitreur.sortie': {
    chapitres: [
      { cueDebut: 0, cueFin: 1, titre: 'la tendance de fond', gestes: [], couche: 'enseignable' },
    ],
  },
  // libelleNotion est requis dans la sortie du modele (objets fermes), "" = aucun libelle.
  'redacteur.sortie': { claims: [{ ...(({ id, ...r }) => r)(claim), libelleNotion: '' }] },
  'verificateur.sortie': {
    videoId: V,
    verificateur: 'B',
    verdicts: [
      {
        claimId: 'k001',
        verdict: 'SOUTENU',
        preuve: 'la tendance de fond',
        motif: 'porte par le cue',
      },
    ],
  },
};
// formes vides servies par la phase 02 (tests.mjs --amorcer)
// The before-test of a module: ids of its test bank (the bounds and the cross check live in chargeur.mjs).
EX['avant-test'] = { items: ['t-fictif-1', 't-fictif-2'] };
// The top of the file only: what a market must be is judged by the app's own schema (chargeur-epreuve.test.mjs).
EX.epreuve = {
  version: 1,
  source: 'Des marches fictifs.',
  objectifs: {},
  risque: {},
  revoir: {},
  matins: [],
  instants: [],
};
// The practice on a real market: one fictive exercise and its candles (bounds, order and cut live in chargeur.mjs).
EX.pratique = {
  id: 'eurusd-2030-01-07-fictif',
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
      options: ['a', 'b'],
      attendu: 0,
    },
  ],
  note_processus: { regles: ['Regle fictive.'] },
  issue: { dit_par_eliott: false, sens: 'hausse' },
  estompage: [],
  relecture: { auteur: 'banc', relecteur: null, citations_verifiees: false },
};
EX['pratique-bougies'] = {
  instrument: 'EURUSD',
  coupe: '2030-01-04T20:59:00Z',
  contexte: {
    unite: 'D1',
    bougies: [{ t: '2030-01-03T00:00:00Z', o: 1.1, h: 1.101, l: 1.099, c: 1.1005 }],
  },
  detail: {
    unite: 'H1',
    bougies: [{ t: '2030-01-03T00:00:00Z', o: 1.1, h: 1.101, l: 1.099, c: 1.1005 }],
  },
  film: {
    unite: 'H1',
    bougies: [{ t: '2030-01-03T00:00:00Z', o: 1.1, h: 1.101, l: 1.099, c: 1.1005 }],
  },
};
const VIDES = {
  banque: { items: [] },
  'banque-cas': { items: [] },
  remarques: { remarques: [] },
  'repli-ia': { items: [] },
  captures: [],
};
// une mutation profonde par famille : elle doit rougir
const PROFONDES = {
  manifeste: (d) => {
    d.ids[V].role = 'bonus';
  },
  asr: (d) => {
    d.id = 'abc';
  },
  cues: (d) => {
    d.origine = 'vimeo-fr-x-autogen';
  },
  chapitres: (d) => {
    d.chapitres[0].couche = 'autre';
  },
  satellites: (d) => {
    delete d.couches['contextuel-jete'];
  },
  claims: (d) => {
    d.claims[0].cadre = 'macro';
  },
  verdicts: (d) => {
    d.verdicts[0].final = 'PEUT-ETRE';
  },
  notions: (d) => {
    d.notions[0].statut = 'supprimee';
  },
  banque: (d) => {
    d.items[0].abstention = 'non';
  },
  'banque-cas': (d) => {
    d.items[0].difficulte = 4;
  },
  pratique: (d) => {
    d.etapes[0].unite = 'M5';
  },
  'pratique-bougies': (d) => {
    d.film.bougies[0].t = '2030-01-06';
  },
  'sous-titres': (d) => {
    d.membres[0].dit = 'autre';
  },
  remarques: (d) => {
    d.remarques[0].debutMs = -1;
  },
  'repli-ia': (d) => {
    d.items[0].pointeur.intrus = true;
  },
  captures: (d) => {
    d[0].bulle.w = 0;
  },
  plaques: (d) => {
    d.plaques[0].slug = 'inconnu';
  },
  attendus: (d) => {
    delete d.criteres[1].etats.absent;
  },
  epreuve: (d) => {
    delete d.matins;
  },
  'avant-test': (d) => {
    d.items[0] = 'Id Fictif';
  },
  'chapitreur.sortie': (d) => {
    d.chapitres[0].couche = 'autre';
  },
  'redacteur.sortie': (d) => {
    d.claims[0].type = 'RUMEUR';
  },
  'verificateur.sortie': (d) => {
    d.verificateur = 'A';
  },
};
const cloner = (x) => JSON.parse(JSON.stringify(x));

// ---------- 1. inventaire : ni manquant ni intrus ----------
const attendus = [...FAMILLES, ...SORTIES].map((f) => `${f}.schema.json`).sort();
const presents = existsSync(SCHEMAS)
  ? readdirSync(SCHEMAS)
      .filter((f) => f.endsWith('.json'))
      .sort()
  : [];
verifier(
  'inventaire des schemas',
  JSON.stringify(attendus) === JSON.stringify(presents),
  `attendus ${attendus.length}, presents ${presents.length}`,
);

// ---------- 2. chaque schema : JSON valide, mots-cles permis, exemple vert, mutations rouges ----------
const schemas = {};
for (const f of [...FAMILLES, ...SORTIES]) {
  let s;
  try {
    s = JSON.parse(readFileSync(join(SCHEMAS, `${f}.schema.json`), 'utf8'));
  } catch (e) {
    verifier(`${f} json`, false, e.message);
    continue;
  }
  verifier(`${f} json`, true);
  schemas[f] = s;
  const sortie = SORTIES.includes(f);
  const permis = sortie ? MOTS_SORTIE : [...MOTS_CLES, ...ANNOTATIONS];
  const horsListe = [];
  const nonFermes = [];
  parcourir(s, (x, ch) => {
    for (const k of Object.keys(x)) if (!permis.includes(k)) horsListe.push(`${ch}/${k}`);
    // Une branche if/then/else precise un objet deja ferme par son parent : elle n'a pas a se fermer elle-meme
    // (le parent refuse deja toute propriete en trop). Tout autre noeud d'objet reste ferme.
    const branche = /\/(if|then|else)(\/|$)/.test(ch);
    if (
      !branche &&
      x.properties &&
      x.additionalProperties !== false &&
      !(typeof x.additionalProperties === 'object')
    )
      nonFermes.push(ch);
    if (sortie && x.properties) {
      const req = [...(x.required || [])].sort().join(',');
      if (req !== Object.keys(x.properties).sort().join(','))
        nonFermes.push(`${ch} required incomplet`);
    }
  });
  verifier(`${f} mots-cles permis`, !horsListe.length, horsListe.join(' '));
  verifier(
    `${f} objets fermes${sortie ? ' et required complet' : ''}`,
    !nonFermes.length,
    nonFermes.join(' '),
  );
  const ex = EX[f];
  const err = valider(s, ex);
  verifier(`${f} exemple fictif valide`, !err.length, err.join(' ; '));
  if (VIDES[f]) verifier(`${f} forme vide valide`, !valider(s, VIDES[f]).length);
  // mutation 1 : une cle requise retiree (a la racine, ou dans le premier element d'un tableau racine)
  const m1 = cloner(ex);
  const cible1 = Array.isArray(m1) ? m1[0] : m1;
  const req = (Array.isArray(m1) ? s.items : s).required || [];
  delete cible1[req[0]];
  verifier(`${f} cle requise retiree rougit`, req.length > 0 && valider(s, m1).length > 0);
  // mutation 2 : une cle intruse (additionalProperties false)
  const m2 = cloner(ex);
  (Array.isArray(m2) ? m2[0] : m2).intrus = 1;
  verifier(`${f} cle intruse rougit`, valider(s, m2).length > 0);
  // mutation 3 : profonde (enum, motif, minimum ou objet ferme en profondeur)
  const m3 = cloner(ex);
  PROFONDES[f](m3);
  verifier(`${f} mutation profonde rougit`, valider(s, m3).length > 0);
}

// ---------- 3. temoin 25 bis du prompt : {"videoId":1} sous chapitres/ ----------
if (schemas.chapitres)
  verifier('temoin 25 bis rougit', valider(schemas.chapitres, { videoId: 1 }).length > 0);

// ---------- 4. compatibilite avec le validateur de la porte (lib/schema.mjs), s'il est present ----------
const pLib = join(ICI, '..', 'lib', 'schema.mjs');
if (existsSync(pLib)) {
  const lib = await import(pathToFileURL(pLib).href);
  for (const f of FAMILLES) {
    if (!schemas[f]) continue;
    let casse = '';
    try {
      lib.verifierSchema(schemas[f]);
    } catch (e) {
      casse = e.message;
    }
    verifier(`${f} accepte par lib/schema.mjs`, !casse, casse);
    if (!casse) {
      const e = lib.validerDocument(schemas[f], EX[f]);
      verifier(`${f} exemple valide pour lib/schema.mjs`, !e.length, e.join(' ; '));
    }
  }
}

// ---------- 5. patrons : presence, ecriture, motifs ----------
const PAT = ['chapitreur', 'redacteur-claims', 'verificateur-claims', 'fiche'];
// motifs assembles a l'execution (ce fichier vit dans un depot public scanne par les memes motifs)
const prenomFaux = new RegExp(`\\b${'Elio'}t\\b|\\b${'Elio'}tt{2,}\\b`, 'i');
// Ces deux listes (marqueurs de l'ancien cadre, blocs du glossaire) ont leur proprietaire dans la constitution privee ;
// leur contenu est deja public (l'app affiche la fenetre, la coupure, les blocs). Rangees par ordre alphabetique : une
// alternative de motif et une liste comparee triee ne dependent pas de l'ordre, et la suite de la constitution n'est pas
// recopiee dans le depot public. Piste : un seul proprietaire, cote dossier de prompts.
const ancienCadre = new RegExp(
  [
    '(une seule prise|un seul risque) par jour',
    '13 ?h ?(-|a|à) ?16 ?h',
    '\\bM' + '15\\b',
    '\\bM' + '5\\b',
    'aucune ' + 'partielle',
    'BE au RR?' + '1',
    'break-?even au RR?' + '1',
    'coupure (à )?' + '20 ?h',
    'sans ' + 'partielle',
    'TP (fixe|fige|figé) (à |au )?RR ?' + '3',
    'un seul risque/jour',
  ].join('|'),
  'i',
);
const MARQUEUR = 'cadre-abandonne-' + '2026-08-03';
const cheminPrive = new RegExp(`[A-Za-z]:[\\\\/]Users[\\\\/]|${'Claude'}Data`, 'i');
const GLOSSAIRE = [
  'analogie',
  'auto-eval',
  'capture',
  'checklist',
  'citation',
  'definition',
  'exercice',
  'hors-perimetre',
  'lien-replay',
  'piege',
  'schema',
];
for (const p of PAT) {
  const f = join(PATRONS, `${p}.md`);
  if (!existsSync(f)) {
    verifier(`patron ${p} present`, false);
    continue;
  }
  verifier(`patron ${p} present`, true);
  const t = readFileSync(f, 'utf8');
  verifier(
    `patron ${p} sans cadratin, demi-cadratin, apostrophe courbe ni signe moins`,
    !/[\u2014\u2013\u2019\u2212]/.test(t),
  );
  verifier(`patron ${p} prenom en deux t`, !prenomFaux.test(t) && t.includes('Eliott'));
  const nonMarquees = t.split('\n').filter((l) => ancienCadre.test(l) && !l.includes(MARQUEUR));
  verifier(
    `patron ${p} ancien cadre seulement sur lignes marquees`,
    !nonMarquees.length,
    nonMarquees.join(' | '),
  );
  verifier(`patron ${p} sans chemin prive`, !cheminPrive.test(t));
  verifier(`patron ${p} porte le contrat`, t.includes('contrat : REGLES §14, section Generateurs'));
  verifier(`patron ${p} ne nomme aucun modele en dur`, !/\b(sonnet|haiku|fable)\b/i.test(t));
}
const fiche = existsSync(join(PATRONS, 'fiche.md'))
  ? readFileSync(join(PATRONS, 'fiche.md'), 'utf8')
  : '';
const blocs = [...new Set([...fiche.matchAll(/^::: ([a-z-]+)/gm)].map((m) => m[1]))].sort();
verifier(
  'fiche : blocs = glossaire ferme de REGLES §8',
  JSON.stringify(blocs) === JSON.stringify([...GLOSSAIRE].sort()),
  blocs.join(','),
);
verifier('fiche : citation canonique [<id> mm:ss] « ... »', /\[<id> mm:ss\] « /.test(fiche));
const rel = (p) =>
  existsSync(join(PATRONS, `${p}.md`)) ? readFileSync(join(PATRONS, `${p}.md`), 'utf8') : '';
verifier(
  'chapitreur : rend des index de cue, jamais un temps',
  /cueDebut/.test(rel('chapitreur')) && /jamais un temps/.test(rel('chapitreur')),
);
verifier(
  'redacteur : verbatim et cadre',
  /verbatim/.test(rel('redacteur-claims')) && /`biais`/.test(rel('redacteur-claims')),
);
verifier(
  'verificateur : sortie B a trois etats',
  /"verificateur": "B"/.test(rel('verificateur-claims')) &&
    /`INCERTAIN`/.test(rel('verificateur-claims')),
);
// les trois patrons modele ne demandent aucune cle que leur schema de sortie refuserait
for (const [p, s] of [
  ['chapitreur', 'chapitreur.sortie'],
  ['redacteur-claims', 'redacteur.sortie'],
  ['verificateur-claims', 'verificateur.sortie'],
]) {
  const bloc = /```json\n([\s\S]*?)```/.exec(rel(p));
  let doc = null;
  try {
    doc = bloc ? JSON.parse(bloc[1]) : null;
  } catch {
    doc = null;
  }
  const e = doc && schemas[s] ? valider(schemas[s], doc) : ['exemple du patron illisible'];
  verifier(`${p} : exemple du patron conforme a ${s}`, !e.length, e.join(' ; '));
}

// asr.schema.json exige ce que asr-local.py ecrit toujours (--termes est toujours passe
// en U4) ; un .asr.json de l'ancienne version, sans epinglage, ne valide plus.
{
  const s = JSON.parse(readFileSync(join(SCHEMAS, 'asr.schema.json'), 'utf8'));
  const sain = {
    id: '1000000001',
    produitPar: 'asr-local.py --in x.mp4 --id 1000000001',
    modele: 'large-v3',
    snapshot: 'a'.repeat(40),
    resegment: true,
    sha256Entree: 'b'.repeat(64),
    sha256Termes: 'c'.repeat(64),
    device: 'cuda',
    computeType: 'float16',
    parametres: {},
    langueDetectee: 'fr',
    dureeMs: 1000,
    cues: [],
    mots: [],
  };
  const e0 = valider(s, sain, '$', []);
  verifier('asr R1-m5 : sortie complete de asr-local.py valide', e0.length === 0, e0.join(' | '));
  for (const k of [
    'snapshot',
    'resegment',
    'sha256Entree',
    'sha256Termes',
    'device',
    'computeType',
  ]) {
    const x = { ...sain };
    delete x[k];
    verifier(`asr R1-m5 : ${k} absent rougit`, valider(s, x, '$', []).length > 0);
  }
  for (const [k, v] of [
    ['modele', 'medium'],
    ['resegment', false],
    ['sha256Termes', null],
    ['snapshot', null],
  ])
    verifier(
      `asr R1-m5 : ${k}=${JSON.stringify(v)} rougit`,
      valider(s, { ...sain, [k]: v }, '$', []).length > 0,
    );
}

// ---------- V2-m3 : tout chemin de fichier du manifeste et de captures.json est relatif, jamais absolu ni `..` ----------
{
  const libV = await import(pathToFileURL(join(ICI, '..', 'lib', 'schema.mjs')).href);
  const RELATIFS = ['corpus/vtt/1000000001.vtt', 'rendus/a..b.mp4'];
  const REFUSES = [
    'C:/x/y.vtt',
    'd:\\x\\y.vtt',
    '/abs/y.vtt',
    '\\\\srv\\y.vtt',
    '../x.vtt',
    'corpus/../../x.vtt',
    'corpus\\..\\x.vtt',
    '..',
  ];
  const feuilles = (o, cles, pre = []) =>
    o && typeof o === 'object'
      ? Object.entries(o).flatMap(([k, v]) =>
          typeof v === 'string' && cles.includes(k)
            ? [[...pre, k]]
            : feuilles(v, cles, [...pre, k]),
        )
      : [];
  const poser = (o, ch, v) => {
    const d = JSON.parse(JSON.stringify(o));
    ch.slice(0, -1).reduce((x, k) => x[k], d)[ch[ch.length - 1]] = v;
    return d;
  };
  const man = JSON.parse(JSON.stringify(EX.manifeste));
  man.ids[V].pistes.push({
    role: 'temoin',
    origine: 'vimeo-fr-x-autogen',
    fichier: `corpus/vtt/${V}.vtt`,
    nbCues: 2,
    langueMesuree: 'fr',
    sha256: H('d'),
    brut: { fichier: `rendus/${V}.fr-x-autogen.vtt`, sha256: H('e') },
  });
  for (const [nom, doc, cles, min] of [
    ['manifeste', man, ['fichier'], 3],
    ['captures', EX.captures, ['fichier', 'avif'], 2],
  ]) {
    const s = schemas[nom];
    const ch = feuilles(doc, cles);
    verifier(
      `${nom} V2-m3 : champs de chemin eprouves (${ch.map((c) => c.join('.')).join(', ')})`,
      ch.length >= min,
    );
    for (const c of ch) {
      for (const v of RELATIFS) {
        const d = poser(doc, c, v);
        verifier(
          `${nom} V2-m3 : ${c.join('.')} = ${v} valide`,
          !valider(s, d).length && !libV.validerDocument(s, d).length,
        );
      }
      for (const v of REFUSES) {
        const d = poser(doc, c, v);
        verifier(
          `${nom} V2-m3 : ${c.join('.')} = ${v} rougit`,
          valider(s, d).length > 0 && libV.validerDocument(s, d).length > 0,
        );
      }
    }
  }
}

// ---------- R1-M1 : la reference vient de l'ASR local, un temoin de Vimeo, dans le schema meme ----------
{
  const libD3 = await import(pathToFileURL(join(ICI, '..', 'lib', 'schema.mjs')).href);
  const sM = schemas.manifeste;
  const avec = (piste) => {
    const d = JSON.parse(JSON.stringify(EX.manifeste));
    d.ids[V].pistes.push(piste);
    return d;
  };
  const piste = (role, origine) => ({
    role,
    origine,
    fichier: `corpus/vtt/${V}.vtt`,
    nbCues: 2,
    langueMesuree: 'fr',
    sha256: H('d'),
    brut: { fichier: `rendus/${V}.fr-x-autogen.vtt`, sha256: H('e') },
  });
  const cas = [
    ['temoin vimeo', piste('temoin', 'vimeo-fr-x-autogen'), true],
    ['reference vimeo', piste('reference', 'vimeo-fr-x-autogen'), false],
    ['temoin asr-local', piste('temoin', 'asr-local'), false],
  ];
  for (const [nom, p, attendu] of cas) {
    const d = avec(p);
    verifier(
      `manifeste D3 : ${nom} ${attendu ? 'valide' : 'rougit'} (banc)`,
      !valider(sM, d).length === attendu,
    );
    verifier(
      `manifeste D3 : ${nom} ${attendu ? 'valide' : 'rougit'} (lib/schema.mjs)`,
      !libD3.validerDocument(sM, d).length === attendu,
    );
  }
  for (const [nom, s] of [
    ['then sans if', { then: { type: 'string' } }],
    ['else sans if', { else: { type: 'string' } }],
    ['if sans branche', { if: { type: 'string' } }],
  ]) {
    let casse = '';
    try {
      libD3.verifierSchema(s);
    } catch (e) {
      casse = e.message;
    }
    verifier(
      `lib/schema.mjs : ${nom} refuse (regle ignoree en silence)`,
      /incomplet/.test(casse),
      casse,
    );
  }
}

if (ko.length) {
  for (const k of ko) process.stdout.write(`KO ${k}\n`);
  process.stdout.write(`KO ${n - ko.length}/${n}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
process.exit(0);
