/**
 * The three numbers of the opening (B3-13), read only: who touched « Commencer », who completed the first step of
 * module 1, who completed its last step. Distinct members; admins and every former test account excluded, and every
 * account the formation does not admit (a status outside `STATUTS_ADMIS`, a deletion scheduled).
 *
 *   NODE_ENV=production node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.envoi.json \
 *     scripts/formation-chiffres.ts
 *
 * And a fourth: the browser errors of the formation per Paris day and device class
 * (`erreursParJour`, read from `formation_erreurs_appareil`, which holds no member): read from the opening day on.
 *
 * One JSON line of numbers, never an id: the operator keeps each output (P4: no table, no scheduled task).
 * Thin on purpose: every decision lives in `src/lib/pedagogie/chiffres-core.ts`. The denominator asks the opening
 * rule (`regle-ouverture.ts`) through `permisParLaRegle`, as the gate does: with the 14-day notice gone, it needs the
 * setting row only, read once and shared with the test lists.
 */
import { db } from '@/lib/db';
import { permisParLaRegle, runFormationChiffres } from '@/lib/pedagogie/chiffres-core';
import { REGLAGE_ID } from '@/lib/pedagogie/ouverture-core';

/** The setting row, read once, inside the core's guard, and shared by the test lists and the rule. */
async function readSettingOnce() {
  return db.formationReglage.findUnique({
    where: { id: REGLAGE_ID },
    select: { etat: true, comptesTest: true, comptesTestVus: true, ouverteLe: true },
  });
}
let setting: ReturnType<typeof readSettingOnce> | undefined;
const readSetting = () => (setting ??= readSettingOnce());

let exitCode = 2;
try {
  exitCode = await runFormationChiffres({
    // Every account with its status and its scheduled deletion: the numerators read the written events, the core
    // keeps the rule's own list for every number (an inclusion list of statuses, no deletion scheduled, dbfb2d47).
    listUsers: () =>
      db.user.findMany({ select: { id: true, role: true, status: true, deletedAt: true } }),
    listEvents: () =>
      db.learningEvent.findMany({
        where: { kind: { in: ['unite_deverrouillee', 'unite_completee'] } },
        select: { userId: true, kind: true, unitKey: true },
      }),
    readTestAccounts: readSetting,
    isPermitted: async (userId) => permisParLaRegle(await readSetting())(userId),
    // P15 (C): the fourth number, the browser errors per day and device class, laid out by the core. No member in
    // that table: no id is read, none can be printed.
    listErreursAppareil: () =>
      db.formationErreurAppareil.findMany({ select: { jour: true, classe: true, compte: true } }),
    log: (line) => console.log(line),
  });
} finally {
  await db.$disconnect();
}
process.exitCode = exitCode;
