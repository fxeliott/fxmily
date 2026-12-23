import 'server-only';

import type { QuestionDeLaPorte } from '@/components/pedagogie/porte-video';

import { numeroAffiche } from './parcours';
import { pourquoiRevient } from './pourquoi-revient';
import type { RevisionLue } from './revisions-lecture';

/** The date of his line in words, « 12 novembre », on the formation's clock (Paris), never a gap from today. */
const JOUR = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Paris',
});

/**
 * What a screen hands of a question due: why it comes back, the question and the order of its options, never its answer
 * nor its explanation. Its display is never signed with the page: it waits behind a touch on both screens that ask it, and its
 * hour is asked then (`jetonDeRevisionAction`), or the time he spent on the page would be the time he answered in.
 */
export function revisionServie(due: RevisionLue): {
  readonly question: QuestionDeLaPorte;
  readonly pourquoi: string;
} {
  // His line, or, for a point he read and was never asked, the day of its card.
  const le = due.motif?.le ?? due.lueLe;
  return {
    question: {
      id: due.item.id,
      enonce: due.item.enonce,
      options: due.item.options,
      melange: due.melange,
      image: due.image,
      imageFacultative: due.item.imageFacultative,
      graphique: due.item.graphique ?? undefined,
    },
    pourquoi: pourquoiRevient({
      genre: due.genre,
      lieu: due.lieu,
      date: le ? JOUR.format(le) : '',
      numeroModule: numeroAffiche(due.module),
      choix: due.motif?.choix ?? null,
      question: due.motifEnonce,
      ...(due.motif ? { reussie: due.motif.reussie } : {}),
      certitude: due.motif?.certitude ?? null,
      memeQuestion: due.memeQuestion,
    }),
  };
}
