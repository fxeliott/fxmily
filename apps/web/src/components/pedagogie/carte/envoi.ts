import type { ResultatFormation } from '@/app/(pedagogie)/formation/actions';
import type { CrisisLevel } from '@/lib/safety/crisis-detection';

/**
 * The answer of a card was not stored. The refusal still carries the crisis level
 * the server measured (a crisis level travels whatever became of the write), so the screen shows the help next to
 * the error, keeps the text and lets the member send again ; the card is not crossed.
 */
export class ReponseNonEnregistree extends Error {
  readonly niveau: CrisisLevel;
  readonly raison: string;
  constructor(niveau: CrisisLevel, raison: string) {
    super(`reponse-non-enregistree:${raison}`);
    this.name = 'ReponseNonEnregistree';
    this.niveau = niveau;
    this.raison = raison;
  }
}

/**
 * What a send became. `deja`: an answer was stored before this one (another tab, an earlier send), so what was just
 * written was not added ; the card is crossed all the same.
 */
export type IssueEnvoi = { readonly niveau: CrisisLevel; readonly deja?: true };

/**
 * What the screen of a card does with the result of `deposerProductionAction`. Stored, or stored by an earlier send
 * (`already_answered`: the answer exists, the card is crossed): resolves with the crisis level, `none` when the server
 * sent none. Any other refusal rejects with that level: the help never depends on the fate of the write.
 */
export function issueDeLEnvoi(r: ResultatFormation): IssueEnvoi {
  const niveau: CrisisLevel = r.crisisLevel ?? 'none';
  if (r.ok) return { niveau };
  // Never « C'est noté » for a text the server did not keep ; the screen says it was already stored.
  if (r.error === 'already_answered') return { niveau, deja: true };
  throw new ReponseNonEnregistree(niveau, r.error);
}
