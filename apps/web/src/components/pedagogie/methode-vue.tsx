import {
  BookOpen,
  ClipboardCheck,
  NotebookPen,
  PenLine,
  Target,
  Video,
  type LucideIcon,
} from 'lucide-react';

import { COPY } from '@/lib/pedagogie/copy';
import {
  chainePubliee,
  numeroAffiche,
  PUBLICATION,
  type Publication,
  type TypeEtape,
} from '@/lib/pedagogie/parcours';
import type { Methode } from '@/lib/pedagogie/vue-parcours';

/** The sign of each kind of step (never a play triangle: a node of the drawing is not a control). */
const ICONE: Readonly<Record<TypeEtape, LucideIcon>> = {
  video: Video,
  carte: BookOpen,
  'auto-evaluation': ClipboardCheck,
  'question-libre': PenLine,
  'test-de-notion': Target,
  'compte-rendu': NotebookPen,
};

/** A French list of numbers: « 4 », « 4 et 5 », « 3, 4 et 5 ». */
function enListe(nombres: readonly number[]): string {
  if (nombres.length < 2) return nombres.join('');
  return COPY['liste.et']
    .replace('{a}', () => nombres.slice(0, -1).join(', '))
    .replace('{b}', () => String(nombres[nombres.length - 1]));
}

/**
 * The open modules whose chain has no video, by their number: « Chaque module, le même chemin »
 * draws the path of the modules with a video ; the module opened without one (product decision) is named
 * under the drawing, read from the chain itself, never typed.
 */
export function modulesSansVideo(p: Publication = PUBLICATION): number[] {
  return chainePubliee(p)
    .filter((m) => !m.etapes.some((e) => e.type === 'video'))
    .map((m) => numeroAffiche(m.id));
}

/**
 * « Chaque module, le même chemin »: the steps every module with a video shares, as nodes linked
 * in their order, drawn from the data (`methodeDuParcours`) ; its notes name the modules that add a report and the
 * modules without a video. A drawing, never a control: no node is pressable.
 */
export function MethodeVue({ methode }: { methode: Methode }) {
  const sansVideo = modulesSansVideo();
  const cleSansVideo =
    sansVideo.length > 1 ? 'methode.sans-video.plusieurs' : 'methode.sans-video.un';
  const noteSansVideo = COPY[cleSansVideo].replace('{liste}', () => enListe(sansVideo));
  return (
    <section className="fx-bloc fx-methode" aria-labelledby="methode-titre">
      <h2 id="methode-titre" className="fx-h2">
        {COPY['methode.titre']}
      </h2>
      <ol className="fx-methode-chemin">
        {methode.etapes.map((e, i) => {
          const Icone = ICONE[e.type];
          return (
            <li key={e.type} className="fx-methode-noeud">
              {/* Style A: a numbered list ; the number is seen, the <ol> already says the order. */}
              <span className="fx-methode-numero" aria-hidden>
                {String(i + 1).padStart(2, '0')}
              </span>
              <span className="fx-methode-repere" aria-hidden>
                <Icone strokeWidth={2} />
              </span>
              <span className="fx-methode-nom">{e.libelle}</span>
            </li>
          );
        })}
      </ol>
      {methode.avecCompteRendu.length > 0 || sansVideo.length > 0 ? (
        <div className="fx-methode-notes">
          {methode.avecCompteRendu.length > 0 ? (
            <p className="fx-methode-note">
              {COPY['methode.note'].replace('{liste}', () => enListe(methode.avecCompteRendu))}
            </p>
          ) : null}
          {sansVideo.length > 0 ? <p className="fx-methode-note">{noteSansVideo}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
