import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Suite v3, phase 05 : GET /api/media-pedagogie/[...chemin]. Fictive bytes in a temporary root (id
 * `1000000001`, never a real capture) ; a canary above the root must never come back. `auth` is
 * mocked ; `node:fs/promises` is spied so the 503 case proves that no disk access happened.
 * It lives outside the route folder on purpose : the suite path of a mutation must stay free of
 * shell metacharacters, and `[...chemin]` is not (scripts/pedagogie/muter.mjs refuses it).
 */

const authMock = vi.fn<(...args: unknown[]) => unknown>();
vi.mock('@/auth', () => ({ auth: authMock }));

// The switch of the formation, read by the one rule at each request (B3): closed by default (no row), opened by
// `ouvert` (`tous`) ; `horsListe` plays a member the rule keeps closed: the formation open to its test accounts only,
// and he is not one of them.
const drapeau = vi.hoisted(() => ({ ouvert: false, horsListe: false }));
vi.mock('@/lib/db', () => ({
  db: {
    formationReglage: {
      findUnique: async () =>
        drapeau.ouvert
          ? { etat: 'tous', comptesTest: [], ouverteLe: new Date('2026-01-01T00:00:00.000Z') }
          : drapeau.horsListe
            ? { etat: 'test', comptesTest: [], ouverteLe: null }
            : null,
    },
    user: {
      findUnique: async () => ({
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
        email: 'membre-fictif@exemple.invalid',
      }),
    },
    learningEvent: { findFirst: async () => null },
  },
}));

const espions = vi.hoisted(() => ({ realpath: vi.fn(), stat: vi.fn() }));
vi.mock('node:fs/promises', async (importOriginal) => {
  const reel = await importOriginal<typeof import('node:fs/promises')>();
  espions.realpath.mockImplementation(reel.realpath);
  espions.stat.mockImplementation(reel.stat);
  return { ...reel, realpath: espions.realpath, stat: espions.stat };
});

// Restes 3 (m1): the route serves a capture only while a PUBLISHED module carries its video. The fictive ids of this
// bench are tied here to module 1, the published one, and to nothing else of the real path: an id no module carries
// stops at that rule, and the junction guards below would then be judged by nothing (their mutants would survive).
const FICTIFS = vi.hoisted(() => ['1000000001', '1000000002', '1000000003']);
vi.mock('@/lib/pedagogie/parcours', async (importOriginal) => {
  const reel = await importOriginal<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...reel,
    moduleParcours: (id: Parameters<typeof reel.moduleParcours>[0]) => {
      const m = reel.moduleParcours(id);
      const modele = m.videos[0];
      return id === 'independance-education' && modele
        ? { ...m, videos: [...m.videos, ...FICTIFS.map((vimeoId) => ({ ...modele, vimeoId }))] }
        : m;
    },
  };
});

const { GET } = await import('@/app/api/media-pedagogie/[...chemin]/route');

const OCTETS = Buffer.from('octets fictifs du banc, jamais une image reelle');
// A key the route serves: a capture (the plates of the phase 02 are no longer served, REGLES l.536, PORT-b-bis).
const CAPTURE = ['captures', '1000000001', '1000000001_1.webp'];
// A capture on the disk whose video no module of the path carries, and one of the video of module 2, not published:
// its id is READ in parcours.ts, never copied here (formation-module.test.ts, RP9-6 d).
const SANS_MODULE = ['captures', '1000000009', '1000000009_1.webp'];
const { moduleParcours } = await import('@/lib/pedagogie/parcours');
const VIDEO_M2 = moduleParcours('parametres-tradingview').videos[0]!.vimeoId;
const MODULE_2 = ['captures', VIDEO_M2, `${VIDEO_M2}_1.webp`];
let parent = '';
let racine = '';

const demander = (chemin: string[]) =>
  GET(new Request('https://app.exemple.invalid/api/media-pedagogie/x'), {
    params: Promise.resolve({ chemin }),
  });
// The route mechanics are exercised with the admin session, the only one served while closed.
const adminActif = () =>
  authMock.mockResolvedValue({ user: { id: 'admin-fictif', status: 'active', role: 'admin' } });
const membreActif = () =>
  authMock.mockResolvedValue({ user: { id: 'membre-fictif', status: 'active', role: 'member' } });

beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'media-pedagogie-'));
  racine = path.join(parent, 'racine');
  fs.mkdirSync(path.join(racine, 'captures', '1000000001'), { recursive: true });
  fs.mkdirSync(path.join(racine, 'plaques'), { recursive: true });
  fs.writeFileSync(path.join(racine, 'captures', '1000000001', '1000000001_1.webp'), OCTETS);
  fs.writeFileSync(path.join(racine, 'captures', '1000000001', '1000000001_2.avif'), OCTETS);
  for (const cle of [SANS_MODULE, MODULE_2]) {
    fs.mkdirSync(path.join(racine, ...cle.slice(0, 2)), { recursive: true });
    fs.writeFileSync(path.join(racine, ...cle), OCTETS);
  }
  // An old plate, still on disk as in the content's history: never served.
  fs.writeFileSync(path.join(racine, 'plaques', 'prop-firms.avif'), OCTETS);
  // Canary above the root, and a directory outside it that a junction will point to.
  fs.writeFileSync(path.join(parent, 'canari.webp'), Buffer.from('canari'));
  fs.mkdirSync(path.join(parent, 'dehors'), { recursive: true });
  fs.writeFileSync(path.join(parent, 'dehors', '1000000002_1.webp'), Buffer.from('canari'));
  // A sibling whose name starts like the root : « starts with the root » is not « is under the root ».
  fs.mkdirSync(path.join(parent, 'racine-voisine', 'captures', '1000000003'), { recursive: true });
  fs.writeFileSync(
    path.join(parent, 'racine-voisine', 'captures', '1000000003', '1000000003_1.webp'),
    Buffer.from('canari'),
  );
});

afterAll(() => {
  for (const id of ['1000000002', '1000000003']) {
    const lien = path.join(racine, 'captures', id);
    if (fs.existsSync(lien)) fs.unlinkSync(lien);
  }
  fs.rmSync(parent, { recursive: true, force: true });
});

beforeEach(() => {
  authMock.mockReset();
  espions.realpath.mockClear();
  espions.stat.mockClear();
  process.env.PEDAGOGIE_MEDIA_RACINE = racine;
  drapeau.ouvert = false;
  drapeau.horsListe = false;
});

describe('un membre que la regle garde ferme', () => {
  it('recoit le meme 404 qu une cle inconnue, sans acces au disque', async () => {
    drapeau.horsListe = true;
    membreActif();
    const r = await demander(CAPTURE);
    expect(r.status).toBe(404);
    expect(espions.realpath).not.toHaveBeenCalled();
  });
});

describe('route media-pedagogie', () => {
  it('acces-accorde', async () => {
    adminActif();
    for (const chemin of [
      ['captures', '1000000001', '1000000001_1.webp'],
      ['captures', '1000000001', '1000000001_2.avif'],
    ]) {
      const r = await demander(chemin);
      expect(r.status).toBe(200);
      expect(Buffer.from(await r.arrayBuffer()).equals(OCTETS)).toBe(true);
      expect(r.headers.get('Cache-Control')).toBe('private, no-store');
      expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(r.headers.get('Content-Security-Policy')).toBe("default-src 'none'");
      expect(r.headers.get('Content-Type')).toBe(
        chemin.at(-1)!.endsWith('.webp') ? 'image/webp' : 'image/avif',
      );
    }
  });

  it('acces-refuse', async () => {
    authMock.mockResolvedValue(null);
    expect((await demander(CAPTURE)).status).toBe(401);
    authMock.mockResolvedValue({ user: { id: 'membre-fictif', status: 'suspended' } });
    expect((await demander(CAPTURE)).status).toBe(401);
    expect(espions.realpath).not.toHaveBeenCalled();
  });

  // L3c B3-06: an admin session of any status but `active` is refused, not only `suspended`.
  it.each(['deleted', 'pending', '', undefined])(
    'acces-refuse-statut-%s (L3c B3-06)',
    async (status) => {
      authMock.mockResolvedValue({ user: { id: 'admin-fictif', status, role: 'admin' } });
      expect((await demander(CAPTURE)).status).toBe(401);
      expect(espions.realpath).not.toHaveBeenCalled();
    },
  );

  it('formation-fermee-membre', async () => {
    // A session without a role is a member, never an admin : both are refused while closed.
    for (const role of [undefined, 'member']) {
      authMock.mockResolvedValue({ user: { id: 'membre-fictif', status: 'active', role } });
      const r = await demander(CAPTURE);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe('Not found');
    }
    expect(espions.realpath).not.toHaveBeenCalled();
  });

  it('formation-ouverte-membre', async () => {
    drapeau.ouvert = true;
    membreActif();
    const r = await demander(CAPTURE);
    expect(r.status).toBe(200);
    expect(Buffer.from(await r.arrayBuffer()).equals(OCTETS)).toBe(true);
  });

  it('racine-absente', async () => {
    adminActif();
    for (const valeur of [undefined, '']) {
      if (valeur === undefined) delete process.env.PEDAGOGIE_MEDIA_RACINE;
      else process.env.PEDAGOGIE_MEDIA_RACINE = valeur;
      expect((await demander(CAPTURE)).status).toBe(503);
    }
    expect(espions.realpath).not.toHaveBeenCalled();
    expect(espions.stat).not.toHaveBeenCalled();
  });

  it('acces-hors-racine', async () => {
    adminActif();
    const formes = [
      ['..', 'canari.webp'],
      ['captures', '..', '..', 'canari.webp'],
      ['%2e%2e', 'canari.webp'],
      ['', 'etc', 'canari.webp'],
      ['captures\\..\\..\\canari.webp'],
      ['captures', '1000000001', '1000000001_1.webp\u0000.webp'],
      ['captures', '1000000001', 'autre.webp'],
      ['captures', '1000000001', '1000000001_1.png'],
      ['plaques', 'module-inconnu.webp'],
      ['captures', '1000000001', '1000000001_9.webp'],
    ];
    for (const chemin of formes) {
      const r = await demander(chemin);
      expect(r.status, chemin.join('/')).toBe(404);
      expect(await r.text()).toBe('Not found');
    }
  });

  // Restes 3 (m1 and m5): an inclusion, never an exclusion. A capture is served only while a published module
  // carries its video ; the refusal is the same 404 as a key off the grammar, before the root is even resolved.
  it('capture-sans-module-publie : presente sur le disque, video d aucun module ou d un module non publie, le meme 404 sans aucun acces au disque', async () => {
    for (const ouvrir of [
      () => adminActif(),
      () => {
        drapeau.ouvert = true;
        membreActif();
      },
    ]) {
      ouvrir();
      const inconnue = await demander(['captures', '1000000001', 'autre.webp']);
      const corps = await inconnue.text();
      const entetes = [...inconnue.headers.entries()];
      espions.realpath.mockClear();
      espions.stat.mockClear();
      for (const chemin of [SANS_MODULE, MODULE_2]) {
        const r = await demander(chemin);
        expect([chemin.join('/'), r.status]).toEqual([chemin.join('/'), 404]);
        expect(await r.text(), chemin.join('/')).toBe(corps);
        expect([...r.headers.entries()], chemin.join('/')).toEqual(entetes);
      }
      expect(espions.realpath).not.toHaveBeenCalled();
      expect(espions.stat).not.toHaveBeenCalled();
    }
  });

  it('jonction-sortante-creee-apres-coup', async () => {
    adminActif();
    // No try/catch : if the link cannot be created, this test FAILS instead of being skipped.
    fs.symlinkSync(
      path.join(parent, 'dehors'),
      path.join(racine, 'captures', '1000000002'),
      'junction',
    );
    const r = await demander(['captures', '1000000002', '1000000002_1.webp']);
    expect(r.status).toBe(404);
    expect(await r.text()).toBe('Not found');
  });

  it('jonction-vers-un-voisin-de-meme-prefixe', async () => {
    adminActif();
    fs.symlinkSync(
      path.join(parent, 'racine-voisine', 'captures', '1000000003'),
      path.join(racine, 'captures', '1000000003'),
      'junction',
    );
    const r = await demander(['captures', '1000000003', '1000000003_1.webp']);
    expect(r.status).toBe(404);
    expect(await r.text()).toBe('Not found');
  });
});

/**
 * REGLES l.536 (M2 of the review of PORT-b): the plates of the phase 02 stay in the content's history, no longer
 * served. The route answers an old plate as it answers a key off its grammar, whatever the session, the version or the
 * width asked, before any disk access ; and since no image is served reduced any more (the light covers were the
 * plates'), any width is refused (400) before any disk access, the gate first.
 */
describe('route media-pedagogie, les plaques de la phase 02 ne sont plus servies (REGLES l.536)', () => {
  const lireAvec = (requete: string, chemin: readonly string[]) =>
    GET(
      new Request(`https://app.exemple.invalid/api/media-pedagogie/${chemin.join('/')}${requete}`),
      {
        params: Promise.resolve({ chemin: [...chemin] }),
      },
    );
  const PLAQUE = ['plaques', 'independance-education.webp'];

  it('plaque-plus-servie : presente sur le disque, a sa version, legere ou non, le meme 404 qu une cle hors grammaire, sans lire le disque', async () => {
    const { versionDuFichier } = await import('@/lib/pedagogie/version-plaques');
    const fichier = path.join(racine, ...PLAQUE);
    fs.writeFileSync(fichier, OCTETS);
    const v = encodeURIComponent(versionDuFichier(fs.statSync(fichier)));
    for (const ouvrir of [
      () => adminActif(),
      () => {
        drapeau.ouvert = true;
        membreActif();
      },
    ]) {
      ouvrir();
      const inconnue = await lireAvec('', ['plaques', 'module-inconnu.webp']);
      expect(inconnue.status).toBe(404);
      const corps = await inconnue.text();
      const entetes = [...inconnue.headers.entries()];
      espions.realpath.mockClear();
      for (const [requete, chemin] of [
        ['', PLAQUE],
        [`?v=${v}`, PLAQUE],
        ['?l=480', PLAQUE],
        [`?v=${v}&l=1920`, PLAQUE],
        ['', ['plaques', 'prop-firms.avif']],
      ] as const) {
        const r = await lireAvec(requete, chemin);
        const cas = `${chemin.join('/')}${requete}`;
        expect([cas, r.status]).toEqual([cas, 404]);
        expect(await r.text(), cas).toBe(corps);
        expect([...r.headers.entries()], cas).toEqual(entetes);
      }
      expect(espions.realpath).not.toHaveBeenCalled();
    }
  });

  it('plaque-sans-session : la porte d abord, 401 comme pour toute cle', async () => {
    authMock.mockResolvedValue(null);
    for (const chemin of [PLAQUE, ['plaques', 'module-inconnu.webp'], CAPTURE]) {
      expect((await lireAvec('', chemin)).status, chemin.join('/')).toBe(401);
    }
  });

  it('capture-versionnee : une capture reste hors de tout cache, meme a la version exacte de son fichier', async () => {
    const { versionDuFichier } = await import('@/lib/pedagogie/version-plaques');
    adminActif();
    const v = encodeURIComponent(versionDuFichier(fs.statSync(path.join(racine, ...CAPTURE))));
    const r = await lireAvec(`?v=${v}`, CAPTURE);
    expect(r.status).toBe(200);
    expect(r.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('largeur-refusee : plus aucune image servie reduite ; une largeur est refusee (400) avant tout acces au disque, la porte d abord', async () => {
    adminActif();
    for (const requete of ['?l=480', '?l=', '?l=240&l=480', '?l=abc']) {
      espions.realpath.mockClear();
      const r = await lireAvec(requete, CAPTURE);
      expect([requete, r.status]).toEqual([requete, 400]);
      expect(espions.realpath).not.toHaveBeenCalled();
    }
    authMock.mockResolvedValue(null);
    expect((await lireAvec('?l=480', CAPTURE)).status).toBe(401);
  });

  // Restes 3 (m2): the width is refused before the module is read, so the answer to a width never tells whether an id
  // is the video of a module not published yet (404) or of nothing (400): every key of the grammar gets the same 400.
  it('largeur-sans-oracle : une largeur recoit le meme 400 pour une capture servie, d un module non publie ou d aucun module', async () => {
    adminActif();
    espions.realpath.mockClear();
    for (const chemin of [CAPTURE, MODULE_2, SANS_MODULE]) {
      const r = await lireAvec('?l=480', chemin);
      expect([chemin.join('/'), r.status]).toEqual([chemin.join('/'), 400]);
    }
    expect(espions.realpath).not.toHaveBeenCalled();
  });
});
