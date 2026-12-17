// test/commun.test.mjs : banc de lib/commun.mjs, sans framework. Chemins FICTIFS (aucun chemin reel de poste).
// contrat : REGLES §14, section Generateurs
import { produitPar, slug, normaliserTexte, fmtTemps, parseTemps } from '../lib/commun.mjs';

let n = 0;
const ko = [];
const ok = (nom, cond, detail = '') => {
  n++;
  if (!cond) ko.push(`${nom}${detail ? ` : ${detail}` : ''}`);
};
const R = 'D:/X/contenu';
const pp = (argv) => produitPar('outil.mjs', argv, R);

// M7-08 : aucun chemin hors racine n'entre dans un derive
ok(
  'produitPar : racine elle-meme = .',
  pp(['--racine', 'D:/X/contenu']) === 'outil.mjs --racine .',
);
ok(
  'produitPar : chemin sous la racine = relatif',
  pp(['--f', 'D:/X/contenu/corpus/a.json']) === 'outil.mjs --f corpus/a.json',
);
ok(
  'produitPar M7-08 : autre lecteur = <hors-racine>/nom',
  pp(['--asr', 'C:/Compte/Temp/x/1.asr.json']) === 'outil.mjs --asr <hors-racine>/1.asr.json',
  pp(['--asr', 'C:/Compte/Temp/x/1.asr.json']),
);
ok(
  'produitPar M7-08 : chemin Git Bash /c/... = <hors-racine>/nom',
  pp(['--p', '/c/Compte/prenoms.json']) === 'outil.mjs --p <hors-racine>/prenoms.json',
  pp(['--p', '/c/Compte/prenoms.json']),
);
ok(
  'produitPar : meme lecteur, hors racine = <hors-racine>/nom',
  pp(['--p', 'D:/autre/b.md']) === 'outil.mjs --p <hors-racine>/b.md',
);
ok('produitPar : mot simple garde', pp(['mot']) === 'outil.mjs mot');

// slug et normalisation
ok(
  'slug : accents et ponctuation retires',
  slug('Supériorité acheteuse !') === 'superiorite-acheteuse',
);
ok('slug : vide sur ponctuation seule', slug('?!') === '');
ok(
  'normaliserTexte : apostrophes et casse',
  normaliserTexte("L'Écart, c'est TOUT") === 'l ecart c est tout',
);
ok(
  'fmtTemps et parseTemps : aller-retour',
  parseTemps(fmtTemps(3725000)) === 3725000 && fmtTemps(65000) === '01:05',
);

// D4 (revue R1-M2) : ecrireJson ecrit en temporaire puis renomme ; un lecteur concurrent ne lit jamais un JSON tronque
{
  const { spawn } = await import('node:child_process');
  const fs = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const C = await import('../lib/commun.mjs');
  const d = fs.mkdtempSync(join(tmpdir(), 'commun-atomique-'));
  const p = join(d, 'a.json');
  C.ecrireJson(p, { i: -1 });
  const lib = JSON.stringify(new URL('../lib/commun.mjs', import.meta.url).href);
  const ecrivain = `import { ecrireJson } from ${lib}; const s = 'x'.repeat(4e6); const fin = Date.now() + 1500; for (let i = 0; Date.now() < fin; i++) ecrireJson(process.argv[1], { i, s });`;
  const lecteur = `import { readFileSync } from 'node:fs'; const fin = Date.now() + 1500; let lus = 0, casses = 0; while (Date.now() < fin) { try { JSON.parse(readFileSync(process.argv[1], 'utf8')); lus++; } catch { casses++; } } console.log(lus + ' ' + casses);`;
  const jouer = (code) =>
    new Promise((res) => {
      const c = spawn(process.execPath, ['--input-type=module', '-e', code, p]);
      let out = '';
      let err = '';
      c.stdout.on('data', (x) => (out += x));
      c.stderr.on('data', (x) => (err += x));
      c.on('close', (rc) => res({ rc, out, err }));
    });
  const [e, l] = await Promise.all([jouer(ecrivain), jouer(lecteur)]);
  const [lus, casses] = l.out.trim().split(' ').map(Number);
  ok(
    'ecrireJson D4 : aucun JSON tronque lu pendant des ecritures concurrentes',
    e.rc === 0 && lus > 0 && casses === 0,
    `ecrivain rc=${e.rc} ${e.err.slice(0, 200)} lus=${lus} casses=${casses}`,
  );
  ok(
    'ecrireJson D4 : aucun temporaire laisse',
    fs.readdirSync(d).join(',') === 'a.json',
    fs.readdirSync(d).join(','),
  );
  fs.rmSync(d, { recursive: true, force: true });
}
{
  const fs = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const C = await import('../lib/commun.mjs');
  const d = fs.mkdtempSync(join(tmpdir(), 'commun-lignes-'));
  const f = join(d, 'preuves', '02', 'failli-faux.tsv');
  const entete = 'horodatage\toutil\tid\tmotif';
  C.failliFaux(d, 'outil', '1000000001', 'premier');
  C.failliFaux(d, 'outil', '1000000001', 'second\tmotif');
  const lignes = fs.readFileSync(f, 'utf8').split('\n');
  ok(
    'failliFaux : entete une fois, puis une ligne par refus',
    lignes.length === 4 &&
      lignes[0] === entete &&
      lignes[1].endsWith('\toutil\t1000000001\tpremier') &&
      lignes[2].endsWith('\tsecond motif') &&
      lignes[3] === '',
    lignes.join('|'),
  );
  fs.writeFileSync(f, '', 'utf8');
  C.failliFaux(d, 'outil', '1000000001', 'apres');
  const vide = fs.readFileSync(f, 'utf8').split('\n');
  ok(
    'failliFaux : un fichier vide recoit l entete',
    vide.length === 3 && vide[0] === entete && vide[1].endsWith('\tapres'),
    vide.join('|'),
  );
  const vtt = join(d, 'a.vtt');
  fs.writeFileSync(
    vtt,
    'WEBVTT\n\n00:00:01.000 --> 00:00:02.500\n<v Voix><b>Un</b> texte <c.x>propre</c></v>\n',
    'utf8',
  );
  const cues = C.lireCues(vtt);
  ok(
    'lireCues : balises du VTT retirees',
    cues.length === 1 &&
      cues[0].texte === 'Un texte propre' &&
      cues[0].debutMs === 1000 &&
      cues[0].finMs === 2500,
    JSON.stringify(cues),
  );
  fs.writeFileSync(join(d, 'x.mjs'), 'abc', 'utf8');
  ok(
    'empreinteCode : un fichier absent entre par son nom',
    C.empreinteCode(d, ['x.mjs', 'absent.mjs']) === C.sha256Texte('abc\nabsent:absent.mjs'),
  );
  fs.writeFileSync(join(d, 'b.json'), String.fromCharCode(0xfeff) + '{"a":1}', 'utf8');
  ok(
    'lireJsonSiPresent : null si absent, objet sinon',
    C.lireJsonSiPresent(join(d, 'absent.json')) === null &&
      C.lireJsonSiPresent(join(d, 'b.json'))?.a === 1,
  );
  const { spawnSync } = await import('node:child_process');
  fs.writeFileSync(join(d, 'nul.json'), 'null', 'utf8');
  const nul = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const C = await import(${JSON.stringify(new URL('../lib/commun.mjs', import.meta.url).href)});
       C.lireJsonSiPresent(${JSON.stringify(join(d, 'nul.json'))}); console.log('passe');`,
    ],
    { encoding: 'utf8' },
  );
  ok(
    'lireJsonSiPresent : un fichier qui contient null est refuse, jamais pris pour un absent',
    nul.status === 2 && /json illisible/.test(nul.stderr) && !nul.stdout.includes('passe'),
    `${nul.status} ${nul.stderr}`,
  );
  fs.rmSync(d, { recursive: true, force: true });
}
if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  - ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
