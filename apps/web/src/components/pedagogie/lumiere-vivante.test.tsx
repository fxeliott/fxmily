/**
 * @vitest-environment jsdom
 */
import { cleanup, render } from '@testing-library/react';
import { cubicBezier } from 'framer-motion';
import { useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LumiereVivante } from '@/components/pedagogie/lumiere-vivante';
import { COURBES } from '@/lib/pedagogie/mouvement';

/** The time each image was drawn at, and the context it was drawn on, read from the engine's own call. */
const temps = vi.hoisted(() => [] as number[]);
const surQuoi = vi.hoisted(() => [] as unknown[]);
vi.mock('@/lib/pedagogie/gravure/lumiere', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/gravure/lumiere')>();
  return {
    ...vrai,
    dessinerLumiere: (...a: Parameters<typeof vrai.dessinerLumiere>) => {
      temps.push(a[7]);
      surQuoi.push(a[0]);
      return vrai.dessinerLumiere(...a);
    },
  };
});

type Appel = { readonly f: string; readonly mode: unknown };

/** A fake context that keeps each call with its composite mode. */
function contexte() {
  const appels: Appel[] = [];
  const etat: Record<string, unknown> = { globalAlpha: 1, canvas: { width: 716, height: 940 } };
  const x = new Proxy(etat, {
    get: (o, nom: string) =>
      nom in o
        ? o[nom]
        : (...args: unknown[]) => {
            void args;
            appels.push({ f: nom, mode: o.globalCompositeOperation });
            return nom.startsWith('create') ? { addColorStop: () => undefined } : undefined;
          },
    set: (o, nom: string, v) => {
      o[nom] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { x, appels };
}

/** The image of reduced motion, and the one every light rests on. */
const REPOS = 3;

describe('LumiereVivante', () => {
  const debranches: string[] = [];
  const rappels: Record<string, (vu?: boolean) => void> = {};
  /** Every « seen » observer, in mounting order (two lights on a page). */
  const vues: ((vu?: boolean) => void)[] = [];
  const observateur = (nom: string) =>
    class {
      constructor(public readonly rappel: (e: readonly { isIntersecting: boolean }[]) => void) {}
      observe() {
        const rappeler = (vu = true) => this.rappel([{ isIntersecting: vu }]);
        rappels[nom] = rappeler;
        if (nom === 'vue') vues.push(rappeler);
        if (nom === 'taille') rappeler();
      }
      disconnect() {
        debranches.push(nom);
      }
    };
  let reduit: boolean;
  let dessin: string;
  beforeEach(() => {
    debranches.length = 0;
    vues.length = 0;
    temps.length = 0;
    surQuoi.length = 0;
    reduit = false;
    dessin = 'lumiere';
    vi.stubGlobal('ResizeObserver', observateur('taille'));
    vi.stubGlobal('IntersectionObserver', observateur('vue'));
    vi.stubGlobal('MutationObserver', observateur('theme'));
    vi.stubGlobal('matchMedia', (requete: string) => ({
      matches: reduit && requete.includes('reduced-motion'),
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const vrai = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el) => {
      const s = vrai(el);
      return new Proxy(s, {
        get: (o, nom: string) =>
          nom === 'getPropertyValue'
            ? (p: string) => (p === '--fx-dessin' ? ` ${dessin}` : o.getPropertyValue(p))
            : (o as unknown as Record<string, unknown>)[nom],
      });
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 358,
      height: 470,
    } as DOMRect);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const monter = () => {
    const { x, appels } = contexte();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(x as never);
    return {
      appels,
      ...render(<LumiereVivante reglages={{ horizon: 0.3 }} className="fx-heros-lumiere" />),
    };
  };
  const images = (appels: readonly Appel[]) => appels.filter((a) => a.f === 'arc').length / 3; // the bead: three arcs per image

  /** Plays the images the browser would give, one every `pas` ms from `de` to `a` (included) ; returns the next time. */
  const jouer = (attente: FrameRequestCallback[], de: number, a: number, pas: number) => {
    let t = de;
    while (attente.length > 0 && t <= a) {
      attente.shift()!(t);
      t += pas;
    }
    return t;
  };
  /** One light, mounted and seen ; the images it asks for wait in `attente`. */
  const vivante = () => {
    const attente: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => attente.push(f));
    const monte = monter();
    rappels.vue!(true);
    return { attente, ...monte };
  };

  it('cache au lecteur d ecran, avec la classe de sa place', () => {
    const { container } = monter();
    const toile = container.querySelector('canvas')!;
    expect(toile.getAttribute('aria-hidden')).toBe('true');
    expect(toile.className).toBe('fx-lumiere fx-heros-lumiere');
  });

  it('sans contexte de dessin (navigateur qui le refuse), rien ne casse', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    expect(() => render(<LumiereVivante />)).not.toThrow();
  });

  it('dessine des sa taille connue ; ne bouge que vu, et s arrete hors de l ecran', () => {
    const attente: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => attente.push(f));
    const { appels } = monter();
    expect(images(appels)).toBe(1);
    expect(attente).toHaveLength(0);
    rappels.vue!(true);
    expect(attente).toHaveLength(1);
    attente.shift()!(1000);
    expect(images(appels)).toBe(2);
    expect(attente).toHaveLength(1);
    // 30 images a second at most: 10 ms later, no image, the next one is asked for.
    attente.shift()!(1010);
    expect(images(appels)).toBe(2);
    expect(attente).toHaveLength(1);
    rappels.vue!(false);
    attente.shift()!(1100);
    expect(attente).toHaveLength(0);
    expect(images(appels)).toBe(2);
  });

  it('en mouvement reduit : l image du repos des le depart, jamais une boucle', () => {
    reduit = true;
    const image = vi.spyOn(window, 'requestAnimationFrame');
    const { appels } = monter();
    rappels.vue!(true);
    expect(images(appels)).toBe(1);
    expect(temps.at(-1)).toBe(REPOS);
    expect(image).not.toHaveBeenCalled();
  });

  it('suit le theme : en clair une encre, en sombre de la lumiere ajoutee', () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    const { appels } = monter();
    expect(appels.some((a) => a.mode === 'lighter')).toBe(true);
    appels.length = 0;
    dessin = 'encre';
    rappels.theme!();
    expect(images(appels)).toBe(1);
    expect(appels.some((a) => a.mode === 'lighter')).toBe(false);
    expect(appels.some((a) => a.f === 'stroke' && a.mode === 'multiply')).toBe(true);
  });

  it('a l arrivee il bouge, puis se pose seul 4 s apres sa premiere image vue, sur l image du mouvement reduit', () => {
    const { attente } = vivante();
    jouer(attente, 1000, 4999, 16);
    expect(attente).toHaveLength(1);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    attente.shift()!(5000);
    expect(temps.at(-1)).toBe(REPOS);
    // at rest, no image is asked for any more (a phone's battery)
    expect(attente).toHaveLength(0);
  });

  it('au bord exact : 3 999 ms apres sa premiere image il bouge encore, a 4 000 ms il est au repos', () => {
    const { attente } = vivante();
    attente.shift()!(1000);
    attente.shift()!(4999);
    expect(attente).toHaveLength(1);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    attente.shift()!(5000);
    expect(temps.at(-1)).toBe(REPOS);
    expect(attente).toHaveLength(0);
  });

  it('ralentit et se pose : 2 s au pas vivant, puis la courbe « reponse » de la feuille, sans a-coup', () => {
    const { attente } = vivante();
    const vus = new Map<number, number>();
    for (let t = 1000; t <= 5000 && attente.length > 0; t += 40) {
      attente.shift()!(t);
      vus.set(t - 1000, temps.at(-1)!);
    }
    const a = (ms: number) => vus.get(ms)!;
    // its first moving image is the one drawn when it mounted: no jump when it starts
    expect(temps[0]).toBe(a(0));
    // the living pace, one unit of time a second, as the light always moved ; still that pace into the settle
    expect((a(960) - a(0)) / 0.96).toBeCloseTo(1, 6);
    expect((a(2000) - a(1960)) / 0.04).toBeCloseTo(1, 6);
    expect((a(2040) - a(2000)) / 0.04).toBeGreaterThan(0.95);
    // what is left to go follows the sheet's curve, read from its token
    const [x1, y1, x2, y2] = (COURBES.reponse.match(/[\d.]+/g) ?? []).map(Number);
    const courbe = cubicBezier(x1!, y1!, x2!, y2!);
    for (const ms of [2400, 3000, 3600])
      expect((REPOS - a(ms)) / (REPOS - a(2000))).toBeCloseTo(1 - courbe((ms - 2000) / 2000), 3);
    // each step of the settle is shorter than the one before, the last one almost nothing
    let avant = Infinity;
    for (let ms = 2000; ms < 4000; ms += 40) {
      const pas = a(ms + 40) - a(ms);
      expect(pas).toBeGreaterThanOrEqual(0);
      expect(pas).toBeLessThan(avant);
      avant = pas;
    }
    expect(REPOS - a(3960)).toBeLessThan(1e-3);
    expect(a(4000)).toBe(REPOS);
  });

  it('son mouvement part de sa premiere image a l ecran, pas du montage ni de l ouverture de la page', () => {
    const attente: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => attente.push(f));
    monter();
    expect(attente).toHaveLength(0);
    // lower on the page, it shows a minute after the page opened: its arrival is now
    rappels.vue!(true);
    attente.shift()!(60_000);
    attente.shift()!(60_040);
    expect(attente).toHaveLength(1);
    expect(temps.at(-1)).toBeLessThan(REPOS);
  });

  it('onglet cache pendant le mouvement : le temps cache compte ; rouvert apres les 4 s, il est au repos, sans boucle', () => {
    const { attente } = vivante();
    attente.shift()!(1000);
    const depart = temps.at(-1)!;
    // hidden 1.5 s, the browser held the next image: it goes on where the clock is, never past the 4 s
    attente.shift()!(2500);
    expect(temps.at(-1)).toBeCloseTo(depart + 1.5, 6);
    expect(attente).toHaveLength(1);
    // hidden 18 s this time ; no observer saw it leave
    attente.shift()!(20_500);
    expect(temps.at(-1)).toBe(REPOS);
    expect(attente).toHaveLength(0);
  });

  it('hors de l ecran pendant le mouvement, revenu apres les 4 s : une seule image, celle du repos', () => {
    const { attente } = vivante();
    jouer(attente, 1000, 2000, 16);
    rappels.vue!(false);
    attente.shift()!(2016);
    expect(attente).toHaveLength(0);
    rappels.vue!(true);
    expect(attente).toHaveLength(1);
    attente.shift()!(12_000);
    expect(temps.at(-1)).toBe(REPOS);
    expect(attente).toHaveLength(0);
  });

  it('au repos : ni une sortie de l ecran ni un onglet rouvert ne le relancent ; un theme neuf redessine le repos', () => {
    const { attente, appels } = vivante();
    jouer(attente, 1000, 5000, 16);
    expect(attente).toHaveLength(0);
    const n = images(appels);
    rappels.vue!(false);
    rappels.vue!(true);
    expect(attente).toHaveLength(0);
    expect(images(appels)).toBe(n);
    dessin = 'encre';
    rappels.theme!();
    expect(images(appels)).toBe(n + 1);
    expect(temps.at(-1)).toBe(REPOS);
    expect(attente).toHaveLength(0);
  });

  // The fake matchMedia above never calls its listeners: these keep them and change the
  // preference live, as the system setting does while the light arrives.
  const preferenceVivante = () => {
    const ecouteurs: (() => void)[] = [];
    vi.stubGlobal('matchMedia', (requete: string) => ({
      get matches() {
        return reduit && requete.includes('reduced-motion');
      },
      addEventListener: (_: string, f: () => void) => {
        if (requete.includes('reduced-motion')) ecouteurs.push(f);
      },
      removeEventListener: () => undefined,
    }));
    return (r: boolean) => {
      reduit = r;
      for (const f of ecouteurs) f();
    };
  };

  it('le mouvement reduit demande en cours d arrivee : l image du repos tout de suite, et l image en attente n en demande aucune autre', () => {
    const changer = preferenceVivante();
    const { attente } = vivante();
    jouer(attente, 1000, 1500, 16);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    expect(attente).toHaveLength(1);
    changer(true);
    expect(temps.at(-1)).toBe(REPOS);
    attente.shift()!(1600);
    expect(attente).toHaveLength(0);
    expect(temps.at(-1)).toBe(REPOS);
  });

  it('une taille changee apres le repos : une seule image neuve, celle du repos, et aucune boucle', () => {
    const { attente, appels } = vivante();
    jouer(attente, 1000, 5000, 16);
    expect(attente).toHaveLength(0);
    const n = images(appels);
    rappels.taille!();
    expect(images(appels)).toBe(n + 1);
    expect(temps.at(-1)).toBe(REPOS);
    expect(attente).toHaveLength(0);
  });
  it('deux dessins sur une page : chacun son arrivee, aucun ne pose ni ne relance l autre', () => {
    const attente: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => attente.push(f));
    const parToile = new Map<HTMLCanvasElement, CanvasRenderingContext2D>();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      if (!parToile.has(this)) parToile.set(this, contexte().x);
      return parToile.get(this);
    } as never);
    const { container } = render(
      <>
        <LumiereVivante className="fx-heros-lumiere" />
        <LumiereVivante className="fx-plaque-lumiere" />
      </>,
    );
    const [a, b] = [...container.querySelectorAll('canvas')].map((c) => parToile.get(c));
    const dernier = (x: unknown) => temps[surQuoi.lastIndexOf(x)];
    /** One image of the browser: every light waiting gets the same time. */
    const tic = (t: number) => attente.splice(0).forEach((f) => f(t));
    vues[0]!(true);
    for (let t = 1000; t < 3000; t += 16) tic(t);
    // the second one shows 2 s later, lower on the page
    vues[1]!(true);
    for (let t = 3000; t <= 5000; t += 16) tic(t);
    expect(dernier(a)).toBe(REPOS);
    expect(dernier(b)).toBeLessThan(REPOS);
    expect(attente).toHaveLength(1);
    for (let t = 5016; t <= 7000; t += 16) tic(t);
    expect(dernier(b)).toBe(REPOS);
    expect(attente).toHaveLength(0);
  });

  // The plate that travels (plaques.tsx), in React's own order inside one commit: before the mutation React names the
  // plate that LEAVES, inline, with the boundary's name ; the mutation removes it (the layout cleanup of its light runs
  // there, the name on it) and inserts the new plate, whose light runs its layout effect ; React names the plate that
  // ARRIVES only after that. Here the leaving plate is named after its mount, then both change in one render.
  const Plaque = ({ id, voyage = 'plaque' }: { id: string; voyage?: string }) => (
    <div data-plaque={id}>
      <LumiereVivante voyage={voyage} />
    </div>
  );
  /** The plate that will leave, mounted and seen ; the images it asks for wait in `attente`. */
  const plaqueVue = () => {
    temps.length = 0;
    const attente: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => attente.push(f));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexte().x as never);
    const rendu = render(<Plaque key="partie" id="partie" />);
    vues.at(-1)!(true);
    return { attente, ...rendu };
  };
  /** One commit: the plate that leaves named `nom` (null: never named), `arrivee` mounted in its place and seen. */
  const voyager = (
    r: ReturnType<typeof plaqueVue>,
    nom: string | null,
    arrivee = <Plaque key="arrivee" id="arrivee" />,
  ) => {
    const partie = r.container.querySelector<HTMLElement>('[data-plaque="partie"]')!;
    if (nom !== null) partie.style.viewTransitionName = nom;
    r.attente.length = 0; // the image the light that leaves was waiting for is cancelled with it
    temps.length = 0;
    const avant = vues.length;
    r.rerender(arrivee);
    if (vues.length > avant) vues.at(-1)!(true);
  };

  it('voyage, dans l ordre de React : la plaque qui part au repos et nommee, la nouvelle du meme commit part au repos, sans boucle', () => {
    const r = plaqueVue();
    jouer(r.attente, 1000, 5000, 16);
    expect(r.attente).toHaveLength(0);
    voyager(r, 'plaque');
    expect(temps.length).toBeGreaterThan(0);
    expect(temps.every((t) => t === REPOS)).toBe(true);
    expect(r.attente).toHaveLength(0);
  });

  it('voyage touche a 1,5 s : la nouvelle continue la meme arrivee a 1,5 s, ni au repos ni depuis le debut', () => {
    const r = plaqueVue();
    r.attente.shift()!(1000);
    r.attente.shift()!(2500);
    const parti = temps.at(-1)!;
    expect(parti).toBeLessThan(REPOS);
    voyager(r, 'plaque');
    expect(temps[0]).toBeCloseTo(parti, 6);
    expect(r.attente).toHaveLength(1);
    r.attente.shift()!(10_000);
    expect(temps.at(-1)).toBeCloseTo(parti, 6);
    // 2.5 s are left of the arrival, not 4
    r.attente.shift()!(12_499);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    expect(r.attente).toHaveLength(1);
    r.attente.shift()!(12_500);
    expect(temps.at(-1)).toBe(REPOS);
    expect(r.attente).toHaveLength(0);
  });

  it('la plaque qui part sans nom (lien de l app, retour d une carte) : la nouvelle joue son arrivee de 4 s', () => {
    const r = plaqueVue();
    jouer(r.attente, 1000, 5000, 16);
    voyager(r, null);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    expect(r.attente).toHaveLength(1);
    r.attente.shift()!(6000);
    r.attente.shift()!(9999);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    r.attente.shift()!(10_000);
    expect(temps.at(-1)).toBe(REPOS);
  });

  it('un autre nom sur la plaque qui part (une carte), ou une lumiere qui voyage sous un autre nom : son arrivee', () => {
    const r = plaqueVue();
    jouer(r.attente, 1000, 5000, 16);
    voyager(r, 'fx-carte-2');
    expect(temps.at(-1)).toBeLessThan(REPOS);
    cleanup();
    const s = plaqueVue();
    jouer(s.attente, 1000, 5000, 16);
    voyager(s, 'plaque', <Plaque key="arrivee" id="arrivee" voyage="ailleurs" />);
    expect(temps.at(-1)).toBeLessThan(REPOS);
  });

  it('un relais que personne ne prend dans son commit est vide : une plaque montee plus tard joue son arrivee', async () => {
    const r = plaqueVue();
    jouer(r.attente, 1000, 5000, 16);
    voyager(r, 'plaque', <p key="ailleurs" />);
    await new Promise((f) => setTimeout(f, 0));
    cleanup();
    plaqueVue();
    expect(temps.at(-1)).toBeLessThan(REPOS);
  });

  // In a real transition React runs the passive effects after the animation, long after the microtask that empties the
  // relay ; `act` runs them before it. A sibling mounted after the light plays the pending microtasks in its own layout
  // effect: only a light that takes the relay in its layout effect still finds it.
  it('la reprise du relais passe avant la micro-tache qui le vide : un frere monte apres la lumiere la joue dans son effet de mise en page', () => {
    const r = plaqueVue();
    jouer(r.attente, 1000, 5000, 16);
    const enAttente: (() => void)[] = [];
    vi.spyOn(globalThis, 'queueMicrotask').mockImplementation((f) => {
      enAttente.push(f);
    });
    const Vidage = () => {
      useLayoutEffect(() => {
        while (enAttente.length > 0) enAttente.shift()!();
      });
      return null;
    };
    voyager(
      r,
      'plaque',
      <div key="arrivee">
        <Plaque id="arrivee" />
        <Vidage />
      </div>,
    );
    expect(enAttente).toHaveLength(0);
    expect(temps.length).toBeGreaterThan(0);
    expect(temps.every((t) => t === REPOS)).toBe(true);
    expect(r.attente).toHaveLength(0);
  });

  // The signal of the lot before (8eea616c) read the name on the plate that ARRIVES: React sets it there only after
  // that plate's layout effects. Even set before the mount, it no longer puts the light at rest.
  it('le nom du voyage sur la plaque qui arrive ne la met pas au repos : son arrivee', () => {
    temps.length = 0;
    const attente: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => attente.push(f));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexte().x as never);
    const plaque = document.body.appendChild(document.createElement('div'));
    plaque.style.viewTransitionName = 'plaque';
    render(<LumiereVivante voyage="plaque" />, { container: plaque });
    rappels.vue!(true);
    expect(temps.at(-1)).toBeLessThan(REPOS);
    expect(attente).toHaveLength(1);
  });

  it('immobile : son image fixe au temps 3, jamais une boucle, meme vue ; la toile le dit', () => {
    const image = vi.spyOn(window, 'requestAnimationFrame');
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(contexte().x as never);
    const { container } = render(<LumiereVivante immobile className="fx-mt-lumiere" />);
    rappels.vue!(true);
    expect(image).not.toHaveBeenCalled();
    expect(temps.at(-1)).toBe(REPOS);
    expect(container.querySelector('canvas')!.hasAttribute('data-immobile')).toBe(true);
  });

  it('demonte avant la fin : son image attendue est rendue, et tout ce qu il ecoute est debranche', () => {
    const attente: FrameRequestCallback[] = [];
    let id = 100;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => {
      attente.push(f);
      id += 1;
      return id;
    });
    const rendre = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
    const { unmount } = monter();
    rappels.vue!(true);
    attente.shift()!(1000);
    unmount();
    expect(rendre).toHaveBeenCalledWith(id);
    expect(debranches.sort()).toEqual(['taille', 'theme', 'vue']);
  });
});
