// Banc de muter.mjs : node scripts/pedagogie/test/muter.test.mjs -> OK n/n (code 0) ou KO ... (code 1).
// Un faux pnpm, place en tete du PATH, remplace la suite vitest : aucun test de l'app ne tourne. La cible est une
// vraie declaration du catalogue ; muter la restaure, le banc compare ses octets avant et apres chaque passe.
// Chaque passe recoit son propre dossier temporaire (TMP, TEMP, TMPDIR) : rien ne se lit ni ne s'ecrit ailleurs.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = dirname(fileURLToPath(import.meta.url));
const RACINE = resolve(ICI, '..', '..', '..');
const OUTIL = join(ICI, '..', 'muter.mjs');
const CIBLE = 'apps/web/src/lib/pedagogie/media-cles.ts';
const N = 1;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const decl = JSON.parse(
  readFileSync(join(RACINE, 'docs', 'pedagogie', 'mutations.json'), 'utf8'),
).mutations.find((m) => m.cible === CIBLE && m.n === N);
const abs = resolve(RACINE, CIBLE);
const prefixe = `muter-${sha(abs).slice(0, 16)}`;
const shaOrigine = sha(readFileSync(abs));

const echecs = [];
let n = 0;
function ok(nom, cond, detail = '') {
  n++;
  if (!cond) echecs.push(`${nom}${detail ? ` : ${detail}` : ''}`);
}

// Faux pnpm : note si la cible est mutee et ce que le dossier temporaire contient, puis ecrit (ou non) un rapport.
const bin = mkdtempSync(join(tmpdir(), 'muter-banc-bin-'));
writeFileSync(
  join(bin, 'faux-pnpm.mjs'),
  `import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
const e = process.env;
const mute = createHash('sha256').update(readFileSync(e.BANC_CIBLE)).digest('hex') !== e.BANC_SHA;
const vus = readdirSync(tmpdir()).filter((x) => x.startsWith(e.BANC_PREFIXE));
appendFileSync(e.BANC_TRACE, (mute ? 'mute' : 'origine') + ' ' + vus.join(',') + '\\n');
const out = process.argv.find((a) => a.startsWith('--outputFile='));
if (e.BANC_MODE === 'rapport' && out)
  writeFileSync(out.slice('--outputFile='.length), JSON.stringify({
    numFailedTests: mute ? 1 : 0,
    numTotalTests: 2,
    testResults: [{ assertionResults: [
      { ancestorTitles: [], title: e.BANC_TEST, status: mute ? 'failed' : 'passed' },
      { ancestorTitles: [], title: 'voisin', status: 'passed' },
    ] }],
  }));
`,
);
writeFileSync(join(bin, 'pnpm.cmd'), `@"${process.execPath}" "%~dp0faux-pnpm.mjs" %*\r\n`);
writeFileSync(
  join(bin, 'pnpm'),
  `#!/bin/sh\nexec "${process.execPath}" "$(dirname "$0")/faux-pnpm.mjs" "$@"\n`,
);
chmodSync(join(bin, 'pnpm'), 0o755);

function passe(mode, preparer = () => {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'muter-banc-'));
  preparer(tmp);
  const trace = join(tmp, 'trace.txt');
  const journal = join(tmp, 'journal.txt');
  writeFileSync(trace, '');
  const r = spawnSync(
    process.execPath,
    [OUTIL, '--cible', CIBLE, '--mutation', String(N), '--journal', journal],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${bin}${delimiter}${process.env.PATH || ''}`,
        TMP: tmp,
        TEMP: tmp,
        TMPDIR: tmp,
        BANC_CIBLE: abs,
        BANC_SHA: shaOrigine,
        BANC_PREFIXE: prefixe,
        BANC_TRACE: trace,
        BANC_MODE: mode,
        BANC_TEST: decl?.test || '',
      },
    },
  );
  const res = {
    rc: r.status,
    stderr: r.stderr || '',
    trace: readFileSync(trace, 'utf8').split('\n').filter(Boolean),
    journal: existsSync(journal) ? readFileSync(journal, 'utf8') : '',
    restes: readdirSync(tmp).filter((x) => x.startsWith(prefixe)),
    intacte: sha(readFileSync(abs)) === shaOrigine,
    tmp,
  };
  rmSync(tmp, { recursive: true, force: true });
  return res;
}

try {
  ok('declaration du banc presente au catalogue', !!decl, `${CIBLE} n=${N}`);

  // Passe complete : mutee pendant la premiere suite, d'origine pendant la seconde, rien ne reste.
  const a = passe('rapport');
  ok('passe complete : code 0', a.rc === 0, `rc=${a.rc} ${a.stderr}`);
  ok(
    'passe complete : ROUGE puis RESTAURE echecs=0',
    new RegExp(`^MUTANT ${N} ROUGE .*\\nMUTANT ${N} RESTAURE echecs=0 `, 'm').test(a.journal),
    a.journal,
  );
  ok(
    'passe complete : cible mutee puis restauree entre les deux suites',
    a.trace.length === 2 && a.trace[0].startsWith('mute ') && a.trace[1].startsWith('origine '),
    a.trace.join(' | '),
  );
  ok(
    'sauvegarde : un dossier au nom tire au hasard, jamais un nom previsible dans le dossier temporaire',
    new RegExp(`^mute ${prefixe}-[A-Za-z0-9]{6}$`).test(a.trace[0] || ''),
    a.trace[0],
  );
  ok('passe complete : cible intacte', a.intacte);
  ok('passe complete : aucune sauvegarde laissee', a.restes.length === 0, a.restes.join(','));

  // Rapport absent : la cible est restauree avant le refus, et la sauvegarde retiree.
  const b = passe('sans-rapport');
  ok(
    'rapport absent : FAIL-AVEUGLE code 2',
    b.rc === 2 && /FAIL-AVEUGLE rapport de la passe mutee illisible/.test(b.stderr),
    `rc=${b.rc} ${b.stderr}`,
  );
  ok(
    'rapport absent : la suite a vu la cible mutee',
    b.trace[0]?.startsWith('mute '),
    b.trace.join(' | '),
  );
  ok('rapport absent : cible intacte', b.intacte);
  ok('rapport absent : aucune sauvegarde laissee', b.restes.length === 0, b.restes.join(','));

  // Sauvegarde orpheline d'une passe coupee, dans la forme actuelle (dossier) et l'ancienne (fichier .orig).
  for (const [nom, poser] of [
    [
      'dossier',
      (tmp) => writeFileSync(join(mkdtempSync(join(tmp, `${prefixe}-`)), 'cible.orig'), 'x'),
    ],
    ['fichier .orig', (tmp) => writeFileSync(join(tmp, `${prefixe}.orig`), 'x')],
  ]) {
    const c = passe('rapport', poser);
    ok(
      `orpheline (${nom}) : FAIL-AVEUGLE code 2 qui la nomme`,
      c.rc === 2 &&
        /FAIL-AVEUGLE sauvegarde orpheline/.test(c.stderr) &&
        c.stderr.includes(prefixe),
      `rc=${c.rc} ${c.stderr}`,
    );
    ok(
      `orpheline (${nom}) : aucune suite jouee, cible jamais touchee`,
      c.trace.length === 0 && c.intacte,
    );
    ok(`orpheline (${nom}) : laissee en place`, c.restes.length === 1, c.restes.join(','));
  }

  // Cible absente : meme message qu'avant.
  const d = spawnSync(
    process.execPath,
    [
      OUTIL,
      '--cible',
      'apps/web/src/absent-du-banc.ts',
      '--mutation',
      '1',
      '--journal',
      join(bin, 'j.txt'),
    ],
    { encoding: 'utf8' },
  );
  ok(
    'cible absente : FAIL-AVEUGLE code 2',
    d.status === 2 &&
      /FAIL-AVEUGLE cible absente : apps\/web\/src\/absent-du-banc\.ts/.test(d.stderr),
    `rc=${d.status} ${d.stderr}`,
  );
} finally {
  rmSync(bin, { recursive: true, force: true });
}

ok('cible intacte en fin de banc', sha(readFileSync(abs)) === shaOrigine);
if (echecs.length) {
  console.log(`KO ${echecs.length}/${n}\n${echecs.join('\n')}`);
  process.exit(1);
}
console.log(`OK ${n}/${n}`);
