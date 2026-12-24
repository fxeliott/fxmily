import Link from 'next/link';
import { redirect } from 'next/navigation';

import { ChoixDuSuivi } from '@/components/pedagogie/choix-du-suivi';
import { LigneEnScene } from '@/components/pedagogie/ligne-en-scene';
import {
  FeuilleDuRisque,
  RetourALaVue,
  RisqueEnVue,
} from '@/components/pedagogie/risque-et-retour';
import { LigneDeChoix } from '@/components/pedagogie/tes-choix';
import { accesFormation, lireTextesLegaux } from '@/lib/pedagogie/acces-formation';
import { lireChoix, suiviDejaChoisi } from '@/lib/pedagogie/changer-preference';
import { COPY } from '@/lib/pedagogie/copy';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * « Avant de commencer » (article 82: the tracking of his reading is off until he accepts it):
 * the screen of the first « Commencer » of a member who has never chosen the tracking, seen once. Two views of the one line
 * of light, in the words approved, unchanged: first who reads (one light, on him alone) and his reviews, then the tracking
 * of his reading (what the app would note, drawn), its two buttons, which both start the formation, where to change his
 * mind, and the link to what the app keeps (once the legal texts are open). The buttons live in the second view only, so he
 * has met every word before he chooses ; the second opens by its address, so it needs no script. Behind
 * `accesFormation()` ; a member who has already chosen is sent to the formation. A failed read of his choices fails the
 * page by its barrier, as on the Formation page.
 */
export default async function PageAvantDeCommencer() {
  const { userId } = await accesFormation();
  const [choix, deja, lien] = await Promise.all([
    lireChoix(userId),
    suiviDejaChoisi(userId),
    lienDesTextes(),
  ]);
  if (deja) redirect('/formation');
  return (
    <main className="fx-page">
      <LigneEnScene vue="voit" vues={{ 'avant-suivi': 'trace' }}>
        <section className="fx-ligne-vue" data-ligne-vue="" aria-labelledby="avant-titre">
          <div className="fx-ligne-fil" data-ligne-fil="">
            <Link href="/formation" className="fx-ligne-fil-lien">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M10 3L5 8l5 5" />
              </svg>
              {COPY['entree.surtitre']}
            </Link>
          </div>
          <div className="fx-ligne-mots" data-ligne-mots="">
            <div className="fx-ligne-tete">
              <p className="fx-ligne-sur">{COPY['avant-de-commencer.surtitre']}</p>
              <h1 id="avant-titre" className="fx-ligne-titre" tabIndex={-1}>
                {COPY['avant-de-commencer.titre']}
              </h1>
            </div>
            <div className="fx-ligne-corps">
              <p className="fx-ligne-dit" data-qui-lit="">
                {COPY['qui-lit.phrase']}
              </p>
              <section className="fx-ligne-reglage" aria-labelledby="avant-revisions">
                <h2 id="avant-revisions">{COPY['avant-de-commencer.revisions.titre']}</h2>
                <ul className="fx-choix-lignes">
                  <LigneDeChoix champ="revisions" arrete={choix.revisionsArretees} />
                </ul>
              </section>
              <div className="fx-ligne-gestes">
                <a href="#avant-suivi" className="fx-ligne-principal">
                  {COPY['etape.continuer']}
                </a>
              </div>
              <RisqueEnVue />
            </div>
          </div>
        </section>
        <section
          id="avant-suivi"
          tabIndex={-1}
          className="fx-ligne-vue fx-ligne-accord"
          data-ligne-vue="suivi"
          aria-labelledby="avant-suivi-titre"
        >
          <div className="fx-ligne-fil" data-ligne-fil="">
            <RetourALaVue vers="avant-titre">{COPY['avant-de-commencer.titre']}</RetourALaVue>
          </div>
          <div className="fx-ligne-mots" data-ligne-mots="">
            <div className="fx-ligne-tete">
              <p className="fx-ligne-sur">{COPY['avant-de-commencer.surtitre']}</p>
              <h2 id="avant-suivi-titre" className="fx-ligne-titre">
                {COPY['avant-de-commencer.suivi.titre']}
              </h2>
            </div>
            <div className="fx-ligne-corps">
              <p className="fx-ligne-dit">{COPY['avant-de-commencer.suivi.texte']}</p>
              {/* One component for both: same class, same size, same colour, refusing as simple as accepting. */}
              <div data-slot="choix-suivi">
                <ChoixDuSuivi choix="accepter" />
                <ChoixDuSuivi choix="refuser" />
              </div>
              <p className="fx-ligne-source fx-avant-note">
                {COPY['avant-de-commencer.changer']}
                {lien ? (
                  <>
                    {' '}
                    <a href="/legal/privacy#formation">{COPY['ouverture.avant.garde-lien']}</a>
                  </>
                ) : null}
              </p>
              <RisqueEnVue />
            </div>
          </div>
        </section>
      </LigneEnScene>
      <FeuilleDuRisque />
    </main>
  );
}

/** The link only once the legal texts are open, as on the module ; a failed read keeps the screen, without it. */
async function lienDesTextes(): Promise<boolean> {
  try {
    return (await lireTextesLegaux()).ouvert;
  } catch (err) {
    rapporterErreur('formation.page.textes', err);
    return false;
  }
}
