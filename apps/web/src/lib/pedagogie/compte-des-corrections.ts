import { COPY } from './copy';

/**
 * « 5 à revoir, 7 justes » ; nothing to see again: a sentence that says so, plainly. No right one: « 12 à revoir » alone
 * (a mistake is information, not a fault to underline).
 */
export function compteDesCorrections(aRevoir: number, justes: number): string {
  if (aRevoir === 0) return COPY['test.compte.rien'];
  if (justes === 0) return COPY['test.compte.a-revoir'].replace('{n}', () => String(aRevoir));
  const j =
    justes === 1
      ? COPY['test.compte.une-juste']
      : COPY['test.compte.justes'].replace('{n}', () => String(justes));
  return COPY['test.compte']
    .replace('{aRevoir}', () => String(aRevoir))
    .replace('{justes}', () => j);
}
