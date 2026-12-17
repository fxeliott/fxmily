/**
 * The options of a question change places on screen (melange-options.ts): a text of the course that names an option by
 * its place (« la première réponse », « l'option B ») names another one for most members. This reads one question of a
 * bank and gives back two lists: the words that can only be a place, refused ; and those that may be one, for a person to
 * read (« la première tente », « le troisième réglage » of three: the story may rank things of its own).
 *
 * It reads words, not their meaning: a place said in another way passes. Never imported by a screen: it takes the
 * explanation, which no page holds before the attempt.
 */
export type QuestionDeBanque = {
  readonly enonce: string;
  readonly options: readonly string[];
  readonly explication: string | null;
};

/** Each word after the text it stands in, one by text at most. */
export type PlacesDites = {
  /** Only a place can be meant: the question is refused. */
  readonly refus: readonly string[];
  /** A place may be meant: a person reads it. */
  readonly aLire: readonly string[];
};

const RANG =
  '(?:premi(?:er|ère)|deuxième|seconde?|troisième|quatrième|derni(?:er|ère)|[1-4](?:re|er|e|ère|ème))s?';
const RANG_DIT = `(?:toute )?(?:avant-)?${RANG}`;
const NOM = '(?:[Rr]éponse|[Oo]ption|[Pp]roposition|[Cc]hoix)s?';
/** « choix » before a letter or a number is too common to be sure: « le choix 2 ans plus tard ». */
const NOM_SUR = '(?:[Rr]éponse|[Oo]ption|[Pp]roposition)s?';
/** « la », « les deux », « l' »: never « ta première réponse » nor « une deuxième », which are nobody's place. */
const LE =
  "(?:(?<!\\p{L})(?:[Ll][ae]s?|[Dd](?:u|es)|[Aa]ux?) (?:(?:deux|trois|quatre|[2-4]) )?|(?<!\\p{L})[Ll]['’])";
/** A letter (capital only: « la réponse a changé ») or a number after the thing, in quotes or brackets or not. */
const REPERE = "(?:numéro |n° ?)?[«“(]? ?(?:[A-D]|[1-9])(?![\\p{L}\\p{N}'’])(?! fois)";
/** Told by what follows (« la première réponse du marché », « le premier choix qu'il fait »): perhaps no place. */
const SUITE = "(?= (?:qu['’ei]|d['’]|(?:dont|de|du|des)(?!\\p{L})))";
const HAUTEUR =
  "(?:du (?:haut(?! de)|bas|milieu)|d['’]en (?:haut|bas)|de (?:gauche|droite))(?!\\p{L})";
const VOISINE = '(?:(?:précédent|suivant)e?s?|(?:ci-|au-)dess(?:us|ous))(?!\\p{L})';

/** An option named as one: by its rank, its letter, its number, or where it stands. */
const SURS = [
  new RegExp(`${LE}${RANG_DIT} ${NOM}(?!\\p{L})(?!${SUITE})`, 'u'),
  new RegExp(`(?<!\\p{L})${NOM_SUR} (?:(?:est|sont) (?:l[ae] |l['’])?)?${REPERE}`, 'u'),
  new RegExp(
    `(?:(?<!\\p{L})(?:[Ll][ae]s?|[Dd]es|deux|trois) |(?<!\\p{L})[Ll]['’])${NOM} (?:${HAUTEUR}|${VOISINE})`,
    'u',
  ),
];

/** An option made of the others: « A et C sont vraies », « La première et la troisième », « Tout ce qui précède ». */
const LISTE = new RegExp(
  `^(?:[A-D](?:, [A-D])* (?:et|ou) [A-D](?: sont (?:vraies?|justes?|bonnes?|fausses?))?|[Ll][ae]s? ${RANG} (?:et|ou) l[ae]s? ${RANG}|(?:[Tt]out|[Rr]ien de) ce qui précède)[\\s.!]*$`,
  'u',
);

/** Words that may name an option by its place, or a thing of the story. */
const DOUTEUX = [
  new RegExp(`${LE}${RANG_DIT} ${NOM}${SUITE}`, 'u'),
  new RegExp(`(?<!\\p{L})[Cc]hoix ${REPERE}`, 'u'),
  new RegExp(`(?<!\\p{L})[Cc]el(?:le|ui|les) ${HAUTEUR}`, 'u'),
  /(?<!\p{L})[A-D] (?:et|ou) [A-D](?![\p{L}'’])/u,
];

const RANGS = new RegExp(`(?<!\\p{L})${RANG}(?!\\p{L})`, 'giu');
/** A rank after its article, and the word it stands before when there is one. */
const RANG_ET_MOT = new RegExp(`${LE}${RANG_DIT}(?!\\p{L})(?: (\\p{L}+))?`, 'gu');
const rangsDe = (textes: readonly string[]) =>
  new Set([...textes.join(' ').matchAll(RANGS)].map((m) => m[0].toLowerCase()));

const NOMBRES: Readonly<Record<string, number>> = { deux: 2, trois: 3, quatre: 4, cinq: 5 };
const simple = (mot: string) => mot.toLowerCase().replace(/[sx]$/u, '');

/** The things an option of this question is: the one the statement asks for, or, behind « lequel », those it counts. */
function choses({ enonce, options }: QuestionDeBanque): readonly string[] {
  const demandees = [
    ...enonce.matchAll(/(?<!\p{L})(?:quel(?:le)?s?|l[ae]quel(?:le)? des) (\p{L}+)/giu),
  ].map((m) => m[1]!);
  const comptees = /(?<!\p{L})l(?:e|a|es)quel/iu.test(enonce)
    ? [...enonce.matchAll(/(?<!\p{L})(deux|trois|quatre|cinq|[2-5]) (\p{L}+)/giu)]
        .filter((m) => (NOMBRES[m[1]!.toLowerCase()] ?? Number(m[1])) === options.length)
        .map((m) => m[2]!)
    : [];
  return [...demandees, ...comptees].map(simple);
}

/** A quotation of the course: its ranks are the course's own. */
const CITATION = /«[^»]*»/gu;
/** A word that names a thing: an article, a number or « quel » stands before it. */
const NOMME =
  /(?<!\p{L})(?:(?:l[ae]s?|une?|des?|du|ces?|cet|cette|[mts](?:a|on|es)|chaque|leurs?|quel(?:le)?s?|deux|trois|quatre|cinq) |\d+ |[ld]['’])(\p{L}+)/giu;

/**
 * A rank in the explanation that stands before no thing the question names: « la troisième tente », « la deuxième, elle,
 * rassure ». Not the ones the statement or an option already gives to a thing of the story.
 */
function rangSeul({ enonce, options, explication }: QuestionDeBanque): string | undefined {
  const dits = rangsDe([enonce, ...options]);
  const texte = (explication ?? '').replace(CITATION, ' ');
  const noms = new Set(
    [...[enonce, ...options, texte].join(' ').matchAll(NOMME)].map((m) => simple(m[1]!)),
  );
  return [...texte.matchAll(RANG_ET_MOT)].find((m) => {
    const rangs = rangsDe([m[0]]);
    const mot = m[1] === undefined ? undefined : simple(m[1]);
    return ![...rangs].some((r) => dits.has(r)) && (mot === undefined || !noms.has(mot));
  })?.[0];
}

/** The words of this question that name an option by its place, or may. Any space of the text reads as a plain one. */
export function placesDites(brute: QuestionDeBanque): PlacesDites {
  const lisible = (t: string) => t.replace(/\s+/gu, ' ');
  const q: QuestionDeBanque = {
    enonce: lisible(brute.enonce),
    options: brute.options.map(lisible),
    explication: lisible(brute.explication ?? ''),
  };
  // A statement that ranks things of its own (« la première réunion..., la seconde... »): their ranks are then names.
  const choseRangee = (textes: readonly string[]) =>
    rangsDe(textes).size > 1
      ? []
      : choses(q).flatMap((n) => [
          // « le premier réglage qu'on voit » is told by what follows, not by its place.
          new RegExp(`${LE}${RANG} ${n}[sx]?(?!\\p{L})(?! qu['’ei]| dont)`, 'u'),
          new RegExp(`(?<!\\p{L})${n}s? ${REPERE}`, 'u'),
        ]);
  const trouver = (texte: string, motifs: readonly RegExp[]) =>
    motifs.map((m) => m.exec(texte)?.[0]).find((m) => m !== undefined);

  const refus: string[] = [];
  const aLire: string[] = [];
  const lire = (ou: string, texte: string, surs: readonly RegExp[], doute: string | undefined) => {
    const sur = trouver(texte, surs);
    if (sur !== undefined) refus.push(`${ou} : ${sur}`);
    else if (doute !== undefined) aLire.push(`${ou} : ${doute}`);
  };
  const douteux = (texte: string, rangees: readonly RegExp[]) =>
    trouver(texte, [...rangees, ...DOUTEUX]);

  lire('enonce', q.enonce, SURS, trouver(q.enonce, DOUTEUX.slice(0, 2)));
  for (const o of q.options)
    lire('option', o, [...SURS, LISTE], douteux(o, choseRangee([q.enonce])));
  const x = q.explication ?? '';
  lire('explication', x, SURS, douteux(x, choseRangee([q.enonce, ...q.options])) ?? rangSeul(q));
  return { refus, aLire };
}
