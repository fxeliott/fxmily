'use client';

import { Play } from 'lucide-react';
import Link from 'next/link';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

import {
  boutonPlein,
  type BoutonPlein,
  type EcranQuiAttend,
  type GesteDeLEtape,
} from '@/lib/pedagogie/bouton-plein';
import { COPY } from '@/lib/pedagogie/copy';
import { REPRISE_MARGE_SEC } from '@/lib/pedagogie/lecture-traces';
import { creerMesure, enTrace } from '@/lib/pedagogie/mesure-video';
import type { MesureVideo } from '@/lib/pedagogie/traces';
import { EVENEMENTS_SUIVIS, lireMessage, ORIGINE_VIMEO } from '@/lib/pedagogie/vimeo-messages';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

/**
 * A principal video of the module, as the server reads it in parcours.ts (`videosPrincipales`) ; on the module screen
 * with its key, where he left it and whether he is followed. Without them (a test, the atelier) nothing is measured.
 */
export type VideoAffiche = {
  readonly vimeoId: string;
  readonly duree: string;
  /** `<module>.video.<cle>` (`cleVideo`): the key of its traces, never the Vimeo id. */
  readonly cleVideo?: string;
  /** Where to resume, read by the server from his traces (`dernierePosition`) ; null: from the start. */
  readonly dernierePosition?: number | null;
  /** False: no listener, no subscription, no send, no resume, no label. */
  readonly suivi?: boolean;
  /**
   * The second to start at, asked by a link (the video page). In the frame's address (`#t=`), so it works
   * without any message to Vimeo, for a member followed or not ; it wins over where he left (no resume, no label).
   */
  readonly depart?: number;
  /** The line above the poster for this video (a moment the course no longer teaches), already worded by the copy. */
  readonly avant?: string;
};

/** What the video gate shows: its declaration, its form, its message once validated, or its empty bank. */
export type PhasePorte = 'declaration' | 'ouverte' | 'validee' | 'indisponible';

type Lecture = {
  readonly videos: readonly VideoAffiche[];
  readonly numero: number;
  /** The rank of the video playing, null while the poster shows. */
  readonly enCours: number | null;
  readonly lancer: (rang: number) => void;
  readonly leverQuestion: () => void;
  /** The one filled button of the screen, computed here once by `boutonPlein`. */
  readonly plein: BoutonPlein | null;
  readonly signalerPorte: (phase: PhasePorte | null) => void;
  readonly signalerAttente: (ecran: Exclude<EcranQuiAttend, 'porte'>, attend: boolean) => void;
  /** A screen held keeps the template of the module (`ModuleAuGabarit`). */
  readonly tenir: (cle: string, tenu: boolean) => void;
  readonly tenu: boolean;
};

const LectureDuModule = createContext<Lecture | null>(null);

function useLecture(): Lecture {
  const lecture = useContext(LectureDuModule);
  if (!lecture) throw new Error('AfficheVideo et BoutonRegarder vivent dans LecteurDuModule');
  return lecture;
}

/**
 * What the question before the video calls once answered or set aside ; null outside the module's player (a test,
 * the atelier), where no button waits on it.
 */
export function useLeverQuestionAvant(): (() => void) | null {
  return useContext(LectureDuModule)?.leverQuestion ?? null;
}

/**
 * Whether this button is the one `boutonPlein` names. Outside the module's player (a screen
 * rendered alone, in its own tests or the atelier) nothing decides for the screen: `horsDuLecteur` says what it shows.
 */
export function useEstPlein(bouton: BoutonPlein, horsDuLecteur: boolean): boolean {
  const lecture = useContext(LectureDuModule);
  return lecture ? lecture.plein === bouton : horsDuLecteur;
}

/**
 * The attribute of a screen whose button is the field's own (`BlocQuestionLibre` keeps its
 * class): set while the one filled button is another than `siens`, the sheet then calms it (`data-plein-ailleurs`).
 */
export function usePleinAilleurs(...siens: BoutonPlein[]): '' | undefined {
  const lecture = useContext(LectureDuModule);
  return lecture && !(lecture.plein && siens.includes(lecture.plein)) ? '' : undefined;
}

/** The gate tells the player what it shows ; gone, it says nothing any more. */
export function useSignalerPorte(phase: PhasePorte): void {
  const signaler = useContext(LectureDuModule)?.signalerPorte;
  useLayoutEffect(() => {
    if (!signaler) return;
    signaler(phase);
    return () => signaler(null);
  }, [signaler, phase]);
}

/** A screen of the panel stored, its « Continuer » waits ; gone or continued, it waits no more. */
export function useSignalerAttente(ecran: Exclude<EcranQuiAttend, 'porte'>, attend: boolean): void {
  const signaler = useContext(LectureDuModule)?.signalerAttente;
  useLayoutEffect(() => {
    if (!signaler || !attend) return;
    signaler(ecran, true);
    return () => signaler(ecran, false);
  }, [signaler, ecran, attend]);
}

/** A boundary held (from before its write to its « Continuer ») holds the module's template. */
export function useTenirGabarit(tenu: boolean): void {
  const tenir = useContext(LectureDuModule)?.tenir;
  const cle = useId();
  useLayoutEffect(() => {
    if (!tenir || !tenu) return;
    tenir(cle, true);
    return () => tenir(cle, false);
  }, [tenir, tenu, cle]);
}

const SEP = COPY['meta.separateur'];

const remplir = (gabarit: string, valeurs: Readonly<Record<string, string | number>>) =>
  Object.entries(valeurs).reduce((t, [k, v]) => t.replace(`{${k}}`, () => String(v)), gabarit);

const avec = <T,>(liste: readonly T[], x: T, garder: boolean): readonly T[] => {
  const sans = liste.filter((y) => y !== x);
  return garder ? [...sans, x] : sans;
};

/**
 * Vimeo's player without tracking (`dnt=1`), started by the touch that asked for it (`autoplay=1`). The CSP lets
 * this host frame and no other (next.config.ts, `frame-src https://player.vimeo.com`).
 */
function adresse(vimeoId: string, depart?: number): string {
  const base = `https://player.vimeo.com/video/${encodeURIComponent(vimeoId)}?dnt=1&autoplay=1`;
  // Vimeo's own start fragment, read by the player from its address: no message is needed to start there.
  return depart === undefined ? base : `${base}#t=${depart}s`;
}

/**
 * The player of the module screen: « Regarder la vidéo » puts the player in the place of
 * the poster, the one call to start the video (the button or the image, never both ; the button
 * keeps the same shape as « Commencer » and stays in the column that follows the reading). Nothing loads from Vimeo
 * before a touch. Once the player is put, and only for a member followed, the poster measures how the video is
 * watched (`useMesureDuCadre`) ; the declaration and the question that close the video step are not part of this
 * component, and no trace ever opens a step. It gathers what the screen shows (the server's props, then each screen's
 * signals) and computes its one filled button, once, by `boutonPlein`.
 */
export function LecteurDuModule({
  apresQuestion = false,
  seance = false,
  videoVue = false,
  etape = null,
  videos,
  numero,
  children,
}: {
  videos: readonly VideoAffiche[];
  numero: number;
  children: ReactNode;
  /** Read by the server: the opening poses its question before the video, whose button comes first. */
  apresQuestion?: boolean;
  /** His return on his sentence is due (its screen comes first). */
  seance?: boolean;
  /** The video step done: « Revoir », never the next gesture. */
  videoVue?: boolean;
  /** The open step whose screen is served, and where its gesture lives. */
  etape?: GesteDeLEtape | null;
}) {
  const [enCours, lancer] = useState<number | null>(null);
  const [questionLevee, setQuestionLevee] = useState(false);
  const leverQuestion = () => setQuestionLevee(true);
  const [porte, signalerPorte] = useState<PhasePorte | null>(null);
  const [attentes, setAttentes] = useState<readonly Exclude<EcranQuiAttend, 'porte'>[]>([]);
  const [tenus, setTenus] = useState<readonly string[]>([]);
  const signalerAttente = useCallback(
    (ecran: Exclude<EcranQuiAttend, 'porte'>, attend: boolean) =>
      setAttentes((a) => avec(a, ecran, attend)),
    [],
  );
  const tenir = useCallback(
    (cle: string, tenu: boolean) => setTenus((t) => avec(t, cle, tenu)),
    [],
  );
  const plein = boutonPlein({
    attendent: porte === 'validee' ? ['porte', ...attentes] : attentes,
    porteOuverte: porte === 'ouverte',
    seance,
    questionAvant: apresQuestion && !questionLevee,
    aRegarder: !videoVue && videos.length > 0 && !(enCours !== null && videos.length === 1),
    declaration: enCours !== null && porte === 'declaration',
    etape,
  });
  return (
    <LectureDuModule.Provider
      value={{
        videos,
        numero,
        enCours,
        lancer,
        leverQuestion,
        plein,
        signalerPorte,
        signalerAttente,
        tenir,
        tenu: tenus.length > 0,
      }}
    >
      {children}
    </LectureDuModule.Provider>
  );
}

/**
 * The module and its desktop template, which the
 * server writes (`panneauDuModule`). While a screen held waits for its « Continuer », the template keeps the value it had
 * before the page came back, so the message and its button never jump between « Valider » and « Continuer » ; the last
 * one left, it takes the server's. The first render is the server's own HTML.
 */
export function ModuleAuGabarit({
  className,
  panneau,
  titre,
  children,
}: {
  /** The class of the module, written by its page. */
  className: string;
  panneau: 'lourd' | 'leger';
  /** The id of the module's title. */
  titre: string;
  children: ReactNode;
}) {
  const { tenu } = useLecture();
  const [garde, setGarde] = useState(panneau);
  // The value before the page came back, kept from the render before (React: « storing information from previous renders »).
  if (!tenu && garde !== panneau) setGarde(panneau);
  return (
    <section className={className} data-panneau={tenu ? garde : panneau} aria-labelledby={titre}>
      {children}
    </section>
  );
}

/**
 * The open step that lives on another page (the written course, the test), its link
 * « Continuer » to the address its line gives ; rendered only while it is the one filled button, so never beside a
 * stronger one (never two « Continuer » on the screen). Its name says the step (WCAG 2.5.3).
 */
export function LienDeLEtape({
  href,
  nom,
  children,
}: {
  href: string;
  nom: string;
  children: ReactNode;
}) {
  return useEstPlein('etape:lien', true) ? (
    <Link href={href} className="fx-btn" aria-label={nom}>
      {children}
    </Link>
  ) : null;
}

/**
 * The poster: the cover that travelled from the entry (its `name`), with the length of each principal
 * video in a chip (« 19 min », or « Partie 1 sur 2 · 44 min » for the fifth module) ; once « Regarder la vidéo » is
 * touched, it gives way to the player. Never a control itself: one call to start, the button. No video
 * (the third module): the cover alone.
 */
export function AfficheVideo({ couverture }: { couverture: ReactNode }) {
  const { videos, numero, enCours } = useLecture();
  const cadre = useRef<HTMLIFrameElement>(null);
  // The touched control is gone: the focus goes to the player it put, never to the body (WCAG 2.4.3).
  useEffect(() => {
    if (enCours !== null) cadre.current?.focus();
  }, [enCours]);
  const lue = enCours === null ? undefined : videos[enCours];
  useMesureDuCadre(cadre, lue);
  if (lue && enCours !== null) {
    const titre =
      videos.length > 1
        ? remplir(COPY['lecteur.titre-partie'], { n: numero, i: enCours + 1, t: videos.length })
        : remplir(COPY['lecteur.titre'], { n: numero });
    return (
      <div className="fx-affiche fx-affiche-lecteur">
        {/* One frame per part: a new frame, not a new address in the same one, so the Back button leaves the page. */}
        <iframe
          key={lue.vimeoId}
          ref={cadre}
          src={adresse(lue.vimeoId, lue.depart)}
          title={titre}
          allow="autoplay; fullscreen; picture-in-picture"
        />
      </div>
    );
  }
  return (
    <div className="fx-affiche fx-plaque">
      {couverture}
      {videos.length > 0 ? (
        <span className="fx-affiche-parties">
          {videos.map((v, i) => {
            const reprise = repriseDe(v);
            return (
              <span data-empilement="" key={v.vimeoId} className="fx-affiche-puce fx-chiffre">
                {videos.length > 1
                  ? [remplir(COPY['lecteur.partie'], { i: i + 1, n: videos.length }), v.duree].join(
                      SEP,
                    )
                  : v.duree}
                {reprise === null ? null : (
                  <>
                    {SEP}
                    <span className="fx-affiche-reprise">
                      {remplir(COPY['lecteur.reprise'], { min: Math.floor(reprise / 60) })}
                    </span>
                  </>
                )}
              </span>
            );
          })}
        </span>
      ) : null}
    </div>
  );
}

/**
 * The line above the poster, for a video that shows a moment the course no longer
 * teaches (the second module's two averages). A paragraph of the module's head, so it reads right before the poster on
 * every width and never joins the grid of the screen ; it stays while the player is put, so the member can still skip.
 * No video with such a line: nothing is rendered, not even an empty element.
 */
export function LigneAvantVideo() {
  const { videos } = useLecture();
  const lignes = videos.filter((v) => v.avant);
  if (lignes.length === 0) return null;
  return (
    <>
      {lignes.map((v) => (
        <p key={v.vimeoId} className="fx-affiche-avant">
          {v.avant}
        </p>
      ))}
    </>
  );
}

/** A resume worth offering: a member followed, a position past the first seconds (the server checked the end). */
function repriseDe(video: VideoAffiche | undefined): number | null {
  // A start asked by a link wins: neither the label nor the move to where he left.
  if (video?.depart !== undefined) return null;
  const position = video?.suivi ? (video.dernierePosition ?? null) : null;
  return position !== null && position >= REPRISE_MARGE_SEC ? position : null;
}

const estVisible = () => document.visibilityState !== 'hidden';

/**
 * The dialogue with the frame of the video playing, for a member followed. It waits for `ready` (it comes alone ;
 * `ping` after 1.5 s in case), subscribes to the five events the measure needs, resumes where he left, then feeds
 * the measure (`mesure-video.ts`) and sends each slice it gives back to the route, never awaited, never shown: a send
 * that fails is lost, the video plays on. Not followed, or no key: no listener at all.
 */
function useMesureDuCadre(
  cadre: RefObject<HTMLIFrameElement | null>,
  video: VideoAffiche | undefined,
): void {
  const cle = video?.suivi ? video.cleVideo : undefined;
  // Read at the frame's `ready` only: a refresh of the page that brings a newer position never moves a video playing.
  const reprise = useRef<number | null>(null);
  const position = repriseDe(video);
  // The start asked by a link, read at the same `ready` ; the frame is already there by its address.
  const depart = useRef<number | null>(null);
  const debut = video?.depart ?? null;
  useEffect(() => {
    reprise.current = position;
    depart.current = debut;
  }, [position, debut]);
  useEffect(() => {
    if (!cle) return;
    const visite = crypto.randomUUID();
    const mesure = creerMesure(estVisible());
    const envoyer = (mesures: readonly MesureVideo[]) => {
      for (const m of mesures) {
        const trace = enTrace(m, {
          traceKey: crypto.randomUUID(),
          occurredAt: new Date().toISOString(),
          visite,
          unitKey: cle,
        });
        fetch(ADRESSE_GESTE, {
          method: 'POST',
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ trace }),
        }).catch(() => undefined);
      }
    };
    const ecrire = (method: string, value?: unknown) =>
      cadre.current?.contentWindow?.postMessage({ method, value }, ORIGINE_VIMEO);
    let pret = false;
    const recevoir = (message: MessageEvent) => {
      const lu = lireMessage(message, cadre.current?.contentWindow);
      if (!lu) return;
      if (lu.type !== 'ready') {
        envoyer(mesure.recevoir({ type: 'lecteur', evenement: lu, t: Date.now() }));
        return;
      }
      if (pret) return;
      pret = true;
      for (const nom of EVENEMENTS_SUIVIS) ecrire('addEventListener', nom);
      const d = depart.current;
      if (d !== null) {
        // The `seeked` of that start is not a jump of his ; nothing is sent to move the video.
        mesure.recevoir({ type: 'reprise', position: d });
        return;
      }
      const p = reprise.current;
      if (p === null) return;
      mesure.recevoir({ type: 'reprise', position: p });
      ecrire('setCurrentTime', p);
    };
    const secours = window.setTimeout(() => {
      if (!pret) ecrire('ping');
    }, 1500);
    const voir = () =>
      envoyer(mesure.recevoir({ type: 'visibilite', visible: estVisible(), t: Date.now() }));
    const quitter = () => envoyer(mesure.recevoir({ type: 'quitter', t: Date.now() }));
    window.addEventListener('message', recevoir);
    document.addEventListener('visibilitychange', voir);
    window.addEventListener('pagehide', quitter);
    return () => {
      window.clearTimeout(secours);
      window.removeEventListener('message', recevoir);
      document.removeEventListener('visibilitychange', voir);
      window.removeEventListener('pagehide', quitter);
      quitter();
    };
  }, [cadre, cle]);
}

/**
 * « Regarder la vidéo »: the poster's action while it shows (the first part when there are two) ; nothing without a
 * video. Once a video plays it never stays a control that does nothing: one video, it is gone, the focus on the
 * player it put ; several (the fifth module), it offers the next part, so each part stays one touch away.
 * Once its step is done (`revoir`, read by the server), it says « Revoir »: the same video, watched again.
 */
export function BoutonRegarder({ revoir = false }: { revoir?: boolean }) {
  const { videos, enCours, lancer, plein } = useLecture();
  if (videos.length === 0 || (enCours !== null && videos.length === 1)) return null;
  const rang = enCours === null ? 0 : (enCours + 1) % videos.length;
  return (
    // One filled button says what comes next. This one is
    // filled only when `boutonPlein` names it (a video not seen, nothing stronger on the screen) ; « Revoir » never is.
    // The server's first render already says so (no gate is open before a touch), so without JavaScript the screen
    // never shows two filled buttons. Under it, what loads from Vimeo, and when (`lecteur.tiers`).
    <>
      <button
        type="button"
        className={plein === 'regarder' ? 'fx-btn' : 'fx-btn fx-btn-calme'}
        onClick={() => lancer(rang)}
      >
        <Play aria-hidden />
        {videos.length > 1
          ? remplir(COPY[revoir ? 'lecteur.revoir-partie' : 'lecteur.regarder-partie'], {
              i: rang + 1,
            })
          : COPY[revoir ? 'lecteur.revoir' : 'lecteur.regarder']}
      </button>
      <p className="fx-lecteur-tiers">{COPY['lecteur.tiers']}</p>
    </>
  );
}
