'use client';

import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import {
  demanderAEliottAction,
  marquerLueAction,
} from '@/app/(pedagogie)/formation/reponse-eliott-actions';
import { useAfterHydration } from '@/lib/hooks';
import { COPY } from '@/lib/pedagogie/copy';
import { A_APPROUVER as MOTS } from '@/lib/pedagogie/reponse-eliott-mots';

import { pagePerimee, RechargerLaPage } from './page-perimee';
import { focusPerdu } from './titre-qui-prend-le-focus';

/**
 * « Demander à Eliott », under his stored answer: one quiet gesture, then « Envoyé à Eliott. », with no promise of a
 * delay. One request per answer (the base holds it), so the button leaves once it is sent.
 */
export function DemanderAEliott({
  questionKey,
  demandee,
}: {
  questionKey: string;
  demandee: boolean;
}) {
  const pret = useAfterHydration();
  const [etat, setEtat] = useState<'pret' | 'envoi' | 'envoyee' | 'erreur' | 'perimee'>('pret');
  const dit = useRef<HTMLParagraphElement>(null);
  const envoyee = demandee || etat === 'envoyee';
  // The button that held the focus has left: the focus goes to what replaces it, only when he sent it on this page.
  useEffect(() => {
    if (etat === 'envoyee' && focusPerdu()) dit.current?.focus();
  }, [etat]);
  const demander = async () => {
    if (etat === 'envoi') return;
    setEtat('envoi');
    try {
      setEtat((await demanderAEliottAction({ questionKey })).ok ? 'envoyee' : 'erreur');
    } catch (err) {
      setEtat(pagePerimee(err) ? 'perimee' : 'erreur');
    }
  };
  return (
    <div className="fx-eliott-demande">
      <p ref={dit} tabIndex={-1} className="fx-eliott-etat" role="status">
        {envoyee ? (
          <>
            <Check aria-hidden="true" strokeWidth={2} />
            {MOTS['demander.envoye']}
          </>
        ) : etat === 'erreur' ? (
          COPY['seance.erreur']
        ) : etat === 'perimee' ? (
          COPY['carte.erreur.invalide']
        ) : (
          MOTS['demander.aide']
        )}
      </p>
      {envoyee ? null : etat === 'perimee' ? (
        <RechargerLaPage calme />
      ) : (
        <button
          type="button"
          className="fx-carte-bouton"
          disabled={!pret}
          aria-disabled={etat === 'envoi' ? 'true' : undefined}
          onClick={() => void demander()}
        >
          {MOTS['demander.bouton']}
        </button>
      )}
    </div>
  );
}

/**
 * Says once that this answer was shown to him: when it enters his screen (folded, it has not), never at the render of
 * the page. `rafraichir`: the pages are read again, so the line of the home is gone when he comes back to it.
 */
export function MarquerLue({ reponseId, rafraichir }: { reponseId: string; rafraichir: boolean }) {
  const repere = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = repere.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const vue = new IntersectionObserver((entrees) => {
      if (!entrees.some((e) => e.isIntersecting)) return;
      vue.disconnect();
      // A send that fails changes nothing on the screen: the answer shows as new on his next visit.
      marquerLueAction({ reponseId, rafraichir }).catch(() => undefined);
    });
    vue.observe(el);
    return () => vue.disconnect();
  }, [reponseId, rafraichir]);
  return <span ref={repere} className="fx-eliott-repere" aria-hidden="true" />;
}
