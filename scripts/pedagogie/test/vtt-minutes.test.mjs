// test/vtt-minutes.test.mjs : banc sans framework de vtt-minutes.mjs, aucun reseau, aucun appel modele.
// contrat : REGLES §14, section Generateurs. Fixtures FICTIVES (texte invente, video 1000000001) :
// test/1000000001.cues.json et test/1000000001.minutes.md ; toute ecriture se fait dans un dossier temporaire.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { construireMinutes, controlerMinutes, paragraphes } from '../vtt-minutes.mjs';
import { fmtTemps } from '../lib/commun.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'vtt-minutes.mjs');
const lancer = (argv) => spawnSync(process.execPath, [OUTIL, ...argv], { encoding: 'utf8' });
const tmp = () => mkdtempSync(join(tmpdir(), 'vtt-minutes-test-'));
const CUES = JSON.parse(readFileSync(join(ICI, '1000000001.cues.json'), 'utf8')).cues;
const MINUTES = readFileSync(join(ICI, '1000000001.minutes.md'), 'utf8');
const TIRETS = /[\u2013\u2014]/;

let n = 0;
const ko = [];
function t(nom, fn) {
  n++;
  try {
    fn();
  } catch (e) {
    ko.push(`${nom} : ${e.message}`);
  }
}
function eq(obtenu, attendu, m = '') {
  if (JSON.stringify(obtenu) !== JSON.stringify(attendu))
    throw new Error(`${m} attendu ${JSON.stringify(attendu)} obtenu ${JSON.stringify(obtenu)}`);
}
const vrai = (c, m) => {
  if (!c) throw new Error(m);
};

t('--contrat : code 0, les modes nommes', () => {
  const r = lancer(['--contrat']);
  eq(r.status, 0, 'code');
  vrai(r.stdout.startsWith('vtt-minutes.mjs'), `premiere ligne : ${r.stdout.split('\n')[0]}`);
  for (const m of ['--cues', '--json', '--temoin', '--contrat', 'FAIL-AVEUGLE'])
    vrai(r.stdout.includes(m), `mode ${m} absent`);
});

t(
  'source : ligne 1 et fichier entier sans tiret cadratin ni demi-cadratin, en-tete de contrat present',
  () => {
    const src = readFileSync(OUTIL, 'utf8');
    vrai(!TIRETS.test(src.split('\n')[0]), 'tiret en ligne 1');
    vrai(!TIRETS.test(src), 'tiret dans le fichier');
    vrai(
      src.includes('// contrat : REGLES §14, section Generateurs'),
      'commentaire de contrat absent',
    );
  },
);

t('--temoin : ROUGE, code 1, cue retire vu', () => {
  const r = lancer(['--temoin']);
  eq(r.status, 1, 'code');
  vrai(/^ROUGE vtt-minutes \S*TEXTE-DIFFERENT/.test(r.stdout), `sortie : ${r.stdout}`);
});

t('controle positif : la fixture minutes est conforme a ses cues (0 defaut)', () => {
  eq(controlerMinutes(MINUTES, CUES), [], 'defauts');
});

t('controle : un minutage deplace est vu (TEMPS-HORS-CUE), une inversion aussi', () => {
  const deplace = MINUTES.replace('[01:40]', '[01:41]');
  vrai(controlerMinutes(deplace, CUES).includes('TEMPS-HORS-CUE 01:41'), 'deplacement non vu');
  const inverse = MINUTES.replace('[02:30]', '[00:50]');
  vrai(
    controlerMinutes(inverse, CUES).some((d) => d.startsWith('TEMPS-NON-CROISSANT')),
    'inversion non vue',
  );
  eq(controlerMinutes('texte sans minutage', CUES), ['AUCUN-PARAGRAPHE'], 'sans paragraphe');
});

t('paragraphes : cinq, fenetre 45 s sur ponctuation forte, debuts au debut du premier cue', () => {
  const ps = paragraphes(CUES);
  eq(
    ps.map((p) => fmtTemps(p.debutMs)),
    ['00:00', '00:50', '01:40', '02:30', '03:20'],
    'debuts',
  );
  eq(
    ps.map((p) => p.textes.length),
    [5, 5, 5, 5, 4],
    'cues par paragraphe',
  );
});

t('plafond : sans ponctuation forte, un paragraphe se ferme a 90 s', () => {
  const cues = Array.from({ length: 12 }, (_, i) => ({
    debutMs: i * 10000,
    finMs: (i + 1) * 10000,
    texte: `morceau ${i} sans fin`,
  }));
  eq(
    paragraphes(cues).map((p) => p.textes.length),
    [9, 3],
    'decoupe au plafond',
  );
  eq(
    paragraphes(cues, 45, 30).map((p) => p.textes.length),
    [3, 3, 3, 3],
    'plafond 30',
  );
});

t('au-dela d une heure : minutage h:mm:ss', () => {
  const cues = [{ debutMs: 3700000, finMs: 3705000, texte: 'on termine la revue du plan.' }];
  const { texte } = construireMinutes(cues, 'x.cues.json');
  vrai(texte.includes('\n[1:01:40] on termine la revue du plan.'), texte);
  eq(controlerMinutes(texte, cues), [], 'controle');
});

t('--cues : ecrit <id>.minutes.md a cote, octets egaux a la fixture, deux passes egales', () => {
  const d = tmp();
  copyFileSync(join(ICI, '1000000001.cues.json'), join(d, '1000000001.cues.json'));
  const r = lancer(['--cues', join(d, '1000000001.cues.json')]);
  eq(r.status, 0, `code (${r.stderr})`);
  vrai(r.stdout.includes('24 cues, 5 paragraphes, dernier cue a 04:00'), r.stdout);
  const a = readFileSync(join(d, '1000000001.minutes.md'), 'utf8');
  eq(a, MINUTES, 'octets');
  lancer(['--cues', join(d, '1000000001.cues.json')]);
  eq(readFileSync(join(d, '1000000001.minutes.md'), 'utf8'), a, 'seconde passe');
});

t('--cues : id tire du nom quand videoId manque ; cues vides refuses (code 2)', () => {
  const d = tmp();
  writeFileSync(
    join(d, '1000000002.cues.json'),
    JSON.stringify({ cues: [{ i: 0, debutMs: 0, finMs: 4000, texte: 'une phrase inventee.' }] }),
  );
  eq(lancer(['--cues', join(d, '1000000002.cues.json')]).status, 0, 'code');
  vrai(existsSync(join(d, '1000000002.minutes.md')), 'minutes absentes');
  writeFileSync(join(d, '1000000003.cues.json'), JSON.stringify({ cues: [] }));
  const r = lancer(['--cues', join(d, '1000000003.cues.json')]);
  eq([r.status, r.stderr.startsWith('FAIL-AVEUGLE')], [2, true], 'cues vides');
});

const VTT =
  'WEBVTT\n\n1\n00:00:01.000 --> 00:00:20.000 align:start\nla carte se lit avant le graphique\n\n' +
  '2\n00:00:20.000 --> 00:00:50.000\n<c>on garde deux niveaux.</c>\n\n3\n00:00:50.000 --> 00:01:05.000\npuis on attend.\n';

t(
  'mode VTT : minutes et --json en millisecondes, reglages de cue ignores, balises retirees',
  () => {
    const d = tmp();
    writeFileSync(join(d, 'essai.vtt'), VTT, 'utf8');
    const r = lancer([join(d, 'essai.vtt'), '--json']);
    eq(r.status, 0, `code (${r.stderr})`);
    const m = readFileSync(join(d, 'essai.minutes.md'), 'utf8');
    vrai(
      m.includes(
        '\n[00:01] la carte se lit avant le graphique on garde deux niveaux.\n\n[00:50] puis on attend.\n',
      ),
      m,
    );
    const j = JSON.parse(readFileSync(join(d, 'essai.cues.json'), 'utf8'));
    eq(
      j.cues.map((c) => [c.debutMs, c.finMs]),
      [
        [1000, 20000],
        [20000, 50000],
        [50000, 65000],
      ],
      'ms',
    );
    eq(j.origine, 'vtt', 'origine');
  },
);

t('mode VTT : --json place avant le fichier fonctionne aussi', () => {
  const d = tmp();
  writeFileSync(join(d, 'avant.vtt'), VTT, 'utf8');
  eq(lancer(['--json', join(d, 'avant.vtt')]).status, 0, 'code');
  vrai(
    existsSync(join(d, 'avant.cues.json')) && existsSync(join(d, 'avant.minutes.md')),
    'sorties absentes',
  );
});

t(
  'entrees impossibles : code 2 et FAIL-AVEUGLE (VTT invalide, fichier absent, sans argument, plafond invalide)',
  () => {
    const d = tmp();
    writeFileSync(join(d, 'faux.vtt'), 'pas un sous-titre\n', 'utf8');
    for (const argv of [
      [join(d, 'faux.vtt')],
      [join(d, 'absent.vtt')],
      [],
      [join(d, 'faux.vtt'), '--plafond=zero'],
      ['--cues', join(d, 'absent.cues.json')],
    ]) {
      const r = lancer(argv);
      eq(
        [r.status, r.stderr.startsWith('FAIL-AVEUGLE')],
        [2, true],
        JSON.stringify(argv.map((a) => a.replace(d, '<tmp>'))),
      );
    }
  },
);

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
