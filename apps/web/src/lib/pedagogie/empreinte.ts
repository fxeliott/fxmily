import 'server-only';

import { createHash } from 'node:crypto';

import type { ItemBanque } from './banques';

/**
 * Fingerprints of the formation, server side only (L1b, step 6 ; L1B-DECISION Q5). Never in
 * `question-libre.ts`: a client component imports it, and `node:crypto` stays on the server.
 */

const sha256 = (texte: string): string => createHash('sha256').update(texte, 'utf8').digest('hex');

/**
 * The fingerprint of a free question's statement AS THE ACTION STORES IT (`enonceStockable`): the
 * sha256 of that text, lower-case hexadecimal, 64 characters. The page sends the fingerprint of the
 * statement it showed ; another one means the card was reloaded between reading and sending
 * (`content_changed`, nothing written). The private expectations of phase 12 carry the same one.
 */
export function empreinteEnonce(texte: string): string {
  return sha256(texte);
}

/**
 * The fingerprint of a video of the path: the sha256 of `<vimeoId>:<dureeSec>`, its id and its
 * duration in the path, set by the server on each trace of it, never received (the browser's own duration is never
 * read here): a video remade under the same id with another length, or another video, gives another fingerprint.
 * Lower-case hexadecimal, 64 characters, the width of `content_hash`.
 */
export function empreinteVideo(vimeoId: string, dureeSec: number): string {
  return sha256(`${vimeoId}:${dureeSec}`);
}

/**
 * An event key the server writes, derived from the key the client sent: a UUID of version 5 layout
 * (RFC 9562: version nibble 5, variant bits 10) cut from sha256(`<eventKey>:<suffixe>`). A resent
 * request derives the same key, so `skipDuplicates` keeps one row ; two suffixes give two keys.
 */
export function cleDerivee(eventKey: string, suffixe: string): string {
  const h = sha256(`${eventKey}:${suffixe}`);
  const variante = ((parseInt(h[16]!, 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** What sets a member's drafts apart in a shared tab (`brouillon-onglet.ts`): a name that says nothing of him. */
export const nomDesBrouillons = (userId: string): string => cleDerivee(userId, 'brouillon-test');

/** A JSON text whose objects have their keys sorted, at every depth: one value, one text. */
function canonique(valeur: unknown): string {
  if (Array.isArray(valeur)) return `[${valeur.map(canonique).join(',')}]`;
  if (valeur !== null && typeof valeur === 'object') {
    const o = valeur as Record<string, unknown>;
    const cles = Object.keys(o).sort();
    return `{${cles.map((k) => `${JSON.stringify(k)}:${canonique(o[k])}`).join(',')}}`;
  }
  return JSON.stringify(valeur);
}

/**
 * The fingerprint of one bank item AS IT WAS SERVED (L1b, step 8, idea A6), written on each attempt
 * (`LearningQuizAttempt.contentHash`): the sha256 of the canonical text of what changes its rate of
 * success, its statement, its options in their order and its right answer. The explanation and the
 * anchor come after the attempt and never change its outcome: fixing a typo in an explanation does
 * not split the attempts of an item in two.
 */
export function empreinteItem(
  item: Pick<ItemBanque, 'enonce' | 'options' | 'reponse' | 'image' | 'graphique'>,
): string {
  return sha256(
    canonique({
      enonce: item.enonce,
      options: item.options,
      reponse: item.reponse,
      // Another image or another chart is another question ; without one, the fingerprint of before.
      ...(item.image ? { image: item.image } : {}),
      ...(item.graphique ? { graphique: item.graphique } : {}),
    }),
  );
}

/**
 * The seed of the order in which this member sees the options of this question (melange-options.ts): 16 hexadecimal
 * characters, so the page never holds his id. No secret in it: the order shown can be computed again from the rows kept
 * (CONTRAT-DONNEES.md).
 */
export function graineMelange(userId: string, itemId: string): string {
  return sha256(canonique(['melange', userId, itemId])).slice(0, 16);
}
