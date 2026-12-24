'use client';

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react';

import { REPERES_MAX } from '@/components/pedagogie/scene/acteurs/salle';
import {
  creerLieu,
  type Lieu,
  type Moment,
  type Reperes,
} from '@/components/pedagogie/scene/salle-avant';
import { focusPerdu } from '@/components/pedagogie/titre-qui-prend-le-focus';
import { COPY, typographier } from '@/lib/pedagogie/copy';

/**
 * The room before the written course: his first answers, the video, the question that validates it, in one place that owns the
 * screen. It opens over the module's page by his touch, never by itself, and gives the page back as it was.
 *
 * It presents, it does not replace: the before-test (avant-test.tsx) and the gate (porte-video.tsx) keep their state, their
 * writes and their boundary where the page put them ; while the room shows their moment, their screen is drawn in it.
 */
export type VueDeLaSalle = 'avant' | 'video' | 'lecture' | 'porte';

/** Where he is among the questions before the video. */
export type FilDeLaSalle = { readonly faits: number; readonly total: number; readonly ou: string };

export type SalleDuModule = {
  /** What the room shows ; null: it is closed. */
  readonly vue: VueDeLaSalle | null;
  /** Where the screen of the moment is drawn ; null until the room stands. */
  readonly corps: HTMLElement | null;
  /** Its image ; null until it lives. Every gesture works without it. */
  readonly lieu: Lieu | null;
  /** `depuis`: only if the room still shows this one, so a late answer of the server never moves him. */
  readonly aller: (
    vue: VueDeLaSalle | null,
    options?: { readonly depuis?: VueDeLaSalle; readonly note?: boolean },
  ) => void;
  /** Plays the video of this key from this second ; without one, from where he left it. */
  readonly revoir: (cleVideo: string, depuisSec?: number) => void;
  /** Once this long has passed on the clock of the room ; at once without its image. */
  readonly apres: (ms: number, fin: () => void) => void;
  /** This second of the video of this key, as a part of its length. */
  readonly partDe: (cleVideo: string, sec: number) => number;
  readonly poserFil: (fil: FilDeLaSalle | null) => void;
};

const Contexte = createContext<SalleDuModule | null>(null);
export const SalleDuModuleProvider = Contexte.Provider;
/** The room of the module ; null for a screen rendered alone (its own tests, the atelier), which then stays in its page. */
export const useSalle = () => useContext(Contexte);

/** Says the moment to the image, once it lives, and each time the moment changes. */
export function useMoment(
  moment: Moment | null,
  { pas = 0, part = 0, minute = '' }: { pas?: number; part?: number; minute?: string } = {},
): void {
  const lieu = useSalle()?.lieu ?? null;
  useEffect(() => {
    if (lieu && moment) lieu.joue(moment, { pas, part, minute });
  }, [lieu, moment, pas, part, minute]);
}

/** The thread of the room, while this screen shows. */
export function useFil(fil: FilDeLaSalle | null): void {
  const poser = useSalle()?.poserFil;
  const { faits = 0, total = 0, ou = '' } = fil ?? {};
  useLayoutEffect(() => {
    if (!poser || total === 0) return undefined;
    poser({ faits, total, ou });
    return () => poser(null);
  }, [poser, faits, total, ou]);
}

const LETTRES = ['gros', 'moyen', 'fin'] as const;
/** The largest letters that hold: a long question never hides its last answer if smaller ones show it. */
function ajuster(mots: HTMLElement): void {
  for (const t of LETTRES) {
    mots.dataset['lettres'] = t;
    if (mots.scrollHeight <= mots.clientHeight + 1) return;
  }
}

/** « juges-tu », « qu'est-ce »: a question never breaks its line inside its own verb. */
const VERBE = /(\S+-(?:tu|ce|toi|t-il|t-on)(?![\p{L}-]))/u;
/** What a statement asks, in the one French spacing of the app. */
export function Demande({ texte }: { texte: string }): ReactNode {
  return typographier(texte)
    .split(VERBE)
    .map((m, i) =>
      i % 2 ? (
        <span key={i} className="fx-scene-uni">
          {m}
        </span>
      ) : (
        m
      ),
    );
}

/** The words of a moment, laid on the room. `cle` names the screen: another one is read from its title. */
export function Mots({ cle, children }: { cle: string; children: ReactNode }) {
  const lieu = useSalle()?.lieu ?? null;
  const boite = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const mots = boite.current;
    if (!mots) return undefined;
    ajuster(mots);
    mots.scrollTo?.(0, 0);
    const titre = mots.querySelector<HTMLElement>('[data-titre], .fx-certitude-ligne');
    if (titre) {
      titre.tabIndex = -1;
      titre.focus({ preventScroll: true });
    }
    const tailles =
      typeof ResizeObserver === 'function' ? new ResizeObserver(() => ajuster(mots)) : null;
    if (mots.closest('.fx-av')) tailles?.observe(mots.closest('.fx-av')!);
    return () => tailles?.disconnect();
  }, [cle]);
  useEffect(() => lieu?.mesurer(1100), [lieu, cle]);
  return (
    <div ref={boite} className="fx-scene-mots fx-av-mots">
      <section className="fx-scene-moment" data-la="">
        {children}
      </section>
    </div>
  );
}

/** The time he has to take the light back before his answer leaves. */
export const ATTENTE_REPRISE_MS = 1050;

/**
 * « À quel point en es-tu sûr ? » under the hand: he slides the light along the line and lets go over a word, or touches the
 * word. The words are the three buttons that send the form, unchanged ; the keyboard presses them as always.
 */
export function useLumiere(actif: boolean, boite: RefObject<HTMLElement | null>): void {
  const lieu = useSalle()?.lieu ?? null;
  useEffect(() => {
    const zone = boite.current?.querySelector<HTMLElement>('.fx-certitude-envoi');
    if (!actif || !lieu || !zone) return undefined;
    const boutons = [...zone.querySelectorAll('button')];
    let tenue = false;
    let main = false;
    let sous = -1;
    const vif = (n: number) => {
      if (n !== sous && n >= 0) navigator.vibrate?.(8);
      sous = n;
      boutons.forEach((b, i) => b.toggleAttribute('data-vif', i === n));
    };
    const prend = (e: PointerEvent) => {
      if (e.button !== 0 || !e.isPrimary || boutons[0]?.getAttribute('aria-disabled')) return;
      lieu.oublie('envoi');
      [tenue, main] = [true, true];
      zone.setPointerCapture?.(e.pointerId);
      vif(lieu.tendre(e.clientX));
    };
    const tire = (e: PointerEvent) => {
      if (tenue) vif(lieu.tendre(e.clientX));
    };
    const lache = (e: PointerEvent) => {
      if (!tenue) return;
      tenue = false;
      const n = e.type === 'pointerup' ? lieu.tendre(e.clientX) : -1;
      lieu.pose(n);
      vif(n);
      if (n >= 0) lieu.apres(ATTENTE_REPRISE_MS, () => boutons[n]?.click(), 'envoi');
    };
    // The hand has its moment to take the light back: its own click would send at once.
    const clic = (e: MouseEvent) => {
      if (!main || e.detail === 0) return;
      main = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const vise = (e: FocusEvent) => {
      const n = boutons.findIndex((b) => b === e.target && b.matches(':focus-visible'));
      if (n < 0 || main) return;
      lieu.pose(n);
      vif(n);
    };
    zone.addEventListener('pointerdown', prend);
    zone.addEventListener('pointermove', tire);
    zone.addEventListener('pointerup', lache);
    zone.addEventListener('pointercancel', lache);
    zone.addEventListener('click', clic, true);
    zone.addEventListener('focusin', vise);
    return () => {
      zone.removeEventListener('pointerdown', prend);
      zone.removeEventListener('pointermove', tire);
      zone.removeEventListener('pointerup', lache);
      zone.removeEventListener('pointercancel', lache);
      zone.removeEventListener('click', clic, true);
      zone.removeEventListener('focusin', vise);
      lieu.oublie('envoi');
    };
  }, [actif, lieu, boite]);
}

const calme = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clair = () => document.documentElement.classList.contains('light');

/** The screen of light on a page, still and without a card: its line at this part of the video, and the minute it stands at. */
export function EcranDeLumiere({ part, minute }: { part: number; minute?: string | undefined }) {
  return (
    <span className="fx-av-affiche" style={{ ['--p' as string]: part }} aria-hidden="true">
      {minute ? <span className="fx-av-minute">{minute}</span> : null}
    </span>
  );
}

/**
 * The room, over the page. Its root holds the player apart from all the rest, which lives only while the room stands: closed
 * (`vue` null), it keeps a player that waits for him, hidden, since a frame taken out of the page starts again from nothing.
 */
export function SalleAvant({
  nom,
  vue,
  lecteur,
  ...lieu
}: {
  nom: string;
  vue: VueDeLaSalle | null;
  lecteur: ReactNode;
} & Omit<ComponentProps<typeof LieuOuvert>, 'racine'>) {
  const racine = useRef<HTMLDivElement>(null);
  const ouverte = vue !== null;
  return (
    <div
      ref={racine}
      className="fx-scene fx-av"
      hidden={!ouverte}
      data-prise={ouverte ? '' : undefined}
      data-vue={vue ?? undefined}
      role={ouverte ? 'dialog' : undefined}
      aria-modal={ouverte || undefined}
      aria-label={ouverte ? nom : undefined}
    >
      {ouverte ? <LieuOuvert racine={racine} {...lieu} /> : null}
      {lecteur}
    </div>
  );
}

/** Its image, its thread, its cross, and the place where the screen of the moment is drawn. */
function LieuOuvert({
  racine,
  fil,
  reperes,
  coupe,
  saut,
  quitter,
  suite,
  surPret,
  face,
  children,
}: {
  racine: RefObject<HTMLDivElement | null>;
  fil: FilDeLaSalle | null;
  reperes: Reperes;
  coupe: number;
  saut: readonly [number, number];
  /** One step back: from the player to where he touched it, from anywhere else to the page. */
  quitter: () => void;
  /** What the door opens on. */
  suite: string;
  surPret: (pret: { readonly corps: HTMLElement; readonly lieu: Lieu | null } | null) => void;
  /** What stands on the screen of light. */
  face: ReactNode;
  children: ReactNode;
}) {
  const corps = useRef<HTMLDivElement>(null);
  const [depart] = useState(() => ({ reperes, coupe, saut }));
  // Read before any screen of the room takes the focus: the control he touched.
  const [touche] = useState(() => document.activeElement);
  useLayoutEffect(() => {
    if (!corps.current) return undefined;
    surPret({ corps: corps.current, lieu: null });
    return () => surPret(null);
  }, [surPret]);
  // The words stand first ; the image comes right after them, so his touch is never waited for.
  useEffect(() => {
    const [r, c] = [racine.current, corps.current];
    if (!r || !c) return undefined;
    const la = <T extends Element>(s: string) => r.querySelector<T>(s) as T;
    const lieu = creerLieu(
      {
        racine: r,
        toile: la<HTMLCanvasElement>('.fx-av-toile'),
        secours: la<HTMLElement>('.fx-av-secours'),
        cadre: la<HTMLElement>('.fx-scene-cadre'),
        face: la<HTMLElement>('.fx-av-face'),
        seuil: la<HTMLElement>('.fx-av-seuil'),
        minute: la<HTMLElement>('.fx-av-minute'),
        graine: la<HTMLElement>('.fx-av-graine'),
      },
      { calme, clair, ...depart },
    );
    surPret({ corps: c, lieu });
    const mesurer = () => lieu.mesurer(0);
    const tailles = typeof ResizeObserver === 'function' ? new ResizeObserver(mesurer) : null;
    tailles?.observe(r);
    void document.fonts?.ready.then(mesurer);
    const theme = new MutationObserver(mesurer);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      tailles?.disconnect();
      theme.disconnect();
      lieu.fini();
    };
  }, [racine, depart, surPret]);
  // The page behind is out of reach while the room stands (formation-scene.css) ; closed, he finds his place again.
  useEffect(() => {
    return () => {
      if (!focusPerdu()) return;
      if (touche instanceof HTMLElement && touche.isConnected)
        touche.focus({ preventScroll: true });
      if (focusPerdu()) document.querySelector<HTMLElement>('h1[tabindex="-1"]')?.focus();
    };
  }, [touche]);
  const sortir = useRef(quitter);
  useEffect(() => {
    sortir.current = quitter;
  });
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) sortir.current();
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, []);
  return (
    <>
      <canvas className="fx-av-toile" aria-hidden="true" />
      <div className="fx-av-secours" aria-hidden="true">
        <i data-porte="" />
        <i data-reflet="" />
        <i data-ecran="" />
        {Array.from({ length: REPERES_MAX }, (_, i) => (
          <i key={i} data-repere="" />
        ))}
      </div>
      <div className="fx-av-voile" aria-hidden="true" />
      <div className="fx-scene-cadre" aria-hidden="true" />
      <header className="fx-scene-fil">
        <button
          type="button"
          className="fx-scene-sortir"
          aria-label={COPY['scene.loin.fermer']}
          onClick={quitter}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 4l12 12M16 4L4 16" />
          </svg>
        </button>
        <div className="fx-scene-segs" aria-hidden="true">
          {Array.from({ length: fil?.total ?? 0 }, (_, i) => (
            <span key={i} style={{ ['--p' as string]: i < fil!.faits ? 1 : 0 }} />
          ))}
        </div>
        <span className="fx-scene-ou" aria-hidden="true">
          {fil?.ou}
        </span>
      </header>
      <div ref={corps} className="fx-av-corps">
        {children}
      </div>
      <div className="fx-av-face">
        {face}
        <span className="fx-av-minute" aria-hidden="true" />
      </div>
      <p className="fx-av-seuil" aria-hidden="true">
        {suite}
      </p>
      <span className="fx-av-graine" aria-hidden="true" />
    </>
  );
}
