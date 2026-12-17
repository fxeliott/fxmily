'use server';

import { redirect } from 'next/navigation';

import { db } from '@/lib/db';
import { accesAccord } from '@/lib/pedagogie/acces-formation';
import { CLE_ACCORD } from '@/lib/pedagogie/evenements';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * « D'accord, j'entre » (P6 c, B3): the consent of a test account, dated by the server, written ONCE: every consent goes
 * under the one key `CLE_ACCORD`, so the base's unique (member, key) keeps the first row whatever the clicks. The
 * journal is append-only, exported with the account and erased with it (cascade). Behind `accesAccord()` only ; a send that
 * finds him already permitted (a click after the first one wrote) goes to the formation, never a 404 (T10). A failed
 * write is reported by its name and code, never its message (the data of the call), and he does not enter.
 */
export async function donnerAccord(): Promise<void> {
  const { userId } = await accesAccord(() => redirect('/formation'));
  try {
    await db.learningEvent.createMany({
      data: [
        {
          userId,
          kind: 'accord_testeur',
          eventKey: CLE_ACCORD,
          payload: { version: 1 },
          occurredAt: new Date(),
        },
      ],
      skipDuplicates: true,
    });
  } catch (err) {
    rapporterErreur('formation.accord', err);
    throw new Error('formation.accord');
  }
  redirect('/formation');
}
