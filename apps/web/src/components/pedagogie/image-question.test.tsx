// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { envoi } = vi.hoisted(() => ({ envoi: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: envoi }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  declarerVisionnageAction: envoi,
  tenterTestAction: envoi,
  deposerLettreAction: vi.fn(),
  deposerSiAlorsAction: vi.fn(),
  expliquerErreurAction: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/jeton-question', () => ({
  jetonDeQuestionAction: async () => null,
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';

import { CorrectionsDuTest, TestDeNotion } from './fin-du-module';
import { PorteVideo } from './porte-video';
import { Revision } from './revision';

/**
 * The image of a question on the three screens that ask one, and with the correction of the test. Drawn by the
 * component of the cards, above the statement ; without an image, the markup of before.
 */
const IMAGE = {
  src: '/api/media-pedagogie/captures/1000000001/1000000001_591.webp',
  largeur: 1600,
  hauteur: 526,
  legende: 'Une legende fictive.',
};
const QUESTION = {
  id: 'q-fictive',
  enonce: 'Un enonce fictif.',
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
};
const AVEC = { ...QUESTION, image: IMAGE };
/** A rise then a fall, invented, as the server hands it. */
const GRAPHIQUE = {
  attributs: { id: 'question', paire: 'EURUSD', unite: 'H4', prix: 'video' },
  texte:
    '@bougies 100,130,90,120 120,160,110,150 150,190,145,180 180,220,170,210 210,260,200,250 ' +
    '250,255,205,215 215,220,175,180 180,190,140,150 150,155,110,120 120,125,95,100\n@bougie 9-10 la fin',
};

let racine: Root;
let boite: HTMLDivElement;
beforeEach(() => {
  envoi.mockReset();
  envoi.mockResolvedValue({ ok: false, error: 'unknown' });
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduce'),
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  boite = document.createElement('div');
  document.body.appendChild(boite);
  racine = createRoot(boite);
});
afterEach(() => {
  act(() => racine.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});
const rendre = (n: ReactNode) => act(() => racine.render(n));
const ouvrirLaPorte = () => act(() => boite.querySelector('button')!.click());
/** The order the eye and a screen reader meet: image, statement, first choice. */
const ordre = () => {
  const places = ['figure.fx-capture img', '.fx-question-libelle, .fx-porte-enonce', 'input'].map(
    (s) =>
      [...boite.querySelectorAll('*')].indexOf(
        s.startsWith('.')
          ? [...boite.querySelectorAll(s)].find((e) => e.textContent === QUESTION.enonce)!
          : boite.querySelector(s)!,
      ),
  );
  return places.every((p, i) => p >= 0 && (i === 0 || p > places[i - 1]!));
};

/** The browser has drawn this image. */
const arriver = (img: HTMLImageElement) => {
  Object.defineProperty(img, 'complete', { configurable: true, value: true });
  Object.defineProperty(img, 'naturalWidth', { configurable: true, value: 1600 });
};
const img = () => boite.querySelector('img');
const echouer = () => act(() => img()!.dispatchEvent(new Event('error')));
const boutons = () => [...boite.querySelectorAll<HTMLButtonElement>('form button')];
const reessayer = () => boutons().filter((b) => b.textContent === COPY['carte.question.reessayer']);
/** His first choice, its certitude, then the last button that sends. */
const repondre = async () => {
  act(() => boite.querySelector<HTMLInputElement>('.fx-porte-option input')!.click());
  const pastille = boite.querySelector<HTMLInputElement>('.fx-certitude-pastille input');
  if (pastille) act(() => pastille.click());
  // The test is sent from all his answers together, one touch from any question.
  act(() => boite.querySelector<HTMLButtonElement>('button.fx-scene-ou')?.click());
  const envoyer = boutons().filter((b) => b.type === 'submit');
  await act(async () => envoyer[envoyer.length - 1]!.click());
};

type Question = typeof QUESTION & {
  image?: typeof IMAGE;
  imageFacultative?: boolean;
  graphique?: typeof GRAPHIQUE;
};
const ECRANS: readonly [string, (q: Question) => ReactNode, () => unknown][] = [
  ['la revision', (q) => <Revision question={q} pourquoi="Une ligne fictive." />, () => undefined],
  ['le test', (q) => <TestDeNotion items={[q]} cleEtape="etape-fictive" />, () => undefined],
  [
    'la video',
    (q) => <PorteVideo cleVideo="video-fictive" cleEtape="etape-fictive" questions={[q]} />,
    ouvrirLaPorte,
  ],
];

describe('l image d une question', () => {
  for (const [nom, ecran, ouvrir] of ECRANS) {
    it(`${nom} : l image de la carte, puis l enonce, puis les choix`, () => {
      rendre(ecran(AVEC));
      ouvrir();
      const img = boite.querySelector('figure.fx-capture .fx-capture-cadre > img')!;
      expect(img.getAttribute('src')).toBe(IMAGE.src);
      expect([img.getAttribute('width'), img.getAttribute('height')]).toEqual(['1600', '526']);
      expect(img.getAttribute('alt')).toBe(IMAGE.legende);
      expect(img.getAttribute('loading')).toBe('eager');
      expect(ordre()).toBe(true);
    });

    it(`${nom} : un navigateur qui ne la recoit pas garde la question, sans image cassee`, () => {
      rendre(ecran(AVEC));
      ouvrir();
      act(() => boite.querySelector('img')!.dispatchEvent(new Event('error')));
      expect(boite.querySelector('img')).toBeNull();
      expect(boite.textContent).toContain(IMAGE.legende);
      expect(boite.textContent).toContain(QUESTION.enonce);
      expect(boite.querySelectorAll('.fx-porte-option')).toHaveLength(3);
    });
  }

  for (const [nom, ecran, ouvrir] of ECRANS) {
    it(`${nom} : son image n est pas encore arrivee, la reponse ne part pas ; arrivee, elle part`, async () => {
      rendre(ecran(AVEC));
      ouvrir();
      await repondre();
      expect(envoi.mock.calls).toHaveLength(0);
      expect(boite.textContent).toContain(COPY['seance.erreur']);
      expect(reessayer()).toHaveLength(0);
      arriver(img()!);
      await repondre();
      expect(envoi.mock.calls).toHaveLength(1);
    });

    it(`${nom} : son image a echoue, la reponse ne part pas et le clavier va au bouton qui la redemande`, async () => {
      rendre(ecran(AVEC));
      ouvrir();
      echouer();
      await repondre();
      expect(envoi.mock.calls).toHaveLength(0);
      expect(boite.textContent).toContain(COPY['seance.erreur']);
      expect(reessayer()).toHaveLength(1);
      expect(document.activeElement).toBe(reessayer()[0]);
      act(() => reessayer()[0]!.click());
      expect(img()!.getAttribute('src')).toBe(IMAGE.src);
      expect(reessayer()).toHaveLength(0);
      expect(document.activeElement).toBe(boite.querySelector('figure'));
      arriver(img()!);
      await repondre();
      expect(envoi.mock.calls).toHaveLength(1);
    });

    it(`${nom} : son enonce tient sans image, sa reponse ne l attend jamais`, async () => {
      rendre(ecran({ ...AVEC, imageFacultative: true }));
      ouvrir();
      echouer();
      expect(reessayer()).toHaveLength(0);
      await repondre();
      expect(envoi.mock.calls).toHaveLength(1);
    });
  }

  it('la liste de la video raccourcit : le choix coche ne passe jamais a une autre question', () => {
    const porte = (...questions: Question[]) => (
      <PorteVideo cleVideo="video-fictive" cleEtape="etape-fictive" questions={questions} />
    );
    const coches = () => boite.querySelectorAll('input:checked').length;
    rendre(porte(AVEC, { ...QUESTION, id: 'q-2', enonce: 'Un autre enonce fictif.' }));
    ouvrirLaPorte();
    act(() => boite.querySelector<HTMLInputElement>('.fx-porte-option input')!.click());
    expect(coches()).toBe(1);
    rendre(porte({ ...QUESTION, id: 'q-2', enonce: 'Un autre enonce fictif.' }));
    expect(boite.textContent).toContain('Un autre enonce fictif.');
    expect(coches()).toBe(0);
  });

  it('la revision et le test : la question est nommee par son enonce, avec ou sans image', () => {
    for (const ecran of [ECRANS[0]![1], ECRANS[1]![1]]) {
      rendre(ecran(AVEC));
      const groupe = boite.querySelector('fieldset')!;
      const nom = document.getElementById(groupe.getAttribute('aria-labelledby') ?? '');
      expect(nom?.textContent).toBe(QUESTION.enonce);
      expect(groupe.querySelector('legend')).toBeNull();
      rendre(ecran(QUESTION));
      // Never a `legend`: Safari keeps it at the top of its box, and a desk sets it beside its answers.
      const sans = boite.querySelector('fieldset')!;
      expect(document.getElementById(sans.getAttribute('aria-labelledby')!)?.textContent).toBe(
        QUESTION.enonce,
      );
      expect(sans.querySelector('legend')).toBeNull();
      expect(boite.querySelector('figure')).toBeNull();
    }
  });

  it('deux questions du meme test ont chacune leur image et leur nom', () => {
    const autre = { ...AVEC, id: 'q-2', image: { ...IMAGE, src: '/autre-fictive.webp' } };
    rendre(<TestDeNotion items={[AVEC, autre]} cleEtape="etape-fictive" />);
    const noms = [...boite.querySelectorAll('fieldset')].map((f) =>
      f.getAttribute('aria-labelledby'),
    );
    expect(new Set(noms).size).toBe(2);
    expect([...boite.querySelectorAll('img')].map((i) => i.getAttribute('src'))).toEqual([
      IMAGE.src,
      '/autre-fictive.webp',
    ]);
  });

  it('la correction du test revient avec l image, juste ou a revoir', () => {
    const c = (itemId: string, reussie: boolean, image?: typeof IMAGE) => ({
      itemId,
      reussie,
      reponse: 'Option fictive 1',
      explication: null,
      ancre: null,
      enonce: QUESTION.enonce,
      ...(image ? { image } : {}),
    });
    rendre(<CorrectionsDuTest corrections={[c('a', false, IMAGE), c('b', true, IMAGE)]} />);
    const images = [...boite.querySelectorAll('li figure.fx-capture img')];
    // Never before the question he is reading: one at a time, when it comes near or its fold opens.
    expect(images.map((i) => [i.getAttribute('loading'), i.getAttribute('fetchpriority')])).toEqual(
      [
        ['lazy', null],
        ['lazy', null],
      ],
    );
    rendre(<CorrectionsDuTest corrections={[c('a', false)]} />);
    expect(boite.querySelector('figure')).toBeNull();
  });
});

describe('le graphique d une question', () => {
  const LU = { ...QUESTION, graphique: GRAPHIQUE };
  const champ = () => boite.querySelector('.fx-graphique [role="img"]');

  for (const [nom, ecran, ouvrir] of ECRANS)
    it(`${nom} : le graphique, puis l enonce, puis les choix ; la reponse part sans rien attendre`, async () => {
      rendre(ecran(LU));
      ouvrir();
      const suite = [
        boite.querySelector('.fx-graphique'),
        [...boite.querySelectorAll('.fx-question-libelle, .fx-porte-enonce')].find(
          (e) => e.textContent === QUESTION.enonce,
        ),
        boite.querySelector('input'),
      ].map((e) => [...boite.querySelectorAll('*')].indexOf(e!));
      expect(suite.every((p, i) => p >= 0 && (i === 0 || p > suite[i - 1]!))).toBe(true);
      expect(boite.querySelectorAll('.fx-graphique .fx-bougie')).toHaveLength(10);
      expect(boite.querySelector('.fx-graphique-legende')).toBeNull();
      await repondre();
      expect(envoi.mock.calls).toHaveLength(1);
    });

  it('un lecteur d ecran entend ce qui se voit, dans l ordre, et jamais ce que ca veut dire', () => {
    rendre(ECRANS[0]![1](LU));
    expect(champ()!.getAttribute('aria-label')).toBe(
      'Graphique en bougies, EURUSD en H4, 10 bougies. De gauche à droite, 5 vertes, 5 rouges. ' +
        'Le plus haut est à la bougie 5, le plus bas à la bougie 1. la fin.',
    );
  });

  it('la revision et le test : la question est nommee par son enonce, jamais par une legende cachee', () => {
    for (const ecran of [ECRANS[0]![1], ECRANS[1]![1]]) {
      rendre(ecran(LU));
      const groupe = boite.querySelector('fieldset')!;
      const nom = document.getElementById(groupe.getAttribute('aria-labelledby') ?? '');
      expect(nom?.textContent).toBe(QUESTION.enonce);
      expect(groupe.querySelector('legend')).toBeNull();
    }
  });

  it('la question suivante de la video montre son propre graphique, jamais celui d avant', async () => {
    envoi.mockResolvedValue({ ok: true, porte: { reussie: false, ancre: null } });
    const suivante = {
      ...LU,
      id: 'q-2',
      graphique: { ...GRAPHIQUE, texte: GRAPHIQUE.texte.replace('la fin', 'la suite') },
    };
    rendre(
      <PorteVideo cleVideo="video-fictive" cleEtape="etape-fictive" questions={[LU, suivante]} />,
    );
    ouvrirLaPorte();
    const premier = champ();
    expect(premier!.textContent).toContain('la fin');
    await repondre();
    expect(champ()!.textContent).toContain('la suite');
    expect(champ()).not.toBe(premier);
  });

  it('la correction du test revient avec lui', () => {
    const c = {
      itemId: 'a',
      reussie: false,
      reponse: 'Option fictive 1',
      explication: null,
      ancre: null,
    };
    rendre(
      <CorrectionsDuTest corrections={[{ ...c, enonce: QUESTION.enonce, graphique: GRAPHIQUE }]} />,
    );
    expect(boite.querySelectorAll('li .fx-graphique')).toHaveLength(1);
  });
});

describe('apres la reponse a une revision', () => {
  const corriger = async (question: Question) => {
    envoi.mockResolvedValue({
      ok: true,
      correction: {
        itemId: QUESTION.id,
        reussie: false,
        reponse: 'Option fictive 1',
        explication: 'Une explication fictive.',
        ancre: null,
      },
    });
    rendre(ECRANS[0]![1](question));
    if (img()) arriver(img()!);
    await repondre();
    expect(boite.querySelector('form')).toBeNull();
    expect(boite.textContent).toContain('Une explication fictive.');
  };

  for (const [nom, question, dessin] of [
    ['son graphique', { ...QUESTION, graphique: GRAPHIQUE }, '.fx-graphique'],
    ['son image', AVEC, 'figure.fx-capture'],
  ] as const)
    it(`${nom} reste, avec ce qui etait demande, au-dessus de la reponse que l explication commente`, async () => {
      await corriger(question);
      // On the matter of a question: the sheet of its chart and of its image is written for it.
      expect(boite.querySelectorAll(`.fx-porte-question > ${dessin}`)).toHaveLength(1);
      // What was asked stands in the line of the verdict, which nothing hides ; the whole statement is one touch away.
      expect(boite.querySelector('[role="status"]')!.textContent).toContain(QUESTION.enonce);
      expect(boite.querySelector('[role="dialog"]')!.textContent).toContain(QUESTION.enonce);
      const places = ['[role="status"]', dessin, '.fx-porte-reponse'].map((s) =>
        [...boite.querySelectorAll('*')].indexOf(boite.querySelector(s)!),
      );
      expect(places.every((p, i) => p >= 0 && (i === 0 || p > places[i - 1]!))).toBe(true);
      // The question is answered: nothing asks for its image any more.
      expect(boite.querySelector('[data-image-requise]')).toBeNull();
    });

  it('une question sans dessin : ce qui etait demande tient en une ligne au-dessus des reponses, sans cadre d image', async () => {
    await corriger(QUESTION);
    expect(boite.querySelector('.fx-porte-question, figure, .fx-graphique')).toBeNull();
    expect(boite.querySelector('[role="status"]')!.textContent).toContain(QUESTION.enonce);
  });

  it('posee dans une autre page, elle garde sa correction de toujours : aucune salle, aucun ecran pris', async () => {
    envoi.mockResolvedValue({
      ok: true,
      correction: {
        itemId: QUESTION.id,
        reussie: false,
        reponse: 'Option fictive 1',
        explication: 'Une explication fictive.',
        ancre: null,
      },
    });
    rendre(<Revision question={QUESTION} pourquoi="Une ligne fictive." seule />);
    expect(boite.querySelector('.fx-salle, [data-prise]')).toBeNull();
    await repondre();
    expect(boite.textContent).toContain('Une explication fictive.');
    expect(boite.querySelector('.fx-salle, [data-prise]')).toBeNull();
    expect(boite.textContent).not.toContain(QUESTION.enonce);
  });
});
