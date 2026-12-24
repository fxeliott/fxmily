import { describe, expect, it, vi } from 'vitest';

/**
 * The card screen measures his reading only while he has not refused it ; the page reads his
 * own choice and hands it to the screen. Everything around is fictive: the gate, one served card, his facts.
 */
const { suiviMock } = vi.hoisted(() => ({
  suiviMock: vi.fn(async (_userId: string): Promise<0 | 1 | 2> => 1),
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/changer-preference', () => ({ suiviDuMembre: suiviMock }));
vi.mock('@/lib/pedagogie/lecons', () => ({
  cartesServies: async () => [
    { lecon: { carte: 'carte-fictive', videoId: null }, hash: 'h-fictif' },
  ],
}));
vi.mock('@/lib/pedagogie/faits', () => ({
  faitsDuMembre: async () => ({
    entreeVue: true,
    actes: { 'independance-education': { soumis: new Set(['video']), videoValidee: true } },
    sousUnites: new Set<string>(),
  }),
}));
// The real module, `assembler` driven: evenements.ts, read by the page, builds its schemas on its constants at import.
vi.mock('@/lib/pedagogie/lecon/schema', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/lecon/schema')>()),
  assembler: () => [],
  CHOIX_NEUTRE: {},
}));
vi.mock('@/lib/pedagogie/question-libre', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/question-libre')>()),
  productionDeLaCarte: () => ({ questionKey: 'q-fictive', enonce: 'Enonce fictif.', indice: null }),
  lienDemande: () => false,
}));
vi.mock('@/lib/pedagogie/illustrations', () => ({
  MOMENT_DE_CARTE: {},
  momentDeLaCarte: () => null,
  lireIllustrations: async () => ({}),
  SANS_ILLUSTRATIONS: {},
}));
vi.mock('@/components/pedagogie/carte/carte-ecran', () => ({ CarteEcran: () => null }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: () => {
    throw new Error('NEXT_REDIRECT');
  },
}));

import { PUBLICATION } from '@/lib/pedagogie/parcours';

import CartePage from './page';

/** The `suivi` the page hands to the card screen, read on the element it returns. */
async function suiviPasse(): Promise<unknown> {
  const page = (await CartePage({
    params: Promise.resolve({ module: [...PUBLICATION][0]!, carte: 'carte-fictive' }),
  })) as { props: { children: { props: { suivi?: unknown } } } };
  return page.props.children.props.suivi;
}

describe('la page de carte suit le choix du membre', () => {
  it('suivi refuse : la page de carte recoit suivi 0', async () => {
    suiviMock.mockResolvedValueOnce(0);
    expect(await suiviPasse()).toBe(0);
  });

  it('suivi accepte : la page de carte recoit la forme annoncee, lue pour CE membre', async () => {
    suiviMock.mockResolvedValueOnce(2);
    expect(await suiviPasse()).toBe(2);
    expect(suiviMock).toHaveBeenLastCalledWith('u-fictif');
  });
});
