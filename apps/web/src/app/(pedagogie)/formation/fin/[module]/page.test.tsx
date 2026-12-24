// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  deposerLettreAction,
  deposerSiAlorsAction,
  tenterTestAction,
} from '@/app/(pedagogie)/formation/actions';
import {
  CorrectionsDuTest,
  MiroirDuModule,
  TestDeNotion,
} from '@/components/pedagogie/fin-du-module';
import { COPY } from '@/lib/pedagogie/copy';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import { lireBornesDuTest, lireControleDuModule } from '@/lib/pedagogie/controle-lecture';
import type { CorrectionVue, Miroir } from '@/lib/pedagogie/fin-du-module';
import { entreesDeLIndex, type Illustrations } from '@/lib/pedagogie/illustrations';
import { nomDesBrouillons } from '@/lib/pedagogie/empreinte';
import { CIBLES, heureAffichage } from '@/lib/pedagogie/jeton-affichage';
import { chaineOuverte, publication, type ModuleId } from '@/lib/pedagogie/parcours';
import { TOUS } from '@/lib/pedagogie/tous-publies.test-aide';
import { videosPrincipales } from '@/lib/pedagogie/vue-parcours';

/**
 * The end of a module, the route itself. While
 * the test is open: the test, its items, nothing of an answer. Once the last step is submitted: the corrections with the
 * right answer and its explanation, then the mirror. The field of his sentence keeps its outcome and its crisis help
 * through the revalidation of its own write. Fictive data and fictive user only.
 */
const {
  ouMock,
  itemsMock,
  correctionsMock,
  miroirMock,
  illustrationsMock,
  serviesMock,
  faitesMock,
} = vi.hoisted(() => ({
  ouMock: vi.fn(),
  /** The served cards of the module (none unless a test gives them). */
  serviesMock: vi.fn(async (): Promise<unknown[]> => []),
  /** The cards he crossed, read in his journal (none unless a test gives them). */
  faitesMock: vi.fn((): ReadonlySet<string> => new Set()),
  illustrationsMock: vi.fn<() => Promise<Illustrations>>(async () => ({
    entrees: [],
    versions: {},
  })),
  itemsMock: vi.fn(),
  correctionsMock: vi.fn(),
  miroirMock: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/controle-lecture', () => ({
  lireControleDuModule: vi.fn(async () => []),
  lireBornesDuTest: vi.fn(async () => null),
}));
// The gain of the moment reads his stored gains ; none unless a test says otherwise.
const gainsMock = vi.hoisted(() =>
  vi.fn(async (): Promise<readonly { cle: string; gagneLe: Date }[]> => []),
);
vi.mock('@/lib/pedagogie/maitrises-lecture', () => ({ lireGains: gainsMock }));
// The exam of the module waits for him ; never, unless a test says so.
const attendMock = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<boolean> => false));
vi.mock('@/lib/pedagogie/epreuve/questions', () => ({ epreuveAttend: attendMock }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: async () => ({ journal: [] }),
  ouEnEst: ouMock,
  faitsDepuisJournal: () => ({ sousUnites: faitesMock() }),
}));
vi.mock('@/lib/pedagogie/banques', () => ({ itemsDuTest: itemsMock }));
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: serviesMock }));
vi.mock('@/lib/pedagogie/fin-du-module', () => ({
  correctionsDuDernierTest: correctionsMock,
  // The real last step of the chain: the report for modules 4 and 5, the test for the others.
  derniereEtape: (m: string) =>
    ['comprehension-de-marche', 'analyse-technique-et-gestion'].includes(m)
      ? 'compte-rendu'
      : 'test-de-notion',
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
  // His letter, shown by the mirror of module 1 (`Miroir.lettre`), sends through its own action.
  deposerLettreAction: vi.fn(),
  expliquerErreurAction: vi.fn(async () => ({ ok: true })),
}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (adresse: string) => {
    throw new Error(`NEXT_REDIRECT:${adresse}`);
  },
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
// The end page reads his choice of reviews, as the formation page does ; active unless a test says stopped.
const choixMock = vi.hoisted(() =>
  vi.fn(async () => ({ revisionsArretees: false, suiviRefuse: false })),
);
const ecranSuiviMock = vi.hoisted(() => vi.fn(async (_userId: string) => false));
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: choixMock,
  ecranSuivi: ecranSuiviMock,
}));
// « Ton avant, ton après » reads his choices before the video ; no line unless a test gives some, never the real base.
const avantApresMock = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<unknown[]> => []));
vi.mock('@/lib/pedagogie/avant-test', () => ({
  avantTestAPoser: vi.fn(async () => null),
  lireAvantApres: avantApresMock,
}));
vi.mock('@/app/(pedagogie)/formation/avant-test-actions', () => ({
  deposerAvantTestAction: vi.fn(),
}));
// These tests were written for five open modules ; they read the publication of
// `TOUS` (tous-publies.test-aide.ts). The tests of the real state set it back to the single source (`pub.p = null`).
const pub = vi.hoisted(() => ({ p: null as ReadonlySet<ModuleId> | null }));
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...vrai,
    get PUBLICATION() {
      return pub.p ?? vrai.PUBLICATION;
    },
  };
});
// The index of the illustrations, empty unless a test gives one.
vi.mock('@/lib/pedagogie/illustrations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pedagogie/illustrations')>()),
  lireIllustrations: illustrationsMock,
}));

import FinDuModulePage from './page';

const [m1, m2] = chaineOuverte().map((m) => m.id) as [ModuleId, ModuleId];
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
const ITEM = {
  id: 'item-fictif-1',
  enonce: 'Item invente ?',
  options: ['Option A inventee', 'Option B inventee'],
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
/** The state of the path once module 1 is done: module 2 in progress at its first step. */
const M1_FAIT = etat({ module: m2, etape: 'video' });

const page = async () => FinDuModulePage({ params: Promise.resolve({ module: m1 }) });
/** The props the page hands to a client component, read in the tree it returns (what Next.js sends to the browser). */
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
async function rendre(ou: OuEnEst) {
  ouMock.mockReturnValue(ou);
  return render(await page());
}

describe('la fin du module, sa route, donnees fictives', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('le test ouvert : la route rend le test et ses items, sans correction ni miroir (R2)', async () => {
    itemsMock.mockResolvedValue([ITEM]);
    await rendre(etat({ module: m1, etape: 'test-de-notion' }));
    expect(screen.getByRole('heading', { level: 2, name: COPY['test.libelle'] })).toBeTruthy();
    expect(screen.getByText('Item invente ?')).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.queryByText('Explication inventee.')).toBeNull();
    expect(screen.queryByRole('heading', { name: COPY['miroir.titre'] })).toBeNull();
    expect(correctionsMock).not.toHaveBeenCalled();
    expect(itemsMock).toHaveBeenCalledWith(m1, 'u-fictif');
  });

  it('son epreuve attend : la fin l y envoie, rien de ses reponses n est lu', async () => {
    attendMock.mockResolvedValueOnce(true);
    ouMock.mockReturnValue(M1_FAIT);
    await expect(page()).rejects.toThrow(`NEXT_REDIRECT:/formation/epreuve/${m1}`);
    expect(attendMock).toHaveBeenCalledWith('u-fictif', m1);
    expect(correctionsMock).not.toHaveBeenCalled();
    expect(miroirMock).not.toHaveBeenCalled();
  });

  it('l etat de son epreuve illisible : la page tombe, jamais ses corrections par defaut', async () => {
    attendMock.mockRejectedValueOnce(new Error('base coupee, une donnee de lui'));
    ouMock.mockReturnValue(M1_FAIT);
    await expect(page()).rejects.toThrow(/^formation\.fin$/);
    expect(correctionsMock).not.toHaveBeenCalled();
  });

  it('au test, la ligne et la raison sous la correction ; la promesse seulement revisions actives', async () => {
    const certaine = {
      ...CORRECTION,
      compte: true,
      attemptKey: '00000000-0000-4000-8000-000000000001',
      certitude: 'certain',
    } as unknown as CorrectionVue;
    const devinee = {
      ...CORRECTION,
      itemId: 'item-fictif-2',
      reussie: true,
      compte: true,
      attemptKey: '00000000-0000-4000-8000-000000000002',
      certitude: 'devine',
    } as unknown as CorrectionVue;
    correctionsMock.mockResolvedValue([certaine, devinee]);
    miroirMock.mockResolvedValue(MIROIR);
    const brut = { normalizer: (s: string) => s };
    const { unmount } = await rendre(M1_FAIT);
    expect(choixMock).toHaveBeenCalledWith('u-fictif');
    expect(screen.getByText(COPY['certitude.apres.certain-faux'], brut)).toBeTruthy();
    expect(screen.getByText(COPY['certitude.apres.devine-retour'], brut)).toBeTruthy();
    expect(document.querySelectorAll('li[data-reussie="non"] .fx-raison')).toHaveLength(1);
    unmount();
    choixMock.mockResolvedValueOnce({ revisionsArretees: true, suiviRefuse: false });
    await rendre(M1_FAIT);
    expect(screen.getByText(COPY['certitude.apres.devine'], brut)).toBeTruthy();
    expect(document.body.textContent).not.toContain('reviendra');
  });

  it('la derniere etape soumise : les corrections, bonne reponse et explication, puis le miroir (R3)', async () => {
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    const { container } = await rendre(M1_FAIT);
    expect(screen.getByText('Explication inventee.')).toBeTruthy();
    // The label alone, right above the answer alone, both exact.
    const laBonne = screen.getByText('Option B inventee', { normalizer: (s: string) => s });
    expect(laBonne.previousElementSibling!.textContent).toBe(COPY['carte.test.bonne-reponse']);
    expect(screen.getByRole('heading', { name: COPY['miroir.titre'] })).toBeTruthy();
    expect(screen.getByText('Avant invente.')).toBeTruthy();
    expect(container.querySelector('a[href="/formation"]')).not.toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(correctionsMock).toHaveBeenCalledWith('u-fictif', m1);
  });

  it('une reponse fausse porte la carte de sa notion ; « Pas compris » touche, son lien ; une seule lecture', async () => {
    const notion = `${m1}.notion-fictive`;
    serviesMock.mockResolvedValueOnce([
      {
        lecon: { carte: 'pour-l-argent-tu-vas-perdre', videoId: null, notions: [notion] },
        hash: 'h'.repeat(64),
        debutMs: null,
      },
    ]);
    correctionsMock.mockResolvedValue([
      {
        ...CORRECTION,
        notionId: notion,
        attemptKey: '00000000-0000-4000-8000-000000000003',
      } as unknown as CorrectionVue,
    ]);
    miroirMock.mockResolvedValue(MIROIR);
    faitesMock.mockReturnValueOnce(new Set([`${m1}.carte.pour-l-argent-tu-vas-perdre`]));
    ouMock.mockReturnValue(M1_FAIT);
    const arbre = await page();
    render(arbre);
    expect(serviesMock).toHaveBeenCalledTimes(1);
    const href = `/formation/${m1}/pour-l-argent-tu-vas-perdre`;
    expect(document.querySelector(`a[href="${href}"]`)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['raison.pas-compris'] }));
    const lien = document.querySelector(`.fx-raison-carte a[href="${href}"]`);
    expect(lien!.textContent).toBe(
      COPY['raison.relire-carte'].replace(
        '{titre}',
        () => COPY['carte.titre.pour-l-argent-tu-vas-perdre'],
      ),
    );
    // The notion stays on the server. Read in the props the page hands to the client
    // component, what Next.js sends to the browser (the rendered HTML never shows a prop: the old check caught nothing).
    const [vue] = propsDe(arbre, CorrectionsDuTest);
    const envoyees = vue!['corrections'] as { carte?: unknown }[];
    expect(envoyees.filter((c) => 'notionId' in c)).toEqual([]);
    expect(envoyees[0]!.carte).toBeTruthy();
  });

  it('la minute de la question choisit la carte ; une carte non franchie, aucun lien', async () => {
    const notion = `${m1}.notion-fictive`;
    const deux = [
      {
        lecon: { carte: 'pour-l-argent-tu-vas-perdre', videoId: 'v-fictif', notions: [notion] },
        hash: 'h'.repeat(64),
        debutMs: 0,
      },
      {
        lecon: { carte: 'ou-tu-en-es-reellement', videoId: 'v-fictif', notions: [notion] },
        hash: 'h'.repeat(64),
        debutMs: 60_000,
      },
    ];
    const fausse = {
      ...CORRECTION,
      notionId: notion,
      ancre: { videoId: 'v-fictif', debutMs: 75_000 },
      attemptKey: '00000000-0000-4000-8000-000000000004',
    } as unknown as CorrectionVue;
    correctionsMock.mockResolvedValue([fausse]);
    miroirMock.mockResolvedValue(MIROIR);
    serviesMock.mockResolvedValueOnce(deux);
    faitesMock.mockReturnValueOnce(
      new Set([`${m1}.carte.pour-l-argent-tu-vas-perdre`, `${m1}.carte.ou-tu-en-es-reellement`]),
    );
    await rendre(M1_FAIT);
    fireEvent.click(screen.getByRole('button', { name: COPY['raison.pas-compris'] }));
    expect(document.querySelector('.fx-raison-carte a')!.getAttribute('href')).toBe(
      `/formation/${m1}/ou-tu-en-es-reellement`,
    );
    cleanup();
    // The same correction, no card crossed: no link (the card page would send him to his next card).
    serviesMock.mockResolvedValueOnce(deux);
    await rendre(M1_FAIT);
    fireEvent.click(screen.getByRole('button', { name: COPY['raison.pas-compris'] }));
    expect(document.querySelector('.fx-raison-carte')).toBeNull();
  });

  it('juste ou fausse, chaque minute porte l adresse de sa video ; aucune lecture de plus', async () => {
    const video = videosPrincipales(m1)[0]!.vimeoId;
    const ancre = { videoId: video, debutMs: 921_200 };
    correctionsMock.mockResolvedValue([
      { ...CORRECTION, ancre },
      { ...CORRECTION, itemId: 'item-fictif-2', reussie: true, ancre },
    ] as unknown as CorrectionVue[]);
    miroirMock.mockResolvedValue(MIROIR);
    ouMock.mockReturnValue(M1_FAIT);
    const arbre = await page();
    const adresse = `/formation/video/${m1}?v=${video}&a=921`;
    const [vue] = propsDe(arbre, CorrectionsDuTest);
    const envoyees = vue!['corrections'] as { video?: unknown }[];
    expect(envoyees.map((c) => c.video)).toEqual([adresse, adresse]);
    const appels = [correctionsMock, serviesMock, choixMock].map((f) => f.mock.calls.length);
    expect(appels).toEqual([1, 1, 1]);
    render(arbre);
    // The address is compared as read, never inside a selector: jsdom's selector engine misreads « ? » and « & ».
    const liens = [...document.querySelectorAll('.fx-chiffre a')].filter(
      (a) => a.getAttribute('href') === adresse,
    );
    expect(liens).toHaveLength(2);
  });

  it('son auto-evaluation et le controle : la meme ligne, une seule fois, avant le miroir ; le controle non lu, elle reste', async () => {
    const id = `${m1}.objectif-invente`;
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue({
      ...MIROIR,
      evaluations: [{ id, objectif: 'Objectif invente.', etat: 'je-sais-le-faire' }],
    });
    vi.mocked(lireControleDuModule).mockResolvedValueOnce([
      { id, texte: 'Objectif invente.', etat: 'pas-encore', depuis: null },
    ]);
    for (const controle of [true, false]) {
      const { container } = await rendre(M1_FAIT);
      const lignes = [...container.querySelectorAll('li')].filter((l) =>
        l.textContent!.includes('Objectif invente.'),
      );
      expect([controle, lignes.length]).toEqual([controle, 1]);
      expect([...lignes[0]!.querySelectorAll('dd')].map((d) => d.textContent)).toEqual([
        COPY['carte.auto-eval.je-sais-le-faire'],
        ...(controle ? [COPY['carte.auto-eval.pas-encore']] : []),
      ]);
      const miroir = container.querySelector('.fx-miroir')!;
      expect(miroir.textContent).not.toContain('Objectif invente.');
      expect(
        lignes[0]!.compareDocumentPosition(miroir) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      cleanup();
    }
  });

  it('sa ligne de certitude se lit une fois, au-dessus du dessin sous le compte, avec les nombres du test ; jamais dans le miroir', async () => {
    // Eight answers of the test said « Certain », five of them right: the line counts them, nothing else is read.
    correctionsMock.mockResolvedValue(
      Array.from({ length: 8 }, (_, i) => ({
        ...CORRECTION,
        itemId: `${CORRECTION.itemId}-${i}`,
        reussie: i < 5,
        certitude: 'certain' as const,
      })),
    );
    miroirMock.mockResolvedValue(MIROIR);
    const verdict = {
      id: `${m1}.objectif-invente`,
      texte: 'Objectif invente.',
      etat: 'acquis' as const,
      depuis: null,
    };
    vi.mocked(lireControleDuModule).mockResolvedValueOnce([verdict]);
    const { container } = await rendre(M1_FAIT);
    const ligne = container.querySelector('.fx-calibrage-dit')!;
    // Said once on the page: the check section no longer says it.
    expect(container.textContent!.split(ligne.textContent!)).toHaveLength(2);
    expect(ligne.closest('.fx-test-corrections figure.fx-calibrage')).not.toBeNull();
    expect(ligne.textContent).toBe(
      'Tu as dit «\u00a0Certain\u00a0» 8 fois. Tu avais raison 5 fois.',
    );
    const miroir = container.querySelector('.fx-miroir')!;
    expect(miroir.contains(ligne)).toBe(false);
    expect(ligne.compareDocumentPosition(miroir) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.textContent).toContain('Objectif invente.');
  });

  it('le gain du moment se lit entre le controle et le miroir ; une lecture qui echoue ne cache que lui', async () => {
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    const serie = {
      debut: new Date('2026-01-15T09:00:00Z'),
      fin: new Date('2026-01-15T09:10:00Z'),
    };
    vi.mocked(lireBornesDuTest).mockResolvedValue(serie);
    gainsMock
      .mockResolvedValueOnce([
        { cle: 'palier:le-cadre:1', gagneLe: new Date('2026-01-15T09:10:00Z') },
      ])
      .mockRejectedValueOnce(new Error('base'));
    const { container } = await rendre(M1_FAIT);
    const titre = screen.getByRole('heading', { name: COPY['maitrises.gain.titre'] });
    const bloc = titre.closest('section')!;
    const miroir = container.querySelector('.fx-miroir')!;
    expect(miroir.contains(bloc)).toBe(false);
    expect(bloc.compareDocumentPosition(miroir) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    const sans = await rendre(M1_FAIT);
    expect(sans.container.querySelector('.fx-mt-gain')).toBeNull();
    expect(sans.container.querySelector('.fx-miroir')).not.toBeNull();
  });

  it('ton avant, ton apres se lit entre le gain et le miroir ; une lecture qui echoue ne cache que lui', async () => {
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    vi.mocked(lireBornesDuTest).mockResolvedValue({
      debut: new Date('2026-01-15T09:00:00Z'),
      fin: new Date('2026-01-15T09:10:00Z'),
    });
    const gain = { cle: 'palier:le-cadre:1', gagneLe: new Date('2026-01-15T09:10:00Z') };
    gainsMock.mockResolvedValueOnce([gain]).mockResolvedValueOnce([gain]);
    avantApresMock
      .mockResolvedValueOnce([
        {
          itemId: 'item-fictif-1',
          enonce: 'Item invente ?',
          avant: 'Option A inventee',
          avantJuste: false,
          apres: 'Option B inventee',
          apresJuste: true,
        },
      ])
      .mockRejectedValueOnce(new Error('base'));
    const { container } = await rendre(M1_FAIT);
    const bloc = screen.getByText(COPY['avant-apres.titre']).closest('section')!;
    const gainBloc = screen.getByText(COPY['maitrises.gain.titre']).closest('section')!;
    const miroir = container.querySelector('.fx-miroir')!;
    expect(bloc.textContent).toContain('Option A inventee');
    expect(miroir.contains(bloc)).toBe(false);
    expect(gainBloc.compareDocumentPosition(bloc) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bloc.compareDocumentPosition(miroir) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(avantApresMock).toHaveBeenCalledWith('u-fictif', m1);
    cleanup();
    const sans = await rendre(M1_FAIT);
    expect(sans.container.querySelector('.fx-avant-apres')).toBeNull();
    expect(sans.container.querySelector('.fx-mt-gain')).not.toBeNull();
    expect(sans.container.querySelector('.fx-miroir')).not.toBeNull();
  });

  it('un autre etat du module : la route n existe pas', async () => {
    ouMock.mockReturnValue(etat({ module: m1, etape: 'carte' }));
    await expect(page()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('modules 4 et 5 : le test tente, ses corrections tout de suite, puis le chemin de son compte rendu ; le miroir attend', async () => {
    const m4 = 'comprehension-de-marche' as ModuleId;
    ouMock.mockReturnValue(etat({ module: m4, etape: 'compte-rendu' }));
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockClear();
    const { container } = render(
      await FinDuModulePage({ params: Promise.resolve({ module: m4 }) }),
    );
    const lien = screen.getByRole('link', { name: COPY['etape.type.compte-rendu'] });
    expect(lien.getAttribute('href')).toBe(`/formation/compte-rendu/${m4}`);
    const corrigees = screen.getByText(COPY['test.corrections']);
    expect(corrigees.compareDocumentPosition(lien) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.textContent).toContain(COPY['compte-rendu.depuis-le-test']);
    expect(container.querySelector('.fx-miroir')).toBeNull();
    expect(miroirMock).not.toHaveBeenCalled();
  });

  it('sa phrase si alors rangee avec un niveau de crise : l aide reste quand le miroir revalide la montre', async () => {
    correctionsMock.mockResolvedValue([]);
    miroirMock.mockResolvedValue(MIROIR);
    const { container, rerender } = await rendre(M1_FAIT);
    vi.mocked(deposerSiAlorsAction).mockImplementation(async () => {
      miroirMock.mockResolvedValue({ ...MIROIR, siAlors: 'Si invente, alors invente.' });
      rerender(await page());
      return { ok: true, crisisLevel: 'high' };
    });
    const zone = screen.getByRole('textbox');
    // His draft carries the opaque name of the member, never shown to the next one of a shared tab.
    expect(zone.getAttribute('data-fx-brouillon')).toBe(
      `fx-carte-brouillon:${nomDesBrouillons('u-fictif')}:${m1}:si-alors`,
    );
    fireEvent.change(zone, { target: { value: 'Si invente, alors invente.' } });
    fireEvent.submit(zone.closest('form')!);
    await waitFor(() =>
      expect(container.querySelector('.fx-miroir-si-alors .fx-aide')).not.toBeNull(),
    );
    // A later visit reads the sentence stored, without the field.
    cleanup();
    await rendre(M1_FAIT);
    expect(screen.getByText('Si invente, alors invente.')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('le miroir porte son moment quand l index le tient entier : une image qui dit son idee, son fond et ses deux calques', async () => {
    correctionsMock.mockResolvedValue([]);
    miroirMock.mockResolvedValue(MIROIR);
    const prov = 'illustration de Claude';
    const brut = ['clair', 'sombre'].flatMap((theme) => [
      {
        slug: m1,
        moment: 'miroir',
        theme,
        fichier: `${m1}-miroir-${theme}.webp`,
        provenance: prov,
      },
      ...[1, 2].map((partie) => ({
        slug: m1,
        moment: 'miroir',
        theme,
        fichier: `${m1}-miroir-p${partie}-${theme}.webp`,
        provenance: prov,
        partie,
      })),
    ]);
    illustrationsMock.mockResolvedValueOnce({
      entrees: entreesDeLIndex({ illustrations: brut }),
      versions: {},
    });
    await rendre(M1_FAIT);
    const m = screen.getByRole('img', { name: COPY['moment.miroir'] });
    expect(m.querySelectorAll('img')).toHaveLength(6);
  });
});

beforeEach(() => {
  pub.p = TOUS;
});

describe('le module 1 seul : la fin du module', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });
  /** What `ouEnEst` returns in the real state once module 1 is done: no module, his return due on module 2. */
  const FINI_1_SEUL = etat({ module: null, retourAttendu: m2 });

  it('module 1 fini, la fin des modules 2 a 5 n existe pas (404), meme par une adresse tapee', async () => {
    pub.p = null;
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    itemsMock.mockResolvedValue([ITEM]);
    ouMock.mockReturnValue(FINI_1_SEUL);
    for (const m of chaineOuverte()
      .slice(1)
      .map((x) => x.id))
      await expect(FinDuModulePage({ params: Promise.resolve({ module: m }) })).rejects.toThrow(
        'NEXT_NOT_FOUND',
      );
  });

  it('module 1 seul : la sortie vers la formation et la ligne du module 2 qui arrive, jamais un lien vers lui', async () => {
    pub.p = null;
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    const { container } = await rendre(FINI_1_SEUL);
    const sortie = screen.getByRole('link', { name: COPY['miroir.retour-formation'] });
    expect(sortie.getAttribute('href')).toBe('/formation');
    expect(screen.queryByRole('link', { name: COPY['miroir.suite'] })).toBeNull();
    // The new line carries a non-breaking space before « : », which the default
    // normalizer of the text turns into a space ; read raw, exactly as rendered.
    const brut = { normalizer: (s: string) => s };
    expect(
      screen.getByText(
        COPY['miroir.module-arrive'].replace('{n}', () => '2'),
        brut,
      ),
    ).toBeTruthy();
    expect(container.querySelector(`a[href*="${m2}"]`)).toBeNull();
  });

  it('modules 1 et 2 : la fin du module 1 garde La suite, sans la ligne d attente', async () => {
    pub.p = publication([m1, m2]);
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    await rendre(M1_FAIT);
    expect(screen.getByRole('link', { name: COPY['miroir.suite'] }).getAttribute('href')).toBe(
      '/formation',
    );
    expect(screen.queryByRole('link', { name: COPY['miroir.retour-formation'] })).toBeNull();
    // With the non-breaking space of the new line, the default normalizer would make
    // this absence vacuous (never found, even when drawn) ; the line itself is looked for.
    expect(document.querySelector('.fx-miroir-arrive')).toBeNull();
  });

  const espaces = (t: string | null | undefined) =>
    (t ?? '').split(String.fromCharCode(0xa0)).join(' ');

  // No promise without a mechanism ; nothing writes to a member when a module is
  // published, so the line says where the module will appear, never « Je te préviens ».
  it('module 1 seul : la ligne du module 2 qui arrive ne promet rien, ses mots exacts', async () => {
    pub.p = null;
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    const { container } = await rendre(FINI_1_SEUL);
    // The place. The module appears on the home of the
    // formation, never on this end page ; same rigour: the exact words.
    expect(espaces(container.querySelector('.fx-miroir-arrive')?.textContent)).toBe(
      "Le module 2 arrive : il apparaîtra dans la formation dès qu'il est disponible.",
    );
  });

  // The end of the LAST published module under the five modules of `TOUS`.
  it('sous les cinq modules, la fin du module 5 : le module 6 arrive, puis Revenir a la formation', async () => {
    pub.p = TOUS;
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    ouMock.mockReturnValue(etat({ module: null }));
    const m5 = [...TOUS][4]!;
    const { container } = render(
      await FinDuModulePage({ params: Promise.resolve({ module: m5 }) }),
    );
    // The place. The module appears on the home of the
    // formation, never on this end page ; same rigour: the exact words.
    expect(espaces(container.querySelector('.fx-miroir-arrive')?.textContent)).toBe(
      "Le module 6 arrive : il apparaîtra dans la formation dès qu'il est disponible.",
    );
    const sortie = screen.getByRole('link', { name: COPY['miroir.retour-formation'] });
    expect(sortie.getAttribute('href')).toBe('/formation');
    expect(screen.queryByRole('link', { name: COPY['miroir.suite'] })).toBeNull();
  });

  // The label and the answer, two lines drawn, one named group for a reader.
  it('la bonne reponse : un groupe nomme par son etiquette pour un lecteur d ecran, l etiquette juste au-dessus', async () => {
    pub.p = null;
    correctionsMock.mockResolvedValue([CORRECTION]);
    miroirMock.mockResolvedValue(MIROIR);
    await rendre(FINI_1_SEUL);
    const groupe = screen.getByRole('group', { name: COPY['carte.test.bonne-reponse'] });
    expect(groupe.textContent).toBe('Option B inventee');
    expect(groupe.previousElementSibling!.textContent).toBe(COPY['carte.test.bonne-reponse']);
  });
});

/**
 * The page itself signs the hour it serves each field, under the exact target
 * its action reads again ; read again by the server before the send (every action revalidates the page, which signs
 * again what is still on screen), the field still sends the hour of the page that first served it. Real tokens, under
 * the fictive secret of vitest.config.ts, read back with `heureAffichage` ; only `Date` is faked, and only while the
 * page is served. Fictive data and fictive user only.
 */
describe('l heure d affichage que la page de fin signe pour chaque champ, donnees fictives', () => {
  /** The member the fake `accesFormation` of this file returns. */
  const MEMBRE = 'u-fictif';
  const T1 = new Date('2026-11-29T10:00:00.000Z');
  const T2 = new Date('2026-11-29T10:04:00.000Z');
  /** The hour the action reads the token: after both, so neither is from the future, and far inside its 30 days. */
  const LU = new Date('2026-11-29T10:06:00.000Z');
  /** Module 1 done, both fields of the mirror to write: his sentence and his letter. */
  const A_ECRIRE = { ...MIROIR, siAlors: null, lettre: 'a-ecrire' } as unknown as Miroir;
  const TEXTE = 'Si invente, alors invente.';
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
  });

  /** Serves the page at T1, then the server reads it again at T2 (what an action's revalidation does), before any send. */
  async function servirPuisRelire(ou: OuEnEst) {
    ouMock.mockReturnValue(ou);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(T1);
      const { container, rerender } = render(await page());
      vi.setSystemTime(T2);
      const relue = await page();
      rerender(relue);
      return { container, relue };
    } finally {
      vi.useRealTimers();
    }
  }
  /** The hour a token carries for this member and this target, read as the action reads it. */
  const heure = (jeton: unknown, cible: string) => heureAffichage(jeton, MEMBRE, cible, LU);
  /** The token the page handed the mirror for one field, in a tree it returned. */
  const jetonDuMiroir = (arbre: unknown, champ: 'siAlors' | 'lettre') =>
    (propsDe(arbre, MiroirDuModule)[0]![champ] as { affichage?: unknown }).affichage;
  const ecrire = (container: HTMLElement, zone: string) => {
    const champ = container.querySelector<HTMLTextAreaElement>(`${zone} textarea`)!;
    fireEvent.change(champ, { target: { value: TEXTE } });
    fireEvent.submit(champ.closest('form')!);
  };

  it('la phrase si alors part avec l heure T1 ou la page l a servie, jamais T2 de sa relecture avant l envoi', async () => {
    correctionsMock.mockResolvedValue([]);
    miroirMock.mockResolvedValue(A_ECRIRE);
    vi.mocked(deposerSiAlorsAction).mockResolvedValue({ ok: true });
    const cible = CIBLES.ecrit(`${m1}.si-alors`, 'si-alors');
    const { container, relue } = await servirPuisRelire(M1_FAIT);
    // Not vacuous: the page read again did sign the field again, at T2.
    expect(heure(jetonDuMiroir(relue, 'siAlors'), cible)).toEqual(T2);
    ecrire(container, '.fx-miroir-si-alors');
    await waitFor(() => expect(deposerSiAlorsAction).toHaveBeenCalledTimes(1));
    const envoi = vi.mocked(deposerSiAlorsAction).mock.calls[0]![0] as { affichage?: unknown };
    expect(heure(envoi.affichage, cible)).toEqual(T1);
    // The token binds its target: no hour for another moment of the same key (a page signing the wrong moment is
    // red at the T1 line above already).
    expect(heure(envoi.affichage, CIBLES.ecrit(`${m1}.si-alors`, 'lettre'))).toBeNull();
    expect(deposerLettreAction).not.toHaveBeenCalled();
  });

  it('la lettre du module 1 part avec l heure T1 ou la page l a servie, jamais T2 de sa relecture avant l envoi', async () => {
    correctionsMock.mockResolvedValue([]);
    miroirMock.mockResolvedValue(A_ECRIRE);
    vi.mocked(deposerLettreAction).mockResolvedValue({ ok: true });
    const cible = CIBLES.ecrit(`${m1}.lettre`, 'lettre');
    const { container, relue } = await servirPuisRelire(M1_FAIT);
    expect(heure(jetonDuMiroir(relue, 'lettre'), cible)).toEqual(T2);
    ecrire(container, '.fx-miroir-lettre');
    await waitFor(() => expect(deposerLettreAction).toHaveBeenCalledTimes(1));
    const envoi = vi.mocked(deposerLettreAction).mock.calls[0]![0] as { affichage?: unknown };
    expect(heure(envoi.affichage, cible)).toEqual(T1);
    expect(heure(envoi.affichage, CIBLES.ecrit(`${m1}.lettre`, 'si-alors'))).toBeNull();
    // Never the token of his sentence: each field carries its own.
    expect(heure(envoi.affichage, CIBLES.ecrit(`${m1}.si-alors`, 'si-alors'))).toBeNull();
    expect(deposerSiAlorsAction).not.toHaveBeenCalled();
  });

  it('le test est suivi sous sa cle quand il l a accepte, jamais sinon', async () => {
    itemsMock.mockResolvedValue([ITEM]);
    const test = etat({ module: m1, etape: 'test-de-notion' });
    const sans = await servirPuisRelire(test);
    expect(propsDe(sans.relue, TestDeNotion)[0]!['suivi']).toBeUndefined();
    ecranSuiviMock.mockResolvedValue(true);
    const avec = await servirPuisRelire(test);
    expect(propsDe(avec.relue, TestDeNotion)[0]!['suivi']).toBe(`${m1}.test-de-notion`);
    ecranSuiviMock.mockReset().mockResolvedValue(false);
  });

  it('la serie du test part avec l heure T1 ou la page l a servie, jamais T2 de sa relecture avant l envoi', async () => {
    itemsMock.mockResolvedValue([ITEM]);
    vi.mocked(tenterTestAction).mockResolvedValue({ ok: true, resultats: [] });
    const cible = CIBLES.test(`${m1}.test-de-notion`);
    const { relue } = await servirPuisRelire(etat({ module: m1, etape: 'test-de-notion' }));
    expect(heure(propsDe(relue, TestDeNotion)[0]!['affichage'], cible)).toEqual(T2);
    // The draft of the test is his own on a shared tab, under a name that is not his id.
    expect(propsDe(relue, TestDeNotion)[0]!['membre']).toMatch(/^[0-9a-f-]{36}$/);
    const option = screen.getByLabelText('Option A inventee');
    fireEvent.click(option);
    fireEvent.click(
      option.closest('fieldset')!.querySelector<HTMLInputElement>('input[value="plutot"]')!,
    );
    // All his answers first: the one screen the test is sent from.
    fireEvent.click(document.querySelector('button.fx-scene-ou')!);
    fireEvent.click(screen.getByRole('button', { name: COPY['test.valider'] }));
    await waitFor(() => expect(tenterTestAction).toHaveBeenCalledTimes(1));
    const envoi = vi.mocked(tenterTestAction).mock.calls[0]![0] as { affichage?: unknown };
    expect(heure(envoi.affichage, cible)).toEqual(T1);
    // The token binds its target: no hour under another screen's target (a page signing it is red at the T1 line
    // above already).
    expect(heure(envoi.affichage, CIBLES.revision(`${m1}.test-de-notion`))).toBeNull();
  });
});
