import { notFound, redirect } from 'next/navigation';

import { CarteEcran } from '@/components/pedagogie/carte/carte-ecran';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { lireCaptures } from '@/lib/pedagogie/captures';
import { suiviDuMembre } from '@/lib/pedagogie/changer-preference';
import { empreinteEnonce } from '@/lib/pedagogie/empreinte';
import { cleCarte } from '@/lib/pedagogie/evenements';
import { faitsDuMembre, type FaitsMembre } from '@/lib/pedagogie/faits';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import {
  lireIllustrations,
  MOMENT_DE_CARTE,
  momentDeLaCarte,
  SANS_ILLUSTRATIONS,
  type Illustrations,
} from '@/lib/pedagogie/illustrations';
import { assembler, CHOIX_NEUTRE } from '@/lib/pedagogie/lecon/schema';
import { cartesServies, type CarteServie } from '@/lib/pedagogie/lecons';
import { MODULES, PUBLICATION, type ModuleId } from '@/lib/pedagogie/parcours';
import { lienDemande, productionDeLaCarte } from '@/lib/pedagogie/question-libre';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { adresseCarte, liensReplay } from '@/lib/pedagogie/vue-parcours';

/**
 * Integration L4: the screen of one card, `/formation/<module>/<carte>` (CLONE-CODE §5.2, DECISIONS-S13 D4).
 *
 * Gate first (E10): a closed formation does not exist for a member (`accesFormation`, `notFound()`), before the URL
 * is even read. Then the served cards of the module (`cartesServies`, the same read as the actions: a refused card
 * refuses the module) and what a member reads of this one, `assembler(lecon, CHOIX_NEUTRE)` (in 06 nothing is
 * adapted). The cards open in their order, as the action writes them: a card past the first one not yet crossed
 * sends to that one ; the coach opens them all (his view before a call leads to the card a member missed), and his
 * writes stay refused by the server past his own steps. The one field of the card is its production
 * (`productionDeLaCarte`): its key and the
 * fingerprint of ITS statement, computed here exactly as the action does (`enonceStockable`, then `empreinteEnonce`),
 * never on the client. No answer is read back (no new read of FormationFreeAnswer): a crossed card shows « Franchi »
 * with an empty field. No metadata, as the home.
 */
export default async function CartePage({
  params,
}: {
  params: Promise<{ module: string; carte: string }>;
}) {
  const { userId, admin } = await accesFormation();
  const { module, carte } = await params;
  if (!(MODULES as readonly string[]).includes(module)) notFound();
  // The loader serves every module in base ; a module not published has no card to read.
  // Fiche 2 ter: `PUBLICATION`, the value the fakes of the screen tests pass (never a default read inside parcours.ts).
  if (!PUBLICATION.has(module as ModuleId)) notFound();
  const idModule = module as ModuleId;
  let cartes: readonly CarteServie[];
  let faits: FaitsMembre;
  let ix: Illustrations;
  try {
    // The index is read only for a card that names a moment, never for the others.
    [cartes, faits, ix] = await Promise.all([
      cartesServies(idModule),
      faitsDuMembre(userId),
      MOMENT_DE_CARTE[idModule]?.[carte] ? lireIllustrations() : SANS_ILLUSTRATIONS,
    ]);
  } catch (err) {
    // Same barrier as the home: the error is reported by its name and code, the page fails on an error that
    // carries nothing of the member.
    rapporterErreur('formation.carte', err);
    throw new Error('formation.carte');
  }
  const rang = cartes.findIndex((c) => c.lecon.carte === carte);
  if (rang < 0) notFound();
  const faite = (c: CarteServie) => faits.sousUnites.has(cleCarte(idModule, c.lecon.carte));
  const premiere = cartes.findIndex((c) => !faite(c));
  if (!admin && premiere >= 0 && premiere < rang)
    redirect(adresseCarte(idModule, cartes[premiere]!.lecon.carte));

  const servie = cartes[rang]!;
  const noeuds = assembler(servie.lecon, CHOIX_NEUTRE);
  // The grammar serves one production per card (`cartesProuvables`) ; checked again on what the member reads. A card
  // without exactly one is refused by the same barrier as a refused card: no field whose text never reaches the server.
  const production = productionDeLaCarte(idModule, noeuds);
  if (!production) {
    rapporterErreur('formation.carte', new Error('card-production'));
    throw new Error('formation.carte');
  }
  const suivante = cartes[rang + 1];
  return (
    <main className="fx-page">
      <CarteEcran
        numero={rang + 1}
        total={cartes.length}
        cle={servie.lecon.carte}
        videoId={servie.lecon.videoId}
        noeuds={noeuds}
        faites={cartes.map(faite)}
        suivante={
          suivante
            ? { cle: suivante.lecon.carte, href: adresseCarte(idModule, suivante.lecon.carte) }
            : { cle: null, href: '/formation' }
        }
        question={{
          questionKey: production.questionKey,
          enonceVu: empreinteEnonce(production.enonce),
          indice: production.indice,
          lien: lienDemande(production.questionKey),
          // The field shows with the card, the server signs its hour now.
          affichage: jetonOuRien(userId, CIBLES.ecrit(production.questionKey, 'carte')),
        }}
        etatQuestion={faite(servie) ? 'envoyee' : undefined}
        moment={momentDeLaCarte(ix, idModule, servie.lecon.carte)}
        // The images of what he reads: one that cannot be drawn is left out and reported, the card stays readable.
        captures={await lireCaptures(noeuds, PUBLICATION)}
        replays={liensReplay(idModule, noeuds)}
        // Whether the reading of this card is measured, from his own choice (`suiviRefuse`, « Tes choix »).
        suivi={await suiviDuMembre(userId)}
      />
    </main>
  );
}
