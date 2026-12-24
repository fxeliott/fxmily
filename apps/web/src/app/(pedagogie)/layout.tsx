import './formation.css';
import './formation-blocs.css';
import './formation-dire-non.css';
import './formation-pose-ta-zone.css';
import './formation-reponse-eliott.css';
import './formation-refus.css';
import './formation-compare-les-poussees.css';
import './formation-scene.css';
import './formation-question.css';
import './formation-avant.css';
import './formation-epreuve.css';
import './formation-fin.css';
import './formation-ligne.css';

import { RetourDeVue } from '@/components/pedagogie/carte/retour-de-vue';
import { GardeErreurs } from '@/components/pedagogie/garde-erreurs';
import { RepriseAvantHydratation } from '@/components/pedagogie/reprise-avant-hydratation';
import { RepriseMorceau } from '@/components/pedagogie/reprise-morceau';

/**
 * Layout of the formation: a semantic wrapper, no visual decided here (the
 * visual layer, formation.css, styles it through the `data-formation` attribute).
 *
 * It does NOT gate and carries no metadata: each page calls `accesFormation()` itself. A layout
 * is not re-run on client navigation, and a gate here would hide a page without its
 * gate instead of letting it redden ; a title here would name the formation on the 404 a member gets.
 *
 * It mounts `RepriseMorceau`, the recovery after a lost file of the build, which renders nothing:
 * no state and no text of the formation before its 404 (no loading.tsx nor error.tsx here).
 * It also renders `RepriseAvantHydratation`, an inline script and no text, for the
 * page that never comes alive (its forms refuse to leave until hydrated, and this reloads once, his texts kept).
 * `GardeErreurs` around the pages counts their browser errors, one empty signal per
 * page load, per day and device class (no member, no text); it renders nothing of its own and hands a render error
 * on, unchanged, to the app's error page.
 * `RetourDeVue` comes first, an inline script and no text: it names a step back through the history (`retour`) when the
 * new document is revealed, so it must be read before the page itself (at the end of a card it was read after the whole
 * card, and a first paint before it left the step back without its type: 1 film in 5).
 */
export default function PedagogieLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <div data-formation="">
      <RetourDeVue />
      <RepriseAvantHydratation />
      <RepriseMorceau />
      <GardeErreurs>{children}</GardeErreurs>
    </div>
  );
}
