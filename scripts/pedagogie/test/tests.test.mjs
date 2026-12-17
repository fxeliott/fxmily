// test/tests.test.mjs : banc sans framework de tests.mjs, aucun appel modele, aucun reseau.
// contrat : REGLES §14, section Generateurs. Fixtures FICTIVES sous test/fiches/ (banque-saine.json, banque-fautive.json) ;
// toute ecriture se fait dans un dossier temporaire, jamais sous test/.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seriesSansAbstention, mesurerBanque, fichiersAmorces, itemFictif } from '../tests.mjs';
import { MODULES as SLUGS } from '../fiches.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'tests.mjs');
const FIX = join(ICI, 'fiches');
const lancer = (argv) => spawnSync(process.execPath, [OUTIL, ...argv], { encoding: 'utf8' });
const lireJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const tmp = () => mkdtempSync(join(tmpdir(), 'tests-test-'));
const zero = 'ITEMS 0\nSANS-EXPLICATION 0\nSANS-ANCRE 0\nABSTENTION 0\nSANS-CLAIM 0\n';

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

t('--contrat : code 0, contrat de tests.mjs seul (import de fiches.mjs sans effet de bord)', () => {
  const r = lancer(['--contrat']);
  eq(r.status, 0, 'code');
  vrai(r.stdout.startsWith('tests.mjs'), `premiere ligne : ${r.stdout.split('\n')[0]}`);
  vrai(!r.stdout.includes('fiches.mjs'), 'le contrat de fiches.mjs fuit dans celui de tests.mjs');
  for (const m of ['--verifier', '--amorcer', '--temoin', '--contrat'])
    vrai(r.stdout.includes(m), `mode ${m} absent`);
});

t('--temoin : ROUGE, code 1, les quatre defauts vus', () => {
  const r = lancer(['--temoin']);
  eq(r.status, 1, 'code');
  vrai(/^ROUGE tests defauts-vus=4\/4/.test(r.stdout), `sortie ${r.stdout}`);
});

t('--verifier sur {items: []} : cinq lignes a 0, code 0', () => {
  const d = tmp();
  writeFileSync(join(d, 'vide.json'), '{"items": []}\n');
  const r = lancer(['--verifier', join(d, 'vide.json')]);
  eq([r.status, r.stdout], [0, zero]);
});

t('--verifier sur la banque saine : 0 defaut (controle positif)', () => {
  const r = lancer(['--verifier', join(FIX, 'banque-saine.json')]);
  eq(
    [r.status, r.stdout],
    [0, 'ITEMS 5\nSANS-EXPLICATION 0\nSANS-ANCRE 0\nABSTENTION 0\nSANS-CLAIM 0\n'],
  );
});

t('--verifier sur la banque fautive : chaque famille comptee', () => {
  const r = lancer(['--verifier', join(FIX, 'banque-fautive.json')]);
  eq(
    [r.status, r.stdout],
    [0, 'ITEMS 6\nSANS-EXPLICATION 2\nSANS-ANCRE 2\nABSTENTION 1\nSANS-CLAIM 1\n'],
  );
});

t('series sans abstention : seuil a quatre, series maximales', () => {
  const it = (a) => ({ abstention: a });
  const f = (s) => [...s].map((c) => it(c === 'A'));
  eq(seriesSansAbstention(f('xxx')), 0);
  eq(seriesSansAbstention(f('xxxx')), 1);
  eq(seriesSansAbstention(f('xxxxxxxx')), 1);
  eq(seriesSansAbstention(f('xxxxAxxxxx')), 2);
  eq(seriesSansAbstention(f('xxxAxxxAxxx')), 0);
  eq(mesurerBanque({ items: [null] }), [
    'ITEMS 1',
    'SANS-EXPLICATION 1',
    'SANS-ANCRE 1',
    'ABSTENTION 0',
    'SANS-CLAIM 1',
  ]);
});

t('--amorcer : seize fichiers a leur schema, chaque banque a ITEMS 0', () => {
  const d = tmp();
  const r = lancer(['--amorcer', d]);
  eq(r.status, 0, `code (${r.stderr})`);
  const l = r.stdout.trim().split('\n');
  eq(l.length, 17, 'seize lignes AMORCE plus le total');
  eq(l[16], 'AMORCES 16/16');
  eq(fichiersAmorces().length, 16);
  eq(SLUGS.length, 7, 'sept slugs');
  for (const fam of ['questions', 'tests']) {
    for (const s of SLUGS) {
      const p = join(d, 'banques', fam, `${s}.json`);
      eq(lireJson(p), { items: [] }, p);
      eq(lancer(['--verifier', p]).stdout, zero, `verifier ${fam}/${s}`);
    }
  }
  eq(lireJson(join(d, 'banques', 'remarques-eliott.json')), { remarques: [] });
  eq(lireJson(join(d, 'banques', 'repli-ia.json')), { items: [] });
});

t('--amorcer : un fichier present n est jamais ecrase', () => {
  const d = tmp();
  mkdirSync(join(d, 'banques', 'questions'), { recursive: true });
  const p = join(d, 'banques', 'questions', 'prop-firms.json');
  const garde = readFileSync(join(FIX, 'banque-saine.json'), 'utf8');
  writeFileSync(p, garde);
  const r = lancer(['--amorcer', d]);
  vrai(
    r.stdout.includes('EXISTE banques/questions/prop-firms.json') &&
      r.stdout.includes('AMORCES 15/16'),
    r.stdout,
  );
  eq(readFileSync(p, 'utf8'), garde, 'banque existante modifiee');
  eq(lancer(['--amorcer', d]).stdout.trim().split('\n').pop(), 'AMORCES 0/16', 'seconde passe');
});

t('mesure impossible : code 2 et FAIL-AVEUGLE', () => {
  const d = tmp();
  const a = lancer(['--verifier', join(d, 'absente.json')]);
  eq([a.status, a.stderr.startsWith('FAIL-AVEUGLE')], [2, true], 'banque absente');
  writeFileSync(join(d, 'casse.json'), '{"items": {}}');
  eq(lancer(['--verifier', join(d, 'casse.json')]).status, 2, 'items pas un tableau');
  writeFileSync(join(d, 'illisible.json'), '{items');
  eq(lancer(['--verifier', join(d, 'illisible.json')]).status, 2, 'json illisible');
  eq(lancer(['--amorcer', join(d, 'nulle-part')]).status, 2, 'racine absente');
  eq(lancer([]).status, 2, 'sans mode');
});

t(
  'notions fusionnees : --verifier --racine compte NOTION-INCONNUE (id absent, vide ou retire)',
  () => {
    const r = tmp();
    mkdirSync(join(r, 'notions'));
    const entree = (notionId, statut = 'active') => ({
      notionId,
      libelle: null,
      cadre: 'technique',
      claims: [],
      enonces: [],
      alias: [],
      ancres: [{ debutMs: 0, finMs: 1000 }],
      referenceMinutee: { claimId: '1000000001-c001', debutMs: 0 },
      relations: [],
      statut,
    });
    // le meme notionId dans deux videos du module : une seule notion a la lecture
    for (const v of ['1000000001', '1000000009'])
      writeFileSync(
        join(r, 'notions', `${v}.json`),
        JSON.stringify({
          videoId: v,
          module: 'comprehension-de-marche',
          produitPar: 'fictif',
          ecartes: [],
          notions: [
            entree('comprehension-de-marche.biais-directeur'),
            entree('comprehension-de-marche.zone-retiree', 'retiree'),
          ],
        }),
      );
    const b = join(r, 'banque.json');
    writeFileSync(
      b,
      JSON.stringify({
        items: [
          itemFictif(1, { notionId: 'comprehension-de-marche.biais-directeur' }),
          itemFictif(2, { notionId: 'comprehension-de-marche.zone-retiree' }),
          itemFictif(3, { notionId: 'comprehension-de-marche.absente' }),
          itemFictif(4, { notionId: '' }),
        ],
      }),
    );
    const cinq = 'ITEMS 4\nSANS-EXPLICATION 0\nSANS-ANCRE 0\nABSTENTION 1\nSANS-CLAIM 0\n';
    const a = lancer(['--verifier', b, '--racine', r]);
    eq([a.status, a.stdout], [0, `${cinq}NOTION-INCONNUE 3\n`], a.stderr);
    eq(lancer(['--verifier', b]).stdout, cinq, 'sans --racine : les cinq lignes seules');
    eq(lancer(['--verifier', b, '--racine', tmp()]).status, 2, 'notions/ absent');
  },
);

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
