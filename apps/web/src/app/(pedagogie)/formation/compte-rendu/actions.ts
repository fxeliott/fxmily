'use server';

import { accesFormation } from '@/lib/pedagogie/acces-formation';
import {
  deposerApres,
  deposerAvant,
  type ResultatCompteRendu,
} from '@/lib/pedagogie/compte-rendu-serveur';

/**
 * The two sends of the replay report. Each starts with `accesFormation()` (E10), like every action of the
 * formation, then hands the member of the session to the server of the report: a member id is never read from the form.
 * They take the form's own data, so the same action serves a form posted without JavaScript and a send made by the screen.
 */
export async function deposerAvantCompteRenduAction(fd: FormData): Promise<ResultatCompteRendu> {
  const { userId } = await accesFormation();
  return deposerAvant(userId, fd);
}

export async function deposerApresCompteRenduAction(fd: FormData): Promise<ResultatCompteRendu> {
  const { userId } = await accesFormation();
  return deposerApres(userId, fd);
}
