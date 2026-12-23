// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { MAX } from '@/lib/pedagogie/coup-d-oeil';

import { Schema } from './coup-d-oeil';

const LIGNES = ['Une : fictive un.', 'Deux : fictive deux.', 'Trois : fictive trois.'];
const dessin = (lignes: readonly string[] = LIGNES, onGeste = vi.fn()) => (
  <Schema
    id="coup-d-oeil"
    lignes={lignes}
    texte=""
    attributs={{}}
    carte={1}
    videoId={null}
    onGeste={onGeste}
  />
);
let heure = 0;
beforeEach(() => {
  heure = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => heure);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function jouer(onGeste = vi.fn()) {
  const { container } = render(dessin(LIGNES, onGeste));
  const q = (s: string) => [...container.querySelectorAll<HTMLElement>(s)];
  const choix = () => q('.fx-oeil-choix button') as HTMLButtonElement[];
  const marques = () => q('.fx-oeil-jeu :is(.fx-oeil-trait, .fx-oeil-recul, .fx-oeil-borne)');
  return {
    container,
    q,
    choix,
    marques,
    bonne: () => choix().findIndex((b) => b.dataset['bonne'] !== undefined),
    appuyer: (b: HTMLElement, apresMs = 1000) => {
      heure += apresMs;
      act(() => void fireEvent.click(b));
    },
    suivant: () => q('.fx-oeil-reponse .fx-btn')[0],
    onGeste,
  };
}

describe('« Coup d oeil » : nommer la forme d un marche jamais vu', () => {
  it('au serveur et sur papier : les trois exemples, leurs marques et leurs lignes, sans jeu', () => {
    const doc = new DOMParser().parseFromString(renderToStaticMarkup(dessin()), 'text/html');
    const exemples = [...doc.querySelectorAll('.fx-oeil-exemples > li')];
    expect(exemples.map((e) => e.querySelector('p')!.textContent!.replace(/\s/g, ' '))).toEqual(
      LIGNES,
    );
    expect(exemples[0]!.querySelectorAll('.fx-oeil-trait')).toHaveLength(1);
    expect(exemples[1]!.querySelectorAll('.fx-oeil-recul')).toHaveLength(2);
    expect(exemples[2]!.querySelectorAll('.fx-oeil-borne')).toHaveLength(2);
    expect(doc.querySelector('.fx-oeil-jeu')).toBeNull();
  });

  it('avant sa reponse, rien ne la donne : ni marque, ni bouton plein, ni mot ; le focus n est pas pris', () => {
    const d = jouer();
    expect(d.marques()).toHaveLength(0);
    expect(d.bonne()).toBe(-1);
    expect(d.q('.fx-oeil-verdict')).toHaveLength(0);
    expect(d.choix().map((b) => b.textContent)).toEqual(['Une', 'Deux', 'Trois']);
    const mots = d.q('.fx-oeil-question .sr-only')[0]!.textContent!;
    expect(mots).toMatch(/^ 12 bougies, dans l'ordre/);
    for (const nom of ['Une', 'Deux', 'Trois']) expect(mots).not.toContain(nom);
    expect(document.activeElement).toBe(document.body);
  });

  it.each([
    ['juste', 0],
    ['pas encore', 1],
  ])('%s : sa reponse dessine le pourquoi, nomme la forme, et fige les boutons', (_nom, k) => {
    // The draw at 0 is a move made in one go: the first name is the right one.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const d = jouer();
    d.appuyer(d.choix()[k]!);
    expect(d.bonne()).toBe(0);
    expect(d.q('.fx-oeil-jeu .fx-oeil-trait')).toHaveLength(1);
    const verdict = d.q('.fx-oeil-verdict')[0]!;
    expect(verdict.textContent).toBe(
      COPY[k === 0 ? 'schema.coup-d-oeil.juste' : 'schema.coup-d-oeil.pas-encore'].replace(
        '{forme}',
        'Une',
      ),
    );
    expect(d.q('.fx-oeil-pourquoi')[0]!.textContent).toBe(
      COPY['schema.coup-d-oeil.marque.directe'],
    );
    expect(document.activeElement).toBe(verdict);
    d.appuyer(d.choix()[2]!);
    expect(d.choix().map((b) => b.getAttribute('aria-pressed'))).toEqual(
      [0, 1, 2].map((x) => String(x === k)),
    );
  });

  it('deux appuis dans le meme instant ne sautent jamais une reponse', () => {
    const d = jouer();
    d.appuyer(d.choix()[0]!);
    d.appuyer(d.suivant()!, 100);
    expect(d.q('.fx-oeil-verdict')).toHaveLength(1);
    d.appuyer(d.suivant()!);
    expect(d.q('.fx-oeil-verdict')).toHaveLength(0);
  });

  /** Plays to the end, right each time or wrong each time ; the shape is read in the words of who cannot see the chart. */
  function finir(juste: boolean) {
    const d = jouer();
    let n = 0;
    while (d.suivant() || d.choix().length) {
      const mots = d.q('.fx-oeil-question .sr-only')[0];
      if (!mots) break;
      const runs = mots.textContent!.split(',').length - 1;
      const forme = runs === 1 ? 0 : runs === 5 ? 1 : 2;
      d.appuyer(d.choix()[juste ? forme : (forme + 1) % 3]!);
      n++;
      expect(d.bonne(), mots.textContent!).toBe(forme);
      d.appuyer(d.suivant()!);
      if (n > MAX + 2) throw new Error('la seance ne finit pas');
    }
    return { d, n };
  }

  it('tout juste : finie des que chaque forme est reconnue deux fois de suite, sans note, et recommence', () => {
    const { d, n } = finir(true);
    expect(n).toBeGreaterThanOrEqual(6);
    expect(n).toBeLessThanOrEqual(MAX);
    expect(d.q('.fx-oeil-question')[0]!.textContent).toBe(COPY['schema.coup-d-oeil.fini']);
    expect(d.q('.fx-oeil-jeu')[0]!.textContent).not.toMatch(/\d/);
    expect(d.onGeste).not.toHaveBeenCalled();
    d.appuyer(d.q('.fx-oeil-gestes button')[0]!);
    expect(d.choix()).toHaveLength(3);
    expect(d.marques()).toHaveLength(0);
  });

  it('tout faux : arretee au maximum, elle nomme la confusion, jamais un compte', () => {
    const { d, n } = finir(false);
    expect(n).toBe(MAX);
    const fin = d.q('.fx-oeil-question')[0]!.textContent!;
    expect(fin).toMatch(/Une|Deux|Trois/);
    expect(fin).not.toMatch(/\d/);
  });

  it('un bloc sans ses trois noms n est pas dessine', () => {
    for (const mauvais of [LIGNES.slice(1), [...LIGNES, 'Quatre : de trop.'], ['a', 'b', 'c']]) {
      const { container } = render(dessin(mauvais));
      expect(container.querySelector('.fx-oeil-exemples')).toBeNull();
      cleanup();
    }
  });
});
