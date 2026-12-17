// Banc de normaliser.mjs : node test/normaliser.test.mjs -> OK n/n (code 0) ou KO ... (code 1).
// Fixtures entierement FICTIVES : identifiant 1000000001, prenom invente "Leurrine", nom invente "Brumevent".
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256Texte } from '../lib/commun.mjs';
import {
  chargerPrenoms,
  detecterFuitesTexte,
  homographesMembres,
  liens,
  verifierTable,
  preparerTable,
  normaliserCues,
  deriverTexte,
  zonesCassees,
  temoinFuites,
  MARQUE_ABANDON,
  ALGO_PRENOMS,
} from '../normaliser.mjs';

const OUTIL = join(dirname(fileURLToPath(import.meta.url)), '..', 'normaliser.mjs');
const ID = '1000000001';
// Ce banc part au depot public et --fuites balaie toutes les familles sans exemption ; aucun lien, courriel ni
// telephone n'est ecrit dans son TEXTE : les memes chaines se construisent a l'execution, en morceaux.
const FATHOM = ['https://fathom', 'video/'].join('.');
const DISCORD_GG = ['discord', 'gg/'].join('.');
const DISCORD_INVITE = ['https://discord', 'com/invite/'].join('.');
const DISCORD_DIT = ['discord', 'point gg'].join(' ');
const COURRIEL = ['leur.rine', 'exemple.invalid'].join('@');
const tel = (sep) => ['06', '00', '00', '00', '01'].join(sep);
const TEL_INTL = ['+33', '6', '00', '00', '00', '02'].join(' ');
const resultats = [];
function cas(nom, fn) {
  try {
    const ok = fn();
    resultats.push([nom, ok === true, ok === true ? '' : String(ok)]);
  } catch (e) {
    resultats.push([nom, false, e.message]);
  }
}
const lancer = (...a) => spawnSync(process.execPath, [OUTIL, ...a], { encoding: 'utf8' });
const tmp = () => mkdtempSync(join(tmpdir(), 'normaliser-test-'));
const ecrire = (p, t) => {
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, t, 'utf8');
};
const lignes = (s, prefixe) => s.split('\n').filter((l) => l.startsWith(prefixe));

// Toute liste declare ALGO_PRENOMS (forme accentuee ET forme repliee de chaque nom).
const PR = {
  algo: ALGO_PRENOMS,
  empreintes: [sha256Texte('leurrine')],
  nomsFamille: [sha256Texte('brumevent')],
  exclus: ['patience'],
};
const P = () => chargerPrenoms(PR);

// ---- fonctions de controle ----
cas(
  'texte sain : 0 fuite',
  () =>
    detecterFuitesTexte('Le prix revient sur la zone, patience avant le signal.', P()).length === 0,
);
cas('temoin de la porte : 2 fuites (prenom, fathom), patience exclu', () => {
  const f = detecterFuitesTexte('salut Leurrine, lien ' + FATHOM + 'share/x et patience', P());
  return f.join(',') === 'prenom,fathom' || f.join(',');
});
cas(
  'M2-08 : un mot exclu qui est AUSSI un prenom de membre est retire, et la collision se compte',
  () => {
    const p = P();
    p.prenoms.add(sha256Texte('patience'));
    const f = detecterFuitesTexte('merci patience pour ta question', p);
    return (
      (f.join(',') === 'prenom' && homographesMembres(p) === 1 && homographesMembres(P()) === 0) ||
      f.join(',')
    );
  },
);
cas('M5-08 : prenom accentue ou sans accent, compose avec espace', () => {
  const p = chargerPrenoms({
    algo: ALGO_PRENOMS,
    empreintes: [sha256Texte('kevin'), sha256Texte('jean-paul')],
  });
  const n = (t) => detecterFuitesTexte(t, p).length;
  return (
    (n('merci Kevin') === 1 &&
      n('merci Kévin') === 1 &&
      n('merci Jean-Paul') === 1 &&
      n('merci Jean Paul') === 1) ||
    [n('merci Kevin'), n('merci Kévin'), n('merci Jean-Paul'), n('merci Jean Paul')].join(',')
  );
});
cas('M5-09 : code Discord apres une espace, et forme dite', () => {
  const a = liens('rejoins ' + DISCORD_GG + ' fxcode12 ce soir');
  const b = liens('rejoins ' + DISCORD_DIT + ' slash fxcode12');
  return (
    (a.length === 1 &&
      a[0].fin === ('rejoins ' + DISCORD_GG + ' fxcode12').length &&
      b.length === 1) ||
    JSON.stringify([a, b])
  );
});
cas('quatre familles, compose et casse', () => {
  const f = detecterFuitesTexte(
    'LEURRINE Brumevent et Jean-Leurrine : ' + DISCORD_GG + 'abc puis ' + DISCORD_INVITE + 'xyz',
    P(),
  );
  return f.sort().join(',') === 'discord,discord,nom-famille,prenom,prenom' || f.join(',');
});
cas(
  'prenoms.json casse : null',
  () => chargerPrenoms({ empreintes: ['zz'] }) === null && chargerPrenoms({}) === null,
);
cas(
  'prenoms.json sans nomsFamille accepte',
  () => chargerPrenoms({ algo: ALGO_PRENOMS, empreintes: [sha256Texte('leurrine')] }) !== null,
);
// Une liste hachee AVEC accents seulement laissait passer « Leurrine » quand la liste portait « Léurrine ».
// Le format se restreint a l'entree : sans la declaration des deux formes, la liste est refusee (code 2 en ligne de commande).
cas('M10-03 : liste a l ancien algo, ou sans algo : refusee', () => {
  const e = [sha256Texte('léurrine')];
  return (
    (chargerPrenoms({ algo: 'sha256(minuscules(nfc(jeton)))', empreintes: e }) === null &&
      chargerPrenoms({ empreintes: e }) === null) ||
    'ancienne liste acceptee'
  );
});
cas('M10-03 : liste aux deux formes, texte avec, sans ou autre accent : prenom', () => {
  const p = chargerPrenoms({
    algo: ALGO_PRENOMS,
    empreintes: [sha256Texte('léurrine'), sha256Texte('leurrine')],
  });
  const n = (t) => detecterFuitesTexte(t, p).length;
  return (
    (n('merci Léurrine') === 1 && n('merci Leurrine') === 1 && n('merci Lèurrine') === 1) ||
    [n('merci Léurrine'), n('merci Leurrine'), n('merci Lèurrine')].join(',')
  );
});
cas('M10-03 : le contrat imprime le format exact de la liste', () => {
  const r = lancer('--contrat');
  return (r.status === 0 && r.stdout.includes(ALGO_PRENOMS)) || 'contrat sans ALGO_PRENOMS';
});
cas('M10-03 : --ingerer et --fuites refusent une liste a l ancien algo (code 2)', () => {
  const D = tmp();
  ecrire(join(D, 'n.md'), 'salut Leurrine\n');
  const fp = join(tmp(), 'pr.json');
  ecrire(
    fp,
    JSON.stringify({
      algo: 'sha256(minuscules(nfc(jeton)))',
      empreintes: [sha256Texte('leurrine')],
    }),
  );
  const r = lancer('--fuites', D, fp);
  return (r.status === 2 && /FAIL-AVEUGLE/.test(r.stderr)) || `${r.status} ${r.stderr}`;
});

const TABLE = {
  entrees: [
    { forme: 'M 5', remplacement: 'M5', classe: 'non-ambigue', statut: 'SUR' },
    { forme: 'ichor', remplacement: 'Ichor', classe: 'non-ambigue', statut: 'LAPSUS' },
    { forme: 'bougie', remplacement: 'chandelle', classe: 'ambigue', statut: 'INCERTAIN' },
    { forme: 'M15', classe: 'non-ambigue', statut: 'ABANDONNE' },
  ],
};
cas('table saine : 0 hors bornes', () => {
  const v = verifierTable(TABLE);
  return (v.n === 4 && v.fautives.length === 0) || JSON.stringify(v);
});
cas('table fautive : 4 mots, chiffres differents, enum, doublon', () => {
  const v = verifierTable({
    entrees: [
      { forme: 'un deux trois quatre', remplacement: 'x', classe: 'non-ambigue', statut: 'SUR' },
      { forme: 'RR 1', remplacement: 'RR2', classe: 'non-ambigue', statut: 'SUR' },
      { forme: 'zone', remplacement: 'zone', classe: 'autre', statut: 'SUR' },
      { forme: 'RR 3', remplacement: 'RR3', classe: 'non-ambigue', statut: 'SUR' },
      { forme: 'RR 3', remplacement: 'RR3', classe: 'non-ambigue', statut: 'SUR' },
      {
        forme: 'une phrase ambigue de six mots',
        remplacement: 'y',
        classe: 'ambigue',
        statut: 'INCERTAIN',
      },
    ],
  });
  return v.fautives.join('|') === 'un deux trois quatre|RR 1|zone|RR 3' || v.fautives.join('|');
});
cas('normaliserCues : table, casse stricte, mot entier, ambigue, abandon, lien, personne', () => {
  const cues = [
    { i: 0, debutMs: 0, finMs: 2000, texte: 'On regarde le M 5 puis m 5 et M 50' },
    { i: 1, debutMs: 2000, finMs: 4000, texte: 'la bougie de ichor, merci Leurrine' },
    { i: 2, debutMs: 4000, finMs: 6000, texte: FATHOM + 'share/abc' },
    { i: 3, debutMs: 6000, finMs: 9000, texte: 'on passait en m15 avant' },
  ];
  const r = normaliserCues(cues, preparerTable(TABLE), P());
  // table sans casse : « m 5 » devient aussi M5 ; « M 50 » reste (mot entier)
  const att = [
    'On regarde le M5 puis M5 et M 50',
    'la bougie de Ichor, merci [membre]',
    '[lien retire]',
    `on passait en m15 avant [${MARQUE_ABANDON}]`,
  ];
  if (r.lignes.join('\n') !== att.join('\n')) return r.lignes.join(' / ');
  if (r.cues.map((c) => c.i).join(',') !== '0,1,2,3' || r.cues[3].debutMs !== 6000)
    return 'indices ou temps';
  const c = r.comptes;
  return (
    (c.remplacements === 3 &&
      c.incertains === 1 &&
      c.abandonnes === 1 &&
      c.prenoms === 1 &&
      c.fathom === 1 &&
      c['cues-vides'] === 0) ||
    JSON.stringify(c)
  );
});
cas('cue vide apres normalisation : retire, indices restent contigus', () => {
  const r = normaliserCues(
    [
      { i: 0, debutMs: 0, finMs: 1, texte: '   ' },
      { i: 1, debutMs: 1, finMs: 2, texte: 'zone' },
    ],
    preparerTable(TABLE),
    P(),
  );
  return (
    (r.cues.length === 1 &&
      r.cues[0].i === 0 &&
      r.cues[0].debutMs === 1 &&
      r.comptes['cues-vides'] === 1) ||
    JSON.stringify(r.cues)
  );
});
cas('pas de chainage des remplacements', () => {
  const T = preparerTable({
    entrees: [
      { forme: 'a b', remplacement: 'c d', classe: 'non-ambigue', statut: 'SUR' },
      { forme: 'c d', remplacement: 'e f', classe: 'non-ambigue', statut: 'SUR' },
    ],
  });
  return normaliserCues([{ i: 0, debutMs: 0, finMs: 1, texte: 'a b' }], T, P()).lignes[0] === 'c d';
});
const CANON = [
  '\\bM5\\b',
  '\\bM15\\b',
  '13 ?h ?(-|a|à) ?16 ?h',
  'coupure (à )?20 ?h',
  'sans partielle',
];
cas(
  'regex ABANDONNE : motif canonique applique tel quel, sans casse, jamais comme un litteral',
  () => {
    const T = preparerTable({
      entrees: CANON.map((forme) => ({
        forme,
        classe: 'ambigue',
        statut: 'ABANDONNE',
        regex: true,
      })),
    });
    const r = normaliserCues(
      [
        { i: 0, debutMs: 0, finMs: 1, texte: 'on tradait de 13 h à 16 h' },
        { i: 1, debutMs: 1, finMs: 2, texte: 'le m5 du matin' },
        { i: 2, debutMs: 2, finMs: 3, texte: 'Coupure à 20h, sans partielle' },
        { i: 3, debutMs: 3, finMs: 4, texte: 'une partielle au premier objectif, M50 et M150' },
      ],
      T,
      P(),
    );
    const marques = r.lignes.map((l) => l.endsWith(`[${MARQUE_ABANDON}]`));
    return (
      (marques.join(',') === 'true,true,true,false' && r.comptes.abandonnes === 3) ||
      `${marques.join(',')} ${r.lignes.join(' / ')}`
    );
  },
);
cas(
  'regex : motif invalide, statut autre que ABANDONNE, classe non ambigue ou regex non vrai : HORS-BORNES',
  () => {
    const v = verifierTable({
      entrees: [
        { forme: '(M5', classe: 'ambigue', statut: 'ABANDONNE', regex: true },
        { forme: '\\bM30\\b', classe: 'ambigue', statut: 'INCERTAIN', regex: true },
        { forme: '\\bM60\\b', classe: 'non-ambigue', statut: 'ABANDONNE', regex: true },
        { forme: '\\bH4\\b', classe: 'ambigue', statut: 'ABANDONNE', regex: 'oui' },
        { forme: '\\bD1\\b', classe: 'ambigue', statut: 'ABANDONNE', regex: true },
      ],
    });
    return v.fautives.join('|') === '(M5|\\bM30\\b|\\bM60\\b|\\bH4\\b' || v.fautives.join('|');
  },
);
cas('cues casses : jeton long, URL et TradingView exclus, zones contigues', () => {
  const long = 'x'.repeat(30);
  const z = zonesCassees([
    { debutMs: 0, finMs: 1000, texte: `debut ${long}` },
    { debutMs: 1000, finMs: 2000, texte: `${long}suite` },
    {
      debutMs: 2000,
      finMs: 3000,
      texte: 'https://www.tradingview.com/chart/abcdefghijklmnopqrstuvwxyz0123',
    },
    { debutMs: 3000, finMs: 4000, texte: `fin ${long}` },
  ]);
  return (
    (z.n === 3 &&
      JSON.stringify(z.zones) === '[{"debutMs":0,"finMs":2000},{"debutMs":3000,"finMs":4000}]') ||
    JSON.stringify(z)
  );
});
cas('temoin interne : rouge', () => temoinFuites().rouge === true);

// ---- lignes de commande ----
cas('--contrat : code 0', () => {
  const r = lancer('--contrat');
  return (r.status === 0 && r.stdout.includes('--fuites')) || r.status;
});
cas('--temoin : code 1, ROUGE normaliser', () => {
  const r = lancer('--temoin');
  return (r.status === 1 && r.stdout.startsWith('ROUGE normaliser')) || `${r.status} ${r.stdout}`;
});
cas('sans mode : code 2 FAIL-AVEUGLE', () => {
  const r = lancer();
  return (r.status === 2 && r.stderr.startsWith('FAIL-AVEUGLE')) || r.status;
});

const R = tmp();
// La sortie ASR brute vit dans l'abri, jamais sous contenu@ (contrat Manifeste).
const ABRI = tmp();
const FASR = join(ABRI, 'asr', `${ID}.asr.json`);
// Regle changee par D-1 : prenoms.json est reversible par dictionnaire, il vit dans l'abri, jamais sous la
// racine traitee (qui le refuse en FAIL-AVEUGLE).
const PRF = join(ABRI, 'prenoms.json');
ecrire(PRF, JSON.stringify(PR));
ecrire(join(R, 'corpus', 'normalisation.json'), JSON.stringify(TABLE));
ecrire(
  FASR,
  JSON.stringify({
    id: ID,
    produitPar: 'fixture',
    // L'ingestion juge l'asr.json par asr.schema.json ; la fixture y est donc conforme.
    modele: 'large-v3',
    snapshot: 'fictif',
    resegment: true,
    sha256Entree: 'a'.repeat(64),
    sha256Termes: 'b'.repeat(64),
    device: 'cpu',
    computeType: 'int8',
    parametres: {},
    langueDetectee: 'fr',
    dureeMs: 9000,
    cues: [
      { i: 0, debutMs: 0, finMs: 3000, texte: 'Bonjour Leurrine et Brumevent, on regarde le M 5.' },
      {
        i: 1,
        debutMs: 3000,
        finMs: 6000,
        texte: 'Le lien est ' + DISCORD_GG + 'fictif, la bougie compte.',
      },
      { i: 2, debutMs: 6000, finMs: 9000, texte: 'Avant on prenait le M15 pour entrer.' },
    ],
    mots: [],
  }),
);
const ingerer = () =>
  lancer(
    '--ingerer',
    '--asr',
    FASR,
    '--table',
    join(R, 'corpus', 'normalisation.json'),
    '--prenoms',
    PRF,
    '--id',
    ID,
    '--racine',
    R,
  );
const r1 = ingerer();
const fCues = join(R, 'corpus', 'norm', `${ID}.cues.json`);
const fNorm = join(R, 'corpus', 'norm', `${ID}.norm.md`);
cas(
  '--ingerer : code 0 et six sorties',
  () =>
    (r1.status === 0 &&
      [
        fCues,
        fNorm,
        join(R, 'corpus', 'norm', `${ID}.run.json`),
        join(R, 'corpus', 'anonymisation.log'),
        join(R, 'preuves', '02', 'normalisation', `${ID}.tsv`),
      ].every(existsSync)) ||
    `${r1.status} ${r1.stderr}`,
);
cas('--ingerer : cues.json au format, indices contigus, anonymise', () => {
  const d = JSON.parse(readFileSync(fCues, 'utf8'));
  const t = d.cues.map((c) => c.texte).join(' | ');
  return (
    (d.videoId === ID &&
      d.origine === 'asr-local' &&
      !/\d{2}:\d{2}/.test(d.produitPar) &&
      d.cues.map((c) => c.i).join(',') === '0,1,2' &&
      t ===
        'Bonjour [membre] et [membre], on regarde le M5. | Le lien est [lien retire], la bougie compte. | Avant on prenait le M15 pour entrer.') ||
    t
  );
});
cas(
  '--ingerer : norm.md marque le cadre abandonne',
  () =>
    readFileSync(fNorm, 'utf8').split('\n')[2] ===
    `Avant on prenait le M15 pour entrer. [${MARQUE_ABANDON}]`,
);
cas('--ingerer : journal de comptes sans aucun mot remplace', () => {
  const log = readFileSync(join(R, 'corpus', 'anonymisation.log'), 'utf8');
  return (
    (/prenoms=1\tnoms-famille=1\tfathom=0\tdiscord=1\tremplacements=1\tincertains=1\tabandonnes=1/.test(
      log,
    ) &&
      !/leurrine|brumevent|fictif/i.test(log)) ||
    log
  );
});
// Regle changee par D-1 : le journal portait 12 hexadecimaux de l'empreinte sans cle ; il porte un rang
// (prenom#<k>, nom-famille#<k>, k = rang 1-base dans la liste triee), et aucune suite hexadecimale d'au moins 8 signes.
cas('--ingerer : detail prive sans nom en clair ni empreinte, un rang', () => {
  const t = readFileSync(join(R, 'preuves', '02', 'normalisation', `${ID}.tsv`), 'utf8');
  return (
    (!/leurrine|brumevent/i.test(t) &&
      /\tPRENOM\tprenom#1(?:\n|$)/.test(t) &&
      /\tNOM-FAMILLE\tnom-famille#1(?:\n|$)/.test(t) &&
      !/[0-9a-f]{8}/i.test(t) &&
      /\tINCERTAIN\tbougie/.test(t)) ||
    t
  );
});
const avant =
  readFileSync(fCues, 'utf8') +
  readFileSync(fNorm, 'utf8') +
  readFileSync(join(R, 'corpus', 'anonymisation.log'), 'utf8');
const r2 = ingerer();
cas(
  '--ingerer : deux passes rendent les memes octets',
  () =>
    (r2.status === 0 &&
      avant ===
        readFileSync(fCues, 'utf8') +
          readFileSync(fNorm, 'utf8') +
          readFileSync(join(R, 'corpus', 'anonymisation.log'), 'utf8')) ||
    'octets differents',
);
// L'ingestion juge l'asr.json par asr.schema.json (validerDocument, un seul juge) ; la sortie
// d'un asr-local.py lance sans --termes (sha256Termes null) est refusee avant toute ecriture.
cas('--ingerer V1-M2 : asr.json hors schema (sha256Termes null) -> code 2, rien ecrit', () => {
  const f = join(ABRI, 'asr', 'hors-schema.asr.json');
  ecrire(f, JSON.stringify({ ...JSON.parse(readFileSync(FASR, 'utf8')), sha256Termes: null }));
  const rx = tmp();
  const r = lancer(
    '--ingerer',
    '--asr',
    f,
    '--table',
    join(R, 'corpus', 'normalisation.json'),
    '--prenoms',
    PRF,
    '--id',
    ID,
    '--racine',
    rx,
  );
  return (
    r.status === 2 &&
    /FAIL-AVEUGLE .*schema/.test(r.stderr) &&
    !existsSync(join(rx, 'corpus', 'norm'))
  );
});
cas('--ingerer : id different de asr.id -> code 2 et failli-faux', () => {
  const r = lancer(
    '--ingerer',
    '--asr',
    FASR,
    '--table',
    join(R, 'corpus', 'normalisation.json'),
    '--prenoms',
    PRF,
    '--id',
    '1000000002',
    '--racine',
    R,
  );
  return (
    (r.status === 2 &&
      r.stderr.startsWith('FAIL-AVEUGLE') &&
      existsSync(join(R, 'preuves', '02', 'failli-faux.tsv'))) ||
    r.status
  );
});

// Regle changee par WP4a : corpus/sources et corpus/vtt ne portent plus que des derives
// anonymises, donc ils SONT balayes (.vtt compris) ; seules les preuves restent hors balayage.
ecrire(join(R, 'corpus', 'sources', `${ID}.txt`), 'Bonjour [membre], la bougie compte.');
ecrire(
  join(R, 'corpus', 'vtt', `${ID}.vtt`),
  'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nBonjour [membre]\n',
);
ecrire(join(R, 'corpus', 'norm', 'image.png'), 'Leurrine');
// Regle changee par D-1, R1-m7 et R4-m1 : prenoms.json est sorti de la racine (-1), anonymisation.log (.log) et
// preuves/02/failli-faux.tsv sont balayes (+2), 7 devient 8 ; l'image.png hors liste blanche est nommee HORS.
cas('--fuites sur la racine ingeree : 0 fuite, derives .txt et .vtt compris', () => {
  const r = lancer('--fuites', R, PRF);
  const f = lignes(r.stdout, 'FICHIERS ')[0];
  return (
    (r.status === 0 &&
      f === 'FICHIERS 8' &&
      lignes(r.stdout, 'FUITE ').length === 0 &&
      lignes(r.stdout, 'FUITES 0').length === 1 &&
      lignes(r.stdout, 'BRUTS 0').length === 1 &&
      lignes(r.stdout, 'HORS ').join('|') === 'HORS corpus/norm/image.png' &&
      lignes(r.stdout, 'HORS-LISTE 1').length === 1 &&
      lignes(r.stdout, 'PRENOMS-DANS-DEPOT 0').length === 1) ||
    r.stdout + r.stderr
  );
});
cas('--fuites (M7-04) : une piste .vtt non anonymisee sous corpus/vtt est une fuite', () => {
  const D = tmp();
  ecrire(
    join(D, 'corpus', 'vtt', `${ID}.vtt`),
    'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nmerci Leurrine\n',
  );
  const r = lancer('--fuites', D, PRF);
  return (
    (r.status === 0 &&
      lignes(r.stdout, 'FUITE ').join('|') === `FUITE prenom corpus/vtt/${ID}.vtt`) ||
    r.stdout + r.stderr
  );
});
cas('--fuites (M7-04) : un brut ASR ou Vimeo pose dans contenu@ est nomme BRUT et balaye', () => {
  const D = tmp();
  ecrire(join(D, 'corpus', 'norm', `${ID}.asr.json`), '{"cues":[{"texte":"Leurrine"}]}');
  ecrire(
    join(D, 'corpus', 'norm', `${ID}.asr.vtt`),
    'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nBrumevent\n',
  );
  ecrire(join(D, 'corpus', 'vtt', `${ID}.fr-x-autogen.vtt`), 'WEBVTT\n');
  const r = lancer('--fuites', D, PRF);
  const b = lignes(r.stdout, 'BRUT ').sort().join('|');
  return (
    (r.status === 0 &&
      lignes(r.stdout, 'FUITES 2').length === 1 &&
      b ===
        `BRUT corpus/norm/${ID}.asr.json|BRUT corpus/norm/${ID}.asr.vtt|BRUT corpus/vtt/${ID}.fr-x-autogen.vtt` &&
      lignes(r.stdout, 'BRUTS 3').length === 1) ||
    r.stdout + r.stderr
  );
});

// --deriver (M7-04, M7-02 partie outil) : temoin anonymise depuis un brut de l'abri.
const VTT_BRUT =
  'WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\nsalut Leurrine, le faire value gap\n\n2\n00:00:02.000 --> 00:00:04.000\nune des tentes, ' +
  DISCORD_GG +
  'fictif\n';
ecrire(join(ABRI, 'rendus', `${ID}.fr-x-autogen.vtt`), VTT_BRUT);
ecrire(
  join(ABRI, 'transcripts', `${ID}.txt`),
  'Brumevent parle, ' + FATHOM + 'share/zz, puis inbalance.\n',
);
ecrire(
  join(R, 'corpus', 'table-temoin.json'),
  JSON.stringify({
    entrees: [
      {
        classe: 'non-ambigue',
        forme: 'faire value gap',
        remplacement: 'fair value gap',
        statut: 'SUR',
      },
      { classe: 'non-ambigue', forme: 'inbalance', remplacement: 'imbalance', statut: 'SUR' },
      {
        classe: 'ambigue',
        forme: 'une des tentes',
        remplacement: 'unites de temps',
        statut: 'INCERTAIN',
      },
    ],
  }),
);
const deriver = (brut, ...plus) =>
  lancer(
    '--deriver',
    '--brut',
    brut,
    '--table',
    join(R, 'corpus', 'table-temoin.json'),
    '--prenoms',
    PRF,
    '--id',
    ID,
    '--racine',
    R,
    ...plus,
  );
cas(
  '--deriver .vtt : anonymise, classe non ambigue seule, horodatages intacts, empreintes rendues',
  () => {
    const r = deriver(join(ABRI, 'rendus', `${ID}.fr-x-autogen.vtt`));
    const t = existsSync(join(R, 'corpus', 'vtt', `${ID}.vtt`))
      ? readFileSync(join(R, 'corpus', 'vtt', `${ID}.vtt`), 'utf8')
      : '';
    const l = lignes(r.stdout, 'DERIVE ')[0] || '';
    return (
      (r.status === 0 &&
        t ===
          'WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\nsalut [membre], le fair value gap\n\n2\n00:00:02.000 --> 00:00:04.000\nune des tentes, [lien retire]\n' &&
        l.startsWith(
          `DERIVE ${ID} corpus/vtt/${ID}.vtt brut=${sha256Texte(VTT_BRUT)} derive=${sha256Texte(t)} `,
        ) &&
        / remplacements=1 /.test(`${l} `) &&
        !existsSync(join(R, 'corpus', 'vtt', `${ID}.vtt.tmp`))) ||
      `${r.status} ${r.stdout} ${r.stderr} ${JSON.stringify(t)}`
    );
  },
);
cas('--deriver transcript --k 2 : corpus/sources/<id>.2.txt anonymise', () => {
  const r = deriver(join(ABRI, 'transcripts', `${ID}.txt`), '--k', '2');
  const f = join(R, 'corpus', 'sources', `${ID}.2.txt`);
  const t = existsSync(f) ? readFileSync(f, 'utf8') : '';
  return (
    (r.status === 0 &&
      t === '[membre] parle, [lien retire], puis imbalance.\n' &&
      lignes(r.stdout, `DERIVE ${ID} corpus/sources/${ID}.2.txt `).length === 1) ||
    `${r.status} ${r.stdout} ${r.stderr}`
  );
});
cas('--deriver : un brut sous la racine de contenu@ est refuse (il reste a l abri)', () => {
  // racine a part : le brut egare ne doit pas polluer les balayages suivants de R
  const D = tmp();
  ecrire(join(D, 'corpus', 'brut-egare.vtt'), VTT_BRUT);
  const r = deriver(join(D, 'corpus', 'brut-egare.vtt'), '--racine', D);
  return (
    (r.status === 2 &&
      /^FAIL-AVEUGLE brut sous la racine de contenu@/.test(r.stderr) &&
      !existsSync(join(D, 'corpus', 'vtt'))) ||
    `${r.status} ${r.stderr}`
  );
});
cas('--contrat documente --deriver et BRUT', () => {
  const r = lancer('--contrat');
  return (r.stdout.includes('--deriver') && r.stdout.includes('BRUTS <n>')) || r.stdout;
});
cas('--fuites : une fuite par occurrence, chemin relatif, jamais le mot', () => {
  ecrire(
    join(R, 'chapitres', `${ID}.json`),
    '{"titre":"merci Leurrine et Leurrine","lien":"' + FATHOM + 'share/q"}',
  );
  const r = lancer('--fuites', R, PRF);
  const f = lignes(r.stdout, 'FUITE ');
  return (
    (f.join('|') ===
      `FUITE prenom chapitres/${ID}.json|FUITE prenom chapitres/${ID}.json|FUITE fathom chapitres/${ID}.json` &&
      lignes(r.stdout, 'FUITES 3').length === 1 &&
      !/leurrine/i.test(r.stdout)) ||
    r.stdout
  );
});
// Une liste d'empreintes vide n'a rien cherche ; elle est aveugle comme une liste illisible.
cas('V4-B2 : --fuites avec une liste empreintes vide -> FAIL-AVEUGLE code 2', () => {
  const D = tmp();
  ecrire(join(D, 'n.md'), 'un texte fictif sans personne\n');
  const fp = join(tmp(), 'pr.json');
  ecrire(fp, JSON.stringify({ algo: ALGO_PRENOMS, empreintes: [] }));
  const r = lancer('--fuites', D, fp);
  return (
    (r.status === 2 &&
      /^FAIL-AVEUGLE/.test(r.stderr) &&
      chargerPrenoms({ algo: ALGO_PRENOMS, empreintes: [] }) === null) ||
    `${r.status} ${r.stderr}`
  );
});
cas('--fuites gabarit de la porte (prenoms sans nomsFamille) : 2', () => {
  const D = tmp();
  ecrire(join(D, 'n.md'), 'salut Leurrine, lien ' + FATHOM + 'share/x et patience\n');
  const fp = join(tmp(), 'pr.json');
  ecrire(
    fp,
    JSON.stringify({
      algo: ALGO_PRENOMS,
      empreintes: [sha256Texte('leurrine')],
      exclus: ['patience'],
    }),
  );
  const r = lancer('--fuites', D, fp);
  return (r.status === 0 && lignes(r.stdout, 'FUITE ').length === 2) || r.stdout;
});
cas('--fuites racine absente : code 2', () => {
  const r = lancer('--fuites', join(R, 'absent'), PRF);
  return r.status === 2 || r.status;
});

cas('--cues-casses sur json', () => {
  const f = join(R, 'casses.json');
  ecrire(
    f,
    JSON.stringify({
      cues: [
        { i: 0, debutMs: 0, finMs: 1000, texte: 'propre' },
        { i: 1, debutMs: 1000, finMs: 2500, texte: 'a'.repeat(26) },
      ],
    }),
  );
  const r = lancer('--cues-casses', f);
  return (
    (r.status === 0 && r.stdout === 'CUES 2\nCUES-CASSES 1\nZONE 1000 2500\n') ||
    r.stdout + r.stderr
  );
});
cas('--cues-casses sur vtt', () => {
  const f = join(R, 'c.vtt');
  ecrire(
    f,
    `WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nsain\n\n00:00:01.000 --> 00:00:02.000\n${'b'.repeat(40)}\n`,
  );
  const r = lancer('--cues-casses', f);
  return r.stdout === 'CUES 2\nCUES-CASSES 1\nZONE 1000 2000\n' || r.stdout + r.stderr;
});
cas(
  '--cues-casses fichier absent : code 2',
  () => lancer('--cues-casses', join(R, 'rien.json')).status === 2,
);
cas('--verifier-table : ENTREES puis HORS-BORNES', () => {
  const f = join(R, 't.json');
  ecrire(
    f,
    JSON.stringify({
      entrees: [
        ...TABLE.entrees,
        { forme: 'RR 1', remplacement: 'RR2', classe: 'non-ambigue', statut: 'SUR' },
      ],
    }),
  );
  const r = lancer('--verifier-table', f);
  return (r.status === 0 && r.stdout === 'ENTREES 5\nHORS-BORNES RR 1\n') || r.stdout + r.stderr;
});
cas('--verifier-table schema casse : code 2', () => {
  const f = join(R, 'x.json');
  ecrire(f, '{"autre":1}');
  return lancer('--verifier-table', f).status === 2;
});

// ---- D-1 : prenoms.json vit dans l'abri, jamais sous la racine traitee ----
cas(
  'D-1 : --fuites, --ingerer et --deriver refusent un prenoms.json sous la racine (code 2)',
  () => {
    const D = tmp();
    const f = join(D, 'corpus', 'prenoms.json');
    const t = join(D, 'corpus', 'normalisation.json');
    ecrire(f, JSON.stringify(PR));
    ecrire(t, JSON.stringify(TABLE));
    const rs = [
      lancer('--fuites', D, f),
      lancer('--ingerer', '--asr', FASR, '--table', t, '--prenoms', f, '--id', ID, '--racine', D),
      lancer(
        '--deriver',
        '--brut',
        join(ABRI, 'transcripts', `${ID}.txt`),
        '--table',
        t,
        '--prenoms',
        f,
        '--id',
        ID,
        '--racine',
        D,
      ),
    ];
    const ok = rs.every(
      (r) => r.status === 2 && /^FAIL-AVEUGLE prenoms\.json sous la racine/.test(r.stderr),
    );
    return (
      (ok && !existsSync(join(D, 'corpus', 'norm')) && !existsSync(join(D, 'corpus', 'sources'))) ||
      rs.map((r) => `${r.status} ${r.stderr}`).join(' / ')
    );
  },
);
cas(
  'D-1 : PRENOMS-DANS-DEPOT compte un prenoms.json, une liste renommee, une empreinte partielle',
  () => {
    const D = tmp();
    ecrire(join(D, 'README.md'), 'squelette\n');
    const r0 = lancer('--fuites', D, PRF);
    ecrire(join(D, 'corpus', 'prenoms.json'), '{}');
    ecrire(join(D, 'corpus', 'liste.json'), JSON.stringify(PR));
    ecrire(join(D, 'notes', 'copie.md'), `trace ${sha256Texte('brumevent').slice(0, 12)} fin\n`);
    const r1 = lancer('--fuites', D, PRF);
    return (
      (r0.status === 0 &&
        lignes(r0.stdout, 'PRENOMS-DANS-DEPOT 0').length === 1 &&
        r1.status === 0 &&
        lignes(r1.stdout, 'PRENOMS-FICHIER ').join('|') ===
          'PRENOMS-FICHIER corpus/liste.json|PRENOMS-FICHIER corpus/prenoms.json|PRENOMS-FICHIER notes/copie.md' &&
        lignes(r1.stdout, 'PRENOMS-DANS-DEPOT 3').length === 1) ||
      r0.stdout + r1.stdout + r1.stderr
    );
  },
);

// ---- R1-m7 : liste blanche des fichiers admis dans contenu@ (REGLES §14, Sorties du prompt 02) ----
cas(
  'R1-m7 : un .srt, un .csv, un .html, un .tmp sont nommes HORS ; webp, avif, .gitkeep admis',
  () => {
    const D = tmp();
    const hors = [
      'corpus/sources/1000000001.srt',
      'corpus/export.csv',
      'page.html',
      'corpus/norm/1000000001.cues.json.tmp',
    ];
    const admis = [
      'captures/1000000001/a.webp',
      'plaques/p.avif',
      'corpus/vtt/.gitkeep',
      '.gitattributes',
      'corpus/anonymisation.log',
      'prop-firms/regles.ts',
    ];
    for (const f of [...hors, ...admis]) ecrire(join(D, ...f.split('/')), 'texte invente\n');
    const r = lancer('--fuites', D, PRF);
    return (
      (r.status === 0 &&
        lignes(r.stdout, 'HORS ').join('|') ===
          [...hors]
            .sort()
            .map((f) => `HORS ${f}`)
            .join('|') &&
        lignes(r.stdout, 'HORS-LISTE 4').length === 1) ||
      r.stdout + r.stderr
    );
  },
);

// ---- R4-m1 : preuves/ est balaye ; deux exemptions, par nom ----
cas(
  'R4-m1 : preuves/ balaye, seuls preuves/02/appels.tsv et preuves/02/normalisation/*.tsv exemptes',
  () => {
    const D = tmp();
    for (const f of [
      'preuves/02/appels.tsv',
      'preuves/02/normalisation/1000000001.tsv',
      'preuves/02/normalisation/sous/x.tsv',
      'preuves/02/sondes/vimeo-etat.tsv',
      'preuves/03/appels.tsv',
    ])
      ecrire(join(D, ...f.split('/')), 'titre invente, merci Leurrine\n');
    const r = lancer('--fuites', D, PRF);
    return (
      (r.status === 0 &&
        lignes(r.stdout, 'FUITE ').join('|') ===
          'FUITE prenom preuves/02/normalisation/sous/x.tsv|FUITE prenom preuves/02/sondes/vimeo-etat.tsv|FUITE prenom preuves/03/appels.tsv' &&
        lignes(r.stdout, 'FICHIERS 3').length === 1) ||
      r.stdout + r.stderr
    );
  },
);

// ---- R4-m2 : etiquette Fathom entiere, courriels et telephones ----
cas('R4-m2 : --deriver remplace l etiquette Fathom entiere, retire courriels et telephones', () => {
  const src =
    '0:00 - Leurrine Brumevent\n  bonjour\n12:34 - Autre Inconnu\n  ecris a ' +
    COURRIEL +
    ' ou au ' +
    tel(' ') +
    ', sinon ' +
    TEL_INTL +
    '\n';
  const d = deriverTexte(src, preparerTable({ entrees: [] }), P());
  const att =
    '0:00 - [intervenant]\n  bonjour\n12:34 - [intervenant]\n  ecris a [contact retire] ou au [contact retire], sinon [contact retire]\n';
  const c = d.comptes;
  return (
    (d.texte === att && c.intervenants === 2 && c.courriels === 1 && c.telephones === 2) ||
    `${JSON.stringify(d.texte)} ${JSON.stringify(c)}`
  );
});
// 4 sources sur 10 portaient des CRLF melanges ; le derive s'ecrit en LF (sinon son
// empreinte au manifeste ne se retrouve depuis aucun clone, core.autocrlf=true), transcript comme piste VTT.
cas('Fins de ligne : un brut aux fins de ligne melangees sort en LF, transcript et VTT', () => {
  const d = deriverTexte('a\r\nb\nc\rd\r\n', preparerTable({ entrees: [] }), P());
  const dv = deriverTexte(
    'WEBVTT\r\n\r\n00:00.000 --> 00:01.000\r\nbonjour\r\n',
    preparerTable({ entrees: [] }),
    P(),
    true,
  );
  return (
    (d.texte === 'a\nb\nc\nd\n' && dv.texte === 'WEBVTT\n\n00:00.000 --> 00:01.000\nbonjour\n') ||
    `${JSON.stringify(d.texte)} ${JSON.stringify(dv.texte)}`
  );
});
cas('R4-m2 : courriel et telephone sont des fuites ; l ingestion les retire et les compte', () => {
  const f = detecterFuitesTexte('ecris a ' + COURRIEL + ' ou au ' + tel('.'), P());
  const r = normaliserCues(
    [
      {
        i: 0,
        debutMs: 0,
        finMs: 1,
        texte: 'appelle le ' + tel(' ') + ' ou ' + COURRIEL,
      },
    ],
    preparerTable(TABLE),
    P(),
  );
  return (
    (f.sort().join(',') === 'courriel,telephone' &&
      r.lignes[0] === 'appelle le [contact retire] ou [contact retire]' &&
      r.comptes.courriels === 1 &&
      r.comptes.telephones === 1 &&
      r.journal
        .map((j) => j[1])
        .sort()
        .join(',') === 'COURRIEL,TELEPHONE') ||
    `${f} ${r.lignes} ${JSON.stringify(r.comptes)}`
  );
});
cas(
  'R4-m2 : ni un prix, ni un identifiant, ni un horodatage, ni une empreinte ne sont un telephone',
  () => {
    const h = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x) => sha256Texte(x)).join(' ');
    const t = `prix 1.08450 puis 0.61234, video 1000000001, 00:00:01.000 --> 00:00:02.000, +1.2 %, ${h}`;
    const f = detecterFuitesTexte(t, P());
    return f.length === 0 || f.join(',');
  },
);

// ---- R4-m3 : entree restreinte avant la tokenisation (prenom FICTIF « Leurrine », nom FICTIF « Brumevent ») ----
const ligneNorm = (t) =>
  normaliserCues([{ i: 0, debutMs: 0, finMs: 1, texte: t }], preparerTable(TABLE), P()).lignes[0];
cas('R4-m3 : cinq formes (trait mou, espace nulle, apostrophe, nom coupe, lettre doublee)', () => {
  const formes = [
    'Leur\u00ADrine',
    'Leur\u200Brine',
    "Leur'rine",
    'Leur\u2019rine',
    'Leur\u02BCrine',
    'Leur rine',
    'Leurrinee',
  ];
  const n = formes.map((x) => detecterFuitesTexte(`bonjour ${x} merci`, P()).join(','));
  const l = formes.map((x) => ligneNorm(`bonjour ${x} merci`));
  return (
    (n.every((x) => x === 'prenom') && l.every((x) => x === 'bonjour [membre] merci')) ||
    `${n.join('|')} / ${l.join('|')}`
  );
});
cas('R4-m3 : l apostrophe joint sans avaler l elision, le possessif ni un mot courant', () => {
  const a = [
    ligneNorm("merci d'Leurrine"),
    ligneNorm("Leurrine's point"),
    ligneNorm("aujourd'hui"),
  ];
  return a.join('|') === "merci d'[membre]|[membre]'s point|aujourd'hui" || a.join('|');
});
cas(
  'R4-m3 : coupe et doublement ne se testent que sur un mot a majuscule (precision voulue)',
  () => {
    // Deux mots courants voisins en minuscules ne se concatenent pas (sinon « brume vent » deviendrait un nom) ; la meme
    // suite a majuscule initiale se teste. Le nom exact, lui, reste vu en minuscules.
    const n = (t) => detecterFuitesTexte(t, P()).join(',');
    const a = [
      n('la brume vent souffle'),
      n('la Brume vent souffle'),
      n('merci brumevent'),
      n('le leurrinee'),
    ];
    return a.join('|') === '|nom-famille|nom-famille|' || a.join('|');
  },
);
cas('--contrat documente HORS-LISTE, PRENOMS-DANS-DEPOT, courriel et telephone', () => {
  const r = lancer('--contrat');
  return (
    (r.stdout.includes('HORS-LISTE <n>') &&
      r.stdout.includes('PRENOMS-DANS-DEPOT <n>') &&
      r.stdout.includes('courriel|telephone') &&
      r.stdout.includes('[intervenant]')) ||
    r.stdout
  );
});

const ko = resultats.filter((x) => !x[1]);
if (ko.length) {
  for (const [nom, , motif] of ko) process.stdout.write(`KO ${nom} : ${motif}\n`);
  process.stdout.write(`KO ${resultats.length - ko.length}/${resultats.length}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${resultats.length}/${resultats.length}\n`);
