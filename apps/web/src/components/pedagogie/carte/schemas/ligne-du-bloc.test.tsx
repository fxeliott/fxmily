// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { INSECABLE, LigneDuBloc, teteEtSuite } from './ligne-du-bloc';

afterEach(cleanup);
const poser = (ligne: string, fort = false) =>
  render(<LigneDuBloc ligne={ligne} videoId={null} fort={fort} />).container;

describe('une ligne d un bloc, coupee a son premier deux-points', () => {
  it('une ligne se coupe a son premier deux-points ; sans deux-points elle garde toutes ses lettres', () => {
    expect(teteEtSuite('Le prix : il monte : puis non')).toEqual({
      tete: 'Le prix',
      suite: 'il monte : puis non',
    });
    expect(teteEtSuite('Sans rien')).toEqual({ tete: '', suite: 'Sans rien' });
    expect(poser('Sans rien').textContent).toBe('Sans rien');
    expect(poser('Sans rien').querySelector('strong')).toBeNull();
    expect(poser('Le prix : il monte').querySelector('strong')!.textContent).toBe('Le prix');
    expect(poser('Le prix : il monte').textContent).toBe(`Le prix${INSECABLE}: il monte`);
  });

  it('une tete d un seul tenant garde son nombre et ses deux-points dans sa graisse', () => {
    const tete = poser('Poussée vendeuse 1 : il tombe', true).querySelector('strong')!;
    expect(tete.textContent).toBe(`Poussée vendeuse${INSECABLE}1${INSECABLE}:`);
    expect(tete.hasAttribute('data-fort')).toBe(true);
    expect(poser('Sans rien', true).textContent).toBe('Sans rien');
  });
});
