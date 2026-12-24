'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { jouerPratiqueAction } from '@/app/(pedagogie)/formation/actions';
import { erreurDe, pagePerimee, RechargerLaPage } from '@/components/pedagogie/page-perimee';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { COPY_PRATIQUE as P } from '@/lib/pedagogie/pratique/copy-pratique';
import type { BougiesExercice, Exercice } from '@/lib/pedagogie/pratique/exercice';
import { CLE_PRATIQUE } from '@/lib/pedagogie/pratique/pratique';

import { ExercicePratique, type Reponse } from './exercice-pratique';

/**
 * One exercise of the practice as a page: the component plays it, this sends what he decided once the last decision
 * locks (his choices by rank and their certitude, never a verdict: the server judges them again), and gives the way
 * out at the end, the next exercise or the list. The event key is drawn once per play: a send replayed is kept once.
 * A send that kept nothing says so under the exercise, with « Réessayer » when the same play may go again: the list used
 * to say « À faire » for an exercise he had finished, without a word.
 */
export function PratiqueJeu({
  exercice,
  bougies,
  suivant,
}: {
  exercice: Exercice;
  bougies: BougiesExercice;
  suivant: string | null;
}) {
  // The end of this play, built once when its last decision locks: the event a new try sends again as it was.
  const jouee = useRef<unknown>(null);
  // What a send that kept nothing says ; null while all is well.
  const [echec, setEchec] = useState<{ cle: CleCopy; renvoyer: boolean } | null>(null);
  const occupe = useRef(false);
  const envoyer = async () => {
    if (occupe.current) return;
    occupe.current = true;
    let perte: unknown;
    const r = await jouerPratiqueAction({ evenement: jouee.current }).catch((err: unknown) => {
      perte = err;
      return null;
    });
    occupe.current = false;
    // Lost on its way, the same play goes again under the same key ; refused, or the page out of date, it never would.
    setEchec(
      r?.ok
        ? null
        : {
            cle: erreurDe(r, perte),
            renvoyer: r === null ? !pagePerimee(perte) : r.error === 'unknown',
          },
    );
  };
  const finir = (decisions: readonly Reponse[]) => {
    jouee.current ??= {
      kind: 'exercice_joue',
      eventKey: crypto.randomUUID(),
      occurredAt: new Date().toISOString(),
      unitKey: CLE_PRATIQUE,
      payload: {
        exercice: 'pratique',
        id: exercice.id,
        choix: decisions.map((d) => d.choix),
        certitudes: decisions.map((d) => d.certitude),
        version: 1,
      },
    };
    void envoyer();
  };
  const fin = (
    <>
      {suivant ? (
        <Link className="fx-btn" href={`/formation/pratique/${suivant}`}>
          {P['pratique.fin.suivant']}
        </Link>
      ) : null}
      <Link className={suivant ? 'fx-btn fx-btn-calme' : 'fx-btn'} href="/formation/pratique">
        {P['pratique.fin.liste']}
      </Link>
    </>
  );
  return (
    <>
      <ExercicePratique exercice={exercice} bougies={bougies} onDecisions={finir} fin={fin} />
      {/* Always there, empty: a screen reader hears the line when it comes. */}
      <div className="fx-question-pied">
        <p className="fx-question-etat" role="status">
          {echec ? COPY[echec.cle] : ''}
        </p>
        {echec?.renvoyer ? (
          <button type="button" className="fx-btn fx-btn-calme" onClick={() => void envoyer()}>
            {COPY['carte.question.reessayer']}
          </button>
        ) : echec ? (
          <RechargerLaPage calme />
        ) : null}
      </div>
    </>
  );
}
