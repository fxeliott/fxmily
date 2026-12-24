'use client';

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react';

import { Bougies } from './bougies-pleines';
import {
  SchemaEnConstruction,
  type SchemaProps,
  SurfaceSchema,
  useEntreeParLeBas,
  useMouvementPermis,
} from './commun';
import { Tenue, type Avance } from './tenue';
import { COPY as T } from '@/lib/pedagogie/copy';
import {
  APRES,
  AVANT,
  CHAMP,
  momentDe,
  PETITE,
  petitePerte,
  prixAvant,
  prixDuTrade,
  RANG_ENTREE,
  TRADE,
} from '@/lib/pedagogie/gravure/c-cartes12-bougies';
import {
  ACCUSER,
  boutA,
  JUGER,
  JUGER_ETROIT,
  traceDe,
  type Ligne,
} from '@/lib/pedagogie/gravure/c-cartes12-lignes';

/**
 * Schema `deux-facons-de-juger-une-perte` (card 1 ; held at the finger).
 *
 * What it explains: one loss, two ways to judge it. The lost trade comes first: the market, his entry and his stop (blue,
 * what he decided before), the fall, the wick that takes the stop. Two soft lines leave that point, each to its own side.
 * Accusing the outside: a grey line whose light dies, what it points at crossed out one after the other, and nothing to
 * learn. Judging his decision: a blue line whose light grows down to its two outcomes. Both are the same losing trade, drawn
 * small, same entry and same stop: kept to the plan it ends on the stop ; away from it, it goes past, and what is past has
 * its own shade. Green and red on the candles alone.
 *
 * The light of the hand goes with what is being drawn, from the first candle to the last outcome: on the price, which starts
 * where the hand does, then on the end of the grey line, which dies with it, then again from the loss, on the end of the
 * blue one.
 *
 * The motion is the content, and the member holds it: every piece has its own two numbers, `--a` (its start) and `--d` (its
 * length), and its own share `--p`, one thing at a time, in the order the card reads. A step writes the share of the pieces
 * that change and nothing else: the time itself stops at the door of the drawing (its sheet), so a step is light on a slow
 * phone. At rest, on the server, without a script and under reduced motion, a share is 1: the whole drawing. Only the candles are held: the words
 * are always there to be read and selected, a step down until the line reaches them.
 *
 * Every word is read from the card's block (the card stays the one source), except the title, the root and the
 * instruction (copy.ts). A block that does not read as expected falls back to the stand-in, so a rewritten card never
 * shows a half schema. The candles and the two small drawings say nothing the words do not: hidden from a reader.
 *
 * `useLecture` and `sansMarqueurs` are shared with the other list drawings of the module.
 */

export type Lecture = 'fin' | 'attente' | 'joue';

const useLayoutIso = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/** Plays the schema's motion once when it enters the screen ; `fin` (the complete, still drawing) otherwise. */
export function useLecture<E extends HTMLElement>(dureeMs: number) {
  const ref = useRef<E>(null);
  const [lecture, setLecture] = useState<Lecture>('fin');
  const [mouvement, setMouvement] = useState(false);
  const etat = useRef<Lecture>('fin');
  const minuterie = useRef(0);
  const image = useRef(0);
  useEffect(() => {
    etat.current = lecture;
  }, [lecture]);

  const finir = useCallback(() => {
    window.clearTimeout(minuterie.current);
    window.cancelAnimationFrame(image.current);
    setLecture('fin');
  }, []);

  const jouer = useCallback(() => {
    window.clearTimeout(minuterie.current);
    window.cancelAnimationFrame(image.current);
    setLecture('attente');
    // Two frames: the start state is painted before the end state is asked, so every transition runs from it.
    image.current = window.requestAnimationFrame(() => {
      image.current = window.requestAnimationFrame(() => {
        setLecture('joue');
        minuterie.current = window.setTimeout(() => setLecture('fin'), dureeMs);
      });
    });
  }, [dureeMs]);

  useLayoutIso(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    setMouvement(true);
    // No hidden frame at mount ; it stays `fin` until it enters from below (commun.tsx).
    // A touch while it plays ends it: the member never waits for a drawing he has already read.
    const toucher = () => {
      if (etat.current === 'joue') finir();
    };
    el.addEventListener('pointerdown', toucher);
    return () => {
      el.removeEventListener('pointerdown', toucher);
      window.clearTimeout(minuterie.current);
      window.cancelAnimationFrame(image.current);
    };
  }, [finir]);
  useEntreeParLeBas(ref, jouer, mouvement);

  return { ref, lecture, mouvement, rejouer: jouer };
}

const RE_MARQUEUR = /\s*\[\d{6,12} (?:\d{1,2}:)?\d{1,2}:\d{2}\]/gu;

/** A line of a block without its time markers and its closing full stop (the chips carry the minutes). */
export function sansMarqueurs(ligne: string): string {
  return ligne
    .replace(RE_MARQUEUR, '')
    .replace(/[\s.]+$/u, '')
    .trim();
}

interface Issue {
  nom: string;
  suite: string;
}

interface Lu {
  exterieur: string;
  cibles: string[];
  rien: string;
  decision: string;
  question: string;
  issues: Issue[];
}

/** "D'un côté, j'accuse l'extérieur : le marché, le courtier, la mèche. Rien à apprendre." and its other side. */
function lire(lignes: readonly string[]): Lu | null {
  const [a, b] = lignes.map((l) => l.trim());
  if (!a || !b) return null;
  const g = /^(.+?)\s*:\s*(.+?)\.\s+(.+)$/u.exec(a);
  const q = b.indexOf('?');
  const d = q > 0 ? /^(.+?)\s*:\s*(.+)$/u.exec(b.slice(0, q + 1)) : null;
  if (!g?.[1] || !g[2] || !g[3] || !d?.[1] || !d[2]) return null;
  const issues = b
    .slice(q + 1)
    .trim()
    .split(/(?<=\.)\s+/u)
    .map((s) => /^(.+?)\s*:\s*(.+)$/u.exec(s))
    // A label of the drawing ends without its full stop, like the targets and the chips.
    .flatMap((m) => (m?.[1] && m[2] ? [{ nom: m[1], suite: sansMarqueurs(m[2]) }] : []));
  const cibles = g[2].split(/,\s*/u).filter(Boolean);
  if (cibles.length === 0 || issues.length !== 2) return null;
  return {
    exterieur: g[1],
    cibles,
    rien: sansMarqueurs(g[3]),
    decision: d[1],
    question: d[2],
    issues,
  };
}

/** The narrow no-break space French sets before a colon. */
const FINE = String.fromCharCode(0x202f);

/** The share of the time at which a piece starts to draw (`a`), and the share it takes (`d`): the sheet reads both. */
const pas = (a: number, d: number, plus?: Record<string, string>) =>
  ({ '--a': a.toFixed(4), '--d': d.toFixed(4), ...plus }) as CSSProperties;

/** Where each moment of the drawing begins, from 0 to 1, in the order it is read: one thing changes at a time. */
const A_ENTREE = 0.1;
const A_PERTE = 0.3;
const TRADE_DURE = A_PERTE - A_ENTREE;
/** The market before him is there from the start, up to the candle he came in on: the plate is never bare. */
const DEJA_LA = RANG_ENTREE + 1;
const A_APRES = 0.34;
const A_FOURCHE = 0.38;
const A_ACCUSER = 0.45;
const A_CIBLES = 0.49;
const D_CIBLES = 0.18;
const A_RIEN = 0.67;
const A_JUGER = 0.72;
/** Long enough to follow ten things, one after the other. */
const DUREE = 3600;

/** A gap to the plan, whatever its accents and its capitals. */
const estEcart = (nom: string) =>
  nom.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().startsWith('ecart');

/** The words are for reading: a press on them never holds the drawing (a second finger still zooms the page). */
const laisser = (e: PointerEvent) => {
  if (e.isPrimary) e.stopPropagation();
};

/** What the light goes through, in the order it is drawn: a piece of a line, its side, its time, its end at each share of it. */
interface Passage {
  a: number;
  d: number;
  cote: 'accuser' | 'juger';
  bout: (part: number) => readonly [number, number];
  ligne?: { e: HTMLElement; long: (part: number) => number };
}
const LIGNES: Record<string, Ligne> = { accuser: ACCUSER, juger: JUGER, etroit: JUGER_ETROIT };
const trajets = new WeakMap<HTMLElement, readonly Passage[]>();
const suivis = new WeakSet<HTMLElement>();

/** Where each piece of the two lines stands on the page ; read again only when the drawing changes size. */
function trajetDe(racine: HTMLElement): readonly Passage[] {
  const su = trajets.get(racine);
  if (su) return su;
  const origine = racine.querySelector('.fx-tenue-dessin')!.getBoundingClientRect();
  const passages = [...racine.querySelectorAll<HTMLElement>('[data-passe]')].map((e): Passage => {
    const temps = {
      a: Number(e.style.getPropertyValue('--a')),
      d: Number(e.style.getPropertyValue('--d')),
      cote: e.dataset['passe'] === 'juger' ? ('juger' as const) : ('accuser' as const),
    };
    const trait = [...e.querySelectorAll<SVGPathElement>('path[data-ligne-de]')].find(
      (p) => getComputedStyle(p).display !== 'none',
    );
    if (trait) {
      const r = trait.ownerSVGElement!.getBoundingClientRect();
      const ligne = LIGNES[trait.dataset['ligneDe'] ?? ''] ?? ACCUSER;
      const ou = (part: number) => boutA(ligne, part, r.width, r.height);
      return {
        ...temps,
        bout: (part) => {
          const [x, y] = ou(part).lieu;
          return [
            r.left - origine.left + (x / 100) * r.width,
            r.top - origine.top + (y / 100) * r.height,
          ];
        },
        ligne: { e, long: (part) => ou(part).long },
      };
    }
    const r = e.getBoundingClientRect();
    const finit = e.dataset['forme'] === 'dernier' || e.dataset['forme'] === 'fin';
    const mi = Number.parseFloat(getComputedStyle(e).getPropertyValue('--fx-juger-y')) || 0;
    // The soft line ends in the middle of the first mark: the column starts there.
    const de = e.classList.contains('fx-juger-tete') ? mi : 0;
    const h = finit ? mi : r.height;
    return {
      ...temps,
      // The line of a column is 1 px inside its rows.
      bout: (part) => [r.left - origine.left + 1, r.top - origine.top + de + (h - de) * part],
    };
  });
  const lu = passages.sort((p, q) => p.a - q.a);
  // Kept while the drawing keeps its size: a step of the hand reads nothing on the page.
  if (typeof ResizeObserver !== 'undefined') {
    if (!suivis.has(racine)) {
      suivis.add(racine);
      new ResizeObserver(() => trajets.delete(racine)).observe(racine);
    }
    trajets.set(racine, lu);
  }
  return lu;
}

const serre = (v: number) => Math.max(0, Math.min(1, v));

/** The light of the hand, once the trade is over: where it is, on which side, and how bright it is. */
export function eclatA(t: number): { cote: 'accuser' | 'juger'; force: number } {
  const juge = t >= A_JUGER - 0.01;
  return juge
    ? { cote: 'juger', force: serre((t - A_JUGER + 0.01) / 0.05) * serre((1 - t) / 0.08) }
    : {
        cote: 'accuser',
        // It comes once the light of the price is gone, and dies with the grey line.
        force: serre((t - A_FOURCHE + 0.02) / 0.05) * serre((A_JUGER - 0.01 - t) / 0.08),
      };
}

/** The mark of the price: from the first candle, under the hand, to his entry, then down his trade to his stop. */
export function prixA(t: number): { x: number; y: number; force: number } {
  const avant = t < A_ENTREE;
  return {
    // In shares of the width of his trade, from his entry.
    x: avant ? AVANT * (1 - serre(t / A_ENTREE)) : serre((t - A_ENTREE) / TRADE_DURE),
    y: avant ? prixAvant(t / A_ENTREE) : prixDuTrade((t - A_ENTREE) / TRADE_DURE),
    // Nothing is lit before the hand moves ; the loss takes its place.
    force: serre(t * 25) * serre((0.36 - t) * 16),
  };
}

/** The share of each piece, written only where it changes. */
const parts = new WeakMap<Element, { a: number; d: number; p: number }>();
function partager(racine: HTMLElement, t: number) {
  for (const e of racine.querySelectorAll<HTMLElement | SVGElement>('[data-pas]')) {
    let su = parts.get(e);
    if (!su) {
      const lire = (nom: string) => Number(e.style.getPropertyValue(nom));
      su = { a: lire('--a'), d: lire('--d'), p: 1 };
      parts.set(e, su);
    }
    const p = serre((t - su.a) / su.d);
    if (p === su.p) continue;
    su.p = p;
    e.style.setProperty('--p', p.toFixed(4));
  }
}

/** What moves with the hand: each piece, the mark of the price, then the light at the end of each line. */
const suivreLaMain: Avance = (t, racine) => {
  partager(racine, t);
  const prix = prixA(t);
  for (const e of racine.querySelectorAll<HTMLElement>('.fx-juger-lumiere')) {
    e.style.opacity = prix.force.toFixed(3);
    e.style.transform = `translate(${(prix.x * 100).toFixed(2)}%, ${((prix.y / CHAMP.hauteur) * 100).toFixed(2)}%)`;
    // Smaller by the edge of the plate: never cut.
    e.style.setProperty('--fx-juger-pres', serre(1 + prix.x).toFixed(3));
  }
  const { cote, force } = eclatA(t);
  let ici: readonly [number, number] | undefined;
  for (const p of trajetDe(racine)) {
    const part = serre((t - p.a) / p.d);
    // Drawn down to its end: one dash as long as it is ; whole, it needs none.
    if (p.ligne && part < 1)
      p.ligne.e.style.setProperty('--trace', `${p.ligne.long(part).toFixed(1)}px 9999px`);
    else p.ligne?.e.style.removeProperty('--trace');
    if (p.cote === cote && (!ici || t >= p.a)) ici = p.bout(part);
  }
  for (const e of racine.querySelectorAll<HTMLElement>('.fx-juger-bout')) {
    e.dataset['cote'] = cote;
    e.style.opacity = force.toFixed(3);
    if (ici) e.style.transform = `translate(${ici[0].toFixed(1)}px, ${ici[1].toFixed(1)}px)`;
  }
};

/** The trade itself: the market, his entry and his stop (what he decided, in blue), the fall, then the market without him. */
function TradePerdu() {
  return (
    <div className="fx-juger-marche" aria-hidden="true">
      <span className="fx-juger-enjeu" data-pas="" style={pas(A_ENTREE, TRADE_DURE)} />
      {(['entree', 'stop'] as const).map((niveau) => (
        <span
          key={niveau}
          className="fx-juger-niveau"
          data-niveau={niveau}
          data-pas=""
          style={pas(A_ENTREE, TRADE_DURE)}
        />
      ))}
      <span className="fx-juger-eclat">
        <span className="fx-juger-lumiere">
          <span className="fx-juger-fil" />
          <span className="fx-juger-halo" />
        </span>
      </span>
      <div className="fx-juger-suite">
        <div
          className="fx-bougies fx-juger-bougies"
          data-marche="apres"
          data-pas=""
          style={pas(A_APRES, 0.06)}
        >
          <Bougies bougies={APRES} champ={CHAMP} eteintes />
        </div>
      </div>
      <div className="fx-bougies fx-juger-bougies" data-marche="trade">
        <Bougies
          bougies={TRADE}
          champ={CHAMP}
          styleDe={(rang) => {
            const { de, duree } = momentDe(rang - DEJA_LA);
            return rang < DEJA_LA
              ? pas(-1, 0.5)
              : pas(A_ENTREE + TRADE_DURE * de, TRADE_DURE * duree);
          }}
        />
      </div>
      <span className="fx-juger-point" data-point="entree" />
      <span className="fx-juger-point" data-point="stop" />
      <span className="fx-juger-lumiere">
        <span className="fx-juger-point" data-point="prix" />
      </span>
    </div>
  );
}

/** A soft line that leaves the loss, in a box the sheet stretches: one stroke, one light. */
function LigneDouce({ cote, de, duree }: { cote: 'accuser' | 'juger'; de: number; duree: number }) {
  return (
    <span
      className="fx-juger-ligne"
      data-ligne={cote}
      data-passe={cote}
      data-pas=""
      style={pas(de, duree)}
      aria-hidden="true"
    >
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" focusable="false">
        <path data-ligne-de={cote} d={traceDe(LIGNES[cote]!)} />
        {cote === 'juger' ? <path data-ligne-de="etroit" d={traceDe(JUGER_ETROIT)} /> : null}
      </svg>
    </span>
  );
}

/** What an outcome says without a word: the same trade lost, ended on his stop (blue, what he had decided) or past it. */
function LaPerte({ issue }: { issue: 'suivi' | 'ecart' }) {
  const id = useId();
  const d = petitePerte(issue);
  const { largeur, hauteur, depart, entree, stop, perte } = PETITE;
  // A surface and a level are brighter where they matter, and melt: none of them ends on a wall.
  const rampes = { enjeu: [depart, perte], trop: [perte, 112], stop: [0, largeur] } as const;
  return (
    <svg
      className="fx-juger-plan"
      data-issue={issue}
      viewBox={`0 0 ${largeur} ${hauteur}`}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {(['enjeu', 'trop', 'stop'] as const).map((nom) => (
          <linearGradient
            key={nom}
            id={id + nom}
            data-surface={nom}
            gradientUnits="userSpaceOnUse"
            x1={rampes[nom][0]}
            x2={rampes[nom][1]}
          >
            <stop data-bout="debut" offset="0" />
            <stop data-bout="plein" offset={nom === 'stop' ? 0.2 : 0.6} />
            <stop data-bout="suite" offset="0.78" />
            <stop data-bout="fin" offset="1" />
          </linearGradient>
        ))}
      </defs>
      <path data-trait="enjeu" d={d.enjeu} style={{ fill: `url("#${id}enjeu")` }} />
      {d.trop ? <path data-trait="trop" d={d.trop} style={{ fill: `url("#${id}trop")` }} /> : null}
      <path
        data-trait="stop"
        d={`M2 ${stop}H${largeur - 2}`}
        style={{ stroke: `url("#${id}stop")` }}
      />
      <path data-trait="fait" d={d.chute} />
      {d.suite ? <path data-trait="suite" d={d.suite} /> : null}
      <circle data-trait="depart" cx={depart} cy={entree} r={5} />
      <circle
        data-trait={d.suite ? 'perdu' : 'tenu'}
        cx={d.bout[0]}
        cy={d.bout[1]}
        r={d.suite ? 4 : 5}
      />
    </svg>
  );
}

export function Schema(props: SchemaProps) {
  const lu = lire(props.lignes);
  const [tour, setTour] = useState(0);
  const permis = useMouvementPermis();
  if (!lu) return <SchemaEnConstruction {...props} />;
  const n = lu.cibles.length;
  const part = D_CIBLES / n;
  // The line he accuses along loses its light from one target to the next.
  const reste = (k: number) => `${Math.round(100 - (72 * k) / n)}%`;
  return (
    <SurfaceSchema
      id={props.id}
      titre={T['schema.deux-facons-de-juger-une-perte.titre']}
      consigne={T['schema.tenue.consigne-point']}
      onRejouer={permis ? () => setTour((t) => t + 1) : undefined}
    >
      <Tenue rejeu={tour} duree={DUREE} className="fx-juger" onAvance={suivreLaMain}>
        <span className="fx-juger-nappe" aria-hidden="true">
          <span className="fx-juger-bout" data-bout="lumiere">
            <span className="fx-juger-halo" />
          </span>
        </span>
        <div className="fx-juger-scene">
          <TradePerdu />
          {/* The loss is the station every line leaves from: his stop, touched. */}
          <p className="fx-juger-racine" data-copie="">
            <span
              className="fx-juger-racine-point"
              data-pas=""
              style={pas(A_PERTE, 0.02)}
              aria-hidden="true"
            />
            <span
              className="fx-juger-racine-mot"
              data-pas=""
              style={pas(A_PERTE + 0.005, 0.08)}
              onPointerDown={laisser}
            >
              {T['schema.deux-facons-de-juger-une-perte.racine']}
            </span>
          </p>
          {/* Two lines leave the loss, each to its own side: accusing is never a follow-up of his decision (the blue one is
              under the words, so that on a phone it reaches the second column in one stroke). */}
          <LigneDouce cote="accuser" de={A_FOURCHE} duree={0.07} />
        </div>
        <div className="fx-juger-chemins" onPointerDown={laisser}>
          <LigneDouce cote="juger" de={A_JUGER} duree={0.11} />
          <div className="fx-juger-chemin" data-chemin="exterieur">
            <p
              className="fx-juger-rang fx-juger-tete"
              data-forme="tronc"
              data-passe="accuser"
              data-pas=""
              style={pas(A_ACCUSER, 0.04, { '--de': '100%', '--vers': '100%' })}
            >
              <span className="fx-juger-contenu">{lu.exterieur}</span>
            </p>
            <ul className="fx-juger-branches">
              {lu.cibles.map((cible, i) => {
                const a = A_CIBLES + i * part;
                return (
                  <li
                    key={cible}
                    className="fx-juger-rang"
                    data-forme="branche"
                    data-passe="accuser"
                    data-pas=""
                    style={pas(a, part * 0.3, { '--de': reste(i), '--vers': reste(i + 1) })}
                  >
                    <span className="fx-juger-contenu">
                      <span
                        className="fx-juger-cible"
                        data-pas=""
                        style={pas(a + part * 0.45, part * 0.5)}
                      >
                        <span className="fx-juger-cible-mot">{cible}</span>
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <p
              className="fx-juger-rang fx-juger-rien"
              data-forme="fin"
              data-passe="accuser"
              data-pas=""
              style={pas(A_RIEN, 0.04, { '--de': reste(n), '--vers': '0%' })}
            >
              <span className="fx-juger-contenu">{lu.rien}</span>
            </p>
          </div>
          <div className="fx-juger-chemin" data-chemin="decision">
            <p
              className="fx-juger-rang fx-juger-tete"
              data-forme="tronc"
              data-passe="juger"
              data-pas=""
              style={pas(A_JUGER + 0.11, 0.03, { '--de': '100%', '--vers': '100%' })}
            >
              <span className="fx-juger-contenu">{lu.decision}</span>
            </p>
            <p
              className="fx-juger-rang fx-juger-question"
              data-forme="tronc"
              data-passe="juger"
              data-pas=""
              style={pas(A_JUGER + 0.14, 0.04, { '--de': '100%', '--vers': '100%' })}
            >
              <span className="fx-juger-contenu">{lu.question}</span>
            </p>
            <ul className="fx-juger-branches">
              {lu.issues.map((issue, i) => (
                <li
                  key={issue.nom}
                  className="fx-juger-rang"
                  data-forme={i === lu.issues.length - 1 ? 'dernier' : 'branche'}
                  data-passe="juger"
                  data-pas=""
                  style={pas(A_JUGER + 0.18 + i * 0.05, 0.05, {
                    '--de': '100%',
                    '--vers': '100%',
                  })}
                >
                  <span className="fx-juger-contenu fx-juger-issue">
                    {/* The block's own colon stays: read aloud, the name and what follows it do not run together. */}
                    <span className="fx-juger-issue-nom">{`${issue.nom}${FINE}:`}</span>
                    <span className="fx-juger-issue-suite">{issue.suite}</span>
                    <LaPerte issue={estEcart(issue.nom) ? 'ecart' : 'suivi'} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <span className="fx-juger-bout" data-bout="marque" aria-hidden="true" />
      </Tenue>
    </SurfaceSchema>
  );
}
