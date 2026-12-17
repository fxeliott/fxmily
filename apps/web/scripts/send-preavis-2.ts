/**
 * Sends the second formation notice (14 days ahead), once per member, with a proof of delivery.
 *
 *   NODE_ENV=production node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.envoi.json \
 *     scripts/send-preavis-2.ts --mode dry-run
 *
 * One pass at a time: two concurrent passes never send twice, but each may cross the day's stop by one.
 *
 * Modes: `dry-run` (default, numbers only), `witness` and `send` (both need `--confirm preavis_formation_m1_v2`),
 * `report`. Options: `--witness-id <id>`, `--pause-ms <ms>`, `--render-to <file.html>`.
 *
 * Thin on purpose: every decision lives in `src/lib/email/preavis-2-dispatch.ts`. `client.ts` is loaded only
 * through `loadSender`, which the core calls in `witness` and `send` once every refusal is decided, so a dry-run
 * never loads it (without a key it would print each address).
 */
import { writeFileSync } from 'node:fs';

import { db } from '@/lib/db';
import { env } from '@/lib/env';
import {
  claimEmailDispatchOn,
  markDispatchDeliveredOn,
  releaseEmailDispatchOn,
} from '@/lib/email/dispatch-claim-core';
import {
  FORMATION_NOTICE_CLAIM_TYPE as type,
  NOTICE_COMMON_DATE,
  runFormationNotice,
} from '@/lib/email/preavis-2-dispatch';
import { getDailySendCount } from '@/lib/email/send-counter';
import { isEmailSuppressed } from '@/lib/email/suppression';

const select = {
  id: true,
  email: true,
  firstName: true,
  role: true,
  status: true,
  deletedAt: true,
  createdAt: true,
} as const;

let exitCode = 2;
try {
  exitCode = await runFormationNotice(process.argv.slice(2), {
    listMembers: () =>
      db.user.findMany({
        // Any status: the core keeps the active ones.
        where: { role: 'member', deletedAt: null },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select,
      }),
    listWitnessCandidates: () =>
      db.user.findMany({
        where: { role: 'admin', deletedAt: null, status: 'active' },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select,
      }),
    // The period is the core's: this version of the notice.
    listClaims: (period) =>
      db.emailDispatchClaim.findMany({
        where: { type, period },
        select: { userId: true, deliveredAt: true, createdAt: true },
      }),
    isSuppressed: isEmailSuppressed,
    dailyCount: () => getDailySendCount(new Date()),
    claim: (userId, period) => claimEmailDispatchOn(db, { userId, type, period, now: new Date() }),
    markDelivered: (claimId) => markDispatchDeliveredOn(db, claimId, new Date()),
    release: (claimId) => releaseEmailDispatchOn(db, claimId),
    loadSender: async () => (await import('@/lib/email/client')).sendEmail,
    hasSendKey: Boolean(env.RESEND_API_KEY),
    commonDate: NOTICE_COMMON_DATE,
    now: () => new Date(),
    pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    log: (line) => console.log(line),
    writeFile: (path, content) => writeFileSync(path, content, { encoding: 'utf8', flag: 'wx' }),
  });
} finally {
  await db.$disconnect();
}
process.exitCode = exitCode;
