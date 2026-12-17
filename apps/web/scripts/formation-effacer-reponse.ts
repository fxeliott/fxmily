/**
 * Erase ONE free answer of a member, on their request by e-mail (A12), then replay the erasures after a restore.
 *
 *   NODE_ENV=production node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.envoi.json \
 *     scripts/formation-effacer-reponse.ts --membre-fichier <f> --demande-le <YYYY-MM-DD> --journal <f> \
 *     [--cle <key>] [--moment <moment>] [--extrait-fichier <f>] [--confirmer]
 *   ... scripts/formation-effacer-reponse.ts --rejouer-journal --journal <f> [--confirmer]
 *
 * Without `--confirmer` it is a dry run with the same refusals; the operator runs it, shows its exact output to the
 * owner for a yes on that one request, then runs it again with `--confirmer`. The address and the quoted passage are
 * read from files, never from the command line (the shell history and the process list would keep them); a confirmed
 * erasure removes both files itself, a refusal or a dry run leaves them. `--journal` names the server's working copy
 * of the operator's journal, whose reference lives off the server (point 9). Numbers,
 * keys, moments and dates only in the output, never an id, an address or a text. The procedure:
 * `docs/pedagogie/CONTRAT-DONNEES.md`, point 9.
 *
 * Thin on purpose: every decision lives in `src/lib/pedagogie/effacer-reponse-core.ts`.
 */
import { open, readFile, unlink } from 'node:fs/promises';

import { db } from '@/lib/db';
import { runEffacerReponse, type EffacerClient } from '@/lib/pedagogie/effacer-reponse-core';

type Delegates = Pick<typeof db, 'formationFreeAnswer' | 'auditLog'>;

const ANSWER_SELECT = {
  id: true,
  userId: true,
  questionKey: true,
  moment: true,
  answerText: true,
  createdAt: true,
} as const;

const clientOf = (c: Delegates): EffacerClient => ({
  findAnswers: (where) =>
    c.formationFreeAnswer.findMany({
      where,
      select: ANSWER_SELECT,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
  deleteAnswers: (where) => c.formationFreeAnswer.deleteMany({ where }),
  createAudit: (data) => c.auditLog.create({ data, select: { id: true } }),
});

async function readOrNull(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as { code?: unknown }).code === 'ENOENT') return null;
    throw error;
  }
}

/** A request file (address, passage) removed by this program after the erasure; one already gone is no error. */
async function removeOrAbsent(path: string): Promise<void> {
  try {
    await unlink(path);
  } catch (error) {
    if ((error as { code?: unknown }).code !== 'ENOENT') throw error;
  }
}

/** The journal is the only trace a restore cannot erase: each line reaches the disk before the commit. */
async function appendLine(path: string, line: string): Promise<void> {
  const file = await open(path, 'a', 0o600);
  try {
    await file.appendFile(`${line}\n`, 'utf8');
    await file.sync();
  } finally {
    await file.close();
  }
}

let exitCode = 2;
try {
  exitCode = await runEffacerReponse(process.argv.slice(2), {
    readFile: readOrNull,
    appendLine,
    removeFile: removeOrAbsent,
    findUserIds: async (email) =>
      (
        await db.user.findMany({
          where: { email: { equals: email, mode: 'insensitive' } },
          select: { id: true },
          take: 2,
        })
      ).map((u) => u.id),
    client: clientOf(db),
    transaction: (fn) => db.$transaction((tx) => fn(clientOf(tx))),
    now: () => new Date(),
    log: (line) => console.log(line),
  });
} finally {
  await db.$disconnect();
}
process.exitCode = exitCode;
