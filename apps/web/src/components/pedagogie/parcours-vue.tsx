import { Check, Lock } from 'lucide-react';
import Link from 'next/link';

import { FlechesDeRangee } from '@/components/pedagogie/fleches-de-rangee';
import { LumiereVivante } from '@/components/pedagogie/lumiere-vivante';
import { fondSeul, ImageIllustration, ImagePlaque } from '@/components/pedagogie/plaques';
import { COPY } from '@/lib/pedagogie/copy';
import type { ReglagesLumiere } from '@/lib/pedagogie/gravure/lumiere';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';
import type {
  EtapesStation,
  EtapeVue,
  ResumeParcours,
  Station,
} from '@/lib/pedagogie/vue-parcours';

/**
 * The drawings of the formation home, from data only (`vue-parcours.ts`): the
 * path of the seven modules, the steps of one module and their progress. One drawing, three uses to come: this home,
 * the end of a module (his before and after) and his own view of the members ; so they take data,
 * never a state. A length is a label, never a bar ; a progress is one segment per step with its count in words
 * (the ring at zero read as a loading, the little squares as missing characters).
 */

/** The id of the row of « Ton parcours », the target of its arrows (one path per page). */
const ROUTE = 'parcours-route';

/** A module the member cannot open yet: later in the chain, or still to come. Its lock sits on its image. */
const fermee = (etat: Station['etat']) => etat === 'plus-tard' || etat === 'a-venir';

/** What the lock of a module later in the chain says in words, with the proof that opens it, read once. */
const FERME = COPY['rail.ferme'].replace('{preuve}', () => COPY['preuve.module-precedent-franchi']);

type EtatCase = 'faite' | 'ouverte' | 'fermee';

/** « 2 sur 5 étapes »: the name of a count of steps. */
function compteEtapes(e: EtapesStation): string {
  return COPY['module.etapes.compte']
    .replace('{f}', () => String(e.faites))
    .replace('{t}', () => String(e.total));
}

/** One segment per step, in the order of the chain: the done ones first, then the open one, then the closed ones. */
function etatsDesCases(e: EtapesStation): readonly EtatCase[] {
  return Array.from({ length: e.total }, (_, i) =>
    i < e.faites ? 'faite' : i === e.faites && e.ouverte ? 'ouverte' : 'fermee',
  );
}

/** The segments of a count: a drawing, its count always written beside it in words (never said twice to a reader). */
function Segments({ etats }: { etats: readonly EtatCase[] }) {
  return (
    <span className="fx-segments" aria-hidden>
      {etats.map((etat, i) => (
        <span key={i} data-case={etat} />
      ))}
    </span>
  );
}

/** The steps of a station: five segments of 12 x 3 px, then « 0 sur 5 étapes » ; nothing for a module to come. */
function EtapesDeStation({ etapes }: { etapes: EtapesStation }) {
  if (etapes.total === 0) return null;
  return (
    <span className="fx-station-etapes">
      <Segments etats={etatsDesCases(etapes)} />
      <span className="fx-chiffre">{compteEtapes(etapes)}</span>
    </span>
  );
}

/**
 * The path in real cards: at a desk a row that scrolls sideways and stops on each
 * card, the member's module a double card with its steps, a bar of 2 px blue up to it ; on the phone the member's
 * module a large card across the page, the others compact rows of 72 px. A closed module shows the ground of its cover
 * alone, its object unlit, its lock posed on its image, its words read. A station passed is « Franchi », never
 * « Validé »: the next module opens without the previous one validated (etats.ts), the word of the proof itself.
 */
export function ParcoursVue({
  stations,
  resume,
  couvertures = {},
  lumiere,
}: {
  stations: readonly Station[];
  resume: ResumeParcours;
  /** The illustrations of Claude of the modules that have one, at the member's step. */
  couvertures?: Readonly<Partial<Record<Station['id'], CouvertureServie>>>;
  /**
   * Style A, the entry only: the card of the module in progress carries the living light in
   * place of its vignette, and the path is one column at every width (`data-vivant`, formation.css). The other
   * screens give none and keep their path as it was.
   */
  lumiere?: Partial<ReglagesLumiere>;
}) {
  const ligne = COPY[resume.ouverts === 1 ? 'rail.resume.un' : 'rail.resume.plusieurs']
    .replace('{ouverts}', () => String(resume.ouverts))
    .replace('{total}', () => String(resume.total))
    .replace('{duree}', () => resume.duree);
  return (
    <section
      className="fx-bloc fx-parcours"
      aria-labelledby="parcours-titre"
      data-vivant={lumiere ? '' : undefined}
    >
      <div className="fx-bloc-tete">
        <h2 id="parcours-titre" className="fx-h2">
          {COPY['rail.titre']}
        </h2>
        <p className="fx-parcours-resume fx-chiffre">{ligne}</p>
        {/* At a desk the row scrolls sideways ; its two arrows (fleches-de-rangee.tsx). */}
        <FlechesDeRangee cible={ROUTE} />
      </div>
      <ol id={ROUTE} className="fx-route">
        {stations.map((s) => (
          <li
            key={s.id}
            className="fx-station"
            data-etat={s.etat}
            aria-current={s.etat === 'courant' ? 'step' : undefined}
          >
            <span className="fx-station-vignette" aria-hidden>
              {/* Loaded at once in low priority, never lazy: a whole page never shows a black frame. */}
              {/* A closed module (later in the chain, or to come) shows the ground of its cover, its object unlit:
                  never a layer, so no progress is drawn on a module the member cannot open. */}
              {/* Style A: the station of the member carries the living drawing ; a module to come has its vignette
                  hidden there (formation.css, data-vivant), so its images are never rendered, never fetched. */}
              {lumiere && s.etat === 'courant' ? (
                <LumiereVivante reglages={lumiere} className="fx-station-lumiere" />
              ) : lumiere && s.etat === 'a-venir' ? null : (
                <ImagePlaque
                  priorite="low"
                  cachee
                  illustration={fermee(s.etat) ? fondSeul(couvertures[s.id]) : couvertures[s.id]}
                />
              )}
              {fermee(s.etat) ? (
                <span className="fx-station-repere">
                  <Lock strokeWidth={2.25} />
                </span>
              ) : null}
            </span>
            <span className="fx-station-corps">
              <span className="fx-station-numero">
                {COPY['rail.module'].replace('{n}', () => String(s.numero))}
                {s.etat === 'courant' ? (
                  <>
                    {' '}
                    <span className="fx-ici">{COPY['rail.ici']}</span>
                  </>
                ) : null}
              </span>
              <span className="fx-station-nom">{s.nom}</span>
              {s.promesse ? <span className="fx-station-promesse">{s.promesse}</span> : null}
              <span className="fx-station-meta">
                <span className="fx-chiffre">{s.meta}</span>
                <EtapesDeStation etapes={s.etapes} />
                {s.etat === 'fait' ? <span>{COPY['rail.franchi']}</span> : null}
              </span>
              {s.etat === 'plus-tard' ? <span className="fx-lu">{FERME}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The progress of the module, the head of its list of steps: its count in words, then one segment per step
 * across the column. A drawing, never a control ; no ring (at zero it read as a loading).
 */
export function ProgressionModule({ etapes }: { etapes: EtapesStation }) {
  if (etapes.total === 0) return null;
  return (
    <div className="fx-progression">
      <p className="fx-progression-texte fx-chiffre">{compteEtapes(etapes)}</p>
      <Segments etats={etatsDesCases(etapes)} />
    </div>
  );
}

const ETAT_ETAPE: Readonly<Record<EtapeVue['etat'], string | null>> = {
  faite: COPY['etape.faite'],
  ouverte: COPY['etape.ouverte'],
  fermee: null,
};

/**
 * The steps of the module, a line of time: the video first, then the written course. A step is a link only when
 * the view gives it an address (`href`: the card step, open or done, of his module): its name becomes the link,
 * whose target stretches over the whole row ; every other step looks as before, not pressable (no ring of control, no
 * play triangle: its name says it), so no control is dead. The length of the video is said once, on its
 * poster, never again here.
 */
export function EtapesDuModuleVue({
  etapes,
  miniatures = [],
}: {
  etapes: readonly EtapeVue[];
  /** The thumbnails of the module's videos, small, in the line of the video step. */
  miniatures?: readonly CouvertureServie[];
}) {
  return (
    <ol className="fx-etapes">
      {etapes.map((e) => {
        const Icone = e.etat === 'faite' ? Check : e.etat === 'fermee' ? Lock : null;
        const etat = ETAT_ETAPE[e.etat];
        return (
          <li key={e.type} className="fx-etape" data-etat={e.etat}>
            <span className="fx-etape-repere" aria-hidden>
              {Icone ? <Icone strokeWidth={2.25} /> : null}
            </span>
            <span className="fx-etape-corps">
              {e.href ? (
                <Link href={e.href} className="fx-etape-nom fx-etape-lien">
                  {e.libelle}
                </Link>
              ) : (
                <span className="fx-etape-nom">{e.libelle}</span>
              )}
              {e.ouvreQuand ? <span className="fx-etape-meta">{e.ouvreQuand}</span> : null}
              {etat ? <span className="fx-etape-etat">{etat}</span> : null}
            </span>
            {e.type === 'video' && miniatures.length > 0 ? (
              <span className="fx-etape-miniatures" aria-hidden>
                {miniatures.map((m) => (
                  <span key={m.fond.clair} className="fx-etape-miniature">
                    <ImageIllustration illustration={m} />
                  </span>
                ))}
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
