import { redirect } from 'next/navigation';

import { Revision } from '@/components/pedagogie/revision';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { ecranSuivi } from '@/lib/pedagogie/changer-preference';
import { COPY } from '@/lib/pedagogie/copy';
import { cleRevision } from '@/lib/pedagogie/evenements';
import { revisionServie } from '@/lib/pedagogie/revision-servie';
import { lireRevisionsDues } from '@/lib/pedagogie/revisions-lecture';

/**
 * « À revoir »: the first question due, one at a time, with why it comes back. Gate first, like every page of
 * the formation (`accesFormation`). Nothing due (all answered, or he refused the reviews): back to the formation, no
 * empty screen. The page hands the question and the order of its options, never its answer nor its explanation.
 */
export default async function PageRevoir() {
  const { userId } = await accesFormation();
  const [due] = await lireRevisionsDues(userId, new Date());
  if (!due) redirect('/formation');
  return (
    <section className="fx-etape-ecran" aria-labelledby="fx-revoir-titre">
      <h1 id="fx-revoir-titre" className="fx-h2">
        {COPY['revoir.titre']}
      </h1>
      <Revision
        key={due.itemId}
        {...revisionServie(due)}
        suivi={(await ecranSuivi(userId)) ? cleRevision(due.module) : undefined}
      />
    </section>
  );
}
