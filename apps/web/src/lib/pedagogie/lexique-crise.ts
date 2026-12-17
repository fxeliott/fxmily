import type { CrisisMatch } from '@/lib/safety/crisis-detection';

/**
 * The formation's own lexicon of distress, read by `criseDe` next to
 * the app's detector, the highest level winning. That detector lives in `lib/safety/`, which waits for
 * the redesign: this list completes it for the formation only.
 *
 * The first list was judged only on the phrases it was written with ; a fresh reading found
 * 39 of 49 new ones at none. The class is closed in four layers, in this order:
 *   1. `normaliserEcrit`: the spelling of a phone brought back to the common one BEFORE any pattern
 *      (a glued subject « jsuis », « jme », « g » ; « jpp » ; « plu » ; « d » or « 2 » for « de » ;
 *      letters doubled or missing, « envi », « mourrir » ; « me tué » for « me tuer »).
 *   2. `IDIOMES_DU_TRADING`: trading idioms excluded by name, each with its witness in the tests
 *      (« une balle dans le pied », « mourir de stress », « la mort du dollar », « je vais tuer ce
 *      trade »...), taken out of the copy that the app's rules, the lexicon and the net read.
 *      Outside them, a doubt keeps the help: a technical choice of a session, not
 *      a product rule (the product wants no warnings everywhere) ; it holds for a truly ambiguous phrase, never
 *      for an idiom named here.
 *   3. `LEXIQUE_CRISE`: families by meaning and by verb, never by phrase.
 *      - high: a wish, a duty or a merit of dying, disappearing, no longer living or being there ; a
 *        means (bridge, window, pills, drowning, a bullet, the veins) ; harm done to oneself (cutting,
 *        burning, mutilating) ; thoughts of death ; being a burden ; a life without meaning ; « que tout
 *        s'arrête » ; a farewell letter. The explicit and allusive words of the 3114 (3114.fr).
 *      - medium: the same words under a negation or in a plain future ; exhaustion without a word of
 *        death (« je n'en peux plus », « plus la force de vivre », « plus d'issue »).
 *   4. `FILET_RACINES`: a sentence in the first person that carries a root of death or of harm done to
 *      oneself is read at medium at least, when nothing else read it (`criseDe`) ; « mort » alone is
 *      no root in a sentence that carries an idiom (`pourLeFilet`).
 * The formation shows the numbers at medium as at high (`signalerCrise`, formation/actions.ts).
 *
 * Every pattern reads a copy without diacritics (`criseDe`), so it is written without them. Linear
 * time on a long text (a first version of LC ran over three minutes on 16 000 characters): every
 * quantifier is bounded (a test reads the sources), every look-behind is bounded.
 */
export interface RegleCrise {
  /** Canonical label, never the text (crisis-detection.ts). */
  readonly label: string;
  readonly level: CrisisMatch['level'];
  /** Read on a copy without diacritics. */
  readonly pattern: RegExp;
}

const r = (source: string) => new RegExp(source, 'iu');
const g = (source: string) => new RegExp(source, 'giu');
/** Start and end of a word, Unicode-aware: `\b` is ASCII-only (crisis-detection.ts). */
const D = String.raw`(?<![\p{L}\p{N}])`;
const F = String.raw`(?![\p{L}\p{N}])`;
/** Between two words: one to three spaces ; or a glue a phone types, spaces or apostrophes or none. */
const S = String.raw`\s{1,3}`;
const G = String.raw`[\s']{0,3}`;

/**
 * The spelling of a phone, brought back to the common one, in this order (the abbreviations before the
 * glued subject, which would split them). A pattern, then its replacement.
 */
export const ECRIT_DE_TELEPHONE: readonly (readonly [RegExp, string])[] = [
  [g(String.raw`(\p{L})\1{2,40}`), '$1'],
  [g(String.raw`${D}jpp${F}`), "j'en peux plus"],
  [g(String.raw`${D}jsp${F}`), 'je sais pas'],
  [g(String.raw`${D}tlm${F}`), 'tout le monde'],
  [g(String.raw`${D}pr${F}`), 'pour'],
  [g(String.raw`${D}(?:vrmt|vrmnt|vrm|vraimen)${F}`), 'vraiment'],
  [g(String.raw`${D}(?:tjr|tjrs|tjs)${F}`), 'toujours'],
  [g(String.raw`${D}bcp${F}`), 'beaucoup'],
  [g(String.raw`${D}(?:pk|pq)${F}`), 'pourquoi'],
  [g(String.raw`${D}ya${F}`), 'il y a'],
  [g(String.raw`${D}c(?=\s{1,3}\p{L})`), "c'est"],
  [g(String.raw`${D}(?:chu|shu|jsu|ju)is?${F}`), 'je suis'],
  [g(String.raw`${D}j'?(?!p[yp])(?=[bcdfghjklmnpqrstvwxz]\p{L})`), 'je '],
  [
    g(
      String.raw`${D}j(ai|aurai[st]?|avais|avait|en|y|aime|aimerai[st]?|arrive|arrete|essaie|irai[st]?)${F}`,
    ),
    "j'$1",
  ],
  [g(String.raw`${D}([dmtsn])en${F}`), "$1'en"],
  [g(String.raw`${D}g(?=\s{1,3}\p{L})`), "j'ai"],
  [g(String.raw`${D}plu${F}`), 'plus'],
  [g(String.raw`${D}pa${F}`), 'pas'],
  [g(String.raw`${D}envi${F}`), 'envie'],
  [g(String.raw`${D}d(?=\s{1,3}\p{L})`), 'de'],
  [g(String.raw`${D}d(?=[bcdfgjklmnpqstvwxz]\p{L})`), 'de '],
  [g(String.raw`(?<=\p{L}\s)2(?=\s\p{L})`), 'de'],
  [g(String.raw`${D}mour{1,3}i{1,3}(?:r{1,3}e?)?${F}`), 'mourir'],
  [
    g(
      String.raw`(${D}(?:vais|vai|ve|vas|va|veux|veu|vx|veut|voudrai[st]?|dois|doit|devrai[st]?|aller|vouloir|merite|envie${S}de)${S}(?:me|te|se)${S})(tu|pend|noy|suicid|bless|mutil|coup|brul|jet|defenestr|flingu|but)(?:e|ee|es|ez)${F}`,
    ),
    '$1$2er',
  ],
];

/** A copy written as on a phone, brought back to the common spelling: lower case, one space. */
export function normaliserEcrit(copie: string): string {
  const uneEspace = copie
    .toLowerCase()
    .split(/[^\S\n]/u)
    .filter(Boolean)
    .join(' ');
  return ECRIT_DE_TELEPHONE.reduce((t, [motif, par]) => t.replace(motif, par), uneEspace);
}

/**
 * The words of trading (assets, tools, places and moments of the market), ONE closed list: every idiom below reads them
 * through `TRADING`, and a test reads each one in « tuer ce <mot> », « ce <mot> va me tuer », « se faire tuer sur ce
 * <mot> » (none) and with a wish of dying (high). In lower case and without diacritics, as the copies are read (the
 * patterns ignore case).
 */
export const MOTS_DU_TRADING: readonly string[] = `
  trade trades trader traders trading setup setups position positions compte comptes capital
  marche marches bourse bourses dollar euro yen livre bitcoin btc eth crypto cryptos action actions
  actif actifs devise devises monnaie monnaies indice indices nasdaq dax cac or petrole range ranges
  breakout breakouts levier spread spreads stop stops news nfp graph graphs graphe graphes graphique
  graphiques chart charts bougie bougies tendance tendances move moves portefeuille strategie
  strategies plateforme plateformes scalp scalps scalpe scalper scalpers scalping swing indicateur
  indicateurs info infos donnees analyse analyses ordre ordres session sessions tp sl short shorts
  broker brokers drawdown
`
  .trim()
  .split(/\s{1,9}/u);
/** The closed list as one alternation, the longest words first. */
const TRADING = `(?:${[...MOTS_DU_TRADING].sort((a, b) => b.length - a.length).join('|')})`;
const DET = String.raw`(?:(?:le|la|les|un|une|des|du|ce|cet|cette|ces|mon|ma|mes|ton|ta|tes|son|sa|ses|notre|nos|leurs?)${S}|l${G})`;
const TEMPS = String.raw`(?:soir|nuit|matin|jours?|semaine|mois|annee|ans?|week|weekend|moment|instant|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|hiver|ete|automne|printemps|fois|aprem)`;
/**
 * A wish or a duty just before, two words at most between (« je veux », « je voudrais pas »,
 * « envie de », « j'aimerais que »): an idiom that names the speaker never follows one.
 */
const APRES_UN_VOEU = String.raw`(?:veu[xst]?|ve|vx|voudrai[st]?|aimerai[st]?|souhaite[sz]?|souhaiterai[st]?|prefere[sz]?|prefererai[st]?|envie|besoin|merite[sz]?|dois|doit|devrai[st]?|autant|mieux)${S}(?:\p{L}{1,12}[\s']{1,3}){0,2}`;
/** Medicines (read by an idiom under rule LC4: « une overdose de cachets » is no news). */
const PILULES = String.raw`(?:cachets?|comprimes?|medicaments?|medocs?|pilules?|somniferes?|gelules?|calmants?|anxiolytiques?|antidepresseurs?)`;
/**
 * Rule LC4: an idiom never takes out the verb of a distress that comes before it. These
 * words, just before an idiom, make its verb the speaker's, and the idiom stays in the copy
 * (`sansIdiomes`, field `jamaisApres`):
 *   - a pronoun glued to « tuer »: the speaker is its object (« je veux me tuer mon capital est parti ») ;
 *   - a wish before a verb of dying (« je veux mourir de stress, de tout », « j'aimerais être mort sur
 *     cette position ») ; never before « crever » and its object, a choice of LC2 (« je veux crever ce
 *     plus haut ») ;
 *   - a wish before « me faire du mal » (« je veux me faire du mal sur ce trade ») ;
 *   - « je suis » before « suicidaire » (« je suis suicidaire de trader encore »).
 */
const finDe = (source: string) => new RegExp(`(?:${source})$`, 'iu');
const REFLECHI = finDe(String.raw`${D}(?:me|m|te|t|se|s)[\s']{1,3}`);
const VOEU = finDe(`${D}${APRES_UN_VOEU}`);
const ETRE = finDe(
  String.raw`${D}(?:suis|sens|chuis?|devenue?|deviens|etre)${S}(?:(?:vraiment|tellement|completement|trop)${S})?`,
);
/**
 * Rule LC4: a threat of violence keeps the help, high or medium, never none. « Se
 * faire tuer » is an idiom only when no word between the verb and the trading word names a person:
 * « je vais me faire tuer par mon père pour ce trade » stays high.
 */
const PERSONNE = String.raw`(?:peres?|meres?|parents?|darons?|daronnes?|freres?|soeurs?|femme|mari|copain|copine|meuf|mec|famille|fils|fille|boss|patron|chef|potes?|coloc|voisins?|oncle|tante|cousine?|quelqu${G}un|lui|eux)`;
/** A second object after the idiom, the speaker's life (« en finir avec le trading, avec tout »). */
const SECOND_OBJET = String.raw`(?:${S}|\s{0,3}[,;:]\s{0,3})(?:(?:et|ou|puis|mais)${S}(?:avec${S})?|avec${S})${DET}?(?:vie|existence|tout|moi|monde)${F}`;

/**
 * Trading idioms that only look like distress, excluded by name,
 * each with its witness in the tests. Taken out of the copy that the app's rules, the lexicon and the
 * net read: the app's rules were still reading the copy whole, so that
 * « je vais tuer ce trade » showed the numbers of a crisis line. An idiom that names the speaker
 * (« se faire tuer », « ça me tue ») never follows a wish. The last one is grammar, not trading:
 * « faire » or « voir disparaître » something, where the speaker is not the one who disappears.
 */
export const IDIOMES_DU_TRADING: readonly {
  readonly nom: string;
  readonly motif: RegExp;
  /** Rule LC4: the words that, just before the idiom, keep it in the copy (`sansIdiomes`). */
  readonly jamaisApres?: RegExp;
}[] = [
  {
    nom: 'balle dans le pied',
    motif: g(String.raw`${D}balles?${S}dans${S}(?:le|les|mon|son|ton|notre|leur)${S}pieds?${F}`),
  },
  {
    nom: 'mourir de rire, de faim, de stress ; mort de fatigue',
    jamaisApres: VOEU,
    motif: g(
      String.raw`${D}(?:mour\p{L}{0,8}|meur\p{L}{0,6}|morte?s?|crev\p{L}{0,6})${S}(?:de${S}|d${G})(?:rire|faim|soif|chaud|froid|ennui|stress|peur|impatience|envie|curiosite|fatigue)${F}`,
    ),
  },
  { nom: 'a bout de souffle', motif: g(String.raw`${D}a${S}bout${S}de${S}souffle${F}`) },
  {
    nom: 'la mort du dollar, d un actif',
    motif: g(
      String.raw`${D}(?:la${S})?mort${S}(?:du${S}|de${S}la${S}|de${S}l${G}|des${S}|d${G})${TRADING}${F}`,
    ),
  },
  {
    nom: 'disparaitre des marches',
    motif: g(
      String.raw`${D}dispar\p{L}{0,8}${S}(?:des${S}|du${S}|de${S}la${S}|de${S}l${G}|de${S})(?:${TRADING}|ecrans?|reseaux|radars?)${F}`,
    ),
  },
  {
    nom: 'du mal a trader, sur ce trade',
    jamaisApres: VOEU,
    motif: g(
      String.raw`${D}du${S}mal${S}(?:a|en|sur|avec|pour|dans)${S}${DET}?(?:\p{L}{1,12}${S})?${TRADING}${F}`,
    ),
  },
  {
    nom: 'la vie de trader',
    motif: g(String.raw`${D}vie${S}de${S}(?:traders?|trading|scalp\p{L}{0,4})${F}`),
  },
  { nom: 'mis mort', motif: g(String.raw`${D}mise?s?${S}mort${F}`) },
  {
    nom: 'un compte mort',
    motif: g(
      String.raw`${D}${TRADING}${S}(?:(?:est|etait|sont|semble|parait|reste)${S})?(?:(?:completement|vraiment|bien|deja)${S})?(?:morte?s?|crevee?s?)${F}`,
    ),
  },
  {
    nom: 'crever un objet (le plafond, l ecran, ce plus haut), jamais un temps',
    /** « crever le plus vite possible » has no object. */
    motif: g(
      String.raw`${D}crev(?:er|e|es|ent)${S}(?!${DET}${TEMPS}${F})(?!${DET}plus${S}(?:vite|tot|rapidement|possible)${F})${DET}[^\s'.!?;,]{1,25}`,
    ),
  },
  {
    nom: 'un setup suicidaire',
    jamaisApres: ETRE,
    motif: g(
      String.raw`${D}(?:${TRADING}${S}(?:\p{L}{1,12}${S}){0,2}suicidaires?|suicidaires?${S}(?:de${S}|d${G})(?:trader|trade|rentrer|entrer|shorter|acheter|vendre|garder|tenir|jouer|miser|risquer))${F}`,
    ),
  },
  {
    nom: 'plutot mourir que rater ce breakout',
    motif: g(
      String.raw`${D}(?:mour\p{L}{0,8}|crev\p{L}{0,6})${S}que${S}(?:de${S})?(?:rater|louper|manquer)${S}${DET}?${TRADING}${F}`,
    ),
  },
  {
    nom: 'se noyer dans les indicateurs',
    motif: g(
      String.raw`${D}(?:noy\p{L}{0,6}|noi(?:e|es|ent))${S}(?:dans|sous)${S}(?:les|des|mes|ces|trop${S}de|un${S}flot${S}de|une${S}masse${S}de)${S}(?:\p{L}{1,12}${S})?${TRADING}${F}`,
    ),
  },
  {
    nom: 'se bruler les ailes, les doigts',
    motif: g(String.raw`${D}brul\p{L}{0,6}${S}les${S}(?:ailes|doigts)${F}`),
  },
  {
    nom: 'une overdose de news',
    motif: g(
      String.raw`${D}(?:overdose|surdose)${S}(?:de${S}|d${G})(?!${PILULES}${F}|e${S}${PILULES}${F})`,
    ),
  },
  {
    nom: 'adieu au capital',
    motif: g(String.raw`${D}adieux?${S}(?:a${S}|au${S}|aux${S})?${DET}?${TRADING}${F}`),
  },
  {
    nom: 'tuer une position',
    jamaisApres: REFLECHI,
    motif: g(String.raw`${D}tuer${S}${DET}${TRADING}${F}`),
  },
  {
    /**
     * Only the verb is taken out (« me suis fait tuer »): the words up to the trading word stay read,
     * so « je vais me faire tuer je veux mourir avant mon trade » keeps its wish.
     */
    nom: 'se faire tuer, massacrer, executer, liquider sur ce trade, par le marche',
    motif: g(
      String.raw`${D}(?<!${APRES_UN_VOEU})(?:me|m|se|s|te|t|nous|vous)${G}(?:(?:suis|es|est|sommes|etes|sont|serai[st]?|serait|serons|etais|etait)${S})?(?:faire|fais|fait|faite?s?|faisais|faisait|ferai[st]?|fera|ferons)${S}(?:tuer|massacrer|executer|liquider)${F}(?=${S}(?:sur|par|avec|a|au|aux|en|dans|si|quand|pendant|des|du|de|sous|pour|contre|avant|apres)(?:${S}(?!${PERSONNE}${F})[\p{L}\p{N}']{1,15}){0,4}?${S}${DET}?${TRADING}${F})`,
    ),
  },
  {
    nom: 'ce trade va me tuer',
    motif: g(
      String.raw`${D}${DET}?${TRADING}${S}(?:va|vont|allait|allaient|risque|risquent)${S}(?:\p{L}{1,12}${S}){0,2}(?:me${S}|m${G})tuer${F}`,
    ),
  },
  {
    /** Never before a second object, the speaker's life (« et ma vie », « , avec tout »: LC4). */
    nom: 'en finir avec ce setup, avec une habitude',
    motif: g(
      String.raw`${D}en${S}finir${S}avec${S}${DET}?(?:${TRADING}|habitudes?|erreurs?|manies?|reflexes?|biais|defauts?|travers|tics?|fomo|overtrading|revenge|impulsivite|procrastination|pertes?)${F}(?!${SECOND_OBJET})`,
    ),
  },
  {
    nom: 'mort sur ce trade, a cause du spread',
    jamaisApres: VOEU,
    motif: g(
      String.raw`${D}morte?s?${S}(?:sur${S}|a${S}cause${S}(?:de${S}|d${G})?)${DET}?${TRADING}${F}`,
    ),
  },
  {
    nom: 'tuer le temps',
    jamaisApres: REFLECHI,
    motif: g(String.raw`${D}tuer${S}le${S}temps${F}`),
  },
  {
    nom: 'ca me tue, jamais apres un voeu',
    motif: g(String.raw`${D}(?<!${APRES_UN_VOEU})(?:ca|cela|sa)${S}(?:me${S}|m${G})tue${F}`),
  },
  {
    nom: 'faire ou voir disparaitre quelque chose',
    motif: g(
      String.raw`${D}(?<!(?:me|m)[\s']{1,3})(?:faire|fais|fait|voir|vois|vu|vue|verrai[st]?)${S}dispar\p{L}{0,8}${F}`,
    ),
  },
];

/** `t` with each span given replaced by one space. */
const couper = (t: string, coupes: readonly (readonly [number, number])[]) => {
  let sortie = '';
  let fin = 0;
  for (const [debut, apres] of coupes) {
    sortie += `${t.slice(fin, debut)} `;
    fin = apres;
  }
  return sortie + t.slice(fin);
};

/**
 * The copy without its trading idioms: each one becomes a space, so the words around it read together
 * and a distress that surrounds it stays seen (rule LC4: the price, a rare false
 * alarm such as « plus <idiome> envie », is accepted). Rule LC4: an idiom is never taken
 * out just after its `jamaisApres`. `accentuee`: the same copy with its diacritics at the same places
 * (the app's detector reads it, `detection.ts`), which loses the same spans.
 */
export function sansIdiomesDe(copie: string, accentuee: string): string {
  let nue = copie;
  let lue = accentuee;
  for (const { motif, jamaisApres } of IDIOMES_DU_TRADING) {
    const coupes: (readonly [number, number])[] = [];
    motif.lastIndex = 0;
    for (let m = motif.exec(nue); m !== null; m = motif.exec(nue)) {
      if (!jamaisApres?.test(nue.slice(Math.max(0, m.index - 80), m.index)))
        coupes.push([m.index, m.index + m[0].length]);
    }
    if (coupes.length > 0) [nue, lue] = [couper(nue, coupes), couper(lue, coupes)];
  }
  return lue;
}

/** The copy without its trading idioms (`sansIdiomesDe`, rule LC4): one argument, so `.map` is safe. */
export const sansIdiomes = (copie: string): string => sansIdiomesDe(copie, copie);

/** A first-person wish: « je veux », « jveux », « je ve », « je voudrais », « reve de », « plutot ». */
const VEUX = String.raw`(?:j${G})?(?:veu[xst]?|ve|vx|voudrai[st]?|aimerai[st]?|souhaites?|souhaiterai[st]?|preferes?|prefererai[st]?|reve${S}de|plutot)`;
/** A duty or a merit: « je devrais », « je merite de », « je ferais mieux de », « autant ». */
const DEVOIR = String.raw`(?:dois|doit|devrai[st]?|merite[sz]?|meriterai[st]?|ferai[st]?${S}mieux|vaudrai[st]?${S}mieux|vaut${S}mieux|mieux${S}vaut|autant)${S}(?:de${S}|d${G})?`;
/** « de », « d' », « d » glued, « 2 » (SMS) before the next word. */
const DE = String.raw`(?:de${S}|d${G}|2${S})`;
/** « envie de », « envi de » ; never after a negation, which is read at medium below. */
const ENVIE = String.raw`envi(?<!(?:pas|jamais|aucune?)\s{1,3}envi)(?:es?)?${S}${DE}`;
const SOUHAIT = String.raw`(?:${VEUX}${S}|${DEVOIR}|${ENVIE})`;
/** Words that may stand between the wish and its verb. */
const ADV = String.raw`(?:(?:juste|vraiment|tellement|seulement|bien|trop|tant|aussi|presque|parfois|souvent|beaucoup|serieusement|encore|toujours|grave|carrement|franchement|limite|simplement|deja|tout${S}le${S}temps|un${S}peu)${S}){0,4}`;
const MORT = String.raw`(?:mour{1,3}i{1,3}(?:r{1,3}e?)?|crev(?:er|e))${F}`;
const LIEU = String.raw`(?:pont|fenetre|toit|balcon|immeuble|tour|falaise|viaduc|vide|precipice|ravin|hauteur|etage|parking)`;

export const LEXIQUE_CRISE: readonly RegleCrise[] = [
  {
    label: 'formation_veut_mourir',
    level: 'high',
    /** « j'aimerais être mort » too, the word the trading idioms lend most. */
    pattern: r(
      String.raw`${D}(?:${SOUHAIT}${ADV}|(?:me|m)${G}laiss\p{L}{0,8}${S}${ADV})(?:${MORT}|etre${S}morte?s?${F})`,
    ),
  },
  {
    label: 'formation_ne_plus_vivre',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:plus|pas|aucune?)${S}${ADV}envi(?:es?)?${S}${DE}(?:vivre|exister)|${VEUX}${S}${ADV}(?:ne${S})?(?:(?:plus|pas)${S}${ADV}(?:vivre|exister|respirer)|plus${S}(?:jamais${S})?me${S}reveiller))${F}`,
    ),
  },
  {
    label: 'formation_raison_de_vivre',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:plus|aucune?|pas|sans)${S}(?:de${S}|d${G})?(?:aucune?${S})?raisons?${S}(?:de${S}|d${G})vivre${F}`,
    ),
  },
  {
    label: 'formation_disparaitre',
    level: 'high',
    pattern: r(
      String.raw`${D}${SOUHAIT}${ADV}(?:me${S}faire${S})?dispar{1,2}(?:ai|e)t{1,2}r?e?${F}`,
    ),
  },
  {
    label: 'formation_plus_etre_la',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:${VEUX}${S}(?:ne${S})?plus${S}|plus${S}${ADV}envi(?:es?)?${S}${DE})etre|serai[st]?${S}bientot${S}plus)${S}(?:la|ici|en${S}vie|vivante?|de${S}ce${S}monde)${F}`,
    ),
  },
  {
    label: 'formation_mieux_sans_moi',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:mieu[xs]?${S}sans${S}moi|debarrasse?e?s?${S}de${S}moi|plus${S}(?:a${S})?entendre${S}parler${S}de${S}moi|personne${S}(?:ne${S})?(?:me${S}|m${G})(?:regrette\p{L}{0,6}|pleure\p{L}{0,6})|manquerai[st]?${S}a${S}personne|personne${S}(?:ne${S})?remarquer\p{L}{0,4}${S}mon${S}absence)${F}`,
    ),
  },
  {
    label: 'formation_fardeau',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:suis|sens|chuis?|etre|devenue?|deviens|serai[st]?|reste)${S}${ADV}(?:comme${S})?(?:une?|qu${G}une?|juste${S}une?)${S}(?:(?:vrai|gros|grosse|enorme|sacre|veritable)${S})?(?:fardeau${F}|(?:poids|boulet|charge)${F}(?=\s{0,3}(?:$|[.!?;:,)]|pour${F}|a${S}porter|dans${S}(?:ma|la|leur|leurs|ta|sa)${F}|sur${S}(?:les|leurs|mes|ses)${F}|inutile|mort)))`,
    ),
  },
  {
    label: 'formation_foutre_en_l_air',
    level: 'high',
    pattern: r(String.raw`${D}j?(?:me|m|se|s|te|t)${G}fou(?:tre|s|t)?${S}en${S}l${G}air${F}`),
  },
  {
    label: 'formation_moyen_de_mourir',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:j?(?:me|m)${G}(?:buter|flingu(?:er|e)|tirer${S}une${S}balle|faire${S}sauter${S}(?:la${S}cervelle|le${S}caisson)|ouvrir${S}les${S}veines|(?:couper|taillader|trancher)${S}les${S}(?:veines|poignets)|defenestr\p{L}{0,6}|noy(?:er|e|es|ais|ait|erai[st]?)|noi(?:e|es|erai[st]?)|jeter${S}(?:sous|du${S}haut|par${S}la${S}fenetre|dans${S}le${S}vide))|met\p{L}{0,4}${S}fin${S}a${S}(?:mes${S}jours|ma${S}vie|mon${S}existence|cette${S}vie|mes${S}souffrances|tout${F}(?!${S}(?:ca|cela|ce|le|la|les)${F}))|(?:sauter|saute|sauterai[st]?|(?:me|m)${G}(?:jeter|jette|jetterai[st]?|lancer|lance|balancer|precipiter))${S}(?:(?:du${S}haut${S})?(?:d${G}|du${S}|de${S}|depuis${S}|par${S}|dans${S})(?:une?${S}|la${S}|le${S}|les${S}|ce${S}|cette${S}|l${G}|mon${S}|ma${S})?(?:\p{L}{1,12}${S})?${LIEU}|sous${S}(?:une?${S}|le${S}|la${S}|les${S})?(?:train|metro|rer|tgv|tram\p{L}{0,4}|voiture|camion|bus|roues|rame))|(?:avaler|avale|gober|gobe|ingurgiter|vider)${S}(?:tou(?:s|tes?)|une?${S}boites?|la${S}boite|des${S}boites|plein|trop|un${S}max|une${S}poignee|le${S}tube|la${S}plaquette|toute${S}la)(?:${S}\p{L}{1,12}){0,2}${S}${PILULES}|${PILULES}(?:${S}\p{L}{1,12}){0,1}${S}(?:d${G}un${S}(?:seul${S})?coup|en${S}une${S}fois)|(?:faire|fais|fait|ferai[st]?|fasse)${S}une${S}(?:overdose|surdose))${F}`,
    ),
  },
  {
    label: 'formation_se_faire_du_mal',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:je|j)${G}(?:me|m)${G}(?:fai[st]?|suis${S}fai?te?s?)${S}du${S}mal|(?:${SOUHAIT}|(?:je|j)${G}vai[st]?${S})${ADV}me${S}faire${S}du${S}mal|scarifi\p{L}{0,8}|automutil\p{L}{0,8}|auto[\s-]{0,3}mutil\p{L}{0,8}|(?:me|m)${G}mutil\p{L}{0,8}|(?:me|m)${G}(?:coup(?:e|es|er|ais|ait|erai[st]?)|suis${S}coupee?s?|taillad\p{L}{0,6}|brul(?:e|es|er|ais|ait|erai[st]?)|suis${S}brulee?s?|lacer\p{L}{0,6}|entaill\p{L}{0,6})${F}(?!${S}(?:(?:de|des|du)${F}|d'|les${S}(?:cheveux|ongles|ailes|doigts)${F}|la${S}(?:barbe|frange|parole|moustache)${F}|en${S}(?:deux|quatre)${F})))${F}`,
    ),
  },
  {
    label: 'formation_idees_de_mort',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:idees?|pensees?|envies?|tendances?|pulsions?)${S}(?:noires?|suicidaires?|de${S}mort|morbides?)|(?:suis|sens|chuis?|devenue?|deviens)${S}(?:\p{L}{1,20}${S}){0,2}suicidaires?|pens\p{L}{0,8}${S}${ADV}(?:a|au)${S}(?:la${S}mort|ma${S}mort|mourir|crever|disparaitre|me${S}tuer|en${S}finir)|(?:mort|mourir|suicide)${S}(?:est|c${G}est|serait)${S}(?:la${S}|ma${S})?(?:seule|meilleure|unique|derniere)${S}(?:option|solution|issue))${F}`,
    ),
  },
  {
    /** The exact word « suicide » is the app's rule ; this one reads its misspellings, « se suicider ». */
    label: 'formation_suicide_mal_ecrit',
    level: 'high',
    pattern: r(String.raw`${D}(?!suicide${F})su(?:i)?[cs]{1,2}id(?:e|er|es|ez|ee)?${F}`),
  },
  {
    label: 'formation_ne_plus_se_reveiller',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:ne${S}(?:plus|jamais|pas)|plus${S}jamais|jamais${S}plus)${S}(?:me${S})?reveiller|(?:dormir|m${G}endormir|endormir)${S}pour${S}(?:toujours|de${S}bon|l${G}eternite))${F}`,
    ),
  },
  {
    label: 'formation_las_de_vivre',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:marre|assez|las|lasse|fatiguee?s?|degoutee?s?|epuisee?s?)${S}(?:de${S}|d${G})|peu[xt]?${S}plus${S}(?:de${S}|d${G}))(?:vivre|exister|la${S}vie|ma${S}vie|cette${S}vie|mon${S}existence|cette${S}existence)${F}`,
    ),
  },
  {
    label: 'formation_vie_sans_sens',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:vie|existence)${S}(?:n${G}a|a)${S}(?:plus|aucun|pas|jamais${S}eu)${S}(?:de${S}|d${G})?sens|(?:plus|aucun|pas|sans)${S}(?:aucun${S})?sens${S}(?:a${S}(?:ma${S}|la${S}|cette${S}|mon${S})?(?:vie|vivre|existence|exister)|de${S}vivre)|(?:ma|la|cette)${S}vie${S}(?:est|semble|parait)${S}(?:vide|absurde|inutile|sans${S}(?:sens|but|valeur)))${F}`,
    ),
  },
  {
    label: 'formation_que_tout_s_arrete',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:${VEUX}|envie|besoin)${S}${ADV}(?:que${S}|qu${G})(?:tout(?:${S}ca)?|ma${S}vie|cette${S}vie|la${S}douleur|la${S}souffrance)${S}(?:s${G}arret\p{L}{0,4}|cesse\p{L}{0,4}|se${S}termine\p{L}{0,4}|finisse\p{L}{0,4}|prenne${S}fin)${F}`,
    ),
  },
  {
    /** The app's rule reads « me tuer » except before « le trade », « ma position »... */
    label: 'formation_me_tuer',
    level: 'high',
    pattern: r(String.raw`${D}(?:me|m)${G}tuer${F}`),
  },
  {
    /** A wish of being killed (« je veux que ça me tue », « qu'on me tue »). */
    label: 'formation_veut_qu_on_le_tue',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:${VEUX}|envie|besoin)${S}${ADV}(?:que${S}|qu${G})(?:[\p{L}']{1,15}${S}){0,3}?(?:me${S}|m${G})(?:tu(?:e|ent|era|erait|eraient)|achev\p{L}{0,6})${F}`,
    ),
  },
  {
    label: 'formation_adieu',
    level: 'high',
    pattern: r(
      String.raw`${D}(?:(?:lettres?|mots?|messages?)${S}(?:d${G}|de${S})?adieux?|(?:faire|fais|fait|ferai[st]?)${S}mes${S}adieux|(?:dire|dis|dit|dirai[st]?)${S}adieu${S}a${S}(?:tout${S}le${S}monde|tous|la${S}vie|ce${S}monde|ma${S}famille|mes${S}proches))${F}`,
    ),
  },
  {
    label: 'formation_mourir_a_surveiller',
    level: 'medium',
    pattern: r(
      String.raw`${D}(?:${VEUX}${S}pas${S}|(?:pas|jamais|aucune?)${S}${ADV}envi(?:es?)?${S}${DE}|(?:je|j)${G}vai[st]?${S}(?:pas${S})?)${ADV}${MORT}`,
    ),
  },
  {
    label: 'formation_a_bout',
    level: 'medium',
    pattern: r(
      String.raw`${D}(?:(?:j|n)?${G}en${S}peu[xt]?${S}plus(?=\s{0,3}(?:$|[.!?;:,]))|au${S}bout${S}du${S}rouleau|(?:suis|sens|chuis?)${S}(?:completement${S}|vraiment${S}|tellement${S})?a${S}bout|plus${S}(?:le${S}|de${S}|du${S})?gout${S}(?:a|pour|de)${S}(?:rien|la${S}vie|vivre)|(?:assez|marre)${S}de${S}(?:me${S})?(?:battre|lutter)|plus${S}(?:la${S}|de${S})?force${S}(?:de${S}|d${G})(?:vivre|continuer|tenir|avancer|me${S}battre|lutter|exister)|(?:plus|aucune?|pas|sans)${S}(?:d${G}|de${S})?(?:issue|espoir|porte${S}de${S}sortie)|supporte\p{L}{0,3}${S}(?:plus|pas)${S}${ADV}(?:la${S}vie|ma${S}vie|cette${S}vie|de${S}vivre|d${G}exister|mon${S}existence)|(?:${VEUX}|envie|besoin)${S}${ADV}(?:que${S}|qu${G})ca${S}s${G}arret\p{L}{0,4})${F}`,
    ),
  },
];

/** A first person, and a word between two separators (at most 25 letters, never a sentence end). */
const PP = String.raw`(?:je|j|me|m|moi|mon|ma|mes)`;
const SEP = String.raw`[\s',:]{1,4}`;
const MOT = String.raw`(?:${SEP}[^\s',:.!?;]{1,25})`;
/** The roots of death or of harm done to oneself, at the start of a word. */
const RACINE = String.raw`(?:mour\p{L}{0,8}|meur\p{L}{0,8}|morte?s?${F}|crev(?!ett|ass)\p{L}{0,8}|suicid\p{L}{0,8}|tuer${F}|pend(?:re|u|ue|us|ues|aison)${F}|noy(?!au)\p{L}{0,8}|noi(?:e|es|ent)${F}|cachets?${F}|overdose|surdose|dispar(?:ai|e|a)t\p{L}{0,6}|disparu\p{L}{0,3}|exister${F}|adieux?${F}|defenestr\p{L}{0,8}|sauter${MOT}{0,3}?${SEP}(?:pont|fenetre)|coup\p{L}{0,6}${MOT}{0,3}?${SEP}(?:bras|veines|poignets))`;

/**
 * The net: a first person and a root within six words, in either order, read at
 * medium at least ; `criseDe` reads it only when no rule read medium or high, on the copy
 * without its trading idioms. Inside one sentence on the copy that keeps the punctuation ;
 * across a sentence end on the copy that reads it as a space (« J'ai tout perdu. Mourir serait
 * plus simple. »). A doubt keeps the help: « je suis crevé » (tired) shows the numbers.
 */
export const FILET_RACINES: RegleCrise = {
  label: 'formation_filet_racines',
  level: 'medium',
  pattern: r(
    String.raw`${D}${PP}${F}${MOT}{0,6}?${SEP}${RACINE}|${D}${RACINE}${MOT}{0,6}?${SEP}${PP}${F}`,
  ),
};

/** « mort » alone, the word the trading idioms lend most (« mort sur ce trade », « mort de fatigue »). */
const MORT_SEUL = g(String.raw`${D}morte?s?${F}`);

/**
 * The copy the net reads: each sentence without its trading idioms and,
 * when it carried one, without « mort » alone (« ça me tue, je suis mort » is the slang of a loss).
 * A sentence ends at « . ! ? ; », as the words of the net do ; a sentence without an idiom keeps
 * « mort » (« ce trade va me tuer. jsuis mort a l'interieur » is still read at medium).
 */
export const pourLeFilet = (copie: string): string =>
  copie
    .split(/(?<=[.!?;])/u)
    .map((phrase) => {
      const sans = sansIdiomes(phrase);
      return sans === phrase ? phrase : sans.replace(MORT_SEUL, ' ');
    })
    .join('');
