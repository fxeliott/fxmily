/**
 * One-off: replays the past of every member who answered through `constaterGains` and stores the gains not stored yet
 * (lib/pedagogie/maitrises-rejeu.ts). A dry run by default ; `--confirmer` writes ; any other option is refused.
 *
 *   node --conditions=react-server node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.envoi.json \
 *     scripts/formation-gains-rejouer.ts [--membre <id>] [--confirmer]
 *
 * `--conditions=react-server`: the readers of the banks and the cards are `server-only`, which is empty under that
 * condition. The admin runs it dry first, reads its lines, then runs it again with `--confirmer`.
 */
import { db } from '@/lib/db';
import { constaterGains } from '@/lib/pedagogie/maitrises';
import { ecrireGains, lireDonneesMaitrises } from '@/lib/pedagogie/maitrises-ecriture';
import { rejouerGains } from '@/lib/pedagogie/maitrises-rejeu';

const maintenant = new Date();
let exitCode = 1;
try {
  exitCode = await rejouerGains(process.argv.slice(2), {
    membres: async () =>
      (
        await db.learningQuizAttempt.findMany({
          distinct: ['userId'],
          select: { userId: true },
          orderBy: { userId: 'asc' },
        })
      ).map((l) => l.userId),
    constater: async (userId) => constaterGains(await lireDonneesMaitrises(userId), maintenant),
    dejaGagnes: async (userId) =>
      new Set(
        (await db.formationGain.findMany({ where: { userId }, select: { cle: true } })).map(
          (g) => g.cle,
        ),
      ),
    ranger: (userId, gains) => ecrireGains(userId, gains),
    ecrireLigne: (ligne) => console.log(ligne),
  });
} finally {
  await db.$disconnect();
}
process.exitCode = exitCode;
