// test/couverture-cours.test.mjs : banc sans framework de couverture-cours.mjs, aucun appel modele, aucun reseau.
// contrat : REGLES §14, section Generateurs. Fixtures FICTIVES sous test/ (id 1000000001, texte invente) ; les cartes
// fabriquees ici s'ecrivent dans un dossier temporaire : le banc n'ecrit jamais sous test/.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Aveugle,
  IMMERSIFS,
  INTERACTIFS,
  SEUILS,
  blocs,
  citations,
  exemplesTravailles,
  filtrerCarte,
  frontmatter,
  fusionnerCitations,
  lireExemptions,
  lireHorsCours,
  mesurerCours,
  mesurerModule,
  mesurerModuleChapitres,
  motsVisibles,
  paragraphesMinutes,
  partitionChapitres,
  recouvrement,
  refusFront,
  resoudreNorm,
} from '../couverture-cours.mjs';
import { mots, ngrams } from '../lib/commun.mjs';

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'couverture-cours.mjs');
const ID = '1000000001';
const MIN = join(ICI, `${ID}.minutes.md`);
const NORM = join(ICI, `${ID}.norm.md`);
const lancer = (argv) => spawnSync(process.execPath, [OUTIL, ...argv], { encoding: 'utf8' });
const carte = (nom) => join(ICI, `cours-${nom}.md`);
const texte = (p) => readFileSync(p, 'utf8');
const mesurer = (nom) =>
  mesurerCours({ cours: texte(carte(nom)), minutes: texte(MIN), transcript: texte(NORM) });
const tmp = () => mkdtempSync(join(tmpdir(), 'couverture-test-'));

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
const leve = (fn, m) => {
  try {
    fn();
  } catch (e) {
    if (e instanceof Aveugle) return;
    throw new Error(`${m} : leve ${e.constructor.name} ${e.message}`);
  }
  throw new Error(`${m} : aucune levee`);
};
const MOTIF = (sortie) =>
  sortie
    .split('\n')
    .filter((l) => l.startsWith('MOTIF '))
    .map((l) => l.split(' ')[1]);

t('--contrat : code 0, les modes et les sept nombres nommes', () => {
  const r = lancer(['--contrat']);
  eq(r.status, 0, 'code');
  for (const m of [
    '--cours',
    '--module',
    '--corpus',
    '--temoin',
    'couverture',
    'recouvrement',
    'texte-visible',
    'part-citations',
    'interactifs',
    'immersifs',
  ]) {
    vrai(r.stdout.includes(m), `${m} absent du contrat`);
  }
});

t('--temoin : ROUGE, code 1, motif recouvrement', () => {
  const r = lancer(['--temoin']);
  eq(r.status, 1, 'code');
  vrai(/^ROUGE couverture-cours \S*recouvrement/.test(r.stdout), `sortie ${r.stdout}`);
});

t('seuils : constantes gelees, valeurs de REGLES §8 quinquies', () => {
  eq(SEUILS, {
    couvertureMin: 80,
    recouvrementMax: 10,
    texteVisibleMax: 45,
    citationMax: 40,
    partCitationsMax: 8,
    interactifsMin: 1,
    immersifsMin: 0.5,
    motsHorsVideoMax: 450,
    exempleMotsMax: 80,
    exemplesParModuleMax: 2,
    approfondirMax: 50,
  });
  vrai(Object.isFrozen(SEUILS), 'SEUILS non gele');
});

t('carte complement : PASS, couverture 100, citation la plus longue 4 mots', () => {
  const r = mesurer('complement');
  eq(
    [r.verdict, r.couverture, r.citationMax, r.interactifs, r.immersifs, r.motifs],
    ['PASS', 100, 4, 1, 1, []],
  );
  vrai(
    r.recouvrement === 0 && r.texteVisible < 45 && r.partCitations <= 8,
    `mesure ${JSON.stringify(r)}`,
  );
});

t('carte recopie : FAIL sur recouvrement ET texte-visible, jamais sur la couverture', () => {
  const r = mesurer('recopie');
  eq(r.verdict, 'FAIL');
  eq(
    r.motifs.map((m) => m.split(' ')[0]),
    ['recouvrement', 'texte-visible'],
  );
  vrai(r.recouvrement > 60, `recouvrement ${r.recouvrement}`);
});

t('carte sans citation ni ancre : FAIL sur la couverture seule (0 paragraphe sur 5)', () => {
  const r = mesurer('sans-citation');
  eq(
    [r.verdict, r.couverts, r.paragraphes, r.motifs.map((m) => m.split(' ')[0])],
    ['FAIL', 0, 5, ['couverture']],
  );
});

t('carte sans bloc interactif : FAIL sur interactifs seul', () => {
  const r = mesurer('sans-interaction');
  eq(
    [r.verdict, r.interactifs, r.motifs.map((m) => m.split(' ')[0])],
    ['FAIL', 0, ['interactifs']],
  );
});

t('citation de 41 mots : FAIL citations (41 > 40) et part-citations', () => {
  const r = mesurer('citation-41-mots');
  eq([r.citationMax, r.motifs.map((m) => m.split(' ')[0])], [41, ['citations', 'part-citations']]);
});

t('limite exacte : une citation de 40 mots passe le seuil de longueur', () => {
  const c = texte(carte('citation-41-mots')).replace('« avant ', '« ');
  const r = mesurerCours({ cours: c, minutes: texte(MIN), transcript: texte(NORM) });
  eq(r.citationMax, 40);
  vrai(!r.motifs.some((m) => m.startsWith('citations ')), `motifs ${r.motifs}`);
});

t('ancre d une AUTRE video : ne couvre rien', () => {
  const c = texte(carte('complement')).replaceAll(`[${ID} `, '[2000000002 ');
  const r = mesurerCours({ cours: c, minutes: texte(MIN), transcript: texte(NORM) });
  eq([r.couverts, r.verdict], [0, 'FAIL']);
});

t(
  'ancre avant le premier paragraphe ou apres le dernier : rattachee au bon paragraphe, jamais hors bornes',
  () => {
    const base =
      '---\nvideoId: 1000000001\n---\n\nune carte ecrite de zero pour ce banc qui parle seulement de sa propre semaine de travail\n\n::: exercice\nx\n:::\n';
    const r = mesurerCours({
      cours: `${base}[${ID} 59:00] et [${ID} 00:00]\n`,
      minutes: texte(MIN),
      transcript: texte(NORM),
    });
    eq([r.couverts, r.paragraphes], [2, 5]);
  },
);

t('entrees vides ou sans paragraphe minute : Aveugle, jamais 0/0 en vert', () => {
  leve(
    () => mesurerCours({ cours: '', minutes: texte(MIN), transcript: texte(NORM) }),
    'carte vide',
  );
  leve(
    () =>
      mesurerCours({ cours: texte(carte('complement')), minutes: '  ', transcript: texte(NORM) }),
    'minutes vides',
  );
  leve(
    () => mesurerCours({ cours: texte(carte('complement')), minutes: texte(MIN), transcript: '' }),
    'transcript vide',
  );
  leve(
    () =>
      mesurerCours({
        cours: texte(carte('complement')),
        minutes: 'pas de temps ici',
        transcript: texte(NORM),
      }),
    'aucun paragraphe',
  );
  leve(
    () =>
      mesurerCours({
        cours: '---\nvideoId: 1\n---\ncourt',
        minutes: texte(MIN),
        transcript: texte(NORM),
      }),
    'aucun 12-gramme',
  );
});

t('fonctions pures : frontmatter, blocs, citations, mots visibles', () => {
  eq(frontmatter('---\nvideoId: "42"\nx: y\n---\ncorps').champs, { videoId: '42', x: 'y' });
  eq(frontmatter('sans entete').champs, {});
  eq(blocs('::: schema\n:::\n  ::: exercice-court a=b\n:::\n::: schema\n'), {
    schema: 2,
    'exercice-court': 1,
  });
  eq(
    citations(`[${ID} 01:02] « un deux trois »\n[${ID} 1:02:03] «quatre»`).map((c) => [
      c.temps,
      c.mots,
    ]),
    [
      ['01:02', 3],
      ['1:02:03', 1],
    ],
  );
  eq(motsVisibles(`---\na: b\n---\n<!-- cache -->\n::: schema\n[${ID} 00:10] mot`), ['mot']);
});

t('recouvrement : des 12-grammes exactement (12 mots = 1 gramme, 11 mots = Aveugle)', () => {
  const douze = mots(texte(NORM)).slice(0, 12).join(' ');
  const ref = ngrams(mots(texte(NORM)), 12);
  eq(recouvrement(douze, ref), { pct: 100, communs: 1, grammes: 1 });
  leve(() => recouvrement(mots(douze).slice(0, 11).join(' '), ref), 'onze mots');
});

t('types de blocs : listes exactes, et chaque type interactif compte seul', () => {
  eq(INTERACTIFS, ['exercice-court', 'question-libre', 'auto-eval', 'checklist', 'exercice']);
  eq(IMMERSIFS, ['schema', 'capture', 'graphique']);
  for (const type of INTERACTIFS) eq(mesurerModule([`::: ${type}\n`]).interactifs, 1, type);
  for (const type of IMMERSIFS) eq(mesurerModule([`::: ${type}\n`]).immersifs, 1, type);
  eq(
    mesurerModule(['::: citation\n::: definition\n::: pourquoi\n']).interactifs,
    0,
    'blocs non interactifs',
  );
});

t('module : planchers interactifs et immersifs, PASS puis FAIL', () => {
  const ok = mesurerModule([texte(carte('complement')), texte(carte('sans-citation'))]);
  eq([ok.cartes, ok.interactifs, ok.immersifs, ok.motifs], [2, 1, 1, []]);
  const juste = mesurerModule([
    texte(carte('complement')),
    texte(carte('sans-citation')),
    '::: exercice\n',
    '::: exercice\n',
  ]);
  eq([juste.immersifs, juste.motifs], [0.5, []], 'limite exacte 2 blocs sur 4 cartes');
  const ko2 = mesurerModule([
    texte(carte('complement')),
    texte(carte('sans-interaction')),
    '# rien\n',
    '# rien\n',
    '# rien\n',
  ]);
  eq(
    ko2.motifs.map((m) => m.split(' ')[0]),
    ['interactifs', 'immersifs'],
  );
  leve(() => mesurerModule([]), 'module vide');
});

t('CLI --cours --norm : resout par le videoId, PASS rc 0 ; FAIL rc 0 avec MOTIF sur stderr', () => {
  const ok = lancer(['--cours', carte('complement'), '--norm', ICI]);
  eq([ok.status, ok.stdout.trim().split(' ').pop()], [0, 'verdict=PASS']);
  vrai(
    /^couverture=\S+ recouvrement=\S+ texte-visible=\S+ citations=\d+ part-citations=\S+ interactifs=\S+ immersifs=\S+ verdict=/.test(
      ok.stdout,
    ),
    `ordre ${ok.stdout}`,
  );
  const ko2 = lancer(['--cours', carte('recopie'), '--norm', ICI]);
  eq([ko2.status, MOTIF(ko2.stderr)], [0, ['recouvrement', 'texte-visible']]);
});

t('CLI --cours --minutes --transcript : entrees explicites equivalentes', () => {
  const a = lancer(['--cours', carte('complement'), '--norm', ICI]).stdout;
  const b = lancer(['--cours', carte('complement'), '--minutes', MIN, '--transcript', NORM]).stdout;
  eq(b, a);
});

t('CLI : carte absente, videoId absent, norm introuvable, usage : FAIL-AVEUGLE code 2', () => {
  const d = tmp();
  const sansId = join(d, 'sans-id.md');
  // Fin de ligne CRLF ou LF : un clone Windows (core.autocrlf) rend la fixture en CRLF.
  writeFileSync(sansId, texte(carte('complement')).replace(/videoId: \d+\r?\n/, ''), 'utf8');
  for (const argv of [
    ['--cours', join(d, 'absente.md'), '--norm', ICI],
    ['--cours', sansId, '--norm', ICI],
    ['--cours', carte('complement'), '--norm', d],
    ['--cours', carte('complement')],
    [],
  ]) {
    const r = lancer(argv);
    eq(r.status, 2, argv.join(' '));
    vrai(r.stderr.includes('FAIL-AVEUGLE'), `stderr ${r.stderr}`);
  }
});

t(
  'CLI --module : cartes du premier niveau, cartes-vertes avec --norm, --sans-video n exige que les planchers',
  () => {
    const d = tmp();
    for (const nom of ['complement', 'sans-citation'])
      copyFileSync(carte(nom), join(d, `${nom}.md`));
    mkdirSync(join(d, 'sous'));
    writeFileSync(join(d, 'sous', 'ignoree.md'), '# rien\n', 'utf8');
    // L1b, step 11 (Q8): --sans-video only for a module that serves no video, so these cards name none.
    const dsv = tmp();
    for (const nom of ['complement', 'sans-citation'])
      writeFileSync(
        join(dsv, `${nom}.md`),
        texte(carte(nom)).replace(/videoId: \d+\r?\n/, 'videoId: null\n'),
        'utf8',
      );
    const sv = lancer(['--module', dsv, '--sans-video']);
    eq([sv.status, sv.stdout.trim()], [0, 'cartes=2 interactifs=1 immersifs=1 verdict=PASS']);
    const nv = lancer(['--module', d, '--norm', ICI]);
    eq(
      [nv.status, nv.stdout.trim()],
      [0, 'cartes=2 interactifs=1 immersifs=1 cartes-vertes=1 verdict=FAIL'],
    );
    vrai(nv.stderr.includes('MOTIF carte sans-citation.md couverture'), `stderr ${nv.stderr}`);
    // --sans-video ajoute : sans lui, le code 2 viendrait de M5-16 et non du dossier vide que ce cas vise.
    const vide = lancer(['--module', tmp(), '--sans-video']);
    eq(vide.status, 2, 'dossier sans carte');
    vrai(vide.stderr.includes('dossier sans carte'), `stderr ${vide.stderr}`);
  },
);

t(
  'L1b 11 : --sans-video refuse pour un module dont une carte nomme sa video, FAIL-AVEUGLE code 2',
  () => {
    const d = tmp();
    copyFileSync(carte('complement'), join(d, 'complement.md'));
    const r = lancer(['--module', d, '--sans-video']);
    eq([r.status, r.stdout], [2, ''], 'code et stdout');
    vrai(
      ['FAIL-AVEUGLE', '--sans-video', 'complement.md'].every((s) => r.stderr.includes(s)),
      'stderr ' + r.stderr,
    );
  },
);

t('L1b 11 : un paragraphe minute appartient a un seul chapitre (mutant 11a)', () => {
  const p = partitionChapitres(
    [0, 50000, 100000, 150000, 200000],
    [
      { index: 1, debutMs: 0, finMs: 95000 },
      { index: 2, debutMs: 95000, finMs: 250000 },
    ],
  );
  const vus = [...p.parChapitre.values()].flatMap((e) => [...e]);
  eq([vus.length, new Set(vus).size, p.assignes, p.paragraphes], [5, 5, 5, 5], 'comptes');
  eq(
    [[...p.parChapitre.get(1)], [...p.parChapitre.get(2)]],
    [
      [0, 1],
      [2, 3, 4],
    ],
    'chapitres',
  );
});

t('L1b 11 : --sans-video refuse aussi un module mixte, la carte a video en second', () => {
  const d = tmp();
  writeFileSync(
    join(d, 'a.md'),
    texte(carte('complement')).replace(/videoId: \d+\r?\n/, 'videoId: null\n'),
    'utf8',
  );
  copyFileSync(carte('complement'), join(d, 'b.md'));
  copyFileSync(join(d, 'a.md'), join(d, 'c.md'));
  const r = lancer(['--module', d, '--sans-video']);
  eq([r.status, r.stdout], [2, ''], 'code et stdout');
  vrai(r.stderr.includes('b.md'), 'stderr ' + r.stderr);
});

t(
  'L1b 11 : une minute en commentaire n est un paragraphe ni pour la couverture ni pour les chapitres',
  () => {
    const minutes =
      '[00:00] un deux trois\n\n<!--\n[00:30] cache\n-->\n\n[00:50] quatre cinq six\n';
    const cours =
      '---\nvideoId: ' +
      ID +
      '\n---\n\nRegarde [' +
      ID +
      ' 00:10] et [' +
      ID +
      ' 00:55].\n\n::: checklist\n- un point\n:::\n';
    const m = mesurerCours({ cours, minutes, transcript: 'un deux trois quatre cinq six', id: ID });
    eq([m.paragraphes, m.couverts, paragraphesMinutes(minutes).length], [2, 2, 2], 'paragraphes');
  },
);

t(
  'M5-16 : --module sans --norm ni --sans-video => FAIL-AVEUGLE code 2, aucune ligne de verdict',
  () => {
    const d = tmp();
    copyFileSync(carte('complement'), join(d, 'complement.md'));
    const r = lancer(['--module', d]);
    eq([r.status, r.stdout], [2, ''], 'code et stdout');
    vrai(/FAIL-AVEUGLE .*--norm.*--sans-video/.test(r.stderr), `stderr ${r.stderr}`);
  },
);

t('M5-11 : un commentaire HTML ne porte ni ancre, ni citation, ni bloc', () => {
  const debuts = [...texte(MIN).matchAll(/^\[(\d{1,2}:\d{2}(?::\d{2})?)\]/gm)].map((m) => m[1]);
  vrai(debuts.length >= 2, 'fixture minutes sans paragraphe');
  const base = `---\nvideoId: ${ID}\n---\n\nune carte inventee qui parle de son propre sujet sans rien reprendre de la video du jour\n`;
  const cache = `<!--\n${debuts.map((d) => `[${ID} ${d}]`).join(' ')}\n[${ID} ${debuts[0]}] « un deux trois quatre »\n::: exercice\n::: schema\n-->\n`;
  const m = (c) => mesurerCours({ cours: c, minutes: texte(MIN), transcript: texte(NORM) });
  const a = m(base);
  const b = m(base + cache);
  eq(
    [b.couverture, b.citationMax, b.partCitations, b.interactifs, b.immersifs, b.verdict],
    [a.couverture, a.citationMax, a.partCitations, a.interactifs, a.immersifs, 'FAIL'],
    'avec commentaire',
  );
  eq([a.couverture, a.interactifs], [0, 0], 'base');
  eq(blocs(`<!-- ::: exercice -->\n<!--\n::: schema\n-->\n::: capture\n`), { capture: 1 }, 'blocs');
  eq(citations(`<!-- [${ID} 00:10] « cache » -->`), [], 'citations');
  eq(mesurerModule([`<!--\n::: exercice\n-->\n`]).interactifs, 0, 'module');
});

t(
  'M5-18 : les citations de meme ancre se fusionnent avant la plus longue (contigues ou non)',
  () => {
    const dix = (p) => Array.from({ length: 10 }, (_, i) => `${p}${i}`).join(' ');
    const c30 = (p) => `« ${dix(p)} ${dix(p + 'b')} ${dix(p + 'c')} »`;
    const A = `[${ID} 00:10]`;
    eq(
      fusionnerCitations(citations(`${A} ${c30('a')} ${A} ${c30('b')}`)).map((g) => g.mots),
      [60],
      'contigues',
    );
    eq(
      fusionnerCitations(citations(`${A} ${c30('a')} puis ${A} ${c30('b')}`)).map((g) => g.mots),
      [60],
      'un mot entre',
    );
    eq(
      fusionnerCitations(
        citations(`${A} ${c30('a')}\n\n[${ID} 00:40] « autre »\n\n[${ID} 0:10] ${c30('b')}`),
      ).map((g) => g.mots),
      [60, 1],
      'autre ancre intercalee, meme seconde ecrite autrement',
    );
    eq(
      fusionnerCitations(citations(`${A} ${c30('a')} [${ID} 00:11] ${c30('b')}`)).map(
        (g) => g.mots,
      ),
      [30, 30],
      'ancres distinctes',
    );
    const r = mesurerCours({
      // ancre 59:58 : absente de la carte fixture (00:10 y porte deja une citation, qui se fusionnerait aussi)
      cours: `${texte(carte('complement'))}\n[${ID} 59:58] ${c30('a')}\n[${ID} 59:58] ${c30('b')}\n`,
      minutes: texte(MIN),
      transcript: texte(NORM),
    });
    eq([r.citationMax, r.motifs.some((x) => x.startsWith('citations 60'))], [60, true], 'mesure');
  },
);

t('CLI --corpus --journal : recopie vue, texte propre a 0', () => {
  const d = tmp();
  const j = join(d, 'journal.md');
  writeFileSync(j, texte(NORM).split('\n').slice(0, 3).join('\n'), 'utf8');
  const r = lancer(['--corpus', ICI, '--journal', j]);
  eq(r.status, 0);
  vrai(
    /^recouvrement=100\.0 communs=\d+ grammes=\d+ fichiers=1$/.test(r.stdout.trim()),
    `sortie ${r.stdout}`,
  );
  writeFileSync(
    j,
    'un journal ecrit de zero qui ne reprend aucune phrase de la video et qui parle seulement de sa propre semaine de travail',
    'utf8',
  );
  eq(lancer(['--corpus', ICI, '--journal', j]).stdout.trim().split(' ')[0], 'recouvrement=0.0');
  eq(lancer(['--corpus', tmp(), '--journal', j]).status, 2, 'aucun norm');
});

t('resoudreNorm : racine puis corpus/norm, sinon null', () => {
  eq(resoudreNorm(ICI, ID), { minutes: MIN, transcript: NORM });
  const d = tmp();
  mkdirSync(join(d, 'corpus', 'norm'), { recursive: true });
  copyFileSync(MIN, join(d, 'corpus', 'norm', `${ID}.minutes.md`));
  copyFileSync(NORM, join(d, 'corpus', 'norm', `${ID}.norm.md`));
  eq(resoudreNorm(d, ID).minutes, join(d, 'corpus', 'norm', `${ID}.minutes.md`));
  eq(resoudreNorm(d, '2000000002'), null);
});

// ---- Une carte par chapitre. Chapitres FICTIFS sur les cinq
// paragraphes de la fixture (00:00, 00:50, 01:40, 02:30, 03:20) : chapitre 1 = [0, 95 s[, chapitre 2 = [95 s, 250 s[.
const CH = {
  videoId: ID,
  chapitres: [
    { index: 1, debutMs: 0, finMs: 95000 },
    { index: 2, debutMs: 95000, finMs: 250000 },
  ],
};
const phrase =
  'Ici tu notes ce que tu regardes avant de toucher au graphique, puis tu compares avec ta feuille du jour.';
// The front-matter of the app: seven keys, a fictive notion, an objective of OBJECTIFS of its module.
const frontCh = (videoId, chapitre, nom = 'carte-fictive') =>
  `---\nmodule: independance-education\ncarte: ${nom}\nvideoId: ${videoId}\npremiereDuModule: false\nnotions: [fictif.feuille-du-matin]\nobjectif: independance-education.rediger-sa-reunion-du-matin\nchapitre: ${chapitre}\n---\n`;
const carteCh = (chapitre, ancres, bloc = 'checklist') =>
  `${frontCh(ID, chapitre)}\n${ancres.map((a) => `Regarde [${ID} ${a}] : ${phrase}`).join('\n\n')}\n\n::: ${bloc}\n- un point que tu verifies seul\n:::\n\n::: schema id=fictif\n:::\n`;
const moduleCh = (cartes, chapitres = CH) =>
  mesurerModuleChapitres({
    cartes: cartes.map((texte, i) => ({ nom: `c${i + 1}.md`, texte })),
    minutes: texte(MIN),
    transcript: texte(NORM),
    chapitres: JSON.stringify(chapitres),
  });

t('paragraphesMinutes : cinq paragraphes, debuts en ms, texte sans commentaire', () => {
  const p = paragraphesMinutes(texte(MIN));
  eq(
    p.map((x) => x.debutMs),
    [0, 50000, 100000, 150000, 200000],
  );
  vrai(
    p.every((x) => x.texte.trim().length > 0 && !x.texte.includes('<!--')),
    'texte vide ou commentaire',
  );
});

t('partitionChapitres : partition pleine 5/5, sans trou ni doublon', () => {
  const r = partitionChapitres([0, 50000, 100000, 150000, 200000], CH.chapitres);
  eq([r.assignes, r.paragraphes, r.trous, r.doublons], [5, 5, [], []]);
  eq([...r.parChapitre.get(1)], [0, 1]);
  eq([...r.parChapitre.get(2)], [2, 3, 4]);
});

t(
  'partitionChapitres : un ecart de moins d une seconde entre deux chapitres ne cree pas de trou',
  () => {
    const r = partitionChapitres(
      [0, 94500, 95100],
      [
        { index: 1, debutMs: 0, finMs: 94000 },
        { index: 2, debutMs: 95000, finMs: 250000 },
      ],
    );
    eq([r.trous, [...r.parChapitre.get(1)], [...r.parChapitre.get(2)]], [[], [0, 1], [2]]);
  },
);

t(
  'partitionChapitres : trou avant le premier chapitre et apres le dernier, doublons nommes',
  () => {
    const r = partitionChapitres(
      [0, 100000, 300000],
      [
        { index: 1, debutMs: 50000, finMs: 150000 },
        { index: 2, debutMs: 140000, finMs: 250000 },
        { index: 2, debutMs: 260000, finMs: 270000 },
      ],
    );
    eq(r.trous, [0, 2]);
    eq(r.doublons, ['index 2 repete', 'chapitre 1 chevauche 2']);
  },
);

t('une carte par chapitre, chacune couvrant son chapitre : PASS, partition 5/5', () => {
  const r = moduleCh([carteCh(1, ['00:10', '00:55']), carteCh(2, ['01:45', '02:35', '03:25'])]);
  eq([r.motifs, r.vertes, r.assignes, r.paragraphes, r.chapitres], [[], 2, 5, 5, 2]);
});

t('une carte qui porte tout et une carte vide : rouge, la vide nommee', () => {
  const r = moduleCh([carteCh(1, ['00:10', '00:55', '01:45', '02:35', '03:25']), carteCh(2, [])]);
  vrai(
    r.motifs.some((m) => m.startsWith('carte c2.md couverture 0.0')),
    r.motifs.join(' | '),
  );
  vrai(
    !r.motifs.some((m) => m.startsWith('carte c1.md couverture')),
    'la carte pleine couvre son chapitre',
  );
});

t('les ancres d un autre chapitre ne couvrent jamais le sien', () => {
  const r = moduleCh([
    carteCh(1, ['01:45', '02:35', '03:25']),
    carteCh(2, ['01:45', '02:35', '03:25']),
  ]);
  vrai(
    r.motifs.some((m) => m.startsWith('carte c1.md couverture 0.0')),
    r.motifs.join(' | '),
  );
});

t('une carte clairsemee (1 paragraphe sur 3 de son chapitre) est rouge', () => {
  const r = moduleCh([carteCh(1, ['00:10', '00:55']), carteCh(2, ['01:45'])]);
  vrai(
    r.motifs.some((m) => m.startsWith('carte c2.md couverture 33.3')),
    r.motifs.join(' | '),
  );
});

t('chapitre sans carte, chapitre nomme deux fois, chapitre inconnu : rouges nommes', () => {
  const a = moduleCh([carteCh(1, ['00:10', '00:55'])]);
  vrai(a.motifs.includes('chapitre 2 sans carte'), a.motifs.join(' | '));
  const b = moduleCh([carteCh(1, ['00:10', '00:55']), carteCh(1, ['00:10', '00:55'])]);
  vrai(b.motifs.includes('chapitre 1 nomme par 2 cartes'), b.motifs.join(' | '));
  const c = moduleCh([carteCh(1, ['00:10', '00:55']), carteCh(9, ['01:45', '02:35', '03:25'])]);
  vrai(c.motifs.includes('carte c2.md chapitre 9 inconnu'), c.motifs.join(' | '));
});

t('une carte d une autre video que ses chapitres est rouge, meme ancree sur la bonne', () => {
  const autre = carteCh(2, ['01:45', '02:35', '03:25']).replace(
    `videoId: ${ID}`,
    'videoId: 2000000002',
  );
  const r = moduleCh([carteCh(1, ['00:10', '00:55']), autre]);
  vrai(r.motifs.includes(`carte c2.md videoId 2000000002 au lieu de ${ID}`), r.motifs.join(' | '));
});

t('chapitres qui se chevauchent : rouge par la partition', () => {
  const ch = {
    videoId: ID,
    chapitres: [
      { index: 1, debutMs: 0, finMs: 120000 },
      { index: 2, debutMs: 95000, finMs: 250000 },
    ],
  };
  const r = moduleCh([carteCh(1, ['00:10', '00:55']), carteCh(2, ['01:45', '02:35', '03:25'])], ch);
  vrai(r.motifs.includes('partition chapitre 1 chevauche 2'), r.motifs.join(' | '));
});

t('texte visible mesure sur les mots du SEUL chapitre', () => {
  const long = carteCh(1, ['00:10', '00:55']).replace(phrase, `${phrase} `.repeat(4));
  const r = moduleCh([long, carteCh(2, ['01:45', '02:35', '03:25'])]);
  vrai(
    r.motifs.some((m) => m.startsWith('carte c1.md') && m.includes('texte-visible')),
    r.motifs.join(' | '),
  );
  const seul = mesurerCours({ cours: long, minutes: texte(MIN), transcript: texte(NORM) });
  vrai(
    !seul.motifs.some((m) => m.startsWith('texte-visible')),
    'mesure video entiere : la meme carte passe',
  );
});

t('--chapitres : ligne du module, et les refus aveugles', () => {
  const d = tmp();
  writeFileSync(join(d, 'a.md'), carteCh(1, ['00:10', '00:55']), 'utf8');
  writeFileSync(join(d, 'b.md'), carteCh(2, ['01:45', '02:35', '03:25']), 'utf8');
  const cj = join(tmp(), 'chapitres.json');
  writeFileSync(cj, JSON.stringify(CH), 'utf8');
  const ok = lancer(['--module', d, '--norm', ICI, '--chapitres', cj]);
  eq(
    [ok.status, ok.stdout.trim()],
    [
      0,
      'cartes=2 chapitres=2 partition=5/5 interactifs=1 immersifs=1 cartes-vertes=2 verdict=PASS',
    ],
  );
  eq(lancer(['--module', d, '--chapitres', cj]).status, 2, 'sans --norm');
  eq(
    lancer(['--module', d, '--norm', ICI, '--sans-video', '--chapitres', cj]).status,
    2,
    'avec --sans-video',
  );
  const sansId = join(tmp(), 'c.json');
  writeFileSync(sansId, JSON.stringify({ chapitres: CH.chapitres }), 'utf8');
  eq(lancer(['--module', d, '--norm', ICI, '--chapitres', sansId]).status, 2, 'sans videoId');
  const casse = join(tmp(), 'd.json');
  writeFileSync(casse, '{ pas du json', 'utf8');
  eq(lancer(['--module', d, '--norm', ICI, '--chapitres', casse]).status, 2, 'json illisible');
});

// ---- La grammaire de l'app, la regle hors video, le budget des exemples, le filtre. Textes
// FICTIFS ecrits pour ce banc ; aucune phrase d'une carte reelle.

t('D5 grammaire : une carte que l app refuserait n est pas mesuree (FAIL-AVEUGLE code 2)', () => {
  const base = texte(carte('complement'));
  eq(refusFront(base), null, 'fixture lue par l app');
  eq(refusFront(base.replace(/videoId: \d+/, 'videoId: null')), null, 'videoId null lu');
  const cas = {
    'front-matter-unknown-key': base.replace(
      /chapitre: 1(\r?\n)/,
      'chapitre: 1$1debut: 00:00:00$1',
    ),
    'front-matter-malformed': base.replace(/notions: \[([^\]]*)\]/, 'notions: $1'),
    schema: base.replace(/objectif: \S+/, 'objectif: independance-education.objectif-absent'),
    'front-matter-incomplete': base.replace(/objectif: \S+\r?\n/, ''),
  };
  for (const [raison, t2] of Object.entries(cas)) {
    eq(refusFront(t2), raison, raison);
    const d = tmp();
    writeFileSync(join(d, 'c.md'), t2, 'utf8');
    for (const argv of [
      ['--cours', join(d, 'c.md'), '--norm', ICI],
      ['--module', d, '--norm', ICI],
      ['--module', d, '--sans-video'],
    ]) {
      const r = lancer(argv);
      eq([r.status, r.stdout], [2, ''], `${raison} ${argv[0]}`);
      vrai(r.stderr.includes(`front-matter refuse par l'app (${raison})`), `stderr ${r.stderr}`);
    }
  }
});

const sansVideo = (rang, plus = 0) =>
  `${frontCh('null', rang, `sans-video-${rang}`)}\nUne carte inventee pour ce banc, qui juge un discours avec sa propre grille de lecture.\n${'pomme '.repeat(plus)}\n\n::: checklist\n- un point que tu verifies seul\n:::\n`;
const deuxChapitres = () => [
  carteCh(1, ['00:10', '00:55']),
  carteCh(2, ['01:45', '02:35', '03:25']),
];

t(
  'D5 hors video : une carte sans video est mesuree par sa regle, verte, et ne nomme aucun chapitre',
  () => {
    const r = moduleCh([...deuxChapitres(), sansVideo(1)]);
    eq([r.motifs, r.vertes, r.cartes], [[], 3, 3]);
    const oubli = moduleCh([carteCh(1, ['00:10', '00:55']), sansVideo(1)]);
    vrai(oubli.motifs.includes('chapitre 2 sans carte'), oubli.motifs.join(' | '));
    const trou = moduleCh([...deuxChapitres(), sansVideo(1), sansVideo(3)]);
    vrai(
      trou.motifs.includes('cartes sans video rangs 1,3 au lieu de 1 a 2'),
      trou.motifs.join(' | '),
    );
  },
);

t('D5 hors video : 450 mots visibles passent, 451 sont rouges', () => {
  const n0 = motsVisibles(sansVideo(1)).length;
  eq(motsVisibles(sansVideo(1, 450 - n0)).length, 450, 'calibrage');
  eq(moduleCh([...deuxChapitres(), sansVideo(1, 450 - n0)]).motifs, [], '450');
  const r = moduleCh([...deuxChapitres(), sansVideo(1, 451 - n0)]);
  vrai(r.motifs.includes('carte c3.md mots-visibles 451 <=450'), r.motifs.join(' | '));
  eq(r.vertes, 2, '451 non verte');
});

const exemple = (plus = 0) =>
  `::: exercice etayage=exemple-travaille processus=bon issue=perte\nPlan ecrit avant, stop pose, perte prise. ${'mot '.repeat(plus)}Quelle case ?\n:::\n\nRéponse : bonne decision, issue mauvaise.\n`;

t('D5 exemples : hors du numerateur du texte visible, mais dans la lecture de la carte', () => {
  const base = carteCh(1, ['00:10', '00:55']);
  const avec = `${base}\n${exemple(20)}`;
  const m = (c) => mesurerCours({ cours: c, minutes: texte(MIN), transcript: texte(NORM) });
  const a = m(base);
  const b = m(avec);
  eq([b.texteVisible, b.exemples], [a.texteVisible, 1], 'numerateur');
  vrai(motsVisibles(avec).length > motsVisibles(base).length + 20, 'lecture');
  const e = exemplesTravailles(avec);
  eq(exemplesTravailles(avec.replace(/\n/g, '\r\n')), e, 'CRLF');
  vrai(
    e.length === 1 && e[0].lignes[1] > e[0].lignes[0] + 2,
    `reponse rattachee ${JSON.stringify(e)}`,
  );
});

t('D5 exemples : 80 mots passent, 81 sont rouges ; 2 par module passent, 3 sont rouges', () => {
  const m0 = exemplesTravailles(exemple(0))[0].mots;
  const m = (k) =>
    mesurerCours({
      cours: `${carteCh(1, ['00:10', '00:55'])}\n${exemple(k - m0)}`,
      minutes: texte(MIN),
      transcript: texte(NORM),
    }).motifs.filter((x) => x.startsWith('exemple'));
  eq(m(80), [], '80');
  eq(m(81), ['exemple 1 81 <=80'], '81');
  const mod = (k) =>
    mesurerModule(Array.from({ length: k }, () => exemple(0))).motifs.filter((x) =>
      x.startsWith('exemples'),
    );
  eq(mod(2), [], '2 par module');
  eq(mod(3), ['exemples 3 <=2'], '3 par module');
});

const carteFiltre = [
  '---',
  'module: independance-education',
  'carte: fictive',
  'videoId: null',
  'premiereDuModule: false',
  'notions: [fictif.rien-a-vendre]',
  'objectif: independance-education.decider-seul',
  'chapitre: 1',
  '---',
  'Ici tu dois relire ta feuille.',
  '<!-- tu dois, dans un commentaire -->',
  '::: citation ancre=00:00:10',
  'tu dois, dit dans la video.',
  ':::',
  `[${ID} 00:10] et tu`,
  'dois encore.',
].join('\n');
const tuDois = (phrase) => ({ carte: 'fictive', formule: 'injonction-tu-dois', phrase });

t('D5 filtre : texte visible seulement, citation exemptee, une ligne par occurrence', () => {
  const r = filtrerCarte(carteFiltre);
  eq(r.motifs, [
    'formule injonction-tu-dois « tu dois » l.10',
    'formule injonction-tu-dois « tu dois » l.15',
  ]);
  eq([r.occurrences, r.couvertes], [2, 0]);
  const crlf = filtrerCarte(carteFiltre.replace(/\n/g, '\r\n'));
  eq(crlf.motifs, r.motifs, 'CRLF');
  const ap = String.fromCharCode(0x2019);
  eq(
    filtrerCarte(`Huit jours d${ap}affilee.`).nonCouvertes.map((o) => o.formule),
    ['serie-de-jours'],
  );
  eq(filtrerCarte('Une phrase propre, sans formule.').occurrences, 0, 'propre');
});

t('D5 filtre : chaque entree couvre une occurrence, une entree inutile est rouge', () => {
  eq(
    filtrerCarte(carteFiltre, [tuDois('Ici tu dois relire'), tuDois('et tu dois encore')]).motifs,
    [],
    'deux entrees',
  );
  eq(
    filtrerCarte(carteFiltre, [tuDois('Ici tu dois relire')]).motifs,
    ['formule injonction-tu-dois « tu dois » l.15'],
    'une entree retiree',
  );
  eq(
    filtrerCarte(carteFiltre, [tuDois('et tu dois encore')]).motifs,
    ['formule injonction-tu-dois « tu dois » l.10'],
    'la phrase situe l occurrence',
  );
  eq(
    filtrerCarte(carteFiltre, [tuDois('tu dois')]).motifs,
    ['formule injonction-tu-dois « tu dois » l.15'],
    'une entree ne couvre qu une occurrence',
  );
  const cit = filtrerCarte(carteFiltre, [
    tuDois('Ici tu dois relire'),
    tuDois('et tu dois encore'),
    tuDois('tu dois, dit dans la video'),
  ]);
  eq(cit.motifs, ['exemption inutile injonction-tu-dois « tu dois, dit dans la video »']);
  const autre = filtrerCarte(carteFiltre, [
    { ...tuDois('Ici tu dois relire'), formule: 'urgence' },
    tuDois('et tu dois encore'),
  ]);
  eq(autre.motifs, [
    'formule injonction-tu-dois « tu dois » l.10',
    'exemption inutile urgence « Ici tu dois relire »',
  ]);
  leve(() => lireExemptions('{}'), 'sans liste');
  leve(() => lireExemptions('pas du json'), 'json');
  leve(
    () =>
      lireExemptions(JSON.stringify({ exemptions: [{ carte: 'a', formule: 'x', phrase: 'p' }] })),
    'formule inconnue',
  );
  eq(lireExemptions('{"exemptions":[]}'), [], 'liste vide');
});

t('D5 filtre au CLI : rouge sans entree, vert avec, une entree orpheline rouge', () => {
  const d = tmp();
  writeFileSync(
    join(d, 'complement.md'),
    `${texte(carte('complement'))}\nIci tu dois relire ta feuille.\n`,
    'utf8',
  );
  const sans = lancer(['--module', d, '--norm', ICI]);
  eq(
    [sans.status, sans.stdout.trim()],
    [0, 'cartes=1 interactifs=1 immersifs=1 cartes-vertes=0 verdict=FAIL'],
  );
  vrai(
    sans.stderr.includes('MOTIF carte complement.md formule injonction-tu-dois « tu dois » l.'),
    `stderr ${sans.stderr}`,
  );
  const ej = join(tmp(), 'exemptions.json');
  const entree = { ...tuDois('tu dois relire'), carte: 'complement', raison: 'fictive' };
  writeFileSync(ej, JSON.stringify({ exemptions: [entree] }), 'utf8');
  const avec = lancer(['--module', d, '--norm', ICI, '--exemptions', ej]);
  eq(
    [avec.status, avec.stdout.trim()],
    [0, 'cartes=1 interactifs=1 immersifs=1 cartes-vertes=1 verdict=PASS'],
  );
  eq(
    lancer(['--cours', join(d, 'complement.md'), '--norm', ICI, '--exemptions', ej])
      .stdout.trim()
      .split(' ')
      .pop(),
    'verdict=PASS',
    '--cours avec',
  );
  eq(
    lancer(['--cours', join(d, 'complement.md'), '--norm', ICI])
      .stdout.trim()
      .split(' ')
      .pop(),
    'verdict=FAIL',
    '--cours sans',
  );
  writeFileSync(
    ej,
    JSON.stringify({ exemptions: [entree, { ...entree, carte: 'absente' }] }),
    'utf8',
  );
  const orph = lancer(['--module', d, '--norm', ICI, '--exemptions', ej]);
  vrai(
    orph.stdout.includes('verdict=FAIL') && orph.stderr.includes('MOTIF exemption inutile absente'),
    `orpheline ${orph.stdout} ${orph.stderr}`,
  );
  const casse = join(tmp(), 'x.json');
  writeFileSync(casse, '{ pas du json', 'utf8');
  eq(lancer(['--module', d, '--norm', ICI, '--exemptions', casse]).status, 2, 'illisible');
});

// ---- Un chapitre declare hors cours dans exemptions/hors-cours.json. Meme fixture : le chapitre 2
// (95 s a 250 s, les paragraphes 2, 3 et 4) sort du cours, la carte du chapitre 1 reste seule.
const HC2 = { videoId: ID, chapitre: 2, debutMs: 95000, finMs: 250000, raison: 'fictive' };
const moduleHc = (cartes, horsCours, chapitres = CH) =>
  mesurerModuleChapitres({
    cartes: cartes.map((texte, i) => ({ nom: `c${i + 1}.md`, texte })),
    minutes: texte(MIN),
    transcript: texte(NORM),
    chapitres: JSON.stringify(chapitres),
    horsCours,
  });
const carteUn = () => carteCh(1, ['00:10', '00:55']);
const carteDeux = () => carteCh(2, ['01:45', '02:35', '03:25']);

t(
  'hors cours : le chapitre declare ne demande plus de carte, la partition reste pleine, la carte d avant reste verte',
  () => {
    const r = moduleHc([carteUn()], [HC2]);
    eq(
      [r.motifs, r.vertes, r.assignes, r.paragraphes, r.chapitres, r.horsCours],
      [[], 1, 5, 5, 2, 1],
    );
  },
);

t('hors cours : une carte qui nomme le chapitre declare est rouge', () => {
  const r = moduleHc([carteUn(), carteDeux()], [HC2]);
  eq(r.motifs, ['carte c2.md nomme le chapitre 2 hors cours']);
  eq(r.vertes, 1, 'la carte du chapitre 1 reste verte');
});

t(
  'hors cours : des bornes qui ne collent plus au fichier de chapitres sont rouges et le chapitre redemande sa carte',
  () => {
    const sans = ['chapitre 2 sans carte'];
    eq(moduleHc([carteUn()], [{ ...HC2, debutMs: 95001 }]).motifs, [
      'hors cours chapitre 2 bornes 95001-250000 au lieu de 95000-250000',
      ...sans,
    ]);
    eq(moduleHc([carteUn()], [{ ...HC2, finMs: 249000 }]).motifs, [
      'hors cours chapitre 2 bornes 95000-249000 au lieu de 95000-250000',
      ...sans,
    ]);
    eq(moduleHc([carteUn()], [{ ...HC2, chapitre: 7 }]).motifs, [
      'hors cours chapitre 7 absent du fichier de chapitres',
      ...sans,
    ]);
  },
);

t(
  'hors cours : une entree d une autre video sert un autre module, celui-ci n en est pas rouge',
  () => {
    const r = moduleHc([carteUn(), carteDeux()], [{ ...HC2, videoId: '2000000002', chapitre: 9 }]);
    eq([r.motifs, r.horsCours], [[], 0]);
  },
);

t(
  'hors cours : sans declaration, ou declare pour une autre video, le chapitre redemande sa carte ; l exemption ne s etend a aucun autre',
  () => {
    eq(moduleHc([carteUn()], []).motifs, ['chapitre 2 sans carte'], 'sans fichier : le rouge vu');
    eq(
      moduleHc([carteUn()], [{ ...HC2, videoId: '2000000002' }]).motifs,
      ['chapitre 2 sans carte'],
      'videoId d une autre video',
    );
    eq(
      moduleHc([sansVideo(1)], [HC2]).motifs.filter((m) => m.startsWith('chapitre ')),
      ['chapitre 1 sans carte'],
      'le chapitre 1 garde son exigence',
    );
  },
);

t(
  'lireHorsCours : fichier illisible, sans liste, entree incomplete ou doublon sont aveugles, une entree complete passe',
  () => {
    const lire = (horsCours) => lireHorsCours(JSON.stringify({ horsCours }));
    leve(() => lireHorsCours('pas du json'), 'json');
    leve(() => lireHorsCours('{}'), 'sans liste');
    leve(() => lire([{ ...HC2, raison: '' }]), 'raison vide');
    leve(() => lire([{ ...HC2, raison: '  ' }]), 'raison blanche');
    leve(() => lire([{ ...HC2, finMs: HC2.debutMs }]), 'fin egale au debut');
    leve(() => lire([{ ...HC2, chapitre: '2' }]), 'chapitre en texte');
    leve(() => lire([{ ...HC2, videoId: 'abc' }]), 'videoId illisible');
    leve(() => lire([HC2, HC2]), 'chapitre declare deux fois');
    eq(lire([]), [], 'liste vide');
    eq(lire([{ ...HC2, videoId: 1000000001 }])[0].videoId, ID, 'videoId rendu en texte');
  },
);

t(
  'hors cours au CLI : vert avec le fichier, rouge sans, bornes fausses rouges, option mal posee aveugle',
  () => {
    const d = tmp();
    writeFileSync(join(d, 'carte-fictive.md'), carteUn(), 'utf8');
    const dd = tmp();
    const ch = join(dd, 'chapitres.json');
    const hc = join(dd, 'hors-cours.json');
    writeFileSync(ch, JSON.stringify(CH), 'utf8');
    writeFileSync(hc, JSON.stringify({ horsCours: [HC2] }), 'utf8');
    const base = ['--module', d, '--norm', ICI, '--chapitres', ch];
    const avec = lancer([...base, '--hors-cours', hc]);
    eq(
      [avec.status, avec.stdout.trim()],
      [
        0,
        'cartes=1 chapitres=2 hors-cours=1 partition=5/5 interactifs=1 immersifs=1 cartes-vertes=1 verdict=PASS',
      ],
      `avec ${avec.stderr}`,
    );
    const sans = lancer(base);
    eq(
      [sans.status, sans.stdout.trim()],
      [
        0,
        'cartes=1 chapitres=2 partition=5/5 interactifs=1 immersifs=1 cartes-vertes=1 verdict=FAIL',
      ],
    );
    vrai(sans.stderr.includes('MOTIF chapitre 2 sans carte'), `stderr ${sans.stderr}`);
    const faux = join(dd, 'faux.json');
    writeFileSync(faux, JSON.stringify({ horsCours: [{ ...HC2, finMs: 249000 }] }), 'utf8');
    const bornes = lancer([...base, '--hors-cours', faux]);
    vrai(
      bornes.stdout.includes('verdict=FAIL') &&
        bornes.stderr.includes('MOTIF hors cours chapitre 2 bornes'),
      `bornes ${bornes.stdout} ${bornes.stderr}`,
    );
    const horsChapitres = lancer(['--module', d, '--norm', ICI, '--hors-cours', hc]);
    eq([horsChapitres.status, horsChapitres.stdout], [2, ''], 'sans --chapitres');
    vrai(horsChapitres.stderr.includes('FAIL-AVEUGLE --hors-cours exige'), horsChapitres.stderr);
    eq(
      lancer(['--cours', join(d, 'carte-fictive.md'), '--norm', ICI, '--hors-cours', hc]).status,
      2,
      '--cours',
    );
    eq(lancer([...base, '--hors-cours']).status, 2, 'sans fichier');
    const casse = join(dd, 'casse.json');
    writeFileSync(casse, '{ pas du json', 'utf8');
    eq(lancer([...base, '--hors-cours', casse]).status, 2, 'illisible');
  },
);

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
