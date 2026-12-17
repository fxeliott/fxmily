import { redirect } from 'next/navigation';

import { Revision } from '@/components/pedagogie/revision';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { COPY } from '@/lib/pedagogie/copy';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import { numeroAffiche } from '@/lib/pedagogie/parcours';
import { pourquoiRevient } from '@/lib/pedagogie/pourquoi-revient';
import { lireRevisionsDues } from '@/lib/pedagogie/revisions-lecture';

/** The date of his line in words, « 12 novembre », on the formation's clock (Paris), never a gap from today. */
const JOUR = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'long',
  timeZone: 'Europe/Paris',
});

/**
 * « À revoir »: the first question due, one at a time, with why it comes back. Gate first, like every page of
 * the formation (`accesFormation`). Nothing due (all answered, or he refused the reviews): back to the formation, no
 * empty screen. The page hands the question and the order of its options, never its answer nor its explanation.
 */
export default async function PageRevoir() {
  const { userId } = await accesFormation();
  const [due] = await lireRevisionsDues(userId, new Date());
  if (!due) redirect('/formation');
  // His line, or, for a point he read and was never asked, the day of its card.
  const le = due.motif?.le ?? due.lueLe;
  const pourquoi = pourquoiRevient({
    genre: due.genre,
    lieu: due.lieu,
    date: le ? JOUR.format(le) : '',
    numeroModule: numeroAffiche(due.module),
    choix: due.motif?.choix ?? null,
    question: due.motifEnonce,
    ...(due.motif ? { reussie: due.motif.reussie } : {}),
    certitude: due.motif?.certitude ?? null,
    memeQuestion: due.memeQuestion,
  });
  return (
    <section className="fx-etape-ecran" aria-labelledby="fx-revoir-titre">
      <h1 id="fx-revoir-titre" className="fx-h2">
        {COPY['revoir.titre']}
      </h1>
      <Revision
        key={due.itemId}
        question={{
          id: due.item.id,
          enonce: due.item.enonce,
          options: due.item.options,
          melange: due.melange,
          image: due.image,
          imageFacultative: due.item.imageFacultative,
          affichage: jetonOuRien(userId, CIBLES.revision(due.item.id)),
        }}
        pourquoi={pourquoi}
      />
    </section>
  );
}
