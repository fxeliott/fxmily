// test/chargeur-pages-lues.test.mjs : bench without framework, no network, no database, no clock (the day is given).
// A module that quotes the written rules of a company is loaded only if each page it quotes was read in the last 30
// days. FICTIVE fixtures in memory (example.com, invented numbers).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Imported as a namespace: a missing function fails its own test instead of killing the bench.
const P = await import('../lib/pages-lues.mjs').catch(() => ({}));

const MOD = 'prop-firms';
const JOUR = Date.parse('2026-06-30T09:00:00Z');
const CARTE = `cours/${MOD}/carte-fictive.md`;
const LISTE = `${MOD}/pages-lues.json`;
const TEXTE =
  'Pages relues le 1er juin 2026.\nhelp.example.com/articles/ suivi du numéro 11111111111111.\nexample.com/regles/ (sans date).';
const PAGES = [
  { adresse: 'help.example.com/articles/11111111111111', lue: '2026-06-22' },
  { adresse: 'example.com/regles/', lue: '2026-06-22' },
];
const depot = (texte, pages) => ({
  [CARTE]: texte,
  ...(pages === undefined
    ? {}
    : { [LISTE]: typeof pages === 'string' ? pages : JSON.stringify(pages) }),
});
const source = (d) => ({ noms: Object.keys(d), lire: (nom) => d[nom] });
const juger = (texte, pages, portee = null, jour = JOUR) =>
  P.refusPagesLues(source(depot(texte, pages)), portee, jour);
const avec = (lue, plus = {}) => [PAGES[0], { ...PAGES[1], lue, ...plus }];

let n = 0;
const ko = [];
function t(nom, fn) {
  n += 1;
  try {
    fn();
  } catch (e) {
    ko.push(`${nom} : ${e.message.split('\n')[0]}`);
  }
}
const eq = (a, b, quoi) => {
  if (JSON.stringify(a) !== JSON.stringify(b))
    throw new Error(`${quoi ?? ''} attendu ${JSON.stringify(b)}, lu ${JSON.stringify(a)}`);
};

t('every page read lately: nothing to refuse', () => eq(juger(TEXTE, PAGES), []));
t('30 days old passes, 31 days old is refused with its address and its date', () => {
  eq(juger(TEXTE, avec('2026-05-31')), []);
  eq(juger(TEXTE, avec('2026-05-30')), [
    `pages-lues ${MOD} page-trop-ancienne example.com/regles/ lue le 2026-05-30 (31 jours)`,
  ]);
});
t('a dated notice does not age, a page of rules does', () => {
  eq(juger(TEXTE, avec('2026-01-01', { publiee: '2024-03-07' })), []);
  eq(juger(TEXTE, avec('2026-01-01', { publiee: 'un jour' })).length, 1);
});
t('a date to come, no date or an unreal date is refused', () => {
  for (const lue of ['2026-07-01', undefined, '2026-02-31', 'hier'])
    eq(juger(TEXTE, avec(lue)), [`pages-lues ${MOD} date-invalide example.com/regles/`], `${lue}`);
});
t('a page quoted by a card and absent from the list is refused, by address and by number', () => {
  eq(juger(TEXTE, [PAGES[0]]), [`pages-lues ${MOD} page-hors-liste example.com/regles`]);
  eq(juger(TEXTE, [PAGES[1]]), [
    `pages-lues ${MOD} page-hors-liste 11111111111111`,
    `pages-lues ${MOD} page-hors-liste help.example.com/articles`,
  ]);
});
t('an address in a comment of the card is not a page shown to a member', () =>
  eq(juger(`${TEXTE}\n<!-- example.com/autre/ -->`, PAGES), []),
);
t('a card that gives a date of reading asks for the list ; a card without one does not', () => {
  eq(juger(TEXTE, undefined), [`pages-lues ${MOD} liste-absente`]);
  eq(juger("Pages d'aide relues le 3 juin 2026.", undefined), [`pages-lues ${MOD} liste-absente`]);
  eq(juger('Voir example.com/article/ pour la source.', undefined), []);
});
t('an unreadable list is refused, never taken for an empty one', () => {
  eq(juger(TEXTE, '{'), [`pages-lues ${MOD} liste-illisible`]);
  eq(juger(TEXTE, '{}'), [`pages-lues ${MOD} liste-illisible`]);
});
t('the load of another module is not stopped by this one', () => {
  eq(juger(TEXTE, avec('2026-01-01'), 'gestion-du-risque'), []);
  eq(juger(TEXTE, avec('2026-01-01'), MOD).length, 1);
});
t(
  'the loader itself calls the check: an old page stops it, a print of the loaded state does not',
  () => {
    const d = mkdtempSync(join(tmpdir(), 'pages-lues-'));
    try {
      mkdirSync(join(d, 'cours', MOD), { recursive: true });
      mkdirSync(join(d, MOD));
      writeFileSync(join(d, CARTE), TEXTE);
      writeFileSync(join(d, LISTE), JSON.stringify(avec('2020-01-01')));
      const jouer = (...a) =>
        spawnSync(
          process.execPath,
          [
            ...process.execArgv,
            fileURLToPath(new URL('../chargeur.mjs', import.meta.url)),
            ...a,
            '--racine',
            d,
            '--sql',
            join(d, 'x.sql'),
          ],
          { encoding: 'utf8' },
        );
      const r = jouer('--module', MOD);
      eq(
        [r.status, /page-trop-ancienne example\.com\/regles\//.test(r.stdout)],
        [1, true],
        'module',
      );
      const e = jouer('--empreinte', MOD);
      eq(/page-trop-ancienne/.test(e.stdout), false, 'empreinte');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  },
);

// A member opens a module long after its load, when he finishes the one before: the last load is judged on that day.
const charge = (portee, lue, mod = MOD) => ({
  portee,
  src: source({
    [`cours/${mod}/carte-fictive.md`]: TEXTE,
    [`${mod}/pages-lues.json`]: JSON.stringify(avec(lue)),
  }),
});
const VIEILLE = `pages-lues ${MOD} page-trop-ancienne example.com/regles/ lue le 2026-01-01 (180 jours)`;
t('served: the last load of a module is judged, never the one it replaced', () => {
  const [avant, apres] = [charge(MOD, '2026-01-01'), charge(MOD, '2026-06-22')];
  eq(P.refusPagesServies([avant], JOUR), [VIEILLE], 'seul');
  eq(P.refusPagesServies([avant, apres], JOUR), [], 'relu puis recharge');
  eq(P.refusPagesServies([apres, avant], JOUR), [VIEILLE], 'le dernier compte');
});
t(
  'served: a load of another module hides nothing ; a load of the whole course replaces all',
  () => {
    const [avant, autre] = [
      charge(MOD, '2026-01-01'),
      charge('autre-module', '2026-06-22', 'autre-module'),
    ];
    eq(P.refusPagesServies([avant, autre], JOUR), [VIEILLE], 'autre module');
    eq(P.refusPagesServies([{ ...avant, portee: null }], JOUR), [VIEILLE], 'tous');
    eq(P.refusPagesServies([avant, charge(null, '2026-06-22')], JOUR), [], 'tous, relu');
    eq(P.refusPagesServies([avant, { ...autre, portee: null }], JOUR), [], 'module retire');
  },
);
t(
  'the loader judges what is served from the journal of the loads, and is never green when blind',
  () => {
    const d = mkdtempSync(join(tmpdir(), 'pages-servies-'));
    try {
      const depotGit = join(d, 'cours');
      const git = (...a) => {
        const conf = ['user.name=banc', 'user.email=banc@exemple.invalid', 'commit.gpgsign=false'];
        const r = spawnSync('git', ['-C', depotGit, ...conf.flatMap((c) => ['-c', c]), ...a], {
          encoding: 'utf8',
        });
        if (r.status !== 0) throw new Error(`git ${a[0]} : ${r.stderr}`);
        return r.stdout.trim();
      };
      mkdirSync(join(depotGit, 'cours', MOD), { recursive: true });
      mkdirSync(join(depotGit, MOD));
      writeFileSync(join(depotGit, CARTE), TEXTE);
      git('init', '-q');
      const version = (lue) => {
        writeFileSync(join(depotGit, LISTE), JSON.stringify(PAGES.map((p) => ({ ...p, lue }))));
        git('add', '-A');
        git('commit', '-q', '-m', 'cours fictif');
        return git('rev-parse', 'HEAD');
      };
      const vieux = version('2020-01-01');
      const frais = version(new Date().toISOString().slice(0, 10));
      const journal = join(d, 'chargements.tsv');
      const jouer = (commits, base = 'fxmily-postgres/fxmily') => {
        const ligne = (c) =>
          `2026-01-01T00:00:00Z\t${c}\t${MOD}\t${'0'.repeat(64)}\t${base}\t${'e'.repeat(40)}\n`;
        if (commits) writeFileSync(journal, commits.map(ligne).join(''));
        return spawnSync(
          process.execPath,
          [
            ...process.execArgv,
            fileURLToPath(new URL('../chargeur.mjs', import.meta.url)),
            '--pages-lues',
            ...(commits ? ['--chargements', journal] : []),
          ],
          {
            encoding: 'utf8',
            env: { ...process.env, PEDAGOGIE_CONTENU: depotGit.replaceAll('\\', '/') },
          },
        );
      };
      // The newest version of the course is up to date ; it is not the one members read.
      const servi = jouer([frais, vieux]);
      eq(
        [servi.status, /page-trop-ancienne example\.com\/regles\//.test(servi.stdout)],
        [1, true],
        `servi ${servi.stdout}${servi.stderr}`,
      );
      const relu = jouer([vieux, frais]);
      eq([relu.status, relu.stdout.trim()], [0, 'PAGES-LUES CHARGEMENTS=2 REFUS=0'], 'relu');
      eq(jouer([vieux], 'fxmily-postgres/repetition').status, 2, 'que des repetitions');
      const sans = jouer(null);
      eq([sans.status, /exige --chargements/.test(sans.stdout)], [2, true], 'sans journal');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  },
);

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
