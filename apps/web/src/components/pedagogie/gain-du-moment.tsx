import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';

import { LienMaitrises } from '@/components/pedagogie/maitrises-ecran';
import { COPY } from '@/lib/pedagogie/copy';
import { gainsDuMoment, type GainGarde } from '@/lib/pedagogie/maitrises-vue';

/**
 * The gain of the moment, at the end of a module: what his last test series of this module just won (a tier, a level,
 * a badge), each named in words, and the link to « Tes maîtrises ». Nothing at all when that series won nothing: no
 * empty frame, no « pas encore » here. Calm: no count, no score, no sound ; its marks light once on arrival by the
 * sheet alone, only where scripts run and motion is welcome.
 */
export function GainDuMoment({
  gains,
  serie,
}: {
  /** His stored gains (`lireGains`). */
  gains: readonly GainGarde[];
  /** The first and last answer of his last test series of this module ; null when there is none. */
  serie: { readonly debut: Date; readonly fin: Date } | null;
}) {
  const vus = gainsDuMoment(gains, serie);
  if (vus.length === 0) return null;
  return (
    <section className="fx-bloc fx-mt-gain" aria-labelledby="gain-du-moment-titre">
      <h2 id="gain-du-moment-titre" className="fx-mt-surtitre">
        {COPY['maitrises.gain.titre']}
      </h2>
      <ul className="fx-mt-gains">
        {vus.map((g, i) => (
          <li key={g.cle} data-genre={g.genre} style={{ '--i': i } as CSSProperties}>
            <span className="fx-mt-marque" aria-hidden="true">
              <Check size={14} />
            </span>
            <span>{g.nom}</span>
          </li>
        ))}
      </ul>
      <LienMaitrises />
    </section>
  );
}
