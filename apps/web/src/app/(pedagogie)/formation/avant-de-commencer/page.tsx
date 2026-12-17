import { MessageSquareText } from 'lucide-react';
import { redirect } from 'next/navigation';

import { ChoixDuSuivi } from '@/components/pedagogie/choix-du-suivi';
import { PlaqueQuiVoyage, PlaqueVivante } from '@/components/pedagogie/plaques';
import { LigneDeChoix } from '@/components/pedagogie/tes-choix';
import { accesFormation, lireTextesLegaux } from '@/lib/pedagogie/acces-formation';
import { lireChoix, suiviDejaChoisi } from '@/lib/pedagogie/changer-preference';
import { COPY } from '@/lib/pedagogie/copy';
import { PERLE_DEPART } from '@/lib/pedagogie/gravure/lumiere';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * « Avant de commencer » (article 82: the tracking of his reading is off until he accepts it):
 * the screen of the first « Commencer » of a member who has never chosen the tracking, seen once. In the order and the
 * words approved: who reads, his reviews (the line of « Tes choix », its confirmation), the tracking of his reading and
 * its two buttons, which both start the formation, where to change his mind, and the link to what the app keeps (once
 * the legal texts are open, as on the module). Above them, without a word, the plate that travels, carrying the living
 * light of style A (the cover drawn live): no cover nor progress is read for it any more. Behind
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
      <section className="fx-avant" aria-labelledby="avant-titre">
        {/* The boundary's direct child, as on the entry and the poster ; the sheet bounds it by the height of the screen
            and leaves it out where it would push a button under the bar (formation.css, « Avant de commencer »). */}
        {/* Its bead at the start: the module's poster draws the same light with nothing done yet. */}
        <PlaqueQuiVoyage>
          <PlaqueVivante perle={PERLE_DEPART} />
        </PlaqueQuiVoyage>
        <p className="fx-surtitre">{COPY['avant-de-commencer.surtitre']}</p>
        <h1 id="avant-titre" className="fx-titre">
          {COPY['avant-de-commencer.titre']}
        </h1>
        <p className="fx-qui-lit">
          <MessageSquareText aria-hidden strokeWidth={1.75} />
          <span>{COPY['qui-lit.phrase']}</span>
        </p>
        {/* The choice first (measured on the real page at six phone sizes): reviews first, « Refuser et
            commencer » ended 58 px under the bottom bar at 375x667 while « Accepter » showed ; with the choice first
            and its buttons side by side, both are on the first screen at every size, the reviews card right below. */}
        <section className="fx-avant-carte" aria-labelledby="avant-suivi">
          <h2 id="avant-suivi" className="fx-h2">
            {COPY['avant-de-commencer.suivi.titre']}
          </h2>
          <p>{COPY['avant-de-commencer.suivi.texte']}</p>
          <div data-slot="choix-suivi">
            <ChoixDuSuivi choix="accepter" />
            <ChoixDuSuivi choix="refuser" />
          </div>
        </section>
        <section className="fx-avant-carte" aria-labelledby="avant-revisions">
          <h2 id="avant-revisions" className="fx-h2">
            {COPY['avant-de-commencer.revisions.titre']}
          </h2>
          <ul className="fx-choix-lignes">
            <LigneDeChoix champ="revisions" arrete={choix.revisionsArretees} />
          </ul>
        </section>
        <p className="fx-avant-note">{COPY['avant-de-commencer.changer']}</p>
        {lien ? (
          <p className="fx-choix-garde">
            <a href="/legal/privacy#formation">{COPY['ouverture.avant.garde-lien']}</a>
          </p>
        ) : null}
      </section>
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
