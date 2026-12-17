// test/pipeline.test.mjs : banc de pipeline.mjs et de lib/schema.mjs, sans framework, sans modele, sans reseau.
// contrat : REGLES §14, section Generateurs
// Fixtures entierement FICTIVES (videos 1000000001 et 1000000002, texte invente), fabriquees sous un dossier temporaire.
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  aJour,
  ecartsEmpreintes,
  empreinteGlobale,
  planifier,
  remplirChapitres,
  controlerChapitres,
  construireClaims,
  shaCode,
  texteCorpusMd,
} from '../pipeline.mjs';
// Les fonctions neuves (WP1b) se lisent par l'espace de noms : une absente rougit son bloc, pas tout le banc.
import * as P from '../pipeline.mjs';
import { SchemaCasse, validerDocument } from '../lib/schema.mjs';
import {
  MARQUE_ABANDON,
  porteAncienCadre,
  temoinCadre,
  RAISON_PLAFOND_CADRE,
} from '../lib/commun.mjs';
import { MARQUE_ABANDON as MARQUE_NORMALISEUR } from '../normaliser.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTILS = join(ICI, '..');
const PIPE = join(OUTILS, 'pipeline.mjs');
const sha = (s) => createHash('sha256').update(s).digest('hex');
const tmp = (p) => mkdtempSync(join(tmpdir(), `pipeline-test-${p}-`));
const ecrire = (p, t) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, typeof t === 'string' ? t : JSON.stringify(t));
};
const lancer = (script, argv) =>
  spawnSync(process.execPath, [script, ...argv], { encoding: 'utf8' });
const lignes = (s, re) =>
  String(s)
    .split(/\r?\n/)
    .filter((l) => re.test(l));
const echecs = [];
let n = 0;
function ok(nom, cond, detail = '') {
  n++;
  if (!cond) echecs.push(`${nom}${detail ? ` : ${detail}` : ''}`);
}

/** Copie de l'outil dans un dossier fictif : on y pose des schemas, patrons et outils voisins inventes. */
function copieOutil() {
  const d = tmp('outil');
  copyFileSync(PIPE, join(d, 'pipeline.mjs'));
  mkdirSync(join(d, 'lib'));
  for (const f of ['commun.mjs', 'modele.mjs', 'schema.mjs'])
    copyFileSync(join(OUTILS, 'lib', f), join(d, 'lib', f));
  return d;
}

const CUES = {
  videoId: '1000000001',
  produitPar: 'fixture',
  origine: 'asr-local',
  cues: [
    { i: 0, debutMs: 0, finMs: 60000, texte: 'on regarde le biais directeur avant toute entree' },
    {
      i: 1,
      debutMs: 60000,
      finMs: 125000,
      texte: 'le prix revient dans la zone de demande du matin',
    },
    {
      i: 2,
      debutMs: 125000,
      finMs: 250000,
      texte: 'on attend la cassure puis on gere la position calmement',
    },
  ],
};
const CHAP = {
  videoId: '1000000001',
  patron: 'chapitreur',
  produitPar: 'fixture',
  chapitres: [
    {
      index: 1,
      cueDebut: 0,
      cueFin: 1,
      debutMs: 0,
      finMs: 125000,
      titre: 'le biais directeur',
      gestes: ['lire le biais'],
      couche: 'enseignable',
      notions: [],
      claimIds: [],
    },
    {
      index: 2,
      cueDebut: 2,
      cueFin: 2,
      debutMs: 125000,
      finMs: 250000,
      titre: 'on attend la cassure',
      gestes: [],
      couche: 'contextuel-jete',
      notions: [],
      claimIds: [],
    },
  ],
};
const CLAIMS = {
  videoId: '1000000001',
  patron: 'redacteur-claims',
  produitPar: 'fixture',
  claims: [
    {
      id: '1000000001-c001',
      cueIndex: 0,
      cueFin: 0,
      verbatim: 'on regarde le biais directeur',
      texte: 'Le biais directeur se lit avant toute entree.',
      type: 'CONSIGNE',
      notion: 'biais-directeur',
      cadre: 'biais',
      confiance: 'SUR',
      abandonne: false,
    },
    {
      id: '1000000001-c002',
      cueIndex: 1,
      cueFin: 1,
      verbatim: 'zone de demande du matin',
      texte: 'Le prix revient dans la zone de demande.',
      type: 'FAIT',
      notion: 'zone-de-demande',
      cadre: 'technique',
      confiance: 'SUR',
      abandonne: false,
    },
    {
      id: '1000000001-c003',
      cueIndex: 2,
      cueFin: 2,
      verbatim: 'on attend la cassure',
      texte: 'On attend la cassure.',
      type: 'CONSIGNE',
      notion: 'cassure',
      cadre: 'technique',
      confiance: 'SUR',
      abandonne: false,
    },
  ],
};

// ------------------------------------------------------------ 1. lib/schema.mjs
{
  const s = {
    type: 'object',
    required: ['videoId', 'chapitres'],
    additionalProperties: false,
    properties: {
      videoId: { type: 'string', pattern: '^[0-9]{10}$' },
      note: { type: 'number', minimum: 0 },
      titre: { type: 'string', minLength: 2, maxLength: 8 },
      couche: { enum: ['enseignable', 'contextuel-jete'] },
      chapitres: { type: 'array', items: { type: 'integer' } },
    },
  };
  ok('schema sain', validerDocument(s, { videoId: '1000000001', chapitres: [1, 2] }).length === 0);
  const cas = [
    ['type', { videoId: 1, chapitres: [] }],
    ['required', { videoId: '1000000001' }],
    ['pattern', { videoId: 'abc', chapitres: [] }],
    ['minimum', { videoId: '1000000001', chapitres: [], note: -1 }],
    ['minLength', { videoId: '1000000001', chapitres: [], titre: 'a' }],
    ['maxLength', { videoId: '1000000001', chapitres: [], titre: 'bien trop long' }],
    ['enum', { videoId: '1000000001', chapitres: [], couche: 'autre' }],
    ['items', { videoId: '1000000001', chapitres: [1.5] }],
    ['additionalProperties', { videoId: '1000000001', chapitres: [], intrus: 1 }],
  ];
  for (const [mot, doc] of cas) ok(`schema rougit sur ${mot}`, validerDocument(s, doc).length >= 1);
  let casse = false;
  try {
    validerDocument({ type: 'array', minItems: 1 }, []);
  } catch (e) {
    casse = e instanceof SchemaCasse;
  }
  ok('schema : mot-cle hors sous-ensemble = casse', casse);
}

// ------------------------------------------------------------ 2. empreinte globale
{
  const R = tmp('globale');
  ecrire(join(R, 'corpus', 'b.txt'), 'deux\n');
  ecrire(join(R, 'corpus', 'a', 'c.txt'), 'un\n');
  ecrire(join(R, 'corpus', 'a.txt'), 'trois\n');
  const attendu = sha(
    ['corpus/a.txt', 'corpus/a/c.txt', 'corpus/b.txt']
      .map((f) => `${f}  ${sha(readFileSync(join(R, f)))}\n`)
      .sort((x, y) => Buffer.compare(Buffer.from(x), Buffer.from(y)))
      .join(''),
  );
  ok('empreinte globale (fonction)', empreinteGlobale(R, 'corpus') === attendu);
  const r = lancer(PIPE, ['--empreinte-globale', R, 'corpus']);
  ok(
    'empreinte globale (CLI, 64 hex seuls)',
    r.status === 0 && r.stdout === `${attendu}\n`,
    r.stdout,
  );
  const a = lancer(PIPE, ['--empreinte-globale', R, 'captures']);
  ok(
    'empreinte globale : sous-dossier absent = aveugle',
    a.status === 2 && /^FAIL-AVEUGLE /.test(a.stderr),
  );
}

// ------------------------------------------------------------ 3. empreintes
{
  const D = tmp('5bis');
  ecrire(join(D, 'a.txt'), 'sain\n');
  ecrire(join(D, 'CORPUS.md'), `| a.txt | ${sha('sain\n')} |\n`);
  ok(
    'empreintes saines : 0 ECART',
    lignes(lancer(PIPE, ['--empreintes', D]).stdout, /^ECART /).length === 0,
  );
  ecrire(join(D, 'a.txt'), 'sain\naltere\n');
  const r = lancer(PIPE, ['--empreintes', D]);
  ok(
    'empreintes : forme du critere 5 bis, 1 ECART',
    r.status === 0 && /^FICHIERS 1$/m.test(r.stdout) && lignes(r.stdout, /^ECART /).length === 1,
    r.stdout,
  );
  const R = tmp('empreintes');
  ecrire(join(R, 'corpus', 'x.json'), '{}');
  ecrire(
    join(R, 'CORPUS.md'),
    `# CORPUS\n\n| chemin relatif | sha256 |\n|---|---|\n| corpus/x.json | ${sha('{}')} |\n| corpus/parti.md | ${sha('x')} |\n| ../dehors.txt | ${sha('x')} |\n`,
  );
  ecrire(join(R, 'claims', 'neuf.json'), '{}');
  const e = ecartsEmpreintes(R).ecarts.sort();
  ok(
    'empreintes : absent, hors racine et non inscrit vus',
    JSON.stringify(e) === JSON.stringify(['../dehors.txt', 'claims/neuf.json', 'corpus/parti.md']),
    JSON.stringify(e),
  );
}

// ------------------------------------------------------------ 4. corpus-md
{
  const R = tmp('corpusmd');
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), CUES);
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP);
  mkdirSync(join(R, 'captures'));
  const t = texteCorpusMd(R, 'NOTIONS 0\nBIAIS 0');
  ecrire(join(R, 'CORPUS.md'), t);
  ok(
    'corpus-md : relu sans ECART',
    ecartsEmpreintes(R).ecarts.length === 0 && ecartsEmpreintes(R).fichiers === 2,
  );
  ok(
    'corpus-md : sections et empreintes globales',
    /^## Part du cadre$/m.test(t) &&
      /^## Empreintes globales$/m.test(t) &&
      t.includes(`corpus@ = ${empreinteGlobale(R, 'corpus')}`) &&
      t.includes(`captures@ = ${sha('')}`),
  );
  const O = copieOutil();
  ecrire(join(O, 'fiches.mjs'), "process.stdout.write('NOTIONS 3\\nBIAIS 2\\n');\n");
  const r = lancer(join(O, 'pipeline.mjs'), ['--corpus-md', R]);
  const ecrit = readFileSync(join(R, 'CORPUS.md'), 'utf8');
  ok(
    'corpus-md (CLI) : part du cadre relayee',
    r.status === 0 && /^NOTIONS 3$/m.test(ecrit),
    r.stderr,
  );
}

// ------------------------------------------------------------ 5. non-vacuite
{
  const T = tmp('nv');
  const cib = join(T, 'cibles.json');
  ecrire(cib, {
    videos: [
      { id: '1000000001', servi: true },
      { id: '1000000002', servi: false },
    ],
  });
  const D = tmp('nv-vide');
  const r = lancer(PIPE, ['--non-vacuite', D, cib]);
  ok(
    'non-vacuite : critere 20 bis, une seule ligne MANQUE pour l id',
    r.status === 0 &&
      /^IDS 1$/m.test(r.stdout) &&
      lignes(r.stdout, /^MANQUE 1000000001 /).length === 1 &&
      /^MANQUE 1000000001 norm,minutes,cues,chapitres,claims,verdicts$/m.test(r.stdout),
    r.stdout,
  );
  const R = tmp('nv-plein');
  ecrire(join(R, 'corpus', 'norm', '1000000001.norm.md'), 'on regarde le biais\n');
  ecrire(join(R, 'corpus', 'norm', '1000000001.minutes.md'), '[00:00] on regarde le biais\n');
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), CUES);
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP);
  ecrire(join(R, 'claims', '1000000001.json'), CLAIMS);
  ecrire(join(R, 'verdicts', '1000000001.json'), {
    videoId: '1000000001',
    verdicts: [{ claimId: '1000000001-c001', final: 'SOUTENU' }],
  });
  ecrire(
    join(R, 'corpus', 'MANIFESTE.json'),
    manifesteFictif({
      produitPar: 'fixture',
      ids: { 1000000001: { role: 'principale', module: 'prop-firms', servi: true } },
    }),
  );
  let s = lancer(PIPE, ['--non-vacuite', R, cib]).stdout;
  ok(
    'non-vacuite : derives complets, seul le module sans notion manque',
    lignes(s, /^MANQUE /).join('|') === 'MANQUE prop-firms notions',
    s,
  );
  ecrire(join(R, 'notions', '1000000001.json'), {
    videoId: '1000000001',
    module: 'prop-firms',
    notions: [{ notionId: 'prop-firms.x', statut: 'active' }],
  });
  s = lancer(PIPE, ['--non-vacuite', R, cib]).stdout;
  ok('non-vacuite : tout present = 0 MANQUE', lignes(s, /^MANQUE /).length === 0, s);
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), { cues: [] });
  s = lancer(PIPE, ['--non-vacuite', R, cib]).stdout;
  ok('non-vacuite : cues vides vus', /^MANQUE 1000000001 cues$/m.test(s), s);
  rmSync(join(R, 'corpus', 'norm', '1000000001.cues.json'));
  mkdirSync(join(R, 'corpus', 'norm', '1000000001.cues.json'));
  s = lancer(PIPE, ['--non-vacuite', R, cib]).stdout;
  ok(
    'non-vacuite : un dossier a la place du fichier compte comme vide',
    /^MANQUE 1000000001 cues$/m.test(s),
    s,
  );
}

// ------------------------------------------------------------ 6. schemas (schema fictif)
{
  const O = copieOutil();
  ecrire(join(O, 'schemas', 'chapitres.schema.json'), {
    type: 'object',
    required: ['videoId', 'chapitres'],
    properties: { videoId: { type: 'string' }, chapitres: { type: 'array' } },
  });
  const R = tmp('schemas');
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP);
  ecrire(join(R, 'chapitres', '1000000002.json'), { videoId: 1 });
  ecrire(join(R, 'chapitres', '1000000001.run.json'), { horodatage: 'x' });
  const r = lancer(join(O, 'pipeline.mjs'), ['--schemas', R]);
  ok(
    'schemas : FICHIERS 2 et une seule ligne INVALIDE',
    r.status === 0 &&
      /^FICHIERS 2$/m.test(r.stdout) &&
      lignes(r.stdout, /^INVALIDE /).length === 1 &&
      /^INVALIDE chapitres\/1000000002\.json /m.test(r.stdout),
    r.stdout + r.stderr,
  );
  ecrire(join(R, 'claims', '1000000001.json'), CLAIMS);
  const a = lancer(join(O, 'pipeline.mjs'), ['--schemas', R]);
  ok(
    'schemas : famille sans schema = aveugle',
    a.status === 2 && /FAIL-AVEUGLE schema absent/.test(a.stderr),
  );
}

// ------------------------------------------------------------ 7. registre (copie fictive a huit colonnes)
{
  const R = tmp('registre');
  const cues = {
    ...CUES,
    cues: [
      ...CUES.cues,
      { i: 3, debutMs: 3725000, finMs: 3730000, texte: 'on sort de la position au niveau prevu' },
    ],
  };
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), cues);
  ecrire(join(R, 'claims', '1000000001.json'), {
    ...CLAIMS,
    claims: [
      ...CLAIMS.claims,
      { ...CLAIMS.claims[2], id: '1000000001-c004', cueIndex: 3, cueFin: 3 },
    ],
  });
  ecrire(join(R, 'verdicts', '1000000001.json'), {
    videoId: '1000000001',
    verdicts: [
      { claimId: '1000000001-c001', final: 'SOUTENU' },
      { claimId: '1000000001-c002', final: 'DIVERGENT' },
      { claimId: '1000000001-c004', final: 'DIVERGENT' },
    ],
  });
  const av = join(R, 'a-verifier.md');
  ecrire(
    av,
    '# Registre\n\n| id | question | origine | etiquette | defaut | statut | date | levee |\n|---|---|---|---|---|---|---|---|\n' +
      '| AV-056 | Question fictive a vimeo:1000000002 0:10 ? | fixture | x | Un defaut reversible fictif assez long pour la borne. | OUVERT | 2026-01-01 | aucune |\n' +
      '| AV-057 | Question fictive sans localisateur ? | fixture | x | Un defaut reversible fictif assez long pour la borne. | OUVERT | 2026-01-01 | aucune |\n\nFin du registre.\n',
  );
  const r = lancer(PIPE, ['--registre', R, av]);
  const t = readFileSync(av, 'utf8');
  const neuves = lignes(t, /^\| AV-05[89] \|/);
  const cellules = (l) =>
    l
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split(/(?<!\\)\|/)
      .map((c) => c.trim());
  ok(
    'registre : AJOUTS 2, numerotes apres AV-057',
    r.status === 0 && /^AJOUTS 2$/m.test(r.stdout) && neuves.length === 2,
    r.stdout + r.stderr,
  );
  ok(
    'registre : huit colonnes, bornes et valeurs fixes',
    neuves.every((l) => {
      const c = cellules(l);
      return (
        c.length === 8 &&
        c.every((x) => x.length <= 220) &&
        c[4].length >= 40 &&
        c[5] === 'OUVERT' &&
        /^\d{4}-\d{2}-\d{2}$/.test(c[6]) &&
        c[7] === 'aucune'
      );
    }),
    neuves.join('\n'),
  );
  ok(
    'registre : localisateurs m:ss et h:mm:ss',
    t.includes('vimeo:1000000001 1:00') && t.includes('vimeo:1000000001 1:02:05'),
  );
  ok(
    'registre : aucun verbatim de corpus, lignes inserees avant la fin',
    !t.includes('zone de demande du matin') && t.trimEnd().endsWith('Fin du registre.'),
  );
  const r2 = lancer(PIPE, ['--registre', R, av]);
  ok(
    'registre : rejeu sans doublon',
    /^AJOUTS 0$/m.test(r2.stdout) && readFileSync(av, 'utf8') === t,
  );
  // M4-09 : deux claims DIVERGENTS dans la meme seconde = deux entrees, chacune nommant son claim
  ecrire(join(R, 'claims', '1000000001.json'), {
    ...CLAIMS,
    claims: [
      ...CLAIMS.claims,
      { ...CLAIMS.claims[2], id: '1000000001-c004', cueIndex: 3, cueFin: 3 },
      { ...CLAIMS.claims[2], id: '1000000001-c005', cueIndex: 3, cueFin: 3 },
    ],
  });
  ecrire(join(R, 'verdicts', '1000000001.json'), {
    videoId: '1000000001',
    verdicts: [
      { claimId: '1000000001-c002', final: 'DIVERGENT' },
      { claimId: '1000000001-c004', final: 'DIVERGENT' },
      { claimId: '1000000001-c005', final: 'DIVERGENT' },
    ],
  });
  const r3 = lancer(PIPE, ['--registre', R, av]);
  ok(
    'registre M4-09 : un second claim de la meme seconde fait sa propre entree',
    /^AJOUTS 1$/m.test(r3.stdout) && readFileSync(av, 'utf8').includes('Claim 1000000001-c005'),
    r3.stdout + r3.stderr,
  );
}

// ------------------------------------------------------------ 7 bis. compteur des appels (M4-10)
{
  const R = tmp('appels');
  ecrire(
    join(R, 'preuves', '02', 'appels.tsv'),
    'horodatage\tetape\tid\tmodele\tsha256Entree\tissue\n' +
      't\tchapitres\t1\tm\ts\tTENTE\nt\tchapitres\t1\tm\ts\tOK\nt\tclaims\t1\tm\ts\tTENTE\nt\tclaims\t1\tm\ts\tCOUPURE\n',
  );
  const a = lancer(PIPE, ['--appels', R]);
  ok(
    'appels : tentes, reussis, echecs lus dans le journal',
    // La regle ajoute APPELS-ATTENDUS (0 ici : aucun fichier produit sous la racine)
    a.status === 0 &&
      a.stdout === 'APPELS-TENTES 2\nAPPELS-OK 1\nAPPELS-ECHEC 1\nAPPELS-ATTENDUS 0\n',
    a.stdout + a.stderr,
  );
  ok('appels : journal absent = code 2', lancer(PIPE, ['--appels', tmp('vide')]).status === 2);
}

// ------------------------------------------------------------ 8. etapes : SAUTE sur un run.json a jour, sans modele
{
  const O = copieOutil();
  for (const p of ['chapitreur.md', 'redacteur-claims.md', 'verificateur-claims.md'])
    ecrire(join(O, 'patrons', p), `# patron fictif ${p}\n`);
  const R = tmp('saute');
  const modeles = join(R, 'modeles.json');
  ecrire(modeles, { opus: 'claude-opus-5-5' });
  ecrire(
    join(R, 'corpus', 'MANIFESTE.json'),
    manifesteFictif({
      produitPar: 'fixture',
      ids: { 1000000001: { role: 'principale', module: 'prop-firms', servi: true } },
    }),
  );
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), CUES);
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP);
  const pCues = readFileSync(join(R, 'corpus', 'norm', '1000000001.cues.json'));
  const run = {
    etape: 'chapitres',
    sha256Patron: sha(readFileSync(join(O, 'patrons', 'chapitreur.md'))),
    sha256Code: shaCode('chapitres', O),
    sha256Entree: sha(pCues),
    modele: 'claude-opus-5-5',
  };
  ecrire(join(R, 'chapitres', '1000000001.run.json'), run);
  const ctx = { racine: R, outils: O, modele: 'claude-opus-5-5' };
  // Depuis M4-03, --etape chapitres enchaine les etapes suivantes qui ne sont pas a jour : le plan se lit par
  // planifier, jamais par la ligne de commande, qui appellerait le modele pour les claims absents.
  const p0 = planifier(
    'chapitres',
    ['1000000001'],
    JSON.parse(readFileSync(join(R, 'corpus', 'MANIFESTE.json'), 'utf8')),
    ctx,
  );
  ok(
    'etape : chapitres a jour SAUTE, les suites absentes restent au plan',
    p0.sautes.join('|') === 'chapitres 1000000001' &&
      p0.plan[0]?.chaine.join(',') === 'claims,verdicts,notions' &&
      !existsSync(join(R, 'preuves', '02', 'appels.tsv')),
    JSON.stringify(p0),
  );
  ok('etape : a jour', aJour('chapitres', '1000000001', ctx));
  ok(
    'etape : autre modele = a rejouer',
    !aJour('chapitres', '1000000001', { ...ctx, modele: 'claude-sonnet-x' }),
  );
  ecrire(join(R, 'chapitres', '1000000001.run.json'), { ...run, sha256Code: 'code-ancien' });
  ok('etape M4-05 : code modifie = a rejouer', !aJour('chapitres', '1000000001', ctx));
  ecrire(join(R, 'chapitres', '1000000001.run.json'), run);
  ecrire(join(O, 'patrons', 'chapitreur.md'), '# patron fictif modifie\n');
  ok('etape : patron modifie = a rejouer', !aJour('chapitres', '1000000001', ctx));
  ecrire(join(R, 'chapitres', '1000000001.run.json'), {
    ...run,
    sha256Patron: sha(readFileSync(join(O, 'patrons', 'chapitreur.md'))),
  });
  ecrire(join(R, 'claims', '1000000001.json'), CLAIMS);
  const pl = planifier(
    'tout',
    ['1000000001'],
    JSON.parse(readFileSync(join(R, 'corpus', 'MANIFESTE.json'), 'utf8')),
    ctx,
  );
  ok(
    'etape : tout = chapitres saute, claims et suites rejouees, pas de satellites pour une principale',
    pl.sautes.join('|') === 'chapitres 1000000001' &&
      pl.plan[0].chaine.join(',') === 'claims,verdicts,notions',
    JSON.stringify(pl),
  );
  ecrire(join(R, 'verdicts', '1000000001.json'), { videoId: '1000000001', verdicts: [] });
  const graine = sha(
    readFileSync(join(R, 'claims', '1000000001.json'), 'utf8') +
      readFileSync(join(R, 'corpus', 'norm', '1000000001.cues.json'), 'utf8'),
  );
  const runV = {
    bSource: 'modele',
    sha256Patron: sha(readFileSync(join(O, 'patrons', 'verificateur-claims.md'))),
    sha256Code: shaCode('verdicts', O),
    sha256Entree: graine,
    contreEpreuvePleine: true,
    modeleServi: 'claude-opus-5-5',
  };
  ecrire(join(R, 'verdicts', '1000000001.run.json'), { ...runV, contreEpreuvePleine: false });
  ok(
    'etape M4-07 : contre-epreuve incomplete = verdicts a rejouer',
    !aJour('verdicts', '1000000001', ctx),
  );
  ecrire(join(R, 'verdicts', '1000000001.run.json'), runV);
  ok(
    'etape : verdicts a jour par la graine de verifier-claims',
    aJour('verdicts', '1000000001', ctx),
  );
  const pl1 = planifier(
    'claims',
    ['1000000001'],
    JSON.parse(readFileSync(join(R, 'corpus', 'MANIFESTE.json'), 'utf8')),
    ctx,
  );
  ok(
    'etape M4-03 : claims demande seul = claims, verdicts, notions rejoues',
    pl1.plan[0]?.chaine.join(',') === 'claims,verdicts,notions',
    JSON.stringify(pl1),
  );
  const pl2 = planifier(
    'tout',
    ['1000000001'],
    JSON.parse(readFileSync(join(R, 'corpus', 'MANIFESTE.json'), 'utf8')),
    ctx,
  );
  ok(
    'etape : claims rejoues = verdicts rejoues meme a jour',
    pl2.sautes.join('|') === 'chapitres 1000000001' &&
      pl2.plan[0].chaine.join(',') === 'claims,verdicts,notions',
    JSON.stringify(pl2),
  );
  ecrire(join(R, 'claims', '1000000001.json'), { ...CLAIMS, claims: CLAIMS.claims.slice(1) });
  ok('etape : claims modifies = verdicts a rejouer', !aJour('verdicts', '1000000001', ctx));
  const v = lancer(join(O, 'pipeline.mjs'), [
    '--etape',
    'chapitres',
    '--id',
    'tous',
    '--racine',
    R,
    '--modeles',
    modeles,
    '--vols',
    '5',
  ]);
  ok('etape : --vols au-dela de 4 refuse', v.status === 2);
  // satellites : projection pure (aucun modele), jouee par un processus fils, puis sautee au rejeu
  ecrire(
    join(R, 'corpus', 'MANIFESTE.json'),
    manifesteFictif({
      produitPar: 'fixture',
      ids: {
        1000000001: { role: 'principale', module: 'prop-firms', servi: true },
        1000000002: { role: 'satellite', module: 'prop-firms', servi: true },
        1000000003: { role: 'principale', module: 'prop-firms', servi: true },
      },
    }),
  );
  ecrire(join(R, 'chapitres', '1000000002.json'), { ...CHAP, videoId: '1000000002' });
  let s = lancer(join(O, 'pipeline.mjs'), [
    '--etape',
    'satellites',
    '--id',
    '1000000002',
    '--racine',
    R,
    '--modeles',
    modeles,
  ]);
  const sat = existsSync(join(R, 'satellites', '1000000002.json'))
    ? JSON.parse(readFileSync(join(R, 'satellites', '1000000002.json'), 'utf8'))
    : {};
  ok(
    'etape satellites : FAIT par processus fils, couches projetees',
    s.status === 0 &&
      /^FAIT satellites 1000000002$/m.test(s.stdout) &&
      JSON.stringify(sat.couches?.enseignable) === '[1]' &&
      JSON.stringify(sat.couches?.['contextuel-jete']) === '[2]' &&
      sat.gestes?.length === 1,
    s.stdout + s.stderr,
  );
  s = lancer(join(O, 'pipeline.mjs'), [
    '--etape',
    'satellites',
    '--id',
    '1000000002',
    '--racine',
    R,
    '--modeles',
    modeles,
  ]);
  ok(
    'etape satellites : rejeu SAUTE 1',
    s.status === 0 &&
      /^SAUTE 1$/m.test(s.stdout) &&
      /^ETAPES faites=0 echecs=0 sautees=1$/m.test(s.stdout),
    s.stdout,
  );
  s = lancer(join(O, 'pipeline.mjs'), [
    '--etape',
    'chapitres',
    '--id',
    '1000000003',
    '--racine',
    R,
    '--modeles',
    modeles,
  ]);
  const ff = join(R, 'preuves', '02', 'failli-faux.tsv');
  ok(
    'etape : entree absente = ECHEC, code 2, trace failli-faux, aucun appel modele',
    s.status === 2 &&
      /^ECHEC chapitres 1000000003 /m.test(s.stdout) &&
      existsSync(ff) &&
      readFileSync(ff, 'utf8').includes('cues absents') &&
      !existsSync(join(R, 'preuves', '02', 'appels.tsv')),
    s.stdout + s.stderr,
  );
}

// ------------------------------------------------------------ 9. controles purs des etapes
{
  const cues = CUES.cues;
  ok(
    'chapitres : sortie saine acceptee',
    controlerChapitres(
      [
        { cueDebut: 0, cueFin: 1, titre: 'le biais', couche: 'enseignable' },
        { cueDebut: 2, cueFin: 2, titre: 'la cassure', couche: 'contextuel-jete' },
      ],
      cues,
    ).length === 0,
  );
  ok(
    'chapitres : trou entre chapitres vu',
    controlerChapitres(
      [
        { cueDebut: 0, cueFin: 0, titre: 'a', couche: 'enseignable' },
        { cueDebut: 2, cueFin: 2, titre: 'b', couche: 'enseignable' },
      ],
      cues,
    ).some((e) => /non contigu/.test(e)),
  );
  // Decision D27 : le juge des titres de verifier-citations tourne des la generation (un seul juge).
  const erreursTitre = (t0, t1) =>
    controlerChapitres(
      [
        { cueDebut: 0, cueFin: 1, titre: t0, couche: 'enseignable' },
        { cueDebut: 2, cueFin: 2, titre: t1, couche: 'contextuel-jete' },
      ],
      cues,
    );
  ok(
    'chapitres : titre reecrit dans ses mots accepte, mot invente refuse, tic refuse',
    erreursTitre('le biais directeur regarde', 'la cassure').length === 0 &&
      erreursTitre('le biais', 'la cassure boursiere').some((e) =>
        /chapitre 2 titre hors de ses mots/.test(e),
      ) &&
      erreursTitre('en fait le biais', 'la cassure').some((e) =>
        /chapitre 1 titre avec un tic/.test(e),
      ),
    JSON.stringify([
      erreursTitre('le biais directeur regarde', 'la cassure'),
      erreursTitre('le biais', 'la cassure boursiere'),
    ]),
  );
  // Decision F1 : un seul juge des titres, longueur comprise ; 8 mots aux espaces dont une elision en font 9 au juge.
  const t8 = "prendre la position d'achat sur le petit sommet";
  ok(
    'chapitres : titre de 8 mots aux espaces dont une elision refuse (compte du juge)',
    t8.split(' ').length === 8 &&
      erreursTitre(t8, 'la cassure').some((e) =>
        /chapitre 1 titre vide ou de plus de 8 mots/.test(e),
      ),
    JSON.stringify(erreursTitre(t8, 'la cassure')),
  );
  const ch = remplirChapitres(JSON.parse(JSON.stringify(CHAP)), CLAIMS, 'prop-firms');
  ok(
    'chapitres : claimIds et notions remplis par le code, notionId complet',
    ch.chapitres[0].claimIds.join(',') === '1000000001-c001,1000000001-c002' &&
      ch.chapitres[1].notions.join(',') === 'prop-firms.cassure',
  );
  let sansModule = false;
  try {
    remplirChapitres(JSON.parse(JSON.stringify(CHAP)), CLAIMS, null);
  } catch {
    sansModule = true;
  }
  ok('chapitres : module absent du manifeste = refus', sansModule);
}

// ------------------------------------------------------------ 10. temoin, contrat, verifier
{
  const t = lancer(PIPE, ['--temoin']);
  ok(
    'temoin : ROUGE pipeline, code 1',
    t.status === 1 && /^ROUGE pipeline /.test(t.stdout),
    t.stdout,
  );
  const c = lancer(PIPE, ['--contrat']);
  ok(
    'contrat : code 0 et commande --verifier decrite',
    c.status === 0 && c.stdout.includes('--verifier'),
  );
  ok(
    'contrat WP1b : claims par chapitre, --densite et ses lignes decrites',
    c.stdout.includes('--densite') &&
      c.stdout.includes('DENSITE-BASSE') &&
      c.stdout.includes('CHAPITRES') &&
      c.stdout.includes('<id>:<chapitre>') &&
      c.stdout.includes('libelleNotion'),
    c.stdout,
  );
  const O = copieOutil();
  let r = lancer(join(O, 'pipeline.mjs'), ['--verifier']);
  ok(
    'verifier : seul, TEMOINS 1/1 code 0',
    r.status === 0 && /^TEMOIN pipeline ROUGE$/m.test(r.stdout) && /^TEMOINS 1\/1$/m.test(r.stdout),
    r.stdout,
  );
  ecrire(
    join(O, 'faux.mjs'),
    "if (process.argv.includes('--contrat')) { console.log('faux'); process.exit(0); }\nconsole.log('VERT-ANORMAL faux');\n",
  );
  ecrire(
    join(O, 'menteur.mjs'),
    "if (process.argv.includes('--contrat')) { console.log('menteur'); process.exit(0); }\nconsole.log('ROUGE menteur imprime sans code 1');\n",
  );
  r = lancer(join(O, 'pipeline.mjs'), ['--verifier']);
  ok(
    'verifier : temoin vert et ROUGE sans code 1 = TEMOINS 1/3, code 1, aucune ligne TEMOIN pour eux',
    r.status === 1 &&
      /^TEMOINS 1\/3$/m.test(r.stdout) &&
      lignes(r.stdout, /^TEMOIN (faux|menteur) /).length === 0 &&
      /^TEMOIN-ECHEC faux /m.test(r.stdout) &&
      /^TEMOIN-ECHEC menteur /m.test(r.stdout),
    r.stdout,
  );
}

// ---------------------------------------------------------------- claims : le modele propose la notion, le code ecrit
{
  // Defaut mesure : le redacteur a propose une notion accentuee,
  // ecrite telle quelle dans claims/<id>.json puis recopiee dans chapitres/<id>.json, refusee par les deux schemas.
  const base = {
    cueIndex: 0,
    cueFin: 1,
    verbatim: 'les acheteurs dominent',
    texte: 'Les acheteurs dominent le marche fictif.',
    type: 'FAIT',
    cadre: 'technique',
    confiance: 'SUR',
  };
  const r = construireClaims(
    {
      claims: [
        { ...base, notion: 'Supériorité acheteuse !' },
        { ...base, cueIndex: 2, cueFin: 2, notion: '?!' },
      ],
    },
    3,
    '1000000001',
    null,
    new Set(),
  );
  ok(
    'construireClaims : notion accentuee ecrite en slug ASCII',
    r.claims.length === 1 && r.claims[0].notion === 'superiorite-acheteuse',
    JSON.stringify(r.claims),
  );
  ok(
    'construireClaims : notion sans lettre ni chiffre refusee, index rendu',
    r.refuses.length === 1 && r.refuses[0] === 1,
    JSON.stringify(r.refuses),
  );
  const schema = JSON.parse(readFileSync(join(OUTILS, 'schemas', 'claims.schema.json'), 'utf8'));
  const doc = {
    videoId: '1000000001',
    patron: 'redacteur-claims',
    produitPar: 'x',
    claims: r.claims,
  };
  const err = validerDocument(schema, doc);
  ok(
    'construireClaims : le document produit passe le schema des claims',
    err.length === 0,
    err.join(' ; '),
  );
}

// ---------------------------------------------------------------- claims chapitre par chapitre
// Une repetition : UN appel pour 67 minutes, 117 claims, densite effondree au milieu et aux deux premiers
// chapitres ; 35 notions dont des quasi-doublons, le redacteur ne voyait aucune notion existante.
const CUES10 = {
  videoId: '1000000001',
  produitPar: 'fixture',
  origine: 'asr-local',
  cues: [
    'on ouvre la seance du jour fictif',
    'on lit le biais directeur sur le graphique',
    'la zone de demande tient depuis ce matin',
    'la supériorité acheteuse se voit ici',
    'on attend la cassure de la zone',
    'puis on gere la position calmement',
    'le biais directeur reste haussier',
    'la lecture du prix confirme la tendance',
    'on sort au niveau prevu comme prevu dans le plan du jour',
    'fin de la séance fictive',
  ].map((texte, i) => ({ i, debutMs: i * 30000, finMs: (i + 1) * 30000, texte })),
};
/** norm.md fictif aligne sur CUES10 (ligne k = cue k) ; marquer(k) y pose la marque de l'ancien cadre a la ligne k. */
const normDe = (...marquees) =>
  CUES10.cues
    .map((c) => (marquees.includes(c.i) ? `${c.texte} [${MARQUE_ABANDON}]` : c.texte))
    .join('\n') + '\n';
const chapitreFictif = (index, cueDebut, cueFin, titre) => ({
  index,
  cueDebut,
  cueFin,
  debutMs: cueDebut * 30000,
  finMs: (cueFin + 1) * 30000,
  titre,
  gestes: [],
  couche: 'enseignable',
  notions: [],
  claimIds: [],
});
const CHAP10 = {
  videoId: '1000000001',
  patron: 'chapitreur',
  produitPar: 'fixture',
  chapitres: [
    chapitreFictif(1, 0, 4, 'le biais du jour'),
    chapitreFictif(2, 5, 9, 'la gestion fictive'),
  ],
};
const blocDonnee = (msg, prov) => {
  const m = new RegExp(`<donnee provenance="${prov}"[^>]*>\\n([\\s\\S]*?)\\n</donnee`).exec(
    String(msg),
  );
  return m ? m[1] : null;
};
const indexDe = (b) =>
  String(b || '')
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t')[0])
    .join(',');
const essai = (nom, fn) => {
  try {
    fn();
  } catch (e) {
    ok(nom, false, `exception : ${e.message}`);
  }
};
const claimFictif = (cueIndex, cueFin, verbatim, notion, extra = {}) => ({
  cueIndex,
  cueFin,
  verbatim,
  texte: 'Enonce fictif du claim.',
  type: 'FAIT',
  notion,
  cadre: 'technique',
  confiance: 'SUR',
  abandonne: false,
  ...extra,
});

essai('messageChapitre', () => {
  const m = P.messageChapitre({
    id: '1000000001',
    chapitre: CHAP10.chapitres[1],
    cues: CUES10.cues,
    connues: ['zone-de-demande', 'lecture-du-prix'],
    produites: ['biais-directeur'],
    module: 'lecture-du-prix',
  });
  ok(
    'messageChapitre : videoId, index et titre du chapitre',
    /^videoId: 1000000001$/m.test(m) &&
      /^chapitre: 2$/m.test(m) &&
      String(blocDonnee(m, 'chapitre')).includes('la gestion fictive'),
    m,
  );
  ok(
    'messageChapitre : cues anchorables = cueDebut..cueFin seuls',
    indexDe(blocDonnee(m, 'cues')) === '5,6,7,8,9',
    String(blocDonnee(m, 'cues')),
  );
  ok(
    'messageChapitre : trois cues de contexte avant, marques NON anchorables',
    indexDe(blocDonnee(m, 'contexte-avant')) === '2,3,4' && /NON anchorable/.test(m),
    m,
  );
  ok(
    'messageChapitre : dernier chapitre sans contexte apres',
    indexDe(blocDonnee(m, 'contexte-apres')) === '',
  );
  const nt = String(blocDonnee(m, 'notions')).split('\n');
  ok(
    'messageChapitre : notions du module et des chapitres precedents, jamais le slug du module',
    nt.includes('zone-de-demande') &&
      nt.includes('biais-directeur') &&
      !nt.includes('lecture-du-prix'),
    nt.join(','),
  );
  const m1 = P.messageChapitre({
    id: '1000000001',
    chapitre: CHAP10.chapitres[0],
    cues: CUES10.cues,
    connues: [],
    produites: [],
    module: 'lecture-du-prix',
  });
  ok(
    'messageChapitre : premier chapitre, trois cues de contexte apres, aucun avant, notions vides dites',
    indexDe(blocDonnee(m1, 'contexte-apres')) === '5,6,7' &&
      indexDe(blocDonnee(m1, 'contexte-avant')) === '' &&
      blocDonnee(m1, 'notions') === '(aucune)',
    m1,
  );
});

essai('fusionnerChapitres', () => {
  const sorties = [
    {
      claims: [
        claimFictif(3, 3, 'la supériorité acheteuse se voit', 'Supériorité acheteuse', {
          libelleNotion: 'Supériorité acheteuse',
        }),
        claimFictif(1, 1, 'on lit le biais directeur', 'biais directeur', {
          libelleNotion: 'biais directeur',
        }),
        claimFictif(4, 5, 'on attend la cassure de la zone puis', 'cassure'),
        claimFictif(2, 2, 'la zone de demande tient', 'zone de demande', {
          libelleNotion: 'zone de demande fictive',
        }),
      ],
    },
    {
      claims: [
        claimFictif(6, 6, 'le biais directeur reste haussier', 'biais-directeur', {
          libelleNotion: 'biais directeur',
        }),
        claimFictif(7, 7, 'la lecture du prix confirme la tendance', 'Lecture du prix'),
        claimFictif(
          8,
          8,
          'on sort au niveau prevu comme prevu dans le plan du jour',
          'sortie prevue',
          {
            libelleNotion: 'on sort au niveau prevu comme prevu dans le',
          },
        ),
        claimFictif(9, 9, 'fin de la séance fictive', 'seance fictive', {
          libelleNotion: 'seance fictive',
        }),
      ],
    },
  ];
  const r = P.fusionnerChapitres(
    sorties,
    CHAP10.chapitres,
    10,
    '1000000001',
    'lecture-du-prix',
    new Set(),
  );
  ok(
    'fusion : claims tries par cue sur toute la video, identifiants <id>-cNNN',
    r.claims.map((c) => `${c.id}@${c.cueIndex}`).join(',') ===
      '1000000001-c001@1,1000000001-c002@2,1000000001-c003@3,1000000001-c004@6,1000000001-c005@8,1000000001-c006@9',
    JSON.stringify(r.claims),
  );
  ok(
    'fusion : claim hors chapitre et notion egale au module refuses, chapitre et motif rendus',
    r.refuses.length === 2 &&
      r.refuses[0].chapitre === 1 &&
      r.refuses[0].k === 2 &&
      /hors chapitre/.test(r.refuses[0].motif) &&
      r.refuses[1].chapitre === 2 &&
      /module/.test(r.refuses[1].motif),
    JSON.stringify(r.refuses),
  );
  ok(
    'fusion : libelleNotion garde a la premiere occurrence, pris dans le verbatim, accents gardes',
    r.claims.map((c) => c.libelleNotion ?? '-').join('|') ===
      'biais directeur|-|Supériorité acheteuse|-|-|-',
    r.claims.map((c) => c.libelleNotion ?? '-').join('|'),
  );
  ok('fusion : un libelle retire laisse la cle absente', !('libelleNotion' in r.claims[1]));
  ok(
    'fusion : quatre retraits traces (hors verbatim, occurrence suivante, plus de 8 mots, accents perdus)',
    r.retraits.length === 4,
    JSON.stringify(r.retraits),
  );
  const schema = JSON.parse(readFileSync(join(OUTILS, 'schemas', 'claims.schema.json'), 'utf8'));
  const e = validerDocument(schema, {
    videoId: '1000000001',
    patron: 'redacteur-claims',
    produitPar: 'x',
    claims: r.claims,
  });
  ok(
    'fusion : claims avec libelleNotion conformes au schema des claims',
    e.length === 0,
    e.join(' ; '),
  );
  const sortie = JSON.parse(
    readFileSync(join(OUTILS, 'schemas', 'redacteur.sortie.schema.json'), 'utf8'),
  );
  // Objets fermes des schemas de sortie (schemas.test.mjs) : libelleNotion y est requis, "" quand il n'y en a pas.
  const complete = {
    claims: sorties[0].claims.map((c) => ({ ...c, libelleNotion: c.libelleNotion ?? '' })),
  };
  const es = validerDocument(sortie, complete);
  ok(
    'fusion : sortie du redacteur avec libelleNotion conforme a son schema',
    es.length === 0,
    es.join(' ; '),
  );
  const { libelleNotion: _sans, ...sansCle } = complete.claims[0];
  ok(
    'fusion : sortie du redacteur sans libelleNotion refusee par son schema (cle requise)',
    validerDocument(sortie, { claims: [sansCle] }).length >= 1,
  );
  const vide = P.fusionnerChapitres(
    [
      {
        claims: [
          claimFictif(0, 0, 'on ouvre la seance', 'ouverture', { libelleNotion: '' }),
          claimFictif(1, 1, 'on lit le biais', 'biais', { libelleNotion: null }),
        ],
      },
    ],
    [CHAP10.chapitres[0]],
    10,
    '1000000001',
    'lecture-du-prix',
    new Set(),
  );
  ok(
    'fusion : libelleNotion vide ou null = aucun libelle, aucun retrait, cle absente',
    vide.claims.length === 2 &&
      vide.retraits.length === 0 &&
      vide.claims.every((c) => !('libelleNotion' in c)),
    JSON.stringify(vide),
  );
  // M8-08 (b) : un slug egal au slug du module est une notion fourre-tout, refusee aussi hors chapitrage
  const m = construireClaims(
    { claims: [claimFictif(0, 0, 'on ouvre la seance', 'Lecture du prix !')] },
    10,
    '1000000001',
    'lecture-du-prix',
    new Set(),
  );
  ok(
    'construireClaims : notion egale au slug du module refusee',
    m.claims.length === 0 && m.refuses[0] === 0,
  );
});

essai('aJour claims et chapitres', () => {
  const O = copieOutil();
  ecrire(join(O, 'patrons', 'redacteur-claims.md'), '# patron fictif du redacteur\n');
  const R = tmp('ajour-claims');
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), CUES10);
  const pNorm = join(R, 'corpus', 'norm', '1000000001.norm.md');
  ecrire(pNorm, normDe());
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP10);
  ecrire(join(R, 'claims', '1000000001.json'), CLAIMS);
  const run = {
    etape: 'claims',
    sha256Patron: sha(readFileSync(join(O, 'patrons', 'redacteur-claims.md'))),
    sha256Code: shaCode('claims', O),
    sha256Entree: sha(readFileSync(join(R, 'corpus', 'norm', '1000000001.cues.json'))),
    modele: 'claude-opus-5-5',
    sha256Chapitres: P.empreinteChapitres(CHAP10),
    sha256Norm: sha(readFileSync(pNorm)),
  };
  const pRun = join(R, 'claims', '1000000001.run.json');
  const pChap = join(R, 'chapitres', '1000000001.json');
  const ctx = { racine: R, outils: O, modele: 'claude-opus-5-5' };
  ecrire(pRun, run);
  ok('aJour claims : chapitres a l empreinte du run = a jour', aJour('claims', '1000000001', ctx));
  const { sha256Chapitres: _retire, ...ancien } = run;
  ecrire(pRun, ancien);
  ok(
    'aJour claims : run sans empreinte des chapitres = a rejouer',
    !aJour('claims', '1000000001', ctx),
  );
  ecrire(pRun, run);
  ecrire(pChap, remplirChapitres(JSON.parse(JSON.stringify(CHAP10)), CLAIMS, 'prop-firms'));
  ok(
    'aJour claims : chapitres remplis par le code (claimIds, notions) = toujours a jour',
    aJour('claims', '1000000001', ctx),
  );
  const bouge = JSON.parse(JSON.stringify(CHAP10));
  bouge.chapitres[0].cueFin = 3;
  bouge.chapitres[1].cueDebut = 4;
  ecrire(pChap, bouge);
  ok(
    'aJour claims : bornes de chapitre modifiees = a rejouer',
    !aJour('claims', '1000000001', ctx),
  );
  const titre = JSON.parse(JSON.stringify(CHAP10));
  titre.chapitres[1].titre = 'un autre titre';
  ecrire(pChap, titre);
  ok('aJour claims : titre de chapitre modifie = a rejouer', !aJour('claims', '1000000001', ctx));
  ecrire(pChap, CHAP10);
  ok('aJour claims : retour aux chapitres d origine = a jour', aJour('claims', '1000000001', ctx));
  ecrire(pNorm, normDe(4));
  ok(
    'aJour claims : une marque d ancien cadre changee dans norm.md = a rejouer',
    !aJour('claims', '1000000001', ctx),
  );
  ecrire(pNorm, normDe());
  rmSync(pChap);
  ok('aJour claims : chapitres absents = a rejouer', !aJour('claims', '1000000001', ctx));
});

essai('densite par chapitre', () => {
  const rows = P.densiteChapitres(CHAP, CLAIMS);
  ok(
    'densite : claims et claims par minute par chapitre',
    rows.map((x) => `${x.chapitre}:${x.claims}:${x.claimsParMinute}`).join(',') ===
      '1:2:0.96,2:1:0.48',
    JSON.stringify(rows),
  );
  const t = P.texteDensite(rows);
  ok(
    'densite : en-tete et lignes exacts',
    t ===
      'chapitre\tdebutMs\tfinMs\tclaims\tclaims_par_minute\n1\t0\t125000\t2\t0.96\n2\t125000\t250000\t1\t0.48\n',
    t,
  );
  const R = tmp('densite');
  ecrire(join(R, 'preuves', '02', 'densite', '1000000001.tsv'), t);
  ecrire(
    join(R, 'preuves', '02', 'densite', '1000000002.tsv'),
    'chapitre\tdebutMs\tfinMs\tclaims\tclaims_par_minute\n1\t0\t120000\t1\t0.50\n',
  );
  const r = lancer(PIPE, ['--densite', R]);
  ok(
    'densite (CLI) : CHAPITRES 3 puis une seule ligne DENSITE-BASSE, 0,5 exact non signale',
    r.status === 0 && r.stdout === 'CHAPITRES 3\nDENSITE-BASSE 1000000001 2 0.48\n',
    r.stdout + r.stderr,
  );
  ok(
    'densite (CLI) : dossier absent = code 2',
    lancer(PIPE, ['--densite', tmp('densite-vide')]).status === 2,
  );
  ecrire(join(R, 'preuves', '02', 'densite', '1000000003.tsv'), 'chapitre\tdebutMs\n1\tx\n');
  ok('densite (CLI) : ligne mal formee = code 2', lancer(PIPE, ['--densite', R]).status === 2);
});

// Etape claims jouee de bout en bout par le processus fils, contre un FAUX claude en tete du PATH ; le banc verifie
// d'abord que c'est lui qui repond et s'arrete sinon (aucun appel au vrai modele).
essai('etape claims chapitre par chapitre (faux claude)', () => {
  const O = copieOutil();
  ecrire(join(O, 'patrons', 'redacteur-claims.md'), '# patron fictif du redacteur\n');
  ecrire(
    join(O, 'schemas', 'redacteur.sortie.schema.json'),
    readFileSync(join(OUTILS, 'schemas', 'redacteur.sortie.schema.json'), 'utf8'),
  );
  const T = tmp('faux-claude');
  const BIN = join(T, 'bin');
  mkdirSync(BIN);
  const LOG = join(T, 'charges.jsonl');
  const REP = join(T, 'reponses.json');
  ecrire(REP, {
    1: {
      claims: [
        claimFictif(1, 1, 'on lit le biais directeur', 'biais directeur', {
          libelleNotion: 'biais directeur',
        }),
        claimFictif(4, 5, 'on attend la cassure de la zone puis', 'cassure'),
      ],
    },
    2: {
      claims: [
        claimFictif(6, 6, 'le biais directeur reste haussier', 'Biais directeur', {
          libelleNotion: 'biais directeur',
        }),
        claimFictif(7, 7, 'la lecture du prix confirme', 'Lecture du prix'),
      ],
    },
  });
  const FAUX = join(T, 'faux.mjs');
  ecrire(
    FAUX,
    `import { appendFileSync, readFileSync } from 'node:fs';\nconst charge = readFileSync(0, 'utf8');\nappendFileSync(${JSON.stringify(LOG)}, JSON.stringify(charge) + '\\n');\nconst k = (/^chapitre: (\\d+)$/m.exec(charge) || [])[1];\nconst rep = JSON.parse(readFileSync(${JSON.stringify(REP)}, 'utf8'))[k];\nprocess.stdout.write(JSON.stringify({ subtype: 'success', is_error: false, structured_output: rep, modelUsage: { 'claude-opus-5-5': {} } }));\n`,
  );
  const posix = (p) => p.split('\\').join('/');
  writeFileSync(
    join(BIN, 'claude'),
    `#!/usr/bin/env bash\nexec "${posix(process.execPath)}" "${posix(FAUX)}"\n`,
    {
      mode: 0o755,
    },
  );
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^path$/i.test(k)));
  env.PATH = `${BIN}${delimiter}${process.env.PATH}`;
  const qui = spawnSync('bash', ['-c', 'command -v claude'], { encoding: 'utf8', env });
  if (!String(qui.stdout).includes('faux-claude')) {
    ok(
      'etape claims : faux claude en tete du PATH (banc arrete, aucun appel lance)',
      false,
      String(qui.stdout),
    );
    return;
  }
  const R = tmp('etape-claims');
  const modeles = join(R, 'modeles.json');
  ecrire(modeles, { opus: 'claude-opus-5-5' });
  ecrire(
    join(R, 'corpus', 'MANIFESTE.json'),
    manifesteFictif({
      produitPar: 'fixture',
      ids: { 1000000001: { role: 'principale', module: 'lecture-du-prix', servi: true } },
    }),
  );
  ecrire(join(R, 'corpus', 'norm', '1000000001.cues.json'), CUES10);
  // cue 9 marquee : aucun claim ne s'y ancre dans les reponses du faux claude, le message doit la dire non anchorable
  ecrire(join(R, 'corpus', 'norm', '1000000001.norm.md'), normDe(9));
  ecrire(join(R, 'notions', '1000000002.json'), {
    videoId: '1000000002',
    module: 'lecture-du-prix',
    notions: [
      { notionId: 'lecture-du-prix.zone-de-demande', statut: 'active' },
      { notionId: 'lecture-du-prix.notion-retiree', statut: 'retiree' },
      { notionId: 'lecture-du-prix.lecture-du-prix', statut: 'active' },
      { notionId: 'lecture-du-prix.aucune-partielle', statut: 'active' },
    ],
  });
  // les notions d'avant de la video produite ne sont jamais reproposees au modele
  ecrire(join(R, 'notions', '1000000001.json'), {
    videoId: '1000000001',
    module: 'lecture-du-prix',
    notions: [{ notionId: 'lecture-du-prix.notion-d-avant', statut: 'active' }],
  });
  ecrire(join(R, 'notions', '1000000003.json'), {
    videoId: '1000000003',
    module: 'autre-module',
    notions: [{ notionId: 'autre-module.cassure', statut: 'active' }],
  });
  ecrire(join(R, 'notions', '1000000004.json'), 'pas du json');
  const appels = join(R, 'preuves', '02', 'appels.tsv');
  const ff = join(R, 'preuves', '02', 'failli-faux.tsv');
  const argv = [
    join(O, 'pipeline.mjs'),
    '--etape',
    'claims',
    '--id',
    '1000000001',
    '--racine',
    R,
    '--modeles',
    modeles,
    '--enfant',
  ];
  const sans = spawnSync(process.execPath, argv, { encoding: 'utf8', env });
  ok(
    'etape claims : chapitres absents = code 2, failli-faux, aucun appel modele',
    sans.status === 2 &&
      existsSync(ff) &&
      readFileSync(ff, 'utf8').includes('chapitres absents') &&
      !existsSync(appels),
    sans.stdout + sans.stderr,
  );
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP10);
  const r = spawnSync(process.execPath, argv, { encoding: 'utf8', env });
  ok('etape claims : code 0', r.status === 0, r.stdout + r.stderr);
  const charges = existsSync(LOG)
    ? readFileSync(LOG, 'utf8')
        .trim()
        .split('\n')
        .map((l) => JSON.parse(l))
    : [];
  ok(
    'etape claims : un appel par chapitre, dans l ordre',
    charges.length === 2 && /^chapitre: 1$/m.test(charges[0]) && /^chapitre: 2$/m.test(charges[1]),
    String(charges.length),
  );
  const nl = (i) => String(blocDonnee(charges[i] || '', 'notions')).split('\n');
  ok(
    'etape claims : notions actives du module lues par fichier (retiree, autre module, illisible, slug du module, video produite et trait de l ancien cadre exclus)',
    nl(0).join(',') === 'zone-de-demande',
    nl(0).join(','),
  );
  const cues2 = String(blocDonnee(charges[1] || '', 'cues')).split('\n');
  ok(
    'etape claims : la cue marquee de norm.md est dite non anchorable au modele',
    cues2.some((l) => l.startsWith('9\t') && l.endsWith(P.NON_ANCRABLE_CADRE)) &&
      cues2.filter((l) => l.endsWith(P.NON_ANCRABLE_CADRE)).length === 1,
    cues2.join(' | '),
  );
  ok(
    'etape claims : les notions du chapitre 1 passent au chapitre 2',
    nl(1).includes('biais-directeur') && nl(1).includes('zone-de-demande'),
    nl(1).join(','),
  );
  const tsv = existsSync(appels) ? readFileSync(appels, 'utf8') : '';
  ok(
    'etape claims : identifiant d appel <id>:<chapitre> dans appels.tsv',
    /\tclaims\t1000000001:1\t.*\tTENTE$/m.test(tsv) && /\tclaims\t1000000001:2\t.*\tOK$/m.test(tsv),
    tsv,
  );
  const pc = join(R, 'claims', '1000000001.json');
  const doc = existsSync(pc) ? JSON.parse(readFileSync(pc, 'utf8')) : { claims: [] };
  ok(
    'etape claims : fusion triee, hors chapitre et slug du module refuses',
    doc.claims.map((c) => `${c.id}@${c.cueIndex}`).join(',') ===
      '1000000001-c001@1,1000000001-c002@6',
    JSON.stringify(doc.claims),
  );
  ok(
    'etape claims : libelleNotion garde a la premiere occurrence seulement',
    doc.claims[0]?.libelleNotion === 'biais directeur' &&
      !('libelleNotion' in (doc.claims[1] || {})),
  );
  const f = existsSync(ff) ? readFileSync(ff, 'utf8') : '';
  ok(
    'etape claims : refus et retraits traces dans failli-faux',
    /hors chapitre/.test(f) && /notion egale au module/.test(f) && /libelleNotion/.test(f),
    f,
  );
  const pd = join(R, 'preuves', '02', 'densite', '1000000001.tsv');
  const dens = existsSync(pd) ? readFileSync(pd, 'utf8') : '';
  ok(
    'etape claims : densite ecrite par chapitre',
    dens ===
      'chapitre\tdebutMs\tfinMs\tclaims\tclaims_par_minute\n1\t0\t150000\t1\t0.40\n2\t150000\t300000\t1\t0.40\n',
    dens,
  );
  ok(
    'etape claims : run.json porte l empreinte des chapitres, a jour apres leur remplissage',
    aJour('claims', '1000000001', { racine: R, outils: O, modele: 'claude-opus-5-5' }),
  );
});

// ------------------------------------------------------------ ancien cadre
// Defaut mesure en vrai : norm.md portait la marque, les claims se construisaient depuis les cues non marquees ;
// 20 lignes de derives portaient un trait. Ordre des exemples melange expres : dans l'ordre du motif, la liste partagerait
// des 12-grammes avec la constitution (critere 9).
essai('ancien cadre : motif commun, temoin et marque', () => {
  const pris = [
    'sans partielle',
    'M5',
    'TP fixe RR3',
    'un seul risque/jour',
    'be-au-rr1',
    'coupure à 20h',
    'en M15',
    'BE au R1',
    'un-seul-risque-par-jour',
    '13h-16h',
    'aucune-partielle',
    'TP figé au RR3',
    'coupure-20h',
    'une seule prise par jour',
    'break-even au RR1',
    'un seul risque par jour',
    '13 h a 16 h',
    'tp-fige-a-rr3',
    'BE au RR1',
  ];
  const laisses = [
    'M50',
    'H4',
    'EMA 50',
    'une partielle au premier objectif',
    'M150',
    'RR2',
    'M30',
  ];
  ok(
    'motif : phrases et slugs de l ancien cadre vus',
    pris.every(porteAncienCadre),
    pris.filter((s) => !porteAncienCadre(s)).join('|'),
  );
  ok(
    'motif : unites et mots voisins laisses',
    !laisses.some(porteAncienCadre),
    laisses.filter(porteAncienCadre).join('|'),
  );
  ok('temoin commun : 7 lignes vues sur 8', temoinCadre() === 7, String(temoinCadre()));
  ok('marque : lib/commun.mjs egale au normaliseur', MARQUE_ABANDON === MARQUE_NORMALISEUR);
});

essai('ancien cadre : marques de norm.md et refus', () => {
  const t3 = `a\nb [${MARQUE_ABANDON}]\nc\n`;
  ok(
    'cuesMarquees : la ligne k marquee donne la cue k',
    [...P.cuesMarquees(t3, 3)].join(',') === '1',
  );
  ok(
    'cuesMarquees : BOM et CRLF',
    [...P.cuesMarquees(`﻿a\r\nb [${MARQUE_ABANDON}]\r\nc\r\n`, 3)].join(',') === '1',
  );
  ok(
    'cuesMarquees : nombre de lignes different des cues = null',
    P.cuesMarquees(t3, 4) === null && P.cuesMarquees(t3, 2) === null,
  );
  const M = new Set([4]);
  const c = (d, f, extra = {}) => claimFictif(d, f, 'verbatim fictif sain', 'notion-saine', extra);
  const m = (x) => P.motifAncienCadre(x, M);
  ok('refus : claim sur la cue marquee', /cue 4 marquee/.test(m(c(4, 4))));
  ok(
    'refus : claim qui touche la cue marquee par un bord',
    /cue 4 marquee/.test(m(c(3, 4))) && /cue 4 marquee/.test(m(c(4, 5))),
  );
  ok('garde : claims voisins hors cue marquee', m(c(2, 3)) === null && m(c(5, 6)) === null);
  ok(
    'ancre sans cueFin : la cue de depart est jugee',
    /cue 4 marquee/.test(m({ ...c(4, 4), cueFin: undefined })),
  );
  ok(
    'ancre illisible : refus, jamais un controle saute',
    /ancre illisible/.test(m({ ...c(4, 4), cueIndex: '4' })) && /ancre illisible/.test(m(c(5, 3))),
  );
  ok(
    'refus : trait dans le texte',
    /trait dans texte/.test(m(c(0, 0, { texte: 'On entre en M15.' }))),
  );
  ok(
    'refus : trait dans la notion en slug',
    /trait dans notion/.test(m(c(0, 0, { notion: 'aucune-partielle' }))),
  );
  ok(
    'refus : trait dans le libelle',
    /trait dans libelleNotion/.test(m(c(0, 0, { libelleNotion: 'coupure 20h' }))),
  );
  ok(
    'garde : unite voisine et partielle sans negation',
    m(c(0, 0, { texte: 'M50 et une partielle au premier objectif.' })) === null,
  );
  let leve = false;
  try {
    P.motifAncienCadre(c(0, 0), undefined);
  } catch {
    leve = true;
  }
  ok('sans ensemble de marques : erreur, jamais un refus desarme', leve);
  let leveRefus = false;
  try {
    P.motifRefus(c(0, 0), 10, {});
  } catch {
    leveRefus = true;
  }
  ok('motifRefus sans marques : erreur', leveRefus);
  const k = construireClaims({ claims: [c(0, 0, { abandonne: true })] }, 10, '1000000001', null, M);
  ok(
    'drapeau du modele sans trait : claim garde, abandonne vrai',
    k.claims.length === 1 && k.claims[0].abandonne === true,
    JSON.stringify(k),
  );
  const f = construireClaims({ claims: [c(4, 4)] }, 10, '1000000001', null, M);
  ok(
    'drapeau faux sur une cue marquee : refuse quand meme',
    f.claims.length === 0 && f.refuses[0] === 0,
  );
  const msg = P.messageChapitre({
    id: '1000000001',
    chapitre: CHAP10.chapitres[0],
    cues: CUES10.cues,
    marquees: M,
  });
  const bloc = String(blocDonnee(msg, 'cues')).split('\n');
  ok(
    'message : seule la cue marquee est dite non anchorable',
    bloc.find((l) => l.startsWith('4\t'))?.endsWith(P.NON_ANCRABLE_CADRE) === true &&
      bloc.filter((l) => l.endsWith(P.NON_ANCRABLE_CADRE)).length === 1,
    bloc.join(' | '),
  );
});

// La graine se compare a celle que verifier-claims.mjs --bilan relit, jamais a une formule recopiee.
const VC = await import('../verifier-claims.mjs');
/**
 * Fixture du refiltre : trois claims (c002 sur la cue 5 marquee), trois verdicts plus un orphelin (c009), le verdict
 * garde de c003 cite un trait dans sa preuve ; runs aux vraies empreintes (entree des claims = octets des cues, graine
 * des verdicts = claims + cues), sauf si on demande des cues autres ou un verdict perime.
 */
function monterRefiltre(R, id, { entreeC = 'fraiche', entreeV = 'fraiche' } = {}) {
  ecrire(
    join(R, 'corpus', 'MANIFESTE.json'),
    manifesteFictif({
      produitPar: 'fixture',
      ids: { [id]: { role: 'principale', module: 'lecture-du-prix', servi: true } },
    }),
  );
  const pCues = join(R, 'corpus', 'norm', `${id}.cues.json`);
  ecrire(pCues, CUES10);
  const pNorm = join(R, 'corpus', 'norm', `${id}.norm.md`);
  ecrire(pNorm, normDe(5));
  ecrire(join(R, 'chapitres', `${id}.json`), CHAP10);
  const cl = (n, i, verbatim, notion) => ({
    ...claimFictif(i, i, verbatim, notion),
    id: `${id}-c00${n}`,
  });
  const claims = [
    cl(1, 1, 'on lit le biais directeur', 'biais-directeur'),
    cl(2, 5, 'puis on gere la position calmement', 'gestion'),
    cl(3, 7, 'la lecture du prix confirme la tendance', 'confirmation'),
  ];
  const pc = join(R, 'claims', `${id}.json`);
  ecrire(pc, { videoId: id, patron: 'redacteur-claims', produitPar: 'fixture', claims });
  const texteCues = readFileSync(pCues, 'utf8');
  const ancienne = '2000-01-01T00:00:00.000Z';
  ecrire(join(R, 'claims', `${id}.run.json`), {
    horodatage: ancienne,
    etape: 'claims',
    sha256Patron: 'patron-d-origine',
    sha256Code: 'code-d-origine',
    sha256Entree: entreeC === 'fraiche' ? sha(texteCues) : 'autres-cues',
    sha256Sortie: sha(readFileSync(pc)),
    modele: 'claude-opus-5-5',
  });
  const verdict = (claimId, B = { verdict: 'SOUTENU', preuve: 'fictif', motif: '' }) => ({
    claimId,
    A: { verdict: 'SOUTENU', raisons: [] },
    B,
    final: 'SOUTENU',
    couche: 'enseignable',
  });
  const pv = join(R, 'verdicts', `${id}.json`);
  ecrire(pv, {
    videoId: id,
    produitPar: 'fixture',
    contreEpreuve: { semes: 5, rejetes: 5, familles: {} },
    verdicts: [
      verdict(`${id}-c001`),
      verdict(`${id}-c002`),
      verdict(`${id}-c003`, {
        verdict: 'SOUTENU',
        preuve: 'on entrait en M5 sur ce point',
        motif: '',
      }),
      verdict(`${id}-c009`),
    ],
  });
  const graine = sha(readFileSync(pc, 'utf8') + texteCues);
  ecrire(join(R, 'verdicts', `${id}.run.json`), {
    horodatage: ancienne,
    bSource: 'modele',
    sha256Entree: entreeV === 'fraiche' ? graine : 'entree-perimee',
    contreEpreuvePleine: true,
  });
  return { pc, pv, pNorm, pCues, graine, sortieAvant: sha(readFileSync(pc)), ancienne };
}

essai('refiltrer : claims deja ecrits, sans appel ni renumerotation', () => {
  const R = tmp('refiltrer');
  const id = '1000000001';
  const F = monterRefiltre(R, id);
  const r = lancer(PIPE, ['--refiltrer', id, '--racine', R]);
  ok(
    'refiltrer : un claim retire, un orphelin retire, un verdict garde purge',
    r.status === 0 && r.stdout === `REFILTRE ${id} claims=3->2 retires=1 verdicts=4->2 purges=1\n`,
    r.stdout + r.stderr,
  );
  const doc = JSON.parse(readFileSync(F.pc, 'utf8'));
  ok(
    'refiltrer : identifiants gardes inchanges (aucune renumerotation)',
    doc.claims.map((x) => x.id).join(',') === `${id}-c001,${id}-c003`,
    JSON.stringify(doc.claims.map((x) => x.id)),
  );
  const v = JSON.parse(readFileSync(F.pv, 'utf8'));
  const v1 = v.verdicts[0];
  const v3 = v.verdicts[1];
  ok(
    'refiltrer : verdicts des seuls claims gardes, orphelin compris dans les retires',
    v.verdicts.map((x) => x.claimId).join(',') === `${id}-c001,${id}-c003`,
  );
  ok(
    'refiltrer : preuve a trait retiree du verdict garde, final plafonne',
    v3.B.preuve === '' && v3.final === 'INCERTAIN' && v3.A.raisons.includes(RAISON_PLAFOND_CADRE),
    JSON.stringify(v3),
  );
  ok(
    'refiltrer : verdict sain intact',
    v1.B.preuve === 'fictif' && v1.final === 'SOUTENU' && v1.A.raisons.length === 0,
    JSON.stringify(v1),
  );
  const runC = JSON.parse(readFileSync(join(R, 'claims', `${id}.run.json`), 'utf8'));
  const passeC = Array.isArray(runC.refiltre) ? runC.refiltre.at(-1) : null;
  ok(
    'refiltrer : run des claims, empreintes d origine gardees et passage journalise',
    runC.sha256Code === 'code-d-origine' &&
      runC.sha256Patron === 'patron-d-origine' &&
      runC.sha256Entree === sha(readFileSync(F.pCues)) &&
      runC.horodatage !== F.ancienne &&
      runC.sha256Sortie === sha(readFileSync(F.pc)) &&
      runC.refiltre.length === 1 &&
      passeC.sortieAvant === F.sortieAvant &&
      passeC.retires.join(',') === `${id}-c002` &&
      passeC.sha256Norm === sha(readFileSync(F.pNorm)) &&
      /^[0-9a-f]{64}$/.test(passeC.sha256Code),
    JSON.stringify(runC),
  );
  const runV = JSON.parse(readFileSync(join(R, 'verdicts', `${id}.run.json`), 'utf8'));
  const passeV = Array.isArray(runV.refiltre) ? runV.refiltre.at(-1) : null;
  ok(
    'refiltrer : verdict frais, graine recalculee (claims + cues), meme code que les claims',
    runV.sha256Entree === VC.graineDe(R, id) &&
      runV.bSource === 'modele' &&
      runV.refiltre.length === 1 &&
      passeV.fraisAvant === true &&
      passeV.entreeAvant === F.graine &&
      passeV.retires === 2 &&
      passeV.purges.join(',') === `${id}-c003` &&
      passeV.sha256Code === P.shaCode('claims') &&
      passeC.sha256Code === P.shaCode('claims'),
    JSON.stringify(runV),
  );
  const chap = JSON.parse(readFileSync(join(R, 'chapitres', `${id}.json`), 'utf8'));
  ok(
    'refiltrer : claimIds des chapitres suivent',
    chap.chapitres.map((x) => x.claimIds.join('+')).join(',') === `${id}-c001,${id}-c003`,
    JSON.stringify(chap.chapitres.map((x) => x.claimIds)),
  );
  const ff = readFileSync(join(R, 'preuves', '02', 'failli-faux.tsv'), 'utf8');
  ok(
    'refiltrer : retrait et purge traces dans failli-faux',
    ff.includes(`refiltre : ${id}-c002 refuse : ancien cadre : cue 5 marquee`) &&
      ff.includes(`refiltre : ${id}-c003 : trait d'ancien cadre retire du verdict`),
    ff,
  );
  ok('refiltrer : densite reecrite', existsSync(join(R, 'preuves', '02', 'densite', `${id}.tsv`)));
  const avant = sha(readFileSync(F.pc));
  const r2 = lancer(PIPE, ['--refiltrer', id, '--racine', R]);
  ok(
    'refiltrer : rejeu idempotent, rien ecrit',
    r2.status === 0 &&
      r2.stdout === `REFILTRE ${id} claims=2->2 retires=0 (rien ecrit)\n` &&
      sha(readFileSync(F.pc)) === avant,
    r2.stdout + r2.stderr,
  );
  ecrire(F.pNorm, normDe(5, 7));
  const r3 = lancer(PIPE, ['--refiltrer', id, '--racine', R]);
  const runC3 = JSON.parse(readFileSync(join(R, 'claims', `${id}.run.json`), 'utf8'));
  const runV3 = JSON.parse(readFileSync(join(R, 'verdicts', `${id}.run.json`), 'utf8'));
  ok(
    'refiltrer : second passage cumule au journal, jamais ecrase',
    r3.status === 0 &&
      r3.stdout === `REFILTRE ${id} claims=2->1 retires=1 verdicts=2->1\n` &&
      runC3.refiltre.map((x) => x.retires.join('+')).join(',') === `${id}-c002,${id}-c003` &&
      runV3.refiltre.length === 2 &&
      runV3.refiltre[1].fraisAvant === true,
    r3.stdout + r3.stderr + JSON.stringify(runC3.refiltre),
  );
  ecrire(F.pNorm, 'une seule ligne\n');
  ok(
    'refiltrer : norm.md desaligne des cues = code 2',
    lancer(PIPE, ['--refiltrer', id, '--racine', R]).status === 2,
  );
  ok('refiltrer : sans --racine = code 2', lancer(PIPE, ['--refiltrer', id]).status === 2);
});

essai('refiltrer : verdict perime, cues autres, entree cassee', () => {
  const id = '1000000001';
  const R = tmp('refiltrer-perime');
  const F = monterRefiltre(R, id, { entreeV: 'perimee' });
  const r = lancer(PIPE, ['--refiltrer', id, '--racine', R]);
  const runV = JSON.parse(readFileSync(join(R, 'verdicts', `${id}.run.json`), 'utf8'));
  ok(
    'perime : la graine d avant est gardee et la sortie le dit',
    r.status === 0 &&
      r.stdout === `REFILTRE ${id} claims=3->2 retires=1 verdicts=4->2 purges=1 PERIME\n` &&
      runV.sha256Entree === 'entree-perimee' &&
      runV.refiltre.at(-1).fraisAvant === false,
    r.stdout + r.stderr + JSON.stringify(runV),
  );
  ok(
    'perime : trace dans failli-faux',
    readFileSync(join(R, 'preuves', '02', 'failli-faux.tsv'), 'utf8').includes(
      'refiltre : verdicts perimes avant le refiltre, graine gardee',
    ),
  );
  ok('perime : la graine gardee n est pas celle des claims neufs', runV.sha256Entree !== F.graine);
  const R2 = tmp('refiltrer-cues');
  const F2 = monterRefiltre(R2, id, { entreeC: 'autres' });
  const c2 = sha(readFileSync(F2.pc));
  const v2 = sha(readFileSync(F2.pv));
  ok(
    'cues autres : code 2 et rien ecrit',
    lancer(PIPE, ['--refiltrer', id, '--racine', R2]).status === 2 &&
      sha(readFileSync(F2.pc)) === c2 &&
      sha(readFileSync(F2.pv)) === v2 &&
      !existsSync(join(R2, 'preuves', '02', 'failli-faux.tsv')),
  );
  const R3 = tmp('refiltrer-casse');
  const F3 = monterRefiltre(R3, id);
  ecrire(F3.pv, { videoId: id, verdicts: 'pas un tableau' });
  const c3 = sha(readFileSync(F3.pc));
  ok(
    'verdicts illisibles : code 2 avant toute ecriture des claims',
    lancer(PIPE, ['--refiltrer', id, '--racine', R3]).status === 2 &&
      sha(readFileSync(F3.pc)) === c3 &&
      !existsSync(join(R3, 'preuves', '02', 'failli-faux.tsv')),
  );
  const R4 = tmp('refiltrer-runchap');
  const F4 = monterRefiltre(R4, id);
  ecrire(join(R4, 'chapitres', `${id}.run.json`), 'pas du json{');
  const c4 = sha(readFileSync(F4.pc));
  ok(
    'run.json des chapitres illisible : code 2 avant toute ecriture des claims',
    lancer(PIPE, ['--refiltrer', id, '--racine', R4]).status === 2 &&
      sha(readFileSync(F4.pc)) === c4 &&
      !existsSync(join(R4, 'preuves', '02', 'failli-faux.tsv')),
  );
  const R6 = tmp('refiltrer-null');
  const F6 = monterRefiltre(R6, id);
  const doc6 = JSON.parse(readFileSync(F6.pc, 'utf8'));
  ecrire(F6.pc, { ...doc6, claims: [...doc6.claims, null] });
  ok(
    'claim qui n est pas un objet : code 2 (mesure impossible), jamais une trace en code 1',
    lancer(PIPE, ['--refiltrer', id, '--racine', R6]).status === 2 &&
      !existsSync(join(R6, 'preuves', '02', 'failli-faux.tsv')),
  );
  const R5 = tmp('refiltrer-ancien-bloc');
  monterRefiltre(R5, id);
  const pRunC5 = join(R5, 'claims', `${id}.run.json`);
  ecrire(pRunC5, {
    ...JSON.parse(readFileSync(pRunC5, 'utf8')),
    refiltre: { produitPar: 'passage-d-avant', retires: [] },
  });
  const r5 = lancer(PIPE, ['--refiltrer', id, '--racine', R5]);
  const run5 = JSON.parse(readFileSync(pRunC5, 'utf8'));
  ok(
    'ancien bloc refiltre en objet unique : repris en tete du tableau',
    r5.status === 0 &&
      Array.isArray(run5.refiltre) &&
      run5.refiltre.length === 2 &&
      run5.refiltre[0].produitPar === 'passage-d-avant',
    r5.stdout + r5.stderr + JSON.stringify(run5.refiltre),
  );
});

essai('ancien cadre : mesure sur les derives', () => {
  const R = tmp('mesure-cadre');
  ecrire(
    join(R, 'corpus', 'norm', 'x.norm.md'),
    `ligne saine\non passait en M5 [${MARQUE_ABANDON}]\n`,
  );
  ecrire(join(R, 'corpus', 'norm', 'x.cues.json'), '{"t": "M5"}');
  ecrire(join(R, 'corpus', 'vtt', 'x.vtt'), 'M5 hors mesure\n');
  ecrire(join(R, 'claims', 'x.json'), '{\n "texte": "en M15 on entre"\n}\n');
  ecrire(join(R, 'claims', 'x.run.json'), '{"t": "M5"}');
  ecrire(join(R, 'satellites', 'x.json'), '{\n "geste": "aucune partielle"\n}\n');
  ecrire(join(R, 'notions', 'x.json'), `{\n "t": "M5 ${MARQUE_ABANDON}"\n}\n`);
  const mes = P.mesurerAncienCadre(R);
  ok(
    'mesure : marque exempte en norm seulement, doublons et journaux hors mesure, satellites balayes',
    mes.fichiers === 4 &&
      mes.lignes === 3 &&
      ['claims/x.json', 'satellites/x.json', 'notions/x.json'].every((f) =>
        mes.detail.includes(`ANCIEN-CADRE-FICHIER ${f} 1`),
      ),
    JSON.stringify(mes),
  );
  const S = tmp('mesure-saine');
  ecrire(join(S, 'claims', 'x.json'), '{\n "texte": "on attend la cassure"\n}\n');
  const saine = P.mesurerAncienCadre(S);
  ok(
    'mesure : derives sains = 0',
    saine.fichiers === 1 && saine.lignes === 0,
    JSON.stringify(saine),
  );
});

// ------------------------------------------------------------ WP4a. --abri : bruts a l'abri, verifies par empreinte
/**
 * Manifeste fictif au format du schema (WP4a : cle abri, rendu.sha256, asr, brut) : chaque fixture y pose ses ids,
 * les champs qu'elle ne lit pas prennent une valeur neutre. Declaration hissee : les blocs precedents s'en servent.
 */
function manifesteFictif(m) {
  const ids = {};
  for (const [id, e] of Object.entries(m.ids || {}))
    ids[id] = {
      role: 'principale',
      module: null,
      servi: true,
      alias: null,
      dureeSec: 60,
      rendu: null,
      asr: null,
      pistes: [],
      lexical: [],
      zonesCassees: [],
      ...e,
    };
  return {
    produitPar: m.produitPar || 'fixture',
    abri: m.abri || join(tmpdir(), 'abri-fictif'),
    ids,
  };
}
const erreursSchema = (doc) => {
  const schema = JSON.parse(readFileSync(join(OUTILS, 'schemas', 'manifeste.schema.json'), 'utf8'));
  try {
    const v = validerDocument(schema, doc);
    return Array.isArray(v)
      ? v
      : (v && v.erreurs) || (v === true ? [] : ['forme de retour inconnue']);
  } catch (e) {
    return [String(e.message)];
  }
};
{
  const AB = tmp('abri');
  const R = tmp('abri-contenu');
  const rendu = 'octets fictifs du rendu';
  const brutVtt = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nbonjour\n';
  const brutTxt = 'transcript brut fictif\n';
  ecrire(join(AB, 'rendus', '1000000001-1440p.mp4'), rendu);
  // --abri juge aussi l'asr.json par asr.schema.json ; la fixture est donc conforme.
  const asrValide = (entree, plus = {}) => ({
    id: '1000000001',
    produitPar: 'fixture',
    modele: 'large-v3',
    parametres: {},
    langueDetectee: 'fr',
    dureeMs: 1000,
    cues: [{ i: 0, debutMs: 0, finMs: 1000, texte: 'bonjour' }],
    mots: [],
    snapshot: 'fictif',
    resegment: true,
    sha256Entree: entree,
    sha256Termes: 'b'.repeat(64),
    device: 'cpu',
    computeType: 'int8',
    ...plus,
  });
  ecrire(join(AB, 'asr', '1000000001.asr.json'), asrValide(sha(rendu)));
  ecrire(join(AB, 'rendus', '1000000001.fr-x-autogen.vtt'), brutVtt);
  ecrire(join(AB, 'transcripts', '1000000001.txt'), brutTxt);
  const man = manifesteFictif({
    abri: AB,
    ids: {
      1000000001: {
        module: 'prop-firms',
        rendu: {
          fichier: 'rendus/1000000001-1440p.mp4',
          octets: rendu.length,
          dureeFfprobeMs: 60000,
          hauteur: 1440,
          sha256: sha(rendu),
        },
        asr: {
          fichier: 'asr/1000000001.asr.json',
          sha256: sha(readFileSync(join(AB, 'asr', '1000000001.asr.json'))),
        },
        pistes: [
          {
            role: 'reference',
            origine: 'asr-local',
            fichier: 'corpus/norm/1000000001.cues.json',
            nbCues: 2,
            langueMesuree: 'fr',
            sha256: sha('x'),
          },
          {
            role: 'temoin',
            origine: 'vimeo-fr-x-autogen',
            fichier: 'corpus/vtt/1000000001.vtt',
            nbCues: 1,
            langueMesuree: 'fr',
            sha256: sha('y'),
            brut: { fichier: 'rendus/1000000001.fr-x-autogen.vtt', sha256: sha(brutVtt) },
          },
        ],
        lexical: [
          {
            origine: 'fathom',
            fichier: 'corpus/sources/1000000001.txt',
            sha256: sha('z'),
            brut: { fichier: 'transcripts/1000000001.txt', sha256: sha(brutTxt) },
          },
        ],
      },
      1000000002: { role: 'archive', servi: false },
    },
  });
  const e0 = erreursSchema(man);
  ok(
    'abri : manifeste fictif au format WP4a valide contre le schema',
    e0.length === 0,
    e0.slice(0, 3).join(' ; '),
  );
  const vieux = JSON.parse(JSON.stringify(man));
  vieux.ids['1000000001'].lexical[0].sha256Brut = sha(brutTxt);
  delete vieux.ids['1000000001'].lexical[0].brut;
  ok('abri : sha256Brut retire du schema, brut exige sur lexical', erreursSchema(vieux).length > 0);
  const sansAbri = JSON.parse(JSON.stringify(man));
  delete sansAbri.abri;
  delete sansAbri.ids['1000000001'].rendu.sha256;
  ok('abri : cle abri et rendu.sha256 exiges par le schema', erreursSchema(sansAbri).length >= 2);
  ecrire(join(R, 'corpus', 'MANIFESTE.json'), man);
  let s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri : tout conforme = ABRI-FICHIERS 4, aucun ecart',
    s.status === 0 && s.stdout === 'ABRI-FICHIERS 4\n',
    s.stdout + s.stderr,
  );
  // M9-06 : rendu retelecharge (autre encodage), transcript perdu
  ecrire(join(AB, 'rendus', '1000000001-1440p.mp4'), `${rendu} autre encodage`);
  rmSync(join(AB, 'transcripts', '1000000001.txt'));
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri : rendu change et transcript perdu = ABRI-ECART rendu, ABRI-ABSENT lexical.0',
    s.status === 0 &&
      lignes(s.stdout, /./).join('|') ===
        'ABRI-FICHIERS 3|ABRI-ECART 1000000001 rendu|ABRI-ABSENT 1000000001 lexical.0',
    s.stdout + s.stderr,
  );
  // ASR produite sur un autre rendu que celui du manifeste
  ecrire(join(AB, 'asr', '1000000001.asr.json'), asrValide(sha('autre rendu')));
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri : asr.json d un autre rendu = ABRI-ECART asr et ASR-ENTREE-ECART',
    lignes(s.stdout, /^ASR-ENTREE-ECART /).join('|') === 'ASR-ENTREE-ECART 1000000001' &&
      lignes(s.stdout, /^ABRI-ECART 1000000001 asr$/).length === 1,
    s.stdout,
  );
  // Un asr.json hors schema (sortie d'asr-local.py sans --termes) ou illisible est nomme,
  // attendu 0 ; l'entree juste ne rend aucun ASR-ENTREE-ECART.
  ecrire(join(AB, 'asr', '1000000001.asr.json'), asrValide(sha(rendu), { sha256Termes: null }));
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri V1-M2 : asr.json hors schema = ASR-INVALIDE, entree juste',
    s.status === 0 &&
      lignes(s.stdout, /^ASR-INVALIDE /).join('|') === 'ASR-INVALIDE 1000000001' &&
      lignes(s.stdout, /^ASR-ENTREE-ECART /).length === 0,
    s.stdout + s.stderr,
  );
  ecrire(join(AB, 'asr', '1000000001.asr.json'), '{ pas du json');
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri V1-M2 : asr.json illisible = ASR-INVALIDE',
    s.status === 0 && lignes(s.stdout, /^ASR-INVALIDE /).join('|') === 'ASR-INVALIDE 1000000001',
    s.stdout + s.stderr,
  );
  // un chemin qui sort de l'abri n'est jamais lu
  const dehors = JSON.parse(JSON.stringify(man));
  dehors.ids['1000000001'].pistes[1].brut.fichier = '../dehors.vtt';
  ecrire(join(R, 'corpus', 'MANIFESTE.json'), dehors);
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri : brut hors de l abri = ABRI-ABSENT temoin.1',
    lignes(s.stdout, /^ABRI-ABSENT 1000000001 temoin\.1$/).length === 1,
    s.stdout,
  );
  ecrire(join(R, 'corpus', 'MANIFESTE.json'), sansAbri);
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri : cle abri absente = FAIL-AVEUGLE code 2',
    s.status === 2 && /^FAIL-AVEUGLE .*abri/.test(s.stderr),
    s.stderr,
  );
  const absent = { ...man, abri: join(AB, 'absent') };
  ecrire(join(R, 'corpus', 'MANIFESTE.json'), absent);
  s = lancer(PIPE, ['--abri', R]);
  ok(
    'abri : dossier abri absent = FAIL-AVEUGLE code 2',
    s.status === 2 && /^FAIL-AVEUGLE .*abri/.test(s.stderr),
    s.stderr,
  );
  ok(
    'abri : --contrat documente --abri',
    lancer(PIPE, ['--contrat']).stdout.includes('ABRI-ECART <id> <quoi>'),
  );
}

// ------------------------------------------------------------ APPELS-ATTENDUS derive des sorties
{
  const R = tmp('attendus');
  // Regle changee : les lignes sonde ne comptent plus nulle part ; seules les etapes de
  // production (chapitres, claims, verdicts) font les tentes, les reussis et les echecs.
  const journal =
    'horodatage\tetape\tid\tmodele\tsha256Entree\tissue\n' +
    't\tsonde\tmodeles\tm\ts\tTENTE\nt\tsonde\tmodeles\tm\ts\tOK\n' +
    't\tsonde\tmodeles\tm\ts\tTENTE\nt\tsonde\tmodeles\tm\ts\tREFUS\n' +
    't\tchapitres\t1000000001\tm\ts\tTENTE\nt\tchapitres\t1000000001\tm\ts\tOK\n';
  ecrire(join(R, 'preuves', '02', 'appels.tsv'), journal);
  ecrire(join(R, 'chapitres', '1000000001.json'), CHAP);
  ecrire(join(R, 'chapitres', '1000000001.run.json'), { etape: 'chapitres' });
  ecrire(join(R, 'claims', '1000000001.json'), CLAIMS);
  ecrire(join(R, 'verdicts', '1000000001.json'), { videoId: '1000000001', verdicts: [] });
  ecrire(join(R, 'chapitres', '1000000002.json'), { ...CHAP, videoId: '1000000002' });
  ecrire(join(R, 'notions', '1000000001.json'), { videoId: '1000000001', notions: [] });
  ecrire(join(R, 'satellites', '1000000001.json'), { videoId: '1000000001' });
  // 1000000001 : 1 chapitres + 1 par chapitre + 1 verdicts ; 1000000002 : 1 chapitres ; notions et satellites
  // n'appellent aucun modele ; aucune sonde (V2-m4).
  const attendu = 1 + CHAP.chapitres.length + 1 + 1;
  const a = lancer(PIPE, ['--appels', R]);
  ok(
    'appels D5 et V2-m4 : APPELS-ATTENDUS derive des sorties produites, sondes hors de tout compte',
    a.status === 0 &&
      a.stdout === `APPELS-TENTES 1\nAPPELS-OK 1\nAPPELS-ECHEC 0\nAPPELS-ATTENDUS ${attendu}\n`,
    a.stdout + a.stderr,
  );
  const R2 = tmp('attendus-sans-chapitres');
  ecrire(join(R2, 'preuves', '02', 'appels.tsv'), journal);
  ecrire(join(R2, 'claims', '1000000001.json'), CLAIMS);
  const b = lancer(PIPE, ['--appels', R2]);
  ok(
    'appels D5 : claims sans chapitres = mesure impossible, code 2',
    b.status === 2 && /FAIL-AVEUGLE/.test(b.stderr),
    b.stdout + b.stderr,
  );
  ok('appels D5 : le contrat nomme APPELS-ATTENDUS', P.CONTRAT.includes('APPELS-ATTENDUS'));
}

// ------------------------------------------------------------ D9 (R1-m4) : --verifier --python, asr-local.py 13e organe
{
  // faux asr-local.py ecrit en JavaScript : node joue le role de python (le banc n'exige aucun python)
  const sain =
    "if (process.argv[2] === '--contrat') { console.log('asr-local.py  (contrat fictif)'); process.exit(0); }\n" +
    "process.stderr.write('FAIL-AVEUGLE usage fictif\\n');\nprocess.exit(2);\n";
  const d = tmp('asr-sain');
  ecrire(join(d, 'asr-local.py'), sain);
  const r = P.verifierOutils(d, process.execPath);
  ok(
    'verifier D9 : --python joue asr-local.py (contrat rc 0, sans argument rc 2 et FAIL-AVEUGLE)',
    r.k === 1 && r.n === 1 && r.lignes.join('|') === 'TEMOIN asr-local ROUGE|TEMOINS 1/1',
    r.lignes.join('|'),
  );
  const r0 = P.verifierOutils(d);
  ok(
    'verifier D9 : sans --python, asr-local nomme non verifie et hors compte',
    r0.n === 0 && r0.lignes.join('|') === 'ASR-LOCAL non verifie (--python absent)|TEMOINS 0/0',
    r0.lignes.join('|'),
  );
  for (const [nom, src] of [
    ['import casse', "throw new Error('import fictif casse');\n"],
    ['refus absent', 'process.exit(0);\n'],
    [
      'contrat sans nom',
      "if (process.argv[2] === '--contrat') { console.log('autre'); process.exit(0); }\nprocess.stderr.write('FAIL-AVEUGLE x\\n');\nprocess.exit(2);\n",
    ],
    [
      'refus sans FAIL-AVEUGLE',
      "if (process.argv[2] === '--contrat') { console.log('asr-local.py'); process.exit(0); }\nprocess.exit(2);\n",
    ],
  ]) {
    const e = tmp('asr-casse');
    ecrire(join(e, 'asr-local.py'), src);
    const x = P.verifierOutils(e, process.execPath);
    ok(
      `verifier D9 : ${nom} = TEMOIN-ECHEC asr-local, TEMOINS 0/1`,
      x.k === 0 &&
        x.n === 1 &&
        /^TEMOIN-ECHEC asr-local /.test(x.lignes[0]) &&
        x.lignes.at(-1) === 'TEMOINS 0/1',
      x.lignes.join('|'),
    );
  }
  const y = P.verifierOutils(tmp('asr-absent'), process.execPath);
  ok(
    'verifier D9 : asr-local.py absent sous --python = echec',
    y.n === 1 && y.k === 0,
    y.lignes.join('|'),
  );
  const z = lancer(PIPE, ['--verifier', '--python']);
  ok(
    'verifier D9 : --python sans executable = code 2',
    z.status === 2 && /FAIL-AVEUGLE/.test(z.stderr),
    z.stdout + z.stderr,
  );
  ok('verifier D9 : le contrat documente --python', /--python <exe>/.test(P.CONTRAT));
}

// ------------------------------------------------------------ R1-M2 (D4) : reprise des notions, code et module
{
  const fs = await import('node:fs');
  ok(
    'notions D4 : CODE.notions = fiches.mjs, lib/commun.mjs, schemas/notions.schema.json',
    JSON.stringify(P.CODE.notions) ===
      JSON.stringify(['fiches.mjs', 'lib/commun.mjs', 'schemas/notions.schema.json']),
    JSON.stringify(P.CODE.notions),
  );
  const R = tmp('notions-reprise');
  fs.cpSync(join(ICI, 'fiches', 'racine'), R, { recursive: true });
  const f = spawnSync(
    process.execPath,
    [join(OUTILS, 'fiches.mjs'), '--notions', '--id', '1000000001', '--racine', R],
    { encoding: 'utf8' },
  );
  const ctx = { racine: R, outils: OUTILS, modele: 'claude-opus-5-5' };
  ok(
    'notions D4 : ce que fiches.mjs ecrit, pipeline le relit a jour',
    f.status === 0 && P.aJour('notions', '1000000001', ctx),
    f.stderr,
  );
  const doc = JSON.parse(fs.readFileSync(join(R, 'notions', '1000000001.json'), 'utf8'));
  const active = doc.notions.find((x) => x.statut === 'active');
  ecrire(join(R, 'notions', '1000000004.json'), {
    videoId: '1000000004',
    module: 'prop-firms',
    notions: [
      {
        notionId: 'prop-firms.notion-fictive',
        statut: 'active',
        libelle: 'libelle fictif',
        cadre: 'autre',
      },
    ],
  });
  ok(
    'notions D4 : une video d un AUTRE module ne perime rien',
    P.aJour('notions', '1000000001', ctx),
  );
  ecrire(join(R, 'notions', '1000000003.json'), {
    videoId: '1000000003',
    module: doc.module,
    notions: [{ ...active, libelle: 'libelle fictif pose ailleurs' }],
  });
  ok(
    'notions D4 : une autre video du MEME module change la reprise = a rejouer',
    !P.aJour('notions', '1000000001', ctx),
  );
  fs.rmSync(join(R, 'notions', '1000000003.json'));
  ok(
    'notions D4 : reprise revenue a l identique = a jour (la reprise converge)',
    P.aJour('notions', '1000000001', ctx),
  );
  const O = tmp('notions-code');
  for (const x of P.CODE.notions) {
    fs.mkdirSync(dirname(join(O, x)), { recursive: true });
    fs.copyFileSync(join(OUTILS, x), join(O, x));
  }
  ok(
    'notions D4 : copie conforme du code = a jour',
    P.aJour('notions', '1000000001', { ...ctx, outils: O }),
  );
  fs.appendFileSync(join(O, 'fiches.mjs'), '\n// correctif fictif\n');
  ok(
    'notions D4 : fiches.mjs corrige = notions a rejouer',
    !P.aJour('notions', '1000000001', { ...ctx, outils: O }),
  );
  const pr = join(R, 'notions', '1000000001.run.json');
  const run = JSON.parse(fs.readFileSync(pr, 'utf8'));
  delete run.sha256Code;
  delete run.sha256Reprises;
  ecrire(pr, run);
  ok(
    'notions D4 : run.json anterieur au correctif (sans code ni reprises) = a rejouer',
    !P.aJour('notions', '1000000001', ctx),
  );
  // serialisation par module : deux taches du meme module ne se chevauchent jamais, un autre module passe en parallele
  const verrou = typeof P.serialiserPar === 'function' ? P.serialiserPar() : null;
  const trace = [];
  const tache = (cle, nom, ms, casse = false) =>
    verrou(cle, async () => {
      trace.push(`+${nom}`);
      await new Promise((res) => setTimeout(res, ms));
      trace.push(`-${nom}`);
      if (casse) throw new Error('echec fictif');
    });
  if (verrou)
    await Promise.all([
      tache('m', 'a', 60, true).catch(() => {}),
      tache('m', 'b', 5),
      tache('n', 'c', 5),
    ]);
  const i = (x) => trace.indexOf(x);
  ok(
    'notions D4 : meme module serialise, meme apres un echec ; autre module en parallele',
    !!verrou && i('-a') >= 0 && i('-a') < i('+b') && i('+c') < i('-a') && i('-b') > 0,
    trace.join(','),
  );
}

// ------------------------------------------------------------ R1-m6 : contrat et liste de code des verdicts
{
  const V = await import('../verifier-claims.mjs');
  ok(
    'R1-m6 : CODE.verdicts de pipeline rend le shaCode de verifier-claims (garde de coherence)',
    P.shaCode('verdicts') === V.shaCode(),
  );
  ok(
    'R1-m6 : le schema de sortie de B entre dans l empreinte des verdicts (schemaB le lit)',
    P.CODE.verdicts.includes('schemas/verificateur.sortie.schema.json'),
  );
  ok(
    'R1-m6 : le contrat nomme REJOUE et ne reduit plus SAUTE a patron, entree, modele',
    P.CONTRAT.includes('REJOUE verdicts <id> contre-epreuve incomplete') &&
      !P.CONTRAT.includes('(run.json a jour : patron, entree, modele)'),
  );
}
if (echecs.length) {
  process.stdout.write(
    `KO ${n - echecs.length}/${n}\n${echecs.map((e) => `  - ${e}`).join('\n')}\n`,
  );
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
