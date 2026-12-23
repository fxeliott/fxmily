import 'server-only';

import { db } from '@/lib/db';
import { contenuGarde } from '@/lib/pedagogie/contenu-garde';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

import { CLE_PRATIQUE, lireLigne, type ExerciceServi } from './pratique';

/**
 * The practice read from the base: the served exercises (a retired one is gone), and the ones a member played. A row
 * the app cannot draw is left out and reported by its name, never shown half.
 */
const FAMILLE = 'pratique';

function servi(ligne: { contentKey: string; body: unknown; hash: string }): ExerciceServi | null {
  const ex = lireLigne(ligne);
  if (!ex)
    rapporterErreur('formation.pratique', new Error(`exercice illisible ${ligne.contentKey}`));
  return ex;
}

/** Every exercise with its candles (some 400 KB): kept for the version of the content, as the cards and the banks. */
export async function lireExercices(): Promise<readonly ExerciceServi[]> {
  return contenuGarde(FAMILLE, async () => {
    const lignes = await db.formationContenu.findMany({
      where: { family: FAMILLE, retiredAt: null },
      select: { contentKey: true, body: true, hash: true },
    });
    return lignes.flatMap((l) => servi(l) ?? []);
  });
}

/** One exercise by its id ; null when it is unknown, retired, or not drawable. */
export async function lireExercice(id: string): Promise<ExerciceServi | null> {
  const ligne = await db.formationContenu.findUnique({
    where: { family_contentKey: { family: FAMILLE, contentKey: id } },
    select: { contentKey: true, body: true, hash: true, retiredAt: true },
  });
  return ligne && ligne.retiredAt === null ? servi(ligne) : null;
}

/** The ids of the exercises he played at least once (done or not, never a note). */
export async function idsJoues(userId: string): Promise<Set<string>> {
  const lignes = await db.learningEvent.findMany({
    where: { userId, kind: 'exercice_joue', unitKey: CLE_PRATIQUE },
    select: { payload: true },
  });
  return new Set(
    lignes.flatMap((l) => {
      const id = (l.payload as { id?: unknown } | null)?.id;
      return typeof id === 'string' ? [id] : [];
    }),
  );
}
