// test/sous-titres.test.mjs : banc sans framework de la coupe des sous-titres et de leur chargement. Aucune parole reelle :
// phrases FICTIVES, nom fictif, repliques en memoire. Chaque regle a sa panne posee, qui doit etre vue.
import { sha256Texte } from '../lib/commun.mjs';
import * as S from '../lib/sous-titres.mjs';
import { ALGO_PRENOMS, chargerPrenoms } from '../normaliser.mjs';
import { corriger, document, passagesRetires, videosServies } from '../sous-titres.mjs';
import * as C from '../chargeur.mjs';

let n = 0;
const ko = [];
const ok = (nom, cond, detail = '') => {
  n++;
  if (!cond) ko.push(`${nom}${detail ? ` : ${detail}` : ''}`);
};
const leve = (fn) => {
  try {
    fn();
    return null;
  } catch (e) {
    return e.message;
  }
};

const PRENOM = 'Zorblax';
const P = chargerPrenoms({ algo: ALGO_PRENOMS, empreintes: [sha256Texte('zorblax')] });
const servie = videosServies()[0];
const ID = servie.vimeoId;
/** Des mots reguliers, 300 ms chacun, une respiration de 400 ms apres chaque ponctuation. */
const parler = (texte, depart = 0) => {
  let t = depart;
  return texte.split(' ').map((w) => {
    const m = { w, debutMs: t, finMs: t + 300 };
    t += /[.?!,]$/.test(w) ? 700 : 300;
    return m;
  });
};
const LONG =
  'Le marché avance par vagues, et chaque vague laisse une trace que tu peux lire. ' +
  "Prends le temps de regarder la hauteur de la zone avant d'ouvrir une position. " +
  'Ensuite tu compares les deux poussées, puis tu décides. ' +
  'Oui. Non. Attends les 30 minutes de la bougie suivante pour être sûr de ce que tu vois.';

// ---- la coupe ----
const L = S.sousTitres(parler(LONG));
const plat = (l) => l.map((x) => x.texte.replace(/\n/g, ' ')).join(' ');
ok('aucun mot perdu, ajoute ni deplace', plat(L) === LONG, plat(L));
ok('conforme au contrat', S.defauts({ lignes: L }).length === 0, S.defauts({ lignes: L }).join());
const fins = L.flatMap((l) => l.texte.split('\n')).map((x) => x.split(' ').at(-1));
ok(
  'aucune ligne ne finit sur un mot qui en appelle un autre',
  !fins.some((f) => /^(le|la|les|de|que|et|une|tu|pour|avant|30)$/i.test(f)),
  fins.join(' '),
);
ok(
  'chaque fin de phrase longue finit un sous-titre',
  /lire\.$/.test(L.find((l) => /lire/.test(l.texte)).texte),
);
ok(
  'le temps est celui des mots',
  L[0].debutMs === 0 && L.every((l, i) => !i || l.debutMs >= L[i - 1].finMs),
);
// La coupe la plus egale tombe juste apres « la » : c'est la phrase qui decide, jamais la mesure seule.
const piege = S.sousTitres(parler('Tu traces calmement ici la zone rouge du vieux graphique.'));
ok(
  'un article reste avec son nom, meme quand la coupe egale les separe',
  piege.flatMap((l) => l.texte.split('\n')).some((x) => x.includes('la zone')),
  JSON.stringify(piege.map((l) => l.texte)),
);
const seul = S.sousTitres(parler('Oui.', 5000));
ok('un mot seul reste une seconde', seul[0].finMs - seul[0].debutMs === 1000);
const lent = S.sousTitres([
  { w: 'Regarde', debutMs: 0, finMs: 300 },
  { w: 'bien.', debutMs: 9000, finMs: 9300 },
]);
ok(
  'jamais plus de sept secondes',
  lent.every((l) => l.finMs - l.debutMs <= 7000) && lent.length === 2,
);

// ---- les passages sortis du cours ----
const saut = [{ debutMs: 6000, finMs: 12000 }];
const R = S.sousTitres(parler(LONG), saut);
ok(
  'aucun sous-titre dans le passage retire',
  S.defauts({ lignes: R }, saut).length === 0,
  S.defauts({ lignes: R }, saut).join(),
);
ok(
  'le reste est garde des deux cotes',
  R.some((l) => l.debutMs < 6000) && R.some((l) => l.debutMs >= 12000),
);
ok(
  'la panne se voit : le meme texte sans le retrait',
  S.defauts({ lignes: L }, saut).some((x) => x.startsWith('passage-retire')),
);

// ---- les temps des mots, lus du brut sans son texte ----
const cue = { i: 0, debutMs: 1000, finMs: 5000, texte: "Alors l 'indice avance [membre] vite." };
const brut = [
  { w: ' Alors', debutMs: 1000, finMs: 1500 },
  { w: ' l', debutMs: 1500, finMs: 1600 },
  { w: " 'indice", debutMs: 1600, finMs: 2000 },
  { w: ' avance', debutMs: 2500, finMs: 3000 },
  { w: ` ${PRENOM}`, debutMs: 3000, finMs: 3600 },
  { w: ' vite.', debutMs: 4000, finMs: 5000 },
];
const M = S.minuter(cue, brut);
ok(
  "l'espace de trop avant l'apostrophe s'en va",
  M[1].w === "l'indice" && M[1].debutMs === 1500 && M[1].finMs === 2000,
  JSON.stringify(M[1]),
);
ok(
  'un mot masque prend le temps qui reste, jamais le mot du brut',
  M[3].w === '[prénom]' && M[3].debutMs === 3000 && M[3].finMs === 4000,
  JSON.stringify(M[3]),
);
ok('les mots du brut ne passent jamais', !M.some((m) => m.w.includes(PRENOM)));
ok(
  'sans brut, le temps se partage dans la replique',
  S.minuter(cue).at(-1).finMs === 5000 && S.minuter(cue)[0].debutMs === 1000,
);

// ---- les corrections ----
const cues = [{ i: 0, debutMs: 0, finMs: 4000, texte: 'Un mot deforme ici.' }];
ok(
  'une correction se pose',
  corriger(cues, [{ cue: 0, de: 'deforme', vers: 'juste' }])[0].texte === 'Un mot juste ici.',
);
ok(
  'une correction introuvable est un refus',
  /introuvable/.test(leve(() => corriger(cues, [{ cue: 0, de: 'absent', vers: 'x' }])) ?? ''),
);
ok(
  'une correction qui vise deux mots est un refus',
  leve(() => corriger([{ ...cues[0], texte: 'a b a' }], [{ cue: 0, de: 'a', vers: 'x' }])) !== null,
);

// ---- aucune donnee personnelle ----
const refusDe = (texte) =>
  document({ id: ID, cues: [{ i: 0, debutMs: 0, finMs: 6000, texte }], P }).refus;
ok(
  'un texte propre passe',
  refusDe('Tu regardes la zone avec calme, puis tu attends.').length === 0,
);
ok(
  'un prenom de la liste est refuse',
  refusDe(`Merci ${PRENOM} pour ta question.`).join().includes('fuite:prenom'),
);
ok(
  'un prenom coupe en deux est refuse',
  refusDe('Merci Zorb lax pour ta question.').join().includes('fuite:prenom'),
);
ok(
  'un courriel est refuse',
  refusDe('Ecris a contact@exemple.invalid ce soir.').join().includes('fuite:courriel'),
);

// ---- le chargeur ----
const doc = (lignes, plus = {}) => ({
  videoId: ID,
  produitPar: 'banc-fictif',
  retires: [],
  lignes,
  ...plus,
});
const bonnes = [
  { debutMs: 0, finMs: 2000, texte: 'Une phrase fictive.' },
  { debutMs: 2000, finMs: 4000, texte: 'Une autre,\nsur deux lignes.' },
];
const charger = (depot) =>
  C.construire({
    commit: 'racine-fictive',
    noms: Object.keys(depot),
    lire: (nom) => JSON.stringify(depot[nom]),
    octets: (nom) => Buffer.from(JSON.stringify(depot[nom])),
  });
const juger = (d, nom = ID, reste = {}) => {
  const lot = charger({ [`sous-titres/${nom}.json`]: d, ...reste });
  const refus = lot.refus.filter((r) => r.startsWith('sous-titres')).join(' ; ');
  return refus || (lot.contenus.find((c) => c.family === 'sous-titres')?.module_id ?? 'rien');
};
ok('charge sous le module de sa video', juger(doc(bonnes)) === servie.module, juger(doc(bonnes)));
const archivee = '1136399814';
const pannes = [
  ['video-hors-nom', doc(bonnes, { videoId: '1000000001' }), ID],
  ['video-non-servie', doc(bonnes, { videoId: '1000000001' }), '1000000001'],
  ['video-non-servie', doc(bonnes, { videoId: archivee }), archivee],
  ['vide', doc([]), ID],
  ['ligne-trop-longue', doc([{ debutMs: 0, finMs: 2000, texte: 'a'.repeat(43) }]), ID],
  ['trop-de-lignes', doc([{ debutMs: 0, finMs: 2000, texte: 'a\nb\nc' }]), ID],
  ['duree-hors-bornes', doc([{ debutMs: 0, finMs: 7001, texte: 'a' }]), ID],
  ['chevauchement', doc([bonnes[1], { ...bonnes[0], debutMs: 3000, finMs: 5000 }]), ID],
  ['trop-courts', doc([{ debutMs: 0, finMs: 400, texte: 'a' }]), ID],
  [
    'apres-la-fin',
    doc([{ debutMs: servie.dureeSec * 1000, finMs: servie.dureeSec * 1000 + 1500, texte: 'a' }]),
    ID,
  ],
  ['donnee-personnelle', doc([{ debutMs: 0, finMs: 2000, texte: 'Merci [membre].' }]), ID],
  ['donnee-personnelle', doc([{ debutMs: 0, finMs: 2000, texte: 'Le 06 12 34\n56 78 merci' }]), ID],
  ['hors-schema', { ...doc(bonnes), autre: 1 }, ID],
];
for (const [motif, d, nom] of pannes)
  ok(`refuse : ${motif}`, juger(d, nom).includes(motif), juger(d, nom));
const hors = {
  'exemptions/hors-cours.json': {
    horsCours: [{ videoId: ID, chapitre: 1, debutMs: 1500, finMs: 3000 }],
  },
};
const retires = passagesRetires(hors['exemptions/hors-cours.json'], ID);
ok(
  'refuse : un passage retire que le document ne dit pas',
  juger(doc(bonnes), ID, hors).includes('passages-retires-en-ecart'),
);
ok(
  'refuse : une ligne servie dans un passage retire',
  juger(doc(bonnes, { retires }), ID, hors).includes('passage-retire'),
);
ok(
  'charge : le passage dit, et vide',
  juger(
    doc(
      [
        { debutMs: 0, finMs: 1500, texte: 'Avant.' },
        { debutMs: 3000, finMs: 4500, texte: 'Apres.' },
      ],
      { retires },
    ),
    ID,
    hors,
  ) === servie.module,
);
ok(
  'ses mots ne sont jamais juges comme un texte du cours',
  juger(doc([{ debutMs: 0, finMs: 2000, texte: 'Je passe en M5.' }])) === servie.module,
);

// ---- les paroles d'un membre : jamais ecrites, meme sans son nom ----
const replay = videosServies().find((v) => v.role === 'satellite');
const RID = replay.vimeoId;
const DIRE =
  'Tu regardes la zone avec calme. Et si je me trompe de sens ? ' +
  'Oui, tu coupes la position. Voila ma phrase, je continue. Tu attends la suite.';
const motsDits = parler(DIRE);
const borner = (de, a, dit) => ({
  debutMs: motsDits.find((m) => m.w === de).debutMs,
  finMs: motsDits.find((m) => m.w === a).finMs,
  dit,
});
const QUESTION = borner('Et', '?', 'question');
const DOUTE = borner('Voila', 'phrase,', 'doute');
const PAROLE = borner('Oui,', 'Oui,', 'parole');
const dire = (membres) => S.sousTitres(motsDits, [], membres);
const DQ = dire([QUESTION, DOUTE]);
ok(
  "sa question est dite d'une phrase, le temps de ses paroles, et aucun de ses mots ne reste",
  !/trompe|sens/.test(plat(DQ)) &&
    DQ.filter((l) => l.membre).length === 1 &&
    DQ.some(
      (l) =>
        l.membre === true &&
        l.texte === 'Un membre pose une question.' &&
        l.debutMs === QUESTION.debutMs &&
        l.finMs === QUESTION.finMs,
    ),
  JSON.stringify(DQ),
);
ok(
  'un passage douteux part sans rien dire',
  !/Voila|phrase/.test(plat(DQ)) && !DQ.some((l) => /parle/.test(l.texte)),
);
ok(
  'ce qui n est pas une question se dit autrement, et tient une seconde',
  dire([PAROLE]).some(
    (l) => l.membre && l.texte === 'Un membre parle.' && l.finMs - l.debutMs <= 1000,
  ),
);
ok(
  "tous les mots d'Eliott restent autour",
  /avec calme\./.test(plat(DQ)) && /Oui, tu coupes la position\./.test(plat(DQ)),
  plat(DQ),
);
ok(
  'un mot sans duree, au bord du passage, part avec lui',
  !S.sousTitres(
    [
      { w: 'Avant.', debutMs: 0, finMs: 900 },
      { w: 'secret', debutMs: 1000, finMs: 1000 },
      { w: 'dit', debutMs: 1000, finMs: 1500 },
      { w: 'Apres.', debutMs: 1500, finMs: 2500 },
    ],
    [],
    [{ debutMs: 1000, finMs: 1500, dit: 'parole' }],
  ).some((l) => /secret/.test(l.texte)),
);
const longue = S.sousTitres(
  [{ w: 'Fin.', debutMs: 20000, finMs: 20900 }],
  [],
  [{ debutMs: 2000, finMs: 15000, dit: 'question' }],
);
ok(
  'une question plus longue que sept secondes reste une seule ligne, conforme',
  longue.length === 2 && S.defauts({ lignes: longue }).length === 0,
  JSON.stringify(longue),
);
const fiche = (passages, plus = {}) => ({
  'corpus/sous-titres-membres.json': { videos: [{ videoId: RID, passages, ...plus }] },
});
const lire = (membres) =>
  document({
    id: RID,
    replay: true,
    cues: [{ i: 0, debutMs: 0, finMs: motsDits.at(-1).finMs, texte: DIRE }],
    minutes: motsDits.map((m) => ({ ...m, w: ` ${m.w}` })),
    membres,
    P,
  });
const DR = { ...lire([QUESTION, DOUTE]).doc, produitPar: 'banc-fictif' };
const jugerR = (d, reste) => juger(d, RID, reste);
const bons = [QUESTION, DOUTE];
ok(
  'un replay borne se charge',
  lire(bons).refus.length === 0 && jugerR(DR, fiche(bons)) === replay.module,
  `${lire(bons).refus.join()} ${jugerR(DR, fiche(bons))}`,
);
const { membres: _bornes, ...sansBornes } = DR;
ok(
  'le generateur refuse un replay sans bornes',
  lire(undefined).refus.includes('membres-non-bornes'),
);
const changer = (f) => ({ ...DR, lignes: DR.lignes.map((l) => (l.membre ? f(l) : l)) });
for (const [motif, d, reste] of [
  ['membres-non-bornes', sansBornes, {}],
  ['membres-non-bornes', sansBornes, fiche(bons)],
  ['membres-non-bornes', DR, {}],
  ['membres-en-ecart', DR, fiche([QUESTION])],
  ['membres-en-ecart', DR, fiche([QUESTION, { ...DOUTE, dit: 'parole' }])],
  ['membres-mal-bornes', DR, fiche([{ ...QUESTION, dit: 'toString' }, DOUTE])],
  ['membres-mal-bornes', DR, fiche([DOUTE, QUESTION])],
  ['membres-mal-bornes', DR, fiche(undefined)],
  ['parole-de-membre', changer((l) => ({ ...l, texte: 'Et si je me trompe ?' })), fiche(bons)],
  ['parole-de-membre', changer(({ membre: _, ...l }) => l), fiche(bons)],
  [
    'parole-de-membre',
    {
      ...DR,
      lignes: [
        ...DR.lignes,
        { debutMs: DOUTE.debutMs, finMs: DOUTE.debutMs + 1000, texte: 'Voila.' },
      ].sort((a, b) => a.debutMs - b.debutMs),
    },
    fiche(bons),
  ],
  ['membre-sans-ligne', { ...DR, lignes: DR.lignes.filter((l) => !l.membre) }, fiche(bons)],
  [
    'membre-hors-passage',
    { ...DR, lignes: DR.lignes.map((l, i) => (i ? l : { ...l, membre: true })) },
    fiche(bons),
  ],
])
  ok(`refuse : ${motif}`, jugerR(d, reste).includes(motif), jugerR(d, reste));
ok(
  'refuse : une ligne de membre dans une video qui n est pas un replay',
  juger(doc([{ ...bonnes[0], membre: true }])).includes('membre-hors-replay'),
);

if (ko.length) {
  process.stdout.write(`KO ${n - ko.length}/${n}\n${ko.map((k) => `  ${k}`).join('\n')}\n`);
  process.exit(1);
}
process.stdout.write(`OK ${n}/${n}\n`);
