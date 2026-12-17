// test/fiches.test.mjs : banc sans framework de fiches.mjs, aucun appel modele, aucun reseau.
// contrat : REGLES §14, section Generateurs. Fixtures FICTIVES sous test/fiches/ (id 1000000001, texte invente),
// copiees dans un dossier temporaire avant toute ecriture : le banc n'ecrit jamais sous test/.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as F from '../fiches.mjs';
import { ecrireJson, lireCues } from '../lib/commun.mjs';
import { validerDocument } from '../lib/schema.mjs';

// import par espace de noms : une fonction absente rend KO dans son test au lieu de tuer tout le banc
const { genererNotions, controlerNotions, majorite, fusionner, dureeMs, reglesQuater, slugNotion } =
  F;

// lecteur qui LEVE (lireJson de lib sort du processus : un fichier absent doit rendre KO, pas tuer le banc)
const lireJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const ICI = dirname(fileURLToPath(import.meta.url));
const OUTIL = join(ICI, '..', 'fiches.mjs');
const FIX = join(ICI, 'fiches');
const CONSTITUTION = join(FIX, 'constitution.md');
const ID = '1000000001';
const ID2 = '1000000009';
const cid = (k, id = ID) => `${id}-c${String(k).padStart(3, '0')}`;
const lancer = (argv) => spawnSync(process.execPath, [OUTIL, ...argv], { encoding: 'utf8' });
function racine() {
  const d = mkdtempSync(join(tmpdir(), 'fiches-test-'));
  cpSync(join(FIX, 'racine'), d, { recursive: true });
  return d;
}
const notions = (r, id = ID) => ['--notions', '--id', id, '--racine', r];
const lire = (r, id = ID) => lireJson(join(r, 'notions', `${id}.json`));
const parSlug = (doc, slug) => doc.notions.find((x) => x.notionId.endsWith(`.${slug}`));
const modifierClaim = (r, k, champs, id = ID) => {
  const p = join(r, 'claims', `${id}.json`);
  const d = lireJson(p);
  Object.assign(
    d.claims.find((c) => c.id === cid(k, id)),
    champs,
  );
  ecrireJson(p, d);
};
/** Seconde video fictive du MEME module : copie des claims, verdicts et cues de la premiere, identifiants changes. */
function deuxiemeVideo(r) {
  for (const rel of ['claims/#.json', 'verdicts/#.json', 'corpus/norm/#.cues.json'])
    writeFileSync(
      join(r, rel.replace('#', ID2)),
      readFileSync(join(r, rel.replace('#', ID)), 'utf8').replaceAll(ID, ID2),
    );
  const pm = join(r, 'corpus', 'MANIFESTE.json');
  const m = lireJson(pm);
  m.ids[ID2] = { ...m.ids[ID], servi: false };
  ecrireJson(pm, m);
}
const minutes = (s) =>
  s
    .split('\n')
    .filter((l) => /^(MINUTES-|CHAPITRE-EGALITE |IDENTIFIANTS )/.test(l))
    .join('|');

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

t('--contrat : code 0, les six modes nommes', () => {
  const r = lancer(['--contrat']);
  eq(r.status, 0, 'code');
  for (const m of ['--notions', '--part-cadre', '--paires', '--a-tourner', '--temoin', '--contrat'])
    vrai(r.stdout.includes(m), `mode ${m} absent`);
});

t('--temoin : ROUGE, code 1, sur la vraie fonction de controle', () => {
  const r = lancer(['--temoin']);
  eq(r.status, 1, 'code');
  vrai(
    /^ROUGE fiches \S*claim-non-soutenu/.test(r.stdout) && r.stdout.includes('notion-perdue'),
    `sortie ${r.stdout}`,
  );
});

t('fonctions pures : majorite (egalite = autre), union des ancres, slug', () => {
  eq(majorite({ biais: 2, technique: 1 }), 'biais');
  eq(majorite({ biais: 1, technique: 1 }), 'autre');
  eq(majorite({ technique: 1 }), 'technique');
  eq(majorite({}), null);
  eq(
    fusionner([
      { debutMs: 0, finMs: 30000 },
      { debutMs: 0, finMs: 60000 },
      { debutMs: 90000, finMs: 120000 },
    ]),
    [
      { debutMs: 0, finMs: 60000 },
      { debutMs: 90000, finMs: 120000 },
    ],
  );
  eq(dureeMs([{ debutMs: 5000, finMs: 5000 }]), 0);
  eq(slugNotion('Zone de cession'), 'zone-de-cession');
});

t('controle positif : la sortie saine du generateur rend 0 defaut', () => {
  const R = join(FIX, 'racine');
  const claims = lireJson(join(R, 'claims', `${ID}.json`));
  const verdicts = lireJson(join(R, 'verdicts', `${ID}.json`));
  const doc = genererNotions({
    videoId: ID,
    module: 'comprehension-de-marche',
    claims,
    verdicts,
    cues: lireCues(join(R, 'corpus', 'norm', `${ID}.cues.json`)),
    precedent: null,
  });
  eq(controlerNotions({ notionsDoc: doc, claims, verdicts, precedent: null }), []);
});

t('controle : un slug reidentifie est vu id-instable', () => {
  const precedent = { notions: [{ notionId: 'a.zone', claims: [], statut: 'active' }] };
  const doc = { notions: [{ notionId: 'b.zone', claims: [], statut: 'active' }], ecartes: [] };
  eq(
    controlerNotions({
      notionsDoc: doc,
      claims: { claims: [] },
      verdicts: { verdicts: [] },
      precedent,
    }).map((d) => d.motif),
    ['notion-perdue', 'id-instable'],
  );
});

t('--notions : seuls les SOUTENU, ecartes motives, cadre par majorite, ancres et reference', () => {
  const r = racine();
  const s = lancer(notions(r));
  eq(s.status, 0, `code (${s.stderr})`);
  // contrat elargi (M8-08 b, M8-09, M5-06) : NOTION-EGALE-MODULE, SANS-LIBELLE, REPRISES, ECARTS-REPRIS
  eq(
    s.stdout,
    `NOTIONS-ACTIVES 3\nNOTIONS-RETIREES 0\nECARTES 6\nNOTION-EGALE-MODULE 0\nSANS-LIBELLE 2\nREPRISES 0\nECARTS-REPRIS 0\nECRIT notions/${ID}.json\n`,
  );
  const doc = lire(r);
  eq(
    doc.notions.map((x) => [x.notionId, x.cadre, x.claims, x.libelle]),
    [
      ['comprehension-de-marche.biais-directeur', 'biais', [cid(1), cid(2)], 'poser mon biais'],
      ['comprehension-de-marche.lecture-mixte', 'autre', [cid(8), cid(9)], null],
      ['comprehension-de-marche.zone-de-cession', 'technique', [cid(3)], null],
    ],
  );
  eq(doc.ecartes, [
    { claimId: cid(4), raison: 'final DIVERGENT' },
    { claimId: cid(5), raison: 'final INCERTAIN' },
    { claimId: cid(6), raison: 'abandonne' },
    { claimId: cid(7), raison: 'sans-verdict' },
    { claimId: cid(10), raison: 'sans-notion' },
    { claimId: cid(11), raison: 'sans-ancre' },
  ]);
  eq(parSlug(doc, 'biais-directeur').ancres, [{ debutMs: 0, finMs: 60000 }]);
  eq(parSlug(doc, 'lecture-mixte').referenceMinutee, { claimId: cid(8), debutMs: 30000 });
  eq(
    parSlug(doc, 'zone-de-cession').enonces,
    // cles dans l'ordre canonique d'ecrireJson (tri des cles)
    [
      {
        claimId: cid(3),
        marque: 'CADRE',
        texte: 'Ensuite je cherche une zone ou les vendeurs ont deja cede.',
      },
    ],
    'enonces (M1-10)',
  );
  eq(parSlug(doc, 'zone-de-cession').alias, [], 'alias vide au depart (M1-10)');
  eq(
    doc.produitPar,
    `fiches.mjs --notions --id ${ID} --racine .`,
    'produitPar sans chemin ni horloge',
  );
  vrai(existsSync(join(r, 'notions', `${ID}.run.json`)), 'run.json absent');
});

t(
  'M8-09 : libelle = libelleNotion de la premiere occurrence, accents gardes ; sinon null, jamais le slug',
  () => {
    const cues = [0, 1, 2].map((i) => ({
      i,
      debutMs: i * 1000,
      finMs: i * 1000 + 1000,
      texte: 'x',
    }));
    const claims = {
      claims: [
        {
          id: cid(2),
          cueIndex: 1,
          cueFin: 1,
          notion: 'superiorite-acheteuse',
          cadre: 'technique',
          texte: 'b',
          type: 'FAIT',
        },
        {
          id: cid(1),
          cueIndex: 0,
          cueFin: 0,
          notion: 'superiorite-acheteuse',
          cadre: 'technique',
          texte: 'a',
          type: 'CADRE',
          libelleNotion: 'Supériorité acheteuse',
        },
        {
          id: cid(3),
          cueIndex: 2,
          cueFin: 2,
          notion: 'zone-de-cession',
          cadre: 'technique',
          texte: 'c',
          type: 'OPINION',
        },
      ],
    };
    const verdicts = { verdicts: claims.claims.map((c) => ({ claimId: c.id, final: 'SOUTENU' })) };
    const base = { videoId: ID, module: 'comprehension-de-marche', claims, verdicts, cues };
    const doc = genererNotions({ ...base, precedent: null });
    eq(
      doc.notions.map((x) => [x.notionId, x.libelle]),
      [
        ['comprehension-de-marche.superiorite-acheteuse', 'Supériorité acheteuse'],
        ['comprehension-de-marche.zone-de-cession', null],
      ],
    );
    // M1-10 : un enonce par claim de la notion (claimId, texte, marque du claim), trie par claimId
    eq(doc.notions[0].enonces, [
      { claimId: cid(1), texte: 'a', marque: 'CADRE' },
      { claimId: cid(2), texte: 'b', marque: 'FAIT' },
    ]);
    // une passe precedente au libelle fabrique du slug ne le transmet pas ; ses alias, eux, sont gardes
    const precedent = {
      notions: [{ ...doc.notions[1], libelle: 'Zone de cession', alias: ['zone vendeuse'] }],
    };
    const doc2 = genererNotions({ ...base, precedent });
    eq(
      [parSlug(doc2, 'zone-de-cession').libelle, parSlug(doc2, 'zone-de-cession').alias],
      [null, ['zone vendeuse']],
    );
  },
);

t('M8-08 (b) : une notion egale au slug du module est refusee et comptee', () => {
  const r = racine();
  modifierClaim(r, 3, { notion: 'comprehension de marche' });
  const s = lancer(notions(r));
  eq(s.status, 0, s.stderr);
  eq(s.stdout.split('\n').slice(0, 4), [
    'NOTIONS-ACTIVES 2',
    'NOTIONS-RETIREES 0',
    'ECARTES 7',
    'NOTION-EGALE-MODULE 1',
  ]);
  const doc = lire(r);
  vrai(
    !doc.notions.some((x) => x.notionId === 'comprehension-de-marche.comprehension-de-marche'),
    'notion fourre-tout ecrite',
  );
  vrai(
    doc.ecartes.some((e) => e.claimId === cid(3) && e.raison === 'notion egale au module'),
    JSON.stringify(doc.ecartes),
  );
});

t('M8-08 (c) : --paires nomme deux notions du meme module au meme ensemble de mots', () => {
  const r = racine();
  lancer(notions(r));
  const e = (notionId) => ({
    notionId,
    libelle: null,
    cadre: 'technique',
    claims: [],
    enonces: [],
    alias: [],
    ancres: [{ debutMs: 0, finMs: 1000 }],
    referenceMinutee: { claimId: cid(1), debutMs: 0 },
    relations: [],
    statut: 'active',
  });
  ecrireJson(join(r, 'notions', '1000000008.json'), {
    videoId: '1000000008',
    module: 'comprehension-de-marche',
    produitPar: 'fictif',
    ecartes: [],
    notions: [
      e('comprehension-de-marche.structure-du-marche'),
      e('comprehension-de-marche.marche-structure'),
      e('gestion-du-risque.structure-marche'),
      e('comprehension-de-marche.de-la'),
      e('comprehension-de-marche.du-le'),
      e('comprehension-de-marche.structure-marche-cassee'),
    ],
  });
  const s = lancer(['--paires', r]);
  eq(
    [s.status, s.stdout],
    [
      0,
      'PAIRE-SIMILAIRE comprehension-de-marche.marche-structure comprehension-de-marche.structure-du-marche\nPAIRES 1\n',
    ],
  );
});

t('--notions : deux passes egales rendent les memes octets', () => {
  const r = racine();
  lancer(notions(r));
  const a = readFileSync(join(r, 'notions', `${ID}.json`));
  eq(lancer(notions(r)).status, 0);
  vrai(a.equals(readFileSync(join(r, 'notions', `${ID}.json`))), 'octets differents');
});

t('identifiants stables : module change, slug renomme, puis retabli', () => {
  const r = racine();
  lancer(notions(r));
  const p1 = lire(r);
  // passe 2 : le manifeste range la video dans un autre module, et le claim c003 change de slug
  const pm = join(r, 'corpus', 'MANIFESTE.json');
  const m = lireJson(pm);
  m.ids[ID].module = 'analyse-technique-et-gestion';
  ecrireJson(pm, m);
  modifierClaim(r, 3, { notion: 'zone vendeuse' });
  eq(lancer(notions(r)).status, 0, 'passe 2');
  const p2 = lire(r);
  eq(
    parSlug(p2, 'biais-directeur').notionId,
    parSlug(p1, 'biais-directeur').notionId,
    'id reutilise malgre le module',
  );
  eq(parSlug(p2, 'lecture-mixte').notionId, 'comprehension-de-marche.lecture-mixte');
  const ancienne = parSlug(p2, 'zone-de-cession');
  eq(
    [ancienne.notionId, ancienne.statut, ancienne.claims],
    ['comprehension-de-marche.zone-de-cession', 'retiree', [cid(3)]],
  );
  const neuve = parSlug(p2, 'zone-vendeuse');
  eq([neuve.notionId, neuve.statut], ['analyse-technique-et-gestion.zone-vendeuse', 'active']);
  eq(neuve.relations, [
    { cible: 'comprehension-de-marche.zone-de-cession', statut: 'candidat', type: 'remplace' },
  ]);
  eq(p2.module, 'analyse-technique-et-gestion');
  // passe 3 : le slug d'origine revient, son identifiant d'origine est reactive, l'autre est retire (jamais supprime)
  modifierClaim(r, 3, { notion: 'zone-de-cession' });
  eq(lancer(notions(r)).status, 0, 'passe 3');
  const p3 = lire(r);
  eq(
    [parSlug(p3, 'zone-de-cession').notionId, parSlug(p3, 'zone-de-cession').statut],
    ['comprehension-de-marche.zone-de-cession', 'active'],
  );
  eq(
    [parSlug(p3, 'zone-vendeuse').notionId, parSlug(p3, 'zone-vendeuse').statut],
    ['analyse-technique-et-gestion.zone-vendeuse', 'retiree'],
  );
  eq(p3.notions.length, 4, 'aucune notion supprimee');
});

t('--part-cadre : lignes exactes, retirees exclues, minutes par chapitre', () => {
  const r = racine();
  lancer(notions(r));
  const s = lancer(['--part-cadre', r]);
  eq(s.status, 0, s.stderr);
  // attendu change avec la regle (M8-10) : les minutes viennent des chapitres entiers, plus des ancres des notions ;
  // SANS-LIBELLE, NOTIONS-CONFLIT, MINUTES-AUTRE, MINUTES-EGALITE, MINUTES-COUVERTES, MINUTES-VIDEO, IDENTIFIANTS neufs
  const fin =
    'MINUTES-BIAIS 1.0\nMINUTES-TECHNIQUE 1.0\nMINUTES-AUTRE 0.5\nMINUTES-EGALITE 0.0\nMINUTES-COUVERTES 2.5\nMINUTES-VIDEO 3.0\nIDENTIFIANTS 1/2\n';
  eq(
    s.stdout,
    `NOTIONS 3\nBIAIS 1\nTECHNIQUE 1\nAUTRE 1\nSANS-CADRE 0\nSANS-LIBELLE 2\nCADRE-CONFLIT 0\nNOTIONS-CONFLIT 0\n${fin}`,
  );
  const p = join(r, 'notions', `${ID}.json`);
  const d = lireJson(p);
  d.notions[0].cadre = null;
  d.notions[1].statut = 'retiree';
  ecrireJson(p, d);
  // les notions changent, les minutes non : elles ne dependent plus de ce que le redacteur a extrait en notions
  eq(
    lancer(['--part-cadre', r]).stdout,
    `NOTIONS 2\nBIAIS 0\nTECHNIQUE 1\nAUTRE 0\nSANS-CADRE 1\nSANS-LIBELLE 1\nCADRE-CONFLIT 0\nNOTIONS-CONFLIT 0\n${fin}`,
  );
});

t(
  'M8-10 : un chapitre compte sa duree entiere au cadre majoritaire de ses SOUTENU ; densite sans effet ; egalite a part',
  () => {
    const r = racine();
    lancer(notions(r));
    const attendu =
      'MINUTES-BIAIS 1.0|MINUTES-TECHNIQUE 1.0|MINUTES-AUTRE 0.5|MINUTES-EGALITE 0.0|MINUTES-COUVERTES 2.5|MINUTES-VIDEO 3.0|IDENTIFIANTS 1/2';
    eq(minutes(lancer(['--part-cadre', r]).stdout), attendu, 'base');
    // un redacteur deux fois plus dense : un claim biais SOUTENU de plus au chapitre 1 ne change aucune minute
    const pc = join(r, 'claims', `${ID}.json`);
    const c = lireJson(pc);
    const { libelleNotion, ...copie } = c.claims[0];
    c.claims.push({ ...copie, id: cid(12), cueIndex: 1, cueFin: 1 });
    ecrireJson(pc, c);
    const pv = join(r, 'verdicts', `${ID}.json`);
    const v = lireJson(pv);
    v.verdicts.push({ ...v.verdicts[0], claimId: cid(12) });
    ecrireJson(pv, v);
    eq(minutes(lancer(['--part-cadre', r]).stdout), attendu, 'densite doublee');
    // egalite au chapitre 2 (un technique, un biais) : dite, comptee a part, jamais rangee en autre
    modifierClaim(r, 9, { cadre: 'biais' });
    eq(
      minutes(lancer(['--part-cadre', r]).stdout),
      `MINUTES-BIAIS 1.0|MINUTES-TECHNIQUE 0.0|MINUTES-AUTRE 0.5|CHAPITRE-EGALITE ${ID} 2|MINUTES-EGALITE 1.0|MINUTES-COUVERTES 2.5|MINUTES-VIDEO 3.0|IDENTIFIANTS 1/2`,
      'egalite',
    );
  },
);

t(
  'M5-06 : une notion de deux videos du meme module compte une fois ; cadre discordant = CADRE-CONFLIT',
  () => {
    const r = racine();
    lancer(notions(r));
    const p = join(r, 'notions', `${ID}.json`);
    const d = lireJson(p);
    const autre = { ...d, videoId: '1000000009' };
    ecrireJson(join(r, 'notions', '1000000009.json'), autre);
    const s = lancer(['--part-cadre', r]).stdout;
    vrai(s.startsWith('NOTIONS 3\n') && s.includes('CADRE-CONFLIT 0\n'), s);
    const active = autre.notions.findIndex((n) => n.statut === 'active' && n.cadre === 'technique');
    autre.notions[active] = { ...autre.notions[active], cadre: 'biais' };
    ecrireJson(join(r, 'notions', '1000000009.json'), autre);
    const s2 = lancer(['--part-cadre', r]).stdout;
    vrai(
      s2.startsWith('NOTIONS 3\n') &&
        s2.includes('CADRE-CONFLIT 1\n') &&
        s2.includes('NOTION-CONFLIT comprehension-de-marche.zone-de-cession\n') &&
        s2.includes('NOTIONS-CONFLIT 1\n'),
      s2,
    );
  },
);

t(
  'M5-06 : un notionId deja present dans le module reprend libelle et cadre ; l ecart local est nomme',
  () => {
    const r = racine();
    lancer(notions(r));
    deuxiemeVideo(r);
    modifierClaim(r, 1, { libelleNotion: 'mon biais' }, ID2);
    modifierClaim(r, 3, { cadre: 'biais' }, ID2);
    const s = lancer(notions(r, ID2));
    eq(s.status, 0, s.stderr);
    eq(
      s.stdout,
      'NOTIONS-ACTIVES 3\nNOTIONS-RETIREES 0\nECARTES 6\nNOTION-EGALE-MODULE 0\nSANS-LIBELLE 2\nREPRISES 3\n' +
        'ECART-REPRIS comprehension-de-marche.biais-directeur libelle\n' +
        'ECART-REPRIS comprehension-de-marche.zone-de-cession cadre\n' +
        `ECARTS-REPRIS 2\nECRIT notions/${ID2}.json\n`,
    );
    const d2 = lire(r, ID2);
    eq(
      [parSlug(d2, 'biais-directeur').libelle, parSlug(d2, 'zone-de-cession').cadre],
      ['poser mon biais', 'technique'],
    );
    const pc = lancer(['--part-cadre', r]).stdout;
    vrai(
      pc.startsWith('NOTIONS 3\n') &&
        pc.includes('NOTIONS-CONFLIT 0\n') &&
        !pc.includes('NOTION-CONFLIT '),
      pc,
    );
    // lecture fusionnee : une notion, ses claims et ses ancres par video
    const f = F.notionsFusionnees(r).find(
      (x) => x.notionId === 'comprehension-de-marche.biais-directeur',
    );
    eq(
      f.videos.map((v) => [v.videoId, v.claims, v.ancres]),
      [
        [ID, [cid(1), cid(2)], [{ debutMs: 0, finMs: 60000 }]],
        [ID2, [cid(1, ID2), cid(2, ID2)], [{ debutMs: 0, finMs: 60000 }]],
      ],
    );
    // un libelle edite dans une seule video : NOTION-CONFLIT nomme et compte, le cadre reste sans conflit
    const p2 = join(r, 'notions', `${ID2}.json`);
    const d = lireJson(p2);
    parSlug(d, 'lecture-mixte').libelle = 'lecture mixte';
    ecrireJson(p2, d);
    const q = lancer(['--part-cadre', r]).stdout;
    vrai(
      q.includes(
        'CADRE-CONFLIT 0\nNOTION-CONFLIT comprehension-de-marche.lecture-mixte\nNOTIONS-CONFLIT 1\n',
      ),
      q,
    );
  },
);

t(
  'M1-10 : la sortie REELLE de --notions (reprise, retiree d ancien format) valide son schema',
  () => {
    const r = racine();
    lancer(notions(r));
    // un fichier d'ancien format (sans enonces ni alias) comme passe precedente : sa retiree doit rester au schema
    const p = join(r, 'notions', `${ID}.json`);
    const d = lireJson(p);
    for (const x of d.notions) {
      delete x.enonces;
      delete x.alias;
    }
    ecrireJson(p, d);
    modifierClaim(r, 3, { notion: 'zone vendeuse' });
    eq(lancer(notions(r)).status, 0, 'passe 2');
    deuxiemeVideo(r);
    eq(lancer(notions(r, ID2)).status, 0, 'video 2');
    const schema = lireJson(join(ICI, '..', 'schemas', 'notions.schema.json'));
    for (const id of [ID, ID2]) eq(validerDocument(schema, lire(r, id)), [], `notions/${id}.json`);
    eq(parSlug(lire(r), 'zone-de-cession').statut, 'retiree');
    eq(
      validerDocument(
        lireJson(join(ICI, '..', 'schemas', 'chapitres.schema.json')),
        lireJson(join(FIX, 'racine', 'chapitres', `${ID}.json`)),
      ),
      [],
      'fixture chapitres',
    );
  },
);

t('mesure impossible : code 2 et FAIL-AVEUGLE', () => {
  const r = racine();
  const a = lancer(['--part-cadre', r]);
  eq(
    [a.status, /^FAIL-AVEUGLE entree absente : notions\//.test(a.stderr)],
    [2, true],
    'notions absent',
  );
  eq(lancer(['--paires', r]).status, 2, 'paires sans notions');
  rmSync(join(r, 'verdicts', `${ID}.json`));
  const b = lancer(notions(r));
  eq(
    [b.status, b.stderr.startsWith('FAIL-AVEUGLE entree absente : verdicts/')],
    [2, true],
    'verdicts absent',
  );
  writeFileSync(join(r, 'verdicts', `${ID}.json`), '{"verdicts": {}}');
  eq(lancer(notions(r)).status, 2, 'schema verdicts casse');
  eq(lancer(['--inconnu']).status, 2, 'mode inconnu');
  // sans manifeste, IDENTIFIANTS k/N n'a pas de denominateur : aveugle (M8-10)
  const c = racine();
  lancer(notions(c));
  rmSync(join(c, 'corpus', 'MANIFESTE.json'));
  const m = lancer(['--part-cadre', c]);
  eq(
    [m.status, m.stderr.startsWith('FAIL-AVEUGLE entree absente : corpus/MANIFESTE.json')],
    [2, true],
    m.stderr,
  );
});

t(
  '--a-tourner : regles non localisees, part par chapitre sans cible chiffree, ce qu aucune minute ne soutient',
  () => {
    const r = racine();
    lancer(notions(r));
    const s = lancer(['--a-tourner', r, CONSTITUTION]);
    eq(s.status, 0, `code (${s.stderr})`);
    // attendu change avec la regle (M8-10) : PART-BIAIS retiree (le 80/20 est un cadre), SANS-SOUTIEN neuve
    eq(
      s.stdout,
      'REGLES 3\nREGLES-A-TOURNER 2\nNOTIONS-BIAIS 1\nMODULES-SANS-VIDEO 5\nPROPFIRMS-A-REMPLACER 1\nSANS-SOUTIEN 1\nECRIT a-tourner.md\n',
    );
    const md = readFileSync(join(r, 'a-tourner.md'), 'utf8');
    vrai(
      md.includes('processus avant le resultat') && md.includes('cession des vendeurs'),
      'regles non localisees absentes',
    );
    vrai(!md.includes('le biais se pose avant la seance'), 'la regle localisee ne doit pas y etre');
    vrai(
      md.includes('- comprehension-de-marche.biais-directeur (poser mon biais) : 1.0 min'),
      'notion biais absente',
    );
    vrai(
      !/a tourner pour (atteindre|revenir)|ecart a 80/.test(md),
      'cible chiffree encore imprimee',
    );
    vrai(md.includes('- minutes couvertes : 2.5 sur 3.0 minutes de video'), 'denominateur absent');
    vrai(md.includes('- identifiants mesures : 1/2'), 'identifiants absents');
    vrai(md.includes('- vimeo:1000000002 : servi, non mesure'), 'id non mesure absent');
    for (const m of [
      'independance-education',
      'parametres-tradingview',
      'analyse-technique-et-gestion',
      'gestion-du-risque',
      'sites-importants',
    ])
      vrai(md.includes(`- ${m}\n`), `module ${m}`);
    vrai(md.includes('- vimeo:1000000002 (principale'), 'video prop firms absente');
    vrai(
      md.includes('produitPar: fiches.mjs --a-tourner . constitution.md'),
      'produitPar sans chemin prive',
    );
  },
);

t('--a-tourner : localisateur hors cue non resolu, bloc 8 quater absent = aveugle', () => {
  const regles = reglesQuater(
    '## 8 quater. X\n\n- Regle : a · vimeo:1000000001 09:59 ·\n  FAIT.\n- Autre puce\n\n## 9. Y\n- Règle : hors bloc\n',
  );
  eq(
    regles.map((x) => [x.ligne, x.texte]),
    [[3, 'Regle : a · vimeo:1000000001 09:59 · FAIT.']],
  );
  const r = racine();
  lancer(notions(r));
  const c = join(r, 'constitution-hors-cue.md');
  writeFileSync(c, '## 8 quater. X\n\n- Règle : a · vimeo:1000000001 09:59 · FAIT.\n');
  eq(lancer(['--a-tourner', r, c]).stdout.split('\n').slice(0, 2), [
    'REGLES 1',
    'REGLES-A-TOURNER 1',
  ]);
  writeFileSync(c, '# sans bloc\n');
  eq(lancer(['--a-tourner', r, c]).status, 2);
});

t('R1-m3 : la racine fixture valide contre les schemas actuels, hors l invalidite voulue', () => {
  const r = spawnSync(
    process.execPath,
    [join(ICI, '..', 'pipeline.mjs'), '--schemas', join(FIX, 'racine')],
    { encoding: 'utf8' },
  );
  // Invalidite voulue, la seule admise : claims[9] porte une notion vide pour eprouver l'ecart sans notion (la porte
  // la refuserait en amont). Tout autre INVALIDE est une fixture perimee.
  eq(
    r.stdout,
    'FICHIERS 5\nINVALIDE claims/1000000001.json $.claims[9].notion pattern ^[a-z0-9]+(-[a-z0-9]+)*$\n',
  );
});

t('D4 : le run.json des notions porte sha256Code et sha256Reprises', () => {
  const r = racine();
  eq(lancer(notions(r)).status, 0);
  const run = lireJson(join(r, 'notions', `${ID}.run.json`));
  vrai(/^[0-9a-f]{64}$/.test(String(run.sha256Code)), 'sha256Code absent');
  vrai(/^[0-9a-f]{64}$/.test(String(run.sha256Reprises)), 'sha256Reprises absent');
});
if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
