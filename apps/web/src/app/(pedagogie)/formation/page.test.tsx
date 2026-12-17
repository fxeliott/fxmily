// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BoutonRegarder, LecteurDuModule } from '@/components/pedagogie/affiche-video';
import { ParcoursVue } from '@/components/pedagogie/parcours-vue';
import { LumiereDePlaque, LUMIERE_PLAQUE } from '@/components/pedagogie/plaques';
import { PorteVideo } from '@/components/pedagogie/porte-video';
import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { cleSeance } from '@/lib/pedagogie/evenements';
import type { OuEnEst } from '@/lib/pedagogie/faits';
import { MOMENT_SEANCE } from '@/lib/pedagogie/fin-du-module';
import { perleDesEtapes } from '@/lib/pedagogie/gravure/lumiere';
import { CIBLES, heureAffichage } from '@/lib/pedagogie/jeton-affichage';
import { chaineOuverte, moduleParcours, type ModuleId } from '@/lib/pedagogie/parcours';
import {
  adresseFin,
  panneauDuModule,
  resumeParcours,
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
  faitsDepuisJournal: () => ({ sousUnites: new Set<string>() }),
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
  suiviDejaChoisi: dejaMock,
}));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({ lireRevisionsDues: revisionsMock }));
// The before-test of the module ; none by default (its tests set one), never the real base here.
const avantTestMock = vi.hoisted(() => vi.fn(async (..._a: unknown[]): Promise<unknown> => null));
vi.mock('@/lib/pedagogie/avant-test', () => ({
  avantTestAPoser: avantTestMock,
  lireAvantApres: vi.fn(async () => []),
}));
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
    BlocARevoir: ({ userId }: { userId: string }) =>
      createElement('section', { 'data-bloc-a-revoir': userId }),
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

describe('Tes choix, A revoir et le suivi, donnees fictives', () => {
  /** True when `a` comes before `b` in the document. */
  const avant = (a: Node, b: Node) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  const commencer = () => screen.getByText(COPY['entree.commencer']).closest('button')!;
  const avecVideo = chaineOuverte().find((m) => moduleParcours(m.id).videos.length > 0)!;
  const enCours = () => etat({ module: avecVideo.id, etape: avecVideo.etapes[0]!.type });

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
    const lien = screen.getByRole('link', { name: COPY['entree.commencer'] });
    expect(lien.getAttribute('href')).toBe('/formation/avant-de-commencer');
    expect(container.querySelector('.fx-entree .fx-action .fx-btn')).toBe(lien);
    // Style A: the words, the one call, then the note (the order of the prototype ; formation-module too).
    expect(avant(lien, container.querySelector('.fx-chapo')!)).toBe(true);
    expect(container.querySelector('.fx-entree form')).toBeNull();
    expect(commencerFormationAction).not.toHaveBeenCalled();
  });

  it('entree, suivi deja choisi : Commencer reste le geste d aujourd hui, sans lien vers l ecran', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    expect(container.querySelector('.fx-entree .fx-action .fx-btn')).toBe(commencer());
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

  it('Tes choix au pied du module en cours et de l ecran tout fait, une fois, avant la note du risque', async () => {
    choixMock.mockClear();
    for (const ou of [enCours(), etat({ module: null })]) {
      const { container } = await rendre(ou);
      const choix = container.querySelectorAll('[data-tes-choix]');
      expect(choix).toHaveLength(1);
      expect(avant(container.querySelector('h1')!, choix[0]!)).toBe(true);
      expect(avant(choix[0]!, container.querySelector('.fx-risque')!)).toBe(true);
      cleanup();
    }
    expect(choixMock).toHaveBeenCalledTimes(2);
  });

  it('A revoir sous le module en cours, jamais ailleurs ; un seul calcul des revisions, celui du bloc', async () => {
    revisionsMock.mockClear();
    const { container } = await rendre(enCours());
    const bloc = container.querySelector('[data-bloc-a-revoir]')!;
    expect(bloc).not.toBeNull();
    expect(avant(bloc, container.querySelector('[data-tes-choix]')!)).toBe(true);
    cleanup();
    for (const ou of [etat({ entreeVue: false }), etat({ module: null })]) {
      const { container: c } = await rendre(ou);
      expect(c.querySelector('[data-bloc-a-revoir]')).toBeNull();
      cleanup();
    }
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

  it('etape 3 ouverte : son ecran, un groupe par objectif porte, et sa ligne d etape y mene', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'auto-evaluation' }), NOMS, {
      portes: PORTES,
    });
    const ecran = container.querySelector('#etape-auto-evaluation')!;
    expect(ecran).not.toBeNull();
    expect(within(ecran as HTMLElement).getAllByRole('group')).toHaveLength(2);
    const lien = container.querySelector('a[href="#etape-auto-evaluation"]');
    expect(lien?.textContent).toContain(COPY['etape.type.auto-evaluation']);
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

  it('etape 4 ouverte : la question apres servie, sa ligne d etape y mene ; l etape 3 faite n a plus d ecran', async () => {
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
    expect(container.querySelector('a[href="#etape-question-libre"]')?.textContent).toContain(
      COPY['etape.type.question-libre'],
    );
    expect(container.querySelector('#etape-auto-evaluation')).toBeNull();
    expect(portesMock).not.toHaveBeenCalled();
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
  const regarder = () => screen.getByRole('button', { name: COPY['lecteur.regarder'] });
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

  it('l ordre du code reste affiche, action, etapes, celui de la lecture et de Tab (temoin : l ordre inverse est vu)', async () => {
    const parties = (racine: ParentNode) =>
      ['.fx-affiche', '.fx-module-action', '.fx-module-etapes'].map((s) => racine.querySelector(s));
    const enOrdre = (els: readonly (Element | null)[]) =>
      els.every(
        (e, i) =>
          e !== null &&
          (i === 0 ||
            (els[i - 1]!.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0),
      );
    const temoin = document.createElement('div');
    temoin.innerHTML =
      '<div class="fx-module-action"></div><div class="fx-affiche"></div><section class="fx-module-etapes"></section>';
    expect(enOrdre(parties(temoin))).toBe(false);
    const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
      ouverture: AVEC_QUESTION,
    });
    expect(enOrdre(parties(container.querySelector('.fx-module')!))).toBe(true);
  });

  /**
   * ONE strong action at each state, for the whole screen.
   * The filled button is the first of this list on the screen: the gate waiting for its answer (« Valider ») or just
   * validated (« Continuer ») ; else the question before the video while it is open (« J'ai répondu ») ; else
   * « Regarder la vidéo ». Every state is walked, the gate rendered WITH its questions (the empty bank of `rendre` hid
   * the defect), then the server's own HTML, rendered to a string, at each state it can serve without a script.
   */
  it('a chaque etat de l entree du module, un seul bouton plein pour tout l ecran, celui de la regle 1', async () => {
    // While the video plays and nothing comes before it, « J'ai déjà vu cette vidéo » is filled ; the video seen, the
    // open step of another page has its filled link « Continuer » ; a state the list names nothing for carries the
    // mark A TRANCHER, the only rows that may wait for no filled button.
    // The four states with no filled button are pinned ZERO VOULU with their reason, the report step A CONSTRUIRE ;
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
    const pleinsDe = (racine: ParentNode) =>
      [...racine.querySelectorAll('.fx-btn')]
        .filter((b) => !CALMES.some((s) => b.matches(s)))
        .map(
          (b) =>
            `${b.closest('.fx-seance') ? 'seance : ' : ''}${b.tagName === 'A' ? 'lien : ' : ''}${b.textContent?.trim()}`,
        );
    const QUESTIONS = [
      { id: 'q-fictive-1', enonce: 'Enonce invente ?', options: ['Option inventee A', 'Option B'] },
    ];
    const tel = { normalizer: (s: string) => s };
    // The open gate fills its three certitude buttons (K2C §1) ; a click sends by « Certain ».
    const VALIDER = COPY['certitude.certain'];
    const PLEINS = [COPY['certitude.devine'], COPY['certitude.plutot'], VALIDER];
    const CONTINUER = COPY['etape.continuer'];
    const REPONDU = COPY['carte.question.repondre'];
    const REGARDER = COPY['lecteur.regarder'];
    const DECLARER = COPY['visionnage.declarer'];
    const RECHARGER = COPY['carte.question.recharger'];
    const SANS_AVANT: Ouverture = { ...AVEC_QUESTION, avant: null };
    const SEANCE = etat({ module: id, seance: true });
    phraseMock.mockResolvedValue('Si phrase inventee, alors inventee.');
    const bouton = (nom: string) => screen.getByRole('button', { name: nom });
    const vus: [string, string[]][] = [];
    const voulus: [string, string[]][] = [];
    const noter = (nom: string, racine: ParentNode, voulu: readonly string[]) => {
      vus.push([nom, pleinsDe(racine)]);
      voulus.push([nom, [...voulu]]);
    };
    // The rule of one strong action, written from its statement, never from the code.
    const regle = (q: string, p: string, lecture: boolean) =>
      p === 'ouverte' || p === 'echec'
        ? PLEINS
        : p === 'validee'
          ? [CONTINUER]
          : q === 'ouverte'
            ? [REPONDU]
            : lecture
              ? [DECLARER]
              : [REGARDER];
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
            fireEvent.click(screen.getByLabelText('Option inventee A'));
            fireEvent.click(bouton(VALIDER));
            if (p === 'validee') await screen.findByRole('button', { name: CONTINUER });
            else
              await waitFor(() =>
                expect(container.querySelector('.fx-porte .fx-question-etat')?.textContent).toBe(
                  `${COPY['visionnage.a-revoir']} ${COPY['certitude.apres.certain-faux']}`,
                ),
              );
          }
          const nom = `question ${q}, porte ${p}${lecture ? ', video en lecture' : ''}`;
          noter(nom, container, regle(q, p, lecture));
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
      noter('video vue, le cours ecrit ouvert, video revue en lecture', container, [
        `lien : ${CONTINUER}`,
      ]);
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
      // Its send button, by its place: the one submit of its own screen.
      const envoi = container.querySelector('#etape-auto-evaluation button[type="submit"]');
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
      fireEvent.click(screen.getByLabelText('Option inventee A'));
      fireEvent.click(bouton(VALIDER));
      await screen.findByText(COPY['carte.erreur.inconnue'], tel);
      noter(`question ${q}, porte en erreur d envoi`, container, PLEINS);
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
      noter(`question perimee, porte ${p}`, container, p === 'ouverte' ? PLEINS : [RECHARGER]);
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
      noter('module a deux videos, partie 1 en lecture', container, [partie(2)]);
      fireEvent.click(bouton(DECLARER));
      noter('module a deux videos, partie 1 en lecture, porte ouverte', container, PLEINS);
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
      fireEvent.click(screen.getByLabelText('Option inventee A'));
      fireEvent.click(bouton(VALIDER));
      fireEvent.click(await screen.findByRole('button', { name: CONTINUER }));
      await screen.findByRole('button', { name: DECLARER });
      noter(
        `module a deux videos, une partie validee puis Continuer${lecture ? ', partie 1 en lecture' : ''}`,
        container,
        [partie(lecture ? 2 : 1)],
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
      fireEvent.click(screen.getByLabelText('Option inventee A'));
      fireEvent.click(bouton(VALIDER));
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
      racine.querySelector('.fx-module')?.getAttribute('data-panneau') ?? 'absent',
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
      fireEvent.click(screen.getByLabelText('Option inventee A'));
      fireEvent.click(bouton(VALIDER));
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
      'A CONSTRUIRE (aucun ecran ne sert le compte rendu ; son lot posera son bouton) : compte-rendu ouvert',
      (await rendre(etat({ module: 'comprehension-de-marche', etape: 'compte-rendu' }), NOMS))
        .container,
      [],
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
    // No row waits for zero filled buttons without its mark: each line can turn red. 75 states and 6 controls.
    expect(
      voulus.filter(([n, v]) => v.length === 0 && !/^(ZERO VOULU|A CONSTRUIRE) \(/.test(n)),
    ).toEqual([]);
    expect(voulus.filter(([n]) => /^(ZERO VOULU|A CONSTRUIRE)/.test(n))).toHaveLength(5);
    expect(vus).toHaveLength(81);
  }, 120_000);

  it('le gabarit du bureau suit l etape ouverte, ecrite par le serveur sur .fx-module', async () => {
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
      const ecran = () => container.querySelector('.fx-module')!;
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

  it('etape test ouverte : sa ligne mene a la fin du module, seule voie vers les etapes 5 et 6 (R1)', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'test-de-notion' }), NOMS);
    const lien = container.querySelector(`.fx-module-etapes a[href="${adresseFin(id)}"]`);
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
    const regarder = screen.getByRole('button', { name: COPY['lecteur.regarder'] });
    expect(titre.compareDocumentPosition(regarder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Avant-test invente ?')).toBeTruthy();
    expect(avantTestMock).toHaveBeenLastCalledWith('u-fictif', id, expect.anything());
    cleanup();
    avantTestMock.mockRejectedValueOnce(new Error('base fictive'));
    await rendre(etat({ module: id, etape: 'video' }));
    expect(screen.queryByText(COPY['avant-test.titre'])).toBeNull();
    expect(screen.getByRole('button', { name: COPY['lecteur.regarder'] })).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: 'Choix B invente' }));
    expect(await screen.findByText(COPY['avant-test.fin'])).toBeTruthy();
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

  it('l etape video faite : ni porte ni ouverture, et ni la banque ni l ouverture lues', async () => {
    await rendre(etat({ module: id, etape: 'carte' }), [], {
      questions: ITEMS,
      ouverture: OUVERTURE,
    });
    expect(screen.queryByRole('button', { name: COPY['visionnage.declarer'] })).toBeNull();
    expect(screen.queryByText(COPY['visionnage.indisponible'])).toBeNull();
    expect(screen.queryByText(COPY['ouverture.objectifs'])).toBeNull();
    expect(questionsMock).not.toHaveBeenCalled();
    expect(ouvertureMock).not.toHaveBeenCalled();
  });

  it('a l ouverture : l objectif, la phrase citee et minutee, la question avant sautable, avant le bouton Regarder', async () => {
    const { container } = await rendre(etat({ module: id, etape: 'video' }), [], {
      ouverture: OUVERTURE,
    });
    const titre = screen.getByRole('heading', { level: 2, name: COPY['ouverture.objectifs'] });
    expect(screen.getByText('objectif invente pour ce banc')).toBeTruthy();
    expect(screen.getByText('Phrase inventee.')).toBeTruthy();
    expect(
      screen.getByText(COPY['ouverture.citation.temps'].replace('{temps}', '3:12')),
    ).toBeTruthy();
    expect(screen.getByText('Avant inventee ?')).toBeTruthy();
    const passer = screen.getByRole('button', { name: COPY['ouverture.avant.passer'] });
    const regarder = screen.getByRole('button', { name: COPY['lecteur.regarder'] });
    for (const el of [titre, passer])
      expect(el.compareDocumentPosition(regarder) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // No pressing button, no duration said in the opening (REGLES).
    const ouvre = container.querySelector('.fx-module-ouverture')!;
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

const fermees = (n: number) => Array.from({ length: n }, () => 'fermee');

afterEach(() => {
  cleanup();
  ouMock.mockReset();
  cartesMock.mockReset();
  questionsMock.mockReset();
  ouvertureMock.mockReset();
  avantMock.mockReset();
});

describe('ecran du module en cours (visuel p8)', () => {
  it('une bande de titre (Module n sur 7, le nom en h1, la promesse), puis l affiche ; chaque donnee dite une fois', async () => {
    const id: ModuleId = 'independance-education';
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    const titre = screen.getByRole('heading', { level: 1 });
    expect(titre.textContent).toBe(COPY[`module.${id}.nom` as CleCopy]);
    const ecran = titre.closest('section')!;
    const position = within(ecran).getByText(
      remplir(COPY['module.position'], { n: 1, t: 7 }),
      brut,
    );
    const promesse = within(ecran).getByText(COPY[`module.${id}.promesse` as CleCopy], brut);
    expect(titre.nextElementSibling).toBe(promesse);
    const affiche = container.querySelector('.fx-affiche')!;
    // The title names the page before its poster, for the eye and for a screen reader (R-DESIGN manque 1: S2, piege 3).
    for (const [a, b] of [
      [position, titre],
      [titre, promesse],
      [promesse, affiche],
    ] as const)
      expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Style A (the cover drawn live): the poster draws the living light, the plate of « Avant de
    // commencer » (same class, so the light that travels lands on light) ; no image, no tile any more. A decor: hidden
    // from a reader, the length is said by its chip.
    expect(affiche.querySelector('img')).toBeNull();
    expect(affiche.querySelectorAll('.fx-tuile, .fx-illu')).toHaveLength(0);
    // A direct child: the sheet hides it in forced colours by `.fx-affiche > .fx-plaque-lumiere`.
    expect(affiche.querySelectorAll('canvas')).toHaveLength(1);
    const toiles = affiche.querySelectorAll(':scope > canvas');
    expect(toiles).toHaveLength(1);
    expect(toiles[0]!.classList.contains('fx-plaque-lumiere')).toBe(true);
    expect(toiles[0]!.getAttribute('aria-hidden')).toBe('true');
    // Each datum said once on the screen (SPEC-P9 §1: in p8, « 19 min » three times, « 0 sur 5 » and « Module 1 sur 7 » twice).
    const fois = (s: string) => (container.textContent ?? '').split(s).length - 1;
    expect(fois('19 min')).toBe(1);
    expect(fois(remplir(COPY['module.position'], { n: 1, t: 7 }))).toBe(1);
    expect(fois('0 sur 5')).toBe(1);
    expect(fois(remplir(COPY['module.etapes.compte'], { f: 0, t: 5 }))).toBe(1);
  });

  it('la perle de l affiche suit l etape atteinte ; le reste de sa lumiere est celle de la plaque d Avant', async () => {
    const lire = async (etape: 'video' | 'auto-evaluation') => {
      const { container } = await rendre(etat({ module: 'independance-education', etape }));
      const r = JSON.parse(
        container.querySelector('.fx-affiche canvas')!.getAttribute('data-reglages')!,
      );
      cleanup();
      return r as { perle: number };
    };
    const total = moduleParcours('independance-education').etapes.length;
    const zero = await lire('video');
    const deux = await lire('auto-evaluation');
    expect(zero).toEqual({ ...LUMIERE_PLAQUE, perle: perleDesEtapes({ faites: 0, total }) });
    expect(deux).toEqual({ ...LUMIERE_PLAQUE, perle: perleDesEtapes({ faites: 2, total }) });
    expect(deux.perle).toBeGreaterThan(zero.perle);
  });

  it('une etape faite sur place : la lumiere de la plaque est redessinee avec sa nouvelle perle', () => {
    // The light reads its settings once: without a new canvas for a new bead, the bead would stay where it was.
    const { container, rerender } = render(<LumiereDePlaque perle={0.14} />);
    rerender(<LumiereDePlaque perle={0.43} />);
    const r = JSON.parse(container.querySelector('canvas')!.getAttribute('data-reglages')!);
    expect(r).toEqual({ ...LUMIERE_PLAQUE, perle: 0.43 });
  });

  it('aucun controle mort : seulement de vrais boutons, et chacun pose le lecteur Vimeo du module', async () => {
    for (const m of chaineOuverte()) {
      const ou = etat({ module: m.id, etape: m.etapes[0]!.type });
      const { container } = await rendre(ou);
      const fauxControles = container.querySelectorAll(
        'a, [role="button"], [tabindex]:not([tabindex="-1"])',
      );
      expect([m.id, fauxControles.length]).toEqual([m.id, 0]);
      const n = container.querySelectorAll('button').length;
      // A module with a served video has its poster and its main button ; the third has none (no video, no play).
      expect([m.id, n > 0]).toEqual([m.id, principales(m.id).length > 0]);
      cleanup();
      for (let i = 0; i < n; i++) {
        const { container: c } = await rendre(ou);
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
    fireEvent.click(screen.getByRole('button', { name: COPY['lecteur.regarder'] }));
    const cadre = container.querySelector('iframe')!;
    const url = new URL(cadre.getAttribute('src')!);
    expect(url.origin + url.pathname).toBe(`https://player.vimeo.com/video/${principales(id)[0]}`);
    expect(url.searchParams.get('dnt')).toBe('1');
    expect(url.searchParams.get('autoplay')).toBe('1');
    expect(cadre.getAttribute('title')).toBe(remplir(COPY['lecteur.titre'], { n: 1 }));
    expect(cadre.getAttribute('allow')).toBe('autoplay; fullscreen; picture-in-picture');
    // One video: the call is gone once it plays, never a control that does nothing (RP8-2).
    expect(screen.queryByRole('button', { name: COPY['lecteur.regarder'] })).toBeNull();
  });

  it('un seul appel a lancer la video (W2-A, les trois juges) : le bouton de la colonne, jamais l affiche', async () => {
    for (const m of chaineOuverte().filter((x) => principales(x.id).length > 0)) {
      const { container } = await rendre(etat({ module: m.id, etape: m.etapes[0]!.type }));
      const affiche = container.querySelector('.fx-affiche')!;
      expect([m.id, affiche.tagName, affiche.querySelectorAll('button').length]).toEqual([
        m.id,
        'DIV',
        0,
      ]);
      expect([m.id, container.querySelectorAll('button').length]).toEqual([m.id, 1]);
      expect([m.id, !!container.querySelector('.fx-module-action button')]).toEqual([m.id, true]);
      cleanup();
    }
  });

  it('Regarder avant la video, Revoir une fois son etape faite : chacun pose le lecteur de son module', async () => {
    const id: ModuleId = 'parametres-tradingview';
    for (const [etape, cle, autre] of [
      ['video', 'lecteur.regarder', 'lecteur.revoir'],
      ['carte', 'lecteur.revoir', 'lecteur.regarder'],
    ] as const) {
      const { container } = await rendre(etat({ module: id, etape }));
      expect(screen.queryByRole('button', { name: COPY[autre] })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: COPY[cle] }));
      expect(new URL(container.querySelector('iframe')!.src).pathname).toBe(
        `/video/${principales(id)[0]}`,
      );
      cleanup();
    }
  });

  it('AUDIT-A (a65d73ae) : Regarder est le bouton plein ; Revoir, la video vue, passe en secondaire', async () => {
    const id: ModuleId = 'parametres-tradingview';
    for (const [etape, cle, calme] of [
      ['video', 'lecteur.regarder', false],
      ['carte', 'lecteur.revoir', true],
    ] as const) {
      await rendre(etat({ module: id, etape }));
      const bouton = screen.getByRole('button', { name: COPY[cle] });
      expect([cle, bouton.classList.contains('fx-btn')]).toEqual([cle, true]);
      expect([cle, bouton.classList.contains('fx-btn-calme')]).toEqual([cle, calme]);
      cleanup();
    }
  });

  it('module 5 : deux parties, leurs durees sur l affiche, un seul bouton qui les joue dans l ordre', async () => {
    const id: ModuleId = 'analyse-technique-et-gestion';
    const partie = (i: number, d: string) =>
      [remplir(COPY['lecteur.partie'], { i, n: 2 }), d].join(SEP);
    const { container } = await rendre(etat({ module: id, etape: 'video' }));
    const affiche = container.querySelector<HTMLElement>('.fx-affiche')!;
    expect(within(affiche).getByText(partie(1, '44 min'), brut)).toBeTruthy();
    expect(within(affiche).getByText(partie(2, '15 min'), brut)).toBeTruthy();
    expect(container.querySelectorAll('button')).toHaveLength(1);
    fireEvent.click(
      screen.getByRole('button', { name: remplir(COPY['lecteur.regarder-partie'], { i: 1 }) }),
    );
    expect(new URL(container.querySelector('iframe')!.src).pathname).toBe(
      `/video/${principales(id)[0]}`,
    );
    fireEvent.click(
      screen.getByRole('button', { name: remplir(COPY['lecteur.regarder-partie'], { i: 2 }) }),
    );
    const cadre = container.querySelector('iframe')!;
    expect(new URL(cadre.src).pathname).toBe(`/video/${principales(id)[1]}`);
    expect(cadre.getAttribute('title')).toBe(
      remplir(COPY['lecteur.titre-partie'], { n: 5, i: 2, t: 2 }),
    );
  });

  it('module 3, sans video : la lumiere seule, sans bouton lecture ni lecteur', async () => {
    const { container } = await rendre(etat({ module: 'prop-firms', etape: 'carte' }));
    expect(container.querySelectorAll('button')).toHaveLength(0);
    expect(container.querySelector('iframe')).toBeNull();
    expect(container.querySelector('.fx-affiche img')).toBeNull();
    expect(container.querySelectorAll('.fx-affiche canvas.fx-plaque-lumiere')).toHaveLength(1);
    expect(container.querySelector('.fx-affiche-parties')).toBeNull();
  });

  it('les etapes du module, chacune avec son etat reel ; l ouverte n a rien d un controle', async () => {
    const premier = chaineOuverte()[0]!.id;
    await rendre(etat({ module: premier, etape: 'carte' }));
    const etapes = within(
      screen.getByRole('heading', { name: COPY['formation.etapes'] }).closest('section')!,
    ).getAllByRole('listitem');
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
    const compte = screen.getByText(remplir(COPY['module.etapes.compte'], { f: 2, t: 5 }), brut);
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

  it('la liste du parcours ne se repete plus ici ; la bande des sept en tete, le module suivant en tuile calme, sans plaque', async () => {
    const { container } = await rendre(etat({ module: 'independance-education', etape: 'video' }));
    expect(screen.queryByRole('heading', { name: COPY['rail.titre'] })).toBeNull();
    const suivant = screen
      .getByRole('heading', { name: COPY['module.suivant.titre'] })
      .closest('section')!;
    expect(suivant.textContent).toContain(COPY['module.parametres-tradingview.nom']);
    expect(suivant.textContent).toContain(COPY['module.suivant.ouvre']);
    // Never a black frame (SPEC-P9 §2), never the plate of the phase 02 (REGLES l.536): without its whole cover of D26
    // (no content root here), the next module is a calm tile, CSS alone, closed under its lock.
    const vignette = suivant.querySelector('.fx-station-vignette')!;
    expect([
      vignette.querySelectorAll('img').length,
      vignette.querySelectorAll('.fx-tuile').length,
    ]).toEqual([0, 1]);
    expect(suivant.querySelector('.fx-cadenas svg')).not.toBeNull();
    // The band says the place of the module once, in the head of the screen, with its seven segments.
    const bande = container.querySelector<HTMLElement>('.fx-bande')!;
    expect(bande.closest('.fx-module-tete')).not.toBeNull();
    expect(
      within(bande).getByText(remplir(COPY['module.position'], { n: 1, t: 7 }), brut),
    ).toBeTruthy();
    expect(
      [...bande.querySelectorAll('[data-etat]')].map((s) => s.getAttribute('data-etat')),
    ).toEqual([
      'courant',
      'plus-tard',
      'plus-tard',
      'plus-tard',
      'plus-tard',
      'a-venir',
      'a-venir',
    ]);
  });

  it('module 5 : le suivant est a venir, jamais promis a son franchissement', async () => {
    await rendre(etat({ module: 'analyse-technique-et-gestion', etape: 'video' }));
    const suivant = screen
      .getByRole('heading', { name: COPY['module.suivant.titre'] })
      .closest('section')!;
    expect(suivant.textContent).toContain(COPY['module.gestion-du-risque.nom']);
    expect(suivant.textContent).toContain(COPY['etat-ecran.module-a-venir.texte']);
    expect(suivant.textContent).not.toContain(COPY['module.suivant.ouvre']);
  });
});

// The waiting screen, in the REAL state (module 1 alone, `pub.p = null`).
describe('l ecran d attente, le module 1 seul', () => {
  const M1: ModuleId = 'independance-education';
  const M2: ModuleId = 'parametres-tradingview';
  const PHRASE = 'Si je doute, alors je ne prends rien (phrase inventee).';
  const CONSIGNE =
    "Après ta prochaine vraie séance, dis en une ligne comment ta phrase s'est passée, et, si tu l'as faite seul, ce qui t'a manqué.";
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
      const liens = [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));
      expect(liens).toEqual([`/formation/${M1}/carte-fictive-1`]);
      expect(brut(container.querySelector('a'))).toBe('Revoir le module 1');
      // His line's button is the filled one ; the way back to module 1 stays calm.
      expect(container.querySelector('a')!.className).toBe('fx-btn fx-btn-calme');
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
          container.querySelector('a'),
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
          sans.querySelector('a'),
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
      expect(container.querySelector('a')!.className).toBe('fx-btn fx-btn-calme');
    }));

  it('aucune phrase rangee : rien du retour ne s affiche, aucun autre geste', () =>
    seul(async () => {
      phraseMock.mockResolvedValue(null);
      const { container } = await rendre(ATTENDU, ['carte-fictive-1']);
      expect(phraseMock).toHaveBeenCalledWith('u-fictif', M2);
      expect(brut(screen.getByRole('heading', { level: 1 }))).toBe('Le module\u00a01 est fait.');
      expect(retour(container)).toBeNull();
      expect(container.querySelectorAll('button:not(.fx-route-fleche)').length).toBe(0);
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

describe('tout est fait : Revoir tes modules', () => {
  it('le titre, la liste du parcours, chaque module franchi et jamais dit valide, aucun controle', async () => {
    const { container } = await rendre(etat({ module: null }));
    // This screen became the waiting screen ; under `TOUS` the last
    // published module is module 5. Same rigour: the exact title.
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Le module\u00a05 est fait.',
    );
    // The two arrows of « Ton parcours » only move the row of the seven modules, never an action to do ;
    // they are named here, and nothing else may be a control.
    expect(container.querySelectorAll('a, button:not(.fx-route-fleche), iframe').length).toBe(0);
    expect(container.querySelectorAll('button.fx-route-fleche').length).toBe(2);
    const stations = within(
      screen.getByRole('heading', { name: COPY['rail.titre'] }).closest('section')!,
    ).getAllByRole('listitem');
    expect(stations).toHaveLength(7);
    for (const s of stations.slice(0, 5)) expect(s.textContent).toContain(COPY['rail.franchi']);
    expect(stations.some((s) => s.textContent!.includes(COPY['etat-module.valide']))).toBe(false);
    expect(Object.keys(COPY).filter((k) => k.startsWith('premier-pas.'))).toEqual([]);
  });

  // Style A: this plate still showed the old image, a plate with no light (measured in the real app). It draws
  // the very light of the module's poster, its bead at the end of the line: the module is done.
  it('style A : la plaque dessine la lumiere de l affiche du module, sa perle au bout de la ligne, module fait', async () => {
    const { container } = await rendre(etat({ module: null }));
    const plaque = container.querySelector('.fx-heros .fx-plaque')!;
    expect(plaque.querySelectorAll('img')).toHaveLength(0);
    const toiles = plaque.querySelectorAll(':scope > canvas.fx-plaque-lumiere');
    expect(toiles).toHaveLength(1);
    expect(toiles[0]!.getAttribute('aria-hidden')).toBe('true');
    const total = moduleParcours(chaineOuverte().at(-1)!.id).etapes.length;
    const r = JSON.parse(toiles[0]!.getAttribute('data-reglages')!) as { perle: number };
    expect(r).toEqual({ ...LUMIERE_PLAQUE, perle: perleDesEtapes({ faites: total, total }) });
    expect(r.perle).toBeGreaterThan(perleDesEtapes({ faites: total - 1, total }));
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
  it('style A : le dessin vivant en haut, sa puce lue du parcours ; ni pile, ni plaque, ni relief sur l entree', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    // Style A: the living light replaces the pile of plates and the relief of the sessions.
    expect(container.querySelector('.fx-pile, .fx-plaque, .fx-relief-bloc')).toBeNull();
    const scene = container.querySelector<HTMLElement>('.fx-entree > .fx-entree-scene')!;
    expect(scene.querySelector('canvas.fx-lumiere.fx-entree-dessin')).not.toBeNull();
    expect(scene.querySelectorAll('img')).toHaveLength(0);
    // The chip says what the first module is, read from the path (visuel p9 §4): its number and its length.
    expect(scene.querySelector('.fx-entree-puce')!.textContent).toBe(
      [remplir(COPY['rail.module'], { n: 1 }), '19 min'].join(SEP),
    );
    // Title, line, ONE call, then the note: the paragraph comes after « Commencer » at every width.
    const texte = container.querySelector('.fx-entree .fx-heros-texte')!;
    expect([...texte.children].map((e) => e.className)).toEqual([
      'fx-surtitre',
      'fx-titre',
      'fx-entree-promesse',
      'fx-action',
      'fx-chapo',
    ]);
    // « Chaque module, le même chemin » as a numbered list: 01, 02... beside each step, hidden (the <ol> says the order).
    const noeuds = [...container.querySelectorAll('.fx-methode-noeud')];
    expect(noeuds.length).toBeGreaterThan(2);
    expect(noeuds.map((n) => n.querySelector('.fx-methode-numero')?.textContent)).toEqual(
      noeuds.map((_, i) => String(i + 1).padStart(2, '0')),
    );
    for (const n of noeuds)
      expect(n.querySelector('.fx-methode-numero')!.getAttribute('aria-hidden')).toBe('true');
  });

  // The line no longer counts the open modules
  // in one key ; the promise, then the one of two sentences that says true, both states rendered: the five modules of
  // `TOUS`, then module 1 alone (`pub.p = null`, the single source).
  it('sous le titre, la ligne de ce que le membre sait faire au bout des modules ouverts (visuel p9)', async () => {
    await rendre(etat({ entreeVue: false }));
    const ligne = screen.getByRole('heading', { level: 1 }).nextElementSibling!;
    const n = chaineOuverte().length;
    expect(ligne.textContent).toBe(
      `${COPY['entree.promesse']} ${remplir(COPY['entree.modules.plusieurs'], { total: 7, n })}`,
    );
    // A published module is « disponible », never
    // « ouvert » (the word of what the member can open, station by station) ; as strict, only the word changes.
    expect(ligne.textContent).toContain('les 5 premiers sont disponibles');
    expect(ligne.textContent).not.toMatch(/[{}]/);
    pub.p = null;
    try {
      const { container } = await rendre(etat({ entreeVue: false }));
      const seul = within(container).getByRole('heading', { level: 1 }).nextElementSibling!;
      expect(seul.textContent).toBe(
        `${COPY['entree.promesse']} ${remplir(COPY['entree.modules.un'], { total: 7 })}`,
      );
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
      espaces(within(c).getByRole('heading', { level: 1 }).nextElementSibling!.textContent),
      espaces(c.querySelector('.fx-parcours-resume')!.textContent),
    ];
    try {
      for (const p of [new Set([...TOUS].slice(0, 2)), TOUS]) {
        pub.p = p;
        const { container } = await rendre(etat({ entreeVue: false }));
        const fermes = [...container.querySelectorAll('.fx-route .fx-lu')].filter((e) =>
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
        `${COPY['entree.promesse']} 7 modules sont prévus : le premier est disponible, les autres arrivent un par un.`,
        '1 module disponible sur 7 · 19 min de vidéo',
      ]);
    } finally {
      pub.p = TOUS;
    }
  });

  it('la methode en schema : cinq noeuds dans l ordre, entre le bouton et le parcours, sa note vraie', async () => {
    await rendre(etat({ entreeVue: false }));
    const methode = screen
      .getByRole('heading', { name: COPY['methode.titre'] })
      .closest('section')!;
    // Style A: each node carries its number (01 to 05, hidden from a reader, the list says the order), then its name.
    const noeuds = within(methode).getAllByRole('listitem');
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
    const bouton = screen.getByRole('button', { name: COPY['entree.commencer'] });
    const parcours = screen.getByRole('heading', { name: COPY['rail.titre'] }).closest('section')!;
    expect(bouton.compareDocumentPosition(methode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      methode.compareDocumentPosition(parcours) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('le parcours : son resume, sept stations, la promesse, une case par etape, plus aucune barre', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    const parcours = screen.getByRole('heading', { name: COPY['rail.titre'] }).closest('section')!;
    expect(
      within(parcours).getByText(
        // The open modules on seven, no longer the passed ones (« 0 sur 7 »).
        remplir(COPY['rail.resume.plusieurs'], { ouverts: 5, total: 7, duree: '3 h 03' }),
        brut,
      ),
    ).toBeTruthy();
    const stations = within(parcours).getAllByRole('listitem');
    expect(stations).toHaveLength(7);
    expect(stations.filter((s) => s.getAttribute('aria-current') === 'step')).toHaveLength(1);
    expect(stations[0]!.getAttribute('aria-current')).toBe('step');
    expect(stations[0]!.textContent).toContain(COPY['rail.ici']);
    for (const [i, m] of chaineOuverte().entries())
      expect(stations[i]!.textContent).toContain(COPY[`module.${m.id}.promesse` as CleCopy]);
    expect(stations[2]!.textContent).toContain(COPY['rail.sans-video']);
    for (const i of [5, 6])
      expect(stations[i]!.textContent).toContain(COPY['etat-ecran.module-a-venir.titre']);
    const cases = stations.map((s) =>
      [...s.querySelectorAll('[data-case]')].map((c) => c.getAttribute('data-case')),
    );
    expect(cases).toEqual([fermees(5), fermees(5), fermees(4), fermees(6), fermees(6), [], []]);
    const compte = remplir(COPY['module.etapes.compte'], { f: 0, t: 5 });
    // The count is written beside its segments (SPEC-P9 §2), never only in a label for a screen reader.
    expect(within(stations[0]!).getByText(compte, brut)).toBeTruthy();
    // A closed module says so in words, beside its lock (A1-8): never an image filter alone.
    const ferme = remplir(COPY['rail.ferme'], { preuve: COPY['preuve.module-precedent-franchi'] });
    for (const i of [1, 2, 3, 4]) expect(stations[i]!.textContent).toContain(ferme);
    for (const i of [1, 2, 3, 4, 5, 6])
      expect([i, !!stations[i]!.querySelector('.fx-station-repere svg')]).toEqual([i, true]);
    expect(stations[0]!.querySelector('.fx-station-repere svg')).toBeNull();
    expect(container.querySelector('.fx-station-barre')).toBeNull();
    expect(container.innerHTML).not.toContain('--fx-part');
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
  it('sans couverture D26, aucune plaque servie : les vignettes en tuiles calmes, sans image ni fond CSS (REGLES l.536)', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    // No pile on the entry any more (style A). The station of the member carries the living drawing in place of its
    // tile ; the two modules to come draw nothing there (their vignette is hidden, so no image is fetched for it) ;
    // the four modules later in the chain keep their calm tiles.
    expect(container.querySelectorAll('.fx-pile')).toHaveLength(0);
    const courant = ".fx-station[data-etat='courant'] .fx-station-vignette";
    expect(container.querySelectorAll(`${courant} canvas.fx-station-lumiere`)).toHaveLength(1);
    expect(container.querySelectorAll(`${courant} .fx-tuile`)).toHaveLength(0);
    expect(container.querySelectorAll(".fx-station[data-etat='a-venir']")).toHaveLength(2);
    expect(
      container.querySelectorAll(".fx-station[data-etat='a-venir'] .fx-station-vignette .fx-tuile"),
    ).toHaveLength(0);
    expect(
      container.querySelectorAll(
        ".fx-station[data-etat='plus-tard'] .fx-station-vignette .fx-tuile",
      ),
    ).toHaveLength(4);
    expect(container.querySelectorAll('.fx-station-vignette .fx-tuile')).toHaveLength(4);
    expect(container.querySelectorAll('.fx-entree img, .fx-station-vignette img')).toHaveLength(0);
    expect(container.querySelectorAll('.fx-station-vignette[style*="background"]')).toHaveLength(0);
  });
});

/**
 * Visuel p8, step C: the drawing of a module (schema-module.tsx), large under the poster of the module screen with its
 * legend ; since the p9, never in a station of the path (unreadable at that size, SPEC-P9 §2).
 */
describe('schemas des modules (visuel p8 etape C)', () => {
  const titreSchema = (id: ModuleId) => COPY[`schema-module.${id}.titre` as CleCopy];

  it('a l ecran du module, son schema en grand sous l affiche et la colonne des etapes, avec sa legende', async () => {
    for (const m of chaineOuverte()) {
      await rendre(etat({ module: m.id, etape: m.etapes[0]!.type }));
      const titre = screen.getByRole('heading', { level: 1 });
      // The grid is HTML, a figure named by its visible title ; every other drawing, an image named by its title.
      const schema =
        m.id === 'independance-education'
          ? screen.getByRole('figure', { name: titreSchema(m.id) })
          : screen.getByRole('img', { name: titreSchema(m.id) });
      expect([m.id, schema.getAttribute('data-taille')]).toEqual([m.id, 'grand']);
      const figure = schema.closest('figure')!;
      const ecran = titre.closest('section')!;
      // A child of the screen, placed by its class (RP9-5), after the poster and after the column of the action and
      // the steps: across the whole width under both on a wide screen (W2-A).
      expect([
        m.id,
        figure.parentElement === ecran,
        figure.classList.contains('fx-schema'),
      ]).toEqual([m.id, true, true]);
      for (const avant of [
        ecran.querySelector('.fx-affiche')!,
        ecran.querySelector('.fx-module-cote')!,
      ])
        expect([
          m.id,
          !!(avant.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING),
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

  it('pendant l auto-evaluation, la question libre et le test, le dessin du module quitte l ecran ; aux autres etapes il reste', async () => {
    const sansDessin = ['auto-evaluation', 'question-libre', 'test-de-notion'];
    for (const m of chaineOuverte()) {
      const types = m.etapes.map((e) => e.type);
      expect([m.id, types]).toEqual([m.id, expect.arrayContaining(['carte', ...sansDessin])]);
      for (const type of types) {
        const { container } = await rendre(etat({ module: m.id, etape: type }), [
          'carte-fictive-1',
        ]);
        // The screen of the module is there in every case: only its drawing goes, words and figure.
        expect(container.querySelector('.fx-module')).not.toBeNull();
        const la = !sansDessin.includes(type);
        const dessin = container.querySelector('.fx-schema') !== null;
        expect([m.id, type, dessin]).toEqual([m.id, type, la]);
        const legende = COPY[`schema-module.${m.id}.legende` as CleCopy];
        expect([m.id, type, container.textContent!.includes(legende)]).toEqual([m.id, type, la]);
        cleanup();
      }
    }
  });

  it('un module sans dessin garde sa colonne ; l ecran fait de sa tete, son affiche et sa colonne', async () => {
    const id: ModuleId = 'gestion-du-risque';
    const { container } = await rendre(etat({ module: id, etape: null }));
    const ecran = container.querySelector('.fx-module')!;
    expect(ecran.querySelector('.fx-schema')).toBeNull();
    expect([...ecran.children].map((e) => e.classList[0])).toEqual([
      'fx-module-tete',
      'fx-affiche',
      'fx-module-cote',
    ]);
  });

  it('a l entree, aucune station ne porte de mini schema', async () => {
    await rendre(etat({ entreeVue: false }));
    const parcours = screen.getByRole('heading', { name: COPY['rail.titre'] }).closest('section')!;
    const stations = within(parcours).getAllByRole('listitem');
    expect(stations.map((s) => s.querySelectorAll('.fx-schema-dessin').length)).toEqual([
      0, 0, 0, 0, 0, 0, 0,
    ]);
    expect(
      within(parcours).queryByRole('img', { name: titreSchema('independance-education') }),
    ).toBeNull();
  });

  it('aucune station ne porte de schema, quelle que soit la courante, ni quand tout est fait', async () => {
    for (const m of chaineOuverte()) {
      const ou = etat({ module: m.id, etape: m.etapes[0]!.type });
      const { container } = render(
        <ParcoursVue stations={stationsDuParcours(ou)} resume={resumeParcours(ou)} />,
      );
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
    fireEvent.click(
      screen.getByRole('button', { name: remplir(COPY['lecteur.regarder-partie'], { i: 1 }) }),
    );
    expect(new URL(src(container)!).pathname).toBe(`/video/${principales(id)[0]}`);
    fireEvent.click(
      screen.getByRole('button', { name: remplir(COPY['lecteur.regarder-partie'], { i: 2 }) }),
    );
    expect(new URL(src(container)!).pathname).toBe(`/video/${principales(id)[1]}`);
    expect(container.querySelector('iframe')!.getAttribute('title')).toBe(
      remplir(COPY['lecteur.titre-partie'], { n: 5, i: 2, t: 2 }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: remplir(COPY['lecteur.regarder-partie'], { i: 1 }) }),
    );
    expect(new URL(src(container)!).pathname).toBe(`/video/${principales(id)[0]}`);
  });

  it('aucun controle mort, a aucun instant : apres chaque appui, chaque bouton present change la video', async () => {
    for (const m of chaineOuverte()) {
      const ou = etat({ module: m.id, etape: m.etapes[0]!.type });
      const rejouer = async (chemin: readonly number[]) => {
        const { container } = await rendre(ou);
        for (const i of chemin) fireEvent.click(container.querySelectorAll('button')[i]!);
        return container;
      };
      let chemins: number[][] = [[]];
      for (let profondeur = 0; profondeur < 3; profondeur++) {
        const suivants: number[][] = [];
        for (const chemin of chemins) {
          const avant = await rejouer(chemin);
          const n = avant.querySelectorAll('button').length;
          const vue = src(avant);
          cleanup();
          for (let i = 0; i < n; i++) {
            const apres = await rejouer([...chemin, i]);
            expect([m.id, chemin, i, src(apres) !== vue]).toEqual([m.id, chemin, i, true]);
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
  it('cache aux lecteurs d ecran avec sa puce, rien a atteindre ; le surtitre et le titre hors de lui', async () => {
    const { container } = await rendre(etat({ entreeVue: false }));
    const pile = container.querySelector('.fx-entree-scene')!;
    expect(pile.getAttribute('aria-hidden')).toBe('true');
    // The chip is said again under « Ton parcours »: inside the hidden scene, it is never read twice.
    expect(pile.querySelector('.fx-entree-puce')).not.toBeNull();
    expect(pile.querySelector('img')).toBeNull();
    expect(pile.querySelector('a, button, [tabindex]')).toBeNull();
    const titre = screen.getByRole('heading', { level: 1 });
    expect(titre.id).toBe('entree-titre');
    expect(pile.contains(titre)).toBe(false);
    expect(pile.contains(container.querySelector('.fx-entree .fx-surtitre'))).toBe(false);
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
        .getByRole('heading', { name: COPY['formation.etapes'] })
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
    expect([cartesMock.mock.calls.length, ouvertureMock.mock.calls.length]).toEqual([1, 1]);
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
    expect(screen.getByRole('heading', { name: COPY['formation.etapes'] })).toBeTruthy();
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
    expect(ouvertureMock).not.toHaveBeenCalled();
    expect(questionsMock).not.toHaveBeenCalled();
  });

  it('retour range : aucun ecran du retour, sa phrase non lue, la video offerte (temoin)', async () => {
    await rendre(etat({ module: id, etape: 'video' }));
    expect(phraseMock).not.toHaveBeenCalled();
    expect(screen.queryByText(COPY['seance.titre'])).toBeNull();
    expect(screen.getByRole('button', { name: COPY['lecteur.regarder'] })).toBeTruthy();
  });

  it('sa phrase illisible : la page tombe par sa barriere, jamais un module sans controle', async () => {
    phraseMock.mockRejectedValue(new Error('base fictive'));
    ouMock.mockReturnValue(etat({ module: id, seance: true }));
    await expect(FormationPage()).rejects.toThrow('formation.page');
  });
});

describe('le module 1 seul : l entree dans l etat reel', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    pub.p = TOUS;
  });

  it('le module 1 seul publie : la puce du dessin dit le module 1 et sa duree, aucune pile', async () => {
    pub.p = null;
    const { container } = await rendre(etat({ entreeVue: false }));
    expect(container.querySelector('.fx-pile')).toBeNull();
    expect(container.querySelector('.fx-entree-scene .fx-entree-puce')!.textContent).toBe(
      [remplir(COPY['rail.module'], { n: 1 }), '19 min'].join(SEP),
    );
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
