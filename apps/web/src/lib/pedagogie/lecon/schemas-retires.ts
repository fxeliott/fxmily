/**
 * Schemas withdrawn for every member (suite v3, L1b step 10, L1B-DECISION Q7).
 *
 * A closed list of `schema` block ids, empty in phase 06. A later phase that finds a schema wrong
 * appends its id here: from the next assembly every member stops reading that block (`assembler` in
 * `schema.ts` takes this list as its default), while the stored card keeps it, so a card is never
 * rewritten to withdraw a schema and `LeconSchema` (`noeuds.min(1)`) still reads it whole.
 *
 * It lives apart from `flags.ts` on purpose (audit E5, step 10, a declared departure from Q7, which
 * put it there): the sweep of `acces-formation.test.ts` counts any import whose path ends in `/flags`
 * as a direct read of the access flag, so the lesson code may never import `flags.ts`, and a phase
 * that fills this list never touches the flags.
 */
export const SCHEMAS_RETIRES: readonly string[] = [];
