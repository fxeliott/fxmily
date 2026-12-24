import 'server-only';

import { lireReserve, type ItemCas } from '../banques';
import type { ModuleId } from '../parcours';
import { lireEpreuve } from './suivi';

/**
 * The cases a later passage of the exam draws from: the reserve of the reviews, already read twice and measured. Three callers,
 * named by a test (banques.test.ts): the draw (`questionsDuPassage`, never a first passage), the check that judges the series
 * drawn, the corrections that show it. None for a module without an exam: its check and its end know no case.
 */
export async function casDeLEpreuve(module: ModuleId): Promise<readonly ItemCas[]> {
  return (await lireEpreuve(module)) ? lireReserve(module) : [];
}
