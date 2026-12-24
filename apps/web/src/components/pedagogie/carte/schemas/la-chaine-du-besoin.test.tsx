// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { faisceau, FIL, PINCE } from '@/lib/pedagogie/gravure/a-carte3-onde';

import { Schema } from './la-chaine-du-besoin';

/**
 * Card 3, the chain of need, as a member meets it: whole at rest, then pushed link after link, by the rail, by the light
 * or by "Et ensuite ?". Fictive lines only.
 */
const LIGNES = [
  'Ligne fictive un.',
  'Ligne fictive deux.',
  'Ligne fictive trois.',
  "Ligne fictive quatre : c'est un besoin.",
];
const SUITE = COPY['schema.la-chaine-du-besoin.suite'];
const REJOUER = COPY['carte.schema.rejouer'];

function poserLaChaine(lignes: readonly string[] = LIGNES) {
  const { container, unmount } = render(
    <div data-formation="">
      <Schema
        id="la-chaine-du-besoin"
        lignes={lignes}
        texte={lignes.join('\n')}
        attributs={{}}
        carte={3}
        videoId={null}
      />
    </div>,
  );
  const regle = container.querySelector<HTMLInputElement>('input[type="range"]')!;
  const bouton = container.querySelector<HTMLButtonElement>('.fx-chaine-pied button')!;
  const main = container.querySelector<HTMLElement>('.fx-chaine-main')!;
  return {
    container,
    unmount,
    regle,
    bouton,
    main,
    /** The link the light stands on, from 1. */
    courant: () => Number(container.querySelector('[data-actif]')?.getAttribute('data-rang')),
    /** The links announced as the step in progress. */
    annonces: () =>
      [...container.querySelectorAll('[aria-current="step"]')].map((e) =>
        Number(e.getAttribute('data-rang')),
      ),
    /** The links whose words are in the strong ink: the ones the light has reached. */
    lus: () =>
      [...container.querySelectorAll('[data-vu]')].map((e) => Number(e.getAttribute('data-rang'))),
    tenirA: (v: number) => fireEvent.input(regle, { target: { value: String(v) } }),
    /** How far each stretch of the line is lit, and its wave. */
    brins: () =>
      [...container.querySelectorAll<HTMLElement>('.fx-chaine-brin:not([data-fin])')].map((b) => ({
        u: Number(b.style.getPropertyValue('--fx-chaine-u')),
        d: b.querySelector('.fx-chaine-fil')!.getAttribute('d'),
      })),
    /** A pointer event, its height on the screen kept (jsdom may know no PointerEvent). */
    pointer: (cible: Element, type: string, clientY = 0, button = 0, doigt = 1, premier = true) =>
      act(() => {
        const e = new MouseEvent(type, { bubbles: true, button, clientY });
        Object.defineProperties(e, {
          pointerId: { value: doigt },
          isPrimary: { value: premier },
        });
        cible.dispatchEvent(e);
      }),
  };
}

/** The links stand 100, 300 then 400 px under the first one. */
const HAUTS = [10, 110, 310, 410];
function mesurerLaPage() {
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return HAUTS[Number(this.dataset['rang']) - 1] ?? 0;
  });
}

/** Motion allowed, its frames in the hands of the test. */
function permettreLeMouvement() {
  const observateurs: ((e: unknown[]) => void)[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(rappel: (e: unknown[]) => void) {
        observateurs.push(rappel);
      }
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const images = new Map<number, (t: number) => void>();
  let numero = 0;
  vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => {
    images.set(++numero, f);
    return numero;
  });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => images.delete(n));
  let ici = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => ici);
  const voir = (isIntersecting: boolean, top: number) =>
    act(() => {
      for (const rappel of observateurs)
        rappel([
          { isIntersecting, boundingClientRect: { top }, rootBounds: { top: 0, height: 900 } },
        ]);
    });
  return {
    /** The ruler was under the screen, then enters it from below. */
    entrer: () => {
      voir(false, 2400);
      voir(true, 800);
    },
    enAttente: () => images.size,
    /** Plays every frame waiting, this many ms later. */
    apres: (ms: number) =>
      act(() => {
        ici += ms;
        const dues = [...images.values()];
        images.clear();
        for (const f of dues) f(ici);
      }),
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Reduced motion unless a test allows it: the drawings are whole and still. */
beforeEach(() => {
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: requete.includes('reduce'),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

describe('la chaine du besoin, tenue', () => {
  it('au repos la chaine est entiere : chaque troncon va jusqu a son maillon, le dernier atteint', () => {
    const c = poserLaChaine();
    expect(c.courant()).toBe(4);
    expect(c.container.querySelectorAll('[data-vu]').length).toBe(4);
    expect(c.regle.value).toBe('100');
    expect(c.brins()).toEqual([0, 1, 2].map((i) => ({ u: 1, d: faisceau(i, 3)[FIL] })));
    expect(c.bouton.textContent).toBe(REJOUER);
    // The words keep their own unbreakable spaces.
    const texte = (c.container.textContent ?? '').replace(/\s/g, ' ');
    for (const ligne of LIGNES) expect(texte).toContain(ligne);
  });

  it('au repos aucune etape n est annoncee en cours, ni quand la chaine joue seule ; des qu on la pousse, une seule', () => {
    const { entrer, apres } = permettreLeMouvement();
    const c = poserLaChaine();
    expect(c.annonces()).toEqual([]);
    entrer();
    apres(400);
    apres(2000);
    expect(c.courant()).toBe(2);
    expect(c.annonces()).toEqual([]);
    c.tenirA(70);
    expect(c.annonces()).toEqual([3]);
    c.tenirA(0);
    expect(c.annonces()).toEqual([1]);
  });

  it('seule, elle prend quatre secondes : le temps de lire ses phrases', () => {
    const { entrer, apres } = permettreLeMouvement();
    const c = poserLaChaine();
    entrer();
    apres(400);
    expect(Number(c.regle.value)).toBe(0);
    apres(2000);
    expect(Number(c.regle.value)).toBeCloseTo(50, 1);
    apres(1900);
    expect(Number(c.regle.value)).toBeLessThan(100);
    apres(200);
    expect(Number(c.regle.value)).toBe(100);
  });

  it('sa consigne dit de tenir la regle, le seul geste qui vaut partout', () => {
    const c = poserLaChaine();
    const dit = c.container.querySelector('figcaption')!.textContent;
    expect(dit).toContain(COPY['schema.tenue.consigne-point']);
    // A chain of need is not time.
    expect(dit).not.toContain(COPY['schema.tenue.consigne']);
  });

  it('pousser change ce qu on lit : les maillons atteints, et eux seuls, passent en encre forte', () => {
    const c = poserLaChaine();
    const lus = [0, 34, 67, 100].map((v) => {
      c.tenirA(v);
      return c.lus();
    });
    expect(lus).toEqual([[1], [1, 2], [1, 2, 3], [1, 2, 3, 4]]);
  });

  it('seul le brin sous la main bouge : ceux d avant sont entiers, ceux d apres attendent, immobiles', () => {
    const c = poserLaChaine();
    c.tenirA(50);
    expect(c.brins()).toEqual([
      { u: 1, d: faisceau(0, 3)[FIL] },
      { u: 0.5, d: faisceau(1, 3, 0.5, 3 * PINCE)[FIL] },
      { u: 0, d: '' },
    ]);
    c.tenirA(0);
    expect(c.brins().map((b) => b.u)).toEqual([0, 0, 0]);
    c.tenirA(100);
    expect(c.brins().map((b) => b.d)).toEqual([0, 1, 2].map((i) => faisceau(i, 3)[FIL]));
    // Just past a link, the stretch it has left still comes together under it.
    c.tenirA(35);
    expect(c.brins()[0]!.u).toBe(1);
    expect(c.brins()[0]!.d).not.toBe(faisceau(0, 3)[FIL]);
  });

  it('l encre passe d un troncon au suivant sans marche : elle monte, puis elle cede et il n en reste rien', () => {
    const c = poserLaChaine();
    const encres = [...c.container.querySelectorAll('.fx-chaine-brin')].map((b) =>
      [...b.querySelectorAll('stop')].map((s) => Number(s.getAttribute('stop-opacity'))),
    );
    expect(encres.map((e) => e.length)).toEqual([3, 3, 3, 3]);
    encres.slice(1).forEach((e, k) => expect(e[0]).toBe(encres[k]![2]));
    const montee = [encres[0]![0]!, encres[1]![0]!, encres[2]![0]!, encres[2]![1]!];
    expect(montee).toEqual([...montee].sort((a, b) => a - b));
    // The end of the chain is paler than what comes before it, and goes out before its lines end.
    expect(encres[3]![0]!).toBeLessThan(encres[2]![1]!);
    expect(encres[3]![2]).toBe(0);
    const places = [...c.container.querySelectorAll('[data-fin] stop')].map((s) =>
      Number(s.getAttribute('offset')),
    );
    expect(places[2]!).toBeLessThan(0.74);
  });

  it('une seule ligne dans un corps doux : jamais deux brins qui se croisent, jamais une boule', () => {
    const c = poserLaChaine();
    const brins = [...c.container.querySelectorAll('.fx-chaine-brin')];
    expect(brins).toHaveLength(4);
    for (const b of brins) {
      expect(b.querySelectorAll('.fx-chaine-fil')).toHaveLength(1);
      expect(b.querySelectorAll('.fx-chaine-voile')).toHaveLength(2);
      expect(b.querySelectorAll('circle, ellipse, rect')).toHaveLength(0);
      // The body is soft on its two sides, never where two stretches join ; the thread stays sharp.
      const doux = b.querySelector('filter')!;
      expect(doux.querySelector('feGaussianBlur')!.getAttribute('stdDeviation')).toBe('3 0');
      for (const v of b.querySelectorAll('.fx-chaine-voile'))
        expect(v.closest('[filter]')?.getAttribute('filter')).toBe(`url(#${doux.id})`);
      expect(b.querySelector('.fx-chaine-fil')!.closest('[filter]')).toBeNull();
    }
    // What is lost is past the last link.
    expect(brins.map((b) => b.hasAttribute('data-fin'))).toEqual([false, false, false, true]);
    expect(brins[3]!.parentElement!.hasAttribute('data-dernier')).toBe(true);
    const ids = [...c.container.querySelectorAll('linearGradient')].map((g) => g.id);
    expect(new Set(ids).size).toBe(4);
  });

  it('les noeuds ne portent aucun numero : l ordre est celui de la liste', () => {
    const c = poserLaChaine();
    expect([...c.container.querySelectorAll('.fx-chaine-axe')].map((e) => e.textContent)).toEqual([
      '',
      '',
      '',
      '',
    ]);
    expect(c.container.querySelector('ol')!.children).toHaveLength(4);
  });

  it('la marque de la main va avec elle, sur un noeud comme en chemin', () => {
    mesurerLaPage();
    const c = poserLaChaine();
    const marque = c.container.querySelector<HTMLElement>('.fx-chaine-marque')!;
    expect(marque.getAttribute('aria-hidden')).toBe('true');
    const vus = [0, 25, 50, 100].map((v) => {
      c.tenirA(v);
      expect(c.main.style.transform).toBe(marque.style.transform);
      return marque.style.transform;
    });
    expect(vus).toEqual([
      'translateY(-400px)',
      'translateY(-300px)',
      'translateY(-200px)',
      'translateY(0px)',
    ]);
  });

  it('la poignee est decrite par le maillon ou la main se trouve', () => {
    const c = poserLaChaine();
    const dite = () => {
      const id = c.regle.getAttribute('aria-describedby')!;
      return [...c.container.querySelectorAll('[id]')]
        .find((e) => e.id === id)!
        .textContent!.replace(/\s/g, ' ');
    };
    expect(dite()).toBe(LIGNES[3]);
    for (const [v, k] of [
      [0, 0],
      [40, 1],
      [70, 2],
    ] as const) {
      c.tenirA(v);
      expect(dite()).toBe(LIGNES[k]);
    }
  });

  it('au repos la lumiere de la main est eteinte ; elle suit chaque pas', () => {
    const c = poserLaChaine();
    const corps = c.container.querySelector<HTMLElement>('.fx-chaine-corps')!;
    const t = () => Number(corps.style.getPropertyValue('--fx-chaine-t'));
    expect(t()).toBe(1);
    c.tenirA(40);
    expect(t()).toBeCloseTo(0.4, 3);
  });

  it('la regle tenue passe d un maillon au suivant, dans les deux sens', () => {
    const c = poserLaChaine();
    const vus = [0, 20, 34, 60, 67, 99, 100].map((v) => {
      c.tenirA(v);
      return c.courant();
    });
    expect(vus).toEqual([1, 1, 2, 2, 3, 3, 4]);
    c.tenirA(40);
    expect(c.courant()).toBe(2);
    expect(c.bouton.textContent).toBe(SUITE);
  });

  it('un maillon est atteint la ou ses mots le posent, pas a intervalles egaux', () => {
    mesurerLaPage();
    const c = poserLaChaine();
    c.tenirA(25);
    expect(c.courant()).toBe(2);
    c.tenirA(70);
    expect(c.courant()).toBe(2);
    c.tenirA(75);
    expect(c.courant()).toBe(3);
  });

  it('plus on avance, plus la lumiere descend et s allume d un disque au suivant, jusqu au dernier', () => {
    mesurerLaPage();
    const c = poserLaChaine();
    const etats = [0, 25, 50, 75, 100].map((v) => {
      c.tenirA(v);
      return [c.main.style.transform, ...c.brins().map((b) => b.u)];
    });
    expect(etats).toEqual([
      ['translateY(-400px)', 0, 0, 0],
      ['translateY(-300px)', 1, 0, 0],
      ['translateY(-200px)', 1, 0.5, 0],
      ['translateY(-100px)', 1, 1, 0],
      ['translateY(0px)', 1, 1, 1],
    ]);
  });

  it('Rejouer ramene la lumiere au premier maillon, puis Et ensuite pousse un maillon a la fois', () => {
    const c = poserLaChaine();
    fireEvent.click(c.bouton);
    expect([c.courant(), c.bouton.textContent]).toEqual([1, SUITE]);
    const vus = [2, 3, 4].map(() => {
      fireEvent.click(c.bouton);
      return c.courant();
    });
    expect(vus).toEqual([2, 3, 4]);
    expect(c.bouton.textContent).toBe(REJOUER);
    expect(c.regle.value).toBe('100');
  });

  it('le plan du maillon suivant se touche, hors du clavier et du lecteur d ecran', () => {
    const c = poserLaChaine();
    c.tenirA(0);
    const plan = c.container.querySelector<HTMLButtonElement>('.fx-chaine-toucher')!;
    expect([plan.tabIndex, plan.getAttribute('aria-hidden')]).toEqual([-1, 'true']);
    fireEvent.click(plan);
    expect(c.courant()).toBe(2);
  });

  it('la lumiere suit le doigt, un pixel pour un pixel, puis le lache', () => {
    mesurerLaPage();
    const c = poserLaChaine();
    c.pointer(c.main, 'pointerdown', 500);
    c.pointer(c.main, 'pointermove', 300);
    expect(Number(c.regle.value)).toBeCloseTo(50, 1);
    c.pointer(c.main, 'pointermove', 400);
    expect(Number(c.regle.value)).toBeCloseTo(75, 1);
    c.pointer(c.main, 'pointermove', -900);
    expect(Number(c.regle.value)).toBe(0);
    c.pointer(c.main, 'pointerup', -900);
    c.pointer(c.main, 'pointermove', 500);
    expect(Number(c.regle.value)).toBe(0);
  });

  it('un doigt pose sur la lumiere pendant qu elle joue l arrete la ou elle est', () => {
    const { entrer, apres, enAttente } = permettreLeMouvement();
    mesurerLaPage();
    const c = poserLaChaine();
    entrer();
    apres(400);
    apres(1000);
    const ici = Number(c.regle.value);
    expect(ici).toBeGreaterThan(0);
    c.pointer(c.main, 'pointerdown', 500);
    expect(enAttente()).toBe(0);
    apres(1000);
    expect(Number(c.regle.value)).toBeCloseTo(ici, 1);
  });

  it('un deuxieme doigt ne bouge jamais la lumiere, ni en glissant, ni en se levant, ni en s y posant', () => {
    mesurerLaPage();
    const c = poserLaChaine();
    c.pointer(c.main, 'pointerdown', 500);
    c.pointer(c.main, 'pointermove', 300);
    c.pointer(c.main, 'pointermove', 20, 0, 2, false);
    expect(Number(c.regle.value)).toBeCloseTo(50, 1);
    c.pointer(c.main, 'pointerup', 20, 0, 2, false);
    c.pointer(c.main, 'pointerdown', 20, 0, 2, false);
    c.pointer(c.main, 'pointermove', 400);
    expect(Number(c.regle.value)).toBeCloseTo(75, 1);
    c.pointer(c.main, 'pointermove', 220, 0, 2, false);
    expect(Number(c.regle.value)).toBeCloseTo(75, 1);
  });

  it('seul le premier bouton tient la lumiere ; les mots ne tiennent rien', () => {
    mesurerLaPage();
    const c = poserLaChaine();
    c.pointer(c.main, 'pointerdown', 500, 2);
    c.pointer(c.main, 'pointermove', 300);
    c.pointer(c.container.querySelector('.fx-chaine-texte')!, 'pointerdown', 120);
    expect(c.regle.value).toBe('100');
  });

  it('la ligne est cachee au lecteur d ecran, la regle porte son nom et son avancement', () => {
    const c = poserLaChaine();
    const dessins = [...c.container.querySelectorAll('.fx-chaine-brin, .fx-chaine-main')];
    expect(dessins.length).toBe(5);
    for (const e of dessins) expect(e.getAttribute('aria-hidden')).toBe('true');
    expect(c.regle.getAttribute('aria-label')).toBe(COPY['schema.tenue.regle']);
    c.tenirA(50);
    expect(c.regle.getAttribute('aria-valuetext')).toBe('50 %');
  });

  it('sa liste se pose sur un pixel entier : deux morceaux du fil s y joignent sans trait', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 120.672,
    } as DOMRect);
    const c = poserLaChaine();
    const liste = c.container.querySelector<HTMLElement>('.fx-chaine-liste')!;
    expect(Number.parseFloat(liste.style.getPropertyValue('--fx-chaine-cale'))).toBeCloseTo(
      0.328,
      3,
    );
  });

  it('la page bouge au-dessus : la liste se remet sur un pixel entier, et rien d autre n est relu', () => {
    let haut = 120.672;
    const vus: Element[] = [];
    let rappel = (_: { target: Element }[]) => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = (e: Element) => vus.push(e);
        disconnect = vi.fn();
        constructor(r: typeof rappel) {
          rappel = r;
        }
      },
    );
    const calee = (e: HTMLElement) =>
      Number.parseFloat(e.style.getPropertyValue('--fx-chaine-cale')) || 0;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return { top: haut + calee(this as HTMLElement) } as DOMRect;
    });
    const c = poserLaChaine();
    const liste = c.container.querySelector<HTMLElement>('.fx-chaine-liste')!;
    const reste = () => Math.abs(haut + calee(liste) - Math.round(haut + calee(liste)));
    expect(reste()).toBeLessThan(0.002);
    // Whatever box grows above it holds them both: every one of them is watched.
    expect(vus).toContain(document.body);
    expect(vus).toContain(c.container);
    const maillons = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get');
    haut += 10.4;
    expect(reste()).toBeGreaterThan(0.3);
    rappel([{ target: document.body }]);
    expect(reste()).toBeLessThan(0.002);
    expect(maillons).not.toHaveBeenCalled();
    // Told again with nothing moved, it writes nothing.
    const ecrire = vi.spyOn(liste.style, 'setProperty');
    rappel([{ target: document.body }]);
    expect(ecrire).not.toHaveBeenCalled();
  });

  it('un pas de la main ne relit jamais la place de la liste', () => {
    const c = poserLaChaine();
    const liste = c.container.querySelector<HTMLElement>('.fx-chaine-liste')!;
    const lire = vi.spyOn(liste, 'getBoundingClientRect');
    for (const v of [0, 40, 100]) c.tenirA(v);
    expect(lire).not.toHaveBeenCalled();
  });

  it('chaque encre du fil est aussi une part, pour le papier ou elle est pleine', () => {
    const c = poserLaChaine();
    const arrets = [...c.container.querySelectorAll<SVGStopElement>('.fx-chaine-brin stop')];
    expect(arrets).toHaveLength(12);
    for (const a of arrets)
      expect(Number.parseFloat(a.style.getPropertyValue('--fx-chaine-e'))).toBeCloseTo(
        100 * Number(a.getAttribute('stop-opacity')),
        0,
      );
  });

  it('deux touches rapides sur Et ensuite poussent de deux maillons', () => {
    const { apres } = permettreLeMouvement();
    const c = poserLaChaine();
    c.tenirA(0);
    fireEvent.click(c.bouton);
    apres(100);
    fireEvent.click(c.bouton);
    apres(400);
    apres(400);
    expect(c.courant()).toBe(3);
  });

  it('une main sur la regle reprend la poussee en cours', () => {
    const { apres } = permettreLeMouvement();
    const c = poserLaChaine();
    c.tenirA(0);
    fireEvent.click(c.bouton);
    apres(40);
    c.pointer(c.regle, 'pointerdown');
    c.tenirA(5);
    apres(400);
    expect(c.regle.value).toBe('5');
  });

  it('une chaine demontee pendant une poussee ne laisse aucune image en attente', () => {
    const { enAttente } = permettreLeMouvement();
    const c = poserLaChaine();
    c.tenirA(0);
    fireEvent.click(c.bouton);
    expect(enAttente()).toBe(1);
    c.unmount();
    expect(enAttente()).toBe(0);
  });

  it('une seule ligne : ses mots seuls, ni regle, ni ligne, ni bouton ; aucune ligne : aucun maillon', () => {
    const c = poserLaChaine(['Une ligne fictive seule.']);
    expect(c.container.textContent).toContain('Une ligne fictive seule.');
    expect(
      c.container.querySelector('input, .fx-chaine-brin, .fx-chaine-main, .fx-chaine-pied'),
    ).toBeNull();
    cleanup();
    expect(poserLaChaine([]).container.querySelector('li, input')).toBeNull();
  });
});
