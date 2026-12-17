// Banc de localiser.mjs : node test/localiser.test.mjs -> OK n/n (code 0) ou KO ... (code 1).
// Fixtures FICTIVES : test/citations/constitution.md (## 8 quater, trois regles) et test/citations/racine/.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lireRegles, proposer, verifier } from '../localiser.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'localiser.mjs');
const F = join(ICI, 'citations');
const CONST = join(F, 'constitution.md');
const RACINE = join(F, 'racine');
const tmp = () => mkdtempSync(join(tmpdir(), 'localiser-banc-'));
const lancer = (...a) => spawnSync(process.execPath, [OUTIL, ...a], { encoding: 'utf8' });

const cas = [];
const test = (nom, fn) => cas.push({ nom, fn });
const egal = (a, b, quoi) => {
  if (JSON.stringify(a) !== JSON.stringify(b))
    throw new Error(`${quoi} : attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`);
};
/** Copie de la constitution fictive, texte transforme. */
const variante = (fn) => {
  const p = join(tmp(), 'constitution.md');
  writeFileSync(p, fn(readFileSync(CONST, 'utf8')));
  return p;
};

test('lecture : trois regles, suites de ligne jointes, section suivante et paragraphe ignores', () => {
  const r = lireRegles(CONST);
  egal(r.length, 3, 'nombre');
  egal(r[0].phrases, ['il pousse puis il se repose'], 'phrase sur deux lignes');
  egal(r[2].phrases, ['se remplit après chaque séance'], 'phrase accentuee sur deux lignes');
  egal(
    r[1].enonce,
    "le poids du cadre reste ouvert tant que la question n'est pas tranchée",
    'enonce',
  );
});
test('verifier sain : REGLES 3, LOCALISEES 2, NON-RESOLUES 0, SANS-AV 0', () => {
  egal(
    verifier(CONST, RACINE),
    ['REGLES 3', 'LOCALISEES 2', 'NON-RESOLUES 0', 'SANS-AV 0'],
    'sortie',
  );
});
test('verifier : localisateur dans un trou entre deux cues -> NON-RESOLUE et SANS-AV', () => {
  const c = variante((t) => t.replace('vimeo:1000000001 00:00:04', 'vimeo:1000000001 00:00:40'));
  egal(
    verifier(c, RACINE),
    [
      'REGLES 3',
      'LOCALISEES 1',
      'NON-RESOLUES 1',
      'SANS-AV 1',
      'REGLE-NON-RESOLUE 1 hors-cue vimeo:1000000001 00:00:40',
      'REGLE-SANS-AV 1',
    ],
    'sortie',
  );
});
test('verifier : localisateur dans un cue mais phrase non dite a 30 s -> NON-RESOLUE', () => {
  const c = variante((t) => t.replace('vimeo:1000000001 00:00:04', 'vimeo:1000000001 00:01:25'));
  egal(
    verifier(c, RACINE).slice(2, 5),
    [
      'NON-RESOLUES 1',
      'SANS-AV 1',
      'REGLE-NON-RESOLUE 1 phrase-absente-a-30s vimeo:1000000001 00:01:25',
    ],
    'sortie',
  );
});
test('verifier : numero de ligne t01 restant -> NON-RESOLUE meme si la regle porte un AV', () => {
  const c = variante((t) => t.replace('· AV-001 ·', '· t01:83 · AV-001 ·'));
  egal(
    verifier(c, RACINE),
    [
      'REGLES 3',
      'LOCALISEES 2',
      'NON-RESOLUES 1',
      'SANS-AV 0',
      'REGLE-NON-RESOLUE 2 numero-de-ligne t01:83',
    ],
    'sortie',
  );
});
test('verifier : regle sans localisateur ni AV -> SANS-AV seul', () => {
  const c = variante((t) => t.replace(' · AV-001 ·', ' ·'));
  egal(
    verifier(c, RACINE),
    ['REGLES 3', 'LOCALISEES 2', 'NON-RESOLUES 0', 'SANS-AV 1', 'REGLE-SANS-AV 2'],
    'sortie',
  );
});
test('verifier : video sans cues -> NON-RESOLUE cues-absents', () => {
  const c = variante((t) => t.replace('vimeo:1000000001 00:01:06', 'vimeo:1000000002 00:01:06'));
  egal(
    verifier(c, RACINE).includes('REGLE-NON-RESOLUE 3 cues-absents vimeo:1000000002'),
    true,
    'ligne',
  );
});
test('verifier : forme m:ss acceptee', () => {
  const c = variante((t) => t.replace('vimeo:1000000001 00:01:06', 'vimeo:1000000001 1:06'));
  egal(
    verifier(c, RACINE).slice(0, 4),
    ['REGLES 3', 'LOCALISEES 2', 'NON-RESOLUES 0', 'SANS-AV 0'],
    'sortie',
  );
});
test('verifier CLI : section 8 quater absente -> code 2 ; constitution absente -> code 2', () => {
  const c = variante((t) => t.replace('## 8 quater', '## 8 quinquies'));
  egal(lancer('--verifier', c, RACINE).status, 2, 'section');
  egal(lancer('--verifier', join(tmp(), 'absente.md'), RACINE).status, 2, 'fichier');
});
test('proposer : les deux phrases retrouvent leur localisateur, la regle sans phrase rend null', () => {
  const p = proposer(CONST, RACINE, ['1000000001']);
  egal(
    p.map((x) => [x.proposition, x.score]),
    [
      ['vimeo:1000000001 00:00:04', 1],
      [null, 0],
      ['vimeo:1000000001 00:01:06', 1],
    ],
    'propositions',
  );
});
test('proposer CLI : ecrit preuves/02/localisateurs.json et son run.json, lignes PROPOSITION', () => {
  const r0 = join(tmp(), 'r');
  cpSync(RACINE, r0, { recursive: true });
  const r = lancer('--proposer', CONST, r0, '--videos', '1000000001');
  egal(r.status, 0, `code ${r.stderr}`);
  egal(
    r.stdout.trim().split(/\r?\n/),
    [
      'PROPOSITION 1 vimeo:1000000001 00:00:04 1',
      'PROPOSITION 2 aucune 0',
      'PROPOSITION 3 vimeo:1000000001 00:01:06 1',
      'PROPOSEES 2/3',
    ],
    'stdout',
  );
  const j = JSON.parse(readFileSync(join(r0, 'preuves', '02', 'localisateurs.json'), 'utf8'));
  egal(j.length, 3, 'entrees');
  egal(Object.keys(j[0]).sort(), ['proposition', 'regle', 'score'], 'cles');
  egal(existsSync(join(r0, 'preuves', '02', 'localisateurs.run.json')), true, 'run.json');
});
test('proposer CLI : aucune video candidate avec cues -> code 2', () => {
  egal(lancer('--proposer', CONST, RACINE).status, 2, 'code');
});
test('temoin CLI : ROUGE et code 1', () => {
  const r = lancer('--temoin');
  egal(r.status, 1, 'code');
  egal(/^ROUGE localiser /.test(r.stdout), true, r.stdout);
});
test('contrat CLI : code 0 et les deux modes nommes', () => {
  const r = lancer('--contrat');
  egal(r.status, 0, 'code');
  for (const m of ['--proposer', '--verifier', 'NON-RESOLUES', 'SANS-AV', 'localisateurs.json']) {
    if (!r.stdout.includes(m)) throw new Error(`contrat sans ${m}`);
  }
});

// --appliquer ecrit la constitution ; une regle sans « » se cherche par son enonce.
test('appliquer : localisable remplacee, non localisable au registre, sans guillemets trouvee par son enonce', () => {
  const d = mkdtempSync(join(tmpdir(), 'localiser-appl-'));
  const cues = [
    { i: 0, debutMs: 0, finMs: 5000, texte: 'le marche avance par vagues et il respire' },
    {
      i: 1,
      debutMs: 5000,
      finMs: 9000,
      texte: 'des bougies de plus en plus petites annoncent la fin',
    },
    { i: 2, debutMs: 9000, finMs: 14000, texte: 'on regarde la bougie de cloture' },
  ];
  writeFileSync(
    join(d, 'cues.json'),
    JSON.stringify({ videoId: '1000000001', produitPar: 't', origine: 'asr-local', cues }),
  );
  const racine = join(d, 'r');
  cpSync(join(d, 'cues.json'), join(racine, 'corpus', 'norm', '1000000001.cues.json'), {
    recursive: true,
  });
  const cons = join(d, 'constitution.md');
  writeFileSync(
    cons,
    [
      '# fictive',
      '## 8 quater. Methode fictive',
      '',
      '- Règle : le marche respire · source : « avance par vagues » ·',
      '  t01:12 · FAIT.',
      '- Règle : une regle que la video ne dit pas · source : « cette phrase ne sera jamais dite » · t01:40 · CADRE.',
      '- Règle : des bougies de plus en plus petites annoncent une pause · t01:211-219 · FAIT.',
      '',
      '## 9. Suite',
      '',
    ].join('\n'),
  );
  const av = join(d, 'a-verifier.md');
  writeFileSync(
    av,
    '| id | q | o | e | d | s | date | b |\n|---|---|---|---|---|---|---|---|\n| AV-057 | q fictive ? | f | x | Un defaut reversible fictif assez long pour la borne. | OUVERT | 2026-01-01 | aucune |\n',
  );
  const p = lancer('--proposer', cons, racine, '--videos', '1000000001');
  egal(p.status, 0, p.stderr);
  const a = lancer('--appliquer', cons, racine, '--registre', av);
  egal(a.status, 0, a.stderr);
  const t = readFileSync(cons, 'utf8');
  if (
    !/Règle : le marche respire · source : « avance par vagues » · vimeo:1000000001 00:00:00 · FAIT\./.test(
      t,
    )
  )
    throw new Error(`regle 1 non remplacee :\n${t}`);
  if (!/jamais dite » · AV-058 · CADRE\./.test(t))
    throw new Error(`regle 2 sans AV ou numero de ligne reste :\n${t}`);
  // Regle INVENTEE : la fixture recopiait une regle reelle de REGLES §8 quater, qui partait au depot public.
  // Une fixture publique ne porte jamais une regle de la methode privee.
  if (!/annoncent une pause · vimeo:1000000001 00:00:05 · FAIT\./.test(t))
    throw new Error(`regle 3 :\n${t}`);
  if (!t.includes('## 9. Suite')) throw new Error('suite de la constitution perdue');
  const L = readFileSync(av, 'utf8')
    .split('\n')
    .filter((l) => /^\| AV-058 \|/.test(l));
  egal(L.length, 1, 'une ligne AV-058');
  egal(L[0].replace(/^\||\|$/g, '').split(' | ').length, 8, 'huit colonnes');
  egal(/^APPLIQUEES 2$/m.test(a.stdout) && /^A-REGISTRE 1$/m.test(a.stdout), true, a.stdout);
  egal(/^NON-RESOLUES 0$/m.test(a.stdout), true, `un numero de ligne survit : ${a.stdout}`);
  egal(/^SANS-AV 0$/m.test(a.stdout), true, a.stdout);
  const a2 = lancer('--appliquer', cons, racine, '--registre', av);
  egal(
    /^APPLIQUEES 0$/m.test(a2.stdout) && /^A-REGISTRE 0$/m.test(a2.stdout),
    true,
    `rejeu non idempotent : ${a2.stdout}`,
  );
});

test('appliquer : registre absent = FAIL-AVEUGLE code 2 qui le nomme, constitution intacte', () => {
  const d = tmp();
  const racine = join(d, 'r');
  mkdirSync(join(racine, 'preuves', '02'), { recursive: true });
  writeFileSync(join(racine, 'preuves', '02', 'localisateurs.json'), '[]');
  const cons = variante((t) => t);
  const avant = readFileSync(cons, 'utf8');
  const av = join(d, 'absent', 'a-verifier.md');
  const a = lancer('--appliquer', cons, racine, '--registre', av);
  egal(a.status, 2, 'code');
  if (!a.stderr.includes(`FAIL-AVEUGLE registre absent : ${av}`))
    throw new Error(`stderr : ${a.stderr}`);
  egal(readFileSync(cons, 'utf8'), avant, 'constitution');
});

let ok = 0;
const ko = [];
for (const c of cas) {
  try {
    c.fn();
    ok++;
  } catch (e) {
    ko.push(`${c.nom} : ${e.message}`);
  }
}
if (ko.length) {
  process.stdout.write(`KO ${ok}/${cas.length}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${ok}/${cas.length}\n`);
