'use server';

import { z } from 'zod';

import { accesFormation } from '@/lib/pedagogie/acces-formation';
import {
  avenirMontre,
  passe,
  PLAN,
  vingtAvenirs,
  type Avenir,
  type Bougie,
} from '@/lib/pedagogie/vingt-avenirs';

/**
 * The three reads of « Un passé, vingt avenirs ». The future of the chart stays on the server until the member's
 * gesture (R6 idea 2): the page first receives the past and the plan only ; each « Bougie suivante » asks for one candle of the
 * shown future ; « Voir vingt avenirs » asks for the twenty. Each read starts with `accesFormation()` like every action of the
 * formation (E10). Nothing is written: the chart is the same for every member and nothing of his is kept (module 1: he draws
 * nothing, answers nothing free here). A member who calls the last read early only sees, early, what every member sees.
 */
export async function passeAction(): Promise<{
  readonly passe: Bougie[];
  readonly plan: typeof PLAN;
}> {
  await accesFormation();
  return { passe: passe(), plan: PLAN };
}

const Rang = z.number().int().min(0).max(1000);

/** The candle of rank `rang` (from 0) of the shown future, and whether it is the last one ; null off the future. */
export async function bougieSuivanteAction(
  rang: unknown,
): Promise<{ readonly bougie: Bougie; readonly derniere: boolean } | null> {
  await accesFormation();
  const r = Rang.safeParse(rang);
  if (!r.success) return null;
  const futur = avenirMontre();
  const bougie = futur[r.data];
  return bougie ? { bougie, derniere: r.data === futur.length - 1 } : null;
}

/** The twenty futures of the same past, each to its first level. */
export async function vingtAvenirsAction(): Promise<Avenir[]> {
  await accesFormation();
  return vingtAvenirs();
}
