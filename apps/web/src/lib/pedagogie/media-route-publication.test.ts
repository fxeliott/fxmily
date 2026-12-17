import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The media route serves a module's illustration only while that module is
// published (its key names its module, the grammar of media-cles.ts). The access gate and the index are fakes: what is
// judged here is the module rule alone, behind an access granted and an index that names every file on the disk.
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  lireAccesFormation: vi.fn(async () => ({ statut: 'permis' })),
}));
// The forms of the real content (ROUTE-2): a cover, a layer of a moment, and the two most numerous ones, a
// moment whose name carries a digit (`carte-8`, never to be read as a video's id) and a layer without a moment.
const DU_MODULE_1 = [
  'independance-education-clair.webp',
  'independance-education-miroir-p1-sombre.avif',
  'independance-education-carte-8-p1-clair.webp',
  'independance-education-p3-sombre.webp',
];
const FOND_M2 = 'parametres-tradingview-clair.webp';
const FONDS_M2 = [FOND_M2, 'parametres-tradingview-sombre.webp'];
const DU_MODULE_2 = [
  ...FONDS_M2,
  'parametres-tradingview-p1-clair.webp',
  'parametres-tradingview-miroir-p1-sombre.avif',
  'parametres-tradingview-carte-8-clair.webp',
];
const FICHIERS = [...DU_MODULE_1, ...DU_MODULE_2];
const { PARCOURS, PUBLICATION, moduleParcours } = await import('@/lib/pedagogie/parcours');
// A video's thumbnail and a capture carry only a video's id in their key ; parcours.ts ties that id to its module (the
// link `miniaturesDu` reads). The video of module 1 and the video of module 2, READ in parcours.ts and never copied
// here: a real id lives in that one file (formation-module.test.ts ; a full bench refused the two ids
// this file had copied).
const VIDEO_M1 = moduleParcours('independance-education').videos[0]!.vimeoId;
const VIDEO_M2 = moduleParcours('parametres-tradingview').videos[0]!.vimeoId;
// An id no module of parcours.ts carries (a video to come, a remade one not listed yet). Nine digits:
// a fictive one, in the grammar of a key, that no sieve of real ids can take for one.
const VIDEO_SANS_MODULE = '100000009';
const MINIATURES = [
  `${VIDEO_M1}-clair.webp`,
  `${VIDEO_M2}-sombre.webp`,
  `${VIDEO_SANS_MODULE}-clair.webp`,
];
const CAPTURE_M1 = ['captures', VIDEO_M1, `${VIDEO_M1}_1.webp`];
const CAPTURE_M2 = ['captures', VIDEO_M2, `${VIDEO_M2}_1.webp`];
const CAPTURE_SANS_MODULE = ['captures', VIDEO_SANS_MODULE, `${VIDEO_SANS_MODULE}_1.webp`];
vi.mock('@/lib/pedagogie/illustrations', () => ({
  entreesSous: vi.fn(async () => [...FICHIERS, ...MINIATURES].map((fichier) => ({ fichier }))),
}));

const { GET } = await import('@/app/api/media-pedagogie/[...chemin]/route');
const { entreesSous } = await import('@/lib/pedagogie/illustrations');

const OCTETS = Buffer.from('octets fictifs du banc, jamais une image reelle');
let parent = '';
const avant = process.env.PEDAGOGIE_MEDIA_RACINE;

beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'media-publication-'));
  fs.mkdirSync(path.join(parent, 'illustrations'), { recursive: true });
  for (const f of [...FICHIERS, ...MINIATURES])
    fs.writeFileSync(path.join(parent, 'illustrations', f), OCTETS);
  for (const capture of [CAPTURE_M1, CAPTURE_M2, CAPTURE_SANS_MODULE]) {
    fs.mkdirSync(path.join(parent, ...capture.slice(0, 2)), { recursive: true });
    fs.writeFileSync(path.join(parent, ...capture), OCTETS);
  }
  process.env.PEDAGOGIE_MEDIA_RACINE = parent;
});

afterAll(() => {
  if (avant === undefined) delete process.env.PEDAGOGIE_MEDIA_RACINE;
  else process.env.PEDAGOGIE_MEDIA_RACINE = avant;
  fs.rmSync(parent, { recursive: true, force: true });
});

// The body is always read, so no file stays open on the disk (a stream left open blocks the cleanup on Windows).
const demander = async (fichier: string | string[]) => {
  const r = await GET(new Request('https://app.exemple.invalid/api/media-pedagogie/x'), {
    params: Promise.resolve({
      chemin: typeof fichier === 'string' ? ['illustrations', fichier] : fichier,
    }),
  });
  return { r, corps: Buffer.from(await r.arrayBuffer()) };
};

describe('route media-pedagogie, le module 1 seul', () => {
  it('l etat reel : le module 1 est publie, le module 2 non (sinon ce banc ne prouve rien)', () => {
    expect(PUBLICATION.has('independance-education')).toBe(true);
    expect(PUBLICATION.has('parametres-tradingview')).toBe(false);
  });

  it('les illustrations du module 1 sont servies', async () => {
    for (const f of DU_MODULE_1) {
      const { r, corps } = await demander(f);
      expect([f, r.status]).toEqual([f, 200]);
      expect(corps.equals(OCTETS)).toBe(true);
    }
  });

  it('une illustration du module 2 non publie, nommee par l index et presente sur le disque : le meme 404 qu une cle inconnue', async () => {
    for (const f of DU_MODULE_2.filter((x) => !FONDS_M2.includes(x))) {
      const { r, corps } = await demander(f);
      expect([f, r.status]).toEqual([f, 404]);
      expect(corps.equals(OCTETS)).toBe(false);
      expect(r.headers.get('Cache-Control')).toBe('private, no-store');
    }
  });

  // A module to come shows the ground of its cover, its object unlit, never an empty box. The ground
  // alone is a decor that tells no more than the title « À venir » the page already shows ; its layers, its moments, its
  // videos' thumbnails and captures stay refused until the module is published. Before this, the real browser showed a
  // broken image in each closed vignette: the route refused the very ground the page asked for.
  it('le fond seul de la couverture du module 2 non publie est servi, a l octet, dans les deux themes', async () => {
    for (const f of FONDS_M2) {
      const { r, corps } = await demander(f);
      expect([f, r.status]).toEqual([f, 200]);
      expect(corps.equals(OCTETS)).toBe(true);
    }
  });

  it('un calque de la couverture du module 2 non publie reste le meme 404, comme ses moments', async () => {
    for (const f of [
      'parametres-tradingview-p1-clair.webp',
      'parametres-tradingview-carte-8-clair.webp',
    ]) {
      const { r, corps } = await demander(f);
      expect([f, r.status]).toEqual([f, 404]);
      expect(corps.equals(OCTETS)).toBe(false);
    }
  });

  it('le fond d un module non publie absent de l index reste le meme 404', async () => {
    vi.mocked(entreesSous).mockResolvedValueOnce(
      DU_MODULE_1.map((fichier) => ({ fichier })) as unknown as Awaited<
        ReturnType<typeof entreesSous>
      >,
    );
    const { r } = await demander(FOND_M2);
    expect(r.status).toBe(404);
  });
});

describe('route media-pedagogie, la miniature et la capture d une video, par le module que parcours.ts lui donne', () => {
  it('le lien de parcours.ts : la video du module 1 et celle du module 2, deux identifiants de la grammaire des cles (sinon ce banc ne prouve rien)', () => {
    for (const id of [VIDEO_M1, VIDEO_M2, VIDEO_SANS_MODULE]) expect(id).toMatch(/^[0-9]{6,12}$/);
    expect(new Set([VIDEO_M1, VIDEO_M2, VIDEO_SANS_MODULE]).size).toBe(3);
  });

  it('la miniature de la video du module 1 est servie, a l octet', async () => {
    const { r, corps } = await demander(MINIATURES[0]!);
    expect(r.status).toBe(200);
    expect(corps.equals(OCTETS)).toBe(true);
  });

  it('la miniature d une video du module 2 non publie, nommee par l index et presente sur le disque : le meme 404, avant la lecture de l index', async () => {
    vi.mocked(entreesSous).mockClear();
    const { r, corps } = await demander(MINIATURES[1]!);
    expect(r.status).toBe(404);
    expect(corps.equals(OCTETS)).toBe(false);
    expect(r.headers.get('Cache-Control')).toBe('private, no-store');
    expect(entreesSous).not.toHaveBeenCalled();
  });

  it('une capture d une video du module 2 non publie, presente sur le disque : le meme 404', async () => {
    const { r, corps } = await demander(CAPTURE_M2);
    expect(r.status).toBe(404);
    expect(corps.equals(OCTETS)).toBe(false);
    expect(r.headers.get('Cache-Control')).toBe('private, no-store');
  });

  it('une capture de la video du module 1 est servie, a l octet', async () => {
    const { r, corps } = await demander(CAPTURE_M1);
    expect(r.status).toBe(200);
    expect(corps.equals(OCTETS)).toBe(true);
  });
});

describe('route media-pedagogie, une inclusion : l image d une video n est servie que si un module publie la porte (restes 3, m1)', () => {
  it('l etat reel : aucun module de parcours.ts ne porte cet id (sinon ce banc ne prouve rien)', () => {
    expect(PARCOURS.flatMap((m) => m.videos.map((v) => v.vimeoId))).not.toContain(
      VIDEO_SANS_MODULE,
    );
  });

  it('la miniature et la capture d une video qu aucun module ne porte, nommees par l index et presentes sur le disque : le meme 404, avant la lecture de l index', async () => {
    vi.mocked(entreesSous).mockClear();
    for (const cle of [MINIATURES[2]!, CAPTURE_SANS_MODULE]) {
      const { r, corps } = await demander(cle);
      expect([String(cle), r.status]).toEqual([String(cle), 404]);
      expect(corps.equals(OCTETS)).toBe(false);
      expect(r.headers.get('Cache-Control')).toBe('private, no-store');
    }
    expect(entreesSous).not.toHaveBeenCalled();
  });
});
