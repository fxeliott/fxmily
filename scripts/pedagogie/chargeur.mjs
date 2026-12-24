#!/usr/bin/env node
// scripts/pedagogie/chargeur.mjs : charge le contenu de formation du depot prive (contenu@) dans les tables de contenu
// de plateforme de la base ombre (rejoue en production par un transport a part). Jamais une donnee de membre. Ecrit
// ici, jamais copie depuis outils/ (REGLES §14).
// contrat : REGLES §8 ter (Contenu servi) et §14.
// Liste FERMEE des familles chargees (tout autre chemin est compte IGNORES, jamais charge) : notions (table NotionRef,
// une ligne par notion, ses apparitions video par video), chapitres, satellites (cle <module>.<rang>, rang = position de
// la video dans son module, lue dans parcours.ts ; jamais l'identifiant Vimeo), captures (une ligne par capture),
// plaques (une ligne par module), sous-titres (une ligne par video servie), banque-questions, banque-tests, banque-cas, remarques, carte (cours/<module>/<carte>.md),
// exercice (exercices/<fiche>.md), attendus (attendus/<module>/<id>.json, cle <module>.<id> de la question : la grille
// privee, jamais projetee au membre ; ce que son schema ne dit pas est juge plus bas). Chaque
// document JSON est valide contre son schema de scripts/pedagogie/schemas
// (validerDocument) ; un document hors schema, porteur d'un trait de l'ancien cadre, dont une cle se repete, dont une
// cle ne tient pas dans sa colonne ou dont le module n'est pas un module du parcours, est REFUSE avant toute ecriture ;
// le journal donne les comptes par famille et par module, et les fichiers ignores par classe nommee (IGNORES-CONNUS)
// ou inconnus (IGNORES-INCONNUS, 0 attendu) ; dans une carte ou une fiche, une ligne marquee cadre-abandonne-2026-08-03 est retiree
// avant d'ecrire. Empreinte : sha256 de la serialisation canonique (cles triees, NFC) ; une ligne n'est ecrite
// que si son empreinte change (ON CONFLICT ... WHERE hash IS DISTINCT FROM), un rejeu ecrit donc zero ligne ; un
// document disparu est archive (retired_at), jamais supprime. Tout passe par sonde-ombre.mjs (role fxmily_ombre, base
// fxmily_shadow), en une transaction.
// Usage : --tous | --module <slug>   [--journal <f>] [--rejeu] [--annule] [--commit <sha>] [--racine <dossier>]
//         [--comparer <dossier>] [--schemas <dossier>] [--chargements <f>]
//         --pages-lues --chargements <f>
//         --empreinte [<slug>] | --sql <f> (ecrit le SQL sans l'executer ; un depot refuse n'ecrit rien, sortie 1) | --contrat
//   --racine lit un dossier du disque (fictif, ou une extraction retouchee) et IMPOSE --annule : rien n'en entre en base.
//   --schemas <dossier> (avec --racine seulement) : les schemas viennent de ce dossier (un test y met un schema casse).
//   --comparer <dossier> : dans UNE transaction toujours annulee, charge d'abord le depot (ou --racine), puis le dossier ;
//   les comptes juges sont ceux de la seconde passe (ce que changerait le dossier), independants de l'etat de la base.
//   --chargements <f> : le journal des chargements joues, copie du serveur (ops/scripts/charger-cours.sh y ajoute une ligne
//   par chargement : heure, commit du depot du cours, portee, fichier, base, kb_version). Seuls ceux de la base de
//   production comptent : une repetition n'a rien servi. Les questions de chaque commit se relisent dans git : un nom de
//   question retire qui revient avec un autre enonce ou d'autres options est refuse (nom-de-question-repris), sinon
//   l'histoire d'un membre melerait deux questions. Sans lui, --sql dit que les noms ne sont pas juges.
//   --pages-lues juge, le jour ou on le joue, le cours que les membres lisent (le dernier chargement de chaque module, lu
//   dans ce journal) : une page de regles citee, lue il y a plus de 30 jours, est un refus. Il n'ecrit rien. A jouer chaque
//   jour tant qu'un module qui cite de telles pages est en ligne : le controle du chargement ne voit que son propre jour.
//   Le journal d'un chargement porte COMMIT=<le commit entier du cours>, --sql compris : le texte d'une version remplacee
//   ne vit plus que la, dans git.
//   --rejeu joue lui aussi en transaction annulee : il prouve par ses comptes qu'il n'ecrirait rien, et un rejeu qui
//   ecrirait ne peut rien valider avant de sortir en 1.
// Grammaire des dernieres lignes (REGLES §14) : ECRITURES=<n> REFUS=<n> RETIREES=<n> EMPREINTE=egale|ecart.
// Codes : 0 conforme ; 1 refus, rejeu qui ecrit, ou empreinte en ecart ; 2 environnement (contenu@, base, git) ou
// schema absent, illisible ou hors du sous-ensemble de lib/schema.mjs (FAIL-AVEUGLE ; des que le journal est ouvert,
// chaque FAIL-AVEUGLE l'ecrit).
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { canonique, MARQUE_ABANDON, porteAncienCadre } from './lib/commun.mjs';
import { lireListe, refusDessins, refusScenes } from './lib/dessins.mjs';
import { refusPagesLues, refusPagesServies } from './lib/pages-lues.mjs';
import { SchemaCasse, validerDocument } from './lib/schema.mjs';
import { refusSousTitres } from './lib/sous-titres.mjs';
// Le lecteur du graphique d'une question et les minutes d'une legende : ceux de l'app, importes tels quels (lib/dessins.mjs).
import { lireGraphiqueDeQuestion, MINUTES } from '../../apps/web/src/lib/pedagogie/graphique.ts';
import { psql, BASE, ROLE, REPO, horodatage } from './sonde-ombre.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
// L'ordre des videos d'un module vit dans parcours.ts, seule autorite (REGLES §8 ter, Structure du parcours) : lu, jamais
// recopie. Un satellite se cle par son module et son rang.
const { PARCOURS } = await import(
  pathToFileURL(path.join(REPO, 'apps', 'web', 'src', 'lib', 'pedagogie', 'parcours.ts')).href
);
// The schema of a practice exercise and of its candles, as the app parses them (pratique/exercice.ts): read, never
// copied, so a file the loader accepts is a file the app shows.
const APPLI_PRATIQUE = await import(
  pathToFileURL(
    path.join(REPO, 'apps', 'web', 'src', 'lib', 'pedagogie', 'pratique', 'exercice.ts'),
  ).href
);
// The schema of the exam of a module, read for the same reason (epreuve/contenu.ts).
const APPLI_EPREUVE = await import(
  pathToFileURL(path.join(REPO, 'apps', 'web', 'src', 'lib', 'pedagogie', 'epreuve', 'contenu.ts'))
    .href
);
/** Cle d'un satellite : `<module>.<rang>` (rang de 1, parmi les videos de son module), ou null hors parcours. */
export function cleSatellite(vimeoId) {
  for (const m of PARCOURS) {
    const i = m.videos.findIndex((v) => v.vimeoId === vimeoId && v.role === 'satellite');
    if (i >= 0) return { module: m.id, cle: `${m.id}.${i + 1}` };
  }
  return null;
}
// Le test court de fin de module : 8 items au moins, 12 au plus (REGLES §8 quinquies ③). La regle du servi est celle de
// apps/web/src/lib/pedagogie/banques.ts (`servable` : deux options au moins, la page pose un choix radio), recopiee ici
// parce que ce module exige server-only et la base ; un changement de l'une se reporte dans l'autre (B1, 6cd508ca).
export const TEST_COURT = { min: 8, max: 12 };
export const servable = (i) => Array.isArray(i?.options) && i.options.length >= 2;
// La bonne reponse lue comme l'action la lit (`choixEcrit`, formation/actions.ts) : chaque
// valeur nomme une option par son rang ou par son texte exact, au moins une, chacune une fois ; sinon elle ne nomme rien
// et l'item ne serait jamais juge juste. L'app ne lit que ce que ce chargeur a ecrit : la regle vit ici seulement.
const reponseNommee = (i) => {
  const valeurs = Array.isArray(i.reponse) ? i.reponse : [i.reponse];
  const textes = valeurs.map((v) =>
    typeof v === 'number' ? i.options[v] : i.options.includes(v) ? v : undefined,
  );
  return (
    textes.length > 0 &&
    textes.every((t) => t !== undefined) &&
    new Set(textes).size === textes.length
  );
};
// V7 : ce que le schema d'un cas ne sait pas dire : un piege par option, vide pour la bonne reponse et pour elle seule
// (un piege decale garderait, avec la reponse d'un membre, l'idee fausse d'une autre option).
const piegesRanges = (i) =>
  i.pieges.length === i.options.length &&
  i.pieges.every((p, k) => (p === null) === (k === i.reponse));
// Les familles (facultatives) se rangent comme les pieges : une par idee fausse, aucune sur la bonne reponse. Decalees, elles
// diraient d'un membre une facon de decider qui est celle d'une autre option.
const famillesRangees = (i) =>
  i.familles === undefined ||
  (i.familles.length === i.pieges.length &&
    i.familles.every((f, k) => (f === null) === (i.pieges[k] === null)));
// Une question peut montrer une capture du cours : `image`, l'id du bloc `::: capture id=...` d'une carte du
// MEME module. Les captures d'une carte, lues comme l'app les lit (lecon/schema.ts, `lireCarte`, puis
// images-questions.ts) : sans l'en-tete de la carte, le dernier id du bloc, une legende sans ses minutes. Recopie parce
// que ces modules exigent le serveur de l'app ; un changement de l'un se reporte dans l'autre.
export function capturesDe(texte) {
  const lues = [];
  let bloc = null;
  const corps = texte.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, '');
  for (const l of corps.replace(/<!--[\s\S]*?-->/g, ' ').split(/\r?\n/)) {
    const tete = /^[ \t]*:::[ \t]*([a-z][a-z-]*)(.*)$/.exec(l);
    if (tete && !bloc) {
      const ids = tete[2].split(/\s+/).filter((j) => j.startsWith('id='));
      bloc = { id: tete[1] === 'capture' ? ids.at(-1)?.slice(3) : undefined, lignes: [] };
    } else if (/^[ \t]*:::[ \t]*$/.test(l)) {
      const legende = bloc?.lignes.join('\n').replace(MINUTES, '').trim();
      if (bloc?.id && legende) lues.push({ id: bloc.id, legende });
      bloc = null;
    } else bloc?.lignes.push(l);
  }
  return lues;
}
// La legende est le texte alternatif de l'image, lu avant l'essai : elle ne contient jamais, mot pour mot (accents,
// casse et ponctuation a part), une bonne option de deux lettres ou chiffres ou plus (« Buy », « 50 % »). Une legende qui
// la dit autrement se juge a l'oeil.
const motsDe = (s) =>
  ` ${String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
const ditDans = (option, legendes) => {
  const m = motsDe(option);
  // Les deux espaces qui bordent les mots comptent : 4, deux lettres ou chiffres.
  return m.length >= 4 && legendes.some((l) => motsDe(l).includes(m));
};
const donneLaReponse = (i, legendes) =>
  (Array.isArray(i.reponse) ? i.reponse : [i.reponse]).some((v) =>
    ditDans(typeof v === 'number' ? i.options[v] : v, legendes),
  );
// Une question peut porter son propre graphique (`graphique`, les attributs et les lignes d'un bloc de carte). Ce qui s'y
// lit avant l'essai (legende, mots poses sur le marche) ne montre pas la bonne option du doigt ; des mots qui nomment
// TOUTES les options (zone 1, zone 2, zone 3) n'en montrent aucune.
const defautGraphique = (c) => {
  for (const i of c.body.items) {
    if (i.graphique === undefined) continue;
    const { servi, dits, fautes } = lireGraphiqueDeQuestion(i.graphique);
    if (!servi) return `graphique-illisible ${i.id} : ${fautes[0]}`;
    if (donneLaReponse(i, dits) && !i.options.every((o) => ditDans(o, dits)))
      return `graphique-donne-la-reponse ${i.id}`;
  }
  return null;
};
// Un fichier d'image que l'app saura dessiner : l'en-tete d'un WebP qui dit sa taille, ses trois formes, et pas un debut
// de fichier coupe (captures.ts, `dimensionsWebp` et `captureSous`, recopie pour la meme raison que `capturesDe`).
export function estWebp(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF') return false;
  if (b.toString('latin1', 8, 12) !== 'WEBP' || b.readUInt32LE(4) + 8 > b.length) return false;
  const forme = b.toString('latin1', 12, 16);
  // VP8X et VP8L rangent la taille moins un : elle n'est jamais nulle.
  if (forme === 'VP8X') return true;
  if (forme === 'VP8L') return b[20] === 0x2f;
  return (
    forme === 'VP8 ' &&
    b.readUIntBE(23, 3) === 0x9d012a &&
    (b.readUInt16LE(26) & 0x3fff) > 0 &&
    (b.readUInt16LE(28) & 0x3fff) > 0
  );
}
// Une image absente du serveur retire sa question (images-questions.ts), sauf `imageFacultative` : l'etape doit pouvoir
// se fermer sans elle, donc une question au moins tient sans image.
const tientSansImage = (i) => i.image === undefined || i.imageFacultative === true;
const MODULES = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
  'gestion-du-risque',
  'sites-importants',
];
// Notions : one file per video (notions/<vimeo id>.json), or one per written course without video
// (notions/cours-ecrit-<words>.json, module 3); videoId is null if and only if the name starts with cours-ecrit-
// (video-hors-nom).
export const FAMILLES = [
  {
    famille: 'notion',
    re: /^notions\/(\d+|cours-ecrit-[a-z0-9]+(?:-[a-z0-9]+)*)\.json$/,
    schema: 'notions',
  },
  { famille: 'chapitres', re: /^chapitres\/(\d+)\.json$/, schema: 'chapitres' },
  { famille: 'satellites', re: /^satellites\/(\d+)\.json$/, schema: 'satellites' },
  // The words of a served video, cut in subtitles by sous-titres.mjs: one row per video, key <vimeo id>, read by the app
  // (sous-titres.ts) for a member who reached that video.
  { famille: 'sous-titres', re: /^sous-titres\/(\d+)\.json$/, schema: 'sous-titres' },
  { famille: 'captures', re: /^captures\/captures\.json$/, schema: 'captures' },
  { famille: 'plaques', re: /^plaques\/plaques\.json$/, schema: 'plaques' },
  { famille: 'banque-questions', re: /^banques\/questions\/([a-z0-9-]+)\.json$/, schema: 'banque' },
  { famille: 'banque-tests', re: /^banques\/tests\/([a-z0-9-]+)\.json$/, schema: 'banque' },
  // V7 : la reserve de questions de cas, lue par les seules revisions (banques.ts, `lireReserve`).
  { famille: 'banque-cas', re: /^banques\/cas\/([a-z0-9-]+)\.json$/, schema: 'banque-cas' },
  { famille: 'remarques', re: /^banques\/remarques-eliott\.json$/, schema: 'remarques' },
  { famille: 'carte', re: /^cours\/([a-z0-9-]+)\/([a-z0-9-]+)\.md$/, schema: null },
  { famille: 'exercice', re: /^exercices\/([a-z0-9-]+)\.md$/, schema: null },
  { famille: 'attendus', re: /^attendus\/([a-z0-9-]+)\/([a-z0-9-]+)\.json$/, schema: 'attendus' },
  // B2 : the before-test of a module (avant-tests/<module>.json, { items: [ids] }), key <module>, read by the app
  // (banques.ts `idsDeLAvantTest`, then avant-test.ts `lireAvantTest`, all or nothing).
  { famille: 'avant-test', re: /^avant-tests\/([a-z0-9-]+)\.json$/, schema: 'avant-test' },
  // The practice on a real market (pratique/<id>.json, its candles beside it in pratique/<id>.bougies.json), one row
  // per exercise, key <id>, body { exercice, bougies }, read by the app (pratique/lecture.ts) once module 5 is done.
  { famille: 'pratique', re: /^pratique\/([a-z0-9-]+)\.json$/, schema: 'pratique' },
  // The exam at the end of a module (epreuves/<module>.json: real markets never shown in the course), key <module>, read by
  // the server alone (epreuve/lecture.ts) ; a module without a file keeps its test as it is.
  { famille: 'epreuve', re: /^epreuves\/([a-z0-9-]+)\.json$/, schema: 'epreuve' },
];
// The module after which the practice opens: its rows carry it (pratique/acces.ts `MODULE_PRATIQUE`, the same value).
const MODULE_PRATIQUE = 'analyse-technique-et-gestion';
const BOUGIES_PRATIQUE = /^pratique\/([a-z0-9-]+)\.bougies\.json$/;
// Fewer candles than this do not show a market. The detail keeps 24 because the film starts with its last 24 (the open
// seen against the close, `QUEUE_DU_FILM` of exercice-pratique.tsx) ; the film, one day of hourly candles at least.
export const BOUGIES_MIN = { contexte: 20, detail: 24, film: 24 };
// The candles of one exercise, judged against its file: the first reason to refuse them, or null. The order of the
// checks is the order of the refusals (absent, unreadable, out of schema, too short, out of order, another market, cut).
export function refusBougies(ex, texte, schemaBougies, appli) {
  if (texte === null) return 'bougies-absentes';
  let b;
  try {
    b = JSON.parse(texte.replace(/^﻿/, ''));
  } catch {
    return 'bougies-illisibles';
  }
  if (validerDocument(schemaBougies, b).length) return 'bougies-hors-schema';
  const series = ['contexte', 'detail', 'film'];
  if (series.some((s) => b[s].bougies.length < BOUGIES_MIN[s])) return 'bougies-trop-courtes';
  const enOrdre = (x, i, t) =>
    x.h >= Math.max(x.o, x.c) && x.l <= Math.min(x.o, x.c) && (i === 0 || x.t > t[i - 1].t);
  if (!series.every((s) => b[s].bougies.every(enOrdre))) return 'bougies-desordre';
  const m = ex.marche;
  if (b.instrument !== m.instrument || series.some((s) => b[s].unite !== m[s].unite))
    return 'bougies-autre-marche';
  const film = b.film.bougies;
  if (
    b.coupe !== m.coupe ||
    ['contexte', 'detail'].some((s) => b[s].bougies.at(-1).t > m.coupe) ||
    film[0].t <= m.coupe ||
    film[0].t < m.film.depuis ||
    film.at(-1).t > m.film.jusqua
  )
    return 'coupe-hors-bougies';
  return appli.BougiesExerciceSchema.safeParse(b).success ? null : 'bougies-refusees-par-l-app';
}
// Toute racine d'une famille est lue : un dossier de famille absent d'ici s'ignorait sans un mot (K5 n.7 et n.8 :
// attendus/ l'etait) ; ce qu'une racine porte hors du nom de sa famille est compte « inconnus ».
const RACINES_LUES =
  /^(notions|chapitres|satellites|sous-titres|captures|plaques|banques|cours|exercices|attendus|avant-tests|pratique|epreuves)\//;
// The bound the app reads (banques.ts, `AvantTestSchema`, max 6) : the schema subset has no maxItems.
const AVANT_TEST_MAX = 6;
// Ce qu'une racine lue porte et qui n'est jamais charge, par classe nommee ; tout autre fichier ignore est compte
// « inconnus », que la porte exige a 0 (un fichier de famille mal nomme s'ignorait en silence).
const IGNORES_CONNUS = [
  { classe: 'journaux', re: /\.run\.json$/ }, // journaux d'extraction, jamais servis (REGLES §14)
  { classe: 'images', re: /^(captures|plaques)\/.+\.(webp|avif)$/ }, // octets servis par la route media, jamais en base
  { classe: 'choix', re: /^plaques\/choix\.json$/ }, // choix des couvertures (decision D26), jamais servi
  { classe: 'repli', re: /^banques\/repli-ia\.json$/ }, // banque de repli de l'IA, chargee par la phase 12
  { classe: 'bougies', re: BOUGIES_PRATIQUE }, // lues avec leur exercice, jamais seules (bougies-sans-exercice)
  { classe: 'parcours', re: /^cours\/[^/]+\/[^/]+\.parcours\.mjs$/ }, // parcours du banc, jamais servi
];

const dire = (s) => process.stdout.write(`${s}\n`);
// Une fois le journal ouvert (programme principal), chaque FAIL-AVEUGLE de ce programme l'ecrit avant de sortir :
// schema casse, base en panne (docker arrete, ou introuvable : psql rend alors la main par `rendreInjoignable`),
// comptes illisibles.
// Un echec au chargement de sonde-ombre.mjs (docker-compose.dev.yml absent) arrive avant tout journal : sortie 2,
// sur la sortie standard seulement.
let auJournal = null;
function aveugle(m) {
  try {
    auJournal?.(`FAIL-AVEUGLE ${m}`);
  } catch {
    // E9-8 : un journal qu'on ne peut pas ecrire ne change pas cette sortie en refus (1) : 2 quand meme.
  }
  dire(`FAIL-AVEUGLE ${m}`);
  process.exit(2);
}
const nfc = (v) =>
  typeof v === 'string'
    ? v.normalize('NFC')
    : Array.isArray(v)
      ? v.map(nfc)
      : v && typeof v === 'object'
        ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.normalize('NFC'), nfc(x)]))
        : v;
export const empreinte = (corps) =>
  createHash('sha256')
    .update(JSON.stringify(canonique(nfc(corps))))
    .digest('hex');
const chaines = (v, out = []) => {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => chaines(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => chaines(x, out));
  return out;
};

// ---- La source : l'objet git de contenu@ (jamais son arbre de travail), ou un dossier fictif --------------------------
// The course lives in a private repository. Its path comes from PEDAGOGIE_CONTENU, or, in a working copy that
// carries the private notes, from the `contenu@ = <path>` line of docs/pedagogie/ETAT.md.
export function cheminContenu(env, lireEtat) {
  if (env.PEDAGOGIE_CONTENU) return env.PEDAGOGIE_CONTENU;
  const l = /^contenu@ = (\S+)/m.exec(lireEtat() ?? '');
  if (!l) aveugle('contenu@ absent : pose PEDAGOGIE_CONTENU (chemin du depot prive du cours)');
  return l[1];
}
function lireContenuArobase() {
  const etat = path.join(REPO, 'docs', 'pedagogie', 'ETAT.md');
  const brut = cheminContenu(process.env, () =>
    fs.existsSync(etat) ? fs.readFileSync(etat, 'utf8') : null,
  );
  const p = brut.replace(/^\/([a-z])\//, (_, d) => `${d.toUpperCase()}:/`);
  if (!fs.existsSync(p) || !fs.readdirSync(p).length) aveugle('contenu@ : dossier absent ou vide');
  return p;
}
function sourceGit(racine, commit) {
  const g = (args, bin) => {
    const r = spawnSync('git', ['-C', racine, ...args], { maxBuffer: 512 << 20 });
    if (r.status !== 0) aveugle(`contenu@ : git ${args[0]} a echoue`);
    return bin ? r.stdout : r.stdout.toString('utf8');
  };
  const c = g(['rev-parse', '--verify', `${commit}^{commit}`]).trim();
  const noms = g(['ls-tree', '-r', '--name-only', c]).split('\n').filter(Boolean);
  return {
    commit: c,
    noms,
    lire: (n) => g(['cat-file', 'blob', `${c}:${n}`], true).toString('utf8'),
    octets: (n) => g(['cat-file', 'blob', `${c}:${n}`], true),
  };
}
export function sourceDisque(racine) {
  const noms = [];
  const tour = (d, rel = '') => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) tour(path.join(d, e.name), r);
      else noms.push(r);
    }
  };
  tour(racine);
  return {
    commit: 'racine-fictive',
    noms,
    lire: (n) => fs.readFileSync(path.join(racine, n), 'utf8'),
    octets: (n) => fs.readFileSync(path.join(racine, n)),
  };
}

// ---- Documents -> lignes ; refus avant toute ecriture ----------------------------------------------------------------
export function construire(src, portee, dossierSchemas = path.join(ICI, 'schemas')) {
  const schemas = new Map();
  // Un schema absent, illisible ou hors du sous-ensemble rend la mesure impossible, jamais un refus du contenu :
  // SchemaCasse, que le programme convertit en FAIL-AVEUGLE avec son journal (audit Y3 n.4).
  const schema = (nom) => {
    if (!schemas.has(nom)) {
      const f = path.join(dossierSchemas, `${nom}.schema.json`);
      if (!fs.existsSync(f)) throw new SchemaCasse(`schema absent : ${nom}`);
      let s;
      try {
        s = JSON.parse(fs.readFileSync(f, 'utf8'));
      } catch {
        throw new SchemaCasse(`schema illisible : ${nom}`);
      }
      schemas.set(nom, s);
    }
    return schemas.get(nom);
  };
  let manifeste = null;
  if (src.noms.includes('corpus/MANIFESTE.json'))
    manifeste = JSON.parse(src.lire('corpus/MANIFESTE.json'));
  const moduleVideo = (id) => manifeste?.ids?.[id]?.module ?? null;
  // The passages of a video that left the course ; the file absent, none did.
  const horsCours = () =>
    src.noms.includes('exemptions/hors-cours.json')
      ? JSON.parse(src.lire('exemptions/hors-cours.json')).horsCours
      : [];
  // Who speaks in the replays: without this file, no replay is loaded.
  const membres = () =>
    src.noms.includes('corpus/sous-titres-membres.json')
      ? JSON.parse(src.lire('corpus/sous-titres-membres.json'))
      : null;
  const contenus = [],
    notions = new Map(),
    refus = [],
    parFamille = new Map(),
    parIgnore = new Map();
  const idsPratique = new Set();
  let ignores = 0,
    retirees = 0;
  const compter = (f, k, n = 1) => {
    const x = parFamille.get(f) ?? { fichiers: 0, lignes: 0, refus: 0 };
    x[k] += n;
    parFamille.set(f, x);
  };
  for (const nom of [...src.noms].sort()) {
    const fam = FAMILLES.find((f) => f.re.test(nom));
    if (!fam) {
      if (RACINES_LUES.test(nom) && !nom.endsWith('.gitkeep')) {
        ignores++;
        const classe = IGNORES_CONNUS.find((k) => k.re.test(nom))?.classe ?? 'inconnus';
        parIgnore.set(classe, (parIgnore.get(classe) ?? 0) + 1);
      }
      continue;
    }
    compter(fam.famille, 'fichiers');
    const m = fam.re.exec(nom);
    const refuser = (raison) => {
      refus.push(`${fam.famille} ${nom} ${raison}`);
      compter(fam.famille, 'refus');
    };
    const texte = src.lire(nom).replace(/^\uFEFF/, '');
    if (fam.schema === null) {
      const lignes = texte.split(/\r?\n/);
      const gardees = lignes.filter((l) => !l.includes(MARQUE_ABANDON));
      if (gardees.some((l) => porteAncienCadre(l))) {
        refuser('ancien-cadre');
        continue;
      }
      if (!gardees.join('').trim()) {
        refuser('vide');
        continue;
      }
      const mod =
        fam.famille === 'carte' ? m[1] : (MODULES.find((s) => m[1].startsWith(`${s}-`)) ?? null);
      contenus.push({
        family: fam.famille,
        content_key: fam.famille === 'carte' ? `${m[1]}/${m[2]}` : m[1],
        module_id: mod,
        body: { texte: gardees.join('\n') },
        retirees: lignes.length - gardees.length,
      });
      continue;
    }
    let doc;
    try {
      doc = JSON.parse(texte);
    } catch {
      refuser('json-illisible');
      continue;
    }
    const err = validerDocument(schema(fam.schema), doc);
    if (err.length) {
      refuser('hors-schema');
      continue;
    }
    if (chaines(doc).some((s) => s.includes(MARQUE_ABANDON))) {
      refuser('ligne-marquee');
      continue;
    }
    // His own words, heard in the video itself: the old frame is judged on what the course writes, never on them.
    if (fam.famille !== 'sous-titres' && chaines(doc).some((s) => porteAncienCadre(s))) {
      refuser('ancien-cadre');
      continue;
    }
    const pousser = (key, mod, body) =>
      contenus.push({ family: fam.famille, content_key: key, module_id: mod, body, retirees: 0 });
    if (fam.famille === 'notion') {
      // The schema admits videoId null for a written course only; the name is what says it is one. A video file with
      // videoId null, or a written course that names a video, would put an occurrence on the wrong source.
      if ((doc.videoId === null) !== m[1].startsWith('cours-ecrit-')) {
        refuser('video-hors-nom');
        continue;
      }
      for (const n of doc.notions) {
        const o = notions.get(n.notionId) ?? {
          notion_id: n.notionId,
          module_id: doc.module,
          occurrences: [],
        };
        if (o.module_id !== doc.module) {
          refuser('notion-sur-deux-modules');
          continue;
        }
        o.occurrences.push({ videoId: doc.videoId, ...n });
        notions.set(n.notionId, o);
      }
    } else if (fam.famille === 'captures') {
      for (const c of doc)
        pousser(
          c.id,
          moduleVideo(
            String(c.fichier ?? '')
              .split('/')
              .slice(-2, -1)[0],
          ),
          c,
        );
    } else if (fam.famille === 'plaques') {
      for (const p of doc.plaques) pousser(p.slug, p.slug, p);
    } else if (fam.famille === 'chapitres') {
      pousser(m[1], moduleVideo(m[1]), doc);
    } else if (fam.famille === 'satellites') {
      const s = cleSatellite(m[1]);
      if (!s) {
        refuser('satellite-hors-parcours');
        continue;
      }
      pousser(s.cle, s.module, doc);
    } else if (fam.famille === 'sous-titres') {
      const v = PARCOURS.flatMap((p) => p.videos.map((x) => ({ ...x, module: p.id }))).find(
        (x) => x.vimeoId === m[1] && x.role !== 'archivee',
      );
      const raison = refusSousTitres(doc, m[1], v, horsCours(), membres());
      if (raison) refuser(raison);
      else pousser(m[1], v.module, doc);
    } else if (fam.famille.startsWith('banque-')) {
      // Deux defauts que le schema ne sait pas dire, juges sur tout item a deux options au
      // moins (un item a moins de deux options ne sert rien), que l'app le serve aujourd'hui ou non : la base garde la
      // banque entiere et `lireBanque` filtre a la lecture, par parcours.ts ; juger les seuls items servis laisserait
      // une video desarchivee servir, sans rechargement, un item jamais juge. Deux options du meme texte apres trim :
      // le membre voit deux choix pareils.
      const juges = (Array.isArray(doc.items) ? doc.items : []).filter(servable);
      if (juges.some((i) => new Set(i.options.map((o) => o.trim())).size !== i.options.length))
        refuser('option-en-double');
      else if (juges.some((i) => !reponseNommee(i))) refuser('reponse-hors-options');
      else if (fam.famille === 'banque-cas' && !doc.items.every(piegesRanges))
        refuser('pieges-mal-ranges');
      else if (fam.famille === 'banque-cas' && !doc.items.every(famillesRangees))
        refuser('familles-mal-rangees');
      else pousser(m[1], m[1], doc);
    } else if (fam.famille === 'attendus') {
      // L1b etape 9 : ce que les treize mots-cles du schema ne savent pas dire se juge ici, chacun son motif : deux a
      // quatre criteres (aucun minItems), un identifiant une fois (aucun uniqueItems), le critere de l'erreur typique
      // porte par l'attendu, chaque minute dans une video servie du module et avant sa fin, nulle seulement sans video
      // (parcours.ts, dont dureeSec : K6 n.5).
      const ids = doc.criteres.map((c) => c.id);
      const durees = new Map(
        (PARCOURS.find((p) => p.id === m[1])?.videos ?? [])
          .filter((v) => v.role !== 'archivee')
          .map((v) => [v.vimeoId, v.dureeSec]),
      );
      const videoDe = (p) => p.slice(6, p.indexOf(' '));
      const secondeDe = (p) =>
        p
          .slice(p.indexOf(' ') + 1)
          .split(':')
          .reduce((s, x) => s * 60 + Number(x), 0);
      const minuteServie = (p) =>
        durees.size === 0 ? p === null : p !== null && durees.has(videoDe(p));
      if (ids.length < 2 || ids.length > 4) refuser('criteres-hors-bornes');
      else if (new Set(ids).size !== ids.length) refuser('critere-en-double');
      else if (!ids.includes(doc.erreurTypique.critere)) refuser('erreur-typique-sans-critere');
      else if (!doc.criteres.every((c) => minuteServie(c.pointeur)))
        refuser('pointeur-hors-module');
      // Une minute egale a la duree pointe la fin, ou il ne reste rien a voir : refusee comme celles d'apres.
      else if (
        !doc.criteres.every(
          (c) => c.pointeur === null || secondeDe(c.pointeur) < durees.get(videoDe(c.pointeur)),
        )
      )
        refuser('pointeur-hors-duree');
      else pousser(`${m[1]}.${m[2]}`, m[1], doc);
    } else if (fam.famille === 'avant-test') {
      // What the schema cannot say (no minItems, maxItems nor uniqueItems) : one to six ids, each once. That each id is
      // a served item of the test of the same module is judged below, once every bank is read.
      if (doc.items.length === 0) refuser('avant-test-vide');
      else if (doc.items.length > AVANT_TEST_MAX) refuser('items-hors-bornes');
      else if (new Set(doc.items).size !== doc.items.length) refuser('id-en-double');
      else pousser(m[1], m[1], doc);
    } else if (fam.famille === 'pratique') {
      // The id is the name of the file: two files never carry one exercise, and the journal names it by this id.
      const deja = idsPratique.has(doc.id);
      idsPratique.add(doc.id);
      const nomBougies = `pratique/${m[1]}.bougies.json`;
      const raison =
        doc.id !== m[1]
          ? deja
            ? 'id-en-double'
            : 'id-hors-nom'
          : !APPLI_PRATIQUE.ExerciceSchema.safeParse(doc).success
            ? 'refuse-par-l-app'
            : refusBougies(
                doc,
                src.noms.includes(nomBougies) ? src.lire(nomBougies) : null,
                schema('pratique-bougies'),
                APPLI_PRATIQUE,
              );
      if (raison) refuser(raison);
      else
        pousser(m[1], MODULE_PRATIQUE, {
          exercice: doc,
          bougies: JSON.parse(src.lire(nomBougies).replace(/^﻿/, '')),
        });
    } else if (fam.famille === 'epreuve') {
      if (!APPLI_EPREUVE.EpreuveSchema.safeParse(doc).success) refuser('refuse-par-l-app');
      else pousser(m[1], m[1], doc);
    } else {
      pousser(fam.famille, null, doc);
    }
  }
  // Candles whose exercise is absent would be ignored in silence: refused, named.
  for (const nom of src.noms) {
    const b = BOUGIES_PRATIQUE.exec(nom);
    if (b && !src.noms.includes(`pratique/${b[1]}.json`)) {
      refus.push(`pratique ${nom} bougies-sans-exercice`);
      compter('pratique', 'refus');
    }
  }
  const lignesNotions = [...notions.values()].map((o) => ({
    notion_id: o.notion_id,
    module_id: o.module_id,
    body: {
      notionId: o.notion_id,
      module: o.module_id,
      // Tri par unites de code, jamais par la collation de la locale : l'ordre entre dans l'empreinte stockee, qui
      // sera recalculee ailleurs (production).
      occurrences: o.occurrences.sort((a, b) =>
        String(a.videoId) < String(b.videoId) ? -1 : String(a.videoId) > String(b.videoId) ? 1 : 0,
      ),
    },
  }));
  // Largeurs des colonnes (migration de la phase) et module connu, refuses AVANT d'ecrire : sans ce controle, psql
  // echouait en cours de transaction et le chargeur sortait en 2 « environnement » pour un defaut de contenu.
  // Seules les remarques sont globales (module nul).
  // Une banque sans item servi d'un module dont le depot sert une carte est refusee, banque-vide
  // (sans question servie, l'etape video ne se ferme jamais et le test rend toujours invalid_input). L'amorce vide
  // d'un module encore sans carte reste
  // lue : la refuser bloquerait tout le chargement. Une banque de tests non
  // vide sert exactement le test court, donc entre TEST_COURT.min et .max items servis,
  // sinon test-hors-bornes. Ces refus-la suivent module-inconnu, qui reste le seul d'entre eux pour une banque hors
  // parcours ; les refus par fichier (hors-schema, ancien-cadre, A12) sont juges a la lecture du fichier, avant lui.
  // Le servi se compte comme l'app le lit, `lireBanque` puis `servable` (banques.ts) : notion prefixee par le module,
  // ancre hors des videos que le module archive, deux options au moins. Une banque de questions d'un module a cartes
  // sert chaque video principale du module (la porte de chaque etape video, `questionsDeVisionnage`), sinon
  // video-sans-question ; un identifiant repete dans une banque est id-en-double, et
  // un identifiant present dans deux banques d'un module est id-dans-deux-banques : son nom d'echange est
  // question/<module>/<item_id> (CONTRAT-DONNEES, point 11), qui ne nomme qu'une question.
  // Une reserve de cas peut etre vide (les revisions posent alors les questions des deux autres banques), mais un cas
  // qu'aucune revision ne poserait jamais est refuse, cas-jamais-servi : une notion d'un autre module, une ancre dans une
  // video archivee, moins de trois options (revisions.ts ne pose jamais une question a deux choix), ou une notion que
  // rien n'amene en revision : ni une carte du module (la ligne `notions:` de son en-tete, lue comme lecons.ts), ni une
  // question servie du cours a trois options ou plus.
  const modulesACartes = new Set(
    contenus.filter((c) => c.family === 'carte').map((c) => c.module_id),
  );
  const videosDe = (module, role) =>
    (PARCOURS.find((p) => p.id === module)?.videos ?? [])
      .filter((v) => v.role === role)
      .map((v) => v.vimeoId);
  const servisDe = (c) => {
    const archivees = new Set(videosDe(c.module_id, 'archivee'));
    return c.body.items.filter(
      (i) =>
        servable(i) &&
        String(i.notionId).startsWith(`${c.module_id}.`) &&
        !(i.ancre && archivees.has(i.ancre.videoId)),
    );
  };
  const notionsDesCartes = (module) =>
    contenus
      .filter((c) => c.family === 'carte' && c.module_id === module)
      .flatMap((c) => {
        const entete = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(c.body.texte)?.[1] ?? '';
        const liste = /^notions:[ \t]*\[(.*)\][ \t]*$/m.exec(entete)?.[1] ?? '';
        return liste.split(',').map((s) => s.trim());
      });
  const notionsEnRevision = (module) =>
    new Set([
      ...notionsDesCartes(module),
      ...contenus
        .filter((c) => ['banque-questions', 'banque-tests'].includes(c.family))
        .filter((c) => c.module_id === module)
        .flatMap((c) => servisDe(c).filter((i) => i.options.length !== 2))
        .map((i) => i.notionId),
    ]);
  const idsDesBanques = new Map();
  for (const c of contenus) {
    if (!c.family.startsWith('banque-')) continue;
    const ids = (c.body?.items ?? []).map((i) => i.id);
    idsDesBanques.set(`${c.family} ${c.module_id}`, new Set(ids));
  }
  const dansUneAutreBanque = (c, id) =>
    FAMILLES.some(
      (f) =>
        f.famille.startsWith('banque-') &&
        f.famille !== c.family &&
        (idsDesBanques.get(`${f.famille} ${c.module_id}`)?.has(id) ?? false),
    );
  const capturesDuModule = (module) =>
    contenus
      .filter((c) => c.family === 'carte' && c.module_id === module)
      .flatMap((c) => capturesDe(c.body.texte));
  // Le premier defaut d'image d'une banque, ou null : hors des cartes de son module, sans fichier lisible, ou qui repond.
  const defautImage = (c) => {
    const avec = c.body.items.filter((i) => i.image !== undefined);
    const captures = avec.length > 0 ? capturesDuModule(c.module_id) : [];
    for (const i of avec) {
      const legendes = captures.filter((x) => x.id === i.image).map((x) => x.legende);
      if (legendes.length === 0) return 'image-hors-module';
      const fichier = `captures/${i.image.split('_')[0]}/${i.image}.webp`;
      if (!src.noms.includes(fichier)) return 'image-sans-fichier';
      if (!estWebp(src.octets(fichier))) return 'image-illisible';
      if (donneLaReponse(i, legendes)) return 'image-donne-la-reponse';
    }
    return null;
  };
  for (const c of contenus) {
    const refuserL = (raison) => {
      refus.push(`${c.family} ${String(c.content_key).slice(0, 40)} ${raison}`);
      compter(c.family, 'refus');
    };
    if (String(c.content_key).length > 160) refuserL('cle-trop-longue');
    else if (c.family === 'remarques' ? c.module_id !== null : !MODULES.includes(c.module_id))
      refuserL('module-inconnu');
    else if (c.family.startsWith('banque-')) {
      const servisL = servisDe(c);
      const servis = servisL.length;
      const ids = c.body.items.map((i) => i.id);
      const amenees = c.family === 'banque-cas' ? notionsEnRevision(c.module_id) : new Set();
      const image = defautImage(c) ?? defautGraphique(c);
      if (new Set(ids).size !== ids.length) refuserL('id-en-double');
      else if (ids.some((id) => dansUneAutreBanque(c, id))) refuserL('id-dans-deux-banques');
      else if (image) refuserL(image);
      else if (
        c.family === 'banque-cas' &&
        c.body.items.some(
          (i) => i.options.length < 3 || !servisL.includes(i) || !amenees.has(i.notionId),
        )
      )
        refuserL('cas-jamais-servi');
      else if (c.family !== 'banque-cas' && servis === 0 && modulesACartes.has(c.module_id))
        refuserL('banque-vide');
      else if (
        c.family === 'banque-questions' &&
        modulesACartes.has(c.module_id) &&
        videosDe(c.module_id, 'principale').some(
          (v) => !servisL.some((i) => i.ancre?.videoId === v && tientSansImage(i)),
        )
      )
        refuserL('video-sans-question');
      else if (
        c.family === 'banque-tests' &&
        c.body.items.length > 0 &&
        (servis < TEST_COURT.min || servis > TEST_COURT.max)
      )
        refuserL('test-hors-bornes');
      else if (c.family === 'banque-tests' && servis > 0 && !servisL.some(tientSansImage))
        refuserL('test-tout-en-images');
    } else if (c.family === 'avant-test') {
      // Each id names a served item of the test bank of the same module, counted as the app counts it (`servisDe`) :
      // an id it would not serve makes `lireAvantTest` drop the whole before-test, silently. So does a question read on a
      // chart: the before-test draws none.
      const test = contenus.find((x) => x.family === 'banque-tests' && x.module_id === c.module_id);
      const servis = new Set(
        (test ? servisDe(test) : []).filter((i) => i.graphique === undefined).map((i) => i.id),
      );
      if (c.body.items.some((id) => !servis.has(id))) refuserL('id-hors-test');
    } else if (c.family === 'epreuve') {
      // A passage to see again leads to a card of the module, and a gesture proves an objective of the module: anything
      // else would send him nowhere, or never count.
      const cartes = new Set(
        contenus
          .filter((x) => x.family === 'carte' && x.module_id === c.module_id)
          .map((x) => String(x.content_key).slice(c.module_id.length + 1)),
      );
      const nommees = [c.body.risque.carte, ...Object.values(c.body.revoir).map((r) => r.carte)];
      if (nommees.some((x) => !cartes.has(x))) refuserL('carte-hors-module');
      else if (Object.keys(c.body.objectifs).some((o) => !o.startsWith(`${c.module_id}.`)))
        refuserL('objectif-hors-module');
      else if (!contenus.some((x) => x.family === 'banque-tests' && x.module_id === c.module_id))
        refuserL('epreuve-sans-questions');
    }
  }
  for (const n of lignesNotions) {
    if (String(n.notion_id).length > 128 || !MODULES.includes(n.module_id)) {
      refus.push(
        `notion ${String(n.notion_id).slice(0, 40)} notion-hors-colonne-ou-module-inconnu`,
      );
      compter('notion', 'refus');
    }
  }
  // Garde des dessins : les blocs de dessin des cartes d'un module, lus dans
  // le texte qui sera stocke, doivent etre ceux de la liste dessins/<module>.json du MEME commit (lib/dessins.mjs).
  // Juge ici, et plus a cote : un commit du cours qu'aucune porte n'a vu ne peut plus entrer avec un dessin change. Une
  // liste dont le module n'a plus de carte est jugee aussi (chaque dessin qu'elle attend est absent).
  const cartesDe = new Map();
  for (const c of contenus)
    if (c.family === 'carte')
      cartesDe.set(c.module_id, [
        ...(cartesDe.get(c.module_id) ?? []),
        { carte: `${c.content_key.slice(c.module_id.length + 1)}.md`, texte: c.body.texte },
      ]);
  for (const nom of src.noms) {
    const m = /^dessins\/([a-z0-9-]+)\.json$/.exec(nom);
    if (m && !cartesDe.has(m[1])) cartesDe.set(m[1], []);
  }
  for (const [mod, cartes] of cartesDe) {
    const nom = `dessins/${mod}.json`;
    const liste = src.noms.includes(nom) ? lireListe(src.lire(nom)) : undefined;
    for (const r of refusDessins(cartes, liste)) refus.push(`dessins ${mod} ${r}`);
    for (const r of refusScenes(cartes)) refus.push(`scene ${mod} ${r}`);
  }
  // Les refus se jugent sur le depot ENTIER, quelle que soit la portee : un defaut d'un autre module se voit aussi.
  const cles = new Set();
  for (const c of contenus) {
    const k = `${c.family}\u0000${c.content_key}`;
    if (cles.has(k)) refus.push(`${c.family} ${c.content_key} cle-repetee`);
    cles.add(k);
  }
  // La portee filtre ensuite ce qui s'ecrit ; les comptes par famille disent ce qui est ecrit.
  const gardesC = contenus.filter((c) => !portee || c.module_id === portee);
  // Une seule occurrence retenue (elle porte un chiffre de risque), dans n'importe quelle video, sort la notion
  // entiere. Une occurrence retiree tombe seule : retiree est un etat PAR VIDEO (fiches.mjs le pose quand la notion
  // disparait du fichier d'UNE video), et la notion reste tant qu'une autre video l'enseigne.
  // Sans occurrence active, elle sort entiere. Ecartee : comptee a part, jamais refusee, ses defauts juges plus haut avec
  // le depot entier. Liste blanche : tout statut autre que active ou retiree sort la notion entiere.
  const dansPortee = lignesNotions.filter((n) => !portee || n.module_id === portee);
  const sansRetenue = (n) =>
    n.body.occurrences.every((o) => o.statut === 'active' || o.statut === 'retiree');
  const gardesN = dansPortee
    .filter(sansRetenue)
    .map((n) => ({
      ...n,
      body: { ...n.body, occurrences: n.body.occurrences.filter((o) => o.statut === 'active') },
    }))
    .filter((n) => n.body.occurrences.length > 0);
  const notionsEcartees = dansPortee.length - gardesN.length;
  for (const c of gardesC) compter(c.family, 'lignes');
  if (gardesN.length) compter('notion', 'lignes', gardesN.length);
  for (const c of gardesC) {
    retirees += c.retirees;
    delete c.retirees;
    c.hash = empreinte(c.body);
  }
  for (const n of gardesN) n.hash = empreinte(n.body);
  // Comptes par module et famille de ce qui s'ecrit.
  const parModule = new Map();
  for (const [f, m] of [
    ...gardesC.map((c) => [c.family, c.module_id]),
    ...gardesN.map((n) => ['notion', n.module_id]),
  ]) {
    const x = parModule.get(m ?? 'aucun') ?? new Map();
    x.set(f, (x.get(f) ?? 0) + 1);
    parModule.set(m ?? 'aucun', x);
  }
  return {
    contenus: gardesC,
    notions: gardesN,
    refus,
    retirees,
    notionsEcartees,
    ignores,
    parFamille,
    parIgnore,
    parModule,
  };
}

// ---- Les noms des questions : un nom retire ne revient jamais pour une autre question --------------------------------
// Les questions d'un depot, `<module>.<id>` -> l'empreinte de ce que le membre lit (l'enonce, ses options, et son graphique
// s'il en a un : le meme enonce se pose sur plusieurs marches), dans les trois banques d'un module : un id y est unique
// (id-dans-deux-banques). Lues telles quelles, jamais contre le schema du jour.
export function questionsDe(src) {
  const questions = new Map();
  for (const { famille, re } of FAMILLES) {
    if (!famille.startsWith('banque-')) continue;
    for (const nom of src.noms) {
      const module = re.exec(nom)?.[1];
      if (!module) continue;
      const texte = src.lire(nom);
      const doc = JSON.parse(texte.charCodeAt(0) === 0xfeff ? texte.slice(1) : texte);
      for (const i of doc.items ?? [])
        questions.set(
          `${module}.${i.id}`,
          empreinte([
            i.enonce ?? null,
            i.options ?? null,
            ...(i.graphique === undefined ? [] : [i.graphique]),
          ]),
        );
    }
  }
  return questions;
}
// Les refus des noms, contre les chargements joues dans leur ordre ({ commit, portee (null : tous), questions }). Une
// question du dernier chargement de son module est en service : elle se corrige sous son nom. Sinon elle a ete retiree :
// elle ne revient que la meme, comparee a la derniere version chargee.
export function nomsRepris(questions, chargements) {
  const refus = [];
  for (const [nom, forme] of questions) {
    const module = nom.slice(0, nom.indexOf('.'));
    const siens = chargements.filter((c) => c.portee === null || c.portee === module);
    if (siens.at(-1)?.questions.has(nom)) continue;
    const avant = siens.findLast((c) => c.questions.has(nom));
    if (avant && avant.questions.get(nom) !== forme)
      refus.push(`nom-de-question-repris ${nom} (deja charge au ${avant.commit.slice(0, 12)})`);
  }
  return refus;
}
// La base que lisent les membres, telle que charger-cours.sh l'ecrit (PRODUCTION).
const BASE_PRODUCTION = 'fxmily-postgres/fxmily';
// Le journal des chargements : une ligne par chargement, ses champs separes par une tabulation, le commit en deuxieme, la
// portee en troisieme, la base en cinquieme. Une ligne qu'on ne sait pas lire rend la mesure impossible, jamais verte ; un
// journal sans aucun chargement de la production aussi : le premier est du 22/12/2026, ce n'est donc pas le bon journal.
function lireChargements(fichier) {
  let texte;
  try {
    texte = fs.readFileSync(fichier, 'utf8');
  } catch {
    aveugle('chargements : journal absent ou illisible');
  }
  const contenu = lireContenuArobase();
  const lus = new Map();
  const chargements = texte
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .flatMap((l, i) => {
      const [, commit, portee, , base] = l.split('\t');
      if (!/^[0-9a-f]{40}$/.test(commit ?? '') || !portee || !base)
        aveugle(`chargements : ligne ${i + 1} illisible`);
      if (base !== BASE_PRODUCTION) return [];
      if (!lus.has(commit)) {
        const src = sourceGit(contenu, commit);
        lus.set(commit, { src, questions: questionsDe(src) });
      }
      return [{ commit, portee: portee === 'tous' ? null : portee, ...lus.get(commit) }];
    });
  if (chargements.length === 0) aveugle('chargements : aucun chargement de la production');
  return chargements;
}

// ---- SQL : un seul document par table, dans un litteral dollar a etiquette tiree au hasard et verifiee absente ---------
function litteral(json) {
  let tag;
  do tag = `$c${randomBytes(6).toString('hex')}$`;
  while (json.includes(tag));
  return `${tag}${json}${tag}`;
}
export function sql(lot, { kb, portee, annule, lecture = false, avant = null }) {
  const fams = portee ? null : FAMILLES.map((f) => f.famille).filter((f) => f !== 'notion');
  if (lecture) {
    // --empreinte : on LIT ce qui est servi et on le compare au depot, sans rien ecrire, meme dans une transaction.
    const pc = portee
      ? `module_id = '${portee.replace(/[^a-z0-9-]/g, '')}'`
      : `family IN (${fams.map((f) => `'${f}'`).join(', ')})`;
    const pn = portee ? `module_id = '${portee.replace(/[^a-z0-9-]/g, '')}'` : 'true';
    return `SELECT 'LU-CONTENU|' || family || '|' || content_key || '|' || hash || '|' || encode(convert_to(body::text, 'UTF8'), 'hex') FROM formation_contenus WHERE retired_at IS NULL AND ${pc};
SELECT 'LU-NOTION|' || notion_id || '|' || hash || '|' || encode(convert_to(body::text, 'UTF8'), 'hex') FROM notion_refs WHERE retired_at IS NULL AND ${pn};
`;
  }
  const kbv = kb.replace(/[^0-9a-z-]/g, '').slice(0, 40);
  const porteeC = portee
    ? `module_id = '${portee.replace(/[^a-z0-9-]/g, '')}'`
    : `family IN (${fams.map((f) => `'${f}'`).join(', ')})`;
  const porteeN = portee ? `module_id = '${portee.replace(/[^a-z0-9-]/g, '')}'` : 'true';
  // --comparer : une premiere passe (le lot d'avant, comptes prefixes PASSE1-) puis la passe jugee, dans la MEME
  // transaction toujours annulee : ce que la seconde ecrit ne depend que de la difference entre les deux lots.
  const passe1 = avant
    ? passe(avant, { kbv, porteeC, porteeN, suffixe: '1', prefixe: 'PASSE1-' })
    : '';
  return `BEGIN;
${passe1}${passe(lot, { kbv, porteeC, porteeN, suffixe: '', prefixe: '' })}SELECT 'LU-CONTENU|' || family || '|' || content_key || '|' || hash || '|' || encode(convert_to(body::text, 'UTF8'), 'hex') FROM formation_contenus WHERE retired_at IS NULL AND ${porteeC};
SELECT 'LU-NOTION|' || notion_id || '|' || hash || '|' || encode(convert_to(body::text, 'UTF8'), 'hex') FROM notion_refs WHERE retired_at IS NULL AND ${porteeN};
${annule || avant ? 'ROLLBACK' : 'COMMIT'};
`;
}
// Une passe : le lot en tables temporaires, les ecritures (seulement si l'empreinte change) et l'archivage de ce qui a
// disparu de la portee, chaque compte imprime par la base elle-meme.
function passe(lot, { kbv, porteeC, porteeN, suffixe, prefixe }) {
  const cC = litteral(
    JSON.stringify(
      lot.contenus.map(({ family, content_key, module_id, body, hash }) => ({
        family,
        content_key,
        module_id,
        body,
        hash,
      })),
    ),
  );
  const cN = litteral(JSON.stringify(lot.notions));
  const lc = `lot_c${suffixe}`,
    ln = `lot_n${suffixe}`;
  return `CREATE TEMP TABLE ${lc} ON COMMIT DROP AS SELECT * FROM jsonb_to_recordset(${cC}::jsonb) AS x(family text, content_key text, module_id text, body jsonb, hash text);
CREATE TEMP TABLE ${ln} ON COMMIT DROP AS SELECT * FROM jsonb_to_recordset(${cN}::jsonb) AS x(notion_id text, module_id text, body jsonb, hash text);
WITH e AS (INSERT INTO formation_contenus (id, family, content_key, module_id, body, hash, kb_version, loaded_at)
  SELECT gen_random_uuid()::text, family, content_key, module_id, body, hash, '${kbv}', now() FROM ${lc}
  ON CONFLICT (family, content_key) DO UPDATE SET module_id = EXCLUDED.module_id, body = EXCLUDED.body, hash = EXCLUDED.hash, kb_version = EXCLUDED.kb_version, loaded_at = now(), retired_at = NULL
  WHERE formation_contenus.hash IS DISTINCT FROM EXCLUDED.hash OR formation_contenus.retired_at IS NOT NULL OR formation_contenus.module_id IS DISTINCT FROM EXCLUDED.module_id
  RETURNING 1) SELECT '${prefixe}ECRIT-CONTENU=' || count(*) FROM e;
WITH e AS (INSERT INTO notion_refs (id, notion_id, module_id, body, hash, kb_version, loaded_at)
  SELECT gen_random_uuid()::text, notion_id, module_id, body, hash, '${kbv}', now() FROM ${ln}
  ON CONFLICT (notion_id) DO UPDATE SET module_id = EXCLUDED.module_id, body = EXCLUDED.body, hash = EXCLUDED.hash, kb_version = EXCLUDED.kb_version, loaded_at = now(), retired_at = NULL
  WHERE notion_refs.hash IS DISTINCT FROM EXCLUDED.hash OR notion_refs.retired_at IS NOT NULL OR notion_refs.module_id IS DISTINCT FROM EXCLUDED.module_id
  RETURNING 1) SELECT '${prefixe}ECRIT-NOTION=' || count(*) FROM e;
WITH a AS (UPDATE formation_contenus t SET retired_at = now() WHERE t.retired_at IS NULL AND (${porteeC}) AND NOT EXISTS (SELECT 1 FROM ${lc} l WHERE l.family = t.family AND l.content_key = t.content_key) RETURNING 1) SELECT '${prefixe}ARCHIVE-CONTENU=' || count(*) FROM a;
WITH a AS (UPDATE notion_refs t SET retired_at = now() WHERE t.retired_at IS NULL AND (${porteeN}) AND NOT EXISTS (SELECT 1 FROM ${ln} l WHERE l.notion_id = t.notion_id) RETURNING 1) SELECT '${prefixe}ARCHIVE-NOTION=' || count(*) FROM a;
`;
}

// ---- Lecture des octets en base : chaque corps relu est re-hache et compare -----------------------------------------
const relire = (hex) => {
  try {
    return empreinte(JSON.parse(Buffer.from(hex, 'hex').toString('utf8')));
  } catch {
    return 'illisible';
  }
};
export function verifierLus(sortie, lot) {
  const attendu = new Map([
    ...lot.contenus.map((c) => [`C|${c.family}|${c.content_key}`, c.hash]),
    ...lot.notions.map((n) => [`N|${n.notion_id}`, n.hash]),
  ]);
  const vu = new Map();
  for (const l of sortie.split('\n')) {
    const p = l.split('|');
    if (p[0] === 'LU-CONTENU') vu.set(`C|${p[1]}|${p[2]}`, { h: p[3], b: p[4] });
    else if (p[0] === 'LU-NOTION') vu.set(`N|${p[1]}`, { h: p[2], b: p[3] });
  }
  let ecarts = 0;
  for (const [k, h] of attendu) {
    const v = vu.get(k);
    if (!v || v.h !== h || relire(v.b) !== h) ecarts++;
  }
  for (const k of vu.keys()) if (!attendu.has(k)) ecarts++;
  const lignes = [...attendu.entries()].map(([k, h]) => `${k}|${h}`).sort();
  return { ecarts, empreinte: createHash('sha256').update(lignes.join('\n')).digest('hex') };
}

// ---- Programme ---------------------------------------------------------------------------------------------------------
const estPrincipal =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (estPrincipal) {
  const a = process.argv.slice(2);
  const val = (k) => {
    const i = a.indexOf(k);
    return i >= 0 ? a[i + 1] : undefined;
  };
  if (a[0] === '--contrat') {
    dire(
      fs
        .readFileSync(fileURLToPath(import.meta.url), 'utf8')
        .split('\n')
        .slice(1)
        .filter((l) => l.startsWith('//'))
        .map((l) => l.replace(/^\/\/ ?/, ''))
        .join('\n'),
    );
    process.exit(0);
  }
  if (a[0] === '--pages-lues') {
    if (!val('--chargements')) aveugle('--pages-lues exige --chargements');
    const chargements = lireChargements(val('--chargements'));
    const refus = refusPagesServies(chargements, Date.now());
    for (const r of refus) dire(`REFUS-DETAIL ${r}`);
    dire(`PAGES-LUES CHARGEMENTS=${chargements.length} REFUS=${refus.length}`);
    process.exit(refus.length > 0 ? 1 : 0);
  }
  const racine = val('--racine');
  const dossierSchemas = val('--schemas');
  // Un schema de test ne juge jamais contenu@ : --schemas n'existe qu'avec --racine, qui impose --annule.
  if (dossierSchemas && !racine) aveugle('--schemas exige --racine');
  const portee = a.includes('--tous')
    ? null
    : (val('--module') ??
      (a[0] === '--empreinte' && a[1] && !a[1].startsWith('--') ? a[1] : undefined));
  if (a[0] !== '--empreinte' && portee === undefined && !a.includes('--tous'))
    aveugle('portee absente : --tous ou --module <slug>');
  if (portee && !MODULES.includes(portee)) aveugle(`module inconnu : ${portee}`);
  const comparer = val('--comparer');
  const annule =
    a.includes('--annule') || a.includes('--rejeu') || Boolean(racine) || Boolean(comparer);
  const srcA = racine
    ? sourceDisque(racine)
    : sourceGit(lireContenuArobase(), val('--commit') ?? 'HEAD');
  // --comparer <dossier> : le depot (ou --racine) est la passe 1, le dossier la passe jugee, en transaction annulee.
  const src = comparer ? sourceDisque(comparer) : srcA;
  const L = [];
  const cmd =
    `node scripts/pedagogie/chargeur.mjs ${a.filter((x, i) => !(a[i - 1] === '--journal' || x === '--journal')).join(' ')}`.trim();
  L.push(`# produit-par: ${cmd} ${horodatage()}`, `commande: ${cmd}`, `COMMIT=${srcA.commit}`);
  const ecrireJournal = () => {
    if (!val('--journal')) return;
    fs.mkdirSync(path.dirname(path.resolve(val('--journal'))), { recursive: true });
    fs.writeFileSync(val('--journal'), L.join('\n') + '\n');
  };
  auJournal = (ligne) => {
    L.push(ligne);
    ecrireJournal();
  };
  let lotA, lot;
  try {
    lotA = comparer ? construire(srcA, portee ?? null, dossierSchemas) : null;
    lot = construire(src, portee ?? null, dossierSchemas);
  } catch (e) {
    // Audit Y3 n.4 : une SchemaCasse sortait en 1, un « refus », sans journal ; c'est l'outil qui ne mesure pas.
    if (!(e instanceof SchemaCasse)) throw e;
    aveugle(e.message);
  }
  if (lotA) lot.refus.push(...lotA.refus.map((r) => `passe1 ${r}`));
  // The day enters here, never in construire : the same course always builds the same lot. --empreinte only reads.
  if (a[0] !== '--empreinte') lot.refus.push(...refusPagesLues(src, portee ?? null, Date.now()));
  if (val('--chargements')) {
    const chargements = lireChargements(val('--chargements'));
    L.push(`CHARGEMENTS ${chargements.length} lus`);
    // Une banque refusee plus haut peut etre illisible : ses noms se jugent quand le reste est propre.
    if (lot.refus.length === 0) {
      const portees = [...questionsDe(src)].filter(
        ([nom]) => !portee || nom.startsWith(`${portee}.`),
      );
      lot.refus.push(...nomsRepris(new Map(portees), chargements));
    }
  } else if (val('--sql')) {
    const l =
      'CHARGEMENTS non lus (--chargements absent) : un nom de question repris n est pas juge';
    L.push(l);
    dire(l);
  }
  const texteSql = sql(lot, {
    kb: src.commit,
    portee: portee ?? null,
    annule,
    lecture: a[0] === '--empreinte',
    avant: lotA,
  });
  if (val('--sql')) {
    // Ce mode ecrivait autrefois le SQL d'un depot REFUSE et sortait en 0, sans un mot de ses refus. Qui
    // joue ce fichier ensuite (le banc du vrai navigateur ; le transport vers la production) chargeait donc ce que
    // le chargeur refuse. Un lot refuse n'ecrit aucun fichier : ses refus, puis la sortie 1.
    if (lot.refus.length > 0) {
      for (const r of lot.refus) L.push(`REFUS-DETAIL ${r}`);
      L.push(`REFUS=${lot.refus.length}`);
      try {
        ecrireJournal();
      } catch {
        aveugle('journal impossible a ecrire');
      }
      for (const l of L.slice(2)) dire(l);
      process.exit(1);
    }
    try {
      fs.writeFileSync(val('--sql'), texteSql);
    } catch {
      // E9-8 : un fichier qu'on ne peut pas ecrire est une panne d'environnement, jamais un refus (1).
      aveugle('sql impossible a ecrire');
    }
    // Ce chemin est celui de la production : son journal garde le commit, comme les autres.
    try {
      ecrireJournal();
    } catch {
      aveugle('journal impossible a ecrire');
    }
    dire(`SQL ecrit (${Buffer.byteLength(texteSql)} octets), rien d'execute`);
    process.exit(0);
  }
  L.push(
    `CONTENU ${srcA.commit.slice(0, 12)}${comparer ? ' COMPARE-A dossier' : ''} MODE ${annule || a[0] === '--empreinte' ? 'annule' : 'ecriture'} PORTEE ${portee ? `module:${portee}` : 'tous'} BASE ${BASE} ROLE ${ROLE}`,
  );
  for (const [f, x] of [...lot.parFamille.entries()].sort())
    L.push(`FAMILLE ${f} FICHIERS ${x.fichiers} LIGNES ${x.lignes} REFUS ${x.refus}`);
  for (const [m, x] of [...lot.parModule.entries()].sort())
    L.push(
      `MODULE ${m} ${[...x.entries()]
        .sort()
        .map(([f, n]) => `${f}=${n}`)
        .join(' ')}`,
    );
  L.push(`IGNORES ${lot.ignores}`);
  L.push(
    `IGNORES-CONNUS ${IGNORES_CONNUS.map((k) => `${k.classe}=${lot.parIgnore.get(k.classe) ?? 0}`).join(' ')}`,
    `IGNORES-INCONNUS ${lot.parIgnore.get('inconnus') ?? 0}`,
  );
  for (const r of lot.refus) L.push(`REFUS-DETAIL ${r}`);
  let ecritures = 0,
    emp = 'ecart',
    code = 0;
  if (lot.refus.length === 0) {
    const r = psql(ROLE, BASE, texteSql, { rendreInjoignable: true });
    if (r.code !== 0) aveugle(`base : la transaction a echoue (${r.erreurs.split('\n')[0]})`);
    const n = (k) => Number((new RegExp(`^${k}=(\\d+)$`, 'm').exec(r.sortie) || [])[1] ?? NaN);
    ecritures = n('ECRIT-CONTENU') + n('ECRIT-NOTION') + n('ARCHIVE-CONTENU') + n('ARCHIVE-NOTION');
    if (lotA)
      L.push(
        `PASSE1 lignes=${lotA.contenus.length + lotA.notions.length} ecrit-contenu=${n('PASSE1-ECRIT-CONTENU')} ecrit-notion=${n('PASSE1-ECRIT-NOTION')} archive-contenu=${n('PASSE1-ARCHIVE-CONTENU')} archive-notion=${n('PASSE1-ARCHIVE-NOTION')}`,
      );
    L.push(
      `DETAIL ecrit-contenu=${n('ECRIT-CONTENU')} ecrit-notion=${n('ECRIT-NOTION')} archive-contenu=${n('ARCHIVE-CONTENU')} archive-notion=${n('ARCHIVE-NOTION')}`,
    );
    const v = verifierLus(r.sortie, lot);
    emp = v.ecarts === 0 ? 'egale' : 'ecart';
    L.push(
      `EMPREINTE-DEPOT ${v.empreinte} LIGNES ${lot.contenus.length + lot.notions.length} RELUES-EN-ECART ${v.ecarts}`,
    );
    if (a[0] === '--empreinte') {
      dire(v.empreinte);
      process.exit(v.ecarts === 0 ? 0 : 1);
    }
  } else code = 1;
  if (Number.isNaN(ecritures)) aveugle('comptes illisibles dans la sortie de psql');
  L.push(
    `ECRITURES=${ecritures}`,
    `REFUS=${lot.refus.length}`,
    `RETIREES=${lot.retirees}`,
    `NOTIONS-ECARTEES=${lot.notionsEcartees}`,
    `EMPREINTE=${emp}`,
  );
  if (emp !== 'egale' || (a.includes('--rejeu') && ecritures !== 0)) code = 1;
  try {
    ecrireJournal();
  } catch {
    // E9-8 : un journal qu'on ne peut pas ecrire est une panne d'environnement, jamais un refus (1).
    aveugle('journal impossible a ecrire');
  }
  for (const l of L.slice(2)) dire(l);
  process.exit(code);
}
