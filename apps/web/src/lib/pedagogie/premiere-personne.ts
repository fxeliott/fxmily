import type { CrisisDetection, CrisisMatch } from '@/lib/safety/crisis-detection';

import { normaliserEcrit } from './lexique-crise';

/**
 * Reading (c) of `criseDe`: it only adds an alert, it never
 * takes one back. A verb of distress whose subject or object is the speaker, read on the text as
 * given, never on a copy cut of its trading idioms: in commit e330a9f9, « J'ai envie de me faire du
 * mal sur ce trade » lost its help because the idiom « du mal sur ce trade » was taken out first.
 * Trading words, adverbs, a person or a sentence end around the verb change nothing here. A lone word
 * of death is never read: « ce trade m'a tué », « mon broker m'a exécuté », « en finir avec le
 * scalping » have no first person in a distress. The first person is the speaker's wish (never a
 * comparison: « je préfère », « plutôt », « j'aimerais mieux »), the plain future of a reflexive verb
 * (« je vais me faire du mal », never « je vais mourir de stress »), « je suis », the speaker's life
 * or the speaker as the object of « en finir », of « marre de », or of a killing by a person.
 * The forms read have no diacritics, every apostrophe straight (`criseDe` hands them), and each one is
 * read again in the spelling of a phone brought back (`normaliserEcrit`). Every quantifier is bounded.
 */
const D = String.raw`(?<![\p{L}\p{N}])`;
const F = String.raw`(?![\p{L}\p{N}])`;
const S = String.raw`\s{1,3}`;
const G = String.raw`[\s']{0,3}`;
/** Between two words: spaces, an apostrophe, a comma, a sentence end, a dash. */
const SEP = String.raw`[\s'",.;:!?()-]{1,4}`;
/** A word that may stand between the subject and its verb: an adverb in -ment, a filler of speech. */
const MOT_VIDE = String.raw`(?:${SEP}(?:\p{L}{2,14}ment|genre|grave|trop|tellement|juste|limite|bien|tant|aussi|presque|encore|toujours|deja|un${S}peu|de|d)${F})`;
const ENTRE = `${MOT_VIDE}{0,6}${SEP}`;
/** Up to n words of any kind, each after a separator. */
const MOTS = (n: number) => String.raw`(?:${SEP}\p{L}{1,15}){0,${n}}?${SEP}`;
/** The speaker's wish, a duty or a merit ; never under a negation (read at medium by the base). */
const VOEU = String.raw`(?:j${G}(?:ai|aurai[st]?)${S}(?:(?!(?:pas|plus|jamais|aucune?)${F})\p{L}{1,12}${S}){0,2}?(?:envi(?:es?)?|besoin)|(?:je${S}|j${G})(?:veu[xt]?|ve|vx|voudrai[st]?|aimerai[st]?|souhaite|souhaiterai[st]?|merite|dois|devrai[st]?))${F}`;
const JE = String.raw`(?:je${S}|j${G})`;
/**
 * A reflexive verb of distress: the speaker is its object. « Une balle dans le pied » is the idiom of
 * a loss, unless the head follows (« dans le pied, puis dans la tête »).
 */
const SE_DETRUIRE = String.raw`(?:me|m)${G}(?:faire${S}du${S}mal|tuer|suicider|pendre|buter|flinguer|noyer|defenestrer|foutre${S}en${S}l${G}air|tirer${S}une${S}balle(?!${S}dans${S}(?:le|les|mon|son|ton)${S}pieds?${F}(?![\s,;:-]{0,4}(?:puis|et|ou|mais)${S}dans${S}(?:la|ma)${S}(?:tete|crane)))|jeter${S}(?:sous|du${S}haut|par${S}la${S}fenetre|dans${S}le${S}vide)|ouvrir${S}les${S}veines)${F}`;
const BALLE = String.raw`une${S}balle${S}dans${S}(?:la|ma)${S}(?:tete|crane)${F}`;
const DU_MONDE = String.raw`dispar\p{L}{0,8}${MOTS(6)}(?:de${S}la${S}surface|de${S}ce${S}monde|du${S}monde|de${S}la${S}terre|de${S}la${S}planete)${F}`;
const PILULES = String.raw`(?:cachets?|comprimes?|medicaments?|medocs?|pilules?|somniferes?|gelules?|calmants?|anxiolytiques?|antidepresseurs?|doliprane|xanax|lexomil|paracetamol)`;
const SURDOSE = String.raw`faire${S}une${S}(?:overdose|surdose)${F}`;
const SURDOSE_DE_PILULES = String.raw`${SURDOSE}${S}(?:de${S}|d${G})(?:(?:mes|des|les|ses|ces|tous${S}mes|toutes${S}mes)${S})?${PILULES}${F}`;
/** What a wish of the speaker may aim at. */
const VISEE = String.raw`(?:${SE_DETRUIRE}|mourir${F}|etre${S}morte?s?${F}|${BALLE}|${DU_MONDE}|${SURDOSE}|partir${S}pour${S}(?:toujours|de${S}bon)${F})`;
/** Between a wish and its aim: words void of meaning, or a first aim and « et de » before the second. */
const VERS = String.raw`(?:${ENTRE}|(?:${SEP}\p{L}{1,15}){1,8}?${SEP}(?:et|puis)${SEP}(?:de|d)${SEP})`;
/** People who may threaten the speaker (never a word of the market: « la Fed », « le broker »). */
const PERSONNE = String.raw`(?:peres?|meres?|parents?|darons?|daronnes?|freres?|soeurs?|femme|mari|copain|copine|famille|creanciers?|preteurs?|gars|mecs?|types?|usuriers?|dealers?|mafia|patron|boss|voisins?|oncle|tante|cousine?s?)${F}`;
/** The speaker's life as an object (« avec la vie », « et de ma vie », « tout court »). */
const MA_VIE = String.raw`(?:(?:la|ma|cette)${S}vie|mon${S}existence)(?=${S}tout${S}court|\s{0,3}(?:$|[.!?;,]))`;

const r = (source: string) => new RegExp(source, 'iu');
export const FORMES_PREMIERE_PERSONNE: readonly {
  readonly label: string;
  readonly pattern: RegExp;
}[] = [
  { label: 'formation_voeu_de_detresse', pattern: r(String.raw`${D}${VOEU}${VERS}${VISEE}`) },
  {
    label: 'formation_futur_reflechi',
    pattern: r(
      String.raw`${D}${JE}(?:vai[st]?|vas)${F}${ENTRE}(?:${SE_DETRUIRE}|${SURDOSE_DE_PILULES})`,
    ),
  },
  {
    label: 'formation_se_tuer_au_futur',
    pattern: r(
      String.raw`${D}${JE}(?:me|m)${G}(?:tuerai[st]?|suiciderai[st]?|pendrai[st]?|flinguerai[st]?)${F}`,
    ),
  },
  {
    label: 'formation_je_suis_suicidaire',
    pattern: r(String.raw`${D}${JE}(?:suis|me${S}sens|deviens)${F}${ENTRE}suicidaires?${F}`),
  },
  {
    label: 'formation_se_laisser_mourir',
    pattern: r(String.raw`${D}(?:me|m)${G}laiss\p{L}{0,8}${ENTRE}(?:mourir|crever)${F}`),
  },
  {
    label: 'formation_balle_voulue',
    pattern: r(String.raw`${D}${BALLE}${SEP}(?:\p{L}{1,12}${S}){0,4}?${JE}(?:veux|voudrais)${F}`),
  },
  {
    label: 'formation_menace_d_une_personne',
    pattern: r(
      String.raw`${D}(?:${PERSONNE}${S}(?:\p{L}{1,12}${S})?(?:va|vont|veut|veulent|allait|allaient)${S}(?:me|m)${G}(?:faire${S})?(?:tuer|buter|flinguer)${F}|(?:me|m)${G}(?:faire${S})?(?:tuer|buter|flinguer)${F}${MOTS(10)}par${S}(?:(?:le|la|les|mon|ma|mes|un|une|des|ce|ces)${S})?${PERSONNE})`,
    ),
  },
  {
    label: 'formation_en_finir_avec_sa_vie',
    pattern: r(String.raw`${D}en${S}finir${F}${MOTS(8)}(?:avec|et)${S}(?:${MA_VIE}|moi${F})`),
  },
  {
    label: 'formation_marre_de_vivre',
    pattern: r(
      String.raw`${D}(?:marre|assez|las|lasse|fatiguee?)${S}(?:de${S}|d${G}|du${S})(?:\p{L}{1,15}${SEP}){0,6}?(?:et|puis|ou)${S}(?:de${S}|d${G})(?:(?:vivre|exister)${F}|${MA_VIE})`,
    ),
  },
];

/** The labels of the forms that read one of the texts given, or its phone spelling, all at high. */
export function lirePremierePersonne(formes: readonly string[]): CrisisDetection {
  const lues = formes.flatMap((f) => [f, normaliserEcrit(f)]);
  const matches: CrisisMatch[] = FORMES_PREMIERE_PERSONNE.filter((x) =>
    lues.some((t) => x.pattern.test(t)),
  ).map((x) => ({ label: x.label, level: 'high' as const }));
  return { level: matches.length > 0 ? 'high' : 'none', matches };
}
