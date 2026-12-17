import { COPY, type CleCopy } from './copy';
import { cleCarte } from './evenements';
import type { Lecon } from './lecon/schema';
import type { ModuleId } from './parcours';
import { adresseCarte } from './vue-parcours';

/** Where « Pas compris » leads: the card that teaches the notion of the question, its address and its title. */
export type LienCarte = { readonly href: string; readonly titre: string };

type Servie = { readonly lecon: Lecon; readonly debutMs?: number | null };
type Ancre = { readonly videoId: string; readonly debutMs: number } | null;

/**
 * PURE. Among the served cards HE CROSSED, in their order and up to the first one still to cross (the card page opens
 * no card past it: it would send him there without a word, and « Relire » a card never read would lie ; a review can
 * come back before he read all the cards), the card whose notions name this one. Several (module 1: 7 questions of 24):
 * the cards of the video the question is anchored in, and of them the one whose chapter starts last at or before its
 * minute, the chapter the minute falls in ; none starts before it, the first of that video ; none of that video, the
 * first served. No card, or a card whose title copy.ts does not write: null, never a raw key on screen.
 */
export function carteDeLaNotion(
  module: ModuleId,
  servies: readonly Servie[],
  notionId: string,
  ancre: Ancre,
  faites: ReadonlySet<string>,
): LienCarte | null {
  const premiere = servies.findIndex((s) => !faites.has(cleCarte(module, s.lecon.carte)));
  const lues = premiere < 0 ? servies : servies.slice(0, premiere);
  const candidates = lues.filter((s) => s.lecon.notions.includes(notionId));
  if (candidates.length === 0) return null;
  const memeVideo = ancre ? candidates.filter((s) => s.lecon.videoId === ancre.videoId) : [];
  const avant = ancre
    ? memeVideo.filter((s) => typeof s.debutMs === 'number' && s.debutMs <= ancre.debutMs)
    : [];
  const dernier = avant.reduce<Servie | undefined>(
    (a, s) => (a === undefined || (s.debutMs as number) > (a.debutMs as number) ? s : a),
    undefined,
  );
  const choisie = dernier ?? memeVideo[0] ?? candidates[0]!;
  const cle = `carte.titre.${choisie.lecon.carte}`;
  if (!(cle in COPY)) return null;
  return { href: adresseCarte(module, choisie.lecon.carte), titre: COPY[cle as CleCopy] };
}
