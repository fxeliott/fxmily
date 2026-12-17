import { randomUUID } from 'node:crypto';
import type { ReactNode } from 'react';

import { refuserAdaptationAction } from '@/app/(pedagogie)/formation/actions';
import type { Choix } from '@/lib/pedagogie/changer-preference';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';

/** A line of « Tes choix »: the field of its event (the closed list the action reads) and its words, a key each. */
type Ligne = {
  readonly champ: 'refusAdaptation' | 'refusSuivi';
  readonly actif: CleCopy;
  readonly arreter: CleCopy;
  readonly confirmer: CleCopy;
  readonly oui: CleCopy;
  readonly non: CleCopy;
  readonly arrete: CleCopy;
  readonly reprendre: CleCopy;
};

const LIGNES: Readonly<Record<'revisions' | 'suivi', Ligne>> = {
  revisions: {
    champ: 'refusAdaptation',
    actif: 'choix.revisions.actives',
    arreter: 'choix.revisions.arreter',
    confirmer: 'choix.revisions.confirmer',
    oui: 'choix.revisions.oui',
    non: 'choix.revisions.non',
    arrete: 'choix.revisions.arretees',
    reprendre: 'choix.revisions.reprendre',
  },
  suivi: {
    champ: 'refusSuivi',
    actif: 'choix.suivi.actif',
    arreter: 'choix.suivi.refuser',
    confirmer: 'choix.suivi.confirmer',
    oui: 'choix.suivi.oui',
    non: 'choix.suivi.non',
    arrete: 'choix.suivi.refuse',
    reprendre: 'choix.suivi.accepter',
  },
};

/**
 * « Tes choix »: his two refusals, his reviews and the tracking of his reading, one component for every place
 * of the Formation page. Once per screen, so its ids are unique. Neither a count nor a reminder: a state, and the one
 * gesture that changes it. `suiviJamaisChoisi`: he has never accepted nor refused the tracking, which stays off until
 * he accepts it ; required, so no screen forgets to say which.
 */
export function TesChoix({
  choix,
  suiviJamaisChoisi,
}: {
  choix: Choix;
  suiviJamaisChoisi: boolean;
}) {
  return (
    <section className="fx-choix" aria-labelledby="choix-titre">
      <h2 id="choix-titre" className="fx-h2">
        {COPY['choix.titre']}
      </h2>
      <ul className="fx-choix-lignes">
        <LigneDeChoix champ="revisions" arrete={choix.revisionsArretees} />
        <LigneDeChoix champ="suivi" arrete={choix.suiviRefuse} jamaisChoisi={suiviJamaisChoisi} />
      </ul>
    </section>
  );
}

/**
 * One choice. Stopping or refusing asks a confirmation with two buttons, which opens and closes with no script (a
 * popover: the browser alone shows it and hides it) ; taking back or accepting is one touch. Every button is calm: the
 * one filled button of the screen stays the step's. The line of the tracking carries its state (`data-etat-suivi`),
 * which the test of the real browser reads.
 */
export function LigneDeChoix({
  champ,
  arrete,
  jamaisChoisi = false,
}: {
  champ: 'revisions' | 'suivi';
  arrete: boolean;
  jamaisChoisi?: boolean;
}) {
  const l = LIGNES[champ];
  const etat = champ === 'suivi' ? etatDuSuivi(arrete, jamaisChoisi) : undefined;
  if (arrete)
    return (
      <li className="fx-choix-ligne" data-etat-suivi={etat}>
        <p>{COPY[etat === 'jamais-accepte' ? 'choix.suivi.jamais' : l.arrete]}</p>
        <Envoi champ={l.champ} valeur={false}>
          {COPY[l.reprendre]}
        </Envoi>
      </li>
    );
  const id = `choix-${champ}-confirmation`;
  return (
    <li className="fx-choix-ligne" data-etat-suivi={etat}>
      <p>{COPY[l.actif]}</p>
      <button type="button" className="fx-btn fx-btn-calme" popoverTarget={id}>
        {COPY[l.arreter]}
      </button>
      <div id={id} popover="auto" className="fx-choix-confirmation">
        <p>{COPY[l.confirmer]}</p>
        <div className="fx-choix-boutons">
          <Envoi champ={l.champ} valeur>
            {COPY[l.oui]}
          </Envoi>
          <button
            type="button"
            className="fx-btn fx-btn-calme"
            popoverTarget={id}
            popoverTargetAction="hide"
          >
            {COPY[l.non]}
          </button>
        </div>
      </div>
    </li>
  );
}

type EtatDuSuivi = 'accepte' | 'refuse' | 'jamais-accepte';

/**
 * The state of the tracking, off until he accepts it: off with no choice of his yet is « never
 * accepted », off after his refusal is « refused ». On with no choice of his (a default that tracks) says accepted.
 */
function etatDuSuivi(refuse: boolean, jamaisChoisi: boolean): EtatDuSuivi {
  if (!refuse) return 'accepte';
  return jamaisChoisi ? 'jamais-accepte' : 'refuse';
}

/**
 * One touch that changes one choice: a form of the server, which works before any script like the consent screen (no
 * field of ours, one active button, never a GET). Its event is minted here, on the server, at render, and bound to the
 * action: the touch sends it as it is, and a second touch of the same form writes nothing more: its key is written, so
 * no second row, no state, no erasure (`changerPreference`).
 */
function Envoi({
  champ,
  valeur,
  children,
}: {
  champ: Ligne['champ'];
  valeur: boolean;
  children: ReactNode;
}) {
  const entree = {
    evenement: {
      kind: 'preference_modifiee',
      eventKey: randomUUID(),
      occurredAt: new Date().toISOString(),
      payload: { champ, valeur },
    },
  };
  // React reads nothing of what the action of a form returns ; its result type serves its callers in code.
  const action = refuserAdaptationAction.bind(null, entree) as unknown as (
    donnees: FormData,
  ) => Promise<void>;
  return (
    <form action={action} className="fx-choix-envoi">
      <button type="submit" className="fx-btn fx-btn-calme">
        {children}
      </button>
    </form>
  );
}
