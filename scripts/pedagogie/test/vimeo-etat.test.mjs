// test/vimeo-etat.test.mjs : banc sans framework de vimeo-etat.mjs, AUCUN reseau, aucun vrai jeton.
// contrat : REGLES §14, section Generateurs. Le jeton des cas de chargement est une chaine FICTIVE ecrite dans un dossier
// temporaire ; les appels en processus fils recoivent un environnement sans VIMEO_TOKEN ni VIMEO_ENV_FILE herites.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyser, chargerJeton } from '../vimeo-etat.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'vimeo-etat.mjs');
const FAUX = 'jeton-fictif-de-banc-0000';
const envPropre = () => {
  const e = { ...process.env };
  delete e.VIMEO_TOKEN;
  delete e.VIMEO_ENV_FILE;
  return e;
};
const lancer = (argv, env = envPropre()) =>
  spawnSync(process.execPath, [OUTIL, ...argv], { encoding: 'utf8', env });
const tmp = () => mkdtempSync(join(tmpdir(), 'vimeo-etat-test-'));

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

const SAIN = {
  id: '1000000001',
  video: {
    status: 200,
    j: {
      name: 'Essai\tavec\ttab',
      duration: 125,
      created_time: '2026-01-02T03:04:05+00:00',
      privacy: { view: 'disable', embed: 'whitelist', download: false },
      download: [{ rendition: '1080p' }],
      files: [{ rendition: '1440p' }, { quality: 'hls' }],
    },
  },
  pistes: {
    status: 200,
    j: {
      data: [
        { language: 'fr-x-autogen', type: 'captions', active: true },
        { language: 'en', type: 'subtitles', active: false },
      ],
    },
  },
  domaines: { status: 200, j: { data: [{ domain: 'exemple.test' }] } },
};

t('--contrat : code 0, lecture seule et jeton jamais imprime', () => {
  const r = lancer(['--contrat']);
  eq(r.status, 0, 'code');
  for (const m of ['lecture', 'seule', 'jamais imprime', 'VIMEO_ENV_FILE', 'SANS-PISTE'])
    vrai(r.stdout.includes(m), `${m} absent`);
});

t('--temoin : ROUGE, code 1, sans reseau ni jeton', () => {
  const r = lancer(['--temoin']);
  eq(r.status, 1, 'code');
  vrai(
    /^ROUGE vimeo-etat \S*HTTP-VIDEO-404/.test(r.stdout) && r.stdout.includes('SANS-DUREE'),
    `sortie ${r.stdout}`,
  );
});

t('analyser : etat sain, douze colonnes dans l ordre, aucun defaut', () => {
  const { colonnes, defauts } = analyser(SAIN);
  eq(colonnes.length, 12);
  eq(colonnes, [
    '1000000001',
    '200',
    'Essai avec tab',
    '125',
    '2026-01-02',
    'view=disable',
    'embed=whitelist',
    'dl=false',
    'domains=exemple.test',
    'download=1080p',
    'files=1440p,hls',
    'texttracks(200)=fr-x-autogen/captions/active | en/subtitles/inactive',
  ]);
  eq(defauts, []);
});

t('analyser : aucune colonne ne porte de tabulation ni de retour a la ligne', () => {
  const e = structuredClone(SAIN);
  e.video.j.name = 'a\r\nb\tc';
  vrai(
    analyser(e).colonnes.every((c) => !/[\t\r\n]/.test(c)),
    'caractere de controle restant',
  );
});

t('analyser : chaque defaut nomme', () => {
  const e = structuredClone(SAIN);
  e.video = { status: 404, j: {} };
  e.pistes = { status: 500, j: {} };
  e.domaines = { status: 429, j: {} };
  eq(analyser(e).defauts, ['HTTP-VIDEO-404', 'HTTP-PISTES-500', 'HTTP-DOMAINES-429', 'SANS-DUREE']);
  const p = structuredClone(SAIN);
  p.pistes = { status: 200, j: { data: [] } };
  eq(analyser(p).defauts, ['SANS-PISTE']);
  const z = structuredClone(SAIN);
  z.video.j.duration = 0;
  eq(analyser(z).defauts, ['SANS-DUREE']);
});

t('chargerJeton : VIMEO_TOKEN prime, puis le fichier, sinon null ; jamais de valeur vide', () => {
  const d = tmp();
  const f = join(d, 'faux.env');
  writeFileSync(f, `# commentaire\nAUTRE=x\nexport VIMEO_TOKEN="${FAUX}"\n`, 'utf8');
  eq(chargerJeton({ VIMEO_TOKEN: ` ${FAUX}-env `, VIMEO_ENV_FILE: f }), `${FAUX}-env`);
  eq(chargerJeton({ VIMEO_ENV_FILE: f }), FAUX);
  eq(chargerJeton({ VIMEO_ENV_FILE: join(d, 'absent.env') }), null);
  eq(chargerJeton({}), null);
  writeFileSync(f, 'VIMEO_TOKEN=\n', 'utf8');
  eq(chargerJeton({ VIMEO_ENV_FILE: f }), null);
  writeFileSync(f, `VIMEO_TOKEN='${FAUX}'\r\n`, 'utf8');
  eq(chargerJeton({ VIMEO_ENV_FILE: f }), FAUX);
});

t('chargerJeton : une valeur hors de la forme d un jeton porteur ne part pas', () => {
  const d = tmp();
  const f = join(d, 'faux.env');
  writeFileSync(f, 'VIMEO_TOKEN=deux mots\n', 'utf8');
  eq(chargerJeton({ VIMEO_ENV_FILE: f }), null);
  writeFileSync(f, 'VIMEO_TOKEN=<html>\n', 'utf8');
  eq(chargerJeton({ VIMEO_ENV_FILE: f }), null);
  eq(chargerJeton({ VIMEO_TOKEN: 'deux mots' }), null);
  eq(chargerJeton({ VIMEO_TOKEN: `${FAUX}==` }), `${FAUX}==`);
});

t('CLI : aucun id, id non numerique, jeton absent : FAIL-AVEUGLE code 2 avant tout reseau', () => {
  const motifs = [
    [[], 'usage'],
    [['12ab'], 'identifiant non numerique'],
    [['1000000001', '../x'], 'identifiant non numerique'],
    [['12345'], 'identifiant non numerique'],
    [['1234567890123'], 'identifiant non numerique'],
  ];
  for (const [argv, motif] of motifs) {
    const r = lancer(argv);
    eq(r.status, 2, argv.join(' '));
    vrai(
      r.stderr.includes('FAIL-AVEUGLE') && r.stderr.includes(motif),
      `${argv.join(' ')} : motif « ${motif} » attendu, stderr ${r.stderr}`,
    );
  }
  const sans = lancer(['1000000001']);
  eq(sans.status, 2);
  vrai(sans.stderr.includes('jeton Vimeo absent'), `stderr ${sans.stderr}`);
});

t('CLI : ni le jeton ni le chemin du fichier ne sortent, meme en echec', () => {
  const d = tmp();
  const f = join(d, 'faux.env');
  writeFileSync(f, `VIMEO_TOKEN=${FAUX}\n`, 'utf8');
  const r = lancer(['abc'], { ...envPropre(), VIMEO_ENV_FILE: f });
  eq(r.status, 2);
  vrai(
    !(r.stdout + r.stderr).includes(FAUX) && !(r.stdout + r.stderr).includes(f),
    'jeton ou chemin imprime',
  );
});

t('source : seules des requetes GET, aucun verbe d ecriture', () => {
  const src = readFileSync(OUTIL, 'utf8');
  // Tout style de guillemets (un reformatage en guillemets doubles faisait rougir le premier
  // motif, et un « "POST" » passait le second sans etre vu).
  vrai(/method:\s*['"`]GET['"`]/.test(src), 'GET absent');
  vrai(!/method:\s*['"`](POST|PUT|PATCH|DELETE)['"`]/i.test(src), 'verbe d ecriture present');
  vrai(!/console\.log\([^)]*jeton/.test(src), 'jeton journalise');
});

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
