// pipeline.mjs : orchestrateur et mesures transverses de la phase 02 (pedagogie Fxmily v3).
// contrat : REGLES §14, section Generateurs
// Aucune dependance npm. Les autres outils sont appeles en SOUS-PROCESSUS (node <outil>), jamais importes ;
// le seul appel modele passe par lib/modele.mjs (etapes chapitres et claims).
import { spawn, spawnSync } from 'node:child_process';
import {
  closeSync,
  existsSync,
  mkdirSync,
  fstatSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, normalize, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  args,
  aveugle,
  ecrireJson,
  ecrireRun,
  ecrireTexte,
  failliFaux,
  fmtTemps,
  gererContrat,
  lireCues,
  lireJson,
  listerFichiers,
  parseTemps,
  produitPar,
  sha256Texte,
  slug,
  temoin,
  temoinCadre,
  porteAncienCadre,
  purgerAncienCadre,
  RAISON_PLAFOND_CADRE,
  CODE_NOTIONS,
  CODE_VERDICTS,
  MARQUE_ABANDON,
  empreinteCode,
  empreinteReprises,
} from './lib/commun.mjs';
import { appelerModele, cheminAppels, envelopper, slugModele } from './lib/modele.mjs';
import { SchemaCasse, validerDocument } from './lib/schema.mjs';
import { jugerTitre, MOTS_TITRE_MAX } from './lib/commun.mjs';

export const CONTRAT = `
pipeline.mjs  (contrat : REGLES §14, section Generateurs)
--verifier [--python <exe>] [--racine <contenu@>] : pour chaque <outil>.mjs de premier niveau (lui compris, en processus fils) : --contrat
    (code 0 exige) et --temoin (code 1 ET stdout commencant par ROUGE) ; TEMOIN <nom> ROUGE si les deux tiennent,
    sinon TEMOIN-ECHEC <nom> contrat=<rc> temoin=<rc> <premiere ligne>. Avec --python <exe>, asr-local.py est le
    treizieme organe : <exe> asr-local.py --contrat (code 0, premiere ligne commencant par asr-local.py) et
    <exe> asr-local.py sans argument (code 2 et FAIL-AVEUGLE sur stderr) ; TEMOIN asr-local ROUGE si les deux tiennent,
    sinon TEMOIN-ECHEC asr-local contrat=<rc> temoin=<rc> <derniere ligne d'erreur, chemins masques>. Sans --python :
    ASR-LOCAL non verifie (--python absent), asr-local hors compte. Puis TEMOINS <k>/<n>. Puis ANCIEN-CADRE-TEMOIN <t>
    (lignes du temoin commun de lib/commun.mjs qui portent un trait sans la marque, 7 attendu) ; avec --racine :
    ANCIEN-CADRE-FICHIERS <f>, ANCIEN-CADRE <v> (lignes des derives de corpus/norm et des autres dossiers couverts qui
    portent un trait ; la marque n'exempte qu'une ligne de corpus/norm ; asr, cues, minutes, run et images hors mesure),
    puis ANCIEN-CADRE-FICHIER <chemin> <n> par fichier touche, jamais son contenu. Code 0 si k = n > 0, t = 7 et, avec
    --racine, f >= 1 et v = 0 ; 1 sinon ; --python sans executable ou --racine absente : FAIL-AVEUGLE, code 2.
--refiltrer <id> --racine <contenu@> : rejoue sur claims/<id>.json deja ecrit les refus d'ancien cadre du code courant,
    sans appel modele ni renumerotation ; retire les verdicts des claims retires et les verdicts orphelins ; retire d'un
    verdict garde tout champ qui cite un trait (purgerAncienCadre, SOUTENU plafonne a INCERTAIN) ; recalcule claimIds
    et notions des chapitres, sha256Sortie de leur run.json, et la densite. Tout est lu et controle avant la premiere
    ecriture ; claims produits sur d'autres cues (run.json sha256Entree different) : FAIL-AVEUGLE, code 2. run.json :
    empreintes d'origine gardees, bloc refiltre CUMULE en tableau, un element par passage (produitPar, sha256Code du
    code qui refiltre, sortie ou entree d'avant, retires ; claims : sha256Norm ; verdicts : fraisAvant, purges). La graine des verdicts n'est
    recalculee que si elle etait celle des claims d'avant ; sinon elle est gardee. Sortie : REFILTRE <id>
    claims=<a>-><b> retires=<n> verdicts=<a>-><b>[ purges=<k>][ PERIME] (verdicts=absent sans verdicts) ; rien a
    retirer, purger ni orphelin : REFILTRE <id> claims=<a>-><a> retires=0 (rien ecrit). Les claims refiltres restent
    perimes au sens de aJour (ils n'ont pas ete produits par le code et le patron courants) : ne jamais les rejouer par
    --etape claims ni tout, qui rappellerait le modele (critere 29) ; suite : --etape notions --id tous (code seul),
    puis --corpus-md.
--empreintes <racine> : table | chemin | sha256 | de CORPUS.md ; FICHIERS <n> (lignes de la table), puis ECART <chemin>
    par fichier different, absent, hors racine, ou present sous un dossier couvert sans ligne dans la table.
--empreinte-globale <racine> <sous-dossier> : 64 hex = sha256 des lignes "<chemin>  <sha256>\\n" triees par octets.
--corpus-md <racine> : ecrit CORPUS.md (titre, table, ## Part du cadre par fiches.mjs --part-cadre, ## Empreintes globales).
--non-vacuite <racine> <cibles.json> : IDS <n> (videos servi: true), puis UNE ligne MANQUE <id> <famille,...> par id
    (norm minutes cues chapitres claims verdicts : absent, vide ou tableau principal vide), puis MANQUE <slug> notions
    par module d'une video principale servie de corpus/MANIFESTE.json sans notion active (ou MANQUE corpus/MANIFESTE.json
    manifeste si le manifeste manque).
--schemas <racine> : chaque derive contre schemas/<famille>.schema.json du dossier de l'outil (lib/schema.mjs,
    sous-ensemble ferme) ; FICHIERS <n>, puis INVALIDE <chemin> <premier motif> [(+k autres)], une ligne par fichier.
--part-cadre <racine> : relaie fiches.mjs --part-cadre (sortie et code).
--registre <racine> <a-verifier.md> : une ligne AV a huit colonnes par claim final DIVERGENT (et par PISTE-NON-FR de
    verifier-citations.mjs --pistes), cle = localisateur vimeo:<id> m:ss (ou vimeo:<id> piste), sans doublon, numerotee
    apres le dernier AV ; AJOUTS <n>.
--etape <chapitres|claims|verdicts|notions|satellites|tout> --id <id|tous> --racine <contenu@> --modeles <modeles.json>
    [--vols 1..4, defaut 2 ; parallele entre videos, l'etape notions serialisee par module] : SAUTE <n> puis
    SAUTE-ID <etape> <id> (run.json a jour ; chapitres : patron, cues, modele, code ; claims : les memes, l'empreinte
    des chapitres et celle de norm.md ; verdicts : patron, claims et cues, code, bSource modele, contre-epreuve pleine, modele servi ;
    notions : cues, claims, verdicts, code, reprises du module ; satellites : chapitres, code), puis FAIT|ECHEC
    <etape> <id> (REJOUE verdicts <id> contre-epreuve incomplete avant l'unique rejeu d'une contre-epreuve non
    pleine), puis ETAPES faites=<a> echecs=<b> sautees=<n>. Jamais --resume. Une etape rejouee rejoue les suivantes du
    meme id. Un echec : FAIL-AVEUGLE, code 2.
    claims : exige chapitres/<id>.json ; UN appel modele PAR CHAPITRE, dans l'ordre, sequentiel, identifiant d'appel
    <id>:<chapitre> dans appels.tsv ; message = videoId, index et titre du chapitre, slug du module, cues anchorables
    cueDebut..cueFin,
    jusqu'a 3 cues de contexte avant et apres marques NON anchorables, une cue marquee de norm.md suivie de
    [ancien cadre : non anchorable], bloc notions (slugs des notions actives du module lus fichier par fichier dans
    notions/*.json hors celui de la video produite, puis ceux des chapitres precedents de la video ; jamais le slug du
    module ni un slug qui porte un trait). Refus traces dans failli-faux : ancre, longueur, enum ou notion ; ancre hors
    chapitre ; ancien cadre (cue marquee de norm.md dans cueIndex..cueFin, ou trait de lib/commun.mjs dans verbatim,
    texte, notion ou libelleNotion ; norm.md desaligne des cues : l'etape echoue) ; notion egale au slug du module. Un
    claim garde que le modele dit abandonne est trace. libelleNotion garde s'il est une suite de 1 a 8 mots du verbatim (casse et ponctuation libres,
    accents gardes) a la premiere occurrence de sa notion dans la video, sinon retire et trace (chaine vide = aucun
    libelle, la cle reste absente des claims). Fusion triee par cue,
    identifiants <id>-cNNN. Ecrit preuves/02/densite/<id>.tsv (chapitre, debutMs, finMs, claims, claims_par_minute).
    A jour : patron, cues, modele, code, empreinte des chapitres (index, bornes, titre ; jamais claimIds ni notions) et
    empreinte de norm.md (sha256Norm du run.json).
--abri <racine> : relit corpus/MANIFESTE.json (cle abri : dossier local des bruts, chemins relatifs a abri) et
    recalcule par blocs le sha256 de chaque brut declare : rendu, asr, brut de chaque piste temoin, brut de chaque
    entree lexicale. ABRI-FICHIERS n (bruts relus), puis ABRI-ECART <id> <quoi> (empreinte differente) et
    ABRI-ABSENT <id> <quoi> (brut non declare, chemin hors de l'abri, ou fichier introuvable ; rendu null d'un id
    servi), <quoi> = rendu | asr | temoin.<k> | lexical.<k> (k = rang dans pistes ou lexical), puis
    ASR-INVALIDE <id> (asr.json de l'abri illisible ou hors schemas/asr.schema.json, meme juge que l'ingestion ;
    attendu 0), ASR-ENTREE-ECART <id> (sha256Entree de l'asr.json de l'abri absent ou different de rendu.sha256). Manifeste
    absent, cle abri absente ou non absolue, dossier abri absent : FAIL-AVEUGLE, code 2. Un ecart est une mesure : code 0.
--densite <racine> : lit preuves/02/densite/*.tsv ; CHAPITRES n (lignes de tous les fichiers), puis
    DENSITE-BASSE <id> <chapitre> <claims_par_minute> par chapitre sous 0,5 claim par minute (recalcule depuis claims,
    debutMs et finMs). Dossier absent, en-tete inattendu ou ligne mal formee : FAIL-AVEUGLE, code 2.
--appels <racine> : lit preuves/02/appels.tsv (une ligne TENTE ecrite AVANT chaque appel, puis une ligne d'issue) ;
    APPELS-TENTES n / APPELS-OK n / APPELS-ECHEC n, sur les seules etapes de production (chapitres, claims, verdicts ;
    une ligne sonde ou d'une autre etape ne compte nulle part, revue V2-m4) ; le total tente est le compte de REGLES §4,
    jamais les run.json. Puis APPELS-ATTENDUS n : minimum d'appels reussis qui a pu produire ce qui existe (par id : 1
    si chapitres/<id>.json, + 1 par chapitre si claims/<id>.json, + 1 si verdicts/<id>.json). claims/<id>.json sans
    chapitres/<id>.json : FAIL-AVEUGLE, code 2.
--temoin : CORPUS.md fabrique puis fichier altere ; ROUGE pipeline <motif>, code 1.
--contrat : ce texte, code 0.
Codes : 0 mesure ou production faite ; 1 temoin rouge ou --verifier incomplet ; 2 FAIL-AVEUGLE <motif> sur stderr.
`;

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = 'pipeline.mjs';
export const COUVERTS = [
  'corpus',
  'chapitres',
  'satellites',
  'claims',
  'verdicts',
  'notions',
  'captures',
  'plaques',
  'prop-firms',
  'banques',
];
export const COUCHES = [
  'enseignable',
  'contextuel-jete',
  'correction-en-direct-avant',
  'correction-en-direct-apres',
];
const sortir = (L, code = 0) => {
  if (L.length) process.stdout.write(L.join('\n') + '\n');
  process.exitCode = code;
};
const relayer = (outil, argv, o = {}) =>
  spawnSync(process.execPath, [join(ICI, outil), ...argv], {
    encoding: 'utf8',
    maxBuffer: 64 << 20,
    ...o,
  });
const derives = (racine, fam) =>
  listerFichiers(racine, fam).filter(
    (f) => new RegExp(`^${fam}/[^/]+\\.json$`).test(f) && !f.endsWith('.run.json'),
  );
/** sha256 d'un fichier par blocs (aucun plafond de taille). */
export function shaFichier(p) {
  const h = createHash('sha256');
  const fd = openSync(p, 'r');
  const b = Buffer.alloc(1 << 20);
  try {
    for (let n; (n = readSync(fd, b, 0, b.length, null)) > 0; ) h.update(b.subarray(0, n));
  } finally {
    closeSync(fd);
  }
  return h.digest('hex');
}
const shaSi = (p) => (existsSync(p) ? shaFichier(p) : null);

// ---------------------------------------------------------------- empreintes
export function lireTable(racine) {
  const p = join(racine, 'CORPUS.md');
  if (!existsSync(p)) aveugle(`CORPUS.md absent : ${p}`);
  return readFileSync(p, 'utf8')
    .split(/\r?\n/)
    .map((l) => /^\|\s*([^|]*?)\s*\|\s*([0-9a-f]{64})\s*\|\s*$/.exec(l))
    .filter(Boolean)
    .map((m) => ({ chemin: m[1], sha: m[2] }));
}
export function ecartsEmpreintes(racine) {
  const table = lireTable(racine);
  const vus = new Set(table.map((t) => t.chemin));
  const ecarts = table
    .filter(({ chemin, sha }) => {
      const p = join(racine, chemin);
      const dehors =
        !chemin || isAbsolute(chemin) || normalize(chemin).split(/[\\/]/).includes('..');
      return dehors || !existsSync(p) || !statSync(p).isFile() || shaFichier(p) !== sha;
    })
    .map((t) => t.chemin);
  for (const d of COUVERTS)
    for (const f of listerFichiers(racine, d)) if (!vus.has(f)) ecarts.push(f);
  return { fichiers: table.length, ecarts };
}
export function empreinteGlobale(racine, sd) {
  if (!existsSync(join(racine, sd)) || !statSync(join(racine, sd)).isDirectory()) return null;
  const L = listerFichiers(racine, sd).map((f) => `${f}  ${shaFichier(join(racine, f))}\n`);
  return sha256Texte(L.sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))).join(''));
}
export function texteCorpusMd(racine, partCadre) {
  const L = ['# CORPUS (contenu@)', '', '| chemin relatif | sha256 |', '|---|---|'];
  for (const d of COUVERTS) {
    for (const f of listerFichiers(racine, d)) {
      if (/[|\r\n]/.test(f)) aveugle(`chemin inscriptible dans aucune table : ${f}`);
      L.push(`| ${f} | ${shaFichier(join(racine, f))} |`);
    }
  }
  L.push(
    '',
    '## Part du cadre',
    '',
    ...partCadre.trim().split(/\r?\n/),
    '',
    '## Empreintes globales',
    '',
  );
  for (const sd of ['corpus', 'captures']) {
    const h = empreinteGlobale(racine, sd);
    if (!h) aveugle(`sous-dossier absent : ${sd}`);
    L.push(`${sd}@ = ${h}`);
  }
  return L.join('\n') + '\n';
}

// ---------------------------------------------------------------- non-vacuite
export const FAMILLES = [
  ['norm', 'corpus/norm/%.norm.md', null],
  ['minutes', 'corpus/norm/%.minutes.md', null],
  ['cues', 'corpus/norm/%.cues.json', 'cues'],
  ['chapitres', 'chapitres/%.json', 'chapitres'],
  ['claims', 'claims/%.json', 'claims'],
  ['verdicts', 'verdicts/%.json', 'verdicts'],
];
function vide(p, cle) {
  // One descriptor for the type check and the read: the file checked is the file read.
  let fd;
  try {
    fd = openSync(p, 'r');
  } catch (e) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(e.code)) return true;
    throw e;
  }
  let brut;
  try {
    if (!fstatSync(fd).isFile()) return true;
    brut = readFileSync(fd, 'utf8');
  } finally {
    closeSync(fd);
  }
  const t = brut.replace(/^﻿/, '');
  if (!cle) return !t.trim();
  try {
    const d = JSON.parse(t);
    return !Array.isArray(d[cle]) || d[cle].length === 0;
  } catch {
    return true;
  }
}
export function nonVacuite(racine, cibles) {
  if (!Array.isArray(cibles.videos)) aveugle('cibles.json sans tableau videos');
  const servis = cibles.videos.filter((v) => v.servi === true);
  const L = [`IDS ${servis.length}`];
  for (const v of servis) {
    const manque = FAMILLES.filter(([, g, cle]) =>
      vide(join(racine, g.replaceAll('%', v.id)), cle),
    ).map(([f]) => f);
    if (manque.length) L.push(`MANQUE ${v.id} ${manque.join(',')}`);
  }
  const pm = join(racine, 'corpus', 'MANIFESTE.json');
  if (!existsSync(pm)) return [...L, 'MANQUE corpus/MANIFESTE.json manifeste'];
  const modules = new Set(
    Object.values(lireJson(pm).ids || {})
      .filter((e) => e.servi === true && e.role === 'principale' && e.module)
      .map((e) => e.module),
  );
  const actifs = new Set();
  for (const f of derives(racine, 'notions')) {
    try {
      const d = JSON.parse(readFileSync(join(racine, f), 'utf8'));
      if ((d.notions || []).some((x) => x.statut === 'active')) actifs.add(d.module);
    } catch {
      /* un notions illisible ne porte aucune notion active */
    }
  }
  return [
    ...L,
    ...[...modules]
      .sort()
      .filter((m) => !actifs.has(m))
      .map((m) => `MANQUE ${m} notions`),
  ];
}

// ---------------------------------------------------------------- schemas
export const FAMILLES_SCHEMA = [
  [/^corpus\/MANIFESTE\.json$/, 'manifeste'],
  [/^corpus\/norm\/[^/]+\.asr\.json$/, 'asr'],
  [/^corpus\/norm\/[^/]+\.cues\.json$/, 'cues'],
  [/^chapitres\/[^/]+\.json$/, 'chapitres'],
  [/^satellites\/[^/]+\.json$/, 'satellites'],
  [/^claims\/[^/]+\.json$/, 'claims'],
  [/^verdicts\/[^/]+\.json$/, 'verdicts'],
  [/^notions\/[^/]+\.json$/, 'notions'],
  [/^banques\/(questions|tests)\/[^/]+\.json$/, 'banque'],
  [/^banques\/remarques-eliott\.json$/, 'remarques'],
  [/^banques\/repli-ia\.json$/, 'repli-ia'],
  [/^captures\/captures\.json$/, 'captures'],
  [/^plaques\/plaques\.json$/, 'plaques'],
];
export function validerSchemas(racine, dossierSchemas = join(ICI, 'schemas')) {
  const cache = new Map();
  const L = [];
  let n = 0;
  for (const f of listerFichiers(racine)) {
    const fam = !f.endsWith('.run.json') && FAMILLES_SCHEMA.find(([re]) => re.test(f));
    if (!fam) continue;
    const ps = join(dossierSchemas, `${fam[1]}.schema.json`);
    if (!cache.has(ps)) {
      if (!existsSync(ps)) aveugle(`schema absent pour la famille ${fam[1]} : ${ps}`);
      cache.set(ps, lireJson(ps));
    }
    n++;
    let err;
    try {
      err = validerDocument(
        cache.get(ps),
        JSON.parse(readFileSync(join(racine, f), 'utf8').replace(/^﻿/, '')),
      );
    } catch (e) {
      if (e instanceof SchemaCasse) aveugle(`schema casse ${fam[1]} : ${e.message}`);
      err = ['json-illisible'];
    }
    if (err.length)
      L.push(`INVALIDE ${f} ${err[0]}${err.length > 1 ? ` (+${err.length - 1} autres)` : ''}`);
  }
  return [`FICHIERS ${n}`, ...L];
}

// ---------------------------------------------------------------- appels
// Les etapes qui appellent un modele pour produire une sortie ; rien d'autre ne compte.
export const ETAPES_PRODUCTION = ['chapitres', 'claims', 'verdicts'];
/** Compteur des appels modele, lu dans le journal que lib/modele.mjs ecrit avant et apres chaque appel. */
export function compterAppels(racine) {
  const p = cheminAppels(racine);
  if (!existsSync(p)) aveugle(`journal des appels absent : ${p}`);
  const lignes = readFileSync(p, 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .map((l) => l.split('\t'));
  // Une ligne sonde (ou d'une autre etape) que la session ecrirait elle-meme ne releve plus ni les reussis,
  // ni les attendus, ni la marge des tentes (residu de R3-M6).
  const issues = lignes.filter((c) => ETAPES_PRODUCTION.includes(c[1])).map((c) => c[c.length - 1]);
  const tentes = issues.filter((x) => x === 'TENTE').length;
  const ok = issues.filter((x) => x === 'OK').length;
  return [
    `APPELS-TENTES ${tentes}`,
    `APPELS-OK ${ok}`,
    `APPELS-ECHEC ${issues.length - tentes - ok}`,
    `APPELS-ATTENDUS ${appelsAttendus(racine)}`,
  ];
}
/**
 * Minimum d'appels REUSSIS qui a pu produire ce qui existe (plus aucun total annonce) : par
 * identifiant, 1 si chapitres/<id>.json, + 1 par chapitre si claims/<id>.json, + 1 si verdicts/<id>.json ; notions et
 * satellites n'appellent aucun modele. claims sans chapitres : le compte est incalculable, FAIL-AVEUGLE.
 */
export function appelsAttendus(racine) {
  const ids = (famille) => {
    const d = join(racine, famille);
    return existsSync(d)
      ? readdirSync(d)
          .filter((x) => x.endsWith('.json') && !x.endsWith('.run.json'))
          .map((x) => x.slice(0, -5))
      : [];
  };
  let n = ids('chapitres').length + ids('verdicts').length;
  for (const id of ids('claims')) {
    const pc = join(racine, 'chapitres', `${id}.json`);
    if (!existsSync(pc))
      aveugle(`claims/${id}.json sans chapitres/${id}.json : appels attendus incalculables`);
    const ch = lireJson(pc);
    if (!Array.isArray(ch?.chapitres)) aveugle(`schema chapitres casse : chapitres/${id}.json`);
    n += ch.chapitres.length;
  }
  return n;
}

// ---------------------------------------------------------------- registre
const tempsCourt = (ms) => fmtTemps(Math.floor(ms / 1000) * 1000).replace(/^0(\d:)/, '$1');
const sur = (s) => String(s).replace(/[^A-Za-z0-9._-]/g, '');
export const dateParis = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(new Date());
export function cellule(s) {
  const c = String(s)
    .replace(/[\r\n]+/g, ' ')
    .replace(/(?<!\\)\|/g, '\\|')
    .trim();
  if (c.length > 220) throw new Error(`cellule de ${c.length} caracteres`);
  return c;
}
export function clesRegistre(texte) {
  const cles = new Set(
    [...texte.matchAll(/vimeo:(\d+) ((?:\d+:)?\d{1,2}:\d{2})/g)].map(
      (m) => `${m[1]}@${parseTemps(m[2])}`,
    ),
  );
  for (const m of texte.matchAll(/vimeo:(\d+) piste/g)) cles.add(`${m[1]}@piste`);
  // Un claim DIVERGENT se reconnait par son identifiant : deux claims de la meme seconde font deux entrees.
  for (const m of texte.matchAll(/Claim ([0-9]+-c[0-9]{3,})/g)) cles.add(`claim:${m[1]}`);
  return cles;
}
export function entreesRegistre(racine, pisteNonFr = []) {
  const out = [];
  for (const f of derives(racine, 'verdicts')) {
    const vd = lireJson(join(racine, f));
    const id = sur(vd.videoId);
    const div = (vd.verdicts || []).filter((v) => v.final === 'DIVERGENT');
    if (!div.length) continue;
    const pc = join(racine, 'claims', `${id}.json`);
    const pq = join(racine, 'corpus', 'norm', `${id}.cues.json`);
    if (!existsSync(pc) || !existsSync(pq)) aveugle(`claims ou cues absents pour ${id}`);
    const claims = new Map((lireJson(pc).claims || []).map((c) => [c.id, c]));
    const cues = lireCues(pq);
    for (const v of div) {
      const c = claims.get(v.claimId);
      if (!c || !cues[c.cueIndex]) aveugle(`claim DIVERGENT sans ancre : ${v.claimId}`);
      const ms = Math.floor(cues[c.cueIndex].debutMs / 1000) * 1000;
      out.push({
        cle: `claim:${sur(v.claimId)}`,
        etiquette: 'claim-divergent',
        origine: `phase 02, pipeline.mjs --registre, verdicts/${id}.json`,
        question: `Claim ${sur(v.claimId)} a vimeo:${id} ${tempsCourt(ms)} (type ${sur(c.type)}, cadre ${sur(c.cadre)}) juge DIVERGENT par la double verification : quelle lecture fait foi ?`,
        defaut:
          "Le claim reste hors des notions, des fiches et des banques tant qu'Eliott n'a pas tranche.",
      });
    }
  }
  for (const id of pisteNonFr.map(sur)) {
    out.push({
      cle: `${id}@piste`,
      etiquette: 'piste-non-fr',
      origine: 'phase 02, verifier-citations.mjs --pistes',
      question: `Piste de reference mesuree hors francais (vimeo:${id} piste) : quelle piste fait foi ?`,
      defaut:
        "La video reste hors du corpus servi et sa piste de reference se refait en ASR local tant qu'Eliott n'a pas tranche.",
    });
  }
  return out;
}
export function ajouterRegistre(cheminAv, entrees, date = dateParis()) {
  const brut = readFileSync(cheminAv, 'utf8');
  const lignes = brut.split(/\r?\n/);
  const cles = clesRegistre(brut);
  let max = Math.max(0, ...[...brut.matchAll(/AV-(\d+)/g)].map((m) => Number(m[1])));
  const neuves = [];
  for (const e of entrees) {
    if (cles.has(e.cle)) continue;
    cles.add(e.cle);
    const av = `AV-${String(++max).padStart(3, '0')}`;
    neuves.push(
      `| ${[av, e.question, e.origine, e.etiquette, e.defaut, 'OUVERT', date, 'aucune'].map(cellule).join(' | ')} |`,
    );
  }
  if (!neuves.length) return 0;
  const k = lignes.findLastIndex((l) => /^\|\s*AV-\d+\s*\|/.test(l));
  if (k >= 0) lignes.splice(k + 1, 0, ...neuves);
  else {
    while (lignes.length && lignes[lignes.length - 1] === '') lignes.pop();
    lignes.push(...neuves, '');
  }
  writeFileSync(cheminAv, lignes.join(brut.includes('\r\n') ? '\r\n' : '\n'), 'utf8');
  return neuves.length;
}

// ---------------------------------------------------------------- etapes
export const ETAPES = ['chapitres', 'claims', 'verdicts', 'notions', 'satellites'];
const PATRON = {
  chapitres: 'chapitreur.md',
  claims: 'redacteur-claims.md',
  verdicts: 'verificateur-claims.md',
};
const SORTIE = {
  chapitres: 'chapitreur.sortie.schema.json',
  claims: 'redacteur.sortie.schema.json',
};
// Code qui produit chaque etape : un correctif de code rend la sortie perimee (la reprise
// sautait des claims produits avant un correctif, patron et entree inchanges). La liste des verdicts est celle de
// verifier-claims.mjs shaCode(), meme ordre, meme jointure.
export const CODE = {
  chapitres: [
    'pipeline.mjs',
    'lib/commun.mjs',
    'lib/modele.mjs',
    'schemas/chapitreur.sortie.schema.json',
  ],
  claims: [
    'pipeline.mjs',
    'lib/commun.mjs',
    'lib/modele.mjs',
    'schemas/redacteur.sortie.schema.json',
  ],
  // Liste ecrite par verifier-claims.mjs (shaCode) et relue ici : une seule source, schema de sortie de B compris.
  verdicts: CODE_VERDICTS,
  satellites: ['pipeline.mjs', 'lib/commun.mjs'],
  // Liste ecrite par fiches.mjs au run.json des notions et relue ici : une seule source.
  notions: CODE_NOTIONS,
};
export function shaCode(etape, outils = ICI) {
  return empreinteCode(outils, CODE[etape]);
}
/** Vrai si la sortie existe et que son run.json porte les empreintes courantes (patron, entree, modele, code). */
export function aJour(etape, id, { racine, outils = ICI, modele }) {
  let run;
  try {
    run = JSON.parse(readFileSync(join(racine, etape, `${id}.run.json`), 'utf8'));
  } catch {
    return false;
  }
  if (!existsSync(join(racine, etape, `${id}.json`))) return false;
  const cues = shaSi(join(racine, 'corpus', 'norm', `${id}.cues.json`));
  const pc = join(racine, 'claims', `${id}.json`);
  const patron = PATRON[etape] ? shaSi(join(outils, 'patrons', PATRON[etape])) : null;
  if (etape === 'chapitres' || etape === 'claims') {
    const base =
      run.etape === etape &&
      !!patron &&
      !!cues &&
      run.sha256Patron === patron &&
      run.sha256Entree === cues &&
      run.modele === modele &&
      run.sha256Code === shaCode(etape, outils);
    if (!base || etape === 'chapitres') return base;
    // Les marques de l'ancien cadre vivent dans norm.md : une marque changee rend les claims perimes, jamais les chapitres
    // (le test dans la base commune rendait les chapitres perimes a jamais).
    if (run.sha256Norm !== shaSi(join(racine, 'corpus', 'norm', `${id}.norm.md`))) return false;
    // Les claims se lisent chapitre par chapitre : des bornes ou un titre changes les rendent perimes (WP1b).
    let chap;
    try {
      chap = JSON.parse(
        readFileSync(join(racine, 'chapitres', `${id}.json`), 'utf8').replace(/^﻿/, ''),
      );
    } catch {
      return false;
    }
    return (
      typeof run.sha256Chapitres === 'string' && run.sha256Chapitres === empreinteChapitres(chap)
    );
  }
  if (etape === 'verdicts') {
    if (!existsSync(pc) || !cues) return false;
    const graine = sha256Texte(
      readFileSync(pc, 'utf8') +
        readFileSync(join(racine, 'corpus', 'norm', `${id}.cues.json`), 'utf8'),
    );
    return (
      run.bSource === 'modele' &&
      !!patron &&
      run.sha256Patron === patron &&
      run.sha256Entree === graine &&
      run.sha256Code === shaCode('verdicts', outils) &&
      run.contreEpreuvePleine === true &&
      String(run.modeleServi || '')
        .split(',')
        .includes(modele)
    );
  }
  if (etape === 'notions') {
    return (
      !!cues &&
      run.sha256Cues === cues &&
      run.sha256Claims === shaSi(pc) &&
      run.sha256Verdicts === shaSi(join(racine, 'verdicts', `${id}.json`)) &&
      // Code et reprises du module : un correctif de fiches.mjs ou une autre video du module qui change
      // le libelle ou le cadre repris rend la sortie perimee.
      run.sha256Code === shaCode('notions', outils) &&
      run.sha256Reprises === empreinteReprises(racine, id, moduleDe(racine, id) ?? '')
    );
  }
  const chap = shaSi(join(racine, 'chapitres', `${id}.json`));
  return !!chap && run.sha256Entree === chap && run.sha256Code === shaCode('satellites', outils);
}
/** Plan : par id, les etapes a jouer ; une etape jouee rejoue les suivantes du meme id. */
export function planifier(etape, ids, manifeste, ctx) {
  const plan = [];
  const sautes = [];
  for (const id of ids) {
    const role = manifeste.ids?.[id]?.role;
    const chaine = [];
    // Une etape demandee rejoue les suivantes du meme id (contrat : seul « tout » chainait).
    const suite = etape === 'tout' ? ETAPES : ETAPES.slice(ETAPES.indexOf(etape));
    for (const e of suite.filter((x) => x !== 'satellites' || role === 'satellite')) {
      if (!chaine.length && aJour(e, id, ctx)) sautes.push(`${e} ${id}`);
      else chaine.push(e);
    }
    if (chaine.length) plan.push({ id, chaine });
  }
  return { plan, sautes };
}
const nbMots = (s) =>
  String(s || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
/** Claims et notions de chaque chapitre ; la notion porte l'identifiant complet <module>.<slug> (jointure sans ambiguite). */
export function remplirChapitres(chap, claims, module) {
  if (!module) throw new Error(`module absent du manifeste pour les chapitres de ${chap.videoId}`);
  for (const c of chap.chapitres) {
    const dedans = claims.claims.filter((k) => k.cueIndex >= c.cueDebut && k.cueIndex <= c.cueFin);
    c.claimIds = dedans.map((k) => k.id);
    c.notions = [...new Set(dedans.map((k) => slug(k.notion)).filter(Boolean))].map(
      (s) => `${module}.${s}`,
    );
  }
  return chap;
}
/** sha256 lu par blocs de 1 Mo : un rendu de plusieurs Go depasse la taille d'un Buffer lu d'un coup. */
function sha256Blocs(p) {
  const h = createHash('sha256');
  const fd = openSync(p, 'r');
  const b = Buffer.allocUnsafe(1 << 20);
  try {
    let n;
    while ((n = readSync(fd, b, 0, b.length, null)) > 0)
      h.update(n === b.length ? b : b.subarray(0, n));
  } finally {
    closeSync(fd);
  }
  return h.digest('hex');
}

/**
 * Bruts a l'abri, verifies par empreinte : chaque brut declare au manifeste est relu dans l'abri
 * local et compare a son sha256 ; l'ASR doit avoir ete produite sur le rendu du manifeste (sha256Entree).
 */
export function controlerAbri(racine) {
  const pm = join(racine, 'corpus', 'MANIFESTE.json');
  if (!existsSync(pm)) aveugle(`abri : manifeste absent : corpus/MANIFESTE.json`);
  const man = lireJson(pm);
  if (!man || typeof man.abri !== 'string' || !man.abri)
    aveugle('abri : cle abri absente du manifeste');
  if (!isAbsolute(man.abri)) aveugle(`abri : cle abri non absolue : ${man.abri}`);
  if (!existsSync(man.abri) || !statSync(man.abri).isDirectory())
    aveugle(`abri : dossier abri absent : ${man.abri}`);
  // L'asr.json de l'abri est juge par le meme schema que l'ingestion (normaliser.mjs).
  const pAsr = join(ICI, 'schemas', 'asr.schema.json');
  if (!existsSync(pAsr)) aveugle(`abri : schema absent : ${pAsr}`);
  const sAsr = lireJson(pAsr);
  const asrHorsSchema = (d) => {
    try {
      return validerDocument(sAsr, d).length > 0;
    } catch (x) {
      if (x instanceof SchemaCasse) aveugle(`abri : schema casse asr : ${x.message}`);
      throw x;
    }
  };
  const L = [];
  let n = 0;
  const relire = (id, quoi, e) => {
    const ko = () => (L.push(`ABRI-ABSENT ${id} ${quoi}`), null);
    if (!e || typeof e.fichier !== 'string' || !e.fichier || typeof e.sha256 !== 'string')
      return ko();
    // Un chemin absolu ou qui remonte hors de l'abri n'est jamais lu.
    if (isAbsolute(e.fichier) || normalize(e.fichier).split(/[\\/]/)[0] === '..') return ko();
    const p = join(man.abri, e.fichier);
    if (!existsSync(p) || !statSync(p).isFile()) return ko();
    n++;
    if (sha256Blocs(p) !== e.sha256) L.push(`ABRI-ECART ${id} ${quoi}`);
    return p;
  };
  for (const id of Object.keys(man.ids || {}).sort()) {
    const e = man.ids[id] || {};
    if (e.rendu) relire(id, 'rendu', e.rendu);
    else if (e.servi) L.push(`ABRI-ABSENT ${id} rendu`);
    if (e.asr) {
      const p = relire(id, 'asr', e.asr);
      if (p) {
        let d = null;
        try {
          d = JSON.parse(readFileSync(p, 'utf8'));
        } catch {
          d = null;
        }
        if (!d || asrHorsSchema(d)) L.push(`ASR-INVALIDE ${id}`);
        if (!d || typeof d.sha256Entree !== 'string' || d.sha256Entree !== e.rendu?.sha256)
          L.push(`ASR-ENTREE-ECART ${id}`);
      }
    }
    (Array.isArray(e.pistes) ? e.pistes : []).forEach((x, k) => {
      if (x?.role === 'temoin') relire(id, `temoin.${k}`, x.brut);
    });
    (Array.isArray(e.lexical) ? e.lexical : []).forEach((x, k) =>
      relire(id, `lexical.${k}`, x?.brut),
    );
  }
  return [`ABRI-FICHIERS ${n}`, ...L];
}

/** Module d'une video, lu dans corpus/MANIFESTE.json ; null si absent. */
const moduleDe = (racine, id) => {
  const pm = join(racine, 'corpus', 'MANIFESTE.json');
  return existsSync(pm) ? lireJson(pm).ids?.[id]?.module || null : null;
};
/** Reecrit sha256Sortie du run.json d'une sortie modifiee apres coup (chapitres perimes par claims). */
function rafraichirRun(dossierFamille, id, fichier) {
  const pr = join(dossierFamille, `${id}.run.json`);
  if (!existsSync(pr)) return;
  const run = lireJson(pr);
  run.sha256Sortie = shaFichier(fichier);
  ecrireJson(pr, run);
}
export function controlerChapitres(brut, cues) {
  if (!Array.isArray(brut) || !brut.length || brut.length > 25)
    return ['nombre de chapitres hors 1..25'];
  const e = [];
  brut.forEach((c, k) => {
    const n = `chapitre ${k + 1}`;
    if (
      !(
        Number.isInteger(c.cueDebut) &&
        Number.isInteger(c.cueFin) &&
        c.cueDebut >= 0 &&
        c.cueDebut <= c.cueFin &&
        c.cueFin < cues.length
      )
    )
      return e.push(`${n} index hors cues`);
    if (c.cueDebut !== (k === 0 ? 0 : brut[k - 1].cueFin + 1)) e.push(`${n} non contigu`);
    if (k === brut.length - 1 && c.cueFin !== cues.length - 1)
      e.push('dernier chapitre avant le dernier cue');
    if (brut.length > 1 && cues[c.cueFin].finMs - cues[c.cueDebut].debutMs < 90000)
      e.push(`${n} de moins de 90 s`);
    if (!COUCHES.includes(c.couche)) e.push(`${n} couche inconnue`);
    // Un seul juge des titres, celui de la porte (verifier-citations --titres), des la generation : decision D27,
    // reecriture permise, mots de sens dits ensemble dans le chapitre, reunis en premiere moitie, sans tic ; decision F1,
    // la longueur aussi (j.long, au compte de mots() : une elision compte deux mots), jamais un compte aux espaces.
    const textes = new Map();
    for (let i = c.cueDebut; i <= c.cueFin; i++) textes.set(i, cues[i].texte);
    const j = jugerTitre(c.titre, textes, c.cueDebut, c.cueFin);
    if (j.long) e.push(`${n} titre vide ou de plus de ${MOTS_TITRE_MAX} mots`);
    if (!j.dit) e.push(`${n} titre hors de ses mots`);
    if (j.tard) e.push(`${n} titre dit en seconde moitie`);
    if (j.tics.length) e.push(`${n} titre avec un tic de l'oral (${j.tics.join(', ')})`);
  });
  return e;
}
export const controlerClaim = (c, n) =>
  Number.isInteger(c.cueIndex) &&
  Number.isInteger(c.cueFin) &&
  c.cueIndex >= 0 &&
  c.cueFin >= c.cueIndex &&
  c.cueFin < n &&
  nbMots(c.verbatim) > 0 &&
  nbMots(c.verbatim) <= 40 &&
  nbMots(c.texte) > 0 &&
  nbMots(c.texte) <= 40 &&
  ['FAIT', 'CADRE', 'OPINION', 'CONSIGNE', 'BIOGRAPHIE'].includes(c.type) &&
  ['biais', 'technique', 'autre'].includes(c.cadre) &&
  ['SUR', 'INCERTAIN', 'LAPSUS'].includes(c.confiance) &&
  typeof c.notion === 'string' &&
  !!slug(c.notion);
const listeSortie = (s) => {
  const l = Array.isArray(s) ? s : s?.claims;
  return Array.isArray(l) ? l : [];
};
/**
 * Motif de refus d'un claim propose, ou null s'il est garde. bornes = [cueDebut, cueFin] du chapitre de l'appel ;
 * module = slug du module de la video : une notion egale au module est un fourre-tout.
 */
export function motifRefus(c, nCues, { module = null, bornes = null, marquees } = {}) {
  if (!c || typeof c !== 'object' || !controlerClaim(c, nCues))
    return 'ancre, longueur, enum ou notion';
  if (bornes && (c.cueIndex < bornes[0] || c.cueFin > bornes[1]))
    return `hors chapitre (cues ${bornes[0]} a ${bornes[1]})`;
  const cadre = motifAncienCadre(c, marquees);
  if (cadre) return cadre;
  if (module && slug(c.notion) === slug(module)) return 'notion egale au module';
  return null;
}
/**
 * Cues qui enoncent l'ancien cadre : ligne k de norm.md = cue k (normaliser.mjs), la marque dit lesquelles. Rend
 * l'ensemble des index marques, ou null si norm.md et les cues ne sont pas alignes : jamais un ensemble vide
 * silencieux, un garde desaligne serait desarme.
 */
export function cuesMarquees(texteNorm, n) {
  const L = String(texteNorm).replace(/^﻿/, '').split(/\r?\n/);
  if (L[L.length - 1] === '') L.pop();
  if (L.length !== n) return null;
  return new Set(L.flatMap((l, k) => (l.includes(MARQUE_ABANDON) ? [k] : [])));
}
/**
 * Motif de refus d'ancien cadre, ou null : une cue marquee dans cueIndex..cueFin, ou un trait dans un champ ecrit
 * (verbatim, texte, notion en slug, libelleNotion). Sans ensemble de marques, erreur : un oubli de branchement ne
 * desarme jamais le refus.
 */
export function motifAncienCadre(c, marquees) {
  if (!(marquees instanceof Set)) throw new Error('motifAncienCadre : marquees (Set) exige');
  // Une ancre illisible sauterait la boucle sans bruit (k <= undefined est faux) : elle refuse.
  const fin = c.cueFin ?? c.cueIndex;
  if (!Number.isInteger(c.cueIndex) || !Number.isInteger(fin) || fin < c.cueIndex)
    return 'ancien cadre : ancre illisible, marques non verifiables';
  for (let k = c.cueIndex; k <= fin; k++)
    if (marquees.has(k)) return `ancien cadre : cue ${k} marquee`;
  const champ = ['verbatim', 'texte', 'notion', 'libelleNotion'].find((f) =>
    porteAncienCadre(f === 'notion' ? slug(c.notion) : c[f]),
  );
  return champ ? `ancien cadre : trait dans ${champ}` : null;
}
/** Forme de comparaison d'un libelle : casse et ponctuation effacees, ACCENTS GARDES (contrat libelleNotion, M8-09). */
const formeLibelle = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\u2019'`]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/** Motif de retrait d'un libelleNotion propose, ou null s'il est garde (premiere = premiere occurrence de la notion). */
export function motifLibelle(c, premiere) {
  const l = typeof c.libelleNotion === 'string' ? formeLibelle(c.libelleNotion) : '';
  const n = nbMots(c.libelleNotion);
  if (!l || n < 1 || n > 8) return 'libelleNotion vide, non textuel ou de plus de 8 mots';
  if (!` ${formeLibelle(c.verbatim)} `.includes(` ${l} `))
    return 'libelleNotion hors verbatim (accents compris)';
  if (!premiere) return 'libelleNotion hors premiere occurrence de la notion';
  return null;
}
/** Claims gardes -> claims ecrits : tri par cue, identifiants <id>-cNNN, slug ASCII de la notion, libelle controle. */
function numeroter(gardes, id) {
  const vues = new Set();
  const retraits = [];
  const claims = gardes
    .sort((a, b) => a.cueIndex - b.cueIndex)
    .map((c, k) => {
      const claim = {
        id: `${id}-c${String(k + 1).padStart(3, '0')}`,
        cueIndex: c.cueIndex,
        cueFin: c.cueFin,
        verbatim: c.verbatim,
        texte: c.texte,
        type: c.type,
        notion: slug(c.notion),
        cadre: c.cadre,
        confiance: c.confiance,
        abandonne: c.abandonne === true,
      };
      // Le schema de sortie exige la cle (objets fermes) : chaine vide ou null = aucun libelle, sans retrait.
      if (
        c.libelleNotion !== undefined &&
        c.libelleNotion !== null &&
        String(c.libelleNotion).trim() !== ''
      ) {
        const m = motifLibelle(c, !vues.has(claim.notion));
        if (m) retraits.push({ id: claim.id, motif: m });
        else claim.libelleNotion = c.libelleNotion.trim();
      }
      vues.add(claim.notion);
      return claim;
    });
  return { claims, retraits };
}
/** Sortie du redacteur -> claims ecrits : le modele propose la notion, le code ecrit son slug ASCII (lib/commun.mjs). */
export function construireClaims(sortie, nCues, id, module = null, marquees) {
  const gardes = [];
  const refuses = [];
  const motifs = [];
  listeSortie(sortie).forEach((c, k) => {
    const m = motifRefus(c, nCues, { module, marquees });
    if (m) {
      refuses.push(k);
      motifs.push(m);
    } else gardes.push(c);
  });
  return { ...numeroter(gardes, id), refuses, motifs };
}
/**
 * Fusion des sorties d'une video extraite chapitre par chapitre (sorties[j] = sortie de l'appel du chapitre j) : un
 * claim dont cueIndex..cueFin sort de son chapitre est refuse ; puis tri, identifiants et libelles sur toute la video.
 */
export function fusionnerChapitres(sorties, chapitres, nCues, id, module = null, marquees) {
  const gardes = [];
  const refuses = [];
  chapitres.forEach((ch, j) =>
    listeSortie(sorties[j]).forEach((c, k) => {
      const m = motifRefus(c, nCues, { module, bornes: [ch.cueDebut, ch.cueFin], marquees });
      if (m) refuses.push({ chapitre: ch.index, k, motif: m });
      else gardes.push(c);
    }),
  );
  return { ...numeroter(gardes, id), refuses };
}
/** Cues de contexte montres avant et apres un chapitre, jamais anchorables. */
export const CONTEXTE = 3;
const ligneCue = (c) => `${c.i}\t${fmtTemps(c.debutMs)}\t${c.texte}`;
/** Cue marquee de l'ancien cadre : dite au modele (un conseil ; le refus, lui, vit dans motifAncienCadre). */
export const NON_ANCRABLE_CADRE = '[ancien cadre : non anchorable]';
/**
 * Message d'un appel du redacteur pour UN chapitre (fonction pure ; piege « perdu au milieu ») : videoId,
 * index et titre, cues anchorables cueDebut..cueFin, contexte NON anchorable, et les slugs deja connus du module ou
 * deja produits aux chapitres precedents, jamais le slug du module.
 */
export function messageChapitre({
  id,
  chapitre,
  cues,
  connues = [],
  produites = [],
  module = null,
  marquees = new Set(),
}) {
  const { index, cueDebut, cueFin, titre } = chapitre;
  const avant = cues.slice(Math.max(0, cueDebut - CONTEXTE), cueDebut);
  const apres = cues.slice(cueFin + 1, cueFin + 1 + CONTEXTE);
  const ligne = (c) => (marquees.has(c.i) ? `${ligneCue(c)}\t${NON_ANCRABLE_CADRE}` : ligneCue(c));
  const exclu = module ? slug(module) : null;
  const notions = [
    ...new Set([...connues, ...produites].map((s) => slug(s)).filter((s) => s && s !== exclu)),
  ].sort();
  const bornes = (l) => (l.length ? `cues ${l[0].i} a ${l[l.length - 1].i}` : 'aucun');
  return [
    `videoId: ${id}`,
    `chapitre: ${index}`,
    ...(exclu ? [`module: ${exclu}`] : []),
    `cues anchorables: ${cueDebut} a ${cueFin} (bloc cues) ; cueIndex et cueFin restent dans ces bornes`,
    `contexte NON anchorable : avant ${bornes(avant)}, apres ${bornes(apres)} (blocs contexte-avant et contexte-apres)`,
    '',
    envelopper('chapitre', String(titre ?? '').trim()),
    '',
    ...(avant.length ? [envelopper('contexte-avant', avant.map(ligne).join('\n')), ''] : []),
    envelopper(
      'cues',
      cues
        .slice(cueDebut, cueFin + 1)
        .map(ligne)
        .join('\n'),
    ),
    ...(apres.length ? ['', envelopper('contexte-apres', apres.map(ligne).join('\n'))] : []),
    '',
    envelopper('notions', notions.length ? notions.join('\n') : '(aucune)'),
  ].join('\n');
}
/**
 * Slugs des notions actives du module, lus fichier par fichier dans notions/*.json ; un fichier illisible est saute.
 * exclureId : la video en cours de production, dont les notions d'avant ne doivent pas etre reproposees au modele ; un
 * slug qui porte un trait de l'ancien cadre n'est jamais propose.
 */
export function notionsDuModule(racine, module, exclureId = null) {
  const out = new Set();
  for (const f of derives(racine, 'notions')) {
    if (exclureId !== null && f === `notions/${exclureId}.json`) continue;
    let d;
    try {
      d = JSON.parse(readFileSync(join(racine, f), 'utf8').replace(/^﻿/, ''));
    } catch {
      continue;
    }
    if (d?.module !== module || !Array.isArray(d.notions)) continue;
    for (const n of d.notions)
      if (
        n?.statut === 'active' &&
        typeof n.notionId === 'string' &&
        n.notionId.startsWith(`${module}.`) &&
        !porteAncienCadre(n.notionId)
      )
        out.add(n.notionId.slice(module.length + 1));
  }
  return [...out].sort();
}
/** Empreinte de ce que l'etape claims lit des chapitres (index, bornes, titre) ; claimIds et notions n'y entrent pas. */
export const empreinteChapitres = (chap) =>
  sha256Texte(
    JSON.stringify(
      (Array.isArray(chap?.chapitres) ? chap.chapitres : []).map((c) => [
        c.index,
        c.cueDebut,
        c.cueFin,
        String(c.titre ?? '').trim(),
      ]),
    ),
  );
// ---------------------------------------------------------------- densite
export const DENSITE_BASSE = 0.5;
export const ENTETE_DENSITE = 'chapitre\tdebutMs\tfinMs\tclaims\tclaims_par_minute';
const parMinute = (n, debutMs, finMs) => (n * 60000) / Math.max(1, finMs - debutMs);
/** Claims par chapitre (ancre cueIndex dans cueDebut..cueFin, comme remplirChapitres) et claims par minute. */
export function densiteChapitres(chap, claims) {
  const l = claims?.claims || [];
  return chap.chapitres.map((c) => {
    const n = l.filter((k) => k.cueIndex >= c.cueDebut && k.cueIndex <= c.cueFin).length;
    return {
      chapitre: c.index,
      debutMs: c.debutMs,
      finMs: c.finMs,
      claims: n,
      claimsParMinute: parMinute(n, c.debutMs, c.finMs).toFixed(2),
    };
  });
}
export const texteDensite = (rows) =>
  [
    ENTETE_DENSITE,
    ...rows.map((r) => [r.chapitre, r.debutMs, r.finMs, r.claims, r.claimsParMinute].join('\t')),
  ].join('\n') + '\n';
/** --densite : CHAPITRES n, puis DENSITE-BASSE <id> <chapitre> <valeur> sous DENSITE_BASSE (valeur recalculee). */
export function mesurerDensite(racine) {
  const d = join(racine, 'preuves', '02', 'densite');
  if (!existsSync(d) || !statSync(d).isDirectory()) aveugle(`dossier des densites absent : ${d}`);
  let n = 0;
  const basses = [];
  for (const f of readdirSync(d)
    .filter((x) => x.endsWith('.tsv'))
    .sort()) {
    const L = readFileSync(join(d, f), 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
    if (L[0] !== ENTETE_DENSITE) aveugle(`en-tete de densite inattendu : ${f}`);
    for (const l of L.slice(1)) {
      const m = /^(\d+)\t(\d+)\t(\d+)\t(\d+)\t\d+(?:\.\d+)?$/.exec(l);
      if (!m) aveugle(`ligne de densite mal formee : ${f} : ${l.slice(0, 80)}`);
      n++;
      const v = parMinute(Number(m[4]), Number(m[2]), Number(m[3]));
      if (v < DENSITE_BASSE) basses.push(`DENSITE-BASSE ${f.slice(0, -4)} ${m[1]} ${v.toFixed(2)}`);
    }
  }
  return [`CHAPITRES ${n}`, ...basses];
}
/**
 * Etape claims CHAPITRE PAR CHAPITRE (un appel pour 67 minutes perdait le milieu et les debuts) :
 * appels sequentiels, identifiant <id>:<chapitre>, les notions produites passent aux chapitres suivants (M8-08 a).
 */
function jouerClaims(id, racine, modeles, pp, cues, pCues) {
  const pChap = join(racine, 'chapitres', `${id}.json`);
  const pClaims = join(racine, 'claims', `${id}.json`);
  if (!existsSync(pChap)) throw new Error(`chapitres absents : chapitres/${id}.json`);
  const module = moduleDe(racine, id);
  if (!module) throw new Error(`module absent du manifeste pour ${id}`);
  const chap = lireJson(pChap);
  if (!Array.isArray(chap.chapitres) || !chap.chapitres.length)
    throw new Error(`chapitres vides : chapitres/${id}.json`);
  const patron = join(ICI, 'patrons', PATRON.claims);
  const modele = slugModele(modeles, 'opus');
  const schema = lireJson(join(ICI, 'schemas', SORTIE.claims));
  const pNorm = join(racine, 'corpus', 'norm', `${id}.norm.md`);
  if (!existsSync(pNorm)) throw new Error(`norm absent : corpus/norm/${id}.norm.md`);
  const marquees = cuesMarquees(readFileSync(pNorm, 'utf8'), cues.length);
  if (!marquees) throw new Error(`norm.md desaligne des cues : ${id}`);
  const connues = notionsDuModule(racine, module, id);
  const sorties = [];
  const produites = new Set();
  const servis = new Set();
  for (const ch of chap.chapitres) {
    const rep = appelerModele({
      patron,
      message: messageChapitre({
        id,
        chapitre: ch,
        cues,
        connues,
        produites: [...produites],
        module,
        marquees,
      }),
      schema,
      modele,
      appels: cheminAppels(racine),
      etape: 'claims',
      id: `${id}:${ch.index}`,
    });
    if (rep.issue !== 'OK') throw new Error(`appel modele ${rep.issue} (chapitre ${ch.index})`);
    sorties.push(rep.sortie);
    if (rep.modeleServi) servis.add(rep.modeleServi);
    const locaux = fusionnerChapitres([rep.sortie], [ch], cues.length, id, module, marquees);
    for (const c of locaux.claims) produites.add(c.notion);
  }
  const { claims, refuses, retraits } = fusionnerChapitres(
    sorties,
    chap.chapitres,
    cues.length,
    id,
    module,
    marquees,
  );
  for (const r of refuses)
    failliFaux(racine, OUTIL, id, `claim ${r.k} du chapitre ${r.chapitre} refuse : ${r.motif}`);
  for (const r of retraits) failliFaux(racine, OUTIL, id, `${r.id} : ${r.motif}, libelle retire`);
  // Drapeau du modele garde en OU (il ne peut que retirer un claim du service) ; sans cue marquee ni trait, il signale un
  // trou possible du motif : trace, jamais silence.
  for (const c of claims)
    if (c.abandonne)
      failliFaux(racine, OUTIL, id, `${c.id} : abandonne par le modele sans cue marquee ni trait`);
  const doc = { videoId: String(id), patron: 'redacteur-claims', produitPar: pp, claims };
  ecrireJson(pClaims, doc);
  const sha256Chapitres = empreinteChapitres(chap);
  ecrireJson(pChap, remplirChapitres(chap, doc, module));
  rafraichirRun(join(racine, 'chapitres'), id, pChap);
  ecrireTexte(
    join(racine, 'preuves', '02', 'densite', `${id}.tsv`),
    texteDensite(densiteChapitres(chap, doc)),
  );
  ecrireRun(join(racine, 'claims'), id, {
    etape: 'claims',
    produitPar: pp,
    sha256Patron: shaFichier(patron),
    sha256Code: shaCode('claims'),
    sha256Entree: shaFichier(pCues),
    sha256Chapitres,
    sha256Norm: shaFichier(pNorm),
    modele,
    modeleServi: [...servis].join(',') || null,
    appels: chap.chapitres.length,
    sha256Sortie: shaFichier(pClaims),
  });
}
/** Copie d'un run.json sans son horodatage (ecrireRun en pose un neuf, qu'une cle recopiee ecraserait). */
const sansHorloge = (run) => {
  const r = { ...run };
  delete r.horodatage;
  return r;
};
/**
 * --refiltrer <id> : rejoue sur des claims DEJA ecrits les refus d'ancien cadre du code courant (cue marquee dans
 * cueIndex..cueFin, trait dans un champ ecrit), sans appel modele ni renumerotation : les identifiants gardes ne
 * changent pas ; les verdicts des claims retires et tout verdict orphelin sont retires, ceux des claims gardes perdent un
 * champ qui cite un trait (plafond INCERTAIN, meme regle que verifier-claims.mjs) ; claimIds et notions des chapitres, et
 * densite, suivent. Tout est lu et controle AVANT la premiere ecriture. Les run.json gardent les empreintes de la
 * production d'origine (patron, code, modele, contre-epreuve) et cumulent un bloc refiltre par passage. La graine des
 * verdicts n'est recalculee que si elle etait celle des claims d'avant : un verdict perime le reste. Suite : --etape
 * notions --id tous (code seul, aucun appel), puis --corpus-md.
 */
export function refiltrerVideo(id, racine, argv = process.argv.slice(2)) {
  const fam = (f, ext = 'json') => join(racine, f, `${id}.${ext}`);
  const pNorm = join(racine, 'corpus', 'norm', `${id}.norm.md`);
  const pCues = join(racine, 'corpus', 'norm', `${id}.cues.json`);
  for (const [p, nom] of [
    [fam('claims'), `claims/${id}.json`],
    [fam('claims', 'run.json'), `claims/${id}.run.json`],
    [fam('chapitres'), `chapitres/${id}.json`],
    [pNorm, `corpus/norm/${id}.norm.md`],
    [pCues, `corpus/norm/${id}.cues.json`],
  ])
    if (!existsSync(p)) aveugle(`entree absente : ${nom}`);
  // Lectures et controles d'abord : aucune ecriture tant qu'une entree peut encore refuser.
  const texteCues = readFileSync(pCues, 'utf8');
  const cues = lireCues(pCues);
  const marquees = cuesMarquees(readFileSync(pNorm, 'utf8'), cues.length);
  if (!marquees) aveugle(`norm.md desaligne des cues : ${id}`);
  const module = moduleDe(racine, id);
  if (!module) aveugle(`module absent du manifeste pour ${id}`);
  const runClaims = lireJson(fam('claims', 'run.json'));
  // Des claims indexes sur d'autres cues recevraient les marques des mauvaises cues.
  if (runClaims.sha256Entree !== shaFichier(pCues))
    aveugle(`claims/${id}.json produits sur d'autres cues que corpus/norm/${id}.cues.json`);
  const texteAvant = readFileSync(fam('claims'), 'utf8');
  const doc = lireJson(fam('claims'));
  if (!Array.isArray(doc.claims)) aveugle(`claims/${id}.json sans tableau claims`);
  // Un element qui n'est pas un objet ferait lever motifAncienCadre (code 1, « mesure rouge ») : mesure impossible.
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  if (!doc.claims.every(objet)) aveugle(`claims/${id}.json : un claim n'est pas un objet`);
  const chap = lireJson(fam('chapitres'));
  if (!Array.isArray(chap.chapitres)) aveugle(`chapitres/${id}.json sans tableau chapitres`);
  const pv = fam('verdicts');
  const pRunV = fam('verdicts', 'run.json');
  const vd = existsSync(pv) ? lireJson(pv) : null;
  if (vd && !(Array.isArray(vd.verdicts) && vd.verdicts.every(objet)))
    aveugle(`verdicts/${id}.json sans tableau d'objets verdicts`);
  const runV = vd && existsSync(pRunV) ? lireJson(pRunV) : null;
  const avant = doc.claims.length;
  const retires = [];
  const motifs = [];
  doc.claims = doc.claims.filter((c) => {
    const m = motifAncienCadre(c, marquees);
    if (m) {
      retires.push(c.id);
      motifs.push(`refiltre : ${c.id} refuse : ${m}`);
    }
    return !m;
  });
  const garder = new Set(doc.claims.map((c) => c.id));
  const nv = vd ? vd.verdicts.length : 0;
  const purges = [];
  if (vd) {
    vd.verdicts = vd.verdicts.filter((v) => garder.has(v.claimId));
    for (const v of vd.verdicts)
      if (purgerAncienCadre(v.A, v.B)) {
        purges.push(v.claimId);
        if (v.final === 'SOUTENU') {
          v.final = 'INCERTAIN';
          if (Array.isArray(v.A?.raisons)) v.A.raisons.push(RAISON_PLAFOND_CADRE);
        }
      }
  }
  const verdictsRetires = vd ? nv - vd.verdicts.length : 0;
  if (!retires.length && !purges.length && !verdictsRetires)
    return [`REFILTRE ${id} claims=${avant}->${avant} retires=0 (rien ecrit)`];
  // Chapitres, leur run.json et la densite se calculent aussi avant la premiere ecriture (rafraichirRun
  // lisait le run.json des chapitres apres l'ecriture des claims).
  const pRunChap = fam('chapitres', 'run.json');
  const runChap = existsSync(pRunChap) ? lireJson(pRunChap) : null;
  let texteDens;
  try {
    remplirChapitres(chap, doc, module);
    texteDens = texteDensite(densiteChapitres(chap, doc));
  } catch (e) {
    aveugle(`chapitres/${id}.json illisible pour le refiltre : ${e.message}`);
  }
  const pp = produitPar(OUTIL, argv, racine);
  const code = shaCode('claims'); // le code qui refiltre : pipeline.mjs et son socle
  const passes = (run) => (run?.refiltre ? [].concat(run.refiltre) : []);
  for (const m of motifs) failliFaux(racine, OUTIL, id, m);
  for (const p of purges)
    failliFaux(racine, OUTIL, id, `refiltre : ${p} : trait d'ancien cadre retire du verdict`);
  ecrireJson(fam('claims'), doc);
  ecrireJson(fam('chapitres'), chap);
  if (runChap) ecrireJson(pRunChap, { ...runChap, sha256Sortie: shaFichier(fam('chapitres')) });
  ecrireTexte(join(racine, 'preuves', '02', 'densite', `${id}.tsv`), texteDens);
  ecrireRun(join(racine, 'claims'), id, {
    ...sansHorloge(runClaims),
    sha256Sortie: shaFichier(fam('claims')),
    refiltre: [
      ...passes(runClaims),
      {
        produitPar: pp,
        sha256Code: code,
        sha256Norm: shaFichier(pNorm),
        sortieAvant: sha256Texte(texteAvant),
        retires,
      },
    ],
  });
  let verdicts = 'absent';
  if (vd) {
    ecrireJson(pv, vd);
    // Graine de verifier-claims.mjs (claims + cues, octets), recalculee seulement si le verdict etait frais pour les
    // claims d'avant : chaque verdict garde jugeait alors ce meme claim sur ces cues. Un verdict perime le reste.
    const frais = !!runV && runV.sha256Entree === sha256Texte(texteAvant + texteCues);
    const graine = sha256Texte(readFileSync(fam('claims'), 'utf8') + texteCues);
    ecrireRun(join(racine, 'verdicts'), id, {
      ...sansHorloge(runV ?? {}),
      ...(frais ? { sha256Entree: graine } : {}),
      sha256Sortie: shaFichier(pv),
      refiltre: [
        ...passes(runV),
        {
          produitPar: pp,
          sha256Code: code,
          fraisAvant: frais,
          entreeAvant: runV?.sha256Entree ?? null,
          retires: verdictsRetires,
          purges,
        },
      ],
    });
    if (!frais)
      failliFaux(racine, OUTIL, id, 'refiltre : verdicts perimes avant le refiltre, graine gardee');
    verdicts = `${nv}->${vd.verdicts.length}`;
    if (purges.length) verdicts += ` purges=${purges.length}`;
    if (!frais) verdicts += ' PERIME';
  }
  return [
    `REFILTRE ${id} claims=${avant}->${doc.claims.length} retires=${retires.length} verdicts=${verdicts}`,
  ];
}
/** Une etape pour un id dans ce processus (chapitres, claims, satellites) ; leve une Error sur refus. */
function jouerEtape(etape, id, racine, modeles, argv) {
  const pp = produitPar(OUTIL, argv, racine);
  const pChap = join(racine, 'chapitres', `${id}.json`);
  const pClaims = join(racine, 'claims', `${id}.json`);
  if (etape === 'satellites') {
    const ch = lireJson(pChap);
    const p = join(racine, 'satellites', `${id}.json`);
    ecrireJson(p, {
      videoId: String(id),
      produitPar: pp,
      couches: Object.fromEntries(
        COUCHES.map((k) => [k, ch.chapitres.filter((c) => c.couche === k).map((c) => c.index)]),
      ),
      gestes: ch.chapitres.flatMap((c) =>
        (c.gestes || []).map((g) => ({ chapitre: c.index, geste: g })),
      ),
    });
    return ecrireRun(join(racine, 'satellites'), id, {
      etape,
      produitPar: pp,
      sha256Code: shaCode('satellites'),
      sha256Entree: shaFichier(pChap),
      sha256Sortie: shaFichier(p),
    });
  }
  const pCues = join(racine, 'corpus', 'norm', `${id}.cues.json`);
  if (!existsSync(pCues)) throw new Error(`cues absents : corpus/norm/${id}.cues.json`);
  const cues = lireCues(pCues);
  if (etape === 'claims') return jouerClaims(id, racine, modeles, pp, cues, pCues);
  const patron = join(ICI, 'patrons', PATRON[etape]);
  const modele = slugModele(modeles, 'opus');
  const matiere = cues.map((c) => `${c.i}\t${fmtTemps(c.debutMs)}\t${c.texte}`).join('\n');
  const rep = appelerModele({
    patron,
    message: `videoId: ${id}\ncues: ${cues.length} (index 0 a ${cues.length - 1})\n\n${envelopper('cues', matiere)}`,
    schema: lireJson(join(ICI, 'schemas', SORTIE[etape])),
    modele,
    appels: cheminAppels(racine),
    etape,
    id,
  });
  if (rep.issue !== 'OK') throw new Error(`appel modele ${rep.issue}`);
  const s = rep.sortie;
  const p = pChap;
  {
    const brut = Array.isArray(s) ? s : s.chapitres;
    const err = controlerChapitres(brut, cues);
    if (err.length) throw new Error(err.join(' ; '));
    const doc = {
      videoId: String(id),
      patron: 'chapitreur',
      produitPar: pp,
      chapitres: brut.map((c, k) => ({
        index: k + 1,
        cueDebut: c.cueDebut,
        cueFin: c.cueFin,
        debutMs: cues[c.cueDebut].debutMs,
        finMs: cues[c.cueFin].finMs,
        titre: String(c.titre).trim(),
        gestes: Array.isArray(c.gestes) ? c.gestes.map(String) : [],
        couche: c.couche,
        notions: [],
        claimIds: [],
      })),
    };
    ecrireJson(
      p,
      existsSync(pClaims) ? remplirChapitres(doc, lireJson(pClaims), moduleDe(racine, id)) : doc,
    );
  }
  ecrireRun(join(racine, etape), id, {
    etape,
    produitPar: pp,
    sha256Patron: shaFichier(patron),
    sha256Code: shaCode(etape),
    sha256Entree: shaFichier(pCues),
    modele,
    modeleServi: rep.modeleServi,
    sha256Sortie: shaFichier(p),
  });
}
const lancer = (argv) =>
  new Promise((res) => {
    const c = spawn(process.execPath, argv, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    c.stdout.on('data', () => {});
    c.stderr.on('data', (d) => {
      err += d;
    });
    c.on('close', (code) => res({ code, err }));
    c.on('error', (e) => res({ code: null, err: String(e) }));
  });
/** File par cle : deux taches de la meme cle ne se chevauchent jamais ; un echec libere la suivante. */
export function serialiserPar() {
  const files = new Map();
  return (cle, tache) => {
    const suite = (files.get(cle) || Promise.resolve()).then(tache);
    files.set(
      cle,
      suite.catch(() => {}),
    );
    return suite;
  };
}
async function orchestrer(o) {
  if (typeof o.racine !== 'string') aveugle('--racine requis');
  const racine = resolve(o.racine);
  if (typeof o.modeles !== 'string') aveugle('--modeles requis');
  const modeles = resolve(o.modeles);
  const vols = o.vols === undefined ? 2 : Number(o.vols);
  if (!Number.isInteger(vols) || vols < 1 || vols > 4) aveugle('--vols entre 1 et 4');
  if (![...ETAPES, 'tout'].includes(o.etape)) aveugle(`--etape inconnue : ${o.etape}`);
  if (typeof o.id !== 'string') aveugle('--id requis');
  const pm = join(racine, 'corpus', 'MANIFESTE.json');
  if (!existsSync(pm)) aveugle('corpus/MANIFESTE.json absent');
  const man = lireJson(pm);
  const ids =
    o.id !== 'tous'
      ? [o.id]
      : Object.entries(man.ids || {})
          .filter(([, e]) => e.servi === true && ['principale', 'satellite'].includes(e.role))
          .map(([k]) => k)
          .sort();
  let modele;
  try {
    modele = slugModele(modeles, 'opus');
  } catch (e) {
    aveugle(e.message);
  }
  const { plan, sautes } = planifier(o.etape, ids, man, { racine, outils: ICI, modele });
  process.stdout.write(
    [`SAUTE ${sautes.length}`, ...sautes.map((s) => `SAUTE-ID ${s}`)].join('\n') + '\n',
  );
  let faites = 0;
  let echecs = 0;
  const argvEtape = (e, id) =>
    e === 'verdicts'
      ? [
          join(ICI, 'verifier-claims.mjs'),
          '--video',
          id,
          '--racine',
          racine,
          '--modeles',
          modeles,
          '--patron',
          join(ICI, 'patrons', PATRON.verdicts),
        ]
      : e === 'notions'
        ? [join(ICI, 'fiches.mjs'), '--notions', '--id', id, '--racine', racine]
        : [
            join(ICI, OUTIL),
            '--etape',
            e,
            '--id',
            id,
            '--racine',
            racine,
            '--modeles',
            modeles,
            '--enfant',
          ];
  // notions : reprisesDuModule lit les notions des AUTRES videos du module ; deux videos d'un meme module ne jouent
  // jamais notions en meme temps, --vols ne parallelise qu'entre modules pour cette etape.
  const parModule = serialiserPar();
  const ouvrier = async () => {
    for (let t = plan.shift(); t; t = plan.shift()) {
      for (const e of t.chaine) {
        const jouer = () => lancer(argvEtape(e, t.id));
        const r = await (e === 'notions'
          ? parModule(man.ids?.[t.id]?.module ?? t.id, jouer)
          : jouer());
        if (r.code === 0) {
          faites++;
          process.stdout.write(`FAIT ${e} ${t.id}\n`);
          continue;
        }
        // Contre-epreuve incomplete (code 1) : la video se rejoue UNE fois, appel compte, puis ECHEC.
        if (e === 'verdicts' && r.code === 1 && !t.rejoue) {
          t.rejoue = true;
          process.stdout.write(`REJOUE verdicts ${t.id} contre-epreuve incomplete\n`);
          const r2 = await lancer(argvEtape(e, t.id));
          if (r2.code === 0) {
            faites++;
            process.stdout.write(`FAIT ${e} ${t.id}\n`);
            continue;
          }
          r.code = r2.code;
          r.err = r2.err || `contre-epreuve incomplete apres rejeu (code ${r2.code})`;
        }
        echecs++;
        const motif = (r.err.trim().split('\n').pop() || `rc=${r.code}`).slice(0, 300);
        process.stdout.write(`ECHEC ${e} ${t.id} ${motif}\n`);
        if (e === 'verdicts' || e === 'notions') failliFaux(racine, OUTIL, t.id, `${e} : ${motif}`);
        break;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(vols, plan.length) }, ouvrier));
  process.stdout.write(`ETAPES faites=${faites} echecs=${echecs} sautees=${sautes.length}\n`);
  if (echecs) aveugle(`${echecs} etape(s) en echec`);
}

// ---------------------------------------------------------------- verifier et temoin
export function verifierOutils(dossier = ICI, python = null) {
  const outils = readdirSync(dossier)
    .filter((n) => n.endsWith('.mjs') && statSync(join(dossier, n)).isFile())
    .sort();
  const o = { encoding: 'utf8', maxBuffer: 64 << 20 };
  const L = [];
  let k = 0;
  for (const n of outils) {
    const c = spawnSync(process.execPath, [join(dossier, n), '--contrat'], {
      ...o,
      timeout: 60000,
    });
    const t = spawnSync(process.execPath, [join(dossier, n), '--temoin'], {
      ...o,
      timeout: 600000,
    });
    if (c.status === 0 && t.status === 1 && /^ROUGE /.test(t.stdout || '')) {
      k++;
      L.push(`TEMOIN ${n.slice(0, -4)} ROUGE`);
      continue;
    }
    L.push(
      `TEMOIN-ECHEC ${n.slice(0, -4)} contrat=${c.status} temoin=${t.status} ${String(
        t.stdout || t.stderr || '',
      )
        .split('\n')[0]
        .slice(0, 200)}`,
    );
  }
  // asr-local.py, generateur python : son refus d'un appel sans argument tient lieu de temoin.
  if (typeof python === 'string') {
    const f = join(dossier, 'asr-local.py');
    const jouer = (argv) =>
      existsSync(f)
        ? spawnSync(python, [f, ...argv], { ...o, timeout: 120000 })
        : { status: null, stdout: '', stderr: 'asr-local.py absent' };
    const c = jouer(['--contrat']);
    const t = jouer([]);
    if (
      c.status === 0 &&
      /^asr-local\.py/.test(c.stdout || '') &&
      t.status === 2 &&
      /FAIL-AVEUGLE/.test(t.stderr || '')
    ) {
      k++;
      L.push('TEMOIN asr-local ROUGE');
    } else {
      // derniere ligne d'erreur, chemins masques : la ligne peut finir dans un journal public
      const erreur = String((c.status !== 0 ? c.stderr : t.stderr) || c.stdout || '')
        .trim()
        .split('\n')
        .pop()
        .replace(/[A-Za-z]:[\\/][^\s'"]*|\/(?:c|d|home|Users|tmp)\/[^\s'"]*/g, '<chemin>')
        .slice(0, 200);
      L.push(`TEMOIN-ECHEC asr-local contrat=${c.status} temoin=${t.status} ${erreur}`);
    }
  } else L.push('ASR-LOCAL non verifie (--python absent)');
  const n = outils.length + (typeof python === 'string' ? 1 : 0);
  L.push(`TEMOINS ${k}/${n}`);
  return { lignes: L, k, n };
}
/**
 * Ancien cadre sur les derives du depot prive, par le motif des refus (lib/commun.mjs) ; la porte (critere 10) ecrit les
 * memes traits dans sa propre expression, et les deux se comparent sur le meme temoin : corpus/norm et les autres
 * dossiers couverts ; la marque n'exempte qu'une ligne de corpus/norm ; doublons, journaux et images hors mesure.
 * Rend fichiers, lignes et le detail par fichier, jamais le contenu d'une ligne.
 */
export function mesurerAncienCadre(racine) {
  const horsMesure =
    /(\.asr\.json|\.asr\.vtt|\.cues\.json|\.minutes\.md|\.run\.json|\.webp|\.avif)$/;
  const dossiers = ['corpus/norm', ...COUVERTS.filter((d) => d !== 'corpus')];
  let fichiers = 0;
  let lignes = 0;
  const detail = [];
  for (const d of dossiers)
    for (const f of listerFichiers(racine, d)) {
      if (horsMesure.test(f)) continue;
      fichiers++;
      const norm = f.startsWith('corpus/norm/');
      const n = readFileSync(join(racine, f), 'utf8')
        .split(/\r?\n/)
        .filter((l) => porteAncienCadre(l) && !(norm && l.includes(MARQUE_ABANDON))).length;
      lignes += n;
      if (n) detail.push(`ANCIEN-CADRE-FICHIER ${f} ${n}`);
    }
  return { fichiers, lignes, detail };
}
/** Temoin : la VRAIE fonction ecartsEmpreintes sur un CORPUS.md fabrique dont le fichier est altere apres empreinte. */
export function temoinEmpreinte() {
  const d = mkdtempSync(join(tmpdir(), 'pipeline-temoin-'));
  mkdirSync(join(d, 'corpus'));
  writeFileSync(join(d, 'corpus', 'a.txt'), 'derive sain\n');
  writeFileSync(
    join(d, 'CORPUS.md'),
    `| corpus/a.txt | ${shaFichier(join(d, 'corpus', 'a.txt'))} |\n`,
  );
  writeFileSync(join(d, 'corpus', 'a.txt'), 'derive sain\naltere\n');
  const r = ecartsEmpreintes(d);
  return {
    rouge: r.ecarts.includes('corpus/a.txt'),
    motif: `empreinte alteree vue (${r.ecarts.length} ECART sur ${r.fichiers})`,
  };
}

// ---------------------------------------------------------------- principal
async function principal() {
  gererContrat(CONTRAT);
  const { pos, opt: o } = args();
  const racineDe = (cle) => resolve(o[cle]);
  if (o.temoin) return temoin('pipeline', temoinEmpreinte);
  if (o.verifier) {
    if (o.python === true) aveugle('--python exige un executable (ex. --python python)');
    const r = verifierOutils(ICI, typeof o.python === 'string' ? o.python : null);
    const t = temoinCadre();
    const L = [...r.lignes, `ANCIEN-CADRE-TEMOIN ${t}`];
    let cadre = t === 7;
    if (typeof o.racine === 'string') {
      const racine = racineDe('racine');
      if (!existsSync(racine)) aveugle(`--racine absente : ${racine}`);
      const m = mesurerAncienCadre(racine);
      L.push(`ANCIEN-CADRE-FICHIERS ${m.fichiers}`, `ANCIEN-CADRE ${m.lignes}`, ...m.detail);
      cadre = cadre && m.fichiers > 0 && m.lignes === 0;
    }
    return sortir(L, r.n > 0 && r.k === r.n && cadre ? 0 : 1);
  }
  if (typeof o.refiltrer === 'string') {
    if (typeof o.racine !== 'string') aveugle('--refiltrer exige --racine <contenu@>');
    return sortir(refiltrerVideo(o.refiltrer, racineDe('racine'), process.argv.slice(2)));
  }
  if (typeof o.empreintes === 'string') {
    const r = ecartsEmpreintes(racineDe('empreintes'));
    return sortir([`FICHIERS ${r.fichiers}`, ...r.ecarts.map((e) => `ECART ${e}`)]);
  }
  if (typeof o['empreinte-globale'] === 'string') {
    if (!pos[0]) aveugle('sous-dossier requis');
    const h = empreinteGlobale(racineDe('empreinte-globale'), pos[0]);
    if (!h) aveugle(`sous-dossier absent : ${pos[0]}`);
    return sortir([h]);
  }
  if (typeof o['corpus-md'] === 'string') {
    const racine = racineDe('corpus-md');
    const r = relayer('fiches.mjs', ['--part-cadre', racine]);
    if (r.status !== 0)
      aveugle(
        `fiches.mjs --part-cadre rc=${r.status} ${(r.stderr || '').trim().split('\n').pop()}`,
      );
    ecrireTexte(join(racine, 'CORPUS.md'), texteCorpusMd(racine, r.stdout));
    return sortir([`CORPUS.md ecrit : ${lireTable(racine).length} fichiers`]);
  }
  if (typeof o['non-vacuite'] === 'string') {
    if (!pos[0] || !existsSync(pos[0])) aveugle(`cibles.json absent : ${pos[0]}`);
    return sortir(nonVacuite(racineDe('non-vacuite'), lireJson(pos[0])));
  }
  if (typeof o.schemas === 'string') return sortir(validerSchemas(racineDe('schemas')));
  if (o.abri === true) aveugle('usage : --abri <racine>');
  if (typeof o.abri === 'string') return sortir(controlerAbri(racineDe('abri')));
  if (typeof o.appels === 'string') return sortir(compterAppels(racineDe('appels')));
  if (typeof o.densite === 'string') return sortir(mesurerDensite(racineDe('densite')));
  if (typeof o['part-cadre'] === 'string') {
    const r = relayer('fiches.mjs', ['--part-cadre', racineDe('part-cadre')], { stdio: 'inherit' });
    process.exitCode = r.status === null ? 2 : r.status;
    return;
  }
  if (typeof o.registre === 'string') {
    const racine = racineDe('registre');
    if (!pos[0] || !existsSync(pos[0])) aveugle(`registre absent : ${pos[0]}`);
    const pm = join(racine, 'corpus', 'MANIFESTE.json');
    let nonFr = [];
    if (existsSync(pm)) {
      const r = relayer('verifier-citations.mjs', ['--pistes', pm]);
      if (r.status !== 0) aveugle(`verifier-citations.mjs --pistes rc=${r.status}`);
      nonFr = [...r.stdout.matchAll(/^PISTE-NON-FR (\S+)/gm)].map((m) => m[1]);
    }
    return sortir([`AJOUTS ${ajouterRegistre(pos[0], entreesRegistre(racine, nonFr))}`]);
  }
  if (o.etape && o.enfant) {
    try {
      return jouerEtape(
        o.etape,
        String(o.id),
        racineDe('racine'),
        racineDe('modeles'),
        process.argv.slice(2),
      );
    } catch (e) {
      failliFaux(racineDe('racine'), OUTIL, String(o.id), `${o.etape} : ${e.message}`);
      aveugle(`${o.etape} ${o.id} : ${e.message}`);
    }
  }
  if (o.etape) return orchestrer(o);
  aveugle('aucun mode reconnu (voir --contrat)');
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href.toLowerCase() === import.meta.url.toLowerCase()
)
  principal();
