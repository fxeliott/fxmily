import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The cover of a module and the thumbnail of a video, illustrations of Claude,
 * read from their index and served by the images route. Fictive bytes in a temporary root, never a real image (the
 * app's repository is public: no cover ever enters it) ; the module's number of steps is read in parcours.ts, never
 * written here (the first PORT stopped on four parts drawn for five steps).
 */

const authMock = vi.fn<(...args: unknown[]) => unknown>();
vi.mock('@/auth', () => ({ auth: authMock }));
// The formation open to all: the switch row says `tous`, the fictive account was created after the opening.
vi.mock('@/lib/db', () => ({
  db: {
    formationReglage: {
      findUnique: async () => ({
        etat: 'tous',
        comptesTest: [],
        ouverteLe: new Date('2026-01-01'),
      }),
    },
    user: {
      findUnique: async () => ({
        createdAt: new Date('2026-02-01'),
        email: 'fictif@exemple.invalid',
      }),
    },
    emailDispatchClaim: { findFirst: async () => null },
    emailSuppression: { findUnique: async () => null },
    learningEvent: { findFirst: async () => null },
  },
}));

const { GET } = await import('@/app/api/media-pedagogie/[...chemin]/route');
const ill = await import('@/lib/pedagogie/illustrations');
const { moduleParcours } = await import('@/lib/pedagogie/parcours');
const { videosPrincipales } = await import('@/lib/pedagogie/vue-parcours');

const SLUG = 'independance-education';
const VIDEO = videosPrincipales(SLUG)[0]!.vimeoId;
const N = moduleParcours(SLUG).etapes.length;
const PROV = 'illustration de Claude';
const THEMES = ['clair', 'sombre'] as const;
const A = '/api/media-pedagogie/illustrations/';

type Brute = Record<string, unknown>;
/** The index, for module 1 and one fictive video: ground, parts 1 to N, thumbnail, in each theme. */
function indexComplet(): Brute[] {
  const entrees: Brute[] = [];
  for (const theme of THEMES) {
    entrees.push({ slug: SLUG, theme, fichier: `${SLUG}-${theme}.webp`, provenance: PROV });
    for (let p = 1; p <= N; p += 1) {
      entrees.push({
        slug: SLUG,
        theme,
        fichier: `${SLUG}-p${p}-${theme}.webp`,
        provenance: PROV,
        partie: p,
      });
    }
    entrees.push({ id: VIDEO, theme, fichier: `${VIDEO}-${theme}.webp`, provenance: PROV });
  }
  return entrees;
}
const enIllustrations = (entrees: Brute[]) => ({
  entrees: ill.entreesDeLIndex({ illustrations: entrees }),
  versions: {},
});
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const octets = (nom: string) => Buffer.from(`illustration fictive ${nom}`);

let parent = '';
let racine = '';

const demander = (cle: string, recherche = '') =>
  GET(new Request(`https://app.exemple.invalid/api/media-pedagogie/${cle}${recherche}`), {
    params: Promise.resolve({ chemin: cle.split('/') }),
  });

beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'illustrations-'));
  racine = path.join(parent, 'racine');
  const dossier = path.join(racine, 'illustrations');
  fs.mkdirSync(dossier, { recursive: true });
  for (const e of indexComplet()) {
    fs.writeFileSync(path.join(dossier, String(e.fichier)), octets(String(e.fichier)));
  }
  // On disk and valid by the grammar, yet outside the index (or with another provenance): never served.
  fs.writeFileSync(path.join(dossier, `${SLUG}-p9-clair.webp`), octets('hors index'));
  fs.writeFileSync(path.join(dossier, 'prop-firms-clair.webp'), octets('autre provenance'));
  const autre = {
    slug: 'prop-firms',
    theme: 'clair',
    fichier: 'prop-firms-clair.webp',
    provenance: 'autre',
  };
  fs.writeFileSync(
    path.join(dossier, 'illustrations.json'),
    JSON.stringify({ illustrations: [...indexComplet(), autre] }),
  );
});
afterAll(() => {
  delete process.env.PEDAGOGIE_MEDIA_RACINE;
  fs.rmSync(parent, { recursive: true, force: true });
});
beforeEach(() => {
  process.env.PEDAGOGIE_MEDIA_RACINE = racine;
  authMock.mockResolvedValue({ user: { id: 'membre-fictif', status: 'active', role: 'member' } });
});

describe("l'index des illustrations", () => {
  it("garde les entrees de D26, et rien d'autre", () => {
    const entrees = ill.entreesDeLIndex({
      illustrations: [
        ...indexComplet(),
        { slug: SLUG, theme: 'clair', fichier: `${SLUG}-clair.webp`, provenance: 'autre' },
        { slug: SLUG, theme: 'gris', fichier: `${SLUG}-clair.webp`, provenance: PROV },
        { slug: SLUG, theme: 'clair', fichier: `../${SLUG}-clair.webp`, provenance: PROV },
        { slug: SLUG, theme: 'clair', fichier: `sous/${SLUG}-clair.webp`, provenance: PROV },
        { slug: SLUG, id: VIDEO, theme: 'clair', fichier: `${VIDEO}-clair.webp`, provenance: PROV },
        { id: VIDEO, theme: 'clair', fichier: `${VIDEO}-clair.webp`, provenance: PROV, partie: 1 },
        {
          slug: SLUG,
          theme: 'clair',
          fichier: `${SLUG}-p1-clair.webp`,
          provenance: PROV,
          partie: 0,
        },
        {
          slug: SLUG,
          theme: 'clair',
          fichier: `${SLUG}-p1-clair.webp`,
          provenance: PROV,
          partie: 1.5,
        },
        { slug: 'module-inconnu', theme: 'clair', fichier: `${SLUG}-clair.webp`, provenance: PROV },
        'independance-education-clair.webp',
        null,
      ],
    });
    expect(entrees).toHaveLength(indexComplet().length);
    expect(ill.entreesDeLIndex({})).toEqual([]);
    expect(ill.entreesDeLIndex(null)).toEqual([]);
    expect(ill.entreesDeLIndex({ illustrations: 'non' })).toEqual([]);
  });
});

describe('la couverture qui se complete', () => {
  const ix = enIllustrations(indexComplet());
  const calque = (p: number, theme: string) => `${A}${SLUG}-p${p}-${theme}.webp`;

  it.each(Array.from({ length: N + 1 }, (_, k) => k))(
    "a l'etape %i : le fond, puis les calques 1 a k, et seulement eux, en clair et en sombre",
    (k) => {
      const c = ill.couvertureDe(ix, SLUG, k)!;
      expect(c.fond).toEqual({
        clair: `${A}${SLUG}-clair.webp`,
        sombre: `${A}${SLUG}-sombre.webp`,
      });
      expect(c.calques).toEqual(
        Array.from({ length: k }, (_, i) => ({
          clair: calque(i + 1, 'clair'),
          sombre: calque(i + 1, 'sombre'),
        })),
      );
    },
  );

  it('hors des bornes : jamais moins que le fond, jamais plus que le module', () => {
    expect(ill.couvertureDe(ix, SLUG, -3)!.calques).toHaveLength(0);
    expect(ill.couvertureDe(ix, SLUG, Number.NaN)!.calques).toHaveLength(0);
    expect(ill.couvertureDe(ix, SLUG, N + 4)!.calques).toHaveLength(N);
    expect(ill.couvertureDe(ix, SLUG, 2.7)!.calques).toHaveLength(2);
  });

  it("des parties qui ne vont pas de 1 au nombre d'etapes du module, dans chaque theme : aucune couverture", () => {
    const sansDerniere = indexComplet().filter((e) => !(e.partie === N && e.theme === 'sombre'));
    expect(ill.couvertureDe(enIllustrations(sansDerniere), SLUG, 2)).toBeNull();
    const deTrop = {
      slug: SLUG,
      theme: 'clair',
      fichier: `${SLUG}-p${N + 1}-clair.webp`,
      provenance: PROV,
      partie: N + 1,
    };
    expect(ill.couvertureDe(enIllustrations([...indexComplet(), deTrop]), SLUG, 2)).toBeNull();
    const double = {
      slug: SLUG,
      theme: 'clair',
      fichier: `${SLUG}-p9-clair.webp`,
      provenance: PROV,
      partie: 2,
    };
    expect(ill.couvertureDe(enIllustrations([...indexComplet(), double]), SLUG, 2)).toBeNull();
    const sansFond = indexComplet().filter(
      (e) => !(e.partie === undefined && e.slug === SLUG && e.theme === 'clair'),
    );
    expect(ill.couvertureDe(enIllustrations(sansFond), SLUG, 2)).toBeNull();
    expect(ill.couvertureDe(ix, 'prop-firms', 0)).toBeNull();
  });

  it("la miniature d'une video : entiere, en clair et en sombre", () => {
    expect(ill.miniatureDe(ix, VIDEO)).toEqual({
      fond: { clair: `${A}${VIDEO}-clair.webp`, sombre: `${A}${VIDEO}-sombre.webp` },
      calques: [],
    });
    expect(ill.miniatureDe(ix, 'inconnue')).toBeNull();
  });

  it("k se lit dans le lecteur de progression : 0 avant Commencer, le rang de l'etape en cours, toutes une fois le module franchi", () => {
    const etapes = moduleParcours(SLUG).etapes;
    expect(ill.etapesFaites(SLUG, { entreeVue: false, module: SLUG, etape: 'video' })).toBe(0);
    expect(ill.etapesFaites(SLUG, { entreeVue: true, module: SLUG, etape: etapes[2]!.type })).toBe(
      2,
    );
    expect(
      ill.etapesFaites(SLUG, { entreeVue: true, module: 'parametres-tradingview', etape: 'video' }),
    ).toBe(N);
    const c = ill.couverturesDu(ix, { entreeVue: true, module: SLUG, etape: etapes[2]!.type });
    expect(c.modules[SLUG]!.calques).toHaveLength(2);
    expect(c.modules['prop-firms']).toBeUndefined();
    expect(c.videos[VIDEO]!.calques).toHaveLength(0);
  });
});

describe('la route des images sert les illustrations de son index, entieres', () => {
  it("les octets servis ont l'empreinte du fichier que nomme l'index, pour chaque entree", async () => {
    for (const e of indexComplet()) {
      const cle = `illustrations/${String(e.fichier)}`;
      const r = await demander(cle);
      expect(r.status, cle).toBe(200);
      expect(r.headers.get('Content-Type'), cle).toBe('image/webp');
      expect(sha(new Uint8Array(await r.arrayBuffer())), cle).toBe(
        sha(fs.readFileSync(path.join(racine, cle))),
      );
    }
  });

  it('a sa version exacte, une illustration reste un an dans le cache du membre seul ; sans elle, jamais', async () => {
    const fond = ill.couvertureDe(await ill.lireIllustrations(), SLUG, 0)!.fond.clair;
    const [cle, recherche] = fond.replace('/api/media-pedagogie/', '').split('?');
    expect(recherche).toMatch(/^v=[a-z0-9-]+$/);
    expect((await demander(cle!, `?${recherche}`)).headers.get('Cache-Control')).toBe(
      'private, max-age=31536000, immutable',
    );
    expect((await demander(cle!)).headers.get('Cache-Control')).toBe('private, no-store');
  });

  it("un calque hors de l'index est refuse, meme present sur le disque, du meme 404 qu'une cle inconnue", async () => {
    const inconnue = await demander(`illustrations/${SLUG}-p8-clair.webp`);
    expect(inconnue.status).toBe(404);
    const corps = await inconnue.text();
    for (const cle of [
      `illustrations/${SLUG}-p9-clair.webp`,
      'illustrations/prop-firms-clair.webp',
    ]) {
      const r = await demander(cle);
      expect(r.status, cle).toBe(404);
      expect(await r.text(), cle).toBe(corps);
    }
  });

  it('servie entiere : une largeur demandee est refusee, les octets servis restent ceux du fichier', async () => {
    expect((await demander(`illustrations/${SLUG}-clair.webp`, '?l=480')).status).toBe(400);
  });

  it('sans session de membre actif, rien', async () => {
    authMock.mockResolvedValue(null);
    expect((await demander(`illustrations/${SLUG}-clair.webp`)).status).toBe(401);
  });

  it("la lecture : sans racine, aucune ; une entree dont le fichier manque n'est jamais une adresse", async () => {
    delete process.env.PEDAGOGIE_MEDIA_RACINE;
    expect(await ill.lireIllustrations()).toEqual({ entrees: [], versions: {} });
    process.env.PEDAGOGIE_MEDIA_RACINE = racine;
    const ix = await ill.lireIllustrations();
    expect(ix.entrees).toHaveLength(indexComplet().length);
    expect(Object.keys(ix.versions).sort()).toEqual(
      indexComplet()
        .map((e) => String(e.fichier))
        .sort(),
    );
    const manquant = path.join(racine, 'illustrations', `${VIDEO}-sombre.webp`);
    fs.renameSync(manquant, `${manquant}.de-cote`);
    try {
      const sans = await ill.lireIllustrations();
      expect(sans.entrees.some((e) => e.fichier === `${VIDEO}-sombre.webp`)).toBe(false);
      expect(ill.miniatureDe(sans, VIDEO)).toBeNull();
    } finally {
      fs.renameSync(`${manquant}.de-cote`, manquant);
    }
  });

  it("aucune donnee de membre dans une adresse : le nom d'un fichier de l'index et sa version", async () => {
    const c = ill.couverturesDu(await ill.lireIllustrations(), {
      entreeVue: true,
      module: SLUG,
      etape: 'carte',
    });
    const adresses = [c.modules[SLUG]!, c.videos[VIDEO]!]
      .flatMap((x) => [x.fond, ...x.calques])
      .flatMap((x) => [x.clair, x.sombre]);
    expect(adresses).toHaveLength(2 * (1 + 1 + 1));
    for (const a of adresses)
      expect(a).toMatch(/^\/api\/media-pedagogie\/illustrations\/[a-z0-9-]+\.webp\?v=[a-z0-9-]+$/);
  });
});

/**
 * Card 8 and the mirror carry an
 * illustration of their own, a ground and N layers served whole. Their entries carry the module's slug: the cover must
 * never read them as its own layers.
 */
describe('les moments forts du module : carte 8 et miroir', () => {
  function moment(
    nom: 'carte-8' | 'miroir',
    n: number,
    sansPartie?: number,
    enTrop = false,
  ): Brute[] {
    const entrees: Brute[] = [];
    for (const theme of THEMES) {
      entrees.push({
        slug: SLUG,
        moment: nom,
        theme,
        fichier: `${SLUG}-${nom}-${theme}.webp`,
        provenance: PROV,
      });
      for (let p = 1; p <= n + (enTrop ? 1 : 0); p += 1) {
        if (p === sansPartie) continue;
        entrees.push({
          slug: SLUG,
          moment: nom,
          theme,
          fichier: `${SLUG}-${nom}-p${p}-${theme}.webp`,
          provenance: PROV,
          partie: p,
        });
      }
    }
    return entrees;
  }

  it('complet : le fond et ses calques 1 a N, tous, en clair et en sombre', () => {
    const ix = enIllustrations([
      ...indexComplet(),
      ...moment('carte-8', 5),
      ...moment('miroir', 2),
    ]);
    const c8 = ill.momentFortDe(ix, SLUG, 'carte-8')!;
    expect(c8.fond).toEqual({
      clair: `${A}${SLUG}-carte-8-clair.webp`,
      sombre: `${A}${SLUG}-carte-8-sombre.webp`,
    });
    expect(c8.calques.map((c) => c.sombre)).toEqual(
      [1, 2, 3, 4, 5].map((p) => `${A}${SLUG}-carte-8-p${p}-sombre.webp`),
    );
    expect(ill.momentFortDe(ix, SLUG, 'miroir')!.calques).toHaveLength(2);
  });

  it('la couverture ignore les entrees des moments : elle se dessine toujours, avec ses seuls calques', () => {
    const ix = enIllustrations([
      ...indexComplet(),
      ...moment('carte-8', 5),
      ...moment('miroir', 2),
    ]);
    const c = ill.couvertureDe(ix, SLUG, N)!;
    expect(c).not.toBeNull();
    expect(c.fond.clair).toBe(`${A}${SLUG}-clair.webp`);
    expect(c.calques.map((x) => x.clair)).toEqual(
      Array.from({ length: N }, (_, i) => `${A}${SLUG}-p${i + 1}-clair.webp`),
    );
  });

  it('une partie manquante ou une partie en trop : aucun moment, jamais un moment a moitie', () => {
    expect(ill.momentFortDe(enIllustrations(moment('carte-8', 5, 3)), SLUG, 'carte-8')).toBeNull();
    expect(
      ill.momentFortDe(enIllustrations(moment('miroir', 2, undefined, true)), SLUG, 'miroir'),
    ).toBeNull();
    expect(ill.momentFortDe(enIllustrations(indexComplet()), SLUG, 'miroir')).toBeNull();
  });

  it('un moment inconnu, sans module, ou dont le fichier ne porte pas son nom : refuse ; un calque de moment sans son moment : refuse', () => {
    const base = { slug: SLUG, theme: 'clair', provenance: PROV };
    expect(
      ill.entreesDeLIndex({
        illustrations: [{ ...base, moment: 'carte-9', fichier: `${SLUG}-carte-8-clair.webp` }],
      }),
    ).toEqual([]);
    // A name the file starts with but no moment of the list: refused by the list, not by the name.
    expect(
      ill.entreesDeLIndex({
        illustrations: [{ ...base, moment: 'carte', fichier: `${SLUG}-carte-8-clair.webp` }],
      }),
    ).toEqual([]);
    expect(
      ill.entreesDeLIndex({
        illustrations: [
          {
            id: VIDEO,
            theme: 'clair',
            provenance: PROV,
            moment: 'miroir',
            fichier: `${VIDEO}-clair.webp`,
          },
        ],
      }),
    ).toEqual([]);
    expect(
      ill.entreesDeLIndex({
        illustrations: [{ ...base, moment: 'miroir', fichier: `${SLUG}-carte-8-clair.webp` }],
      }),
    ).toEqual([]);
    expect(
      ill.entreesDeLIndex({
        illustrations: [{ ...base, partie: 1, fichier: `${SLUG}-miroir-p1-clair.webp` }],
      }),
    ).toEqual([]);
    expect(
      ill.entreesDeLIndex({
        illustrations: [{ ...base, moment: 'miroir', fichier: `${SLUG}-miroir-clair.webp` }],
      }),
    ).toHaveLength(1);
  });

  it('la carte qui porte un moment se lit par son nom : l independance du module 1, et aucune autre', () => {
    const ix = enIllustrations([...indexComplet(), ...moment('carte-8', 5)]);
    const lu = ill.momentDeLaCarte(ix, SLUG, 'l-independance')!;
    expect(lu.nom).toBe('carte-8');
    expect(lu.illustration).toEqual(ill.momentFortDe(ix, SLUG, 'carte-8'));
    expect(lu.illustration.calques).toHaveLength(5);
    for (const autre of [
      'fxmily-passee-a-la-grille',
      'constructor',
      'toString',
      '__proto__',
      'hasOwnProperty',
    ])
      expect(ill.momentDeLaCarte(ix, SLUG, autre)).toBeNull();
    expect(ill.momentDeLaCarte(enIllustrations(indexComplet()), SLUG, 'l-independance')).toBeNull();
  });

  it('la route sert un fichier de moment que l index nomme, et refuse du meme 404 celui qu il ne nomme pas', async () => {
    const ailleurs = path.join(parent, 'racine-moments');
    const dossier = path.join(ailleurs, 'illustrations');
    fs.mkdirSync(dossier, { recursive: true });
    const m = moment('miroir', 2);
    for (const e of m)
      fs.writeFileSync(path.join(dossier, String(e.fichier)), octets(String(e.fichier)));
    fs.writeFileSync(path.join(dossier, `${SLUG}-carte-8-clair.webp`), octets('hors index'));
    fs.writeFileSync(
      path.join(dossier, 'illustrations.json'),
      JSON.stringify({ illustrations: m }),
    );
    process.env.PEDAGOGIE_MEDIA_RACINE = ailleurs;
    const cle = `illustrations/${SLUG}-miroir-p2-sombre.webp`;
    const servi = await demander(cle);
    expect(servi.status).toBe(200);
    expect(sha(new Uint8Array(await servi.arrayBuffer()))).toBe(
      sha(fs.readFileSync(path.join(ailleurs, cle))),
    );
    const inconnue = await demander(`illustrations/${SLUG}-p8-clair.webp`);
    const hors = await demander(`illustrations/${SLUG}-carte-8-clair.webp`);
    expect(hors.status).toBe(404);
    expect(await hors.text()).toBe(await inconnue.text());
  });

  it('les noms des moments passent la grammaire de la route, et seulement eux', async () => {
    const { extensionMedia } = await import('@/lib/pedagogie/media-cles');
    for (const nom of ['carte-8', 'carte-8-p5', 'miroir', 'miroir-p2'])
      expect(extensionMedia(`illustrations/${SLUG}-${nom}-sombre.webp`)).toBe('webp');
    for (const nom of ['carte-9', 'miroirs', 'carte-8-p0'])
      expect(extensionMedia(`illustrations/${SLUG}-${nom}-sombre.webp`)).toBeNull();
  });
});
