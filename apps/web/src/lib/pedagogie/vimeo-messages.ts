/**
 * The messages of Vimeo's player frame, read without its library (A1). The probe of the real player showed the
 * protocol: the page sends `{ method, value }` as an OBJECT to the exact origin, the frame answers `{ event, data }`,
 * and its first message, `ready`, comes as a JSON STRING while every other one comes as an object. A message is read
 * only from that origin AND from the window of THIS frame, as the library itself checks: any other is ignored, and so
 * is anything not understood, never an error, so the measure can never break the reading.
 *
 * Pure: no window, no clock ; the caller passes the message and the frame's window.
 */

export const ORIGINE_VIMEO = 'https://player.vimeo.com';

/** The five events the measure needs, and the only ones the page subscribes to. */
export const EVENEMENTS_SUIVIS = ['play', 'pause', 'timeupdate', 'seeked', 'ended'] as const;
export type EvenementSuivi = (typeof EVENEMENTS_SUIVIS)[number];

/** What a message says: the player is ready, or one of the five events with its position and announced duration. */
export type EvenementLecteur =
  | { readonly type: 'ready' }
  | { readonly type: EvenementSuivi; readonly seconds: number; readonly duree: number | null };

const estSuivi = (nom: unknown): nom is EvenementSuivi => EVENEMENTS_SUIVIS.some((e) => e === nom);

const nombre = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null;

function enObjet(data: unknown): Record<string, unknown> | null {
  let v = data;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v) as unknown;
    } catch {
      return null;
    }
  }
  return typeof v === 'object' && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

type Message = { readonly origin: string; readonly source: unknown; readonly data: unknown };

/** What a message holds, or null when it is not from this frame of Vimeo. */
function duCadre(message: Message, fenetre: unknown): Record<string, unknown> | null {
  if (message.origin !== ORIGINE_VIMEO) return null;
  if (!fenetre || message.source !== fenetre) return null;
  return enObjet(message.data);
}

/** The position the player answers to `getCurrentTime`, in seconds, or null when the message is not that answer. */
export function lirePosition(message: Message, fenetre: unknown): number | null {
  const o = duCadre(message, fenetre);
  return o?.method === 'getCurrentTime' ? nombre(o.value) : null;
}

/** The event a message carries, or null when it is not from this frame of Vimeo or not understood. */
export function lireMessage(message: Message, fenetre: unknown): EvenementLecteur | null {
  const o = duCadre(message, fenetre);
  if (!o) return null;
  if (o.event === 'ready') return { type: 'ready' };
  if (!estSuivi(o.event)) return null;
  const donnee = enObjet(o.data);
  const seconds = nombre(donnee?.seconds);
  if (seconds === null) return null;
  return { type: o.event, seconds, duree: nombre(donnee?.duration) };
}
