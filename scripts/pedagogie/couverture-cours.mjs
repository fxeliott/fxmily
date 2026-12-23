// couverture-cours.mjs : mesure qu'une carte de cours est un COMPLEMENT ancre sur sa video, ni une reprise, ni un
// texte detache (REGLES §8 quinquies, clause D5 : interaction, immersion, visuels, sans reprendre la video).
// contrat : REGLES §14, section Generateurs
//
// Sept nombres par carte, dans cet ordre : couverture (paragraphes minutes cites, >= 80 %), recouvrement (12-grammes
// du cours hors citations presents dans le transcript, <= 10 %), texte-visible (mots visibles de la carte sur mots
// du transcript, <= 45 %), citations (la plus longue, en mots, <= 40), part-citations (mots cites sur mots visibles,
// <= 8 %), interactifs (1 si la carte porte un bloc interactif, plancher 1), immersifs (blocs schema ou capture de la
// carte ; plancher 0.5 juge au module). Les seuils sont des constantes de ce fichier : aucun drapeau, aucune
// variable d'environnement ne les relache (REGLES §8 quinquies : un seuil ne se relache que par un commit).
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FORMULES_INTERDITES,
  formeSimple,
  formulesInterdites,
} from '../../apps/web/src/lib/pedagogie/constants.ts';
import { OBJECTIFS } from '../../apps/web/src/lib/pedagogie/objectifs.ts';
import { args, aveugle, gererContrat, mots, ngrams, parseTemps, temoin } from './lib/commun.mjs';

export const CONTRAT = `
couverture-cours.mjs  (contrat : REGLES §14, section Generateurs ; mesure de REGLES §8 quinquies)
--cours <carte.md> --norm <racine> [--id <idVimeo>] : resout <id>.minutes.md et <id>.norm.md (transcript) par le
    videoId du frontmatter, sous <racine>/ puis <racine>/corpus/norm/.
--cours <carte.md> --minutes <video.minutes.md> --transcript <texte> [--id <idVimeo>] : entrees explicites.
    Une ligne, dans cet ordre : couverture=<pct> recouvrement=<pct> texte-visible=<pct> citations=<mots de la plus
    longue> part-citations=<pct> interactifs=<0|1> immersifs=<blocs> verdict=<PASS|FAIL>
    PASS si couverture >= 80, recouvrement <= 10, texte-visible <= 45, citations <= 40, part-citations <= 8
    (les deux seuils de citation) et interactifs = 1 (plancher d'interaction, par carte). Le plancher d'immersion
    (>= 0.5 bloc schema ou capture par carte) se juge au module : une carte seule l'imprime sans le juger.
    Sur FAIL, une ligne MOTIF <cle> <valeur> <seuil> par seuil franchi, sur stderr.
--module <dossier> (--norm <racine> | --sans-video) : cartes *.md du dossier (premier niveau).
    Une ligne : cartes=<n> interactifs=<cartes conformes / cartes> immersifs=<blocs / cartes> [cartes-vertes=<k>]
    verdict=<PASS|FAIL> ; PASS si interactifs = 1 et immersifs >= 0.5. Avec --norm et sans --sans-video, chaque
    carte est aussi mesuree comme --cours (cartes-vertes=k imprime, PASS exige k = n). --sans-video n'exige ni
    couverture ni recouvrement, seulement les deux planchers. Ni --norm ni --sans-video : FAIL-AVEUGLE, code 2.
    --sans-video quand une carte nomme sa video (videoId autre que null) : FAIL-AVEUGLE, code 2 (L1b, Q8).
--module <dossier> --norm <racine> --chapitres <chapitres.json> : une carte par chapitre de la video (amendement du
    Q5). Les paragraphes minutes se partagent entre les chapitres (paragraphe
    de debut d dans le chapitre c si debutMs(c) <= d < debutMs(c+1), le dernier jusqu'a son finMs) ; chaque carte nomme
    son chapitre (frontmatter chapitre: <index>) et se mesure comme --cours sur les SEULS paragraphes de ce chapitre
    (couverture) et les SEULS mots de ce chapitre (texte-visible), le recouvrement restant mesure contre la video
    entiere. Une ligne : cartes=<n> chapitres=<m> partition=<assignes>/<paragraphes> interactifs=<...>
    immersifs=<...> cartes-vertes=<k> verdict=<PASS|FAIL> ; PASS exige en plus : partition pleine (aucun paragraphe
    hors chapitre, aucun chapitre qui chevauche le suivant, aucun index repete), chaque chapitre nomme par une carte
    et une seule, chaque carte au videoId du fichier de chapitres, k = n. Chapitres illisibles, sans chapitre ou sans
    videoId : FAIL-AVEUGLE, code 2 ; --chapitres sans --norm, ou avec --sans-video : FAIL-AVEUGLE, code 2.
    Une carte sans video (videoId: null) n'a pas de chapitre de la video : regle hors video (MANDAT-D5), sans
    couverture ni part du chapitre : recouvrement <= 10 contre la video du fichier de chapitres, citations <= 40,
    part-citations <= 8, interactifs = 1, 450 mots visibles au plus ; son chapitre: est son rang parmi les cartes
    sans video (1, 2, ... sans trou, comme l'app).
    --hors-cours <fichier.json> (avec --module et --chapitres seulement ; forme { "horsCours": [{ videoId, chapitre,
    debutMs, finMs, raison }] }, le fichier exemptions/hors-cours.json du depot de cours) : un chapitre declare sort
    du cours sans que le decoupage change. Il ne demande plus de carte (la ligne imprime alors hors-cours=<k>) ;
    une carte qui le nomme est rouge ; des bornes ecrites qui ne collent plus au fichier de chapitres (ou un chapitre
    disparu) sont rouges et le chapitre redemande sa carte ; la partition reste pleine, ses minutes ne glissent jamais
    dans la carte d'avant. Une entree d'une autre video sert un autre module. Fichier illisible, entree incomplete ou
    chapitre declare deux fois, ou option sans --module et --chapitres : FAIL-AVEUGLE, code 2.
--corpus <dossier norm> --journal <fichier> : recouvrement du journal entier (citations comprises) contre tous les
    *.norm.md du dossier ; une ligne recouvrement=<pct> communs=<k> grammes=<n> fichiers=<m>.
Citation : la seule forme [<id> mm:ss] « ... » (REGLES §2) ; une ancre [<id> mm:ss] sans guillemets couvre son
    paragraphe sans compter comme citation. Les citations de meme ancre (id et seconde) se fusionnent, contigues ou
    non, avant de prendre la plus longue. Blocs : lignes "::: <type>" ; interactifs = exercice-court,
    question-libre, auto-eval, checklist, exercice ; immersifs = schema, capture, graphique (ses lignes « @ », bougies
    et reperes, ne se comptent pas en mots). Les commentaires HTML <!-- ... -->
    sont retires avant ancres, citations et blocs ; leur texte reste compte dans le recouvrement.
Front-matter (MANDAT-D5) : la grammaire de l'app (lireFront de lecons.ts et les champs de LeconSchema) : les sept
    cles module, carte, videoId, premiereDuModule, notions, objectif, chapitre, une fois chacune et aucune autre ;
    notions en liste [a.b, c.d] ; objectif = un id d'OBJECTIFS (objectifs.ts de l'app, importe tel quel) du module de
    la carte. Une carte lue par --cours ou --module que l'app refuserait au chargement : FAIL-AVEUGLE, code 2.
Exemples travailles (ARBITRAGE-L6-BIS-v2 point 1) : un bloc etayage=exemple-travaille et le paragraphe « Réponse : »
    qui suit son ::: fermant sortent du numerateur de texte-visible (ils restent dans la lecture de la carte) ;
    80 mots au plus chacun (MOTIF exemple), 2 par module au plus (MOTIF exemples).
Approfondissements (bloc approfondir) : leurs mots sortent du numerateur de texte-visible et du plafond hors video, et
    ne depassent pas la moitie des mots du tronc (MOTIF approfondir). Corriges (bloc corrige) : lus apres sa reponse, hors de toute mesure. Une ancre posee dans un approfondissement ne
    couvre rien. Le recouvrement et la part-citations se jugent sur la carte entiere ET sur son tronc seul : la plus
    forte des deux valeurs est imprimee et jugee. Une carte sans approfondissement se mesure comme avant.
Filtre (DECISIONS-S13 D3) : formulesInterdites de constants.ts (importe tel quel) sur le texte visible de chaque
    carte de --cours et --module (ni front-matter, ni commentaire, ni ligne de bloc, ni ancre) ; les blocs citation
    en sont exemptes ; toute autre occurrence est couverte par une entree { carte, formule, phrase } de
    --exemptions <fichier.json> (forme { "exemptions": [...] }), une entree par occurrence. Occurrence non couverte :
    MOTIF ... formule <id> « <vu> » l.<n> ; entree qui ne couvre rien : MOTIF ... exemption inutile. Une carte verte
    l'est aux deux, la mesure et le filtre. Fichier d'exemptions illisible : FAIL-AVEUGLE, code 2.
--temoin : carte fabriquee qui recopie son transcript ; ROUGE couverture-cours <motif>, code 1.
--contrat : ce texte, code 0.
Codes : 0 mesure faite (PASS ou FAIL) ; 1 temoin rouge ; 2 FAIL-AVEUGLE <motif> sur stderr (entree absente ou vide,
    aucun paragraphe minute, aucun 12-gramme, videoId introuvable, dossier sans carte). Jamais 0/0 en vert.
`;

export const SEUILS = Object.freeze({
  couvertureMin: 80,
  recouvrementMax: 10,
  texteVisibleMax: 45,
  citationMax: 40,
  partCitationsMax: 8,
  interactifsMin: 1,
  immersifsMin: 0.5,
  // A card without video, 450 visible words at most.
  motsHorsVideoMax: 450,
  // ARBITRAGE-L6-BIS-v2, point 1: a worked example has its own budget, out of the share of the chapter.
  exempleMotsMax: 80,
  exemplesParModuleMax: 2,
  // What goes further has its own budget too, out of the share of the chapter: at most half of the words of the trunk.
  approfondirMax: 50,
});
export const INTERACTIFS = [
  'exercice-court',
  'question-libre',
  'auto-eval',
  'checklist',
  'exercice',
];
export const IMMERSIFS = ['schema', 'capture', 'graphique'];
// `simulateur` (DECISIONS-S13 D1.9, a block type of lecon/schema.ts) is counted by `blocs` like any block and stays
// out of both lists: it is neither the interaction floor of a card (its production is) nor a schema, until the
// constitution lot writes its exception. Adding it here would move the floors of cards 5 and 7.
const TEMPS = '\\d{1,2}:\\d{2}(?::\\d{2})?';
const RE_ANCRE = new RegExp(`\\[(\\d{6,12})\\s+(${TEMPS})\\]`, 'g');
const RE_CITATION = new RegExp(`\\[(\\d{6,12})\\s+(${TEMPS})\\]\\s*«([^»]*)»`, 'g');
const N = 12;

/** Mesure impossible : levee par les fonctions pures, convertie en FAIL-AVEUGLE par la ligne de commande. */
export class Aveugle extends Error {}

export function frontmatter(texte) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(texte);
  if (!m) return { champs: {}, corps: texte, lignes: null };
  const champs = {};
  for (const l of m[1].split(/\r?\n/)) {
    const k = /^([A-Za-z][\w-]*):\s*(.*?)\s*$/.exec(l);
    if (k) champs[k[1]] = k[2].replace(/^["']|["']$/g, '');
  }
  return { champs, corps: texte.slice(m[0].length), lignes: m[1] };
}

// ---- The front-matter as the app reads it. Two readers of one grammar: `lireFront` of
// apps/web/src/lib/pedagogie/lecons.ts with the front-matter fields of LeconSchema (lecon/schema.ts), and this one.
// The app modules import `server-only` and zod, so this list is written twice ; lecteurs-front-matter.test.ts runs
// both readers on one table and fails on any disagreement. OBJECTIFS is imported, never copied: one list.
export const CLES_FRONT = Object.freeze([
  'module',
  'carte',
  'videoId',
  'premiereDuModule',
  'notions',
  'objectif',
  'chapitre',
]);
const RE_LIGNE_FRONT = /^([A-Za-z]+):[ \t]*(.*?)[ \t]*$/;
const NOTION_ID = /^[a-z0-9-]+\.[a-z0-9-]+$/;
/** `CARTE_NOM_MAX` of lecon/schema.ts (the width of `unit_key`), held equal by the agreement test. */
export const CARTE_NOM_MAX = 29;

/**
 * The reason the app would refuse this front-matter at load, in its own words (`RaisonRefus` of lecons.ts:
 * front-matter-missing, -malformed, -unknown-key, -duplicate-key, -incomplete ; `schema` for a value that
 * LeconSchema refuses), or null when the app reads it.
 */
export function refusFront(texte) {
  const { lignes } = frontmatter(String(texte));
  if (lignes == null) return 'front-matter-missing';
  const brut = new Map();
  for (const ligne of lignes.split(/\r?\n/)) {
    if (ligne.trim() === '') continue;
    const l = RE_LIGNE_FRONT.exec(ligne);
    if (!l) return 'front-matter-malformed';
    if (!CLES_FRONT.includes(l[1])) return 'front-matter-unknown-key';
    if (brut.has(l[1])) return 'front-matter-duplicate-key';
    brut.set(l[1], l[2]);
  }
  for (const cle of CLES_FRONT) if (!brut.has(cle)) return 'front-matter-incomplete';
  const liste = /^\[(.*)\]$/.exec(brut.get('notions'));
  const premiere = brut.get('premiereDuModule');
  if (
    !liste ||
    (premiere !== 'true' && premiere !== 'false') ||
    !/^[1-9][0-9]{0,2}$/.test(brut.get('chapitre'))
  )
    return 'front-matter-malformed';
  const notions = liste[1]
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const carte = brut.get('carte');
  const videoId = brut.get('videoId');
  const module = brut.get('module');
  const objectif = brut.get('objectif');
  if (
    !/^[a-z0-9-]+$/.test(carte) ||
    carte.length > CARTE_NOM_MAX ||
    (videoId !== 'null' && !/^[0-9]{6,12}$/.test(videoId)) ||
    notions.length === 0 ||
    !notions.every((n) => NOTION_ID.test(n)) ||
    !OBJECTIFS.some((o) => o.id === objectif && o.module === module)
  )
    return 'schema';
  return null;
}

/** `refusFront` for the command line: a card the app would refuse is not measured (FAIL-AVEUGLE, code 2). */
export function lireFront(texte, quoi = 'carte') {
  const r = refusFront(texte);
  if (r) throw new Aveugle(`${quoi} : front-matter refuse par l'app (${r})`);
}

/** Retire les commentaires HTML : le lecteur ne les voit pas, ils ne portent ni ancre, ni citation, ni bloc (M5-11). */
export const sansCommentaires = (texte) => String(texte).replace(/<!--[\s\S]*?-->/g, ' ');

/** Blocs "::: <type>" d'une carte, comptes par type (hors commentaires HTML). */
export function blocs(texte) {
  const out = {};
  for (const m of sansCommentaires(texte).matchAll(/^[ \t]*:::[ \t]*([a-z][a-z-]*)/gm))
    out[m[1]] = (out[m[1]] || 0) + 1;
  return out;
}
const somme = (b, types) => types.reduce((s, t) => s + (b[t] || 0), 0);

const motsDuCorps = (corps) =>
  mots(
    sansCommentaires(corps)
      // Les donnees d'une scene se dessinent, elles ne se lisent pas : le bloc entier sort.
      .replace(/^[ \t]*:::[ \t]*scene\b[\s\S]*?^[ \t]*:::[ \t]*$/gm, ' ')
      .replace(/^[ \t]*(?::::|@[a-z]).*$/gm, ' ')
      .replace(RE_ANCRE, ' '),
  );

/** Mots visibles : sans frontmatter, commentaires HTML, lignes de bloc ni ancres (le lecteur ne les lit pas en mots). */
export function motsVisibles(texte) {
  return motsDuCorps(frontmatter(texte).corps);
}

/**
 * Worked examples of a card (ARBITRAGE-L6-BIS-v2, points 1 and 2): a block `etayage=exemple-travaille`, its body up to
 * its closing `:::`, and the paragraph right after it (blank lines skipped) when it starts with « Réponse : ». The
 * same recognition as budget-exemples.mjs of L6-bis, read on the body without comments, any line ending. `lignes`
 * are the first and last line of the example in that body ; `mots` counts the block and its answer.
 */
export function exemplesTravailles(texte) {
  const L = sansCommentaires(frontmatter(texte).corps).split(/\r?\n/);
  const out = [];
  for (let i = 0; i < L.length; i++) {
    const o = /^[ \t]*:::[ \t]*([a-z][a-z-]*)(.*)$/.exec(L[i]);
    if (!o || !/\betayage=exemple-travaille\b/.test(o[2])) continue;
    let j = i + 1;
    while (j < L.length && !/^[ \t]*:::[ \t]*$/.test(L[j])) j++;
    const corps = L.slice(i + 1, j).join('\n');
    let k = j + 1;
    while (k < L.length && L[k].trim() === '') k++;
    let fin = k;
    while (fin < L.length && L[fin].trim() !== '' && !/^[ \t]*:::/.test(L[fin])) fin++;
    const apres = L.slice(k, fin).join('\n');
    const reponse = /^Réponse :/.test(apres) ? apres : '';
    out.push({
      mots: mots(corps).length + mots(reponse).length,
      lignes: [i, reponse ? fin - 1 : j],
    });
  }
  return out;
}

/** The blocks `approfondir` of a card: the words of each, and its first and last line in the body without comments. */
export function approfondissements(texte) {
  const L = sansCommentaires(frontmatter(texte).corps).split(/\r?\n/);
  const out = [];
  for (let i = 0; i < L.length; i++) {
    if (!/^[ \t]*:::[ \t]*approfondir[ \t]*$/.test(L[i])) continue;
    let j = i + 1;
    while (j < L.length && !/^[ \t]*:::[ \t]*$/.test(L[j])) j++;
    out.push({ mots: motsDuCorps(L.slice(i + 1, j).join('\n')).length, lignes: [i, j] });
  }
  return out;
}

/**
 * A card without its corrected answers (bloc corrige): he reads them after his own answer, so they teach nothing the
 * card should have taught, and they weigh on no share of it. The filter of the forbidden words still reads them.
 */
export const sansCorriges = (texte) =>
  texte.replace(/^[ \t]*:::[ \t]*corrige\b.*\r?\n[\s\S]*?^[ \t]*:::[ \t]*(?:\r?\n|$)/gmu, '');

/** The share of what goes further, against the words of the trunk of the card (worked examples included). */
const motifsApprofondir = (plis, visibles, seuils) => {
  const plies = plis.reduce((s, p) => s + p.mots, 0);
  const part = plies === 0 ? 0 : (100 * plies) / Math.max(1, visibles - plies);
  return part > seuils.approfondirMax
    ? [`approfondir ${part.toFixed(1)} <=${seuils.approfondirMax}`]
    : [];
};

/** The body of a card without its comments, once these parts of it (`lignes`) are taken out. */
function corpsSans(texte, parties) {
  const L = sansCommentaires(frontmatter(texte).corps).split(/\r?\n/);
  for (const e of parties) for (let x = e.lignes[0]; x <= e.lignes[1]; x++) L[x] = '';
  return L.join('\n');
}

/** Visible words of a card once its worked examples and its folds are taken out (the numerator of texte-visible). */
const motsHorsExemples = (texte, parties) => motsDuCorps(corpsSans(texte, parties)).length;

const citationsDe = (corps) =>
  [...sansCommentaires(corps).matchAll(RE_CITATION)].map((m) => ({
    id: m[1],
    temps: m[2],
    mots: mots(m[3]).length,
  }));

export function citations(texte) {
  return citationsDe(frontmatter(texte).corps);
}

const partCitee = (cits, visibles) => (100 * cits.reduce((s, c) => s + c.mots, 0)) / visibles;

/**
 * Two shares that folded words would dilute, each judged on the whole card and on its trunk alone: the higher stands. A
 * card without a fold has one value.
 */
function partsLesPlusFortes(cours, plis, grammesRef, visibles) {
  const tout = {
    recouvrement: recouvrement(horsCitations(cours), grammesRef, 'cours hors citations').pct,
    citees: partCitee(citations(cours), visibles),
  };
  if (plis.length === 0) return tout;
  const tronc = corpsSans(cours, plis);
  const motsTronc = motsDuCorps(tronc).length;
  if (motsTronc === 0) throw new Aveugle('tronc sans texte visible');
  const repris = recouvrement(horsCitations(tronc), grammesRef, 'tronc hors citations').pct;
  return {
    recouvrement: Math.max(tout.recouvrement, repris),
    citees: Math.max(tout.citees, partCitee(citationsDe(tronc), motsTronc)),
  };
}

/**
 * Citations de meme ancre (id et seconde, quelle que soit l'ecriture du temps) fusionnees, contigues ou non :
 * une citation coupee en morceaux sous la meme ancre compte pour la somme de ses mots. Toute definition de la
 * contiguite (blanc seul, un mot, aucune autre ancre entre) se contourne par un mot ou une ancre intercalee.
 */
export function fusionnerCitations(cits) {
  const g = new Map();
  for (const c of cits) {
    const cle = `${c.id}|${parseTemps(c.temps)}`;
    const x = g.get(cle) || { id: c.id, temps: c.temps, mots: 0, morceaux: 0 };
    x.mots += c.mots;
    x.morceaux++;
    g.set(cle, x);
  }
  return [...g.values()];
}

/** Recouvrement en 12-grammes : part des grammes de `texte` presents dans `grammesRef`. */
export function recouvrement(texte, grammesRef, quoi = 'texte') {
  const g = ngrams(mots(texte), N);
  if (g.size === 0) throw new Aveugle(`${quoi} trop court : aucun ${N}-gramme`);
  let communs = 0;
  for (const x of g) if (grammesRef.has(x)) communs++;
  return { pct: (100 * communs) / g.size, communs, grammes: g.size };
}

// Seules les citations visibles sortent du recouvrement : une citation cachee dans un commentaire, qui ne compte pas
// comme citation, reste mesuree comme reprise (sinon elle ne serait comptee nulle part).
const horsCitations = (cours) =>
  cours
    .split(/(<!--[\s\S]*?-->)/)
    .map((p, i) => (i % 2 ? p : p.replace(RE_CITATION, ' ')))
    .join('');

export function debutsMinutes(minutes) {
  return [...sansCommentaires(minutes).matchAll(new RegExp(`^\\[(${TEMPS})\\]`, 'gm'))]
    .map((m) => parseTemps(m[1]))
    .filter((s) => s != null);
}

/**
 * Mesure d'une carte. Rend les sept nombres, le verdict et les motifs ; leve Aveugle si la mesure est impossible.
 * `domaine` (indices de paragraphes de la video entiere) restreint la couverture a ces paragraphes, et `motsBase` fixe
 * le denominateur du texte visible : c'est la mesure d'une carte sur SON chapitre. Sans
 * eux, la mesure est celle de la video entiere, inchangee.
 */
export function mesurerCours(
  { cours: carte, minutes, transcript, id = '', domaine = null, motsBase = null },
  seuils = SEUILS,
) {
  const cours = carte ? sansCorriges(carte) : carte;
  if (!cours || !cours.trim()) throw new Aveugle('carte vide');
  if (!minutes || !minutes.trim()) throw new Aveugle('minutes vides');
  if (!transcript || !transcript.trim()) throw new Aveugle('transcript vide');
  const idVideo = id || frontmatter(cours).champs.videoId || '';
  const debuts = debutsMinutes(minutes);
  if (debuts.length === 0) throw new Aveugle('aucun paragraphe minute');
  const plis = approfondissements(cours);
  const couverts = new Set();
  // A minute cited only in what goes further is not taught by the card: every member reads the trunk, not the fold.
  for (const m of corpsSans(cours, plis).matchAll(RE_ANCRE)) {
    if (idVideo && m[1] !== idVideo) continue;
    const ms = parseTemps(m[2]);
    let idx = -1;
    for (let i = 0; i < debuts.length; i++) if (debuts[i] <= ms) idx = i;
    if (idx >= 0) couverts.add(idx);
  }
  if (domaine && domaine.size === 0) throw new Aveugle('chapitre sans paragraphe minute');
  const vises = domaine ? [...couverts].filter((i) => domaine.has(i)).length : couverts.size;
  const couverture = (100 * vises) / (domaine ? domaine.size : debuts.length);
  const motsTr = mots(transcript);
  if (motsTr.length === 0) throw new Aveugle('transcript sans mot');
  if (motsBase != null && !(motsBase > 0)) throw new Aveugle('chapitre sans mot');
  const visibles = motsVisibles(cours).length;
  if (visibles === 0) throw new Aveugle('carte sans texte visible');
  const parts = partsLesPlusFortes(cours, plis, ngrams(motsTr, N), visibles);
  const citationMax = fusionnerCitations(citations(cours)).reduce((m, c) => Math.max(m, c.mots), 0);
  const b = blocs(cours);
  const interactifs = somme(b, INTERACTIFS) > 0 ? 1 : 0;
  const immersifs = somme(b, IMMERSIFS);
  // ARBITRAGE-L6-BIS-v2, point 1: the worked examples leave the numerator of the share of the chapter, and only it.
  const exemples = exemplesTravailles(cours);
  const texteVisible =
    (100 * motsHorsExemples(cours, [...exemples, ...plis])) / (motsBase ?? motsTr.length);
  const motifs = [];
  if (couverture < seuils.couvertureMin)
    motifs.push(`couverture ${couverture.toFixed(1)} >=${seuils.couvertureMin}`);
  if (parts.recouvrement > seuils.recouvrementMax)
    motifs.push(`recouvrement ${parts.recouvrement.toFixed(1)} <=${seuils.recouvrementMax}`);
  if (texteVisible > seuils.texteVisibleMax)
    motifs.push(`texte-visible ${texteVisible.toFixed(1)} <=${seuils.texteVisibleMax}`);
  if (citationMax > seuils.citationMax)
    motifs.push(`citations ${citationMax} <=${seuils.citationMax}`);
  if (parts.citees > seuils.partCitationsMax)
    motifs.push(`part-citations ${parts.citees.toFixed(1)} <=${seuils.partCitationsMax}`);
  if (interactifs < seuils.interactifsMin)
    motifs.push(`interactifs ${interactifs} >=${seuils.interactifsMin}`);
  motifs.push(...motifsExemples(exemples, seuils), ...motifsApprofondir(plis, visibles, seuils));
  return {
    couverture,
    recouvrement: parts.recouvrement,
    texteVisible,
    citationMax,
    partCitations: parts.citees,
    interactifs,
    immersifs,
    verdict: motifs.length ? 'FAIL' : 'PASS',
    motifs,
    couverts: vises,
    paragraphes: domaine ? domaine.size : debuts.length,
    exemples: exemples.length,
  };
}

const motifsExemples = (exemples, seuils) =>
  exemples
    .map((e, i) => [e, i + 1])
    .filter(([e]) => e.mots > seuils.exempleMotsMax)
    .map(([e, n]) => `exemple ${n} ${e.mots} <=${seuils.exempleMotsMax}`);

/**
 * Mesure d'une carte sans video (videoId: null) dans un module a video : ni couverture ni
 * part du chapitre, qu'elle n'a pas ; le recouvrement contre la video du module, les deux seuils de citation, le
 * plancher d'interaction, 450 mots visibles au plus, le budget de chaque exemple travaille.
 */
export function mesurerHorsVideo({ cours: carte, transcript }, seuils = SEUILS) {
  const cours = carte ? sansCorriges(carte) : carte;
  if (!cours || !cours.trim()) throw new Aveugle('carte vide');
  if (!transcript || !transcript.trim()) throw new Aveugle('transcript vide');
  const motsTr = mots(transcript);
  if (motsTr.length === 0) throw new Aveugle('transcript sans mot');
  const visibles = motsVisibles(cours).length;
  if (visibles === 0) throw new Aveugle('carte sans texte visible');
  const plis = approfondissements(cours);
  const parts = partsLesPlusFortes(cours, plis, ngrams(motsTr, N), visibles);
  const citationMax = fusionnerCitations(citations(cours)).reduce((m, c) => Math.max(m, c.mots), 0);
  const b = blocs(cours);
  const interactifs = somme(b, INTERACTIFS) > 0 ? 1 : 0;
  const exemples = exemplesTravailles(cours);
  const tronc = visibles - plis.reduce((s, p) => s + p.mots, 0);
  const motifs = [];
  if (parts.recouvrement > seuils.recouvrementMax)
    motifs.push(`recouvrement ${parts.recouvrement.toFixed(1)} <=${seuils.recouvrementMax}`);
  if (tronc > seuils.motsHorsVideoMax)
    motifs.push(`mots-visibles ${tronc} <=${seuils.motsHorsVideoMax}`);
  if (citationMax > seuils.citationMax)
    motifs.push(`citations ${citationMax} <=${seuils.citationMax}`);
  if (parts.citees > seuils.partCitationsMax)
    motifs.push(`part-citations ${parts.citees.toFixed(1)} <=${seuils.partCitationsMax}`);
  if (interactifs < seuils.interactifsMin)
    motifs.push(`interactifs ${interactifs} >=${seuils.interactifsMin}`);
  motifs.push(...motifsExemples(exemples, seuils), ...motifsApprofondir(plis, visibles, seuils));
  return {
    recouvrement: parts.recouvrement,
    motsVisibles: visibles,
    citationMax,
    partCitations: parts.citees,
    interactifs,
    immersifs: somme(b, IMMERSIFS),
    verdict: motifs.length ? 'FAIL' : 'PASS',
    motifs,
    exemples: exemples.length,
  };
}

// ---- Le filtre des formules interdites sur le texte des cartes (DECISIONS-S13 D3, CARTE-D5 §6). Les formules et leur
// forme simple viennent de constants.ts, importe tel quel : jamais une liste recopiee.

/** Name of a card for the exemptions: its file name without `.md` (the `carte` of its front-matter). */
export const nomCarte = (fichier) => basename(String(fichier)).replace(/\.md$/, '');

/** Reads an exemptions file `{ "exemptions": [{ carte, formule, phrase, ... }] }` ; Aveugle when unreadable. */
export function lireExemptions(json) {
  let o;
  try {
    o = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (e) {
    throw new Aveugle(`exemptions illisibles : ${e.message}`);
  }
  const liste = Array.isArray(o?.exemptions) ? o.exemptions : null;
  if (!liste) throw new Aveugle('exemptions sans liste « exemptions »');
  const ids = new Set(FORMULES_INTERDITES.map((f) => f.id));
  for (const e of liste)
    if (
      typeof e?.carte !== 'string' ||
      !e.carte ||
      typeof e?.phrase !== 'string' ||
      !e.phrase.trim() ||
      !ids.has(e?.formule)
    )
      throw new Aveugle(
        `exemption illisible (carte, formule connue, phrase) : ${JSON.stringify(e)}`,
      );
  return liste;
}

const masque = (s) => s.replace(/[^\r\n]/g, ' ');

/**
 * Lined text without spaces runs: emphasis marks (* _ `) dropped, every run of white space (line breaks included,
 * a soft break reads as a space) one space. `pos[i]` is the index in `s` of the character `t[i]`.
 */
function aplatir(s) {
  let t = '';
  const pos = [];
  let blanc = true;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '*' || c === '_' || c === '`') continue;
    if (/\s/.test(c)) {
      if (!blanc) {
        t += ' ';
        pos.push(i);
      }
      blanc = true;
      continue;
    }
    blanc = false;
    t += c;
    pos.push(i);
  }
  return { t, pos };
}

/** What a member reads of a card, lines kept: front-matter, comments, block lines, anchors and citation blocks blanked. */
function texteAFiltrer(texte) {
  const t = formeSimple(String(texte));
  const avant = t.length - frontmatter(t).corps.length;
  const lignes = (masque(t.slice(0, avant)) + t.slice(avant))
    .replace(/<!--[\s\S]*?-->/g, masque)
    .split('\n');
  let type = null;
  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    const o = /^[ \t]*:::[ \t]*([a-z][a-z-]*)/.exec(l);
    if (o) type = o[1];
    else if (/^[ \t]*:::[ \t]*\r?$/.test(l)) type = null;
    else if (type !== 'citation') {
      lignes[i] = l.replace(RE_ANCRE, masque);
      continue;
    }
    lignes[i] = masque(l);
  }
  return lignes.join('\n');
}

/**
 * The filter of one card (DECISIONS-S13 D3): every occurrence of a forbidden formula in its visible text, out of the
 * citation blocks, must be covered by one entry of `exemptions` (the entries of THIS card: { formule, phrase }) whose
 * phrase, found in the text, spans the occurrence ; one entry covers one occurrence. An occurrence left over and an
 * entry that covers nothing are both red. Motifs: `formule <id> « <vu> » l.<n>` (line of the file),
 * `exemption inutile <id> « <phrase> »`.
 */
export function filtrerCarte(texte, exemptions = []) {
  const vu = texteAFiltrer(texte);
  const { t, pos } = aplatir(vu);
  const ligneDe = (i) => vu.slice(0, pos[i]).split('\n').length;
  const occurrences = [];
  for (const f of FORMULES_INTERDITES) {
    const re = new RegExp(f.motif.source, `${f.motif.flags.replace('g', '')}g`);
    for (const m of t.matchAll(re))
      occurrences.push({
        formule: f.id,
        vu: m[0],
        debut: m.index,
        fin: m.index + m[0].length,
        ligne: ligneDe(m.index),
      });
  }
  // The one scan of member-facing text is formulesInterdites: this filter finds what it finds, or it is not measuring.
  const ids = new Set(formulesInterdites(t));
  const trouvees = new Set(occurrences.map((o) => o.formule));
  if (ids.size !== trouvees.size || [...ids].some((x) => !trouvees.has(x)))
    throw new Aveugle('filtre en desaccord avec formulesInterdites');
  occurrences.sort((a, b) => a.debut - b.debut || a.formule.localeCompare(b.formule));
  const entrees = exemptions.map((e) => {
    const p = aplatir(formeSimple(e.phrase)).t.trim();
    const places = [];
    for (let i = t.indexOf(p); p && i >= 0; i = t.indexOf(p, i + 1)) places.push(i);
    return { e, p, places, utilisee: false };
  });
  const nonCouvertes = [];
  for (const o of occurrences) {
    const x = entrees.find(
      (en) =>
        !en.utilisee &&
        en.e.formule === o.formule &&
        en.places.some((i) => i <= o.debut && o.fin <= i + en.p.length),
    );
    if (x) x.utilisee = true;
    else nonCouvertes.push(o);
  }
  const inutiles = entrees.filter((en) => !en.utilisee).map((en) => en.e);
  return {
    occurrences: occurrences.length,
    couvertes: occurrences.length - nonCouvertes.length,
    nonCouvertes,
    inutiles,
    motifs: [
      ...nonCouvertes.map((o) => `formule ${o.formule} « ${o.vu} » l.${o.ligne}`),
      ...inutiles.map((e) => `exemption inutile ${e.formule} « ${e.phrase} »`),
    ],
  };
}

/** Entries grouped by card name ; `orphelines` names a card absent from the module: an entry that serves nothing. */
export function exemptionsParCarte(noms, exemptions = []) {
  const par = new Map(noms.map((n) => [n, []]));
  const orphelines = [];
  for (const e of exemptions) {
    const l = par.get(e.carte);
    if (l) l.push(e);
    else orphelines.push(e);
  }
  return {
    par,
    motifs: orphelines.map(
      (e) => `exemption inutile ${e.carte} ${e.formule} « ${e.phrase} » (carte absente du module)`,
    ),
  };
}

/** Paragraphes minutes d'un `.minutes.md` : debut en ms et texte (commentaires HTML retires), dans l'ordre du fichier. */
export function paragraphesMinutes(minutes) {
  const out = [];
  const re = new RegExp(`^\\[(${TEMPS})\\][ \\t]*`, 'gm');
  const t = sansCommentaires(minutes);
  const marques = [...t.matchAll(re)];
  marques.forEach((m, i) => {
    const debutMs = parseTemps(m[1]);
    const fin = i + 1 < marques.length ? marques[i + 1].index : t.length;
    if (debutMs != null) out.push({ debutMs, texte: t.slice(m.index + m[0].length, fin) });
  });
  return out;
}

/**
 * Partage des paragraphes entre les chapitres (une carte par chapitre). Un paragraphe de debut d va au chapitre c si
 * debutMs(c) <= d < debutMs(c+1), le dernier chapitre jusqu'a son finMs exclu : les ecarts de moins d'une seconde
 * entre la fin d'un chapitre et le debut du suivant (bornes de cues) ne creent pas de trou. Trous : paragraphes avant
 * le premier chapitre ou apres la fin du dernier. Doublons : index repete, ou chapitre qui chevauche le suivant.
 */
export function partitionChapitres(debuts, chapitres) {
  const ch = [...chapitres].sort((a, b) => a.debutMs - b.debutMs);
  const doublons = [];
  const vus = new Set();
  for (const c of ch) {
    if (vus.has(c.index)) doublons.push(`index ${c.index} repete`);
    vus.add(c.index);
  }
  for (let i = 0; i + 1 < ch.length; i++)
    if (ch[i].finMs > ch[i + 1].debutMs)
      doublons.push(`chapitre ${ch[i].index} chevauche ${ch[i + 1].index}`);
  const parChapitre = new Map(ch.map((c) => [c.index, new Set()]));
  const trous = [];
  debuts.forEach((d, p) => {
    let k = -1;
    for (let i = 0; i < ch.length; i++) if (ch[i].debutMs <= d) k = i;
    const dernier = ch.length - 1;
    if (k < 0 || (k === dernier && d >= ch[dernier].finMs)) trous.push(p);
    else parChapitre.get(ch[k].index).add(p);
  });
  const assignes = [...parChapitre.values()].reduce((s, e) => s + e.size, 0);
  return { parChapitre, trous, doublons, assignes, paragraphes: debuts.length };
}

/** Lit un fichier de chapitres (`chapitres/<id>.json`) : videoId et chapitres {index, debutMs, finMs}. */
export function lireChapitres(json) {
  const o = typeof json === 'string' ? JSON.parse(json) : json;
  const liste = Array.isArray(o?.chapitres) ? o.chapitres : null;
  if (!liste || liste.length === 0) throw new Aveugle('fichier de chapitres sans chapitre');
  if (!/^\d{6,12}$/.test(String(o.videoId ?? '')))
    throw new Aveugle('fichier de chapitres sans videoId');
  for (const c of liste)
    if (
      !Number.isInteger(c?.index) ||
      !Number.isInteger(c?.debutMs) ||
      !Number.isInteger(c?.finMs) ||
      c.finMs <= c.debutMs
    )
      throw new Aveugle('chapitre illisible (index, debutMs, finMs entiers, fin apres debut)');
  return { videoId: String(o.videoId), chapitres: liste };
}

/**
 * Reads `exemptions/hors-cours.json` of the course repository: `{ "horsCours": [{ videoId, chapitre, debutMs, finMs,
 * raison }] }`, a chapter of a video that leaves the course without its cut changing. Aveugle when
 * unreadable, incomplete, or when a chapter is declared twice.
 */
export function lireHorsCours(json) {
  let o;
  try {
    o = typeof json === 'string' ? JSON.parse(json) : json;
  } catch (e) {
    throw new Aveugle(`hors-cours illisible : ${e.message}`);
  }
  const liste = Array.isArray(o?.horsCours) ? o.horsCours : null;
  if (!liste) throw new Aveugle('hors-cours sans liste « horsCours »');
  const vus = new Set();
  for (const h of liste) {
    if (
      !/^\d{6,12}$/.test(String(h?.videoId ?? '')) ||
      !Number.isInteger(h?.chapitre) ||
      !Number.isInteger(h?.debutMs) ||
      !Number.isInteger(h?.finMs) ||
      h.finMs <= h.debutMs ||
      typeof h?.raison !== 'string' ||
      !h.raison.trim()
    )
      throw new Aveugle(
        `hors-cours illisible (videoId, chapitre, debutMs, finMs entiers, fin apres debut, raison) : ${JSON.stringify(h)}`,
      );
    const cle = `${h.videoId}/${h.chapitre}`;
    if (vus.has(cle)) throw new Aveugle(`hors-cours repete : ${cle}`);
    vus.add(cle);
  }
  return liste.map((h) => ({ ...h, videoId: String(h.videoId) }));
}

/**
 * The chapters of `videoId` the file declares out of the course. An entry whose written bounds no longer match the
 * chapters file (or whose chapter is gone) is a motif and exempts nothing: a cut replayed later never passes in
 * silence. The file serves the whole course, so an entry of another video is the business of another module.
 */
export function chapitresHorsCours(horsCours, videoId, chapitres) {
  const indices = new Set();
  const motifs = [];
  for (const h of horsCours) {
    if (h.videoId !== videoId) continue;
    const c = chapitres.find((x) => x.index === h.chapitre);
    if (!c) motifs.push(`hors cours chapitre ${h.chapitre} absent du fichier de chapitres`);
    else if (c.debutMs !== h.debutMs || c.finMs !== h.finMs)
      motifs.push(
        `hors cours chapitre ${h.chapitre} bornes ${h.debutMs}-${h.finMs} au lieu de ${c.debutMs}-${c.finMs}`,
      );
    else indices.add(h.chapitre);
  }
  return { indices, motifs };
}

/**
 * Une carte par chapitre : chaque carte (`{ nom, texte }`) mesuree sur SON chapitre, la
 * partition et l'appariement chapitre-carte juges, puis les deux planchers du module. Une carte sans video (videoId:
 * null) se mesure par la regle hors video, son chapitre est son rang parmi elles. Chaque carte passe au
 * filtre avec ses entrees d'`exemptions` ; une carte n'est verte qu'aux deux.
 */
export function mesurerModuleChapitres(
  { cartes, minutes, transcript, chapitres, exemptions = [], horsCours = [] },
  seuils = SEUILS,
) {
  const { videoId, chapitres: liste } = lireChapitres(chapitres);
  const r = mesurerModule(
    cartes.map((c) => c.texte),
    seuils,
  );
  const paragraphes = paragraphesMinutes(minutes);
  if (paragraphes.length === 0) throw new Aveugle('aucun paragraphe minute');
  // B9: a chapter declared out of the course asks for no card, and no card may name it ; it stays in the partition
  // below, so its minutes never slide into the card before it.
  const hors = chapitresHorsCours(horsCours, videoId, liste);
  r.motifs.push(...hors.motifs);
  const part = partitionChapitres(
    paragraphes.map((p) => p.debutMs),
    liste,
  );
  for (const d of part.doublons) r.motifs.push(`partition ${d}`);
  if (part.trous.length)
    r.motifs.push(`partition ${part.trous.length} paragraphe(s) hors chapitre`);
  const ex = exemptionsParCarte(
    cartes.map((c) => nomCarte(c.nom)),
    exemptions,
  );
  r.motifs.push(...ex.motifs);
  const nommes = new Map();
  const rangsSansVideo = [];
  let vertes = 0;
  for (const c of cartes) {
    const filtre = filtrerCarte(c.texte, ex.par.get(nomCarte(c.nom)));
    for (const m of filtre.motifs) r.motifs.push(`carte ${c.nom} ${m}`);
    const f = frontmatter(c.texte).champs;
    let m;
    if (f.videoId === 'null') {
      rangsSansVideo.push(Number(f.chapitre));
      m = mesurerHorsVideo({ cours: c.texte, transcript }, seuils);
    } else {
      if (String(f.videoId ?? '') !== videoId) {
        r.motifs.push(`carte ${c.nom} videoId ${f.videoId ?? 'absent'} au lieu de ${videoId}`);
        continue;
      }
      const index = /^\d+$/.test(String(f.chapitre ?? '')) ? Number(f.chapitre) : null;
      const domaine = index == null ? undefined : part.parChapitre.get(index);
      if (!domaine) {
        r.motifs.push(`carte ${c.nom} chapitre ${f.chapitre ?? 'absent'} inconnu`);
        continue;
      }
      if (hors.indices.has(index)) {
        r.motifs.push(`carte ${c.nom} nomme le chapitre ${index} hors cours`);
        continue;
      }
      nommes.set(index, [...(nommes.get(index) ?? []), c.nom]);
      const motsBase = mots([...domaine].map((p) => paragraphes[p].texte).join('\n')).length;
      m = mesurerCours(
        { cours: c.texte, minutes, transcript, id: videoId, domaine, motsBase },
        seuils,
      );
    }
    if (m.verdict !== 'PASS') r.motifs.push(`carte ${c.nom} ${m.motifs.join(' ; ')}`);
    else if (filtre.motifs.length === 0) vertes++;
  }
  const rangs = [...rangsSansVideo].sort((a, b) => a - b);
  if (rangs.some((x, i) => x !== i + 1))
    r.motifs.push(`cartes sans video rangs ${rangs.join(',')} au lieu de 1 a ${rangs.length}`);
  for (const c of liste) {
    const n = nommes.get(c.index) ?? [];
    if (n.length === 0 && !hors.indices.has(c.index))
      r.motifs.push(`chapitre ${c.index} sans carte`);
    if (n.length > 1) r.motifs.push(`chapitre ${c.index} nomme par ${n.length} cartes`);
  }
  return {
    ...r,
    chapitres: liste.length,
    horsCours: hors.indices.size,
    assignes: part.assignes,
    paragraphes: part.paragraphes,
    vertes,
  };
}

const pct = (x) => x.toFixed(1);
const ratio = (x) => String(Math.round(x * 100) / 100);
export function ligneCours(r) {
  return (
    `couverture=${pct(r.couverture)} recouvrement=${pct(r.recouvrement)} texte-visible=${pct(r.texteVisible)} ` +
    `citations=${r.citationMax} part-citations=${pct(r.partCitations)} interactifs=${ratio(r.interactifs)} ` +
    `immersifs=${ratio(r.immersifs)} verdict=${r.verdict}`
  );
}

/** Planchers d'apport d'un jeu de cartes (texte brut de chaque carte), et le nombre d'exemples travailles du module. */
export function mesurerModule(textes, seuils = SEUILS) {
  if (textes.length === 0) throw new Aveugle('dossier sans carte');
  let conformes = 0;
  let immersion = 0;
  let exemples = 0;
  for (const t of textes) {
    const b = blocs(t);
    if (somme(b, INTERACTIFS) > 0) conformes++;
    immersion += somme(b, IMMERSIFS);
    exemples += exemplesTravailles(t).length;
  }
  const interactifs = conformes / textes.length;
  const immersifs = immersion / textes.length;
  const motifs = [];
  if (interactifs < seuils.interactifsMin)
    motifs.push(`interactifs ${ratio(interactifs)} >=${seuils.interactifsMin}`);
  if (immersifs < seuils.immersifsMin)
    motifs.push(`immersifs ${ratio(immersifs)} >=${seuils.immersifsMin}`);
  if (exemples > seuils.exemplesParModuleMax)
    motifs.push(`exemples ${exemples} <=${seuils.exemplesParModuleMax}`);
  return { cartes: textes.length, interactifs, immersifs, exemples, motifs };
}

function lire(p, quoi) {
  if (!p || typeof p !== 'string') aveugle(`${quoi} non donne`);
  let t;
  try {
    t = readFileSync(p, 'utf8').replace(/^﻿/, '');
  } catch (e) {
    aveugle(`${quoi} illisible : ${p} (${e.code || e.message})`);
  }
  if (!t.trim()) aveugle(`${quoi} vide : ${p}`);
  return t;
}

/** Resout minutes et transcript d'une video sous une racine norm (test/ ou contenu@). */
export function resoudreNorm(racine, id) {
  for (const d of [racine, join(racine, 'corpus', 'norm')]) {
    const m = join(d, `${id}.minutes.md`);
    const t = join(d, `${id}.norm.md`);
    if (existsSync(m) && existsSync(t)) return { minutes: m, transcript: t };
  }
  return null;
}

function sousAveugle(fn) {
  try {
    return fn();
  } catch (e) {
    if (e instanceof Aveugle) aveugle(e.message);
    throw e;
  }
}

/** A card read for the command line: unreadable, empty, or refused by the app's front-matter grammar is FAIL-AVEUGLE. */
function lireCarteCli(p) {
  const t = lire(p, 'carte');
  sousAveugle(() => lireFront(t, `carte ${p}`));
  return t;
}

/** The entries of `--exemptions <fichier.json>`, none without the option ; the option without a file is FAIL-AVEUGLE. */
function exemptionsCli(opt) {
  if (opt.exemptions === undefined) return [];
  if (typeof opt.exemptions !== 'string') aveugle('--exemptions exige un fichier');
  const brut = lire(opt.exemptions, 'exemptions');
  return sousAveugle(() => lireExemptions(brut));
}

/** The entries of `--hors-cours <fichier.json>`, none without the option ; the option without a file is FAIL-AVEUGLE. */
function horsCoursCli(opt) {
  if (opt['hors-cours'] === undefined) return [];
  if (typeof opt['hors-cours'] !== 'string') aveugle('--hors-cours exige un fichier');
  return sousAveugle(() => lireHorsCours(lire(opt['hors-cours'], 'hors-cours')));
}

function entreesCours(cheminCours, opt) {
  const cours = lireCarteCli(cheminCours);
  const id = typeof opt.id === 'string' ? opt.id : frontmatter(cours).champs.videoId || '';
  let chMin = opt.minutes;
  let chTr = opt.transcript;
  if (typeof opt.norm === 'string') {
    if (!/^\d{6,12}$/.test(id))
      aveugle(`videoId absent ou illisible dans le frontmatter : ${cheminCours}`);
    const r = resoudreNorm(opt.norm, id);
    if (!r) aveugle(`minutes ou transcript introuvable pour ${id} sous --norm`);
    chMin = r.minutes;
    chTr = r.transcript;
  }
  if (typeof chMin !== 'string' || typeof chTr !== 'string')
    aveugle(
      'usage : --cours <carte> (--norm <racine> | --minutes <m> --transcript <t>) [--id <id>]',
    );
  return { cours, minutes: lire(chMin, 'minutes'), transcript: lire(chTr, 'transcript'), id };
}

function modeCours(opt) {
  const exemptions = exemptionsCli(opt);
  const e = entreesCours(opt.cours, opt);
  const r = sousAveugle(() => mesurerCours(e));
  const nom = nomCarte(opt.cours);
  const f = sousAveugle(() =>
    filtrerCarte(
      e.cours,
      exemptions.filter((x) => x.carte === nom),
    ),
  );
  if (f.motifs.length) {
    r.verdict = 'FAIL';
    r.motifs.push(...f.motifs);
  }
  process.stdout.write(`${ligneCours(r)}\n`);
  for (const m of r.motifs) process.stderr.write(`MOTIF ${m}\n`);
}

function modeModule(opt) {
  const dossier = opt.module;
  if (typeof dossier !== 'string' || !existsSync(dossier) || !statSync(dossier).isDirectory())
    aveugle(`dossier de module absent : ${dossier}`);
  const noms = readdirSync(dossier)
    .filter((n) => n.endsWith('.md') && statSync(join(dossier, n)).isFile())
    .sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
  // M5-16 : sans --norm, seuls les planchers seraient juges ; l'appelant doit le demander par --sans-video.
  if (typeof opt.norm !== 'string' && !opt['sans-video'])
    aveugle(
      '--module exige --norm <racine> ou --sans-video : sans eux, la couverture ne serait pas mesuree',
    );
  const textes = noms.map((n) => lireCarteCli(join(dossier, n)));
  const exemptions = exemptionsCli(opt);
  if (opt.chapitres !== undefined)
    return modeChapitres(opt, noms, textes, exemptions, horsCoursCli(opt));
  // L1b, step 11 (L1B-DECISION Q8): --sans-video only for a module that serves no video. A card that
  // names its video (frontmatter videoId other than null) says the module has one: its coverage is measured.
  for (const [i, n] of noms.entries()) {
    const v = frontmatter(textes[i]).champs.videoId;
    if (opt['sans-video'] && v && v !== 'null')
      aveugle(
        `--sans-video refuse : la carte ${n} nomme la video ${v}, sa couverture se mesure (--norm)`,
      );
  }
  const r = sousAveugle(() => mesurerModule(textes));
  const ex = exemptionsParCarte(noms.map(nomCarte), exemptions);
  r.motifs.push(...ex.motifs);
  const filtres = noms.map((n, i) => {
    const f = sousAveugle(() => filtrerCarte(textes[i], ex.par.get(nomCarte(n))));
    for (const m of f.motifs) r.motifs.push(`carte ${n} ${m}`);
    return f;
  });
  let vertes = null;
  if (typeof opt.norm === 'string' && !opt['sans-video']) {
    vertes = 0;
    for (const [i, n] of noms.entries()) {
      const m = sousAveugle(() => mesurerCours(entreesCours(join(dossier, n), { norm: opt.norm })));
      if (m.verdict !== 'PASS') r.motifs.push(`carte ${n} ${m.motifs.join(' ; ')}`);
      else if (filtres[i].motifs.length === 0) vertes++;
    }
  }
  const verdict = r.motifs.length ? 'FAIL' : 'PASS';
  const k = vertes == null ? '' : ` cartes-vertes=${vertes}`;
  process.stdout.write(
    `cartes=${r.cartes} interactifs=${ratio(r.interactifs)} immersifs=${ratio(r.immersifs)}${k} verdict=${verdict}\n`,
  );
  for (const m of r.motifs) process.stderr.write(`MOTIF ${m}\n`);
}

function modeChapitres(opt, noms, textes, exemptions, horsCours) {
  if (typeof opt.norm !== 'string' || opt['sans-video'])
    aveugle(
      '--chapitres exige --norm <racine> et refuse --sans-video : la couverture par chapitre se mesure',
    );
  const brut = lire(opt.chapitres, 'chapitres');
  const { videoId } = sousAveugle(() => {
    try {
      return lireChapitres(brut);
    } catch (e) {
      if (e instanceof SyntaxError) throw new Aveugle(`chapitres illisibles : ${e.message}`);
      throw e;
    }
  });
  const res = resoudreNorm(opt.norm, videoId);
  if (!res) aveugle(`minutes ou transcript introuvable pour ${videoId} sous --norm`);
  const r = sousAveugle(() =>
    mesurerModuleChapitres({
      cartes: noms.map((nom, i) => ({ nom, texte: textes[i] })),
      minutes: lire(res.minutes, 'minutes'),
      transcript: lire(res.transcript, 'transcript'),
      chapitres: brut,
      exemptions,
      horsCours,
    }),
  );
  const verdict = r.motifs.length ? 'FAIL' : 'PASS';
  const hors = r.horsCours > 0 ? ` hors-cours=${r.horsCours}` : '';
  process.stdout.write(
    `cartes=${r.cartes} chapitres=${r.chapitres}${hors} partition=${r.assignes}/${r.paragraphes} ` +
      `interactifs=${ratio(r.interactifs)} immersifs=${ratio(r.immersifs)} cartes-vertes=${r.vertes} verdict=${verdict}\n`,
  );
  for (const m of r.motifs) process.stderr.write(`MOTIF ${m}\n`);
}

function modeCorpus(opt) {
  const dossier = opt.corpus;
  if (typeof dossier !== 'string' || !existsSync(dossier))
    aveugle(`dossier norm absent : ${dossier}`);
  const fichiers = readdirSync(dossier)
    .filter((n) => n.endsWith('.norm.md'))
    .sort();
  if (fichiers.length === 0) aveugle(`aucun *.norm.md sous ${dossier}`);
  const ref = new Set();
  for (const f of fichiers)
    for (const g of ngrams(mots(lire(join(dossier, f), 'corpus')), N)) ref.add(g);
  const journal = lire(opt.journal, 'journal');
  const r = sousAveugle(() => recouvrement(journal, ref, 'journal'));
  process.stdout.write(
    `recouvrement=${pct(r.pct)} communs=${r.communs} grammes=${r.grammes} fichiers=${fichiers.length}\n`,
  );
}

function modeTemoin() {
  temoin('couverture-cours', () => {
    const d = mkdtempSync(join(tmpdir(), 'couverture-temoin-'));
    const phrases = [
      'le carnet du matin tient en trois lignes que personne ne lit a voix haute sauf celui qui trade',
      'la zone retenue se dessine une seule fois et ne bouge plus pendant toute la seance de la journee',
    ];
    const minutes = `[00:00] ${phrases[0]}\n\n[00:40] ${phrases[1]}\n`;
    const transcript = phrases.join('\n');
    const cours = `---\nvideoId: 1000000001\n---\n\n[1000000001 00:00] et [1000000001 00:40] :\n${phrases.join(' ')}\n\n::: exercice-court objectif=noter\nEcris ta ligne.\n:::\n`;
    writeFileSync(join(d, 'cours-recopie.md'), cours, 'utf8');
    const r = mesurerCours({
      cours: readFileSync(join(d, 'cours-recopie.md'), 'utf8'),
      minutes,
      transcript,
    });
    const vu = r.verdict === 'FAIL' && r.motifs.some((m) => m.startsWith('recouvrement'));
    return {
      rouge: vu,
      motif: vu ? r.motifs.join(',').replace(/ /g, '_') : `recopie non vue (${ligneCours(r)})`,
    };
  });
}

function principal() {
  gererContrat(CONTRAT);
  if (process.argv.includes('--temoin')) modeTemoin();
  const { opt } = args();
  // B9: a chapter is declared out of the course only for a measure by chapter ; elsewhere the file would serve nothing.
  if (opt['hors-cours'] !== undefined && (opt.module === undefined || opt.chapitres === undefined))
    aveugle('--hors-cours exige --module et --chapitres : sans eux, aucun chapitre ne se declare');
  if (opt.corpus !== undefined || opt.journal !== undefined) return modeCorpus(opt);
  if (opt.module !== undefined) return modeModule(opt);
  if (opt.cours !== undefined) return modeCours(opt);
  aveugle(
    'usage : --cours <carte> (--norm <racine> | --minutes <m> --transcript <t>) | --module <dossier> (--norm <racine> | --sans-video) | --corpus <norm> --journal <f>',
  );
}

// Point d'entree (C9) : chemins reels des deux cotes. Node tire import.meta.url du chemin reel (jonctions resolues) :
// compare au chemin tape, un lancement par une jonction ne faisait rien et sortait en 0 sans aucune ligne.
const estPrincipal = (() => {
  try {
    return (
      Boolean(process.argv[1]) &&
      realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
})();
if (estPrincipal) principal();
