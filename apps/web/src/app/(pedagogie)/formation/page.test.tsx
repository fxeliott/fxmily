// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BoutonRegarder, LecteurDuModule } from '@/components/pedagogie/affiche-video';
import { ParcoursVue } from '@/components/pedagogie/parcours-vue';
import { LumiereDePlaque, LUMIERE_PLAQUE } from '@/components/pedagogie/plaques';
import { PorteVideo } from '@/components/pedagogie/porte-video';
import { reportError } from '@/lib/observability';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { cleSeance } from '@/lib/pedagogie/evenements';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import { MOMENT_SEANCE } from '@/lib/pedagogie/fin-du-module';
import { CIBLES, heureAffichage } from '@/lib/pedagogie/jeton-affichage';
import { chaineOuverte, moduleParcours, ORDRE, type ModuleId } from '@/lib/pedagogie/parcours';
import { A_APPROUVER as RETOUR } from '@/lib/pedagogie/retour';
import { A_VENIR } from '@/lib/pedagogie/videos-a-venir';
import {
  adresseEpreuve,
  panneauDuModule,
  stationsDuParcours,
  videosPrincipales,
} from '@/lib/pedagogie/vue-parcours';

/**
 * The formation home in its three states (L3-bis, L3-ter, then visuel p8). Before "Commencer": the pile of the
 * covers, the method in five nodes, the path with its true counts, the sentence on who reads outside any named
 * section (MINEUR 3, E13). After it: the module in progress, its poster a REAL control that puts the module's Vimeo
 * player (no dead control, p8 §4.1), its steps with their real state, the next module and the band of seven ; the
 * list of the path only when all is done ("Revoir tes modules"). The risk statement on every state.
 * Fictive user only.
 */
const {
  ouMock,
  actesMock,
  cartesMock,
  questionsMock,
  ouvertureMock,
  avantMock,
  portesMock,
  miroirMock,
  phraseMock,
  textesMock,
  choixMock,
  dejaMock,
  revisionsMock,
  tracesMock,
} = vi.hoisted(() => ({
  // Whether he has ever chosen the tracking ; by default he has, so « Commencer » does what
  // it did, and the tests of the entry set it apart.
  dejaMock: vi.fn(async (_userId: string) => true),
  // A1 (« Tes choix »): his two choices, nothing refused by default ; no review due ; no video trace read back.
  choixMock: vi.fn(async (_userId: string) => ({ revisionsArretees: false, suiviRefuse: false })),
  revisionsMock: vi.fn(
    async (_userId: string, _maintenant: Date): Promise<readonly unknown[]> => [],
  ),
  tracesMock: vi.fn(async (_a: unknown): Promise<unknown[]> => []),
  // The legal texts the page reads for the first field's link ; closed by default.
  textesMock: vi.fn(async () => ({ ouvert: false, ouverteLe: null as Date | null })),
  ouMock: vi.fn(),
  /** The steps done of each module, as the journal gives them ; none by default. */
  actesMock: vi.fn(() => ({}) as Record<string, unknown>),
  cartesMock: vi.fn(),
  questionsMock: vi.fn(),
  ouvertureMock: vi.fn(),
  avantMock: vi.fn(),
  portesMock: vi.fn(),
  miroirMock: vi.fn(),
  phraseMock: vi.fn(),
}));
// His sentence of the module before, read only when his return is due ; never the real base here.
vi.mock('@/lib/pedagogie/fin-du-module', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pedagogie/fin-du-module')>()),
  phraseARelire: phraseMock,
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
  formationPermise: async () => ({ userId: 'u-fictif' }),
  lireTextesLegaux: () => textesMock(),
}));
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: async () => ({ journal: [] }),
  ouEnEst: ouMock,
  faitsDepuisJournal: () => ({ sousUnites: new Set<string>(), actes: actesMock() }),
}));
// The page reads the served cards when the card step is open or done ; never the real base here.
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: cartesMock }));
vi.mock('@/lib/pedagogie/controle-lecture', () => ({ lireLigneDuree: vi.fn(async () => null) }));
// L4C-1 and L4C-3: the bank of the video gate and the opening, fictive here ; an empty bank and no opening by default.
vi.mock('@/lib/pedagogie/banques', () => ({ questionsDeVisionnage: questionsMock }));
vi.mock('@/lib/pedagogie/ouverture', () => ({
  OUVERTURE_VIDE: { objectifs: [], citation: null, avant: null },
  ouvertureDuModule: ouvertureMock,
  avantDejaRange: avantMock,
  objectifsPortes: portesMock,
  questionDuMiroir: miroirMock,
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  commencerFormationAction: vi.fn(),
  declarerVisionnageAction: vi.fn(),
  deposerQuestionLibreAction: vi.fn(),
  deposerAutoEvaluationAction: vi.fn(),
  deposerSeanceAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// The canvas as the real one renders it, its settings written out so a test reads what the page asked for. Like the
// real one, it keeps the settings of its first render (the real one reads them once, into a ref): only a new canvas,
// mounted again, shows new settings.
vi.mock('@/components/pedagogie/lumiere-vivante', async () => {
  const { createElement, useState } = await import('react');
  return {
    LumiereVivante: ({ reglages, className }: { reglages?: object; className?: string }) => {
      const [premiers] = useState(() => reglages ?? {});
      return createElement('canvas', {
        className: className ? `fx-lumiere ${className}` : 'fx-lumiere',
        'aria-hidden': 'true',
        'data-reglages': JSON.stringify(premiers),
      });
    },
  };
});
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
// Section 9 with the sentence the return waits for (retour.ts), as if it were already said there.
vi.mock('@/lib/legal/preavis-formation', async (importOriginal) => {
  const vrai = await importOriginal<typeof import('@/lib/legal/preavis-formation')>();
  const dite = { lead: '', text: 'quand tu rouvres la formation' };
  return { ...vrai, PRIVACY_SECTION_9: [...vrai.PRIVACY_SECTION_9, dite] };
});
// The page reads his choices, the reviews due and, for the resume of the video, his video traces ; never the real
// base here. « Tes choix » and « À revoir » are judged in their own tests: here, where each one sits.
vi.mock('@/lib/db', () => ({ db: { learningTrace: { findMany: tracesMock } } }));
// His gains for the block « Ton niveau » ; by default the read fails, so the block is absent (its tests set them).
const gainsMock = vi.hoisted(() =>
  vi.fn(async (): Promise<{ cle: string; gagneLe: Date }[]> => {
    throw new Error('lecture-fictive');
  }),
);
vi.mock('@/lib/pedagogie/maitrises-lecture', () => ({ lireGains: gainsMock }));
vi.mock('@/lib/pedagogie/changer-preference', () => ({
  lireChoix: choixMock,
  suiviDe: async (_u: string, c: { suiviRefuse: boolean }) => (c.suiviRefuse ? 0 : 1),
  suiviDejaChoisi: dejaMock,
}));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({ lireRevisionsDues: revisionsMock }));
// The before-test of the module ; none by default (its tests set one), never the real base here.
const avantTestMock = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<unknown> => null));
vi.mock('@/lib/pedagogie/avant-test', () => ({
  avantTestAPoser: avantTestMock,
  lireAvantApres: vi.fn(async () => []),
}));
/** The line that says the owner answered: nothing drawn, as the setting off, until a test hands one. */
const eliottMock = vi.hoisted(() => vi.fn(async (_: unknown): Promise<unknown> => null));
vi.mock('@/components/pedagogie/reponse-eliott', () => ({ ReponseEliottAccueil: eliottMock }));
/** The exam that comes back the day after ; none by default. */
const revientMock = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<unknown> => null));
vi.mock('@/lib/pedagogie/epreuve/questions', () => ({ epreuveQuiRevient: revientMock }));
/** « J'ai dit non »: nothing drawn, as the setting off, until a test hands a block. */
const refusMock = vi.hoisted(() => vi.fn(async (_: unknown): Promise<unknown> => null));
vi.mock('@/components/pedagogie/refus', () => ({ RefusAccueil: refusMock }));
vi.mock('@/app/(pedagogie)/formation/avant-test-actions', () => ({
  deposerAvantTestAction: vi.fn(),
}));
vi.mock('@/components/pedagogie/tes-choix', async () => {
  const { createElement } = await import('react');
  return {
    TesChoix: ({ choix }: { choix: { suiviRefuse: boolean } }) =>
      createElement('section', { 'data-tes-choix': String(choix.suiviRefuse) }),
  };
});
vi.mock('@/components/pedagogie/bloc-a-revoir', async () => {
  const { createElement } = await import('react');
  return {
    BlocARevoir: ({ userId, sinon }: { userId: string; sinon?: ReactNode }) =>
      createElement('section', { 'data-bloc-a-revoir': userId }, sinon),
  };
});

import {
  commencerFormationAction,
  declarerVisionnageAction,
  deposerAutoEvaluationAction,
  deposerQuestionLibreAction,
  deposerSeanceAction,
} from '@/app/(pedagogie)/formation/actions';
import { deposerAvantTestAction } from '@/app/(pedagogie)/formation/avant-test-actions';

import { MODULE_PRATIQUE } from '@/lib/pedagogie/pratique/pratique';

import FormationPage from './page';
import { TOUS } from '@/lib/pedagogie/tous-publies.test-aide';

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

/** The served cards of a module, by their fictive names, the shape `cartesServies` returns. */
const servies = (noms: readonly string[]) =>
  noms.map((carte) => ({ lecon: { carte }, hash: 'h-fictif' }));

type Ouverture = {
  objectifs: readonly string[];
  citation: { parole: string; videoId: string; temps: string } | null;
  avant: { questionKey: string; enonce: string; enonceVu: string } | null;
};
const SANS_OUVERTURE: Ouverture = { objectifs: [], citation: null, avant: null };

async function rendre(
  ou: OuEnEst,
  noms: readonly string[] = [],
  {
    questions = [],
    ouverture = SANS_OUVERTURE,
    avantRange = false,
    portes = [],
    apres = null,
  }: {
    questions?: readonly { id: string; enonce: string; options: readonly string[] }[];
    ouverture?: Ouverture;
    avantRange?: boolean;
    portes?: readonly { id: string; contenu: string }[];
    apres?: Ouverture['avant'];
  } = {},
) {
  ouMock.mockReturnValue(ou);
  cartesMock.mockResolvedValue(servies(noms));
  questionsMock.mockResolvedValue(questions);
  ouvertureMock.mockReturnValue(ouverture);
  avantMock.mockResolvedValue(avantRange);
  portesMock.mockReturnValue(portes);
  miroirMock.mockReturnValue(apres);
  return render(await FormationPage());
}

// Written for five open modules, these tests read the publication of `TOUS`
// (tous-publies.test-aide.ts) through the mock of parcours ; `pub.p = null` gives back the single source.
const pub = vi.hoisted(() => ({ p: null as ReadonlySet<string> | null }));
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...vrai,
    get PUBLICATION() {
      return pub.p ?? vrai.PUBLICATION;
    },
  };
});
pub.p = TOUS;

/** « Regarder la vidéo » among the gestures, « Revoir la vidéo » among the quiet links: one button, in the first view. */
const boutonDeLaColonne = (nom: string = COPY['lecteur.regarder']) =>
  within(document.querySelector<HTMLElement>('.fx-ligne-vue:not([id])') ?? document.body).getByRole(
    'button',
    { name: nom },
  );

/** A sheet of the page: its content is there, closed until his touch (jsdom gives a closed popover no role). */
const feuille = (id: string) => document.getElementById(id)!;
const FERMEE = { hidden: true } as const;
/** « Ton parcours », opened by its address ; its seven modules. */
const parcoursDe = (c: ParentNode = document) => c.querySelector<HTMLElement>('#ton-parcours')!;
const stationsDe = (c: ParentNode = document) => [
  ...parcoursDe(c).querySelectorAll<HTMLElement>('.fx-ligne-station'),
];
/** The one gesture of the first view. */
const gestes = (c: ParentNode) => c.querySelector('.fx-ligne-vue:not([id]) .fx-ligne-gestes')!;

describe('Tes choix, A revoir et le suivi, donnees fictives', () => {
  /** True when `a` comes before `b` in the document. */
  const avant = (a: Node, b: Node) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const commencer = () =>
    screen.getByRole<HTMLButtonElement>('button', { name: COPY['entree.commencer'] });
  const avecVideo = chaineOuverte().find((m) => moduleParcours(m.id).videos.length > 0)!;
  const enCours = () => etat({ module: avecVideo.id, etape: avecVideo.etapes[0]!.type });

  it('la ligne d Eliott : lue pour ce membre, en tete de chaque etat de l accueil', async () => {
    for (const ou of [etat({ entreeVue: false }), enCours()]) {
      eliottMock.mockResolvedValueOnce(<p id="ligne-fictive">Ligne fictive</p>);
      const { container, unmount } = await rendre(ou);
      expect(eliottMock).toHaveBeenLastCalledWith({ userId: expect.any(String) });
      expect(container.querySelector('main')?.firstElementChild?.id).toBe('ligne-fictive');
      unmount();
    }
  });

  it('« J ai dit non » : une seule place, sous le module en cours ou sous la tete quand tout est fait', async () => {
    refusMock.mockClear();
    refusMock.mockResolvedValue(<p id="refus-fictif">Bloc fictif</p>);
    try {
      const avant = await rendre(etat({ entreeVue: false }));
      expect(refusMock).not.toHaveBeenCalled();
      expect(avant.container.querySelector('#refus-fictif')).toBeNull();
      avant.unmount();
      for (const [ou, dessus] of [
        [enCours(), 'fx-ligne-module'],
        [etat({ entreeVue: true }), 'fx-ligne'],
      ] as const) {
        const { container, unmount } = await rendre(ou);
        expect(refusMock).toHaveBeenLastCalledWith({ userId: expect.any(String) });
        const blocs = container.querySelectorAll('#refus-fictif');
        expect(blocs).toHaveLength(1);
        expect(blocs[0]!.previousElementSibling?.className).toContain(dessus);
        unmount();
      }
    } finally {
      refusMock.mockResolvedValue(null);
    }
  });

  // The sentence on who reads, the link and « Tes choix » left the entry for the screen
  // « Avant de commencer », whose own test shows them there before any answer ; here, none is left on the entry.
  it('entree : ni la phrase qui lit, ni le lien, ni Tes choix, meme textes ouverts', async () => {
    textesMock.mockResolvedValueOnce({ ouvert: true, ouverteLe: null });
    const { container } = await rendre(etat({ entreeVue: false }));
    expect(commencer()).toBeTruthy();
    expect(screen.queryByText(COPY['qui-lit.phrase'])).toBeNull();
    expect(screen.queryByRole('link', { name: COPY['ouverture.avant.garde-lien'] })).toBeNull();
    const blocs = '[data-tes-choix], p.fx-qui-lit, p.fx-choix-garde, section.fx-choix';
    expect(container.querySelectorAll(blocs)).toHaveLength(0);
  });

  it('entree, aucun choix de suivi : Commencer est un lien vers l ecran Avant de commencer, rien n est ecrit', async () => {
    dejaMock.mockResolvedValueOnce(false);
    vi.mocked(commencerFormationAction).mockClear();
    const { container } = await rendre(etat({ entreeVue: false }));
    const lien = gestes(container).querySelector('.fx-btn')!;
    expect([lien.tagName, lien.textContent]).toEqual(['A', COPY['entree.commencer']]);
    // The path has the same gesture, to the same place: no other link of the page says « Commencer ».
    const tous = screen.getAllByRole('link', { name: COPY['entree.commencer'] });
    expect(tous.map((a) => a.getAttribute('href'))).toEqual([
      '/formation/avant-de-commencer',
      '/formation/avant-de-commencer',
    ]);
    expect(tous[0]).toBe(lien);
    expect(container.querySelector('form')).toBeNull();
    expect(commencerFormationAction).not.toHaveBeenCalled();
  });

  it('entree, suivi deja choisi : Commencer reste le geste d aujourd hui, sans lien vers l ecran', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    expect(gestes(container).querySelector('.fx-btn')).toBe(commencer());
    expect(commencer().form!.hasAttribute('data-fx-garde')).toBe(true);
    expect(container.querySelector('a[href="/formation/avant-de-commencer"]')).toBeNull();
  });

  it('entree : aucun envoi ne part avant un toucher sur Commencer', async () => {
    vi.mocked(commencerFormationAction).mockClear();
    revisionsMock.mockClear();
    tracesMock.mockClear();
    await rendre(etat({ entreeVue: false }));
    expect(commencer()).toBeTruthy();
    expect(commencerFormationAction).not.toHaveBeenCalled();
    expect(revisionsMock).not.toHaveBeenCalled();
    expect(tracesMock).not.toHaveBeenCalled();
  });

  it('Tes choix dans sa feuille, une fois, a une touche du module en cours et de l ecran tout fait ; le risque dans la sienne', async () => {
    choixMock.mockClear();
    for (const ou of [enCours(), etat({ module: null })]) {
      const { container } = await rendre(ou);
      const choix = container.querySelectorAll('[data-tes-choix]');
      expect(choix).toHaveLength(1);
      expect(choix[0]!.closest('[popover]')).toBe(feuille('feuille-choix'));
      const ouvre = [...container.querySelectorAll('[popovertarget="feuille-choix"]')];
      expect(ouvre.map((b) => b.textContent)).toContain(COPY['choix.titre']);
      // Its first sentence stays in sight in every view, and opens the whole of it.
      const vues = [...container.querySelectorAll('.fx-ligne-vue')];
      expect(vues).toHaveLength(2);
      for (const v of vues) {
        const risque = v.querySelector('.fx-ligne-risque')!;
        expect(risque.getAttribute('popovertarget')).toBe('feuille-risque');
        expect(COPY['entree.risque.texte'].startsWith(risque.textContent!)).toBe(true);
        expect(risque.textContent).toMatch(/\.$/);
      }
      expect(feuille('feuille-risque').textContent).toContain(COPY['entree.risque.texte']);
      cleanup();
    }
    expect(choixMock).toHaveBeenCalledTimes(2);
  });

  it('A revoir sous le module en cours et une fois tout fait, jamais a l entree ; un seul calcul des revisions, celui du bloc', async () => {
    revisionsMock.mockClear();
    const { container } = await rendre(enCours());
    const bloc = container.querySelector('[data-bloc-a-revoir]')!;
    expect(bloc).not.toBeNull();
    expect(avant(bloc, container.querySelector('[data-tes-choix]')!)).toBe(true);
    cleanup();
    // Between two modules his reviews are all he has to do: they go on there, unless he stopped them.
    const blocs = async (ou: OuEnEst) =>
      (await rendre(ou)).container.querySelectorAll('[data-bloc-a-revoir="u-fictif"]').length;
    expect(await blocs(etat({ module: null }))).toBe(1);
    cleanup();
    choixMock.mockResolvedValueOnce({ revisionsArretees: true, suiviRefuse: false });
    expect(await blocs(etat({ module: null }))).toBe(0);
    cleanup();
    expect(await blocs(etat({ entreeVue: false }))).toBe(0);
    cleanup();
    // The block (its own test: absent with no question due) is the one computation of a load ; the page, never.
    expect(revisionsMock).not.toHaveBeenCalled();
  });

  it('Ton niveau : absent avant le debut, et ses gains ne sont pas lus', async () => {
    gainsMock.mockClear();
    const { container } = await rendre(etat({ entreeVue: false }));
    expect(container.querySelector('.fx-mt-entree')).toBeNull();
    expect(container.textContent).not.toContain(COPY['maitrises.entree.lien']);
    expect(gainsMock).not.toHaveBeenCalled();
  });

  it('Ton niveau : sous le module en cours et sur l ecran tout fait, une fois, son nom, la prochaine etape, son lien, avant Tes choix', async () => {
    for (const ou of [enCours(), etat({ module: null })]) {
      gainsMock.mockResolvedValueOnce([
        { cle: 'palier:le-cadre:1', gagneLe: new Date('2026-12-01T10:00:00Z') },
        { cle: 'palier:la-preparation:1', gagneLe: new Date('2026-12-02T10:00:00Z') },
        { cle: 'niveau:installe', gagneLe: new Date('2026-12-02T10:00:00Z') },
      ]);
      const { container } = await rendre(ou);
      const blocs = container.querySelectorAll('.fx-mt-entree');
      expect(blocs).toHaveLength(1);
      const bloc = blocs[0]!;
      expect(bloc.textContent).toContain(COPY['maitrises.niveau.installe']);
      expect(bloc.textContent).toContain(COPY['maitrises.niveau.lecteur-de-marche']);
      expect(bloc.querySelector('a')!.getAttribute('href')).toBe('/formation/maitrises');
      expect(avant(bloc, container.querySelector('[data-tes-choix]')!)).toBe(true);
      cleanup();
    }
  });

  it('Ton niveau : aucun gain, Pas encore de niveau ; une lecture ratee, aucun bloc et la page reste', async () => {
    gainsMock.mockResolvedValueOnce([]);
    const { container } = await rendre(enCours());
    expect(container.querySelector('.fx-mt-entree')!.textContent).toContain(
      COPY['maitrises.niveau.aucun'],
    );
    cleanup();
    const { container: c } = await rendre(enCours());
    expect(c.querySelector('.fx-mt-entree')).toBeNull();
    expect(c.querySelector('h1')).not.toBeNull();
  });

  it('revisions arretees : la liste des revisions n est pas lue, aucun bloc', async () => {
    revisionsMock.mockClear();
    choixMock.mockResolvedValueOnce({ revisionsArretees: true, suiviRefuse: false });
    const { container } = await rendre(enCours());
    expect(revisionsMock).not.toHaveBeenCalled();
    expect(container.querySelector('[data-bloc-a-revoir]')).toBeNull();
  });

  it('A revoir : la page, qui est la porte, donne au bloc le userId lu a sa porte', async () => {
    const { container } = await rendre(enCours());
    expect(
      container.querySelector('[data-bloc-a-revoir]')!.getAttribute('data-bloc-a-revoir'),
    ).toBe('u-fictif');
  });

  it('suivi refuse : l ecran du module recoit suivi false, aucune reprise lue ; accepte : lue', async () => {
    tracesMock.mockClear();
    choixMock.mockResolvedValueOnce({ revisionsArretees: false, suiviRefuse: true });
    const { container } = await rendre(enCours());
    expect(tracesMock).not.toHaveBeenCalled();
    expect(container.querySelector('[data-tes-choix]')!.getAttribute('data-tes-choix')).toBe(
      'true',
    );
    cleanup();
    await rendre(enCours());
    expect(tracesMock).toHaveBeenCalledTimes(1);
  });

  it('reprises : la lecture des traces video ne prend que celles du membre (son userId)', async () => {
    tracesMock.mockClear();
    await rendre(enCours());
    expect(tracesMock).toHaveBeenCalledTimes(1);
    expect(tracesMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ userId: 'u-fictif', kind: 'video' }),
      }),
    );
  });
});

describe('ecrans des etapes 3 et 4, donnees fictives', () => {
  const id: ModuleId = 'independance-education';
  const PORTES = [
    { id: `${id}.objectif-fictif-a`, contenu: 'Objectif invente A' },
    { id: `${id}.objectif-fictif-b`, contenu: 'Objectif invente B' },
  ];
  const APRES = {
    questionKey: `${id}.question-fictive`,
    enonce: 'Apres inventee ?',
    enonceVu: 'f'.repeat(64),
  };
  const NOMS = ['carte-fictive-a', 'carte-fictive-b'];
  // Each case counts its own reads: the calls of the case before are cleared, the implementations stay.
  afterEach(() => vi.clearAllMocks());

  /** The open step as the sheet of the module says it: over its own screen, so it is no link (the sheet would stay open). */
  const etapeOuverte = () => {
    const lignes = feuille('feuille-module').querySelectorAll('.fx-etape[data-etat="ouverte"]');
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.querySelector('a')).toBeNull();
    return lignes[0]!.textContent;
  };

  it('etape 3 ouverte : son ecran, un groupe par objectif porte ; sa ligne d etape la dit, sans lien vers la page sous la feuille', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'auto-evaluation' }), NOMS, {
      portes: PORTES,
    });
    const ecran = container.querySelector('#etape-auto-evaluation')!;
    expect(ecran).not.toBeNull();
    expect(within(ecran as HTMLElement).getAllByRole('group')).toHaveLength(2);
    expect(etapeOuverte()).toContain(COPY['etape.type.auto-evaluation']);
    expect(portesMock).toHaveBeenCalledWith(
      id,
      servies(NOMS).map((c) => c.lecon),
    );
    expect(miroirMock).not.toHaveBeenCalled();
  });

  it('etape 3 ouverte sans objectif porte : ni ecran ni lien (aucun controle mort)', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'auto-evaluation' }), NOMS);
    expect(container.querySelector('#etape-auto-evaluation')).toBeNull();
    expect(container.querySelector('a[href^="#etape-"]')).toBeNull();
  });

  it('etape 4 ouverte : la question apres servie, sa ligne d etape la dit, sans lien ; l etape 3 faite n a plus d ecran', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'question-libre' }), NOMS, {
      portes: PORTES,
      apres: APRES,
    });
    expect(miroirMock).toHaveBeenCalledWith(
      id,
      servies(NOMS).map((c) => c.lecon),
      'apres',
    );
    const ecran = container.querySelector('#etape-question-libre')!;
    expect(within(ecran as HTMLElement).getByText('Apres inventee ?')).toBeTruthy();
    expect(etapeOuverte()).toContain(COPY['etape.type.question-libre']);
    expect(container.querySelector('#etape-auto-evaluation')).toBeNull();
    expect(portesMock).not.toHaveBeenCalled();
  });

  it('aucun controle mort, feuille ouverte : a chaque etape de chaque module, aucun lien d une feuille ne vise la page sous elle', async () => {
    for (const m of chaineOuverte())
      for (const { type } of m.etapes) {
        const { container } = await rendre(etat({ module: m.id, etape: type }), NOMS, {
          portes: PORTES,
          apres: APRES,
        });
        const liens = [...container.querySelectorAll('[popover] a')].map((a) =>
          a.getAttribute('href'),
        );
        expect([m.id, type, liens.filter((h) => !h?.startsWith('/'))]).toEqual([m.id, type, []]);
        // The gesture itself is on the screen under the sheet.
        if (type === 'auto-evaluation' || type === 'question-libre')
          expect([type, !!container.querySelector(`.fx-ligne-vue #etape-${type}`)]).toEqual([
            type,
            true,
          ]);
        cleanup();
      }
  });

  it('les cartes en cours : ni l un ni l autre ecran, ni lu', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'carte' }), NOMS, {
      portes: PORTES,
      apres: APRES,
    });
    expect(container.querySelector('#etape-auto-evaluation, #etape-question-libre')).toBeNull();
    expect(portesMock).not.toHaveBeenCalled();
    expect(miroirMock).not.toHaveBeenCalled();
  });
});

/**
 * In Next, an action that revalidates hands back the new tree of the page in the same
 * response as its result. Each case replays that order: the mocked action re-renders the page from the state its write
 * leaves (the step done, or the answer stored) BEFORE it returns, as the router applies the revalidated tree, then
 * resolves. Fictive data only.
 */
describe('un ecran garde son issue apres son propre envoi, malgre la revalidation', () => {
  const id: ModuleId = 'independance-education';
  const NOMS = ['carte-fictive-a', 'carte-fictive-b'];
  const QUESTION = {
    questionKey: `${id}.question-fictive`,
    enonce: 'Question inventee ?',
    enonceVu: 'f'.repeat(64),
  };
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });
  const ecrire = (texte: string) => {
    const zone = screen.getByRole('textbox');
    fireEvent.change(zone, { target: { value: texte } });
    fireEvent.submit(zone.closest('form')!);
  };

  it('question apres rangee avec un niveau de crise : l aide reste, puis Continuer laisse la page telle que servie', async () => {
    const { container, rerender } = await rendre(
      etat({ module: id, etape: 'question-libre' }),
      NOMS,
      { apres: QUESTION },
    );
    vi.mocked(deposerQuestionLibreAction).mockImplementation(async () => {
      ouMock.mockReturnValue(etat({ module: id, etape: 'test-de-notion' }));
      rerender(await FormationPage());
      return { ok: true, crisisLevel: 'high' };
    });
    ecrire('Texte invente pour ce banc.');
    await waitFor(() =>
      expect(container.querySelector('#etape-question-libre .fx-aide')).not.toBeNull(),
    );
    const continuer = screen.getByRole('button', { name: COPY['etape.continuer'] });
    continuer.focus();
    fireEvent.click(continuer);
    expect(container.querySelector('#etape-question-libre')).toBeNull();
    // The button left with its screen ; the focus goes to the title of the page, never the body.
    await waitFor(() => expect(document.activeElement?.id).toBe('module-en-cours-titre'));
  });

  it('un envoi refuse ne retient pas l ecran ; la page montre ce que le serveur sert', async () => {
    const { container, rerender } = await rendre(
      etat({ module: id, etape: 'question-libre' }),
      NOMS,
      { apres: QUESTION },
    );
    vi.mocked(deposerQuestionLibreAction).mockImplementation(async () => {
      ouMock.mockReturnValue(etat({ module: id, etape: 'test-de-notion' }));
      rerender(await FormationPage());
      return { ok: false, error: 'unknown' };
    });
    ecrire('Texte invente pour ce banc.');
    await waitFor(() => expect(container.querySelector('#etape-question-libre')).toBeNull());
  });

  it('auto-evaluation rangee : sa ligne garde le focus et Continuer reste, puis il rend la page servie', async () => {
    const portes = [{ id: `${id}.objectif-fictif-a`, contenu: 'Objectif invente A' }];
    const { container, rerender } = await rendre(
      etat({ module: id, etape: 'auto-evaluation' }),
      NOMS,
      { portes, apres: QUESTION },
    );
    vi.mocked(deposerAutoEvaluationAction).mockImplementation(async () => {
      ouMock.mockReturnValue(etat({ module: id, etape: 'question-libre' }));
      rerender(await FormationPage());
      return { ok: true };
    });
    fireEvent.click(screen.getByRole('radio', { name: COPY['carte.auto-eval.je-sais-le-faire'] }));
    fireEvent.click(screen.getByRole('button', { name: COPY['auto-evaluation.ranger'] }));
    const ligne = await screen.findByText(COPY['auto-evaluation.rangee']);
    await waitFor(() => expect(document.activeElement).toBe(ligne));
    expect(container.querySelector('#etape-question-libre')).not.toBeNull();
    const continuer = screen.getByRole('button', { name: COPY['etape.continuer'] });
    continuer.focus();
    fireEvent.click(continuer);
    expect(container.querySelector('#etape-auto-evaluation')).toBeNull();
    expect(container.querySelector('#etape-question-libre')).not.toBeNull();
    // Never on the body after « Continuer ».
    await waitFor(() => expect(document.activeElement?.id).toBe('module-en-cours-titre'));
  });

  it.each([
    ['avec son objectif', ['objectif invente pour ce banc']],
    ['sans objectif ni phrase', []],
  ])(
    'question avant rangee avec un niveau de crise, ouverture %s : l aide reste quand la page ne la pose plus',
    async (_cas, objectifs) => {
      const { container, rerender } = await rendre(etat({ module: id, etape: 'video' }), [], {
        ouverture: { objectifs, citation: null, avant: QUESTION },
      });
      vi.mocked(deposerQuestionLibreAction).mockImplementation(async () => {
        avantMock.mockResolvedValue(true);
        rerender(await FormationPage());
        return { ok: true, crisisLevel: 'high' };
      });
      ecrire('Texte invente pour ce banc.');
      await waitFor(() =>
        expect(container.querySelector('.fx-ouverture-avant .fx-aide')).not.toBeNull(),
      );
      expect(avantMock).toHaveBeenCalledTimes(2);
    },
  );

  /** A5 (B4 n.2: four buttons stacked, two filled blues): the filled buttons of the column of the one call. */
  const pleins = (racine: ParentNode) => [
    ...racine.querySelectorAll<HTMLButtonElement>('.fx-module-action .fx-btn:not(.fx-btn-calme)'),
  ];
  const regarder = () => boutonDeLaColonne();
  const AVEC_QUESTION: Ouverture = {
    objectifs: ['objectif invente pour ce banc'],
    citation: null,
    avant: QUESTION,
  };

  it.each(['rangee', 'passee'] as const)(
    'A5 : question avant ouverte, son bouton seul plein et Regarder present mais discret ; %s, Regarder seul plein',
    async (issue) => {
      const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
        ouverture: AVEC_QUESTION,
      });
      expect(pleins(container).map((b) => !!b.closest('.fx-ouverture-avant form'))).toEqual([true]);
      expect(regarder().classList.contains('fx-btn-calme')).toBe(true);
      if (issue === 'rangee') {
        // The page is not served again here: the column changes on the screen's own signal, before any new tree.
        vi.mocked(deposerQuestionLibreAction).mockResolvedValue({ ok: true, crisisLevel: 'high' });
        ecrire('Texte invente pour ce banc.');
        await waitFor(() => expect(regarder().classList.contains('fx-btn-calme')).toBe(false));
      } else {
        fireEvent.click(screen.getByRole('button', { name: COPY['ouverture.avant.passer'] }));
        // « Passer », then the line that replaced it takes the focus, as before A5.
        const ligne = await screen.findByText(COPY['ouverture.avant.passee'], brut);
        await waitFor(() => expect(document.activeElement).toBe(ligne));
      }
      expect(pleins(container)).toEqual([regarder()]);
    },
  );

  it('a l ouverture, un seul .fx-btn sans .fx-btn-calme dans .fx-module-action, avec ou sans question avant', async () => {
    const cas: readonly [string, Ouverture, boolean, string | null][] = [
      ['question posee', AVEC_QUESTION, false, '.fx-ouverture-avant form'],
      ['sans question', { ...AVEC_QUESTION, avant: null }, false, null],
      ['question deja rangee', AVEC_QUESTION, true, null],
      ['rien a l ouverture', SANS_OUVERTURE, false, null],
    ];
    for (const [nom, ouverture, avantRange, sien] of cas) {
      const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
        ouverture,
        avantRange,
      });
      const fort = pleins(container);
      expect([nom, fort.length]).toEqual([nom, 1]);
      // Nothing to answer first: the one filled button is « Regarder la vidéo », from the server's first render.
      expect([nom, sien ? !!fort[0]?.closest(sien) : fort[0] === regarder()]).toEqual([nom, true]);
      cleanup();
    }
  });

  it('l ordre du code est celui de la lecture et de Tab : le fil, la ligne, le titre, le geste, le parcours, les feuilles', async () => {
    const parties = (racine: ParentNode) =>
      [
        '.fx-ligne-fil',
        '[role="slider"]',
        'h1',
        '.fx-module-action',
        '#ton-parcours',
        '.fx-etapes',
      ].map((s) => racine.querySelector(s));
    const enOrdre = (els: readonly (Element | null)[]) =>
      els.every(
        (e, i) =>
          e !== null &&
          (i === 0 ||
            (els[i - 1]!.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0),
      );
    const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
      ouverture: AVEC_QUESTION,
    });
    expect(enOrdre(parties(container))).toBe(true);
    expect(enOrdre(parties(container).reverse())).toBe(false);
  });

  /**
   * ONE strong action at each state, for the whole screen.
   * The filled button is the first of this list on the screen: the gate waiting for its answer (« Valider ») or just
   * validated (« Continuer ») ; else the question before the video while it is open (« J'ai répondu ») ; else
   * « Regarder la vidéo ». Every state is walked, the gate rendered WITH its questions (the empty bank of `rendre` hid
   * the defect), then the server's own HTML, rendered to a string, at each state it can serve without a script.
   */
  it('a chaque etat de l entree du module, un seul bouton plein pour tout l ecran, celui de la regle 1', async () => {
    // While the video plays nothing presses him ; left on the way, it is still the next gesture ; the video seen, the
    // open step of another page has its filled link « Continuer » ; a state the list names nothing for carries the
    // mark A TRANCHER, the only rows that may wait for no filled button.
    // The four states with no filled button are pinned ZERO VOULU with their reason ;
    // further states are added with the real served cards, and after each « Continuer » ; the server's HTML has three
    // more states.
    // The calm of `.fx-btn-calme`, read in the sheet (as A6 does for the mirror): every rule with its very declarations
    // calms the buttons it matches. jsdom applies no sheet: a selector a button matches is the rule that applies to it.
    const regles = [
      ...readFileSync(path.join(import.meta.dirname, '..', 'formation.css'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .matchAll(/([^{}]+)\{([^{}]*)\}/g),
    ].map((m) => ({ prelude: m[1]!.trim(), corps: m[2]!.replace(/\s+/g, ' ').trim() }));
    const calme = regles.find((r) => r.prelude === '[data-formation] .fx-btn.fx-btn-calme')!;
    const CALMES = regles
      .filter((r) => r.corps === calme.corps)
      .flatMap((r) => r.prelude.split(/,(?![^(]*\))/))
      .map((s) => s.trim().replace(/^\[data-formation\]\s+/, ''));
    // The room stands over the page (salle-avant.tsx): what is on the screen is the room, its filled button its own.
    const pleinsDe = (racine: ParentNode) => {
      const salle = racine.querySelector('.fx-av');
      if (salle)
        return [...salle.querySelectorAll('.fx-scene-principal')]
          .filter((b) => !b.closest('[hidden]'))
          .map((b) => b.textContent!.trim());
      return [...racine.querySelectorAll('.fx-btn')]
        .filter((b) => !CALMES.some((s) => b.matches(s)))
        .map(
          (b) =>
            `${b.closest('.fx-seance') ? 'seance : ' : ''}${b.tagName === 'A' ? 'lien : ' : ''}${b.textContent?.trim()}`,
        );
    };
    const QUESTIONS = [
      { id: 'q-fictive-1', enonce: 'Enonce invente ?', options: ['Option inventee A', 'Option B'] },
    ];
    const tel = { normalizer: (s: string) => s };
    // A click sends by « Certain ».
    const VALIDER = COPY['certitude.certain'];
    const REESSAYER = COPY['carte.question.reessayer'];
    const FERMER = COPY['scene.loin.fermer'];
    const CONTINUER = COPY['etape.continuer'];
    const REPONDU = COPY['carte.question.repondre'];
    const REGARDER = COPY['lecteur.regarder'];
    const DECLARER = COPY['visionnage.declarer'];
    const RECHARGER = COPY['carte.question.recharger'];
    const SANS_AVANT: Ouverture = { ...AVEC_QUESTION, avant: null };
    const SEANCE = etat({ module: id, seance: true });
    phraseMock.mockResolvedValue('Si phrase inventee, alors inventee.');
    const bouton = (nom: string) => {
      const salle = document.querySelector<HTMLElement>('.fx-av');
      if (salle) return within(salle).getAllByRole('button', { name: nom }).at(-1)!;
      return /^Re(?:garder|voir) la /.test(nom)
        ? boutonDeLaColonne(nom)
        : screen.getByRole('button', { name: nom });
    };
    /** His answer ticked without his hand, then « Continuer » leads to how sure he is. */
    const repondre = () => {
      fireEvent.click(screen.getByLabelText('Option inventee A'));
      fireEvent.click(bouton(COPY['etape.continuer']));
      fireEvent.click(bouton(VALIDER));
    };
    const vus: [string, string[]][] = [];
    const voulus: [string, string[]][] = [];
    const noter = (nom: string, racine: ParentNode, voulu: readonly string[]) => {
      vus.push([nom, pleinsDe(racine)]);
      voulus.push([nom, [...voulu]]);
    };
    // The rule of one strong action, written from its statement, never from the code.
    const regle = (q: string, p: string, lecture: boolean) =>
      p === 'ouverte' || (p === 'fermee' && lecture)
        ? []
        : p === 'echec'
          ? [REESSAYER]
          : p === 'validee'
            ? [CONTINUER]
            : [q === 'ouverte' ? REPONDU : REGARDER];
    // The video not seen: the question (none, open, answered or set aside on the screen) x the gate (closed, open,
    // failed, validated: one part of two, the page still serving it) x the video playing or not. None is impossible.
    for (const q of ['absente', 'ouverte', 'rangee', 'passee'] as const)
      for (const p of ['fermee', 'ouverte', 'echec', 'validee'] as const)
        for (const lecture of [false, true]) {
          const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
            questions: QUESTIONS,
            ouverture: q === 'absente' ? SANS_AVANT : AVEC_QUESTION,
          });
          if (q === 'rangee') {
            vi.mocked(deposerQuestionLibreAction).mockResolvedValue({
              ok: true,
              crisisLevel: 'high',
            });
            ecrire('Texte invente pour ce banc.');
            await waitFor(() =>
              expect(
                screen.queryByRole('button', { name: COPY['ouverture.avant.passer'] }),
              ).toBeNull(),
            );
          }
          if (q === 'passee') fireEvent.click(bouton(COPY['ouverture.avant.passer']));
          if (lecture) fireEvent.click(bouton(REGARDER));
          if (p !== 'fermee') {
            vi.mocked(declarerVisionnageAction).mockResolvedValue({
              ok: true,
              reussie: p === 'validee',
              porte: { itemId: 'q-fictive-1', reussie: p === 'validee', ancre: null },
              etapeFaite: false,
            });
            fireEvent.click(bouton(COPY['visionnage.declarer']));
          }
          if (p === 'echec' || p === 'validee') {
            repondre();
            const dit = () => container.querySelector('.fx-av')!.textContent!;
            if (p === 'validee')
              await waitFor(() => expect(dit()).toContain(COPY['visionnage.partie-validee']));
            else await waitFor(() => expect(dit()).toContain(COPY['certitude.apres.certain-faux']));
          }
          const nom = `question ${q}, porte ${p}${lecture ? ', video en lecture' : ''}`;
          const seul = regle(q, p, lecture);
          const pourquoi =
            p === 'ouverte' ? 'ses reponses sont le geste' : 'la video joue, rien ne la presse';
          noter(seul.length === 0 ? `ZERO VOULU (${pourquoi}) : ${nom}` : nom, container, seul);
          if (lecture && p === 'fermee') {
            // The cross gives the page back: a video left on the way is still the next gesture.
            fireEvent.click(bouton(FERMER));
            noter(`${nom}, puis la croix`, container, [q === 'ouverte' ? REPONDU : REGARDER]);
          }
          cleanup();
        }
    // The video seen (the card step open): « Revoir », calm since AUDIT-A ; neither the gate nor the opening is served
    // any more (the opening is read only while the first step is open): nothing of the list is on the screen.
    noter(
      'video vue, le cours ecrit ouvert',
      (await rendre(etat({ module: id, etape: 'carte' }), NOMS)).container,
      [`lien : ${CONTINUER}`],
    );
    // Its visible text is exactly « Continuer », its name says the step too (WCAG 2.5.3).
    const nomDuLien = remplir(COPY['etape.continuer-vers'], { etape: COPY['etape.type.carte'] });
    vus.push([
      'le nom du lien',
      [screen.queryByRole('link', { name: nomDuLien })?.textContent ?? 'absent'],
    ]);
    voulus.push(['le nom du lien', [CONTINUER]]);
    cleanup();
    {
      const { container } = await rendre(etat({ module: id, etape: 'carte' }), NOMS);
      fireEvent.click(bouton(COPY['lecteur.revoir']));
      noter('ZERO VOULU (la video joue) : video vue, revue en lecture', container, []);
      fireEvent.click(bouton(FERMER));
      noter('video revue, puis la croix : le cours ecrit', container, [`lien : ${CONTINUER}`]);
      cleanup();
    }
    noter(
      'video vue, le test ouvert',
      (await rendre(etat({ module: id, etape: 'test-de-notion' }), NOMS)).container,
      [`lien : ${CONTINUER}`],
    );
    cleanup();
    {
      const { container } = await rendre(etat({ module: id, etape: 'auto-evaluation' }), NOMS, {
        portes: [{ id: `${id}.objectif-fictif-a`, contenu: 'Objectif invente A' }],
      });
      // Its door, by its place: the page has one full button, the one that opens the arch ; its send waits inside.
      const envoi = container.querySelector('#etape-auto-evaluation .fx-fin-ouvrir');
      noter('video vue, l auto-evaluation ouverte', container, [
        envoi?.textContent?.trim() ?? 'absent',
      ]);
      cleanup();
    }
    noter(
      'video vue, la question libre ouverte',
      (await rendre(etat({ module: id, etape: 'question-libre' }), NOMS, { apres: QUESTION }))
        .container,
      [REPONDU],
    );
    cleanup();
    // ZERO VOULU: no screen is served for the open step, so no gesture.
    for (const [cas, ou, noms] of [
      ['le cours ecrit ouvert sans carte servie', etat({ module: id, etape: 'carte' }), []],
      [
        'l auto-evaluation ouverte sans objectif',
        etat({ module: id, etape: 'auto-evaluation' }),
        NOMS,
      ],
      [
        'la question libre ouverte sans question',
        etat({ module: id, etape: 'question-libre' }),
        NOMS,
      ],
    ] as const) {
      noter(
        `ZERO VOULU (aucun ecran servi) : video vue, ${cas}`,
        (await rendre(ou, noms)).container,
        [],
      );
      cleanup();
    }
    // The bank of the gate empty (porte-video.tsx: its state named, no declaration).
    for (const lecture of [false, true]) {
      const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
        ouverture: SANS_AVANT,
      });
      if (lecture) fireEvent.click(bouton(REGARDER));
      noter(
        lecture
          ? 'ZERO VOULU (aucun geste possible) : banque vide, video en lecture'
          : 'banque vide',
        container,
        lecture ? [] : [REGARDER],
      );
      cleanup();
    }
    // The gate's send lost or refused: the same form as a failure, its « Valider » again.
    for (const q of ['absente', 'ouverte'] as const) {
      const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
        questions: QUESTIONS,
        ouverture: q === 'absente' ? SANS_AVANT : AVEC_QUESTION,
      });
      vi.mocked(declarerVisionnageAction).mockResolvedValue({ ok: false, error: 'unknown' });
      fireEvent.click(bouton(COPY['visionnage.declarer']));
      repondre();
      await screen.findByText(COPY['carte.erreur.inconnue'], tel);
      noter(`question ${q}, porte en erreur d envoi`, container, [REESSAYER]);
      cleanup();
    }
    // The question before the video stale (its statement changed): « Recharger la page » ; the gate open holds it.
    for (const p of ['fermee', 'ouverte'] as const) {
      const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
        questions: QUESTIONS,
        ouverture: AVEC_QUESTION,
      });
      vi.mocked(deposerQuestionLibreAction).mockResolvedValue({
        ok: false,
        error: 'content_changed',
      });
      ecrire('Texte invente pour ce banc.');
      await screen.findByRole('button', { name: RECHARGER });
      if (p === 'ouverte') fireEvent.click(bouton(COPY['visionnage.declarer']));
      if (p === 'ouverte')
        noter('ZERO VOULU (ses reponses sont le geste) : question perimee, porte', container, []);
      else noter('question perimee, porte fermee', container, [RECHARGER]);
      cleanup();
    }
    // Module 5, two videos: while one part plays, « Regarder » offers the next ; one part validated, « Continuer »
    // brings the closed gate back for the next video, and « Regarder » holds the screen again.
    const M5: ModuleId = 'analyse-technique-et-gestion';
    const partie = (i: number) => remplir(COPY['lecteur.regarder-partie'], { i });
    {
      const { container } = await rendre(etat({ module: M5, etape: 'video' }), [], {
        questions: QUESTIONS,
      });
      fireEvent.click(bouton(partie(1)));
      noter('ZERO VOULU (la video joue) : deux videos, partie 1 en lecture', container, []);
      fireEvent.click(bouton(FERMER));
      noter('module a deux videos, partie 1 lue, puis la croix', container, [partie(2)]);
      fireEvent.click(bouton(DECLARER));
      noter('ZERO VOULU (ses reponses sont le geste) : deux videos, porte ouverte', container, []);
      cleanup();
    }
    for (const lecture of [false, true]) {
      const { container } = await rendre(etat({ module: M5, etape: 'video' }), [], {
        questions: QUESTIONS,
      });
      if (lecture) fireEvent.click(bouton(partie(1)));
      vi.mocked(declarerVisionnageAction).mockResolvedValue({
        ok: true,
        reussie: true,
        porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
        etapeFaite: false,
      });
      fireEvent.click(bouton(DECLARER));
      repondre();
      await waitFor(() => fireEvent.click(bouton(CONTINUER)));
      await waitFor(() => expect(bouton(DECLARER)).toBeTruthy());
      noter(
        `module a deux videos, une partie validee puis Continuer${lecture ? ', partie 1 en lecture' : ''}`,
        container,
        [partie(1)],
      );
      cleanup();
    }
    // Module 1 as it goes: the gate validated does the step and the page comes back with the write ; the opening is no
    // longer read, so the question before the video leaves the screen, as it did before A5.
    {
      const { container, rerender } = await rendre(etat({ module: id, etape: 'video' }), [], {
        questions: QUESTIONS,
        ouverture: AVEC_QUESTION,
      });
      vi.mocked(declarerVisionnageAction).mockImplementation(async () => {
        ouMock.mockReturnValue(etat({ module: id, etape: 'carte' }));
        rerender(await FormationPage());
        return {
          ok: true,
          reussie: true,
          porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
          etapeFaite: true,
        };
      });
      fireEvent.click(bouton(COPY['visionnage.declarer']));
      repondre();
      await screen.findByRole('button', { name: CONTINUER });
      noter('question ouverte, porte validee, etape faite, page resservie', container, [CONTINUER]);
      vus.push([
        'la question d avant, alors',
        [container.querySelector('.fx-ouverture-avant') ? 'la' : 'partie'],
      ]);
      voulus.push(['la question d avant, alors', ['partie']]);
      cleanup();
    }
    // His return due: no step open, so no gate, no opening and no « Regarder » ; its own button is the
    // only one. Stored, the module opens under it (the question, the gate, the video) and its « Continuer » is calm.
    for (const s of ['aucune', 'envoi', 'erreur', 'rangee'] as const) {
      const { container, rerender } = await rendre(SEANCE, [], {
        questions: QUESTIONS,
        ouverture: AVEC_QUESTION,
      });
      if (s === 'envoi') {
        vi.mocked(deposerSeanceAction).mockReturnValue(new Promise<never>(() => {}));
        fireEvent.click(bouton(COPY['seance.pas-encore']));
        await waitFor(() =>
          expect(bouton(COPY['seance.pas-encore']).getAttribute('aria-disabled')).toBe('true'),
        );
      }
      if (s === 'erreur') {
        vi.mocked(deposerSeanceAction).mockResolvedValue({ ok: false, error: 'unknown' });
        fireEvent.click(bouton(COPY['seance.pas-encore']));
        await screen.findByText(COPY['seance.erreur'], tel);
      }
      if (s === 'rangee') {
        vi.mocked(deposerSeanceAction).mockImplementation(async () => {
          ouMock.mockReturnValue(etat({ module: id, etape: 'video' }));
          rerender(await FormationPage());
          return { ok: true };
        });
        ecrire('Texte invente pour ce banc.');
        await screen.findByText(COPY['seance.rangee'], tel);
      }
      noter(
        `retour de seance ${s}`,
        container,
        s === 'rangee' ? [REPONDU] : [`seance : ${REPONDU}`],
      );
      cleanup();
    }
    // The page served again inside the write as Next does, with the real served cards (the states could not be seen
    // without them: no card, no address, no link).
    const gabarit = (racine: ParentNode) => [
      racine.querySelector('.fx-ligne-module')?.getAttribute('data-panneau') ?? 'absent',
    ];
    {
      const { container, rerender } = await rendre(etat({ module: id, etape: 'video' }), [], {
        questions: QUESTIONS,
        ouverture: AVEC_QUESTION,
      });
      vi.mocked(declarerVisionnageAction).mockImplementation(async () => {
        ouMock.mockReturnValue(etat({ module: id, etape: 'carte' }));
        cartesMock.mockResolvedValue(servies(NOMS));
        rerender(await FormationPage());
        return {
          ok: true,
          reussie: true,
          porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
          etapeFaite: true,
        };
      });
      fireEvent.click(bouton(DECLARER));
      repondre();
      await screen.findByRole('button', { name: CONTINUER });
      noter('B1 : porte validee, page resservie avec ses cartes', container, [CONTINUER]);
      vus.push(['B1 : le gabarit garde sa valeur (M1)', gabarit(container)]);
      voulus.push(['B1 : le gabarit garde sa valeur (M1)', ['lourd']]);
      fireEvent.click(bouton(CONTINUER));
      noter('B1 : apres Continuer, le lien vers le cours ecrit', container, [
        `lien : ${CONTINUER}`,
      ]);
      vus.push(['B1 : apres Continuer, le gabarit du serveur', gabarit(container)]);
      voulus.push(['B1 : apres Continuer, le gabarit du serveur', ['leger']]);
      cleanup();
    }
    {
      const { container, rerender } = await rendre(
        etat({ module: id, etape: 'question-libre' }),
        NOMS,
        { apres: QUESTION },
      );
      vi.mocked(deposerQuestionLibreAction).mockImplementation(async () => {
        ouMock.mockReturnValue(etat({ module: id, etape: 'test-de-notion' }));
        rerender(await FormationPage());
        return { ok: true, crisisLevel: 'high' };
      });
      ecrire('Texte invente pour ce banc.');
      await screen.findByRole('button', { name: CONTINUER });
      noter('B2 : question libre rangee, puis le test ouvert', container, [CONTINUER]);
      vus.push(['B2 : le gabarit garde sa valeur (M1)', gabarit(container)]);
      voulus.push(['B2 : le gabarit garde sa valeur (M1)', ['lourd']]);
      fireEvent.click(bouton(CONTINUER));
      noter('B2 : apres Continuer, le lien vers le test', container, [`lien : ${CONTINUER}`]);
      vus.push(['B2 : apres Continuer, le gabarit du serveur', gabarit(container)]);
      voulus.push(['B2 : apres Continuer, le gabarit du serveur', ['leger']]);
      cleanup();
    }
    {
      const { container, rerender } = await rendre(
        etat({ module: id, etape: 'auto-evaluation' }),
        NOMS,
        {
          portes: [{ id: `${id}.objectif-fictif-a`, contenu: 'Objectif invente A' }],
          apres: QUESTION,
        },
      );
      vi.mocked(deposerAutoEvaluationAction).mockImplementation(async () => {
        ouMock.mockReturnValue(etat({ module: id, etape: 'question-libre' }));
        rerender(await FormationPage());
        return { ok: true };
      });
      fireEvent.click(
        screen.getByRole('radio', { name: COPY['carte.auto-eval.je-sais-le-faire'] }),
      );
      fireEvent.click(bouton(COPY['auto-evaluation.ranger']));
      await screen.findByText(COPY['auto-evaluation.rangee']);
      noter('B3 : auto-evaluation rangee, puis la question libre servie', container, [CONTINUER]);
      vi.mocked(deposerQuestionLibreAction).mockImplementation(async () => {
        ouMock.mockReturnValue(etat({ module: id, etape: 'test-de-notion' }));
        rerender(await FormationPage());
        return { ok: true, crisisLevel: 'high' };
      });
      ecrire('Texte invente pour ce banc.');
      await waitFor(() =>
        expect(screen.getAllByRole('button', { name: CONTINUER })).toHaveLength(2),
      );
      noter('deux ecrans retenus a la fois (auto-evaluation, question libre)', container, [
        CONTINUER,
      ]);
      const auto = container.querySelector<HTMLElement>('#etape-auto-evaluation')!;
      noter('deux ecrans retenus : le plein, le premier dans l ordre du code', auto, [CONTINUER]);
      fireEvent.click(within(auto).getByRole('button', { name: CONTINUER }));
      noter('apres Continuer de l auto-evaluation : celui de la question libre', container, [
        CONTINUER,
      ]);
      fireEvent.click(bouton(CONTINUER));
      noter('apres Continuer de la question libre : le lien vers le test', container, [
        `lien : ${CONTINUER}`,
      ]);
      cleanup();
    }
    {
      // B5: the third module has no video ; at its opening, its first step (the written course) is open.
      const { container } = await rendre(etat({ module: 'prop-firms', etape: 'carte' }), NOMS, {
        ouverture: AVEC_QUESTION,
      });
      noter('B5 : module sans video a son ouverture, question d avant ouverte', container, [
        REPONDU,
      ]);
      fireEvent.click(bouton(COPY['ouverture.avant.passer']));
      noter('B5 : la question d avant passee, le lien', container, [`lien : ${CONTINUER}`]);
      cleanup();
    }
    noter(
      'compte-rendu ouvert : son bouton mene a sa page',
      (await rendre(etat({ module: 'comprehension-de-marche', etape: 'compte-rendu' }), NOMS))
        .container,
      [`lien : ${CONTINUER}`],
    );
    cleanup();
    // Without JavaScript no gesture happens: the server's HTML, rendered to a string, at each state it can serve.
    const servis: readonly [string, OuEnEst, Parameters<typeof rendre>[2], readonly string[]][] = [
      [
        'serveur, question ouverte',
        etat({ module: id, etape: 'video' }),
        { questions: QUESTIONS, ouverture: AVEC_QUESTION },
        [REPONDU],
      ],
      [
        'serveur, sans question',
        etat({ module: id, etape: 'video' }),
        { questions: QUESTIONS, ouverture: SANS_AVANT },
        [REGARDER],
      ],
      [
        'serveur, question deja rangee',
        etat({ module: id, etape: 'video' }),
        { questions: QUESTIONS, ouverture: AVEC_QUESTION, avantRange: true },
        [REGARDER],
      ],
      ['serveur, video vue', etat({ module: id, etape: 'carte' }), {}, [`lien : ${CONTINUER}`]],
      ['serveur, retour de seance du', SEANCE, {}, [`seance : ${REPONDU}`]],
      [
        'serveur, le test ouvert',
        etat({ module: id, etape: 'test-de-notion' }),
        {},
        [`lien : ${CONTINUER}`],
      ],
      [
        'serveur, l auto-evaluation servie',
        etat({ module: id, etape: 'auto-evaluation' }),
        { portes: [{ id: `${id}.objectif-fictif-a`, contenu: 'Objectif invente A' }] },
        [COPY['auto-evaluation.ranger']],
      ],
      [
        'serveur, la question libre servie',
        etat({ module: id, etape: 'question-libre' }),
        { apres: QUESTION },
        [REPONDU],
      ],
    ];
    for (const [nom, ou, options, voulu] of servis) {
      await rendre(ou, nom === 'serveur, video vue' ? NOMS : [], options);
      cleanup();
      const boite = document.createElement('div');
      boite.innerHTML = renderToString(await FormationPage());
      noter(nom, boite, voulu);
    }
    expect(vus).toEqual(voulus);
    // No row waits for zero filled buttons without its mark: each line can turn red. 81 states and 6 controls.
    expect(
      voulus.filter(([n, v]) => v.length === 0 && !/^(ZERO VOULU|A CONSTRUIRE) \(/.test(n)),
    ).toEqual([]);
    expect(voulus.filter(([n]) => /^(ZERO VOULU|A CONSTRUIRE)/.test(n))).toHaveLength(20);
    expect(vus).toHaveLength(87);
  }, 120_000);

  it('le gabarit suit l etape ouverte, ecrite par le serveur sur l ecran du module', async () => {
    // Read through `data-panneau`, never a `:has()` on the panel's content.
    const QUESTIONS = [
      { id: 'q-fictive-1', enonce: 'Enonce invente ?', options: ['Option inventee A', 'Option B'] },
    ];
    phraseMock.mockResolvedValue('Si phrase inventee, alors inventee.');
    const cas: readonly [
      string,
      OuEnEst,
      readonly string[],
      Parameters<typeof rendre>[2],
      string,
    ][] = [
      [
        'la video',
        etat({ module: id, etape: 'video' }),
        [],
        { questions: QUESTIONS, ouverture: AVEC_QUESTION },
        'lourd',
      ],
      ['le cours ecrit', etat({ module: id, etape: 'carte' }), NOMS, {}, 'leger'],
      [
        'l auto-evaluation',
        etat({ module: id, etape: 'auto-evaluation' }),
        NOMS,
        { portes: [{ id: `${id}.objectif-fictif-a`, contenu: 'Objectif invente A' }] },
        'lourd',
      ],
      [
        'la question libre',
        etat({ module: id, etape: 'question-libre' }),
        NOMS,
        { apres: QUESTION },
        'lourd',
      ],
      ['le test', etat({ module: id, etape: 'test-de-notion' }), NOMS, {}, 'leger'],
      ['le retour de seance du', etat({ module: id, seance: true }), [], {}, 'lourd'],
    ];
    const vus: (string | boolean | null)[][] = [];
    for (const [nom, ou, noms, options] of cas) {
      const { container } = await rendre(ou, noms, options);
      const ecran = () => container.querySelector('.fx-ligne-module')!;
      const lu = (n: string) => [
        n,
        ecran().getAttribute('data-panneau'),
        ecran().matches("[data-panneau='leger']"),
      ];
      vus.push(lu(nom));
      if (nom === 'la video') {
        // A gesture never moves it: the question set aside, then the gate open with its form, the same template.
        fireEvent.click(screen.getByRole('button', { name: COPY['ouverture.avant.passer'] }));
        fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
        vus.push(lu(`${nom}, apres deux gestes`));
      }
      cleanup();
      // Without a script: the attribute is in the server's own HTML.
      const html = renderToString(await FormationPage());
      vus.push([`${nom}, serveur`, /data-panneau="(lourd|leger)"/.exec(html)?.[1] ?? null]);
    }
    expect(vus).toEqual(
      cas.flatMap(([nom, , , , voulu]) => [
        [nom, voulu, voulu === 'leger'],
        ...(nom === 'la video' ? [[`${nom}, apres deux gestes`, voulu, false]] : []),
        [`${nom}, serveur`, voulu],
      ]),
    );
  });

  it('panneauDuModule, lourd si l etape ouverte se fait dans le panneau ou si son retour est du', () => {
    type Etapes = Parameters<typeof panneauDuModule>[0];
    // The self-assessment and the free question are heavy
    // only when their screen is served in the panel, which the page says by the address of their line.
    const avec = (type: string | null, servi = true) =>
      [
        { type: 'video', etat: type === 'video' ? 'ouverte' : 'faite' },
        ...(type !== null && type !== 'video'
          ? [{ type, etat: 'ouverte', ...(servi ? { href: '#ecran-fictif' } : {}) }]
          : []),
        { type: 'test-de-notion', etat: 'fermee' },
      ] as unknown as Etapes;
    const types = [
      'video',
      'carte',
      'auto-evaluation',
      'question-libre',
      'test-de-notion',
      'compte-rendu',
      null,
    ];
    expect(types.map((t) => [t, panneauDuModule(avec(t), false)])).toEqual([
      ['video', 'lourd'],
      ['carte', 'leger'],
      ['auto-evaluation', 'lourd'],
      ['question-libre', 'lourd'],
      ['test-de-notion', 'leger'],
      ['compte-rendu', 'leger'],
      [null, 'leger'],
    ]);
    // His return due: every step closed, the panel holds his return ; nothing due and nothing open: light.
    expect(panneauDuModule([{ type: 'video', etat: 'fermee' }], true)).toBe('lourd');
    expect(panneauDuModule([{ type: 'video', etat: 'fermee' }], false)).toBe('leger');
    // Open without its screen (no objective, no question served): light, the steps beside the poster.
    expect(panneauDuModule(avec('auto-evaluation', false), false)).toBe('leger');
    expect(panneauDuModule(avec('question-libre', false), false)).toBe('leger');
  });

  it('une porte engagee qui quitte l ecran rend a Regarder son plein', () => {
    const ecran = (porte: boolean) => (
      <LecteurDuModule videos={videosPrincipales(id)} numero={1}>
        <div className="fx-module-action">
          <BoutonRegarder />
          {porte ? (
            <PorteVideo
              cleVideo="video-fictive"
              cleEtape="etape-fictive"
              questions={[
                {
                  id: 'q-fictive-1',
                  enonce: 'Enonce invente ?',
                  options: ['Option inventee A', 'B'],
                },
              ]}
            />
          ) : null}
        </div>
      </LecteurDuModule>
    );
    const calme = () => regarder().classList.contains('fx-btn-calme');
    const { rerender } = render(ecran(true));
    const vus = [calme()];
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    vus.push(calme());
    // The gate leaves the screen while open (the page served again without it): its cleanup gives the place back.
    rerender(ecran(false));
    vus.push(calme());
    expect(vus).toEqual([false, true, false]);
    cleanup();
  });

  it('etape test ouverte : sa ligne mene a l epreuve, sans detour par la fin du module', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'test-de-notion' }), NOMS);
    const lien = container.querySelector(`.fx-etapes a[href="${adresseEpreuve(id)}"]`);
    expect(lien).not.toBeNull();
  });
});

describe('porte de l etape video et ouverture du module, donnees fictives', () => {
  const id: ModuleId = 'independance-education';
  const ITEMS = [{ id: 'q-fictive-1', enonce: 'Question inventee ?', options: ['Oui', 'Non'] }];
  const OUVERTURE: Ouverture = {
    objectifs: ['objectif invente pour ce banc'],
    citation: { parole: 'Phrase inventee.', videoId: principales(id)[0]!, temps: '3:12' },
    avant: {
      questionKey: `${id}.question-fictive`,
      enonce: 'Avant inventee ?',
      enonceVu: 'e'.repeat(64),
    },
  };

  it('banque vide : l etat nomme, aucun formulaire ni bouton de declaration ; la banque lue pour SA video', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    expect(screen.getByText(COPY['visionnage.indisponible'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: COPY['visionnage.declarer'] })).toBeNull();
    expect(container.querySelector('form, input[type="radio"]')).toBeNull();
    expect(questionsMock).toHaveBeenCalledWith(id, principales(id)[0], 'u-fictif');
  });

  it('une question servie : la declaration, puis sa question et ses options, sans autre champ', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
      questions: ITEMS,
    });
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    expect(screen.getByText('Question inventee ?')).toBeTruthy();
    expect(container.querySelectorAll('input[type="radio"]')).toHaveLength(2);
  });

  it('la porte reussie reste quand la page ne la sert plus ; son message prend le focus, Continuer rend la page', async () => {
    const { rerender } = await rendre(etat({ module: id, etape: 'video' }), [], {
      questions: ITEMS,
    });
    vi.mocked(declarerVisionnageAction).mockImplementation(async () => {
      ouMock.mockReturnValue(etat({ module: id, etape: 'carte' }));
      rerender(await FormationPage());
      return {
        ok: true,
        reussie: true,
        porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
        etapeFaite: true,
      };
    });
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    fireEvent.click(screen.getByLabelText('Oui'));
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    fireEvent.click(screen.getByRole('button', { name: COPY['certitude.certain'] }));
    const brut = { normalizer: (s: string) => s };
    const ligne = await screen.findByText(COPY['visionnage.reussie'], brut);
    await waitFor(() => expect(document.activeElement).toBe(ligne));
    const continuer = screen.getByRole('button', { name: COPY['etape.continuer'] });
    continuer.focus();
    fireEvent.click(continuer);
    expect(screen.queryByText(COPY['visionnage.reussie'], brut)).toBeNull();
    // The button left with its screen ; the focus goes to the title of the page, never the body (WCAG 2.4.3).
    await waitFor(() => expect(document.activeElement?.id).toBe('module-en-cours-titre'));
  });

  const AVANT = {
    total: 1,
    questions: [
      {
        item: {
          id: 'av-fictif-1',
          enonce: 'Avant-test invente ?',
          options: ['Choix A invente', 'Choix B invente'],
        },
        enonceVu: 'a'.repeat(64),
        n: 1,
      },
    ],
  };

  it('avant-test : son bloc avant Regarder, lu pour SON module ; une lecture en panne ne cache que lui', async () => {
    avantTestMock.mockResolvedValueOnce(AVANT);
    await rendre(etat({ module: id, etape: 'video' }));
    const titre = screen.getByText(COPY['avant-test.titre']);
    const regarder = boutonDeLaColonne();
    expect(titre.compareDocumentPosition(regarder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The block says what it is ; its first question comes at his touch, in the room.
    expect(screen.queryByText('Avant-test invente ?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['entree.commencer'] }));
    expect(screen.getByText('Avant-test invente ?')).toBeTruthy();
    expect(avantTestMock).toHaveBeenLastCalledWith('u-fictif', id, expect.anything());
    cleanup();
    avantTestMock.mockRejectedValueOnce(new Error('base fictive'));
    await rendre(etat({ module: id, etape: 'video' }));
    expect(screen.queryByText(COPY['avant-test.titre'])).toBeNull();
    expect(boutonDeLaColonne()).toBeTruthy();
  });

  it('avant-test a faire : le dessin du module, qui en ecrit des reponses, attend la video ; vue, il revient', async () => {
    for (const m of chaineOuverte().filter((x) => principales(x.id).length > 0)) {
      const legende = COPY[`schema-module.${m.id}.legende` as CleCopy];
      avantTestMock.mockResolvedValueOnce(AVANT);
      const { container, rerender } = await rendre(etat({ module: m.id, etape: 'video' }));
      expect([m.id, container.querySelector('.fx-schema')]).toEqual([m.id, null]);
      expect(container.textContent).not.toContain(legende);
      // The before-test is offered, never imposed: the video plays at once, the questions stay under it.
      fireEvent.click(
        [...container.querySelectorAll('button')].find((b) =>
          /^Regarder la /.test(b.textContent!),
        )!,
      );
      expect(container.querySelector('iframe')).not.toBeNull();
      expect(screen.getByText(COPY['avant-test.titre'])).toBeTruthy();
      // Every choice made, the video is still to see and its gate still to answer: the drawing waits.
      rerender(await FormationPage());
      expect([m.id, container.querySelector('.fx-schema')]).toEqual([m.id, null]);
      ouMock.mockReturnValue(etat({ module: m.id, etape: 'carte' }));
      rerender(await FormationPage());
      expect([m.id, container.querySelector('.fx-schema') !== null]).toEqual([m.id, true]);
      cleanup();
    }
  });

  it('la porte de la video pose ses questions sans le dessin, qui en ecrit une reponse ; ratee, il ne revient pas', async () => {
    vi.mocked(declarerVisionnageAction).mockResolvedValue({
      ok: true,
      reussie: false,
      porte: { itemId: 'q-fictive-1', reussie: false, ancre: null },
      etapeFaite: false,
    });
    const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
      questions: ITEMS,
    });
    const reponse = COPY['schema-module.independance-education.mauvaise-gain'];
    fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
    expect(screen.getByText('Question inventee ?')).toBeTruthy();
    expect(container.querySelector('.fx-schema')).toBeNull();
    fireEvent.click(screen.getByLabelText('Non'));
    fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
    fireEvent.click(screen.getByRole('button', { name: COPY['certitude.certain'] }));
    await waitFor(() => expect(vi.mocked(declarerVisionnageAction)).toHaveBeenCalled());
    expect(container.querySelector('.fx-schema')).toBeNull();
    expect(container.textContent).not.toContain(reponse);
  });

  it('avant-test : apres le dernier choix, la page rechargee sans avant-test garde « C est note »', async () => {
    avantTestMock.mockResolvedValueOnce(AVANT);
    const { rerender } = await rendre(etat({ module: id, etape: 'video' }));
    vi.mocked(deposerAvantTestAction).mockImplementationOnce(async () => {
      // The revalidated page: every question has its choice, so no before-test any more.
      avantTestMock.mockResolvedValueOnce(null);
      rerender(await FormationPage());
      return { ok: true } as const;
    });
    fireEvent.click(screen.getByRole('button', { name: COPY['entree.commencer'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Choix B invente' }));
    // The light lands on the floor first.
    expect(await screen.findByText(COPY['avant-test.fin'], {}, { timeout: 4000 })).toBeTruthy();
    expect(vi.mocked(deposerAvantTestAction)).toHaveBeenCalledWith({
      module: id,
      itemId: 'av-fictif-1',
      enonceVu: 'a'.repeat(64),
      choix: 1,
    });
  });

  it('juste en devinant, la promesse revisions actives ; arretees, pas de reviendra', async () => {
    const TROIS = [
      { id: 'q-fictive-1', enonce: 'Question inventee ?', options: ['Oui', 'Non', 'Sans avis'] },
    ];
    const JUSTE = {
      ok: true,
      reussie: true,
      porte: { itemId: 'q-fictive-1', reussie: true, ancre: null },
      etapeFaite: true,
    } as const;
    const declarer = vi.mocked(declarerVisionnageAction);
    declarer.mockResolvedValueOnce(JUSTE);
    declarer.mockResolvedValueOnce(JUSTE);
    const brut = { normalizer: (s: string) => s };
    const deviner = async () => {
      const r = await rendre(etat({ module: id, etape: 'video' }), [], { questions: TROIS });
      fireEvent.click(screen.getByRole('button', { name: COPY['visionnage.declarer'] }));
      fireEvent.click(screen.getByLabelText('Oui'));
      fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
      fireEvent.click(screen.getByRole('button', { name: COPY['certitude.devine'] }));
      return r;
    };
    const { unmount } = await deviner();
    expect(await screen.findByText(COPY['certitude.apres.devine-retour'], brut)).toBeTruthy();
    unmount();
    choixMock.mockResolvedValueOnce({ revisionsArretees: true, suiviRefuse: false });
    await deviner();
    expect(await screen.findByText(COPY['certitude.apres.devine'], brut)).toBeTruthy();
    expect(document.body.textContent).not.toContain('reviendra');
  });

  it('l etape video faite : ni porte, ni question avant, ni banque lue ; ce que le module apprend reste dans sa feuille', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'carte' }), ['carte-fictive-1'], {
      questions: ITEMS,
      ouverture: OUVERTURE,
    });
    expect(screen.queryByRole('button', { name: COPY['visionnage.declarer'] })).toBeNull();
    expect(screen.queryByText(COPY['visionnage.indisponible'])).toBeNull();
    expect(screen.queryByText('Avant inventee ?')).toBeNull();
    expect(questionsMock).not.toHaveBeenCalled();
    // From the cards already read, so no read more ; and whether his answer « avant » is stored is not asked again.
    expect(cartesMock).toHaveBeenCalledTimes(1);
    expect(avantMock).not.toHaveBeenCalled();
    const lien = container.querySelector('.fx-ligne-liens [popovertarget="feuille-module"]')!;
    expect(lien.textContent).toBe(COPY['ouverture.objectifs']);
    expect(feuille('feuille-module').textContent).toContain('objectif invente pour ce banc');
    // The quote opens the module with its video: it is said there only.
    expect(screen.queryByText('Phrase inventee.')).toBeNull();
  });

  it('des cartes sans objectif lisible : la feuille garde les etapes, sous leur nom', async () => {
    ouvertureMock.mockImplementation(() => {
      throw new Error('ouverture fictive');
    });
    ouMock.mockReturnValue(etat({ module: id, etape: 'carte' }));
    cartesMock.mockResolvedValue(servies(['carte-fictive-1']));
    const { container } = render(await FormationPage());
    const lien = container.querySelector('.fx-ligne-liens [popovertarget="feuille-module"]')!;
    expect(lien.textContent).toBe(COPY['formation.etapes']);
    expect(feuille('feuille-module').querySelectorAll('.fx-etape').length).toBeGreaterThan(3);
  });

  it('a l ouverture : l objectif et la phrase citee et minutee dans la feuille, la question avant sautable, avant le bouton Regarder', async () => {
    await rendre(etat({ module: id, etape: 'video' }), [], { ouverture: OUVERTURE });
    const f = feuille('feuille-module');
    expect(within(f).getByText('objectif invente pour ce banc')).toBeTruthy();
    expect(within(f).getByText('Phrase inventee.')).toBeTruthy();
    expect(
      within(f).getByText(COPY['ouverture.citation.temps'].replace('{temps}', '3:12')),
    ).toBeTruthy();
    expect(screen.getByText('Avant inventee ?')).toBeTruthy();
    const passer = screen.getByRole('button', { name: COPY['ouverture.avant.passer'] });
    expect(
      passer.compareDocumentPosition(boutonDeLaColonne()) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    // No pressing button, no duration said beside the question (REGLES).
    const ouvre = document.querySelector('.fx-ouverture-avant')!;
    expect(ouvre.textContent).not.toMatch(/\d+\s*min|minute|vite|maintenant/i);
  });

  // The page itself reads the legal texts for the note's link: open, the link ; closed
  // (a tester before the opening) or unreadable, the sentence alone, and the page never fails for it.
  it.each([
    ['ouverts', async () => ({ ouvert: true, ouverteLe: new Date(0) }), true],
    ['fermes', async () => ({ ouvert: false, ouverteLe: null }), false],
    [
      'illisibles',
      async (): Promise<{ ouvert: boolean; ouverteLe: Date | null }> => {
        throw new Error('base fictive');
      },
      false,
    ],
  ] as const)(
    'A9 : textes legaux %s : la note sous la question avant, son lien seulement s ils sont ouverts',
    async (_, lecture, lien) => {
      textesMock.mockImplementationOnce(lecture);
      const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
        ouverture: OUVERTURE,
      });
      const note = container.querySelector('.fx-ouverture-avant .fx-garde');
      expect(note?.textContent).toContain(COPY['ouverture.avant.garde']);
      expect(note?.querySelector('a[href="/legal/privacy#formation"]') != null).toBe(lien);
    },
  );

  it('sa reponse avant deja rangee : la question n est plus posee, l objectif et la phrase restent', async () => {
    await rendre(etat({ module: id, etape: 'video' }), [], {
      ouverture: OUVERTURE,
      avantRange: true,
    });
    expect(avantMock).toHaveBeenCalledWith('u-fictif', `${id}.question-fictive`);
    expect(screen.queryByText('Avant inventee ?')).toBeNull();
    expect(screen.getByText('Phrase inventee.')).toBeTruthy();
  });
});

/** Accents removed (the source stays ASCII): NFD, then the combining marks dropped. */
const MARQUES = new RegExp(`[${String.fromCodePoint(0x300)}-${String.fromCodePoint(0x36f)}]`, 'g');
const sansAccents = (s: string) => s.normalize('NFD').replace(MARQUES, '');

/** Exact text, its no-break spaces kept (French spacing of copy.ts): the default normalizer turns them into spaces. */
const brut = { normalizer: (s: string) => s };

/** A template of copy.ts filled the way the screens fill it. */
const remplir = (gabarit: string, valeurs: Record<string, string | number>) =>
  Object.entries(valeurs).reduce((t, [k, v]) => t.replace(`{${k}}`, () => String(v)), gabarit);

const SEP = COPY['meta.separateur'];

/** The principal videos of a module, read in parcours.ts: never an id copied here. */
const principales = (id: ModuleId) =>
  moduleParcours(id)
    .videos.filter((v) => v.role === 'principale')
    .map((v) => v.vimeoId);

afterEach(() => {
  cleanup();
  ouMock.mockReset();
  cartesMock.mockReset();
  questionsMock.mockReset();
  ouvertureMock.mockReset();
  avantMock.mockReset();
});

describe('ecran du module en cours (visuel p8)', () => {
  it('le fil (Module n sur 7), le nom en h1, la promesse ; la lumiere est un decor, sa puce la dit une fois', async () => {
    const id: ModuleId = 'independance-education';
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    const titre = screen.getByRole('heading', { level: 1 });
    expect(titre.textContent).toBe(COPY[`module.${id}.nom` as CleCopy]);
    const vue = titre.closest<HTMLElement>('.fx-ligne-vue')!;
    const position = remplir(COPY['module.position'], { n: 1, t: 7 });
    const fil = within(vue).getByRole('link', { name: `${position}. ${COPY['rail.titre']}` });
    expect(fil.getAttribute('href')).toBe('#ton-parcours');
    const promesse = within(vue).getByText(COPY[`module.${id}.promesse` as CleCopy], brut);
    for (const [a, b] of [
      [fil, titre],
      [titre, promesse],
      [promesse, vue.querySelector('.fx-module-action')!],
    ] as const)
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One canvas for the whole screen, and the names laid on it: hidden from a reader, whom the slider tells the same.
    const toiles = container.querySelectorAll('canvas');
    expect(toiles).toHaveLength(1);
    expect(toiles[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.fx-ligne-noms')!.getAttribute('aria-hidden')).toBe('true');
    // Style A: no image, no tile, nothing fetched for the first screen.
    expect(container.querySelectorAll('img, .fx-tuile, .fx-illu')).toHaveLength(0);
    // Each datum said once in the first view: its place, its count of steps in the path and in the sheet only.
    const fois = (s: string) => (vue.textContent ?? '').split(s).length - 1;
    expect(fois(position)).toBe(1);
    expect(fois('0 sur 5')).toBe(0);
  });

  it('la ligne : un arret par etape, le sien nomme avec la duree de la video ; les fleches disent ce qui ouvre les autres', async () => {
    const { container } = await rendre(etat({ module: 'independance-education', etape: 'video' }));
    const ligne = screen.getByRole('slider', { name: COPY['formation.etapes'] });
    const total = moduleParcours('independance-education').etapes.length;
    expect([ligne.getAttribute('aria-valuenow'), ligne.getAttribute('aria-valuemax')]).toEqual([
      '1',
      String(total),
    ]);
    expect(ligne.getAttribute('aria-valuetext')).toContain(
      `${COPY['etape.type.video']}${SEP}19 min`,
    );
    expect(container.querySelector('[data-ligne-mot="chip"]')!.textContent).toBe(
      `${COPY['etape.type.video']}${SEP}19 min`,
    );
    fireEvent.keyDown(ligne, { key: 'ArrowRight' });
    expect(ligne.getAttribute('aria-valuenow')).toBe('2');
    const ouvre = remplir(COPY['etape.fermee'], { preuve: COPY['preuve.video-lue-ou-declaree'] });
    expect(ligne.getAttribute('aria-valuetext')).toContain(ouvre);
    expect(container.querySelector('.fx-ligne-point')!.textContent).toContain(ouvre);
    // Back on his own step, the page's own words come back.
    fireEvent.keyDown(ligne, { key: 'Home' });
    expect(container.querySelector('.fx-ligne-point')!.textContent).toContain(
      COPY['module.independance-education.promesse'],
    );
    for (let i = 0; i < 9; i++) fireEvent.keyDown(ligne, { key: 'ArrowRight' });
    expect(ligne.getAttribute('aria-valuenow')).toBe(String(total));
  });

  it('ses cartes sur la ligne : la sienne dite par son titre, une carte faite se relit, une carte fermee n a pas de lien', async () => {
    const noms = ['pour-l-argent-tu-vas-perdre', 'ou-tu-en-es-reellement', 'l-independance'];
    const { container } = await rendre(
      etat({ module: 'independance-education', etape: 'carte', carte: noms[1]! }),
      noms,
    );
    const ligne = screen.getByRole('slider');
    const point = () => container.querySelector('.fx-ligne-point')!;
    expect(container.querySelector('[data-ligne-mot="chip"]')!.textContent).toBe(
      remplir(COPY['carte.numero'], { n: 2, total: 3 }),
    );
    expect(point().textContent).toContain(COPY['carte.titre.ou-tu-en-es-reellement']);
    fireEvent.keyDown(ligne, { key: 'ArrowLeft' });
    const relire = point().querySelector('a')!;
    expect([relire.textContent, relire.getAttribute('href')]).toEqual([
      COPY['ligne.relire'],
      `/formation/independance-education/${noms[0]}`,
    ]);
    fireEvent.keyDown(ligne, { key: 'ArrowRight' });
    fireEvent.keyDown(ligne, { key: 'ArrowRight' });
    expect(point().textContent).toContain(COPY['carte.titre.l-independance']);
    expect(point().querySelector('a')).toBeNull();
  });

  it('une etape faite sur place : la lumiere de la plaque est redessinee avec sa nouvelle perle', () => {
    // The light reads its settings once: without a new canvas for a new bead, the bead would stay where it was.
    const { container, rerender } = render(<LumiereDePlaque perle={0.14} />);
    rerender(<LumiereDePlaque perle={0.43} />);
    const r = JSON.parse(container.querySelector('canvas')!.getAttribute('data-reglages')!);
    expect(r).toEqual({ ...LUMIERE_PLAQUE, perle: 0.43 });
  });

  it('aucun controle mort : chaque lien mene a une page ou a une partie de celle ci, chaque bouton ouvre une feuille ou la video', async () => {
    for (const m of chaineOuverte()) {
      const ou = etat({ module: m.id, etape: m.etapes[0]!.type });
      const { container } = await rendre(ou, ['carte-fictive-1']);
      for (const a of container.querySelectorAll('a')) {
        const href = a.getAttribute('href')!;
        expect([m.id, href, /^\/|^#./.test(href)]).toEqual([m.id, href, true]);
        if (href.startsWith('#')) expect([href, !!feuille(href.slice(1))]).toEqual([href, true]);
      }
      const tous = [...container.querySelectorAll('button')];
      const deFeuille = tous.filter((b) => b.hasAttribute('popovertarget'));
      for (const b of deFeuille)
        expect(feuille(b.getAttribute('popovertarget')!).hasAttribute('popover')).toBe(true);
      const autres = tous.map((b, i) => [b, i] as const).filter(([b]) => !deFeuille.includes(b));
      // A module with a served video has its light to touch and its main button ; the third has none (no video, no play).
      expect([m.id, autres.length > 0]).toEqual([m.id, principales(m.id).length > 0]);
      cleanup();
      for (const [, i] of autres) {
        const { container: c } = await rendre(ou, ['carte-fictive-1']);
        const bouton = c.querySelectorAll('button')[i]!;
        expect(bouton.hasAttribute('disabled')).toBe(false);
        fireEvent.click(bouton);
        const src = c.querySelector('iframe')?.getAttribute('src') ?? '';
        const vivant = principales(m.id).some((v) =>
          src.startsWith(`https://player.vimeo.com/video/${v}?`),
        );
        expect([m.id, i, vivant]).toEqual([m.id, i, true]);
        cleanup();
      }
    }
  });

  it('au toucher de Regarder la video : le lecteur Vimeo du module, sans pistage, en lecture, nomme ; rien avant', async () => {
    const id: ModuleId = 'independance-education';
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    expect(container.querySelector('iframe')).toBeNull();
    fireEvent.click(boutonDeLaColonne());
    const cadre = container.querySelector('iframe')!;
    const url = new URL(cadre.getAttribute('src')!);
    expect(url.origin + url.pathname).toBe(`https://player.vimeo.com/video/${principales(id)[0]}`);
    expect(url.searchParams.get('dnt')).toBe('1');
    expect(url.searchParams.get('autoplay')).toBe('1');
    expect(cadre.getAttribute('title')).toBe(remplir(COPY['lecteur.titre'], { n: 1 }));
    expect(cadre.getAttribute('allow')).toBe('autoplay; fullscreen; picture-in-picture');
    // While it plays the room holds the screen: no call to play stands in it (RP8-2).
    const salle = screen.getByRole('dialog', { name: remplir(COPY['lecteur.titre'], { n: 1 }) });
    expect(salle.contains(cadre)).toBe(true);
    expect(within(salle).queryByRole('button', { name: COPY['lecteur.regarder'] })).toBeNull();
  });

  it('Regarder avant la video, Revoir une fois son etape faite : chacun pose le lecteur de son module', async () => {
    const id: ModuleId = 'parametres-tradingview';
    for (const [etape, cle, autre] of [
      ['video', 'lecteur.regarder', 'lecteur.revoir'],
      ['carte', 'lecteur.revoir', 'lecteur.regarder'],
    ] as const) {
      const { container } = await rendre(etat({ module: id, etape }));
      expect(screen.queryAllByRole('button', { name: COPY[autre] })).toEqual([]);
      fireEvent.click(boutonDeLaColonne(COPY[cle]));
      expect(new URL(container.querySelector('iframe')!.src).pathname).toBe(
        `/video/${principales(id)[0]}`,
      );
      cleanup();
    }
  });

  it('la minute ou il a laisse la video : dans les mots du module, jamais une fois la video vue', async () => {
    const id: ModuleId = 'parametres-tradingview';
    const trace = {
      unitKey: `${id}.video.1`,
      visite: 'v',
      recordedAt: new Date('2026-12-01T10:00:00Z'),
      payload: { type: 'tranche', position: 432 },
    };
    const lu = await import('@/lib/pedagogie/lecture-traces');
    const position = vi.spyOn(lu, 'dernierePosition').mockReturnValue(432);
    tracesMock.mockResolvedValue([trace]);
    try {
      const dit = remplir(COPY['lecteur.reprise'], { min: 7 });
      const { container } = await rendre(etat({ module: id, etape: 'video' }));
      expect(container.querySelector('.fx-ligne-point')!.textContent).toContain(dit);
      cleanup();
      const { container: vue } = await rendre(etat({ module: id, etape: 'carte' }));
      expect(vue.textContent).not.toContain(dit);
    } finally {
      position.mockRestore();
      tracesMock.mockResolvedValue([]);
    }
  });

  it('AUDIT-A (a65d73ae) : Regarder est le bouton plein ; Revoir, la video vue, passe en secondaire', async () => {
    const id: ModuleId = 'parametres-tradingview';
    for (const [etape, cle, calme] of [
      ['video', 'lecteur.regarder', false],
      ['carte', 'lecteur.revoir', true],
    ] as const) {
      await rendre(etat({ module: id, etape }));
      const bouton = boutonDeLaColonne(COPY[cle]);
      expect([cle, bouton.classList.contains('fx-btn')]).toEqual([cle, true]);
      expect([cle, bouton.classList.contains('fx-btn-calme')]).toEqual([cle, calme]);
      cleanup();
    }
  });

  it('module 5 : deux parties, leur duree sur la ligne, un seul bouton qui les joue dans l ordre', async () => {
    const id: ModuleId = 'analyse-technique-et-gestion';
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    expect(container.querySelectorAll('.fx-module-action button')).toHaveLength(1);
    // Both parts in one length, on the line.
    expect(container.querySelector('[data-ligne-mot="chip"]')!.textContent).toContain('59 min');
    fireEvent.click(boutonDeLaColonne(remplir(COPY['lecteur.regarder-partie'], { i: 1 })));
    expect(new URL(container.querySelector('iframe')!.src).pathname).toBe(
      `/video/${principales(id)[0]}`,
    );
    fireEvent.click(boutonDeLaColonne(remplir(COPY['lecteur.regarder-partie'], { i: 2 })));
    const cadre = container.querySelector('iframe')!;
    expect(new URL(cadre.src).pathname).toBe(`/video/${principales(id)[1]}`);
    expect(cadre.getAttribute('title')).toBe(
      remplir(COPY['lecteur.titre-partie'], { n: 5, i: 2, t: 2 }),
    );
  });

  it('module 3, sans video : aucun bouton de lecture ni lecteur, sa ligne commence par son cours ecrit', async () => {
    const { container } = await rendre(etat({ module: 'prop-firms', etape: 'carte' }));
    expect(container.querySelectorAll('button:not([popovertarget])')).toHaveLength(0);
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('[data-ligne-mot="chip"]')!.textContent).toBe(
      COPY['etape.type.carte'],
    );
  });

  it('les etapes du module, chacune avec son etat reel ; l ouverte n a rien d un controle', async () => {
    const premier = chaineOuverte()[0]!.id;
    await rendre(etat({ module: premier, etape: 'carte' }));
    const etapes = within(
      screen
        .getByRole('heading', { name: COPY['formation.etapes'], hidden: true })
        .closest('section')!,
    ).getAllByRole('listitem', FERMEE);
    expect(etapes.map((li) => li.getAttribute('data-etat'))).toEqual([
      'faite',
      'ouverte',
      'fermee',
      'fermee',
      'fermee',
    ]);
    expect(etapes[0]!.textContent).toContain(COPY['etape.type.video']);
    expect(etapes[2]!.textContent).toContain(COPY['preuve.interaction-de-carte-soumise']);
    // Neither a blue ring of control nor a play triangle: its name says it (p8 §4.3).
    expect(etapes[1]!.querySelector('svg')).toBeNull();
  });

  it('la progression du module en cases, une par etape, de ses vraies donnees', async () => {
    await rendre(etat({ module: 'independance-education', etape: 'auto-evaluation' }));
    const compte = within(feuille('feuille-module')).getByText(
      remplir(COPY['module.etapes.compte'], { f: 2, t: 5 }),
      brut,
    );
    const progression = compte.closest('.fx-progression')!;
    // Named segments, never a ring that reads as a loading (SPEC-P9 §1 ; R-DESIGN, S3 and S6).
    expect(progression.querySelector('svg')).toBeNull();
    const cases = [...progression.querySelectorAll('[data-case]')];
    expect(cases.map((c) => c.getAttribute('data-case'))).toEqual([
      'faite',
      'faite',
      'ouverte',
      'fermee',
      'fermee',
    ]);
  });

  it('aucun Bientot a l ecran du module : la cle retiree, rien de promis', async () => {
    const { container } = await rendre(etat({ module: 'independance-education', etape: 'video' }));
    expect(sansAccents(container.textContent ?? '')).not.toMatch(/bientot/i);
    expect(Object.keys(COPY)).not.toContain('module.bientot');
  });

  it('le fil dit les sept d un regard ; le module suivant est dans le parcours, ferme, et dit pourquoi', async () => {
    const { container } = await rendre(etat({ module: 'independance-education', etape: 'video' }));
    const sept = container.querySelector('.fx-ligne-sept')!;
    expect(sept.getAttribute('aria-hidden')).toBe('true');
    const etats = [
      'courant',
      'plus-tard',
      'plus-tard',
      'plus-tard',
      'plus-tard',
      'a-venir',
      'a-venir',
    ];
    expect([...sept.children].map((s) => s.getAttribute('data-etat'))).toEqual(etats);
    const stations = stationsDe(container);
    expect(stations.map((s) => s.getAttribute('data-etat'))).toEqual(etats);
    // His own is open first ; one at a time, by the name the seven share.
    const plis = stations.map((s) => s.querySelector('details')!);
    expect(plis.map((d) => d.hasAttribute('open'))).toEqual(etats.map((e) => e === 'courant'));
    expect(new Set(plis.map((d) => d.getAttribute('name'))).size).toBe(1);
    const suivant = stations[1]!;
    expect(suivant.textContent).toContain(COPY['module.parametres-tradingview.nom']);
    expect(suivant.textContent).toContain(
      remplir(COPY['rail.ferme'], { preuve: COPY['preuve.module-precedent-franchi'] }),
    );
    expect(parcoursDe(container).querySelectorAll('img, .fx-tuile, .fx-cadenas')).toHaveLength(0);
  });

  it('module 5 : le suivant est a venir, jamais promis a son franchissement', async () => {
    const { container } = await rendre(
      etat({ module: 'analyse-technique-et-gestion', etape: 'video' }),
    );
    const suivant = stationsDe(container)[5]!;
    expect(suivant.textContent).toContain(COPY['module.gestion-du-risque.nom']);
    expect(suivant.textContent).toContain(COPY['etat-ecran.module-a-venir.texte']);
    expect(suivant.textContent).not.toContain(COPY['preuve.module-precedent-franchi']);
  });
});

// The waiting screen, in the REAL state (module 1 alone, `pub.p = null`).
describe('l ecran d attente, le module 1 seul', () => {
  const M1: ModuleId = 'independance-education';
  const M2: ModuleId = 'parametres-tradingview';
  const PHRASE = 'Si je doute, alors je ne prends rien (phrase inventee).';
  const CONSIGNE =
    "Après ta prochaine séance, en démo si tu débutes, dis en une ligne comment ta phrase s'est passée, et, si tu l'as faite seul, ce qui t'a manqué.";
  const ATTENDU = etat({ module: null, retourAttendu: M2 });
  // Read raw: a sentence that carries a no-break space is not found by a normalized `getByText`.
  // A no-break space holds the number to « module »: the
  // balanced title read « Le module / 1 est fait. » on every screen.
  const brut = (el: Element | null | undefined) => el?.textContent ?? null;
  const retour = (c: ParentNode) => c.querySelector('.fx-seance');
  async function seul(f: () => Promise<void>) {
    pub.p = null;
    phraseMock.mockReset();
    vi.mocked(deposerSeanceAction).mockReset();
    try {
      await f();
    } finally {
      pub.p = TOUS;
      cleanup();
    }
  }

  it('phrase rangee, retour attendu : titre, ligne, sa phrase et un seul geste ; aucun lien vers le module 2', () =>
    seul(async () => {
      phraseMock.mockResolvedValue(PHRASE);
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      expect(phraseMock).toHaveBeenCalledWith('u-fictif', M2);
      expect(brut(screen.getByRole('heading', { level: 1 }))).toBe('Le module\u00a01 est fait.');
      expect(brut(container.querySelector('.fx-attente-ligne'))).toBe(
        "Le module 2 arrive\u00a0: il apparaîtra ici dès qu'il est disponible. En attendant, tu peux revoir le module 1.",
      );
      const r = retour(container);
      expect(brut(r?.querySelector('h2'))).toBe(COPY['seance.titre']);
      expect(r!.textContent).toContain(PHRASE);
      expect(r!.textContent).toContain(CONSIGNE);
      expect(r!.textContent).not.toContain(COPY['seance.pas-encore']);
      const liens = [...container.querySelectorAll("a:not([href^='#'])")];
      expect(liens.map((a) => a.getAttribute('href'))).toEqual([
        `/formation/${M1}/carte-fictive-1`,
      ]);
      expect(brut(liens[0])).toBe('Revoir le module 1');
      // His line's button is the filled one ; the way back to module 1 stays calm.
      expect(liens[0]!.className).toBe('fx-btn fx-btn-calme');
    }));

  it('sa phrase d abord, puis son retour, puis la ligne d attente et le chemin du module 1 ; le meme ordre sans retour', () =>
    seul(async () => {
      const suite = (a: Element, b: Element) =>
        Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      const dansLOrdre = (els: readonly (Element | null)[]) =>
        els.every((e, i) => e !== null && (i === 0 || suite(els[i - 1]!, e)));
      phraseMock.mockResolvedValue(PHRASE);
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      const r = retour(container)!;
      expect(brut(r.querySelector('.fx-miroir-reponse'))).toBe(PHRASE);
      expect(
        dansLOrdre([
          container.querySelector('h1'),
          r.querySelector('.fx-miroir-reponse'),
          r.querySelector('form'),
          container.querySelector('.fx-attente-ligne'),
          container.querySelector('a.fx-btn'),
          screen.getByRole('heading', { name: COPY['rail.titre'] }),
        ]),
      ).toBe(true);
      cleanup();
      const { container: sans } = await rendre(etat({ module: null, retourAttendu: null }), [
        'carte-fictive-1',
      ]);
      expect(
        dansLOrdre([
          sans.querySelector('h1'),
          sans.querySelector('.fx-attente-ligne'),
          sans.querySelector('a.fx-btn'),
          screen.getByRole('heading', { name: COPY['rail.titre'] }),
        ]),
      ).toBe(true);
    }));

  // The way back was the filled gesture here ; reading again is never the first call of this screen.
  it('retour deja range : ni retour ni lecture de sa phrase ; le chemin vers le module 1 reste discret', () =>
    seul(async () => {
      const { container } = await rendre(etat({ module: null, retourAttendu: null }), [
        'carte-fictive-1',
      ]);
      expect(brut(screen.getByRole('heading', { level: 1 }))).toBe('Le module\u00a01 est fait.');
      expect(retour(container)).toBeNull();
      expect(phraseMock).not.toHaveBeenCalled();
      expect(container.querySelector('.fx-ligne-gestes a')!.className).toBe('fx-btn fx-btn-calme');
    }));

  it('aucune phrase rangee : rien du retour ne s affiche, aucun autre geste', () =>
    seul(async () => {
      phraseMock.mockResolvedValue(null);
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      expect(phraseMock).toHaveBeenCalledWith('u-fictif', M2);
      expect(brut(screen.getByRole('heading', { level: 1 }))).toBe('Le module\u00a01 est fait.');
      expect(retour(container)).toBeNull();
      expect(container.querySelectorAll('button:not([popovertarget])').length).toBe(0);
    }));

  it('sa ligne part une fois au double envoi, cle du module 2, consigne vue ; « C est noté. » sans promesse', () =>
    seul(async () => {
      phraseMock.mockResolvedValue(PHRASE);
      let finir: (r: { ok: true }) => void = () => undefined;
      vi.mocked(deposerSeanceAction).mockReturnValue(
        new Promise((r) => {
          finir = r;
        }),
      );
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      const zone = screen.getByRole('textbox');
      fireEvent.change(zone, { target: { value: 'Ligne inventee de sa seance.' } });
      fireEvent.submit(zone.closest('form')!);
      fireEvent.submit(zone.closest('form')!);
      await waitFor(() => expect(deposerSeanceAction).toHaveBeenCalledTimes(1));
      const { createHash } = await import('node:crypto');
      const { enonceStockable } = await import('@/lib/pedagogie/question-libre');
      expect(vi.mocked(deposerSeanceAction).mock.calls[0]![0]).toMatchObject({
        module: M2,
        geste: 'ligne',
        reponse: 'Ligne inventee de sa seance.',
        enonceVu: createHash('sha256').update(enonceStockable(CONSIGNE)!).digest('hex'),
      });
      finir({ ok: true });
      await waitFor(() => expect(container.querySelector('.fx-etape-rangee')).not.toBeNull());
      expect(brut(container.querySelector('.fx-etape-rangee'))).toBe("C'est noté.");
      expect(deposerSeanceAction).toHaveBeenCalledTimes(1);
    }));

  // The action revalidates the page and, his return stored, the server no longer serves it
  // (`retourAttendu: null`, vue-publication.test.ts) ; the page rendered again inside the write, as Next does.
  for (const [cas, niveau] of [
    ['avec un niveau de detresse, l aide reste', 'high'],
    ['sans detresse, aucune aide', null],
  ] as const) {
    it(`sa ligne rangee puis la page rendue sans retour attendu ; « C est noté. » et le focus restent, ${cas}`, () =>
      seul(async () => {
        phraseMock.mockResolvedValue(PHRASE);
        const { container, rerender } = await rendre(ATTENDU, ['carte-fictive-1']);
        vi.mocked(deposerSeanceAction).mockImplementation(async () => {
          ouMock.mockReturnValue(etat({ module: null, retourAttendu: null }));
          rerender(await FormationPage());
          return niveau ? { ok: true, crisisLevel: niveau } : { ok: true };
        });
        const zone = screen.getByRole('textbox');
        fireEvent.change(zone, { target: { value: 'Ligne inventee de sa seance.' } });
        fireEvent.submit(zone.closest('form')!);
        await waitFor(() => expect(container.querySelector('.fx-etape-rangee')).not.toBeNull());
        expect(deposerSeanceAction).toHaveBeenCalledTimes(1);
        expect(brut(container.querySelector('.fx-etape-rangee'))).toBe("C'est noté.");
        // The focus is set by an effect once the line shows: read it once that effect ran (red under coverage).
        await waitFor(() =>
          expect(document.activeElement).toBe(container.querySelector('.fx-etape-rangee')),
        );
        expect(brut(retour(container))!.includes(COPY['carte.aide.titre'])).toBe(niveau !== null);
        // The page served again, no return due: the way back stays calm, at its place after the return.
        // With a level of distress, the help holds its own links: the way back is the only button-like one.
        const chemins = [...container.querySelectorAll('a.fx-btn')];
        expect(chemins.map((a) => a.className)).toEqual(['fx-btn fx-btn-calme']);
        expect(
          retour(container)!.compareDocumentPosition(chemins[0]!) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: COPY['etape.continuer'] }));
        expect(retour(container)).toBeNull();
      }));
  }

  it.each([
    ['de detresse', 'Si je perds encore, alors je pense au suicide.', true],
    ['calme', PHRASE, false],
  ])('sa phrase %s relue : l aide se montre avec elle, ou pas', (_nom, phrase, aide) =>
    seul(async () => {
      phraseMock.mockResolvedValue(phrase);
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      expect(container.querySelector('.fx-seance')!.textContent).toContain(phrase);
      expect(container.querySelector('.fx-seance .fx-aide a[href="tel:15"]') !== null).toBe(aide);
      // His draft carries the opaque name of the member, never shown to the next one of a shared tab.
      expect(screen.getByRole('textbox').getAttribute('data-fx-brouillon')).toMatch(
        /^fx-carte-brouillon:[0-9a-f-]{36}:/,
      );
    }),
  );

  it('sans JavaScript : sa ligne est un POST, aucun champ nomme, son bouton desactive ; aucun autre geste', () =>
    seul(async () => {
      phraseMock.mockResolvedValue(PHRASE);
      ouMock.mockReturnValue(ATTENDU);
      cartesMock.mockResolvedValue(servies(['carte-fictive-1']));
      const { renderToString } = await import('react-dom/server');
      const html = renderToString(await FormationPage());
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const form = doc.querySelector('.fx-seance form');
      expect(form?.getAttribute('method')).toBe('post');
      expect(form!.querySelectorAll('[name]').length).toBe(0);
      const envoi = form!.querySelector('button[type="submit"], button:not([type])');
      expect(envoi?.hasAttribute('disabled')).toBe(true);
      expect(doc.body.textContent).not.toContain(COPY['seance.pas-encore']);
    }));

  it('sa phrase rappelee nomme le module fait, jamais « precedent »', () =>
    seul(async () => {
      phraseMock.mockResolvedValue(PHRASE);
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      expect(brut(retour(container)?.querySelector('.fx-surtitre'))).toBe(
        'Ta phrase de la fin du module 1',
      );
      expect(container.textContent).not.toContain('précédent');
    }));

  it('la ligne d attente prend la regle de sa jumelle de fin de module, un seul bloc', () => {
    const feuille = readFileSync(path.join(import.meta.dirname, '..', 'formation.css'), 'utf8');
    expect(feuille).toContain(
      '[data-formation] .fx-miroir-arrive,\n[data-formation] .fx-attente-ligne {\n  display: block;\n',
    );
    expect(feuille.split('.fx-attente-ligne').length - 1).toBe(1);
    expect(feuille.split('.fx-miroir-arrive').length - 1).toBe(1);
  });

  // The way back was filled in the two states without a return ; now his line's button alone may be.
  it('un seul bouton plein, celui de sa ligne ; sans retour, aucun', async () => {
    // Filled = `.fx-btn` that is neither `.fx-btn-calme` nor calmed by the sheet's `[data-plein-ailleurs]` rule.
    const pleins = (c: ParentNode) =>
      [...c.querySelectorAll('a.fx-btn, button.fx-btn')]
        .filter(
          (b) =>
            !b.classList.contains('fx-btn-calme') &&
            !b.closest(
              '.fx-ouverture-avant[data-plein-ailleurs], .fx-etape-ecran[data-plein-ailleurs]',
            ),
        )
        .map((b) =>
          b.closest('.fx-seance')
            ? `${b.tagName.toLowerCase()}@retour`
            : `${b.tagName.toLowerCase()}:${brut(b)}`,
        );
    const cas: [ReturnType<typeof etat>, string | null][] = [
      [ATTENDU, PHRASE],
      [etat({ module: null, retourAttendu: null }), null],
      [ATTENDU, null],
    ];
    const vus: string[][] = [];
    for (const [e, phrase] of cas) {
      await seul(async () => {
        phraseMock.mockResolvedValue(phrase);
        vus.push(pleins((await rendre(e, ['carte-fictive-1'])).container));
      });
    }
    expect(vus).toEqual([['button@retour'], [], []]);
  });
});

describe('l epreuve qui revient le lendemain', () => {
  const M1: ModuleId = 'independance-education';
  const bloc = (c: ParentNode) => c.querySelector<HTMLElement>('[data-epreuve-attend]');
  const rappel = async (e: OuEnEst) => bloc((await rendre(e, ['carte-fictive-1'])).container);
  afterEach(() => {
    revientMock.mockReset().mockResolvedValue(null);
    vi.mocked(reportError).mockClear();
  });

  it('rien qui attend : aucun bloc ; elle attend : son nom, sa phrase, un geste calme vers elle, dans les deux ecrans', async () => {
    const etats = [
      etat({ module: null }),
      etat({ module: 'parametres-tradingview', etape: 'video' }),
    ];
    for (const e of etats) {
      expect(await rappel(e)).toBeNull();
      cleanup();
      revientMock.mockResolvedValue({ module: M1, commencee: false });
      const b = (await rappel(e))!;
      expect(b.querySelector('h2')!.textContent).toBe("L'épreuve\u00a0· Module 1");
      expect(b.querySelector('p')!.textContent).toBe("L'épreuve t'attend, sur d'autres marchés.");
      const liens = [...b.querySelectorAll('a')];
      expect(liens.map((a) => [a.getAttribute('href'), a.textContent, a.className])).toEqual([
        [adresseEpreuve(M1), 'Repasser', 'fx-btn fx-btn-calme'],
      ]);
      expect(liens[0]!.getAttribute('aria-label')).toBe("Repasser l'épreuve");
      cleanup();
      revientMock.mockResolvedValue(null);
    }
  });

  it('commencee : elle dit qu il reprend, et son lien la nomme', async () => {
    revientMock.mockResolvedValue({ module: M1, commencee: true });
    const b = (await rappel(etat({ module: null })))!;
    expect(b.querySelector('p')!.textContent).toBe('Ton épreuve est commencée.');
    const lien = b.querySelector('a')!;
    expect([lien.textContent, lien.getAttribute('aria-label')]).toEqual([
      'Continuer',
      COPY['etape.continuer-vers'].replace('{etape}', () => COPY['test.libelle']),
    ]);
  });

  it('lue pour lui, sur les modules publies ; en panne, elle se tait et la page tient', async () => {
    revientMock.mockRejectedValue(new Error('lecture-fictive'));
    const b = await rappel(etat({ module: null }));
    expect(b).toBeNull();
    expect(revientMock).toHaveBeenCalledWith('u-fictif', [...TOUS]);
    expect(screen.getByRole('heading', { level: 1 })).toBeTruthy();
    expect(vi.mocked(reportError)).toHaveBeenCalled();
  });

  it('sa ligne sur sa phrase est due : elle est seule, ni epreuve ni revision a cote, dans les deux ecrans', async () => {
    revientMock.mockResolvedValue({ module: M1, commencee: false });
    phraseMock.mockResolvedValue('Si je doute, alors je ne prends rien (phrase inventee).');
    pub.p = null;
    try {
      const { container } = await rendre(
        etat({ module: null, retourAttendu: 'parametres-tradingview' }),
        ['carte-fictive-1'],
      );
      expect(container.querySelector('.fx-seance')).not.toBeNull();
      expect([bloc(container), container.querySelector('[data-bloc-a-revoir]')]).toEqual([
        null,
        null,
      ]);
    } finally {
      pub.p = TOUS;
      cleanup();
    }
    expect(await rappel(etat({ module: 'parametres-tradingview', seance: true }))).toBeNull();
  });

  it('une ligne a la fois sous un module : l epreuve prend la place de la revision, jamais les deux ; arretees, elle reste', async () => {
    revientMock.mockResolvedValue({ module: M1, commencee: false });
    const ou = etat({ module: 'parametres-tradingview', etape: 'video' });
    expect((await rappel(ou))!.parentElement!.hasAttribute('data-bloc-a-revoir')).toBe(true);
    cleanup();
    choixMock.mockResolvedValueOnce({ revisionsArretees: true, suiviRefuse: false });
    expect(await rappel(ou)).not.toBeNull();
  });

  it('le module fait, le point de l epreuve mene a ses reponses corrigees ; tant qu elle attend, au rappel seul', async () => {
    // Module 1 alone, as it opens: its exam is the point right before the module to come.
    pub.p = null;
    const auPointDAvant = async () => {
      const { container } = await rendre(etat({ module: null }), ['carte-fictive-1']);
      expect(container.querySelector('.fx-ligne-point a')).toBeNull();
      fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' });
      const mots = container.querySelector('.fx-ligne-point')!;
      expect(mots.textContent).toContain(COPY['test.libelle']);
      return [...mots.querySelectorAll('a')].map((l) => [l.getAttribute('href'), l.textContent]);
    };
    try {
      expect(await auPointDAvant()).toEqual([[adresseEpreuve(M1), COPY['epreuve.corrigees']]]);
      cleanup();
      revientMock.mockResolvedValue({ module: M1, commencee: false });
      expect(await auPointDAvant()).toEqual([]);
    } finally {
      pub.p = TOUS;
    }
  });

  it('avant Commencer, rien n est lu', async () => {
    await rappel(etat({ entreeVue: false }));
    expect(revientMock).not.toHaveBeenCalled();
  });
});

describe('la porte de la pratique', () => {
  const porte = () => screen.queryByRole('link', { name: 'La pratique' });
  const faits = (module: ModuleId, sauf = '') => ({
    [module]: {
      soumis: new Set(
        moduleParcours(module)
          .etapes.map((e) => e.type)
          .filter((t) => t !== sauf),
      ),
      videoValidee: true,
    },
  });
  afterEach(() => actesMock.mockReturnValue({}));

  it('le module 5 fait, elle mene a la pratique, sur l ecran de fin et sur un module en cours', async () => {
    actesMock.mockReturnValue(faits(MODULE_PRATIQUE));
    for (const ou of [etat({ module: null }), etat({ module: chaineOuverte()[0]!.id })]) {
      await rendre(ou);
      expect(porte()?.getAttribute('href')).toBe('/formation/pratique');
      expect(screen.getAllByRole('heading', { level: 2, name: 'La pratique' })).toHaveLength(1);
      cleanup();
    }
  });

  it('une etape du module 5 manque, ou un autre module fait : aucune porte', async () => {
    for (const actes of [
      {},
      faits(MODULE_PRATIQUE, 'compte-rendu'),
      faits(chaineOuverte()[0]!.id),
    ]) {
      actesMock.mockReturnValue(actes);
      await rendre(etat({ module: null }));
      expect(porte()).toBeNull();
      cleanup();
    }
  });
});

describe('tout est fait : Revoir tes modules', () => {
  it('le titre, la liste du parcours, chaque module franchi et jamais dit valide, aucun controle', async () => {
    const { container } = await rendre(etat({ module: null }));
    // This screen became the waiting screen ; under `TOUS` the last
    // published module is module 5. Same rigour: the exact title.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Le module\u00a05 est fait.',
    );
    // Its links only move within the page, its buttons only open a sheet: nothing to do here.
    expect(
      container.querySelectorAll("a:not([href^='#']), button:not([popovertarget]), iframe").length,
    ).toBe(0);
    const stations = stationsDe(container);
    expect(stations).toHaveLength(7);
    for (const s of stations.slice(0, 5)) expect(s.textContent).toContain(COPY['rail.franchi']);
    expect(stations.some((s) => s.textContent!.includes(COPY['etat-module.valide']))).toBe(false);
    expect(Object.keys(COPY).filter((k) => k.startsWith('premier-pas.'))).toEqual([]);
  });

  it('la ligne : chaque etape du module faite, puis le module a venir, devant lui', async () => {
    const { container } = await rendre(etat({ module: null }));
    const total = moduleParcours(chaineOuverte().at(-1)!.id).etapes.length;
    const ligne = screen.getByRole('slider');
    expect([ligne.getAttribute('aria-valuenow'), ligne.getAttribute('aria-valuemax')]).toEqual([
      String(total + 1),
      String(total + 1),
    ]);
    expect(container.querySelector('[data-ligne-mot="chip"]')!.textContent).toBe('Module 6');
  });

  // The line of the module to come, pinned on THIS page too, read
  // raw (its no-break space before « : »), under the five published modules of `TOUS`, all done.
  it('les cinq modules publies et faits : « Le module 5 est fait. » et la ligne du module 6 qui arrive, ici', async () => {
    const { container } = await rendre(etat({ module: null }));
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Le module\u00a05 est fait.',
    );
    expect(container.querySelector('.fx-attente-ligne')?.textContent).toBe(
      'Le module 6 arrive' +
        String.fromCharCode(0xa0) +
        ": il apparaîtra ici dès qu'il est disponible. En attendant, tu peux revoir le module 5.",
    );
  });

  it('la mention de risque se retrouve sur cette page, avant et apres Commencer', async () => {
    const premier = chaineOuverte()[0]!.id;
    for (const ou of [
      etat({ entreeVue: false }),
      etat({ module: premier }),
      etat({ module: null }),
    ]) {
      await rendre(ou);
      expect(screen.getByText(COPY['entree.risque.texte'], brut)).toBeTruthy();
      expect(screen.getByText(COPY['entree.risque.date'], brut)).toBeTruthy();
      cleanup();
    }
  });
});

describe('ecran d entree (L3-bis, visuel p8)', () => {
  // The line no longer counts the open modules
  // in one key ; the promise, then the one of two sentences that says true, both states rendered: the five modules of
  // `TOUS`, then module 1 alone (`pub.p = null`, the single source).
  it('sous le titre, la ligne de ce que le membre sait faire au bout des modules ouverts (visuel p9)', async () => {
    await rendre(etat({ entreeVue: false }));
    expect(document.querySelector('.fx-ligne-vue:not([id]) .fx-ligne-dit')!.textContent).toBe(
      COPY['entree.promesse'],
    );
    // The order of the modules is under the path, where he sees them.
    const ligne = parcoursDe().querySelector('.fx-ligne-dit')!;
    const n = chaineOuverte().length;
    expect(ligne.textContent).toBe(remplir(COPY['entree.modules.plusieurs'], { total: 7, n }));
    // A published module is « disponible », never
    // « ouvert » (the word of what the member can open, station by station) ; as strict, only the word changes.
    expect(ligne.textContent).toContain('les 5 premiers sont disponibles');
    expect(ligne.textContent).not.toMatch(/[{}]/);
    cleanup();
    pub.p = null;
    try {
      const { container } = await rendre(etat({ entreeVue: false }));
      const seul = parcoursDe(container).querySelector('.fx-ligne-dit')!;
      expect(seul.textContent).toBe(remplir(COPY['entree.modules.un'], { total: 7 }));
      expect(seul.textContent!.split(String.fromCharCode(0xa0)).join(' ')).toContain(
        '7 modules sont prévus : le premier est disponible',
      );
    } finally {
      pub.p = TOUS;
    }
  });

  // Once a second module is published, the same screen said « ouverts » then « Fermé »
  // for the same module. Two modules published, then five: the entry and the path never say « ouvert(s) » while a
  // station says « Fermé » ; the real state (module 1 alone): the two sentences, exactly.
  it('deux modules publies puis cinq, rien ne dit ouvert pres d une station Fermé ; module 1 seul, ses deux phrases exactes', async () => {
    const espaces = (t: string | null) => (t ?? '').split(String.fromCharCode(0xa0)).join(' ');
    const lignes = (c: HTMLElement) => [
      espaces(parcoursDe(c).querySelector('.fx-ligne-dit')!.textContent),
      espaces(c.querySelector('#feuille-methode > div > .fx-ligne-source')!.textContent),
    ];
    try {
      for (const p of [new Set([...TOUS].slice(0, 2)), TOUS]) {
        pub.p = p;
        const { container } = await rendre(etat({ entreeVue: false }));
        const fermes = [...container.querySelectorAll('.fx-ligne-station-corps > p')].filter((e) =>
          e.textContent!.startsWith('Fermé'),
        );
        expect(fermes).toHaveLength(p.size - 1);
        for (const l of lignes(container)) expect(l).not.toMatch(/\bouverts?\b/i);
        expect(espaces(container.textContent)).not.toMatch(/\bouverts?\b/i);
        cleanup();
      }
      pub.p = null;
      const { container } = await rendre(etat({ entreeVue: false }));
      expect(lignes(container)).toEqual([
        '7 modules sont prévus : le premier est disponible, les autres arrivent un par un.',
        '1 module disponible sur 7 · 19 min de vidéo',
      ]);
    } finally {
      pub.p = TOUS;
    }
  });

  it('la methode en schema : cinq noeuds dans l ordre, derriere « Aller plus loin » du parcours, sa note vraie', async () => {
    await rendre(etat({ entreeVue: false }));
    const methode = screen
      .getByRole('heading', { name: COPY['methode.titre'], hidden: true })
      .closest('section')!;
    // Style A: each node carries its number (01 to 05, hidden from a reader, the list says the order), then its name.
    const noeuds = within(methode).getAllByRole('listitem', FERMEE);
    expect(
      noeuds.map((li) => [
        li.querySelector('.fx-methode-numero')?.textContent,
        li.querySelector('.fx-methode-numero')?.getAttribute('aria-hidden'),
      ]),
    ).toEqual(['01', '02', '03', '04', '05'].map((n) => [n, 'true']));
    for (const li of noeuds)
      expect(li.textContent).toBe(
        `${li.querySelector('.fx-methode-numero')?.textContent}${li.querySelector('.fx-methode-nom')?.textContent}`,
      );
    expect(noeuds.map((li) => li.querySelector('.fx-methode-nom')?.textContent)).toEqual([
      COPY['etape.type.video'],
      COPY['etape.type.carte'],
      COPY['etape.type.auto-evaluation'],
      COPY['etape.type.question-libre'],
      COPY['test.libelle'],
    ]);
    const liste = remplir(COPY['liste.et'], { a: 4, b: 5 });
    expect(within(methode).getByText(remplir(COPY['methode.note'], { liste }), brut)).toBeTruthy();
    expect(methode.closest('[popover]')).toBe(feuille('feuille-methode'));
    const plus = parcoursDe().querySelector('[popovertarget="feuille-methode"]')!;
    expect(plus.textContent).toBe(COPY['scene.loin']);
    // What the entry used to say under its button is there too, whole.
    expect(feuille('feuille-methode').textContent).toContain(COPY['entree.texte']);
  });

  it('le parcours : sept modules, la promesse, le compte de ses etapes, ce qui ouvre un module ferme ; plus aucune barre ni image', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    const stations = stationsDe(container);
    expect(stations).toHaveLength(7);
    expect(stations.filter((s) => s.getAttribute('aria-current') === 'step')).toEqual([
      stations[0],
    ]);
    expect(stations[0]!.textContent).toContain(COPY['rail.ici']);
    for (const [i, m] of chaineOuverte().entries())
      expect(stations[i]!.textContent).toContain(COPY[`module.${m.id}.promesse` as CleCopy]);
    expect(stations[2]!.textContent).toContain(COPY['rail.sans-video']);
    for (const i of [5, 6])
      expect(stations[i]!.textContent).toContain(COPY['etat-ecran.module-a-venir.texte']);
    // His own says how many steps are done, in words ; a closed one would only say « 0 ».
    const compte = remplir(COPY['module.etapes.compte'], { f: 0, t: 5 });
    expect(stations.map((s) => s.textContent!.includes(compte))).toEqual([
      true,
      ...Array.from({ length: 6 }, () => false),
    ]);
    const ferme = remplir(COPY['rail.ferme'], { preuve: COPY['preuve.module-precedent-franchi'] });
    for (const i of [1, 2, 3, 4]) expect(stations[i]!.textContent).toContain(ferme);
    // Each name carries its state for the line, which draws its point beside it.
    expect(
      [...container.querySelectorAll('summary')].map((s) => s.getAttribute('data-ligne-station')),
    ).toEqual(stations.map((s) => s.getAttribute('data-etat')));
    expect(parcoursDe(container).querySelectorAll('img, [data-case], .fx-tuile')).toHaveLength(0);
    // The open modules on seven, and the length of their videos.
    expect(feuille('feuille-methode').textContent).toContain(
      remplir(COPY['rail.resume.plusieurs'], { ouverts: 5, total: 7, duree: '3 h 03' }),
    );
  });

  // The sentence on who reads left the entry for the one-time screen « Avant de commencer », where it comes before any
  // answer (avant-de-commencer/page.test.tsx holds its presence there).
  it('la phrase qui lit ne vit plus sur l entree, sans seconde cle qui la dise', async () => {
    await rendre(etat({ entreeVue: false }));
    expect(screen.queryByText(COPY['qui-lit.phrase'])).toBeNull();
    const autres = Object.entries(COPY)
      .filter(([cle, valeur]) => cle !== 'qui-lit.phrase' && /qui lit/i.test(valeur))
      .map(([cle]) => cle);
    expect(autres).toEqual([]);
  });

  it('le texte d entree dit toute la video d abord quand le module en a une, puis le cours ecrit', () => {
    expect(sansAccents(COPY['entree.texte'])).toBe(
      "Les modules se suivent dans le meme ordre pour tout le monde. Dans chacun, tu regardes d'abord toute la video quand il en a une, puis tu lis son cours ecrit, chapitre par chapitre.",
    );
    // The accents too, in their order (meme: circumflex, video and ecrit: acute), so "meme" fails.
    const marques = [...COPY['entree.texte'].normalize('NFD')]
      .filter((c) => c.match(MARQUES))
      .map((c) => c.codePointAt(0));
    expect(marques).toEqual([0x302, 0x301, 0x301]);
  });
});

describe('images de la formation (visuel p8 §5, recherche W2)', () => {
  it('aucune image, aucune tuile, aucun fond CSS sur l entree, le module et le parcours : la lumiere seule', async () => {
    for (const ou of [
      etat({ entreeVue: false }),
      etat({ module: chaineOuverte()[0]!.id, etape: 'carte' }),
      etat({ module: null }),
    ]) {
      const { container } = await rendre(ou);
      expect(container.querySelectorAll('img, .fx-tuile, .fx-pile')).toHaveLength(0);
      expect(container.querySelectorAll('[style*="background"]')).toHaveLength(0);
      expect(container.querySelectorAll('canvas')).toHaveLength(1);
      cleanup();
    }
  });
});

/**
 * Visuel p8, step C: the drawing of a module (schema-module.tsx), large under the poster of the module screen with its
 * legend ; since the p9, never in a station of the path (unreadable at that size, SPEC-P9 §2).
 */
describe('schemas des modules (visuel p8 etape C)', () => {
  const titreSchema = (id: ModuleId) => COPY[`schema-module.${id}.titre` as CleCopy];

  it('le schema du module, en grand, dans sa feuille, apres ses etapes, avec sa legende', async () => {
    for (const m of chaineOuverte()) {
      await rendre(etat({ module: m.id, etape: 'carte' }), ['carte-fictive-1']);
      const f = within(feuille('feuille-module'));
      // The grid is HTML, a figure named by its visible title ; every other drawing, an image named by its title.
      const schema =
        m.id === 'independance-education'
          ? f.getByRole('figure', { name: titreSchema(m.id), hidden: true })
          : f.getByRole('img', { name: titreSchema(m.id), hidden: true });
      expect([m.id, schema.getAttribute('data-taille')]).toEqual([m.id, 'grand']);
      const figure = schema.closest('figure')!;
      const etapes = feuille('feuille-module').querySelector('.fx-etapes')!;
      expect([
        m.id,
        !!(etapes.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING),
      ]).toEqual([m.id, true]);
      expect(figure.querySelector('figcaption')!.textContent).toBe(
        COPY[`schema-module.${m.id}.legende` as CleCopy],
      );
      expect(document.querySelectorAll('.fx-schema-dessin')).toHaveLength(
        m.id === 'independance-education' ? 0 : 1,
      );
      cleanup();
    }
  });

  it('pendant la video, l auto-evaluation, la question libre et le test, le dessin du module quitte l ecran ; aux autres etapes il reste', async () => {
    const partout = ['auto-evaluation', 'question-libre', 'test-de-notion'];
    // Module 3 is served without its video: every other module opens on that step.
    const sansDessin = ['video', ...partout];
    for (const m of chaineOuverte()) {
      const types = m.etapes.map((e) => e.type);
      expect([m.id, types]).toEqual([m.id, expect.arrayContaining(['carte', ...partout])]);
      for (const type of types) {
        const { container } = await rendre(etat({ module: m.id, etape: type }), [
          'carte-fictive-1',
        ]);
        // The screen of the module is there in every case: only its drawing goes, words and figure.
        expect(container.querySelector('.fx-ligne-module')).not.toBeNull();
        const la = !sansDessin.includes(type);
        const dessin = container.querySelector('.fx-schema') !== null;
        expect([m.id, type, dessin]).toEqual([m.id, type, la]);
        const legende = COPY[`schema-module.${m.id}.legende` as CleCopy];
        expect([m.id, type, container.textContent!.includes(legende)]).toEqual([m.id, type, la]);
        cleanup();
      }
    }
  });

  it('un module sans dessin garde ses etapes dans sa feuille', async () => {
    const id: ModuleId = 'gestion-du-risque';
    const { container } = await rendre(etat({ module: id, etape: null }));
    expect(container.querySelector('.fx-schema')).toBeNull();
    expect(feuille('feuille-module').querySelector('.fx-etapes')).not.toBeNull();
  });

  it('aucune station ne porte de schema, quelle que soit la courante, ni quand tout est fait', async () => {
    for (const m of chaineOuverte()) {
      const ou = etat({ module: m.id, etape: m.etapes[0]!.type });
      const { container } = render(<ParcoursVue stations={stationsDuParcours(ou)} />);
      expect([m.id, container.querySelectorAll('.fx-schema-dessin').length]).toEqual([m.id, 0]);
      cleanup();
    }
    const { container } = await rendre(etat({ module: null }));
    expect(container.querySelectorAll('.fx-schema-dessin')).toHaveLength(0);
  });
});

describe('le lecteur apres le premier appui', () => {
  const src = (c: HTMLElement) => c.querySelector('iframe')?.getAttribute('src') ?? null;

  it('module 5 : chaque partie reste joignable pendant la lecture, sans recharger', async () => {
    const id: ModuleId = 'analyse-technique-et-gestion';
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    fireEvent.click(boutonDeLaColonne(remplir(COPY['lecteur.regarder-partie'], { i: 1 })));
    expect(new URL(src(container)!).pathname).toBe(`/video/${principales(id)[0]}`);
    fireEvent.click(boutonDeLaColonne(remplir(COPY['lecteur.regarder-partie'], { i: 2 })));
    expect(new URL(src(container)!).pathname).toBe(`/video/${principales(id)[1]}`);
    expect(container.querySelector('iframe')!.getAttribute('title')).toBe(
      remplir(COPY['lecteur.titre-partie'], { n: 5, i: 2, t: 2 }),
    );
    fireEvent.click(boutonDeLaColonne(remplir(COPY['lecteur.regarder-partie'], { i: 1 })));
    expect(new URL(src(container)!).pathname).toBe(`/video/${principales(id)[0]}`);
  });

  it('aucun controle mort, a aucun instant : apres chaque appui, chaque bouton present change la video ou son propre etat', async () => {
    // What he can reach: the room while it stands (the page behind is hidden), the page otherwise.
    const ecran = (c: HTMLElement) => c.querySelector<HTMLElement>('.fx-av') ?? c;
    // The video on screen, and what each button says of itself (pressed, open): the subtitles change the second.
    const vueDe = (c: HTMLElement) => [
      src(c),
      ecran(c).dataset['vue'],
      ...[...ecran(c).querySelectorAll('button:not([popovertarget])')].map((b) =>
        [b.getAttribute('aria-pressed'), b.getAttribute('aria-expanded')].join(),
      ),
    ];
    for (const m of chaineOuverte()) {
      const ou = etat({ module: m.id, etape: m.etapes[0]!.type });
      const rejouer = async (chemin: readonly number[]) => {
        // His choice of subtitles is kept on the device: each replay starts on a new one.
        window.localStorage.clear();
        const { container } = await rendre(ou);
        for (const i of chemin)
          fireEvent.click(ecran(container).querySelectorAll('button:not([popovertarget])')[i]!);
        return container;
      };
      let chemins: number[][] = [[]];
      for (let profondeur = 0; profondeur < 3; profondeur++) {
        const suivants: number[][] = [];
        for (const chemin of chemins) {
          const avant = await rejouer(chemin);
          const n = ecran(avant).querySelectorAll('button:not([popovertarget])').length;
          const vue = JSON.stringify(vueDe(avant));
          cleanup();
          for (let i = 0; i < n; i++) {
            const apres = await rejouer([...chemin, i]);
            const change = JSON.stringify(vueDe(apres)) !== vue;
            expect([m.id, chemin, i, change]).toEqual([m.id, chemin, i, true]);
            cleanup();
            suivants.push([...chemin, i]);
          }
        }
        chemins = suivants;
      }
    }
  });
});

describe('le dessin de l entree est un decor (passe des pages, etape D ; style A)', () => {
  it('la toile est cachee aux lecteurs d ecran, rien a y atteindre, aucun nom dessus avant ses etapes ; le titre hors d elle', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    const titre = screen.getByRole('heading', { level: 1 });
    expect(titre.id).toBe('entree-titre');
    expect(container.querySelector('.fx-ligne-noms')).toBeNull();
    for (const s of ['.fx-ligne-toile', '.fx-ligne-voile']) {
      const decor = container.querySelector(s)!;
      expect([s, decor.getAttribute('aria-hidden')]).toEqual([s, 'true']);
      expect([s, decor.querySelector('a, button, [tabindex]'), decor.contains(titre)]).toEqual([
        s,
        null,
        false,
      ]);
    }
    // No stop before he has begun: nothing to slide on, no slider that would say so.
    expect(screen.queryByRole('slider')).toBeNull();
  });

  it('« Ton parcours » s ouvre par son adresse et rend la main au titre ; chaque vue nomme sa cible', async () => {
    for (const [ou, retour] of [
      [etat({ entreeVue: false }), 'entree-titre'],
      [etat({ module: chaineOuverte()[0]!.id, etape: 'carte' }), 'module-en-cours-titre'],
      [etat({ module: null }), 'module-en-cours-titre'],
    ] as const) {
      const { container } = await rendre(ou);
      const vue = parcoursDe(container);
      expect(vue.getAttribute('tabindex')).toBe('-1');
      expect(vue.getAttribute('aria-labelledby')).toBe('parcours-titre');
      const retours = [...vue.querySelectorAll("a[href^='#']")].map((a) => a.getAttribute('href'));
      expect(new Set(retours)).toEqual(new Set([`#${retour}`]));
      expect(container.querySelector(`#${retour}`)!.getAttribute('tabindex')).toBe('-1');
      expect(
        container.querySelectorAll('.fx-ligne-vue:not([id]) a[href="#ton-parcours"]').length,
      ).toBeGreaterThan(0);
      cleanup();
    }
  });
});

describe('le chemin de l ecran du module vers ses cartes', () => {
  const id = chaineOuverte()[0]!.id;
  const NOMS = ['carte-fictive-a', 'carte-fictive-b', 'carte-fictive-c'];
  const carteDe = (nom: string) => `/formation/${id}/${nom}`;
  /** Every link of the steps section, with the state of its step and its words. */
  const liensDesEtapes = () =>
    [
      ...screen
        .getByRole('heading', { name: COPY['formation.etapes'], hidden: true })
        .closest('section')!
        .querySelectorAll('a'),
    ].map((a) => ({
      href: a.getAttribute('href'),
      etat: a.closest('li')?.getAttribute('data-etat') ?? null,
      texte: a.textContent,
    }));
  const libelle = expect.stringContaining(COPY['etape.type.carte']);

  it('etape carte ouverte : un lien, vers la carte en cours que ouEnEst calcule avec les cartes servies', async () => {
    // Without the cards ouEnEst names no card ; with them, the third is the one he is on (fictive).
    ouMock.mockImplementation((_lu: unknown, _t: Date, cartes?: { noms: readonly string[] }) =>
      etat({ module: id, etape: 'carte', carte: cartes ? cartes.noms[2]! : null }),
    );
    cartesMock.mockResolvedValue(servies(NOMS));
    render(await FormationPage());
    expect(liensDesEtapes()).toEqual([
      { href: carteDe('carte-fictive-c'), etat: 'ouverte', texte: libelle },
    ]);
    expect(cartesMock).toHaveBeenCalledTimes(1);
    expect(cartesMock).toHaveBeenCalledWith(id);
    expect(ouMock).toHaveBeenLastCalledWith(expect.anything(), expect.any(Date), {
      module: id,
      noms: NOMS,
    });
  });

  it('etape carte faite : un lien vers la premiere carte', async () => {
    await rendre(etat({ module: id, etape: 'auto-evaluation' }), NOMS);
    expect(liensDesEtapes()).toEqual([
      { href: carteDe('carte-fictive-a'), etat: 'faite', texte: libelle },
    ]);
  });

  it('etape carte fermee : aucun lien, et les cartes lues pour l ouverture seulement', async () => {
    await rendre(etat({ module: id, etape: 'video' }), NOMS);
    expect(liensDesEtapes()).toEqual([]);
    // L4C-3: at the opening (the video step open) the cards are read once, for the opening they carry, never for a link.
    // What the module teaches is worked out from those same cards, for its sheet: no read more.
    expect(cartesMock).toHaveBeenCalledTimes(1);
  });

  it('ouverte, toutes ses cartes franchies : la premiere, jamais une etape ouverte sans chemin', async () => {
    await rendre(etat({ module: id, etape: 'carte', carte: null }), NOMS);
    expect(liensDesEtapes()).toEqual([
      { href: carteDe('carte-fictive-a'), etat: 'ouverte', texte: libelle },
    ]);
  });

  it('lecture des cartes refusee : l ecran tient, sans lien (aucun controle mort)', async () => {
    ouMock.mockReturnValue(etat({ module: id, etape: 'carte' }));
    cartesMock.mockRejectedValue(new Error('refus fictif'));
    render(await FormationPage());
    expect(liensDesEtapes()).toEqual([]);
    expect(
      screen.getByRole('heading', { name: COPY['formation.etapes'], hidden: true }),
    ).toBeTruthy();
  });
});

describe('le retour sur sa phrase en tete du module 2, donnees fictives', () => {
  const id: ModuleId = 'parametres-tradingview';
  const PHRASE = 'Si je doute, alors je ne prends rien (phrase inventee).';
  afterEach(() => {
    cleanup();
    phraseMock.mockReset();
  });

  it('retour du : son ecran en tete, sa phrase relue ; ni video offerte, ni ouverture, ni porte lues', async () => {
    phraseMock.mockResolvedValue(PHRASE);
    const { container } = await rendre(etat({ module: id, seance: true }));
    expect(phraseMock).toHaveBeenCalledWith('u-fictif', id);
    const action = container.querySelector('.fx-module-action')!;
    expect(within(action as HTMLElement).getByText(COPY['seance.titre'])).toBeTruthy();
    expect(within(action as HTMLElement).getByText(PHRASE)).toBeTruthy();
    expect(screen.queryByRole('button', { name: COPY['lecteur.regarder'] })).toBeNull();
    expect(screen.queryByRole('button', { name: COPY['lecteur.revoir'] })).toBeNull();
    // His sentence is the title of the screen: the name of the module gives way, the promise and its links wait.
    expect(container.querySelector('.fx-ligne-point')).toBeNull();
    // His before-test comes after this return: the drawing of the module waits for both.
    expect(container.querySelector('.fx-schema')).toBeNull();
    expect(avantMock).not.toHaveBeenCalled();
    expect(questionsMock).not.toHaveBeenCalled();
  });

  it('retour range : aucun ecran du retour, sa phrase non lue, la video offerte (temoin)', async () => {
    await rendre(etat({ module: id, etape: 'video' }));
    expect(phraseMock).not.toHaveBeenCalled();
    expect(screen.queryByText(COPY['seance.titre'])).toBeNull();
    expect(boutonDeLaColonne()).toBeTruthy();
  });

  it('sa phrase illisible : la page tombe par sa barriere, jamais un module sans controle', async () => {
    phraseMock.mockRejectedValue(new Error('base fictive'));
    ouMock.mockReturnValue(etat({ module: id, seance: true }));
    await expect(FormationPage()).rejects.toThrow('formation.page');
  });
});

/**
 * Each written field of this page is served with a token the page signs
 * at its render, under the target its action reads back (the key and the moment of its row), and its screen sends the
 * FIRST token it received: the page served again before the send (every action revalidates it, as Next does) never
 * dates the field from then. Real tokens under the fictive secret of the bench (vitest.config.ts) ; only `Date` is
 * replaced, the timers of the waits stay real. Fictive data only.
 */
describe('l heure d affichage des reponses ecrites, signee par la page a son rendu', () => {
  const MEMBRE = 'u-fictif';
  const M1: ModuleId = 'independance-education';
  const M2: ModuleId = 'parametres-tradingview';
  const NOMS = ['carte-fictive-a', 'carte-fictive-b'];
  const QUESTION = {
    questionKey: `${M1}.question-fictive`,
    enonce: 'Question inventee ?',
    enonceVu: 'f'.repeat(64),
  };
  /** The opening of module 1 at its first step, its question « avant » posed (none stored yet). */
  const OUVERTURE: Ouverture = {
    objectifs: ['objectif invente pour ce banc'],
    citation: null,
    avant: QUESTION,
  };
  const PHRASE = 'Si je doute, alors je ne prends rien (phrase inventee).';
  /** The page served, then served again by a revalidation two minutes later ; the send comes after both. */
  const T1 = new Date('2026-11-29T10:00:00.000Z');
  const T2 = new Date('2026-11-29T10:02:00.000Z');
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    vi.clearAllMocks();
    phraseMock.mockReset();
    pub.p = TOUS;
  });
  /** Served at T1, then the page served again at T2 inside the same screen, before he writes. */
  async function servirPuisResservir(servir: () => ReturnType<typeof rendre>) {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T1);
    const { rerender } = await servir();
    vi.setSystemTime(T2);
    rerender(await FormationPage());
  }
  const ecrire = (texte: string) => {
    const zone = screen.getByRole('textbox');
    fireEvent.change(zone, { target: { value: texte } });
    fireEvent.submit(zone.closest('form')!);
  };
  /** The token the action received with its entry (its key `affichage`). */
  const jetonRecu = (entree: unknown): unknown => (entree as { affichage?: unknown }).affichage;
  /** The hour, in ms, a token carries for this member and this target, read now (T2), or null. */
  const heure = (jeton: unknown, cible: string): number | null =>
    heureAffichage(jeton, MEMBRE, cible)?.getTime() ?? null;

  it('question apres : servie a T1 puis la page servie de nouveau a T2 avant l envoi, l action recoit l heure T1 sous sa cle et le moment apres', async () => {
    await servirPuisResservir(() =>
      rendre(etat({ module: M1, etape: 'question-libre' }), NOMS, { apres: QUESTION }),
    );
    vi.mocked(deposerQuestionLibreAction).mockResolvedValue({ ok: true });
    ecrire('Texte invente pour ce banc.');
    await waitFor(() => expect(deposerQuestionLibreAction).toHaveBeenCalledTimes(1));
    const jeton = jetonRecu(vi.mocked(deposerQuestionLibreAction).mock.calls[0]![0]);
    expect(heure(jeton, CIBLES.ecrit(QUESTION.questionKey, 'apres'))).toBe(T1.getTime());
    // The same key under another moment reads no hour: a page that signs the moment « avant » is seen here.
    expect(heure(jeton, CIBLES.ecrit(QUESTION.questionKey, 'avant'))).toBeNull();
  });

  it('question avant : servie a T1 puis la page servie de nouveau a T2 avant l envoi, l action recoit l heure T1 sous sa cle et le moment avant', async () => {
    await servirPuisResservir(() =>
      rendre(etat({ module: M1, etape: 'video' }), [], { ouverture: OUVERTURE }),
    );
    vi.mocked(deposerQuestionLibreAction).mockResolvedValue({ ok: true });
    ecrire('Texte invente pour ce banc.');
    await waitFor(() => expect(deposerQuestionLibreAction).toHaveBeenCalledTimes(1));
    const jeton = jetonRecu(vi.mocked(deposerQuestionLibreAction).mock.calls[0]![0]);
    expect(heure(jeton, CIBLES.ecrit(QUESTION.questionKey, 'avant'))).toBe(T1.getTime());
    expect(heure(jeton, CIBLES.ecrit(QUESTION.questionKey, 'apres'))).toBeNull();
  });

  it('retour de seance en tete du module 2 : servi a T1 puis la page servie de nouveau a T2 avant l envoi, l action recoit l heure T1 sous la cle de seance du module', async () => {
    phraseMock.mockResolvedValue(PHRASE);
    await servirPuisResservir(() => rendre(etat({ module: M2, seance: true })));
    vi.mocked(deposerSeanceAction).mockResolvedValue({ ok: true });
    ecrire('Ligne inventee de sa seance.');
    await waitFor(() => expect(deposerSeanceAction).toHaveBeenCalledTimes(1));
    const entree = vi.mocked(deposerSeanceAction).mock.calls[0]![0];
    expect(entree).toMatchObject({ module: M2 });
    const jeton = jetonRecu(entree);
    expect(heure(jeton, CIBLES.ecrit(cleSeance(M2), MOMENT_SEANCE))).toBe(T1.getTime());
    expect(heure(jeton, CIBLES.ecrit(cleSeance(M2), 'avant'))).toBeNull();
  });

  it('retour de seance de l ecran d attente : servi a T1 puis la page servie de nouveau a T2 avant l envoi, l action recoit l heure T1 sous la cle de seance du module 2', async () => {
    // Module 1 alone published and done, his return due on module 2.
    pub.p = null;
    phraseMock.mockResolvedValue(PHRASE);
    await servirPuisResservir(() =>
      rendre(etat({ module: null, retourAttendu: M2 }), ['carte-fictive-1']),
    );
    vi.mocked(deposerSeanceAction).mockResolvedValue({ ok: true });
    ecrire('Ligne inventee de sa seance.');
    await waitFor(() => expect(deposerSeanceAction).toHaveBeenCalledTimes(1));
    const entree = vi.mocked(deposerSeanceAction).mock.calls[0]![0];
    expect(entree).toMatchObject({ module: M2 });
    const jeton = jetonRecu(entree);
    expect(heure(jeton, CIBLES.ecrit(cleSeance(M2), MOMENT_SEANCE))).toBe(T1.getTime());
    expect(heure(jeton, CIBLES.ecrit(cleSeance(M2), 'avant'))).toBeNull();
  });
});

describe('le retour apres une absence, reglage eteint puis allume', () => {
  const M = 'independance-education' as const;
  const CARTES = ['pour-l-argent-tu-vas-perdre', 'ou-tu-en-es-reellement'];
  const revient = (o: Partial<OuEnEst> = {}) =>
    etat({ module: M, etape: 'carte', carte: CARTES[1]!, retour: true, ...o });
  const DUE = {
    notionId: `${M}.notion-fictive`,
    itemId: 'q-retour',
    genre: 'lecture',
    memeQuestion: false,
    dejaPosee: false,
    module: M,
    lieu: null,
    motif: null,
    motifEnonce: null,
    lueLe: new Date('2026-01-02T12:00:00Z'),
    melange: { graine: 1, essai: 0 },
    item: {
      id: 'q-retour',
      notionId: `${M}.notion-fictive`,
      enonce: 'Enonce fictif du retour',
      options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
      reponse: 1,
      explication: 'EXPLICATION-FICTIVE',
      ancre: null,
    },
  };
  const tete = () => document.querySelector<HTMLElement>('.fx-ligne-vue[data-retour]');
  const pleins = () =>
    [...document.querySelectorAll('.fx-btn')].filter((b) => !b.classList.contains('fx-btn-calme'));
  beforeEach(() => {
    revisionsMock.mockReset();
    revisionsMock.mockResolvedValue([]);
    actesMock.mockReturnValue({ [M]: { soumis: new Set(['video']), videoValidee: true } });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    actesMock.mockReturnValue({});
    cleanup();
  });

  it('eteint : l accueil d aujourd hui, rien de lu en plus', async () => {
    revisionsMock.mockResolvedValue([DUE]);
    await rendre(revient(), CARTES);
    expect(tete()).toBeNull();
    expect(revisionsMock).not.toHaveBeenCalled();
    expect(document.querySelector('[data-bloc-a-revoir]')).toBeTruthy();
  });

  it('allume, une question due : sa carte, UNE question, puis « Reprends ici », avant le reste de la page', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    revisionsMock.mockResolvedValue([DUE, { ...DUE, itemId: 'q-autre' }]);
    await rendre(revient(), CARTES);
    const bloc = tete()!;
    const phrase = within(bloc).getByRole('heading', { level: 2 });
    expect(phrase.textContent).toBe(
      RETOUR['retour.carte'].replace('{nom}', () => COPY[`carte.titre.${CARTES[1]}` as CleCopy]),
    );
    // The question takes a screen: the row says it waits, « Revoir » opens it, whole, in its sheet.
    const f = feuille('feuille-revoir');
    expect(f.querySelectorAll('form')).toHaveLength(1);
    expect(f.textContent).toContain('Enonce fictif du retour');
    expect(bloc.innerHTML).not.toContain('EXPLICATION-FICTIVE');
    const ouvre = bloc.querySelector('[popovertarget="feuille-revoir"]')!;
    expect(ouvre.textContent).toBe(COPY['revoir.bouton']);
    expect(ouvre.closest('.fx-revoir')!.textContent).toContain(COPY['revoir.attend']);
    const lien = within(bloc).getByRole('link', { name: /^Reprends ici/ });
    expect(lien.textContent).toBe(RETOUR['retour.bouton']);
    expect(lien.getAttribute('href')).toBe(`/formation/${M}/${CARTES[1]}`);
    // In this order: his module, his card, the question, the gesture.
    const h1 = screen.getByRole('heading', { level: 1 });
    for (const [a, b] of [
      [h1, phrase],
      [phrase, ouvre],
      [ouvre, lien],
    ] as const)
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One of the two of the day: read once, for the last card he finished, and never offered twice on the screen.
    expect(revisionsMock.mock.calls.map((c) => c.slice(2))).toEqual([[true]]);
    expect(document.querySelector('[data-bloc-a-revoir]')).toBeNull();
    // One filled button on the screen, his way back ; « Continuer » says the same address and gives way.
    expect(pleins()).toEqual([lien]);
    // The focus goes to his card, never past it to the title of the module.
    expect(document.activeElement).toBe(phrase);
  });

  it('allume, rien de du : sa carte et « Reprends ici », et le bloc « A revoir » garde sa place', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    await rendre(revient(), CARTES);
    expect(tete()!.querySelector('form')).toBeNull();
    expect(feuille('feuille-revoir')).toBeNull();
    expect(within(tete()!).getByRole('link', { name: /^Reprends ici/ })).toBeTruthy();
    expect(document.querySelector('[data-bloc-a-revoir]')).toBeTruthy();
  });

  it('allume : jamais un compte de jours ni un reproche dans ce que l app dit elle-meme', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    await rendre(revient(), CARTES);
    const dit = `${tete()!.querySelector('.fx-ligne-tete')!.textContent} ${gestes(document).textContent}`;
    expect(dit).not.toMatch(/[0-9]|jour|semaine|absen|s[ée]rie|perdu|retard/i);
  });

  it('allume : une lecture en panne laisse sa carte et son geste, la panne est rapportee', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    revisionsMock.mockRejectedValue(new Error('panne fictive'));
    await rendre(revient(), CARTES);
    expect(tete()!.querySelector('form')).toBeNull();
    expect(within(tete()!).getByRole('link', { name: /^Reprends ici/ })).toBeTruthy();
    expect(reportError).toHaveBeenCalledWith('formation.retour', expect.anything());
  });

  it('allume, revisions arretees : sa carte seule, aucune revision lue', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    choixMock.mockResolvedValueOnce({ revisionsArretees: true, suiviRefuse: false });
    await rendre(revient(), CARTES);
    expect(tete()).toBeTruthy();
    expect(revisionsMock).not.toHaveBeenCalled();
  });

  it.each([
    ['present il y a moins de sept jours', revient({ retour: false })],
    ['tout est fini', etat({ module: null, retour: true })],
    ['pas encore commence', etat({ entreeVue: false, retour: true })],
    ['son retour sur sa phrase est du', revient({ etape: null, carte: null, seance: true })],
  ])('allume, %s : rien', async (_, ou) => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    revisionsMock.mockResolvedValue([DUE]);
    // His return is due, and he never wrote the sentence it is about: a stored one is a text, its absence is null.
    phraseMock.mockResolvedValue(null);
    await rendre(ou, CARTES);
    expect(tete()).toBeNull();
  });

  it('allume, premier passage au module suivant, rien de fait dedans : pas un retour', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    actesMock.mockReturnValue({
      [M]: { soumis: new Set(['video', 'carte', 'test-de-notion']), videoValidee: true },
      'parametres-tradingview': { soumis: new Set(), videoValidee: false, seanceRangee: true },
    });
    await rendre(etat({ module: 'parametres-tradingview', etape: 'video', retour: true }));
    expect(tete()).toBeNull();
  });
});

describe('les videos a venir, dans « Ton parcours »', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  const stations = () => stationsDe();

  it('eteint : aucune ligne neuve, le module sans video garde sa phrase', async () => {
    await rendre(etat({ entreeVue: false }));
    expect(stations()).toHaveLength(7);
    expect(document.querySelectorAll('.fx-ligne-station-a-venir')).toHaveLength(0);
    expect(parcoursDe().querySelector('.fx-ligne-source')).toBeNull();
    expect(stations()[2]!.textContent).toContain(COPY['rail.sans-video']);
  });

  it('dans un module : sa ligne est dans son parcours, une seule fois sur la page', async () => {
    const ligne = A_VENIR['independance-education'];
    const dedans = etat({ module: 'independance-education', etape: 'video' });
    await rendre(dedans);
    expect(document.body.textContent).not.toContain(ligne);
    cleanup();
    vi.stubEnv('PEDAGOGIE_VIDEOS_A_VENIR', 'oui');
    await rendre(dedans);
    expect(stations()[0]!.textContent).toContain(ligne);
    expect(document.body.textContent!.split(ligne)).toHaveLength(2);
  });

  it('allume : une ligne par module, a la place de la phrase du module sans video', async () => {
    vi.stubEnv('PEDAGOGIE_VIDEOS_A_VENIR', 'oui');
    for (const ou of [etat({ entreeVue: false }), etat({ module: null })]) {
      await rendre(ou);
      const lignes = stations().map((s) =>
        [...s.querySelectorAll('.fx-ligne-station-a-venir')].map((l) => l.textContent),
      );
      expect(lignes).toEqual(ORDRE.map((id) => [A_VENIR[id]]));
      expect(document.body.textContent).not.toContain(COPY['rail.sans-video']);
      // A module to come still says it is, and « À venir » once only.
      expect(stations()[6]!.textContent).toContain(COPY['etat-ecran.module-a-venir.texte']);
      expect(stations()[6]!.textContent!.split('venir')).toHaveLength(2);
      // The line of the home itself: accepted word for word.
      expect(parcoursDe().querySelector('.fx-ligne-source')!.textContent).toBe(
        "À venir\u00a0: pourquoi le graphique d'abord, l'économie après.",
      );
      cleanup();
    }
  });
});

describe('sa phrase restee dans l onglet', () => {
  it('l accueil la dit, au-dessus de son geste, et ramene a la carte', async () => {
    const m = chaineOuverte()[0]!;
    const { nomDesBrouillons } = await import('@/lib/pedagogie/empreinte');
    const cle = `fx-carte-brouillon:${nomDesBrouillons('u-fictif')}:module.question`;
    const adresse = '/formation/module-fictif/carte-fictive';
    const lien = (c: HTMLElement) =>
      c.querySelector(`main > .fx-eliott-accueil > a[href="${adresse}"]`);
    const sans = await rendre(etat({ module: m.id, etape: m.etapes[0]!.type }));
    expect(lien(sans.container)).toBeNull();
    cleanup();
    window.sessionStorage.setItem(cle, 'Une phrase inventee.');
    window.sessionStorage.setItem(`${cle}:attente`, adresse);
    const { container } = await rendre(etat({ module: m.id, etape: m.etapes[0]!.type }));
    window.sessionStorage.clear();
    expect(lien(container)!.textContent).toContain(COPY['scene.phrase.depuis']);
    expect(container.textContent).not.toContain('Une phrase inventee.');
  });
});
