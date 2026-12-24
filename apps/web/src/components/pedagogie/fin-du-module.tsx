'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import {
  deposerLettreAction,
  deposerSiAlorsAction,
  type ResultatFormation,
} from '@/app/(pedagogie)/formation/actions';
import { useCleBrouillon } from '@/components/pedagogie/brouillon-onglet';
import {
  BlocQuestionLibre,
  type EnvoyerReponse,
} from '@/components/pedagogie/carte/bloc-question-libre';
import { issueDeLEnvoi } from '@/components/pedagogie/carte/envoi';
import { RepliSchema } from '@/components/pedagogie/carte/schemas/commun';
import {
  EcranRetenu,
  ecrireRetenu,
  useRetenue,
  type Retenue,
} from '@/components/pedagogie/ecran-retenu';
import { AideDuTexteRange } from '@/components/pedagogie/aide-de-crise';
import { aideALEcran, armerFilet } from '@/components/pedagogie/filet-ecran';
import { ApparitionAuDefilement } from '@/components/pedagogie/apparition-au-defilement';
import {
  DejaGarde,
  EcranDeLaFin,
  useLettreEnScene,
  useSiAlorsEnScene,
} from '@/components/pedagogie/fin-en-scene';
import { MomentFort } from '@/components/pedagogie/moment-fort';
import { SignatureFx } from '@/components/pedagogie/signature-fx';
import { ATTENTE_CORRECTIONS_MS } from '@/components/pedagogie/test-de-notion';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import type { Miroir, MotsDates, Palier } from '@/lib/pedagogie/fin-du-module';
import type { DerouleEcrit } from '@/lib/pedagogie/deroule';
import type { CouvertureServie } from '@/lib/pedagogie/illustrations';

/** The test and its corrections live in their own file ; the page of the end keeps one door. */
export {
  ATTENTE_CORRECTIONS_MS,
  CorrectionsDuTest,
  TestDeNotion,
  type CorrectionDuTest,
} from '@/components/pedagogie/test-de-notion';

/**
 * The safety net of the mirror (chromium 1440x900: his letter stored, « Franchi », and 30 s later
 * the mirror still waited for it, no full button ; a soft navigation or a reload got out of it). The action revalidates
 * and the server's mirror comes back with its result ; reading the code found nothing in the app that holds that
 * update. Still waiting for THIS exercise after the wait: one reload, and the server renders what it stored. The
 * predicate reads what the server last said (`data-attend`), never « still mounted »: the held screen keeps the field
 * mounted after a success, it would reload at every letter. Never armed on an answer that came back with a crisis
 * level, and never while the help is on the page (an earlier try showed it, this one was stored): the crisis help lives
 * in the state of this page only, a reload would take it away.
 */
function useFiletDuMiroir(moi: 'si-alors' | 'lettre') {
  const filet = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => filet.current?.(), []);
  return () => {
    filet.current?.();
    filet.current = armerFilet(
      () =>
        !aideALEcran() && document.querySelector('.fx-miroir')?.getAttribute('data-attend') === moi,
      ATTENTE_CORRECTIONS_MS,
    );
  };
}

/**
 * One send of the mirror, his sentence or his letter. Held before the write (the mirror it revalidates shows the stored
 * sentence, no longer this field) ; its outcome told to the room, then to its field. Already stored by another tab, or by a
 * send whose answer was lost, is an outcome like the others: the same words would be refused for ever.
 */
function envoiDuMiroir(
  retenue: Retenue | null,
  salle: Pick<ReturnType<typeof useLettreEnScene>, 'enVol' | 'gardee'>,
  quand: { readonly alerte: () => void; readonly range: () => void },
  deposer: (texte: string, deroule: DerouleEcrit | undefined) => Promise<ResultatFormation>,
): EnvoyerReponse {
  return async (texte, _lien, deroule) => {
    salle.enVol(true);
    try {
      return await ecrireRetenu(retenue, async () => {
        const r = await deposer(texte, deroule);
        if (r.crisisLevel) quand.alerte();
        else if (r.ok) quand.range();
        if (r.crisisLevel) salle.gardee('aide');
        else if (r.ok) salle.gardee('gardee');
        else if (r.error === 'already_answered') salle.gardee('deja');
        return issueDeLEnvoi(r);
      });
    } finally {
      salle.enVol(false);
    }
  };
}

/** His sentence « si... alors », a free answer in the field of the card screen (crisis help on every outcome). */
function SiAlors({
  module,
  enonce,
  enonceVu,
  alerte,
  affichage,
}: {
  module: string;
  enonce: string;
  enonceVu: string;
  /** Called when the answer comes back with a crisis level (the mirror then hides « Seul »). */
  alerte: () => void;
  /** The token the server signed when it served this field: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const retenue = useRetenue();
  const armerSiAlors = useFiletDuMiroir('si-alors');
  const id = `${module}:si-alors`;
  const enScene = useSiAlorsEnScene(useCleBrouillon('fx-carte-brouillon', id));
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jetonPhrase] = useState(affichage);
  const envoyer = envoiDuMiroir(
    retenue,
    enScene,
    { alerte, range: armerSiAlors },
    (reponse, deroule) =>
      deposerSiAlorsAction({
        module,
        enonceVu,
        reponse,
        deroule,
        ...(jetonPhrase ? { affichage: jetonPhrase } : {}),
      }),
  );
  return (
    <>
      {enScene.avant}
      <div className="fx-fin-champ" data-etape={enScene.etape ?? undefined}>
        <BlocQuestionLibre
          key={enScene.version}
          id={id}
          consigne={enonce}
          videoId={null}
          envoyer={envoyer}
        />
      </div>
      {enScene.apres}
    </>
  );
}

/** His letter: an optional free line, the same field and the same crisis help ; once kept, never shown again. */
function Lettre({
  module,
  enonce,
  enonceVu,
  alerte,
  affichage,
}: {
  module: string;
  enonce: string;
  enonceVu: string;
  /** Called when the answer comes back with a crisis level (the mirror then hides « Seul »). */
  alerte: () => void;
  /** The token the server signed when it served this field: sent back as is, never read here. */
  affichage?: string | undefined;
}) {
  const retenue = useRetenue();
  const armerLettre = useFiletDuMiroir('lettre');
  const id = `${module}:lettre`;
  const enScene = useLettreEnScene(useCleBrouillon('fx-carte-brouillon', id));
  // The token of the page that first served this field. Every action revalidates the page and the
  // server signs again what is still on screen: a later token would date the field from the last action.
  const [jetonLettre] = useState(affichage);
  const envoyer = envoiDuMiroir(
    retenue,
    enScene,
    { alerte, range: armerLettre },
    (reponse, deroule) =>
      deposerLettreAction({
        module,
        enonceVu,
        reponse,
        deroule,
        ...(jetonLettre ? { affichage: jetonLettre } : {}),
      }),
  );
  return (
    <>
      {enScene.avant}
      <div
        className="fx-fin-champ"
        data-etape={enScene.issue ?? undefined}
        onInput={(e) => enScene.surSaisie((e.target as HTMLTextAreaElement).value)}
      >
        <BlocQuestionLibre
          key={enScene.version}
          id={id}
          consigne={enonce}
          videoId={null}
          envoyer={envoyer}
        />
      </div>
      {enScene.apres}
    </>
  );
}

/**
 * Words of his given back, under their title or else their date. The question they answer stands above them ; the
 * instruction of a card gives orders he has nothing to do with here, so it waits folded under his words.
 */
function MotsRendus({
  mots,
  titre,
  children,
}: {
  mots: MotsDates;
  titre?: string;
  children?: ReactNode;
}) {
  const question = <p className="fx-question-libelle">{typographier(mots.question)}</p>;
  return (
    <>
      <h3 className="fx-surtitre">{titre ?? mots.quand}</h3>
      {titre ? <p className="fx-question-libelle">{mots.quand}</p> : null}
      {mots.consigne ? null : question}
      <p className="fx-miroir-reponse">{mots.reponse}</p>
      {children}
      {mots.consigne ? (
        <RepliSchema
          ouvrir={COPY['etape.type.question-libre']}
          fermer={COPY['etape.type.question-libre']}
        >
          {question}
        </RepliSchema>
      ) : null}
    </>
  );
}

/**
 * The test of card 8 come back at a level: his words of then with the link of his chart, then what he wrote at each
 * level since, the one of this module last. Side by side, each dated, without a verdict nor a comparison. The title of
 * the test names his words of card 8 alone: he does not take the test again, and without an account his first replay is
 * read on the paused video, not on his chart. An odd count leaves the last side alone on its row: it takes the plate.
 */
function PalierDuTest({ palier: p }: { palier: Palier }) {
  const depuis = [...p.entre, ...(p.duJour ? [p.duJour] : [])];
  const classe = (rang: number) =>
    rang === depuis.length && rang % 2 === 0 ? 'fx-miroir-cote fx-miroir-rappel' : 'fx-miroir-cote';
  return (
    <EcranDeLaFin
      nom="palier"
      className="fx-miroir-paire"
      data-ordre="palier"
      vue={{ quoi: 'miroir' }}
      titre={COPY['miroir.titre']}
    >
      <div className={classe(0)} data-cote="avant">
        <MotsRendus mots={p.alors} titre={COPY['miroir.rappel.titre']}>
          {p.lien ? (
            <a className="fx-miroir-lien" href={p.lien} target="_blank" rel="noopener noreferrer">
              {COPY['carte.lien.question']}
              <span className="sr-only"> {COPY['graphique.credit.onglet']}</span>
            </a>
          ) : null}
        </MotsRendus>
      </div>
      {depuis.map((mots, i) => (
        <div
          key={mots.quand}
          className={classe(i + 1)}
          data-cote={mots === p.duJour ? 'apres' : 'entre'}
        >
          <MotsRendus mots={mots} />
        </div>
      ))}
    </EcranDeLaFin>
  );
}

/**
 * The mirror at the end of a module, in his order: first,
 * large, his answer « avant » beside his answer « après » ; then his sentence « si... alors » ; then « la suite », a link to
 * the next module, without any date. His self-assessment is read once, beside the check (`ControleDuModule`), so the
 * mirror stays without a note nor a verdict. Never « 100 % », « terminé », a badge
 * nor a countdown ; a datum he never stored is said absent. One component for every module. Module 1 (product choice):
 * beside his before and after, his answer to card 8 (« Le pic ») ; after « si... alors », his letter. Before all of it,
 * what module 1 promised to give back: his letter where the formation ends, then the test of card 8 at each level.
 */
export function MiroirDuModule({
  module,
  miroir,
  siAlors,
  lettre,
  suite,
  arrive = null,
  illustration = null,
}: {
  module: string;
  miroir: Miroir;
  /** The statement of the sentence and its fingerprint, from the server. */
  siAlors: {
    readonly enonce: string;
    readonly enonceVu: string;
    readonly affichage?: string | undefined;
  };
  /** The statement of his letter and its fingerprint, from the server. */
  lettre: {
    readonly enonce: string;
    readonly enonceVu: string;
    readonly affichage?: string | undefined;
  };
  /** The address of the next module ; null: no link. */
  suite: string | null;
  /** The number of the next module while it is not published: the way back to the formation, and the line that says it comes. */
  arrive?: number | null;
  /** The mirror's illustration (its two pages, before and after), whole ; null without it. */
  illustration?: CouvertureServie | null | undefined;
}) {
  const titre = useId();
  // An answer of this visit (his sentence, his letter) came back with a crisis level: the crisis help
  // shows, and no invitation to trade alone shows with it, whatever the server read in the stored text (cleaned, it may
  // no longer read as a crisis).
  const [alerte, setAlerte] = useState(false);
  // A text of distress he had stored before this visit: its help keeps its place above it, whatever he sends below.
  const [aideDejaLa] = useState(miroir.niveau !== null);
  const signaler = () => setAlerte(true);
  const paire = (cle: 'miroir.avant' | 'miroir.apres', reponse: string | null) => (
    <div className="fx-miroir-cote" data-cote={cle === 'miroir.avant' ? 'avant' : 'apres'}>
      <h3 className="fx-surtitre">{COPY[cle]}</h3>
      <p className="fx-miroir-reponse">{reponse ?? COPY['miroir.absent']}</p>
    </div>
  );
  const question = miroir.avant?.question ?? miroir.apres?.question ?? null;
  // One full button at each state, read from what the server stored: the first exercise still to
  // do keeps it, the next one and « La suite » are calm (the sheet, under the mirror alone, reads `data-attend`) ;
  // « La suite » is full once nothing waits. Both exercises stay in sight and reachable.
  const attend = !miroir.siAlors ? 'si-alors' : miroir.lettre === 'a-ecrire' ? 'lettre' : 'rien';
  return (
    <section className="fx-miroir" data-attend={attend} aria-labelledby={titre}>
      {/* The last thing of the module opens on his logo, revealed once along its slope. */}
      <SignatureFx revelation />
      <h2 id={titre} className="fx-h2">
        {COPY['miroir.titre']}
      </h2>
      {/* The image of the pair below it, his « avant » and his « après », without a mark. */}
      {illustration ? <MomentFort nom="miroir" illustration={illustration} priorite="low" /> : null}
      {/* His stored words of distress, shown again below ; for words of this visit alone, the help of their field. */}
      {alerte && !aideDejaLa ? null : <AideDuTexteRange niveau={miroir.niveau} />}
      {miroir.lettreRendue ? (
        <EcranDeLaFin
          nom="lettre-rendue"
          className="fx-miroir-lettre"
          data-ordre="lettre"
          vue={{ quoi: 'envoyee' }}
          titre={COPY['miroir.lettre.titre']}
        >
          <h3 className="fx-surtitre">{COPY['miroir.lettre.titre']}</h3>
          <p className="fx-question-libelle">{miroir.lettreRendue.quand}</p>
          <p className="fx-miroir-reponse">{miroir.lettreRendue.texte}</p>
        </EcranDeLaFin>
      ) : null}
      {miroir.palier ? <PalierDuTest palier={miroir.palier} /> : null}
      <EcranDeLaFin
        nom="miroir"
        className="fx-miroir-paire"
        data-ordre="1"
        vue={{ quoi: 'miroir' }}
        titre={COPY['miroir.titre']}
      >
        {question ? <p className="fx-question-libelle">{question}</p> : null}
        {paire('miroir.avant', miroir.avant?.reponse ?? null)}
        {paire('miroir.apres', miroir.apres?.reponse ?? null)}
        {miroir.rappel ? (
          <div className="fx-miroir-cote fx-miroir-rappel">
            <h3 className="fx-surtitre">{COPY['miroir.rappel.titre']}</h3>
            <p className="fx-miroir-reponse">{miroir.rappel}</p>
          </div>
        ) : null}
      </EcranDeLaFin>
      <EcranDeLaFin nom="si-alors" className="fx-miroir-si-alors" data-ordre="2" sansPied>
        <h3 className="fx-surtitre">{COPY['miroir.si-alors.titre']}</h3>
        <EcranRetenu
          repli={
            miroir.siAlors ? (
              <DejaGarde
                ecran="si-alors"
                vue={{ quoi: 'tient' }}
                titre={COPY['miroir.si-alors.titre']}
              >
                <p className="fx-miroir-reponse">{miroir.siAlors}</p>
              </DejaGarde>
            ) : null
          }
        >
          {miroir.siAlors ? null : (
            <SiAlors
              module={module}
              enonce={siAlors.enonce}
              enonceVu={siAlors.enonceVu}
              alerte={signaler}
              affichage={siAlors.affichage}
            />
          )}
        </EcranRetenu>
        {/* Product decision: an invitation, never an order ; the server says when (`Miroir.seul`:
            module 1, his sentence kept, never a sentence that reads as a crisis). */}
        {miroir.seul && !alerte ? (
          <p className="fx-miroir-seul">{COPY['miroir.si-alors.seul']}</p>
        ) : null}
      </EcranDeLaFin>
      {miroir.lettre ? (
        <EcranDeLaFin
          nom="lettre"
          className="fx-miroir-lettre"
          data-ordre="3"
          titre={COPY['miroir.lettre.titre']}
          sansPied
        >
          <h3 className="fx-surtitre">{COPY['miroir.lettre.titre']}</h3>
          <EcranRetenu
            repli={
              <DejaGarde ecran="lettre" vue={{ quoi: 'envoyee' }}>
                <p className="fx-miroir-reponse">{COPY['miroir.lettre.gardee']}</p>
              </DejaGarde>
            }
          >
            {miroir.lettre === 'a-ecrire' ? (
              <>
                <p>{COPY['miroir.lettre.aide']}</p>
                <Lettre
                  module={module}
                  enonce={lettre.enonce}
                  enonceVu={lettre.enonceVu}
                  alerte={signaler}
                  affichage={lettre.affichage}
                />
              </>
            ) : null}
          </EcranRetenu>
        </EcranDeLaFin>
      ) : null}
      {suite ? (
        <p data-ordre={miroir.lettre ? '4' : '3'}>
          {arrive === null ? null : (
            <span className="fx-miroir-arrive">
              {COPY['miroir.module-arrive'].replace('{n}', () => String(arrive))}
            </span>
          )}
          <Link href={suite} className={attend === 'rien' ? 'fx-btn' : 'fx-btn fx-btn-calme'}>
            {arrive === null ? COPY['miroir.suite'] : COPY['miroir.retour-formation']}
          </Link>
        </p>
      ) : null}
      {/* After a breath as it comes into view, its title and its parts enter ; the logo and the image keep their own
          reveal. It draws nothing. */}
      <ApparitionAuDefilement cible={titre} />
    </section>
  );
}
