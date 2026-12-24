// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CapturesServies } from '@/lib/pedagogie/captures';
import { COPY } from '@/lib/pedagogie/copy';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';

// The card's own action and the reads of one drawing of the registry, replaced as in carte-ecran-dom.test.tsx.
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerProductionAction: vi.fn(async () => ({ ok: true })),
}));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import { BlocCapture } from './bloc-capture';
import { CarteEcran } from './carte-ecran';

/** The captures of a card on its real screen. Fictive ids, fictive legends, no word of a real card. */
const VIDEO = '100000009';
const LEGENDE = 'Le graphique fictif, arrete avant la suite.';
const capture = (n: number, hauteur = 526) => ({
  src: `/api/media-pedagogie/captures/${VIDEO}/${VIDEO}_${n}.webp`,
  largeur: 1600,
  hauteur,
});
const bloc = (tete: string, legende = LEGENDE) => `::: capture ${tete}\n${legende}\n:::`;
const PRODUCTION = '::: question-libre id=question-fictive\nUne consigne fictive.\n:::';
/** `indice`: the rank of the production among the blocks ; by default none of them comes after it. */
const ecran = (
  blocs: string[],
  captures?: CapturesServies,
  indice = 99,
  etatQuestion?: 'envoyee',
) =>
  render(
    <CarteEcran
      membre="nom-fictif"
      numero={1}
      total={9}
      cle="carte-fictive"
      videoId={VIDEO}
      noeuds={lireCarte(blocs.join('\n\n'))}
      faites={[]}
      suivante={{ cle: null, href: '/formation' }}
      question={{
        questionKey: 'module-fictif.question-fictive',
        enonceVu: 'empreinte',
        indice,
      }}
      etatQuestion={etatQuestion}
      captures={captures}
    />,
  ).container;
const images = (c: HTMLElement) => [...c.querySelectorAll('img')];
/** The observer of the frames, driven: what it returns tells every frame that its size may have changed. */
const observer = () => {
  const rappels: (() => void)[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(f: () => void) {
        rappels.push(f);
      }
      observe() {}
      disconnect() {}
    },
  );
  return () => act(() => rappels.forEach((f) => f()));
};
/** The frame of the only capture of this card, and what gives it a size, its content first. */
const cadreSuivi = () => {
  const prevenir = observer();
  const c = ecran([bloc(`id=${VIDEO}_1`)], { [`${VIDEO}_1`]: capture(1) });
  const cadre = c.querySelector<HTMLElement>('.fx-capture-cadre')!;
  const mesurer = (contenu: number, large = 288) => {
    Object.defineProperty(cadre, 'scrollWidth', { configurable: true, value: contenu });
    Object.defineProperty(cadre, 'clientWidth', { configurable: true, value: large });
    prevenir();
  };
  return { cadre, mesurer };
};

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('la capture d une carte', () => {
  it('son image a sa taille, toute sa legende en texte de remplacement, sa legende dessous', () => {
    const c = ecran([bloc(`id=${VIDEO}_1 source=tradingview`)], { [`${VIDEO}_1`]: capture(1) });
    const [img] = images(c);
    expect(img!.getAttribute('src')).toBe(capture(1).src);
    expect(img!.getAttribute('width')).toBe('1600');
    expect(img!.getAttribute('height')).toBe('526');
    expect(img!.getAttribute('alt')).toBe(LEGENDE);
    const figure = img!.closest('figure')!;
    // Wide like the drawings: the sheet widens a direct child of the body that says so.
    expect(figure.parentElement!.className).toBe('fx-carte-corps');
    expect(figure.hasAttribute('data-large')).toBe(true);
    expect(figure.lastElementChild!.tagName).toBe('FIGCAPTION');
    expect(figure.lastElementChild!.firstElementChild!.textContent).toBe(LEGENDE);
  });

  it('la premiere image en priorite haute, les suivantes en differe, la premiere capture manquante comprise', () => {
    const c = ecran(
      [
        bloc('id=constructor'),
        bloc(`id=${VIDEO}_7`),
        bloc(`id=${VIDEO}_1`),
        'Un texte fictif.',
        bloc(`id=${VIDEO}_2`),
      ],
      { [`${VIDEO}_1`]: capture(1), [`${VIDEO}_2`]: capture(2) },
    );
    expect(
      images(c).map((i) => [i.getAttribute('loading'), i.getAttribute('fetchpriority')]),
    ).toEqual([
      ['eager', 'high'],
      ['lazy', null],
    ]);
  });

  it('sans image resolue : la legende seule, ni figure ni image', () => {
    for (const captures of [undefined, {}]) {
      const c = ecran([bloc(`id=${VIDEO}_1`)], captures);
      expect(images(c)).toEqual([]);
      expect(c.querySelector('figure')).toBeNull();
      expect(c.querySelector('.fx-carte-corps')!.textContent).toBe(LEGENDE);
      cleanup();
    }
  });

  it('un id absent ou au nom d une fonction de tout objet : la legende seule, la carte entiere', () => {
    const c = ecran([bloc('source=tradingview'), bloc('id=constructor'), 'La suite fictive.'], {});
    expect(images(c)).toEqual([]);
    expect(c.querySelector('.fx-carte-corps')!.textContent).toBe(
      `${LEGENDE}${LEGENDE}La suite fictive.`,
    );
  });

  it('une image qui echoue a se charger laisse la legende seule, jamais l icone d une image cassee', () => {
    const c = ecran([bloc(`id=${VIDEO}_1`), bloc(`id=${VIDEO}_2`)], {
      [`${VIDEO}_1`]: capture(1),
      [`${VIDEO}_2`]: capture(2),
    });
    fireEvent.error(images(c)[0]!);
    expect(images(c).map((i) => i.getAttribute('src'))).toEqual([capture(2).src]);
    const corps = c.querySelector('.fx-carte-corps')!;
    // The second image is still a chart on screen: its credit stays ; the first one lost its own with its image.
    expect(corps.textContent).toBe(`${LEGENDE}${LEGENDE}${COPY['carte.capture.credit']}`);
    expect(c.querySelectorAll('.fx-capture-cadre')).toHaveLength(1);
    // Its reading is still measured: the block keeps its mark, and takes the width of a text again.
    expect(
      [...corps.children].map((b) => [b.getAttribute('data-bloc'), b.hasAttribute('data-large')]),
    ).toEqual([
      ['1', false],
      ['2', true],
    ]);
  });

  it('une image qui a echoue avant l hydratation est redemandee, une image arrivee ne l est pas', () => {
    const poses = (naturelle: number) => {
      vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
      vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(naturelle);
      const poser = vi.spyOn(Element.prototype, 'setAttribute');
      ecran([bloc(`id=${VIDEO}_1`)], { [`${VIDEO}_1`]: capture(1) });
      const n = poser.mock.calls.filter(([a, v]) => a === 'src' && v === capture(1).src).length;
      cleanup();
      vi.restoreAllMocks();
      return n;
    };
    expect(poses(0)).toBe(poses(1600) + 1);
  });

  it('une minute et un emplacement a completer ne passent jamais dans le texte de remplacement', () => {
    const c = ecran(
      [bloc(`id=${VIDEO}_1`, `Le graphique fictif [${VIDEO} 01:02].\nLa suite [À TOI : un mot].`)],
      { [`${VIDEO}_1`]: capture(1) },
    );
    expect(images(c)[0]!.getAttribute('alt')).toBe(
      `Le graphique fictif. La suite ${COPY['carte.a-completer']}.`,
    );
  });

  it('le cadre se prend au clavier tant qu il defile, jamais quand l image tient', () => {
    const { cadre, mesurer } = cadreSuivi();
    const arret = (contenu: number) => {
      mesurer(contenu);
      return cadre.getAttribute('tabindex');
    };
    expect(arret(640)).toBe('0');
    expect(arret(288)).toBeNull();
    expect(arret(640)).toBe('0');
  });

  it('pris au clavier, le cadre porte le nom de sa legende ; l image qui tient ne fait aucun groupe', () => {
    const { cadre, mesurer } = cadreSuivi();
    const nom = () => [cadre.getAttribute('role'), cadre.getAttribute('aria-labelledby')];
    mesurer(640);
    const legende = cadre.closest('figure')!.querySelector('figcaption > [id]')!;
    expect(legende.id).not.toBe('');
    expect(nom()).toEqual(['group', legende.id]);
    expect(document.getElementById(legende.id)!.textContent).toBe(LEGENDE);
    mesurer(288);
    expect(nom()).toEqual([null, null]);
  });

  it('le cadre s ouvre sur le milieu de l image ; une image qui tient ne bouge pas', () => {
    for (const [contenu, attendu] of [
      [640, 176],
      [288, 0],
    ] as const) {
      vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(contenu);
      vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(288);
      const c = ecran([bloc(`id=${VIDEO}_1`)], { [`${VIDEO}_1`]: capture(1) });
      expect(c.querySelector('.fx-capture-cadre')!.scrollLeft).toBe(attendu);
      cleanup();
      vi.restoreAllMocks();
    }
  });

  it('un telephone qu on tourne : le cadre qui se met a defiler s ouvre au milieu, puis garde la place du lecteur', () => {
    const { cadre, mesurer } = cadreSuivi();
    mesurer(720, 720);
    expect(cadre.scrollLeft).toBe(0);
    mesurer(640, 326);
    expect(cadre.scrollLeft).toBe(157);
    // He goes back to the very start: a frame that still scrolls leaves him there.
    cadre.scrollLeft = 0;
    mesurer(640, 311);
    expect(cadre.scrollLeft).toBe(0);
  });

  it('un lecteur qui a fait glisser l image avant le code de la page garde sa place', () => {
    const el = <BlocCapture texte={LEGENDE} videoId={VIDEO} capture={capture(1)} premiere />;
    const container = document.createElement('div');
    document.body.append(container);
    container.innerHTML = renderToString(el);
    const cadre = container.querySelector('.fx-capture-cadre')!;
    cadre.scrollLeft = 40;
    vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(640);
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(288);
    render(el, { container, hydrate: true });
    expect(container.querySelector('.fx-capture-cadre')).toBe(cadre);
    expect(cadre.scrollLeft).toBe(40);
  });

  it('une image placee apres la production attend son envoi : sa legende reste, et le meme bloc la recoit', async () => {
    const c = ecran(
      [bloc(`id=${VIDEO}_1`), PRODUCTION, bloc(`id=${VIDEO}_2`)],
      { [`${VIDEO}_1`]: capture(1), [`${VIDEO}_2`]: capture(2) },
      1,
    );
    const sources = () => images(c).map((i) => [i.getAttribute('src'), i.getAttribute('loading')]);
    const dernier = () => c.querySelector('.fx-carte-corps')!.lastElementChild!;
    const attente = dernier();
    expect(sources()).toEqual([[capture(1).src, 'eager']]);
    expect([attente.textContent, attente.hasAttribute('data-large')]).toEqual([LEGENDE, false]);
    fireEvent.change(c.querySelector('textarea')!, { target: { value: 'Une reponse fictive.' } });
    fireEvent.submit(c.querySelector('form')!);
    await waitFor(() =>
      expect(sources()).toEqual([
        [capture(1).src, 'eager'],
        [capture(2).src, 'lazy'],
      ]),
    );
    // The same element: the mark of its reading, set when the card was shown, stays on it.
    expect(dernier()).toBe(attente);
    expect(attente.hasAttribute('data-large')).toBe(true);
  });

  it('une carte deja franchie montre l image placee apres sa production', () => {
    const c = ecran(
      [PRODUCTION, bloc(`id=${VIDEO}_2`)],
      { [`${VIDEO}_2`]: capture(2) },
      0,
      'envoyee',
    );
    expect(images(c).map((i) => i.getAttribute('src'))).toEqual([capture(2).src]);
  });

  it('sans JavaScript : le rendu du serveur porte l image, sa taille, et un cadre qui se prend au clavier', () => {
    const html = renderToStaticMarkup(
      <BlocCapture texte={LEGENDE} videoId={VIDEO} capture={capture(1)} premiere />,
    );
    const img = /<img [^>]*>/.exec(html)![0];
    for (const attribut of [`src="${capture(1).src}"`, 'width="1600"', 'height="526"'])
      expect(img).toContain(attribut);
    expect(html).toMatch(
      /<div class="fx-capture-cadre" tabindex="0" role="group" aria-labelledby="([^"]+)">.*<figcaption><div id="\1">/i,
    );
    expect(html).not.toMatch(/style=|hidden|opacity/);
  });
});

describe('the credit of a chart', () => {
  const CREDIT = 'Graphique\u00a0: TradingView';
  const credits = (c: HTMLElement) =>
    [...c.querySelectorAll('.fx-capture-credit')].map((e) => e.textContent);

  it('a chart shown says TradingView under it, as its terms ask ; a still of a video that shows none does not', () => {
    expect(
      credits(ecran([bloc('id=un source=tradingview'), PRODUCTION], { un: capture(1) })),
    ).toEqual([CREDIT]);
    cleanup();
    expect(credits(ecran([bloc('id=un source=video'), PRODUCTION], { un: capture(1) }))).toEqual(
      [],
    );
  });

  it('no image, no credit: the legend alone', () => {
    expect(credits(ecran([bloc('id=un source=tradingview'), PRODUCTION]))).toEqual([]);
  });

  it('the image of a question carries it too: its source is not known there, and it is a chart', () => {
    const { container } = render(
      <BlocCapture texte="Une image." videoId={null} capture={capture(1)} premiere requise />,
    );
    expect(credits(container)).toEqual([CREDIT]);
  });
});
