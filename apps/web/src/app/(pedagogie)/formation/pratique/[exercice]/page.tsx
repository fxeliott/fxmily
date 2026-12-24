import { notFound, redirect } from 'next/navigation';

import { PratiqueJeu } from '@/components/pedagogie/pratique/pratique-jeu';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { faitsDuMembre } from '@/lib/pedagogie/faits';
import { COPY_PRATIQUE as P, remplir } from '@/lib/pedagogie/pratique/copy-pratique';
import { lireExercices } from '@/lib/pedagogie/pratique/lecture';
import { pratiqueOuverte, suivantDe, type ExerciceServi } from '@/lib/pedagogie/pratique/pratique';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * One exercise of the practice. Gate first, like every page of the formation ; the practice still closed sends him to
 * its list, which says when it opens ; an exercise unknown or retired does not exist (`notFound()`). The page hands
 * the exercise and its candles to the component, and the next exercise of the list for the way out.
 */
export default async function PageExercicePratique({
  params,
}: {
  params: Promise<{ exercice: string }>;
}) {
  const { userId } = await accesFormation();
  const { exercice: id } = await params;
  let ouverte: boolean;
  let liste: readonly ExerciceServi[];
  try {
    ouverte = pratiqueOuverte((await faitsDuMembre(userId)).actes);
    liste = ouverte ? await lireExercices() : [];
  } catch (err) {
    rapporterErreur('formation.pratique', err);
    throw new Error('formation.pratique');
  }
  if (!ouverte) redirect('/formation/pratique');
  const servi = liste.find((x) => x.id === id);
  if (!servi) notFound();
  return (
    <main className="fx-page">
      <h1 className="fx-h2">
        {remplir(P['pratique.surtitre'], { instrument: servi.exercice.marche.instrument })}
      </h1>
      <PratiqueJeu
        exercice={servi.exercice}
        bougies={servi.bougies}
        suivant={suivantDe(liste, id)?.id ?? null}
      />
    </main>
  );
}
