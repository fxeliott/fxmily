import Link from 'next/link';

import { COPY } from '@/lib/pedagogie/copy';
import type { EpreuveQuiRevient } from '@/lib/pedagogie/epreuve/questions';
import { numeroAffiche } from '@/lib/pedagogie/parcours';
import { adresseEpreuve } from '@/lib/pedagogie/vue-parcours';

/**
 * The exam that waits for him at home, the day after one he has not won: its name, one sentence, one calm gesture. A state shown
 * when he comes, like « À revoir » beside it and in the same dress ; never a count of his tries, never the filled button.
 */
export function RappelDeLEpreuve({ attend }: { attend: EpreuveQuiRevient | null }) {
  if (!attend) return null;
  const { module, commencee } = attend;
  const nom = COPY['test.libelle'];
  return (
    <section className="fx-revoir" data-epreuve-attend="" aria-labelledby="fx-epreuve-attend">
      <h2 id="fx-epreuve-attend" className="fx-surtitre">
        {[nom, COPY['rail.module'].replace('{n}', () => String(numeroAffiche(module)))].join(
          COPY['meta.separateur'],
        )}
      </h2>
      <p>{COPY[commencee ? 'epreuve.rappel.commencee' : 'epreuve.reprises.source.ouverte']}</p>
      <Link
        href={adresseEpreuve(module)}
        className="fx-btn fx-btn-calme"
        aria-label={
          commencee
            ? COPY['etape.continuer-vers'].replace('{etape}', () => nom)
            : COPY['epreuve.repasser']
        }
      >
        {COPY[commencee ? 'etape.continuer' : 'epreuve.rappel.repasser']}
      </Link>
    </section>
  );
}
