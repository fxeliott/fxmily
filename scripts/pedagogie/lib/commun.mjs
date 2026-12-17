// lib/commun.mjs : fonctions partagees des generateurs de la phase 02 (pedagogie Fxmily v3).
// contrat : REGLES §14, section Generateurs (la constitution est la norme ; ceci est l'outillage).
// Aucune dependance npm, aucun reseau. Toute sortie JSON passe par ecrireJson (forme canonique),
// tout produitPar est SANS horloge (deux passes egales rendent les memes octets), l'heure vit dans
// <famille>/<id>.run.json ecrit par ecrireRun.
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  openSync,
  fstatSync,
  writeSync,
  closeSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, dirname, isAbsolute, join, relative, sep } from 'node:path';

export const CODES = { OK: 0, ROUGE: 1, AVEUGLE: 2 };

/** Arguments : positionnels et drapeaux --cle valeur ou --cle=valeur ou --drapeau. */
export function args(argv = process.argv.slice(2)) {
  const pos = [];
  const opt = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) opt[a.slice(2, eq)] = a.slice(eq + 1);
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) opt[a.slice(2)] = argv[++i];
      else opt[a.slice(2)] = true;
    } else pos.push(a);
  }
  return { pos, opt };
}

/** Sort en imprimant sur stderr ; code 2 = mesure impossible (FAIL-AVEUGLE cote porte). */
export function aveugle(message) {
  process.stderr.write(`FAIL-AVEUGLE ${message}\n`);
  process.exit(CODES.AVEUGLE);
}

/** Tri canonique recursif des cles : un meme objet rend toujours les memes octets. */
export function canonique(v) {
  if (Array.isArray(v)) return v.map(canonique);
  if (v && typeof v === 'object') {
    const o = {};
    for (const k of Object.keys(v).sort()) o[k] = canonique(v[k]);
    return o;
  }
  return v;
}

export function lireJson(p) {
  try {
    return JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''));
  } catch (e) {
    aveugle(`json illisible : ${p} (${e.message.split('\n')[0]})`);
  }
}

/**
 * Ecriture atomique : temporaire du meme dossier puis renameSync (un lecteur concurrent lisait un JSON
 * tronque). Sous Windows le renommage echoue tant qu'un lecteur tient la cible : jusqu'a 100 essais espaces de 10 ms.
 */
export function ecrireJson(p, obj) {
  mkdirSync(dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  writeFileSync(tmp, JSON.stringify(canonique(obj), null, 1) + '\n', 'utf8');
  for (let essai = 1; ; essai++) {
    try {
      renameSync(tmp, p);
      return;
    } catch (e) {
      if (essai >= 100 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code)) {
        try {
          unlinkSync(tmp);
        } catch {
          /* le temporaire a deja disparu */
        }
        throw e;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
    }
  }
}

/** Text of a file, or null when the path does not exist; read once, with no prior existence check. */
export function lireSiPresent(p) {
  try {
    return readFileSync(p, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
    throw e;
  }
}

/** Same as lireJson, but null when the path does not exist; the file is read once. A file that holds `null` is not an absent one: refused. */
export function lireJsonSiPresent(p) {
  let valeur;
  try {
    const texte = lireSiPresent(p);
    if (texte === null) return null;
    valeur = JSON.parse(texte.replace(/^﻿/, ''));
  } catch (e) {
    aveugle(`json illisible : ${p} (${e.message.split('\n')[0]})`);
  }
  if (valeur === null) aveugle(`json illisible : ${p} (null)`);
  return valeur;
}

/** Appends a line through a single descriptor; the header is written first when the file is empty. */
export function ajouterLigne(f, entete, ligne) {
  const fd = openSync(f, 'a');
  try {
    if (fstatSync(fd).size === 0) writeSync(fd, entete);
    writeSync(fd, ligne);
  } finally {
    closeSync(fd);
  }
}

/** Empreinte d'une liste de fichiers de code, relatifs a dossier ; un fichier absent entre par son nom. */
export function empreinteCode(dossier, fichiers) {
  return sha256Texte(
    fichiers.map((f) => lireSiPresent(join(dossier, f)) ?? `absent:${f}`).join('\n'),
  );
}

/** Code qui produit les notions : fiches.mjs l'ecrit au run.json, pipeline.mjs le relit. */
export const CODE_NOTIONS = ['fiches.mjs', 'lib/commun.mjs', 'schemas/notions.schema.json'];
// Code des verdicts : ecrit par verifier-claims.mjs (shaCode) et relu par pipeline.mjs (aJour) ; une seule liste. Le
// schema de sortie de B en fait partie : schemaB() le lit, un changement de schema perime les verdicts.
export const CODE_VERDICTS = [
  'verifier-claims.mjs',
  'lib/commun.mjs',
  'lib/modele.mjs',
  'schemas/verificateur.sortie.schema.json',
];

/** Marque d'une ligne de norm.md qui enonce l'ancien cadre (normaliser.mjs pose la meme ; un banc les compare). */
export const MARQUE_ABANDON = 'cadre-abandonne-2026-08-03';
// Traits de l'ancien cadre, une alternative par cle et jamais d'un seul tenant (critere 9 : le motif entier partagerait
// des 12-grammes avec la constitution). Espace ou tiret entre les mots : la forme en slug d'une notion porte le meme
// trait que la phrase ; accent facultatif (le slug l'efface).
const E = '[ -]';
export const TRAITS_ANCIEN_CADRE = {
  cinqMinutes: String.raw`\bM5\b`,
  quinzeMinutes: String.raw`\bM15\b`,
  fenetreApresMidi: `13${E}?h${E}?(-|a|à)${E}?16${E}?h`,
  stopAuPremierRatio: `BE${E}au${E}RR?1`,
  stopAuPremierRatioLong: `break-?even${E}au${E}RR?1`,
  objectifFige: `TP${E}(fixe|fige|figé)${E}((à|a|au)${E})?RR${E}?3`,
  arretDuSoir: `coupure${E}((à|a)${E})?20${E}?h`,
  unePriseParJour: `(une${E}seule${E}prise|un${E}seul${E}risque)${E}par${E}jour`,
  unRisqueBarreJour: `un${E}seul${E}risque(/|${E})jour`,
  pasDePartielle: `(aucune|sans)${E}partielle`,
};
// Sans drapeau g : un test() avec g garde lastIndex d'un appel a l'autre (piege vu dans normaliser.mjs).
export const MOTIF_ANCIEN_CADRE = new RegExp(Object.values(TRAITS_ANCIEN_CADRE).join('|'), 'iu');
/** Vrai si le texte porte un trait de l'ancien cadre (phrase ou slug). */
export const porteAncienCadre = (s) => typeof s === 'string' && MOTIF_ANCIEN_CADRE.test(s);
/**
 * Temoin des outils (pipeline.mjs --verifier, bancs) : huit lignes, sept traits hors marque. La porte (critere 10) a le
 * sien, prefixe par des chemins pour eprouver l'exemption limitee a corpus/norm ; les deux attendent 7.
 */
export const TEMOIN_CADRE =
  'M5\nM15\n13h-16h\nBE au RR1\ncoupure 20h\nun seul risque par jour\naucune partielle\nM5 cadre-abandonne-2026-08-03\n';
/** Nombre de lignes du temoin qui portent un trait sans la marque : 7 attendu. */
export function temoinCadre() {
  const lignes = TEMOIN_CADRE.split('\n').filter(Boolean);
  return lignes.filter((l) => porteAncienCadre(l) && !l.includes(MARQUE_ABANDON)).length;
}
/**
 * Retire d'un verdict (A : raisons, B : preuve et motif) tout champ qui cite un trait de l'ancien cadre, en place.
 * Rend vrai si un champ a change. Une seule regle pour verifier-claims.mjs (verdict neuf) et pipeline.mjs --refiltrer
 * (verdict garde) : le verificateur lit les cues a plus ou moins 60 s, sans marque.
 */
export function purgerAncienCadre(A, B) {
  let change = false;
  if (B && porteAncienCadre(B.preuve)) {
    B.preuve = '';
    change = true;
  }
  if (B && porteAncienCadre(B.motif)) {
    B.motif = "motif retire : trait d'ancien cadre";
    change = true;
  }
  if (A && Array.isArray(A.raisons) && A.raisons.some(porteAncienCadre)) {
    A.raisons = A.raisons.map((r) =>
      porteAncienCadre(r) ? "raison retiree : trait d'ancien cadre" : r,
    );
    change = true;
  }
  return change;
}
/** Raison ajoutee quand un verdict purge etait SOUTENU : le final plafonne a INCERTAIN. */
export const RAISON_PLAFOND_CADRE = "preuve d'ancien cadre retiree : final plafonne a INCERTAIN";

/**
 * Empreinte de ce que la reprise des notions de <id> peut lire : notionId, libelle et cadre des notions actives du
 * module (notionId prefixe par <module>.) dans les AUTRES notions/*.json, dans l'ordre des noms. Ni
 * horloge ni produitPar : deux passes egales rendent la meme empreinte, la reprise converge. Un fichier illisible ou
 * sans tableau notions entre par son nom (fiches.mjs le refuse, la reprise doit donc se rejouer).
 */
export function empreinteReprises(racine, id, module) {
  const d = join(racine, 'notions');
  const lu = [];
  const noms = existsSync(d)
    ? readdirSync(d)
        .filter((x) => x.endsWith('.json') && !x.endsWith('.run.json') && x !== `${id}.json`)
        .sort()
    : [];
  for (const f of noms) {
    let doc;
    try {
      doc = JSON.parse(readFileSync(join(d, f), 'utf8').replace(/^﻿/, ''));
    } catch {
      lu.push([f, 'illisible']);
      continue;
    }
    if (!Array.isArray(doc?.notions)) {
      lu.push([f, 'sans-notions']);
      continue;
    }
    for (const n of doc.notions)
      if (
        n?.statut === 'active' &&
        typeof n.notionId === 'string' &&
        n.notionId.startsWith(`${module}.`)
      )
        lu.push([f, n.notionId, n.libelle ?? null, n.cadre ?? null]);
  }
  return sha256Texte(JSON.stringify(lu));
}

export function ecrireTexte(p, texte) {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, texte.endsWith('\n') ? texte : texte + '\n', 'utf8');
}

export const sha256Texte = (s) => createHash('sha256').update(s).digest('hex');
export const sha256Fichier = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

/**
 * produitPar SANS horloge : le nom de l'outil et ses arguments, chemins rendus relatifs a la racine donnee. Un chemin
 * hors de la racine (autre lecteur, dossier temporaire du profil, chemin Git Bash /c/...) ne garde que son nom de
 * fichier sous `<hors-racine>/` : aucun chemin de profil n'entre jamais dans un derive.
 */
export function produitPar(outil, argv = process.argv.slice(2), racine = process.cwd()) {
  const rel = argv.map((a) => {
    if (!/^[A-Za-z]:[\\/]|^\//.test(a)) return a;
    const posix = /^\/[A-Za-z](\/|$)/.test(a) ? `${a[1]}:${a.slice(2) || '/'}` : a;
    const r = relative(racine, posix);
    if (!r) return '.';
    if (r.startsWith('..') || isAbsolute(r)) return `<hors-racine>/${basename(posix)}`;
    return r.split(sep).join('/');
  });
  return `${outil} ${rel.join(' ')}`.trim();
}

/** run.json : l'heure et les empreintes, a cote de l'artefact, jamais dedans. */
export function ecrireRun(dossierFamille, id, champs) {
  const horodatage = new Date().toISOString();
  ecrireJson(join(dossierFamille, `${id}.run.json`), { horodatage, ...champs });
}

/** Normalisation lexicale commune (comparaisons, n-grammes) : NFC, minuscules, sans accents ni ponctuation. */
export function normaliserTexte(s) {
  return String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[\u2019'`]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
export const mots = (s) => normaliserTexte(s).split(' ').filter(Boolean);
/** Identifiant ASCII d'une proposition de modele (notion) : le modele propose, le code ecrit, une seule fonction. */
export const slug = (s) => mots(s ?? '').join('-');
export function ngrams(tokens, n) {
  const out = new Set();
  for (let i = 0; i + n <= tokens.length; i++) out.add(tokens.slice(i, i + n).join(' '));
  return out;
}

// ---- titres de chapitres : un seul juge, lu par verifier-citations (porte) et pipeline (generation)
/** Position du premier mot de la premiere occurrence de la suite `t` dans `toks`, -1 si absente ou vide. */
export function positionSuite(toks, t) {
  if (!t.length) return -1;
  for (let p = 0; p + t.length <= toks.length; p++) {
    let k = 0;
    while (k < t.length && toks[p + k] === t[k]) k++;
    if (k === t.length) return p;
  }
  return -1;
}

// Regle des titres : un titre peut etre reecrit, mais chaque mot de sens est un mot qu'il dit dans le
// chapitre, les
// mots de sens sont dits ENSEMBLE (fenetre de FENETRE_TITRE cues), reunis dans la premiere moitie du chapitre, et aucun
// tic de l'oral n'y reste. Listes fermees, normalisees par mots() (minuscules, sans accents).
export const MOTS_OUTILS = new Set(
  (
    'le la les l un une des de du d au aux a en et ou ni mais or car que qu qui quoi dont ce cet cette ces c se s sa ' +
    'son ses sur sous dans par pour avec sans vers entre chez comme puis quand si plus moins tres pas ne n y il elle ' +
    'ils elles on nous vous je j tu t me m te leur leurs notre nos votre vos mon ma mes ton ta tes est sont ca cela'
  ).split(' '),
);
export const TICS_TITRE = [
  'en fait',
  'du coup',
  'voila',
  'donc',
  'ici',
  'euh',
  'ben',
  'en gros',
  'tu vois',
  'vous voyez',
  'on va dire',
  'si tu veux',
  'forcement',
  'potentiellement',
  'justement',
];
// 12 cues, une idee dite en une minute au plus (4,58 s par cue mesure sur le corpus) ; a 5, la
// repetition rejetait trois tirages sur trois un titre fidele dit aux cues 194 a 200 ; a 8 et plus, 13 titres sur 13 passent.
export const FENETRE_TITRE = 12;
export const MOTS_TITRE_MAX = 8;
// Pluriel simple (vague, vagues ; prix reste prix des deux cotes) : le titre peut changer le nombre, jamais le mot.
const plier = (w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w);

/**
 * Juge un titre contre les cues de son chapitre (`textes` : Map index de cue -> texte). Rend `dit` (tous les mots de sens
 * reunis dans une fenetre de FENETRE_TITRE cues), `position` (le plus tot possible, l'index du cue ou le dernier mot de
 * sens est dit), `tard` (position apres le milieu du chapitre), `tics` (tics de l'oral trouves, retires avant de juger)
 * et `long` (decision F1 : 0 mot ou plus de MOTS_TITRE_MAX au compte de mots(), qui coupe sur TOUT signe hors lettre et chiffre :
 * « d'achat » = d + achat, « au-dessus » = au + dessus, « 1,5 » = 1 + 5 ; le patron du chapitreur enonce cette regle meme). Juge UNIQUE : le controle des chapitres de pipeline.mjs et TITRE-TROP-LONG de
 * verifier-citations.mjs lisent `long` et rien d'autre (un compte aux espaces laissait passer 8 mots qui en font 9).
 */
export function jugerTitre(titre, textes, cueDebut, cueFin) {
  let toks = mots(titre ?? '');
  const long = toks.length === 0 || toks.length > MOTS_TITRE_MAX;
  const tics = [];
  for (const t of TICS_TITRE) {
    const tt = t.split(' ');
    for (let p = positionSuite(toks, tt); p >= 0; p = positionSuite(toks, tt)) {
      tics.push(t);
      toks = [...toks.slice(0, p), ...toks.slice(p + tt.length)];
    }
  }
  const sens = new Set(toks.filter((w) => !MOTS_OUTILS.has(w)).map(plier));
  const motsDe = new Map();
  for (let i = cueDebut; i <= cueFin; i++)
    if (textes.has(i)) motsDe.set(i, new Set(mots(textes.get(i)).map(plier)));
  let position = -1;
  if (sens.size)
    for (let a = cueDebut; a <= cueFin; a++) {
      const vu = new Map();
      for (let b = a; b <= Math.min(a + FENETRE_TITRE - 1, cueFin); b++) {
        for (const w of motsDe.get(b) ?? []) if (sens.has(w) && !vu.has(w)) vu.set(w, b);
        if (vu.size === sens.size) {
          const p = Math.max(...vu.values());
          if (position < 0 || p < position) position = p;
          break;
        }
      }
    }
  const dit = position >= 0;
  return { dit, tard: dit && position > cueDebut + (cueFin - cueDebut) / 2, tics, position, long };
}

/** Temps d'affichage de REGLES §2 : mm:ss, h:mm:ss au-dela d'une heure. */
export function fmtTemps(ms) {
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${p(m)}:${p(s)}`;
}
export function parseTemps(txt) {
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(String(txt).trim());
  if (!m) return null;
  return (Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000;
}

/** Removes markup tags, repeated until the text no longer changes. */
function sansBalises(s) {
  let avant;
  do {
    avant = s;
    s = s.replace(/<[^>]+>/g, '');
  } while (s !== avant);
  return s;
}

/** Cues en millisecondes entieres, depuis un cues.json, un asr.json ou un VTT. */
export function lireCues(p) {
  const brut = readFileSync(p, 'utf8').replace(/^﻿/, '');
  if (p.endsWith('.json')) {
    const d = JSON.parse(brut);
    const c = Array.isArray(d) ? d : d.cues;
    if (!Array.isArray(c)) aveugle(`aucun tableau de cues : ${p}`);
    return c.map((x, i) => ({
      i: x.i ?? i,
      debutMs: x.debutMs ?? Math.round((x.debut ?? x.start) * 1000),
      finMs: x.finMs ?? Math.round((x.fin ?? x.end) * 1000),
      texte: String(x.texte ?? x.text ?? '').trim(),
    }));
  }
  if (!brut.startsWith('WEBVTT')) aveugle(`VTT invalide : ${p}`);
  const vers = (t) => {
    const m = /(\d{2}):(\d{2}):(\d{2})\.(\d{3})/.exec(t);
    return m
      ? (Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000 + Number(m[4])
      : null;
  };
  const cues = [];
  for (const bloc of brut.split(/\r?\n\r?\n/)) {
    const l = bloc.split(/\r?\n/).filter(Boolean);
    const k = l.findIndex((x) => x.includes('-->'));
    if (k < 0) continue;
    const [d, f] = l[k].split('-->');
    const debutMs = vers(d);
    const finMs = vers(f);
    const texte = sansBalises(l.slice(k + 1).join(' '))
      .replace(/\s+/g, ' ')
      .trim();
    if (debutMs != null && finMs != null && texte)
      cues.push({ i: cues.length, debutMs, finMs, texte });
  }
  return cues;
}

/** Trace de ce qui a failli etre faux : une ligne par refus d'un generateur (contenu@/preuves/02/failli-faux.tsv). */
export function failliFaux(racineContenu, outil, id, motif) {
  if (!racineContenu) return;
  const f = join(racineContenu, 'preuves', '02', 'failli-faux.tsv');
  mkdirSync(dirname(f), { recursive: true });
  ajouterLigne(
    f,
    'horodatage\toutil\tid\tmotif\n',
    `${new Date().toISOString()}\t${outil}\t${id}\t${String(motif).replace(/[\t\n]/g, ' ')}\n`,
  );
}

/** Liste recursive des fichiers, chemins relatifs a la racine, separateur /, tri par octets. */
export function listerFichiers(racine, sousDossier = '') {
  const base = join(racine, sousDossier);
  const out = [];
  if (!existsSync(base)) return out;
  const pile = [base];
  while (pile.length) {
    const d = pile.pop();
    for (const n of readdirSync(d)) {
      if (n === '.git') continue;
      const p = join(d, n);
      if (statSync(p).isDirectory()) pile.push(p);
      else out.push(relative(racine, p).split(sep).join('/'));
    }
  }
  return out.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
}

/** --contrat : imprime le contrat et sort 0 ; a appeler en tete de chaque generateur. */
export function gererContrat(texte) {
  if (process.argv.includes('--contrat')) {
    process.stdout.write(texte.trim() + '\n');
    process.exit(0);
  }
}

/** Temoin de mutation : la fonction de controle doit rougir sur son entree semee. */
export function temoin(nom, fnRouge) {
  const r = fnRouge();
  if (r && r.rouge) {
    process.stdout.write(`ROUGE ${nom} ${r.motif}\n`);
    process.exit(CODES.ROUGE);
  }
  process.stdout.write(`VERT-ANORMAL ${nom} ${r ? r.motif : 'aucun motif'}\n`);
  process.exit(CODES.OK);
}
