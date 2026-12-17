#!/usr/bin/env node
// scripts/pedagogie/muter.mjs : applique une mutation declaree, rejoue la suite visee, restaure, journalise.
// contrat : REGLES §8 ter, cellule Porte de phase (un critere se prouve rouge sous mutation) ; phase 03, U7.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  appendFileSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const CONTRAT = `
muter.mjs  (contrat : REGLES §8 ter, cellule Porte de phase ; livre par la phase 03, consomme par 04, 08 et les suivantes)
--cible <fichier> --mutation <n> --journal <fichier>
    Lit la declaration (cible, n) dans docs/pedagogie/mutations.json (seul catalogue : muter ne porte aucune table) :
    { "cible", "n", "nom", "avant", "apres", "suite", "test" } ; "avant" doit paraitre UNE fois dans la cible ;
    "suite" est un fichier de test relatif a apps/web ; "test" est le titre complet (describe > it) du test vise.
    Remplace "avant" par "apres", joue pnpm --filter @fxmily/web exec vitest run <suite> --reporter=json dans un
    fichier temporaire, lit numFailedTests et numTotalTests, et cherche le test vise parmi les echecs.
    AJOUTE au journal (jamais il ne l'efface ni ne le tronque : le fichier de passe neuf est l'affaire de l'appelant) :
      MUTANT <n> ROUGE echecs=<k> tests=<t> vise=oui cible=<cible> <date ISO>    si k >= 1 ET le test vise a echoue ;
      MUTANT <n> SURVIT echecs=<k> tests=<t> vise=<oui|non> cible=<cible> <date ISO>   sinon ;
    puis restaure les octets d'origine (empreinte sha256 verifiee), rejoue la meme suite et ajoute
      MUTANT <n> RESTAURE echecs=<k> tests=<t> cible=<cible> <date ISO>.
    La date est toujours en fin de ligne. Codes : 0 si ROUGE puis RESTAURE echecs=0 tests>=1 ; 1 si SURVIT ou si la
    suite restauree n'est pas verte ; 2 FAIL-AVEUGLE <motif> sur stderr (declaration absente ou ambigue, "avant"
    absent ou multiple, rapport illisible, 0 test joue, empreinte non restauree, sauvegarde orpheline d'une passe
    coupee : le fichier est laisse tel quel et la sauvegarde nommee).
--temoin : juge un rapport fabrique ou le test vise a echoue (ROUGE attendu) et un autre ou seul un voisin a echoue
    (SURVIT attendu) ; imprime ROUGE muter <motif>, code 1.
--contrat : ce texte, code 0.
`;

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const CATALOGUE = join(RACINE, 'docs', 'pedagogie', 'mutations.json');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const aveugle = (m) => {
  process.stderr.write(`FAIL-AVEUGLE ${m}\n`);
  process.exit(2);
};
function iso(d = new Date()) {
  const o = -d.getTimezoneOffset();
  const p = (x) => String(Math.abs(x)).padStart(2, '0');
  return `${new Date(d.getTime() + o * 60000).toISOString().slice(0, 19)}${o >= 0 ? '+' : '-'}${p(Math.trunc(o / 60))}:${p(o % 60)}`;
}

/** Titre complet d'une assertion du rapport JSON de vitest : ancetres puis titre, joints par " > ". */
export const titreComplet = (a) => [...(a.ancestorTitles || []), a.title].join(' > ');

/** Lit un rapport JSON de vitest : comptes, et si le test vise figure parmi les echecs. */
export function lireRapport(rapport, testVise) {
  const k = rapport?.numFailedTests;
  const t = rapport?.numTotalTests;
  if (!Number.isInteger(k) || !Number.isInteger(t)) return null;
  const echoues = (rapport.testResults || []).flatMap((r) =>
    (r.assertionResults || []).filter((a) => a.status === 'failed').map(titreComplet),
  );
  return { echecs: k, tests: t, vise: echoues.includes(testVise) };
}

/** Verdict d'une passe mutee : ROUGE seulement si au moins un echec ET le test vise parmi eux. */
export const verdict = (r) => (r && r.tests >= 1 && r.echecs >= 1 && r.vise ? 'ROUGE' : 'SURVIT');

function modeTemoin() {
  const titre = 'bloc > le test vise';
  const fab = (echoues) => ({
    numFailedTests: echoues.length,
    numTotalTests: 3,
    testResults: [
      {
        assertionResults: ['le test vise', 'un voisin', 'un autre'].map((t) => ({
          ancestorTitles: ['bloc'],
          title: t,
          status: echoues.includes(t) ? 'failed' : 'passed',
        })),
      },
    ],
  });
  const vu = verdict(lireRapport(fab(['le test vise']), titre));
  const voisin = verdict(lireRapport(fab(['un voisin']), titre));
  if (vu === 'ROUGE' && voisin === 'SURVIT') {
    console.log(
      'ROUGE muter temoin : mutant tue par le test vise, et un echec voisin ne compte pas comme tue',
    );
    process.exit(1);
  }
  console.log(
    `VERT muter temoin : vu=${vu} voisin=${voisin} (le juge ne distingue plus le test vise)`,
  );
  process.exit(0);
}

function jouerSuite(suite) {
  const d = mkdtempSync(join(tmpdir(), 'muter-'));
  const sortie = join(d, 'vitest.json');
  // Une seule chaine de commande (pnpm est un .cmd sous Windows) : suite et dossier temporaire sont bornes a un
  // alphabet sans blanc ni metacaractere AVANT toute mutation (principal), la chaine ne se lit que d'une facon.
  const r = spawnSync(
    `pnpm --filter @fxmily/web exec vitest run ${suite} --reporter=json --outputFile=${sortie}`,
    {
      cwd: RACINE,
      encoding: 'utf8',
      shell: true,
      maxBuffer: 1 << 26,
    },
  );
  let rapport = null;
  try {
    rapport = JSON.parse(readFileSync(sortie, 'utf8'));
  } catch {
    rapport = null;
  }
  rmSync(d, { recursive: true, force: true });
  return { rc: r.status, rapport };
}

function principal(argv) {
  if (argv.includes('--contrat')) {
    process.stdout.write(CONTRAT.trimStart());
    process.exit(0);
  }
  if (argv.includes('--temoin')) modeTemoin();
  const opt = (k) => {
    const i = argv.indexOf(k);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const cible = opt('--cible');
  const n = Number(opt('--mutation'));
  const journal = opt('--journal');
  if (!cible || !Number.isInteger(n) || n < 1 || !journal)
    aveugle('usage : --cible <fichier> --mutation <n> --journal <fichier> (voir --contrat)');
  const abs = resolve(RACINE, cible);
  const rel = relative(RACINE, abs).split('\\').join('/');
  let origine;
  try {
    origine = readFileSync(abs);
  } catch (e) {
    if (e.code !== 'ENOENT' && e.code !== 'ENOTDIR') throw e;
    aveugle(`cible absente : ${rel}`);
  }
  let decls;
  try {
    decls = JSON.parse(readFileSync(CATALOGUE, 'utf8')).mutations;
  } catch {
    aveugle('catalogue illisible : docs/pedagogie/mutations.json');
  }
  const d = (decls || []).filter((m) => m.cible === rel && m.n === n);
  if (d.length !== 1) aveugle(`declaration (${rel}, ${n}) : ${d.length} trouvee(s), une exigee`);
  const { avant, apres, suite, test } = d[0];
  // "apres" vide est une suppression legitime ; il ne peut pas egaler "avant" (mutation nulle, qui survivrait toujours)
  if (
    ![avant, suite, test].every((x) => typeof x === 'string' && x.length > 0) ||
    typeof apres !== 'string' ||
    apres === avant
  )
    aveugle(`declaration (${rel}, ${n}) incomplete ou nulle`);
  const SUR = /^[A-Za-z0-9_.:/\\-]+$/;
  for (const x of [suite, tmpdir()])
    if (!SUR.test(x)) aveugle(`chemin hors alphabet sur (blanc ou metacaractere) : ${x}`);
  // The backup lives in a directory made by mkdtemp (random suffix, owner only) whose prefix names the target: a later
  // pass finds the backup of a cut pass by that prefix, as a directory or as a "<prefix>.orig" file.
  const prefixe = `muter-${sha(abs).slice(0, 16)}`;
  const orpheline = readdirSync(tmpdir()).find((x) => x.startsWith(prefixe));
  if (orpheline)
    aveugle(
      `sauvegarde orpheline d'une passe coupee : ${join(tmpdir(), orpheline, orpheline.endsWith('.orig') ? '' : 'cible.orig')} (comparer a ${rel}, restaurer a la main, puis la retirer)`,
    );
  const texte = origine.toString('utf8');
  const occ = texte.split(avant).length - 1;
  if (occ !== 1) aveugle(`"avant" parait ${occ} fois dans ${rel} (une exigee)`);
  const dossierSauvegarde = mkdtempSync(join(tmpdir(), `${prefixe}-`));
  const sauvegarde = join(dossierSauvegarde, 'cible.orig');
  writeFileSync(sauvegarde, origine);
  // Ces ecouteurs servent par leur seule PRESENCE : un ecouteur installe retire a Node sa sortie par defaut sur SIGINT et
  // SIGTERM (doc Node, « Signal events »). Sur un Ctrl+C, la suite fille meurt, Node survit, spawnSync
  // rend la main et `finally` restaure ; le corps ne s'execute qu'apres le flux synchrone et sort en 130 (une passe
  // interrompue n'est jamais verte). Sans eux, Node mourrait pendant spawnSync et la cible resterait mutee (les
  // retirer avait ete
  // une regression). Un arret force (kill -9, TerminateProcess) laisse la cible
  // mutee et sa sauvegarde, que la passe suivante nomme au lieu de muter un fichier deja mute.
  for (const sig of ['SIGINT', 'SIGTERM'])
    process.on(sig, () => {
      writeFileSync(abs, origine);
      process.exit(130);
    });
  let mute;
  let restaure;
  try {
    writeFileSync(
      abs,
      texte.replace(avant, () => apres),
    );
    mute = jouerSuite(suite);
  } finally {
    writeFileSync(abs, origine);
  }
  if (sha(readFileSync(abs)) !== sha(origine))
    aveugle(`empreinte non restauree : ${rel} (sauvegarde gardee : ${sauvegarde})`);
  rmSync(dossierSauvegarde, { recursive: true, force: true });
  const rm = lireRapport(mute.rapport, test);
  if (!rm || rm.tests < 1)
    aveugle(`rapport de la passe mutee illisible ou vide (rc=${mute.rc}) : ${suite}`);
  const v = verdict(rm);
  appendFileSync(
    journal,
    `MUTANT ${n} ${v} echecs=${rm.echecs} tests=${rm.tests} vise=${rm.vise ? 'oui' : 'non'} cible=${rel} ${iso()}\n`,
  );
  restaure = jouerSuite(suite);
  const rr = lireRapport(restaure.rapport, test);
  if (!rr || rr.tests < 1)
    aveugle(`rapport de la passe restauree illisible ou vide (rc=${restaure.rc}) : ${suite}`);
  appendFileSync(
    journal,
    `MUTANT ${n} RESTAURE echecs=${rr.echecs} tests=${rr.tests} cible=${rel} ${iso()}\n`,
  );
  process.exit(v === 'ROUGE' && rr.echecs === 0 ? 0 : 1);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  principal(process.argv.slice(2));
