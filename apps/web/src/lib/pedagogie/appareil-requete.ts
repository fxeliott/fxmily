import 'server-only';

import { headers } from 'next/headers';

import { classeAppareil } from '@/lib/pedagogie/erreurs-appareil';

/** A phone or a computer: what the privacy page says, and nothing more (never the make of the phone). */
export type Appareil = 'telephone' | 'ordinateur';

/**
 * The class of the device of THIS request (`telephone`, `ordinateur`), as the column `appareil` of a trace: a
 * pause, an erasure or a reading time does not mean the same on a phone and on a computer, and no one could tell them
 * apart afterwards. Read by the server in the header every browser sends, never received from the page, and nothing
 * else of it is kept. No header, or no request (a script, a test): no class, never an error, the trace is written.
 */
export async function appareilDeLaRequete(): Promise<{ appareil?: Appareil }> {
  try {
    const classe = classeAppareil((await headers()).get('user-agent'));
    if (classe) return { appareil: classe === 'ordinateur' ? 'ordinateur' : 'telephone' };
  } catch {
    // No request around this call: no class.
  }
  return {};
}
