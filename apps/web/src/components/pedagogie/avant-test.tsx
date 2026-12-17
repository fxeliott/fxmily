'use client';

import { useState } from 'react';

import { deposerAvantTestAction } from '@/app/(pedagogie)/formation/avant-test-actions';
import type { AvantTestAPoser, LigneAvantApres } from '@/lib/pedagogie/avant-test';
import { COPY } from '@/lib/pedagogie/copy';
import { ordreMontre } from '@/lib/pedagogie/melange-options';
import type { ModuleId } from '@/lib/pedagogie/parcours';

import { ecrireRetenu, useRetenue } from './ecran-retenu';

/**
 * « D'où tu pars », before the video: the questions of the before-test one at a time, no note, no correction. Any answer
 * of the server moves on: a choice already kept (another tab) or a failure is never an error on screen, and a question
 * nothing kept comes back on a later visit. Never in the way: « Passer » leaves the block, the video stays below.
 * The list is frozen at mount: the action revalidates the page, which then hands the list without the questions
 * answered, and an index into that shorter list would skip one question in two. The closing sentence says « noted »
 * only when the server kept at least one choice ; otherwise the block closes, claiming nothing.
 * Its write goes through the boundary of the page (`EcranRetenu`): after the last choice the revalidated page serves no
 * before-test, and the block stays, its closing sentence with it, until he leaves the page.
 */
export function AvantTest({ module, avantTest }: { module: ModuleId; avantTest: AvantTestAPoser }) {
  const [questions] = useState(() => avantTest.questions);
  const [rang, setRang] = useState(0);
  const [passe, setPasse] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [garde, setGarde] = useState(false);
  const retenue = useRetenue();
  const q = questions[rang];
  if (passe || (!q && !garde)) return null;
  const choisir = async (choix: number) => {
    if (!q || envoi) return;
    setEnvoi(true);
    try {
      const r = await ecrireRetenu(retenue, () =>
        deposerAvantTestAction({
          module,
          itemId: q.item.id,
          enonceVu: q.enonceVu,
          choix,
        }),
      );
      if (r?.ok === true) setGarde(true);
    } catch {
      // Never in the way: the question comes back on a later visit, nothing was kept.
    }
    setEnvoi(false);
    setRang((n) => n + 1);
  };
  return (
    <section className="fx-bloc fx-avant-test" aria-labelledby="avant-test-titre">
      <p className="fx-surtitre">{COPY['avant-test.surtitre']}</p>
      <h2 id="avant-test-titre" className="fx-h2">
        {COPY['avant-test.titre']}
      </h2>
      {q ? (
        <>
          <p>{COPY['avant-test.texte']}</p>
          <fieldset className="fx-avant-test-question" disabled={envoi}>
            <legend>
              <span className="fx-avant-test-compteur">
                {COPY['avant-test.compteur']
                  .replace('{n}', () => String(q.n))
                  .replace('{total}', () => String(avantTest.total))}
              </span>{' '}
              <span className="fx-avant-test-enonce">{q.item.enonce}</span>
            </legend>
            {/* Drawn as the choices of the end test, « Passer » as the calm button of the opening: one look. */}
            <div className="fx-porte-options">
              {ordreMontre(q.item.options, q.item.melange).map((i) => (
                <button
                  key={i}
                  type="button"
                  className="fx-porte-option"
                  onClick={() => void choisir(i)}
                >
                  {q.item.options[i]}
                </button>
              ))}
            </div>
          </fieldset>
          <button type="button" className="fx-btn fx-btn-calme" onClick={() => setPasse(true)}>
            {COPY['avant-test.passer']}
          </button>
        </>
      ) : (
        <p role="status">{COPY['avant-test.fin']}</p>
      )}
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
