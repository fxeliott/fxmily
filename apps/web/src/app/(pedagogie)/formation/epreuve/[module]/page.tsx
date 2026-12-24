import { notFound, redirect } from 'next/navigation';

import { EpreuveEnScene } from '@/components/pedagogie/epreuve-en-scene';
import { db } from '@/lib/db';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { projeter, servable } from '@/lib/pedagogie/banques';
import { ecranSuivi, lireChoix } from '@/lib/pedagogie/changer-preference';
import { nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { finDeLEpreuve } from '@/lib/pedagogie/epreuve/fin';
import { lireEtatDeLEpreuve } from '@/lib/pedagogie/epreuve/questions';
import { passageNeuf, RISQUE_MAX } from '@/lib/pedagogie/epreuve/regles';
import { vueDuPassage } from '@/lib/pedagogie/epreuve/vue';
import { cleCarte, cleEtape } from '@/lib/pedagogie/evenements';
import { faitsDuMembre } from '@/lib/pedagogie/faits';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import { MODULES, numeroAffiche, type ModuleId } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { etapeFermeeDans } from '@/lib/pedagogie/unite-ouverte';
import { adresseFin } from '@/lib/pedagogie/vue-parcours';

/**
 * The exam at the end of a module. The page is a reading: what he is served is what his acts, kept by the server, allow, and
 * nothing here writes. A module without an exam keeps the page of its test (`adresseFin`) ; a step still closed is not found, as
 * everywhere.
 */
export default async function EpreuvePage({ params }: { params: Promise<{ module: string }> }) {
  const { userId } = await accesFormation();
  const { module } = await params;
  if (!(MODULES as readonly string[]).includes(module)) notFound();
  const id = module as ModuleId;
  const lu = await lire(userId, id);
  if (lu === 'sans-epreuve') redirect(adresseFin(id));
  if (lu === null) notFound();
  return (
    <main className="fx-page">
      <EpreuveEnScene
        module={cleEtape(id, 'test-de-notion')}
        slug={id}
        numero={numeroAffiche(id)}
        membre={nomDesBrouillons(userId)}
        sortie="/formation"
        suite={adresseFin(id)}
        {...lu}
      />
    </main>
  );
}

async function lire(userId: string, id: ModuleId) {
  try {
    const [etat, faits] = await Promise.all([
      lireEtatDeLEpreuve(userId, id),
      faitsDuMembre(userId),
    ]);
    if (!etat) return 'sans-epreuve' as const;
    if (etapeFermeeDans(faits, id, 'test-de-notion')) return null;
    const choix = await lireChoix(userId);
    const { garde, tirage, n, epreuve } = etat;
    const cle = cleEtape(id, 'test-de-notion');
    const questions = etat.questions
      ? {
          items: await projeter(id, etat.questions.filter(servable), userId),
          suivi: (await ecranSuivi(userId)) ? cle : undefined,
          affichage: jetonOuRien(userId, CIBLES.test(cle)),
        }
      : null;
    // A later passage opens on the end of the one before, « Repasser l'épreuve » under it, until he begins.
    const montre = etat.precedent ?? (garde?.passage.etape === 'fini' ? garde : null);
    return {
      questions,
      // His questions sealed before the exam existed: his morning waits, no act kept yet.
      vue: questions
        ? null
        : vueDuPassage(garde?.passage ?? passageNeuf(), tirage, n, garde?.actes.length ?? 0),
      fin: montre ? await finDeLEpreuve(userId, id, epreuve, montre) : null,
      repasser: etat.precedent !== null,
      risque: questions ? null : await sonRisque(userId, cleCarte(id, epreuve.risque.carte), epreuve.risque.nom), // prettier-ignore
      revisionsActives: !choix.revisionsArretees,
    };
  } catch (err) {
    rapporterErreur('formation.epreuve', err);
    throw new Error('formation.epreuve');
  }
}

/** The risk he set with his own hand in a card: given once, never asked again. Null when he left none he could trade with. */
async function sonRisque(userId: string, unitKey: string, nom: string): Promise<number | null> {
  const lignes = await db.learningEvent.findMany({
    where: { userId, kind: 'exercice_joue', unitKey },
    orderBy: { recordedAt: 'desc' },
    select: { payload: true },
  });
  for (const { payload } of lignes) {
    const v = (payload as { valeurs?: Record<string, unknown> } | null)?.valeurs?.[nom];
    if (typeof v === 'number') return v >= 0.1 && v <= RISQUE_MAX ? Math.round(v * 10) / 10 : null;
  }
  return null;
}
