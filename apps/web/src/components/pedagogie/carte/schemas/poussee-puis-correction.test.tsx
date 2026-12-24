// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { REBONDS } from '@/lib/pedagogie/gravure/poussee-puis-correction';

import { REGISTRE } from '.';
import { INSECABLE } from './ligne-du-bloc';
import { Schema } from './poussee-puis-correction';

// The register holds every drawing, and one of them calls a server action, out of reach of a test.
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

/** Fictive lines only: what the drawing shows comes from the block, never from it. */
const LIGNES = ['Un : premier mot fictif.', 'Deux : second mot, fictif.', 'Trois : fin fictive.'];
/** A line as it is shown: its colon held to its head. */
const tenue = (ligne: string) => ligne.replace(' : ', `${INSECABLE}: `);

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="poussee-puis-correction"
        lignes={lignes}
        texte=""
        attributs={{}}
        carte={6}
        videoId={null}
      />
    </div>,
  );
  return container;
}

afterEach(cleanup);

describe('une poussee puis sa correction, le dessin', () => {
  it('les trois lignes du cours sont la, dans l ordre, une par phase, leur tete en gras', () => {
    const c = poser();
    const phases = [...c.querySelectorAll('.fx-a-coups-mots > li')];
    expect(phases.map((li) => li.getAttribute('data-phase'))).toEqual(['0', '1', '2']);
    expect(phases.map((li) => li.textContent)).toEqual(LIGNES.map(tenue));
    expect(phases.map((li) => li.querySelector('strong')?.textContent)).toEqual(
      ['Un', 'Deux', 'Trois'].map((tete) => `${tete}${INSECABLE}:`),
    );
  });

  it('rien en dur : sans ligne, le dessin ne porte aucun mot ; une ligne de plus vient sous lui', () => {
    expect(poser([]).querySelector('figure')!.textContent).toBe('');
    cleanup();
    const toutes = [...LIGNES, 'Quatre : encore une ligne.'];
    const c = poser(toutes);
    expect(c.querySelector('figure')!.textContent).toBe(toutes.map(tenue).join(''));
    expect(c.querySelector('.fx-a-coups-champ + .fx-a-coups-ligne')!.textContent).toContain(
      'Quatre',
    );
  });

  it('la figure a pour nom ses lignes ; le trace est cache au lecteur d ecran', () => {
    poser();
    const figure = screen.getByRole('figure', { name: /premier mot fictif.*fin fictive/ });
    const champ = figure.querySelector('.fx-a-coups-champ')!;
    expect(champ.getAttribute('aria-hidden')).toBe('true');
    expect(champ.textContent).toBe('');
  });

  it('un seul trait de prix, un trait et une lueur par rebond de la correction', () => {
    const c = poser();
    expect(c.querySelectorAll('[data-trait="prix"]').length).toBe(1);
    expect(c.querySelectorAll('[data-trait="rebond"]').length).toBe(REBONDS.length);
    expect(c.querySelectorAll('.fx-a-coups-champ .fx-main-halo').length).toBe(REBONDS.length);
  });

  it('il est au registre sous son id, et ne demande aucun geste : rien a rejouer', () => {
    expect(REGISTRE['poussee-puis-correction']).toBe(Schema);
    const c = poser();
    expect(c.querySelector('[data-rejouer], input')).toBeNull();
  });
});
