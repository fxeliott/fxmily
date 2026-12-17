import { Lock } from 'lucide-react';

import { fondSeul, ImagePlaque } from '@/components/pedagogie/plaques';
import { COPY } from '@/lib/pedagogie/copy';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import type { Station } from '@/lib/pedagogie/vue-parcours';

/**
 * The foot of the module screen: the next module, said as it is (it opens when this one is
 * passed, or it is still to come: never a promise the chain does not keep), the ground of its cover shown dimmed under a
 * lock, never a black frame ; and the band of the seven modules, now the head of the screen. Drawings, never controls.
 */
export function ModuleSuivantVue({
  station,
  couverture,
}: {
  station: Station;
  /** Its cover, when it has one: only its ground is drawn, the object unlit (the module is never open here). */
  couverture?: CouvertureServie | undefined;
}) {
  return (
    <section className="fx-suivant" aria-labelledby="suivant-titre">
      <h2 id="suivant-titre" className="fx-suivant-titre">
        {COPY['module.suivant.titre']}
      </h2>
      <div className="fx-suivant-corps" data-etat={station.etat}>
        <span className="fx-station-vignette" aria-hidden>
          {/* The ground of its cover, unlit ; without a cover, its calm tile (no plate is served any more). */}
          <ImagePlaque priorite="low" illustration={fondSeul(couverture)} />
          <span className="fx-cadenas">
            <Lock strokeWidth={2.25} />
          </span>
        </span>
        <span className="fx-suivant-texte">
          <span className="fx-station-numero">
            {COPY['rail.module'].replace('{n}', () => String(station.numero))}
          </span>
          <span className="fx-suivant-nom">{station.nom}</span>
          <span className="fx-suivant-quand">
            {station.etat === 'a-venir'
              ? COPY['etat-ecran.module-a-venir.texte']
              : COPY['module.suivant.ouvre']}
          </span>
        </span>
      </div>
    </section>
  );
}

/**
 * « Module 1 sur 7 » and seven segments, one per module of the path, his lit: the place of the module, said once, at
 * the head of its screen (it was said twice). Nothing without a module of his.
 */
export function BandeDesSept({ stations }: { stations: readonly Station[] }) {
  const ici = stations.find((s) => s.etat === 'courant');
  if (!ici) return null;
  return (
    <div className="fx-bande">
      <p className="fx-surtitre fx-chiffre">
        {COPY['module.position']
          .replace('{n}', () => String(ici.numero))
          .replace('{t}', () => String(stations.length))}
      </p>
      <span className="fx-segments" aria-hidden>
        {stations.map((s) => (
          <span key={s.id} data-etat={s.etat} />
        ))}
      </span>
    </div>
  );
}
