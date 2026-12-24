/**
 * The opening switch of the formation (B3): read the state, close, open to test accounts, open to all.
 *
 *   NODE_ENV=production node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.envoi.json \
 *     scripts/formation-ouverture.ts [voir | fermer | tester --comptes <id,id> | ouvrir-a-tous] [--confirmer]
 *
 * A switch without `--confirmer` is a dry run with the same refusals; the operator runs it, shows its exact output for
 * a yes, then runs it again with `--confirmer`. Numbers only in the output, never an id or an address.
 *
 * Thin on purpose: every decision lives in `src/lib/pedagogie/ouverture-core.ts`. It reads no e-mail table: the
 * opening to all waits for no proof of delivery and no date, the owner tells his members himself.
 */
import { db } from '@/lib/db';
import { relectureAnnoncee } from '@/lib/legal/preavis-formation';
import { REGLAGE_ID, runFormationOuverture, writeSwitchOn } from '@/lib/pedagogie/ouverture-core';

const readReglage = () =>
  db.formationReglage.findUnique({
    where: { id: REGLAGE_ID },
    select: { etat: true, comptesTest: true, comptesTestVus: true, ouverteLe: true },
  });

let exitCode = 2;
try {
  exitCode = await runFormationOuverture(process.argv.slice(2), {
    readReglage,
    writeSwitch: (next, audit) => db.$transaction((tx) => writeSwitchOn(tx, next, audit)),
    findUsers: (ids) =>
      db.user.findMany({
        where: { id: { in: ids } },
        select: { id: true, role: true, status: true, deletedAt: true },
      }),
    now: () => new Date(),
    relectureAnnoncee: () => relectureAnnoncee(),
    log: (line) => console.log(line),
  });
} finally {
  await db.$disconnect();
}
process.exitCode = exitCode;
