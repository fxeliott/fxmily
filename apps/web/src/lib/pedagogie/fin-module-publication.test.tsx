// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import type { CorrectionVue, Miroir } from '@/lib/pedagogie/fin-du-module';
import type { Illustrations } from '@/lib/pedagogie/illustrations';
import { chaineOuverte, PUBLICATION, type ModuleId } from '@/lib/pedagogie/parcours';

/**
 * The end of module 1 in the real state (module 1 alone published), judged OUTSIDE the folder in
 * parentheses, so the reader of the dictionary of mutants (`muter.mjs`, whose alphabet refuses a suite under
 * `app/(pedagogie)`) plays its mutant d: `moduleSuivant` instead of `moduleSuivantPublie`. The same mocks as the suite
 * of the route (`fin/[module]/page.test.tsx`), the real publication. Fictive data and fictive user only.
 */
const { ouMock, correctionsMock, miroirMock } = vi.hoisted(() => ({
  ouMock: vi.fn(),
  correctionsMock: vi.fn(),
  miroirMock: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: async () => ({ journal: [] }),
  ouEnEst: ouMock,
  // The end page reads the cards he crossed in the journal it already read (none here).
  faitsDepuisJournal: () => ({ sousUnites: new Set<string>() }),
}));
vi.mock('@/lib/pedagogie/banques', () => ({ itemsDuTest: vi.fn(async () => []) }));
vi.mock('@/lib/pedagogie/epreuve/questions', () => ({ epreuveAttend: async () => false }));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: async () => [] }));
vi.mock('@/lib/pedagogie/fin-du-module', () => ({
  correctionsDuDernierTest: correctionsMock,
  derniereEtape: () => 'test-de-notion',
  miroirDuModule: miroirMock,
  // The page signs the display of both fields of the mirror under these keys and moments (their real values,
  // fin-du-module.ts ; the module itself loads the base, never here).
  cleSiAlors: (module: string) => `${module}.si-alors`,
  cleLettre: (module: string) => `${module}.lettre`,
  MOMENT_SI_ALORS: 'si-alors',
  MOMENT_LETTRE: 'lettre',
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: vi.fn(),
  deposerSiAlorsAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
// The end page now reads his choice of reviews ; here, active.
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: async () => ({ revisionsArretees: false, suiviRefuse: false }),
  ecranSuivi: async () => false,
}));
vi.mock('@/lib/pedagogie/illustrations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pedagogie/illustrations')>()),
  lireIllustrations: vi.fn<() => Promise<Illustrations>>(async () => ({
    entrees: [],
    versions: {},
  })),
}));

const { default: FinDuModulePage } = await import('@/app/(pedagogie)/formation/fin/[module]/page');

const [m1, m2] = chaineOuverte().map((m) => m.id) as [ModuleId, ModuleId];
/** What `ouEnEst` returns in the real state once module 1 is done: no module, his return due on module 2. */
const FINI_1_SEUL: OuEnEst = {
  entreeVue: true,
  entreeLe: null,
  module: null,
  etape: null,
  carte: null,
  palier: null,
  retour: false,
  seance: false,
  retourAttendu: m2,
};
const CORRECTION = {
  itemId: 'item-fictif-1',
  enonce: 'Item invente ?',
  reussie: false,
  reponse: 'Option B inventee',
  explication: 'Explication inventee.',
  ancre: null,
} as unknown as CorrectionVue;
const MIROIR = {
  avant: { question: 'Question inventee ?', reponse: 'Avant invente.' },
  apres: { question: 'Question inventee ?', reponse: 'Apres invente.' },
  evaluations: [],
  siAlors: null,
  rappel: null,
  lettre: null,
  seul: false,
} as unknown as Miroir;

describe('la fin du module 1, le module 1 seul, hors du dossier a parentheses', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('l etat reel : le module 1 seul est publie (sinon ce banc ne prouve rien)', () => {
    expect([...PUBLICATION]).toEqual([m1]);
  });

  it('module 1 fini : la sortie vers la formation et la ligne du module 2 qui arrive, jamais La suite ni un lien vers lui', async () => {
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    ouMock.mockReturnValue(FINI_1_SEUL);
    const { container } = render(
      await FinDuModulePage({ params: Promise.resolve({ module: m1 }) }),
    );
    const sortie = screen.getByRole('link', { name: COPY['miroir.retour-formation'] });
    expect(sortie.getAttribute('href')).toBe('/formation');
    expect(screen.queryByRole('link', { name: COPY['miroir.suite'] })).toBeNull();
    // Read raw, exactly as rendered: the line carries a non-breaking space before « : ».
    const brut = { normalizer: (s: string) => s };
    expect(
      screen.getByText(
        COPY['miroir.module-arrive'].replace('{n}', () => '2'),
        brut,
      ),
    ).toBeTruthy();
    expect(container.querySelector(`a[href*="${m2}"]`)).toBeNull();
  });
});
