// test/verifier-claims.test.mjs : banc sans framework, AUCUN appel modele (B vient toujours de --b-fichier).
// contrat : REGLES §14, section Generateurs. Fixtures FICTIVES (id 1000000001, texte invente), sous un dossier temporaire.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  verifierA,
  fusion,
  fabriquerFaux,
  entites,
  nombres,
  racineFictive,
  traiterVideo,
  bilan,
  lignesBilan,
  coucheDe,
  inverserDirection,
  motsDirection,
  ID_FICTIF,
} from '../verifier-claims.mjs';
import { lireCues, lireJson } from '../lib/commun.mjs';
import { validerDocument } from '../lib/schema.mjs';

const OUTIL = join(dirname(fileURLToPath(import.meta.url)), '..', 'verifier-claims.mjs');
const tmp = () => mkdtempSync(join(tmpdir(), 'vc-test-'));
const lancer = (argv) => spawnSync(process.execPath, [OUTIL, ...argv], { encoding: 'utf8' });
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

const cues = [
  {
    i: 0,
    debutMs: 0,
    finMs: 19000,
    texte: 'Pendant la session de Londres le prix revient chercher la zone.',
  },
  {
    i: 1,
    debutMs: 20000,
    finMs: 39000,
    texte: 'Je risque au maximum 1 pour cent par position, jamais plus.',
  },
];
const base = {
  id: 'x-c001',
  cueIndex: 1,
  cueFin: 1,
  verbatim: 'Je risque au maximum 1 pour cent par position',
  texte: 'Le risque maximal est de 1 pour cent par position.',
};

// --- verificateur A, unitaire ---
t('A sain : SOUTENU sans raison', () =>
  eq(verifierA(base, cues), { verdict: 'SOUTENU', raisons: [] }),
);
t('A chiffre change : DIVERGENT', () => {
  const r = verifierA(
    { ...base, texte: 'Le risque maximal est de 2 pour cent par position.' },
    cues,
  );
  eq(r.verdict, 'DIVERGENT');
  vrai(
    r.raisons.some((x) => x.includes('nombre absent du verbatim : 2')),
    r.raisons.join('|'),
  );
});
t('A negation inseree : DIVERGENT', () => {
  const r = verifierA(
    { ...base, texte: 'Le risque maximal ne est jamais de 1 pour cent par position.' },
    cues,
  );
  eq(r.verdict, 'DIVERGENT');
  vrai(
    r.raisons.some((x) => x.includes('negation differente du verbatim : texte 1, verbatim 0')),
    r.raisons.join('|'),
  );
});
t('A negation posee par « n...pas » : DIVERGENT, « ne » seul ne compte pas (oral)', () => {
  const c = {
    ...base,
    cueIndex: 0,
    cueFin: 0,
    verbatim: 'le prix revient chercher la zone',
    texte: "Le prix n'oublie pas la zone.",
  };
  const r = verifierA(c, cues);
  vrai(
    r.raisons.some((x) => x.includes('negation differente')),
    r.raisons.join('|'),
  );
  const oral = { ...base, verbatim: "c'est pas bon", texte: "Ce n'est pas bon." };
  const cu = [{ i: 0, debutMs: 0, finMs: 1000, texte: "c'est pas bon" }];
  eq(verifierA({ ...oral, cueIndex: 0, cueFin: 0 }, cu).verdict, 'SOUTENU');
});
// Les quatre formes qui passaient SOUTENU : chacune doit rougir.
const cuesM4 = [
  {
    i: 0,
    debutMs: 0,
    finMs: 9000,
    texte: "On ne prend pas de position avant l'annonce de la Fed.",
  },
  {
    i: 1,
    debutMs: 10000,
    finMs: 19000,
    texte: 'Je risque au maximum 1 pour cent du capital par position.',
  },
  {
    i: 2,
    debutMs: 20000,
    finMs: 29000,
    texte: 'Pendant la session de Londres le prix revient chercher la zone.',
  },
  { i: 3, debutMs: 30000, finMs: 39000, texte: "c'est un signal valide, ensuite Tokyo ouvre." },
];
const cM4 = (i, verbatim, texte) => ({ id: `m4-${i}`, cueIndex: i, cueFin: i, verbatim, texte });
t('A M4-04 negation retiree : DIVERGENT', () =>
  eq(
    verifierA(
      cM4(
        0,
        "On ne prend pas de position avant l'annonce de la Fed",
        "On prend position avant l'annonce de la Fed.",
      ),
      cuesM4,
    ).verdict,
    'DIVERGENT',
  ),
);
t('A M4-04 chiffre en lettres change : DIVERGENT', () => {
  const r = verifierA(
    cM4(
      1,
      'Je risque au maximum 1 pour cent du capital par position',
      'Le risque maximal est de deux pour cent du capital.',
    ),
    cuesM4,
  );
  eq(r.verdict, 'DIVERGENT');
  vrai(
    r.raisons.some((x) => x.includes('nombre absent du verbatim : 2')),
    r.raisons.join('|'),
  );
});
t('A M4-04 entite en tete de phrase : DIVERGENT', () => {
  const r = verifierA(
    cM4(
      2,
      'Pendant la session de Londres le prix revient chercher la zone',
      'Tokyo est la session ou le prix revient chercher la zone.',
    ),
    cuesM4,
  );
  vrai(r.raisons.includes('entite absente du verbatim : Tokyo'), r.raisons.join('|'));
});
t('A M4-04 « non » insere : DIVERGENT', () =>
  eq(
    verifierA(cM4(3, "c'est un signal valide", "C'est un signal non valide."), cuesM4).verdict,
    'DIVERGENT',
  ),
);
t('A : tics de l oral (« je ne sais pas quoi », « ou non ») ne comptent pas comme negation', () => {
  const cu = [
    {
      i: 0,
      debutMs: 0,
      finMs: 1000,
      texte:
        'des trucs, je ne sais pas quoi, oublie tout ça, on regarde si elles sont fortes ou non',
    },
  ];
  const c = {
    id: 'tic',
    cueIndex: 0,
    cueFin: 0,
    verbatim:
      'des trucs, je ne sais pas quoi, oublie tout ça, on regarde si elles sont fortes ou non',
    texte: 'Oublie tout ça : on regarde si elles sont fortes.',
  };
  eq(verifierA(c, cu).verdict, 'SOUTENU');
});
t('nombres : lettres et « pour cent »', () => {
  eq(nombres('deux pour cent et quinze'), ['2', '15']);
  eq(nombres('un trade, une position'), []);
});
t('A entite remplacee : DIVERGENT, debut de phrase ignore', () => {
  const c = {
    ...base,
    cueIndex: 0,
    cueFin: 0,
    verbatim: 'Pendant la session de Londres le prix revient chercher la zone',
    texte: 'Pendant la session de Tokyo, le prix revient chercher la zone.',
  };
  const r = verifierA(c, cues);
  eq(r.raisons, ['entite absente du verbatim : Tokyo']);
  eq(entites('Le prix. Ensuite la Fed parle'), ['Fed']);
});
t('A verbatim absent des cues : DIVERGENT', () => {
  const r = verifierA(
    { ...base, verbatim: 'Je risque au maximum 3 pour cent', texte: 'Risque de 3 pour cent.' },
    cues,
  );
  vrai(
    r.raisons.some((x) => x.startsWith('verbatim absent des cues 1..1')),
    r.raisons.join('|'),
  );
});
t('A verbatim coupe en milieu de mot : DIVERGENT', () => {
  const r = verifierA({ ...base, verbatim: 'isque au maximum', texte: 'isque au maximum' }, cues);
  eq(r.verdict, 'DIVERGENT');
});
t('A sans ancre : DIVERGENT', () => {
  eq(verifierA({ ...base, cueIndex: 9, cueFin: 9 }, cues).raisons, [
    'sans ancre : cueIndex ou cueFin hors des cues',
  ]);
  eq(verifierA({ ...base, cueIndex: 1, cueFin: 0 }, cues).verdict, 'DIVERGENT');
  eq(verifierA({ ...base, cueIndex: '1' }, cues).verdict, 'DIVERGENT');
});
t('nombres : decimal garde entier', () => eq(nombres('1,5 et 15 et 200'), ['1,5', '15', '200']));

// --- fusion et couche ---
t('fusion : les neuf cas', () => {
  const E = ['SOUTENU', 'DIVERGENT', 'INCERTAIN'];
  const attendu = [
    'SOUTENU',
    'DIVERGENT',
    'INCERTAIN',
    'DIVERGENT',
    'DIVERGENT',
    'DIVERGENT',
    'INCERTAIN',
    'DIVERGENT',
    'INCERTAIN',
  ];
  eq(
    E.flatMap((a) => E.map((b) => fusion(a, b))),
    attendu,
  );
});
// La confiance du redacteur entre dans la fusion (REGLES §8 ter : LAPSUS garde le
// verbatim et le cours corrige en note, il reste donc eligible ; INCERTAIN n'est jamais tranche par A et B).
t(
  'M8-04 fusion : INCERTAIN du redacteur plafonne a INCERTAIN, LAPSUS et SUR restent eligibles',
  () => {
    eq(fusion('SOUTENU', 'SOUTENU', 'INCERTAIN'), 'INCERTAIN');
    eq(fusion('SOUTENU', 'SOUTENU', 'LAPSUS'), 'SOUTENU');
    eq(fusion('SOUTENU', 'SOUTENU', 'SUR'), 'SOUTENU');
    eq(fusion('SOUTENU', 'SOUTENU', ''), 'INCERTAIN', 'confiance vide');
    eq(fusion('SOUTENU', 'SOUTENU', 'BIZARRE'), 'INCERTAIN', 'confiance hors liste');
    eq(fusion('SOUTENU', 'DIVERGENT', 'INCERTAIN'), 'DIVERGENT');
  },
);
t(
  'M8-04 --video : claim INCERTAIN soutenu par A et B finit INCERTAIN motive, LAPSUS finit SOUTENU',
  () => {
    const { racine, bFichier, id } = racineFictive(tmp());
    const pc = join(racine, 'claims', `${id}.json`);
    const c = lireJson(pc);
    c.claims[0].confiance = 'INCERTAIN';
    c.claims[1].confiance = 'LAPSUS';
    delete c.claims[2].confiance;
    writeFileSync(pc, JSON.stringify(c));
    const s = traiterVideo({ id, racine, bFichier, argv: [] });
    const v0 = s.verdicts[0];
    eq([v0.A.verdict, v0.B.verdict, v0.final], ['SOUTENU', 'SOUTENU', 'INCERTAIN']);
    vrai(
      v0.A.raisons.some((x) => x.includes('confiance INCERTAIN')),
      v0.A.raisons.join('|'),
    );
    eq(s.verdicts[1].final, 'SOUTENU');
    eq(s.verdicts[2].final, 'INCERTAIN', 'confiance absente');
  },
);
t('coucheDe : cue hors chapitres = null', () =>
  eq(coucheDe([{ cueDebut: 0, cueFin: 1, couche: 'enseignable' }], 4), null),
);

// --- contre-epreuve fabriquee par code ---
// Regle : cinq familles, la cinquieme (direction) est ajoutee APRES les quatre autres, qui gardent
// donc les memes tirages.
t(
  'fabriquerFaux : cinq familles, textes changes, hors zone avant, ajout tire d un autre claim, determinisme',
  () => {
    const d = tmp();
    const { racine } = racineFictive(d);
    const cl = lireJson(join(racine, 'claims', `${ID_FICTIF}.json`)).claims;
    const cu = lireCues(join(racine, 'corpus', 'norm', `${ID_FICTIF}.cues.json`));
    const ch = lireJson(join(racine, 'chapitres', `${ID_FICTIF}.json`)).chapitres;
    const f = fabriquerFaux(cl, cu, ch, 'a1b2c3d4');
    eq(
      f.map((x) => x.famille),
      ['negation', 'chiffre', 'entite', 'ajout', 'direction'],
    );
    // la racine fictive porte un seul claim de direction (c006, « bougie haussiere ») : le faux l'inverse
    eq([f[4].source, f[4].claim.id], [`${ID_FICTIF}-c006`, 'faux-direction']);
    vrai(
      /baissiere/.test(f[4].claim.texte) && !/haussiere/.test(f[4].claim.texte),
      f[4].claim.texte,
    );
    for (const x of f) {
      const src = cl.find((c) => c.id === x.source);
      vrai(src && src.texte !== x.claim.texte, `${x.famille} texte inchange`);
      vrai(x.source !== `${ID_FICTIF}-c005`, `${x.famille} seme en zone avant`);
    }
    const ajout = f[3].claim.texte.toLowerCase();
    vrai(
      cl.some(
        (c) =>
          c.id !== f[3].source &&
          ajout.includes(
            c.texte
              .replace(/[.!?]+$/, '')
              .toLowerCase()
              .slice(1),
          ),
      ),
      `ajout sans clause d un autre claim : ${f[3].claim.texte}`,
    );
    vrai(!ajout.includes('garantit un gain'), 'ajout constant absurde encore present');
    eq(fabriquerFaux(cl, cu, ch, 'a1b2c3d4'), f, 'determinisme');
    vrai(
      JSON.stringify(fabriquerFaux(cl, cu, ch, '0badc0de')) !== JSON.stringify(f),
      'meme faux pour deux graines',
    );
  },
);
// Regle M8-02 : cinq faux, la direction comprise (repli : restriction de direction greffee).
t(
  'fabriquerFaux : repli sans chiffre ni entite ni negation ni direction, cinq textes changes',
  () => {
    const c = [
      {
        id: 'y-c001',
        cueIndex: 0,
        cueFin: 0,
        verbatim: 'le prix revient chercher la zone',
        texte: 'Le prix revient chercher la zone.',
      },
    ];
    const f = fabriquerFaux(c, cues, [], 'ffff0000');
    eq(f.length, 5);
    vrai(
      f.every((x) => x.claim.texte !== c[0].texte),
      f.map((x) => x.claim.texte).join(' | '),
    );
    eq(f[4].claim.texte, 'Le prix revient chercher la zone, et seulement quand le prix baisse.');
  },
);
// Aucune famille n'inversait la direction, que seul B peut voir.
t('M8-02 inverserDirection : contraire, casse et accord gardes', () => {
  const cas = [
    ["L'acheteur entre sur la zone.", 'Le vendeur entre sur la zone.'],
    ['Les vendeurs reprennent la main.', 'Les acheteurs reprennent la main.'],
    ['On cherche une vente sur ce niveau.', 'On cherche un achat sur ce niveau.'],
    ["La zone d'achat tient.", 'La zone de vente tient.'],
    ['Au vendeur de prouver.', "À l'acheteur de prouver."],
    ['Le poids de la vente.', "Le poids de l'achat."],
    ['Cet acheteur attend.', 'Ce vendeur attend.'],
    ['La force acheteuse domine.', 'La force vendeuse domine.'],
    ["L'acheteuse sort.", 'La vendeuse sort.'],
    ['Une bougie HAUSSIERE.', 'Une bougie BAISSIERE.'],
    ['Des bougies haussières.', 'Des bougies baissières.'],
    ['Un biais baissier.', 'Un biais haussier.'],
    ['La hausse continue.', 'La baisse continue.'],
    ['La surévaluation du dollar.', 'La sous-évaluation du dollar.'],
    ['Sous-évaluation nette.', 'Surévaluation nette.'],
    ['Le marche est en survente.', 'Le marche est en surachat.'],
    ['Un surachat ne dure pas.', 'Une survente ne dure pas.'],
    ['Le prix monte vite.', 'Le prix descend vite.'],
    ['Les prix descendent.', 'Les prix montent.'],
  ];
  for (const [src, att] of cas) eq(inverserDirection(src), att, src);
  eq(inverserDirection('Le prix revient chercher la zone.'), null, 'sans direction');
  eq(motsDirection('Les achats et la surachat, puis ventes.'), ['achats', 'surachat', 'ventes']);
});
t(
  'M8-02 fabriquerFaux : direction sur le claim qui en porte, sens inverse, A aveugle, deterministe',
  () => {
    const c = [
      {
        id: 'z-c001',
        cueIndex: 0,
        cueFin: 0,
        verbatim: 'le prix revient chercher la zone',
        texte: 'Le prix revient chercher la zone.',
      },
      {
        id: 'z-c002',
        cueIndex: 1,
        cueFin: 1,
        verbatim: 'Je risque au maximum 1 pour cent par position',
        texte: 'Les acheteurs risquent 1 pour cent par position.',
      },
    ];
    const f = fabriquerFaux(c, cues, [], 'a1b2c3d4');
    const d = f.find((x) => x.famille === 'direction');
    vrai(d, 'famille direction absente');
    eq(
      [d.source, d.claim.id, d.claim.texte],
      ['z-c002', 'faux-direction', 'Les vendeurs risquent 1 pour cent par position.'],
    );
    // A ne voit pas l'inversion (ni nombre, ni entite, ni negation) : seul B peut la rejeter.
    eq(verifierA(d.claim, cues).verdict, 'SOUTENU');
    eq(fabriquerFaux(c, cues, [], 'a1b2c3d4'), f, 'determinisme');
  },
);
t('fabriquerFaux : aucun claim ancre = aveugle', () => {
  let leve = false;
  try {
    fabriquerFaux([{ ...base, cueIndex: 50, cueFin: 50 }], cues, [], '00000000');
  } catch (e) {
    leve = /contre-epreuve impossible/.test(e.message);
  }
  vrai(leve, 'aucune erreur levee');
});

t(
  'R1-m2 : inversion sans faute de forme (meme genre prefere, determinant en majuscules, contraire exclu)',
  () => {
    eq(inverserDirection("L'ACHETEUR est là."), 'LE VENDEUR est là.', 'mot en majuscules');
    eq(
      inverserDirection("L'achat fait monter le prix."),
      "L'achat fait descendre le prix.",
      'paire de meme genre preferee',
    );
    // Aucune source d'inversion sure : l'un porte deja le contraire, l'autre n'a qu'une paire qui change de genre
    // (« Leur vente est pris ») ; la famille prend le repli greffe, grammatical, pour toute graine.
    const c = [
      {
        id: 'z-c001',
        cueIndex: 0,
        cueFin: 0,
        verbatim: 'le prix revient chercher la zone',
        texte: 'Entre achat et vente, le prix revient chercher la zone.',
      },
      {
        id: 'z-c002',
        cueIndex: 1,
        cueFin: 1,
        verbatim: 'Je risque au maximum 1 pour cent par position',
        texte: 'Leur achat est pris a 1 pour cent par position.',
      },
    ];
    for (const g of ['a1b2c3d4', '00000000', 'ffffffff', '7f7f7f7f']) {
      const d = fabriquerFaux(c, cues, [], g).find((x) => x.famille === 'direction');
      vrai(
        d.claim.texte.endsWith(', et seulement quand le prix baisse.'),
        `${g} : ${d.claim.texte}`,
      );
    }
  },
);
t('R4-m5 : le source public ne cite aucun identifiant de video reel', () => {
  const ids = (readFileSync(OUTIL, 'utf8').match(/\b\d{10}\b/g) || []).filter(
    // 4294967296 = 2^32 du generateur pseudo-aleatoire, pas un identifiant
    (x) => !/^100000000[1-9]$/.test(x) && x !== '4294967296',
  );
  eq(ids, []);
});

// --- chaine complete, B par fichier ---
t(
  'R1-B1 : B muet sur les cinq faux = familles absente, contre-epreuve 0/5, code 1, finals plafonnes',
  () => {
    const { racine, bFichier } = racineFictive(tmp());
    const d = lireJson(bFichier);
    d.verdicts = d.verdicts.filter((x) => !String(x.claimId).startsWith('faux-'));
    writeFileSync(bFichier, JSON.stringify(d));
    const r = lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
    eq(r.status, 1, r.stderr);
    eq(r.stdout, 'VERDICTS 6 CONTRE-EPREUVE 0/5\n');
    const v = lireJson(join(racine, 'verdicts', `${ID_FICTIF}.json`));
    eq(Object.values(v.contreEpreuve.familles), Array(5).fill('absente'));
    eq(v.contreEpreuve.rejetes, 0);
    vrai(
      v.verdicts.every((x) => x.final !== 'SOUTENU'),
      'final SOUTENU sans que B ait lu un faux',
    );
    eq(lireJson(join(racine, 'verdicts', `${ID_FICTIF}.run.json`)).contreEpreuvePleine, false);
    eq(bilan(racine).k, 0, 'bilan compte pleine une contre-epreuve muette');
    const schema = lireJson(join(dirname(OUTIL), 'schemas', 'verdicts.schema.json'));
    eq(validerDocument(schema, v), [], 'famille absente hors schema');
  },
);
t('R1-B1 : un verdict B hors schema sur un faux ne vaut pas rejet (famille absente)', () => {
  const { racine, bFichier, id } = racineFictive(tmp());
  const d = lireJson(bFichier);
  d.verdicts = d.verdicts.map((x) =>
    x.claimId === 'faux-negation' ? { ...x, verdict: 'PEUT-ETRE' } : x,
  );
  writeFileSync(bFichier, JSON.stringify(d));
  const s = traiterVideo({ id, racine, bFichier, argv: [] });
  eq([s.contreEpreuve.familles.negation, s.contreEpreuve.rejetes], ['absente', 4]);
});
// Regle M8-02 : cinq familles, contre-epreuve pleine a 5/5.
t(
  '--video sain (B strict sur les cinq faux) : finaux, zone avant plafonnee, contre-epreuve 5/5',
  () => {
    const { racine, bFichier } = racineFictive(tmp());
    const r = lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
    eq(r.status, 0, r.stderr);
    eq(r.stdout, 'VERDICTS 6 CONTRE-EPREUVE 5/5\n');
    const v = lireJson(join(racine, 'verdicts', `${ID_FICTIF}.json`));
    eq(
      v.verdicts.map((x) => x.final),
      ['SOUTENU', 'SOUTENU', 'SOUTENU', 'SOUTENU', 'INCERTAIN', 'SOUTENU'],
    );
    eq(v.contreEpreuve, {
      familles: {
        ajout: 'rejete',
        chiffre: 'rejete',
        direction: 'rejete',
        entite: 'rejete',
        negation: 'rejete',
      },
      rejetes: 5,
      semes: 5,
    });
    const z = v.verdicts[4];
    eq([z.couche, z.A.verdict, z.B.verdict], ['correction-en-direct-avant', 'SOUTENU', 'SOUTENU']);
    vrai(
      z.A.raisons.some((x) => x.includes('zone correction-en-direct-avant')),
      'raison de zone absente',
    );
    vrai(
      !/[A-Za-z]:[\\/]|vc-test-/.test(v.produitPar),
      `produitPar porte un chemin : ${v.produitPar}`,
    );
    vrai(existsSync(join(racine, 'verdicts', `${ID_FICTIF}.run.json`)), 'run.json absent');
    // La sortie reelle se confronte a son schema ; sinon une famille neuve (direction) passait
    // le banc et se faisait refuser par pipeline --schemas sur la premiere vraie video.
    const schema = lireJson(
      join(dirname(fileURLToPath(import.meta.url)), '..', 'schemas', 'verdicts.schema.json'),
    );
    eq(validerDocument(schema, v), [], 'verdicts reels hors schema');
  },
);
t('--video : deux passes egales = memes octets', () => {
  const { racine, bFichier } = racineFictive(tmp());
  const p = join(racine, 'verdicts', `${ID_FICTIF}.json`);
  lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
  const a = readFileSync(p, 'utf8');
  lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
  eq(readFileSync(p, 'utf8'), a);
});
t('--bilan sain : sept lignes exactes, 0 defaut', () => {
  const { racine, bFichier } = racineFictive(tmp());
  lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
  const r = lancer(['--bilan', racine]);
  eq(r.status, 0, r.stderr);
  eq(
    r.stdout,
    'CLAIMS 6\nSOUTENUS 5\nDIVERGENTS 0\nINCERTAINS 1\nSANS-ANCRE 0\nEN-ZONE-AVANT 0\nPERIMES 0\nSANS-VERDICT 0\nCONTRE-EPREUVE 1/1\n',
  );
});
// Chaque defaut prouve devient un test.
t(
  'M4-02 : B complaisant sauf sur l absurde = contre-epreuve incomplete, finals plafonnes, code 1',
  () => {
    const { racine, bFichier } = racineFictive(tmp(), { bComplaisant: true });
    const r = lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
    eq(r.status, 1, r.stderr);
    // regle M8-02 : cinq familles semees
    eq(r.stdout, 'VERDICTS 6 CONTRE-EPREUVE 0/5\n');
    const v = lireJson(join(racine, 'verdicts', `${ID_FICTIF}.json`));
    vrai(
      v.verdicts.every((x) => x.final !== 'SOUTENU'),
      'un final SOUTENU malgre un B non fiable',
    );
    eq(lireJson(join(racine, 'verdicts', `${ID_FICTIF}.run.json`)).contreEpreuvePleine, false);
  },
);
t('M4-02 : la note ne vient que de B (A qui rejette ne remplit rien)', () => {
  const { racine, bFichier, id } = racineFictive(tmp());
  const d = lireJson(bFichier);
  d.verdicts = d.verdicts.map((x) =>
    x.claimId === 'faux-chiffre' ? { ...x, verdict: 'SOUTENU' } : x,
  );
  writeFileSync(bFichier, JSON.stringify(d));
  const s = traiterVideo({ id, racine, bFichier, argv: [] });
  // regle M8-02 : cinq familles, une acceptee = 4 rejetees
  eq([s.contreEpreuve.rejetes, s.contreEpreuve.familles.chiffre], [4, 'accepte']);
});
t(
  'M8-02 : B qui accepte le seul faux direction = contre-epreuve 4/5 incomplete, finals plafonnes, code 1',
  () => {
    const { racine, bFichier } = racineFictive(tmp());
    const d = lireJson(bFichier);
    vrai(
      d.verdicts.some((x) => x.claimId === 'faux-direction'),
      'B fictif sans verdict pour faux-direction',
    );
    d.verdicts = d.verdicts.map((x) =>
      x.claimId === 'faux-direction' ? { ...x, verdict: 'SOUTENU' } : x,
    );
    writeFileSync(bFichier, JSON.stringify(d));
    const r = lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
    eq(r.status, 1, r.stderr);
    eq(r.stdout, 'VERDICTS 6 CONTRE-EPREUVE 4/5\n');
    const v = lireJson(join(racine, 'verdicts', `${ID_FICTIF}.json`));
    eq(
      [v.contreEpreuve.familles.direction, v.contreEpreuve.rejetes, v.contreEpreuve.semes],
      ['accepte', 4, 5],
    );
    vrai(
      v.verdicts.every((x) => x.final !== 'SOUTENU'),
      'un final SOUTENU malgre un faux direction accepte',
    );
    eq(lireJson(join(racine, 'verdicts', `${ID_FICTIF}.run.json`)).contreEpreuvePleine, false);
    eq(bilan(racine).k, 0, 'bilan compte pleine une contre-epreuve a 4/5');
  },
);
t(
  'M4-08 : claim a cheval sur la zone avant = INCERTAIN, bilan le compte s il est force SOUTENU',
  () => {
    const { racine, bFichier, id } = racineFictive(tmp());
    const pc = join(racine, 'claims', `${id}.json`);
    const c = lireJson(pc);
    c.claims[3].cueFin = 5;
    c.claims[3].verbatim = 'Je risque au maximum 1 pour cent du capital par position';
    writeFileSync(pc, JSON.stringify(c));
    const s = traiterVideo({ id, racine, bFichier, argv: [] });
    eq([s.verdicts[3].couche, s.verdicts[3].final], ['correction-en-direct-avant', 'INCERTAIN']);
    const pv = join(racine, 'verdicts', `${id}.json`);
    const v = lireJson(pv);
    v.verdicts[3].final = 'SOUTENU';
    writeFileSync(pv, JSON.stringify(v));
    eq(bilan(racine).enZoneAvant, 1);
  },
);
t('M4-12 : deux verdicts B contradictoires pour un claim = DIVERGENT, jamais le dernier', () => {
  const { racine, bFichier, id } = racineFictive(tmp());
  const d = lireJson(bFichier);
  d.verdicts = [
    { claimId: `${id}-c001`, verdict: 'DIVERGENT', preuve: 'x', motif: 'x' },
    ...d.verdicts,
  ];
  writeFileSync(bFichier, JSON.stringify(d));
  const s = traiterVideo({ id, racine, bFichier, argv: [] });
  eq([s.verdicts[0].B.verdict, s.verdicts[0].final], ['DIVERGENT', 'DIVERGENT']);
});
t(
  'M4-01 : claims reecrits apres les verdicts = PERIMES 1 ; claim sans verdict = SANS-VERDICT',
  () => {
    const { racine, bFichier, id } = racineFictive(tmp());
    traiterVideo({ id, racine, bFichier, argv: [] });
    const pc = join(racine, 'claims', `${id}.json`);
    const c = lireJson(pc);
    c.claims[0].texte = 'Le biais se lit sur le graphique hebdomadaire.';
    c.claims.push({ ...c.claims[1], id: `${id}-c099` });
    writeFileSync(pc, JSON.stringify(c));
    const b = bilan(racine);
    eq([b.perimes, b.sansVerdict], [1, 1]);
  },
);
t('chiffre altere + B complaisant : DIVERGENT et contre-epreuve 0/1', () => {
  const { racine, bFichier, id } = racineFictive(tmp(), {
    chiffreAltere: true,
    bComplaisant: true,
  });
  const s = traiterVideo({ id, racine, bFichier, argv: [] });
  eq(s.contreEpreuve.familles.ajout, 'accepte');
  eq(s.verdicts[3].final, 'DIVERGENT');
  const b = bilan(racine);
  eq([b.divergents, b.k, b.n], [1, 0, 1]);
  vrai(
    readFileSync(join(racine, 'preuves', '02', 'failli-faux.tsv'), 'utf8').includes(
      'faux ajout accepte',
    ),
    'failli-faux sans trace',
  );
});
t('B absent pour un claim : INCERTAIN motive', () => {
  const { racine, bFichier, id } = racineFictive(tmp(), { bAbsent: [`${ID_FICTIF}-c001`] });
  const s = traiterVideo({ id, racine, bFichier, argv: [] });
  eq([s.verdicts[0].final, s.verdicts[0].B.motif], ['INCERTAIN', 'absent de la sortie B']);
});
t(
  'B cite un trait de l ancien cadre : preuve et motif retires, final plafonne a INCERTAIN, trace',
  () => {
    // B lit les cues a plus ou moins 60 s, sans marque ; sa preuve peut citer un trait.
    const { racine, bFichier, id } = racineFictive(tmp());
    const b = lireJson(bFichier);
    const cible = `${ID_FICTIF}-c002`;
    const v = b.verdicts.find((x) => x.claimId === cible);
    v.preuve = 'on regardait le M5 avant la session';
    v.motif = 'la cue voisine dit M15';
    writeFileSync(bFichier, JSON.stringify(b));
    const s = traiterVideo({ id, racine, bFichier, argv: [] });
    const w = s.verdicts.find((x) => x.claimId === cible);
    eq([w.B.preuve, w.final], ['', 'INCERTAIN']);
    vrai(!/\bM1?5\b/.test(JSON.stringify(w)), JSON.stringify(w));
    const ff = readFileSync(join(racine, 'preuves', '02', 'failli-faux.tsv'), 'utf8');
    vrai(ff.includes(`${cible} : trait d'ancien cadre retire du verdict`), ff);
    const autre = s.verdicts.find((x) => x.claimId === `${ID_FICTIF}-c003`);
    eq(autre.B.preuve, 'fictif', 'un verdict sans trait garde sa preuve :');
  },
);
t('--bilan : SANS-ANCRE et EN-ZONE-AVANT comptent un derive trafique', () => {
  const { racine, bFichier } = racineFictive(tmp());
  lancer(['--video', ID_FICTIF, '--racine', racine, '--b-fichier', bFichier]);
  const pv = join(racine, 'verdicts', `${ID_FICTIF}.json`);
  const v = lireJson(pv);
  v.verdicts[4].final = 'SOUTENU';
  writeFileSync(pv, JSON.stringify(v));
  const pc = join(racine, 'claims', `${ID_FICTIF}.json`);
  const c = lireJson(pc);
  c.claims[0].cueIndex = 99;
  writeFileSync(pc, JSON.stringify(c));
  const b = bilan(racine);
  eq([b.sansAncre, b.enZoneAvant], [1, 1]);
});
t('--bilan racine vide : zeros, code 0', () => {
  const r = lancer(['--bilan', tmp()]);
  eq(
    [r.status, r.stdout],
    [
      0,
      'CLAIMS 0\nSOUTENUS 0\nDIVERGENTS 0\nINCERTAINS 0\nSANS-ANCRE 0\nEN-ZONE-AVANT 0\nPERIMES 0\nSANS-VERDICT 0\nCONTRE-EPREUVE 0/0\n',
    ],
  );
});
t('--bilan racine absente : code 2, FAIL-AVEUGLE', () => {
  const r = lancer(['--bilan', join(tmp(), 'absente')]);
  eq(r.status, 2);
  vrai(r.stderr.startsWith('FAIL-AVEUGLE racine absente'), r.stderr);
});
t('--video sans --b-fichier ni --modeles : code 2, aucun appel modele', () => {
  const { racine } = racineFictive(tmp());
  const r = lancer(['--video', ID_FICTIF, '--racine', racine]);
  eq(r.status, 2);
  vrai(r.stderr.includes('--modeles et --patron requis'), r.stderr);
  vrai(
    !existsSync(join(racine, 'preuves', '02', 'appels.tsv')),
    'appels.tsv ecrit : un appel a ete tente',
  );
});
t('--video entree absente : code 2', () => {
  const r = lancer([
    '--video',
    '1000000002',
    '--racine',
    racineFictive(tmp()).racine,
    '--b-fichier',
    'x.json',
  ]);
  eq(r.status, 2);
  vrai(r.stderr.startsWith('FAIL-AVEUGLE entree absente'), r.stderr);
});
t('--temoin : code 1, ROUGE', () => {
  const r = lancer(['--temoin']);
  eq(r.status, 1, r.stdout + r.stderr);
  vrai(r.stdout.startsWith('ROUGE verifier-claims DIVERGENTS 1 CONTRE-EPREUVE 0/1'), r.stdout);
});
t('--contrat : code 0, en-tete', () => {
  const r = lancer(['--contrat']);
  eq(r.status, 0);
  vrai(r.stdout.includes('--bilan <racine>') && r.stdout.includes('REGLES §14'), r.stdout);
  // M8-02 et M8-04 : le contrat dit cinq familles et la fusion avec la confiance
  vrai(
    /cinq faux claims/.test(r.stdout) && r.stdout.includes('faux-direction'),
    'contrat sans direction',
  );
  vrai(r.stdout.includes('LAPSUS') && r.stdout.includes('confiance'), 'contrat sans confiance');
});
t('source : en-tete de contrat, ni tiret long, ni chemin prive', () => {
  for (const p of [OUTIL, fileURLToPath(import.meta.url)]) {
    const s = readFileSync(p, 'utf8');
    vrai(s.includes('// contrat : REGLES §14, section Generateurs'), `${p} sans en-tete`);
    vrai(!/[\u2013\u2014]/.test(s), `${p} porte un tiret long`);
    vrai(!/C:\/Users|D:\/ClaudeData/i.test(s), `${p} porte un chemin prive`);
  }
});

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((x) => `  ${x}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
