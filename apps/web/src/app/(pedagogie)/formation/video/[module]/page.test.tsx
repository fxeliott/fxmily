// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LecteurDuModule, type VideoAffiche } from '@/components/pedagogie/affiche-video';
import { COPY } from '@/lib/pedagogie/copy';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import {
  chaineOuverte,
  moduleParcours,
  PUBLICATION,
  type ModuleId,
} from '@/lib/pedagogie/parcours';

/**
 * The video page of a module at a minute, the route itself. Gate first, then a published module he reached,
 * `v` one of its principal videos, `a` a second in digits within its length ; refused tracking, a video not followed.
 * Fictive data and fictive user only.
 */
const { acces, lire, ouMock, choixMock, rapport } = vi.hoisted(() => ({
  acces: vi.fn<() => Promise<{ userId: string; admin?: true }>>(async () => ({
    userId: 'u-fictif',
  })),
  lire: vi.fn(async () => ({ journal: [] })),
  ouMock: vi.fn(),
  choixMock: vi.fn(async () => ({ revisionsArretees: false, suiviRefuse: false })),
  rapport: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: acces }));
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: lire, ouEnEst: ouMock }));
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: choixMock,
  suiviDe: async (_u: string, c: { suiviRefuse: boolean }) => (c.suiviRefuse ? 0 : 1),
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapport }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: vi.fn(),
  declarerVisionnageAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (adresse: string) => {
    throw new Error(`NEXT_REDIRECT ${adresse}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import VideoDuModulePage from './page';

const M1 = chaineOuverte()[0]!.id as ModuleId;
const M2 = chaineOuverte()[1]!.id as ModuleId;
const toutes = moduleParcours(M1).videos;
const PRINCIPALE = toutes.find((v) => v.role === 'principale')!;
const V = PRINCIPALE.vimeoId;
const etat = (o: Partial<OuEnEst>): OuEnEst => ({
  entreeVue: true,
  entreeLe: null,
  module: null,
  etape: null,
  carte: null,
  palier: null,
  retour: false,
  seance: false,
  ...o,
});
/** Module 1 done, the next one in progress: the state of a member after his test. */
const FINI = etat({ module: M2, etape: 'video' });
/** At the test of module 1: its video step done. */
const AU_TEST = etat({ module: M1, etape: 'test-de-notion' });

type Recherche = Record<string, string | string[] | undefined>;
const page = (module: string, recherche: Recherche) =>
  VideoDuModulePage({
    params: Promise.resolve({ module }),
    searchParams: Promise.resolve(recherche),
  });

/** The props the page hands to a client component, read in the tree it returns (what Next.js sends). */
function propsDe(noeud: unknown, composant: unknown): Record<string, unknown>[] {
  const vus: Record<string, unknown>[] = [];
  const marcher = (n: unknown): void => {
    if (Array.isArray(n)) return n.forEach(marcher);
    if (!n || typeof n !== 'object' || !('props' in n)) return;
    const el = n as { type: unknown; props: Record<string, unknown> };
    if (el.type === composant) vus.push(el.props);
    marcher(el.props['children']);
  };
  marcher(noeud);
  return vus;
}
async function videoServie(recherche: Recherche, ou: OuEnEst = FINI): Promise<VideoAffiche> {
  ouMock.mockReturnValue(ou);
  const [lecteur] = propsDe(await page(M1, recherche), LecteurDuModule);
  const videos = lecteur!['videos'] as readonly VideoAffiche[];
  expect(videos).toHaveLength(1);
  return videos[0]!;
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('la page video du module, donnees fictives', () => {
  it('porte refusee : notFound, et rien n est lu, ni son parcours ni ses choix', async () => {
    acces.mockRejectedValueOnce(new Error('NEXT_NOT_FOUND'));
    await expect(page(M1, { v: V, a: '921' })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(lire).not.toHaveBeenCalled();
    expect(choixMock).not.toHaveBeenCalled();
  });

  it('un module non publie : notFound avant toute lecture', async () => {
    expect(PUBLICATION.has(M2)).toBe(false);
    const v2 = moduleParcours(M2).videos.find((v) => v.role === 'principale')!.vimeoId;
    ouMock.mockReturnValue(FINI);
    await expect(page(M2, { v: v2, a: '60' })).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(page('pas-un-module', { v: V })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(lire).not.toHaveBeenCalled();
  });

  it('module non atteint, son etape video fermee : retour a la formation', async () => {
    ouMock.mockReturnValue(etat({ entreeVue: false, module: M1, etape: 'video' }));
    await expect(page(M1, { v: V, a: '921' })).rejects.toThrow('NEXT_REDIRECT /formation');
  });

  it('le proprietaire ouvre la minute qu un membre a ratee, meme si son etape video est fermee', async () => {
    acces.mockImplementationOnce(async () => ({ userId: 'admin-fictif', admin: true }));
    const ferme = etat({ entreeVue: false, module: M1, etape: 'video' });
    expect((await videoServie({ v: V, a: '921' }, ferme)).depart).toBe(921);
  });

  it('module atteint, au test ou fini : la video servie, sa cle, jamais sa reprise', async () => {
    // The null module: every published module done (the state of a member once module 1 alone is done).
    for (const ou of [AU_TEST, FINI, etat({ module: null })]) {
      const lue = await videoServie({ v: V, a: '921' }, ou);
      expect(lue).toMatchObject({
        vimeoId: V,
        cleVideo: `${M1}.video.${toutes.indexOf(PRINCIPALE) + 1}`,
        dernierePosition: null,
        depart: 921,
      });
    }
  });

  it('v inconnu, absent ou en double : notFound', async () => {
    ouMock.mockReturnValue(FINI);
    for (const v of ['video-fictive', undefined, [V, V]])
      await expect(page(M1, { v, a: '921' }), String(v)).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('a vaut une seconde de la video : son depart, et la phrase de sa minute', async () => {
    expect((await videoServie({ v: V, a: '0' })).depart).toBe(0);
    const fin = String(PRINCIPALE.dureeSec);
    expect((await videoServie({ v: V, a: fin })).depart).toBe(PRINCIPALE.dureeSec);
    ouMock.mockReturnValue(FINI);
    render(await page(M1, { v: V, a: '921' }));
    const phrase = COPY['carte.test.revoir-a'].replace('{temps}', '15:21');
    expect(document.querySelector('.fx-chiffre')!.textContent).toBe(phrase);
    // The screen of light stands at that minute ; a screen reader has the sentence, never the drawing.
    const affiche = document.querySelector<HTMLElement>('.fx-av-affiche')!;
    expect([affiche.textContent, affiche.getAttribute('aria-hidden')]).toEqual(['15:21', 'true']);
    expect(Number(affiche.style.getPropertyValue('--p'))).toBeCloseTo(921 / PRINCIPALE.dureeSec, 5);
  });

  it('a vaut -5, abc, 9.5, 99999, vide, absent ou en double : aucun depart ni phrase de minute', async () => {
    const trop = String(PRINCIPALE.dureeSec + 1);
    for (const a of ['-5', 'abc', '9.5', '1e3', trop, '', undefined, ['921', '921']]) {
      const lue = await videoServie({ v: V, a });
      expect('depart' in lue, String(a)).toBe(false);
    }
    ouMock.mockReturnValue(FINI);
    render(await page(M1, { v: V, a: '9.5' }));
    const prefixe = COPY['carte.test.revoir-a'].split('{temps}')[0]!;
    expect(document.body.textContent).not.toContain(prefixe);
  });

  it('suivi refuse : la video n est pas suivie ; accepte, elle l est, avec sa cle', async () => {
    choixMock.mockResolvedValueOnce({ revisionsArretees: false, suiviRefuse: true });
    expect((await videoServie({ v: V, a: '921' })).suivi).toBe(0);
    expect((await videoServie({ v: V, a: '921' })).suivi).toBe(1);
    expect(lire).toHaveBeenCalledWith('u-fictif');
    expect(choixMock).toHaveBeenCalledWith('u-fictif');
  });

  it('rien ne se lance seul : aucun cadre Vimeo avant le toucher, des textes deja approuves', async () => {
    ouMock.mockReturnValue(FINI);
    render(await page(M1, { v: V, a: '921' }));
    const titre = COPY['lecteur.titre'].replace('{n}', '1');
    expect(screen.getByRole('heading', { level: 1, name: titre })).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
    const [image, bouton] = screen.getAllByRole('button', { name: COPY['lecteur.regarder'] });
    expect(image!.closest('.fx-affiche')).not.toBeNull();
    expect(bouton!.className).toBe('fx-btn');
    expect(screen.getByText(COPY['lecteur.tiers'], { normalizer: (s: string) => s })).toBeTruthy();
    const retour = screen.getByRole('link', { name: COPY['formation.retour'] });
    expect(retour.getAttribute('href')).toBe('/formation');
    fireEvent.click(bouton!);
    const src = document.querySelector('iframe')!.getAttribute('src')!;
    expect(src.endsWith(`?dnt=1&autoplay=1#t=921s`)).toBe(true);
  });

  it('une lecture qui echoue : dite par son nom, la page tombe sur une erreur qui ne porte rien du membre', async () => {
    lire.mockRejectedValueOnce(new Error('base fictive'));
    await expect(page(M1, { v: V, a: '921' })).rejects.toThrow(/^formation\.video$/);
    expect(rapport).toHaveBeenCalledWith('formation.video', expect.any(Error));
  });
});
