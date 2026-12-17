import { ApparitionAuDefilement } from '@/components/pedagogie/apparition-au-defilement';
import { LigneDeChoix } from '@/components/pedagogie/tes-choix';
import type { VerdictObjectif } from '@/lib/pedagogie/controle';
import { COPY } from '@/lib/pedagogie/copy';
import type { EvaluationVue } from '@/lib/pedagogie/fin-du-module';

/** The two titles share their first words: cut at their comma, the title once, then the name of each column. */
const [TITRE, SELON_TOI] = COPY['miroir.auto-evaluation'].split(', ');
const SELON_REPONSES = COPY['controle.titre'].split(', ')[1];

/**
 * What he can do, its own section between the corrected test and the mirror, so the mirror stays « sans
 * note ». One line per objective, once: what he said of it (« selon toi ») beside what his answers say (« Acquis » or
 * « Pas encore »), never a number ; an objective he never assessed says so. The check not read: his self-assessment
 * alone, never lost with it. Under it, the existing sentence of his reviews: active, or stopped with the one touch that
 * takes them back (« Tes choix »).
 * Nothing of either: no section. A server component (the touch is a form of the server).
 */
export function ControleDuModule({
  verdicts,
  evaluations,
  revisionsActives,
}: {
  verdicts: readonly Pick<VerdictObjectif, 'id' | 'texte' | 'etat'>[];
  evaluations: readonly EvaluationVue[];
  revisionsActives: boolean;
}) {
  const lignes =
    verdicts.length > 0
      ? verdicts
      : evaluations.map((e) => ({ id: e.id, texte: e.objectif, etat: null }));
  if (lignes.length === 0) return null;
  return (
    <section className="fx-controle" aria-labelledby="controle-titre">
      <h2 id="controle-titre" className="fx-h2">
        {TITRE}
      </h2>
      <ul className="fx-controle-lignes">
        {lignes.map((l) => {
          const selonToi = evaluations.find((e) => e.id === l.id)?.etat ?? null;
          return (
            <li key={l.id} className="fx-controle-ligne">
              <span>{l.texte}</span>{' '}
              <dl className="fx-controle-etats">
                <dt className="fx-surtitre">{SELON_TOI}</dt>{' '}
                <dd data-etat={selonToi ?? 'absent'}>
                  {selonToi ? COPY[`carte.auto-eval.${selonToi}`] : COPY['miroir.absent']}
                </dd>{' '}
                {l.etat ? (
                  <>
                    <dt className="fx-surtitre">{SELON_REPONSES}</dt>{' '}
                    <dd data-etat={l.etat}>
                      {COPY[l.etat === 'acquis' ? 'controle.acquis' : 'carte.auto-eval.pas-encore']}
                    </dd>
                  </>
                ) : null}
              </dl>
            </li>
          );
        })}
      </ul>
      {revisionsActives ? (
        <p className="fx-controle-revisions">{COPY['choix.revisions.actives']}</p>
      ) : (
        <ul className="fx-choix-lignes">
          <LigneDeChoix champ="revisions" arrete />
        </ul>
      )}
      {/* The peak of the end: its lines lit one after the other as it comes into view ; it draws nothing. */}
      <ApparitionAuDefilement cible="controle-titre" />
    </section>
  );
}
