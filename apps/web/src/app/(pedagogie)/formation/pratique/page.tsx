import Link from 'next/link';

import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { faitsDuMembre } from '@/lib/pedagogie/faits';
import { numeroAffiche } from '@/lib/pedagogie/parcours';
import { COPY_PRATIQUE as P, remplir } from '@/lib/pedagogie/pratique/copy-pratique';
import { dateDuMoment } from '@/lib/pedagogie/pratique/exercice';
import { idsJoues, lireExercices } from '@/lib/pedagogie/pratique/lecture';
import {
  dansLOrdre,
  MODULE_PRATIQUE,
  pratiqueOuverte,
  type ExerciceServi,
} from '@/lib/pedagogie/pratique/pratique';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

type Vue =
  | { readonly ouverte: false }
  | {
      readonly ouverte: true;
      readonly exercices: readonly ExerciceServi[];
      readonly joues: ReadonlySet<string>;
    };

/**
 * « La pratique »: the exercises on a real market, the easiest first, each with its pair, its moment, its notions and
 * whether he played it ; never a note, never a ranking. Gate first, like every page of the formation. Closed until
 * module 5 is done: one sentence says when it opens, and no link leads to a page he could not use. A failed read fails
 * the page by its barrier, reported by its name.
 */
export default async function PagePratique() {
  const { userId } = await accesFormation();
  let vue: Vue;
  try {
    const faits = await faitsDuMembre(userId);
    if (!pratiqueOuverte(faits.actes)) vue = { ouverte: false };
    else {
      const [exercices, joues] = await Promise.all([lireExercices(), idsJoues(userId)]);
      vue = { ouverte: true, exercices: dansLOrdre(exercices), joues };
    }
  } catch (err) {
    rapporterErreur('formation.pratique', err);
    throw new Error('formation.pratique');
  }
  const premier = vue.ouverte ? vue.exercices.find((x) => !vue.joues.has(x.id)) : undefined;
  return (
    <main className="fx-page">
      <section className="fx-etape-ecran" aria-labelledby="fx-pratique-liste">
        <h1 id="fx-pratique-liste" className="fx-h2">
          {P['pratique.liste.titre']}
        </h1>
        {!vue.ouverte ? (
          <p className="fx-pratique-discret">
            {remplir(P['pratique.liste.fermee'], { n: numeroAffiche(MODULE_PRATIQUE) })}
          </p>
        ) : vue.exercices.length === 0 ? (
          <p className="fx-pratique-discret">{P['pratique.liste.vide']}</p>
        ) : (
          <>
            <p className="fx-pratique-discret">{P['pratique.liste.intro']}</p>
            {premier ? (
              <Link className="fx-btn" href={`/formation/pratique/${premier.id}`}>
                {P[vue.joues.size === 0 ? 'pratique.liste.commencer' : 'pratique.fin.suivant']}
              </Link>
            ) : null}
            <ol>
              {vue.exercices.map(({ id, exercice }) => (
                <li key={id} className="fx-pratique-carte">
                  <Link href={`/formation/pratique/${id}`}>
                    <span className="fx-pratique-paire">{exercice.marche.instrument}</span>{' '}
                    {remplir(P['pratique.moment'], {
                      date: dateDuMoment(exercice.marche.film.depuis),
                    })}
                  </Link>
                  {exercice.notions.length > 0 ? (
                    <p className="fx-pratique-discret">
                      {remplir(P['pratique.liste.notions'], {
                        notions: exercice.notions.join(', '),
                      })}
                    </p>
                  ) : null}
                  <p className="fx-pratique-etiquette">
                    {P[vue.joues.has(id) ? 'pratique.liste.fait' : 'pratique.liste.a-faire']}
                  </p>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
    </main>
  );
}
