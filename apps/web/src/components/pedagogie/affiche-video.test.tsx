// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { clesDuParcours } from '@/lib/pedagogie/evenements';
import { MODULES, moduleParcours } from '@/lib/pedagogie/parcours';
import { TraceSchema } from '@/lib/pedagogie/traces';
import { ADRESSE_GESTE, videosPrincipales } from '@/lib/pedagogie/vue-parcours';

import {
  AfficheVideo,
  BoutonRegarder,
  LecteurDuModule,
  LigneAvantVideo,
  type VideoAffiche,
} from './affiche-video';

// A fake frame: jsdom never loads Vimeo (nor does any test browser: Vimeo refuses them). The page's own listener is
// fed the player's real message shapes through `window`, the source being the frame's window or another one.
const ORIGINE = 'https://player.vimeo.com';
const brut = { normalizer: (s: string) => s };
const VIDEO: VideoAffiche = {
  vimeoId: String(3 * 10 ** 8 + 7),
  duree: '19 min',
  cleVideo: clesDuParcours().find((c) => c.endsWith('.video.1'))!,
  dernierePosition: null,
  suivi: 1,
};
const PREFIXE_REPRISE = COPY['lecteur.reprise'].split('{min}')[0]!.trim();

const envoi = vi.fn((_adresse: string, _init: RequestInit) =>
  Promise.resolve({ ok: true, status: 204 }),
);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', envoi);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  envoi.mockClear();
});

function poser(video: Partial<VideoAffiche> = {}) {
  return render(
    <LecteurDuModule videos={[{ ...VIDEO, ...video }]} numero={1}>
      <AfficheVideo couverture={<span>couverture fictive</span>} />
      <BoutonRegarder />
    </LecteurDuModule>,
  );
}

/** The button under the poster ; the poster's own bears the same name, first in the page. */
const regarder = () => screen.getAllByRole('button', { name: COPY['lecteur.regarder'] }).at(-1)!;

function lancer() {
  fireEvent.click(regarder());
  const fenetre = document.querySelector('iframe')!.contentWindow!;
  const poste = vi.spyOn(fenetre, 'postMessage').mockImplementation(() => undefined);
  return { fenetre, poste };
}

function dire(data: unknown, source: Window, origin = ORIGINE) {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  });
}

const position = (event: string, seconds: number) => ({
  event,
  data: { seconds, percent: seconds / 1131.5, duration: 1131.5 },
});

function attendre(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function quitterLaPage() {
  act(() => {
    window.dispatchEvent(new Event('pagehide'));
  });
}

describe('lecteur du module : la mesure de la video', () => {
  it('la ligne Vimeo est rendue sous le bouton Regarder la video', () => {
    poser();
    const bouton = regarder();
    const ligne = screen.getByText(COPY['lecteur.tiers'], brut);
    expect(bouton.compareDocumentPosition(ligne) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('reprise : l etiquette dit la minute arrondie vers le bas (12 min 40 s) ; rien pour 20 s', () => {
    poser({ dernierePosition: 12 * 60 + 40 });
    expect(screen.getByText(COPY['lecteur.reprise'].replace('{min}', '12'), brut)).toBeTruthy();
    cleanup();
    poser({ dernierePosition: 20 });
    expect(document.body.textContent).not.toContain(PREFIXE_REPRISE);
  });

  it('envoi en keepalive, corps { trace } seul ; abonnement aux cinq evenements, en objet, vers Vimeo seul', () => {
    poser();
    const { fenetre, poste } = lancer();
    dire('{"event":"ready"}', fenetre);
    expect(poste.mock.calls).toEqual(
      ['play', 'pause', 'timeupdate', 'seeked', 'ended'].map((value) => [
        { method: 'addEventListener', value },
        ORIGINE,
      ]),
    );
    dire(position('play', 0), fenetre);
    attendre(2000);
    dire(position('timeupdate', 2), fenetre);
    expect(envoi).not.toHaveBeenCalled();
    quitterLaPage();
    expect(envoi).toHaveBeenCalledTimes(1);
    const [adresse, init] = envoi.mock.calls[0]!;
    expect(adresse).toBe(ADRESSE_GESTE);
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    const corps = JSON.parse(String(init.body)) as { trace: unknown };
    expect(Object.keys(corps)).toEqual(['trace']);
    const trace = TraceSchema.parse(corps.trace);
    expect(trace.unitKey).toBe(VIDEO.cleVideo);
    expect(trace.kind === 'video' && trace.mesure.plages).toEqual([[0, 2]]);
    // Followed under the words of today (form 1): his longest pause never leaves the screen.
    expect('pauseMaxMs' in trace.mesure).toBe(false);
  });

  it('lecteur demonte (lien de l app, sans pagehide ni page cachee) : la tranche part', () => {
    const { unmount } = poser();
    const { fenetre } = lancer();
    dire('{"event":"ready"}', fenetre);
    dire(position('play', 0), fenetre);
    attendre(2000);
    dire(position('timeupdate', 2), fenetre);
    expect(envoi).not.toHaveBeenCalled();
    unmount();
    expect(envoi).toHaveBeenCalledTimes(1);
    const corps = JSON.parse(String(envoi.mock.calls[0]![1].body)) as { trace: unknown };
    const trace = TraceSchema.parse(corps.trace);
    expect(trace.unitKey).toBe(VIDEO.cleVideo);
    expect(trace.kind === 'video' && trace.mesure.plages).toEqual([[0, 2]]);
    // Followed under the words of today (form 1): his longest pause never leaves the screen.
    expect('pauseMaxMs' in trace.mesure).toBe(false);
  });

  it('message d une autre fenetre, ou d une autre origine : ignore, ni abonnement ni envoi', () => {
    poser();
    const { fenetre, poste } = lancer();
    dire({ event: 'ready' }, window);
    dire({ event: 'ready' }, fenetre, 'https://exemple.invalid');
    dire(position('play', 0), window);
    attendre(1000);
    dire(position('timeupdate', 1), window);
    dire(position('timeupdate', 1.25), fenetre, 'https://exemple.invalid');
    quitterLaPage();
    expect(poste).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'addEventListener' }),
      ORIGINE,
    );
    expect(envoi).not.toHaveBeenCalled();
  });

  it('reprise : setCurrentTime apres ready, et le seeked qui en sort n est pas un saut', () => {
    poser({ dernierePosition: 760 });
    const { fenetre, poste } = lancer();
    dire({ event: 'ready' }, fenetre);
    expect(poste).toHaveBeenLastCalledWith({ method: 'setCurrentTime', value: 760 }, ORIGINE);
    dire(position('play', 0), fenetre);
    attendre(300);
    dire(position('timeupdate', 760), fenetre);
    dire(position('seeked', 760), fenetre);
    attendre(500);
    dire(position('timeupdate', 760.5), fenetre);
    quitterLaPage();
    const trace = TraceSchema.parse(
      (JSON.parse(String(envoi.mock.calls[0]![1].body)) as { trace: unknown }).trace,
    );
    expect(trace.kind === 'video' && [trace.mesure.sautsAvant, trace.mesure.sautsArriere]).toEqual([
      0, 0,
    ]);
  });

  it('suivi faux : ni etiquette, ni abonnement, ni reprise, ni envoi', () => {
    poser({ dernierePosition: 760, suivi: 0 });
    expect(document.body.textContent).not.toContain(PREFIXE_REPRISE);
    const { fenetre, poste } = lancer();
    dire({ event: 'ready' }, fenetre);
    dire(position('play', 0), fenetre);
    attendre(5000);
    dire(position('timeupdate', 5), fenetre);
    quitterLaPage();
    expect(poste).not.toHaveBeenCalled();
    expect(envoi).not.toHaveBeenCalled();
  });

  it('rien recu : ping de secours a 1,5 s, puis aucune trace ni erreur, le cadre reste', () => {
    poser();
    const { poste } = lancer();
    attendre(1499);
    expect(poste).not.toHaveBeenCalled();
    attendre(1);
    expect(poste).toHaveBeenCalledWith({ method: 'ping', value: undefined }, ORIGINE);
    attendre(10_000);
    quitterLaPage();
    expect(envoi).not.toHaveBeenCalled();
    expect(document.querySelector('iframe')).not.toBeNull();
  });
});

describe('lecteur du module : un depart demande par un lien', () => {
  const DEPART = 921;

  it('avec un depart, l adresse finit par #t= apres dnt et autoplay ; sans, l adresse d avant', () => {
    poser({ depart: DEPART });
    lancer();
    expect(document.querySelector('iframe')!.getAttribute('src')).toBe(
      `${ORIGINE}/video/${VIDEO.vimeoId}?dnt=1&autoplay=1#t=${DEPART}s`,
    );
    cleanup();
    poser();
    lancer();
    expect(document.querySelector('iframe')!.getAttribute('src')).toBe(
      `${ORIGINE}/video/${VIDEO.vimeoId}?dnt=1&autoplay=1`,
    );
  });

  it('avec un depart, aucun cadre avant le toucher : rien ne se lance seul', () => {
    poser({ depart: DEPART });
    expect(document.querySelector('iframe')).toBeNull();
    expect(regarder()).toBeTruthy();
    lancer();
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
  });

  it('un depart et une reprise a 760 : ni etiquette de reprise, ni setCurrentTime vers 760', () => {
    poser({ depart: DEPART, dernierePosition: 760 });
    expect(document.body.textContent).not.toContain(PREFIXE_REPRISE);
    const { fenetre, poste } = lancer();
    dire({ event: 'ready' }, fenetre);
    expect(poste).not.toHaveBeenCalledWith(
      expect.objectContaining({ method: 'setCurrentTime' }),
      ORIGINE,
    );
  });

  it('suivi faux et un depart : ni message a Vimeo, ni envoi ; le depart reste dans l adresse', () => {
    poser({ depart: DEPART, dernierePosition: 760, suivi: 0 });
    const { fenetre, poste } = lancer();
    expect(document.querySelector('iframe')!.getAttribute('src')).toContain(`#t=${DEPART}s`);
    dire({ event: 'ready' }, fenetre);
    dire(position('play', DEPART), fenetre);
    attendre(5000);
    dire(position('timeupdate', DEPART + 5), fenetre);
    quitterLaPage();
    expect(poste).not.toHaveBeenCalled();
    expect(envoi).not.toHaveBeenCalled();
  });

  it('suivi vrai et un depart : la mesure est prevenue, le seeked du depart n est pas un saut, rien ne deplace la video', () => {
    poser({ depart: DEPART });
    const { fenetre, poste } = lancer();
    dire({ event: 'ready' }, fenetre);
    // Only the five subscriptions: the start rides in the address, never a setCurrentTime.
    expect(poste.mock.calls.map(([m]) => (m as { method: string }).method)).toEqual(
      Array(5).fill('addEventListener'),
    );
    dire(position('play', 0), fenetre);
    attendre(300);
    dire(position('timeupdate', DEPART), fenetre);
    dire(position('seeked', DEPART), fenetre);
    attendre(500);
    dire(position('timeupdate', DEPART + 0.5), fenetre);
    quitterLaPage();
    const trace = TraceSchema.parse(
      (JSON.parse(String(envoi.mock.calls[0]![1].body)) as { trace: unknown }).trace,
    );
    expect(trace.kind === 'video' && [trace.mesure.sautsAvant, trace.mesure.sautsArriere]).toEqual([
      0, 0,
    ]);
  });
});

describe('la ligne au-dessus de la video', () => {
  // The space before the colon is a no-break one, composed here and never typed (a typed
  // escape would turn into the invisible character itself).
  const NBSP = String.fromCharCode(0xa0);
  const LIGNE = `Dans cette vidéo, de 11:30 à 13:44, il ajoute deux moyennes, les EMA 50 et 200. Il ne s'en sert plus${NBSP}: tu peux passer ce moment.`;
  const CLE = 'module.parametres-tradingview.avant-video';

  function poserAvecLigne(video: Partial<VideoAffiche> = {}) {
    return render(
      <LecteurDuModule videos={[{ ...VIDEO, ...video }]} numero={2}>
        <LigneAvantVideo />
        <AfficheVideo couverture={<span>couverture fictive</span>} />
        <BoutonRegarder />
      </LecteurDuModule>,
    );
  }

  it('la video du module 2 porte sa ligne, mot pour mot, avec l espace insecable avant les deux-points', () => {
    const [video] = videosPrincipales('parametres-tradingview');
    expect(video?.avant).toBe(LIGNE);
    expect(COPY[CLE]).toBe(LIGNE);
    // One no-break space only, and it is the one before the colon.
    expect(LIGNE.split(NBSP)).toHaveLength(2);
  });

  it('aucune autre video du parcours ne porte de ligne', () => {
    const cles = MODULES.flatMap((id) =>
      moduleParcours(id).videos.flatMap((v) => (v.avant ? [`${id}:${v.avant}`] : [])),
    );
    expect(cles).toEqual([`parametres-tradingview:${CLE}`]);
    const lignes = MODULES.flatMap((id) =>
      videosPrincipales(id).flatMap((v) => (v.avant === undefined ? [] : [id])),
    );
    expect(lignes).toEqual(['parametres-tradingview']);
  });

  it('avec une ligne : un seul paragraphe, avant l affiche, texte exact', () => {
    poserAvecLigne({ avant: LIGNE });
    const lignes = document.querySelectorAll('.fx-affiche-avant');
    expect(lignes).toHaveLength(1);
    const ligne = lignes[0]!;
    expect(ligne.tagName).toBe('P');
    expect(ligne.textContent).toBe(LIGNE);
    const affiche = document.querySelector('.fx-affiche')!;
    expect(ligne.compareDocumentPosition(affiche) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sans ligne : aucun paragraphe, aucun element vide', () => {
    // A video with no line, and one whose line is empty: neither draws anything, not even an empty paragraph.
    const { container } = render(
      <LecteurDuModule
        videos={[VIDEO, { ...VIDEO, vimeoId: String(3 * 10 ** 8 + 8), avant: '' }]}
        numero={2}
      >
        <LigneAvantVideo />
      </LecteurDuModule>,
    );
    expect(container.innerHTML).toBe('');
    cleanup();
    poserAvecLigne();
    expect(document.querySelectorAll('.fx-affiche-avant')).toHaveLength(0);
  });

  it('la ligne reste quand le lecteur est pose', () => {
    poserAvecLigne({ avant: LIGNE });
    lancer();
    expect(document.querySelector('iframe')).not.toBeNull();
    const lignes = document.querySelectorAll('.fx-affiche-avant');
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.textContent).toBe(LIGNE);
  });

  it('la page du module pose la ligne une fois, apres ses mots et avant le geste qui lance la video', () => {
    const page = readFileSync(
      path.join(import.meta.dirname, '..', '..', 'app', '(pedagogie)', 'formation', 'page.tsx'),
      'utf8',
    );
    expect(page.split('<LigneAvantVideo />')).toHaveLength(2);
    const ordre = ['</MotsDuPoint>', '<LigneAvantVideo />', '<BoutonRegarder />'].map((m) =>
      page.indexOf(m),
    );
    expect(ordre.every((r) => r >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
  });
});

describe('le bouton de lecture pose sur l image', () => {
  it('un rond de 64 px au moins, qui n est pas un second bouton plein', () => {
    const css = readFileSync(
      path.join(process.cwd(), 'src', 'app', '(pedagogie)', 'formation.css'),
      'utf8',
    );
    const rond = css.split('[data-formation] .fx-affiche-rond {')[1]!.split('}')[0]!;
    for (const cote of ['width', 'height'])
      expect(Number(new RegExp(` ${cote}: (\\d+)px`).exec(rond)?.[1])).toBeGreaterThanOrEqual(64);
    expect(rond).not.toContain('--fx-bleu');
  });
});
