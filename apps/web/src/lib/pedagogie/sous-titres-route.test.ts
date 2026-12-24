import { beforeEach, describe, expect, it, vi } from 'vitest';

import { moduleParcours, type ModuleId } from './parcours';

/**
 * GET /api/formation/sous-titres/[video], the route itself, with the real access rule of the formation and the real path.
 * Fictive member, fictive words. `publies` plays a publication further than the real one, read by the route itself.
 */
const m = vi.hoisted(() => ({
  auth: vi.fn<() => Promise<unknown>>(),
  ouvert: true,
  publies: new Set<string>(),
  ou: vi.fn(),
  contenu: vi.fn(),
  rapport: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/auth', () => ({ auth: m.auth }));
vi.mock('@/lib/db', () => ({
  db: {
    formationReglage: {
      findUnique: async () =>
        m.ouvert
          ? { etat: 'tous', comptesTest: [], ouverteLe: new Date('2026-01-01T00:00:00.000Z') }
          : { etat: 'test', comptesTest: [], ouverteLe: null },
    },
    learningEvent: { findFirst: async () => null },
    formationContenu: { findFirst: m.contenu },
    $queryRaw: async () => [{ empreinte: 'v-fictive' }],
  },
}));
vi.mock('./faits', () => ({ lireOuEnEst: async () => ({}), ouEnEst: m.ou }));
vi.mock('./rapport-erreur', () => ({ rapporterErreur: m.rapport }));
vi.mock('./parcours', async (importOriginal) => {
  const reel = await importOriginal<typeof import('./parcours')>();
  // A view over the set of the moment: `etapesDuModule` reads `PUBLICATION` as its default too.
  const vue = {
    has: (id: string) => m.publies.has(id),
    get size() {
      return m.publies.size;
    },
  };
  return {
    ...reel,
    PUBLICATION: vue,
    chainePubliee: () => reel.chaineOuverte().filter((x) => m.publies.has(x.id)),
  };
});

const { GET } = await import('@/app/api/formation/sous-titres/[video]/route');
const { viderContenuGarde } = await import('./contenu-garde');

const M1: ModuleId = 'independance-education';
const M4: ModuleId = 'comprehension-de-marche';
const videoDe = (id: ModuleId, role: string) =>
  moduleParcours(id).videos.find((v) => v.role === role)!.vimeoId;
const V1 = videoDe(M1, 'principale');
const LIGNES = [{ debutMs: 0, finMs: 1500, texte: 'Une phrase fictive.' }];
const demander = (video: string) =>
  GET(new Request('https://app.exemple.invalid/x'), { params: Promise.resolve({ video }) });
const membre = (plus: object = {}) =>
  m.auth.mockResolvedValue({
    user: { id: 'membre-fictif', status: 'active', role: 'member', ...plus },
  });
const est = (module: ModuleId | null, etape: string | null) =>
  m.ou.mockReturnValue({ entreeVue: true, module, etape, seance: false, retour: false });

beforeEach(() => {
  viderContenuGarde();
  m.rapport.mockClear();
  m.ouvert = true;
  m.publies = new Set([M1]);
  m.contenu
    .mockReset()
    .mockImplementation(async ({ where }: { where: { contentKey: string } }) => ({
      body: { videoId: where.contentKey, produitPar: 'fictif', retires: [], lignes: LIGNES },
    }));
  membre();
  est(M1, 'video');
});

describe('sous-titres : servis comme la video, jamais autrement', () => {
  it('un membre a l etape de sa video les recoit, sans cache partage, et rien d autre du document', async () => {
    const r = await demander(V1);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await r.json()).toEqual({ lignes: LIGNES, retires: [] });
  });

  it('un visiteur, un compte suspendu : 401, la base jamais lue', async () => {
    m.auth.mockResolvedValue(null);
    expect((await demander(V1)).status).toBe(401);
    membre({ status: 'suspended' });
    expect((await demander(V1)).status).toBe(401);
    expect(m.contenu).not.toHaveBeenCalled();
  });

  it('un compte sans acces (formation fermee) : 404, la base jamais lue', async () => {
    m.ouvert = false;
    expect((await demander(V1)).status).toBe(404);
    expect(m.contenu).not.toHaveBeenCalled();
  });

  it('un module ferme, une archive, un id inconnu ou mal ecrit : le meme 404, meme pour l administrateur', async () => {
    m.publies = new Set([M1, 'parametres-tradingview', 'prop-firms']);
    const fermes = [
      videoDe(M4, 'principale'),
      videoDe('prop-firms', 'archivee'),
      '900000001',
      '../secret',
      '',
      `${V1}%00`,
    ];
    for (const role of ['member', 'admin']) {
      membre({ role });
      for (const v of fermes) {
        const r = await demander(v);
        expect([v, r.status, await r.text()]).toEqual([v, 404, 'Not found']);
      }
    }
    expect(m.contenu).not.toHaveBeenCalled();
  });

  it('un module publie que le membre n a pas atteint : 404 ; l administrateur le lit', async () => {
    m.publies = new Set([M1, 'parametres-tradingview', 'prop-firms', M4]);
    expect((await demander(videoDe(M4, 'principale'))).status).toBe(404);
    membre({ role: 'admin' });
    expect((await demander(videoDe(M4, 'principale'))).status).toBe(200);
  });

  it('un replay s ouvre avec les cartes, pas avec la video', async () => {
    m.publies = new Set([M1, 'parametres-tradingview', 'prop-firms', M4]);
    est(M4, 'video');
    expect((await demander(videoDe(M4, 'principale'))).status).toBe(200);
    expect((await demander(videoDe(M4, 'satellite'))).status).toBe(404);
    est(M4, 'carte');
    expect((await demander(videoDe(M4, 'satellite'))).status).toBe(200);
  });

  it('la ligne dite a la place d un membre arrive marquee, ses bornes restent a la base', async () => {
    const lignes = [
      ...LIGNES,
      { debutMs: 1500, finMs: 3000, texte: 'Un membre pose une question.', membre: true },
    ];
    m.publies = new Set([M1, M4]);
    membre({ role: 'admin' });
    m.contenu.mockResolvedValue({
      body: {
        videoId: videoDe(M4, 'satellite'),
        produitPar: 'fictif',
        retires: [],
        membres: [{ debutMs: 1500, finMs: 3000, dit: 'question' }],
        lignes,
      },
    });
    const r = await demander(videoDe(M4, 'satellite'));
    expect(await r.json()).toEqual({ lignes, retires: [] });
  });

  it('pas encore de sous-titres, ou un document d une autre video : 404 ; une base en panne : 503, rapportee', async () => {
    m.contenu.mockResolvedValue(null);
    expect((await demander(V1)).status).toBe(404);
    viderContenuGarde();
    m.contenu.mockResolvedValue({ body: { videoId: '1', retires: [], lignes: LIGNES } });
    expect((await demander(V1)).status).toBe(404);
    viderContenuGarde();
    m.contenu.mockRejectedValue(new Error('panne'));
    expect((await demander(V1)).status).toBe(503);
    expect(m.rapport).toHaveBeenCalledTimes(1);
  });
});
