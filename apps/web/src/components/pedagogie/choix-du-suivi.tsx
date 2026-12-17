import { randomUUID } from 'node:crypto';

import { choisirSuiviAction } from '@/app/(pedagogie)/formation/avant-de-commencer/actions';
import { COPY } from '@/lib/pedagogie/copy';

/**
 * One of the two buttons of « Avant de commencer »: a form of the server, which works before
 * any script (no field of ours, one active button, never a GET), its choice and its two keys minted here at render and
 * bound to the action. Both buttons are this one component: the same filled class, the same size, the same colour, so
 * refusing is never less visible than accepting.
 */
export function ChoixDuSuivi({ choix }: { choix: 'accepter' | 'refuser' }) {
  const action = choisirSuiviAction.bind(null, {
    choix,
    cleChoix: randomUUID(),
    cleEntree: randomUUID(),
  });
  return (
    <form action={action} className="fx-choix-envoi">
      <button type="submit" className="fx-btn" data-choix-suivi={choix}>
        {COPY[choix === 'accepter' ? 'avant-de-commencer.accepter' : 'avant-de-commencer.refuser']}
      </button>
    </form>
  );
}
