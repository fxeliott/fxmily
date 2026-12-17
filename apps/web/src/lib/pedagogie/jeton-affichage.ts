import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '@/lib/env';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * The hour the SERVER served a question, carried by the page to the action that
 * keeps the answer, so the time of an answer (answer minus display) is measured by the server, for every member (the
 * approved words say that the time of each answer is kept). Nothing is stored at display: the token is signed,
 * never written. It binds what the action knows by itself: the member of the session, the question (or the series) it
 * serves, and the server's hour. Reading it never refuses an answer: a token missing, malformed, forged, of another
 * member, of another question, from the future or older than 30 days gives no hour (null), and the answer is kept as
 * before (the rule of the deroule, deroule.ts).
 *
 * Signed with HMAC-SHA256 under a key derived from `AUTH_SECRET` (the server secret the app already holds, lib/env.ts)
 * on a label of its own: the secret is never used raw, and no other signature of the app is valid as this token.
 */

/** The form of the token: a token of another form gives no hour. */
const VERSION = 'a1';
/** The label of the derived key. */
const ETIQUETTE = 'fxmily.formation.affichage';
/** Older than this, a token gives no hour: a tab left open a month is no measure of an answer. */
export const AFFICHAGE_MAX_MS = 30 * 24 * 60 * 60 * 1000;
/** A token is short: a longer value is not one, and is never hashed. */
const LONGUEUR_MAX = 96;
/** `a1.<milliseconds of the server>.<signature, base64url without padding>`. */
const FORME = /^a1\.(\d{1,15})\.([A-Za-z0-9_-]{43})$/;

/** What a token serves, one name per screen: a token of one screen never dates an answer of another. */
export const CIBLES = {
  /** The question after a video (the gate of the video step), by its item. */
  visionnage: (itemId: string) => `visionnage:${itemId}`,
  /** The notion test of a module, the whole series at once, by its step key `<module>.test-de-notion`. */
  test: (cleEtape: string) => `test:${cleEtape}`,
  /** One review question, by its item. */
  revision: (itemId: string) => `revision:${itemId}`,
  /**
   * A written answer, by what names its row (`questionKey` and `moment`, the unique index of formation_free_answers):
   * the token of the question « avant » of a key never dates its answer « apres ».
   */
  ecrit: (questionKey: string, moment: string) => `ecrit:${questionKey}|${moment}`,
} as const;

function signature(secret: string, userId: string, cible: string, ms: number): string {
  const cle = createHmac('sha256', secret).update(ETIQUETTE).digest();
  return createHmac('sha256', cle)
    .update(JSON.stringify([VERSION, userId, cible, ms]))
    .digest('base64url');
}

/** The token of a question served at `le` to this member (pure: the secret and the hour are given). */
export function signerAffichage(secret: string, userId: string, cible: string, le: Date): string {
  const ms = le.getTime();
  return `${VERSION}.${ms}.${signature(secret, userId, cible, ms)}`;
}

/**
 * The server's hour of display a token carries for this member and this question, or null (pure). Compared as the
 * canonical text of the signature, so no other spelling of the same bytes passes, and in constant time.
 */
export function lireAffichage(
  secret: string,
  brut: unknown,
  userId: string,
  cible: string,
  maintenant: Date,
): Date | null {
  if (typeof brut !== 'string' || brut.length > LONGUEUR_MAX) return null;
  const m = FORME.exec(brut);
  if (!m) return null;
  const ms = Number(m[1]);
  if (String(ms) !== m[1]) return null;
  const recu = Buffer.from(m[2]!, 'utf8');
  const attendu = Buffer.from(signature(secret, userId, cible, ms), 'utf8');
  if (recu.length !== attendu.length || !timingSafeEqual(recu, attendu)) return null;
  const ecart = maintenant.getTime() - ms;
  if (ecart < 0) return null;
  if (ecart > AFFICHAGE_MAX_MS) return null;
  return new Date(ms);
}

/** The token a page gives with a question it serves now, under the server secret. */
export function jetonAffichage(userId: string, cible: string, le: Date = new Date()): string {
  return signerAffichage(env.AUTH_SECRET, userId, cible, le);
}

/** The hour a token received with an answer carries for this member and this question, or null. */
export function heureAffichage(
  brut: unknown,
  userId: string,
  cible: string,
  maintenant: Date = new Date(),
): Date | null {
  return lireAffichage(env.AUTH_SECRET, brut, userId, cible, maintenant);
}

/**
 * The token of a question served now, or undefined when signing fails, reported by its name alone (never
 * the member nor the question). A failed signature never closes a page nor a gate: the answer is then kept without an
 * hour, as with no token.
 */
export function jetonOuRien(
  userId: string,
  cible: string,
  le: Date = new Date(),
): string | undefined {
  try {
    return jetonAffichage(userId, cible, le);
  } catch (err) {
    rapporterErreur('formation.affichage', err);
    return undefined;
  }
}
