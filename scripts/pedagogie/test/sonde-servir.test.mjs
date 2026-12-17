// test/sonde-servir.test.mjs : banc du mode --servir de sonde-ombre.mjs (phase 06, E1 et E2), sans framework, sans
// conteneur ni base : fonctions pures, cible INJECTEE par import, fils `node -e` munis d'un environnement FICTIF.
// Aucune adresse reelle, aucun secret reel : les « mots de passe » sont fabriques ici et ne designent rien.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  BASE,
  ROLE,
  MASQUE,
  cibleDe,
  codeDeSortie,
  compterSecret,
  environnementSansBase,
  filsSiOmbre,
  lancerFils,
  masqueurDeFlux,
  portPublie,
  rendreVerrou,
  sousGarde,
  bilanServir,
  environnementDuFils,
  fenetreOuverte,
  passeServir,
} from '../sonde-ombre.mjs';
import * as sonde from '../sonde-ombre.mjs';

let n = 0;
const ko = [];
const ok = (nom, cond, detail = '') => {
  n++;
  if (!cond) ko.push(`${nom}${detail ? ` : ${detail}` : ''}`);
};

// Quatre secrets fictifs de 48 caracteres, dont trois qui se recouvrent eux-memes (le cas dur d'une traine).
const SECRETS = [
  'ab'.repeat(24),
  'a'.repeat(48),
  'a'.repeat(47) + 'b',
  Array.from({ length: 48 }, (_, i) => ((i * 7 + 3) % 16).toString(16)).join(''),
];
const adresse = (role, base, mdp = 'x') =>
  ['postgresql', '://', role, ':', mdp, '@127.0.0.1:1/', base].join('');

// ---- masqueurDeFlux : un secret coupe N'IMPORTE OU est vu entier, masque et compte ------------------------------------
for (const [k, s] of SECRETS.entries()) {
  const texte = `debut ${s} milieu ${s}${s} fin\n`;
  const attendu = texte.split(s).join(MASQUE);
  let ecarts = 0;
  for (let i = 0; i <= texte.length; i++) {
    const m = masqueurDeFlux(s);
    const sortie = m.pousser(texte.slice(0, i)) + m.pousser(texte.slice(i)) + m.finir();
    if (sortie !== attendu || m.fuites() !== 3 || compterSecret(sortie, s) !== 0) ecarts++;
  }
  ok(`masqueur ${k} : coupe a chaque position, 3 masquages, 0 secret`, ecarts === 0, `${ecarts}`);
  const m = masqueurDeFlux(s);
  let lettre = '';
  for (const c of texte) lettre += m.pousser(c);
  lettre += m.finir();
  ok(`masqueur ${k} : caractere par caractere`, lettre === attendu && m.fuites() === 3);
  // Rien ne sort qui, colle au morceau suivant, formerait le secret : la sortie d'un debut de secret ne le finit jamais.
  const d = masqueurDeFlux(s);
  const avant = d.pousser(`x ${s.slice(0, 30)}`);
  ok(`masqueur ${k} : un debut de secret est retenu`, avant === 'x ', JSON.stringify(avant.length));
  ok(`masqueur ${k} : la fin du flux rend le debut retenu`, d.finir() === s.slice(0, 30));
}
{
  const s = SECRETS[3];
  const m = masqueurDeFlux(s);
  ok('masqueur : une ligne entiere sort tout de suite (direct)', m.pousser('pret\n') === 'pret\n');
  ok('masqueur : rien retenu apres une ligne entiere', m.finir() === '' && m.fuites() === 0);
  const sans = masqueurDeFlux(s);
  ok('masqueur : texte sans secret inchange', sans.pousser('abc') + sans.finir() === 'abc');
  const vide = masqueurDeFlux('');
  ok('masqueur : secret vide = passe-plat', vide.pousser('abc') === 'abc' && vide.fuites() === 0);
  ok('compterSecret : 0, 2, secret vide', compterSecret('abc', s) === 0);
  ok('compterSecret : deux occurrences', compterSecret(`${s}-${s}`, s) === 2);
  ok('compterSecret : secret vide = 0', compterSecret('abc', '') === 0);
  ok('compterSecret : texte absent = 0', compterSecret(undefined, s) === 0);
}

// ---- portPublie : le port hote de compose mene a CE conteneur -----------------------------------------------------------
ok('portPublie : ligne exacte', portPublie('127.0.0.1:5433\n', '5433'));
ok('portPublie : fins de ligne Windows', portPublie('[::1]:5433\r\n127.0.0.1:5433\r\n', '5433'));
ok('portPublie : toutes interfaces seules = non', !portPublie('0.0.0.0:5433\n', '5433'));
ok('portPublie : autre port = non', !portPublie('127.0.0.1:5432\n', '5433'));
ok('portPublie : port prefixe = non', !portPublie('127.0.0.1:54330\n', '5433'));
ok('portPublie : sortie vide ou absente = non', !portPublie('', '5433') && !portPublie(null, '1'));

// ---- environnementSansBase : aucune variable de base heritee n'atteint le fils -----------------------------------------
{
  const e = environnementSansBase({
    PATH: 'p',
    NODE_ENV: 'test',
    DATABASE_URL: 'u',
    database_url: 'u',
    PGPASSWORD: 'u',
    PGHOST: 'u',
    POSTGRES_URL: 'u',
    PRISMA_QUELCONQUE: 'u',
    DIRECT_URL: 'u',
    SHADOW_DATABASE_URL: 'u',
    APP_DB_HOST: 'u',
    // Un nom a chiffre, ou « DB » en debut ou en fin de nom, designe aussi une base.
    DATABASE_URL_2: 'u',
    PG2HOST: 'u',
    DB_URL: 'u',
    APP_DB: 'u',
    // Temoins GARDES : un nom voisin qui ne designe aucune base PostgreSQL ne doit pas disparaitre,
    // sinon « rien ne reste » passerait aussi avec une expression qui retire tout.
    DEBUG: 'd',
    NODE_DEBUG: 'd',
    DBUS_SESSION_BUS_ADDRESS: 'd',
    REDIS_URL: 'd',
  });
  ok(
    'environnementSansBase : les variables de base partent, les temoins voisins restent',
    Object.keys(e).sort().join() ===
      'DBUS_SESSION_BUS_ADDRESS,DEBUG,NODE_DEBUG,NODE_ENV,PATH,REDIS_URL',
    Object.keys(e).sort().join(),
  );
}

// ---- cibleDe : une adresse qui ne nomme pas l'ombre et son role est refusee AVANT toute connexion -----------------------
ok(
  'cibleDe : base de dev nommee = refus',
  cibleDe({ DATABASE_URL: adresse(ROLE, 'fxmily') }) === 'refus-avant-connexion',
);
ok(
  'cibleDe : autre role = refus',
  cibleDe({ DATABASE_URL: adresse('postgres', BASE) }) === 'refus-avant-connexion',
);
ok('cibleDe : adresse absente = null', cibleDe({}) === null);
ok('cibleDe : adresse illisible = null', cibleDe({ DATABASE_URL: 'pas une adresse' }) === null);
// L'ombre et son role nommes, mais rien n'ecoute sur le port 1 : la lecture echoue, donc null (et jamais « conforme »).
ok(
  'cibleDe : ombre nommee mais injoignable = null',
  cibleDe({ ...environnementSansBase(process.env), DATABASE_URL: adresse(ROLE, BASE) }) === null,
);

// ---- codeDeSortie : 1 si une mesure est rouge, sinon le code du fils, 2 sans fils ---------------------------------------
{
  const vert = {
    journauxLus: true,
    fuites: 0,
    repos: 'absent',
    contenuEgal: true,
    verrouTenu: true,
    sessionsLues: true,
  };
  ok('codeDeSortie : fils 0', codeDeSortie({ ...vert, codeFils: 0 }) === 0);
  ok(
    'codeDeSortie : verrou perdu pendant la passe = 1',
    codeDeSortie({ ...vert, codeFils: 0, verrouTenu: false }) === 1,
  );
  // Une mesure absente n'est jamais verte (un juge qui rend 0 sur le vide ne juge rien).
  ok(
    'codeDeSortie : verrou non mesure = 1',
    codeDeSortie({ ...vert, codeFils: 0, verrouTenu: undefined }) === 1,
  );
  ok(
    'codeDeSortie : sessions restantes illisibles = 1',
    codeDeSortie({ ...vert, codeFils: 0, sessionsLues: false }) === 1,
  );
  ok(
    'codeDeSortie : sessions non mesurees = 1',
    codeDeSortie({ ...vert, codeFils: 0, sessionsLues: undefined }) === 1,
  );
  // L3c B3-04 : les quatre autres mesures, absentes, ne sont jamais vertes non plus.
  ok(
    'codeDeSortie : fuites non mesurees = 1',
    codeDeSortie({ ...vert, codeFils: 0, fuites: undefined }) === 1,
  );
  ok(
    'codeDeSortie : mot de passe non mesure = 1',
    codeDeSortie({ ...vert, codeFils: 0, repos: undefined }) === 1,
  );
  ok(
    'codeDeSortie : journal non mesure = 1',
    codeDeSortie({ ...vert, codeFils: 0, journauxLus: undefined }) === 1,
  );
  ok(
    'codeDeSortie : contenu non mesure = 1',
    codeDeSortie({ ...vert, codeFils: 0, contenuEgal: undefined }) === 1,
  );
  ok('codeDeSortie : fils 7 rendu', codeDeSortie({ ...vert, codeFils: 7 }) === 7);
  ok('codeDeSortie : aucun fils = 2', codeDeSortie({ ...vert, codeFils: null }) === 2);
  ok('codeDeSortie : fuite = 1', codeDeSortie({ ...vert, codeFils: 0, fuites: 1 }) === 1);
  ok(
    'codeDeSortie : mot de passe pose = 1',
    codeDeSortie({ ...vert, codeFils: 0, repos: 'present' }) === 1,
  );
  ok(
    'codeDeSortie : journal illisible = 1',
    codeDeSortie({ ...vert, codeFils: 0, journauxLus: false }) === 1,
  );
  ok(
    'codeDeSortie : contenu change = 1',
    codeDeSortie({ ...vert, codeFils: 0, contenuEgal: false }) === 1,
  );
  ok(
    'codeDeSortie : rouge sans fils = 1',
    codeDeSortie({ ...vert, codeFils: null, repos: 'present' }) === 1,
  );
}

// ---- E2 : la cible lue n'est pas l'ombre -> code 2, et AUCUN fils (le vrai lanceur est en place, temoin a l'appui) -----
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'sonde-servir-'));
const temoin = path.join(dossier, 'fils-lance');
const S = SECRETS[3];
const envFils = { ...environnementSansBase(process.env), DATABASE_URL: adresse(ROLE, BASE, S) };
const ecrireTemoin = [
  process.execPath,
  '-e',
  `require('fs').writeFileSync(${JSON.stringify(temoin)}, '1')`,
];
const puits = () => {
  const t = { texte: '', write: (x) => (t.texte += x) };
  return t;
};
const vert = {
  journauxLus: true,
  repos: 'absent',
  contenuEgal: true,
  verrouTenu: true,
  sessionsLues: true,
};
for (const [nom, cible] of [
  ['base de dev', `fxmily ${ROLE}`],
  ['autre role', `${BASE} postgres`],
  ['refus avant connexion', 'refus-avant-connexion'],
  ['injoignable', null],
]) {
  const lignes = [];
  const r = await filsSiOmbre(ecrireTemoin, envFils, S, {
    lireCible: () => cible,
    annoncer: (l) => lignes.push(l),
  });
  ok(`E2 ${nom} : aucun fils lance`, r.codeFils === null && !fs.existsSync(temoin));
  ok(`E2 ${nom} : code 2`, codeDeSortie({ ...vert, ...r }) === 2);
  ok(
    `E2 ${nom} : cible annoncee puis refus`,
    lignes.length === 2 &&
      lignes[0] === `SERVIR-CIBLE ${cible ?? 'injoignable'}` &&
      lignes[1].startsWith('SERVIR-REFUS '),
    lignes.join(' / '),
  );
}
{
  // Temoin du temoin : la MEME commande, cible conforme, est bien lancee (sinon « aucun fils » ne prouverait rien).
  let recu = null;
  const lignes = [];
  const r = await filsSiOmbre(ecrireTemoin, envFils, S, {
    lireCible: (e) => ((recu = e), `${BASE} ${ROLE}`),
    lancer: (c, e, m) => lancerFils(c, e, m, [puits(), puits()]),
    annoncer: (l) => lignes.push(l),
  });
  ok('E2 temoin : cible conforme, le fils est lance', r.codeFils === 0 && fs.existsSync(temoin));
  ok('E2 : la cible est lue avec l environnement exact du fils', recu === envFils);
  ok('E2 : cible annoncee, aucun refus', lignes.join('|') === `SERVIR-CIBLE ${BASE} ${ROLE}`);
  ok('E2 temoin : code du fils rendu', codeDeSortie({ ...vert, ...r }) === 0);
}

// ---- lancerFils : code rendu, flux relayes et masques, signal, commande introuvable -------------------------------------
{
  const r7 = await lancerFils([process.execPath, '-e', 'process.exit(7)'], envFils, S, [
    puits(),
    puits(),
  ]);
  ok('lancerFils : code 7 rendu', r7.codeFils === 7 && r7.fuites === 0, JSON.stringify(r7));

  const so = puits();
  const se = puits();
  const bavard =
    "console.log('URL', Boolean(process.env.DATABASE_URL));console.log(process.env.DATABASE_URL);console.error(process.env.DATABASE_URL)";
  const rb = await lancerFils([process.execPath, '-e', bavard], envFils, S, [so, se]);
  ok('lancerFils : le fils recoit DATABASE_URL', so.texte.startsWith('URL true\n'));
  ok(
    'lancerFils : deux fuites comptees, une par flux',
    rb.codeFils === 0 && rb.fuites === 2,
    JSON.stringify(rb),
  );
  ok(
    'lancerFils : sortie standard masquee',
    compterSecret(so.texte, S) === 0 && compterSecret(so.texte, MASQUE) === 1,
  );
  ok(
    'lancerFils : erreur standard masquee',
    compterSecret(se.texte, S) === 0 && compterSecret(se.texte, MASQUE) === 1,
  );
  ok('lancerFils : une fuite rend le code 1', codeDeSortie({ ...vert, ...rb }) === 1);

  const rs = await lancerFils([process.execPath, '-e', 'process.kill(process.pid)'], envFils, S, [
    puits(),
    puits(),
  ]);
  ok(
    'lancerFils : fils arrete par signal, la promesse se resout (le finally passe)',
    rs.codeFils === 1,
    JSON.stringify(rs),
  );

  const ra = await lancerFils(['commande-absente-de-ce-poste-xyz'], envFils, S, [puits(), puits()]);
  ok(
    'lancerFils : commande introuvable = 127',
    ra.codeFils === 127 && ra.fuites === 0,
    JSON.stringify(ra),
  );

  ok(
    'lancerFils : aucun relais de signal ne reste pose',
    ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'].every((s) => process.listenerCount(s) === 0),
  );
}

// ---- Le relais de signal, l'arbre du fils, la fin bornee, le verrou, la garde -------------
// Aucune console : le signal est EMIS dans ce processus (`process.emit`), ce que recoit un ecouteur pose par la sonde.
const SIGS = ['SIGINT', 'SIGTERM', 'SIGHUP', 'SIGBREAK'];
const ecouteurs = () => SIGS.reduce((t, s) => t + process.listenerCount(s), 0);
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const sous = (promesse, ms) => Promise.race([promesse, attendre(ms).then(() => 'HORS-DELAI')]);
const vivant = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const jusqua = async (cond, ms = 10000) => {
  for (const fin = Date.now() + ms; Date.now() < fin; await attendre(50)) if (cond()) return true;
  return cond();
};
const tuer = (pid) => {
  if (!pid || !vivant(pid)) return;
  if (process.platform === 'win32')
    spawnSync('taskkill', ['/T', '/F', '/PID', String(pid)], { stdio: 'ignore' });
  else
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      /* deja fini */
    }
};
const pidAnnonce = (lignes) =>
  Number(
    (/^SERVIR-PID-FILS (\d+)$/.exec(lignes.find((l) => l.startsWith('SERVIR-PID')) ?? '') ??
      [])[1] ?? 0,
  );
const DORMEUR = 'setInterval(() => {}, 1000)';
{
  // M1 : un signal recu par la sonde pendant la vie du fils l'arrete, et la promesse se resout (le finally passe).
  const lignes = [];
  const p = lancerFils([process.execPath, '-e', DORMEUR], envFils, S, [puits(), puits()], (l) =>
    lignes.push(l),
  );
  const pid = pidAnnonce(lignes);
  ok('relais : le numero du fils est annonce des son lancement', pid > 0, lignes.join(' / '));
  await jusqua(() => vivant(pid), 5000);
  ok('relais : un ecouteur par signal pendant la vie du fils', ecouteurs() === SIGS.length);
  process.emit('SIGINT');
  const r = await sous(p, 15000);
  ok(
    'relais : SIGINT recu par la sonde arrete le fils, la promesse se resout, l arret est dit',
    r !== 'HORS-DELAI' && r.codeFils === 1 && r.arret === 'SIGINT',
    JSON.stringify(r),
  );
  ok('relais : le fils est arrete', await jusqua(() => !vivant(pid)));
  tuer(pid);
  ok('relais : aucun ecouteur ne reste', ecouteurs() === 0, String(ecouteurs()));
  const rn = await lancerFils([process.execPath, '-e', ''], envFils, S, [puits(), puits()]);
  ok('relais : une fin normale ne dit aucun arret', rn.codeFils === 0 && rn.arret === null);
}
{
  // m3 : un fils qui a son propre enfant (un serveur) : le relais arrete l'ARBRE, sinon le petit-fils tient les flux et
  // la sonde n'arrive jamais a son finally. Sous Windows le petit-fils est `detached` : un enfant ordinaire de node y
  // meurt avec son parent, et ce cas passerait aussi avec un arret du seul fils (un fils `cmd /c` n'a pas cette chance).
  const famille = `const g = require('child_process').spawn(process.execPath, ['-e', ${JSON.stringify(DORMEUR)}], { stdio: 'inherit', detached: process.platform === 'win32', windowsHide: true }); console.log('PETIT-FILS ' + g.pid); ${DORMEUR}`;
  const so = puits();
  const lignes = [];
  const p = lancerFils([process.execPath, '-e', famille], envFils, S, [so, puits()], (l) =>
    lignes.push(l),
  );
  const petit = () => Number((/PETIT-FILS (\d+)/.exec(so.texte) ?? [])[1] ?? 0);
  await jusqua(() => petit() > 0);
  ok('arbre : le petit-fils vit avant le signal', petit() > 0 && vivant(petit()), so.texte);
  process.emit('SIGTERM');
  const r = await sous(p, 15000);
  ok(
    'arbre : la promesse se resout alors que le petit-fils tenait les flux',
    r !== 'HORS-DELAI' && r.arret === 'SIGTERM',
    JSON.stringify(r),
  );
  ok('arbre : le petit-fils est arrete avec le fils', await jusqua(() => !vivant(petit())));
  tuer(petit());
  tuer(pidAnnonce(lignes));
}
{
  // m3 (suite) : le fils finit SEUL en laissant un petit-fils qui tient ses flux : la fin est bornee (la sonde n'attend
  // pas ce petit-fils pour retirer le mot de passe), le code du fils est rendu. Le petit-fils est `detached` : sous
  // Windows, un enfant ordinaire meurt avec son parent (mesure : sans cela, ce cas ne prouvait rien).
  const orphelin = `const g = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'inherit', detached: true, windowsHide: true }); g.unref(); console.log('PETIT-FILS ' + g.pid); setTimeout(() => process.exit(5), 300)`;
  const so = puits();
  const debut = Date.now();
  const r = await sous(
    lancerFils([process.execPath, '-e', orphelin], envFils, S, [so, puits()]),
    20000,
  );
  const petit = Number((/PETIT-FILS (\d+)/.exec(so.texte) ?? [])[1] ?? 0);
  ok(
    'fin bornee : le code du fils est rendu sans attendre le petit-fils qui tient les flux',
    r !== 'HORS-DELAI' && r.codeFils === 5 && Date.now() - debut < 15000,
    `${JSON.stringify(r)} ${Date.now() - debut} ms`,
  );
  ok('fin bornee : le petit-fils vivait encore (sinon ce cas ne prouve rien)', vivant(petit));
  tuer(petit);
}
{
  // m5 : la garde couvre toute la fenetre ou le mot de passe est pose, pas seulement la vie du fils.
  let pendant = -1;
  let apresFils = -1;
  const rendu = await sousGarde(async (recu) => {
    pendant = ecouteurs();
    const p = lancerFils([process.execPath, '-e', DORMEUR], envFils, S, [puits(), puits()]);
    await attendre(300);
    process.emit('SIGBREAK');
    await sous(p, 15000);
    apresFils = ecouteurs();
    process.emit('SIGINT'); // un second signal entre la fin du fils et le retrait : la garde est encore la
    return recu();
  });
  ok(
    'garde : posee avant le fils, un ecouteur par signal',
    pendant === SIGS.length,
    String(pendant),
  );
  ok('garde : encore posee apres la fin du fils', apresFils === SIGS.length, String(apresFils));
  ok('garde : le premier signal recu est note', rendu === 'SIGBREAK', String(rendu));
  ok('garde : retiree apres le bloc', ecouteurs() === 0, String(ecouteurs()));
  let leve = false;
  await sousGarde(async () => {
    throw new Error('x');
  }).catch(() => (leve = true));
  ok('garde : retiree aussi quand le bloc leve', leve && ecouteurs() === 0);
}
{
  // m4 : rendre le verrou quand sa session est deja finie ne doit pas attendre un `close` deja passe.
  const mort = spawn(process.execPath, ['-e', ''], { stdio: ['pipe', 'ignore', 'ignore'] });
  await new Promise((f) => mort.on('close', f));
  ok(
    'verrou : session deja finie = rendu tout de suite, et dit perdu',
    (await sous(rendreVerrou(mort, 'x'), 5000)) === false,
  );
  // « tenu » = la session REPOND t a la liberation et sort en 0, dans un delai borne.
  const session = (code) =>
    spawn(process.execPath, ['-e', code], { stdio: ['pipe', 'pipe', 'ignore'] });
  const fin = (texte, c = 0) =>
    `process.stdin.resume(); process.stdin.on('end', () => { ${texte ? `console.log('${texte}');` : ''} process.exit(${c}); })`;
  const rendu = (code, delai) => sous(rendreVerrou(session(code), 'x', delai), 8000);
  ok('verrou : reponse t et code 0 = tenu', (await rendu(fin('t'))) === true);
  ok('verrou : reponse f = perdu', (await rendu(fin('f'))) === false);
  ok('verrou : session muette = perdu', (await rendu(fin(''))) === false);
  ok('verrou : reponse t mais code 2 = perdu', (await rendu(fin('t', 2))) === false);
  const sourde = session('setInterval(() => {}, 1000)');
  ok(
    'verrou : attente bornee (session qui ne finit pas = perdu)',
    (await sous(rendreVerrou(sourde, 'x', 500), 8000)) === false,
  );
  tuer(sourde.pid);
}
{
  // M2 : par le vrai lanceur, la ligne du numero du fils suit la cible (c'est elle qu'on tue, jamais la sonde).
  const lignes = [];
  const r = await filsSiOmbre([process.execPath, '-e', ''], envFils, S, {
    lireCible: () => `${BASE} ${ROLE}`,
    annoncer: (l) => lignes.push(l),
  });
  ok(
    'M2 : SERVIR-CIBLE puis SERVIR-PID-FILS, par le vrai lanceur',
    r.codeFils === 0 &&
      lignes.length === 2 &&
      lignes[0] === `SERVIR-CIBLE ${BASE} ${ROLE}` &&
      /^SERVIR-PID-FILS \d+$/.test(lignes[1]),
    lignes.join(' / '),
  );
}
// ---- L'ASSEMBLAGE de la passe, joue sans base (dependances injectees) -------------------
{
  const erreursAvant = process.stdout.listenerCount('error');
  const journal = [];
  const note = (nom) => journal.push(`${nom}:${ecouteurs()}`);
  let protegees = null;
  const r = await fenetreOuverte({
    poser: () => (note('poser'), true),
    corps: async () => {
      note('corps');
      // Sans gestionnaire, cette emission LEVE : on la rattrape pour que le manque soit un cas rouge, pas un arret du banc.
      try {
        process.stdout.emit('error', new Error('sortie fermee par le parent'));
        protegees = true;
      } catch {
        protegees = false;
      }
      return { codeFils: 3, fuites: 1, arret: null };
    },
    retirer: () => note('retirer'),
    fermerSessions: () => (note('sessions'), '2'),
    annoncer: () => {},
  });
  ok(
    'fenetre : ordre poser, corps, retirer, sessions ; la garde est posee a chaque pas',
    journal.join(' ') === 'poser:4 corps:4 retirer:4 sessions:4',
    journal.join(' '),
  );
  ok(
    'fenetre : rend le corps, les sessions, aucun signal',
    r.codeFils === 3 && r.fuites === 1 && r.sessions === '2' && r.signal === null,
    JSON.stringify(r),
  );
  ok(
    'fenetre : sorties protegees pendant la passe ; garde et gestionnaires retires apres',
    protegees === true &&
      ecouteurs() === 0 &&
      process.stdout.listenerCount('error') === erreursAvant,
    `protegees=${protegees}`,
  );
  const j2 = [];
  const dit = [];
  const r2 = await fenetreOuverte({
    poser: () => false,
    corps: async () => (j2.push('corps'), {}),
    retirer: () => j2.push('retirer'),
    fermerSessions: () => '0',
    annoncer: (l) => dit.push(l),
  });
  ok(
    'fenetre : pose refusee = aucun corps, retrait fait, refus dit',
    j2.join() === 'retirer' && r2.codeFils === null && (dit[0] ?? '').startsWith('SERVIR-REFUS '),
    `${j2.join()} ${JSON.stringify(r2)} ${dit.join()}`,
  );
  const j3 = [];
  let leve = '';
  await fenetreOuverte({
    poser: () => true,
    corps: async () => {
      throw new Error('casse');
    },
    retirer: () => j3.push('retirer'),
    fermerSessions: () => '0',
    annoncer: () => {},
  }).catch((e) => (leve = e.message));
  ok(
    'fenetre : corps qui leve = retrait fait, erreur rendue, garde retiree',
    leve === 'casse' && j3.join() === 'retirer' && ecouteurs() === 0,
    `${leve} ${j3.join()} ${ecouteurs()}`,
  );
  // Un signal pendant la vie d'un VRAI fils, puis un second pendant la fermeture des sessions (m4) : le fils est arrete,
  // le retrait passe, les sessions se ferment encore sous la garde.
  const j4 = [];
  const r4 = await sous(
    fenetreOuverte({
      poser: () => true,
      corps: () => {
        const fils = lancerFils([process.execPath, '-e', DORMEUR], envFils, S, [puits(), puits()]);
        setTimeout(() => process.emit('SIGINT'), 400);
        return fils;
      },
      retirer: () => j4.push('retirer'),
      fermerSessions: () => (process.emit('SIGTERM'), j4.push(`sessions:${ecouteurs()}`), '0'),
      annoncer: () => {},
    }),
    20000,
  );
  ok(
    'fenetre : signal pendant le fils = fils arrete, retrait fait, sessions fermees sous la garde',
    r4 !== 'HORS-DELAI' &&
      r4.arret === 'SIGINT' &&
      r4.signal === 'SIGINT' &&
      j4.join() === 'retirer,sessions:4',
    `${JSON.stringify(r4)} ${j4.join()}`,
  );
}
{
  const deps = (plus = {}) => ({
    reste: () => false,
    empreinte: () => '5 abc',
    rendre: async () => true,
    poser: () => true,
    corps: async () => ({ codeFils: 0, fuites: 0, arret: null }),
    retirer: () => {},
    fermerSessions: () => '0',
    annoncer: () => {},
    ...plus,
  });
  const lu = { journauxLus: true, repos: 'absent' };
  const bilan = async (plus) => bilanServir(await passeServir(deps(plus)), lu);
  const b0 = await bilan();
  ok(
    'passe : propre = code du fils, verrou tenu, contenu egal, sessions fermees, aucun arret dit',
    b0.code === 0 &&
      b0.lignes.includes('SERVIR-VERROU tenu') &&
      b0.lignes.includes('SERVIR-CONTENU egal') &&
      b0.lignes.includes('SERVIR-SESSIONS-FERMEES 0') &&
      !b0.lignes.some((l) => l.startsWith('SERVIR-FILS-ARRETE')),
    b0.lignes.join(' / '),
  );
  const dit = [];
  await passeServir(deps({ reste: () => true, annoncer: (l) => dit.push(l) }));
  ok('passe : reste d arret annonce', dit[0] === 'SERVIR-RESTE-D-ARRET mot de passe remis a NULL');
  const b1 = await bilan({ rendre: async () => false });
  ok(
    'passe : verrou perdu = ligne et code 1',
    b1.code === 1 && b1.lignes.includes('SERVIR-VERROU perdu'),
  );
  const b2 = await bilan({ fermerSessions: () => '1 sur 2' });
  ok(
    'passe : sessions restantes = mesure rouge',
    b2.code === 1 && b2.lignes.includes('SERVIR-SESSIONS-FERMEES 1 sur 2'),
    b2.lignes.join(' / '),
  );
  const b3 = await bilan({ corps: async () => ({ codeFils: 1, fuites: 0, arret: 'SIGTERM' }) });
  ok(
    'passe : arret rapporte = ligne SERVIR-FILS-ARRETE',
    b3.code === 1 && b3.lignes.includes('SERVIR-FILS-ARRETE SIGTERM'),
    b3.lignes.join(' / '),
  );
  let k = 0;
  const b4 = await bilan({ empreinte: () => `${k++} x` });
  ok(
    'passe : contenu change = ecart et code 1',
    b4.code === 1 && b4.lignes.includes('SERVIR-CONTENU ecart'),
  );
  let rendu = false;
  let leve = '';
  await passeServir(
    deps({
      corps: async () => {
        throw new Error('casse');
      },
      rendre: async () => (rendu = true),
    }),
  ).catch((e) => (leve = e.message));
  ok('passe : le verrou est rendu meme si le corps leve', rendu && leve === 'casse');
  const e = environnementDuFils(
    { PATH: 'p', DATABASE_URL: 'ancienne', PGPASSWORD: 'x', DEBUG: 'd' },
    'neuve',
  );
  ok(
    'environnementDuFils : base du parent retiree, adresse posee, voisin garde',
    JSON.stringify(Object.keys(e)) ===
      JSON.stringify(['PATH', 'DEBUG', 'DATABASE_URL', 'AUTH_SECRET']) &&
      e.PATH === 'p' &&
      e.DEBUG === 'd' &&
      e.DATABASE_URL === 'neuve',
    Object.keys(e).join(','),
  );
}

// ---- Hote de next, secret de session, sessions du reseau, recomptage par gabarit -------
// Les fonctions neuves sont lues par l'espace de noms : absentes, chaque jugement rougit par son nom (jamais une erreur
// d'import qui tuerait le banc entier).
const {
  REPO,
  refusHote = () => 'fonction absente',
  codeSonde = () => 'fonction absente',
  jugerSessions = () => 'fonction absente',
} = sonde;
{
  // (a) un `next` sans -H 127.0.0.1 est refuse ; temoins : -p seul, -H 0.0.0.0 ; -H 127.0.0.1 accepte.
  const NEXT = ['node', path.join('apps', 'web', 'node_modules', 'next', 'dist', 'bin', 'next')];
  const DEV = [...NEXT, 'dev', '-p', '3001'];
  ok('(a) next -H 127.0.0.1 accepte', refusHote([...DEV, '-H', '127.0.0.1']) === null);
  ok(
    '(a) next --hostname 127.0.0.1 accepte',
    refusHote([...DEV, '--hostname', '127.0.0.1']) === null,
  );
  ok('(a) commande sans next : rien a juger', refusHote([process.execPath, '-e', '']) === null);
  for (const [nom, cmd] of [
    ['-p seul', DEV],
    ['-H 0.0.0.0', [...DEV, '-H', '0.0.0.0']],
    ['-H colle', [...DEV, '-H127.0.0.1']],
    ['--hostname=', [...DEV, '--hostname=127.0.0.1']],
    ['deux hotes', [...DEV, '-H', '127.0.0.1', '-H', '0.0.0.0']],
    ['-H sans valeur', [...DEV, '-H']],
    ['lanceur next.cmd', ['next.cmd', 'start']],
  ]) {
    const r = refusHote(cmd);
    ok(`(a) next refuse : ${nom}`, typeof r === 'string' && r.includes('-H 127.0.0.1'), String(r));
  }
  // Bout a bout, sans conteneur : PATH reduit au dossier de node, DOCKER_HOST sur un port mort ; un faux `next` qui
  // ecrit le temoin s'il est lance. Attendu : code 2, motif de l'hote en premiere ligne, aucun fils.
  const faux = path.join(dossier, 'next');
  fs.writeFileSync(faux, `require('fs').writeFileSync(${JSON.stringify(temoin)}, '1');\n`);
  const envMort = {
    PATH: path.dirname(process.execPath),
    SystemRoot: process.env.SystemRoot ?? '',
    DOCKER_HOST: 'tcp://127.0.0.1:1',
  };
  for (const [nom, hote] of [
    ['-p seul', []],
    ['-H 0.0.0.0', ['-H', '0.0.0.0']],
  ]) {
    fs.rmSync(temoin, { force: true });
    const r = spawnSync(
      process.execPath,
      [
        path.join(REPO, 'scripts', 'pedagogie', 'sonde-ombre.mjs'),
        '--servir',
        '--',
        process.execPath,
      ].concat([faux, 'dev', '-p', '3001', ...hote]),
      { env: envMort, encoding: 'utf8', timeout: 60000 },
    );
    const premiere = String(r.stdout ?? '').split('\n')[0];
    ok(
      `(a) --servir refuse ${nom} : code 2, motif de l hote, aucun fils`,
      r.status === 2 &&
        /^FAIL-AVEUGLE .*-H 127\.0\.0\.1/.test(premiere) &&
        !String(r.stdout).includes('SERVIR-PID-FILS') &&
        !fs.existsSync(temoin),
      `${r.status} ${premiere}`,
    );
  }

  // (b) AUTH_SECRET du fils tire au hasard a chaque passe ; la valeur publique de e2e.yml n'atteint jamais le fils ;
  // jamais imprime (masque et compte). La valeur publique n'est jamais ecrite dans une sortie du banc.
  const e2e = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'e2e.yml'), 'utf8');
  const publique = (/AUTH_SECRET:\s*['"]?([A-Za-z0-9+/=_-]{16,})/.exec(e2e) || [])[1];
  ok('(b) temoin : e2e.yml porte une valeur publique de AUTH_SECRET', Boolean(publique));
  const e1 = environnementDuFils(
    { ...environnementSansBase(process.env), AUTH_SECRET: publique, NEXTAUTH_SECRET: publique },
    adresse(ROLE, BASE, S),
  );
  const e2 = environnementDuFils({ PATH: 'p' }, 'neuve');
  ok(
    '(b) secret de session tire au hasard, la valeur de e2e.yml refusee',
    /^[0-9a-f]{64}$/.test(e1.AUTH_SECRET ?? '') &&
      e1.AUTH_SECRET !== publique &&
      !('NEXTAUTH_SECRET' in e1),
  );
  ok(
    '(b) un secret neuf a chaque passe',
    /^[0-9a-f]{64}$/.test(e2.AUTH_SECRET ?? '') && e1.AUTH_SECRET !== e2.AUTH_SECRET,
  );
  const sortie = puits();
  const lignes = [];
  const rb = await filsSiOmbre(
    [process.execPath, '-e', 'process.stdout.write(`s=${process.env.AUTH_SECRET}\\n`)'],
    e1,
    S,
    {
      lireCible: () => `${BASE} ${ROLE}`,
      lancer: (c, e, m) => lancerFils(c, e, m, [sortie, puits()]),
      annoncer: (l) => lignes.push(l),
    },
  );
  ok(
    '(b) secret de session jamais relaye : masque et compte comme une fuite',
    rb.codeFils === 0 &&
      rb.fuites === 1 &&
      !sortie.texte.includes(e1.AUTH_SECRET) &&
      sortie.texte === `s=${MASQUE}\n`,
    `${rb.codeFils} ${rb.fuites}`,
  );
  ok('(b) une fuite du secret de session rend le code 1', codeDeSortie({ ...vert, ...rb }) === 1);

  // (c) M1 de L0-4 : --sonde compte les sessions du role venues du reseau ; une seule qui vit (E5) = code 1.
  const sv = { base: BASE, role: ROLE, isole: true, repos: 'absent', sessionsReseau: '0' };
  ok('(c) --sonde conforme = 0', codeSonde(sv) === 0);
  ok(
    '(c) --sonde : une session du reseau (E5) = 1',
    codeSonde({ ...sv, sessionsReseau: '1' }) === 1,
  );
  ok(
    '(c) --sonde : sessions illisibles = 1',
    codeSonde({ ...sv, sessionsReseau: 'illisible' }) === 1,
  );
  ok(
    '(c) --sonde : sessions non mesurees = 1',
    codeSonde({ ...sv, sessionsReseau: undefined }) === 1,
  );
  ok('(c) --sonde : isolement ouvert = 1', codeSonde({ ...sv, isole: false }) === 1);
  ok('(c) --sonde : mot de passe present = 1', codeSonde({ ...sv, repos: 'present' }) === 1);
  ok(
    '(c) --sonde : autre cible = 2',
    codeSonde({ ...sv, role: 'postgres', sessionsReseau: '1' }) === 2,
  );

  // (d) m1 de L0-4 par gabarit : sur une copie sans fermeture, 2 visees et 2 restantes doivent rougir (« 0 sur 2 ») ;
  // le sabotage « recomptage ignore » (restantes === '0' devient true) rend « 2 » et doit etre tue ici.
  const js = (visees, restantes, codeF = 0, codeR = 0) =>
    jugerSessions({ codeF, codeR, visees, restantes });
  ok('(d) recomptage : 2 visees, 0 restante = 2', js('2', '0') === '2');
  ok('(d) recomptage gabarit E2 : 2 visees, 2 restantes = 0 sur 2', js('2', '2') === '0 sur 2');
  ok('(d) recomptage : 2 visees, 1 restante = 1 sur 2', js('2', '1') === '1 sur 2');
  ok('(d) recomptage : fermeture en echec = illisible', js('2', '0', 1) === 'illisible');
  ok('(d) recomptage : recompte en echec = illisible', js('2', '0', 0, 1) === 'illisible');
  ok('(d) recomptage : sortie vide = illisible', js('2', undefined) === 'illisible');
  ok('(d) recomptage : forme autre = illisible', js('x', '0') === 'illisible');
  const bd = bilanServir(
    { codeFils: 0, fuites: 0, arret: null, sessions: js('2', '2'), verrouTenu: true },
    { journauxLus: true, repos: 'absent' },
  );
  ok('(d) gabarit E2 : le bilan rougit (code 1)', bd.code === 1, bd.lignes.join(' / '));
}

// ---- L0c v3 : la DERNIERE ligne de l'artefact de --preparer est `VERDICT <VERT|ROUGE> code=<n>`, egale au code rendu,
// posee par une seule fonction au point de sortie. Chaque cause de rouge (les sept mesures de l'artefact, plus le verrou
// perdu) rend ROUGE code=1 ; le temoin vert reste VERT code=0 ; un refus d'environnement rend ROUGE code=2, meme sur un
// artefact PERIME qui disait VERT. Fonctions lues par l'espace de noms : absentes, chaque jugement rougit par son nom.
const {
  codePreparation = () => 'fonction absente',
  ligneVerdict = () => 'fonction absente',
  sortirPreparation = () => 'fonction absente',
} = sonde;
{
  const vert = {
    deploy: 0,
    ecart: 0,
    temoinEcart: 2,
    journauxLus: true,
    fuites: 0,
    octets13: 0,
    ecartsSomme: 0,
    repos: 'absent',
    verrouTenu: true,
  };
  ok('(v) temoin : sept mesures vertes et verrou tenu = code 0', codePreparation(vert) === 0);
  ok(
    '(v) temoin : VERDICT VERT code=0',
    ligneVerdict(0) === 'VERDICT VERT code=0',
    ligneVerdict(0),
  );
  for (const [nom, plus] of [
    ['DEPLOY ECHEC', { deploy: 1 }],
    ['ECART 2', { ecart: 2 }],
    ['TEMOIN-ECART 0', { temoinEcart: 0 }],
    ['MOT-DE-PASSE-DANS-JOURNAUX 3', { fuites: 3 }],
    ['MOT-DE-PASSE-DANS-JOURNAUX illisible', { journauxLus: false }],
    ['OCTETS-13 4', { octets13: 4 }],
    ['SOMMES-DE-CONTROLE ecarts=1', { ecartsSomme: 1 }],
    ['MOT-DE-PASSE-AU-REPOS present', { repos: 'present' }],
    ['TEMOIN-ECART 1', { temoinEcart: 1 }],
    ['VERROU perdu', { verrouTenu: false }],
  ]) {
    const c = codePreparation({ ...vert, ...plus });
    ok(
      `(v) cause ${nom} : code 1 et VERDICT ROUGE code=1`,
      c === 1 && ligneVerdict(c) === 'VERDICT ROUGE code=1',
      `${c} ${ligneVerdict(c)}`,
    );
  }
  ok(
    '(v) refus d environnement : VERDICT ROUGE code=2',
    ligneVerdict(2) === 'VERDICT ROUGE code=2',
  );
  // Une mesure ABSENTE (prisma tue par un signal rend un status nul, une lecture vide) rougit.
  for (const k of Object.keys(vert))
    for (const v of [null, undefined]) {
      const c = codePreparation({ ...vert, [k]: v });
      ok(`(v) mesure absente ${k}=${v} : code 1`, c === 1, `${c}`);
    }
  // La seule sortie : les lignes de mesure et le verdict, en DERNIERE ligne, ecrits en une fois sur un artefact PERIME
  // (rien de l'ancien contenu ne survit), puis le meme code est rendu.
  const art = path.join(dossier, 'v', '06-ombre.txt');
  fs.mkdirSync(path.dirname(art), { recursive: true });
  for (const code of [0, 1, 2]) {
    fs.writeFileSync(art, '# produit-par: perime\nVERDICT VERT code=0\n');
    let rendu = 'non-quitte';
    sortirPreparation(code, {
      fichier: art,
      lignes: ['# produit-par: banc', 'OCTETS-13 0', 'MOT-DE-PASSE-AU-REPOS absent'],
      quitter: (c) => (rendu = c),
      annoncer: () => {},
    });
    const l = fs.readFileSync(art, 'utf8').split('\n').filter(Boolean);
    ok(
      `(v) sortie ${code} : mesures puis verdict en derniere ligne, perime efface, meme code rendu`,
      l.length === 4 &&
        l[3] === ligneVerdict(code) &&
        l[0] === '# produit-par: banc' &&
        rendu === code,
      `${rendu} ${JSON.stringify(l)}`,
    );
  }
  // Bout a bout, sans conteneur (PATH reduit au dossier de node, DOCKER_HOST sur un port mort) : un artefact PERIME
  // qui dit VERT ne survit pas a un refus d'environnement ; il ne reste que VERDICT ROUGE code=2, egal au code rendu.
  fs.writeFileSync(art, '# produit-par: perime\nVERDICT VERT code=0\n');
  const r = spawnSync(
    process.execPath,
    [path.join(REPO, 'scripts', 'pedagogie', 'sonde-ombre.mjs'), '--preparer', '--sortie', art],
    {
      env: {
        PATH: path.dirname(process.execPath),
        SystemRoot: process.env.SystemRoot ?? '',
        DOCKER_HOST: 'tcp://127.0.0.1:1',
      },
      encoding: 'utf8',
      timeout: 60000,
    },
  );
  const lu = fs.readFileSync(art, 'utf8').split('\n').filter(Boolean);
  ok(
    '(v) bout a bout : refus d environnement, code 2, artefact perime remplace par VERDICT ROUGE code=2',
    r.status === 2 && lu.length === 1 && lu[0] === 'VERDICT ROUGE code=2',
    `${r.status} ${JSON.stringify(lu)}`,
  );
  ok(
    '(v) bout a bout : la sortie standard finit par le meme verdict',
    String(r.stdout ?? '')
      .trim()
      .split('\n')
      .at(-1) === 'VERDICT ROUGE code=2',
    String(r.stdout ?? '').trim(),
  );
  // Un refus AU CHARGEMENT (docker-compose.dev.yml lu avant preparer) ne garde jamais l'artefact
  // perime. La sonde est copiee hors du depot, a cote d'un compose fautif ; aucun conteneur, aucune base.
  for (const [nom, compose] of [
    [
      'container_name absent',
      'services:\n  db:\n    environment:\n      POSTGRES_USER: u\n      POSTGRES_DB: d\n    ports:\n      - "127.0.0.1:5999:5432"\n',
    ],
    [
      'base de dev nommee comme l ombre',
      'services:\n  db:\n    container_name: c\n    environment:\n      POSTGRES_USER: u\n      POSTGRES_DB: fxmily_shadow\n    ports:\n      - "127.0.0.1:5999:5432"\n',
    ],
  ]) {
    const hors = path.join(dossier, 'hors', nom.replace(/[^a-z]+/g, '-'));
    const s = path.join(hors, 'scripts', 'pedagogie', 'sonde-ombre.mjs');
    fs.mkdirSync(path.dirname(s), { recursive: true });
    fs.copyFileSync(path.join(REPO, 'scripts', 'pedagogie', 'sonde-ombre.mjs'), s);
    fs.writeFileSync(path.join(hors, 'docker-compose.dev.yml'), compose);
    const a = path.join(hors, '06-ombre.txt');
    fs.writeFileSync(a, '# produit-par: perime\nVERDICT VERT code=0\n');
    const q = spawnSync(process.execPath, [s, '--preparer', '--sortie', a], {
      encoding: 'utf8',
      timeout: 60000,
    });
    const lq = fs.readFileSync(a, 'utf8').split('\n').filter(Boolean);
    const so = String(q.stdout ?? '')
      .trim()
      .split('\n');
    ok(
      `(v) bout a bout, refus au chargement (${nom}) : code 2, artefact perime remplace par VERDICT ROUGE code=2`,
      q.status === 2 &&
        lq.length === 1 &&
        lq[0] === 'VERDICT ROUGE code=2' &&
        so.at(-1) === 'VERDICT ROUGE code=2' &&
        so[0].startsWith('FAIL-AVEUGLE '),
      `${q.status} ${JSON.stringify(lq)} ${JSON.stringify(so)}`,
    );
  }
}

// ---- Le CABLAGE mesure -> verdict de --preparer, de bout en bout, sans conteneur ni base. Chaque
// cause est injectee a la SOURCE de sa mesure (sortie de psql, de prisma, du journal, de git, du verrou), jamais au
// jugement ; le banc lit la derniere ligne de l'artefact ecrit par preparer() lui-meme, sur un artefact PERIME VERT.
{
  const { preparer = async () => 'fonction absente', ouvrirArtefact = () => {} } = sonde;
  const { createHash } = await import('node:crypto');
  const BLOB = Buffer.from('CREATE TABLE banc (id int);\n');
  const NOM = '20260101000000_banc';
  const SOMME = createHash('sha256').update(BLOB).digest('hex');
  const COMMIT = 'c0'.repeat(20);
  const jouer = async (nom, plus = {}) => {
    const o = {
      deploy: 0,
      ecart: 0,
      temoin: 2,
      fuitesPrisma: 0,
      fuitesJournal: 0,
      journal: 0,
      cr: 0,
      somme: SOMME,
      repos: 'absent',
      verrou: true,
      jeter: null,
      pendantRendu: null,
      ...plus,
    };
    const art = path.join(dossier, 'p', `${nom.replace(/[^A-Za-z0-9]+/g, '-')}.txt`);
    fs.mkdirSync(path.dirname(art), { recursive: true });
    fs.writeFileSync(art, '# produit-par: perime\nVERDICT VERT code=0\n');
    ouvrirArtefact(art);
    let mdp = 'non-pose'; // remplace par le mot de passe que la sonde pose (fuite() ne sert qu'apres)
    const rend = (s) => ({ code: 0, sortie: s ? `${s}\n` : '', erreurs: '' });
    const fuite = (k) => Array(k).fill(mdp).join(' ');
    const vu = [];
    let rendu = 'non-quitte';
    await preparer('HEAD', {
      psql: (role, base, sql) => {
        const p = /PASSWORD '([0-9a-f]{48})'/.exec(sql);
        if (p) mdp = p[1];
        if (sql === 'SHOW log_statement;') return rend('none');
        if (sql === 'SHOW log_min_duration_statement;') return rend('-1');
        if (sql === 'SHOW log_min_error_statement;') return rend('panic');
        if (sql.startsWith('SELECT pg_get_userbyid')) return rend(ROLE);
        if (sql.includes('to_regclass')) return rend('f');
        if (sql.includes('rolpassword')) return rend(o.repos);
        if (sql.includes('checksum')) return rend(`${NOM} ${o.somme}`);
        return rend('');
      },
      prisma: (args) =>
        args[1] === 'deploy'
          ? { code: o.deploy, texte: `Applying migration ${NOM}\n${fuite(o.fuitesPrisma)}` }
          : { code: args.includes('--from-config-datasource') ? o.ecart : o.temoin, texte: '' },
      git: (args) => (args[0] === 'rev-parse' ? `${COMMIT}\n` : BLOB),
      extraire: (rev, d) => {
        fs.writeFileSync(
          path.join(d, 'schema.prisma'),
          'datasource db {\n  provider = "postgresql"\n}\n',
        );
        return {
          migrations: [`apps/web/prisma/migrations/${NOM}/migration.sql`],
          cr: o.cr,
          empreinte: 'e'.repeat(64),
        };
      },
      prendreVerrou: async () => ({
        pris: true,
        relacher: async () => {
          o.pendantRendu?.(art);
          return o.verrou;
        },
      }),
      journal: () => {
        if (o.jeter === 'journal') throw Object.assign(new Error('banc'), { code: 'EBANC' });
        return o.journal === 0
          ? { status: 0, stdout: fuite(o.fuitesJournal), stderr: '' }
          : { status: 1, stdout: '', stderr: '' };
      },
      annoncer: (s) => {
        if (o.jeter === 'annonce' && s.startsWith('OMBRE-COMMIT')) throw new Error('banc');
        vu.push(s);
      },
      quitter: (c) => (rendu = c),
    });
    const l = fs.readFileSync(art, 'utf8').split('\n').filter(Boolean);
    return { rendu, l, vu, detail: `${rendu} ${JSON.stringify(l.slice(-3))}` };
  };
  const t = await jouer('temoin');
  ok(
    '(v) preparer, temoin : 14 mesures puis VERDICT VERT code=0, code 0, perime efface',
    t.rendu === 0 &&
      t.l.length === 15 &&
      t.l.at(-1) === 'VERDICT VERT code=0' &&
      t.l[0].startsWith('# produit-par: node scripts/pedagogie/sonde-ombre.mjs --preparer ') &&
      t.l.includes(`OMBRE-COMMIT ${COMMIT}`) &&
      !t.l.some((x) => x.includes('perime')) &&
      t.vu.at(-1) === 'VERDICT VERT code=0',
    t.detail,
  );
  for (const [nom, plus, ligne] of [
    ['DEPLOY ECHEC', { deploy: 1 }, 'DEPLOY ECHEC appliquees=1'],
    ['DEPLOY tue par un signal', { deploy: null }, 'DEPLOY ECHEC appliquees=1'],
    ['ECART 2', { ecart: 2 }, 'ECART 2'],
    ['TEMOIN-ECART 0', { temoin: 0 }, 'TEMOIN-ECART 0'],
    ['TEMOIN-ECART 1', { temoin: 1 }, 'TEMOIN-ECART 1'],
    ['MOT-DE-PASSE-DANS-JOURNAUX 3 (prisma)', { fuitesPrisma: 3 }, 'MOT-DE-PASSE-DANS-JOURNAUX 3'],
    [
      'MOT-DE-PASSE-DANS-JOURNAUX 2 (conteneur)',
      { fuitesJournal: 2 },
      'MOT-DE-PASSE-DANS-JOURNAUX 2',
    ],
    [
      'MOT-DE-PASSE-DANS-JOURNAUX illisible',
      { journal: 1 },
      'MOT-DE-PASSE-DANS-JOURNAUX illisible',
    ],
    ['OCTETS-13 4', { cr: 4 }, 'OCTETS-13 4'],
    ['SOMMES-DE-CONTROLE ecarts=1', { somme: 'f'.repeat(64) }, 'SOMMES-DE-CONTROLE ecarts=1'],
    ['MOT-DE-PASSE-AU-REPOS present', { repos: 'present' }, 'MOT-DE-PASSE-AU-REPOS present'],
    ['MOT-DE-PASSE-AU-REPOS illisible', { repos: '' }, 'MOT-DE-PASSE-AU-REPOS undefined'],
    [
      'VERROU perdu',
      { verrou: false },
      'VERROU perdu pendant la preparation : une autre passe a pu croiser celle-ci',
    ],
  ]) {
    const r = await jouer(nom, plus);
    ok(
      `(v) preparer, cause ${nom} : la mesure est dans l artefact, VERDICT ROUGE code=1 en derniere ligne, code 1`,
      r.rendu === 1 &&
        r.l.at(-1) === 'VERDICT ROUGE code=1' &&
        r.l.includes(ligne) &&
        r.vu.at(-1) === 'VERDICT ROUGE code=1',
      r.detail,
    );
  }
  // Une exception passe par la seule sortie ; apres TOUTES les mesures lues vertes, elle rougit encore.
  for (const [nom, jeter, n] of [
    ['EXCEPTION au journal du conteneur', 'journal', 2],
    ['EXCEPTION apres toutes les mesures', 'annonce', 16],
  ]) {
    const r = await jouer(nom, { jeter });
    ok(
      `(v) preparer, ${nom} : ligne EXCEPTION puis VERDICT ROUGE code=1, code 1`,
      r.rendu === 1 &&
        r.l.length === n &&
        r.l.at(-2).startsWith('EXCEPTION pendant la preparation : ') &&
        r.l.at(-1) === 'VERDICT ROUGE code=1',
      r.detail,
    );
  }
  // Une passe refusee (verrou tenu) vide le meme fichier et y pose son ROUGE code=2 PENDANT la passe
  // qui tient le verrou : celle-ci le reecrit en entier, ses mesures puis son verdict.
  const c = await jouer('passe refusee pendant la passe qui tient le verrou', {
    pendantRendu: (a) => fs.writeFileSync(a, 'VERDICT ROUGE code=2\n'),
  });
  ok(
    '(v) preparer, passe refusee sur le meme artefact : mesures gardees, VERDICT VERT code=0 seul et dernier',
    c.rendu === 0 &&
      c.l.length === 15 &&
      c.l.includes(`OMBRE-COMMIT ${COMMIT}`) &&
      c.l.filter((x) => x.startsWith('VERDICT ')).length === 1 &&
      c.l.at(-1) === 'VERDICT VERT code=0',
    c.detail,
  );
  // L'ouverture vide l'artefact : une passe TUEE ensuite laisse un fichier sans verdict, jamais le perime.
  const o = path.join(dossier, 'p', 'ouverture.txt');
  fs.writeFileSync(o, '# produit-par: perime\nVERDICT VERT code=0\n');
  ouvrirArtefact(o);
  ok(
    '(v) ouvrirArtefact : un artefact perime est vide des l ouverture',
    fs.readFileSync(o, 'utf8') === '',
  );
}
fs.rmSync(dossier, { recursive: true, force: true });

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  - ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
