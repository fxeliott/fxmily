import fs from 'node:fs';
import { open, readFile, stat, type FileHandle } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * One read per render: the page and the two blocks of the tab (the side column and the
 * Menu) read the index of the illustrations and the date of each of its files once, through React's `cache`, which
 * keeps a result for one server request (here a memo the test empties before each test, as a request ends) ; the
 * images route parses the index again only once its fingerprint (size and date) changes. A fictive index and fictive
 * bytes in a temporary root, a fictive user only.
 */
const { ouMock, memo, ouverts } = vi.hoisted(() => ({
  ouMock: vi.fn(),
  memo: new Map<unknown, unknown>(),
  ouverts: new Map<FileHandle, string>(),
}));
vi.mock('react', async (reel) => ({
  ...(await reel<typeof import('react')>()),
  // Not in this React (plaques.tsx falls back without it): named, so the mock answers as the module does.
  ViewTransition: undefined,
  cache: (fn: () => unknown) => () => {
    if (!memo.has(fn)) memo.set(fn, fn());
    return memo.get(fn);
  },
}));
vi.mock('node:fs/promises', async (reel) => {
  const r = await reel<typeof import('node:fs/promises')>();
  /** Each descriptor opened, kept with its path: a read through it is a read of that path. */
  const ouvrir = async (...a: Parameters<typeof r.open>) => {
    const h = await r.open(...a);
    ouverts.set(h, String(a[0]));
    return h;
  };
  return { ...r, stat: vi.fn(r.stat), readFile: vi.fn(r.readFile), open: vi.fn(ouvrir) };
});
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
  formationPermise: async () => ({ userId: 'u-fictif' }),
  lireAccesFormation: async () => ({ statut: 'permis', userId: 'u-fictif' }),
  // The opening of his module reads the legal texts for its link ; closed here (no link), never a failure.
  lireTextesLegaux: async () => ({ ouvert: false, ouverteLe: null }),
}));
// The page reads his two choices (no row: nothing refused, the default of traces.ts) and, while he is followed,
// where he left each video ; never the real base. « Tes choix » and « À revoir » are judged in their own tests.
vi.mock('@/lib/db', () => ({
  db: {
    formationPreference: { findUnique: async () => null },
    learningTrace: { findMany: async () => [] },
    // A member who already chose the tracking, so « Commencer » does what it did here.
    learningEvent: { findFirst: async () => ({ id: 'evt-fictif' }) },
  },
}));
vi.mock('@/components/pedagogie/tes-choix', () => ({ TesChoix: () => null }));
vi.mock('@/components/pedagogie/bloc-a-revoir', () => ({ BlocARevoir: () => null }));
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: async () => ({}),
  ouEnEst: ouMock,
  faitsDepuisJournal: () => ({ sousUnites: new Set<string>(), actes: {} }),
}));
// L4B: the page reads the served cards of his module ; never the real base in a test.
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: async () => [] }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ commencerFormationAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import FormationPage from '@/app/(pedagogie)/formation/page';
import { GET } from '@/app/api/media-pedagogie/[...chemin]/route';
import { FormationReprise } from '@/components/pedagogie/formation-nav';
import { moduleParcours } from '@/lib/pedagogie/parcours';
import { videosPrincipales } from '@/lib/pedagogie/vue-parcours';

const SLUG = 'independance-education';
const N = moduleParcours(SLUG).etapes.length;
const VIDEO = videosPrincipales(SLUG)[0]!.vimeoId;
const PROV = 'illustration de Claude';
const entrees = ['clair', 'sombre'].flatMap((theme) => [
  { slug: SLUG, theme, fichier: `${SLUG}-${theme}.webp`, provenance: PROV },
  ...Array.from({ length: N }, (_, i) => ({
    slug: SLUG,
    theme,
    fichier: `${SLUG}-p${i + 1}-${theme}.webp`,
    provenance: PROV,
    partie: i + 1,
  })),
  { id: VIDEO, theme, fichier: `${VIDEO}-${theme}.webp`, provenance: PROV },
]);
const FICHIERS = entrees.map((e) => e.fichier);

let parent = '';
let index = '';
/** The index on disk, `marge` spaces after it: another size, so another fingerprint. */
const ecrireIndex = (marge = 0) =>
  fs.writeFileSync(index, `${JSON.stringify({ illustrations: entrees })}${' '.repeat(marge)}`);
/** The base names a spied reader was called with. */
const noms = (appels: readonly (readonly unknown[])[]) =>
  appels.map((a) => path.basename(ouverts.get(a[0] as FileHandle) ?? String(a[0])));
const lus = () =>
  noms(vi.mocked(readFile).mock.calls).filter((n) => n === 'illustrations.json').length;

beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'illustrations-lecture-'));
  const dossier = path.join(parent, 'illustrations');
  fs.mkdirSync(dossier, { recursive: true });
  for (const f of FICHIERS) fs.writeFileSync(path.join(dossier, f), `fictif ${f}`);
  index = path.join(dossier, 'illustrations.json');
  ecrireIndex();
  process.env.PEDAGOGIE_MEDIA_RACINE = parent;
});
afterAll(() => {
  delete process.env.PEDAGOGIE_MEDIA_RACINE;
  fs.rmSync(parent, { recursive: true, force: true });
});
beforeEach(() => {
  memo.clear();
  vi.mocked(stat).mockClear();
  vi.mocked(readFile).mockClear();
  vi.mocked(open).mockClear();
});

describe('une seule lecture par rendu (m5)', () => {
  it("la page et les deux blocs de l'onglet : l'index et la date de chacun de ses fichiers, lus une fois", async () => {
    ouMock.mockReturnValue({
      entreeVue: true,
      entreeLe: null,
      module: SLUG,
      etape: moduleParcours(SLUG).etapes[2]!.type,
      carte: null,
      palier: null,
      retour: false,
      seance: false,
    });
    const html = [
      renderToStaticMarkup(await FormationPage()),
      renderToStaticMarkup(await FormationReprise({ userId: 'u-fictif' })),
      renderToStaticMarkup(await FormationReprise({ userId: 'u-fictif' })),
    ].join('');
    expect(html).toContain(`${SLUG}-p2-sombre.webp`);
    const dates = noms(vi.mocked(stat).mock.calls).filter((n) => FICHIERS.includes(n));
    expect(dates.sort()).toEqual([...FICHIERS].sort());
    // The index's fingerprint, read once, on the descriptor it is read by.
    expect(noms(vi.mocked(open).mock.calls).filter((n) => n === 'illustrations.json')).toHaveLength(
      1,
    );
    expect(lus()).toBeLessThanOrEqual(1);
    // No plate is served any more (REGLES l.536): the date of none is read, by the page or by the tab.
    const plaques = vi
      .mocked(stat)
      .mock.calls.filter((a) => String(a[0]).split(path.sep).includes('plaques'));
    expect(plaques).toEqual([]);
  });

  it("la route des images relit l'index seulement quand son empreinte change", async () => {
    const demander = (f: string) =>
      GET(new Request(`https://app.exemple.invalid/api/media-pedagogie/illustrations/${f}`), {
        params: Promise.resolve({ chemin: ['illustrations', f] }),
      });
    ecrireIndex(1);
    for (const f of FICHIERS.slice(0, 4)) expect((await demander(f)).status, f).toBe(200);
    expect(lus()).toBe(1);
    ecrireIndex(2);
    expect((await demander(FICHIERS[0]!)).status).toBe(200);
    expect(lus()).toBe(2);
  });

  it("chaque descripteur ouvert sur l'index est referme : lu, reconnu par son empreinte, ou illisible", async () => {
    const demander = (f: string) =>
      GET(new Request(`https://app.exemple.invalid/api/media-pedagogie/illustrations/${f}`), {
        params: Promise.resolve({ chemin: ['illustrations', f] }),
      });
    ouverts.clear();
    ecrireIndex(3);
    await demander(FICHIERS[0]!);
    await demander(FICHIERS[0]!);
    fs.writeFileSync(index, '{ tronque');
    await demander(FICHIERS[0]!);
    ecrireIndex();
    const surLIndex = [...ouverts].filter(([, p]) => path.basename(p) === 'illustrations.json');
    expect(surLIndex.length).toBeGreaterThanOrEqual(3);
    for (const [h, p] of surLIndex) expect(h.fd, p).toBe(-1);
  });
});
