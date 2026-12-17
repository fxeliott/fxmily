/**
 * Constants of the pedagogy module that are not thresholds.
 *
 * contrat : REGLES §12 (the absence threshold lives here ; the replay report in two times), §7
 * (the app teaches, it never advises ; no toxic mechanic), §8 ter (Comptes rendus de replay),
 * §8 quinquies ① (the process is corrected, the outcome is observed).
 *
 * `formulesInterdites` is the one scan of member-facing text: copy.ts, the glossary definitions and
 * every text of an accompaniment pack go through it. It looks for FORMULAS, never for bare words:
 * "revenu" and "passif" have a macro and accounting sense a lesson needs ; "revenu passif" does not.
 */

/**
 * Days without any activity after which the member lands on the "welcome back" screen (REGLES §12). A product value.
 */
export const JOURS_ABSENCE_RETOUR = 7;

/** The seven rubrics of the replay report, `compte-rendu-replay-v1`: ex-ante sealed before ex-post (REGLES §8 ter). */
export const RUBRIQUES_COMPTE_RENDU = [
  { id: 'biais-directeur', partie: 'ex-ante' },
  { id: 'lecture-daily', partie: 'ex-ante' },
  { id: 'zones-h4', partie: 'ex-ante' },
  { id: 'scenario-et-invalidation', partie: 'ex-ante' },
  { id: 'entree', partie: 'ex-ante' },
  { id: 'gestion-prevue', partie: 'ex-ante' },
  { id: 'lecon', partie: 'ex-post' },
] as const;

/**
 * The outcome of a replay, in R, is optional and read after the process (REGLES §8 quinquies ①):
 * no correction and no function of progress ever takes it as an input. Named here so that a phase
 * which stores it has one name to exclude.
 */
export const CHAMP_ISSUE = 'resultatR' as const;

/**
 * No affiliation, no broker nor funding firm to choose (law 2023-451 art. 4 V, CMF art. L. 533-12-7: the line
 * is the incitement to contract with a provider). Every link is held, with no list of « good » hosts: a list is what a
 * look-alike host or an « @ » walks through, and what a member reads today holds no link at all. The list
 * of providers says what is looked for, it cannot be whole. A legitimate occurrence (a link to a regulator in a card,
 * the guides of module 3 that name two firms on purpose) is a traced exemption, a decision, never an accident.
 * Kept simple on purpose: three wider formulas for the three forms of a personalised advice were measured and thrown
 * away the same day (droit-affiliation.test.ts says why) ; that rule is carried by reading, not by patterns.
 */
const LIEN_OU_AFFILIATION =
  /https?:\/\/|\bwww\.[a-z0-9-]+\.[a-z]{2,}|\b(?:t\.me|bit\.ly|discord\.gg|wa\.me)\/|[?&](?:ref|aff|utm_[a-z]+)=|\bcode promo\b|\blien d'affiliation\b/i;
const PRESTATAIRE_NOMME =
  /\b(?:ftmo|the ?5ers|fundednext|funding ?pips|topstep|apex trader|myfundedfx|e8 (?:markets|funding)|alpha capital|the funded trader|true forex funds|ic ?markets|pepperstone|xtb|etoro|exness|admirals?(?: markets)?|avatrade|plus500|darwinex|vantage (?:markets|fx)|fp markets|oanda|interactive brokers|degiro|saxo(?: bank| banque)?|fxpro|fxcm|roboforex|trade republic|trading 212|binance|bybit|kraken|coinbase|bitget|okx)\b/i;

/** Forbidden formulas in anything addressed to a member. `motif` is case-insensitive. */
export const FORMULES_INTERDITES = [
  { id: 'promesse-devenir-trader', motif: /devenir trader/i },
  { id: 'promesse-revenu-passif', motif: /revenus? passifs?/i },
  { id: 'promesse-gains-rapides', motif: /gains? rapides?/i },
  { id: 'promesse-argent-facile', motif: /argent facile/i },
  { id: 'injonction-tu-dois', motif: /\btu dois\b/i },
  { id: 'deblocage-comme-prix', motif: /tu as d[ée]bloqu[ée]/i },
  { id: 'personnalisation-affichee', motif: /personnalis[ée]e?s? pour toi/i },
  { id: 'ia-qui-connait', motif: /l'IA te conna[iî]t/i },
  { id: 'serie-de-jours', motif: /d'affil[ée]e|\bstreak\b/i },
  { id: 'compte-en-retard', motif: /\ben retard\b/i },
  { id: 'urgence', motif: /derni[èe]re chance|d[ée]p[êe]che-toi|ne rate pas|trop tard/i },
  { id: 'peur-de-perdre', motif: /tu vas perdre|tout perdre/i },
  { id: 'fin-de-pratique', motif: /entra[iî]nement termin[ée]|(?<![\d,.])(?:100|0) ?%/i },
  {
    id: 'recommandation-instrument',
    motif:
      /\bach[èe]te(?:r|z|s)?\b|\bvend(?:re|s|ez)?\b|\bprends? (?:une )?position\b|\bentre (?:long|short)\b/i,
  },
  {
    id: 'trait-prete',
    motif:
      /\btu es (?:un |une |trop |tr[èe]s )?(?:stress|anxieu|impulsi|[ée]moti|nerveu|peureu|frustr)|\btu as peur\b|\btu te sens\b/i,
  },
  { id: 'lien-ou-affiliation', motif: LIEN_OU_AFFILIATION },
  { id: 'prestataire-nomme', motif: PRESTATAIRE_NOMME },
] as const;
export type FormuleInterdite = (typeof FORMULES_INTERDITES)[number]['id'];

/**
 * The simple form a formula is tested on. Une formule ne s'echappe ni par la composition Unicode,
 * ni par l'apostrophe courbe, ni par l'espace insecable. Exported for the filter of the cards
 * (scripts/pedagogie/couverture-cours.mjs), which must test the same text.
 */
export function formeSimple(texte: string): string {
  return texte.normalize('NFC').replace(APOSTROPHES, "'").replace(ESPACES, ' ');
}

/** Ids of the forbidden formulas a text carries (empty when it carries none). */
export function formulesInterdites(texte: string): FormuleInterdite[] {
  const t = formeSimple(texte);
  return FORMULES_INTERDITES.filter((f) => f.motif.test(t)).map((f) => f.id);
}

// Construits par leur point de code : aucun de ces caracteres n'entre en clair dans un livrable (REGLES §8).
const APOSTROPHES = new RegExp(`[${String.fromCharCode(0x2018, 0x2019, 0x02bc)}]`, 'g');
const ESPACES = new RegExp(`[${String.fromCharCode(0xa0, 0x202f, 0x2009)}]`, 'g');
