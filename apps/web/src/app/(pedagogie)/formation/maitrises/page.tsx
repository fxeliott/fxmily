import { TesMaitrises } from '@/components/pedagogie/maitrises-ecran';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { lireChoix } from '@/lib/pedagogie/changer-preference';
import { lireGains, lireModulesTravailles } from '@/lib/pedagogie/maitrises-lecture';
import { sceneDesMaitrises, type SceneDesMaitrises } from '@/lib/pedagogie/maitrises-scene';
import { vueMaitrises, type VueMaitrises } from '@/lib/pedagogie/maitrises-vue';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

import './maitrises.css';
import './maitrises-scene.css';

/**
 * « Tes maîtrises »: his level, the road of the seven levels, the eight families, the badges, from his stored gains
 * only (no rule is computed while the page renders). Gate first, like every route of the formation: a closed
 * formation does not exist for a member (`notFound()`). No metadata, for the same reason as the layout. A failed read
 * fails the page by its barrier, reported by its name, never a page that shows « pas encore » for a gain he has.
 */
export default async function PageMaitrises() {
  const { userId } = await accesFormation();
  let vue: VueMaitrises;
  let scene: SceneDesMaitrises;
  try {
    const [gains, travailles, choix] = await Promise.all([
      lireGains(userId),
      lireModulesTravailles(userId),
      lireChoix(userId),
    ]);
    const maintenant = new Date();
    scene = sceneDesMaitrises(gains, maintenant);
    vue = vueMaitrises(gains, {
      maintenant,
      travailles,
      revisionsArretees: choix.revisionsArretees,
    });
  } catch (err) {
    rapporterErreur('formation.maitrises', err);
    throw new Error('formation.maitrises');
  }
  return (
    <main className="fx-page">
      <TesMaitrises vue={vue} scene={scene} />
    </main>
  );
}
