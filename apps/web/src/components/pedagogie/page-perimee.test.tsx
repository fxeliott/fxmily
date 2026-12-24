// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { UnrecognizedActionError } from 'next/dist/client/components/unrecognized-action-error';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RUBRIQUES_AVANT } from '@/lib/pedagogie/compte-rendu';
import { COPY } from '@/lib/pedagogie/copy';
import {
  bougiesSynthetiques,
  exerciceSynthetique,
} from '@/lib/pedagogie/pratique/exercice-synthetique';

/**
 * A page out of date (the app updated since, his session ended): every send that can be tried again says to reload,
 * never « Réessayer » without end ; a cut network keeps its new try. Fictive members, items and texts.
 */
const { envoi } = vi.hoisted(() => ({ envoi: vi.fn<(...a: unknown[]) => Promise<unknown>>() }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  commencerFormationAction: envoi,
  declarerVisionnageAction: envoi,
  deposerAutoEvaluationAction: envoi,
  deposerLettreAction: envoi,
  deposerQuestionLibreAction: envoi,
  deposerSeanceAction: envoi,
  deposerSiAlorsAction: envoi,
  expliquerErreurAction: envoi,
  jouerPratiqueAction: envoi,
  tenterTestAction: envoi,
}));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: envoi }));
vi.mock('@/app/(pedagogie)/formation/jeton-question', () => ({
  jetonDeQuestionAction: vi.fn(async () => null),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { AutoEvaluationEtape } from './auto-evaluation';
import { BlocQuestionLibre } from './carte/bloc-question-libre';
import { RaisonDeLErreur } from './certitude';
import { CompteRendu } from './compte-rendu';
import { EntreeCommencer } from './entree-commencer';
import { TestDeNotion } from './fin-du-module';
import { RetourDeSeanceRetenu } from './ouverture-module';
import { pagePerimee, REPONSE_INATTENDUE } from './page-perimee';
import { PorteVideo } from './porte-video';
import { PratiqueJeu } from './pratique/pratique-jeu';
import { Revision } from './revision';

const Q = {
  id: 'q-fictive',
  enonce: 'Enonce fictif',
  options: ['Option A', 'Option B', 'Option C'],
};
const reload = vi.fn();
const bouton = (nom: string) => screen.queryByRole('button', { name: nom });
const toucher = (nom: string) => fireEvent.click(bouton(nom)!);
const vider = () =>
  act(async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });

/** Each screen: how it is mounted and sent once ; the button that would send it again. */
const ECRANS: readonly (readonly [string, () => void, string])[] = [
  [
    'une reponse ecrite',
    () => {
      const { container } = render(
        <BlocQuestionLibre
          id="m.q"
          consigne="Consigne fictive."
          videoId={null}
          envoyer={async () => (await envoi()) as { niveau: 'none' }}
        />,
      );
      fireEvent.change(container.querySelector('textarea')!, {
        target: { value: 'Texte fictif.' },
      });
      fireEvent.submit(container.querySelector('form')!);
    },
    COPY['carte.question.reessayer'],
  ],
  [
    'le compte rendu',
    () => {
      const { container } = render(
        <CompteRendu
          module="comprehension-de-marche"
          avant={null}
          apres={null}
          issue={null}
          niveau={null}
          adresseFin="/formation"
          deposerAvant={async () => (await envoi()) as { ok: true }}
          deposerApres={async () => ({ ok: true })}
        />,
      );
      for (const id of RUBRIQUES_AVANT)
        fireEvent.change(container.querySelector(`textarea[name="${id}"]`)!, {
          target: { value: 'Texte fictif.' },
        });
      fireEvent.submit(container.querySelector('form')!);
    },
    COPY['compte-rendu.avant.sceller'],
  ],
  [
    'le test du module',
    () => {
      render(<TestDeNotion items={[Q]} cleEtape="m.test-de-notion" />);
      fireEvent.click(screen.getByLabelText('Option A'));
      fireEvent.click(document.querySelector('input[value="plutot"]')!);
      // All his answers first: the one screen the test is sent from.
      fireEvent.click(document.querySelector('button.fx-scene-ou')!);
      toucher(COPY['test.valider']);
    },
    COPY['test.valider'],
  ],
  [
    'une revision',
    () => {
      render(<Revision question={Q} pourquoi="Une ligne fictive." />);
      fireEvent.click(screen.getByLabelText('Option A'));
      toucher(COPY['certitude.plutot']);
    },
    COPY['certitude.plutot'],
  ],
  [
    'la porte de la video',
    () => {
      render(<PorteVideo cleVideo="m.video.1" cleEtape="m.video" questions={[Q]} />);
      toucher(COPY['visionnage.declarer']);
      fireEvent.click(screen.getByLabelText('Option A'));
      toucher(COPY['certitude.plutot']);
    },
    COPY['certitude.plutot'],
  ],
  [
    'l auto-evaluation',
    () => {
      render(
        <AutoEvaluationEtape
          objectifs={[{ id: 'm.o', contenu: 'Objectif fictif' }]}
          cleEtape="m.auto-evaluation"
        />,
      );
      fireEvent.click(screen.getAllByRole('radio')[0]!);
      toucher(COPY['auto-evaluation.ranger']);
    },
    COPY['auto-evaluation.ranger'],
  ],
];

beforeEach(() => {
  window.sessionStorage.clear();
  vi.stubGlobal('location', Object.assign(new URL(window.location.href), { reload }));
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (requete: string) =>
      ({
        matches: requete.includes('reduce'),
        media: requete,
        addEventListener: () => {},
        removeEventListener: () => {},
      }) as unknown as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  envoi.mockReset();
  reload.mockReset();
});

describe('ce que Next dit vraiment', () => {
  it('son erreur d action inconnue, telle que la version installee la leve', () => {
    expect(pagePerimee(new UnrecognizedActionError('Server Action "x" was not found.'))).toBe(true);
  });

  it('sa phrase d une reponse qui n en est pas une (session expiree) est encore la sienne', () => {
    const source = readFileSync(
      createRequire(import.meta.url).resolve(
        'next/dist/client/components/router-reducer/reducers/server-action-reducer',
      ),
      'utf8',
    );
    expect(source).toContain(REPONSE_INATTENDUE);
    expect(pagePerimee(new Error(REPONSE_INATTENDUE))).toBe(true);
  });

  it('la porte de l action ne le connait plus : 404 par son empreinte ; un reseau coupe, jamais', () => {
    expect(
      pagePerimee(Object.assign(new Error('x'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })),
    ).toBe(true);
    for (const err of [new TypeError('Failed to fetch'), new Error('reseau'), null, undefined, 'x'])
      expect(pagePerimee(err)).toBe(false);
  });
});

describe('un envoi se reessaie partout de la meme facon', () => {
  it.each(ECRANS)(
    '%s : page perimee, « Recharger la page » a la place du bouton',
    async (_, envoyer, nom) => {
      envoi.mockRejectedValue(new UnrecognizedActionError('introuvable'));
      envoyer();
      await vider();
      expect(envoi).toHaveBeenCalledTimes(1);
      expect(document.body.textContent).toContain(COPY['carte.erreur.invalide']);
      expect(bouton(nom)).toBeNull();
      toucher(COPY['carte.question.recharger']);
      expect(reload).toHaveBeenCalledTimes(1);
    },
  );

  it.each(ECRANS)('%s : reseau coupe, son bouton reste et renvoie', async (_, envoyer, nom) => {
    envoi.mockRejectedValue(new TypeError('Failed to fetch'));
    envoyer();
    await vider();
    expect(bouton(COPY['carte.question.recharger'])).toBeNull();
    toucher(nom);
    await vider();
    expect(envoi).toHaveBeenCalledTimes(2);
  });

  it('« Commencer », « Pas encore tradé » et la raison d une erreur le disent aussi', async () => {
    envoi.mockRejectedValue(new Error(REPONSE_INATTENDUE));
    const gestes: readonly (readonly [React.ReactElement, string])[] = [
      [<EntreeCommencer key="e" cle="formation" />, COPY['entree.commencer']],
      [
        <RetourDeSeanceRetenu
          key="r"
          module="comprehension-de-marche"
          seance={{ phrase: 'Si je doute, alors j attends.', enonce: 'Fictif ?', enonceVu: 'e' }}
        />,
        COPY['seance.pas-encore'],
      ],
      [<RaisonDeLErreur key="c" attemptKey="t" />, COPY['raison.pas-compris']],
    ];
    for (const [ecran, nom] of gestes) {
      render(ecran);
      toucher(nom);
      await vider();
      expect(document.body.textContent, nom).toContain(COPY['carte.erreur.invalide']);
      expect(bouton(COPY['carte.question.recharger']), nom).not.toBeNull();
      cleanup();
    }
    expect(envoi).toHaveBeenCalledTimes(3);
  });
});

describe('la fin d un exercice de pratique', () => {
  const jouer = async () => {
    render(
      <PratiqueJeu
        exercice={exerciceSynthetique()}
        bougies={bougiesSynthetiques()}
        suivant={null}
      />,
    );
    for (const o of ['Option un-b', 'Zone A', 'Option trois-b', 'Option quatre-a']) {
      toucher(o);
      toucher('Plutôt sûr');
    }
    await vider();
  };
  const envoye = (n: number) => (envoi.mock.calls[n]![0] as { evenement: object }).evenement;

  it('gardee : rien a dire', async () => {
    envoi.mockResolvedValue({ ok: true });
    await jouer();
    expect(document.body.textContent).not.toContain(COPY['carte.erreur.inconnue']);
    expect(bouton(COPY['carte.question.reessayer'])).toBeNull();
  });

  it.each([
    ['perdue en route', () => envoi.mockRejectedValueOnce(new TypeError('Failed to fetch'))],
    ['le serveur en panne', () => envoi.mockResolvedValueOnce({ ok: false, error: 'unknown' })],
  ])(
    '%s : elle le dit, « Réessayer » renvoie la meme partie sous la meme cle',
    async (_, panne) => {
      panne();
      envoi.mockResolvedValue({ ok: true });
      await jouer();
      expect(document.body.textContent).toContain(COPY['carte.erreur.inconnue']);
      toucher(COPY['carte.question.reessayer']);
      await vider();
      expect(envoi).toHaveBeenCalledTimes(2);
      expect(envoye(1)).toEqual(envoye(0));
      expect(document.body.textContent).not.toContain(COPY['carte.erreur.inconnue']);
      expect(bouton(COPY['carte.question.reessayer'])).toBeNull();
    },
  );

  it.each([
    ['refusee', () => envoi.mockResolvedValue({ ok: false, error: 'step_closed' })],
    ['page perimee', () => envoi.mockRejectedValue(new UnrecognizedActionError('introuvable'))],
  ])('%s : aucun « Réessayer » sans fin, « Recharger la page »', async (_, panne) => {
    panne();
    await jouer();
    expect(bouton(COPY['carte.question.reessayer'])).toBeNull();
    expect(bouton(COPY['carte.question.recharger'])).not.toBeNull();
  });
});
