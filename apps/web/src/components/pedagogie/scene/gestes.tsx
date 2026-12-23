import { Fragment, type ReactNode, useEffect, useRef, useState } from 'react';

import { COPY, typographier } from '@/lib/pedagogie/copy';
import { enMorceaux, motDuMetier, type MotDuMetier } from '@/lib/pedagogie/glossaire';
import { VU, optionsDe, type Geste, type Moment, type Reponses } from '@/lib/pedagogie/scene';

import type { Passage } from './kit';

/** A compound (« dix-huit ») stays on one line in a title, unless it is too long to be held there. */
const COMPOSE = /(\S*[\p{L}\p{N}]-[\p{L}\p{N}]\S*)/u;
const COMPOSE_MAX = 18;
/** What a word of the trade opens ; told by the scene, once for every line it writes. */
export type OuvrirMot = (mot: MotDuMetier) => void;
/** A word of the trade, in its sentence: one touch says what it means, over the scene. */
export function MotTouche({
  mot,
  ouvrir,
  children,
}: {
  mot: MotDuMetier;
  ouvrir: OuvrirMot;
  children: ReactNode;
}): ReactNode {
  return (
    <button
      type="button"
      className="fx-mot"
      data-mot={mot}
      aria-haspopup="dialog"
      onClick={() => ouvrir(mot)}
    >
      <span>{children}</span>
    </button>
  );
}
/**
 * Words of a moment: the one French spacing of the app, `**` in strong. `marques`: the words of the trade read here for the
 * first time in the card ; each one is marked once.
 */
export function Mots({
  texte,
  unis = false,
  marques = [],
  ouvrir,
}: {
  texte: string;
  unis?: boolean;
  marques?: readonly MotDuMetier[] | undefined;
  ouvrir?: OuvrirMot | undefined;
}): ReactNode {
  const reste = new Set(ouvrir ? marques : []);
  const marquer = (m: string): ReactNode => {
    if (!ouvrir || reste.size === 0) return m;
    return enMorceaux(m).map((x, i) => {
      const mot = i % 2 ? motDuMetier(x) : null;
      if (!mot || !reste.delete(mot)) return <Fragment key={i}>{x}</Fragment>;
      return (
        <MotTouche key={i} mot={mot} ouvrir={ouvrir}>
          {x}
        </MotTouche>
      );
    });
  };
  const lire = (m: string) =>
    unis
      ? m.split(COMPOSE).map((x, i) =>
          i % 2 && x.length <= COMPOSE_MAX ? (
            <span key={i} className="fx-scene-uni">
              {x}
            </span>
          ) : (
            <Fragment key={i}>{marquer(x)}</Fragment>
          ),
        )
      : marquer(m);
  return typographier(texte)
    .split('**')
    .map((m, i) =>
      i % 2 ? <strong key={i}>{lire(m)}</strong> : <Fragment key={i}>{lire(m)}</Fragment>,
    );
}
/** The longest piece of a title that never breaks, in signs: its size gives way before a word does. */
export const motLong = (texte: string): number =>
  Math.max(
    ...texte
      .replace(/\*\*/g, '')
      .split(/\s+/)
      .flatMap((m) => (m.length <= COMPOSE_MAX ? [m] : m.split('-')))
      .map((m) => m.length),
  );

/**
 * The room of the longest of these sentences, kept from the first image: when one is said, nothing moves under his finger and
 * the stage does not give way. Their words stay out of the page (an attribute), so nobody reads them early.
 */
export function Place({
  textes,
  children,
}: {
  textes: readonly string[];
  children: ReactNode;
}): ReactNode {
  return (
    <div className="fx-scene-place">
      {children}
      {[...new Set(textes)].filter(Boolean).map((t) => (
        <span key={t} data-texte={typographier(t).replace(/\*\*/g, '')} aria-hidden="true" />
      ))}
    </div>
  );
}
/** Every verdict this gesture can give. */
export const verdictsDe = (g: Geste, r: Reponses): readonly string[] =>
  g.type === 'choix'
    ? optionsDe(g, r).map((o) => o.retour)
    : g.type === 'ranger'
      ? g.items.flatMap((i) => i.retours)
      : g.type === 'nombre'
        ? [g.vrai?.retour ?? '']
        : g.type === 'scene'
          ? [g.consigne]
          : [];

export interface GesteProps<G extends Geste> {
  readonly g: G;
  readonly m: Moment;
  readonly reponses: Reponses;
  /** Keeps his answer ; the frame tells the actor. `dit`: the verdict, when the answer kept is not enough to find it. */
  readonly repondre: (valeur: unknown, passage: Passage, dit?: string) => void;
  /** The image plays: its result is not said yet. */
  readonly retenu: boolean;
  /** The result is said, the time to read it runs. */
  readonly lit: boolean;
  /** The id of the title that names the group. */
  readonly nom: string;
  /** What stands under a trace once it is whole: the sentence he may add. */
  readonly sous?: ReactNode;
}
type De<T extends Geste['type']> = Extract<Geste, { type: T }>;

function Marque({ juste }: { juste: boolean }) {
  return (
    <svg className="fx-scene-marque" viewBox="0 0 22 22" aria-hidden="true">
      <path d={juste ? 'M4 11.5l5 5L18 6' : 'M6 6l10 10M16 6L6 16'} />
    </svg>
  );
}

/** The candle of an answer: its wick, then its body. */
const BOUGIES = { hausse: [8, 19], baisse: [7, 21], hesite: [15, 4] } as const;
function Bougie({ sorte }: { sorte: keyof typeof BOUGIES }) {
  const [y, h] = BOUGIES[sorte];
  return (
    <svg className="fx-scene-bougie" data-sens={sorte} viewBox="0 0 34 34" aria-hidden="true">
      <path d="M17 3v28" />
      <rect x="11" y={y} width="12" height={h} rx="1.5" />
    </svg>
  );
}

/** Two short answers stand side by side ; four, two by two. */
const COTE_SIGNES = 16;
/** A whole line answers, never a small round ; a wrong one closes nothing. */
function Choix({ g, m, reponses, repondre, retenu, nom }: GesteProps<De<'choix'>>) {
  const options = optionsDe(g, reponses);
  const v = reponses[m.id];
  const juge = !g.libre && !retenu;
  const juste = juge && typeof v === 'number' && options[v]?.juste === true;
  const cote =
    options.length % 2 === 0 && options.every((o) => !o.dessin && o.texte.length <= COTE_SIGNES);
  return (
    <div
      className="fx-scene-choix"
      role="group"
      aria-labelledby={nom}
      data-juge={juste ? '' : undefined}
      data-cote={cote ? '' : undefined}
    >
      {options.map((o, i) => (
        <button
          key={o.texte}
          type="button"
          data-entre=""
          aria-pressed={v === i}
          data-juste={juste && v === i ? '' : undefined}
          data-phare={o.phare ? '' : undefined}
          onClick={() => repondre(i, { choix: i, juste: o.juste })}
        >
          {o.dessin ? <Bougie sorte={o.dessin} /> : null}
          <span>
            <Mots texte={o.texte} />
          </span>
          {juge && v === i ? <Marque juste={o.juste} /> : null}
        </button>
      ))}
    </div>
  );
}

/** His number ; then, when the card holds the true one, that one in its place, and his own still said under it. */
function Nombre({ g, m, reponses, repondre, retenu }: GesteProps<De<'nombre'>>) {
  const v = typeof reponses[m.id] === 'number' ? (reponses[m.id] as number) : g.depart;
  const vu = g.vrai !== null && reponses[VU(m.id)] === 1;
  const vrai = vu && !retenu ? g.vrai : null;
  return (
    <div className="fx-scene-compteur">
      <p className="fx-scene-nombre" data-entre="" aria-hidden={vrai ? undefined : true}>
        <span key={vrai ? 'vrai' : 'sien'} className="fx-scene-val">
          {vrai ? vrai.valeur : v}
        </span>
        <small> {typographier(g.unite)}</small>
      </p>
      {vu ? (
        <p className="fx-scene-estime">
          <Mots texte={COPY['scene.estime'].replace('{v}', String(v))} />
        </p>
      ) : (
        <input
          className="fx-scene-glisse"
          data-entre=""
          type="range"
          min={g.min}
          max={g.max}
          step={g.pas}
          value={v}
          aria-label={typographier(g.nom)}
          aria-valuetext={`${v} ${g.unite}`}
          style={{ ['--v' as string]: ((v - g.min) / (g.max - g.min)) * 100 }}
          onChange={(e) => repondre(Number(e.target.value), { valeur: Number(e.target.value) })}
        />
      )}
    </div>
  );
}

/** One thing at a time, and two or three places to put it. */
function Ranger({ g, m, reponses, repondre, retenu, lit, nom }: GesteProps<De<'ranger'>>) {
  const faits = Array.isArray(reponses[m.id]) ? (reponses[m.id] as number[]) : [];
  const [juste, setJuste] = useState(false);
  // Put in its place, a thing stays until its reason has been read.
  const reste = juste && (retenu || lit);
  const fini = faits.length >= g.items.length;
  const k = Math.min(reste || fini ? faits.length - 1 : faits.length, g.items.length - 1);
  const item = g.items[k]!;
  const ferme = retenu || reste || fini;
  const mettre = (i: number) => {
    const bon = item.bonne === i;
    setJuste(bon);
    repondre(bon ? [...faits, i] : faits, { item: k, range: i, juste: bon }, item.retours[i] ?? item.retours[0]!); // prettier-ignore
  };
  return (
    <div className="fx-scene-ranger">
      <Place textes={g.items.map((i) => i.texte)}>
        <p key={k} className="fx-scene-item" data-entre="" aria-live="polite">
          <Mots texte={item.texte} />
        </p>
      </Place>
      <div
        className="fx-scene-cases"
        role="group"
        aria-labelledby={nom}
        data-entre=""
        data-fini={fini ? '' : undefined}
      >
        {g.cases.map((c, i) => (
          <button
            key={c}
            type="button"
            aria-disabled={ferme ? 'true' : undefined}
            onClick={() => {
              if (!ferme) mettre(i);
            }}
          >
            {typographier(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A trace: one question at a time, never judged one by one. What he has answered stays above, one touch reopens it ; what he
 * had already said elsewhere is there from the start. The room of the longest question is kept for all of them.
 */
function Fiche({ g, m, reponses, repondre, sous }: GesteProps<De<'fiche'>>) {
  const lues = Array.isArray(reponses[m.id])
    ? (reponses[m.id] as (number | null)[])
    : g.champs.map(() => null);
  const [rouvre, setRouvre] = useState<number | null>(null);
  const manque = g.champs.findIndex((_, k) => typeof lues[k] !== 'number');
  const fin = g.champs.length;
  const ici = rouvre ?? (manque < 0 ? fin : manque);
  const cadre = useRef<HTMLDivElement>(null);
  const avant = useRef(ici);
  useEffect(() => {
    if (avant.current === ici) return;
    avant.current = ici;
    // The answer he pressed has left with its question: the next one takes the focus, and is read.
    cadre.current?.querySelector<HTMLElement>('[data-ici]')?.focus({ preventScroll: true });
  }, [ici]);
  const garder = (k: number, v: number) => {
    const tout = g.champs.map((_, q) => (q === k ? v : (lues[q] ?? null)));
    repondre(tout, { champ: k, valeur: v, tout });
    setRouvre(null);
  };
  /** Whole, it is read again: each answer beside its question. Before, the answers alone, small, above the next question. */
  const dites = (entieres: boolean) =>
    g.champs.map((c, k) => {
      const v = lues[k];
      if (typeof v !== 'number' || k === ici) return null;
      const reponse = c.options[v]!;
      return (
        <button
          key={c.question}
          type="button"
          aria-label={typographier(
            COPY['scene.fiche.changer']
              .replace('{question}', c.question)
              .replace('{reponse}', reponse),
          )}
          onClick={() => setRouvre(k)}
        >
          {entieres ? <span>{typographier(c.question)}</span> : null}
          <b>{typographier(reponse)}</b>
        </button>
      );
    });
  return (
    <div
      className="fx-scene-fiche"
      ref={cadre}
      data-entre=""
      data-pleine={ici === fin ? '' : undefined}
    >
      {ici === fin ? null : <div className="fx-scene-dites">{dites(false)}</div>}
      <div className="fx-scene-place">
        {g.champs.map((c, k) => (
          <fieldset
            key={c.question}
            tabIndex={-1}
            inert={k !== ici}
            data-ici={k === ici ? '' : undefined}
          >
            <legend>{typographier(c.question)}</legend>
            <div>
              {c.options.map((o, i) => (
                <button
                  key={o}
                  type="button"
                  aria-pressed={lues[k] === i}
                  onClick={() => garder(k, i)}
                >
                  {typographier(o)}
                </button>
              ))}
            </div>
          </fieldset>
        ))}
        {ici === fin ? (
          <div className="fx-scene-dites" tabIndex={-1} data-ici="">
            {dites(true)}
            {sous}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/** The gesture of a moment, once the page is alive ; the writing and the stage are drawn by the frame. */
export function GesteDuMoment(props: GesteProps<Geste>): ReactNode {
  const { g } = props;
  if (g.type === 'choix') return <Choix {...props} g={g} />;
  if (g.type === 'nombre') return <Nombre {...props} g={g} />;
  if (g.type === 'ranger') return <Ranger {...props} g={g} />;
  if (g.type === 'fiche') return <Fiche {...props} g={g} />;
  return null;
}

/** The same gesture in the page read without its script: its words, all of them, and no button that would do nothing. */
export function GesteLu({ g }: { g: Geste }): ReactNode {
  const liste =
    g.type === 'choix'
      ? optionsDe(g, {}, true).map((o) => o.texte)
      : g.type === 'ranger'
        ? g.items.map((i) => `${i.texte} : ${g.cases[i.bonne]}`)
        : g.type === 'fiche'
          ? g.champs.map((c) => `${c.question} ${c.options.join(', ')}`)
          : g.type === 'nombre' && g.vrai
            ? [`**${g.vrai.valeur}** ${g.unite}. ${g.vrai.retour}`]
            : [];
  if (liste.length === 0) return null;
  return (
    <ul className="fx-scene-liste">
      {liste.map((l, i) => (
        <li key={i}>
          <Mots texte={l} />
        </li>
      ))}
    </ul>
  );
}
