// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { INACTIVITE_MS } from '@/lib/pedagogie/mesure-carte';
import { MODULES } from '@/lib/pedagogie/parcours';
import { TraceSchema, type Trace } from '@/lib/pedagogie/traces';
import { ADRESSE_GESTE } from '@/lib/pedagogie/vue-parcours';

import { GESTES, marquerBlocs, poserSuiviLecture, useSuiviLecture } from './suivi-lecture';

// The measure of a card read, wired to the browser. Fictitious card and blocks only.

const UNITE = `${MODULES[0]}.carte.carte-fictive`;
const VISIBILITE = ['pagehide', 'pageshow', 'visibilitychange'];

const page = { etat: 'visible' as DocumentVisibilityState };
const montrer = (etat: DocumentVisibilityState) => {
  page.etat = etat;
  document.dispatchEvent(new Event('visibilitychange'));
};

/** A fake observer: every one built, its options, the blocks it watches, and a way to report blocks seen. */
const observateurs: {
  options: IntersectionObserverInit | undefined;
  vus: Element[];
  rapporter: (e: object[]) => void;
}[] = [];
class FauxObservateur {
  /** Like the real one: a block already watched is not asked again. */
  private readonly suivis = new Set<Element>();
  constructor(rappel: (e: object[]) => void, options?: IntersectionObserverInit) {
    observateurs.push({ options, vus: [], rapporter: rappel });
  }
  observe(el: Element) {
    if (!this.suivis.has(el)) observateurs.at(-1)!.vus.push(el);
    this.suivis.add(el);
  }
  unobserve(el: Element) {
    this.suivis.delete(el);
  }
  disconnect() {}
}
/** The sizes watched, and a way to say that one of them changed. */
const tailles: { vus: Element[]; arretee: boolean; rapporter: (e: object[]) => void }[] = [];
class FausseTaille {
  constructor(rappel: (e: object[]) => void) {
    tailles.push({ vus: [], arretee: false, rapporter: rappel });
  }
  observe(el: Element) {
    tailles.at(-1)!.vus.push(el);
  }
  disconnect() {
    tailles.at(-1)!.arretee = true;
  }
}

const corpsDe = (n: number) => {
  const corps = document.createElement('div');
  for (let i = 0; i < n; i++) corps.append(document.createElement(i === 1 ? 'section' : 'p'));
  marquerBlocs(corps);
  document.body.append(corps);
  return corps;
};
const typesPoses = (espion: { mock: { calls: unknown[][] } }) =>
  espion.mock.calls.map((c) => String(c[0]));
/** Every follow-up set by a test is taken down after it: a listener left on the window would send in the next one. */
const arrets: (() => void)[] = [];
const poser = (options: Parameters<typeof poserSuiviLecture>[0]) => {
  const arreter = poserSuiviLecture(options);
  arrets.push(arreter);
  return arreter;
};

beforeEach(() => {
  page.etat = 'visible';
  observateurs.length = 0;
  tailles.length = 0;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => page.etat });
  vi.stubGlobal('IntersectionObserver', FauxObservateur);
});
afterEach(() => {
  for (const arreter of arrets.splice(0)) arreter();
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('suivi de lecture : ce qui est ecoute', () => {
  it('les ecouteurs poses sont exactement les quatre gestes et ceux de la visibilite, jamais un mouvement', () => {
    expect([...GESTES].sort()).toEqual(['keydown', 'pointerdown', 'scroll', 'touchstart']);
    const surFenetre = vi.spyOn(window, 'addEventListener');
    const surDocument = vi.spyOn(document, 'addEventListener');
    const retirerFenetre = vi.spyOn(window, 'removeEventListener');
    const retirerDocument = vi.spyOn(document, 'removeEventListener');
    const arreter = poserSuiviLecture({ corps: corpsDe(2), unitKey: UNITE, envoyer: () => {} });
    const poses = [...typesPoses(surFenetre), ...typesPoses(surDocument)];
    expect([...new Set(poses)].sort()).toEqual([...GESTES, ...VISIBILITE].sort());
    expect(poses.filter((t) => /move|mouse|click/u.test(t))).toEqual([]);
    arreter();
    const retires = [...typesPoses(retirerFenetre), ...typesPoses(retirerDocument)];
    expect(retires.sort()).toEqual(poses.sort());
  });

  it('chaque bloc du corps porte son rang, dans l ordre, et l observateur les regarde a moitie', () => {
    const corps = corpsDe(3);
    expect([...corps.children].map((b) => b.getAttribute('data-bloc'))).toEqual(['1', '2', '3']);
    expect(() => marquerBlocs(null)).not.toThrow();
    poser({ corps, unitKey: UNITE, envoyer: () => {} });
    expect(observateurs).toHaveLength(1);
    // Half is still the rule, and the highest share told ; the lower ones are for a block
    // taller than the screen.
    expect(Math.max(...(observateurs[0]!.options!.threshold as number[]))).toBe(0.5);
    expect(observateurs[0]!.vus).toEqual([...corps.children]);
  });
});

describe('suivi de lecture : ce qui part', () => {
  it('l envoi part en keepalive vers l adresse des gestes, un corps { trace } seul, sous 2048 caracteres', async () => {
    const appels = vi.fn((..._args: unknown[]) => Promise.resolve({ ok: true, status: 204 }));
    vi.stubGlobal('fetch', appels);
    const corps = corpsDe(3);
    poser({ corps, unitKey: UNITE });
    observateurs[0]!.rapporter([
      { target: corps.children[0], isIntersecting: true, intersectionRatio: 1 },
      { target: corps.children[1], isIntersecting: true, intersectionRatio: 0.6 },
      { target: corps.children[2], isIntersecting: true, intersectionRatio: 0.2 },
    ]);
    window.dispatchEvent(new Event('pagehide'));
    expect(appels).toHaveBeenCalledTimes(1);
    expect(appels.mock.calls[0]![0]).toBe(ADRESSE_GESTE);
    const init = appels.mock.calls[0]![1] as { method: string; keepalive: boolean; body: string };
    expect(init).toEqual({ method: 'POST', keepalive: true, body: expect.any(String) });
    expect(init.body.length).toBeLessThanOrEqual(2048);
    const envoye = JSON.parse(init.body) as { trace: Trace };
    expect(Object.keys(envoye)).toEqual(['trace']);
    expect(TraceSchema.safeParse(envoye.trace).error).toBeUndefined();
    expect(envoye.trace).toMatchObject({
      kind: 'carte',
      unitKey: UNITE,
      mesure: { blocsAtteints: 2, blocsTotal: 3, remontees: 0 },
    });
  });

  it('une panne du reseau ne leve rien : la page continue', () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('hors ligne')));
    poser({ corps: corpsDe(1), unitKey: UNITE });
    expect(() => window.dispatchEvent(new Event('pagehide'))).not.toThrow();
  });

  it('une page affichee cachee ne mesure rien avant de devenir visible', () => {
    const envoyer = vi.fn();
    page.etat = 'hidden';
    poser({ corps: corpsDe(1), unitKey: UNITE, envoyer });
    window.dispatchEvent(new Event('pagehide'));
    expect(envoyer).not.toHaveBeenCalled();
    montrer('visible');
    montrer('hidden');
    expect(envoyer).toHaveBeenCalledTimes(1);
  });

  it('cinq minutes sans geste : la trace part au tic suivant, sans attendre que la page parte', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    let maintenant = 0;
    const envoyer = vi.fn();
    poser({ corps: corpsDe(1), unitKey: UNITE, envoyer, horloge: () => maintenant });
    maintenant = INACTIVITE_MS - 1;
    vi.advanceTimersByTime(30_000);
    expect(envoyer).not.toHaveBeenCalled();
    maintenant = INACTIVITE_MS + 30_000;
    vi.advanceTimersByTime(30_000);
    expect(envoyer).toHaveBeenCalledTimes(1);
    expect((envoyer.mock.calls[0]![0] as Trace).mesure).toMatchObject({ visibleMs: INACTIVITE_MS });
    // A gesture opens a new slice ; it leaves with the page.
    maintenant += 1000;
    window.dispatchEvent(new Event('scroll'));
    maintenant += 500;
    window.dispatchEvent(new Event('pagehide'));
    expect(envoyer).toHaveBeenCalledTimes(2);
    expect((envoyer.mock.calls[1]![0] as Trace).mesure).toMatchObject({ visibleMs: 500 });
  });
});

describe('suivi de lecture : ce qui compte comme vu', () => {
  const ECRAN = 667;
  const poserTrois = (hauteurs: number[]) => {
    const envoyer = vi.fn();
    const corps = corpsDe(hauteurs.length);
    hauteurs.forEach((h, i) =>
      Object.defineProperty(corps.children[i]!, 'clientHeight', { configurable: true, value: h }),
    );
    poser({ corps, unitKey: UNITE, envoyer });
    const montrerPart = (rang: number, part: number) =>
      observateurs[0]!.rapporter([
        {
          target: corps.children[rang - 1],
          isIntersecting: part > 0,
          intersectionRatio: part,
          rootBounds: { height: ECRAN },
        },
      ]);
    const mesure = () => {
      montrer('hidden');
      return (envoyer.mock.calls.at(-1)![0] as Trace).mesure;
    };
    return { corps, montrerPart, mesure };
  };

  it('un bloc plus haut que l ecran compte des qu il remplit la moitie de l ecran, pas avant', () => {
    const { montrerPart, mesure } = poserTrois([100, 1509]);
    montrerPart(1, 1);
    montrerPart(2, 0.2);
    expect(mesure()).toMatchObject({ blocsAtteints: 1, blocsTotal: 2 });
    montrer('visible');
    montrerPart(2, 0.25);
    expect(mesure()).toMatchObject({ blocsAtteints: 2 });
  });

  it('quelle que soit sa hauteur, une part dite tombe entre la moitie de l ecran et l ecran entier', () => {
    poserTrois([100]);
    const parts = observateurs[0]!.options!.threshold as number[];
    for (let h = ECRAN; h <= 32 * ECRAN; h += 13)
      expect([h, parts.some((p) => p >= ECRAN / (2 * h) && p <= ECRAN / h)]).toEqual([h, true]);
  });

  it('un grand bloc qui sort de l ecran n est pas un retour ; revenu apres etre sorti, il en est un', () => {
    const { montrerPart, mesure } = poserTrois([2000, 40, 40]);
    montrerPart(1, 0.25);
    montrerPart(3, 1);
    // 490 px of it still on the screen: one more share crossed on its way out.
    montrerPart(1, 0.245);
    expect(mesure()).toMatchObject({ blocsAtteints: 3, remontees: 0 });
    montrer('visible');
    montrerPart(1, 0.1);
    montrerPart(1, 0.25);
    expect(mesure()).toMatchObject({ blocsAtteints: 3, remontees: 1 });
  });

  it('une lecture encore pliee ne compte pas ; ouverte, ou rendue par l envoi, elle est redemandee et compte', () => {
    vi.stubGlobal('ResizeObserver', FausseTaille);
    for (const rendre of [
      (d: HTMLDetailsElement) => d.setAttribute('open', ''),
      (d: HTMLDetailsElement) => d.replaceWith(document.createElement('div')),
    ]) {
      observateurs.length = 0;
      tailles.length = 0;
      const envoyer = vi.fn();
      const corps = corpsDe(2);
      const lecture = document.createElement('div');
      lecture.className = 'fx-carte-lecture';
      lecture.append(document.createElement('details'));
      corps.append(lecture);
      marquerBlocs(corps);
      poser({ corps, unitKey: UNITE, envoyer });
      const entiere = () =>
        observateurs[0]!.rapporter([
          { target: lecture, isIntersecting: true, intersectionRatio: 1 },
        ]);
      const atteints = () => {
        montrer('hidden');
        const m = (envoyer.mock.calls.at(-1)![0] as Trace).mesure;
        montrer('visible');
        return 'blocsAtteints' in m ? [m.blocsAtteints, m.blocsTotal] : [];
      };
      entiere();
      expect(atteints()).toEqual([0, 3]);
      // Only the block that can grow under his hand is watched for its size.
      expect(tailles[0]!.vus).toEqual([lecture]);
      rendre(lecture.querySelector('details')!);
      const avant = observateurs[0]!.vus.length;
      tailles[0]!.rapporter([{ target: lecture }]);
      expect(observateurs[0]!.vus.slice(avant)).toEqual([lecture]);
      entiere();
      expect(atteints()).toEqual([3, 3]);
      arrets.pop()!();
      expect(tailles[0]!.arretee).toBe(true);
      corps.remove();
    }
  });
});

function CarteFictive({ suivi }: { suivi: 0 | 1 | 2 }) {
  const corps = useRef<HTMLDivElement>(null);
  useSuiviLecture(corps, UNITE, suivi);
  return (
    <div ref={corps}>
      <p data-bloc="1">Un bloc fictif.</p>
      <p data-bloc="2">Un autre bloc fictif.</p>
    </div>
  );
}

describe('suivi de lecture : son refus', () => {
  const jouer = (suivi: 0 | 1 | 2) => {
    const appels = vi.fn((..._args: unknown[]) => Promise.resolve({ ok: true, status: 204 }));
    vi.stubGlobal('fetch', appels);
    const surFenetre = vi.spyOn(window, 'addEventListener');
    const surDocument = vi.spyOn(document, 'addEventListener');
    const { unmount } = render(<CarteFictive suivi={suivi} />);
    montrer('hidden');
    window.dispatchEvent(new Event('pagehide'));
    unmount();
    const ecoutes = [...typesPoses(surFenetre), ...typesPoses(surDocument)].filter(
      (t) => (GESTES as readonly string[]).includes(t) || VISIBILITE.includes(t) || /move/u.test(t),
    );
    return { appels, ecoutes };
  };

  it('suivi faux : aucun observateur, aucun ecouteur, aucun envoi', () => {
    const { appels, ecoutes } = jouer(0);
    expect(observateurs).toHaveLength(0);
    expect(ecoutes).toEqual([]);
    expect(appels).not.toHaveBeenCalled();
  });

  it('suivi vrai, le temoin : un observateur, les ecouteurs, une trace', () => {
    const { appels, ecoutes } = jouer(1);
    expect(observateurs).toHaveLength(1);
    expect(ecoutes.length).toBeGreaterThan(0);
    expect(appels).toHaveBeenCalledTimes(1);
  });

  it.each([1, 2] as const)('la trace part dans la forme %i que ses mots annoncent', (forme) => {
    const { appels } = jouer(forme);
    const corps = JSON.parse((appels.mock.calls[0]![1] as { body: string }).body) as {
      trace: Trace;
    };
    expect(['cause' in corps.trace.mesure, 'dernierGeste' in corps.trace.mesure]).toEqual([
      forme === 2,
      forme === 2,
    ]);
  });

  it('carte quittee par un lien de l app (demontage, sans pagehide ni page cachee) : la tranche part', () => {
    const appels = vi.fn((..._args: unknown[]) => Promise.resolve({ ok: true, status: 204 }));
    vi.stubGlobal('fetch', appels);
    let maintenant = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => maintenant);
    const { unmount } = render(<CarteFictive suivi={1} />);
    maintenant += 4000;
    expect(appels).not.toHaveBeenCalled();
    unmount();
    expect(appels).toHaveBeenCalledTimes(1);
    const envoye = JSON.parse((appels.mock.calls[0]![1] as { body: string }).body) as {
      trace: Trace;
    };
    expect(envoye.trace).toMatchObject({
      kind: 'carte',
      unitKey: UNITE,
      mesure: { visibleMs: 4000 },
    });
  });
});
