'use client';

import { ArrowRight } from 'lucide-react';

import { COPY, typographier } from '@/lib/pedagogie/copy';

import { usePhraseEnAttente } from './brouillon-onglet';

/**
 * On the home: the sentence he added to a card did not leave this tab, one line leads back to it. It stands where the owner's
 * answers do and like them (formation-reponse-eliott.css): its room is taken from the image, never from his gesture. A whole
 * load, like every way to a card (vue-parcours.ts).
 */
export function PhraseEnAttente() {
  const attente = usePhraseEnAttente();
  if (!attente) return null;
  return (
    <section className="fx-eliott fx-eliott-accueil">
      <a className="fx-eliott-ligne" href={attente.adresse}>
        <span>
          <strong>{typographier(COPY['scene.phrase.attente'])}</strong>
          <span className="fx-eliott-ou">{COPY['scene.phrase.depuis']}</span>
        </span>
        <ArrowRight aria-hidden="true" size={20} />
      </a>
    </section>
  );
}
