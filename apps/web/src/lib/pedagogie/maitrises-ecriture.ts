import 'server-only';

import { db } from '@/lib/db';

import { objectifsDuControle, sansLesRetenues } from './controle';
import { preuvesEcrites, questionsDuTest } from './controle-lecture';
import { lireEpreuves } from './epreuve/suivi';
import { tentativeDepuisLigne } from './evenements';
import { cartesServies } from './lecons';
import {
  constaterGains,
  type DonneesMaitrises,
  type Gain,
  type ModuleDuControle,
} from './maitrises';
import { MODULES } from './parcours';
import { rapporterErreur } from './rapport-erreur';

/**
 * The reads of `constaterGains` for one member: his attempts on every module, the hour of each free answer he sent
 * (its key and moment, never its text) and of each card he has done, his explained errors, and, for each module he answered
 * on, the objectives of its served cards and the servable items of its test (the same reads as the check, controle-lecture.ts).
 */
export async function lireDonneesMaitrises(userId: string): Promise<DonneesMaitrises> {
  const epreuves = await lireEpreuves(userId);
  const [lignes, erreurs, gardes, ecrites] = await Promise.all([
    db.learningQuizAttempt.findMany({
      where: { userId },
      select: {
        attemptKey: true,
        itemId: true,
        notionId: true,
        seriesId: true,
        reussie: true,
        binaire: true,
        contexteNeuf: true,
        ordre: true,
        answeredAt: true,
        certitude: true,
      },
    }),
    db.learningEvent.findMany({
      where: { userId, kind: 'erreur_expliquee' },
      select: { id: true, payload: true },
    }),
    db.formationGain.findMany({ where: { userId }, select: { cle: true, gagneLe: true } }),
    preuvesEcrites(userId, epreuves),
  ]);
  const tentatives = sansLesRetenues(lignes, epreuves).map((l) => ({
    ...tentativeDepuisLigne(l),
    notionId: l.notionId,
    seriesId: l.seriesId,
    choix: null,
    attemptKey: l.attemptKey,
  }));
  const touches = MODULES.filter((m) => tentatives.some((t) => t.notionId.startsWith(`${m}.`)));
  const lus = await Promise.all(
    touches.map(async (module): Promise<ModuleDuControle | null> => {
      try {
        const [cartes, banque] = await Promise.all([
          cartesServies(module),
          questionsDuTest(module),
        ]);
        const epreuve = epreuves.get(module);
        return {
          module,
          objectifs: objectifsDuControle(
            module,
            cartes.map((c) => c.lecon),
          ),
          questionsDuTest: banque,
          ...(epreuve ? { epreuve } : {}),
        };
      } catch (err) {
        // One module that cannot be read never hides the gains of the others.
        rapporterErreur('formation.gains', err);
        return null;
      }
    }),
  );
  return {
    modules: lus.filter((m): m is ModuleDuControle => m !== null),
    tentatives,
    // His before-test choices (`<module>.avant-test-<id>`) are no writing of the masteries (CONTRAT-DONNEES.md).
    ecrits: new Map([...ecrites].filter(([cle]) => !cle.includes('.avant-test-'))),
    gardes,
    erreursExpliquees: erreurs.flatMap((e) => {
      const cle = (e.payload as { attemptKey?: unknown } | null)?.attemptKey;
      return typeof cle === 'string' ? [{ id: e.id, attemptKey: cle }] : [];
    }),
  };
}

/** Stores the gains not stored yet: one row per (member, key), a gain already there is left as it is. */
export async function ecrireGains(userId: string, gains: readonly Gain[]): Promise<number> {
  if (gains.length === 0) return 0;
  const r = await db.formationGain.createMany({
    data: gains.map((g) => ({
      userId,
      genre: g.genre,
      cle: g.cle,
      gagneLe: g.gagneLe,
      preuve: g.preuve,
      versionRegle: g.versionRegle,
    })),
    skipDuplicates: true,
  });
  return r.count;
}

/**
 * After an attempt of a test or a review, an explained error or a text sent, never while a page renders: the gains his
 * data now proves, stored once. NEVER throws: a failure is reported and his action goes on as if nothing happened (the
 * next action, or the one-off replay, stores what was missed).
 */
export async function rangerGains(userId: string, maintenant: Date = new Date()): Promise<number> {
  try {
    return await ecrireGains(
      userId,
      constaterGains(await lireDonneesMaitrises(userId), maintenant),
    );
  } catch (err) {
    rapporterErreur('formation.gains', err);
    return 0;
  }
}
