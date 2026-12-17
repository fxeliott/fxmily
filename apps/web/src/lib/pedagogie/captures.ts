import { open, realpath } from 'node:fs/promises';
import path from 'node:path';

import type { Noeud } from '@/lib/pedagogie/lecon/schema';
import { extensionMedia } from '@/lib/pedagogie/media-cles';
import { MODULES, moduleParcours, type Publication } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * The captures of a card (a still of the chart, block `::: capture id=<video>_<n>`), resolved on the server before the
 * card is drawn: the address the images route serves, and the real size of the file, so the page keeps the place of
 * the image before it arrives. A capture that cannot be drawn is left out (the card then shows its legend alone, never
 * a broken image) and reported to the formation's error barrier, by its name alone.
 *
 * The rules are the route's own, read again here so the page never asks for an address that would answer 404: the
 * grammar of a key (media-cles.ts), the module whose videos carry the capture's video published, and a real path under
 * the real root. The size is read in the first bytes of the file itself: the index of the content only holds the size
 * of the crop in the source video, and the files are written smaller (1600 px wide at most).
 */

/** A capture as the screen draws it. */
export type CaptureServie = {
  readonly src: string;
  readonly largeur: number;
  readonly hauteur: number;
};

/** The drawable captures of a card, by the id its block names. */
export type CapturesServies = Readonly<Record<string, CaptureServie>>;

/** Why a capture is not drawn, by the name the error barrier receives. */
export type DefautCapture =
  | 'CaptureMalFormeeError'
  | 'CaptureNonPublieeError'
  | 'CaptureRacineError'
  | 'CaptureIntrouvableError'
  | 'CaptureIllisibleError';

/** The bytes a WebP needs to say its size, whatever its form. */
const ENTETE = 30;

/** The key of a capture's file, from the id its block names ; null when the id is off the grammar. */
export function cleDeCapture(id: string): string | null {
  const cle = `captures/${id.slice(0, Math.max(0, id.indexOf('_')))}/${id}.webp`;
  return extensionMedia(cle) === 'webp' ? cle : null;
}

/** The size a WebP file says in its first bytes (its three forms) ; null when it is not one, or says no size. */
export function dimensionsWebp(b: Buffer): { largeur: number; hauteur: number } | null {
  if (b.length < ENTETE) return null;
  if (b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const forme = b.toString('latin1', 12, 16);
  let largeur = 0;
  let hauteur = 0;
  if (forme === 'VP8X') {
    largeur = b.readUIntLE(24, 3) + 1;
    hauteur = b.readUIntLE(27, 3) + 1;
  } else if (forme === 'VP8L' && b[20] === 0x2f) {
    const mot = b.readUInt32LE(21);
    largeur = (mot & 0x3fff) + 1;
    hauteur = ((mot >>> 14) & 0x3fff) + 1;
  } else if (forme === 'VP8 ' && b.readUIntBE(23, 3) === 0x9d012a) {
    largeur = b.readUInt16LE(26) & 0x3fff;
    hauteur = b.readUInt16LE(28) & 0x3fff;
  }
  return largeur > 0 && hauteur > 0 ? { largeur, hauteur } : null;
}

/** One capture under this real root, or the name of what keeps it from being drawn. */
async function captureSous(
  racineReelle: string,
  cle: string,
): Promise<CaptureServie | DefautCapture> {
  let fichier: string;
  try {
    fichier = await realpath(path.join(racineReelle, cle));
  } catch {
    return 'CaptureIntrouvableError';
  }
  if (!fichier.startsWith(racineReelle + path.sep)) return 'CaptureIntrouvableError';
  try {
    const f = await open(fichier, 'r');
    try {
      const { size } = await f.stat();
      const { buffer, bytesRead } = await f.read(Buffer.alloc(ENTETE), 0, ENTETE, 0);
      // A copy cut short keeps its head, and that head says how long the whole file is (the 8 bytes before left out).
      if (buffer.readUInt32LE(4) + 8 > size) return 'CaptureIllisibleError';
      const taille = dimensionsWebp(buffer.subarray(0, bytesRead));
      return taille ? { src: `/api/media-pedagogie/${cle}`, ...taille } : 'CaptureIllisibleError';
    } finally {
      await f.close();
    }
  } catch {
    return 'CaptureIllisibleError';
  }
}

/** Whether a published module carries this video: the route's rule, an inclusion (a video of no module is never served). */
function videoPubliee(video: string, publiees: Publication): boolean {
  const m = MODULES.find((id) => moduleParcours(id).videos.some((v) => v.vimeoId === video));
  return m !== undefined && publiees.has(m);
}

/** The drawable captures of a card: `lireCapturesDe` on the ids its blocks name. */
export function lireCaptures(
  noeuds: readonly Noeud[],
  publiees: Publication,
): Promise<CapturesServies> {
  return lireCapturesDe(
    noeuds.flatMap((n) =>
      n.nature === 'bloc' && n.bloc.type === 'capture' ? [n.bloc.attributs['id'] ?? ''] : [],
    ),
    publiees,
  );
}

/**
 * The drawable captures among these ids (a card's, or those the questions of a bank name). Never throws: what cannot be
 * drawn is left out, and each kind of fault is reported once per read. Without an id, nothing is read.
 */
export async function lireCapturesDe(
  noms: Iterable<string>,
  publiees: Publication,
): Promise<CapturesServies> {
  const ids = new Set(noms);
  if (ids.size === 0) return {};
  const racine = process.env.PEDAGOGIE_MEDIA_RACINE;
  const racineReelle = racine ? await realpath(racine).catch(() => null) : null;
  const servies: Record<string, CaptureServie> = {};
  const defauts = new Set<DefautCapture>();
  await Promise.all(
    [...ids].map(async (id) => {
      const cle = cleDeCapture(id);
      const lue =
        cle === null
          ? 'CaptureMalFormeeError'
          : !videoPubliee(id.slice(0, id.indexOf('_')), publiees)
            ? 'CaptureNonPublieeError'
            : racineReelle === null
              ? 'CaptureRacineError'
              : await captureSous(racineReelle, cle);
      if (typeof lue === 'string') defauts.add(lue);
      else servies[id] = lue;
    }),
  );
  for (const nom of defauts) {
    const e = new Error(nom);
    e.name = nom;
    rapporterErreur('formation.captures', e);
  }
  return servies;
}
