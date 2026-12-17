#!/usr/bin/env node
// scripts/pedagogie/sonde-ombre.mjs : le seul chemin de la pedagogie vers une base PostgreSQL.
// contrat : REGLES §8 ter, cellules Modeles neufs et Contenu servi.
// Modes, exclusifs :
//   --preparer --sortie <f> [--rev <commit>]  verrou consultatif, role fxmily_ombre et base fxmily_shadow crees s'ils
//       manquent (jamais supprimes), migrations et schema extraits de l'OBJET git (git cat-file, octets bruts), mot de
//       passe tire au hasard pose par l'entree standard de psql dans une session a journalisation coupee, puis retire et
//       cherche dans les sorties de prisma et le journal du conteneur (MOT-DE-PASSE-DANS-JOURNAUX 0), prisma migrate
//       deploy et migrate diff sous un config temporaire hors depot (prisma n'est jamais lance sans --config),
//       artefact a provenance dans <f>, vide au chargement de la sonde, avant tout refus (docker-compose.dev.yml
//       compris) ; ses lignes de mesure et sa DERNIERE ligne, `VERDICT <VERT|ROUGE> code=<n>` egale au code rendu,
//       s'y ecrivent en UNE fois par la seule sortie de la preparation, refus d'environnement (code 2) et exception
//       compris (ligne EXCEPTION <nom>, code 1). Un artefact sans verdict vient d'une passe tuee ou d'un fichier
//       devenu impossible a ecrire, jamais d'une passe precedente ; une passe refusee qui partage le meme <f> le
//       vide, puis la passe qui tient le verrou le reecrit en entier : jamais un VERT sans ses mesures.
//   --sonde      CIBLE, BASE, ROLE, isolement de la base de dev, mot de passe au repos, SESSIONS-RESEAU (sessions du
//       role ouvertes par le reseau) ; code 2 si la cible n'est pas l'ombre, 1 si l'isolement est ouvert, un mot de
//       passe present, une session du reseau vivante ou ce compte illisible.
//   --annule <f.sql>  joue le fichier dans BEGIN ... ROLLBACK, role fxmily_ombre, base fxmily_shadow ; lit le SQL comme
//       psql (chaines, commentaires, corps a etiquette dollar) et refuse tout mot de transaction du texte normal, toute
//       forme non fermee, toute barre oblique inverse et tout caractere hors de l'ASCII imprimable (liste blanche :
//       tabulation, fins de ligne, 0x20 a 0x7E) ; imprime la sortie standard de psql.
//   --base-dev   BASE-DEV-MIGRATIONS <n> : compte en lecture seule des migrations de la base de dev (jamais ecrite).
//   --servir -- <commande> [args] ouvre l'ombre a UNE commande le temps de son
//       execution : verrou consultatif, reste d'arret remis a NULL, mot de passe tire au hasard pose dans une session a
//       journalisation coupee EN TETE d'un try dont le finally le retire, `DATABASE_URL` de l'ombre posee dans
//       l'environnement du seul fils (jamais dans ses arguments), le port hote de compose relie a CE conteneur
//       (`docker port <conteneur> 5432` doit porter `127.0.0.1:<port>`, ligne SERVIR-PORT, code 2 sinon, avant tout
//       verrou), `current_database()` et `current_user` lus AVANT le fils par un processus muni de cet environnement
//       EXACT, donc par l'adresse meme que le fils lira (port hote, mot de passe ; jamais par la boucle locale du
//       conteneur, qui ne demande aucun mot de passe et repond toujours la base qu'on lui nomme), ligne SERVIR-CIBLE,
//       code 2 sinon, numero du fils annonce (SERVIR-PID-FILS), sorties du fils relayees EN DIRECT, mot de passe masque
//       et compte PAR FLUX (entre deux morceaux, seule est retenue la fin du texte qui pourrait etre un debut du mot de
//       passe : un mot de passe coupe entre deux morceaux est vu entier, une ligne entiere sort tout de suite, la fin
//       du flux vide le reste), journal du conteneur fouille, mot de passe au repos relu, sessions du role ouvertes
//       par le port hote fermees apres le retrait, encore sous la garde de signaux, avec attente de leur fin
//       (5 s au plus par session), puis RECOMPTEES : SERVIR-SESSIONS-FERMEES n si aucune ne reste, « n sur m » sinon,
//       mesure rouge (jugement pur `jugerSessions`, joue au banc). LIMITE CONNUE :
//       une connexion dont l'authentification a commence AVANT le retrait peut naitre apres la passe, mot de passe
//       deja retire ; cette passe ne la voit pas, --sonde la compte des sa naissance (SESSIONS-RESEAU, code 1) et la
//       passe suivante la ferme. Empreinte des tables de contenu prise avant et apres le fils (E7), verrou rendu
//       (SERVIR-VERROU). HOTE : une commande qui lance `next` (un argument nomme next, next.cmd, next.js...)
//       n'est admise qu'avec UNE option d'hote, `-H 127.0.0.1` ou `--hostname 127.0.0.1` ; toute autre forme (absente,
//       0.0.0.0, collee, `=`, repetee) : code 2 avant tout contact avec la base, aucun fils. Un `next` lance par un
//       script intermediaire n'est pas vu. SECRET DE SESSION : `AUTH_SECRET` du fils tire au hasard a chaque passe
//       (32 octets), jamais l'herite ni celui de e2e.yml (NEXTAUTH_SECRET herite retire), masque et compte dans les
//       sorties comme le mot de passe. Aucune variable de base heritee n'atteint le fils : la liste vise PostgreSQL et Prisma (PG*,
//       POSTGRES*, PRISMA_*, *DATABASE*, DB entre deux traits bas, DIRECT_URL, SHADOW_*), reglages du groupe de
//       connexions compris, pas les autres magasins de donnees.
//       SIGNAUX : une garde est posee avant le mot de passe et retiree apres son retrait ; un signal recu par la sonde
//       dans cette fenetre ne la tue pas, il arrete l'ARBRE du fils (ligne SERVIR-FILS-ARRETE) et le finally passe.
//       ARRETER un fils qui ne finit pas seul (un serveur) : tuer l'ARBRE du fils par son numero (Windows, depuis
//       PowerShell ou cmd : `taskkill /T /F /PID <n>` ; depuis Git Bash : `taskkill //T //F //PID <n>`), JAMAIS la
//       sonde. La sonde tuee saute son finally : reste d'arret, que --sonde voit
//       (code 1) et qu'une passe a vide (`--servir -- node -e ""`) remet a NULL. Le fils parti, la sonde n'attend pas
//       plus de deux secondes un descendant qui tiendrait ses flux. Lignes SERVIR-* ; code : celui du fils si tout est
//       propre (un fils arrete rend 1 sous Windows : une passe se juge sur ses lignes, jamais sur le code seul), 1 si
//       un mot de passe fuit ou reste pose, si le contenu a change, si le verrou a ete perdu ou si une mesure est
//       illisible, 2 si l'environnement refuse ou si aucun fils n'a ete lance (cible refusee, pose refusee), 127 si
//       la commande ne se lance pas (aucune ligne SERVIR-PID-FILS ; sous Windows un lanceur .cmd comme pnpm ou npx ne
//       se lance pas sans shell : passer par `node <script>`).
//   --contrat    ce texte.
// Seul executeur : le role de l'ombre sur l'ombre ; le superutilisateur sur la base postgres pour une liste fermee
// d'ordres exacts (preparation, verrou) ; sur la base de dev, trois lectures fixes et rien d'autre.
// Codes : 0 conforme ; 1 mesure rouge (ecart, isolement) ; 2 environnement (cible, conteneur, git, prisma, verrou
// deja tenu par une autre passe). Un verrou PERDU en cours de passe est une mesure rouge (1) : --servir le dit
// (SERVIR-VERROU perdu), --preparer aussi (ligne « VERROU perdu pendant la preparation » dans son artefact, puis
// VERDICT ROUGE code=1 en derniere ligne). Une exception de --preparer rend 1 (ligne EXCEPTION, VERDICT ROUGE code=1).
// Prouve par essai reel (hors depot ; conteneur de dev local) : environnement du fils, verrou perdu, mot de passe vu
// au journal du conteneur ; SESSIONS-RESEAU de
// --sonde sur l'essai E5 (code 1, puis la passe suivante ferme la session : SERVIR-SESSIONS-FERMEES 1) ; le
// branchement de l'empreinte du contenu (essai E6, sabotage « empreinte constante » vu par sa signature) ; un vrai
// ecart de contenu (code 1) ; --preparer joue jusqu'au bout (VERDICT VERT code=0 en derniere ligne). NON PROUVE sur la
// vraie base : un recomptage NON NUL (« n sur m », prouve au banc seulement par le gabarit « 2 visees, 2 restantes »).
// Le passage de chaque mesure de --preparer a son verdict est garde au banc, cause par cause, par une couche de mesure
// injectee a la source (sonde-servir.test.mjs, bloc (v)) ; en vrai, seule la preparation verte est jouee.
// Hors --servir, rien n'est imprime qui ressemble a une adresse de base ou a un mot de passe. En --servir, les sorties
// du fils sont relayees telles quelles : seul le mot de passe y est masque (un fils peut imprimer son adresse).
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(ICI, '..', '..');
export const BASE = 'fxmily_shadow';
export const ROLE = 'fxmily_ombre';
const VERROU = 4040404;
const MIGRATIONS = 'apps/web/prisma/migrations';
const SCHEMA = 'apps/web/prisma/schema.prisma';

const dire = (s) => process.stdout.write(`${s}\n`);
// L0c v3 : l'artefact de --preparer en cours (null hors de ce mode) et ses lignes de mesure, ecrites avec le verdict
// par la seule sortie de la preparation. Tout refus d'environnement passe par elle.
let artefactPreparation = null;
let lignesPreparation = [];
function aveugle(motif) {
  dire(`FAIL-AVEUGLE ${motif}`);
  sortirPreparation(2);
}
/** Vide l'artefact et le confie a la seule sortie : une passe tuee ensuite laisse un fichier sans verdict. */
export function ouvrirArtefact(sortie) {
  fs.mkdirSync(path.dirname(path.resolve(sortie)), { recursive: true });
  fs.writeFileSync(sortie, '');
  artefactPreparation = sortie;
  lignesPreparation = [];
}
const estPrincipal =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
const ARGS = estPrincipal ? process.argv.slice(2) : [];
const val = (k) => {
  const i = ARGS.indexOf(k);
  return i >= 0 ? ARGS[i + 1] : undefined;
};
// L'artefact s'ouvre ICI, avant `compose()` qui se lit au chargement et peut refuser (fichier,
// container_name, base de dev nommee comme l'ombre) ; ouvert plus tard, ce refus laissait l'artefact perime d'une passe
// precedente (« VERDICT VERT code=0 ») devant un code 2.
if (ARGS[0] === '--preparer') {
  if (!val('--sortie')) aveugle('--preparer exige --sortie <fichier>');
  try {
    ouvrirArtefact(val('--sortie'));
  } catch (e) {
    aveugle(`artefact impossible a ouvrir (${e?.code ?? e?.name})`);
  }
}
export const horodatage = () => {
  const d = new Date(),
    z = -d.getTimezoneOffset(),
    p = (n) => String(Math.abs(n)).padStart(2, '0');
  const l = new Date(d.getTime() + z * 60000).toISOString().slice(0, 19);
  return `${l}${z >= 0 ? '+' : '-'}${p(Math.trunc(z / 60))}:${p(z % 60)}`;
};

// ---- Le conteneur et son superutilisateur, lus dans docker-compose.dev.yml (jamais le mot de passe) -------------------
function compose() {
  const f = path.join(REPO, 'docker-compose.dev.yml');
  if (!fs.existsSync(f)) aveugle('docker-compose.dev.yml absent : aucun conteneur de base nomme');
  const t = fs.readFileSync(f, 'utf8');
  const g = (re, nom) =>
    (re.exec(t) || aveugle(`${nom} introuvable dans docker-compose.dev.yml`))[1];
  return {
    conteneur: g(/container_name:\s*([A-Za-z0-9_.-]+)/, 'container_name'),
    superu: g(/POSTGRES_USER:\s*([A-Za-z0-9_]+)/, 'POSTGRES_USER'),
    baseDev: g(/POSTGRES_DB:\s*([A-Za-z0-9_]+)/, 'POSTGRES_DB'),
    port: g(/['"]?127\.0\.0\.1:(\d+):5432['"]?/, 'port local'),
  };
}
const C = compose();
if (C.baseDev === BASE) aveugle('la base de dev porte le nom de l ombre : refus');

// ---- Le seul executeur : psql DANS le conteneur, authentification locale, entree standard ----------------------------
// Trois requetes fixes, en lecture seule, sont les seuls contacts avec la base de dev : jamais une ecriture.
const REQUETE_DEV = 'SELECT count(*) FROM _prisma_migrations;';
const REQUETE_DEV_TABLE =
  "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'users';";
const REQUETE_ISOLEMENT = 'SELECT count(*) FROM public.users;';
const JOURNAUX_COUPES =
  "SET log_statement = 'none'; SET log_min_duration_statement = -1; SET log_min_error_statement = panic;";
const echapper = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Le superutilisateur sur la base `postgres` n'envoie que ces formes exactes (sans cette liste fermee, n'importe
// quel ordre, un DROP DATABASE de la base de dev compris, passait par ce seul
// executeur). Le verrou consultatif s'y soumet aussi, avant d'ouvrir sa session.
const ORDRES_SUPERU = [
  /^SHOW (log_statement|log_min_duration_statement|log_min_error_statement);$/,
  new RegExp(
    `^DO \\$\\$ BEGIN IF NOT EXISTS \\(SELECT 1 FROM pg_roles WHERE rolname = '${ROLE}'\\) THEN CREATE ROLE ${ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE; END IF; END \\$\\$;$`,
  ),
  new RegExp(`^SELECT pg_get_userbyid\\(datdba\\) FROM pg_database WHERE datname = '${BASE}';$`),
  new RegExp(`^CREATE DATABASE ${BASE} OWNER ${ROLE};$`),
  // Le mot de passe n'est pose que dans une session dont la journalisation des ordres, des durees et des erreurs est
  // coupee (un ALTER ROLE en echec est journalise avec son texte sous log_min_error_statement).
  new RegExp(`^${echapper(JOURNAUX_COUPES)} ALTER ROLE ${ROLE} PASSWORD '[0-9a-f]{48}';$`),
  new RegExp(`^ALTER ROLE ${ROLE} PASSWORD NULL;$`),
  new RegExp(
    `^SELECT CASE WHEN rolpassword IS NULL THEN 'absent' ELSE 'present' END FROM pg_authid WHERE rolname = '${ROLE}';$`,
  ),
  new RegExp(`^SELECT pg_try_advisory_lock\\(${VERROU}\\);$`),
  new RegExp(`^SELECT pg_advisory_unlock\\(${VERROU}\\);$`),
];
export function psql(role, base, sql, { arreter = true, rendreInjoignable = false } = {}) {
  const permis =
    (role === ROLE && base === BASE) ||
    (role === C.superu && base === 'postgres' && ORDRES_SUPERU.some((re) => re.test(sql))) ||
    (role === C.superu &&
      base === C.baseDev &&
      (sql === REQUETE_DEV || sql === REQUETE_DEV_TABLE)) ||
    (role === ROLE && base === C.baseDev && sql === REQUETE_ISOLEMENT);
  if (!permis) aveugle(`acces refuse par la sonde : role ${role} sur la base ${base}`);
  const r = spawnSync(
    'docker',
    [
      'exec',
      '-i',
      C.conteneur,
      'psql',
      '-X',
      '-At',
      '-v',
      `ON_ERROR_STOP=${arreter ? 1 : 0}`,
      '-U',
      role,
      '-d',
      base,
    ],
    { input: Buffer.from(sql, 'utf8'), maxBuffer: 256 * 1024 * 1024 },
  );
  if (r.error) {
    const motif = `docker introuvable ou conteneur injoignable (${r.error.code})`;
    // Le chargeur garde la main : son journal porte la panne comme toute autre panne de base (par exemple
    // sur un serveur ou docker n'existe pas). Les autres appels sortent ici, comme avant.
    if (rendreInjoignable) return { code: 127, sortie: '', erreurs: motif };
    aveugle(motif);
  }
  return { code: r.status, sortie: r.stdout.toString('utf8'), erreurs: r.stderr.toString('utf8') };
}
const un = (r) => r.sortie.split('\n').filter(Boolean);

// ---- Verrou consultatif tenu par une session psql vivante (deux preparations ne se croisent jamais) ------------------
/**
 * Rend le verrou : envoie l'ordre de liberation a la session qui le tient et attend sa fin (true). Rend false, tout de
 * suite, si cette session est deja finie (signal de console recu par tous les processus, session docker perdue) : le
 * verrou est perdu depuis un moment inconnu, et attendre un `close` deja passe ne finirait jamais.
 */
export function rendreVerrou(p, rendue, delaiMs = 15000) {
  return new Promise((f) => {
    if (p.exitCode !== null || p.signalCode !== null) return f(false);
    let sortie = '';
    let fini = false;
    const finir = (v) => {
      if (fini) return;
      fini = true;
      clearTimeout(delai);
      f(v);
    };
    // « tenu » veut dire que la session a REPONDU t a la liberation et s'est fermee en code 0,
    // dans un delai borne ; une session morte, qui repond f, ou muette, rend un verrou « perdu ».
    const delai = setTimeout(() => finir(false), delaiMs);
    p.stdout?.on('data', (d) => (sortie += d));
    p.stdin.on('error', () => {});
    p.on('close', (c) => finir(c === 0 && /^t$/m.test(sortie)));
    p.stdin.end(`${rendue}\n\\q\n`);
  });
}
function prendreVerrou() {
  const prise = `SELECT pg_try_advisory_lock(${VERROU});`,
    rendue = `SELECT pg_advisory_unlock(${VERROU});`;
  if (![prise, rendue].every((q) => ORDRES_SUPERU.some((re) => re.test(q))))
    aveugle('verrou : ordre hors de la liste fermee du superutilisateur');
  return new Promise((ok) => {
    const p = spawn('docker', [
      'exec',
      '-i',
      C.conteneur,
      'psql',
      '-X',
      '-At',
      '-U',
      C.superu,
      '-d',
      'postgres',
    ]);
    let tampon = '';
    p.stdout.on('data', (d) => {
      tampon += d.toString();
      if (/^[tf]$/m.test(tampon))
        ok({
          pris: /^t$/m.test(tampon),
          relacher: () => rendreVerrou(p, rendue),
        });
    });
    p.on('error', () => ok({ pris: false, relacher: async () => {} }));
    p.stdin.write(`${prise}\n`);
  });
}

// ---- Extraction de l'objet git : octets bruts, jamais un checkout (autocrlf) --------------------------------------------
function git(args, binaire = false) {
  const r = spawnSync('git', ['-C', REPO, ...args], { maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) aveugle(`git ${args[0]} a echoue`);
  return binaire ? r.stdout : r.stdout.toString('utf8');
}
export function extraire(rev, dossier) {
  const noms = git(['ls-tree', '-r', '--name-only', rev, '--', MIGRATIONS])
    .split('\n')
    .filter(Boolean);
  if (!noms.some((n) => n.endsWith('/migration.sql')))
    aveugle(`aucune migration dans l'objet ${rev}`);
  const lignes = [];
  let cr = 0;
  for (const n of noms) {
    const b = git(['cat-file', 'blob', `${rev}:${n}`], true);
    const dest = path.join(dossier, 'migrations', n.slice(MIGRATIONS.length + 1));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, b);
    if (n.endsWith('.sql')) for (const x of b) if (x === 13) cr++;
    lignes.push(`${n} ${createHash('sha256').update(b).digest('hex')}`);
  }
  fs.writeFileSync(
    path.join(dossier, 'schema.prisma'),
    git(['cat-file', 'blob', `${rev}:${SCHEMA}`], true),
  );
  const migrations = noms.filter((n) => n.endsWith('/migration.sql'));
  return {
    migrations,
    cr,
    empreinte: createHash('sha256').update(lignes.sort().join('\n')).digest('hex'),
  };
}

// ---- Prisma, toujours sous --config, jamais par pnpm (aucun shell, aucune variable du depot) ---------------------------
function binPrisma() {
  const req = createRequire(path.join(REPO, 'apps', 'web', 'package.json'));
  const pj = req.resolve('prisma/package.json');
  const bin = JSON.parse(fs.readFileSync(pj, 'utf8')).bin;
  return path.join(path.dirname(pj), typeof bin === 'string' ? bin : bin.prisma);
}
function prisma(args, cfg, env) {
  if (!args.includes('--config')) aveugle('prisma sans --config : refuse');
  const r = spawnSync(process.execPath, [binPrisma(), ...args], {
    cwd: path.dirname(cfg),
    env,
    maxBuffer: 64 * 1024 * 1024,
  });
  return { code: r.status, texte: `${r.stdout}\n${r.stderr}` };
}

// ---- Modes -------------------------------------------------------------------------------------------------------------
/**
 * Le code de --preparer, PUR (L0c v3) : 1 si une des sept mesures de l'artefact est rouge ou absente (DEPLOY, ECART,
 * TEMOIN-ECART, MOT-DE-PASSE-DANS-JOURNAUX, OCTETS-13, SOMMES-DE-CONTROLE, MOT-DE-PASSE-AU-REPOS) ou si le verrou est
 * perdu ; 0 sinon.
 */
export function codePreparation({
  deploy,
  ecart,
  temoinEcart,
  journauxLus,
  fuites,
  octets13,
  ecartsSomme,
  repos,
  verrouTenu,
}) {
  if (deploy !== 0 || ecart !== 0 || temoinEcart !== 2) return 1;
  if (journauxLus !== true || fuites !== 0) return 1;
  if (octets13 !== 0 || ecartsSomme !== 0 || repos !== 'absent') return 1;
  return verrouTenu === true ? 0 : 1;
}

/** La derniere ligne de l'artefact de --preparer, egale au code rendu. */
export function ligneVerdict(code) {
  return `VERDICT ${code === 0 ? 'VERT' : 'ROUGE'} code=${code}`;
}

/**
 * La SEULE sortie de --preparer : les lignes de mesure et le verdict, en derniere ligne, s'ecrivent dans
 * l'artefact en UNE fois, puis ce meme code est rendu. Hors de --preparer (aucun artefact), elle ne fait que rendre le
 * code. Une passe refusee (verrou tenu) qui partage le meme fichier le vide a son ouverture ; la
 * passe qui tient le verrou le reecrit en entier a sa sortie, jamais un VERT ajoute derriere des mesures perdues.
 */
export function sortirPreparation(
  code,
  {
    fichier = artefactPreparation,
    lignes = lignesPreparation,
    quitter = (c) => process.exit(c),
    annoncer = dire,
  } = {},
) {
  if (fichier) {
    fs.writeFileSync(fichier, [...lignes, ligneVerdict(code)].join('\n') + '\n');
    annoncer(ligneVerdict(code));
  }
  return quitter(code);
}

// Le journal du conteneur depuis une date, en lecture seule : la source de MOT-DE-PASSE-DANS-JOURNAUX.
const journalConteneur = (depuis) =>
  spawnSync('docker', ['logs', '--since', depuis, C.conteneur], { maxBuffer: 256 * 1024 * 1024 });

/**
 * --preparer, artefact deja ouvert (`ouvrirArtefact`, au chargement, avant tout refus). La couche de
 * mesure est INJECTABLE (psql, prisma, git, extraire, verrou, journal du conteneur, annonce, sortie ; les vraies par
 * defaut) ; le banc injecte chaque cause a la SOURCE de sa mesure et lit la derniere ligne de l'artefact, le cablage
 * mesure -> verdict y est garde de bout en bout. Une exception, ou qu'elle naisse, laisse le code a
 * 1 et passe par la seule sortie (ligne EXCEPTION, puis VERDICT ROUGE code=1).
 */
export async function preparer(rev, dep = {}) {
  const M = {
    psql,
    prisma,
    git,
    extraire,
    prendreVerrou,
    journal: journalConteneur,
    annoncer: dire,
    quitter: (c) => process.exit(c),
    ...dep,
  };
  let code = 1;
  try {
    const commit = M.git(['rev-parse', '--verify', `${rev}^{commit}`]).trim();
    const log = un(M.psql(C.superu, 'postgres', 'SHOW log_statement;'))[0];
    if (log !== 'none')
      aveugle(`log_statement=${log} : le mot de passe temporaire serait journalise, refus`);
    // Une duree minimale a 0 journaliserait aussi le texte de l'ordre qui pose le mot de passe.
    const duree = un(M.psql(C.superu, 'postgres', 'SHOW log_min_duration_statement;'))[0];
    if (duree !== '-1')
      aveugle(
        `log_min_duration_statement=${duree} : le mot de passe temporaire serait journalise, refus`,
      );
    const verrou = await M.prendreVerrou();
    if (!verrou.pris) aveugle('une autre preparation tient le verrou de l ombre');
    let tmp = null;
    // Chaque mesure est absente (donc rouge) tant qu'elle n'est pas lue.
    const mes = {
      deploy: null,
      ecart: null,
      temoinEcart: null,
      journauxLus: false,
      fuites: null,
      octets13: null,
      ecartsSomme: null,
      repos: null,
      verrouTenu: false,
    };
    try {
      tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fxmily-ombre-'));
      const L = [];
      M.psql(
        C.superu,
        'postgres',
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${ROLE}') THEN CREATE ROLE ${ROLE} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE; END IF; END $$;`,
      );
      const proprio = un(
        M.psql(
          C.superu,
          'postgres',
          `SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = '${BASE}';`,
        ),
      )[0];
      if (!proprio) M.psql(C.superu, 'postgres', `CREATE DATABASE ${BASE} OWNER ${ROLE};`);
      else if (proprio !== ROLE)
        aveugle(
          `${BASE} existe et appartient a ${proprio}, pas a ${ROLE} : la renommer, jamais la supprimer`,
        );
      const x = M.extraire(commit, tmp);
      const table =
        un(M.psql(ROLE, BASE, `SELECT to_regclass('_prisma_migrations') IS NOT NULL;`))[0] === 't';
      if (table) {
        const noms = new Set(x.migrations.map((n) => n.split('/').slice(-2, -1)[0]));
        const etrangeres = un(
          M.psql(ROLE, BASE, 'SELECT migration_name FROM _prisma_migrations;'),
        ).filter((n) => !noms.has(n));
        if (etrangeres.length)
          aveugle(
            `ombre etrangere : ${etrangeres.length} migration(s) appliquee(s) absentes de ${commit.slice(0, 8)} ; renommer la base, jamais la supprimer`,
          );
      }
      // Le mot de passe n'est pose qu'en premiere ligne du try dont le finally le retire : les
      // fichiers temporaires s'ecrivent avant, une erreur d'ecriture ne laisse donc aucun mot de passe actif en base.
      const mdp = randomBytes(24).toString('hex');
      const cfg = path.join(tmp, 'prisma.config.mjs');
      fs.writeFileSync(
        cfg,
        'export default { schema: "./schema.prisma", migrations: { path: "./migrations" }, datasource: { url: process.env.OMBRE_URL } };\n',
      );
      fs.writeFileSync(
        path.join(tmp, 'sonde.prisma'),
        fs.readFileSync(path.join(tmp, 'schema.prisma'), 'utf8') +
          '\nmodel SondeOmbreTemoin {\n  id String @id\n}\n',
      );
      const env = {
        ...process.env,
        OMBRE_URL: `postgresql://${ROLE}:${mdp}@127.0.0.1:${C.port}/${BASE}`,
      };
      delete env.DATABASE_URL;
      // Le mot de passe se cherche ensuite dans tout ce que la preparation a produit : sorties de prisma et journal du
      // conteneur depuis la pose (seul l'etat au repos etait prouve).
      let fuites = 0;
      const compterFuites = (texte) => (fuites += String(texte).split(mdp).length - 1);
      const depuis = new Date(Date.now() - 5000).toISOString();
      try {
        M.psql(C.superu, 'postgres', `${JOURNAUX_COUPES} ALTER ROLE ${ROLE} PASSWORD '${mdp}';`);
        const d = M.prisma(['migrate', 'deploy', '--config', cfg], cfg, env);
        compterFuites(d.texte);
        const appliquees = (d.texte.match(/Applying migration/g) || []).length;
        L.push(`DEPLOY ${d.code === 0 ? 'OK' : 'ECHEC'} appliquees=${appliquees}`);
        const e = M.prisma(
          [
            'migrate',
            'diff',
            '--config',
            cfg,
            '--from-config-datasource',
            '--to-schema',
            path.join(tmp, 'schema.prisma'),
            '--exit-code',
          ],
          cfg,
          env,
        );
        const t = M.prisma(
          [
            'migrate',
            'diff',
            '--config',
            cfg,
            '--from-schema',
            path.join(tmp, 'schema.prisma'),
            '--to-schema',
            path.join(tmp, 'sonde.prisma'),
            '--exit-code',
          ],
          cfg,
          env,
        );
        compterFuites(e.texte);
        compterFuites(t.texte);
        L.push(`ECART ${e.code}`, `TEMOIN-ECART ${t.code}`);
        Object.assign(mes, { deploy: d.code, ecart: e.code, temoinEcart: t.code });
      } finally {
        M.psql(C.superu, 'postgres', `ALTER ROLE ${ROLE} PASSWORD NULL;`);
      }
      const lg = M.journal(depuis);
      const journauxLus = !lg.error && lg.status === 0;
      if (journauxLus) compterFuites(`${lg.stdout}\n${lg.stderr}`);
      L.push(`MOT-DE-PASSE-DANS-JOURNAUX ${journauxLus ? fuites : 'illisible'}`);
      Object.assign(mes, { journauxLus, fuites });
      const repos = un(
        M.psql(
          C.superu,
          'postgres',
          `SELECT CASE WHEN rolpassword IS NULL THEN 'absent' ELSE 'present' END FROM pg_authid WHERE rolname = '${ROLE}';`,
        ),
      )[0];
      const sums = new Map(
        un(
          M.psql(
            ROLE,
            BASE,
            `SELECT migration_name || ' ' || checksum FROM _prisma_migrations WHERE finished_at IS NOT NULL;`,
          ),
        ).map((l) => l.split(' ')),
      );
      let ecartsSomme = 0;
      for (const m of x.migrations) {
        const nom = m.split('/').slice(-2, -1)[0];
        const h = createHash('sha256')
          .update(M.git(['cat-file', 'blob', `${commit}:${m}`], true))
          .digest('hex');
        if (sums.get(nom) !== h) ecartsSomme++;
      }
      const ent = [
        `# produit-par: node scripts/pedagogie/sonde-ombre.mjs --preparer ${horodatage()}`,
        'commande: node scripts/pedagogie/sonde-ombre.mjs --preparer',
        `OMBRE-COMMIT ${commit}`,
        `MIGRATIONS ${x.migrations.length} EMPREINTE ${x.empreinte}`,
        `OCTETS-13 ${x.cr}`,
        ...L,
        `SOMMES-DE-CONTROLE ecarts=${ecartsSomme}`,
        `BASE ${BASE} ROLE ${ROLE} PROPRIETAIRE ${un(M.psql(C.superu, 'postgres', `SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = '${BASE}';`))[0]}`,
        `MOT-DE-PASSE-AU-REPOS ${repos}`,
        `LOG-STATEMENT ${log}`,
        `LOG-MIN-ERROR-STATEMENT ${un(M.psql(C.superu, 'postgres', 'SHOW log_min_error_statement;'))[0]} (coupe pour la session qui pose le mot de passe)`,
      ];
      Object.assign(mes, { octets13: x.cr, ecartsSomme, repos });
      // Ecrites par la seule sortie, avec le verdict (m3).
      lignesPreparation = ent;
      for (const l of ent.slice(2)) M.annoncer(l);
    } finally {
      if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
      // Un verrou perdu pendant la preparation se dit et rougit (avant, l'attente ne finissait pas).
      mes.verrouTenu = (await verrou.relacher()) === true;
      if (!mes.verrouTenu) {
        const l = 'VERROU perdu pendant la preparation : une autre passe a pu croiser celle-ci';
        lignesPreparation = [...lignesPreparation, l];
        M.annoncer(l);
      }
    }
    code = codePreparation(mes);
  } catch (e) {
    // Le nom ou le code de l'exception seul : son message pourrait porter une adresse.
    const l = `EXCEPTION pendant la preparation : ${e?.code ?? e?.name ?? 'inconnue'}`;
    lignesPreparation = [...lignesPreparation, l];
    M.annoncer(l);
  }
  return sortirPreparation(code, { quitter: M.quitter, annoncer: M.annoncer });
}

function sonde() {
  const r = un(psql(ROLE, BASE, `SELECT current_database() || ' ' || current_user;`));
  const [base, role] = (r[0] || '? ?').split(' ');
  // Le refus ne compte que si la table existe vraiment dans la base de dev (sinon « n'existe pas » serait vide de sens).
  const existe = un(psql(C.superu, C.baseDev, REQUETE_DEV_TABLE))[0] === '1';
  const iso = psql(ROLE, C.baseDev, REQUETE_ISOLEMENT, { arreter: true });
  const isole = existe && iso.code !== 0 && /permission denied|does not exist/i.test(iso.erreurs);
  const repos = un(
    psql(
      C.superu,
      'postgres',
      `SELECT CASE WHEN rolpassword IS NULL THEN 'absent' ELSE 'present' END FROM pg_authid WHERE rolname = '${ROLE}';`,
    ),
  )[0];
  dire(`# produit-par: node scripts/pedagogie/sonde-ombre.mjs --sonde ${horodatage()}`);
  dire(`CIBLE=${base === BASE && role === ROLE ? 'ombre' : 'autre'}`);
  dire(`BASE=${base}`);
  dire(`ROLE=${role}`);
  dire(`ISOLEMENT-DEV=${isole ? 'refuse' : existe ? 'ouvert' : 'table-absente'}`);
  dire(`MOT-DE-PASSE-AU-REPOS=${repos}`);
  // Une session du role nee apres une passe (authentification commencee avant le retrait) vit
  // sans que la passe la voie ; la sonde la compte (sessions de la sonde : prise locale, `client_addr` vide).
  const reseau = psql(ROLE, BASE, REQUETE_SESSIONS_RESTANTES, { arreter: false });
  const vu = un(reseau)[0] ?? '';
  const sessionsReseau = reseau.code === 0 && /^\d+$/.test(vu) ? vu : 'illisible';
  dire(`SESSIONS-RESEAU=${sessionsReseau}`);
  process.exit(codeSonde({ base, role, isole, repos, sessionsReseau }));
}

/**
 * Le code de --sonde, PUR : 2 si la cible n'est pas l'ombre (refus d'environnement) ; 1 si l'isolement est ouvert, un
 * mot de passe present ou une session du role venue du reseau vivante ou non comptee ; 0 sinon.
 */
export function codeSonde({ base, role, isole, repos, sessionsReseau }) {
  if (base !== BASE || role !== ROLE) return 2;
  return isole === true && repos === 'absent' && sessionsReseau === '0' ? 0 : 1;
}

/**
 * Le texte NORMAL d'un fichier SQL, lu comme psql le lit : chaines '...', identifiants "...", commentaires -- et
 * \/* *\/ (imbriques), corps $etiquette$...$etiquette$ remplaces par une espace. Rend null si une de ces formes n'est
 * pas fermee. (Retirer tout ce qui est entre deux $$ par une expression reguliere laissait
 * passer « SELECT '$$'; COMMIT; SELECT '$$'; ».)
 */
export function texteNormal(sql) {
  let out = '',
    i = 0;
  const n = sql.length;
  while (i < n) {
    const c = sql[i],
      d = sql[i + 1];
    if (c === "'" || c === '"') {
      let j = i + 1;
      for (;;) {
        if (j >= n) return null;
        if (sql[j] === c) {
          if (sql[j + 1] === c) {
            j += 2;
            continue;
          }
          break;
        }
        j++;
      }
      out += ' ';
      i = j + 1;
      continue;
    }
    if (c === '-' && d === '-') {
      const j = sql.indexOf('\n', i);
      out += ' ';
      i = j < 0 ? n : j;
      continue;
    }
    if (c === '/' && d === '*') {
      let p = 1,
        j = i + 2;
      while (j < n && p) {
        if (sql[j] === '/' && sql[j + 1] === '*') (p++, (j += 2));
        else if (sql[j] === '*' && sql[j + 1] === '/') (p--, (j += 2));
        else j++;
      }
      if (p) return null;
      out += ' ';
      i = j;
      continue;
    }
    if (c === '$' && !/[A-Za-z0-9_$]/.test(sql[i - 1] ?? '')) {
      const m = /^\$([A-Za-z_][A-Za-z_0-9]*)?\$/.exec(sql.slice(i));
      if (m) {
        const k = sql.indexOf(m[0], i + m[0].length);
        if (k < 0) return null;
        out += ' ';
        i = k + m[0].length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out;
}

function annule(fichier) {
  if (!fichier || !fs.existsSync(fichier)) aveugle(`--annule : fichier absent (${fichier})`);
  const sql = fs.readFileSync(fichier, 'utf8');
  // Liste blanche d'abord : pour psql, une lettre non ASCII suivie de
  // `$` est un identifiant, alors que la lecture ci-dessous y ouvrait un corps a etiquette dollar et masquait tout
  // jusqu'au `$$` suivant ; `SELECT 1 AS <lettre accentuee>$$; COMMIT; SELECT 1 AS <lettre accentuee>$$;` validait
  // ainsi l'ecriture. Aucun fichier de porte ne porte de tels caracteres : on les refuse tous au lieu de reproduire la
  // grammaire des identifiants de psql.
  if (/[^\t\n\r\x20-\x7e]/.test(sql))
    aveugle(
      '--annule : le fichier porte un caractere hors ASCII imprimable (liste blanche), refus',
    );
  // Refus ferme : toute barre oblique inverse OU QU'ELLE SOIT (meta-commande psql, chaine E'...' dont l'echappement
  // desalignerait la lecture), toute forme non fermee, et tout mot de transaction dans le texte normal (un CASE ... END
  // hors d'un DO est donc refuse aussi) : le garde prefere refuser a tort que laisser une ecriture sortir de la
  // transaction. Deuxieme correctif de la classe : la porte 04 garde ses contournements connus comme temoins (16).
  const normal = texteNormal(sql);
  if (
    sql.includes('\\') ||
    normal === null ||
    /\b(COMMIT|END|BEGIN|ROLLBACK|ABORT|TRANSACTION|SAVEPOINT|RELEASE)\b/i.test(normal)
  )
    aveugle(
      '--annule : le fichier porte une commande de transaction ou une meta-commande psql, refus',
    );
  const r = psql(ROLE, BASE, `BEGIN;\n${sql}\nROLLBACK;\n`, { arreter: false });
  process.stdout.write(r.sortie);
  if (r.erreurs.trim())
    process.stdout.write(
      r.erreurs
        .split('\n')
        .filter(Boolean)
        .map((l) => `PSQL-ERREUR ${l.replace(/^psql:[^:]*:\d+: /, '')}`)
        .join('\n') + '\n',
    );
  process.exit(0);
}

// ---- Mode --servir (phase 06, decision Q1, E1 et E2) : l'ombre ouverte a UNE commande, le temps de son execution -------
/** Ce qui remplace le mot de passe dans toute sortie relayee. */
export const MASQUE = '<mot-de-passe>';

/** Variables qui peuvent designer une base : Prisma, PostgreSQL (libpq), toute cle qui nomme une base ou son URL. */
export const RE_VARIABLE_DE_BASE =
  /^(PG[A-Z0-9_]*|POSTGRES[A-Z0-9_]*|PRISMA_[A-Z0-9_]*|[A-Z0-9_]*DATABASE[A-Z0-9_]*|([A-Z0-9_]*_)?DB(_[A-Z0-9_]*)?|DIRECT_URL|SHADOW_[A-Z0-9_]*)$/i;

/** L'environnement herite sans aucune variable de base : le fils ne recoit que l'adresse de l'ombre. */
export function environnementSansBase(env) {
  return Object.fromEntries(Object.entries(env).filter(([k]) => !RE_VARIABLE_DE_BASE.test(k)));
}

/** Occurrences du secret dans un texte entier ; 0 pour un secret vide. */
export function compterSecret(texte, secret) {
  if (!secret) return 0;
  return String(texte ?? '').split(secret).length - 1;
}

/**
 * Masqueur d'un flux decoupe en morceaux : un secret coupe entre deux morceaux est vu entier, masque et compte. Entre
 * deux morceaux, seule est retenue la plus longue fin du texte qui est un debut du secret (au plus sa longueur moins
 * un) : aucune occurrence a cheval ne peut commencer ailleurs, et tout le reste sort tout de suite (un serveur qui
 * ecrit des lignes entieres est relaye en direct). `finir()` rend la fin retenue ; `fuites()` compte les masquages.
 */
export function masqueurDeFlux(secret) {
  const s = String(secret ?? '');
  let traine = '';
  let vues = 0;
  return {
    pousser(morceau) {
      if (!s) return String(morceau);
      let t = traine + String(morceau);
      let sortie = '';
      for (let i = t.indexOf(s); i >= 0; i = t.indexOf(s)) {
        sortie += t.slice(0, i) + MASQUE;
        t = t.slice(i + s.length);
        vues++;
      }
      let k = Math.min(s.length - 1, t.length);
      while (k > 0 && !s.startsWith(t.slice(t.length - k))) k--;
      traine = t.slice(t.length - k);
      return sortie + t.slice(0, t.length - k);
    },
    finir() {
      const reste = traine;
      traine = '';
      return reste;
    },
    fuites: () => vues,
  };
}

/** Plusieurs secrets masques en chaine, chacun par son masqueur de flux ; les fuites s'additionnent. */
export function masqueurDesSecrets(secrets) {
  const ms = [secrets].flat().map((s) => masqueurDeFlux(s));
  return {
    pousser: (d) => ms.reduce((t, m) => m.pousser(t), String(d)),
    finir: () => ms.reduce((t, m) => m.pousser(t) + m.finir(), ''),
    fuites: () => ms.reduce((t, m) => t + m.fuites(), 0),
  };
}

/** Un argument qui lance next : son nom de fichier est next, avec ou sans extension de lanceur. */
const RE_NEXT = /^next(\.(c?m?js|cmd|ps1|exe))?$/i;
/**
 * Un serveur `next` n'ecoute que la boucle locale. Rend null si la commande ne lance pas next, ou si elle
 * porte exactement UNE option d'hote, `-H 127.0.0.1` ou `--hostname 127.0.0.1` ; sinon le motif du refus. Liste
 * blanche : toute autre forme (`-H=`, `--hostname=`, collee, repetee, sans valeur) est refusee, jamais normalisee.
 */
export function refusHote(cmd) {
  const i = cmd.findIndex(
    (a) => !String(a).startsWith('-') && RE_NEXT.test(path.basename(String(a))),
  );
  if (i < 0) return null;
  const apres = cmd.slice(i + 1).map(String);
  const hotes = [];
  for (let k = 0; k < apres.length; k++) {
    if (apres[k] === '-H' || apres[k] === '--hostname') hotes.push(apres[++k]);
    else if (/^(-H|--hostname)./.test(apres[k])) hotes.push(undefined);
  }
  return hotes.length === 1 && hotes[0] === '127.0.0.1'
    ? null
    : 'next sans -H 127.0.0.1 (une seule option d hote) : il ecouterait le reseau, aucun fils lance';
}

/**
 * Le port hote que vise le fils mene-t-il a CE conteneur ? `sortie` est celle de `docker port <conteneur> 5432`, une
 * publication par ligne : vrai si une ligne est exactement `127.0.0.1:<port>`.
 */
export function portPublie(sortie, port) {
  return String(sortie ?? '')
    .split(/\r?\n/)
    .some((l) => l.trim() === `127.0.0.1:${port}`);
}

const REQUETE_REPOS = `SELECT CASE WHEN rolpassword IS NULL THEN 'absent' ELSE 'present' END FROM pg_authid WHERE rolname = '${ROLE}';`;
const reposRole = () => un(psql(C.superu, 'postgres', REQUETE_REPOS))[0];

// Le lecteur de cible (E2) : un processus node muni de l'environnement EXACT du fils. Il se connecte par l'adresse que
// le fils lira (`DATABASE_URL` : port hote, mot de passe) avec le client `pg` de l'app, et ne dit que la base et le role
// vus. Mesure : lue par psql sur la boucle locale du conteneur, la cible repondait « fxmily_shadow
// fxmily_ombre » avec un MAUVAIS mot de passe (la boucle locale ne demande aucun mot de passe) ; cette lecture-la ne
// pouvait donc jamais refuser, elle est retiree.
const LECTEUR_DE_CIBLE =
  "const { Client } = require('node:module').createRequire(process.argv[1])('pg');" +
  'const c = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 15000 });' +
  'c.connect()' +
  '.then(() => c.query("SELECT current_database() || \' \' || current_user AS x"))' +
  ".then((r) => (process.stdout.write(r.rows[0].x + '\\n'), c.end()))" +
  '.catch(() => process.exit(3));';

/**
 * La cible que voit un client muni de CET environnement : `current_database()` et `current_user`, lus par le lecteur
 * ci-dessus lance avec `env` tel quel (le mot de passe n'est dans aucun argument). Rend « base role », ou
 * « refus-avant-connexion » si l'adresse ne nomme pas l'ombre et son role (la sonde ne se connecte a rien d'autre), ou
 * null si la connexion echoue, si le client `pg` manque ou si la reponse n'a pas la forme attendue : rien d'autre que
 * deux noms n'en sort jamais, l'erreur standard du lecteur n'est pas relayee.
 */
export function cibleDe(env) {
  let u;
  try {
    u = new URL(env.DATABASE_URL);
  } catch {
    return null;
  }
  const base = decodeURIComponent(u.pathname.replace(/^\//, ''));
  if (base !== BASE || decodeURIComponent(u.username) !== ROLE) return 'refus-avant-connexion';
  const r = spawnSync(
    process.execPath,
    ['-e', LECTEUR_DE_CIBLE, path.join(REPO, 'apps', 'web', 'package.json')],
    { env, encoding: 'utf8', timeout: 30000 },
  );
  if (r.error || r.status !== 0) return null;
  const vu = r.stdout.split('\n').filter(Boolean)[0] ?? '';
  return /^[A-Za-z0-9_]+ [A-Za-z0-9_]+$/.test(vu) ? vu : null;
}

/**
 * Empreinte des tables de contenu de l'ombre : chaque ligne de `formation_contenus` et de
 * `notion_refs` par sa cle, son empreinte de corps et son archivage, triees ; une passe qui ecrit, modifie, archive ou
 * supprime un contenu change l'empreinte. Role de l'ombre sur l'ombre, lecture seule.
 */
export const REQUETE_CONTENU =
  "SELECT count(*) || ' ' || md5(coalesce(string_agg(x, E'\\n' ORDER BY x), '')) FROM (SELECT 'C|' || family || '|' || content_key || '|' || hash || '|' || coalesce(retired_at::text, '') AS x FROM formation_contenus UNION ALL SELECT 'N|' || notion_id || '|' || hash || '|' || coalesce(retired_at::text, '') FROM notion_refs) t;";
const empreinteContenu = () => {
  const r = psql(ROLE, BASE, REQUETE_CONTENU, { arreter: false });
  return r.code === 0 ? (un(r)[0] ?? 'illisible') : 'illisible';
};

const SIGNAUX = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
const POSIX = process.platform !== 'win32';
/** Le fils parti, la sonde n'attend pas plus longtemps un descendant qui tiendrait ses flux ouverts. */
const DELAI_FLUX_MS = 2000;

/**
 * Garde de signaux d'une passe : posee AVANT le mot de passe, retiree APRES son retrait. Tant
 * qu'elle est posee, un signal recu par la sonde ne la tue pas : il est note (`recu()` rend le premier), et `lancerFils`
 * arrete le fils s'il y en a un. Le finally de l'appelant passe donc aussi pour un signal recu entre la pose et le
 * lancement du fils, ou entre la fin du fils et le retrait.
 */
export async function sousGarde(bloc) {
  let premier = null;
  const poses = SIGNAUX.map((s) => [s, () => (premier ??= s)]);
  for (const [s, f] of poses) process.on(s, f);
  try {
    return await bloc(() => premier);
  } finally {
    for (const [s, f] of poses) process.off(s, f);
  }
}

/**
 * Arrete le fils ET ses descendants : un serveur garde ses propres enfants, qui tiennent ses flux tant qu'ils vivent.
 * Windows : `taskkill /T /F` sur le numero du fils. Ailleurs : le fils est lance chef de son groupe
 * de processus (`detached`), et le signal va au groupe.
 */
function arreterArbre(p) {
  // Fils deja sorti : son numero a pu etre redonne par le systeme, on ne tue plus rien par numero.
  if (!p.pid || p.exitCode !== null || p.signalCode !== null) return;
  if (!POSIX) {
    const r = spawnSync('taskkill', ['/T', '/F', '/PID', String(p.pid)], {
      stdio: 'ignore',
      windowsHide: true,
    });
    // La garde a avale le signal : si taskkill echoue, il reste au moins l'arret du fils direct.
    if (r.error || r.status !== 0) p.kill();
  } else
    try {
      process.kill(-p.pid, 'SIGTERM');
    } catch {
      p.kill();
    }
}

/**
 * Lance le fils et relaie ses deux flux en direct, mot de passe masque et compte par flux. Annonce son numero
 * (`SERVIR-PID-FILS`, celui qu'on tue pour arreter un serveur : jamais la sonde). Rend `codeFils` (127 s'il ne se lance
 * pas, 1 s'il est arrete par un signal), `fuites` et `arret` (le signal que la sonde a relaye ou que le systeme
 * rapporte, sinon null). Un signal recu par la sonde pendant la vie du fils arrete l'arbre du fils au lieu de tuer la
 * sonde : elle attend la fin du fils, bornee par DELAI_FLUX_MS apres sa sortie, et le finally de l'appelant passe.
 */
export function lancerFils(
  cmd,
  env,
  mdp,
  sorties = [process.stdout, process.stderr],
  annoncer = () => {},
) {
  return new Promise((ok) => {
    let p;
    try {
      p = spawn(cmd[0], cmd.slice(1), { env, stdio: ['ignore', 'pipe', 'pipe'], detached: POSIX });
    } catch {
      ok({ codeFils: 127, fuites: 0, arret: null });
      return;
    }
    if (p.pid) annoncer(`SERVIR-PID-FILS ${p.pid}`);
    const flux = [
      [p.stdout, sorties[0], masqueurDesSecrets(mdp)],
      [p.stderr, sorties[1], masqueurDesSecrets(mdp)],
    ];
    for (const [de, vers, m] of flux) {
      de.setEncoding('utf8');
      de.on('data', (d) => vers.write(m.pousser(d)));
    }
    let arret = null;
    const relais = SIGNAUX.map((s) => [s, () => ((arret ??= s), arreterArbre(p))]);
    for (const [s, f] of relais) process.on(s, f);
    let clos = false;
    let delai = null;
    const clore = (c) => {
      if (clos) return;
      clos = true;
      clearTimeout(delai);
      for (const [s, f] of relais) process.off(s, f);
      let fuites = 0;
      for (const [de, vers, m] of flux) {
        vers.write(m.finir());
        fuites += m.fuites();
        de.destroy();
      }
      ok({ codeFils: c, fuites, arret });
    };
    p.on('error', () => clore(127));
    // `close` attend la fin des deux flux, qu'un descendant encore vivant peut tenir : la sortie du fils borne l'attente.
    p.on('exit', (c, signal) => {
      arret ??= signal;
      delai = setTimeout(() => clore(c ?? 1), DELAI_FLUX_MS);
    });
    p.on('close', (c) => clore(c ?? 1));
  });
}

/**
 * E2 : la cible est lue avec l'environnement EXACT du fils, AVANT lui, et il n'est lance que si c'est l'ombre et son
 * role ; sinon `codeFils` reste null. `lireCible`, `lancer` et `annoncer` ne se remplacent que par import (bancs) :
 * aucun drapeau, aucune variable d'environnement ne les change.
 */
export async function filsSiOmbre(
  cmd,
  env,
  mdp,
  { lireCible = cibleDe, lancer = lancerFils, annoncer = dire } = {},
) {
  const cible = lireCible(env);
  annoncer(`SERVIR-CIBLE ${cible ?? 'injoignable'}`);
  if (cible !== `${BASE} ${ROLE}`) {
    annoncer('SERVIR-REFUS la cible du fils n est pas l ombre : aucun fils lance');
    return { codeFils: null, fuites: 0, arret: null };
  }
  // Le secret de session du fils est masque et compte comme le mot de passe.
  return lancer(cmd, env, [mdp, env.AUTH_SECRET], undefined, annoncer);
}

/**
 * Le code rendu : 1 si une mesure est rouge ou ABSENTE (verrou perdu, sessions illisibles), sinon celui du fils, et 2
 * quand aucun fils n'a ete lance (E2).
 */
export function codeDeSortie({
  codeFils,
  journauxLus,
  fuites,
  repos,
  contenuEgal,
  verrouTenu,
  sessionsLues,
}) {
  if (!journauxLus || fuites !== 0 || repos !== 'absent' || !contenuEgal) return 1;
  if (verrouTenu !== true || sessionsLues !== true) return 1;
  return codeFils ?? 2;
}

// Apres le retrait du mot de passe, toute session du role ouverte PAR LE RESEAU (le port hote : celles du fils et de ses
// descendants) est fermee, et une connexion NEUVE est refusee (mot de passe retire). Limite connue : une
// connexion dont l'authentification a commence avant le retrait peut encore naitre apres ; la passe suivante la ferme.
// Les sessions de la sonde elle-meme passent par la prise locale du conteneur (`client_addr` vide) et ne sont pas visees.
const REQUETE_SESSIONS =
  'SELECT count(*) FROM (SELECT pg_terminate_backend(pid, 5000) FROM pg_stat_activity WHERE usename = current_user AND client_addr IS NOT NULL) t;';
// Une session partie d'elle-meme avant son tour n'est pas « fermee par nous », et la compter comme
// restante etait un faux rouge. Le jugement se fait donc sur ce recomptage, apres la fermeture : zero attendu.
const REQUETE_SESSIONS_RESTANTES =
  'SELECT count(*) FROM pg_stat_activity WHERE usename = current_user AND client_addr IS NOT NULL;';

/**
 * Le recomptage des sessions, PUR : le compte des sessions visees n'est rendu seul que si le
 * recomptage n'en trouve plus aucune ; sinon « n sur m », mesure rouge ; « illisible » si une requete echoue.
 */
export function jugerSessions({ codeF, codeR, visees = '', restantes = '' }) {
  if (codeF !== 0 || codeR !== 0 || !/^\d+$/.test(visees) || !/^\d+$/.test(restantes))
    return 'illisible';
  return restantes === '0'
    ? visees
    : `${Math.max(0, Number(visees) - Number(restantes))} sur ${visees}`;
}

/** Le secret de session du fils : 32 octets tires au hasard, neuf a chaque appel. */
export const nouveauSecretSession = () => randomBytes(32).toString('hex');
const RE_SECRET_DE_SESSION = /^(NEXT)?AUTH_SECRET$/i;

/**
 * L'environnement du fils : celui de la sonde SANS aucune variable de base ni secret de session herite, plus la seule
 * adresse de l'ombre et un secret de session neuf (jamais la valeur publique de e2e.yml).
 */
export function environnementDuFils(env, adresse, secretSession = nouveauSecretSession()) {
  const garde = Object.entries(environnementSansBase(env)).filter(
    ([k]) => !RE_SECRET_DE_SESSION.test(k),
  );
  return { ...Object.fromEntries(garde), DATABASE_URL: adresse, AUTH_SECRET: secretSession };
}

/**
 * La fenetre ou le mot de passe est pose. Pose, corps, retrait et fermeture des sessions
 * sont INJECTES : la fonction se joue au banc sans base. Ordre garanti : garde de signaux et gestionnaire d'erreur des
 * deux sorties poses AVANT la pose ; corps lance seulement si la pose a reussi ; retrait dans un finally ; sessions
 * fermees APRES le retrait et encore SOUS la garde ; garde retiree en dernier. Rend ce que rend le corps, plus
 * `sessions` et `signal` (le premier signal recu dans la fenetre, ou null).
 */
export async function fenetreOuverte({ poser, corps, retirer, fermerSessions, annoncer = dire }) {
  const muet = () => {};
  const sorties = [process.stdout, process.stderr];
  // Une sortie fermee par le parent de la sonde ne doit pas la tuer avant son finally.
  for (const f of sorties) f.on('error', muet);
  try {
    return await sousGarde(async (recu) => {
      let rendu = { codeFils: null, fuites: 0, arret: null };
      try {
        if (poser()) rendu = await corps();
        else annoncer('SERVIR-REFUS le mot de passe n a pas pu etre pose : aucun fils lance');
      } finally {
        retirer();
      }
      return { ...rendu, sessions: fermerSessions(), signal: recu() };
    });
  } finally {
    for (const f of sorties) f.off('error', muet);
  }
}

/**
 * Une passe de --servir, verrou deja pris, toutes dependances injectees : reste d'arret, fenetre,
 * empreinte du contenu avant et apres, verrou rendu dans un finally. Rend les mesures ; n'imprime que par `annoncer`.
 */
export async function passeServir({
  reste,
  empreinte,
  rendre,
  poser,
  corps,
  retirer,
  fermerSessions,
  annoncer = dire,
}) {
  const m = {
    codeFils: null,
    fuites: 0,
    arret: null,
    sessions: 'non-mesure',
    verrouTenu: false,
    contenuAvant: empreinte(),
    contenuApres: 'non-mesure',
  };
  try {
    // Un arret brutal d'une passe precedente peut avoir laisse le mot de passe pose (verrou libre, mot de passe
    // present) : on le retire avant de poser le neuf.
    if (reste()) annoncer('SERVIR-RESTE-D-ARRET mot de passe remis a NULL');
    Object.assign(m, await fenetreOuverte({ poser, corps, retirer, fermerSessions, annoncer }));
    m.contenuApres = empreinte();
  } finally {
    m.verrouTenu = (await rendre()) === true;
  }
  return m;
}

/** Les lignes SERVIR-* de fin de passe et le code rendu, PURS : rend { lignes, code }. */
export function bilanServir(m, { journauxLus, repos }) {
  const contenuEgal = m.contenuAvant !== 'illisible' && m.contenuAvant === m.contenuApres;
  const sessionsLues = /^\d+$/.test(String(m.sessions));
  const lignes = [
    `SERVIR-CODE-FILS ${m.codeFils ?? 'non-lance'}`,
    ...(m.arret ? [`SERVIR-FILS-ARRETE ${m.arret}`] : []),
    `SERVIR-MOT-DE-PASSE-DANS-SORTIES ${journauxLus ? m.fuites : 'illisible'}`,
    `SERVIR-MOT-DE-PASSE-AU-REPOS ${repos}`,
    `SERVIR-SESSIONS-FERMEES ${m.sessions}`,
    `SERVIR-VERROU ${m.verrouTenu ? 'tenu' : 'perdu'}`,
    `SERVIR-CONTENU-AVANT ${m.contenuAvant}`,
    `SERVIR-CONTENU-APRES ${m.contenuApres}`,
    `SERVIR-CONTENU ${contenuEgal ? 'egal' : 'ecart'}`,
  ];
  const code = codeDeSortie({
    codeFils: m.codeFils,
    journauxLus,
    fuites: m.fuites,
    repos,
    contenuEgal,
    verrouTenu: m.verrouTenu,
    sessionsLues,
  });
  return { lignes, code };
}

async function servir(cmd) {
  if (!cmd.length) aveugle('--servir exige une commande apres --');
  // Avant tout contact avec la base, un next qui ecouterait le reseau est refuse (code 2, aucun fils).
  const hote = refusHote(cmd);
  if (hote) aveugle(hote);
  const log = un(psql(C.superu, 'postgres', 'SHOW log_statement;'))[0];
  if (log !== 'none') aveugle(`log_statement=${log} : le mot de passe serait journalise, refus`);
  const duree = un(psql(C.superu, 'postgres', 'SHOW log_min_duration_statement;'))[0];
  if (duree !== '-1') aveugle(`log_min_duration_statement=${duree} : refus`);
  // Le fils vise le port hote de compose : ce port doit etre publie par CE conteneur, sinon un autre serveur a l'ecoute
  // sur ce port recevrait le fils. Refus tot et lisible ; `cibleDe` relit ensuite la cible par ce meme port.
  const publication = spawnSync('docker', ['port', C.conteneur, '5432'], { encoding: 'utf8' });
  const relie =
    !publication.error && publication.status === 0 && portPublie(publication.stdout, C.port);
  dire(`SERVIR-PORT ${relie ? 'relie' : 'ecart'}`);
  if (!relie)
    aveugle(
      `le port hote de compose n est pas publie par le conteneur ${C.conteneur} : aucun fils lance`,
    );
  const verrou = await prendreVerrou();
  if (!verrou.pris) aveugle('une preparation ou une autre passe tient le verrou de l ombre');
  // Les deux sorties restent protegees jusqu'a la fin du processus : fenetreOuverte retire ses propres gestionnaires
  // en sortant, or le rendu du verrou et le bilan ecrivent encore apres elle.
  for (const f of [process.stdout, process.stderr]) f.on('error', () => {});
  const mdp = randomBytes(24).toString('hex');
  const depuis = new Date(Date.now() - 5000).toISOString();
  const retirer = () => psql(C.superu, 'postgres', `ALTER ROLE ${ROLE} PASSWORD NULL;`);
  // Aucune voie vers une autre base dans le fils : toute variable de base heritee est retiree, seule l'adresse de
  // l'ombre est posee, et elle ne l'est que dans l'environnement du fils (jamais dans celui de la sonde).
  const env = environnementDuFils(
    process.env,
    `postgresql://${ROLE}:${mdp}@127.0.0.1:${C.port}/${BASE}`,
  );
  const m = await passeServir({
    reste: () => reposRole() !== 'absent' && (retirer(), true),
    empreinte: empreinteContenu,
    rendre: verrou.relacher,
    poser: () =>
      psql(C.superu, 'postgres', `${JOURNAUX_COUPES} ALTER ROLE ${ROLE} PASSWORD '${mdp}';`)
        .code === 0,
    corps: () => filsSiOmbre(cmd, env, mdp),
    retirer,
    // Le compte des sessions visees n'est rendu seul que si le recomptage n'en trouve plus aucune (attente de 5 s au
    // plus par session) ; sinon « n sur m », qui est une mesure rouge.
    fermerSessions: () => {
      const f = psql(ROLE, BASE, REQUETE_SESSIONS, { arreter: false });
      const r = psql(ROLE, BASE, REQUETE_SESSIONS_RESTANTES, { arreter: false });
      return jugerSessions({
        codeF: f.code,
        codeR: r.code,
        visees: un(f)[0] ?? '',
        restantes: un(r)[0] ?? '',
      });
    },
  });
  const lg = spawnSync('docker', ['logs', '--since', depuis, C.conteneur], {
    maxBuffer: 256 * 1024 * 1024,
  });
  const journauxLus = !lg.error && lg.status === 0;
  if (journauxLus) m.fuites += compterSecret(`${lg.stdout}\n${lg.stderr}`, mdp);
  const { lignes, code } = bilanServir(m, { journauxLus, repos: reposRole() });
  for (const l of lignes) dire(l);
  process.exit(code);
}

function baseDev() {
  const r = psql(C.superu, C.baseDev, REQUETE_DEV);
  dire(`BASE-DEV-MIGRATIONS ${un(r)[0] ?? 'illisible'}`);
  process.exit(r.code === 0 ? 0 : 2);
}

if (estPrincipal) {
  const a = ARGS;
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
  } else if (a[0] === '--preparer') await preparer(val('--rev') ?? 'HEAD');
  else if (a[0] === '--sonde') sonde();
  else if (a[0] === '--annule') annule(a[1]);
  else if (a[0] === '--base-dev') baseDev();
  else if (a[0] === '--servir' && a[1] === '--') await servir(a.slice(2));
  else {
    console.error(
      'usage: node scripts/pedagogie/sonde-ombre.mjs --preparer --sortie <f> [--rev <c>] | --sonde | --annule <f.sql> | --base-dev | --servir -- <commande> | --contrat',
    );
    process.exit(2);
  }
}
