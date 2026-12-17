import 'server-only';

import { reportError, reportWarning } from '@/lib/observability';

import { injectionDe } from './detection';

/**
 * The formation's one door to the error service and the journal: no other source
 * file of `app/(pedagogie)`, `components/pedagogie`, `lib/pedagogie` and `app/api/media-pedagogie`
 * reports an error, prints to the journal or imports the error service (rapport-erreur.test.ts reads
 * them on disk). A Prisma validation error's message recopies the call and its arguments, a member's
 * answer and id among them: shown by the witness of formation-actions.test.ts under
 * NODE_ENV=production and errorFormat 'minimal', and measured outside the repository.
 * Every report of the formation goes through `rapporterErreur`, under a name `formation.<place>`
 * (formation.write, formation.read, formation.access, formation.page, formation.deroule and the
 * others: their list is a search for `rapporterErreur('formation.` in these folders, never a list
 * kept here, which went stale at eight). Prisma's own journal is
 * kept by lib/db.ts, which takes the error as
 * an event and prints its target only. Sentry keeps a Prisma error's type and code whatever
 * path brought it (sentry.server.config.ts); the journal has no such filter, so this door
 * stays the formation's only one.
 */

/** An error's name: a capital first, Error or Exception last. */
const FORME_DE_NOM = /^(?=[A-Z]\w{0,63}$)\w*(?:Error|Exception)$/;

/**
 * The error's name and its code, never its message, its cause or its own fields. A name is
 * kept only in an error's form; a code only in Prisma's (P and four digits) or in an error's, the
 * form Auth.js gives its codes (JWTSessionError): a name or a code made of a member's id never
 * passes.
 */
function nomEtCode(err: unknown): Error {
  const nom = err instanceof Error && FORME_DE_NOM.test(err.name) ? err.name : 'Error';
  const code = (err as { code?: unknown } | null)?.code;
  const garde = typeof code === 'string' && (/^P\d{4}$/.test(code) || FORME_DE_NOM.test(code));
  const e = new Error(garde ? `${nom} ${code}` : nom);
  e.name = nom;
  return e;
}

/** Reports a failure of the formation under its scope, by the error's name and code alone. */
export function rapporterErreur(scope: `formation.${string}`, err: unknown): void {
  reportError(scope, nomEtCode(err));
}

/** Turns to true the day an AI reads the members' answers, with the notice that goes with it. */
export const UNE_IA_LIT_LES_TEXTES = false;

/**
 * The second filter's one passage: while no AI reads the members' answers, their texts are not read for an injection
 * and nothing goes to the error service (a processor in the United States) ; the day one does, an injection is reported
 * by its labels, never the member, and never blocks. The texts are kept whatever happens here. `uneIaLit` is for the
 * tests alone: the actions never pass it.
 */
export function signalerInjection(
  textes: readonly string[],
  uneIaLit: boolean = UNE_IA_LIT_LES_TEXTES,
): void {
  if (!uneIaLit) return;
  const injection = injectionDe(...textes);
  if (injection.suspected)
    reportWarning('formation.injection', 'prompt_injection_suspected', {
      matchedLabels: injection.matchedLabels,
    });
}
