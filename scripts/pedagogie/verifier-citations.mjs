// verifier-citations.mjs : pistes de reference, titres de chapitres et ancres de cours confrontes aux cues.
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm, aucun reseau. Lecture seule : cet outil ne produit aucun derive, il mesure.
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  gererContrat,
  lireCues,
  lireJson,
  listerFichiers,
  jugerTitre,
  mots,
  ngrams,
  parseTemps,
  temoin,
  ecrireJson,
} from './lib/commun.mjs';

export const CONTRAT = `
verifier-citations.mjs  (contrat : REGLES §14, section Generateurs)
--pistes <manifeste>            : par id servi, piste role reference, langue MESUREE sur les cues (mots outils fr contre en) :
                                  PISTE <id> <fr|en|mixte|inconnue> <nbCues>, puis PISTE-NON-FR <id> si langue != fr,
                                  PISTE-ABSENTE <id> si aucune piste reference ; en dernier PISTES <n>.
                                  fichier de piste : relatif au parent de corpus/ seulement ; un chemin absolu (lecteur, barre de
                                  tete, chemin /x/... de bash) est refuse en FAIL-AVEUGLE, comme le schema le refuse deja.
--titres <racine>               : CHAPITRES <n> (chapitres de tous les chapitres/*.json), puis TITRE-HORS-CUES <id> <index>
                                  (un mot de sens du titre, hors mots-outils et tics, n'est pas dit dans les cues
                                  cueDebut..cueFin, ou ses mots de sens ne sont jamais dits ensemble dans 12 cues voisins ; le
                                  titre peut etre reecrit : ordre, mots-outils, tics retires, pluriel), TITRE-HORS-PREMIERE-MOITIE
                                  <id> <index> (mots de sens reunis au plus tot a un index > cueDebut + (cueFin - cueDebut) / 2),
                                  TITRE-TIC <id> <index> (tic de l'oral de la liste fermee TICS_TITRE), TITRE-TROP-LONG <id>
                                  <index> (titre vide ou de plus de 8 mots au compte du juge jugerTitre : toute suite de lettres
                                  ou de chiffres coupee par un autre signe est un mot, « d'achat », « au-dessus », « 1,5 » = 2), BORNE-HORS-CUE <id> <index>
                                  (debutMs/finMs differents des cues bornes, ou indices invalides),
                                  CHAPITRE-NON-CONTIGU <id> <index> (premier != cue 0, trou ou recouvrement, dernier != dernier cue).
--temoin-titres <dossier>       : fabrique sous <dossier>/temoin-titres une racine fictive dont un titre n'est dit dans aucun cue
                                  et un autre n'est dit qu'en seconde moitie, imprime la sortie de --titres sur elle
                                  (un TITRE-HORS-CUES et un TITRE-HORS-PREMIERE-MOITIE), code 0.
<dossier de cours> --racine <contenu@>
                                : lit <contenu@>/corpus/MANIFESTE.json ; ancres [<id> mm:ss] « verbatim » des .md (espace simple
                                  entre id et temps). Une ancre se resout si (1) la minute tombe dans un cue de la piste
                                  role reference, (2) le verbatim normalise est une suite de mots des cues de reference a plus
                                  ou moins 30 s, (3) un TEMOIN INDEPENDANT le corrobore : une piste role temoin d'origine vimeo-*
                                  (independante de la reference, voir plus bas) dont les cues a plus ou moins 30 s, hors zonesCassees,
                                  portent toute la suite, ou un transcript lexical[] qui contient un n-gramme d'au moins 5 mots
                                  consecutifs du verbatim, n'importe ou. Minute dans une zone de ids.<id>.zonesCassees : seul le
                                  transcript corrobore. ANCRES <n> en premier, puis ANCRE-NON-CORROBOREE <fichier> <id> <mm:ss>
                                  (une ligne par ancre non resolue, id absent du manifeste compris, ou ancre sans verbatim « »),
                                  puis ANCRE-HORS-FORME <fichier> <ligne> (une ligne par occurrence : tout crochet qui porte
                                  5 chiffres ou plus et toute citation « » hors d'une ancre canonique ; un crochet suivi de sa
                                  citation compte une fois). Fichier declare au manifeste mais absent : FAIL-AVEUGLE.
                                  Independance jugee sur la substance (revue R1-M1) : FAIL-AVEUGLE temoin non
                                  independant (<motif>) si la reference n'est pas d'origine asr-local, si un temoin
                                  n'est pas vimeo-* ou a l'origine, le brut (brut.fichier, asr.fichier) ou le texte
                                  normalise (sha256) de la reference, ou si un transcript lexical a son brut, son
                                  fichier ou son texte normalise ; un brut sous asr/ est celui de la reference ; motif
                                  recouvrement (revues V1-M1, V4-B3) si la part des 5-grammes de mots du temoin ou du
                                  transcript presents dans la reference, OU la part des 5-grammes de la reference presents
                                  dans le temoin ou le transcript, atteint 0,97 (motif : avant=<part> arriere=<part>).
<cours> --norm <r>              : forme retiree : FAIL-AVEUGLE qui nomme la forme canonique --racine.
--temoin-ancre <dossier>        : fabrique sous <dossier>/temoin-ancre une racine fictive (reference, temoin Vimeo avec zone
                                  cassee, transcript) et une carte de trois ancres, dont UNE dont le verbatim n'existe que dans
                                  la reference, et une ancre hors forme ; imprime la sortie de --racine sur elle : ANCRES 3,
                                  une ANCRE-NON-CORROBOREE, une ANCRE-HORS-FORME ; code 0.
--temoin                        : pistes, titres (non dit, dit en seconde moitie) et ancres (verbatim absent, verbatim de la
                                  seule reference, hors forme) semes ; ROUGE verifier-citations <motif>, code 1.
--contrat                       : ce texte, code 0.
Codes : 0 mesure faite (la porte juge les comptes) ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr.
`;

// ---------------------------------------------------------------- chemins et cues

/**
 * Chemin de fichier lu dans un JSON : relatif a la racine SEULEMENT. Un chemin absolu (lecteur, barre
 * oblique de tete, chemin /x/... de bash) est refuse en FAIL-AVEUGLE, comme schemas/manifeste.schema.json le refuse
 * deja ; la resolution par cygpath est partie avec lui.
 */
export function resoudreChemin(p, racine) {
  if (isAbsolute(p) || /^([A-Za-z]:|[\\/])/.test(p))
    aveugle(`chemin de piste absolu refuse : ${p}`);
  return join(racine, p);
}

function cuesOuAveugle(p) {
  if (!existsSync(p)) aveugle(`cues absents : ${p}`);
  try {
    return lireCues(p);
  } catch (e) {
    aveugle(`cues illisibles : ${p} (${String(e.message).split('\n')[0]})`);
  }
}

/** Un temps affiche a la seconde (tronque) tombe dans un cue si sa seconde [t, t+999] recoupe [debutMs, finMs). */
export const tombeDans = (c, t) => c.debutMs <= t + 999 && c.finMs > t;

// ---------------------------------------------------------------- langue

const MOTS_FR = new Set([
  'le',
  'la',
  'les',
  'de',
  'des',
  'du',
  'un',
  'une',
  'et',
  'est',
  'que',
  'qui',
  'pas',
  'ne',
  'dans',
  'pour',
  'sur',
  'au',
  'aux',
  'ce',
  'cette',
  'ces',
  'il',
  'elle',
  'ils',
  'je',
  'tu',
  'nous',
  'vous',
  'se',
  'sa',
  'son',
  'ses',
  'mais',
  'avec',
  'sont',
  'tout',
  'fait',
  'c',
  'qu',
  'l',
  'd',
  'j',
  'n',
  'y',
  'plus',
  'tres',
  'donc',
  'quand',
  'comme',
]);
// Exclus exprès : a, on, en (communs aux deux) ; or, an, do (mots francais du trading : l'or, par an).
const MOTS_EN = new Set([
  'the',
  'and',
  'of',
  'to',
  'is',
  'are',
  'that',
  'this',
  'it',
  'you',
  'we',
  'they',
  'with',
  'for',
  'not',
  'was',
  'be',
  'have',
  'has',
  'what',
  'when',
  'then',
  'than',
  'there',
  'which',
  'from',
  'but',
  'at',
  'by',
  'if',
  'so',
  'does',
  'will',
  'would',
  'can',
  'my',
  'your',
  'our',
  'their',
  'its',
  'he',
  'she',
  'his',
  'her',
  'in',
  'up',
  'goes',
]);

/** Langue mesuree sur le contenu : part des mots outils francais parmi les mots outils fr + en. */
export function langueMesuree(textes) {
  let fr = 0;
  let en = 0;
  for (const t of textes)
    for (const w of mots(t)) {
      if (MOTS_FR.has(w)) fr++;
      else if (MOTS_EN.has(w)) en++;
    }
  const total = fr + en;
  let langue = 'inconnue';
  if (total >= 3) langue = fr / total >= 0.7 ? 'fr' : fr / total <= 0.3 ? 'en' : 'mixte';
  return { langue, fr, en };
}

// ---------------------------------------------------------------- --pistes

export function mesurerPistes(manifeste) {
  if (!existsSync(manifeste)) aveugle(`manifeste absent : ${manifeste}`);
  const m = lireJson(manifeste);
  if (!m || typeof m.ids !== 'object' || m.ids === null || Array.isArray(m.ids))
    aveugle(`manifeste sans objet ids : ${manifeste}`);
  const racine = dirname(dirname(resolve(manifeste)));
  const lignes = [];
  let n = 0;
  for (const id of Object.keys(m.ids).sort()) {
    const e = m.ids[id];
    if (!e || e.servi !== true) continue;
    const ref = (Array.isArray(e.pistes) ? e.pistes : []).find((p) => p && p.role === 'reference');
    if (!ref || !ref.fichier) {
      lignes.push(`PISTE-ABSENTE ${id}`);
      continue;
    }
    const cues = cuesOuAveugle(resoudreChemin(String(ref.fichier), racine));
    const { langue } = langueMesuree(cues.map((c) => c.texte));
    lignes.push(`PISTE ${id} ${langue} ${cues.length}`);
    if (langue !== 'fr') lignes.push(`PISTE-NON-FR ${id}`);
    n++;
  }
  lignes.push(`PISTES ${n}`);
  return lignes;
}

// ---------------------------------------------------------------- --titres

const suite = (tokens) => ` ${tokens.join(' ')} `;

export {
  positionSuite,
  jugerTitre,
  MOTS_OUTILS,
  TICS_TITRE,
  FENETRE_TITRE,
  MOTS_TITRE_MAX,
} from './lib/commun.mjs';

export function mesurerTitres(racine) {
  const dossier = join(racine, 'chapitres');
  if (!existsSync(dossier) || !statSync(dossier).isDirectory())
    aveugle(`dossier chapitres absent : ${dossier}`);
  const fichiers = readdirSync(dossier)
    .filter((f) => f.endsWith('.json') && !f.endsWith('.run.json'))
    .sort();
  const details = [];
  let n = 0;
  for (const f of fichiers) {
    const d = lireJson(join(dossier, f));
    if (!d || !Array.isArray(d.chapitres)) aveugle(`chapitres sans tableau chapitres : ${f}`);
    const id = String(d.videoId ?? f.replace(/\.json$/, ''));
    const cues = cuesOuAveugle(join(racine, 'corpus', 'norm', `${id}.cues.json`));
    const parI = new Map(cues.map((c) => [c.i, c]));
    const dernier = cues.length ? Math.max(...cues.map((c) => c.i)) : -1;
    let attendu = 0;
    d.chapitres.forEach((ch, k) => {
      n++;
      const index = ch.index ?? k + 1;
      const a = parI.get(ch.cueDebut);
      const b = parI.get(ch.cueFin);
      const valides =
        Number.isInteger(ch.cueDebut) &&
        Number.isInteger(ch.cueFin) &&
        a &&
        b &&
        ch.cueDebut <= ch.cueFin;
      const textes = new Map();
      if (valides)
        for (let i = ch.cueDebut; i <= ch.cueFin; i++)
          if (parI.has(i)) textes.set(i, parI.get(i).texte);
      // M8-07 et decision D27 : mots de sens dits, ensemble, reunis en premiere moitie ; decision F1 : la longueur vient
      // du meme juge (j.long), celui du controle des chapitres de pipeline.mjs. Bornes invalides : aucun cue juge.
      const j = jugerTitre(ch.titre, textes, valides ? ch.cueDebut : 0, valides ? ch.cueFin : -1);
      if (!j.dit) details.push(`TITRE-HORS-CUES ${id} ${index}`);
      if (j.tard) details.push(`TITRE-HORS-PREMIERE-MOITIE ${id} ${index}`);
      if (valides && j.tics.length) details.push(`TITRE-TIC ${id} ${index}`);
      if (j.long) details.push(`TITRE-TROP-LONG ${id} ${index}`);
      if (!valides || ch.debutMs !== a.debutMs || ch.finMs !== b.finMs)
        details.push(`BORNE-HORS-CUE ${id} ${index}`);
      const finDernier = k === d.chapitres.length - 1 && ch.cueFin !== dernier;
      if (ch.cueDebut !== attendu || finDernier)
        details.push(`CHAPITRE-NON-CONTIGU ${id} ${index}`);
      attendu = (Number.isInteger(ch.cueFin) ? ch.cueFin : attendu) + 1;
    });
  }
  return [`CHAPITRES ${n}`, ...details];
}

/** Racine fictive saine (cues + chapitres), reutilisee par les temoins et les bancs. */
export function fabriquerRacine(racine, { titreFaux = false, titreTard = false } = {}) {
  const textes = [
    'Aujourd hui on parle de la lecture du marche.',
    'Le marche avance par vagues, il pousse puis il se repose.',
    'Passons au carnet de bord du trader.',
    'Le carnet se remplit apres chaque seance, jamais pendant.',
  ];
  const cues = textes.map((texte, i) => ({ i, debutMs: i * 6000, finMs: (i + 1) * 6000, texte }));
  ecrireJson(join(racine, 'corpus', 'norm', '1000000001.cues.json'), {
    videoId: '1000000001',
    produitPar: 'temoin',
    origine: 'asr-local',
    cues,
  });
  const chap = (index, cueDebut, cueFin, titre) => ({
    index,
    cueDebut,
    cueFin,
    debutMs: cues[cueDebut].debutMs,
    finMs: cues[cueFin].finMs,
    titre,
    gestes: [],
    couche: 'enseignable',
    notions: [],
    claimIds: [],
  });
  ecrireJson(join(racine, 'chapitres', '1000000001.json'), {
    videoId: '1000000001',
    patron: 'chapitreur',
    produitPar: 'temoin',
    chapitres: [
      // titreTard : dit au cue 1 d'un chapitre 0..1, au-dela du milieu 0,5
      chap(1, 0, 1, titreTard ? 'il pousse puis il se repose' : 'la lecture du marche'),
      chap(2, 2, 3, titreFaux ? 'le secret des banques centrales' : 'carnet de bord du trader'),
    ],
  });
  return racine;
}

// ---------------------------------------------------------------- ancres de cours

const RE_ANCRE = /\[(\d{5,}) (\d{1,2}:\d{2}(?::\d{2})?)\](\s*«\s*([^»]*?)\s*»)?/g;
// Hors forme (M4-13) : tout crochet qui porte 5 chiffres ou plus, toute citation « », hors d'une ancre canonique.
const RE_CROCHET = /\[[^[\]\n]*\]/g;
const RE_GUILLEMETS = /«[^»]*»/g;
const FENETRE_MS = 30000;
const N_TRANSCRIPT = 5;
// Le recouvrement se mesure dans les DEUX sens ; refus si la part des
// 5-grammes du temoin presents dans la reference OU la part des 5-grammes de la reference presents dans le temoin atteint
// ce seuil. Mesures sur une video reelle (avant / arriere) : temoin Vimeo reel 0,623 / 0,525 ; transcript
// lexical reel 0,836 / 0,835 ; copie integrale plus remplissage 0,759 / 1,000 (fermee par le sens arriere) ; copie
// retouchee un mot sur 25 : 0,793 / 0,806 ; fenetre de 150 mots sur le lexical reel : 1,000.
// NON COUVERT, et aucune mesure de texte ne le couvrira : une copie retouchee ne se separe pas d'un vrai temoin (le
// lexical reel sort de Whisper comme la reference). L'independance repose sur la PROVENANCE du brut (origine, brut,
// empreinte), pas sur le texte ; aucune fenetre glissante (elle refuserait le lexical reel, 1,000 sur 150 mots).
export const SEUIL_RECOUVREMENT = 0.97;
/** Part (0..1) des 5-grammes distincts de `motsTemoin` presents dans `gramsRef` ; 0 sans aucun 5-gramme. */
export function partRecouvrement(motsTemoin, gramsRef) {
  const g = ngrams(motsTemoin, N_TRANSCRIPT);
  let n = 0;
  for (const x of g) if (gramsRef.has(x)) n++;
  return g.size ? n / g.size : 0;
}

/** Cue dans la fenetre de plus ou moins 30 s d'un temps affiche a la seconde (tronque). */
const dansFenetre = (c, t) => c.debutMs <= t + FENETRE_MS + 999 && c.finMs >= t - FENETRE_MS;
const recoupe = (c, z) => c.debutMs < z.finMs && c.finMs > z.debutMs;
const contient = (cues, v) => suite(cues.flatMap((c) => mots(c.texte))).includes(suite(v));
const cle = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p));

/**
 * Sources d'un id lues au manifeste : reference (cues, origine asr-local), temoins Vimeo (cues), transcripts
 * (ensembles de 5-grammes), zones cassees. Temoin ou transcript non independant (meme origine, meme brut, meme
 * texte normalise ou meme fichier que la reference) : aveugle (M2-01, R1-M1). Declare mais absent : aveugle.
 */
export function chargerSources(racine, e) {
  const vide = { reference: null, temoins: [], lexical: [], zones: [] };
  const pistes = e && Array.isArray(e.pistes) ? e.pistes : [];
  const ref = pistes.find((p) => p && p.role === 'reference' && p.fichier);
  if (!ref) return vide;
  // Regle D3 : l'independance se juge sur la SUBSTANCE, jamais sur le chemin ; un temoin ou un transcript
  // non independant n'est plus ignore en silence, la mesure est aveugle (le temoin se corroborait par lui-meme).
  const refuse = (motif) => aveugle(`temoin non independant (${motif}) : ${ref.fichier}`);
  if (ref.origine !== 'asr-local')
    refuse(`reference d'origine ${ref.origine ?? 'absente'}, asr-local exige`);
  const pRef = resoudreChemin(String(ref.fichier), racine);
  const reference = cuesOuAveugle(pRef);
  const brutDe = (b) =>
    b && b.fichier
      ? String(b.fichier).split(String.fromCharCode(92)).join('/').toLowerCase()
      : null;
  // Tout brut sous asr/ vient de l'ASR locale (l'--vtt d'asr-local.py compris), donc de la
  // reference, jamais d'un temoin independant.
  const brutsRef = new Set([brutDe(ref.brut), brutDe(e.asr)].filter(Boolean));
  const deLaReference = (b) => {
    const f = brutDe(b);
    return f !== null && (brutsRef.has(f) || /(^|\/)asr\//.test(f));
  };
  const empreinte = (liste) => createHash('sha256').update(liste.join(' ')).digest('hex');
  const motsRef = reference.flatMap((c) => mots(c.texte));
  const shaRef = empreinte(motsRef);
  const gramsRef = ngrams(motsRef, N_TRANSCRIPT);
  const recouvre = (m, quoi) => {
    const avant = partRecouvrement(m, gramsRef);
    const arriere = partRecouvrement(motsRef, ngrams(m, N_TRANSCRIPT));
    if (avant >= SEUIL_RECOUVREMENT || arriere >= SEUIL_RECOUVREMENT)
      aveugle(
        `temoin non independant (recouvrement) : ${quoi} avant=${avant.toFixed(4)} arriere=${arriere.toFixed(4)} seuil ${SEUIL_RECOUVREMENT} : ${ref.fichier}`,
      );
  };
  const temoins = pistes
    .filter((p) => p && p.role === 'temoin' && p.fichier)
    .map((p) => {
      if (!/^vimeo-/.test(String(p.origine)) || p.origine === ref.origine)
        refuse(`temoin ${p.fichier} d'origine ${p.origine ?? 'absente'}, vimeo-* exige`);
      if (deLaReference(p.brut)) refuse(`temoin ${p.fichier} au brut de la reference ou sous asr/`);
      const cues = cuesOuAveugle(resoudreChemin(String(p.fichier), racine));
      const mt = cues.flatMap((c) => mots(c.texte));
      if (empreinte(mt) === shaRef) refuse(`temoin ${p.fichier} au texte de la reference`);
      recouvre(mt, `temoin ${p.fichier}`);
      return cues;
    });
  const lexical = (Array.isArray(e.lexical) ? e.lexical : [])
    .filter((l) => l && l.fichier)
    .map((l) => {
      if (deLaReference(l.brut))
        refuse(`transcript ${l.fichier} au brut de la reference ou sous asr/`);
      const p = resoudreChemin(String(l.fichier), racine);
      if (cle(p) === cle(pRef)) refuse(`transcript ${l.fichier} = fichier de la reference`);
      if (!existsSync(p)) aveugle(`transcript absent : ${p}`);
      const m = mots(readFileSync(p, 'utf8'));
      if (empreinte(m) === shaRef) refuse(`transcript ${l.fichier} au texte de la reference`);
      recouvre(m, `transcript ${l.fichier}`);
      return ngrams(m, N_TRANSCRIPT);
    });
  const zones = (Array.isArray(e.zonesCassees) ? e.zonesCassees : []).filter(
    (z) => z && Number.isFinite(z.debutMs) && Number.isFinite(z.finMs),
  );
  return { reference, temoins, lexical, zones };
}

/** Condition (3) : un temoin independant corrobore le verbatim `v` (mots normalises) a la minute `t`. */
export function corrobore(src, t, v) {
  if (!src.zones.some((z) => tombeDans(z, t)))
    for (const cues of src.temoins) {
      const proches = cues.filter(
        (c) => dansFenetre(c, t) && !src.zones.some((z) => recoupe(c, z)),
      );
      if (contient(proches, v)) return true;
    }
  const g = [...ngrams(v, N_TRANSCRIPT)];
  return g.length > 0 && src.lexical.some((s) => g.some((x) => s.has(x)));
}

/** Lignes (1..n) des crochets a 5 chiffres ou plus et des citations « » hors des ancres canoniques. */
export function lignesHorsForme(texte, canon) {
  const dansCanon = (i) => canon.some(([a, b]) => i >= a && i < b);
  const spans = [];
  for (const x of texte.matchAll(RE_CROCHET))
    if (/\d{5,}/.test(x[0]) && !dansCanon(x.index))
      spans.push({ a: x.index, b: x.index + x[0].length, crochet: true });
  for (const x of texte.matchAll(RE_GUILLEMETS))
    if (!dansCanon(x.index)) spans.push({ a: x.index, b: x.index + x[0].length, crochet: false });
  spans.sort((p, q) => p.a - q.a);
  const debuts = [];
  let prec = null;
  for (const s of spans) {
    // UNE occurrence : un crochet hors forme suivi de sa citation sur la meme ligne (blancs horizontaux
    // seuls entre eux), ou deux spans qui se recouvrent ; jamais deux citations, jamais par-dessus une ligne
    const colle =
      prec && prec.crochet && !s.crochet && /^[^\S\r\n]*$/.test(texte.slice(prec.b, s.a));
    if (prec && (s.a < prec.b || colle)) {
      prec = { a: prec.a, b: Math.max(prec.b, s.b), crochet: false };
      continue;
    }
    debuts.push(s.a);
    prec = s;
  }
  return debuts.map((a) => texte.slice(0, a).split('\n').length);
}

export function mesurerAncres(dossierCours, racine) {
  if (!existsSync(dossierCours) || !statSync(dossierCours).isDirectory())
    aveugle(`dossier de cours absent : ${dossierCours}`);
  const pm = join(racine, 'corpus', 'MANIFESTE.json');
  if (!existsSync(pm)) aveugle(`manifeste absent : ${pm} (--racine attend la racine de contenu@)`);
  const m = lireJson(pm);
  if (!m || typeof m.ids !== 'object' || m.ids === null || Array.isArray(m.ids))
    aveugle(`manifeste sans objet ids : ${pm}`);
  const cache = new Map();
  const sourcesDe = (id) => {
    if (!cache.has(id))
      cache.set(id, chargerSources(racine, Object.hasOwn(m.ids, id) ? m.ids[id] : null));
    return cache.get(id);
  };
  const non = [];
  const horsForme = [];
  let n = 0;
  for (const f of listerFichiers(dossierCours).filter((x) => x.endsWith('.md'))) {
    const texte = readFileSync(join(dossierCours, f), 'utf8');
    const canon = [];
    for (const a of texte.matchAll(RE_ANCRE)) {
      n++;
      canon.push([a.index, a.index + a[0].length]);
      const [, id, temps, avecVerbatim, verbatim] = a;
      const t = parseTemps(temps);
      const v = mots(verbatim ?? '');
      const src = sourcesDe(id);
      let ok = false;
      if (avecVerbatim && t !== null && v.length && src.reference?.some((c) => tombeDans(c, t)))
        ok =
          contient(
            src.reference.filter((c) => dansFenetre(c, t)),
            v,
          ) && corrobore(src, t, v);
      if (!ok) non.push(`ANCRE-NON-CORROBOREE ${f} ${id} ${temps}`);
    }
    for (const l of lignesHorsForme(texte, canon)) horsForme.push(`ANCRE-HORS-FORME ${f} ${l}`);
  }
  return [`ANCRES ${n}`, ...non, ...horsForme];
}

/** Racine fictive des ancres : reference, temoin Vimeo (zone cassee 70..100 s), transcript, carte semee. */
export function fabriquerRacineAncres(racine) {
  const id = '1000000001';
  const ecrire = (rel, texte) => {
    mkdirSync(dirname(join(racine, rel)), { recursive: true });
    writeFileSync(join(racine, rel), texte, 'utf8');
  };
  const zero = '0'.repeat(64);
  // la reference dit "3 %" (erreur de reconnaissance), le temoin Vimeo et le transcript "0,3 %"
  const cues = [
    { i: 0, debutMs: 0, finMs: 6000, texte: "Le prix revient tester la zone qu'il a quittee." },
    { i: 1, debutMs: 40000, finMs: 46000, texte: 'On risque 3 % par position.' },
    {
      i: 2,
      debutMs: 80000,
      finMs: 86000,
      texte: 'Je note le processus suivi apres chaque seance.',
    },
  ];
  ecrireJson(join(racine, 'corpus', 'norm', `${id}.cues.json`), {
    videoId: id,
    produitPar: 'temoin',
    origine: 'asr-local',
    cues,
  });
  ecrire(
    `corpus/vtt/${id}.vtt`,
    [
      'WEBVTT',
      '',
      '00:00:00.000 --> 00:00:06.000',
      "le prix revient tester la zone qu'il a quittee",
      '',
      '00:00:40.000 --> 00:00:46.000',
      'on risque 0,3 % par position',
      '',
      '00:01:10.000 --> 00:01:40.000',
      'processus processus processus',
      '',
    ].join('\n'),
  );
  ecrire(
    `corpus/sources/${id}.txt`,
    'Le prix revient tester la zone. Je risque 0,3 % par position. Je note le processus suivi apres chaque seance.\n',
  );
  ecrireJson(join(racine, 'corpus', 'MANIFESTE.json'), {
    produitPar: 'temoin',
    ids: {
      [id]: {
        role: 'principale',
        module: 'comprehension-de-marche',
        servi: true,
        alias: null,
        dureeSec: 100,
        rendu: null,
        pistes: [
          {
            role: 'reference',
            origine: 'asr-local',
            fichier: `corpus/norm/${id}.cues.json`,
            nbCues: 3,
            langueMesuree: 'fr',
            sha256: zero,
          },
          {
            role: 'temoin',
            origine: 'vimeo-fr-x-autogen',
            fichier: `corpus/vtt/${id}.vtt`,
            nbCues: 3,
            langueMesuree: 'fr',
            sha256: zero,
          },
        ],
        lexical: [{ origine: 'whisper-eliott', fichier: `corpus/sources/${id}.txt`, sha256: zero }],
        zonesCassees: [{ debutMs: 70000, finMs: 100000, origine: 'vimeo-fr-x-autogen' }],
      },
    },
  });
  // ligne 3 : temoin Vimeo ; ligne 4 : reference seule ; ligne 5 : transcript en zone cassee ; ligne 6 : hors forme
  ecrire(
    'cours/carte.md',
    [
      '# Carte temoin (fictive)',
      '',
      `[${id} 00:02] « le prix revient tester la zone »`,
      `[${id} 00:42] « on risque 3 % par position »`,
      `[${id} 01:22] « note le processus suivi après chaque séance »`,
      `[vimeo:${id} 00:42] « on risque 3 % par position »`,
      '',
    ].join('\n'),
  );
  return racine;
}

// ---------------------------------------------------------------- temoin

/** Trois defauts semes, trois vraies fonctions de controle : rouge seulement si les trois sont vus. */
export function controleTemoin() {
  const base = mkdtempSync(join(tmpdir(), 'citations-temoin-'));
  const vtt = join(base, 'piste.vtt');
  writeFileSync(
    vtt,
    'WEBVTT\n\n00:00:00.000 --> 00:00:03.000\nthe market goes up when buyers are stronger than sellers\n',
    'utf8',
  );
  mkdirSync(join(base, 'corpus'), { recursive: true });
  const manifeste = join(base, 'corpus', 'MANIFESTE.json');
  ecrireJson(manifeste, {
    // Chemin relatif au parent de corpus/ ; un chemin absolu est refuse.
    ids: { 1000000001: { servi: true, pistes: [{ role: 'reference', fichier: 'piste.vtt' }] } },
  });
  const pistes = mesurerPistes(manifeste).some((l) => l === 'PISTE-NON-FR 1000000001');
  const racine = fabriquerRacine(join(base, 'racine'), { titreFaux: true, titreTard: true });
  const lt = mesurerTitres(racine);
  const titres = lt.some((l) => l.startsWith('TITRE-HORS-CUES '));
  const tard = lt.some((l) => l.startsWith('TITRE-HORS-PREMIERE-MOITIE '));
  // ancres : la racine du --temoin-ancre, exactement une non corroboree et une hors forme sur trois
  const rA = fabriquerRacineAncres(join(base, 'ancres'));
  const la = mesurerAncres(join(rA, 'cours'), rA);
  const nonA = la.filter((l) => l.startsWith('ANCRE-NON-CORROBOREE '));
  const seule = nonA.length === 1 && nonA[0] === 'ANCRE-NON-CORROBOREE carte.md 1000000001 00:42';
  const horsForme = la.filter((l) => l.startsWith('ANCRE-HORS-FORME ')).length === 1;
  const cours = join(base, 'cours');
  mkdirSync(cours, { recursive: true });
  writeFileSync(
    join(cours, 'carte.md'),
    'Il le dit : [1000000001 00:02] « le prix revient puis il explose ».\n',
    'utf8',
  );
  const ancres = mesurerAncres(cours, rA).some((l) => l.startsWith('ANCRE-NON-CORROBOREE '));
  return {
    rouge: pistes && titres && tard && ancres && seule && horsForme,
    motif: `piste-anglaise=${pistes} titre-non-dit=${titres} titre-tard=${tard} verbatim-absent=${ancres} reference-seule=${seule} hors-forme=${horsForme}`,
  };
}

// ---------------------------------------------------------------- principal

function principal() {
  gererContrat(CONTRAT);
  const { pos, opt } = args();
  const imprimer = (lignes) => process.stdout.write(lignes.join('\n') + '\n');
  if (opt.temoin === true) return temoin('verifier-citations', controleTemoin);
  if (typeof opt.pistes === 'string') return imprimer(mesurerPistes(opt.pistes));
  if (typeof opt.titres === 'string') return imprimer(mesurerTitres(opt.titres));
  if (typeof opt['temoin-titres'] === 'string') {
    return imprimer(
      mesurerTitres(
        fabriquerRacine(join(opt['temoin-titres'], 'temoin-titres'), {
          titreFaux: true,
          titreTard: true,
        }),
      ),
    );
  }
  if (opt.norm !== undefined)
    aveugle(
      'forme retiree : <cours> --norm <r> ; forme canonique : <cours> --racine <contenu@> (lit <contenu@>/corpus/MANIFESTE.json)',
    );
  if (typeof opt['temoin-ancre'] === 'string') {
    const r = fabriquerRacineAncres(join(opt['temoin-ancre'], 'temoin-ancre'));
    return imprimer(mesurerAncres(join(r, 'cours'), r));
  }
  if (typeof opt.racine === 'string' && pos.length === 1)
    return imprimer(mesurerAncres(pos[0], opt.racine));
  aveugle(
    'usage : --pistes <manifeste> | --titres <racine> | --temoin-titres <dossier> | <cours> --racine <contenu@> | --temoin-ancre <dossier> | --temoin | --contrat',
  );
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  principal();
