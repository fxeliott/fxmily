// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

/**
 * The screen of « Un passé, vingt avenirs », its chart replaced by a fake (the one file that touches
 * lightweight-charts) and its three reads by fakes: a fictive past of two candles, a fictive future of four, two fictive futures.
 * What is judged: nothing of the future before the gesture, the prediction before the replay, one candle per gesture (no held key,
 * no left arrow, no arrow before the prediction), the stop, the twenty in grey with no number, the cell never red and named, the
 * focus after each gesture and never at load, reduced motion, strict mode, the chart destroyed, the licence's notice.
 */
const { lire, suivante, vingt, cree, ajoute, trace, detruit, redemander } = vi.hoisted(() => ({
  lire: vi.fn(),
  suivante: vi.fn(),
  vingt: vi.fn(),
  cree: vi.fn(),
  ajoute: vi.fn(),
  trace: vi.fn(),
  detruit: vi.fn(),
  redemander: vi.fn(),
}));
vi.mock('@/components/pedagogie/reprise-avant-hydratation', () => ({
  redemanderPuisRecharger: redemander,
  DELAI_REDEMANDE_MS: 4000,
}));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: lire,
  bougieSuivanteAction: suivante,
  vingtAvenirsAction: vingt,
}));
vi.mock('./vingt-avenirs-graphique', () => ({
  creerGraphique: (...a: unknown[]) => {
    cree(...a);
    return { ajouter: ajoute, tracer: trace, detruire: detruit };
  },
}));

import { Schema } from './vingt-avenirs';

const B = (time: number, close: number) => ({ time, open: close, high: close, low: close, close });
const PASSE = [B(1, 1.08), B(2, 1.0864)];
const PLAN = { zone: 1.084, zoneBas: 1.0815, entree: 1.0864, stop: 1.0803, objectif: 1.0948 };
/** A candle that falls from `open` to `close`. */
const D = (time: number, open: number, close: number) => ({
  time,
  open,
  high: open,
  low: close,
  close,
});
/** The second candle falls and stays above the entry (1.0864): the line says where the price is. */
const FUTUR = [B(3, 1.088), D(4, 1.0885, 1.087), B(5, 1.082), B(6, 1.0801)];
const AVENIRS = [
  {
    issue: 'stop',
    points: [
      { time: 2, value: 1.0864 },
      { time: 3, value: 1.0803 },
    ],
  },
  {
    issue: 'objectif',
    points: [
      { time: 2, value: 1.0864 },
      { time: 3, value: 1.0948 },
    ],
  },
];
const EXACT = { normalizer: (s: string) => s };

const mouvementReduit = (oui: boolean) =>
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: oui && q.includes('reduce'),
    media: q,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));

beforeEach(() => {
  lire.mockResolvedValue({ passe: PASSE, plan: PLAN });
  suivante.mockImplementation(async (k: number) =>
    FUTUR[k] ? { bougie: FUTUR[k], derniere: k === FUTUR.length - 1 } : null,
  );
  vingt.mockResolvedValue(AVENIRS);
  mouvementReduit(false);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

const ecran = () => (
  <Schema id="vingt-avenirs" lignes={[]} texte="" attributs={{}} carte={7} videoId={null} />
);
const ouvrir = async () => {
  const r = render(ecran());
  await screen.findByText(COPY['graphique.plan']);
  return r;
};
const appuyer = (nom: string) => fireEvent.click(screen.getByRole('button', { name: nom }));
const figure = (c: HTMLElement) => c.querySelector('figure')!;
/** The visible step (its texts also exist once in the polite region a screen reader hears). */
const visible = () => within(document.querySelector<HTMLElement>('.fx-vingt-etape')!);
const annonce = () => document.querySelector('[aria-live="polite"]')!.textContent;
const jusquAuStop = async () => {
  for (let k = 0; k < FUTUR.length; k += 1) {
    appuyer(COPY['graphique.suivante']);
    await waitFor(() => expect(suivante).toHaveBeenCalledTimes(k + 1));
  }
  await visible().findByText(COPY['graphique.stop']);
};

describe('« Un passe, vingt avenirs » a l ecran', () => {
  it('au depart : le passe et le plan seuls, le graphique dit construit ; aucune bougie future demandee, aucun focus pris', async () => {
    // focus() itself is watched: jsdom left document.activeElement on the body even when the screen called it at load.
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    try {
      await ouvrir();
      expect(cree).toHaveBeenCalledTimes(1);
      expect(cree.mock.calls[0]![1]).toBe(PASSE);
      expect(cree.mock.calls[0]![2]).toBe(PLAN);
      expect(screen.getByText(COPY['graphique.construit'])).toBeTruthy();
      expect(screen.getByRole('img', { name: COPY['graphique.nom'] })).toBeTruthy();
      expect(suivante).not.toHaveBeenCalled();
      expect(vingt).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: COPY['graphique.suivante'] })).toBeNull();
      expect(document.activeElement).toBe(document.body);
      expect(focus).not.toHaveBeenCalled();
    } finally {
      focus.mockRestore();
    }
  });

  it('la licence de la bibliotheque : son avis exact et un lien vers son auteur, sous le graphique', async () => {
    await ouvrir();
    expect(COPY['graphique.credit']).toBe(
      'TradingView Lightweight Charts' +
        String.fromCodePoint(0x2122) +
        ' Copyright (' +
        String.fromCodePoint(0x441) +
        ') 2025 TradingView, Inc.',
    );
    expect(screen.getByText(COPY['graphique.credit'], { exact: false })).toBeTruthy();
    const lien = screen.getByRole('link', {
      name: (nom) => nom.startsWith(COPY['graphique.credit.lien']),
    });
    expect(lien.getAttribute('href')).toBe('https://www.tradingview.com/');
    const licence = screen.getByRole('link', {
      name: new RegExp(COPY['graphique.credit.licence']),
    });
    expect(licence.getAttribute('href')).toBe('https://www.apache.org/licenses/LICENSE-2.0');
  });

  it('sa prediction d abord, en un geste (la fleche avant elle ne lit rien) ; puis une bougie par geste, sans retour, jusqu au stop', async () => {
    const { container } = await ouvrir();
    fireEvent.keyDown(figure(container), { key: 'ArrowRight' });
    await act(async () => undefined);
    expect(suivante).not.toHaveBeenCalled();
    appuyer(COPY['graphique.prediction.objectif']);
    expect(suivante).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: COPY['graphique.suivante'] }),
    );
    appuyer(COPY['graphique.suivante']);
    await visible().findByText(
      `${COPY['graphique.rejeu'].replace('{n}', '1')} ${COPY['graphique.rejeu.haut']}`,
    );
    expect(suivante).toHaveBeenLastCalledWith(0);
    expect(annonce()).toBe(
      `${COPY['graphique.rejeu'].replace('{n}', '1')} ${COPY['graphique.rejeu.haut']}`,
    );
    expect(ajoute).toHaveBeenLastCalledWith(FUTUR[0]);
    appuyer(COPY['graphique.suivante']);
    await visible().findByText(
      `${COPY['graphique.rejeu'].replace('{n}', '2')} ${COPY['graphique.rejeu.haut']}`,
    );
    appuyer(COPY['graphique.suivante']);
    await visible().findByText(
      `${COPY['graphique.rejeu'].replace('{n}', '3')} ${COPY['graphique.rejeu.bas']}`,
    );
    appuyer(COPY['graphique.suivante']);
    await visible().findByText(COPY['graphique.stop']);
    expect(annonce()).toBe(COPY['graphique.stop']);
    expect(suivante.mock.calls.map((c) => c[0])).toEqual([0, 1, 2, 3]);
    expect(ajoute).toHaveBeenCalledTimes(4);
    expect(screen.queryByRole('button', { name: COPY['graphique.suivante'] })).toBeNull();
    expect(screen.getByText(COPY['graphique.question'], EXACT)).toBeTruthy();
    // The question describes the gesture that follows it: a screen reader hears it with the focus.
    const decrit = screen
      .getByRole('button', { name: COPY['graphique.vingt'] })
      .getAttribute('aria-describedby');
    expect(document.getElementById(decrit ?? '')?.textContent).toBe(COPY['graphique.question']);
    // The focus is set by an effect once the stop shows, which React may run in a later task than the text: read it once that
    // effect ran, as etapes-ecrans.test.tsx does (red once under load in a full server run, the body still focused).
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: COPY['graphique.vingt'] }),
      ),
    );
    expect(vingt).not.toHaveBeenCalled();
  });

  it('la fleche droite joue la bougie suivante, une seule a la fois ; une touche tenue, ou la fleche gauche, ne joue rien', async () => {
    const { container } = await ouvrir();
    appuyer(COPY['graphique.prediction.stop']);
    fireEvent.keyDown(figure(container), { key: 'ArrowRight' });
    fireEvent.keyDown(figure(container), { key: 'ArrowRight' });
    await visible().findByText(COPY['graphique.rejeu'].replace('{n}', '1'), { exact: false });
    expect(suivante).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(figure(container), { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(figure(container), { key: 'ArrowLeft' });
    // A held Enter on a button repeats its click in a real browser: the repeat is refused, a single press is not ; a held Space
    // is left alone (it clicks once, on release, and scrolls the page).
    const bouton = screen.getByRole('button', { name: COPY['graphique.suivante'] });
    expect(fireEvent.keyDown(bouton, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(bouton, { key: ' ', repeat: true })).toBe(true);
    expect(fireEvent.keyDown(bouton, { key: 'Enter' })).toBe(true);
    await act(async () => undefined);
    expect(suivante).toHaveBeenCalledTimes(1);
  });

  it('les vingt avenirs : traces en gris, aucun chiffre ni pourcentage, la case nommee jamais rouge, ta prediction ne jugeait rien, le focus sur le resultat', async () => {
    const { container } = await ouvrir();
    appuyer(COPY['graphique.prediction.objectif']);
    await jusquAuStop();
    appuyer(COPY['graphique.vingt']);
    await visible().findByText(COPY['graphique.vingt.texte']);
    expect(trace).toHaveBeenCalledWith(AVENIRS, false);
    expect(screen.getByText(COPY['graphique.vingt.lecon'], EXACT)).toBeTruthy();
    // Why fewer futures reach the objective, said without a figure.
    expect(screen.getByText(COPY['graphique.vingt.distance'], EXACT)).toBeTruthy();
    expect(screen.getByText(COPY['graphique.prediction.retour'])).toBeTruthy();
    const etape = container.querySelector('.fx-vingt-etape')!.textContent ?? '';
    expect(etape).not.toMatch(/[0-9]|%/);
    const caseDeLaGrille = screen.getByRole('group', { name: COPY['graphique.case.nom'] });
    expect(caseDeLaGrille.textContent).toBe(
      [
        COPY['graphique.case.decision'],
        COPY['graphique.case.bonne'],
        COPY['graphique.case.resultat'],
        COPY['graphique.case.perte'],
        COPY['graphique.case.verdict'],
        COPY['graphique.case.refais'],
      ].join(''),
    );
    // Same effect, same wait: the twenty show before their first line takes the focus.
    await waitFor(() =>
      expect(document.activeElement?.textContent).toBe(COPY['graphique.vingt.texte']),
    );
    expect(annonce()).toBe('');
  });

  it('mouvement reduit : les vingt d un coup', async () => {
    mouvementReduit(true);
    await ouvrir();
    appuyer(COPY['graphique.prediction.stop']);
    await jusquAuStop();
    appuyer(COPY['graphique.vingt']);
    await visible().findByText(COPY['graphique.vingt.texte']);
    expect(trace).toHaveBeenCalledWith(AVENIRS, true);
  });

  it('une lecture qui echoue le dit et propose de recommencer ; au demontage, le graphique est detruit', async () => {
    const { unmount } = await ouvrir();
    appuyer(COPY['graphique.prediction.objectif']);
    suivante.mockRejectedValueOnce(new Error('reseau'));
    appuyer(COPY['graphique.suivante']);
    await screen.findByText(COPY['graphique.erreur']);
    expect(screen.getByRole('button', { name: COPY['graphique.recommencer'] })).toBeTruthy();
    unmount();
    expect(detruit).toHaveBeenCalledTimes(1);
  });

  it('demonte avant l arrivee du passe : aucun graphique cree', async () => {
    let rendre: (v: unknown) => void = () => undefined;
    lire.mockReturnValueOnce(new Promise((f) => (rendre = f)));
    const { unmount } = render(ecran());
    unmount();
    await act(async () => rendre({ passe: PASSE, plan: PLAN }));
    expect(cree).not.toHaveBeenCalled();
  });

  it('un graphique qui ne peut pas se dessiner le dit et propose de recommencer', async () => {
    cree.mockImplementationOnce(() => {
      throw new Error('dessin');
    });
    render(ecran());
    await screen.findByText(COPY['graphique.erreur']);
    expect(screen.getByRole('button', { name: COPY['graphique.recommencer'] })).toBeTruthy();
    // Nothing drawn: the box never says « image ».
    expect(document.querySelector('.fx-vingt-graphique')?.getAttribute('role')).toBeNull();
  });

  it('un premier chargement qui echoue : recommencer redemande une seule fois le fichier perdu que l erreur nomme, puis recharge', async () => {
    // Turbopack's words (recent, then older without `/_next/`), WebKit's, webpack's (in brackets), a name with a route group
    // (a bracket inside stays), and an error naming no file.
    const cas: [string, string[]][] = [
      [
        'Failed to load chunk /_next/static/chunks/0abc12.js from module 77',
        ['/_next/static/chunks/0abc12.js'],
      ],
      [
        'Failed to load chunk static/chunks/0abc12.js from module 77',
        ['/_next/static/chunks/0abc12.js'],
      ],
      [
        'Cannot load http://localhost:3000/_next/static/chunks/0abc12.js.',
        ['/_next/static/chunks/0abc12.js'],
      ],
      [
        'Loading chunk 7 failed. (error: /_next/static/chunks/0abc12.js)',
        ['/_next/static/chunks/0abc12.js'],
      ],
      [
        'Failed to load chunk /_next/static/chunks/app/(pedagogie)/formation/page-1a.js from module 3',
        ['/_next/static/chunks/app/(pedagogie)/formation/page-1a.js'],
      ],
      ['reseau', []],
    ];
    for (const [message, perdus] of cas) {
      lire.mockRejectedValueOnce(new Error(message));
      const { unmount } = render(ecran());
      await screen.findByText(COPY['graphique.erreur']);
      appuyer(COPY['graphique.recommencer']);
      appuyer(COPY['graphique.recommencer']);
      expect(redemander).toHaveBeenCalledTimes(1);
      expect(redemander).toHaveBeenLastCalledWith(window, perdus, 4000);
      expect(
        screen
          .getByRole('button', { name: COPY['graphique.recommencer'] })
          .getAttribute('aria-disabled'),
      ).toBe('true');
      unmount();
      redemander.mockClear();
    }
  });

  it('demonte pendant la lecture des vingt : rien n est trace, le graphique detruit une fois', async () => {
    const { unmount } = await ouvrir();
    appuyer(COPY['graphique.prediction.objectif']);
    await jusquAuStop();
    let rendre: (v: unknown) => void = () => undefined;
    vingt.mockReturnValueOnce(new Promise((f) => (rendre = f)));
    appuyer(COPY['graphique.vingt']);
    unmount();
    await act(async () => rendre(AVENIRS));
    expect(trace).not.toHaveBeenCalled();
    expect(detruit).toHaveBeenCalledTimes(1);
  });

  it('une fleche pressee pendant que la derniere bougie s affiche ne lit rien de plus', async () => {
    const { container } = await ouvrir();
    appuyer(COPY['graphique.prediction.objectif']);
    for (let k = 0; k < FUTUR.length - 1; k += 1) {
      appuyer(COPY['graphique.suivante']);
      await waitFor(() => expect(suivante).toHaveBeenCalledTimes(k + 1));
    }
    await visible().findByText(COPY['graphique.rejeu'].replace('{n}', String(FUTUR.length - 1)), {
      exact: false,
    });
    let rendre: (v: unknown) => void = () => undefined;
    suivante.mockReturnValueOnce(new Promise((f) => (rendre = f)));
    appuyer(COPY['graphique.suivante']);
    // A read in progress says so.
    expect(
      screen
        .getByRole('button', { name: COPY['graphique.suivante'] })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    // The last candle answers and the arrow comes before the stop is shown: outside act, so the screen of before receives it
    // (React shows the stop on a later task, these awaits are microtasks only).
    rendre({ bougie: FUTUR.at(-1), derniere: true });
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    fireEvent.keyDown(figure(container), { key: 'ArrowRight' });
    await visible().findByText(COPY['graphique.stop']);
    expect(suivante).toHaveBeenCalledTimes(FUTUR.length);
    expect(screen.queryByText(COPY['graphique.erreur'])).toBeNull();
  });

  it('voir vingt avenirs presse deux fois avant leur affichage : une seule lecture, un seul trace', async () => {
    await ouvrir();
    appuyer(COPY['graphique.prediction.objectif']);
    await jusquAuStop();
    let rendre: (v: unknown) => void = () => undefined;
    vingt.mockReturnValueOnce(new Promise((f) => (rendre = f)));
    const bouton = screen.getByRole('button', { name: COPY['graphique.vingt'] });
    fireEvent.click(bouton);
    // The twenty answer and the second press comes before they are shown: outside act, on the button of before.
    rendre(AVENIRS);
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    fireEvent.click(bouton);
    await visible().findByText(COPY['graphique.vingt.texte']);
    expect(vingt).toHaveBeenCalledTimes(1);
    expect(trace).toHaveBeenCalledTimes(1);
  });

  it('en mode strict (l effet joue deux fois) : un seul graphique cree, detruit au demontage', async () => {
    const { unmount } = render(<StrictMode>{ecran()}</StrictMode>);
    await screen.findByText(COPY['graphique.plan']);
    // The fake draws no canvas: one here means the real library was loaded. It was, at the benches of v2 and v4: two imports of
    // the mocked adapter in the same instant, and vitest gave the second one the real module ; the screen now fetches it once.
    expect(document.querySelector('canvas')).toBeNull();
    expect(cree).toHaveBeenCalledTimes(1);
    unmount();
    expect(detruit).toHaveBeenCalledTimes(1);
  });
});

// Nothing a member does is lost: his prediction is handed to the screen at the gesture, for his journal.
describe('« Un passe, vingt avenirs » : sa prediction est remise a l ecran', () => {
  // One choice only was played, on one candle, so a screen that always said « stop » passed.
  it.each([
    ['stop', COPY['graphique.prediction.stop']],
    ['objectif', COPY['graphique.prediction.objectif']],
  ] as const)(
    '« %s » : au geste, une fois, avec son choix ; rien avant lui, rien pendant le rejeu, rien aux vingt avenirs',
    async (prediction, bouton) => {
      const onGeste = vi.fn();
      render(
        <Schema
          id="vingt-avenirs"
          lignes={[]}
          texte=""
          attributs={{}}
          carte={7}
          videoId={null}
          onGeste={onGeste}
        />,
      );
      await screen.findByText(COPY['graphique.plan']);
      expect(onGeste).not.toHaveBeenCalled();
      appuyer(bouton);
      expect(onGeste).toHaveBeenCalledTimes(1);
      expect(onGeste).toHaveBeenLastCalledWith({
        exercice: 'vingt-avenirs',
        prediction,
        version: 1,
      });
      await jusquAuStop();
      appuyer(COPY['graphique.vingt']);
      await visible().findByText(COPY['graphique.vingt.texte']);
      expect(onGeste).toHaveBeenCalledTimes(1);
    },
  );
});
