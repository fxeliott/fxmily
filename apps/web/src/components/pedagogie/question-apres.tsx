'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';

import { deposerQuestionLibreAction } from '@/app/(pedagogie)/formation/actions';
import {
  useEstPlein,
  usePleinAilleurs,
  useSignalerAttente,
} from '@/components/pedagogie/affiche-video';
import {
  BlocQuestionLibre,
  type EnvoyerReponse,
} from '@/components/pedagogie/carte/bloc-question-libre';
import { issueDeLEnvoi } from '@/components/pedagogie/carte/envoi';
import { ecrireRetenu, useRetenue } from '@/components/pedagogie/ecran-retenu';
import { useFiletDuContinuer } from '@/components/pedagogie/filet-ecran';
import { COPY } from '@/lib/pedagogie/copy';

/**
 * Step 4 of a module, the free question « après »: the block `apres` of the card that carries it, re-read by the
 * server exactly as the action re-reads it, in the field of the card screen (`BlocQuestionLibre`: the crisis help on
 * EVERY outcome, stored, refused or failed, the level coming from the server). `deposerQuestionLibreAction` stores the
 * answer and the step in one transaction. Stored, the screen stays where it is, the help with it when there is one,
 * until « Continuer »: the page the action revalidates no longer renders the done step, so `EcranRetenu` holds it.
 */
export function QuestionApres({
  questionKey,
  enonce,
  enonceVu,
  cleEtape,
  affichage,
}: {
  questionKey: string;
  enonce: string;
  enonceVu: string;
  /** `<module>.question-libre`, from the server. */
  cleEtape: string;
  /** The token the server signed when it served this question: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const router = useRouter();
  const titre = useId();
  const [rangee, setRangee] = useState(false);
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jeton] = useState(affichage);
  const retenue = useRetenue();
  const filet = useFiletDuContinuer();
  // Stored, its « Continuer » waits. Its field's button keeps its own class
  // (`BlocQuestionLibre` does not change): the sheet calms it while the one filled button is another.
  useSignalerAttente('question-libre', rangee);
  const continuerPlein = useEstPlein('continuer:question-libre', true);
  const pleinAilleurs = usePleinAilleurs('etape:question-libre', 'continuer:question-libre');
  const envoyer: EnvoyerReponse = async (texte, _lien, deroule) => {
    // Before the write: the page it revalidates no longer renders the step once done.
    return ecrireRetenu(retenue, async () =>
      issueDeLEnvoi(
        await deposerQuestionLibreAction({
          completion: {
            kind: 'unite_completee',
            eventKey: crypto.randomUUID(),
            occurredAt: new Date().toISOString(),
            unitKey: cleEtape,
            payload: {},
          },
          questionKey,
          moment: 'apres',
          enonceVu,
          reponse: texte,
          deroule,
          ...(jeton ? { affichage: jeton } : {}),
        }),
      ),
    );
  };
  return (
    <section
      id="etape-question-libre"
      className="fx-etape-ecran"
      data-plein-ailleurs={pleinAilleurs}
      aria-labelledby={titre}
    >
      <h2 id={titre} className="fx-h2">
        {COPY['etape.type.question-libre']}
      </h2>
      {/* Its draft never shares its key with the answer « avant » of the same question. */}
      <BlocQuestionLibre
        id={`${questionKey}:apres`}
        consigne={enonce}
        videoId={null}
        envoyer={envoyer}
        onFranchie={() => setRangee(true)}
      />
      {rangee ? (
        <button
          type="button"
          className={continuerPlein ? 'fx-btn' : 'fx-btn fx-btn-calme'}
          onClick={(e) => {
            retenue?.relacher();
            router.refresh();
            // Still offered after the wait: one reload ; never over the crisis help (filet-ecran.ts).
            filet(e.currentTarget);
          }}
        >
          {COPY['etape.continuer']}
        </button>
      ) : null}
    </section>
  );
}
