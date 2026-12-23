import { notFound, redirect } from 'next/navigation';

import { CarteEcran } from '@/components/pedagogie/carte/carte-ecran';
import { ReponseEliottCarte } from '@/components/pedagogie/reponse-eliott';
import { accesFormation } from '@/lib/pedagogie/acces-formation';
import { lireCaptures } from '@/lib/pedagogie/captures';
import { suiviDuMembre } from '@/lib/pedagogie/changer-preference';
import { empreinteEnonce, nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { preuvesDuModule } from '@/lib/pedagogie/etats';
import { cleCarte } from '@/lib/pedagogie/evenements';
import { faitsDuMembre, type FaitsMembre } from '@/lib/pedagogie/faits';
import { phraseAjoutee, repriseDeLaCarte } from '@/lib/pedagogie/fiches-serveur';
import { CIBLES, jetonOuRien } from '@/lib/pedagogie/jeton-affichage';
import {
  lireIllustrations,
  MOMENT_DE_CARTE,
  momentDeLaCarte,
  SANS_ILLUSTRATIONS,
  type Illustrations,
} from '@/lib/pedagogie/illustrations';
import { assembler, CHOIX_NEUTRE, sansCorriges } from '@/lib/pedagogie/lecon/schema';
import { cartesServies, type CarteServie } from '@/lib/pedagogie/lecons';
import { MODULES, PUBLICATION, type ModuleId } from '@/lib/pedagogie/parcours';
import { lienDemande, productionDeLaCarte } from '@/lib/pedagogie/question-libre';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { lireScene } from '@/lib/pedagogie/scene';
import { etapeFermeeDans } from '@/lib/pedagogie/unite-ouverte';
import {
  adresseCarte,
  liensMoments,
  liensReplay,
  moduleDeLaCarte,
} from '@/lib/pedagogie/vue-parcours';

/**
 * Integration L4: the screen of one card, `/formation/<module>/<carte>` (CLONE-CODE §5.2, DECISIONS-S13 D4).
 *
 * Gate first (E10): a closed formation does not exist for a member (`accesFormation`, `notFound()`), before the URL
 * is even read. Then the served cards of the module (`cartesServies`, the same read as the actions: a refused card
 * refuses the module) and what a member reads of this one, `assembler(lecon, CHOIX_NEUTRE)` (in 06 nothing is
 * adapted). Their step not open yet, back to the formation. The cards open in their order, as the action writes them: a card past the first one not yet crossed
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
  // The rule of the action that keeps his answer: the cards of a module he has not reached are not read by their
  // address, or he wrote an answer every send refuses.
  if (!admin && etapeFermeeDans(faits, idModule, 'carte')) redirect('/formation');
  const rang = cartes.findIndex((c) => c.lecon.carte === carte);
  if (rang < 0) notFound();
  const faite = (c: CarteServie) => faits.sousUnites.has(cleCarte(idModule, c.lecon.carte));
  const premiere = cartes.findIndex((c) => !faite(c));
  if (!admin && premiere >= 0 && premiere < rang)
    redirect(adresseCarte(idModule, cartes[premiere]!.lecon.carte));

  const servie = cartes[rang]!;
  // The corrected answer of the card waits on the server until his own is stored: the action revalidates this page.
  const entiere = assembler(servie.lecon, CHOIX_NEUTRE);
  const noeuds = faite(servie) ? entiere : sansCorriges(entiere);
  // The grammar serves one production per card (`cartesProuvables`) ; checked again on what the member reads. A card
  // without exactly one is refused by the same barrier as a refused card: no field whose text never reaches the server.
  const production = productionDeLaCarte(idModule, noeuds);
  if (!production) {
    rapporterErreur('formation.carte', new Error('card-production'));
    throw new Error('formation.carte');
  }
  const suivante = cartes[rang + 1];
  // Crossed by the hand, a card done may hold no text: his sentence is read apart, and comes back in its field.
  const parLaMain = lireScene(noeuds).scene?.parLaMain === true;
  const phrase = parLaMain ? await phraseAjoutee(userId, production.questionKey) : null;
  const ecrite = parLaMain ? phrase !== null : faite(servie);
  return (
    <main className="fx-page">
      <CarteEcran
        membre={nomDesBrouillons(userId)}
        numero={rang + 1}
        total={cartes.length}
        cle={servie.lecon.carte}
        videoId={servie.lecon.videoId}
        noeuds={noeuds}
        faites={cartes.map(faite)}
        // A card in scene shows its module beside it ; every other card keeps the line of its plan.
        leModule={moduleDeLaCarte(
          idModule,
          cartes.map((c) => ({ cle: c.lecon.carte, faite: faite(c) })),
          servie.lecon.carte,
          {
            ouverte: admin || !etapeFermeeDans(faits, idModule, 'test-de-notion'),
            faite: preuvesDuModule(idModule, faits.actes).has('test-tente'),
          },
        )}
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
        etatQuestion={ecrite ? 'envoyee' : undefined}
        texteQuestion={phrase ?? undefined}
        faite={faite(servie)}
        moment={momentDeLaCarte(ix, idModule, servie.lecon.carte)}
        // The images of what he reads: one that cannot be drawn is left out and reported, the card stays readable.
        captures={await lireCaptures(noeuds, PUBLICATION)}
        replays={liensReplay(idModule, noeuds)}
        revoirs={liensMoments(idModule, noeuds, servie.lecon.videoId)}
        // Whether the reading of this card is measured, from his own choice (`suiviRefuse`, « Tes choix »).
        suivi={await suiviDuMembre(userId)}
        eliott={await ReponseEliottCarte({ userId, questionKey: production.questionKey })}
        // A card in scene finds his taps again ; any other card reads nothing more.
        {...await repriseDeLaCarte(
          userId,
          cleCarte(idModule, servie.lecon.carte),
          noeuds,
          servie.hash,
        )}
      />
    </main>
  );
}
