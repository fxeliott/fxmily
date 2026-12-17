// contrat : REGLES §14, section Generateurs
// normaliser.mjs : normalisation et anonymisation a l'ingestion (phase 02, U5), balayage des fuites,
// cues casses, bornes de la table. Aucune dependance npm, aucun reseau.
// Jamais un nom en clair : les prenoms et noms de famille se comparent par empreinte (ALGO_PRENOMS : forme
// accentuee et forme repliee), et aucun journal n'ecrit le mot remplace d'une personne.
import {
  existsSync,
  readFileSync,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  realpathSync,
  renameSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  args,
  aveugle,
  gererContrat,
  temoin,
  lireJson,
  ecrireJson,
  ecrireTexte,
  ecrireRun,
  sha256Texte,
  sha256Fichier,
  produitPar,
  lireCues,
  failliFaux,
  listerFichiers,
  CODES,
} from './lib/commun.mjs';
import { SchemaCasse, validerDocument } from './lib/schema.mjs';

export const CONTRAT = `
normaliser.mjs (contrat : REGLES §14, section Generateurs ; SPEC-GENERATEURS §2.1)
--ingerer --asr <asr.json> --table <normalisation.json> --prenoms <prenoms.json> --id <id> --racine <contenu@>
  asr.json juge par schemas/asr.schema.json (validerDocument, revue V1-M2) : hors schema = FAIL-AVEUGLE, rien ecrit ;
  ecrit corpus/norm/<id>.cues.json, corpus/norm/<id>.norm.md, corpus/norm/<id>.run.json,
  une ligne de COMPTES par id dans corpus/anonymisation.log, le detail prive dans preuves/02/normalisation/<id>.tsv
  (un rang prenom#<k> ou nom-famille#<k>, k = rang 1-base dans la liste triee des empreintes ; jamais une empreinte)
--deriver --brut <piste Vimeo brute .vtt | transcript brut> --table <normalisation.json> --prenoms <prenoms.json>
          --id <id> --racine <contenu@> [--k <n>]
  temoin derive d'un brut de l'abri (un brut sous --racine est refuse : il reste a l'abri) : etiquette Fathom
  (mm:ss - Prenom Nom) devenue mm:ss - [intervenant], liens Fathom et Discord retires, courriels et telephones
  devenus [contact retire], table classe non ambigue seule (statut SUR ou LAPSUS ; jamais la classe ambigue),
  personnes par empreinte ; un .vtt garde sa signature et ses horodatages et devient corpus/vtt/<id>.vtt, tout autre
  brut devient corpus/sources/<id>.txt (<id>.<k>.txt avec --k) ; ecriture temporaire, relue sans fuite, puis renommee ;
  DERIVE <id> <chemin relatif> brut=<sha256 du brut> derive=<sha256 du derive> <cle=compte ...>
--fuites <racine> <prenoms.json>
  FICHIERS <n> ; FUITE <prenom|nom-famille|fathom|discord|courriel|telephone> <chemin relatif> (une par occurrence) ;
  FUITES <n> ; HOMOGRAPHES-MEMBRES <n> ; BRUT <chemin relatif> (un par brut pose dans la racine : *.asr.json,
  *.asr.vtt, *.<langue>-x-autogen.vtt, media) ; BRUTS <n> ; HORS <chemin relatif> (un par fichier hors liste
  blanche) ; HORS-LISTE <n> (attendu 0) ; PRENOMS-FICHIER <chemin relatif> (un par fichier nomme prenoms.json, ou
  portant empreintes et algo ALGO_PRENOMS, ou une empreinte de la liste, meme reduite a 8 hexadecimaux) ;
  PRENOMS-DANS-DEPOT <n> (attendu 0). Liste blanche de contenu@ (REGLES §14, Sorties du prompt 02) : .md .json .txt
  .ts .tsv .vtt .log et .gitattributes .gitkeep (balayes), .webp .avif (admis, non balayes). preuves/ est balaye ;
  seuls preuves/02/appels.tsv et preuves/02/normalisation/<fichier>.tsv en sont exemptes, par nom
--ingerer, --deriver, --fuites : un prenoms.json sous la racine traitee est refuse (FAIL-AVEUGLE) ; il vit dans
  l'abri, jamais dans un depot (empreintes sans cle, reversibles par dictionnaire)
--cues-casses <cues.json|vtt>
  CUES <n> ; CUES-CASSES <n> ; ZONE <debutMs> <finMs> (une par zone contigue)
--verifier-table <normalisation.json>
  ENTREES <n> ; HORS-BORNES <forme> (une par entree fautive)
--temoin : ROUGE normaliser <motif> et code 1 si les 3 fuites semees sont vues (dont une dans un .vtt de corpus/vtt)
prenoms.json : "algo" doit valoir "${'sha256(minuscules(nfc(jeton))) et sha256(minuscules(sans-accents(jeton)))'}"
  (chaque nom hache sous ses deux formes) ; tout autre format, et une liste empreintes vide, est refuse en FAIL-AVEUGLE
codes : 0 mesure faite ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr
`;
// --contrat se lit dans principal() : un outil qui importe celui-ci ne doit jamais imprimer ce contrat a sa place.

export const MARQUE_ABANDON = 'cadre-abandonne-2026-08-03';
export const MEMBRE = '[membre]';
export const LIEN_RETIRE = '[lien retire]';
export const CONTACT_RETIRE = '[contact retire]';
export const INTERVENANT = '[intervenant]';
const CLASSES = ['non-ambigue', 'ambigue'];
const STATUTS = ['SUR', 'INCERTAIN', 'LAPSUS', 'ABANDONNE'];
// Liste blanche de contenu@, derivee de REGLES §14 et des Sorties du prompt 02 : un fichier qui n'y est
// pas (un .srt, un .csv, un .tmp oublie) est nomme HORS, jamais ignore. .vtt compris ; .log pour
// corpus/anonymisation.log ; le squelette porte .gitattributes et un .gitkeep par dossier vide.
const EXTENSIONS = ['.md', '.json', '.txt', '.ts', '.tsv', '.vtt', '.log'];
const SQUELETTE = ['.gitattributes', '.gitkeep'];
// Images admises (captures/<id>/*.webp, plaques/<slug>.webp et .avif), non balayees : ce sont des octets, pas du texte.
const IMAGES = ['.webp', '.avif'];
const nomDe = (rel) => rel.split('/').pop().toLowerCase();
const estTexte = (rel) =>
  EXTENSIONS.some((e) => rel.toLowerCase().endsWith(e)) || SQUELETTE.includes(nomDe(rel));
const estAdmis = (rel) => estTexte(rel) || IMAGES.some((e) => rel.toLowerCase().endsWith(e));
// Bruts qui ne vont JAMAIS dans contenu@ (contrat Manifeste) : sorties ASR, pistes Vimeo brutes, medias.
const RE_BRUT =
  /(?:\.asr\.(?:json|vtt)|\.[a-z]{2}-x-autogen\.vtt|\.(?:mp4|mkv|webm|mov|m4a|wav|mp3))$/i;
// Le code d'invitation peut suivre la barre apres une espace (lien Discord ecrit « <domaine>/ <code> »).
const RE_LIEN =
  /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:fathom\.video|discord\.gg|discord(?:app)?\.com\/invite)(?:\s*\/\s*[^\s<>"'`)\]]+|\/[^\s<>"'`)\]]*)?/gi;
// Courriels (ecrits, ou dits « arobase ») et numeros de telephone se retirent comme les liens. Bornes
// alphanumeriques des deux cotes : un identifiant, un prix, un horodatage ou une empreinte hexadecimale n'en est pas un.
const RE_COURRIEL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.\p{L}{2,}/gu;
const RE_COURRIEL_DIT = /[\p{L}\p{N}._-]+\s+arobase\s+[\p{L}\p{N}-]+\s+point\s+\p{L}{2,}/giu;
const RE_TELEPHONE =
  /(?<![\p{L}\p{N}+])(?:(?:\+|00)[1-9]\d{0,2}(?:[\s.-]?\d){8,11}|0[1-9](?:[\s.-]?\d{2}){4})(?![\p{L}\p{N}])/gu;
// Etiquette Fathom « mm:ss - Prenom Nom » : le nom ENTIER devient [intervenant], l'horodatage reste.
const RE_ETIQUETTE =
  /^(\s*\d{1,2}:\d{2}(?::\d{2})?\s+-\s+)\p{Lu}[^\s,.;!?]*(?:\s+[^\s,.;!?]+){0,4}\s*$/u;
// L'entree se restreint AVANT la tokenisation. Un format invisible (\p{Cf} : trait d'union mou, espace
// de largeur nulle, marque de sens) coupait un nom en deux jetons sans rien changer a l'affichage.
export const restreindre = (s) =>
  String(s)
    .normalize('NFC')
    .replace(/\p{Cf}/gu, '')
    .normalize('NFC');
// L'apostrophe interne est un joint, comme le trait d'union. U+02BC est une lettre pour Unicode : il est
// nomme ici pour sortir de la cle jointe.
const APOS = "'\u2018\u2019\u02BC`\u00B4\u2032";
const RE_APOS = new RegExp(`[${APOS}]`, 'gu');
const RE_JOINT = new RegExp(`[-${APOS}]`, 'u');
const RE_JETON = new RegExp(`[\\p{L}\\p{M}]+(?:[-${APOS}][\\p{L}\\p{M}]+)*`, 'gu');
const majuscule = (s) => /^\p{Lu}/u.test(s);
// Mot entier : le trait d'union est une frontiere pour la table comme pour les personnes.
const bord = (s) => `(?<![\\p{L}\\p{N}_-])${s}(?![\\p{L}\\p{N}_-])`;
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Motif d'une entree `regex: true`, sans casse ; null s'il ne compile pas (l'entree est alors HORS-BORNES). */
const compile = (s) => {
  try {
    return new RegExp(s, 'giu');
  } catch {
    return null;
  }
};
const nbMots = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;
const chiffres = (s) => (String(s).match(/\d+/g) || []).join(' ');

// ---- personnes, par empreinte -------------------------------------------------------------
/**
 * Seul format de liste accepte : chaque nom y figure hache sous sa forme accentuee ET sous sa forme repliee (sans
 * accents). Une liste hachee avec accents seulement laissait passer le prenom que l'ASR ecrit sans accent :
 * l'entree se restreint, elle ne se devine pas.
 */
export const ALGO_PRENOMS =
  'sha256(minuscules(nfc(jeton))) et sha256(minuscules(sans-accents(jeton)))';
/** Valide prenoms.json (algo ALGO_PRENOMS et empreintes obligatoires et non vides, nomsFamille et exclus facultatifs). Rend null sinon. */
export function chargerPrenoms(d) {
  if (!d || d.algo !== ALGO_PRENOMS || !Array.isArray(d.empreintes)) return null;
  const hex = (l) =>
    Array.isArray(l) && l.every((h) => /^[0-9a-f]{64}$/i.test(h))
      ? l.map((h) => h.toLowerCase())
      : null;
  const pr = hex(d.empreintes);
  const nf = hex(d.nomsFamille ?? []);
  const ex = d.exclus ?? [];
  // Une liste d'empreintes vide n'a rien cherche ; elle rend null (FAIL-AVEUGLE chez chaque appelant),
  // comme une liste illisible.
  if (!pr || !pr.length || !nf || !Array.isArray(ex) || !ex.every((x) => typeof x === 'string'))
    return null;
  // Le journal ecrivait 12 hexadecimaux de l'empreinte sans cle ; il ecrit un rang dans la liste triee.
  const rangs = (l, famille) =>
    new Map([...new Set(l)].sort().map((h, k) => [h, `${famille}#${k + 1}`]));
  return {
    prenoms: new Set(pr),
    noms: new Set(nf),
    rangs: { prenom: rangs(pr, 'prenom'), 'nom-famille': rangs(nf, 'nom-famille') },
    exclus: new Set(ex.map((x) => x.normalize('NFC').toLowerCase())),
    cache: new Map(),
  };
}

/** Chaque empreinte de la liste et chacun de ses prefixes d'au moins 8 hexadecimaux (PRENOMS-DANS-DEPOT). */
function prefixesEmpreintes(P) {
  if (!P.prefixes) {
    P.prefixes = new Set();
    for (const h of [...P.prenoms, ...P.noms])
      for (let n = 8; n <= h.length; n++) P.prefixes.add(h.slice(0, n));
  }
  return P.prefixes;
}

const hacher = (P, cle) => {
  let h = P.cache.get(cle);
  if (!h) {
    h = sha256Texte(cle);
    P.cache.set(cle, h);
  }
  return h;
};
const sansAccents = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');
/**
 * Un jeton est une personne si son empreinte, AVEC ou SANS accents (l'ASR ecrit l'accent au hasard : « Kévin »
 * contre « Kevin »), est dans la liste. Une exclusion ne prime jamais une empreinte : un homographe
 * metier qui est aussi le prenom d'un membre est retire (la vie privee d'abord), et compte a part.
 */
/**
 * Cles a hacher pour un jeton. Toujours : la forme minuscule (apostrophes ramenees a ') et sa forme sans accents. Sur un
 * mot a majuscule seulement : la forme jointe (sans apostrophe, puis sans trait d'union) et la forme a
 * derniere lettre dedoublee. La restriction a la majuscule est un choix de precision : « l'ange », « an ne » ou
 * « annee » en minuscules ne deviennent pas des noms ; un nom recompose EN MINUSCULES reste donc vu seulement exact.
 */
function clesJeton(jeton, maj) {
  const base = jeton.normalize('NFC').toLowerCase().replace(RE_APOS, "'");
  const formes = maj ? [base, base.replace(/'/g, ''), base.replace(/['-]/g, '')] : [base];
  const out = new Set();
  for (const f of formes)
    for (const k of [f, sansAccents(f)]) {
      out.add(k);
      if (maj && k.length > 2 && k.at(-1) === k.at(-2) && /\p{L}/u.test(k.at(-1)))
        out.add(k.slice(0, -1));
    }
  return [...out];
}
function familleJeton(jeton, P, maj = false) {
  const cle = jeton.normalize('NFC').toLowerCase().replace(RE_APOS, "'");
  const homographe = P.exclus.has(cle) || P.exclus.has(sansAccents(cle));
  for (const k of clesJeton(jeton, maj)) {
    const h = hacher(P, k);
    if (P.prenoms.has(h)) return { famille: 'prenom', rang: P.rangs.prenom.get(h), homographe };
    if (P.noms.has(h))
      return { famille: 'nom-famille', rang: P.rangs['nom-famille'].get(h), homographe };
  }
  return null;
}

/**
 * Occurrences de personnes, sur le texte RESTREINT (les positions rendues sont celles de restreindre(texte)) : un
 * compose (Jean-Paul, Leur'rine) se juge entier, puis partie par partie ; deux jetons voisins separes par une espace se
 * jugent joints par un trait d'union (« Jean Paul ») et, si le premier porte une majuscule, concatenes
 * (« Leur rine », nom coupe par l'ASR). Un jeton deja pris ne se rejuge pas.
 */
export function personnes(texte, P) {
  const t = restreindre(texte);
  const out = [];
  const jetons = [...t.matchAll(RE_JETON)];
  const pris = new Set();
  for (let k = 0; k + 1 < jetons.length; k++) {
    if (pris.has(k)) continue;
    const a = jetons[k];
    const b = jetons[k + 1];
    if (!/^\s+$/.test(t.slice(a.index + a[0].length, b.index))) continue;
    const f =
      familleJeton(`${a[0]}-${b[0]}`, P) ||
      (majuscule(a[0]) ? familleJeton(`${a[0]}${b[0]}`, P, true) : null);
    if (f) {
      out.push({ debut: a.index, fin: b.index + b[0].length, ...f });
      pris.add(k).add(k + 1);
    }
  }
  jetons.forEach((m, k) => {
    if (pris.has(k)) return;
    const entier = familleJeton(m[0], P, majuscule(m[0]));
    if (entier) {
      out.push({ debut: m.index, fin: m.index + m[0].length, ...entier });
      return;
    }
    if (!RE_JOINT.test(m[0])) return;
    let pos = m.index;
    // Chaque joint (trait d'union ou apostrophe) est une seule unite UTF-16.
    for (const part of m[0].split(RE_JOINT)) {
      const f = part ? familleJeton(part, P, majuscule(part)) : null;
      if (f) out.push({ debut: pos, fin: pos + part.length, ...f });
      pos += part.length + 1;
    }
  });
  return out.sort((x, y) => x.debut - y.debut);
}

// Formes dites d'un lien d'invitation (le domaine Discord dit mot a mot, « point » et « slash » compris, puis le code), que l'ASR transcrit en toutes lettres.
const RE_LIEN_DIT = /\bdiscord\s+point\s+gg(?:\s*(?:slash|\/)\s*[A-Za-z0-9-]{2,})?/gi;
export function liens(texte) {
  // La ponctuation finale (virgule, point) appartient a la phrase, pas au lien.
  const ecrits = [...String(texte).matchAll(RE_LIEN)].map((m) => {
    const lien = m[0].replace(/[.,;:!?]+$/, '');
    return {
      famille: /fathom/i.test(lien) ? 'fathom' : 'discord',
      debut: m.index,
      fin: m.index + lien.length,
    };
  });
  const dits = [...String(texte).matchAll(RE_LIEN_DIT)].map((m) => ({
    famille: 'discord',
    debut: m.index,
    fin: m.index + m[0].length,
  }));
  return [...ecrits, ...dits].sort((a, b) => a.debut - b.debut);
}
/** Courriels et telephones, une plage par occurrence. */
export function contacts(texte) {
  const plages = (re, famille) =>
    [...String(texte).matchAll(re)].map((m) => ({
      famille,
      debut: m.index,
      fin: m.index + m[0].length,
    }));
  return [
    ...plages(RE_COURRIEL, 'courriel'),
    ...plages(RE_COURRIEL_DIT, 'courriel'),
    ...plages(RE_TELEPHONE, 'telephone'),
  ];
}
/** Tout ce qui se retire avant la table : liens et contacts, sans chevauchement (la plus longue a position egale). */
export function retraits(texte) {
  const toutes = [...liens(texte), ...contacts(texte)].sort(
    (a, b) => a.debut - b.debut || b.fin - a.fin,
  );
  const out = [];
  for (const p of toutes) if (!out.length || p.debut >= out.at(-1).fin) out.push(p);
  return out;
}
const marqueRetrait = (p) =>
  p.famille === 'courriel' || p.famille === 'telephone' ? CONTACT_RETIRE : LIEN_RETIRE;
const COMPTE = {
  fathom: 'fathom',
  discord: 'discord',
  courriel: 'courriels',
  telephone: 'telephones',
};

/** Fuites d'un texte restreint : six familles, une entree par occurrence, jamais le mot. */
export function detecterFuitesTexte(texte, P) {
  const t = restreindre(texte);
  return [...retraits(t), ...personnes(t, P)]
    .sort((a, b) => a.debut - b.debut)
    .map((x) => x.famille);
}

// corpus/sources et corpus/vtt ne recoivent plus que des derives anonymises ; preuves/
// est balaye aussi (titres Vimeo, sorties de sondes, motifs libres y sont ecrits) ; deux fichiers exemptes, PAR NOM.
export function estExclu(rel) {
  return rel === 'preuves/02/appels.tsv' || /^preuves\/02\/normalisation\/[^/]+\.tsv$/.test(rel);
}

/**
 * PRENOMS-DANS-DEPOT (D-1) : un fichier nomme prenoms.json, ou qui porte empreintes et algo ALGO_PRENOMS, ou qui contient
 * une empreinte de la liste, meme reduite a un prefixe de 8 hexadecimaux. Juge la substance, pas seulement le nom : une
 * liste renommee ou un journal a l'ancien format se voient. Tous les fichiers sont lus, exemptes et images compris.
 */
function porteEmpreintes(chemin, rel, P) {
  if (nomDe(rel) === 'prenoms.json') return true;
  const t = readFileSync(chemin, 'utf8').replace(/^\uFEFF/, '');
  if (t.includes('"empreintes"'))
    try {
      const d = JSON.parse(t);
      if (d && d.algo === ALGO_PRENOMS && Array.isArray(d.empreintes)) return true;
    } catch {
      // pas du JSON : seul le contenu hexadecimal se juge
    }
  const pref = prefixesEmpreintes(P);
  for (const m of t.matchAll(/(?<![0-9a-f])[0-9a-f]{8,64}(?![0-9a-f])/gi))
    if (pref.has(m[0].toLowerCase())) return true;
  return false;
}

/**
 * Balaye les fichiers texte admis de la racine (preuves comprises, deux exemptions par nom) ; nomme chaque brut, chaque
 * fichier hors liste blanche et chaque fichier qui porte des empreintes de personnes.
 */
export function balayerFuites(racine, P) {
  const tous = listerFichiers(racine);
  const fichiers = tous.filter((r) => estTexte(r) && !estExclu(r));
  const fuites = [];
  for (const rel of fichiers) {
    const texte = readFileSync(join(racine, rel), 'utf8');
    for (const famille of detecterFuitesTexte(texte, P)) fuites.push({ famille, chemin: rel });
  }
  return {
    fichiers: fichiers.length,
    fuites,
    bruts: tous.filter((r) => RE_BRUT.test(r)).sort(),
    hors: tous.filter((r) => !estAdmis(r)).sort(),
    prenoms: tous.filter((r) => porteEmpreintes(join(racine, r), r, P)).sort(),
  };
}

/** Vrai si le fichier est sous la racine, chemins reels compares (une jonction ne le fait pas sortir). */
function sousRacine(racine, f) {
  const vrai = (p) => {
    try {
      return realpathSync.native(p);
    } catch {
      return resolve(p);
    }
  };
  const r = relative(vrai(racine), vrai(f));
  return r === '' || !(r === '..' || r.startsWith(`..${sep}`) || isAbsolute(r));
}
const refuserPrenomsSousRacine = (racine, f) => {
  if (sousRacine(racine, f))
    aveugle("prenoms.json sous la racine traitee : il vit dans l'abri, jamais dans un depot");
};

// ---- table de normalisation ---------------------------------------------------------------
/** Bornes de REGLES / SPEC §1 : une entree fautive rend sa forme. */
export function verifierTable(d) {
  if (!d || !Array.isArray(d.entrees)) return null;
  const fautives = [];
  const vues = new Set();
  for (const e of d.entrees) {
    const forme = e && typeof e.forme === 'string' ? e.forme : String(e?.forme ?? '');
    let ko =
      !e ||
      typeof e.forme !== 'string' ||
      !forme.trim() ||
      forme !== forme.trim() ||
      !CLASSES.includes(e.classe) ||
      !STATUTS.includes(e.statut) ||
      vues.has(forme) ||
      (e.regex !== undefined &&
        (e.regex !== true ||
          e.statut !== 'ABANDONNE' ||
          e.classe !== 'ambigue' ||
          !compile(forme)));
    if (!ko && e.classe === 'non-ambigue') {
      const avecRemplacement = e.statut !== 'ABANDONNE' || (e.remplacement ?? '') !== '';
      ko =
        nbMots(forme) > 3 ||
        (avecRemplacement &&
          (typeof e.remplacement !== 'string' ||
            !e.remplacement.trim() ||
            nbMots(e.remplacement) > 3 ||
            chiffres(forme) !== chiffres(e.remplacement)));
    }
    if (typeof e?.forme === 'string') vues.add(forme);
    if (ko) fautives.push(forme);
  }
  return { n: d.entrees.length, fautives };
}

/** Prepare la table : entrees hors bornes ecartees, remplacements en une seule passe (pas de chainage). */
export function preparerTable(d) {
  const v = verifierTable(d);
  const fautes = new Set(v.fautives);
  const ok = d.entrees.filter((e) => !fautes.has(String(e?.forme ?? '')));
  const rempl = ok.filter(
    (e) => e.classe === 'non-ambigue' && (e.statut === 'SUR' || e.statut === 'LAPSUS'),
  );
  rempl.sort((a, b) => b.forme.length - a.forme.length);
  // Sans casse (« Ichimokou » en tete de phrase n'etait pas corrige) ; la cle est en minuscules.
  const carte = new Map();
  for (const e of rempl)
    if (!carte.has(e.forme.toLowerCase())) carte.set(e.forme.toLowerCase(), e.remplacement);
  const reRempl = rempl.length
    ? new RegExp(bord(`(?:${rempl.map((e) => echapper(e.forme)).join('|')})`), 'giu')
    : null;
  // Une entree `regex: true` (ABANDONNE seulement) est le motif canonique de l'ancien cadre, applique tel quel, sans
  // casse, comme le grep de la porte : un motif lu comme un litteral ne marquerait jamais une ligne.
  const surveille = (e) => ({
    forme: e.forme,
    re:
      e.regex === true
        ? compile(e.forme)
        : new RegExp(bord(echapper(e.forme)), e.statut === 'ABANDONNE' ? 'giu' : 'gu'),
  });
  const incertains = ok
    .filter((e) => e.statut !== 'ABANDONNE' && (e.classe === 'ambigue' || e.statut === 'INCERTAIN'))
    .map(surveille);
  const abandons = ok.filter((e) => e.statut === 'ABANDONNE').map(surveille);
  return { carte, reRempl, incertains, abandons, horsBornes: v.fautives };
}

// ---- ingestion ----------------------------------------------------------------------------
/** `par` est une chaine, ou une fonction de la plage (retraits : lien ou contact). */
function remplacerPlages(texte, plages, par) {
  let t = texte;
  for (const p of [...plages].sort((a, b) => b.debut - a.debut))
    t = t.slice(0, p.debut) + (typeof par === 'function' ? par(p) : par) + t.slice(p.fin);
  return t;
}

/** Normalise et anonymise des cues ; rend les cues de sortie (indices contigus), les lignes norm.md, comptes et journal. */
export function normaliserCues(cues, T, P) {
  const c = {
    cues: 0,
    prenoms: 0,
    'noms-famille': 0,
    fathom: 0,
    discord: 0,
    remplacements: 0,
    incertains: 0,
    abandonnes: 0,
    'cues-vides': 0,
    courriels: 0,
    telephones: 0,
  };
  const journal = [];
  const sortie = [];
  const lignes = [];
  for (const cue of cues) {
    let t = restreindre(cue.texte);
    const ls = retraits(t);
    for (const l of ls) {
      c[COMPTE[l.famille]]++;
      journal.push([cue.i, l.famille.toUpperCase(), '-']);
    }
    t = remplacerPlages(t, ls, marqueRetrait);
    for (const e of T.incertains)
      for (const _ of t.matchAll(e.re)) {
        c.incertains++;
        journal.push([cue.i, 'INCERTAIN', e.forme]);
      }
    if (T.reRempl) {
      t = t.replace(T.reRempl, (m) => {
        const r = T.carte.get(m.toLowerCase());
        if (r === undefined) return m;
        c.remplacements++;
        journal.push([cue.i, 'TABLE', `${m} -> ${r}`]);
        return r;
      });
    }
    const ps = personnes(t, P);
    for (const p of ps) {
      c[p.famille === 'prenom' ? 'prenoms' : 'noms-famille']++;
      if (p.homographe) c.homographes = (c.homographes || 0) + 1;
      journal.push([
        cue.i,
        p.homographe ? `${p.famille.toUpperCase()}-HOMOGRAPHE` : p.famille.toUpperCase(),
        p.rang,
      ]);
    }
    t = remplacerPlages(t, ps, MEMBRE).replace(/\s+/g, ' ').trim();
    if (!t) {
      c['cues-vides']++;
      journal.push([cue.i, 'CUE-VIDE', '-']);
      continue;
    }
    let abandon = false;
    for (const e of T.abandons)
      if (e.re.test(t)) {
        e.re.lastIndex = 0;
        abandon = true;
        journal.push([cue.i, 'ABANDONNE', e.forme]);
      }
    if (abandon) c.abandonnes++;
    sortie.push({ i: sortie.length, debutMs: cue.debutMs, finMs: cue.finMs, texte: t });
    lignes.push(abandon ? `${t} [${MARQUE_ABANDON}]` : t);
  }
  c.cues = sortie.length;
  return { cues: sortie, lignes, comptes: c, journal };
}

// L'asr.json est juge par schemas/asr.schema.json, le meme juge que pipeline.mjs --abri et
// --schemas (validerDocument, un seul validateur) ; restent a juger ici ce que le schema ne dit pas : au moins un cue,
// finMs >= debutMs, et l'identifiant egal a --id.
function validerAsr(d, id) {
  const ps = fileURLToPath(new URL('schemas/asr.schema.json', import.meta.url));
  if (!existsSync(ps)) aveugle(`schema absent : ${ps}`);
  let err;
  try {
    err = validerDocument(lireJson(ps), d);
  } catch (e) {
    if (e instanceof SchemaCasse) aveugle(`schema casse asr : ${e.message}`);
    throw e;
  }
  if (err.length)
    return `asr hors schema asr.schema.json : ${err[0]}${err.length > 1 ? ` (+${err.length - 1} autres)` : ''}`;
  if (d.cues.length === 0) return 'asr sans tableau de cues non vide';
  const k = d.cues.findIndex((x) => x.finMs < x.debutMs);
  if (k >= 0) return `cue ${k} hors schema (finMs avant debutMs)`;
  if (String(d.id) !== id) return `asr.id ${d.id} different de --id`;
  return null;
}

function ingerer(o) {
  for (const k of ['asr', 'table', 'prenoms', 'id', 'racine'])
    if (typeof o[k] !== 'string') aveugle(`--ingerer exige --${k}`);
  const { id } = o;
  const racine = resolve(o.racine);
  if (!/^[0-9A-Za-z_-]+$/.test(id)) aveugle(`identifiant invalide : ${id}`);
  if (!existsSync(racine)) aveugle(`racine absente : ${o.racine}`);
  for (const k of ['asr', 'table', 'prenoms'])
    if (!existsSync(o[k])) aveugle(`entree absente : --${k} ${o[k]}`);
  refuserPrenomsSousRacine(racine, o.prenoms);
  const asr = lireJson(o.asr);
  const faute = validerAsr(asr, id);
  if (faute) {
    failliFaux(racine, 'normaliser', id, faute);
    aveugle(faute);
  }
  const table = lireJson(o.table);
  if (!verifierTable(table)) aveugle(`table sans tableau entrees : ${o.table}`);
  const P = chargerPrenoms(lireJson(o.prenoms));
  if (!P) aveugle(`prenoms.json hors schema : ${o.prenoms}`);
  const T = preparerTable(table);
  for (const f of T.horsBornes)
    failliFaux(racine, 'normaliser', id, `entree hors bornes non appliquee : ${f}`);
  const cuesAsr = asr.cues.map((x, k) => ({
    i: x.i ?? k,
    debutMs: x.debutMs,
    finMs: x.finMs,
    texte: x.texte,
  }));
  const r = normaliserCues(cuesAsr, T, P);
  if (r.cues.length === 0) {
    failliFaux(racine, 'normaliser', id, 'aucun cue apres normalisation');
    aveugle('aucun cue apres normalisation');
  }
  const dNorm = join(racine, 'corpus', 'norm');
  const fCues = join(dNorm, `${id}.cues.json`);
  const fNorm = join(dNorm, `${id}.norm.md`);
  const pp = produitPar('normaliser.mjs', process.argv.slice(2), racine);
  // Ecriture en temporaire, relue, puis posee : une fuite ne reste jamais sur le disque.
  const tCues = `${fCues}.tmp`;
  const tNorm = `${fNorm}.tmp`;
  ecrireJson(tCues, { videoId: id, produitPar: pp, origine: 'asr-local', cues: r.cues });
  ecrireTexte(tNorm, r.lignes.join('\n'));
  // L'assertion porte sur les octets ecrits : on relit ce qui est sur le disque.
  const relus = detecterFuitesTexte(
    readFileSync(tCues, 'utf8') + '\n' + readFileSync(tNorm, 'utf8'),
    P,
  );
  if (relus.length) {
    rmSync(tCues, { force: true });
    rmSync(tNorm, { force: true });
    failliFaux(racine, 'normaliser', id, `fuite relue apres ecriture : ${relus.join(',')}`);
    aveugle(`fuite relue dans les octets ecrits (${relus.length})`);
  }
  renameSync(tCues, fCues);
  renameSync(tNorm, fNorm);
  const fLog = join(racine, 'corpus', 'anonymisation.log');
  const autres = existsSync(fLog)
    ? readFileSync(fLog, 'utf8')
        .split('\n')
        .filter((l) => l && !l.startsWith(`${id}\t`))
    : [];
  const ligne = [id, ...Object.entries(r.comptes).map(([k, v]) => `${k}=${v}`)].join('\t');
  ecrireTexte(fLog, [...autres, ligne].sort().join('\n'));
  const detail = [
    'cueAsr\taction\tdetail',
    ...r.journal.map((j) => j.map((x) => String(x).replace(/[\t\n]/g, ' ')).join('\t')),
  ];
  ecrireTexte(join(racine, 'preuves', '02', 'normalisation', `${id}.tsv`), detail.join('\n'));
  ecrireRun(dNorm, id, {
    outil: 'normaliser.mjs',
    id,
    produitPar: pp,
    sha256Entree: sha256Fichier(o.asr),
    sha256Table: sha256Fichier(o.table),
    sha256Prenoms: sha256Fichier(o.prenoms),
    sha256Sortie: { cues: sha256Fichier(fCues), norm: sha256Fichier(fNorm) },
  });
  process.stdout.write(`INGERE ${id} ${ligne.split('\t').slice(1).join(' ')}\n`);
}

// ---- temoins derives (--deriver) ----------------------------------------------------------
/**
 * Anonymise le texte d'un brut de temoin, dans l'ordre de l'ingestion : liens, table (classe non ambigue seule, statut
 * SUR ou LAPSUS : preparerTable n'en garde pas d'autre), personnes. Dans un VTT, la signature et les lignes
 * d'horodatage restent intactes : seul le texte des cues change. Rend le texte et des comptes, jamais un mot remplace.
 */
export function deriverTexte(texte, T, P, vtt = false) {
  const c = {
    fathom: 0,
    discord: 0,
    remplacements: 0,
    prenoms: 0,
    'noms-famille': 0,
    intervenants: 0,
    courriels: 0,
    telephones: 0,
  };
  // Fins de ligne normalisees en LF AVANT tout (des CRLF melanges dans 4 sources sur 10
  // rendaient leur empreinte au manifeste introuvable depuis un clone, core.autocrlf=true) ; un CR isole compte aussi.
  const morceaux = restreindre(
    String(texte)
      .replace(/^\uFEFF/, '')
      .replace(/\r\n?/g, '\n'),
  ).split(/(\n)/);
  const sortie = morceaux.map((l0, k) => {
    if (k % 2 === 1 || !l0) return l0;
    if (vtt && (/^WEBVTT/.test(l0) || l0.includes('-->'))) return l0;
    // Transcript (pas une piste VTT) : l'etiquette Fathom entiere, prenom ET nom, devient [intervenant].
    const e = vtt ? null : RE_ETIQUETTE.exec(l0);
    if (e) c.intervenants++;
    const l = e ? `${e[1]}${INTERVENANT}` : l0;
    const ls = retraits(l);
    for (const x of ls) c[COMPTE[x.famille]]++;
    let t = remplacerPlages(l, ls, marqueRetrait);
    if (T.reRempl)
      t = t.replace(T.reRempl, (m) => {
        const r = T.carte.get(m.toLowerCase());
        if (r === undefined) return m;
        c.remplacements++;
        return r;
      });
    const ps = personnes(t, P);
    for (const p of ps) c[p.famille === 'prenom' ? 'prenoms' : 'noms-famille']++;
    return remplacerPlages(t, ps, MEMBRE);
  });
  return { texte: sortie.join(''), comptes: c };
}

/**
 * Ecrit le temoin derive d'un brut de l'abri dans contenu@ (temporaire, relu sans fuite, renomme) et rend les deux
 * empreintes. Un brut sous la racine de contenu@ est refuse : les bruts ne vont jamais dans contenu@ (contrat Manifeste).
 */
export function deriverBrut(o) {
  for (const k of ['brut', 'table', 'prenoms', 'id', 'racine'])
    if (typeof o[k] !== 'string') aveugle(`--deriver exige --${k}`);
  const { id } = o;
  if (!/^[0-9A-Za-z_-]+$/.test(id)) aveugle(`identifiant invalide : ${id}`);
  if (o.k !== undefined && !/^[1-9][0-9]*$/.test(String(o.k))) aveugle(`--k invalide : ${o.k}`);
  const racine = resolve(o.racine);
  if (!existsSync(racine)) aveugle(`racine absente : ${o.racine}`);
  for (const k of ['brut', 'table', 'prenoms'])
    if (!existsSync(o[k])) aveugle(`entree absente : --${k} ${o[k]}`);
  const brut = resolve(o.brut);
  const r = relative(racine, brut);
  if (sousRacine(racine, brut))
    aveugle(`brut sous la racine de contenu@, il reste dans l'abri : ${r.split('\\').join('/')}`);
  refuserPrenomsSousRacine(racine, o.prenoms);
  const table = lireJson(o.table);
  if (!verifierTable(table)) aveugle(`table sans tableau entrees : ${o.table}`);
  const P = chargerPrenoms(lireJson(o.prenoms));
  if (!P) aveugle(`prenoms.json hors schema : ${o.prenoms}`);
  const T = preparerTable(table);
  for (const f of T.horsBornes)
    failliFaux(racine, 'normaliser', id, `entree hors bornes non appliquee : ${f}`);
  const octets = readFileSync(brut);
  const vtt = /\.vtt$/i.test(brut);
  const d = deriverTexte(octets.toString('utf8'), T, P, vtt);
  const rel = vtt ? `corpus/vtt/${id}.vtt` : `corpus/sources/${id}${o.k ? `.${o.k}` : ''}.txt`;
  const f = join(racine, ...rel.split('/'));
  const tmp = `${f}.tmp`;
  ecrireTexte(tmp, d.texte);
  // L'assertion porte sur les octets ecrits : on relit ce qui est sur le disque (meme regle que --ingerer).
  const relus = detecterFuitesTexte(readFileSync(tmp, 'utf8'), P);
  if (relus.length) {
    rmSync(tmp, { force: true });
    failliFaux(racine, 'normaliser', id, `fuite relue apres derivation : ${relus.join(',')}`);
    aveugle(`fuite relue dans les octets derives (${relus.length})`);
  }
  renameSync(tmp, f);
  return {
    id,
    rel,
    sha256Brut: sha256Texte(octets),
    sha256Derive: sha256Fichier(f),
    comptes: d.comptes,
  };
}

// ---- cues casses --------------------------------------------------------------------------
const estUrl = (j) =>
  j.includes('://') ||
  /^www\./i.test(j) ||
  /^[\w.-]+\.(?:com|fr|net|org|io|gg|video|co|be|ch)(?:\/|$)/i.test(j);
export function cueCasse(texte) {
  return String(texte)
    .split(/\s+/)
    .some((brut) => {
      const j = brut.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      return j.length >= 25 && !estUrl(brut) && !/tradingview/i.test(j);
    });
}
export function zonesCassees(cues) {
  const zones = [];
  let n = 0;
  let cour = null;
  for (const c of cues) {
    if (cueCasse(c.texte)) {
      n++;
      if (cour) cour.finMs = c.finMs;
      else cour = { debutMs: c.debutMs, finMs: c.finMs };
    } else if (cour) {
      zones.push(cour);
      cour = null;
    }
  }
  if (cour) zones.push(cour);
  return { n, zones };
}

// ---- temoin -------------------------------------------------------------------------------
// Cet outil part au depot public et --fuites balaie toutes les familles ; les fuites semees se construisent a
// l'execution, le TEXTE du fichier n'en porte aucune.
export function temoinFuites() {
  const d = mkdtempSync(join(tmpdir(), 'normaliser-temoin-'));
  writeFileSync(
    join(d, 'n.md'),
    'salut Leurrine, lien ' + ['https://fathom', 'video/share/x'].join('.') + ' et patience\n',
    'utf8',
  );
  // Troisieme fuite dans une piste temoin : le balayage des .vtt de corpus/vtt est eprouve a chaque porte (M7-04).
  mkdirSync(join(d, 'corpus', 'vtt'), { recursive: true });
  writeFileSync(
    join(d, 'corpus', 'vtt', '1000000001.vtt'),
    'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nrejoins ' + ['discord', 'gg/fictif'].join('.') + '\n',
    'utf8',
  );
  // « patience » est un mot du cours exclu, et n'est le prenom d'aucun membre : il ne doit pas compter.
  const P = chargerPrenoms({
    algo: ALGO_PRENOMS,
    empreintes: [sha256Texte('leurrine')],
    exclus: ['patience'],
  });
  const r = balayerFuites(d, P);
  const fam = r.fuites
    .map((f) => f.famille)
    .sort()
    .join(',');
  return {
    rouge: r.fuites.length === 3 && fam === 'discord,fathom,prenom',
    motif: `FUITES ${r.fuites.length} (${fam || 'aucune'}) sur 3 semees`,
  };
}
/** Mots exclus qui sont AUSSI l'empreinte d'une personne : chaque collision doit etre vue et tranchee. */
export function homographesMembres(P) {
  let n = 0;
  for (const x of P.exclus)
    for (const k of new Set([x, sansAccents(x)])) {
      const h = sha256Texte(k);
      if (P.prenoms.has(h) || P.noms.has(h)) {
        n++;
        break;
      }
    }
  return n;
}

// ---- principal ----------------------------------------------------------------------------
function principal() {
  gererContrat(CONTRAT);
  const { pos, opt } = args();
  if (opt.temoin) return temoin('normaliser', temoinFuites);
  if (opt.ingerer) return ingerer(opt);
  if (opt.deriver) {
    const d = deriverBrut(opt);
    const comptes = Object.entries(d.comptes)
      .map(([k, v]) => `${k}=${v}`)
      .join(' ');
    process.stdout.write(
      `DERIVE ${d.id} ${d.rel} brut=${d.sha256Brut} derive=${d.sha256Derive} ${comptes}\n`,
    );
    return;
  }
  if (opt.fuites !== undefined) {
    const racine = opt.fuites;
    const fPr = pos[0];
    if (typeof racine !== 'string' || !fPr) aveugle('usage : --fuites <racine> <prenoms.json>');
    if (!existsSync(racine)) aveugle(`racine absente : ${racine}`);
    if (!existsSync(fPr)) aveugle(`prenoms absent : ${fPr}`);
    refuserPrenomsSousRacine(racine, fPr);
    const P = chargerPrenoms(lireJson(fPr));
    if (!P) aveugle(`prenoms.json hors schema : ${fPr}`);
    const r = balayerFuites(racine, P);
    const out = [
      `FICHIERS ${r.fichiers}`,
      ...r.fuites.map((f) => `FUITE ${f.famille} ${f.chemin}`),
      `FUITES ${r.fuites.length}`,
      `HOMOGRAPHES-MEMBRES ${homographesMembres(P)}`,
      ...r.bruts.map((b) => `BRUT ${b}`),
      `BRUTS ${r.bruts.length}`,
      ...r.hors.map((h) => `HORS ${h}`),
      `HORS-LISTE ${r.hors.length}`,
      ...r.prenoms.map((p) => `PRENOMS-FICHIER ${p}`),
      `PRENOMS-DANS-DEPOT ${r.prenoms.length}`,
    ];
    process.stdout.write(out.join('\n') + '\n');
    return;
  }
  if (opt['cues-casses'] !== undefined) {
    const f = opt['cues-casses'];
    if (typeof f !== 'string' || !existsSync(f)) aveugle(`cues absents : ${f}`);
    let cues;
    try {
      cues = lireCues(f);
    } catch (e) {
      aveugle(`cues illisibles : ${f} (${e.message.split('\n')[0]})`);
    }
    const z = zonesCassees(cues);
    const out = [
      `CUES ${cues.length}`,
      `CUES-CASSES ${z.n}`,
      ...z.zones.map((x) => `ZONE ${x.debutMs} ${x.finMs}`),
    ];
    process.stdout.write(out.join('\n') + '\n');
    return;
  }
  if (opt['verifier-table'] !== undefined) {
    const f = opt['verifier-table'];
    if (typeof f !== 'string' || !existsSync(f)) aveugle(`table absente : ${f}`);
    const v = verifierTable(lireJson(f));
    if (!v) aveugle(`table sans tableau entrees : ${f}`);
    process.stdout.write(
      [`ENTREES ${v.n}`, ...v.fautives.map((x) => `HORS-BORNES ${x}`)].join('\n') + '\n',
    );
    return;
  }
  aveugle(
    'aucun mode : --ingerer | --fuites | --cues-casses | --verifier-table | --temoin | --contrat',
  );
}

const lance = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (lance) {
  // Une exception non prevue ne doit jamais sortir en code 1 (reserve au temoin) : c'est une mesure impossible.
  try {
    principal();
  } catch (e) {
    aveugle(`erreur inattendue : ${String(e && e.message).split('\n')[0]}`);
  }
  process.exitCode = process.exitCode ?? CODES.OK;
}
