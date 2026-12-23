import { Check, Lock } from 'lucide-react';
import Link from 'next/link';

import { COPY } from '@/lib/pedagogie/copy';
import type { EtapesStation, EtapeVue, Station } from '@/lib/pedagogie/vue-parcours';

/**
 * The drawings of the formation home, from data only (`vue-parcours.ts`): the
 * path of the seven modules, the steps of one module and their progress. One drawing, three uses to come: this home,
 * the end of a module (his before and after) and his own view of the members ; so they take data,
 * never a state. A length is a label, never a bar ; a progress is one segment per step with its count in words
 * (the ring at zero read as a loading, the little squares as missing characters).
 */

const SEP = COPY['meta.separateur'];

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

/**
 * « Ton parcours »: the seven modules along the line of light, which stands up beside them (scene/lieu-de-la-ligne.ts draws
 * its points at the height of each name). One module says more at a time: a `details` of the browser, so it opens before the
 * page is alive and with no script ; his own is open first. A closed module says why, a module to come says it once, in the
 * line accepted for it. A station passed is « Franchi », never « Validé »: the next module opens without the previous one
 * validated (etats.ts), the word of the proof itself.
 */
export function ParcoursVue({
  stations,
  aVenir = {},
}: {
  stations: readonly Station[];
  /** The line that says the next video of a module (`videos-a-venir.ts`) ; none, nothing is drawn. */
  aVenir?: Readonly<Partial<Record<Station['id'], string>>>;
}) {
  const ouverte = stations.find((s) => s.etat === 'courant') ?? stations[0];
  return (
    <ol className="fx-ligne-route" aria-label={COPY['rail.titre']}>
      {stations.map((s) => (
        <li
          key={s.id}
          className="fx-ligne-station"
          data-etat={s.etat}
          aria-current={s.etat === 'courant' ? 'step' : undefined}
        >
          <details name="fx-parcours" open={s.id === ouverte?.id}>
            <summary className="fx-ligne-station-nom" data-ligne-station={s.etat}>
              <span className="fx-ligne-station-numero" aria-hidden="true">
                {s.numero}
              </span>
              <span className="fx-lu">
                {COPY['rail.module'].replace('{n}', () => String(s.numero))}{' '}
              </span>
              {s.nom}
            </summary>
            <div className="fx-ligne-station-corps">
              <MetaDeStation station={s} aVenir={aVenir[s.id] !== undefined} />
              {s.promesse ? <p>{s.promesse}</p> : null}
              {s.etat === 'plus-tard' ? <p>{FERME}</p> : null}
              {s.etat === 'a-venir' ? <p>{COPY['etat-ecran.module-a-venir.texte']}</p> : null}
              {aVenir[s.id] ? <p className="fx-ligne-station-a-venir">{aVenir[s.id]}</p> : null}
            </div>
          </details>
        </li>
      ))}
    </ol>
  );
}

/** « Tu es ici · 19 min · 0 sur 5 étapes », « Franchi · 38 min » ; nothing for a module to come, whose sentence says it. */
function MetaDeStation({ station: s, aVenir }: { station: Station; aVenir: boolean }) {
  if (s.etat === 'a-venir') return null;
  const ou =
    s.etat === 'courant' ? COPY['rail.ici'] : s.etat === 'fait' ? COPY['rail.franchi'] : '';
  // The line of an open module without a video says « vidéo à venir »: the one below says which.
  const duree = aVenir && s.dureeSec === null ? '' : s.meta;
  const reste = [duree, s.etapes.total > 0 && s.etat === 'courant' ? compteEtapes(s.etapes) : '']
    .filter(Boolean)
    .join(SEP);
  return (
    <p className="fx-ligne-station-meta fx-chiffre">
      {ou ? <span className="fx-ici">{ou}</span> : null}
      {ou && reste ? SEP : null}
      {reste}
    </p>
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
 * play triangle: its name says it), so no control is dead. The same steps as the line of light, all of them in words.
 * A step whose screen is this very page (`#…`) is no link here: the list stands in a sheet over that screen, so the
 * address would change and nothing move ; its gesture is right under the sheet, there when he closes it.
 */
export function EtapesDuModuleVue({ etapes }: { etapes: readonly EtapeVue[] }) {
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
              {e.href && !e.href.startsWith('#') ? (
                <Link href={e.href} className="fx-etape-nom fx-etape-lien">
                  {e.libelle}
                </Link>
              ) : (
                <span className="fx-etape-nom">{e.libelle}</span>
              )}
              {e.ouvreQuand ? <span className="fx-etape-meta">{e.ouvreQuand}</span> : null}
              {etat ? <span className="fx-etape-etat">{etat}</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
