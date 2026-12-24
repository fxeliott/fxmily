// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { Schema } from './dire-non';

/** Fictitious words only: no word of a real card. */
const LIGNES = [
  'Portes : Rouge ; Bleue ; Verte',
  'Situation : Achat AAABBB, H4',
  '- Un fait rouge.',
  'Porte : Bleue',
  'Pourquoi : la bleue est close.',
  'Mots : « des mots fictifs »',
  'Situation : Vente CCCDDD, H4',
  '- Un fait ouvert.',
  'Porte : aucune',
  'Pourquoi : rien ne dit non ici.',
  'Situation : Achat EEEFFF, H4',
  '- Un fait vert.',
  'Porte : Verte',
  'Pourquoi : la verte est close.',
];

let maintenant = 1000;
beforeEach(() => {
  maintenant = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => maintenant);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const monter = (lignes: readonly string[] = LIGNES) => {
  const onGeste = vi.fn();
  const rendu = render(
    <Schema
      id="dire-non"
      lignes={lignes}
      texte={lignes.join('\n')}
      attributs={{ id: 'dire-non' }}
      carte={1}
      videoId={null}
      onGeste={onGeste}
    />,
  );
  const racine = rendu.container;
  return {
    onGeste,
    racine,
    /** What is on screen: the one view that is shown, never the others, hidden in the same place. */
    vue: () => racine.querySelector('.fx-non-pile > [data-vue]') as HTMLElement,
    vues: () => racine.querySelectorAll('.fx-non-pile > [data-vue]').length,
    presser: (nom: string, ms = 1000) => {
      maintenant += ms;
      act(() => {
        fireEvent.click(within(racine).getByRole('button', { name: nom }));
      });
    },
    boutons: () => [...racine.querySelectorAll('button')].map((x) => x.textContent),
  };
};
const { [`schema.dire-non.passe`]: PASSE, [`schema.dire-non.prends`]: PRENDS } = COPY;
const SUIVANTE = COPY['schema.dire-non.suivante'];
const BILAN = COPY['schema.dire-non.voir-bilan'];

describe('« Dire non »', () => {
  it('asks first: one situation, its facts, two choices, and nothing of the answer on screen', () => {
    const e = monter();
    expect(e.vues()).toBe(1);
    expect(e.vue().textContent).toContain('Un fait rouge.');
    expect(e.vue().textContent).not.toContain('close');
    expect(e.boutons()).toEqual([PASSE, PRENDS]);
    expect(e.onGeste).not.toHaveBeenCalled();
  });

  it('passing a shut gate is right: the gate is named, then why, then his words', () => {
    const e = monter();
    e.presser(PASSE);
    expect(e.vues()).toBe(1);
    // The card sets its own spaces around the French quotes (bloc-texte.tsx).
    const t = (e.vue().textContent ?? '').replace(/\s/gu, ' ');
    expect(t).toContain(COPY['schema.dire-non.passe.fermee']);
    expect(t).toContain('Bleue');
    expect(t).toContain('la bleue est close.');
    expect(t).toContain('« des mots fictifs »');
    expect(e.boutons()).toEqual([SUIVANTE]);
  });

  it('says what went wrong both ways: a shut gate taken, a good trade let go', () => {
    const e = monter();
    e.presser(PRENDS);
    expect(e.vue().textContent).toContain(COPY['schema.dire-non.prends.fermee']);
    e.presser(SUIVANTE);
    e.presser(PASSE);
    expect(e.vue().textContent).toContain(COPY['schema.dire-non.passe.ouverte']);
    expect(e.vue().textContent).toContain(COPY['schema.dire-non.ouvertes']);
  });

  it('keeps one gesture per choice: the situation and what he chose, never a verdict', () => {
    const e = monter();
    e.presser(PASSE);
    e.presser(SUIVANTE);
    e.presser(PRENDS);
    expect(e.onGeste.mock.calls.map((c) => c[0])).toEqual([
      { exercice: 'dire-non', situation: 1, choix: 'passe', version: 1 },
      { exercice: 'dire-non', situation: 2, choix: 'prends', version: 1 },
    ]);
  });

  it('a second press in the same instant never skips the answer', () => {
    const e = monter();
    e.presser(PASSE);
    e.presser(SUIVANTE, 100);
    expect(e.vue().textContent).toContain('la bleue est close.');
    e.presser(SUIVANTE, 1000);
    expect(e.vue().textContent).toContain('Un fait ouvert.');
  });

  it('at the end it names the gates he did not see, then plays those again and only those', () => {
    const e = monter();
    e.presser(PASSE);
    e.presser(SUIVANTE);
    e.presser(PRENDS);
    e.presser(SUIVANTE);
    e.presser(PRENDS);
    e.presser(BILAN);
    const t = e.vue().textContent ?? '';
    expect(t).toContain('Verte');
    expect(t).not.toContain('Bleue');
    e.presser(COPY['schema.dire-non.refaire']);
    expect(e.vue().textContent).toContain('Un fait vert.');
    expect(e.vue().textContent).toContain('Situation 1 sur 1');
    e.presser(PASSE);
    e.presser(BILAN);
    expect(e.vue().textContent).toContain(COPY['schema.dire-non.bilan.tout']);
  });

  it('refusing everything is not a perfect run', () => {
    const e = monter();
    for (const suite of [SUIVANTE, SUIVANTE, BILAN]) {
      e.presser(PASSE);
      e.presser(suite);
    }
    expect(e.vue().textContent).toContain(COPY['schema.dire-non.bilan.laisse']);
    expect(e.vue().textContent).not.toContain(COPY['schema.dire-non.bilan.tout']);
  });

  it('the focus follows his gesture to what it changed, and never moves at load', () => {
    const e = monter();
    expect(document.activeElement).toBe(document.body);
    e.presser(PASSE);
    expect(document.activeElement).toBe(e.vue().querySelector('.fx-non-verdict'));
    e.presser(SUIVANTE);
    expect(document.activeElement).toBe(e.vue().querySelector('.fx-non-trade'));
  });

  it('a block that does not read draws nothing: the loading refuses its card', () => {
    expect(monter(LIGNES.slice(0, 4)).racine.innerHTML).toBe('');
  });

  describe('with a chart for each situation', () => {
    const GRAPHE = [
      'Graphique : 20 ; 50 en 5 ; 40 en 3 ; 80 en 6 ; 45 en 5 ; 55 en 1',
      'Zone : acheteuse 36 à 44 dès 8',
      'Zone : vendeuse 62 à 70 dès 0',
    ];
    const AVEC = LIGNES.flatMap((l, i) =>
      l.startsWith('Situation')
        ? [
            l,
            ...GRAPHE.map((g) => g.replace('vendeuse 62 à 70 dès 0', 'cible 62 à 70 dès 0')),
            `Vu : Un marché numéro ${i}.`,
            ...(i === 1 ? ['Montre : écart 2 ; La place qui reste.'] : []),
          ]
        : [l],
    );
    const graphe = (racine: HTMLElement) =>
      racine.querySelector('.fx-non-marche > .fx-non-graphique');
    const dit = (racine: HTMLElement) =>
      [...racine.querySelectorAll('.fx-non-legendes > [data-vue]')].map((x) => x.textContent);

    it('the trade is over its market, the market has its names, and a screen reader hears what it shows', () => {
      const { racine, vue } = monter(AVEC);
      const tete = racine.querySelector('.fx-non-tetes > [data-vue]')!;
      expect(tete.textContent).toContain('Achat AAABBB, H4');
      expect(tete.compareDocumentPosition(graphe(racine)!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(graphe(racine)!.getAttribute('aria-hidden')).toBe('true');
      expect(racine.querySelectorAll('.fx-non-marche > .fx-non-graphique .fx-bougie')).toHaveLength(
        20,
      );
      expect(vue().querySelector('.sr-only')!.textContent).toBe('Un marché numéro 1.');
      expect(vue().textContent).toContain('Rouge, Bleue, Verte');
      expect(dit(racine)).toEqual(['Origine acheteuseLa zone que tu visaisLà où tu entrerais']);
    });

    it('the days stand under its candles, when the trade says its hour', () => {
      const { racine } = monter(
        AVEC.map((l) => l.replace('Achat AAABBB, H4', 'Achat AAABBB, H4, mardi 10 h 20')),
      );
      const jours = [...graphe(racine)!.querySelectorAll('.fx-non-jour')];
      expect(jours.map((x) => x.textContent)).toEqual(['jeu.', 'ven.', 'lun.', 'mar.']);
    });

    it('points at nothing before he answers ; after, at what it was about, in words in the place of the names', () => {
      const { racine, presser } = monter(AVEC);
      expect(racine.querySelector('.fx-non-montre')).toBeNull();
      presser(PASSE);
      expect(racine.querySelector('.fx-non-montre')!.getAttribute('data-sorte')).toBe('ecart');
      expect(dit(racine)).toEqual(['La place qui reste.']);
      presser(SUIVANTE);
      presser(PASSE);
      // Nothing on this market said no: nothing is pointed at, the names stay.
      expect(racine.querySelector('.fx-non-montre')).toBeNull();
      expect(dit(racine)).toEqual(['Origine acheteuseLa zone que tu visaisLà où tu entrerais']);
    });

    it('the focus goes to the next trade, over its chart', () => {
      const { racine, presser } = monter(AVEC);
      presser(PASSE);
      presser(SUIVANTE);
      expect(document.activeElement!.textContent).toBe('Vente CCCDDD, H4');
      expect(racine.querySelectorAll('[data-focus]')).toHaveLength(1);
    });

    it('the last screen lays every market side by side, those he missed in the light', () => {
      const { racine, presser } = monter(AVEC);
      for (const suite of [SUIVANTE, SUIVANTE, BILAN]) {
        presser(PASSE);
        presser(suite);
      }
      const tous = [...racine.querySelectorAll('.fx-non-tous > div')];
      expect(tous.map((x) => x.hasAttribute('data-manquee'))).toEqual([false, true, false]);
      expect(dit(racine)).toEqual([]);
    });

    it('without one, nothing of it is drawn', () => {
      const { racine } = monter();
      expect(racine.querySelector('.fx-non-marche')).toBeNull();
      expect(racine.querySelector('.fx-non-rappel')).toBeNull();
    });
  });
});
