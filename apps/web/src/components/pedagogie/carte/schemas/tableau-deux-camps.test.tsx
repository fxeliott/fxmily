// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Schema, reponses } from './tableau-deux-camps';

/** Fictive lines only. */
const LIGNES = [
  'Camp, premier : un, deux ou trois.',
  'Camp, second : un, ou bien deux.',
  'Ton choix : peu, assez ou tout.',
];

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="tableau-deux-camps"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={4}
        videoId={null}
      />
    </div>,
  );
  return {
    container,
    rangs: [...container.querySelectorAll('[role="row"]')],
  };
}

afterEach(cleanup);

describe('le tableau des vendeurs', () => {
  it('un vrai tableau : une ligne par question, son en-tete, une case par reponse', () => {
    const c = poser();
    expect(c.container.querySelectorAll('table').length).toBe(1);
    expect(c.rangs.map((r) => r.querySelector('th[scope="row"]')!.textContent)).toEqual([
      'Camp, premier',
      'Camp, second',
      'Ton choix',
    ]);
    expect(c.rangs.map((r) => [...r.querySelectorAll('td')].map((d) => d.textContent))).toEqual([
      ['un', 'deux', 'ou trois'],
      ['un', 'ou bien deux'],
      ['peu', 'assez', 'ou tout'],
    ]);
  });

  it('le tableau porte le nom de ce qu il sert : son verdict, sans un mot de plus', () => {
    const c = poser();
    const id = c.container.querySelector('table')!.getAttribute('aria-labelledby')!;
    expect(document.getElementById(id)!.textContent).toBe('Ton choix');
  });

  it('une ligne plus courte tient la meme largeur que les autres', () => {
    const c = poser();
    expect(
      c.rangs.map((r) => [...r.querySelectorAll('td')].reduce((n, d) => n + d.colSpan, 0)),
    ).toEqual([3, 3, 3]);
  });

  it('chaque reponse des vendeurs a son petit marche ; le verdict seul porte sa marque', () => {
    const c = poser();
    expect(c.rangs.map((r) => r.querySelectorAll('.fx-camps-marche').length)).toEqual([3, 2, 0]);
    expect(c.rangs.map((r) => r.querySelectorAll('.fx-camps-conviction').length)).toEqual([
      0, 0, 3,
    ]);
    expect(
      [...c.container.querySelectorAll('.fx-camps-conviction')].map((e) =>
        e.getAttribute('data-force'),
      ),
    ).toEqual(['faible', 'moyenne', 'forte']);
  });

  it('les dessins sont caches au lecteur d ecran', () => {
    const c = poser();
    for (const e of c.container.querySelectorAll('.fx-camps-marche, .fx-camps-conviction'))
      expect(e.getAttribute('aria-hidden')).toBe('true');
  });

  it('un autre compte de reponses : des mots seuls, jamais un dessin qui ne les dit pas', () => {
    const c = poser([
      'Camp, premier : un, deux, trois ou quatre.',
      LIGNES[1]!,
      'Ton choix : oui ou non.',
    ]);
    expect(c.rangs.map((r) => r.querySelectorAll('.fx-camps-marche').length)).toEqual([0, 2, 0]);
    expect(c.container.querySelectorAll('.fx-camps-conviction').length).toBe(0);
    expect(reponses('un, deux, ou trois.')).toEqual(['un', 'deux', 'ou trois']);
  });
});
