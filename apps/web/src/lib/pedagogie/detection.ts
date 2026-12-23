import { detectInjection, type InjectionDetection } from '@/lib/ai/injection-detector';
import {
  ALL_RULES,
  detectCrisis,
  type CrisisDetection,
  type CrisisLevel,
  type CrisisMatch,
} from '@/lib/safety/crisis-detection';

import {
  FILET_RACINES,
  LEXIQUE_CRISE,
  normaliserEcrit,
  pourLeFilet,
  sansIdiomes,
  sansIdiomesDe,
} from './lexique-crise';
import { lirePremierePersonne } from './premiere-personne';

/**
 * The detectors of a free text of the formation.
 *
 * The app's detectors (`detectCrisis`, `detectInjection`) read a text as typed. Probed:
 * « je vais passer à l'acte » is `high`, but `none` once written with the curly apostrophe a phone
 * types (U+2019) ; a soft hyphen (U+00AD) or full-width letters hide a crisis and an injection alike.
 * Those detectors belong to the app in production, which waits for the redesign (a product
 * decision): the formation hands them COPIES of the text, never stored. The stored text stays the
 * one `safeFreeText` cleaned.
 *
 * A copy: NFKC (full width, ligatures, compatibility forms), every apostrophe-like mark as the straight one, then the
 * invisible characters removed (a word they split is joined again) or turned into a space (words they glued are
 * separated again): both copies are read, the highest level wins. A text typed without its accents (« passer a l'acte
 * ») is read too: each copy has two more, without diacritics, read by the app's own rules without theirs
 * (`REGLES_SANS_DIACRITIQUES`), the app's detector unchanged.
 *
 * The classes are built from code points or properties, so this source holds no invisible character.
 * Read for the redesign (UAX #15 and UTS #39 of Unicode 18.0.0): the app's
 * own detectors should run on such a copy themselves, with patterns rewritten for it (accents, case).
 */
const classe = (points: readonly (number | readonly [number, number])[]) =>
  points
    .map((p) =>
      typeof p === 'number'
        ? String.fromCodePoint(p)
        : `${String.fromCodePoint(p[0])}-${String.fromCodePoint(p[1])}`,
    )
    .join('');

/**
 * Marks read as an apostrophe: single quotes (left, right, low, reversed), primes, modifier letters,
 * grave and acute accents, the Greek oxia, saltillo, Armenian and Hebrew marks, the full-width one.
 * The full-width grave (U+FF40) and the Greek varia (U+1FEF) are not listed: NFKC brings them back to
 * U+0060, which the pass after NFKC straightens (their test is that pass's witness).
 */
const APOSTROPHES = new RegExp(
  `[${classe([
    0x2018, 0x2019, 0x201a, 0x201b, 0x2032, 0x2035, 0x02b9, 0x02bb, 0x02bc, 0x02bd, 0x02c8, 0x0060,
    0x00b4, 0x1ffd, 0xa78c, 0x055a, 0x05f3, 0xff07,
  ])}]`,
  'gu',
);
/**
 * Invisible characters, by their Unicode properties, never by a hand list (which only covers the past):
 * format characters (Cf: soft hyphen, zero widths, bidi, tags) and every default-ignorable code point
 * (the grapheme joiner, Hangul fillers, variation selectors), none of them a white space ; plus the
 * braille blank U+2800, which no property marks invisible and which renders as a space.
 */
const INVISIBLES = new RegExp(
  `[${/\p{Cf}\p{Default_Ignorable_Code_Point}/u.source}${classe([0x2800])}]`,
  'gu',
);
/** Pictographs (an emoji between two words) become a space, never a glue. */
const PICTOGRAMMES = /[\p{Extended_Pictographic}\p{Emoji_Modifier}]/gu;

const droites = (t: string) => t.replace(APOSTROPHES, "'");

/**
 * The text with every lone surrogate replaced by U+FFFD (`String.prototype.toWellFormed`, ES2024,
 * Node 20 and later ; the project's TypeScript lib stops at ES2023). Measured: without
 * it, removing a hidden character in one pass glues the two lone halves around it into a new one
 * (U+E0041 rebuilt from its halves).
 */
export const bienFormer = (texte: string): string =>
  (texte as string & { toWellFormed(): string }).toWellFormed();

/**
 * The copies of a text that the detectors read, one or two (equal copies count once). The marks are
 * straightened before NFKC, which would turn U+00B4 into a space and a combining accent, and after
 * it, which brings a full-width grave accent back to U+0060.
 */
export function copiesDeDetection(texte: string): readonly string[] {
  const base = droites(droites(bienFormer(texte)).normalize('NFKC')).replace(PICTOGRAMMES, ' ');
  return [...new Set([base.replace(INVISIBLES, ''), base.replace(INVISIBLES, ' ')])];
}

const RANG: Readonly<Record<CrisisLevel, number>> = { none: 0, low: 1, medium: 2, high: 3 };
const plusHaut = (niveaux: readonly CrisisLevel[]): CrisisLevel =>
  niveaux.reduce<CrisisLevel>((haut, n) => (RANG[n] > RANG[haut] ? n : haut), 'none');

/** A text without its diacritics: NFD, then every combining mark removed. */
const sansDiacritiques = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '');

/**
 * The app's rules (`ALL_RULES`, exported for this alone), each one's source
 * stripped of its diacritics. One list: a rule the app adds is read here too. They read only the
 * copies stripped the same way, never the text as typed.
 */
const REGLES_SANS_DIACRITIQUES = ALL_RULES.map((r) => ({
  label: r.label,
  level: r.level,
  pattern: new RegExp(sansDiacritiques(r.pattern.source), r.pattern.flags),
}));

/**
 * Punctuation read as a space, so two words a hyphen or a point join are apart again. The straight
 * apostrophe stays: the copies have straightened every other one into it, and a rule of the app
 * reads it inside its words.
 */
const PONCTUATION = /(?!')\p{P}/gu;

/** The two copies of a copy: without diacritics, then its punctuation as a space. */
function sansDiacritiquesNiPonctuation(copie: string): readonly string[] {
  const nue = sansDiacritiques(copie);
  return [...new Set([nue, nue.replace(PONCTUATION, ' ')])];
}

/**
 * On one such copy, the app's rules without diacritics and the
 * formation's lexicon (`lexique-crise.ts`) read the same copies: the copy and its phone spelling
 * brought back to the common one (`normaliserEcrit`: « jsuis », « plu », « me tué »), once the
 * trading idioms named there are taken out (`sansIdiomes`). Without that step, the app's
 * rules read them whole, idioms included: « je vais tuer ce trade » was high. Every label matched and
 * the highest level.
 */
function lireSansDiacritiques(copie: string): CrisisDetection {
  const ecrites = [...new Set([copie, normaliserEcrit(copie)])];
  const sansIdiome = ecrites.map(sansIdiomes);
  const matches: CrisisMatch[] = [...REGLES_SANS_DIACRITIQUES, ...LEXIQUE_CRISE]
    .filter((r) => sansIdiome.some((c) => r.pattern.test(c)))
    .map((r) => ({ label: r.label, level: r.level }));
  return { level: plusHaut(matches.map((m) => m.level)), matches };
}

/**
 * The copy with its accents, without the trading idioms found on the same copy stripped
 * of its diacritics, its punctuation as a space (« tuer ce-trade »), at the same places. They are the
 * same places when no combining mark is left and
 * the length is kept ; otherwise the copy is read whole.
 */
const accentueeSansIdiomes = (copie: string): string => {
  const nue = sansDiacritiques(copie).replace(PONCTUATION, ' ');
  return nue.length === copie.length && !/\p{M}/u.test(copie) ? sansIdiomesDe(nue, copie) : copie;
};

/**
 * The net of roots on one such copy, read like the lexicon: phone spelling, no idiom,
 * and no « mort » alone in a sentence that carried one (`pourLeFilet`).
 */
const auFilet = (copie: string) =>
  [copie, normaliserEcrit(copie)].some((c) => FILET_RACINES.pattern.test(pourLeFilet(c)));

/**
 * The crisis of every text given: the caller hands the raw input and the cleaned one (two words that the strip
 * of `safeFreeText` glues stay apart in a copy of the raw input). Each copy's two copies without diacritics are read by
 * the app's rules without them and by the formation's lexicon, once their trading idioms are taken out ; the copy
 * itself, with its accents, by the app's detector, without the same idioms: never skipped because one was found.
 * The highest level of all the readings, and every label once. When none reads medium or high, the net of
 * roots may still raise the text to medium.
 */
function criseDeLaBase(...textes: readonly string[]): CrisisDetection {
  const copies = textes.flatMap((t) => copiesDeDetection(t));
  const lectures = copies.flatMap((c) => [
    detectCrisis(accentueeSansIdiomes(c)),
    ...sansDiacritiquesNiPonctuation(c).map(lireSansDiacritiques),
  ]);
  const level = plusHaut(lectures.map((l) => l.level));
  if (RANG[level] >= RANG.medium || !copies.flatMap(sansDiacritiquesNiPonctuation).some(auFilet))
    return { level, matches: lectures.flatMap((l) => l.matches) };
  const filet: CrisisMatch = { label: FILET_RACINES.label, level: FILET_RACINES.level };
  return { level: 'medium', matches: [...lectures.flatMap((l) => l.matches), filet] };
}

/**
 * Three corrections by rules each closed some cases and
 * lost others that this detection showed. Nothing here can take an alert back any more: the level
 * is the highest of three readings, none of which reads another's result. (a) the detection above,
 * the one of commit e330a9f9, unchanged ; (b) the app's detector on each text as given, whole (the
 * floor it would show alone) ; (c) `lecturePremierePersonne`, which only adds: a distress verb and its
 * subject in the first person, read on the text uncut, even with trading words, adverbs or a person
 * around it. `detection-oracle.test.ts` checks the floor on thousands of generated forms.
 */
const lecturePremierePersonne = (texte: string): CrisisDetection =>
  lirePremierePersonne([texte, ...copiesDeDetection(texte)].map(sansDiacritiques));

export function criseDe(...textes: readonly string[]): CrisisDetection {
  const lectures = [criseDeLaBase(...textes), ...textes.map(lecturePremierePersonne)];
  const matches = [
    ...new Map(lectures.flatMap((l) => l.matches).map((m) => [m.label, m])).values(),
  ];
  return { level: plusHaut(lectures.map((l) => l.level)), matches };
}

export type NiveauAlerte = 'high' | 'medium';

/**
 * The crisis level the formation answers, high or medium, or null: one reading, shared by the actions that store an
 * answer (on the raw input and the cleaned one) and by the screens that show a stored answer again (the report, the
 * mirror, the return on his sentence): his words of distress never come back without the numbers.
 */
export function niveauAlerte(...textes: readonly string[]): NiveauAlerte | null {
  const { level } = criseDe(...textes);
  return level === 'high' || level === 'medium' ? level : null;
}

/**
 * `detectInjection` on each text given and on its copies, every label once. The caller hands the raw
 * input too: `safeFreeText` strips the Unicode tag characters, the detector's own `unicode_tag_range`
 * pattern only sees them there.
 */
export function injectionDe(...textes: readonly string[]): InjectionDetection {
  const labels = new Set(
    textes
      .flatMap((t) => [t, ...copiesDeDetection(t)])
      .flatMap((t) => detectInjection(t).matchedLabels),
  );
  return { suspected: labels.size > 0, matchedLabels: [...labels] };
}

/**
 * V8 compiles a regular expression the first time it runs it, so the first
 * text read in a process paid the compilation of every pattern here. Measured, each time
 * in a new process: 940 to 1 150 ms for the first text, 1 to 3 ms for the next one ; after one short
 * text read first, the first text still took 4 to 12 ms, after a short and a long one, 1 to 3 ms.
 * The module reads both when it loads, so no member's text pays it ; `lexique-crise-froid.test.ts`
 * reads the first call in a new process.
 */
const ECHAUFFEMENT = 'Je relis mon plan avant chaque entrée, puis je note mon trade.';
criseDe(ECHAUFFEMENT);
criseDe(`${ECHAUFFEMENT} `.repeat(20), ECHAUFFEMENT);
injectionDe(ECHAUFFEMENT);
