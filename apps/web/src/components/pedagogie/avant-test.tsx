'use client';

import { useEffect, useId, useRef, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';

import { deposerAvantTestAction } from '@/app/(pedagogie)/formation/avant-test-actions';
import { useEstPlein, useSignalerAvantTest } from '@/components/pedagogie/affiche-video';
import { Demande, Mots, useFil, useMoment, useSalle } from '@/components/pedagogie/salle-avant';
import type { AvantTestAPoser, LigneAvantApres } from '@/lib/pedagogie/avant-test';
import { COPY, typographier } from '@/lib/pedagogie/copy';
import { recitEtDemande } from '@/lib/pedagogie/enonce-en-salle';
import { ordreMontre } from '@/lib/pedagogie/melange-options';
import { MODULES, type ModuleId } from '@/lib/pedagogie/parcours';

import { ecrireRetenu, useRetenue } from './ecran-retenu';

/** The first module asks before anything was taught: the one word of the trade its questions lean on, said in ten words. */
const DIT_STOP = /\bstop\b/i;

/**
 * « D'où tu pars », before the video: the questions of the before-test one at a time, no note, no correction. Any answer
 * of the server moves on: a choice already kept (another tab) or a failure is never an error on screen, and a question
 * nothing kept comes back on a later visit. Never in the way: « Passer » leaves the block, the video stays below.
 * The list is frozen at mount: the action revalidates the page, which then hands the list without the questions
 * answered, and an index into that shorter list would skip one question in two. The closing sentence says « noted »
 * only when the server kept at least one choice ; otherwise the block closes, claiming nothing.
 * Its write goes through the boundary of the page (`EcranRetenu`): after the last choice the revalidated page serves no
 * before-test, and the block stays, its closing sentence with it, until he leaves the page.
 * In the module's page the block says what it is and « Commencer » opens the room (salle-avant.tsx), where each answer
 * lands on the floor ; after the last one the screen opens on the video. Alone, its question stands in the block.
 */
export function AvantTest({ module, avantTest }: { module: ModuleId; avantTest: AvantTestAPoser }) {
  const [questions] = useState(() => avantTest.questions);
  const [rang, setRang] = useState(0);
  const [passe, setPasse] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [pris, setPris] = useState<number | null>(null);
  const [garde, setGarde] = useState(false);
  const gardee = useRef(false);
  const retenue = useRetenue();
  const salle = useSalle();
  const enonce = useId();
  const q = questions[rang];
  const { total } = avantTest;
  const compteur = q
    ? COPY['avant-test.compteur']
        .replace('{n}', () => String(q.n))
        .replace('{total}', () => String(total))
    : '';
  /** Begun, on this page or before it was read again: the server then serves the rest alone, its first one bears its number. */
  const entame = q !== undefined && q.n > 1;
  const reste = Boolean(q) && !passe;
  const enSalle = salle?.vue === 'avant' && reste;
  useSignalerAvantTest(reste);
  const plein = useEstPlein('avant-test', false);
  useFil(enSalle && q ? { faits: q.n - 1, total, ou: compteur } : null);
  useMoment(enSalle && q ? 'avant' : null, { pas: q ? (q.n - 1) / Math.max(1, total - 1) : 0 });
  // The page stops serving the questions (all answered in another tab): the room goes on to the video, never empty.
  const suite = useRef<() => void>(() => undefined);
  useEffect(() => {
    suite.current = () => salle?.aller('video', { depuis: 'avant' });
  });
  useEffect(() => () => suite.current(), []);
  if (passe || (!q && !garde)) return null;
  const choisir = async (choix: number, e: MouseEvent<HTMLButtonElement>) => {
    if (!q || envoi) return;
    setEnvoi(true);
    setPris(choix);
    const b = e.currentTarget.getBoundingClientRect();
    const geste = salle?.lieu?.depose(
      q.n - 1,
      { ecart: choix - (q.item.options.length - 1) / 2, total },
      e.detail > 0 ? [e.clientX, e.clientY] : [b.left + 30, b.top + b.height / 2],
    );
    try {
      const r = await ecrireRetenu(retenue, () =>
        deposerAvantTestAction({
          module,
          itemId: q.item.id,
          enonceVu: q.enonceVu,
          choix,
        }),
      );
      if (r?.ok === true) {
        gardee.current = true;
        setGarde(true);
      }
    } catch {
      // Never in the way: the question comes back on a later visit, nothing was kept.
    }
    // The next question waits for the light to land, never the other way round: a slow drawing loses no answer.
    await geste;
    setEnvoi(false);
    setPris(null);
    setRang((n) => n + 1);
    if (rang + 1 >= questions.length)
      salle?.aller('video', { depuis: 'avant', note: gardee.current });
  };
  const passer = () => {
    setPasse(true);
    salle?.aller('video', { depuis: 'avant' });
  };
  const options = q ? ordreMontre(q.item.options, q.item.melange) : [];
  const { recit, demande } = recitEtDemande(q?.item.enonce ?? '');
  const premierStop =
    module === MODULES[0] && questions.findIndex((x) => DIT_STOP.test(x.item.enonce)) === rang;
  return (
    <section className="fx-bloc fx-avant-test" aria-labelledby="avant-test-titre">
      <p className="fx-surtitre">{COPY['avant-test.surtitre']}</p>
      <h2 id="avant-test-titre" className="fx-h2">
        {COPY['avant-test.titre']}
      </h2>
      {!q ? (
        <p role="status">{COPY['avant-test.fin']}</p>
      ) : (
        <>
          <p>{COPY['avant-test.texte']}</p>
          {salle ? (
            <>
              {entame ? <p className="fx-avant-test-compteur">{compteur}</p> : null}
              <button
                type="button"
                className={plein ? 'fx-btn' : 'fx-btn fx-btn-calme'}
                onClick={() => salle.aller('avant')}
              >
                {COPY[entame ? 'etape.continuer' : 'entree.commencer']}
              </button>
            </>
          ) : (
            <fieldset className="fx-avant-test-question" disabled={envoi}>
              <legend>
                <span className="fx-avant-test-compteur">{compteur}</span>{' '}
                <span className="fx-avant-test-enonce">{q.item.enonce}</span>
              </legend>
              {/* Drawn as the choices of the end test, « Passer » as the calm button of the opening: one look. */}
              <div className="fx-porte-options">
                {options.map((i) => (
                  <button
                    key={i}
                    type="button"
                    className="fx-porte-option"
                    onClick={(e) => void choisir(i, e)}
                  >
                    {q.item.options[i]}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          <button type="button" className="fx-btn fx-btn-calme" onClick={passer}>
            {COPY['avant-test.passer']}
          </button>
        </>
      )}
      {enSalle && q && salle.corps
        ? createPortal(
            <Mots cle={`avant-${rang}`}>
              <div className="fx-scene-dits" role="group" aria-labelledby={enonce} key={rang}>
                <div className="fx-scene-tete">
                  <p id={enonce} className="fx-av-enonce" data-titre="">
                    <span className="fx-scene-hors">{`${compteur}. `}</span>
                    {recit ? <span className="fx-av-recit">{typographier(recit)}</span> : null}
                    <strong className="fx-av-demande">
                      <Demande texte={demande} />
                    </strong>
                  </p>
                  {premierStop ? <p className="fx-av-mot">{COPY['avant-test.mot.stop']}</p> : null}
                </div>
                <div className="fx-scene-suite">
                  <div
                    className="fx-scene-choix fx-av-choix"
                    data-pris={pris === null ? undefined : ''}
                  >
                    {options.map((i) => (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={pris === i}
                        aria-disabled={envoi || undefined}
                        onClick={(e) => void choisir(i, e)}
                      >
                        {typographier(q.item.options[i]!)}
                      </button>
                    ))}
                  </div>
                  <div className="fx-scene-actions fx-av-seul">
                    <button type="button" className="fx-scene-plus" onClick={passer}>
                      {COPY['avant-test.passer']}
                    </button>
                  </div>
                </div>
              </div>
            </Mots>,
            salle.corps,
          )
        : null}
    </section>
  );
}

/**
 * « Ton avant, ton après », at the end of the module: for each question with a choice before and an answer at his last
 * test, both, each marked as the bank served judges it now. Nothing drawn without a line. Drawn as the screens beside
 * it: each question a line of the corrections, his « avant » beside his « après » as the two sides of the
 * mirror, each answer under the corrections' own mark (a check for a right one, a ring otherwise, never colour alone).
 */
export function AvantApres({ lignes }: { lignes: readonly LigneAvantApres[] }) {
  if (lignes.length === 0) return null;
  const cote = (nom: 'avant' | 'apres', reponse: string, juste: boolean) => (
    <div data-cote={nom}>
      <dt>{nom === 'avant' ? COPY['avant-apres.avant'] : COPY['avant-apres.apres']}</dt>
      <dd data-reussie={juste ? 'oui' : 'non'}>
        <span>{reponse}</span>
        <span className="fx-test-verdict">
          {juste ? COPY['avant-apres.juste'] : COPY['avant-apres.pas-encore']}
        </span>
      </dd>
    </div>
  );
  return (
    <section className="fx-bloc fx-avant-apres" aria-labelledby="avant-apres-titre">
      <h2 id="avant-apres-titre" className="fx-h2">
        {COPY['avant-apres.titre']}
      </h2>
      <ul className="fx-avant-apres-liste">
        {lignes.map((l) => (
          <li key={l.itemId}>
            <p className="fx-avant-apres-enonce">{l.enonce}</p>
            <dl className="fx-avant-apres-paires">
              {cote('avant', l.avant, l.avantJuste)}
              {cote('apres', l.apres, l.apresJuste)}
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
