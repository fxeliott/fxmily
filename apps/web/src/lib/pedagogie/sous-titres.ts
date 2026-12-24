import 'server-only';

import { z } from 'zod';

import { db } from '@/lib/db';

import { contenuGarde } from './contenu-garde';
import { ouEnEst, lireOuEnEst } from './faits';
import { MODULES, moduleParcours, PUBLICATION } from './parcours';
import type { SousTitresServis } from './sous-titres-vue';
import { etapesDuModule, replayDuModule } from './vue-parcours';

/**
 * The subtitles of the videos of the course: rows of `formation_contenus` (family `sous-titres`, key the video's id),
 * written by the loader alone. Course content, the same for every member ; nothing here keeps anything of him.
 */
const PassageSchema = z.object({
  debutMs: z.number().int().min(0),
  finMs: z.number().int().min(0),
});
const SousTitresSchema = z.object({
  videoId: z.string(),
  retires: z.array(PassageSchema),
  lignes: z
    .array(PassageSchema.extend({ texte: z.string().min(1), membre: z.literal(true).optional() }))
    .min(1),
});

/** The subtitles of this video, or null when the course carries none (or a row this app does not read). */
export async function sousTitresDe(vimeoId: string): Promise<SousTitresServis | null> {
  return contenuGarde(`sous-titres:${vimeoId}`, async () => {
    const ligne = await db.formationContenu.findFirst({
      where: { family: 'sous-titres', contentKey: vimeoId, retiredAt: null },
      select: { body: true },
    });
    const lu = SousTitresSchema.safeParse(ligne?.body);
    if (!lu.success || lu.data.videoId !== vimeoId) return null;
    return { lignes: lu.data.lignes, retires: lu.data.retires };
  });
}

/**
 * Whether this member reached the video, by the rule of its page (`formation/video/[module]`): a video served by a
 * published module (never an archive), its video step open or done ; a replay, the card step. The owner opens them all.
 */
export async function videoAtteinte(
  userId: string,
  admin: boolean,
  vimeoId: string,
): Promise<boolean> {
  const id = MODULES.find((m) =>
    moduleParcours(m).videos.some((v) => v.vimeoId === vimeoId && v.role !== 'archivee'),
  );
  if (!id || !PUBLICATION.has(id)) return false;
  if (admin) return true;
  const etape = replayDuModule(id, vimeoId) ? 'carte' : 'video';
  const etapes = etapesDuModule(id, ouEnEst(await lireOuEnEst(userId), new Date()));
  return etapes.some((e) => e.type === etape && e.etat !== 'fermee');
}
