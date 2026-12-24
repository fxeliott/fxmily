import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { refusDuMembre, type RefusDuMembre } from '@/lib/pedagogie/refus';
import { A_APPROUVER as MOTS } from '@/lib/pedagogie/refus-mots';

import { NoterUnRefus } from './refus-gestes';

/**
 * « J'ai dit non », on the home of the formation: a trade let go leaves no trace in a journal of trades, here it does, in
 * one touch. Awaited by its page (`{await RefusAccueil(...)}`): it draws nothing while the setting is off or before the
 * card « Dire non » is done, and never fails the page. Under the gates, his last seven days in one line: a number, never
 * a praise nor a goal, for refusing everything is not knowing how to trade.
 */
export async function RefusAccueil({ userId }: { userId: string }) {
  let vus: RefusDuMembre | null;
  try {
    vus = await refusDuMembre(userId);
  } catch (err) {
    rapporterErreur('formation.refus', err);
    return null;
  }
  if (!vus) return null;
  return (
    <section className="fx-bloc fx-refus" aria-labelledby="refus-titre">
      <div className="fx-bloc-tete">
        <h2 id="refus-titre" className="fx-h2">
          {MOTS.titre}
        </h2>
        <p id="refus-aide">{MOTS.aide}</p>
      </div>
      <NoterUnRefus recentes={vus.paires} />
      {vus.sept > 0 ? <p>{MOTS.sept.replace('{n}', String(vus.sept))}</p> : null}
    </section>
  );
}
