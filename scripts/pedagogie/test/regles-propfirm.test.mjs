// Banc de regles-propfirm.mjs : node test/regles-propfirm.test.mjs -> OK n/n (code 0) ou KO ... (code 1).
// Fixtures FICTIVES, fabriquees ici : un mini catalogue a la forme Funding Pips, un mini dossier a la forme The5ers,
// un mini releve officiel. Aucun texte reel d'un guide ni d'une firme.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ATTENDU,
  FIABILITES,
  chaineTs,
  confronter,
  convertir,
  ecrireReglesTs,
  grepsPorte08,
  lireReglesTs,
  lireRegistreFp,
  lireRegistreThe5ers,
  verifierDossier,
} from '../regles-propfirm.mjs';
import { domainesOfficiels as domainesM1, nommeDomaine as nommeM1 } from '../regles-propfirm.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'regles-propfirm.mjs');
const lancer = (...a) => spawnSync(process.execPath, [OUTIL, ...a], { encoding: 'utf8' });
const tmp = () => mkdtempSync(join(tmpdir(), 'regles-propfirm-banc-'));
const PM = String.fromCharCode(0xb7);
const EM = String.fromCharCode(0x2014);

const cas = [];
const test = (nom, fn) => cas.push({ nom, fn });
const egal = (a, b, quoi) => {
  if (JSON.stringify(a) !== JSON.stringify(b))
    throw new Error(`${quoi} : attendu ${JSON.stringify(b)}, obtenu ${JSON.stringify(a)}`);
};

const CATALOGUE = [
  '# Catalogue fictif de la firme Alpha',
  '## 2. Catalogue',
  '### 2.1 Risque',
  `#### R-RSQ-01 ${PM} La perte du jour ferme le compte`,
  '- **En clair** : une perte du jour au-dela du seuil ferme le compte.',
  `- **Portee** : tous ${PM} **Source** : contrat 3(a)`,
  '',
  `#### R-RSQ-02 ${PM} Le levier est borne ${EM} deux textes`,
  `- **Portee** : tous ${PM} **Source** : contrat 4 ; article 1001`,
  '',
  `#### R-RSQ-03 ${PM} L'heure de remise a zero`,
  `- **Portee** : tous ${PM} **Source** : article 1002. Voir ${String.fromCharCode(0xa7)}4.1`,
  '',
  `#### R-RSQ-04 ${PM} Taille maximale`,
  `- **Portee** : tous ${PM} **Source** : page publique`,
  '',
  '## 3. Regles floues',
  '### F-01 Rien ici',
  '## 4. Contradictions',
  '### 4.1 La remise a zero : R-RSQ-04 et un article',
  '## 5. Lacunes',
  '',
].join('\n');

const REGISTRE_A = [
  '# Famille A fictive',
  'Legende : **OFFICIEL** ou **RECOUPE** (ceci est hors regle).',
  `### R-A1 ${EM} Tailles de compte`,
  '- **Source** : fiche officielle **OFFICIEL.**',
  `### R-A2 ${EM} Prix affiche`,
  '- **Source** : deux pages **OFFICIEL, RECOUP' + String.fromCharCode(0xc9) + '**',
  '## Contradictions',
  '',
].join('\n');
const REGISTRE_B = [
  '# Famille B fictive',
  '## B.1 Pertes',
  `#### R-B1 ${EM} Perte du jour (CONTREDIT interne)`,
  '- **Source** : fiche officielle **OFFICIEL**',
  `### R-B1bis ${EM} Lot minimum`,
  '- **Source** : forum de traders, **TEMOIGNAGE**, la page officielle ne dit rien.',
  `### R-B2 ${EM} Faillite`,
  '- **Source** : absence constatee, aucun marqueur ici.',
  '',
].join('\n');

const off = (firme, id, verdict, extra = {}) => ({
  firme,
  id,
  verdict,
  citation: verdict === 'non-trouve' ? '' : 'the limit is set by the firm',
  urlOfficielle: verdict === 'non-trouve' ? '' : `https://exemple.invalid/${id}`,
  verifieLe: '2026-02-02',
  ...extra,
});
const RELEVE = {
  date: '2026-02-02',
  guides: { 'funding-pips': { collecteLe: '2026-01-10' }, the5ers: { collecteLe: '2026-01-11' } },
  regles: [
    off('funding-pips', 'R-RSQ-01', 'identique'),
    off('funding-pips', 'R-RSQ-02', 'identique'),
    off('funding-pips', 'R-RSQ-03', 'identique'),
    off('funding-pips', 'R-RSQ-04', 'identique'),
    off('the5ers', 'R-A1', 'different'),
    off('the5ers', 'R-A2', 'identique'),
    off('the5ers', 'R-B1', 'identique'),
    off('the5ers', 'R-B1bis', 'imprecis'),
    off('the5ers', 'R-B2', 'identique'),
  ],
};
const N = RELEVE.regles.length;

/** Entrees fictives sous un dossier neuf ; `muter` transforme le releve avant ecriture. */
function entrees(muter = (r) => r) {
  const d = tmp();
  writeFileSync(join(d, '07-catalogue-fictif.md'), CATALOGUE);
  mkdirSync(join(d, 'docs'));
  writeFileSync(join(d, 'docs', 'regles-A-fictif.md'), REGISTRE_A);
  writeFileSync(join(d, 'docs', 'regles-B-fictif.md'), REGISTRE_B);
  writeFileSync(join(d, 'docs', 'DECISIONS.md'), '### R-Z9 hors registre, jamais lu\n');
  writeFileSync(join(d, 'releve.json'), JSON.stringify(muter(structuredClone(RELEVE))));
  mkdirSync(join(d, 'contenu'));
  return {
    fp: join(d, '07-catalogue-fictif.md'),
    the5ers: join(d, 'docs'),
    officiel: join(d, 'releve.json'),
    racine: join(d, 'contenu'),
  };
}
const converti = (muter) => {
  const e = entrees(muter);
  const r = convertir({ ...e, attendu: N });
  return { ...e, r, dossier: join(e.racine, 'prop-firms') };
};
/** Seme un defaut dans regles.ts (transformation du texte), puis relance le controle. */
const seme = (fn) => {
  const { dossier } = converti();
  const p = join(dossier, 'regles.ts');
  writeFileSync(p, fn(readFileSync(p, 'utf8')));
  return verifierDossier(dossier, N);
};

test('Funding Pips : ids, ancres, derivation officiel / recoupe / contredit', () => {
  const r = lireRegistreFp(CATALOGUE, 'cat.md');
  egal(
    r.map((x) => x.id),
    ['R-RSQ-01', 'R-RSQ-02', 'R-RSQ-03', 'R-RSQ-04'],
    'ids',
  );
  egal(
    r.map((x) => x.ancre),
    ['cat.md:4', 'cat.md:8', 'cat.md:11', 'cat.md:14'],
    'ancres',
  );
  // R-RSQ-01 : une seule source qui ne nomme aucun domaine officiel ne derive plus officiel (M5-05) : aucune valeur,
  // la confrontation tranchera.
  egal(
    r.map((x) => x.fiabilite),
    [null, 'recoupe', 'contredit', 'contredit'],
    'fiabilite',
  );
  egal(r[1].titre, `Le levier est borne ${EM} deux textes`, 'titre sans separateur de tete');
});

test('Funding Pips : officiel derive seulement si la ligne Source nomme le domaine officiel (sous-domaine compris)', () => {
  const cat = (src) =>
    [
      '## 2. Catalogue',
      `#### R-DOM-01 ${PM} Un titre`,
      `- **Portee** : tous ${PM} **Source** : ${src}`,
      '',
    ].join('\n');
  const f = (src) => lireRegistreFp(cat(src), 'c.md', ['alpha.invalid'])[0];
  egal(
    [
      f('page https://www.alpha.invalid/regles').fiabilite,
      f('page https://www.alpha.invalid/regles').fiabiliteOrigine,
    ],
    ['officiel', 'derivee'],
    'sous-domaine',
  );
  // Regle changee : seul l'hote d'une URL a schema compte ; la casse se prouve sur une URL.
  egal(f('HTTPS://ALPHA.INVALID/regles, article 3').fiabilite, 'officiel', 'casse');
  egal(f('ALPHA.INVALID, article 3').fiabilite, null, 'domaine nu');
  egal(f('contrat 3(a)').fiabilite, null, 'aucun domaine');
  egal(f('forum notalpha.invalid').fiabilite, null, 'domaine voisin');
  egal(f('alpha.invalid.leurre.example').fiabilite, null, 'domaine prefixe d un autre');
  egal(
    lireRegistreFp(cat('page alpha.invalid'), 'c.md', []).map((x) => x.fiabilite),
    [null],
    'aucun domaine connu',
  );
});

test('R1-m1 : officiel se juge sur l hote des URL de la Source, suffixe exact de l hote officiel complet', () => {
  const rel = (...u) => ({ regles: u.map((x) => ({ firme: 'funding-pips', urlOfficielle: x })) });
  egal(
    domainesM1(
      rel('https://alpha.gitbook.invalid/regles', 'https://www.beta.invalid/x'),
      'funding-pips',
    ),
    ['alpha.gitbook.invalid', 'beta.invalid'],
    'hote complet, www retire',
  );
  const d = ['alpha.invalid'];
  egal(
    nommeM1('avis https://fr.avis.invalid/review/alpha.invalid', d),
    false,
    'domaine dans un chemin',
  );
  egal(nommeM1('forum.invalid/r/alpha.invalid', d), false, 'chemin sans schema');
  // V1-m5 : un domaine nu, cite n'importe ou dans la Source, ne fait jamais une source officielle
  egal(nommeM1('Avis Trustpilot sur alpha.invalid', d), false, 'domaine nu dans un avis');
  egal(nommeM1('temoignage Discord (alpha.invalid)', d), false, 'domaine nu entre parentheses');
  // La regle change ; seul un jeton qui COMMENCE par http:// ou https:// compte (plus prudent : c'est
  // par une URL collee a un autre texte que l'archive et la redirection faisaient une source officielle).
  egal(nommeM1('voir:https://alpha.invalid/x', d), false, 'URL collee a un mot');
  egal(
    nommeM1('https://web.archive.org/web/2026/https://www.alpha.invalid/x', d),
    false,
    'archive qui enveloppe une URL officielle',
  );
  egal(
    nommeM1('https://forum.example/r?u=https://alpha.invalid', d),
    false,
    'redirection vers une URL officielle',
  );
  // identifiant avant l'hote construit a l'execution : ecrit en clair, --fuites le compterait comme un courriel (F13)
  const avecIdentifiant = ['https://alpha.invalid', 'autre.invalid/x'].join('@');
  egal(nommeM1(avecIdentifiant, d), false, 'identifiant avant l hote');
  egal(nommeM1('(https://www.alpha.invalid/regles)', d), true, 'URL entre parentheses');
  egal(nommeM1('voir https://alpha.invalid, puis le forum', d), true, 'URL suivie d une virgule');
  egal(nommeM1('voir https://alpha.invalid.', d), true, 'URL en fin de phrase');
  egal(nommeM1('https://aide.alpha.invalid/art/3', d), true, 'sous-domaine');
  egal(
    nommeM1('voir autre.gitbook.invalid/x', ['alpha.gitbook.invalid']),
    false,
    'hebergeur partage',
  );
});
test('confrontation : le plus prudent gagne entre marqueur et verdict officiel', () => {
  const g = (id, fiabilite) => ({
    firme: 'the5ers',
    id,
    titre: 't',
    ancre: 'a.md:1',
    fiabilite,
    fiabiliteOrigine: fiabilite ? 'lue' : null,
  });
  const guide = [
    g('R-1', 'officiel'),
    g('R-2', 'recoupe'),
    g('R-3', 'officiel'),
    g('R-4', 'temoignage'),
    g('R-5', 'contredit'),
    g('R-6', 'officiel'),
    g('R-7', 'recoupe'),
  ];
  const releve = {
    guides: { the5ers: { collecteLe: '2026-01-11' } },
    regles: [
      off('the5ers', 'R-1', 'non-trouve'),
      off('the5ers', 'R-2', 'imprecis'),
      off('the5ers', 'R-3', 'different'),
      off('the5ers', 'R-4', 'identique'),
      off('the5ers', 'R-5', 'non-trouve'),
      off('the5ers', 'R-6', 'identique'),
      off('the5ers', 'R-7', 'non-trouve'),
    ],
  };
  const { regles } = confronter(guide, releve);
  egal(
    regles.map((r) => `${r.id}:${r.fiabilite}:${r.fiabiliteOrigine}`),
    [
      'R-1:temoignage:confrontation',
      'R-2:temoignage:confrontation',
      'R-3:contredit:confrontation',
      'R-4:temoignage:lue',
      'R-5:contredit:lue',
      'R-6:officiel:lue',
      'R-7:temoignage:confrontation',
    ],
    'plafonds',
  );
});

test('conversion : la derivation Funding Pips lit le domaine des urlOfficielle du releve', () => {
  const e = entrees();
  writeFileSync(
    e.fp,
    // Regle changee : seul l'hote d'une URL a schema compte, la Source porte donc une URL.
    CATALOGUE.replace(
      '**Source** : contrat 3(a)',
      '**Source** : page https://exemple.invalid/regles',
    ),
  );
  const r = convertir({ ...e, attendu: N });
  const x = lireReglesTs(readFileSync(join(e.racine, 'prop-firms', 'regles.ts'), 'utf8')).find(
    (k) => k.id === 'R-RSQ-01',
  );
  egal([x.fiabilite, x.fiabiliteOrigine, r.verdict], ['officiel', 'derivee', 'PASS'], 'R-RSQ-01');
  const y = converti().r;
  egal(y.verdict, 'PASS', 'sans domaine : la confrontation donne la valeur');
});

test('defaut seme : officiel ou recoupe sous un verdict autre qu identique => fiabilite-incoherente et FAIL', () => {
  const sur = (id, v) => (t) =>
    t
      .split('\n')
      .map((l) =>
        l.includes(`id: '${id}'`) ? l.replace(/fiabilite: '[a-z]+'/, `fiabilite: '${v}'`) : l,
      )
      .join('\n');
  const a = seme(sur('R-B1bis', 'officiel'));
  egal([a.fiabiliteIncoherente, a.verdict], [1, 'FAIL'], 'officiel sous imprecis');
  const b = seme(sur('R-B1bis', 'recoupe'));
  egal([b.fiabiliteIncoherente, b.verdict], [1, 'FAIL'], 'recoupe sous imprecis');
  if (!/ divergences=\d+ fiabilite-incoherente=1 verdict=FAIL$/.test(a.ligne))
    throw new Error(`ligne : ${a.ligne}`);
});

test('The5ers : ### et ####, marqueur du titre compris, le plus prudent gagne, accent retire', () => {
  const r = [
    ...lireRegistreThe5ers(REGISTRE_A, 'a.md'),
    ...lireRegistreThe5ers(REGISTRE_B, 'b.md'),
  ];
  egal(
    r.map((x) => x.id),
    ['R-A1', 'R-A2', 'R-B1', 'R-B1bis', 'R-B2'],
    'ids',
  );
  egal(
    r.map((x) => x.fiabilite),
    ['officiel', 'recoupe', 'contredit', 'temoignage', null],
    'fiabilite',
  );
});

test('conversion : cles, releveLe par firme, verdict different => contredit, sans marqueur + identique => officiel', () => {
  const { dossier, r } = converti();
  const t = lireReglesTs(readFileSync(join(dossier, 'regles.ts'), 'utf8'));
  egal(t.length, N, 'nombre');
  const x = Object.fromEntries(t.map((k) => [`${k.firme}|${k.id}`, k]));
  egal(
    [x['the5ers|R-A1'].fiabilite, x['the5ers|R-A1'].fiabiliteOrigine],
    ['contredit', 'confrontation'],
    'R-A1',
  );
  egal(
    [x['the5ers|R-B2'].fiabilite, x['the5ers|R-B2'].fiabiliteOrigine],
    ['officiel', 'confrontation'],
    'R-B2',
  );
  egal(
    [x['funding-pips|R-RSQ-01'].releveLe, x['the5ers|R-A2'].releveLe],
    ['2026-01-10', '2026-01-11'],
    'releveLe',
  );
  egal(x['the5ers|R-B1bis'].verdict, 'imprecis', 'verdict imprecis garde');
  egal(r.orphelins, [], 'orphelins');
});

test('sans marqueur + imprecis ou non-trouve => temoignage (confrontation), jamais une fiabilite vide', () => {
  for (const v of ['imprecis', 'non-trouve']) {
    const { dossier, r } = converti((rel) => {
      rel.regles.find((o) => o.id === 'R-B2').verdict = v;
      return rel;
    });
    const x = lireReglesTs(readFileSync(join(dossier, 'regles.ts'), 'utf8')).find(
      (k) => k.id === 'R-B2',
    );
    egal(
      [x.fiabilite, x.fiabiliteOrigine, r.marqueursInconnus],
      ['temoignage', 'confrontation', 0],
      `R-B2 ${v}`,
    );
  }
});

test('dossier sain : PASS, tous les compteurs a 0 sauf divergences', () => {
  const { r } = converti();
  egal(
    r.ligne,
    // fiabilite-incoherente=<n> ajoute avant verdict= (M5-05) : la regle de la ligne change, l'attendu aussi.
    `regles=${N} par-firme=funding-pips:4,the5ers:5 sans-source=0 sans-date=0 non-confronte=0 marqueurs-inconnus=0 citations-longues=0 divergences=1 fiabilite-incoherente=0 verdict=PASS`,
    'ligne',
  );
});

test('les deux greps de la porte 08 lisent exactement les quatre marqueurs et les deux firmes', () => {
  const { dossier } = converti();
  const g = grepsPorte08(readFileSync(join(dossier, 'regles.ts'), 'utf8'));
  egal([...g.marqueurs].sort(), [...FIABILITES].sort(), 'marqueurs');
  egal([...g.firmes].sort(), ['funding-pips', 'the5ers'], 'firmes');
});

test('grep bash de la porte 08 rejoue tel quel sur regles.ts : 4 marqueurs', () => {
  const { dossier } = converti();
  const cmd = `grep -ohE "fiabilite: *[^A-Za-z]*[A-Za-z_-]+" regles.ts | grep -oE "[A-Za-z_-]+$" | sort -u | wc -l`;
  const r = spawnSync('bash', ['-c', cmd], { cwd: dossier, encoding: 'utf8' });
  if (r.error) throw new Error(`bash indisponible : ${r.error.message}`);
  egal(r.stdout.trim(), '4', 'wc -l');
});

test('defaut seme : marqueur hors des quatre => marqueurs-inconnus et FAIL', () => {
  const r = seme((s) => s.replace("fiabilite: 'temoignage'", "fiabilite: 'ZZINCONNU'"));
  egal([r.marqueursInconnus, r.verdict], [3, 'FAIL'], 'regle + extra + temoignage manquant');
});

test('defaut seme : fiabilite null lue comme marqueur null par le grep', () => {
  const r = seme((s) => s.replace("fiabilite: 'recoupe'", 'fiabilite: null'));
  egal([r.marqueursInconnus > 0, r.verdict], [true, 'FAIL'], 'null');
});

test('defaut seme : citation de 41 mots => citations-longues 1', () => {
  const r = seme((s) =>
    s.replace(
      "citation: 'the limit is set by the firm'",
      `citation: '${Array(41).fill('mot').join(' ')}'`,
    ),
  );
  egal([r.citationsLongues, r.verdict], [1, 'FAIL'], 'citation');
});

test('defaut seme : releveLe retire => sans-date 1 ; ancre cassee => sans-source 1', () => {
  egal(
    seme((s) => s.replace("releveLe: '2026-01-10'", "releveLe: 'bientot'")).sansDate,
    1,
    'sans-date',
  );
  egal(
    seme((s) => s.replace("ancre: '07-catalogue-fictif.md:4'", "ancre: 'quelque part'")).sansSource,
    1,
    'sans-source',
  );
});

test('defaut seme : verdict change contre le releve copie => non-confronte 1', () => {
  const r = seme((s) =>
    s
      .replace("id: 'R-A2', ", "id: 'R-A2', ")
      .replace(/(id: 'R-A2'.*?verdict: )'identique'/, "$1'different'"),
  );
  egal([r.nonConfronte, r.verdict], [1, 'FAIL'], 'non-confronte');
});

test('regle absente du releve => non-confronte ; firme non lue par le grep => marqueurs-inconnus', () => {
  const { r } = converti((rel) => ({
    ...rel,
    regles: rel.regles.filter((o) => o.id !== 'R-RSQ-04'),
  }));
  egal([r.nonConfronte, r.verdict], [1, 'FAIL'], 'sans releve');
  const s = seme((t) => t.replace("firme: 'the5ers', id: 'R-B2'", "firme : 'the5ers', id: 'R-B2'"));
  egal(s.marqueursInconnus, 0, 'une seule regle hors forme, firme encore lue sur les autres');
  const g = seme((t) => t.split("firme: 'the5ers'").join("firme : 'the5ers'"));
  egal([g.marqueursInconnus, g.verdict], [1, 'FAIL'], 'firme invisible au grep de la porte 08');
});

test('compte par defaut : 371 attendus, un dossier de 9 regles rend FAIL', () => {
  const { dossier } = converti();
  egal(ATTENDU, 371, 'constante');
  egal(verifierDossier(dossier).verdict, 'FAIL', 'verdict');
});

test('determinisme : deux conversions rendent les memes octets (regles.ts, RELEVE.md) ; copie a l octet du releve', () => {
  const e = entrees();
  convertir({ ...e, attendu: N });
  const d = join(e.racine, 'prop-firms');
  const a = [
    readFileSync(join(d, 'regles.ts'), 'utf8'),
    readFileSync(join(d, 'RELEVE.md'), 'utf8'),
  ];
  convertir({ ...e, attendu: N });
  egal(
    [readFileSync(join(d, 'regles.ts'), 'utf8'), readFileSync(join(d, 'RELEVE.md'), 'utf8')],
    a,
    'octets',
  );
  egal(
    readFileSync(join(d, 'officiel-2026-09-19.json'), 'utf8'),
    readFileSync(e.officiel, 'utf8'),
    'copie',
  );
});

test('ecriture TS : apostrophe, barre, retour ligne, cadratin echappe, relecture identique', () => {
  const v = `l'a\\b\nc ${EM} d`;
  const s = chaineTs(v);
  egal(s.includes(EM), false, 'cadratin absent du texte ecrit');
  const r = lireReglesTs(
    ecrireReglesTs(
      [{ firme: 'x', id: 'R-1', titre: v, ancre: 'a.md:1', fiabilite: 'officiel', citation: null }],
      'banc',
    ),
  );
  egal([r[0].titre, r[0].citation, r[0].verdict], [v, null, null], 'aller-retour');
});

test('relecture stricte : contenu executable hors litteral refuse', () => {
  let refuse = false;
  try {
    lireReglesTs(
      '// DEBUT-REGLES\nexport const regles = [ { a: process.exit(9) } ];\n// FIN-REGLES\n',
    );
  } catch {
    refuse = true;
  }
  egal(refuse, true, 'refus');
});

test('CLI : --contrat 0, --temoin 1 et ROUGE, --verifier sans regles.ts 2 et FAIL-AVEUGLE, --verifier sain 0', () => {
  const c = lancer('--contrat');
  egal([c.status, c.stdout.includes('--verifier <dossier prop-firms>')], [0, true], 'contrat');
  const t = lancer('--temoin');
  egal(
    [t.status, t.stdout.startsWith('ROUGE regles-propfirm ')],
    [1, true],
    `temoin (${t.stdout.trim()})`,
  );
  const a = lancer('--verifier', tmp());
  egal([a.status, a.stderr.startsWith('FAIL-AVEUGLE ')], [2, true], 'aveugle');
  const { dossier } = converti();
  const v = lancer('--verifier', dossier);
  egal(
    [v.status, /^regles=9 .* verdict=FAIL$/.test(v.stdout.trim())],
    [0, true],
    'verifier (371 attendus)',
  );
});

test('CLI --convertir : entree absente => code 2', () => {
  const e = entrees();
  const r = lancer(
    '--convertir',
    '--fp',
    join(e.racine, 'absent.md'),
    '--the5ers',
    e.the5ers,
    '--officiel',
    e.officiel,
    '--racine',
    e.racine,
  );
  egal([r.status, r.stderr.startsWith('FAIL-AVEUGLE ')], [2, true], 'code');
});

let ok = 0;
const ko = [];
for (const { nom, fn } of cas) {
  try {
    fn();
    ok++;
  } catch (e) {
    ko.push(`${nom} : ${e.message}`);
  }
}
if (ko.length) {
  process.stdout.write(`KO ${ok}/${cas.length}\n${ko.map((k) => `  - ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${ok}/${cas.length}\n`);
