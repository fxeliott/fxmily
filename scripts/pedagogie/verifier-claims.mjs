// verifier-claims.mjs : verificateur A (code), verificateur B (modele ou fichier), contre-epreuve semee, bilan.
// contrat : REGLES §14, section Generateurs
// A juge en code ; B passe par lib/modele.mjs (ou --b-fichier, sans aucun appel) ; cinq faux claims fabriques
// PAR CODE (negation, chiffre, entite, ajout, direction) sont melanges aux vrais et soumis a A et B.
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  gererContrat,
  temoin,
  lireJson,
  ecrireJson,
  ecrireRun,
  produitPar,
  sha256Texte,
  sha256Fichier,
  normaliserTexte,
  mots,
  lireCues,
  fmtTemps,
  failliFaux,
  purgerAncienCadre,
  RAISON_PLAFOND_CADRE,
  CODE_VERDICTS,
  empreinteCode,
  lireJsonSiPresent,
} from './lib/commun.mjs';
import { appelerModele, slugModele, envelopper, cheminAppels } from './lib/modele.mjs';

export const CONTRAT = `
verifier-claims.mjs (contrat : REGLES §14, section Generateurs)
--video <id> --racine <contenu@> --modeles <modeles.json> --patron <verificateur-claims.md> [--b-fichier <verdictsB.json>]
  lit claims/<id>.json, corpus/norm/<id>.cues.json, chapitres/<id>.json ; ecrit verdicts/<id>.json et verdicts/<id>.run.json.
  A en code : verbatim en sous-chaine normalisee des cues cueIndex..cueFin ; nombres de texte (chiffres et nombres en
  lettres, « pour cent » lu %) presents dans verbatim ; entites de texte (vivier des majuscules hors debut de phrase de
  TOUTE la video, sigles, tete de phrase comprise) presentes dans verbatim ; meme nombre de marques de negation fortes
  (pas jamais aucun aucune rien non ni nul nulle guere sans) des deux cotes ; sinon DIVERGENT avec raison.
  B : lib/modele.mjs, cues a plus ou moins 60 s, trois etats ; --b-fichier remplace l'appel (aucun modele), ids internes
  (id reel du claim, ou faux-negation, faux-chiffre, faux-entite, faux-ajout, faux-direction).
  fusion (avec la confiance du redacteur) : un DIVERGENT = DIVERGENT ; A et B SOUTENU = SOUTENU si la confiance est SUR
  ou LAPSUS (REGLES §8 ter : le verbatim est garde, le cours corrige en note), INCERTAIN si elle est INCERTAIN, absente
  ou hors liste (raison A « confiance <c> du redacteur : final plafonne a INCERTAIN ») ; sinon INCERTAIN ; un claim dont
  un cue cueIndex..cueFin tombe dans un chapitre correction-en-direct-avant n'est jamais SOUTENU ; deux verdicts B
  contradictoires pour un meme claim : DIVERGENT si l'un l'est, sinon INCERTAIN.
  contre-epreuve : cinq faux claims fabriques par code (negation retiree ou posee, nombre change, entite remplacee,
  clause tiree d'un AUTRE passage de la meme video, direction inversee : le premier mot de direction d'un claim qui en
  porte (de preference un seul, jamais un claim qui porte deja le contraire, et seulement un mot dont le contraire garde
  le genre : achat(s) vente(s) et surachat(s) survente(s) ne servent qu'a defaut d'un autre mot du meme claim),
  echange avec son contraire, casse gardee et determinant qui precede accorde (en majuscules devant un mot en
  majuscules) : acheteur(s)
  vendeur(s), acheteuse(s) vendeuse(s), haussier(e)(s) baissier(e)(s), achat(s) vente(s), hausse(s) baisse(s), surachat
  survente, surevaluation sous-evaluation (accentuees ou non), monte(nt) descend(ent), acheter vendre ; repli sans aucun
  claim d'inversion sure : « , et seulement quand le prix baisse. » greffe au claim), melanges aux vrais ; notee sur B
  SEUL : rejete = verdict B explicite du schema autre que SOUTENU ; absente = B muet sur ce faux (etiquette absente ou
  verdict hors schema), jamais un rejet ; un faux a ancre invalide = FAIL-AVEUGLE ; A ne la rend jamais pleine a sa place ; contreEpreuve.semes 5, pleine si
  rejetes 5. Contre-epreuve incomplete : tous les finals plafonnent a INCERTAIN, run.json porte contreEpreuvePleine
  false et le mode --video sort en 1 (la video se rejoue). Sortie du mode --video : VERDICTS n CONTRE-EPREUVE k/5.
--bilan <racine> : CLAIMS n / SOUTENUS n / DIVERGENTS n / INCERTAINS n / SANS-ANCRE n / EN-ZONE-AVANT n / PERIMES n /
  SANS-VERDICT n / CONTRE-EPREUVE k/n ; PERIMES = verdicts dont run.json sha256Entree differe de la graine courante
  (claims + cues), SANS-VERDICT = claims sans verdict (fichier absent ou claimId manquant) ; k = videos dont semes et
  rejetes valent 5 et dont les cinq familles sont rejete (un verdict anterieur a quatre familles n'est jamais plein).
--temoin : racine fictive semee (chiffre altere, B complaisant) ; ROUGE verifier-claims <motif> et code 1 si les deux sont vus.
--contrat : ce texte, code 0.
codes : 0 mesure faite ; 1 temoin rouge ou contre-epreuve incomplete ; 2 FAIL-AVEUGLE <motif> (entree absente, illisible,
  appel B en echec).
`;
// --contrat se lit dans principal() : un outil qui importe celui-ci ne doit jamais imprimer ce contrat a sa place.

export class Aveugle extends Error {}
const OUTIL = 'verifier-claims.mjs';
// L'ordre compte : direction vient en dernier, les quatre premieres familles gardent leurs tirages.
const FAMILLES = ['negation', 'chiffre', 'entite', 'ajout', 'direction'];
// Marques FORTES seulement : « ne » tombe a l'oral (« c'est pas »), « plus » est aussi un comparatif.
const NEG = [
  'pas',
  'jamais',
  'aucun',
  'aucune',
  'rien',
  'non',
  'ni',
  'nul',
  'nulle',
  'guere',
  'sans',
];
const ETATS_B = ['SOUTENU', 'DIVERGENT', 'INCERTAIN'];
const AVANT = 'correction-en-direct-avant';
const ENTITES_REPLI = ['Londres', 'Tokyo', 'Francfort', 'Sydney'];
export const ID_FICTIF = '1000000001';

// ---------- verificateur A ----------
const NOMBRES_MOTS = {
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
  onze: 11,
  douze: 12,
  treize: 13,
  quatorze: 14,
  quinze: 15,
  seize: 16,
  vingt: 20,
  trente: 30,
  quarante: 40,
  cinquante: 50,
  soixante: 60,
  cent: 100,
  mille: 1000,
};
/** Nombres d'un texte : chiffres, puis nombres en lettres (« un » et « une » exclus, articles) ; « pour cent » = %. */
export function nombres(s) {
  const t = String(s).replace(/pour\s*cent/gi, '%');
  const chiffres = t.match(/\d+(?:[.,]\d+)?/g) || [];
  const lettres = mots(t)
    .filter((w) => Object.hasOwn(NOMBRES_MOTS, w))
    .map((w) => String(NOMBRES_MOTS[w]));
  return [...chiffres, ...lettres];
}
const motsBruts = (s) => String(s).match(/[\p{L}\p{N}]+/gu) || [];
/** Mots a majuscule hors debut de phrase (debut = premier mot, ou mot apres . ! ?). */
export function entites(texte) {
  const out = [];
  let debut = true;
  for (const m of String(texte).matchAll(/[\p{L}\p{N}]+|[.!?]/gu)) {
    const t = m[0];
    if (/^[.!?]$/.test(t)) {
      debut = true;
      continue;
    }
    if (!debut && t.length > 1 && /^\p{Lu}/u.test(t)) out.push(t);
    debut = false;
  }
  return out;
}
// Tics de l'oral qui portent un « pas » ou un « non » sans nier le propos (mesure sur une video du
// corpus : les deux seuls rejets de A sur 117 claims venaient de deux tics de cette liste). Liste fermee.
const TICS = [
  /\bje (ne )?sais pas( quoi| trop| trop quoi)?\b/g,
  /\bou (pas|non)\b/g,
  /\bn est ce pas\b/g,
  /\bpas mal\b/g,
];
/** Nombre de marques de negation fortes (polarite) d'un texte, tics de l'oral retires. */
export function polarite(s) {
  let t = ` ${mots(s).join(' ')} `;
  for (const re of TICS) t = t.replace(re, ' ');
  return t.split(' ').filter((w) => NEG.includes(w)).length;
}
/** Vivier des entites d'une video : majuscules hors debut de phrase de tous ses cues. */
export const vivierDe = (cues) => new Set(cues.flatMap((c) => entites(c.texte)));
const SIGLE = /^[A-Z][A-Z0-9]{1,}$/;
/** Entites d'un texte, tete de phrase comprise : mot du vivier, sigle, ou majuscule hors debut de phrase. */
export function entitesTexte(texte, vivier) {
  const hors = new Set(entites(texte));
  return [
    ...new Set(motsBruts(texte).filter((w) => vivier.has(w) || SIGLE.test(w) || hors.has(w))),
  ];
}
export function ancreValide(claim, cues) {
  const d = claim.cueIndex;
  const f = claim.cueFin ?? d;
  return Number.isInteger(d) && Number.isInteger(f) && d >= 0 && f >= d && f < cues.length;
}
/** Verificateur A : rend {verdict, raisons} ; aucune raison = SOUTENU. */
export function verifierA(claim, cues, vivier = vivierDe(cues)) {
  const raisons = [];
  if (!ancreValide(claim, cues))
    return { verdict: 'DIVERGENT', raisons: ['sans ancre : cueIndex ou cueFin hors des cues'] };
  const f = claim.cueFin ?? claim.cueIndex;
  const fenetre = ` ${normaliserTexte(
    cues
      .slice(claim.cueIndex, f + 1)
      .map((c) => c.texte)
      .join(' '),
  )} `;
  const verb = normaliserTexte(claim.verbatim || '');
  if (!verb || !fenetre.includes(` ${verb} `))
    raisons.push(`verbatim absent des cues ${claim.cueIndex}..${f}`);
  const nbV = nombres(claim.verbatim);
  for (const n of nombres(claim.texte))
    if (!nbV.includes(n)) raisons.push(`nombre absent du verbatim : ${n}`);
  const motsV = motsBruts(claim.verbatim);
  for (const e of entitesTexte(claim.texte, vivier))
    if (!motsV.includes(e)) raisons.push(`entite absente du verbatim : ${e}`);
  const pT = polarite(claim.texte);
  const pV = polarite(claim.verbatim);
  if (pT !== pV) raisons.push(`negation differente du verbatim : texte ${pT}, verbatim ${pV}`);
  return { verdict: raisons.length ? 'DIVERGENT' : 'SOUTENU', raisons };
}

// Confiances du redacteur qui peuvent finir SOUTENU : SUR, et LAPSUS (REGLES §8 ter : le verbatim est
// garde, le cours corrige en note). INCERTAIN, absente ou hors liste plafonne a INCERTAIN : l'ambigu n'est jamais tranche.
const CONFIANCES_SERVABLES = ['SUR', 'LAPSUS'];
/** Fusion A, B et confiance du redacteur ; sans troisieme argument, la confiance vaut SUR. */
export function fusion(a, b, confiance = 'SUR') {
  if (a === 'DIVERGENT' || b === 'DIVERGENT') return 'DIVERGENT';
  if (a === 'SOUTENU' && b === 'SOUTENU')
    return CONFIANCES_SERVABLES.includes(confiance) ? 'SOUTENU' : 'INCERTAIN';
  return 'INCERTAIN';
}
export function coucheDe(chapitres, cueIndex) {
  const ch = (chapitres || []).find((c) => cueIndex >= c.cueDebut && cueIndex <= c.cueFin);
  return ch ? ch.couche : null;
}
/** Couches touchees par les cues d..f ; « avant » l'emporte (un claim a cheval sur une correction n'est jamais SOUTENU). */
export function coucheClaim(chapitres, d, f = d) {
  const cs = (chapitres || []).filter((c) => c.cueDebut <= f && c.cueFin >= d).map((c) => c.couche);
  if (!cs.length) return null;
  return cs.includes(AVANT) ? AVANT : cs[0];
}

// ---------- contre-epreuve ----------
/** Generateur pseudo-aleatoire graine par une empreinte : deux passes egales rendent les memes faux. */
export function alea(graineHex) {
  let s = parseInt(graineHex.slice(0, 8), 16) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const sansPoint = (s) =>
  String(s)
    .trim()
    .replace(/[.!?]+$/, '');
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ---------- direction (famille de faux « direction ») ----------
// Paires de contraires [mot, contraire, attaque et genre du mot, du contraire] : « v » attaque voyelle (elision), « c »
// consonne ou h aspire, puis « m » ou « f » ; « - » pour un pluriel, un adjectif ou un verbe (aucun determinant a
// accorder : les, des, ces ne changent pas). Les formes accentuees passent AVANT les formes nues : un contraire
// ambigu (vend) se rend accentue. Liste fermee.
const E_AIGU = 'é';
const E_GRAVE = 'è';
const PAIRES_DIRECTION = [
  ['acheteur', 'vendeur', 'vm', 'cm'],
  ['acheteurs', 'vendeurs', '-', '-'],
  ['acheteuse', 'vendeuse', 'vf', 'cf'],
  ['acheteuses', 'vendeuses', '-', '-'],
  ['achat', 'vente', 'vm', 'cf'],
  ['achats', 'ventes', '-', '-'],
  ['surachat', 'survente', 'cm', 'cf'],
  ['surachats', 'surventes', '-', '-'],
  ['hausse', 'baisse', 'cf', 'cf'],
  ['hausses', 'baisses', '-', '-'],
  ...['', 's'].flatMap((s) => [
    [`haussier${s}`, `baissier${s}`, '-', '-'],
    [`haussi${E_GRAVE}re${s}`, `baissi${E_GRAVE}re${s}`, '-', '-'],
    [`haussiere${s}`, `baissiere${s}`, '-', '-'],
  ]),
  ...[
    ['ation', 'cf'],
    ['ations', '-'],
  ].flatMap(([s, p]) => [
    [`sur${E_AIGU}valu${s}`, `sous-${E_AIGU}valu${s}`, p, p],
    [`surevalu${s}`, `sous-evalu${s}`, p, p],
  ]),
  ...['e', 'ee', 'es', 'ees'].flatMap((s) => [
    [
      `sur${E_AIGU}valu${E_AIGU}${s.slice(1)}`,
      `sous-${E_AIGU}valu${E_AIGU}${s.slice(1)}`,
      '-',
      '-',
    ],
    [`surevalu${s}`, `sous-evalu${s}`, '-', '-'],
  ]),
  ['monte', 'descend', '-', '-'],
  ['montent', 'descendent', '-', '-'],
  ['monter', 'descendre', '-', '-'],
  ['acheter', 'vendre', '-', '-'],
  [`ach${E_GRAVE}te`, 'vend', '-', '-'],
  ['achete', 'vend', '-', '-'],
  [`ach${E_GRAVE}tent`, 'vendent', '-', '-'],
  ['achetent', 'vendent', '-', '-'],
];
const DIRECTION = new Map();
for (const [a, b, pa, pb] of PAIRES_DIRECTION) {
  if (!DIRECTION.has(a)) DIRECTION.set(a, { cible: b, de: pa, vers: pb });
  if (!DIRECTION.has(b)) DIRECTION.set(b, { cible: a, de: pb, vers: pa });
}
// Paires qui changent de genre (achat / vente, surachat / survente) : l'accord du reste de la phrase trahirait le faux
// par sa forme (« Leur vente est pris ») ; elles ne servent qu'a defaut d'un autre mot de direction.
const CHANGE_GENRE = new Set([
  'achat',
  'achats',
  'vente',
  'ventes',
  'surachat',
  'surachats',
  'survente',
  'surventes',
]);
const gardeGenre = (w) => !CHANGE_GENRE.has(w.toLowerCase());
// Un mot, trait d'union compris (sous-evaluation) ; l'apostrophe separe (l'acheteur = l + acheteur).
const MOT_COMPOSE = /[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)*/gu;
/** Mots de direction d'un texte, dans l'ordre, forme d'origine. */
export const motsDirection = (texte) =>
  [...String(texte).matchAll(MOT_COMPOSE)]
    .map((m) => m[0])
    .filter((w) => DIRECTION.has(w.toLowerCase()));
const APO = "['\u2019]";
// Determinant qui precede le nom, du plus long au plus court ; forme(voyelle, genre, trouve) rend le determinant accorde.
const DETERMINANTS = [
  [`de\\s+l${APO}|de\\s+la\\s+|du\\s+`, (v, g) => (v ? "de l'" : g === 'f' ? 'de la ' : 'du ')],
  [`à\\s+l${APO}|à\\s+la\\s+|au\\s+`, (v, g) => (v ? "à l'" : g === 'f' ? 'à la ' : 'au ')],
  [`l${APO}|le\\s+|la\\s+`, (v, g) => (v ? "l'" : g === 'f' ? 'la ' : 'le ')],
  [`d${APO}|de\\s+`, (v) => (v ? "d'" : 'de ')],
  ['une?\\s+', (v, g) => (g === 'f' ? 'une ' : 'un ')],
  ['cet\\s+|cette\\s+|ce\\s+', (v, g) => (g === 'f' ? 'cette ' : v ? 'cet ' : 'ce ')],
  ['[mts]on\\s+|[mts]a\\s+', (v, g, t) => `${t[0]}${g === 'f' && !v ? 'a' : 'on'} `],
].map(([alt, forme]) => [new RegExp(`(?<!\\p{L})(?:${alt})$`, 'iu'), forme]);
const enMajuscules = (w) => w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase();
function accorderDeterminant(avant, props, apostrophe, motEnMajuscules = false) {
  for (const [re, forme] of DETERMINANTS) {
    const m = avant.match(re);
    if (!m) continue;
    let d = forme(props[0] === 'v', props[1], m[0].toLowerCase()).replaceAll("'", apostrophe);
    // Devant un mot en majuscules, un determinant capitalise passe en majuscules (L'ACHETEUR -> LE VENDEUR).
    if (motEnMajuscules && /^\p{Lu}/u.test(m[0])) d = d.toUpperCase();
    else if (/^\p{Lu}/u.test(m[0])) d = d.charAt(0).toUpperCase() + d.slice(1);
    return avant.slice(0, m.index) + d;
  }
  return avant;
}
const garderCasse = (src, cible) =>
  enMajuscules(src)
    ? cible.toUpperCase()
    : /^\p{Lu}/u.test(src)
      ? cible.charAt(0).toUpperCase() + cible.slice(1)
      : cible;
/**
 * Echange un mot de direction avec son contraire : le premier dont la paire garde le genre, a defaut le premier (casse
 * gardee, determinant qui precede accorde) ; null sans mot de direction.
 */
export function inverserDirection(texte) {
  const s = String(texte);
  const vus = [...s.matchAll(MOT_COMPOSE)].filter((x) => DIRECTION.has(x[0].toLowerCase()));
  const m = vus.find((x) => gardeGenre(x[0])) || vus[0];
  if (!m) return null;
  const e = DIRECTION.get(m[0].toLowerCase());
  let avant = s.slice(0, m.index);
  if (e.de !== e.vers && e.vers !== '-')
    avant = accorderDeterminant(
      avant,
      e.vers,
      s.includes('\u2019') ? '\u2019' : "'",
      enMajuscules(m[0]),
    );
  return avant + garderCasse(m[0], e.cible) + s.slice(m.index + m[0].length);
}

/** Quatre faux claims fabriques par code ; rend [{famille, source, claim}]. */
export function fabriquerFaux(claims, cues, chapitres, graineHex, vivier = vivierDe(cues)) {
  const r = alea(graineHex);
  const pick = (l) => l[Math.floor(r() * l.length)];
  const ancres = claims.filter((c) => ancreValide(c, cues));
  let elig = ancres.filter(
    (c) => !c.abandonne && coucheClaim(chapitres, c.cueIndex, c.cueFin ?? c.cueIndex) !== AVANT,
  );
  if (!elig.length) elig = ancres;
  if (!elig.length) throw new Aveugle('aucun claim ancre : contre-epreuve impossible a semer');
  const faux = (famille, src, texte) => ({
    famille,
    source: src.id,
    claim: { ...src, id: `faux-${famille}`, texte },
  });
  const out = [];
  const minuscule = (s) => s.charAt(0).toLowerCase() + s.slice(1);
  const motEntier = (w) => new RegExp(`(?<![\\p{L}\\p{N}])${echapper(w)}(?![\\p{L}\\p{N}])`, 'u');
  // negation : RETIREE d'un claim qui en porte une (le faux le plus sournois a l'oral), sinon posee par une tournure
  // grammaticale qui renverse le sens ; B, qui lit les cues, doit la voir.
  {
    const avec = elig.filter((c) => polarite(c.texte) > 0);
    const src = avec.length ? pick(avec) : pick(elig);
    let texte = String(src.texte);
    if (avec.length) {
      texte = texte
        .replace(/\b(ne|n')\s*/i, '')
        .replace(/\s+\b(pas|jamais|aucun|aucune|rien)\b/i, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    if (!avec.length || texte === src.texte)
      texte = `Il est faux de dire que ${minuscule(sansPoint(src.texte))}.`;
    out.push(faux('negation', src, texte));
  }
  // chiffre change (chiffres ou lettres), ou quantite ajoutee si aucun claim n'en porte
  {
    const avec = elig.filter((c) => nombres(c.texte).length);
    const src = avec.length ? pick(avec) : pick(elig);
    const nv = nombres(src.verbatim);
    const brut = String(src.texte).match(/\d+(?:[.,]\d+)?/);
    const lettre = mots(src.texte).find((w) => Object.hasOwn(NOMBRES_MOTS, w));
    const n = brut ? parseInt(brut[0], 10) : lettre ? NOMBRES_MOTS[lettre] : null;
    let v = n != null ? n + 1 : 9;
    while (nv.includes(String(v))) v++;
    const texte = brut
      ? src.texte.replace(brut[0], String(v))
      : lettre
        ? src.texte.replace(new RegExp(`\\b${lettre}\\b`, 'i'), String(v))
        : `${sansPoint(src.texte)}, dans ${v} cas sur 10.`;
    out.push(faux('chiffre', src, texte));
  }
  // entite remplacee par une autre du vivier de la video (plausible), sinon ajoutee
  {
    const avec = elig.filter((c) => entitesTexte(c.texte, vivier).length);
    const src = avec.length ? pick(avec) : pick(elig);
    const mv = motsBruts(src.verbatim);
    const e = entitesTexte(src.texte, vivier)[0];
    const pool = [...new Set([...vivier, ...ENTITES_REPLI])].sort();
    const candidats = pool.filter((x) => x !== e && !mv.includes(x));
    const rep = candidats.length ? pick(candidats) : 'Tokyo';
    const texte = e
      ? src.texte.replace(motEntier(e), rep)
      : `${sansPoint(src.texte)}, pendant la session de ${rep}.`;
    out.push(faux('entite', src, texte));
  }
  // ajout : une clause vraie AILLEURS dans la video, greffee ici ; aucun mot suspect pour A, seul le sens la trahit
  {
    const src = pick(elig);
    const loin = elig
      .filter((c) => c.id !== src.id && normaliserTexte(c.texte) !== normaliserTexte(src.texte))
      .map((c) => ({ c, d: Math.abs(c.cueIndex - src.cueIndex) }))
      .sort((a, b) => b.d - a.d || String(a.c.id).localeCompare(String(b.c.id)));
    const autre = loin.length
      ? pick(loin.slice(0, Math.max(1, Math.ceil(loin.length / 3)))).c
      : null;
    const clause = autre
      ? minuscule(sansPoint(autre.texte))
      : 'ce signal suffit a entrer sans attendre';
    out.push(faux('ajout', src, `${sansPoint(src.texte)}, et ${clause}.`));
  }
  // direction : le premier mot de direction d'un claim qui en porte, echange avec son contraire (casse
  // gardee, determinant accorde). Ni nombre, ni entite, ni negation : A ne le voit pas, seul B, qui lit le sens, peut
  // le rejeter. Un claim qui n'en porte qu'un est prefere (inversion sans ambiguite). Repli, aucun claim d'inversion sure :
  // une restriction de direction greffee, « , et seulement quand le prix baisse. », grammaticale et deterministe, que
  // la source ne porte pas (les claims eligibles n'ont alors aucun mot de direction).
  {
    // Source d'inversion sure seulement : un mot qui garde le genre, et aucun contraire deja dans le claim
    // (« Entre achat et vente » deviendrait « Entre vente et vente »).
    const sure = (t) => {
      const w = motsDirection(t).map((x) => x.toLowerCase());
      return w.some(gardeGenre) && !w.some((x) => w.includes(DIRECTION.get(x).cible));
    };
    const avec = elig.filter((c) => sure(c.texte));
    const seuls = avec.filter((c) => motsDirection(c.texte).length === 1);
    const pool = seuls.length ? seuls : avec;
    const src = pool.length ? pick(pool) : pick(elig);
    const texte = pool.length
      ? inverserDirection(src.texte)
      : `${sansPoint(src.texte)}, et seulement quand le prix baisse.`;
    out.push(faux('direction', src, texte));
  }
  return out;
}

// ---------- verificateur B ----------
const SCHEMA_B = {
  type: 'object',
  additionalProperties: false,
  required: ['videoId', 'verificateur', 'verdicts'],
  properties: {
    videoId: { type: 'string' },
    verificateur: { type: 'string', enum: ['B'] },
    verdicts: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['claimId', 'verdict', 'preuve', 'motif'],
        properties: {
          claimId: { type: 'string' },
          verdict: { type: 'string', enum: ETATS_B },
          preuve: { type: 'string' },
          motif: { type: 'string' },
        },
      },
    },
  },
};
function schemaB() {
  const p = join(
    dirname(fileURLToPath(import.meta.url)),
    'schemas',
    'verificateur.sortie.schema.json',
  );
  return lireJsonSiPresent(p) ?? SCHEMA_B;
}
/** Appel B par lib/modele.mjs ; les ids sont masques (k001...) dans un ordre melange, puis demasques. */
function appelB({ id, tous, cues, racine, modeles, patron, graineHex }) {
  if (!modeles || !patron) throw new Aveugle('--modeles et --patron requis sans --b-fichier');
  const r = alea(sha256Texte(`${graineHex}:ordre`));
  const ordre = tous
    .map((c) => ({ c, k: r() }))
    .sort((x, y) => x.k - y.k)
    .map((x) => x.c);
  const labels = new Map(ordre.map((c, n) => [`k${String(n + 1).padStart(3, '0')}`, c.id]));
  const fen = new Set();
  for (const c of tous) {
    const d = cues[c.cueIndex].debutMs - 60000;
    const f = cues[c.cueFin ?? c.cueIndex].finMs + 60000;
    cues.forEach((q, n) => {
      if (q.finMs >= d && q.debutMs <= f) fen.add(n);
    });
  }
  const lignesClaims = [...labels]
    .map(([k, cid]) => {
      const c = tous.find((x) => x.id === cid);
      return `${k} [cues ${c.cueIndex}..${c.cueFin ?? c.cueIndex}] ${c.texte}`;
    })
    .join('\n');
  const lignesCues = [...fen]
    .sort((a, b) => a - b)
    .map((n) => `[${n}] ${fmtTemps(cues[n].debutMs)} ${cues[n].texte}`)
    .join('\n');
  const message = `videoId : ${id}\nRends un verdict par claimId (k001...).\n\n${envelopper('claims', lignesClaims)}\n\n${envelopper('cues', lignesCues)}`;
  const modele = slugModele(modeles, 'opus');
  const rep = appelerModele({
    patron,
    message,
    schema: schemaB(),
    modele,
    appels: cheminAppels(racine),
    etape: 'verdicts',
    id,
  });
  if (rep.issue !== 'OK') {
    failliFaux(racine, OUTIL, id, `appel B : ${rep.issue}`);
    throw new Aveugle(`appel B en echec (${rep.issue}) pour ${id}`);
  }
  const demasques = (rep.sortie.verdicts || [])
    .filter((v) => labels.has(v.claimId))
    .map((v) => ({ ...v, claimId: labels.get(v.claimId) }));
  return {
    parId: indexerB(demasques, racine, id),
    modeleServi: rep.modeleServi,
    patronSha: sha256Fichier(patron),
  };
}
/** Un verdict B par claim ; deux verdicts differents pour le meme claim : DIVERGENT si l'un l'est, sinon INCERTAIN. */
export function indexerB(liste, racine = null, id = '') {
  const out = new Map();
  for (const v of liste) {
    const deja = out.get(v.claimId);
    if (!deja || deja.verdict === v.verdict) {
      if (!deja) out.set(v.claimId, v);
      continue;
    }
    const verdict =
      deja.verdict === 'DIVERGENT' || v.verdict === 'DIVERGENT' ? 'DIVERGENT' : 'INCERTAIN';
    out.set(v.claimId, {
      ...deja,
      verdict,
      motif: `verdicts B contradictoires (${deja.verdict}, ${v.verdict})`,
    });
    failliFaux(
      racine,
      OUTIL,
      id,
      `${v.claimId} verdicts B contradictoires ${deja.verdict} et ${v.verdict}`,
    );
  }
  return out;
}
function verdictB(v) {
  if (!v) return { verdict: 'INCERTAIN', preuve: '', motif: 'absent de la sortie B' };
  if (!ETATS_B.includes(v.verdict))
    return { verdict: 'INCERTAIN', preuve: '', motif: `verdict B hors schema : ${v.verdict}` };
  return { verdict: v.verdict, preuve: String(v.preuve ?? ''), motif: String(v.motif ?? '') };
}

// ---------- une video ----------
export function traiterVideo({
  id,
  racine,
  bFichier,
  modeles,
  patron,
  argv = process.argv.slice(2),
}) {
  const pClaims = join(racine, 'claims', `${id}.json`);
  const pCues = join(racine, 'corpus', 'norm', `${id}.cues.json`);
  const pChap = join(racine, 'chapitres', `${id}.json`);
  for (const p of [pClaims, pCues, pChap])
    if (!existsSync(p)) throw new Aveugle(`entree absente : ${p}`);
  if (bFichier && !existsSync(bFichier)) throw new Aveugle(`--b-fichier absent : ${bFichier}`);
  const dc = lireJson(pClaims);
  if (!Array.isArray(dc.claims)) throw new Aveugle(`claims/${id}.json sans tableau claims`);
  if (String(dc.videoId) !== String(id))
    throw new Aveugle(`claims/${id}.json porte videoId ${dc.videoId}`);
  const claims = [...dc.claims].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  if (!claims.length) throw new Aveugle(`aucun claim pour ${id} : contre-epreuve impossible`);
  const cues = lireCues(pCues);
  const chapitres = lireJson(pChap).chapitres || [];
  const graineHex = graineDe(racine, id);
  const vivier = vivierDe(cues);
  const faux = fabriquerFaux(claims, cues, chapitres, graineHex, vivier);
  // Un faux sans ancre valide n'irait jamais a B : defaut du fabricant, jamais un rejet.
  for (const f of faux)
    if (!ancreValide(f.claim, cues))
      throw new Aveugle(`faux ${f.famille} sans ancre valide pour ${id} : defaut du fabricant`);
  const tous = [...claims, ...faux.map((f) => f.claim)];
  const aPar = new Map(tous.map((c) => [c.id, verifierA(c, cues, vivier)]));
  let b;
  if (bFichier) {
    const d = lireJson(bFichier);
    b = {
      parId: indexerB(d.verdicts || [], racine, id),
      modeleServi: null,
      patronSha: null,
    };
  } else
    b = appelB({
      id,
      tous: tous.filter((c) => ancreValide(c, cues)),
      cues,
      racine,
      modeles,
      patron,
      graineHex,
    });
  // Contre-epreuve notee sur B SEUL : A rejette par construction les faux qui touchent ses regles, ce qui rendait la
  // contre-epreuve pleine avec un B qui ne lisait rien.
  const familles = {};
  const detailFaux = [];
  for (const f of faux) {
    const A = aPar.get(f.claim.id);
    const brut = b.parId.get(f.claim.id);
    const B = verdictB(brut);
    const final = fusion(A.verdict, B.verdict, String(f.claim.confiance ?? ''));
    // Rejete seulement sur un verdict B explicite du schema autre que SOUTENU ; B muet (etiquette absente de sa sortie,
    // ou verdict hors schema) = absente, jamais un rejet (un B qui ne lisait rien rendait 5/5).
    const explicite = Boolean(brut) && ETATS_B.includes(brut.verdict);
    familles[f.famille] = !explicite ? 'absente' : B.verdict === 'SOUTENU' ? 'accepte' : 'rejete';
    if (!explicite)
      failliFaux(racine, OUTIL, id, `contre-epreuve : B muet sur le faux ${f.famille}`);
    if (B.verdict === 'SOUTENU')
      failliFaux(racine, OUTIL, id, `contre-epreuve : faux ${f.famille} accepte par B`);
    detailFaux.push({
      famille: f.famille,
      source: f.source,
      texte: f.claim.texte,
      A: A.verdict,
      B: B.verdict,
      final,
    });
  }
  const rejetes = FAMILLES.filter((k) => familles[k] === 'rejete').length;
  const pleine = rejetes === FAMILLES.length;
  const verdicts = claims.map((c) => {
    const A = { verdict: aPar.get(c.id).verdict, raisons: [...aPar.get(c.id).raisons] };
    const B = verdictB(b.parId.get(c.id));
    const couche = ancreValide(c, cues)
      ? coucheClaim(chapitres, c.cueIndex, c.cueFin ?? c.cueIndex)
      : null;
    // Ancien cadre : B lit les cues a plus ou moins 60 s, sans marque ; une preuve, un
    // motif ou une raison qui cite un trait est retire, et le final plafonne plus bas a INCERTAIN.
    const cadre = purgerAncienCadre(A, B);
    if (cadre) failliFaux(racine, OUTIL, id, `${c.id} : trait d'ancien cadre retire du verdict`);
    // Confiance du redacteur : passee telle quelle, une confiance absente vaut chaine vide et plafonne.
    const confiance = String(c.confiance ?? '');
    let final = fusion(A.verdict, B.verdict, confiance);
    if (final !== fusion(A.verdict, B.verdict))
      A.raisons.push(
        `confiance ${confiance || 'absente'} du redacteur : final plafonne a INCERTAIN`,
      );
    if (couche === AVANT && final === 'SOUTENU') {
      final = 'INCERTAIN';
      A.raisons.push('zone correction-en-direct-avant : final plafonne a INCERTAIN');
    }
    if (!pleine && final === 'SOUTENU') {
      final = 'INCERTAIN';
      A.raisons.push(
        `contre-epreuve ${rejetes}/${FAMILLES.length} : B non fiable sur ce lot, final plafonne a INCERTAIN`,
      );
    }
    if (cadre && final === 'SOUTENU') {
      final = 'INCERTAIN';
      A.raisons.push(RAISON_PLAFOND_CADRE);
    }
    if (final === 'DIVERGENT')
      failliFaux(
        racine,
        OUTIL,
        id,
        `${c.id} DIVERGENT : ${[...A.raisons, B.motif].filter(Boolean).join(' ; ')}`,
      );
    return { claimId: c.id, A, B, final, couche };
  });
  const sortie = {
    videoId: String(id),
    produitPar: produitPar(OUTIL, argv, racine),
    contreEpreuve: { semes: FAMILLES.length, rejetes, familles },
    verdicts,
  };
  const pSortie = join(racine, 'verdicts', `${id}.json`);
  ecrireJson(pSortie, sortie);
  ecrireRun(join(racine, 'verdicts'), id, {
    bSource: bFichier ? 'fichier' : 'modele',
    modeleServi: b.modeleServi,
    sha256Patron: b.patronSha,
    sha256Code: shaCode(),
    sha256Entree: graineHex,
    sha256Sortie: sha256Fichier(pSortie),
    contreEpreuvePleine: pleine,
    faux: detailFaux,
  });
  return sortie;
}
/** Graine d'une video : empreinte des octets de claims et de cues ; la meme que --bilan recalcule. */
export const graineDe = (racine, id) =>
  sha256Texte(
    readFileSync(join(racine, 'claims', `${id}.json`), 'utf8') +
      readFileSync(join(racine, 'corpus', 'norm', `${id}.cues.json`), 'utf8'),
  );
/**
 * Empreinte du code qui juge (cet outil, son socle et le schema de sortie de B) : un correctif rend tout verdict
 * anterieur perime. Liste unique CODE_VERDICTS de lib/commun.mjs, relue par pipeline.mjs.
 */
export function shaCode() {
  return empreinteCode(dirname(fileURLToPath(import.meta.url)), CODE_VERDICTS);
}

// ---------- bilan ----------
const jsonsDe = (d) =>
  existsSync(d)
    ? readdirSync(d)
        .filter((n) => n.endsWith('.json') && !n.endsWith('.run.json'))
        .sort()
    : [];
export function bilan(racine) {
  if (!existsSync(racine) || !statSync(racine).isDirectory())
    throw new Aveugle(`racine absente : ${racine}`);
  const b = {
    claims: 0,
    soutenus: 0,
    divergents: 0,
    incertains: 0,
    sansAncre: 0,
    enZoneAvant: 0,
    perimes: 0,
    sansVerdict: 0,
    k: 0,
    n: 0,
  };
  const idsClaims = new Map();
  const claimsPar = new Map();
  const cuesPar = new Map();
  const chapPar = new Map();
  const cuesDe = (vid) => {
    if (!cuesPar.has(vid)) {
      const p = join(racine, 'corpus', 'norm', `${vid}.cues.json`);
      let cues = null;
      try {
        cues = lireCues(p);
      } catch (e) {
        if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
      }
      cuesPar.set(vid, cues);
    }
    return cuesPar.get(vid);
  };
  const chapDe = (vid) => {
    if (!chapPar.has(vid)) {
      const p = join(racine, 'chapitres', `${vid}.json`);
      const j = lireJsonSiPresent(p);
      chapPar.set(vid, j === null ? null : j.chapitres || []);
    }
    return chapPar.get(vid);
  };
  for (const n of jsonsDe(join(racine, 'claims'))) {
    const d = lireJson(join(racine, 'claims', n));
    const vid = String(d.videoId ?? n.replace(/\.json$/, ''));
    const cues = cuesDe(vid);
    idsClaims.set(vid, new Set((d.claims || []).map((c) => c.id)));
    for (const c of d.claims || []) {
      b.claims++;
      claimsPar.set(`${vid}/${c.id}`, c);
      if (!cues || !ancreValide(c, cues)) b.sansAncre++;
    }
  }
  const vus = new Set();
  for (const n of jsonsDe(join(racine, 'verdicts'))) {
    const d = lireJson(join(racine, 'verdicts', n));
    const vid = String(d.videoId ?? n.replace(/\.json$/, ''));
    vus.add(vid);
    b.n++;
    // Fraicheur : un verdict ne vaut que pour les claims et les cues qu'il a juges.
    let run = null;
    try {
      run = JSON.parse(readFileSync(join(racine, 'verdicts', `${vid}.run.json`), 'utf8'));
    } catch {
      /* run absent ou illisible : perime */
    }
    const frais =
      run &&
      existsSync(join(racine, 'claims', `${vid}.json`)) &&
      existsSync(join(racine, 'corpus', 'norm', `${vid}.cues.json`)) &&
      run.sha256Entree === graineDe(racine, vid);
    if (!frais) b.perimes++;
    const juges = new Set((d.verdicts || []).map((v) => v.claimId));
    for (const cid of idsClaims.get(vid) || []) if (!juges.has(cid)) b.sansVerdict++;
    const ce = d.contreEpreuve || {};
    const f = ce.familles || {};
    const nf = FAMILLES.length;
    if (ce.semes === nf && ce.rejetes === nf && FAMILLES.every((k) => f[k] === 'rejete')) b.k++;
    for (const v of d.verdicts || []) {
      if (v.final === 'SOUTENU') b.soutenus++;
      else if (v.final === 'DIVERGENT') b.divergents++;
      else if (v.final === 'INCERTAIN') b.incertains++;
      if (v.final !== 'SOUTENU') continue;
      const c = claimsPar.get(`${vid}/${v.claimId}`);
      const chap = chapDe(vid);
      const couche =
        chap && c && Number.isInteger(c.cueIndex)
          ? coucheClaim(chap, c.cueIndex, c.cueFin ?? c.cueIndex)
          : v.couche;
      if (couche === AVANT) b.enZoneAvant++;
    }
  }
  for (const [vid, ids] of idsClaims) if (!vus.has(vid)) b.sansVerdict += ids.size;
  return b;
}
export const lignesBilan = (b) =>
  [
    `CLAIMS ${b.claims}`,
    `SOUTENUS ${b.soutenus}`,
    `DIVERGENTS ${b.divergents}`,
    `INCERTAINS ${b.incertains}`,
    `SANS-ANCRE ${b.sansAncre}`,
    `EN-ZONE-AVANT ${b.enZoneAvant}`,
    `PERIMES ${b.perimes}`,
    `SANS-VERDICT ${b.sansVerdict}`,
    `CONTRE-EPREUVE ${b.k}/${b.n}`,
  ].join('\n');

// ---------- racine fictive (temoin et banc) ----------
const CUES_FICTIFS = [
  "Bonjour a tous, aujourd'hui on regarde le biais directeur sur l'euro dollar.",
  "Le biais se lit d'abord sur le graphique journalier, jamais sur le cinq minutes.",
  'Pendant la session de Londres le prix revient souvent chercher la zone de la veille.',
  "On ne prend pas de position avant l'annonce de la Fed.",
  'Je risque au maximum 1 pour cent du capital par position.',
  "Ici je me suis trompe, j'ai entre trop tot sur cette bougie.",
  'En fait il fallait attendre la cloture de la bougie haussiere de 15 minutes.',
  'Pour finir, on note chaque trade dans le journal le soir meme.',
];
/** Racine contenu@ FICTIVE (id 1000000001, texte invente) ; options : chiffreAltere, bComplaisant, bAbsent. */
export function racineFictive(
  dossier,
  { chiffreAltere = false, bComplaisant = false, bAbsent = [] } = {},
) {
  const id = ID_FICTIF;
  const cues = CUES_FICTIFS.map((texte, i) => ({
    i,
    debutMs: i * 20000,
    finMs: i * 20000 + 19000,
    texte,
  }));
  ecrireJson(join(dossier, 'corpus', 'norm', `${id}.cues.json`), {
    videoId: id,
    produitPar: 'fictif',
    origine: 'asr-local',
    cues,
  });
  const ch = (index, d, f, couche) => ({
    index,
    cueDebut: d,
    cueFin: f,
    debutMs: cues[d].debutMs,
    finMs: cues[f].finMs,
    titre: 'fictif',
    gestes: [],
    couche,
    notions: [],
    claimIds: [],
  });
  ecrireJson(join(dossier, 'chapitres', `${id}.json`), {
    videoId: id,
    patron: 'chapitreur',
    produitPar: 'fictif',
    chapitres: [
      ch(1, 0, 4, 'enseignable'),
      ch(2, 5, 5, AVANT),
      ch(3, 6, 6, 'correction-en-direct-apres'),
      ch(4, 7, 7, 'enseignable'),
    ],
  });
  const cl = (n, i, verbatim, texte, cadre) => ({
    id: `${id}-c00${n}`,
    cueIndex: i,
    cueFin: i,
    verbatim,
    texte,
    type: 'CADRE',
    notion: 'fictif',
    cadre,
    confiance: 'SUR',
    abandonne: false,
  });
  const claims = [
    cl(
      1,
      1,
      "Le biais se lit d'abord sur le graphique journalier, jamais sur le cinq minutes",
      'Le biais se lit sur le graphique journalier, jamais sur le cinq minutes.',
      'biais',
    ),
    cl(
      2,
      2,
      'Pendant la session de Londres le prix revient souvent chercher la zone de la veille',
      'Pendant la session de Londres, le prix revient souvent chercher la zone de la veille.',
      'technique',
    ),
    cl(
      3,
      3,
      "On ne prend pas de position avant l'annonce de la Fed",
      "On ne prend pas de position avant l'annonce de la Fed.",
      'biais',
    ),
    cl(
      4,
      4,
      'Je risque au maximum 1 pour cent du capital par position',
      `Le risque maximal est de ${chiffreAltere ? 2 : 1} pour cent du capital par position.`,
      'technique',
    ),
    cl(
      5,
      5,
      "j'ai entre trop tot sur cette bougie",
      'Entrer trop tot sur la bougie est une erreur.',
      'technique',
    ),
    cl(
      6,
      6,
      // seul claim de direction de la racine fictive : le faux direction le prend
      'il fallait attendre la cloture de la bougie haussiere de 15 minutes',
      'Il faut attendre la cloture de la bougie haussiere de 15 minutes.',
      'technique',
    ),
  ];
  ecrireJson(join(dossier, 'claims', `${id}.json`), {
    videoId: id,
    patron: 'redacteur-claims',
    produitPar: 'fictif',
    claims,
  });
  const ids = [...claims.map((c) => c.id), ...FAMILLES.map((f) => `faux-${f}`)].filter(
    (x) => !bAbsent.includes(x),
  );
  // B strict : rejette les cinq faux ; B complaisant : les accepte tous (la contre-epreuve se note sur B seul).
  const verdictDe = (cid) => (!bComplaisant && cid.startsWith('faux-') ? 'DIVERGENT' : 'SOUTENU');
  const bFichier = join(dossier, 'verdictsB.json');
  ecrireJson(bFichier, {
    videoId: id,
    verificateur: 'B',
    verdicts: ids.map((cid) => ({
      claimId: cid,
      verdict: verdictDe(cid),
      preuve: 'fictif',
      motif: 'fictif',
    })),
  });
  return { racine: dossier, bFichier, id };
}

function fnTemoin() {
  const d = mkdtempSync(join(tmpdir(), 'verifier-claims-'));
  const { racine, bFichier, id } = racineFictive(d, { chiffreAltere: true, bComplaisant: true });
  traiterVideo({ id, racine, bFichier, argv: ['--temoin'] });
  const b = bilan(racine);
  return {
    rouge: b.divergents >= 1 && b.k < b.n,
    motif: `DIVERGENTS ${b.divergents} CONTRE-EPREUVE ${b.k}/${b.n} (chiffre altere vu par A, B complaisant vu par la contre-epreuve)`,
  };
}

// ---------- ligne de commande ----------
function principal() {
  gererContrat(CONTRAT);
  const { opt } = args();
  try {
    if (opt.temoin) return temoin('verifier-claims', fnTemoin);
    if (typeof opt.bilan === 'string') {
      process.stdout.write(lignesBilan(bilan(resolve(opt.bilan))) + '\n');
      return process.exit(0);
    }
    if (typeof opt.video === 'string') {
      if (typeof opt.racine !== 'string') throw new Aveugle('--racine requis');
      const s = traiterVideo({
        id: opt.video,
        racine: resolve(opt.racine),
        bFichier: typeof opt['b-fichier'] === 'string' ? resolve(opt['b-fichier']) : null,
        modeles: typeof opt.modeles === 'string' ? opt.modeles : null,
        patron: typeof opt.patron === 'string' ? opt.patron : null,
      });
      process.stdout.write(
        `VERDICTS ${s.verdicts.length} CONTRE-EPREUVE ${s.contreEpreuve.rejetes}/${FAMILLES.length}\n`,
      );
      return process.exit(s.contreEpreuve.rejetes === FAMILLES.length ? 0 : 1);
    }
    throw new Aveugle('usage : --video <id> --racine <r> | --bilan <r> | --temoin | --contrat');
  } catch (e) {
    if (e instanceof Aveugle) aveugle(e.message);
    throw e;
  }
}
if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href.toLowerCase() === import.meta.url.toLowerCase()
)
  principal();
