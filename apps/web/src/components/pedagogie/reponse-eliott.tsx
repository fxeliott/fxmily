import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import {
  echangeDeLaCarte,
  reponsesRecues,
  type ReponseDEliott,
  type ReponseRecue,
} from '@/lib/pedagogie/reponse-eliott';
import { A_APPROUVER as MOTS } from '@/lib/pedagogie/reponse-eliott-mots';

import { AideDuTexteRange } from './aide-de-crise';
import { DemanderAEliott, MarquerLue } from './reponse-eliott-gestes';

/**
 * The owner's answers as the member meets them: under his own in the card, and a line on the home while one waits to be
 * read. Both are awaited by their page (`{await ReponseEliottCarte(...)}`), draw nothing while the setting is off, and
 * never fail it: a read that fails is reported, nothing is drawn.
 */

const ANCRE = 'reponse-d-eliott';
const FMT_JOUR = new Intl.DateTimeFormat('fr-FR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Europe/Paris',
});

async function sansPanne<T>(lire: () => Promise<T>, defaut: T): Promise<T> {
  try {
    return await lire();
  } catch (err) {
    rapporterErreur('formation.reponse-eliott', err);
    return defaut;
  }
}

/** His text, then the owner's under it, as text only. His words shown again bring their crisis help, above. */
function Mot({
  sienne,
  niveau,
  reponse,
  question,
  rafraichir,
}: Pick<ReponseRecue, 'sienne' | 'niveau'> & {
  reponse: ReponseDEliott;
  question?: string | undefined;
  rafraichir: boolean;
}) {
  return (
    <>
      <AideDuTexteRange niveau={niveau} />
      <div className="fx-eliott-sienne">
        {question ? <p className="fx-eliott-question">{question}</p> : null}
        <p className="fx-eliott-libelle">{MOTS['reponse.sienne']}</p>
        <p className="fx-eliott-texte">{sienne}</p>
      </div>
      <div className="fx-eliott-mot">
        <h2 className="fx-eliott-titre">{MOTS['reponse.titre']}</h2>
        {reponse.lue ? null : (
          <MarquerLue key={reponse.id} reponseId={reponse.id} rafraichir={rafraichir} />
        )}
        <p className="fx-eliott-texte">{reponse.texte}</p>
        <p className="fx-eliott-date">
          <time dateTime={reponse.le.toISOString()}>
            {MOTS[reponse.corrigee ? 'reponse.corrigee' : 'reponse.le'].replace('{date}', () =>
              FMT_JOUR.format(reponse.le),
            )}
          </time>
        </p>
      </div>
    </>
  );
}

/** At the end of a card he answered: the owner's answer, or the gesture that asks for it. */
export async function ReponseEliottCarte({
  userId,
  questionKey,
}: {
  userId: string;
  questionKey: string;
}) {
  const e = await sansPanne(() => echangeDeLaCarte(userId, questionKey), null);
  if (!e) return null;
  return (
    <section id={ANCRE} className="fx-eliott">
      {e.reponse ? (
        <Mot sienne={e.sienne} niveau={e.niveau} reponse={e.reponse} rafraichir />
      ) : (
        <>
          <AideDuTexteRange niveau={e.niveau} />
          <DemanderAEliott questionKey={questionKey} demandee={e.demandee} />
        </>
      )}
    </section>
  );
}

/**
 * On the home: one line per answer not read yet, to its card, or folded here when no card shows that text (the mirror,
 * the letter, a return of session). Read, the line is gone ; a text read here stays one quiet fold away.
 */
export async function ReponseEliottAccueil({ userId }: { userId: string }) {
  const recues = await sansPanne(() => reponsesRecues(userId), []);
  const neuves = recues.filter((r) => !r.reponse.lue);
  const relire = recues.filter((r) => r.reponse.lue && !r.lien);
  if (neuves.length + relire.length === 0) return null;
  const mot = (r: ReponseRecue) => (
    <Mot
      key={r.reponse.id}
      sienne={r.sienne}
      niveau={r.niveau}
      reponse={r.reponse}
      question={r.question}
      rafraichir={false}
    />
  );
  return (
    <section className="fx-eliott fx-eliott-accueil">
      {neuves.map((r) =>
        r.lien ? (
          <Link key={r.reponse.id} href={`${r.lien.href}#${ANCRE}`} className="fx-eliott-ligne">
            <span>
              <strong>{MOTS['reponse.titre']}</strong>
              <span className="fx-eliott-ou">{r.lien.titre}</span>
            </span>
            <ArrowRight aria-hidden="true" size={20} />
          </Link>
        ) : (
          <details key={r.reponse.id} className="fx-eliott-pli">
            <summary className="fx-eliott-ligne">
              <strong>{MOTS['reponse.titre']}</strong>
            </summary>
            {mot(r)}
          </details>
        ),
      )}
      {relire.length > 0 ? (
        <details className="fx-eliott-pli">
          <summary className="fx-eliott-relire">{MOTS['accueil.relire']}</summary>
          {relire.map(mot)}
        </details>
      ) : null}
    </section>
  );
}
