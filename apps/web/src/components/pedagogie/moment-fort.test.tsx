// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';

import { MomentFort } from './moment-fort';

/**
 * A strong moment below the fold at hydration (the mirror, under the corrections) holds its
 * layers until a share of it comes into view ; one already in view (card 8, at the head of its card) holds nothing. Fictive
 * image addresses only.
 */
const image = (n: string) => ({ clair: `/a/${n}-clair.webp`, sombre: `/a/${n}-sombre.webp` });
const ILLUSTRATION = { fond: image('fond'), calques: [image('p1'), image('p2')] };

type Rappel = (vus: { isIntersecting: boolean }[]) => void;
/** An observer that records its callback and options, in place of the test setup's still one. */
function observateur() {
  const suivi = {
    rappel: null as Rappel | null,
    options: null as unknown,
    observe: vi.fn(),
    disconnect: vi.fn(),
  };
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = suivi.observe;
      disconnect = suivi.disconnect;
      constructor(rappel: Rappel, options: unknown) {
        suivi.rappel = rappel;
        suivi.options = options;
      }
    },
  );
  return suivi;
}
/** The top of every element at hydration: below the fold or in view. */
const enHaut = (haut: number) =>
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: haut } as DOMRect);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('le moment fort, revele quand il est vu', () => {
  it('sous le pli a l hydratation : ses calques attendent, puis se revelent une fois une part de l image vue', () => {
    const o = observateur();
    enHaut(window.innerHeight + 200);
    render(<MomentFort nom="miroir" illustration={ILLUSTRATION} priorite="low" />);
    const m = screen.getByRole('img', { name: COPY['moment.miroir'] });
    expect(m.getAttribute('data-revele')).toBe('attente');
    expect(o.observe).toHaveBeenCalledWith(m);
    // Its top above the lower 35 % of the screen, written as a value: a constant compared to itself pins nothing.
    expect(o.options).toEqual({ rootMargin: '0px 0px -35% 0px' });
    act(() => o.rappel!([{ isIntersecting: false }]));
    expect(m.getAttribute('data-revele')).toBe('attente');
    expect(o.disconnect).not.toHaveBeenCalled();
    act(() => o.rappel!([{ isIntersecting: true }]));
    expect(m.getAttribute('data-revele')).toBe('joue');
    expect(o.disconnect).toHaveBeenCalled();
  });

  it('effet rejoue avec l image devenue visible (mode strict, retour a une page) : rien ne reste retenu', () => {
    observateur();
    // First run below the fold (held), then the cleanup, then a second run with the image in view (left alone).
    vi.spyOn(Element.prototype, 'getBoundingClientRect')
      .mockReturnValueOnce({ top: window.innerHeight + 200 } as DOMRect)
      .mockReturnValue({ top: 120 } as DOMRect);
    render(
      <StrictMode>
        <MomentFort nom="miroir" illustration={ILLUSTRATION} priorite="low" />
      </StrictMode>,
    );
    expect(
      screen.getByRole('img', { name: COPY['moment.miroir'] }).hasAttribute('data-revele'),
    ).toBe(false);
  });

  it('son eau repond au toucher : une toile cachee au lecteur d ecran, posee sur l image', () => {
    observateur();
    enHaut(120);
    for (const nom of ['carte-8', 'miroir'] as const) {
      const { container, unmount } = render(
        <MomentFort nom={nom} illustration={ILLUSTRATION} priorite="low" />,
      );
      expect(container.querySelector('canvas.fx-moment-eau')!.getAttribute('aria-hidden')).toBe(
        'true',
      );
      unmount();
    }
  });

  it('demonte pendant l attente : l observateur s arrete et l image n est plus retenue', () => {
    const o = observateur();
    enHaut(window.innerHeight + 200);
    const { unmount } = render(
      <MomentFort nom="miroir" illustration={ILLUSTRATION} priorite="low" />,
    );
    const m = screen.getByRole('img', { name: COPY['moment.miroir'] });
    expect(m.getAttribute('data-revele')).toBe('attente');
    unmount();
    expect(o.disconnect).toHaveBeenCalled();
    expect(m.hasAttribute('data-revele')).toBe(false);
  });

  it('deja a l ecran (la carte 8 en tete), ou sans observateur : rien n est retenu, l apparition du premier rendu est la seule', () => {
    const o = observateur();
    enHaut(120);
    render(<MomentFort nom="carte-8" illustration={ILLUSTRATION} priorite="high" />);
    expect(
      screen.getByRole('img', { name: COPY['moment.carte-8'] }).hasAttribute('data-revele'),
    ).toBe(false);
    expect(o.observe).not.toHaveBeenCalled();
    cleanup();
    vi.stubGlobal('IntersectionObserver', undefined);
    enHaut(window.innerHeight + 200);
    render(<MomentFort nom="miroir" illustration={ILLUSTRATION} priorite="low" />);
    expect(
      screen.getByRole('img', { name: COPY['moment.miroir'] }).hasAttribute('data-revele'),
    ).toBe(false);
  });
});
