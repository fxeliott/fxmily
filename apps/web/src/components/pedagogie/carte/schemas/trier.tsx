'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import { remplir } from '@/lib/pedagogie/simulateur-lecture';
import { aRevoir, lireTri, type Tri } from '@/lib/pedagogie/trier';

import { Enligne, type Revoir } from '../bloc-texte';
import { useAppui } from './appui';
import { RepliSchema, SchemaEnConstruction, SurfaceSchema, type SchemaProps } from './commun';

/**
 * « Trier », the sorting game of five cards that ended on « range chaque ligne dans une case » and then gave the answer
 * in a paragraph: the member read the answer instead of looking for it. One element at a time, large, its cases as
 * buttons ; he chooses, and at once he reads right or not yet, with the why ; then « Suivant ». At the end each element
 * sits in ITS case, the ones he filed elsewhere marked by a hollow ring and by the words of his choice, and « Refaire
 * ceux-là » plays only those (then « Tout refaire »). No mark, no percentage ; nothing is sent or kept.
 *
 * Without script, on the server and on paper, the list, the cases and the answers folded under `RepliSchema`, as the
 * card read before (`data-mode='papier'`) ; the game replaces it once the page runs its script, and printing shows the
 * paper again. The elements, and their answers, lie in ONE place each, only the current one seen (dire-non.tsx): the
 * buttons stay where the thumb is from one element to the next. The focus follows a gesture, never the load.
 */

const NB = String.fromCharCode(0xa0);
const sansAbonnement = () => () => {};
/** True once the page runs its script ; false on the server and at hydration, so both render the paper. */
const useScript = () =>
  useSyncExternalStore(
    sansAbonnement,
    () => true,
    () => false,
  );

type Ligne = { videoId: string | null; onRevoir?: Revoir | undefined };

function Papier({ tri, ligne }: { tri: Tri; ligne: Ligne }) {
  return (
    <div className="fx-trier-papier">
      <p className="fx-trier-cases-papier">
        {COPY['schema.trier.cases']} {tri.cases.join(' ; ')}
      </p>
      <ol className="fx-trier-liste">
        {tri.elements.map((e) => (
          <li key={e.texte}>
            <Enligne texte={e.texte} {...ligne} />
          </li>
        ))}
      </ol>
      <RepliSchema
        ouvrir={COPY['schema.trier.reponses.ouvrir']}
        fermer={COPY['schema.trier.reponses.fermer']}
      >
        <ol className="fx-trier-reponses">
          {tri.elements.map((e) => (
            <li key={e.texte}>
              <p>
                <Enligne texte={e.texte} {...ligne} />
              </p>
              <p>
                <strong>{tri.cases[e.case]}.</strong> <Enligne texte={e.pourquoi} {...ligne} />
              </p>
            </li>
          ))}
        </ol>
      </RepliSchema>
    </div>
  );
}

function Jeu({ tri, ligne }: { tri: Tri; ligne: Ligne }) {
  /** The ranks to play, in order: all of them, then the ones he asked to play again. */
  const [file, setFile] = useState<readonly number[] | null>(null);
  const [place, setPlace] = useState(0);
  const [choix, setChoix] = useState<ReadonlyMap<number, number>>(new Map());
  const { aussitot, apresGeste } = useAppui();
  const zone = useRef<HTMLDivElement>(null);

  const rangs = file ?? tri.elements.map((_, i) => i);
  const rang = rangs[place];
  const courant = rang === undefined ? undefined : tri.elements[rang];
  const choisi = rang === undefined ? undefined : choix.get(rang);
  const etape = courant === undefined ? 'bilan' : choisi === undefined ? 'question' : 'reponse';

  useEffect(() => {
    if (!apresGeste.current) return;
    zone.current?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
  }, [etape, place, file, apresGeste]);

  const choisir = (k: number) => {
    if (etape !== 'question' || rang === undefined || aussitot()) return;
    setChoix(new Map(choix).set(rang, k));
  };
  const suivant = () => {
    if (!aussitot()) setPlace(place + 1);
  };
  const refaire = (quoi: readonly number[]) => {
    if (aussitot()) return;
    setFile(quoi);
    setPlace(0);
    setChoix(new Map([...choix].filter(([r]) => !quoi.includes(r))));
  };

  const revoir = aRevoir(tri, choix);
  const nomDe = (k: number) => `«${NB}${tri.cases[k]}${NB}»`;

  if (etape === 'bilan') {
    return (
      <div ref={zone} className="fx-trier-jeu">
        <p className="fx-trier-bilan-titre" tabIndex={-1} data-focus="">
          {COPY[revoir.length === 0 ? 'schema.trier.bilan.tout' : 'schema.trier.bilan.revoir']}
        </p>
        <div className="fx-trier-rangement">
          {tri.cases.map((nom, k) => {
            const ici = tri.elements.flatMap((e, i) => (e.case === k ? [i] : []));
            return (
              <div key={nom} className="fx-carte-plan fx-trier-casier" data-case={k}>
                <p className="fx-trier-casier-nom">{nom}</p>
                {ici.length === 0 ? (
                  <p className="fx-trier-vide">{COPY['schema.trier.vide']}</p>
                ) : (
                  <ul>
                    {ici.map((i) => {
                      const faux = revoir.includes(i);
                      return (
                        <li key={i} data-revoir={faux ? '' : undefined}>
                          <Enligne texte={tri.elements[i]!.texte} {...ligne} />
                          {faux ? (
                            <span className="fx-trier-choix">
                              {remplir(COPY['schema.trier.choix'], {
                                case: tri.cases[choix.get(i)!]!,
                              })}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        <div className="fx-trier-gestes">
          <button
            type="button"
            className="fx-btn"
            onClick={() => refaire(revoir.length > 0 ? revoir : tri.elements.map((_, i) => i))}
          >
            {COPY[revoir.length > 0 ? 'schema.trier.refaire' : 'schema.trier.tout-refaire']}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div ref={zone} className="fx-trier-jeu">
      <div className="fx-trier-pile">
        {tri.elements.map((e, i) => {
          const ici = i === rang;
          return (
            <div key={e.texte} data-vue={ici ? '' : undefined}>
              <p className="fx-trier-rang">
                {remplir(COPY['schema.trier.rang'], {
                  n: String(ici ? place + 1 : 1),
                  total: String(rangs.length),
                })}
              </p>
              <p
                className="fx-carte-plan fx-trier-element"
                tabIndex={-1}
                data-focus={ici && etape === 'question' ? '' : undefined}
              >
                <Enligne texte={e.texte} {...ligne} />
              </p>
            </div>
          );
        })}
      </div>
      <div className="fx-trier-cases" role="group" aria-label={COPY['schema.trier.question']}>
        {tri.cases.map((nom, k) => (
          <button
            key={nom}
            type="button"
            className="fx-btn fx-btn-calme"
            aria-pressed={choisi === k}
            aria-disabled={etape === 'reponse' ? true : undefined}
            data-bonne={etape === 'reponse' && courant!.case === k ? '' : undefined}
            onClick={() => choisir(k)}
          >
            {nom}
          </button>
        ))}
      </div>
      <div className="fx-trier-pile fx-trier-reponse">
        {tri.elements.map((e, i) => {
          const ici = i === rang && etape === 'reponse';
          return (
            <div key={e.texte} data-vue={ici ? '' : undefined}>
              <p
                className="fx-trier-verdict"
                tabIndex={-1}
                data-focus={ici ? '' : undefined}
                data-juste={ici && choisi === e.case ? '' : undefined}
              >
                {remplir(
                  COPY[ici && choisi === e.case ? 'schema.trier.juste' : 'schema.trier.pas-encore'],
                  { case: nomDe(e.case) },
                )}
              </p>
              <p className="fx-trier-pourquoi">
                <Enligne texte={e.pourquoi} {...ligne} />
              </p>
            </div>
          );
        })}
      </div>
      <div className="fx-trier-gestes">
        {etape === 'reponse' ? (
          <button type="button" className="fx-btn" onClick={suivant}>
            {COPY[place + 1 < rangs.length ? 'schema.trier.suivant' : 'schema.trier.voir']}
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function Schema(props: SchemaProps) {
  const { id, lignes, videoId, onRevoir } = props;
  const tri = useMemo(() => lireTri(lignes), [lignes]);
  const script = useScript();
  if (!tri) return <SchemaEnConstruction {...props} />;
  const ligne = { videoId, onRevoir };
  return (
    <SurfaceSchema
      id={id}
      className="fx-trier"
      data-mode={script ? 'jeu' : 'papier'}
      titre={COPY['schema.trier.titre']}
      consigne={COPY['schema.trier.consigne']}
    >
      {tri.regle ? (
        <p className="fx-carte-plan fx-trier-regle">
          <Enligne texte={tri.regle} {...ligne} />
        </p>
      ) : null}
      {script ? <Jeu tri={tri} ligne={ligne} /> : null}
      <Papier tri={tri} ligne={ligne} />
    </SurfaceSchema>
  );
}
