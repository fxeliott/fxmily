// test/capturer.test.mjs : banc de capturer.mjs, sans framework. Imprime OK n/n (code 0) ou KO ... (code 1).
// Aucune vraie image : tout est fabrique par ffmpeg lavfi dans un dossier temporaire, efface a la fin.
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
  statSync,
  mkdirSync,
  readdirSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { validerDocument } from '../lib/schema.mjs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  plusGrandRectangle,
  dimensionsAttendues,
  dimensionsImage,
  intersecte,
  webpAvecXmp,
  webpPorteXmp,
  verifierRecadrage,
  POIDS_MAX,
  bulleDansImage,
  choisirRecadrage,
  altValide,
  dateCivile,
  signatureConforme,
  SEUIL_SSIM,
} from '../capturer.mjs';
const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

const OUTIL = join(dirname(fileURLToPath(import.meta.url)), '..', 'capturer.mjs');
const T = mkdtempSync(join(tmpdir(), 'capturer-test-'));
const ID = '1000000001';
let n = 0;
const ko = [];
function ok(cond, nom) {
  n++;
  if (!cond) ko.push(nom);
}
const t0 = Date.now();
const etape = (nom) =>
  process.stderr.write(`# ${nom} a ${((Date.now() - t0) / 1000).toFixed(1)} s\n`);
const lancer = (...a) => spawnSync(process.execPath, [OUTIL, ...a], { encoding: 'utf8' });
const ff = (...a) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...a], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(r.stderr);
};
const dims = (p) => dimensionsImage(readFileSync(p));
const proche = (d, w, h) => d && Math.abs(d.w - w) <= 2 && Math.abs(d.h - h) <= 2;
/** Pixel gris (0..255) d'une image, decode par ffmpeg. Gris AVANT le recadrage : un crop 1x1 sur du yuv420p
 *  (webp avec perte) arrondit a 0x0 et ffmpeg echoue (mesure), ce qui rendait undefined. */
function pixel(p, x, y) {
  const r = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', p, '-vf', `format=gray,crop=1:1:${x}:${y}`, '-f', 'rawvideo', '-'],
    { maxBuffer: 1 << 20 },
  );
  return r.stdout[0];
}

try {
  // 1. contrat
  let r = lancer('--contrat');
  ok(r.status === 0 && r.stdout.includes('--verifier-recadrage'), 'contrat');
  // R3-m4 : la phrase abrogee (« taille annoncee ») ne survit pas au contrat ; la reference est la taille mesuree en U3.
  ok(
    !r.stdout.includes("differe de l'annonce") && r.stdout.includes('taille mesuree en U3'),
    'contrat R3-m4 : taille mesuree, jamais annoncee',
  );
  ok(
    [
      '--preuve-pixels',
      'PIXELS-COMPARES n',
      '--id <id>',
      '--choix <choix.json>',
      'ORIGINAL-NON-CHOISI n',
    ].every((k) => r.stdout.includes(k)),
    'contrat : drapeaux et lignes neufs ecrits',
  );
  // WP2b : ALT-INVALIDES et sa liste fermee, SANS-LICENCE et --licence s'ecrivent au contrat
  ok(
    [
      'ALT-INVALIDES n',
      'prends le trade',
      'entre en position',
      'SANS-LICENCE n',
      '--licence <licence.json>',
      'grille de 16x16',
    ].every((k) => r.stdout.includes(k)),
    `contrat WP2b ${r.stdout}`,
  );
  // M5-19 : une date civile valide et non future, pas une forme
  ok(
    dateCivile('2026-09-24', '2026-09-25') &&
      !dateCivile('2026-99-99', '2026-09-25') &&
      !dateCivile('2026-02-30', '2026-09-25') &&
      !dateCivile('2026-09-26', '2026-09-25') &&
      !dateCivile('2026-09-24T10:00', '2026-09-25'),
    'dateCivile',
  );

  // 2. geometrie pure
  const b = { x: 1700, y: 40, w: 180, h: 180 };
  const g = plusGrandRectangle(1920, 1080, b);
  ok(
    g && g.x === 0 && g.y === 0 && g.w === 1700 && g.h === 1080 && !intersecte(g, b),
    'rectangle bulle haut droite',
  );
  ok(plusGrandRectangle(1920, 1080, null).w === 1920, 'rectangle sans bulle');
  ok(
    plusGrandRectangle(1920, 1080, { x: 400, y: 200, w: 1100, h: 700 }) === null,
    'refus sous 60 %',
  );
  ok(
    plusGrandRectangle(1920, 1080, { x: 3000, y: 10, w: 50, h: 50 }).w === 1920,
    'bulle hors image ignoree',
  );
  const bas = plusGrandRectangle(1920, 1080, { x: 0, y: 0, w: 1920, h: 200 });
  ok(bas && bas.y === 200 && bas.h === 880 && bas.w === 1920, 'bande du bas');
  ok(
    plusGrandRectangle(1921, 1081, { x: 1701, y: 0, w: 100, h: 100 }).w % 2 === 0,
    'dimensions paires',
  );
  ok(
    bulleDansImage(1920, 1080, b) &&
      bulleDansImage(1920, 1080, null) &&
      !bulleDansImage(1280, 720, b),
    'bulle dans l image',
  );
  const att = dimensionsAttendues({ x: 0, y: 0, w: 1700, h: 1080 });
  ok(att.w === 1600 && att.h === 1016, 'mise a l echelle 1600');
  ok(
    dimensionsAttendues({ x: 0, y: 0, w: 1702, h: 1081 }).h % 2 === 0,
    'hauteur mise a l echelle paire',
  );
  ok(dimensionsAttendues({ x: 0, y: 0, w: 1280, h: 720 }).w === 1280, 'pas d agrandissement');

  // 3. video fictive : mire + bruit (poids realiste, force la descente de qualite)
  const racine = join(T, 'contenu');
  mkdirSync(racine, { recursive: true });
  const mp4 = join(T, `${ID}.mp4`);
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=1920x1080:d=3:r=10,noise=alls=25:allf=t',
    '-pix_fmt',
    'yuv420p',
    '-c:v',
    'libx264',
    mp4,
  );
  const TAILLE = String(statSync(mp4).size);
  // taille annoncee et hauteur de la rendition lues dans un manifeste fictif (format §1)
  mkdirSync(join(racine, 'corpus'), { recursive: true });
  writeFileSync(
    join(racine, 'corpus', 'MANIFESTE.json'),
    JSON.stringify({
      produitPar: 'test',
      // abri = dossier local des bruts (cle racine) ; rendu.fichier relatif a abri : lus par --preuve-pixels
      abri: T,
      ids: {
        [ID]: {
          rendu: {
            fichier: `${ID}.mp4`,
            octets: Number(TAILLE),
            dureeFfprobeMs: 3000,
            hauteur: 1080,
          },
        },
      },
    }),
  );
  etape('video fictive');
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    ID,
    '--instants',
    '500,1500',
    '--bulle',
    '1700,40,180,180',
    '--racine',
    racine,
  );
  etape('extraction de deux instants');
  ok(r.status === 0, `extraire code ${r.status} ${r.stderr}`);
  const lignes = r.stdout.trim().split('\n');
  ok(
    lignes.length === 2 &&
      lignes.every((l) =>
        /^CAPTURE 1000000001 \d+ webp=\d+ q=\d+ avif=\d+ crf=\d+ 1600x1016$/.test(l),
      ),
    'lignes CAPTURE',
  );
  for (const l of lignes) process.stderr.write(`# poids mesure : ${l}\n`);
  const fc = join(racine, 'captures', 'captures.json');
  let liste = JSON.parse(readFileSync(fc, 'utf8'));
  ok(liste.length === 2 && liste.every((e) => !('relueLe' in e)), 'entrees sans relueLe');
  ok(
    liste[0].id === `${ID}_0` &&
      liste[1].id === `${ID}_1` &&
      liste[0].fichier === `captures/${ID}/${ID}_0.webp`,
    'noms de fichier',
  );
  ok(
    liste.every(
      (e) => e.recadrage.w === 1700 && e.largeurSource === 1920 && e.rendition.maximale === true,
    ),
    'recadrage ecrit',
  );
  for (const e of liste) {
    const w = join(racine, e.fichier);
    const a = join(racine, e.avif);
    ok(existsSync(w) && existsSync(a), `fichiers ${e.id}`);
    ok(
      statSync(w).size <= POIDS_MAX && statSync(a).size <= POIDS_MAX,
      `poids reel ${e.id} ${statSync(w).size} ${statSync(a).size}`,
    );
    ok(statSync(w).size === e.octets, `octets = poids du webp ${e.id}`);
    ok(
      proche(dims(w), 1600, 1016) && proche(dims(a), 1600, 1016),
      `en-tetes ${e.id} ${JSON.stringify(dims(w))} ${JSON.stringify(dims(a))}`,
    );
  }

  // 4. verification : sortie exacte, puis cas positif (0 defaut)
  r = lancer('--verifier-recadrage', fc);
  // WP2b (M5-04, M1-17) : la regle change, une 5e ligne ALT-INVALIDES compte les alt courts ou directifs (ici deux alt vides)
  ok(
    r.status === 0 &&
      r.stdout === 'CAPTURES 2\nNON-RECADREES 0\nNON-RELUES 2\nTROP-LOURDES 0\nALT-INVALIDES 2\n',
    `verifier sortie ${JSON.stringify(r.stdout)}`,
  );
  liste = liste.map((e) => ({
    ...e,
    relueLe: '2026-09-24',
    alt: 'mire fictive en couleurs du banc de test du recadreur',
  }));
  writeFileSync(fc, JSON.stringify(liste));
  const sain = verifierRecadrage(fc);
  ok(
    sain.nonRecadrees === 0 && sain.nonRelues === 0 && sain.tropLourdes === 0,
    'entree saine : 0 defaut',
  );

  // 5. re-extraction : garde alt, retire relueLe
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    ID,
    '--instants',
    '500',
    '--bulle',
    '1700,40,180,180',
    '--racine',
    racine,
    '--octets',
    TAILLE,
    '--hauteur-maximale',
    '2160',
  );
  liste = JSON.parse(readFileSync(fc, 'utf8'));
  const e0 = liste.find((e) => e.id === `${ID}_0`);
  ok(
    r.status === 0 &&
      liste.length === 2 &&
      e0.alt === 'mire fictive en couleurs du banc de test du recadreur' &&
      !('relueLe' in e0) &&
      e0.rendition.maximale === false,
    're-extraction',
  );
  etape('re-extraction');

  // 6. defauts semes, un par classe
  const base = JSON.parse(readFileSync(fc, 'utf8')).map((e) => ({ ...e, relueLe: '2026-09-24' }));
  const semer = (f) => {
    const l = structuredClone(base);
    f(l);
    writeFileSync(fc, JSON.stringify(l));
    return verifierRecadrage(fc);
  };
  ok(
    semer((l) => {
      l[0].recadrage.w = 1800;
    }).nonRecadrees === 1,
    'recadrage qui coupe la bulle vu',
  );
  ok(
    semer((l) => {
      l[0].recadrage.w = 1500;
    }).nonRecadrees === 1,
    'dimensions incoherentes vues',
  );
  ok(
    semer((l) => {
      l[1].bulle = { x: 10, y: 10, w: 50, h: 50 };
    }).nonRecadrees === 1,
    'bulle deplacee vue',
  );
  ok(
    semer((l) => {
      l[1].bulle = { x: 1900, y: 10, w: 50, h: 50 };
    }).nonRecadrees === 1,
    'bulle hors source vue',
  );
  ok(
    semer((l) => {
      l[0].relueLe = 'hier';
    }).nonRelues === 1,
    'relueLe non date vu',
  );
  // M5-19 : la forme ne suffit plus, la date doit exister et ne pas etre future
  for (const d of ['2026-99-99', '2026-02-30', '2999-01-01'])
    ok(
      semer((l) => {
        l[0].relueLe = d;
      }).nonRelues === 1,
      `relueLe ${d} compte NON-RELUE`,
    );
  // M5-03 : signature controlee selon l'extension ; un en-tete PNG 1600x1016 de 33 octets nomme .webp puis .avif
  const faux = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(faux, 0);
  faux.writeUInt32BE(13, 8);
  faux.write('IHDR', 12, 'ascii');
  faux.writeUInt32BE(1600, 16);
  faux.writeUInt32BE(1016, 20);
  writeFileSync(join(racine, 'captures', ID, 'faux.webp'), faux);
  writeFileSync(join(racine, 'captures', ID, 'faux.avif'), faux);
  ok(
    signatureConforme(readFileSync(join(racine, base[0].fichier)), base[0].fichier) &&
      signatureConforme(readFileSync(join(racine, base[0].avif)), base[0].avif) &&
      !signatureConforme(faux, 'faux.webp') &&
      !signatureConforme(faux, 'faux.avif') &&
      !signatureConforme(readFileSync(join(racine, base[0].fichier)), 'x.avif'),
    'signatures RIFF/WEBP et ftyp avif',
  );
  for (const k of ['fichier', 'avif']) {
    const v = semer((l) => {
      l[0][k] = `captures/${ID}/faux.${k === 'fichier' ? 'webp' : 'avif'}`;
    });
    ok(
      v.nonRecadrees === 1 && v.details.some((d) => /NON-RECADREE \S+ signature/.test(d)),
      `en-tete PNG nomme ${k} : NON-RECADREE signature ${JSON.stringify(v.details)}`,
    );
  }
  const lourd = join(racine, 'captures', ID, 'lourd.webp');
  writeFileSync(
    lourd,
    Buffer.concat([readFileSync(join(racine, base[0].fichier)), Buffer.alloc(POIDS_MAX)]),
  );
  ok(
    semer((l) => {
      l[0].fichier = `captures/${ID}/lourd.webp`;
    }).tropLourdes === 1,
    'trop lourde vue (poids disque)',
  );
  // WP2b (M5-04, M1-17) : un alt directif, puis un alt court, comptent ALT-INVALIDES 1 sur stdout (et NON-RELUES 1 :
  // une relecture sans alt valable n'est pas faite, la ligne existante ne s'affaiblit pas)
  for (const alt of [
    'sur ce graphique en H4, prends le trade des la cassure de la zone',
    'trois mots seulement',
  ]) {
    const l = structuredClone(base);
    l[0].alt = alt;
    writeFileSync(fc, JSON.stringify(l));
    r = lancer('--verifier-recadrage', fc);
    ok(
      r.status === 0 &&
        r.stdout ===
          'CAPTURES 2\nNON-RECADREES 0\nNON-RELUES 1\nTROP-LOURDES 0\nALT-INVALIDES 1\n' &&
        /^ALT \S+ /m.test(r.stderr),
      `alt invalide compte ALT-INVALIDES 1 (${alt}) ${JSON.stringify(r.stdout)}`,
    );
  }
  // WP2b point 3 : une liste vide n'est jamais CAPTURES 0 en code 0
  const fvide = join(racine, 'captures', 'vide.json');
  writeFileSync(fvide, '[]');
  r = lancer('--verifier-recadrage', fvide);
  ok(
    r.status === 2 && r.stderr.startsWith('FAIL-AVEUGLE') && r.stdout === '',
    `liste vide : FAIL-AVEUGLE ${r.status} ${JSON.stringify(r.stdout)}`,
  );
  writeFileSync(fc, JSON.stringify(base));

  // 6 bis. M5-03 : preuve sur les pixels. Cas sain : les deux captures extraites (webp et avif) = 4 comparaisons, 0 defaut.
  etape('preuve pixels');
  r = lancer('--verifier-recadrage', fc, '--preuve-pixels');
  for (const l of r.stderr.split('\n').filter((x) => x.startsWith('SSIM')))
    process.stderr.write(`# ${l}\n`);
  ok(
    r.status === 0 &&
      r.stdout ===
        'CAPTURES 2\nNON-RECADREES 0\nNON-RELUES 0\nTROP-LOURDES 0\nALT-INVALIDES 0\nPIXELS-COMPARES 4\n',
    `preuve pixels saine ${r.status} ${JSON.stringify(r.stdout)} ${r.stderr}`,
  );
  // WP2b point 3 : un FAIL-AVEUGLE leve PENDANT la preuve pixels (fichier absent) ne laisse aucun dossier temporaire
  const tmpPropre = join(T, 'tmp-propre');
  mkdirSync(tmpPropre);
  const fabs = join(racine, 'captures', 'absent.json');
  writeFileSync(
    fabs,
    JSON.stringify([{ ...structuredClone(base[0]), fichier: `captures/${ID}/absent.webp` }]),
  );
  r = spawnSync(process.execPath, [OUTIL, '--verifier-recadrage', fabs, '--preuve-pixels'], {
    encoding: 'utf8',
    env: { ...process.env, TEMP: tmpPropre, TMP: tmpPropre, TMPDIR: tmpPropre },
  });
  ok(
    r.status === 2 &&
      /FAIL-AVEUGLE .*fichier absent/.test(r.stderr) &&
      readdirSync(tmpPropre).length === 0,
    `fail-aveugle en preuve pixels sans reste ${r.status} ${JSON.stringify(readdirSync(tmpPropre))} ${r.stderr}`,
  );
  // Cas menteur : le fichier est l'image ENTIERE (bulle visible) reduite a 1600x900, le recadrage declare dit 0,0,1600,900
  // (hors de la bulle, dimensions coherentes) : la geometrie ne voit rien, seuls les pixels le voient.
  ff(
    '-ss',
    '0.500',
    '-i',
    mp4,
    '-frames:v',
    '1',
    '-vf',
    'scale=1600:900:flags=lanczos',
    '-c:v',
    'libwebp',
    '-quality',
    '20',
    join(racine, 'captures', ID, 'mensonge.webp'),
  );
  // q20 : a q50 le menteur pesait 344332 octets et TROP-LOURDES masquait la classe visee (mesure)
  const menteur = {
    ...structuredClone(base[0]),
    fichier: `captures/${ID}/mensonge.webp`,
    recadrage: { x: 0, y: 0, w: 1600, h: 900 },
  };
  delete menteur.avif;
  const fm = join(racine, 'captures', 'mensonge.json');
  writeFileSync(fm, JSON.stringify([menteur]));
  r = lancer('--verifier-recadrage', fm);
  ok(
    r.stdout === 'CAPTURES 1\nNON-RECADREES 0\nNON-RELUES 0\nTROP-LOURDES 0\nALT-INVALIDES 0\n',
    `menteur invisible sans les pixels ${JSON.stringify(r.stdout)}`,
  );
  r = lancer('--verifier-recadrage', fm, '--preuve-pixels');
  for (const l of r.stderr.split('\n').filter((x) => x.startsWith('SSIM')))
    process.stderr.write(`# ${l}\n`);
  ok(
    r.status === 0 &&
      r.stdout ===
        'CAPTURES 1\nNON-RECADREES 1\nNON-RELUES 0\nTROP-LOURDES 0\nALT-INVALIDES 0\nPIXELS-COMPARES 1\n' &&
      /NON-RECADREE \S+ contenu-different/.test(r.stderr),
    `menteur vu sur les pixels ${JSON.stringify(r.stdout)} ${r.stderr}`,
  );
  // WP2b point 2 : une etiquette privee de 200x30 (nom sous la webcam) laissee visible dans une capture par ailleurs
  // conforme. Placee a cheval sur une frontiere de tuile de l'ancienne grille 8x8 (y=481, pire cas du balayage) : la
  // grille 8x8 la laissait passer (0,847 sur la mire du balayage), la grille 16x16 la voit.
  const etiq = [
    'drawbox=x=300:y=481:w=200:h=30:color=0x202020:t=fill',
    ...Array.from(
      { length: 8 },
      (_, k) => `drawbox=x=${308 + k * 23}:y=489:w=${10 + (k % 3) * 3}:h=14:color=0xe8e8e8:t=fill`,
    ),
  ].join(',');
  ff(
    '-ss',
    '0.500',
    '-i',
    mp4,
    '-frames:v',
    '1',
    '-vf',
    `crop=1700:1080:0:0,scale=1600:1016:flags=lanczos,${etiq}`,
    '-c:v',
    'libwebp',
    '-quality',
    '20',
    join(racine, 'captures', ID, 'etiquette.webp'),
  );
  const fe = join(racine, 'captures', 'etiquette.json');
  const etiquette = { ...structuredClone(base[0]), fichier: `captures/${ID}/etiquette.webp` };
  delete etiquette.avif;
  writeFileSync(fe, JSON.stringify([etiquette]));
  r = lancer('--verifier-recadrage', fe, '--preuve-pixels');
  for (const l of r.stderr.split('\n').filter((x) => x.startsWith('SSIM')))
    process.stderr.write(`# etiquette ${l}\n`);
  ok(
    r.status === 0 &&
      /^NON-RECADREES 1$/m.test(r.stdout) &&
      /NON-RECADREE \S+ contenu-different/.test(r.stderr),
    `etiquette 200x30 vue sur les pixels ${JSON.stringify(r.stdout)} ${r.stderr}`,
  );
  // La regle change avec la grille 16x16 (balayage) : menteurs au plus 0,691, sains au moins 0,900.
  ok(
    SEUIL_SSIM > 0.691 && SEUIL_SSIM < 0.9,
    `seuil ${SEUIL_SSIM} entre les mesures du menteur et du sain`,
  );

  // 6 ter. M1-04 : --id ne compte que les entrees de cet identifiant (captures/<id>_<s>)
  const autre = {
    ...structuredClone(base[0]),
    id: '1000000003_0',
    recadrage: { ...base[0].recadrage, w: 1800 },
  };
  const fx = join(racine, 'captures', 'mixte.json');
  writeFileSync(fx, JSON.stringify([...base, autre]));
  ok(
    lancer('--verifier-recadrage', fx).stdout.startsWith('CAPTURES 3\nNON-RECADREES 1\n'),
    'mixte sans filtre : 3 entrees, 1 fautive',
  );
  r = lancer('--verifier-recadrage', fx, '--id', ID);
  ok(
    r.status === 0 && r.stdout.startsWith('CAPTURES 2\nNON-RECADREES 0\n'),
    `--id ${ID} : 2 entrees ${JSON.stringify(r.stdout)}`,
  );
  r = lancer('--verifier-recadrage', fx, '--id', '1000000003');
  ok(
    r.status === 0 && r.stdout.startsWith('CAPTURES 1\nNON-RECADREES 1\n'),
    `--id 1000000003 : 1 entree ${JSON.stringify(r.stdout)}`,
  );
  r = lancer('--verifier-recadrage', fx, '--id', '1000000009');
  ok(
    r.status === 2 && r.stderr.startsWith('FAIL-AVEUGLE'),
    '--id sans entree : FAIL-AVEUGLE, jamais un vert sur vide',
  );

  // 7. refus et aveuglement
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    '1000000002',
    '--instants',
    '500',
    '--bulle',
    '400,200,1100,700',
    '--racine',
    racine,
    '--octets',
    TAILLE,
  );
  ok(
    r.status === 2 &&
      r.stderr.includes('FAIL-AVEUGLE') &&
      r.stderr.includes('60 %') &&
      !existsSync(join(racine, 'captures', '1000000002')),
    'refus sous 60 % : code 2, rien ecrit',
  );
  ok(
    readFileSync(join(racine, 'preuves', '02', 'failli-faux.tsv'), 'utf8').includes('1000000002'),
    'refus trace dans failli-faux',
  );
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    '1000000002',
    '--instants',
    '500',
    '--bulle',
    '1700,40,300,180',
    '--racine',
    racine,
    '--octets',
    TAILLE,
  );
  ok(
    r.status === 2 &&
      r.stderr.includes("hors de l'image") &&
      !existsSync(join(racine, 'captures', '1000000002')),
    'bulle qui deborde : refus, jamais ignoree',
  );
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    '1000000002',
    '--instants',
    '500',
    '--bulle',
    'aucune',
    '--racine',
    racine,
  );
  ok(
    r.status === 2 && r.stderr.includes('taille annoncee absente'),
    'taille annoncee absente : code 2',
  );
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    ID,
    '--instants',
    '500',
    '--bulle',
    'aucune',
    '--racine',
    racine,
    '--octets',
    String(Number(TAILLE) + 1),
  );
  ok(
    r.status === 2 && r.stderr.includes('differente de'),
    'taille differente de l annonce : code 2',
  );
  ok(
    readFileSync(join(racine, 'preuves', '02', 'failli-faux.tsv'), 'utf8').includes(
      'differente de',
    ),
    'taille differente tracee',
  );
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    ID,
    '--instants',
    '500,900',
    '--bulle',
    'aucune',
    '--racine',
    racine,
  );
  ok(
    r.status === 2 && r.stderr.includes('meme seconde'),
    'deux instants dans la meme seconde refuses',
  );
  etape('refus');
  r = lancer('--verifier-recadrage', join(T, 'absent.json'));
  ok(r.status === 2 && r.stderr.startsWith('FAIL-AVEUGLE'), 'captures.json absent : code 2');
  r = lancer(
    '--extraire',
    join(T, 'absent.mp4'),
    '--id',
    ID,
    '--instants',
    '500',
    '--bulle',
    'aucune',
    '--racine',
    racine,
  );
  ok(r.status === 2, 'video absente : code 2');

  // 8. temoins
  r = lancer('--temoin');
  ok(r.status === 1 && r.stdout.startsWith('ROUGE capturer'), `temoin ${r.status} ${r.stdout}`);
  const tb = join(T, 'bulle');
  mkdirSync(tb);
  r = lancer('--temoin-bulle', tb);
  const cj = JSON.parse(r.stdout);
  ok(r.status === 0 && cj.length === 1, 'temoin-bulle imprime un captures.json');
  // M1-05 : l'outil ECRIT lui-meme <dossier>/captures/captures.json (le banc n'y ecrit plus rien)
  const ftb = join(tb, 'captures', 'captures.json');
  let ecritTb = null;
  try {
    ecritTb = readFileSync(ftb, 'utf8');
  } catch {
    ecritTb = null;
  }
  ok(
    ecritTb !== null && JSON.stringify(JSON.parse(ecritTb)) === JSON.stringify(cj),
    'temoin-bulle ecrit captures.json',
  );
  const copie = join(T, 'capt.json'); // forme de criteres-v3-02.sh:102 : sortie standard sauvee ailleurs
  writeFileSync(copie, r.stdout);
  ok(
    lancer('--verifier-recadrage', copie).stdout.includes('NON-RECADREES 1\n'),
    'temoin-bulle : copie de la sortie vue aussi',
  );
  const w = cj[0].fichier;
  ok(proche(dims(w), 1280, 720), 'temoin-bulle 1280x720');
  ok(pixel(w, 1150, 110) > 180 && pixel(w, 100, 600) < 90, 'disque clair en haut a droite');
  r = lancer('--verifier-recadrage', ftb);
  ok(
    r.stdout === 'CAPTURES 1\nNON-RECADREES 1\nNON-RELUES 0\nTROP-LOURDES 0\nALT-INVALIDES 0\n',
    `temoin-bulle vu ${JSON.stringify(r.stdout)}`,
  );
  r = lancer('--temoin-bulle', tb);
  ok(
    r.status === 2 && /deja present/.test(r.stderr),
    'temoin-bulle refuse d ecraser un captures.json',
  );

  // 9. plaques
  const png = join(T, 'original.png');
  ff('-f', 'lavfi', '-i', 'gradients=s=2400x1600:seed=7', '-frames:v', '1', png);
  // un original trop bruite pour tenir sous le plafond meme a la qualite la plus basse : refus, rien d'ecrit
  const bruit = join(T, 'bruit.png');
  ff('-f', 'lavfi', '-i', 'gradients=s=2400x1600:seed=7,noise=alls=10', '-frames:v', '1', bruit);
  // Le choix se prouve par plaques/choix.json (date, reponse verbatim, un original par slug)
  const fchoix = join(racine, 'plaques', 'choix.json');
  mkdirSync(join(racine, 'plaques'), { recursive: true });
  const choix = {
    date: '2026-09-24',
    reponse: 'Reponse fictive du banc : je garde la P02 et la P04.',
    choix: [
      { slug: 'prop-firms', proposition: 'P02', sha256Original: sha(png) },
      { slug: 'gestion-du-risque', proposition: 'P04', sha256Original: sha(bruit) },
    ],
  };
  writeFileSync(fchoix, JSON.stringify(choix));
  // WP2b (M10-11) : le droit d'usage se trace par un fichier de licence, valeurs FICTIVES (le cerveau posera les vraies
  // apres lecture des conditions) ; exemple.invalid est un domaine reserve, jamais resolu.
  const licence = {
    fournisseur: 'fournisseur-fictif',
    plan: 'plan-fictif',
    conditions: 'https://exemple.invalid/conditions',
    luLe: '2026-09-24',
  };
  const flicence = join(T, 'licence.json');
  writeFileSync(flicence, JSON.stringify(licence));
  const flicenceMal = join(T, 'licence-mal.json');
  writeFileSync(flicenceMal, JSON.stringify({ ...licence, conditions: 'pas une adresse' }));
  r = lancer(
    '--plaque',
    '--original',
    png,
    '--slug',
    'prop-firms',
    '--racine',
    racine,
    '--choix',
    fchoix,
  );
  ok(
    r.status === 2 &&
      /--licence/.test(r.stderr) &&
      !existsSync(join(racine, 'plaques', 'prop-firms.webp')),
    `plaque sans --licence : code 2 ${r.stderr}`,
  );
  r = lancer(
    '--plaque',
    '--original',
    png,
    '--slug',
    'prop-firms',
    '--racine',
    racine,
    '--choix',
    fchoix,
    '--licence',
    flicenceMal,
  );
  ok(
    r.status === 2 &&
      /licence/.test(r.stderr) &&
      !existsSync(join(racine, 'plaques', 'prop-firms.webp')),
    `licence mal formee : code 2 ${r.stderr}`,
  );
  r = lancer('--plaque', '--original', png, '--slug', 'prop-firms', '--racine', racine);
  ok(r.status === 2 && /--choix/.test(r.stderr), `plaque sans --choix : code 2 ${r.stderr}`);
  r = lancer(
    '--plaque',
    '--original',
    png,
    '--slug',
    'prop-firms',
    '--racine',
    racine,
    '--choix',
    fchoix,
    '--choix-reponse',
    'oui',
  );
  ok(r.status === 2 && /--choix-reponse/.test(r.stderr), 'chaine libre --choix-reponse refusee');
  r = lancer(
    '--plaque',
    '--original',
    bruit,
    '--slug',
    'prop-firms',
    '--racine',
    racine,
    '--choix',
    fchoix,
  );
  ok(
    r.status === 2 &&
      /sha256/.test(r.stderr) &&
      !existsSync(join(racine, 'plaques', 'prop-firms.webp')),
    `original non choisi refuse ${r.status} ${r.stderr}`,
  );
  // Decision F6 : --job doit etre un UUID (un texte de refus partait en jobId) ; absent ou hors forme, refus avant tout
  // encodage, rien d'ecrit.
  const JOB = '00000000-0000-4000-8000-000000000001';
  for (const job of [null, '(refus 429 a la soumission)', 'job-0001']) {
    r = lancer(
      '--plaque',
      '--original',
      bruit,
      '--slug',
      'gestion-du-risque',
      '--racine',
      racine,
      '--choix',
      fchoix,
      '--licence',
      flicence,
      ...(job === null ? [] : ['--job', job]),
    );
    ok(
      r.status === 2 &&
        /FAIL-AVEUGLE --job/.test(r.stderr) &&
        !existsSync(join(racine, 'plaques', 'gestion-du-risque.webp')),
      `--job ${job} refuse avant l'encodage ${r.status} ${r.stderr}`,
    );
  }
  // --licence ajoute parce que la regle change : sans elle, la plaque serait refusee avant l'encodage, pour une autre raison
  // --job (UUID) ajoute parce que la regle change (F6) : sans lui, refus avant l'encodage, pour une autre raison
  r = lancer(
    '--plaque',
    '--original',
    bruit,
    '--slug',
    'gestion-du-risque',
    '--racine',
    racine,
    '--choix',
    fchoix,
    '--licence',
    flicence,
    '--job',
    JOB,
  );
  ok(
    r.status === 2 &&
      r.stderr.includes('au-dessus de 200000') &&
      !existsSync(join(racine, 'plaques', 'gestion-du-risque.webp')),
    `plaque trop lourde refusee ${r.status} ${r.stderr}`,
  );
  ok(
    readFileSync(join(racine, 'preuves', '02', 'failli-faux.tsv'), 'utf8').includes(
      'gestion-du-risque',
    ),
    'plaque refusee tracee',
  );
  etape('plaque trop lourde');
  r = lancer(
    '--plaque',
    '--original',
    png,
    '--slug',
    'prop-firms',
    '--racine',
    racine,
    '--outil',
    'generateur-fictif',
    '--modele',
    'modele-fictif',
    '--job',
    JOB,
    '--prompt',
    'plaque fictive de test',
    '--date',
    '2026-09-24',
    '--choix',
    fchoix,
    '--licence',
    flicence,
  );
  ok(
    r.status === 0 &&
      /^PLAQUE prop-firms webp=\d+ q=\d+ avif=\d+ crf=\d+ xmp=oui$/.test(r.stdout.trim()),
    `plaque ${r.status} ${r.stdout} ${r.stderr}`,
  );
  process.stderr.write(`# poids mesure : ${r.stdout}`);
  etape('plaque');
  const pw = join(racine, 'plaques', 'prop-firms.webp');
  const pa = join(racine, 'plaques', 'prop-firms.avif');
  ok(proche(dims(pw), 1920, 1080) && proche(dims(pa), 1920, 1080), 'plaque 1920x1080');
  const octetsPw = readFileSync(pw);
  ok(
    octetsPw.length <= POIDS_MAX && readFileSync(pa).length <= POIDS_MAX,
    'plaque sous 200000 octets',
  );
  ok(webpPorteXmp(octetsPw), 'XMP trainedAlgorithmicMedia present');
  ok(
    proche(dims(pw), 1920, 1080) && pixel(pw, 10, 10) !== undefined,
    'webp avec XMP decodable par ffmpeg',
  );
  const pj = JSON.parse(readFileSync(join(racine, 'plaques', 'plaques.json'), 'utf8'));
  ok(
    pj.plaques[0].sha256Original.length === 64 &&
      pj.plaques[0].c2paOriginal === false &&
      pj.plaques[0].octets === statSync(pw).size,
    'provenance ecrite',
  );
  const ce = pj.plaques[0].choixEliott; // cles triees par ecrireJson : on compare champ par champ
  ok(
    ce.date === '2026-09-24' &&
      ce.reponse === choix.reponse &&
      ce.proposition === 'P02' &&
      Object.keys(ce).length === 3,
    `choixEliott recopie de choix.json ${JSON.stringify(ce)}`,
  );
  // L'attendu change avec la regle : le choix vient de choix.json des --plaque, SANS-CHOIX vaut donc 0 d'emblee
  // (avant : 1 jusqu'a ce qu'une chaine libre soit posee a la main) ; ORIGINAL-NON-CHOISI s'ajoute.
  const vp = () => lancer('--verifier-plaques', join(racine, 'plaques')).stdout;
  const pjf = join(racine, 'plaques', 'plaques.json');
  // WP2b (M10-11) : licence recopiee du fichier, et la sortie REELLE valide contre plaques.schema.json
  const li = pj.plaques[0].licence || {};
  ok(
    Object.keys(li).length === 4 &&
      ['fournisseur', 'plan', 'conditions', 'luLe'].every((k) => li[k] === licence[k]),
    `licence recopiee ${JSON.stringify(li)}`,
  );
  const schemaPlaques = JSON.parse(
    readFileSync(join(dirname(OUTIL), 'schemas', 'plaques.schema.json'), 'utf8'),
  );
  const errP = validerDocument(schemaPlaques, pj);
  ok(errP.length === 0, `plaques.json reel valide contre son schema ${JSON.stringify(errP)}`);
  const sansLic = structuredClone(pj);
  delete sansLic.plaques[0].licence;
  ok(
    validerDocument(schemaPlaques, sansLic).length > 0,
    'schema plaques : licence absente refusee',
  );
  // La regle change : une 6e ligne SANS-LICENCE (licence absente ou incomplete)
  ok(
    vp() ===
      'PLAQUES 1\nTROP-LOURDES 0\nSANS-PROVENANCE 0\nSANS-CHOIX 0\nORIGINAL-NON-CHOISI 0\nSANS-LICENCE 0\n',
    `verifier-plaques saine ${JSON.stringify(vp())}`,
  );
  const semerPlaque = (f) => {
    const x = structuredClone(pj);
    f(x.plaques[0]);
    writeFileSync(pjf, JSON.stringify(x));
    const s = vp();
    writeFileSync(pjf, JSON.stringify(pj));
    return s;
  };
  ok(
    semerPlaque((p) => {
      p.choixEliott.proposition = 'P03';
    }).includes('ORIGINAL-NON-CHOISI 1'),
    'plaque a proposition non choisie : 1',
  );
  ok(
    semerPlaque((p) => {
      p.sha256Original = 'a'.repeat(64);
    }).includes('ORIGINAL-NON-CHOISI 1'),
    'plaque a original non choisi : 1',
  );
  ok(
    semerPlaque((p) => {
      p.choixEliott.reponse = 'oui';
    }).includes('SANS-CHOIX 1'),
    'reponse differente du verbatim : SANS-CHOIX 1',
  );
  // Decision F6 : un jobId qui n'est pas un UUID, ou un prompt vide : SANS-PROVENANCE 1
  ok(
    semerPlaque((p) => {
      p.jobId = '(refus 429 a la soumission)';
    }).includes('SANS-PROVENANCE 1') &&
      semerPlaque((p) => {
        p.prompt = '';
      }).includes('SANS-PROVENANCE 1'),
    'jobId hors UUID ou prompt vide : SANS-PROVENANCE 1',
  );
  // WP2b (M10-11) : licence absente, champ vide, champ absent, adresse qui n'en est pas une, date impossible : SANS-LICENCE 1
  for (const [nom, f] of [
    [
      'absente',
      (p) => {
        delete p.licence;
      },
    ],
    [
      'plan vide',
      (p) => {
        p.licence.plan = '';
      },
    ],
    [
      'fournisseur absent',
      (p) => {
        delete p.licence.fournisseur;
      },
    ],
    [
      'conditions sans adresse',
      (p) => {
        p.licence.conditions = 'exemple.invalid/conditions';
      },
    ],
    [
      'luLe impossible',
      (p) => {
        p.licence.luLe = '2026-02-30';
      },
    ],
    [
      'luLe future',
      (p) => {
        p.licence.luLe = '2999-01-01';
      },
    ],
  ])
    ok(semerPlaque(f).endsWith('SANS-LICENCE 1\n'), `licence ${nom} : SANS-LICENCE 1`);
  rmSync(fchoix);
  // la 6e ligne SANS-LICENCE suit desormais ORIGINAL-NON-CHOISI (la regle change)
  ok(
    vp().endsWith('SANS-CHOIX 0\nORIGINAL-NON-CHOISI 1\nSANS-LICENCE 0\n'),
    `choix.json absent : ORIGINAL-NON-CHOISI 1 ${JSON.stringify(vp())}`,
  );
  writeFileSync(fchoix, JSON.stringify(choix));
  delete pj.plaques[0].prompt;
  writeFileSync(join(racine, 'plaques', 'plaques.json'), JSON.stringify(pj));
  ok(
    lancer('--verifier-plaques', join(racine, 'plaques')).stdout.includes('SANS-PROVENANCE 1'),
    'provenance manquante vue',
  );
  ok(
    lancer('--plaque', '--original', png, '--slug', 'inconnu', '--racine', racine).status === 2,
    'slug inconnu : code 2',
  );
  ok(lancer('--verifier-plaques', join(T, 'rien')).status === 2, 'dossier plaques absent : code 2');

  // 10. ecrivain XMP sur un webp VP8L (sans perte) : conteneur VP8X construit, dimensions gardees
  const l = join(T, 'l.webp');
  ff(
    '-f',
    'lavfi',
    '-i',
    'testsrc2=s=320x200',
    '-frames:v',
    '1',
    '-c:v',
    'libwebp',
    '-lossless',
    '1',
    l,
  );
  const lx = webpAvecXmp(readFileSync(l), '<x>trainedAlgorithmicMedia</x>');
  writeFileSync(l, lx);
  ok(proche(dims(l), 320, 200) && webpPorteXmp(lx) && pixel(l, 5, 5) !== undefined, 'XMP sur VP8L');

  // 9. zones privees multiples et zone utile (mesure : nom sous la webcam, panneau de visioconference,
  //    onglets et barre des taches vivent hors de la bulle) ; relecture tracee
  etape('zones privees');
  const Z = [
    { x: 1700, y: 40, w: 180, h: 180 },
    { x: 0, y: 0, w: 1920, h: 60 },
  ];
  ok(
    /2 zones privees sans --cadre/.test(choisirRecadrage(1920, 1080, Z, null).refus || ''),
    'deux zones sans cadre refusees',
  );
  ok(
    choisirRecadrage(1920, 1080, Z, { x: 0, y: 80, w: 1600, h: 900 }).rec?.h === 900,
    'cadre hors zones retenu',
  );
  ok(
    /coupe la zone privee/.test(
      choisirRecadrage(1920, 1080, Z, { x: 0, y: 30, w: 1600, h: 900 }).refus || '',
    ),
    'cadre qui coupe une zone refuse',
  );
  ok(
    /sous 480x270/.test(
      choisirRecadrage(1920, 1080, [], { x: 0, y: 100, w: 400, h: 300 }).refus || '',
    ),
    'cadre trop petit refuse',
  );
  ok(
    /hors de l'image/.test(choisirRecadrage(1280, 720, Z, null).refus || ''),
    'zone hors image refusee',
  );
  ok(
    altValide('trop court') !== null &&
      altValide('achetez maintenant sur ce graphique la zone bleue du support') === 'alt directif',
    'alt court ou directif refuse',
  );
  ok(
    altValide('graphique EURUSD en H4 avec la zone de rebond acheteur encadree') === null,
    'alt descriptif accepte',
  );
  // WP2b (M5-04, M1-17) : la liste fermee des formes directives, une par une, dans une phrase par ailleurs descriptive
  const cadreAlt = (f) => `graphique fictif en H4 avec la zone bleue, ${f} au retour sur le niveau`;
  for (const f of [
    'achete',
    'achète',
    'ACHÈTE',
    'achète',
    'achetez',
    'vends',
    'vendez',
    'entre en position',
    'entrez en position',
    'entre à l\u2019achat',
    'prends le trade',
    'prenez position',
    'place un ordre',
    "passe l'ordre",
    'go long',
  ])
    ok(altValide(cadreAlt(f)) === 'alt directif', `forme directive refusee : ${f}`);
  // voisins descriptifs qui ne sont PAS des ordres : acheteurs, vendeurs, achetee, entre deux zones, prise de position, entree
  ok(
    altValide(
      'graphique fictif ou les acheteurs et les vendeurs se disputent la zone achetée hier',
    ) === null &&
      altValide('entre deux zones de prix le marche hesite avant la cassure du niveau') === null &&
      altValide('prise de position et entrée en position marquees par deux fleches fictives') ===
        null,
    'voisins descriptifs acceptes',
  );
  // un mot porte une lettre ou un chiffre : la ponctuation seule ne compte pas (huit signes ne font pas huit mots)
  ok(
    /^alt de 1 mots/.test(altValide('zone . . . . . . . . .') || '') &&
      /^alt de 7 mots/.test(altValide('un deux trois quatre cinq six sept : ;') || ''),
    'ponctuation seule non comptee',
  );
  const rz = join(T, 'contenu-zones');
  mkdirSync(join(rz, 'corpus'), { recursive: true });
  writeFileSync(
    join(rz, 'corpus', 'MANIFESTE.json'),
    JSON.stringify({
      produitPar: 'test',
      ids: {
        [ID]: {
          rendu: { fichier: 'x.mp4', octets: Number(TAILLE), dureeFfprobeMs: 3000, hauteur: 1080 },
        },
      },
    }),
  );
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    ID,
    '--instants',
    '700',
    '--zones',
    '1700,40,180,180;0,0,1920,60',
    '--racine',
    rz,
  );
  ok(
    r.status === 2 && /sans --cadre/.test(r.stderr),
    `extraire deux zones sans cadre refuse ${r.status}`,
  );
  r = lancer(
    '--extraire',
    mp4,
    '--id',
    ID,
    '--instants',
    '700',
    '--zones',
    '1700,40,180,180;0,0,1920,60',
    '--cadre',
    '0,80,1600,900',
    '--racine',
    rz,
  );
  ok(r.status === 0, `extraire avec cadre ${r.status} ${r.stderr}`);
  const fz = join(rz, 'captures', 'captures.json');
  let lz = JSON.parse(readFileSync(fz, 'utf8'));
  ok(
    lz.length === 1 &&
      lz[0].zonesPrivees.length === 2 &&
      lz[0].cadreDeclare === true &&
      lz[0].recadrage.y === 80,
    'zones et cadre ecrits',
  );
  let vz = verifierRecadrage(fz);
  ok(
    vz.nonRecadrees === 0 && vz.nonRelues === 1,
    `zones : recadree, pas encore relue ${JSON.stringify(vz)}`,
  );
  r = lancer('--relire', '--capture', `${ID}_0`, '--alt', 'trop court', '--racine', rz);
  ok(r.status === 2 && /8 au moins/.test(r.stderr), 'relire refuse un alt court');
  r = lancer(
    '--relire',
    '--capture',
    `${ID}_0`,
    '--alt',
    'mire fictive en couleurs avec bruit, sans aucune donnee reelle',
    '--masquees',
    'bulle;onglets',
    '--racine',
    rz,
  );
  ok(r.status === 0 && r.stdout.trim() === `RELUE ${ID}_0`, `relire ${r.status} ${r.stderr}`);
  lz = JSON.parse(readFileSync(fz, 'utf8'));
  ok(
    /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(lz[0].relueLe) &&
      lz[0].zonesMasquees.join(';') === 'bulle;onglets',
    'relecture tracee',
  );
  // la sortie REELLE (extraite puis relue) valide contre captures.schema.json
  const errC = validerDocument(
    JSON.parse(readFileSync(join(dirname(OUTIL), 'schemas', 'captures.schema.json'), 'utf8')),
    lz,
  );
  ok(errC.length === 0, `captures.json reel valide contre son schema ${JSON.stringify(errC)}`);
  vz = verifierRecadrage(fz);
  ok(vz.nonRecadrees === 0 && vz.nonRelues === 0, 'relue : 0 defaut');
  lz[0].recadrage = { x: 0, y: 0, w: 1600, h: 900 };
  writeFileSync(fz, JSON.stringify(lz));
  vz = verifierRecadrage(fz);
  ok(
    vz.nonRecadrees === 1 && vz.details.some((d) => /coupe-une-zone-privee/.test(d)),
    'recadrage qui coupe la seconde zone vu',
  );
  // M5-03 : sans abri, ou sans le rendu sous l'abri, la preuve sur les pixels est impossible : FAIL-AVEUGLE, code 2
  r = lancer('--verifier-recadrage', fz, '--preuve-pixels');
  ok(
    r.status === 2 && /FAIL-AVEUGLE .*abri/.test(r.stderr),
    `abri absent : code 2 ${r.status} ${r.stderr}`,
  );
  writeFileSync(
    join(rz, 'corpus', 'MANIFESTE.json'),
    JSON.stringify({
      produitPar: 'test',
      abri: T,
      ids: { [ID]: { rendu: { fichier: 'absent.mp4', octets: 1 } } },
    }),
  );
  r = lancer('--verifier-recadrage', fz, '--preuve-pixels');
  ok(
    r.status === 2 && /FAIL-AVEUGLE .*rendu/.test(r.stderr),
    `rendu absent : code 2 ${r.status} ${r.stderr}`,
  );

  // --lot : un appel par video, chaque capture avec ses zones et son cadre (borne de commandes de la phase 02)
  etape('lots');
  const rl = join(T, 'contenu-lot');
  mkdirSync(join(rl, 'corpus'), { recursive: true });
  writeFileSync(
    join(rl, 'corpus', 'MANIFESTE.json'),
    JSON.stringify({
      produitPar: 'test',
      ids: {
        [ID]: {
          rendu: { fichier: 'x.mp4', octets: Number(TAILLE), dureeFfprobeMs: 3000, hauteur: 1080 },
        },
      },
    }),
  );
  const lotE = join(T, 'lot-extraire.tsv');
  writeFileSync(
    lotE,
    '# instantMs\tzones\tcadre\n500\t1700,40,180,180\t-\n\n1500\t1700,40,180,180;0,0,1920,60\t0,80,1600,900\r\n',
  );
  r = lancer('--extraire', mp4, '--id', ID, '--lot', lotE, '--instants', '500', '--racine', rl);
  ok(
    r.status === 2 && /--lot exclut --instants/.test(r.stderr),
    `lot et --instants refuses ${r.status}`,
  );
  const lotF = join(T, 'lot-faux.tsv');
  writeFileSync(lotF, '500\t1700,40,180,180\n');
  r = lancer('--extraire', mp4, '--id', ID, '--lot', lotF, '--racine', rl);
  ok(
    r.status === 2 && /ligne 1 : 2 colonne\(s\), 3 attendues/.test(r.stderr),
    `lot d'arite fausse refuse avant extraction ${r.status} ${r.stderr}`,
  );
  ok(!existsSync(join(rl, 'captures', 'captures.json')), 'lot refuse : rien ecrit');
  r = lancer('--extraire', mp4, '--id', ID, '--lot', lotE, '--racine', rl);
  ok(
    r.status === 0 && (r.stdout.match(/^CAPTURE /gm) || []).length === 2,
    `lot extrait deux captures ${r.status} ${r.stderr}`,
  );
  // Un recadrage ffmpeg qui echoue est un refus de CET instant (meme try que l'extraction), jamais une trace
  // de pile ; captures.json est ecrit et aucune image encodee n'y manque. Le second crop est casse par un prechargement
  // qui remplace spawnSync (aucun vrai defaut d'ffmpeg a provoquer).
  {
    const rm6 = join(T, 'r-m6');
    mkdirSync(join(rm6, 'corpus'), { recursive: true });
    writeFileSync(
      join(rm6, 'corpus', 'MANIFESTE.json'),
      readFileSync(join(rl, 'corpus', 'MANIFESTE.json')),
    );
    const pre = join(T, 'casse-recadrage.mjs');
    writeFileSync(
      pre,
      [
        "import cp from 'node:child_process';",
        "import { syncBuiltinESMExports } from 'node:module';",
        'const vrai = cp.spawnSync;',
        'let n = 0;',
        'cp.spawnSync = (c, a, o) =>',
        "  c === 'ffmpeg' && Array.isArray(a) && a.some((x) => /^crop=/.test(String(x))) && ++n === 2",
        "    ? { status: 1, stdout: '', stderr: 'recadrage casse par le banc' }",
        '    : vrai(c, a, o);',
        'syncBuiltinESMExports();',
        '',
      ].join('\n'),
    );
    const q = spawnSync(
      process.execPath,
      [
        '--import',
        pathToFileURL(pre).href,
        OUTIL,
        '--extraire',
        mp4,
        '--id',
        ID,
        '--lot',
        lotE,
        '--racine',
        rm6,
      ],
      { encoding: 'utf8' },
    );
    const fc = join(rm6, 'captures', 'captures.json');
    const entrees = existsSync(fc) ? JSON.parse(readFileSync(fc, 'utf8')) : [];
    const cites = new Set(entrees.flatMap((e) => [e.fichier, e.avif]));
    const dossier = join(rm6, 'captures', ID);
    const orphelines = existsSync(dossier)
      ? readdirSync(dossier).filter((f) => !cites.has(`captures/${ID}/${f}`))
      : [];
    ok(
      q.status === 2 &&
        /^REFUS .*recadrage casse par le banc/m.test(q.stderr) &&
        !/\n\s+at /.test(q.stderr) &&
        entrees.length === 1 &&
        orphelines.length === 0,
      `V1-m6 recadrage casse : refus nomme, captures.json ecrit, aucune image orpheline ${q.status} ${entrees.length} [${orphelines}] ${q.stderr.slice(0, 300)}`,
    );
  }
  const fl = join(rl, 'captures', 'captures.json');
  let ll = JSON.parse(readFileSync(fl, 'utf8'));
  ok(
    ll.length === 2 &&
      ll[0].zonesPrivees.length === 1 &&
      ll[0].cadreDeclare === false &&
      ll[1].zonesPrivees.length === 2 &&
      ll[1].cadreDeclare === true &&
      ll[1].recadrage.y === 80,
    `chaque ligne garde ses zones et son cadre ${JSON.stringify(ll.map((e) => [e.zonesPrivees.length, e.cadreDeclare]))}`,
  );
  const ALT_OK = 'mire fictive en couleurs avec bruit, sans aucune donnee reelle';
  const lotR = join(T, 'lot-relire.tsv');
  writeFileSync(
    lotR,
    `${ID}_0\t${ALT_OK}\tbulle\t-\t-\t-\t-\n${ID}_1\t${ALT_OK}, second instant\tbulle;onglets\tEURUSD\tH1\t2026-09-01\t-\n`,
  );
  const lotRFaux = join(T, 'lot-relire-faux.tsv');
  writeFileSync(
    lotRFaux,
    `${ID}_0\t${ALT_OK}\t-\t-\t-\t-\t-\n${ID}_1\ttrop court\t-\t-\t-\t-\t-\n`,
  );
  const avant = readFileSync(fl);
  r = lancer('--relire', '--lot', lotRFaux, '--racine', rl);
  ok(
    r.status === 2 && /ligne 2 : alt refuse/.test(r.stderr) && readFileSync(fl).equals(avant),
    `un alt refuse en ligne 2 : aucune ligne ecrite ${r.status} ${r.stderr}`,
  );
  const lotRDouble = join(T, 'lot-relire-double.tsv');
  writeFileSync(
    lotRDouble,
    `${ID}_0\t${ALT_OK}\t-\t-\t-\t-\t-\n${ID}_0\t${ALT_OK}\t-\t-\t-\t-\t-\n`,
  );
  r = lancer('--relire', '--lot', lotRDouble, '--racine', rl);
  ok(
    r.status === 2 && /nommee deux fois/.test(r.stderr),
    `capture nommee deux fois refusee ${r.status}`,
  );
  r = lancer('--relire', '--lot', lotR, '--racine', rl);
  ok(
    r.status === 0 && r.stdout.trim() === `RELUE ${ID}_0\nRELUE ${ID}_1\nRELUES 2`,
    `lot relu ${r.status} ${r.stdout} ${r.stderr}`,
  );
  ll = JSON.parse(readFileSync(fl, 'utf8'));
  ok(
    ll.every((e) => /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(e.relueLe)) &&
      ll[1].zonesMasquees.join(';') === 'bulle;onglets' &&
      ll[1].releve.paire === 'EURUSD' &&
      ll[1].releve.date === '2026-09-01' &&
      ll[0].releve.paire === null,
    'lot : relecture tracee ligne par ligne, - vaut vide',
  );
  const errL = validerDocument(
    JSON.parse(readFileSync(join(dirname(OUTIL), 'schemas', 'captures.schema.json'), 'utf8')),
    ll,
  );
  ok(errL.length === 0, `captures.json du lot valide contre son schema ${JSON.stringify(errL)}`);
  const vl = verifierRecadrage(fl);
  ok(vl.nonRecadrees === 0 && vl.nonRelues === 0 && vl.captures === 2, 'lot : 0 defaut');
} catch (e) {
  ko.push(`exception ${e.stack}`);
} finally {
  rmSync(T, { recursive: true, force: true });
}

if (ko.length) {
  process.stdout.write(`KO ${ko.length}/${n}\n${ko.map((k) => `  - ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
