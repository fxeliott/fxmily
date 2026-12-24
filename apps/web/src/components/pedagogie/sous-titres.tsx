'use client';

import { Captions, CaptionsOff } from 'lucide-react';
import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';

import { COPY } from '@/lib/pedagogie/copy';
import { minutage } from '@/lib/pedagogie/minutage';
import {
  adresseSousTitres,
  cales as calesDe,
  phrases,
  rangA,
  rangDepuis,
  type SousTitresServis,
} from '@/lib/pedagogie/sous-titres-vue';
import { lireMessage, lirePosition, ORIGINE_VIMEO } from '@/lib/pedagogie/vimeo-messages';

/** His choice, on this device only: on or off, nothing else. It never leaves the browser. */
const CLE = 'fx-sous-titres';
const choixGarde = (): boolean => {
  try {
    return window.localStorage.getItem(CLE) === '1';
  } catch {
    return false;
  }
};
const garderChoix = (actif: boolean): void => {
  try {
    if (actif) window.localStorage.setItem(CLE, '1');
    else window.localStorage.removeItem(CLE);
  } catch {
    // A browser that keeps nothing: the choice holds for this video.
  }
};

/** « Where are you ? » : the player answers with its method and its value, playing or paused. */
const demanderPosition = (cadre: RefObject<HTMLIFrameElement | null>): void =>
  cadre.current?.contentWindow?.postMessage(
    { method: 'getCurrentTime', value: undefined },
    ORIGINE_VIMEO,
  );

type Etat = SousTitresServis | 'attente' | 'absents' | 'erreur';
/** The position is not known yet, or he is on no line. */
const AVANT = -1;

/**
 * What a video says, under it and never over it: the line of the moment (his choice, kept on this device), and the whole
 * text, whose sentences lead to their minute. Nothing is asked before his touch, and only of this app. The time comes
 * from the player, which already tells it to the page (`mesure-video.ts`) ; for a member who is not followed, his touch
 * asks the player for its clock, and nothing of it is sent nor kept. The line is no live region: a screen reader is never
 * flooded, and reads the text at his own pace.
 */
export function SousTitres({
  cadre,
  vimeoId,
  suivi,
}: {
  cadre: RefObject<HTMLIFrameElement | null>;
  vimeoId: string;
  /** Followed: the measure already asked the player for its events (`useMesureDuCadre`). */
  suivi: boolean;
}) {
  // Mounted by his touch on the poster, never by the server: the browser can be read at the first render.
  const [actif, setActif] = useState(choixGarde);
  const [ouvertes, setOuvertes] = useState(false);
  const [etat, setEtat] = useState<Etat>('attente');
  const [essai, setEssai] = useState(0);
  const [positionMs, setPositionMs] = useState<number>(AVANT);
  /** Where the whole text opens: the first position known since he asked for it, then no other. */
  const [departMs, setDepartMs] = useState<number>(AVANT);
  const touche = useRef(false);
  /** The text waits for the position: a paused player tells nothing by itself. */
  const attendu = useRef(false);
  const idParoles = useId();
  const voulus = actif || ouvertes;
  const servis = typeof etat === 'string' ? null : etat;

  useEffect(() => {
    if (!voulus || servis) return;
    const arret = new AbortController();
    fetch(adresseSousTitres(vimeoId), { signal: arret.signal })
      .then(async (r) => {
        if (r.ok) setEtat((await r.json()) as SousTitresServis);
        else setEtat(r.status === 404 ? 'absents' : 'erreur');
      })
      .catch(() => {
        if (!arret.signal.aborted) setEtat('erreur');
      });
    return () => arret.abort();
  }, [voulus, servis, vimeoId, essai]);

  const ecrire = (method: string, value?: unknown) =>
    cadre.current?.contentWindow?.postMessage({ method, value }, ORIGINE_VIMEO);

  useEffect(() => {
    if (!voulus) return;
    const demander = (method: string) => {
      if (suivi) return;
      for (const value of ['timeupdate', 'seeked'])
        cadre.current?.contentWindow?.postMessage({ method, value }, ORIGINE_VIMEO);
    };
    const redemander = () => {
      demander('addEventListener');
      if (attendu.current) demanderPosition(cadre);
    };
    const recevoir = (message: MessageEvent) => {
      const fenetre = cadre.current?.contentWindow;
      const lu = lireMessage(message, fenetre);
      if (lu?.type === 'ready') return redemander();
      const secondes = lu ? lu.seconds : lirePosition(message, fenetre);
      if (secondes === null) return;
      const ms = Math.round(secondes * 1000);
      setPositionMs(ms);
      if (attendu.current) setDepartMs(ms);
      attendu.current = false;
    };
    window.addEventListener('message', recevoir);
    // Touched while the video plays, the player said « ready » long ago: asked at once. Else it is not there yet.
    if (touche.current) demander('addEventListener');
    const secours = window.setTimeout(redemander, 1500);
    return () => {
      window.clearTimeout(secours);
      window.removeEventListener('message', recevoir);
      demander('removeEventListener');
    };
  }, [cadre, voulus, suivi]);

  /** After a failure, his next touch asks again. */
  const reprendre = () => {
    touche.current = true;
    if (etat !== 'erreur') return false;
    setEtat('attente');
    setEssai((n) => n + 1);
    return true;
  };
  const basculer = () => {
    if (reprendre() && actif) return;
    garderChoix(!actif);
    setActif(!actif);
    // Nobody listened to the clock until now: what it said before is no longer where he is.
    if (!voulus) setPositionMs(AVANT);
  };
  const deplier = () => {
    if (reprendre() && ouvertes) return;
    setOuvertes(!ouvertes);
    const connue = actif ? positionMs : AVANT;
    setPositionMs(connue);
    setDepartMs(connue);
    attendu.current = !ouvertes && connue === AVANT;
    if (attendu.current) demanderPosition(cadre);
  };
  const aller = (ms: number) => {
    setPositionMs(ms);
    ecrire('setCurrentTime', ms / 1000);
    ecrire('play');
    // The text can be long: the image he asked for comes back in view, and only if it left it.
    cadre.current?.scrollIntoView?.({ block: 'nearest' });
  };
  const panne =
    etat === 'absents'
      ? COPY['sous-titres.absents']
      : etat === 'erreur'
        ? COPY['sous-titres.erreur']
        : null;

  return (
    <div className="fx-st">
      {actif ? (
        servis ? (
          <LigneDuMoment servis={servis} positionMs={positionMs} />
        ) : (
          <div className="fx-st-ligne">
            <p>{panne ? '' : COPY['sous-titres.attente']}</p>
          </div>
        )
      ) : null}
      <div className="fx-st-gestes">
        <button type="button" className="fx-st-bouton" aria-pressed={actif} onClick={basculer}>
          {actif ? <Captions aria-hidden /> : <CaptionsOff aria-hidden />}
          {COPY['sous-titres.bouton']}
        </button>
        <button
          type="button"
          className="fx-st-bouton"
          aria-expanded={ouvertes}
          aria-controls={ouvertes ? idParoles : undefined}
          onClick={deplier}
        >
          {COPY['sous-titres.paroles']}
        </button>
      </div>
      <p role="status" className="fx-st-panne">
        {voulus ? panne : null}
      </p>
      {ouvertes ? (
        <div id={idParoles} className="fx-st-paroles">
          {servis ? (
            <Paroles servis={servis} positionMs={positionMs} departMs={departMs} aller={aller} />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** The line of the moment, in a place whose height never changes: the longest lines of the video hold it, unseen. */
function LigneDuMoment({ servis, positionMs }: { servis: SousTitresServis; positionMs: number }) {
  const cales = useMemo(() => calesDe(servis.lignes), [servis]);
  const texte =
    positionMs === AVANT
      ? COPY['sous-titres.plein-ecran']
      : rangA(servis.retires, positionMs) >= 0
        ? COPY['sous-titres.retire']
        : (servis.lignes[rangA(servis.lignes, positionMs)]?.texte ?? '');
  return (
    <div className="fx-st-ligne">
      {cales.map((t) => (
        <p key={t} aria-hidden className="fx-st-cale">
          {t}
        </p>
      ))}
      <p>{texte}</p>
    </div>
  );
}

type Entree = { readonly debutMs: number; readonly finMs: number; readonly texte: string | null };

/** The stop of the keyboard: the first sentence that can be touched from this rank on, else the last one before it. */
function arretDepuis(entrees: readonly Entree[], rang: number): number {
  const apres = entrees.findIndex((e, i) => i >= rang && e.texte !== null);
  return apres >= 0 ? apres : entrees.findLastIndex((e) => e.texte !== null);
}

/** The whole text. One stop of the keyboard for hundreds of sentences: the arrows go from one to the next. */
function Paroles({
  servis,
  positionMs,
  departMs,
  aller,
}: {
  servis: SousTitresServis;
  positionMs: number;
  departMs: number;
  aller: (ms: number) => void;
}) {
  const aide = useId();
  const boite = useRef<HTMLOListElement>(null);
  const entrees = useMemo<readonly Entree[]>(
    () =>
      [...phrases(servis), ...servis.retires.map((r) => ({ ...r, texte: null }))].sort(
        (a, b) => a.debutMs - b.debutMs,
      ),
    [servis],
  );
  const rang = positionMs === AVANT ? -1 : rangA(entrees, positionMs);
  const depart = departMs === AVANT ? 0 : rangDepuis(entrees, departMs);
  /** The sentence he chose himself: from then on the stop is his. */
  const [choisi, setChoisi] = useState<number | null>(null);
  const arret = choisi ?? arretDepuis(entrees, depart);
  const sienne = useRef(false);
  const prendre = () => {
    sienne.current = true;
  };
  useEffect(() => {
    // The text opens where the video is, once, as soon as both are there ; never under his hand, never again.
    if (departMs === AVANT || sienne.current || !boite.current) return;
    const ici = boite.current.children[depart] as HTMLElement | undefined;
    if (ici) boite.current.scrollTop = ici.offsetTop - boite.current.offsetTop;
  }, [departMs, depart]);
  const allerRef = useRef(aller);
  useEffect(() => {
    allerRef.current = aller;
  });
  const [toucher] = useState(() => (i: number, ms: number) => {
    setChoisi(i);
    allerRef.current(ms);
  });
  const auClavier = (e: KeyboardEvent) => {
    const boutons = [...(boite.current?.querySelectorAll('button') ?? [])];
    const ici = boutons.indexOf(e.target as HTMLButtonElement);
    const vers = { ArrowDown: ici + 1, ArrowUp: ici - 1, Home: 0, End: boutons.length - 1 }[e.key];
    const cible = vers === undefined ? undefined : boutons[vers];
    if (ici < 0 || !cible) return;
    e.preventDefault();
    cible.focus();
  };
  const auFocus = (e: FocusEvent) => {
    prendre();
    const { rang: r } = (e.target as HTMLElement).dataset;
    if (r !== undefined) setChoisi(Number(r));
  };
  return (
    <>
      <p id={aide} className="fx-st-aide">
        {COPY['sous-titres.aide']}
      </p>
      <ol
        ref={boite}
        aria-label={COPY['sous-titres.liste']}
        aria-describedby={aide}
        onKeyDown={auClavier}
        onFocus={auFocus}
        onPointerDown={prendre}
        onWheel={prendre}
      >
        {entrees.map((p, i) => (
          <PhraseTouchable
            key={p.debutMs}
            entree={p}
            rang={i}
            ici={i === rang}
            arret={i === arret}
            toucher={toucher}
          />
        ))}
      </ol>
    </>
  );
}

const PhraseTouchable = memo(function PhraseTouchable({
  entree,
  rang,
  ici,
  arret,
  toucher,
}: {
  entree: Entree;
  rang: number;
  ici: boolean;
  arret: boolean;
  toucher: (rang: number, ms: number) => void;
}) {
  if (entree.texte === null)
    return (
      <li className="fx-st-retire">
        {COPY['sous-titres.retire-de']
          .replace('{a}', () => minutage(entree.debutMs))
          .replace('{b}', () => minutage(entree.finMs))}
      </li>
    );
  return (
    <li>
      <button
        type="button"
        data-rang={rang}
        tabIndex={arret ? 0 : -1}
        aria-current={ici ? 'true' : undefined}
        onClick={() => toucher(rang, entree.debutMs)}
      >
        <span className="fx-st-minute">{minutage(entree.debutMs)}</span>
        <span>{entree.texte}</span>
      </button>
    </li>
  );
});
