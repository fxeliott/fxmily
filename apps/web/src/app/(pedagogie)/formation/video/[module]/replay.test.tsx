// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LecteurDuModule, type VideoAffiche } from '@/components/pedagogie/affiche-video';
import { MODULES, moduleParcours, type ModuleId } from '@/lib/pedagogie/parcours';

/**
 * The video page serves the replay a card names, once the cards are reached, and never follows it.
 * Every module is published here (the real state opens the first one alone). Fictive member only.
 */
const { acces, lire, ouMock, choixMock } = vi.hoisted(() => ({
  acces: vi.fn<() => Promise<{ userId: string; admin?: true }>>(async () => ({
    userId: 'u-fictif',
  })),
  lire: vi.fn(async () => ({})),
  ouMock: vi.fn(),
  choixMock: vi.fn(async () => ({ suiviRefuse: false })),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: acces }));
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return { ...vrai, PUBLICATION: new Set(vrai.MODULES) };
});
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: lire, ouEnEst: ouMock }));
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: choixMock,
  suiviDe: async (_u: string, c: { suiviRefuse: boolean }) => (c.suiviRefuse ? 0 : 1),
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: vi.fn(),
  declarerVisionnageAction: vi.fn(),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (adresse: string) => {
    throw new Error(`NEXT_REDIRECT ${adresse}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));

import VideoDuModulePage from './page';

const MODULE = MODULES.find((id) =>
  moduleParcours(id).videos.some((v) => v.role === 'satellite'),
)! as ModuleId;
const replay = moduleParcours(MODULE).videos.find((v) => v.role === 'satellite')!;
const principale = moduleParcours(MODULE).videos.find((v) => v.role === 'principale')!;
const ailleurs = MODULES.filter((id) => id !== MODULE)
  .flatMap((id) => moduleParcours(id).videos)
  .find((v) => v.role === 'satellite')!;
const a = (etape: string) =>
  ouMock.mockReturnValue({
    entreeVue: true,
    module: MODULE,
    etape,
    carte: null,
    palier: null,
    retour: false,
    seance: false,
  });
const page = (v: string) =>
  VideoDuModulePage({
    params: Promise.resolve({ module: MODULE }),
    searchParams: Promise.resolve({ v, a: '60' }),
  });
/** The video the page hands to its player, read in the tree it returns. */
async function servie(v: string): Promise<VideoAffiche | undefined> {
  const vus: VideoAffiche[] = [];
  const marcher = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(marcher);
    if (!n || typeof n !== 'object' || !('props' in n)) return;
    const el = n as { type: unknown; props: { videos?: VideoAffiche[]; children?: unknown } };
    if (el.type === LecteurDuModule) vus.push(...(el.props.videos ?? []));
    marcher(el.props.children);
  };
  marcher(await page(v));
  return vus[0];
}
const raison = (p: Promise<unknown>) =>
  p.then(
    () => 'servie',
    (e: Error) => e.message,
  );

afterEach(() => {
  vi.clearAllMocks();
});

describe('le replay d un passage, sur la page video', () => {
  it('ses cartes atteintes : le replay est servi a la seconde demandee, jamais suivi', async () => {
    a('carte');
    const v = await servie(replay.vimeoId);
    expect([v?.vimeoId, v?.depart, v?.suivi]).toEqual([replay.vimeoId, 60, 0]);
  });

  it('la video du cours, elle, reste suivie comme avant (temoin)', async () => {
    a('carte');
    expect((await servie(principale.vimeoId))?.suivi).toBe(1);
  });

  it('avant ses cartes, le replay n a pas d autre porte, meme quand la video du cours est ouverte', async () => {
    a('video');
    expect(await raison(page(principale.vimeoId))).toBe('servie');
    expect(await raison(page(replay.vimeoId))).toBe('NEXT_REDIRECT /formation');
  });

  it('le replay d un autre module n est jamais servi par celui-ci', async () => {
    a('carte');
    expect(await raison(page(ailleurs.vimeoId))).toBe('NEXT_NOT_FOUND');
  });

  it('une video inconnue du module n est jamais servie', async () => {
    a('carte');
    expect(await raison(page('900000001'))).toBe('NEXT_NOT_FOUND');
  });
});
