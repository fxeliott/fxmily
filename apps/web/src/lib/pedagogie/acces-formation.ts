import 'server-only';

import { notFound } from 'next/navigation';
import { cache } from 'react';

import { auth } from '@/auth';
import { db } from '@/lib/db';

import { rapporterErreur } from './rapport-erreur';
import {
  faitsNecessaires,
  regleOuverture,
  type DecisionOuverture,
  type FaitsDuMembre,
  type ReglageOuverture,
} from './regle-ouverture';

/**
 * The one access rule of the formation: every page, every server action,
 * the course images route, the shell and the legal pages read it here, and nowhere else.
 *
 * Contract (404 unless permitted ; the same gate for each action, since a server action
 * stays callable when its page renders 404) ; REGLES §6 (an active session first) ; `auth.config.ts` (role and status
 * carried by the JWT) ; the switch row `formation_reglage` and the pure rule `regle-ouverture.ts`.
 *
 * This is the ONLY place that reads the session for the formation, the role, the switch row and the member's facts
 * (a sweep test reads every source file). One read per key and request (`cache` of React), no memory between requests. A session
 * whose status is not `active` is refused before the rule. There is no notice e-mail: the admin tells the members,
 * and each one reads, at the formation's entry, what the app keeps. So in `tous` a check reads the switch row
 * and nothing else ; the facts (a gesture after an opening, the consent of a test account) are read only outside
 * `tous`, when the rule needs them. Neither the account nor its address is read: an account the base no longer holds
 * has no session (the server's `auth()` re-reads it at each call, `session-revocation.ts`). Any failure, a missing
 * table (P2021) or a missing row reads `fermee`, reported `formation.reglage`. Readers:
 * `accesFormation()` for pages and actions (`notFound()` on refusal: a closed formation does not exist for a member) ;
 * `accesAccord()` for the consent screen of a test account and its action, the one door the mark `accord` opens ;
 * `lireAccesFormation()` for the images route, which answers its own statuses ; `formationPermise()`, which never
 * throws ; `accesDeLaCoque(session)` for the shell, given the session the root layout already read, the only
 * reader that sees a closed formation's mark ; `lireTextesLegaux()` for the three legal pages.
 */
export type UtilisateurFormation = {
  readonly userId: string;
  /** The admin: he opens every card and every video of a published module. Absent for a member. */
  readonly admin?: true;
};

/** The part of a session the rule reads ; the root layout's session fits it as it is. */
export type SessionFormation = {
  readonly user?: { readonly id?: string; readonly status?: string; readonly role?: string };
} | null;

export type AccesFormation =
  | ({ readonly statut: 'permis' } & UtilisateurFormation)
  | { readonly statut: 'sans-session' }
  | Extract<DecisionOuverture, { statut: 'ferme' }>;

const ID_REGLAGE = 'ouverture';
/** The consent of a test account in the formation's journal (`EVENT_KINDS`, `evenements.ts`). */
const ACCORD = 'accord_testeur';

/**
 * The switch row, or null: absent, missing table or unreadable, all closed. Once per request (`cache` of React: the
 * shell and the page of one render read the same row), never kept between requests.
 */
const lireReglage = cache(async function lireReglage(): Promise<ReglageOuverture | null> {
  try {
    return await db.formationReglage.findUnique({
      where: { id: ID_REGLAGE },
      select: { etat: true, comptesTest: true, ouverteLe: true },
    });
  } catch (err) {
    rapporterErreur('formation.reglage', err);
    return null;
  }
});

/**
 * The member's facts the rule needs, asked only outside `tous` (`faitsNecessaires`). An account with no gesture and no
 * consent gives « false, false », never null: only a failed read leaves the facts absent, and the caller closes. Once
 * per request and member, like the switch row.
 */
const lireFaits = cache(async function lireFaits(
  userId: string,
  reglage: ReglageOuverture,
): Promise<FaitsDuMembre> {
  const testeur = reglage.etat === 'test' && reglage.comptesTest.includes(userId);
  const [geste, accord] = await Promise.all([
    // A gesture of his ; his consent is not one (a tester who only consented has not begun).
    reglage.ouverteLe !== null
      ? db.learningEvent.findFirst({
          where: { userId, kind: { not: ACCORD } },
          select: { id: true },
        })
      : null,
    // His consent, written once by « D'accord, j'entre » ; read in `test`, for a test account only.
    testeur
      ? db.learningEvent.findFirst({ where: { userId, kind: ACCORD }, select: { id: true } })
      : null,
  ]);
  return { accord: accord !== null, aCommence: geste !== null };
});

/** The rule's decision for this session, with its user ; null without an active session. */
async function decisionDeLaSession(
  session: SessionFormation,
): Promise<(UtilisateurFormation & { readonly decision: DecisionOuverture }) | null> {
  const userId = session?.user?.id;
  if (!userId || session.user?.status !== 'active') return null;
  const admin = session.user.role === 'admin';
  const reglage = admin ? null : await lireReglage();
  let faits: FaitsDuMembre | null = null;
  if (faitsNecessaires(reglage, userId)) {
    try {
      faits = await lireFaits(userId, reglage);
    } catch (err) {
      rapporterErreur('formation.reglage', err);
    }
  }
  return {
    userId,
    ...(admin ? { admin } : {}),
    decision: regleOuverture({ userId, admin }, reglage, faits),
  };
}

async function accesDeLaSession(session: SessionFormation): Promise<AccesFormation> {
  const lu = await decisionDeLaSession(session);
  if (!lu) return { statut: 'sans-session' };
  const { decision, ...utilisateur } = lu;
  return decision.statut === 'permis' ? { statut: 'permis', ...utilisateur } : decision;
}

/** The rule for the session of this request. Throws only when the session read does. */
export async function lireAccesFormation(): Promise<AccesFormation> {
  return accesDeLaSession(await auth());
}

/**
 * The user of the session when the formation is permitted to him, else null. Never throws: a
 * session that cannot be read is reported and answered null, so the formation stays closed.
 */
export async function formationPermise(): Promise<UtilisateurFormation | null> {
  try {
    const acces = await lireAccesFormation();
    if (acces.statut !== 'permis') return null;
    const { statut: _, ...utilisateur } = acces;
    return utilisateur;
  } catch (err) {
    rapporterErreur('formation.access', err);
    return null;
  }
}

/** The gate of every page and every server action of the formation: the user, or `notFound()`. */
export async function accesFormation(): Promise<UtilisateurFormation> {
  const utilisateur = await formationPermise();
  if (!utilisateur) notFound();
  return utilisateur;
}

/**
 * The gate of the consent screen and its action: the test account the rule closes with the mark `accord`, or
 * `notFound()` for anyone else (a member, an admin, an account that already consented, the state `tous`). A session
 * that cannot be read is reported and refused. `dejaPermis`, given by the action only, takes over for an account the
 * rule already permits (a send after his consent is written), so he goes in instead of a 404 ; the page gives none.
 */
export async function accesAccord(dejaPermis?: () => never): Promise<UtilisateurFormation> {
  let lu: { readonly userId: string; readonly decision: DecisionOuverture } | null = null;
  try {
    lu = await decisionDeLaSession(await auth());
  } catch (err) {
    rapporterErreur('formation.access', err);
  }
  if (lu?.decision.statut === 'permis' && dejaPermis) dejaPermis();
  if (!lu || lu.decision.statut !== 'ferme' || lu.decision.marque !== 'accord') notFound();
  return { userId: lu.userId };
}

/** The shell's reader: the session already read by the root layout, never a second `auth()` ; never throws. */
export async function accesDeLaCoque(session: SessionFormation): Promise<AccesFormation> {
  try {
    return await accesDeLaSession(session);
  } catch (err) {
    rapporterErreur('formation.access', err);
    return { statut: 'ferme' };
  }
}

/**
 * The legal pages' switch: open once `ouverte_le` exists and is past, for good. A missing table (P2021, migration not
 * played) or row reads closed (the texts online) ; any other failure throws: a page never guesses a text.
 */
export async function lireTextesLegaux(): Promise<{ ouvert: boolean; ouverteLe: Date | null }> {
  let ligne: { ouverteLe: Date | null } | null;
  try {
    ligne = await db.formationReglage.findUnique({
      where: { id: ID_REGLAGE },
      select: { ouverteLe: true },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === 'P2021')
      return { ouvert: false, ouverteLe: null };
    throw err;
  }
  const ouverteLe = ligne?.ouverteLe ?? null;
  return { ouvert: ouverteLe !== null && ouverteLe.getTime() <= Date.now(), ouverteLe };
}
