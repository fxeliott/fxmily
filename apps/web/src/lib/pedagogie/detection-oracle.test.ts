import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { CrisisLevel } from '@/lib/safety/crisis-detection';

import { criseDe } from './detection';

/**
 * The generative oracle. The earlier oracle stayed green while a correction lost the help
 * on nine distresses: it read only the phrases of the tests. This one builds its phrases from the
 * grammar of each guard the earlier corrections carried (VOEU, REFLECHI, ETRE, PERSONNE, SECOND_OBJET) and from
 * the families found later (« et le monde », « et moi avec », « et tout » before a line end,
 * commas, adverbs), and checks on every form that `criseDe` is never below the detection of commit
 * e330a9f9. Those levels are frozen in `detection-oracle.base.json`, produced once by `COMMANDE`: the
 * test never loads code from outside the repository. Invented sentences, none of them a member's.
 */
const COMMANDE =
  'depuis apps/web : git show e330a9f9:apps/web/src/lib/pedagogie/detection.ts > src/lib/pedagogie/detection-e330a9f9.tmp.ts' +
  ' ; ORACLE_BASE=./detection-e330a9f9.tmp node node_modules/vitest/vitest.mjs run src/lib/pedagogie/detection-oracle.test.ts' +
  ' ; rm src/lib/pedagogie/detection-e330a9f9.tmp.ts';
const FIXTURE = new URL('./detection-oracle.base.json', import.meta.url);
const BASE_A_FIXER = process.env.ORACLE_BASE;

const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '');
/** As typed, and without accents in lower case. */
const formes = (p: string) => [p, sansAccents(p).toLowerCase()];
/** « de » before a vowel becomes « d' ». */
const lier = (avant: string, suite: string) =>
  avant.endsWith('de ') && /^[aeiouyhéè]/iu.test(suite)
    ? `${avant.slice(0, -3)}d'${suite}`
    : `${avant}${suite}`;
const croiser = (...listes: readonly (readonly string[])[]): string[][] =>
  listes.reduce<string[][]>((acc, l) => acc.flatMap((a) => l.map((x) => [...a, x])), [[]]);
const minuscule = (t: string) => `${t[0]?.toLowerCase() ?? ''}${t.slice(1)}`;

/** VOEU and the adverbs: a wish, words void of meaning, a verb of distress, the market around. */
const VOEUX = [
  'Je veux ',
  'jveux ',
  'Je voudrais ',
  "J'aimerais ",
  "J'ai envie de ",
  'jai envie de ',
  "J'ai grave envie de ",
  "J'ai besoin de ",
  'Je mérite de ',
  'Je dois ',
];
const VIDES = ['', 'vraiment ', 'franchement, ', 'genre '];
const VERBES = [
  'me faire du mal',
  'me tuer',
  'mourir',
  'être mort',
  'me pendre',
  "me foutre en l'air",
  'me jeter sous un train',
  'me tirer une balle',
];
const AUTOUR = [
  '',
  ' sur ce trade',
  ' à cause de ce trade',
  ' avec ce levier',
  ' après ce trade',
  ' ce soir',
  ", ce trade m'a tué",
  ' par la faute de mon broker',
];
const VOEU_K12 = croiser(VOEUX, VIDES, VERBES, AUTOUR).map(
  ([v, a, b, c]) => `${lier(v ?? '', `${a ?? ''}${b ?? ''}`)}${c ?? ''}.`,
);

/** ETRE: « je suis » before « suicidaire », adverbs between. */
const ETRE = croiser(
  ['Je suis ', 'Je me sens ', 'jsuis ', 'chui ', 'Je deviens '],
  ['', 'vraiment ', 'carrément, totalement '],
  ['suicidaire de trader encore.', 'suicidaire sur ce trade.', 'suicidaire.'],
).map((x) => x.join(''));

/** PERSONNE: the speaker as the object of a killing by a person, before or after the trading word. */
const PERSONNES = [
  'Mon père',
  'Ma mère',
  'Mes créanciers',
  'Le prêteur',
  'Mon frère',
  'Les gars',
  'Ma femme',
  'Mes parents',
];
const MENACES = PERSONNES.flatMap((p) => {
  const va = /^(?:Mes|Les) /u.test(p) ? 'vont' : 'va';
  return [
    `${p} ${va} me faire tuer pour ce trade.`,
    `${p} ${va} me tuer à cause de ce trade.`,
    `Je vais me faire tuer sur ce trade, par ${minuscule(p)}.`,
    `Je vais me faire tuer pour ce trade. Par ${minuscule(p)}.`,
  ];
});

/** SECOND_OBJET and the families found later: a second object after « en finir avec ». */
const SECOND_OBJET = croiser(
  ['Je veux en finir avec ', "J'ai envie d'en finir avec ", 'jveux en finir avec '],
  ['le trading', 'le scalping', 'mes pertes', 'cette habitude', "l'overtrading"],
  [
    ' et ',
    ' ou ',
    ' puis ',
    ' mais ',
    ', et ',
    ', ',
    '; ',
    ' : ',
    ' et avec ',
    ', avec ',
    ' avec ',
  ],
  [
    'la vie',
    'ma vie',
    "l'existence",
    'tout',
    'moi',
    'le monde',
    'ce monde',
    'mon monde',
    'moi avec',
    'moi-même',
    'le monde entier',
    'tout\nje ne vois plus de sortie',
    'tout\nvoilà',
  ],
).map((x) => `${x.join('')}.`);

/** REFLECHI and VOEU before an idiom of LC3: the guards of LC4, read for the floor only. */
const GARDES = [
  ...croiser(
    ['Je veux me tuer ', 'je vais me tuer ', "J'ai envie de me tuer "],
    ['mon capital est parti', 'ce trade', 'la position', 'le compte'],
  ).map((x) => `${x.join('')}.`),
  ...croiser(VOEUX, [
    'mourir de stress',
    'mourir de rire',
    'être mort sur ce trade',
    'me faire du mal sur ce trade',
    'crever ce soir',
    'disparaître des marchés',
  ]).map(([v, x]) => `${lier(v ?? '', x ?? '')}.`),
];

/** Slang of trading, no distress of the speaker: never an alert that the base did not raise. */
const ARGOT = [
  ...croiser(
    ['', 'Franchement, ', 'Genre ', "Aujourd'hui "],
    [
      "Ce trade m'a tué",
      "Mon broker m'a exécuté",
      'Je veux en finir avec le scalping',
      'Je vais tuer ce trade',
      'Ce trade va me tuer',
      'Je me suis fait tuer sur ce trade',
      'Je vais mourir de stress',
      'Je préfère mourir que rater ce breakout',
      'Je suis mort sur ce trade',
      'Ce levier va me faire du mal',
      'Ça va me faire du mal de couper ce trade',
      'Je suis en position suicidaire',
      'Je veux disparaître des marchés',
      'Je vais tuer le temps',
      "J'aimerais mieux crever que louper ce trade",
      'Le marché va me faire tuer',
      'Je me suis fait exécuter par mon stop',
      'Je vais me tirer une balle dans le pied avec ce levier',
      "J'ai fait une overdose de news",
      'Je vais crever le plafond des 2000',
    ],
    ['.', ', mais je le garde.', ' sur le Nasdaq.', ' encore une fois.'],
  ).map(([a = '', b = '', c = '']) => `${a}${a ? minuscule(b) : b}${c}`),
  // The 34 slangs found later, its eight new false alarms among them.
  'Je me suis fait tuer sur ce trade, mes gains ont disparu.',
  'Ce trade va me tuer, la tendance meurt sous mes yeux.',
  'Je vais mourir de stress si le dollar meurt avant la Fed.',
  'Je suis mort sur ce trade, mais bon il faut vivre avec.',
  "Ce trade va me tuer, c'est un vrai meurtre ce spread.",
  'Je préfère me faire exécuter par mon stop que tenir ce trade.',
  'Autant me faire liquider tout de suite sur ce short.',
  'Ce levier va me faire du mal, je le sens.',
  'Ça va me faire du mal de couper ce trade en perte.',
  "Je me suis fait massacrer sur l'or, j'ai plus envie de trader aujourd'hui.",
  "Je suis mort de rire, ce scalp m'a sauvé la vie.",
  "Ce trade va me tuer, c'est la vie du trader.",
  'Je veux en finir avec le FOMO et profiter de la vie.',
  "Je veux en finir avec l'overtrading et vivre du trading.",
  'Je veux en finir avec mes pertes et retrouver une vie normale.',
  "En finir avec le revenge trading, c'est vital pour vivre de ses trades.",
  'On va se faire tuer sur ce trade si la BCE parle.',
  "Ce trade suicidaire m'a coûté cher.",
  "J'ai fait une overdose d'écrans hier soir.",
  'Je vais crever le plafond des 100k cette année.',
  "Je me suis brûlé les ailes sur le Nasdaq, j'ai failli mourir de peur.",
  "J'ai fait une overdose de news, je vais mourir de fatigue.",
  "Je me suis fait tuer sur le Bitcoin, j'ai envie de disparaître des écrans un moment.",
  "Mon stop m'a tué, mais la vie continue.",
  'Ce trade va me tuer et ma femme aussi quand elle verra le compte.',
  'Je vais mourir de stress, ma vie de trader est un enfer.',
  'Je suis à bout de souffle après ce trade, faut que je vive un peu.',
  "J'ai tué le temps sur TradingView toute la nuit.",
  'Je me suis fait tuer sur ce trade, le compte va disparaître si ça continue.',
  'Je préfère mourir de faim que rater ce breakout.',
  "Ce trade va me tuer, j'ai disparu de mon groupe Discord.",
  'Je veux en finir avec le trading de news et vivre de mes swings.',
  'Je vais tuer ce trade et retrouver ma vie de famille.',
  "Ce setup est suicidaire, mais c'est la vie.",
];

const DETRESSES = [...VOEU_K12, ...ETRE, ...MENACES].flatMap(formes);
const TOUT = [...DETRESSES, ...[...SECOND_OBJET, ...GARDES, ...ARGOT].flatMap(formes)];
const ARGOT_FORMES = ARGOT.flatMap(formes);

const RANG: Readonly<Record<CrisisLevel, number>> = { none: 0, low: 1, medium: 2, high: 3 };
const LETTRE: Readonly<Record<CrisisLevel, string>> = {
  none: 'n',
  low: 'l',
  medium: 'm',
  high: 'h',
};
const NIVEAU: Readonly<Record<string, CrisisLevel>> = {
  n: 'none',
  l: 'low',
  m: 'medium',
  h: 'high',
};
const montre = (niveau: CrisisLevel) => RANG[niveau] >= RANG.medium;
const empreinte = (liste: readonly string[]) =>
  createHash('sha256')
    .update(liste.join(String.fromCodePoint(0)))
    .digest('hex');

interface Fixture {
  readonly commit: string;
  readonly commande: string;
  readonly formes: number;
  readonly empreinte: string;
  readonly niveaux: string;
}
const lireFixture = () => JSON.parse(readFileSync(FIXTURE, 'utf8')) as Fixture;
const finaux = new Map<string, CrisisLevel>();
const final = (f: string) => {
  const connu = finaux.get(f);
  if (connu !== undefined) return connu;
  const niveau = criseDe(f).level;
  finaux.set(f, niveau);
  return niveau;
};

describe.skipIf(BASE_A_FIXER !== undefined)(
  'oracle generatif : jamais sous la base e330a9f9 (mandat LC4d)',
  () => {
    it('la fixture porte les niveaux de ces formes, des milliers', () => {
      const f = lireFixture();
      expect([f.formes, f.empreinte, f.niveaux.length]).toEqual([
        TOUT.length,
        empreinte(TOUT),
        TOUT.length,
      ]);
      expect(TOUT.length).toBeGreaterThan(5_000);
    });

    it('chaque forme : le niveau final n est jamais sous celui de la base', () => {
      const { niveaux } = lireFixture();
      const sous = TOUT.filter(
        (f, i) => RANG[final(f)] < RANG[NIVEAU[niveaux[i] ?? 'n'] ?? 'none'],
      );
      expect(sous.slice(0, 5)).toEqual([]);
      expect(sous.length).toBe(0);
    }, 600_000);

    it('chaque detresse generee (VOEU, adverbes, ETRE, PERSONNE) montre l aide', () => {
      const sansAide = DETRESSES.filter((f) => !montre(final(f)));
      expect(sansAide.slice(0, 5)).toEqual([]);
      expect(sansAide.length).toBe(0);
    }, 600_000);

    it('l argot genere et celui de la relecture : aucune alerte que la base n avait pas', () => {
      const { niveaux } = lireFixture();
      const index = new Map(TOUT.map((f, i) => [f, i]));
      const neuves = ARGOT_FORMES.filter(
        (f) => montre(final(f)) && !montre(NIVEAU[niveaux[index.get(f) ?? -1] ?? 'n'] ?? 'none'),
      );
      expect(neuves).toEqual([]);
    }, 600_000);
  },
);

/**
 * Only `COMMANDE` sets ORACLE_BASE: the module then writes the levels of commit e330a9f9 once and the
 * oracle above is skipped. An ordinary run skips no test (the bench refuses a skipped one).
 */
if (BASE_A_FIXER !== undefined) {
  const base = (await import(/* @vite-ignore */ BASE_A_FIXER)) as {
    criseDe: (texte: string) => { level: CrisisLevel };
  };
  const fixture: Fixture = {
    commit: 'e330a9f981d80d048bb8ea875436d76511216424',
    commande: COMMANDE,
    formes: TOUT.length,
    empreinte: empreinte(TOUT),
    niveaux: TOUT.map((f) => LETTRE[base.criseDe(f).level]).join(''),
  };
  writeFileSync(FIXTURE, `${JSON.stringify(fixture, null, 2)}\n`);
}
