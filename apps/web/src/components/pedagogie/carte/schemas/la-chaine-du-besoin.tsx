'use client';

import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type SyntheticEvent,
} from 'react';

import { COPY, COPY as T } from '@/lib/pedagogie/copy';
import {
  DEMI,
  doux,
  faisceau,
  FIL,
  force,
  LONG,
  perdu,
  PINCE,
  voile,
} from '@/lib/pedagogie/gravure/a-carte3-onde';

import { Enligne, type Revoir } from '../bloc-texte';
import { BoutonSecondaire, SurfaceSchema, useMouvementPermis, type SchemaProps } from './commun';
import { Tenue, type Avance } from './tenue';

/**
 * Card 3, the chain of need. One thread of ink goes down the links, as let
 * down into water. The member draws it down, by the rail or by its mark: from one link to the next it sways wider and
 * closer, opens and darkens: a force that grows. Past the last link nothing holds it any more: it opens and pales: a force
 * that is lost, and nothing in it looks like an arrival. Under his hand it is gathered ; ahead of it, the line is still.
 *
 * Ink, all of it: the need is what takes hold of him, and blue is what he holds. The only blue is the mark under his hand.
 * The order is the list itself, read from the top down: no number, no knot, no bead on the line.
 *
 * At rest (the server, no script, reduced motion, never reached) the chain is whole, its last knot full: every link is
 * read, none is announced as the step in progress. "Rejouer" takes it back to the first link ; "Et ensuite ?" pushes it to
 * the next one. A link the light has not reached waits in plain ink ; reached, its words take the strong one: what he
 * pushes is what he reads. From his first push, the link he stands on is the current step. The plane of the next link is a
 * pointer convenience only: its overlay button is out of the tab order and hidden from assistive technology, because "Et
 * ensuite ?" and the rail are the controls for the keyboard and the screen reader, and the time chips inside the words
 * stay on top of it and keep working. Every word of the chain is a line of the card's block ; only the title, the
 * instruction and "Et ensuite ?" live in the .copy file.
 *
 * Geometry: each stretch goes from the first line of its link to that of the next one by the sheet alone, so the whole drawing needs
 * no measure ; only the travel of the light does, from the first link to the last, measured on the list. The links stand
 * where their words put them: the light reaches each one where it stands. The list stands above the rail, outside what it
 * holds: its words are selected and scrolled as anywhere, a step moves the line alone, and the play begins when the rail
 * enters, the whole chain already in view.
 */

/** The words of the last line the chain ends on: the need itself. */
const ACCENT = "c'est un besoin";
/** One push, one link ; and the whole way, when it plays by itself: there are four sentences to read. */
const DUREE = 400;
const LECTURE = 4000;
/** A link is reached when the light is this close to it, in share of the whole travel. */
const JEU = 0.004;

function Mots({
  ligne,
  videoId,
  onRevoir,
  accent,
}: {
  ligne: string;
  videoId: string | null;
  onRevoir?: Revoir | undefined;
  accent: boolean;
}) {
  const i = accent ? ligne.indexOf(ACCENT) : -1;
  if (i < 0) return <Enligne texte={ligne} videoId={videoId} onRevoir={onRevoir} />;
  // One line cut around its accent: the first fragment carries no chip, the last one carries the line's chip.
  return (
    <Fragment>
      <Enligne texte={ligne.slice(0, i)} videoId={videoId} onRevoir={onRevoir} puces="aucune" />
      <strong className="fx-chaine-accent">{ACCENT}</strong>
      <Enligne texte={ligne.slice(i + ACCENT.length)} videoId={videoId} onRevoir={onRevoir} />
    </Fragment>
  );
}

function IconeSuite() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 18 18" width="18" height="18">
      <path
        d="M4.5 7 9 11.5 13.5 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconeRejouer() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 18 18" width="18" height="18">
      <path
        d="M3.6 9a5.4 5.4 0 1 0 1.6-3.85M3.6 3.4v3.2h3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Kept to the characters a fragment reads the same in every engine. */
const cleDe = (id: string) => `fx-chaine-${id.replace(/[^a-zA-Z0-9_-]/g, '')}`;

/** The same ink as a share, for paper (its sheet): there the thread is of full inks, so its stretches cross unseen. */
const enPart = (e: number) => ({ '--fx-chaine-e': `${(100 * e).toFixed(1)}%` }) as CSSProperties;

/** A stretch of the plume, from its link to the next one ; the last one goes past the last link, and opens. */
function Brin({ rang, total }: { rang: number; total: number }) {
  const id = cleDe(useId());
  const fin = rang >= total;
  const fils = fin ? perdu() : faisceau(rang, total);
  const encres = fin
    ? [force(1), 0.36 * force(1), 0]
    : [0, 0.5, 1].map((s) => force((rang + s) / Math.max(1, total)));
  /** What is past the last link has gone out well before its end: no edge, no end of a line. */
  const part = fin ? 0.34 : 0.5;
  const boite = {
    viewBox: `${-DEMI} 0 ${2 * DEMI} ${LONG}`,
    preserveAspectRatio: 'none',
    focusable: false,
  } as const;
  return (
    <span className="fx-chaine-brin" data-fin={fin ? '' : undefined} aria-hidden="true">
      <svg {...boite}>
        <defs>
          <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={LONG}>
            {encres.map((e, k) => (
              <stop key={k} offset={k * part} stopOpacity={e.toFixed(3)} style={enPart(e)} />
            ))}
          </linearGradient>
          <filter
            id={`${id}d`}
            filterUnits="userSpaceOnUse"
            x={-2 * DEMI}
            y={-1}
            width={4 * DEMI}
            height={LONG + 2}
          >
            {/* Sideways only: two stretches meet on a sharp edge, so nothing shows where they join. */}
            <feGaussianBlur stdDeviation="3 0" />
          </filter>
        </defs>
        <g filter={`url(#${id}d)`}>
          {([0, 1] as const).map((rang) => (
            <path
              key={rang}
              className="fx-chaine-voile"
              data-rang={rang}
              d={voile(fils, rang)}
              fill={`url(#${id})`}
            />
          ))}
        </g>
      </svg>
      <svg {...boite}>
        <path className="fx-chaine-fil" d={fils[FIL]} stroke={`url(#${id})`} />
      </svg>
    </span>
  );
}

const tracer = (brin: HTMLElement, fils: readonly string[]) => {
  brin.querySelector('.fx-chaine-fil')?.setAttribute('d', fils[FIL]!);
  brin
    .querySelectorAll('.fx-chaine-voile')
    .forEach((p, k) => p.setAttribute('d', voile(fils, k === 0 ? 0 : 1)));
};

/** Takes the light to this moment: each stretch down to the hand, and the hand where it is. */
function tendre(
  racine: HTMLElement | null,
  t: number,
  course: number,
  placeDe: (maillon: number) => number,
) {
  if (!racine) return;
  racine.style.setProperty('--fx-chaine-t', t.toFixed(4));
  // Gathered under the hand, and let go as it reaches the last link.
  const pince = PINCE * doux((1 - t) / 0.12);
  const brins = racine.querySelectorAll<HTMLElement>('.fx-chaine-brin:not([data-fin])');
  brins.forEach((brin, i) => {
    const [de, a] = [placeDe(i), placeDe(i + 1)];
    const long = a - de;
    const main = long > 0 ? (t - de) / long : 1;
    const serre = long > 0 ? pince / long : 0;
    // Only the stretch under the hand moves, and the one it has just left while the plume still comes together.
    const etat = `${Math.max(0, Math.min(1 + serre, main)).toFixed(4)} ${serre.toFixed(4)}`;
    const entier = main >= 1 + serre;
    if (brin.dataset['etat'] === (entier ? 'entier' : etat)) return;
    brin.dataset['etat'] = entier ? 'entier' : etat;
    brin.style.setProperty('--fx-chaine-u', Math.max(0, Math.min(1, main)).toFixed(4));
    tracer(
      brin,
      entier ? faisceau(i, brins.length) : faisceau(i, brins.length, Math.max(0, main), serre),
    );
  });
  // His hand: what he takes hold of, behind the links, and its mark, before them.
  const y = `translateY(${Math.round(-course * (1 - t) * 10) / 10}px)`;
  racine.querySelectorAll<HTMLElement>('.fx-chaine-main, .fx-chaine-marque').forEach((e) => {
    e.style.transform = y;
  });
}

export function Schema({ id, lignes, videoId, onRevoir }: SchemaProps) {
  const total = lignes.length;
  const permis = useMouvementPermis();
  /** How many links the light has reached: the link being read is the last of them. */
  const [vus, setVus] = useState(total);
  /** Has he pushed it ? A chain at rest, or playing by itself, has no step in progress to announce. */
  const [tenue, setTenue] = useState(false);
  const cle = useId();
  const racine = useRef<HTMLDivElement>(null);
  /** Where each link stands on the travel of the light, from 0 to 1 ; evenly while nothing is measured. */
  const places = useRef<readonly number[]>([]);
  /** The travel of the light in px. */
  const course = useRef(0);
  const ici = useRef(1);
  const image = useRef(0);
  const vise = useRef<number | null>(null);

  const placeDe = useCallback(
    (i: number) => places.current[i] ?? (total > 1 ? i / (total - 1) : 1),
    [total],
  );
  const suivre = useCallback<Avance>(
    (t) => {
      ici.current = t;
      let n = 0;
      while (n < total && placeDe(n) <= t + JEU) n++;
      setVus(Math.max(1, n));
      tendre(racine.current, t, course.current, placeDe);
    },
    [total, placeDe],
  );

  useEffect(() => {
    const el = racine.current;
    if (!el) return;
    const liste = el.querySelector<HTMLElement>('.fx-chaine-liste');
    /** How far the list stands from where the page puts it. */
    let cale = Number.parseFloat(liste?.style.getPropertyValue('--fx-chaine-cale') ?? '') || 0;
    const caler = () => {
      if (!liste) return;
      // On a whole pixel: between two, the stretches of the thread would show where they meet.
      const haut = liste.getBoundingClientRect().top + window.scrollY - cale;
      const juste = Math.round(haut) - haut;
      // Already there, to the grain of a layout: nothing is written.
      if (Math.abs(juste - cale) < 1 / 32) return;
      cale = juste;
      liste.style.setProperty('--fx-chaine-cale', `${cale.toFixed(3)}px`);
    };
    const mesurer = () => {
      caler();
      const hauts = [...el.querySelectorAll<HTMLElement>('.fx-chaine-maillon')].map(
        (m) => m.offsetTop,
      );
      const trajet = (hauts[hauts.length - 1] ?? 0) - (hauts[0] ?? 0);
      course.current = trajet;
      places.current = trajet > 0 ? hauts.map((h) => (h - hauts[0]!) / trajet) : [];
      tendre(el, ici.current, trajet, placeDe);
    };
    mesurer();
    if (typeof ResizeObserver === 'undefined') return;
    // What moves the page above the chain changes the size of a box that holds them both: the list is set again, and
    // nothing else is read. A step of the hand changes no size: it costs nothing here.
    const ro = new ResizeObserver((vus) =>
      vus.some((v) => v.target === el) ? mesurer() : caler(),
    );
    for (let boite: Element | null = el; boite; boite = boite.parentElement) ro.observe(boite);
    return () => ro.disconnect();
  }, [total, placeDe]);

  const lacher = () => {
    cancelAnimationFrame(image.current);
    vise.current = null;
  };
  const reprendre = (e: SyntheticEvent) => {
    if ((e.target as Element).closest('input[type="range"]')) lacher();
  };
  useEffect(() => () => cancelAnimationFrame(image.current), []);

  /** The light moves the rail's own handle, so the drawing, the rail and what is announced never part. */
  const poser = (t: number) => {
    const regle = racine.current?.querySelector<HTMLInputElement>('input[type="range"]');
    if (!regle) return;
    regle.value = String(Math.max(0, Math.min(1, t)) * Number(regle.max));
    regle.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const aller = (maillon: number) => {
    const cible = placeDe(maillon);
    cancelAnimationFrame(image.current);
    vise.current = maillon;
    if (!permis) {
      poser(cible);
      vise.current = null;
      return;
    }
    const [origine, depart] = [ici.current, performance.now()];
    const pas = (maintenant: number) => {
      const u = Math.max(0, Math.min(1, (maintenant - depart) / DUREE));
      poser(origine + (cible - origine) * (1 - (1 - u) ** 3));
      if (u < 1) image.current = requestAnimationFrame(pas);
      else vise.current = null;
    };
    image.current = requestAnimationFrame(pas);
  };
  const avancer = () => aller(Math.min((vise.current ?? vus - 1) + 1, total - 1));

  /** The light under the finger, one for one: what it travels on the screen is what it travels on the line. */
  const tenir = (e: PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || e.isPrimary === false) return;
    lacher();
    // A finger on the light stops it where it is, even before it moves.
    poser(ici.current);
    const main = e.currentTarget;
    const trajet = course.current;
    if (!(trajet > 0)) return;
    main.setPointerCapture?.(e.pointerId);
    const [y, t] = [e.clientY, ici.current];
    // The finger that took the light, and no other.
    const doigt = e.pointerId;
    const bouger = (m: globalThis.PointerEvent) => {
      if (m.pointerId === doigt) poser(t + (m.clientY - y) / trajet);
    };
    const finir = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== doigt) return;
      main.removeEventListener('pointermove', bouger);
      main.removeEventListener('pointerup', finir);
      main.removeEventListener('pointercancel', finir);
    };
    main.addEventListener('pointermove', bouger);
    main.addEventListener('pointerup', finir);
    main.addEventListener('pointercancel', finir);
  };

  const fini = vus >= total;
  const chaine = (
    <ol className="fx-chaine-liste" id={cle}>
      {lignes.map((ligne, i) => {
        const vu = i < vus;
        const actif = i === vus - 1;
        const suite = i === vus;
        const dernier = i === total - 1;
        return (
          <li
            key={i}
            className="fx-chaine-maillon"
            data-rang={i + 1}
            data-vu={vu ? '' : undefined}
            data-actif={actif ? '' : undefined}
            data-suite={suite ? '' : undefined}
            data-dernier={dernier ? '' : undefined}
            aria-current={actif && tenue ? 'step' : undefined}
          >
            {total > 1 ? <Brin rang={i} total={total - 1} /> : null}
            {dernier && total > 1 ? (
              <Fragment>
                <span className="fx-chaine-main" aria-hidden="true" onPointerDown={tenir} />
                <span className="fx-chaine-marque" aria-hidden="true" />
              </Fragment>
            ) : null}
            <span className="fx-chaine-axe" aria-hidden="true">
              <span className="fx-chaine-noeud" />
            </span>
            {suite ? (
              <button
                type="button"
                className="fx-chaine-toucher"
                tabIndex={-1}
                aria-hidden="true"
                onClick={avancer}
              />
            ) : null}
            <p className="fx-chaine-texte" id={`${cle}-${i}`}>
              <Mots ligne={ligne} videoId={videoId} onRevoir={onRevoir} accent={dernier} />
            </p>
          </li>
        );
      })}
    </ol>
  );
  return (
    <SurfaceSchema
      id={id}
      className="fx-chaine"
      titre={T['schema.la-chaine-du-besoin.titre']}
      consigne={total > 1 ? T['schema.tenue.consigne-point'] : undefined}
      // A hand or a key on the rail takes over the push in progress.
      onPointerDownCapture={reprendre}
      onKeyDownCapture={reprendre}
    >
      {total > 1 ? (
        <Fragment>
          {/* Only a hand sends this event (the rail, the light, a button): the play by itself never does. */}
          <div ref={racine} className="fx-chaine-corps" onInput={() => setTenue(true)}>
            {chaine}
            <Tenue duree={LECTURE} decritPar={`${cle}-${vus - 1}`} onAvance={suivre}>
              {null}
            </Tenue>
          </div>
          <div className="fx-carte-schema-pied fx-chaine-pied">
            <BoutonSecondaire
              aria-controls={cle}
              icone={fini ? <IconeRejouer /> : <IconeSuite />}
              onClick={() => (fini ? aller(0) : avancer())}
            >
              {fini ? COPY['carte.schema.rejouer'] : T['schema.la-chaine-du-besoin.suite']}
            </BoutonSecondaire>
          </div>
        </Fragment>
      ) : (
        chaine
      )}
    </SurfaceSchema>
  );
}
