import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * B1, m1 and m2 of the review of PORT-b: what the page's one read of the index finds wrong goes to the formation's
 * error barrier by its name alone (`rapporterErreur`), once per name and per read, never in silence ; the images route
 * stays mute. A temporary root per case (its own real path, so its own fingerprint), fictive bytes, never a real
 * image ; a fictive user only.
 */

const { reportError, authMock } = vi.hoisted(() => ({
  reportError: vi.fn(),
  authMock: vi.fn<(...args: unknown[]) => unknown>(),
}));
vi.mock('@/lib/observability', () => ({ reportError }));
vi.mock('@/auth', () => ({ auth: authMock }));
// The formation open to all (B3): the switch row says `tous`, the fictive account was created after the opening.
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
const SCOPE = 'formation.illustrations';

type Brute = Record<string, unknown>;
/** The index D26 fixes, for module 1 and one fictive video: ground, parts 1 to N, thumbnail, in each theme. */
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
const TOUS = indexComplet().map((e) => String(e.fichier));
const json = (entrees: unknown) => JSON.stringify({ illustrations: entrees });

let parent = '';
let rang = 0;
/**
 * A root of its own, set as the content root: the index written as given (`null`: none), each file of `fichiers` on
 * disk, under `illustrations/` (`dossier` false: no such folder at all).
 */
function racineAvec(
  index: string | null,
  fichiers: readonly string[] = TOUS,
  dossier = true,
): void {
  rang += 1;
  const racine = path.join(parent, `racine-${rang}`);
  fs.mkdirSync(racine, { recursive: true });
  if (dossier) {
    fs.mkdirSync(path.join(racine, 'illustrations'));
    for (const f of fichiers)
      fs.writeFileSync(path.join(racine, 'illustrations', f), `illustration fictive ${f}`);
    if (index !== null)
      fs.writeFileSync(path.join(racine, 'illustrations', 'illustrations.json'), index);
  }
  process.env.PEDAGOGIE_MEDIA_RACINE = racine;
}
/** What the barrier received, in order: its scope and the error's name. */
const rapportes = () =>
  reportError.mock.calls.map(([scope, e]) => `${String(scope)} ${(e as Error).name}`);
const demander = (cle: string) =>
  GET(new Request(`https://app.exemple.invalid/api/media-pedagogie/${cle}`), {
    params: Promise.resolve({ chemin: cle.split('/') }),
  });

beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'illustrations-defauts-'));
});
afterAll(() => {
  fs.rmSync(parent, { recursive: true, force: true });
});
beforeEach(() => {
  reportError.mockClear();
  authMock.mockReset();
});

describe('un index abime passe par la barriere, par son nom, jamais en silence', () => {
  it('index tronque (JSON illisible) : IndexIllisibleError, aucune illustration', async () => {
    racineAvec(json(indexComplet()).slice(0, 40));
    expect((await ill.lireIllustrations()).entrees).toHaveLength(0);
    expect(rapportes()).toEqual([`${SCOPE} IndexIllisibleError`]);
  });

  it('index de forme fausse : IndexFormeError', async () => {
    for (const texte of ['{"illustrations":{}}', '[]', 'null', '{}']) {
      reportError.mockClear();
      racineAvec(texte);
      expect((await ill.lireIllustrations()).entrees, texte).toHaveLength(0);
      expect(rapportes(), texte).toEqual([`${SCOPE} IndexFormeError`]);
    }
  });

  it('provenance mal ecrite sur toutes les entrees du module : EntreeProvenanceError, une fois, et une tuile', async () => {
    racineAvec(
      json(
        indexComplet().map((e) =>
          e.slug === SLUG ? { ...e, provenance: 'illustration de claude' } : e,
        ),
      ),
    );
    const ix = await ill.lireIllustrations();
    expect(ill.couvertureDe(ix, SLUG, 0)).toBeNull();
    expect(ill.miniatureDe(ix, VIDEO)).not.toBeNull();
    expect(rapportes()).toEqual([`${SCOPE} EntreeProvenanceError`]);
  });

  it('theme hors des deux : EntreeThemeError', async () => {
    racineAvec(
      json([
        ...indexComplet(),
        { slug: SLUG, theme: 'nuit', fichier: `${SLUG}-clair.webp`, provenance: PROV },
      ]),
    );
    expect(ill.couvertureDe(await ill.lireIllustrations(), SLUG, N)).not.toBeNull();
    expect(rapportes()).toEqual([`${SCOPE} EntreeThemeError`]);
  });

  it('forme : pas un objet, un fichier hors grammaire ou pas un texte, ni un module ni une video, ou les deux : EntreeFormeError', async () => {
    for (const fautive of [
      'texte',
      null,
      { slug: SLUG, theme: 'clair', fichier: '../dehors.webp', provenance: PROV },
      { slug: SLUG, theme: 'clair', fichier: 42, provenance: PROV },
      { slug: 'module-inconnu', theme: 'clair', fichier: `${SLUG}-clair.webp`, provenance: PROV },
      { slug: SLUG, id: VIDEO, theme: 'clair', fichier: `${VIDEO}-clair.webp`, provenance: PROV },
    ]) {
      const cas = JSON.stringify(fautive);
      reportError.mockClear();
      racineAvec(json([...indexComplet(), fautive]));
      expect(ill.couvertureDe(await ill.lireIllustrations(), SLUG, N), cas).not.toBeNull();
      expect(rapportes(), cas).toEqual([`${SCOPE} EntreeFormeError`]);
    }
  });

  it('partie : zero, en texte, decimale, ou sur une miniature : EntreePartieError', async () => {
    const calque = {
      slug: SLUG,
      theme: 'clair',
      fichier: `${SLUG}-p1-clair.webp`,
      provenance: PROV,
    };
    for (const fautive of [
      { ...calque, partie: 0 },
      { ...calque, partie: '1' },
      { ...calque, partie: 1.5 },
      { id: VIDEO, theme: 'clair', fichier: `${VIDEO}-clair.webp`, provenance: PROV, partie: 1 },
    ]) {
      const cas = JSON.stringify(fautive);
      reportError.mockClear();
      racineAvec(json([...indexComplet(), fautive]));
      expect(ill.couvertureDe(await ill.lireIllustrations(), SLUG, N), cas).not.toBeNull();
      expect(rapportes(), cas).toEqual([`${SCOPE} EntreePartieError`]);
    }
  });

  it('la route reste muette : index illisible ou entrees rejetees, le meme 404, aucun rapport', async () => {
    authMock.mockResolvedValue({ user: { id: 'membre-fictif', status: 'active', role: 'member' } });
    racineAvec(json(indexComplet()).slice(0, 40));
    expect((await demander(`illustrations/${SLUG}-clair.webp`)).status).toBe(404);
    racineAvec(json(indexComplet().map((e) => ({ ...e, provenance: 'autre' }))));
    expect((await demander(`illustrations/${SLUG}-clair.webp`)).status).toBe(404);
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe('m1 : les images oubliees, leur index present', () => {
  it('tous les fichiers de la couverture absents : CouvertureIncompleteError ; ceux de la miniature : MiniatureIncompleteError', async () => {
    racineAvec(
      json(indexComplet()),
      TOUS.filter((f) => !f.startsWith(SLUG)),
    );
    expect(ill.couvertureDe(await ill.lireIllustrations(), SLUG, 0)).toBeNull();
    expect(rapportes()).toEqual([`${SCOPE} CouvertureIncompleteError`]);
    reportError.mockClear();
    racineAvec(
      json(indexComplet()),
      TOUS.filter((f) => !f.startsWith(VIDEO)),
    );
    expect(ill.miniatureDe(await ill.lireIllustrations(), VIDEO)).toBeNull();
    expect(rapportes()).toEqual([`${SCOPE} MiniatureIncompleteError`]);
  });
});

describe("m2 : l'index absent", () => {
  it('le dossier des images present sans son index : IndexAbsentError (configuration incoherente)', async () => {
    racineAvec(null);
    expect(await ill.lireIllustrations()).toEqual({ entrees: [], versions: {} });
    expect(rapportes()).toEqual([`${SCOPE} IndexAbsentError`]);
  });

  it('sans dossier des images, ou sans racine : aucune illustration, aucun rapport', async () => {
    racineAvec(null, [], false);
    expect(await ill.lireIllustrations()).toEqual({ entrees: [], versions: {} });
    delete process.env.PEDAGOGIE_MEDIA_RACINE;
    expect(await ill.lireIllustrations()).toEqual({ entrees: [], versions: {} });
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe('temoin', () => {
  it('un index entier et tous ses fichiers : la couverture entiere, aucun rapport', async () => {
    racineAvec(json(indexComplet()));
    expect(ill.couvertureDe(await ill.lireIllustrations(), SLUG, N)!.calques).toHaveLength(N);
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe('un moment se signale par son nom, jamais comme une couverture', () => {
  const moment = (nom: string, n: number): Brute[] =>
    THEMES.flatMap((theme) => [
      { slug: SLUG, moment: nom, theme, fichier: `${SLUG}-${nom}-${theme}.webp`, provenance: PROV },
      ...Array.from({ length: n }, (_, i) => ({
        slug: SLUG,
        moment: nom,
        theme,
        fichier: `${SLUG}-${nom}-p${i + 1}-${theme}.webp`,
        provenance: PROV,
        partie: i + 1,
      })),
    ]);
  const fichiers = (e: Brute[]) => e.map((x) => String(x.fichier));

  it('un module qui n a que son moment, entier : aucune couverture a signaler, le moment se dessine', async () => {
    const m = moment('miroir', 2);
    racineAvec(json(m), fichiers(m));
    const ix = await ill.lireIllustrations();
    expect(ill.momentFortDe(ix, SLUG, 'miroir')!.calques).toHaveLength(2);
    expect(ill.couvertureDe(ix, SLUG, 0)).toBeNull();
    expect(reportError).not.toHaveBeenCalled();
  });

  it('un calque du moment oublie sur le disque : MomentIncompletError, une fois, et la couverture entiere reste muette', async () => {
    const m = moment('carte-8', 5);
    racineAvec(json([...indexComplet(), ...m]), [
      ...TOUS,
      ...fichiers(m).filter((f) => !f.includes('-p3-')),
    ]);
    const ix = await ill.lireIllustrations();
    expect(ill.momentFortDe(ix, SLUG, 'carte-8')).toBeNull();
    expect(ill.couvertureDe(ix, SLUG, N)!.calques).toHaveLength(N);
    expect(rapportes()).toEqual([`${SCOPE} MomentIncompletError`]);
  });
});
