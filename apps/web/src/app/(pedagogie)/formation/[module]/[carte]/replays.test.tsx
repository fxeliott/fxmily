// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

import { MODULES, moduleParcours, type ModuleId } from '@/lib/pedagogie/parcours';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';

/**
 * The page of a card hands the screen the address of its passage to see again, under the rank of its
 * block. Fictive card and member ; the video is read from the path itself.
 */
const { cartesMock } = vi.hoisted(() => ({ cartesMock: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/changer-preference', () => ({ suiviDuMembre: async () => 0 }));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: cartesMock }));
vi.mock('@/lib/pedagogie/faits', () => ({
  faitsDuMembre: async () => ({
    entreeVue: true,
    actes: { 'independance-education': { soumis: new Set(['video']), videoValidee: true } },
    sousUnites: new Set<string>(),
  }),
}));
vi.mock('@/lib/pedagogie/captures', () => ({ lireCaptures: async () => ({}) }));
vi.mock('@/lib/pedagogie/jeton-affichage', () => ({
  CIBLES: { ecrit: () => 'cible-fictive' },
  jetonOuRien: () => 'jeton-fictif',
}));
vi.mock('@/lib/pedagogie/illustrations', () => ({
  lireIllustrations: async () => ({ entrees: [], versions: {} }),
  momentDeLaCarte: () => null,
  MOMENT_DE_CARTE: {},
  SANS_ILLUSTRATIONS: { entrees: [], versions: {} },
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
vi.mock('@/components/pedagogie/carte/carte-ecran', () => ({ CarteEcran: () => null }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (adresse: string) => {
    throw new Error(`NEXT_REDIRECT ${adresse}`);
  },
}));

import CartePage from './page';

const MODULE = MODULES[0] as ModuleId;
const VIDEO = moduleParcours(MODULE).videos[0]!.vimeoId;

describe('la page d une carte donne l adresse de son passage a revoir', () => {
  it('sous le rang de son bloc, a la seconde de son debut', async () => {
    cartesMock.mockResolvedValue([
      {
        lecon: {
          module: MODULE,
          carte: 'carte-fictive',
          videoId: VIDEO,
          noeuds: lireCarte(
            `::: question-libre id=production-fictive\nUne consigne fictive de production.\n:::\n\n::: lien-replay video=${VIDEO} debut=01:05 fin=02:00\nCompare.\n:::\n`,
          ),
        },
      },
    ]);
    const servie = (await CartePage({
      params: Promise.resolve({ module: MODULE, carte: 'carte-fictive' }),
    })) as unknown as { props: { children: { props: { replays?: unknown } } } };
    expect(servie.props.children.props.replays).toEqual({
      1: `/formation/video/${MODULE}?v=${VIDEO}&a=65`,
    });
  });
});
