import 'server-only';

import type { ItemBanque } from './banques';
import { lireCapturesDe, type CaptureServie } from './captures';
import { cartesServies } from './lecons';
import { PUBLICATION, type ModuleId } from './parcours';
import { rapporterErreur } from './rapport-erreur';
import { tientSansImage } from './tient-sans-image';

/**
 * The image of a question: a bank item may name a capture of a card of its own module (`image`, the id of its
 * block `::: capture`). The image is the card's own: the same private route and the same rights (`lireCapturesDe`: never
 * a public address, never a module that is not published), the legend the card writes, without its minutes (the minute
 * to watch again comes after the attempt). Four fields go to the browser, named one by one: nothing of the answer.
 *
 * An image that cannot be drawn is always reported. Its question is then withheld (`posable`): asked blind, a question
 * read on a chart would write a wrong answer he does not deserve, and that answer would steer his reviews. Only its
 * author can say that a statement stands alone (`imageFacultative`): it is then asked without its image. Never guessed
 * from its words. The loader keeps each step closable without any image (`video-sans-question`, `test-tout-en-images`).
 */
export type ImageServie = CaptureServie & {
  /** The legend of the capture in its card: shown under it, and its text for a screen reader. */
  readonly legende: string;
};

/** The drawable images, by the id of their capture. */
export type ImagesServies = ReadonlyMap<string, ImageServie>;

type AvecImage = Pick<ItemBanque, 'image' | 'imageFacultative'>;

/** The time markers of a legend, as the cards write them. */
const MINUTES = /\s*\[\d{6,12} (?:\d{1,2}:)?\d{1,2}:\d{2}\]/gu;

/** Whether this question may be asked now: no image, its image drawable, or a statement that stands without it. */
export function posable(item: AvecImage, images: ImagesServies): boolean {
  return tientSansImage(item) || (item.image !== undefined && images.has(item.image));
}

/**
 * The drawable images these questions of one module name. Never throws, and reads nothing when no question names one.
 * A capture no served card of this module carries (with its legend) is left out and reported, as a file that is missing.
 */
export async function imagesDesQuestions(
  module: ModuleId,
  items: readonly AvecImage[],
): Promise<ImagesServies> {
  const ids = new Set(items.flatMap((i) => (i.image === undefined ? [] : [i.image])));
  const images = new Map<string, ImageServie>();
  if (ids.size === 0) return images;
  try {
    const legendes = new Map<string, string>();
    for (const { lecon } of await cartesServies(module))
      for (const n of lecon.noeuds) {
        if (n.nature !== 'bloc' || n.bloc.type !== 'capture') continue;
        const id = n.bloc.attributs['id'] ?? '';
        const legende = n.bloc.texte.replace(MINUTES, '').trim();
        if (ids.has(id) && legende && !legendes.has(id)) legendes.set(id, legende);
      }
    if (legendes.size < ids.size) {
      const e = new Error('ImageHorsModuleError');
      e.name = 'ImageHorsModuleError';
      rapporterErreur('formation.images', e);
    }
    const captures = await lireCapturesDe(legendes.keys(), PUBLICATION);
    for (const [id, legende] of legendes) {
      const c = Object.hasOwn(captures, id) ? captures[id] : undefined;
      if (c) images.set(id, { src: c.src, largeur: c.largeur, hauteur: c.hauteur, legende });
    }
  } catch (err) {
    rapporterErreur('formation.images', err);
  }
  return images;
}
