import 'server-only';

import { Suspense, type ReactNode } from 'react';

import { ImagePlaque } from '@/components/pedagogie/plaques';
import { PAUSE_BLOCK } from '@/lib/legal/preavis-formation';
import { accesDeLaCoque, type SessionFormation } from '@/lib/pedagogie/acces-formation';
import { COPY } from '@/lib/pedagogie/copy';
import { lireOuEnEst, ouEnEst, type OuEnEst } from '@/lib/pedagogie/faits';
import { lireCouvertures, type CouvertureServie } from '@/lib/pedagogie/illustrations';
import {
  chainePubliee,
  numeroAffiche,
  PUBLICATION,
  type ModuleId,
  type Publication,
} from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';

/**
 * The block of the formation under « Accueil »: the image of the module
 * in progress and where to resume, read by the one reader `ouEnEst`. Server only: the app shell
 * receives it as a slot, inside a Suspense, so the read never delays the shell.
 *
 * The decision of the shell lives here, in `formationDeLaCoque()`:
 * it asks the one access rule, `accesDeLaCoque(session)`, and nothing else ; it never reads the
 * session, the role or the flag itself (the sweep of `acces-formation.test.ts`).
 */

/**
 * What the shell shows of the formation: its tab (href and label) and the block's slot. A null href: no tab,
 * and the block is no link.
 */
export type CoqueFormation = {
  readonly href: string | null;
  readonly label: string;
  readonly reprise: ReactNode;
};

/**
 * Null for a member while the formation is closed (the shell, its bar and its quick-log button stay
 * exactly those of today, and no formation route reaches the client) ; else the tab, its label from
 * copy.ts (one source), and the block's slot streamed in its own Suspense.
 */
export async function formationDeLaCoque(
  session: SessionFormation,
): Promise<CoqueFormation | null> {
  // The session the root layout already read, passed through untouched: no second session read per page.
  const acces = await accesDeLaCoque(session);
  // A test account that has not consented sees the tab, which leads to the consent screen and to nothing else of
  // the formation ; its block reads nothing of his journal.
  if (acces.statut === 'ferme' && acces.marque === 'accord') {
    return {
      href: '/formation/accord',
      label: COPY['formation.titre'],
      reprise: <FormationBlocContenu ligne={null} plaque={null} />,
    };
  }
  // A member the formation was closed on after he had started (`pause`) reads, under « Accueil », why ;
  // no tab and never a link to /formation (a null href), nothing of his journal read.
  // any other closed decision shows nothing, like today's closed member.
  if (acces.statut === 'ferme' && acces.marque === 'pause') {
    return {
      href: null,
      label: COPY['formation.titre'],
      reprise: <FormationBlocAttente titre={PAUSE_BLOCK.title} raison={PAUSE_BLOCK.reason} />,
    };
  }
  if (acces.statut !== 'permis') return null;
  const utilisateur = { userId: acces.userId };
  return {
    href: '/formation',
    label: COPY['formation.titre'],
    reprise: (
      <Suspense fallback={<FormationBlocContenu ligne={null} plaque={null} />}>
        <FormationReprise userId={utilisateur.userId} />
      </Suspense>
    ),
  };
}

/**
 * Where the quick-log button hides: under the formation's route, only when the shell links to it.
 * A block with no href adds none: a paused member keeps the + on a formation 404, like on any other.
 */
export function masquesDeLaCoque(formation: CoqueFormation | null): readonly string[] {
  return formation?.href ? [formation.href] : [];
}

/** The line under « Formation » : never entered, the module in progress, or all of the chain done. */
export function ligneDeReprise(
  ou: Pick<OuEnEst, 'entreeVue' | 'module'>,
  p: Publication = PUBLICATION,
): string {
  if (!ou.entreeVue) return COPY['nav.formation.commencer'];
  if (!ou.module) {
    // A single published module is the one to see again, named.
    const publies = chainePubliee(p);
    const seul = publies.length === 1 ? publies[0]! : null;
    if (!seul) return COPY['nav.formation.revoir'];
    const n = String(numeroAffiche(seul.id));
    return COPY['nav.formation.revoir.un'].replace('{n}', () => n);
  }
  const n = String(numeroAffiche(ou.module));
  return COPY['nav.formation.reprendre'].replace('{n}', () => n);
}

/**
 * « Reprendre · Module 1 » written in full: the shell's sheet cuts this line at one line with an
 * ellipsis (globals.css) ; here it takes a second line rather than lose its number.
 */
const LIGNE_ENTIERE = { whiteSpace: 'normal' } as const;

/** The inner of the block, also its Suspense fallback (no line yet, no image: the stage colour). */
export function FormationBlocContenu({
  ligne,
  plaque,
}: {
  ligne: string | null;
  /** The cover of the module in progress: its illustration at the member's step, or a calm tile. */
  plaque: {
    /** Its illustration of Claude at the member's step, drawn in place of the plate. */
    readonly illustration?: CouvertureServie | null | undefined;
  } | null;
}) {
  return (
    <>
      <span data-slot="formation-bloc-image" aria-hidden>
        {plaque ? <ImagePlaque illustration={plaque.illustration} /> : null}
      </span>
      <span data-slot="formation-bloc-texte">
        <span data-slot="formation-bloc-titre">{COPY['formation.titre']}</span>
        {ligne ? (
          <span data-slot="formation-bloc-ligne" style={LIGNE_ENTIERE}>
            {ligne}
          </span>
        ) : null}
      </span>
    </>
  );
}

/**
 * The block of a paused member, its words from their one source (`PAUSE_BLOCK`): its title, then its reason
 * written in full ; no image, nothing read of him. The shell sets it in a block that is no link.
 */
export function FormationBlocAttente({ titre, raison }: { titre: string; raison: string }) {
  return (
    <span data-slot="formation-bloc-texte">
      <span data-slot="formation-bloc-titre">{titre}</span>
      <span data-slot="formation-bloc-ligne" style={LIGNE_ENTIERE}>
        {raison}
      </span>
    </span>
  );
}

/** Reads where the member is; on a failed read, the block stays without its line (never a crash). */
export async function FormationReprise({ userId }: { userId: string }) {
  let ou: OuEnEst;
  try {
    ou = ouEnEst(await lireOuEnEst(userId), new Date());
  } catch (err) {
    rapporterErreur('formation.nav', err);
    return <FormationBlocContenu ligne={null} plaque={null} />;
  }
  // Its illustration of Claude when the module has one, k parts lit after k steps done ; no plate date is
  // read, no plate being served any more.
  const id: ModuleId = ou.module ?? 'independance-education';
  const couvertures = await lireCouvertures(ou);
  return (
    <FormationBlocContenu
      ligne={ligneDeReprise(ou)}
      plaque={{ illustration: couvertures.modules[id] }}
    />
  );
}
