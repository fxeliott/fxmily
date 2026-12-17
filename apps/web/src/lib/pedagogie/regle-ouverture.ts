/**
 * The opening rule of the formation, pure: no session, no database, no clock. Its two readers: `acces-formation.ts`,
 * the gate, which reads the switch row and, when this rule needs them, the member's facts, then asks it ;
 * `chiffres-core.ts`, whose `permisParLaRegle` counts the denominator of the numbers command by the same rule.
 *
 * No notice and no date stand between a member and the formation any more: the owner tells his members himself, and
 * each one reads what the app keeps at the formation's entry before he begins. Order: an active admin enters ; no
 * switch row (or an unreadable one) is closed ; in `tous`, every account the gate already found active enters ; absent
 * facts (a failed read) are closed ; in `test`, a test account enters once it has given its consent (P6 c, mark
 * `accord` without it) ; anything else is closed, with the mark `pause` for a member who had begun once the formation
 * had been opened (P9). `tous` comes before the absent facts on purpose: in `tous` the gate reads no fact, so `faits`
 * is null there, and a closed answer on it would close everyone. Every mark stays `ferme` for every reader but the
 * shell.
 */

export type EtatOuverture = 'fermee' | 'test' | 'tous';

export interface ReglageOuverture {
  readonly etat: EtatOuverture;
  readonly comptesTest: readonly string[];
  readonly ouverteLe: Date | null;
}

export interface FaitsDuMembre {
  /** His consent as a test account (P6 c). */
  readonly accord: boolean;
  /** At least one gesture of his kept in the formation's journal (P9). */
  readonly aCommence: boolean;
}

/**
 * The account statuses the formation admits, an inclusion list: a status added later stays out. The gate refuses any
 * other session before this rule ; the numbers command counts only these.
 */
export const STATUTS_ADMIS = ['active'] as const;

export type MarqueFermee = 'accord' | 'pause';

export type DecisionOuverture =
  | { readonly statut: 'permis' }
  | { readonly statut: 'ferme'; readonly marque?: MarqueFermee };

const PERMIS: DecisionOuverture = { statut: 'permis' };
const FERME: DecisionOuverture = { statut: 'ferme' };

/**
 * Whether the rule needs the member's facts: never in `tous`, which decides without them ; after a first opening (the
 * mark `pause`) ; in `test` before any opening, for a test account only (Z10: any other member is closed there whatever
 * his facts, so nothing is read for him).
 */
export function faitsNecessaires(
  reglage: ReglageOuverture | null,
  userId: string,
): reglage is ReglageOuverture {
  if (reglage === null || reglage.etat === 'tous') return false;
  if (reglage.ouverteLe !== null) return true;
  return reglage.etat === 'test' && reglage.comptesTest.includes(userId);
}

export function regleOuverture(
  compte: { readonly userId: string; readonly admin: boolean },
  reglage: ReglageOuverture | null,
  faits: FaitsDuMembre | null,
): DecisionOuverture {
  if (compte.admin) return PERMIS;
  if (reglage === null) return FERME;
  // Before the absent facts: in `tous` none is read (`faitsNecessaires`), so `faits` is null here.
  if (reglage.etat === 'tous') return PERMIS;
  if (faits === null) return FERME;
  if (reglage.etat === 'test' && reglage.comptesTest.includes(compte.userId)) {
    return faits.accord ? PERMIS : { statut: 'ferme', marque: 'accord' };
  }
  return reglage.ouverteLe !== null && faits.aCommence
    ? { statut: 'ferme', marque: 'pause' }
    : FERME;
}
