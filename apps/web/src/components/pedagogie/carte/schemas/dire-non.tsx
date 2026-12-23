'use client';

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import {
  bilanDireNon,
  juste,
  lireDireNon,
  type Choix,
  type Situation,
} from '@/lib/pedagogie/dire-non';
import { dessinerPortes, placePorte } from '@/lib/pedagogie/gravure/portes';
import { DENSITE_MAX_LUMIERE } from '@/lib/pedagogie/gravure/lumiere';

import { Enligne } from '../bloc-texte';
import { useAppui } from './appui';
import { SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { GraphiqueDuNon, Legende } from './dire-non-graphique';

/**
 * « Dire non »: an invented trade, its facts, and one question, « Tu le prends ? ». He answers, then the light runs
 * from gate to gate and stops on the one that said no, or crosses them all. What it trains is the refusal: most
 * trades are to be let go, a few are good, so refusing everything is not knowing how. At the end, the gates he did
 * not see and the good trades he let go are named, never added into a mark, and he can play those again.
 *
 * When its block gives each situation a chart, what can be read on a chart is no longer written: he reads it, and the
 * answer is marked on the market itself. The last screen lays them all side by side, those he missed in the light.
 *
 * Every text is in the page from the start, all the situations in one place and only the current one seen: the surface
 * keeps one height for the whole exercise, and the gesture stays under his thumb. One gesture kept per choice
 * (`onGeste`: the situation and what he chose, never a verdict).
 */

/** The run of the light, from his choice to the gate: quick when one is near, under the 5 s of WCAG 2.2.2. */
const DUREE_MS = 1600;
/** The name of a gate is never cut over two lines. */
const NBSP = String.fromCharCode(0xa0);

/** The light, hidden from a screen reader: the answer under it says all of it. */
function Portes({ portes, arret, joue }: { portes: number; arret: number | null; joue: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null);
  const permis = useMouvementPermis();
  useEffect(() => {
    const el = toile.current;
    const x = el?.getContext('2d');
    if (!el || !x) return;
    let image = 0;
    let avance = joue && !permis ? 1 : 0;
    const peindre = () => {
      const b = el.getBoundingClientRect();
      if (b.width === 0) return;
      const densite = Math.min(DENSITE_MAX_LUMIERE, window.devicePixelRatio || 1);
      const w = Math.round(b.width * densite);
      const h = Math.round(b.height * densite);
      if (el.width !== w) el.width = w;
      if (el.height !== h) el.height = h;
      // The mode of the drawing is a token of the sheet, as for the light of the screens (lumiere-vivante.tsx).
      const encre = getComputedStyle(el).getPropertyValue('--fx-dessin').trim() === 'encre';
      const course = { portes, arret, avance };
      dessinerPortes(x, b.width, b.height, densite, encre ? 'encre' : 'lumiere', course);
    };
    if (joue && permis) {
      let debut = -1;
      const pas = (maintenant: number) => {
        if (debut < 0) debut = maintenant;
        const t = Math.min(1, (maintenant - debut) / DUREE_MS);
        avance = 1 - Math.pow(1 - t, 2.4);
        peindre();
        if (t < 1) image = requestAnimationFrame(pas);
      };
      image = requestAnimationFrame(pas);
    }
    const taille = new ResizeObserver(peindre);
    taille.observe(el);
    const theme = new MutationObserver(peindre);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    el.addEventListener('contextrestored', peindre);
    return () => {
      cancelAnimationFrame(image);
      taille.disconnect();
      theme.disconnect();
      el.removeEventListener('contextrestored', peindre);
    };
  }, [portes, arret, joue, permis]);
  return <canvas ref={toile} className="fx-non-toile" aria-hidden="true" />;
}

const verdict = (s: Situation, choix: Choix) =>
  COPY[`schema.dire-non.${choix}.${s.porte === null ? 'ouverte' : 'fermee'}`];

export function Schema({ id, lignes, videoId, onRevoir, onGeste }: SchemaProps) {
  const d = useMemo(() => lireDireNon(lignes), [lignes]);
  /** The ranks to play, in order: all of them, then the ones he asked to play again. */
  const [file, setFile] = useState<readonly number[] | null>(null);
  const [place, setPlace] = useState(0);
  const [choix, setChoix] = useState<ReadonlyMap<number, Choix>>(new Map());
  const { aussitot, apresGeste } = useAppui();
  const zone = useRef<HTMLDivElement>(null);

  const rangs = file ?? d?.situations.map((_, i) => i) ?? [];
  const rang = rangs[place];
  const s = rang === undefined ? undefined : d?.situations[rang];
  const repondu = rang === undefined ? undefined : choix.get(rang);
  const etape = s === undefined ? 'bilan' : repondu === undefined ? 'question' : 'reponse';

  useEffect(() => {
    if (!apresGeste.current) return;
    const tout = zone.current?.closest('[data-etape]') ?? zone.current;
    tout?.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
  }, [etape, place, apresGeste]);

  if (!d) return null;
  const choisir = (c: Choix) => {
    if (rang === undefined || aussitot()) return;
    setChoix(new Map(choix).set(rang, c));
    onGeste?.({ exercice: 'dire-non', situation: rang + 1, choix: c, version: 1 });
  };
  const suivante = () => {
    if (!aussitot()) setPlace(place + 1);
  };
  const rejouer = (quoi: readonly number[]) => {
    if (aussitot()) return;
    setFile(quoi);
    setPlace(0);
    setChoix(new Map([...choix].filter(([r]) => !quoi.includes(r))));
  };

  const b = bilanDireNon(d, choix);
  const n = d.portes.length;
  const ligne = { videoId, onRevoir };
  const trace = d.situations.every((t) => t.graphique !== null);
  /** Which situation it is, and the trade it offers: over its chart when it has one, read before it. */
  const tete = (t: Situation, i: number) => (
    <>
      <p className="fx-non-rang">
        {COPY['schema.dire-non.rang']
          .replace('{n}', String(i === rang ? place + 1 : i + 1))
          .replace('{total}', String(rangs.length))}
      </p>
      <p
        className="fx-non-trade"
        tabIndex={-1}
        data-focus={i === rang && etape === 'question' ? '' : undefined}
      >
        {t.trade}
      </p>
    </>
  );

  return (
    <SurfaceSchema
      id={id}
      className="fx-non"
      data-etape={etape}
      data-trace={trace ? '' : undefined}
      titre={COPY['schema.dire-non.titre']}
      consigne={COPY[trace ? 'schema.dire-non.consigne.graphique' : 'schema.dire-non.consigne']}
    >
      {trace ? (
        <div className="fx-non-marche">
          <div className="fx-non-tetes">
            {d.situations.map((t, i) => (
              <div key={i} data-vue={i === rang ? '' : undefined}>
                {tete(t, i)}
              </div>
            ))}
          </div>
          {s?.graphique ? (
            <GraphiqueDuNon
              key={rang}
              g={s.graphique}
              graine={rang!}
              trade={s.trade}
              reponse={etape === 'reponse'}
            />
          ) : (
            <div className="fx-non-tous">
              {d.situations.map((t, i) => (
                <div key={i} data-manquee={b.manquees.includes(i) ? '' : undefined}>
                  <GraphiqueDuNon g={t.graphique!} graine={i} reponse={false} />
                </div>
              ))}
            </div>
          )}
          <div className="fx-non-legendes" aria-hidden="true">
            {d.situations.map((t, i) => {
              const { montre } = t.graphique!;
              const dite = montre !== null && etape === 'reponse';
              return (
                <Fragment key={i}>
                  <ul data-vue={i === rang && !dite ? '' : undefined}>
                    <Legende g={t.graphique!} />
                  </ul>
                  {montre ? (
                    <p data-sorte={montre.sorte} data-vue={i === rang && dite ? '' : undefined}>
                      {montre.mot}
                    </p>
                  ) : null}
                </Fragment>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="fx-non-scene">
        <Portes
          key={`${file?.join() ?? ''}.${place}`}
          portes={n}
          arret={s?.porte ?? null}
          joue={etape !== 'question'}
        />
        {etape === 'reponse' && s ? (
          <span
            className="fx-non-nom"
            aria-hidden="true"
            style={
              {
                '--x': `${(s.porte === null ? 1 : placePorte(s.porte, n)) * 100}%`,
              } as CSSProperties
            }
          >
            {s.porte === null ? COPY['schema.dire-non.aucune'] : d.portes[s.porte]}
          </span>
        ) : null}
      </div>
      <div ref={zone} className="fx-non-zone">
        <div className="fx-non-pile">
          {d.situations.map((t, i) => {
            const ici = i === rang;
            return (
              <div key={i} data-vue={ici && etape === 'question' ? '' : undefined}>
                {trace ? null : tete(t, i)}
                <ul className="fx-non-faits">
                  {t.graphique?.vu.map((f, k) => (
                    <li key={`v${k}`} className="sr-only">
                      <Enligne texte={f} {...ligne} />
                    </li>
                  ))}
                  {t.faits.map((f, k) => (
                    <li key={k}>
                      <Enligne texte={f} {...ligne} />
                    </li>
                  ))}
                </ul>
                {trace ? (
                  <p className="fx-non-rappel">
                    {COPY['schema.dire-non.rappel'].replace(
                      '{portes}',
                      d.portes.map((x) => x.replaceAll(' ', NBSP)).join(', '),
                    )}
                  </p>
                ) : null}
              </div>
            );
          })}
          {d.situations.map((t, i) => {
            const ici = i === rang && etape === 'reponse';
            return (
              <div key={`r${i}`} data-vue={ici ? '' : undefined}>
                <p
                  className="fx-non-verdict"
                  tabIndex={-1}
                  data-focus={ici ? '' : undefined}
                  data-juste={juste(t, choix.get(i) ?? 'passe') ? '' : undefined}
                >
                  {verdict(t, choix.get(i) ?? 'passe')}
                </p>
                <p className="fx-non-porte">
                  {t.porte === null
                    ? COPY['schema.dire-non.ouvertes']
                    : COPY['schema.dire-non.fermee'].replace(
                        '{porte}',
                        d.portes[t.porte]!.replaceAll(' ', NBSP),
                      )}
                </p>
                <p className="fx-non-pourquoi">
                  <Enligne texte={t.pourquoi} {...ligne} />
                </p>
                {t.mots ? (
                  <blockquote className="fx-non-mots">
                    <p>
                      <Enligne texte={t.mots} {...ligne} />
                    </p>
                    <footer>{COPY['schema.dire-non.eliott']}</footer>
                  </blockquote>
                ) : null}
              </div>
            );
          })}
          <div data-vue={etape === 'bilan' ? '' : undefined}>
            <p
              className="fx-non-porte"
              tabIndex={-1}
              data-focus={etape === 'bilan' ? '' : undefined}
            >
              {
                COPY[
                  b.manquees.length === 0
                    ? 'schema.dire-non.bilan.tout'
                    : 'schema.dire-non.bilan.titre'
                ]
              }
            </p>
            {b.portes.length > 0 ? (
              <>
                <p className="fx-non-pourquoi">{COPY['schema.dire-non.bilan.portes']}</p>
                <ul className="fx-non-faits">
                  {b.portes.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </>
            ) : null}
            {b.laisses > 0 ? (
              <p className="fx-non-pourquoi">
                {COPY[
                  b.laisses === 1 ? 'schema.dire-non.bilan.laisse' : 'schema.dire-non.bilan.laisses'
                ].replace('{n}', String(b.laisses))}
              </p>
            ) : null}
            {b.manquees.length === 0 ? (
              <p className="fx-non-pourquoi">{COPY['schema.dire-non.bilan.suite']}</p>
            ) : null}
          </div>
        </div>
        <div
          className="fx-non-gestes"
          role={etape === 'question' ? 'group' : undefined}
          aria-label={etape === 'question' ? COPY['schema.dire-non.question'] : undefined}
        >
          {etape === 'question' ? (
            <>
              <p className="fx-non-question">{COPY['schema.dire-non.question']}</p>
              <button
                type="button"
                className="fx-btn fx-btn-calme"
                onClick={() => choisir('passe')}
              >
                {COPY['schema.dire-non.passe']}
              </button>
              <button
                type="button"
                className="fx-btn fx-btn-calme"
                onClick={() => choisir('prends')}
              >
                {COPY['schema.dire-non.prends']}
              </button>
            </>
          ) : etape === 'reponse' ? (
            <button type="button" className="fx-btn" onClick={suivante}>
              {
                COPY[
                  place + 1 < rangs.length
                    ? 'schema.dire-non.suivante'
                    : 'schema.dire-non.voir-bilan'
                ]
              }
            </button>
          ) : (
            <button
              type="button"
              className="fx-btn"
              onClick={() =>
                rejouer(b.manquees.length > 0 ? b.manquees : d.situations.map((_, i) => i))
              }
            >
              {COPY[b.manquees.length > 0 ? 'schema.dire-non.refaire' : 'schema.dire-non.rejouer']}
            </button>
          )}
        </div>
      </div>
    </SurfaceSchema>
  );
}
