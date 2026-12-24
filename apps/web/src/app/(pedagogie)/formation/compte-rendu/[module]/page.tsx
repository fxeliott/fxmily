import { notFound } from 'next/navigation';

import { BrouillonsDuMembre } from '@/components/pedagogie/brouillon-onglet';
import { CompteRendu } from '@/components/pedagogie/compte-rendu';
import { TitreQuiPrendLeFocus } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { aCompteRendu } from '@/lib/pedagogie/compte-rendu';
import { lireCompteRendu, type CompteRenduLu } from '@/lib/pedagogie/compte-rendu-serveur';
import { COPY } from '@/lib/pedagogie/copy';
import { nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { lireOuEnEst, ouEnEst } from '@/lib/pedagogie/faits';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { adresseFin, etapesDuModule, stationsDuParcours } from '@/lib/pedagogie/vue-parcours';

import { deposerApresCompteRenduAction, deposerAvantCompteRenduAction } from '../actions';
import '../compte-rendu.css';

/**
 * The replay report of a module, reached by the button of its open step on the formation screen. Judged like
 * the end of a module: the access first (`accesFormation`), then his step read by the same functions as every screen
 * (`etapesDuModule` on `ouEnEst`). A module without a report, not published, or whose report step is still closed:
 * `notFound()`. Open: the « avant » to seal, then, once sealed (read from the base, so on any device), the « après ».
 * Done: both read only, and the end of the module next.
 */
export default async function CompteRenduPage({ params }: { params: Promise<{ module: string }> }) {
  const { userId } = await accesFormation();
  const { module } = await params;
  if (!aCompteRendu(module)) notFound();
  let nom = '';
  let lu: CompteRenduLu | null = null;
  try {
    const ou = ouEnEst(await lireOuEnEst(userId), new Date());
    nom = stationsDuParcours(ou).find((s) => s.id === module)?.nom ?? '';
    const etape = etapesDuModule(module, ou).find((e) => e.type === 'compte-rendu');
    if (etape && etape.etat !== 'fermee') lu = await lireCompteRendu(userId, module);
  } catch (err) {
    rapporterErreur('formation.compte_rendu', err);
    throw new Error('formation.compte_rendu');
  }
  if (!lu) notFound();
  return (
    <main className="fx-page">
      <section className="fx-compte-rendu" aria-labelledby="compte-rendu-titre">
        <TitreQuiPrendLeFocus id="compte-rendu-titre" className="fx-titre">
          {COPY['compte-rendu.titre']}
        </TitreQuiPrendLeFocus>
        {nom ? <p className="fx-cr-module">{nom}</p> : null}
        <p className="fx-chapo">{COPY['compte-rendu.chapo']}</p>
        <BrouillonsDuMembre nom={nomDesBrouillons(userId)}>
          <CompteRendu
            module={module}
            avant={lu.avant}
            apres={lu.apres}
            issue={lu.issue}
            niveau={lu.niveau}
            adresseFin={adresseFin(module)}
            deposerAvant={deposerAvantCompteRenduAction}
            deposerApres={deposerApresCompteRenduAction}
          />
        </BrouillonsDuMembre>
      </section>
    </main>
  );
}
