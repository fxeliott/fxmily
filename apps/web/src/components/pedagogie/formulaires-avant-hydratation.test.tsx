// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { act, type ReactElement } from 'react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToReadableStream } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CLE_ENTREE } from '@/lib/pedagogie/evenements';

/**
 * On a real browser, a file of the build
 * lost at card 8 left the page as the server sent it ; the answer typed in it then left by the browser's own submission,
 * in GET : in the address, so in the history, the access log of the server and Sentry's events. `aria-disabled` stops
 * nothing there : it is a word for screen readers, the button still submits.
 *
 * Every form of the formation is judged here as the server sends it, before any script : nothing it holds can leave by
 * the browser alone (a submit control natively disabled, or React's own inert action for a function action), no field
 * of free text carries a name, and once hydrated the form is usable again. The list of forms is read against the source
 * tree : a form added to the formation without its entry here reddens the last test.
 *
 * A second kind is judged apart : a server action with no field at all, the consent screen of a
 * test account. Nothing the member typed is in it, and it must work even if no script ever arrives (a dead button would
 * shut the tester out ; a second write is closed on the server) : its button stays active, so the guard of the six
 * cases does not fit it. Its case asks the server's HTML for one form, no field named by us, one submit button natively
 * active, never a GET. In this test the action is a plain function, so React renders its inert `javascript:` address ;
 * under Next it is a server reference, which React renders as a native POST (`method="POST"`, a hidden `$ACTION_ID_<id>`
 * field) : the submission is real there, and it carries no text of the member.
 */
// Hydrations played under act(), as React expects in a test environment.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  refuserAdaptationAction: vi.fn(),
  commencerFormationAction: vi.fn(),
  declarerVisionnageAction: vi.fn(),
  deposerAutoEvaluationAction: vi.fn(),
  deposerLettreAction: vi.fn(),
  deposerProductionAction: vi.fn(),
  deposerSiAlorsAction: vi.fn(),
  tenterTestAction: vi.fn(),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));
// The review form calls its own action, a module of the server.
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: vi.fn() }));
// The consent page is a page of the server ; its gate and its action belong to the server, out of this test.
// This mock gives `accesAccord` only, for the whole file ; a case that imports another reader of the
// gate (`accesFormation`, `accesDeLaCoque`) must add it here, or it fails red.
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesAccord: vi.fn(async () => ({ userId: 'compte-fictif' })),
}));
vi.mock('@/app/(pedagogie)/formation/accord/actions', () => ({ donnerAccord: vi.fn() }));
// The two buttons of « Avant de commencer » are bound to their own action of the server.
vi.mock('@/app/(pedagogie)/formation/avant-de-commencer/actions', () => ({
  choisirSuiviAction: vi.fn(),
}));

import PageAccord from '@/app/(pedagogie)/formation/accord/page';

import { AutoEvaluationEtape } from './auto-evaluation';
import { BrouillonsDuMembre } from './brouillon-onglet';
import { BlocQuestionLibre } from './carte/bloc-question-libre';
import { Schema as SimulateurRisque } from './carte/schemas/simulateur-risque';
import { ChoixDuSuivi } from './choix-du-suivi';
import { EntreeCommencer } from './entree-commencer';
import { TestDeNotion } from './fin-du-module';
import { PorteVideo } from './porte-video';
import { ExercicePratique } from './pratique/exercice-pratique';
import {
  bougiesSynthetiques,
  exerciceSynthetique,
} from '@/lib/pedagogie/pratique/exercice-synthetique';
import { Revision } from './revision';
import { LigneDeChoix } from './tes-choix';

// FICTIVE texts and keys only, never a word of a real card or bank.
const ITEMS = [
  { id: 't-fictif-1', enonce: 'Enonce fictif un', options: ['Option A', 'Option B'] },
  { id: 't-fictif-2', enonce: 'Enonce fictif deux', options: ['Option C', 'Option D'] },
];

type Cas = {
  /** The file of the source tree that holds the form, from `src/`. */
  fichier: string;
  rendu: () => ReactElement;
  /** Forms in the server's HTML: the video gate opens its form on a gesture only, never on the server. */
  formes: number;
};

const CAS: Record<string, Cas> = {
  'reponse libre (cartes, seance, avant, apres, si-alors, lettre)': {
    fichier: 'components/pedagogie/carte/bloc-question-libre.tsx',
    rendu: () => (
      <BrouillonsDuMembre nom="nom-fictif">
        <BlocQuestionLibre
          id="independance-education.production-fictive"
          consigne="Une consigne fictive."
          videoId={null}
          envoyer={vi.fn()}
          lien
        />
      </BrouillonsDuMembre>
    ),
    formes: 1,
  },
  'auto-evaluation': {
    fichier: 'components/pedagogie/auto-evaluation.tsx',
    rendu: () => (
      <AutoEvaluationEtape
        objectifs={[{ id: 'objectif-fictif', contenu: 'Un objectif fictif.' }]}
        cleEtape="independance-education.auto-evaluation"
      />
    ),
    formes: 1,
  },
  'test de notion': {
    fichier: 'components/pedagogie/test-de-notion.tsx',
    rendu: () => <TestDeNotion items={ITEMS} cleEtape="independance-education.test-de-notion" />,
    formes: 1,
  },
  simulateur: {
    fichier: 'components/pedagogie/carte/schemas/simulateur-risque.tsx',
    rendu: () => (
      <SimulateurRisque
        id="simulateur-risque"
        lignes={[]}
        texte=""
        attributs={{}}
        carte={5}
        videoId={null}
      />
    ),
    formes: 1,
  },
  'porte de la video': {
    fichier: 'components/pedagogie/porte-video.tsx',
    rendu: () => (
      <PorteVideo
        cleVideo="independance-education.video-fictive"
        cleEtape="independance-education.visionnage"
        questions={[{ id: 'q-fictive', enonce: 'Une question fictive.', options: ['Oui', 'Non'] }]}
      />
    ),
    formes: 0,
  },
  'question de revision': {
    fichier: 'components/pedagogie/revision.tsx',
    rendu: () => (
      <Revision
        question={{
          id: 'q-fictive',
          enonce: 'Une question fictive.',
          options: ['Oui', 'Non', 'Autre'],
        }}
        pourquoi="Une ligne fictive."
      />
    ),
    formes: 1,
  },
  'Commencer (action de React)': {
    fichier: 'components/pedagogie/entree-commencer.tsx',
    rendu: () => <EntreeCommencer cle={CLE_ENTREE} />,
    formes: 1,
  },
  // The practice exercise locks each decision with its certitude ; synthetic exercise, no word of his.
  'exercice de pratique (decision et certitude)': {
    fichier: 'components/pedagogie/pratique/exercice-pratique.tsx',
    rendu: () => (
      <ExercicePratique exercice={exerciceSynthetique()} bougies={bougiesSynthetiques()} />
    ),
    formes: 1,
  },
};

type CasSansChamp = {
  /** The file of the source tree that holds the form, from `src/`. */
  fichier: string;
  /** An async page of the server is called, then the element it returns is rendered. */
  rendu: () => Promise<ReactElement>;
};

/** A server action with no field, active before any script by design (see the head of this file). */
const SANS_CHAMP: Record<string, CasSansChamp> = {
  'accord du compte de test (action serveur, aucun champ)': {
    fichier: 'app/(pedagogie)/formation/accord/page.tsx',
    rendu: () => PageAccord(),
  },
  // Each line of « Tes choix » is one button bound to a server action, its event tied to it, no field.
  'Tes choix (action serveur, evenement lie, aucun champ)': {
    fichier: 'components/pedagogie/tes-choix.tsx',
    rendu: async () => (
      <ul>
        <LigneDeChoix champ="suivi" arrete />
      </ul>
    ),
  },
  // « Avant de commencer », each of its two buttons one form bound to its action, no field.
  'Avant de commencer, accepter (action serveur, choix lie, aucun champ)': {
    fichier: 'components/pedagogie/choix-du-suivi.tsx',
    rendu: async () => <ChoixDuSuivi choix="accepter" />,
  },
  'Avant de commencer, refuser (action serveur, choix lie, aucun champ)': {
    fichier: 'components/pedagogie/choix-du-suivi.tsx',
    rendu: async () => <ChoixDuSuivi choix="refuser" />,
  },
};

/** The hidden fields React sets for a server action (`$ACTION_ID_<id>`, `$ACTION_REF_...`) : never ours. */
const CHAMP_DE_REACT = 'input[type="hidden"][name^="$ACTION_"]';
const CHAMPS_NOMMES = 'input[name], textarea[name], select[name], button[name]';

/** The names that would leave with this form, the hidden fields of React excepted. */
function champsNommes(form: HTMLFormElement): string[] {
  return [...form.querySelectorAll(CHAMPS_NOMMES)]
    .filter((c) => !c.matches(CHAMP_DE_REACT))
    .map((c) => c.getAttribute('name') ?? '');
}

/** The server's HTML of an element, in a container of the document, its scripts NOT run. */
async function serveur(el: ReactElement): Promise<HTMLDivElement> {
  const flux = await renderToReadableStream(el);
  await flux.allReady;
  const conteneur = document.createElement('div');
  conteneur.innerHTML = await new Response(flux).text();
  // The scripts of React's own stream leave ; the line a screen writes itself (`data-prise`) is part of its markup.
  for (const s of [...conteneur.querySelectorAll('script')])
    if (!s.textContent.includes('data-prise')) s.remove();
  document.body.appendChild(conteneur);
  return conteneur;
}

const CHAMPS_LIBRES =
  'textarea[name], input[name]:not([type]), input[name][type="text"], input[name][type="search"], ' +
  'input[name][type="url"], input[name][type="email"], input[name][type="tel"], input[name][type="number"]';
const ENVOIS =
  'button:not([type]), button[type="submit"], input[type="submit"], input[type="image"]';

/**
 * React's inert address for a function action, read from React itself before any test: that address alone is
 * exempted, never another `javascript:` one (a hand-written one runs).
 */
let actionInerte = '';
beforeAll(async () => {
  const conteneur = await serveur(<form action={async () => {}} />);
  actionInerte = conteneur.querySelector('form')?.getAttribute('action') ?? '';
  expect(actionInerte).not.toBe('');
});

/** What the browser alone could do with this form, as the server sends it ; empty when nothing can leave. */
function fuites(form: HTMLFormElement): string[] {
  const dit: string[] = [];
  const action = form.getAttribute('action') ?? '';
  // React 19 renders a function action as its inert address : a native submission throws, nothing leaves.
  if (action === actionInerte) return dit;
  for (const b of form.querySelectorAll(ENVOIS))
    if (!b.hasAttribute('disabled')) dit.push(`bouton d envoi actif : ${b.outerHTML.slice(0, 80)}`);
  if ((form.getAttribute('method') ?? 'get').toLowerCase() !== 'post')
    dit.push('envoi natif en GET : ce qui part va dans l adresse');
  for (const c of form.querySelectorAll(CHAMPS_LIBRES))
    dit.push(`champ de texte libre nomme : ${c.getAttribute('name')}`);
  return dit;
}

let racines: Root[] = [];
afterEach(() => {
  for (const r of racines) act(() => r.unmount());
  racines = [];
  document.body.innerHTML = '';
  window.sessionStorage.clear();
});

describe('avant l hydratation, rien ne part par le navigateur seul', () => {
  for (const [nom, c] of Object.entries(CAS)) {
    it(`${nom} : le HTML du serveur n envoie rien`, async () => {
      const conteneur = await serveur(c.rendu());
      const formes = [...conteneur.querySelectorAll('form')];
      expect(formes).toHaveLength(c.formes);
      for (const f of formes) {
        expect(fuites(f)).toEqual([]);
        // The one link between a form and the inline recovery of the layout.
        expect(f.hasAttribute('data-fx-garde')).toBe(true);
      }
    });
  }

  it('une carte servie repondue n a aucun bouton d envoi (la reprise en ligne ne la compte pas)', async () => {
    const conteneur = await serveur(
      <BlocQuestionLibre
        id="independance-education.production-fictive"
        consigne="Une consigne fictive."
        videoId={null}
        envoyer={vi.fn()}
        etatInitial="envoyee"
        texteInitial="Une reponse fictive deja rangee."
      />,
    );
    const form = conteneur.querySelector('form')!;
    expect(form.hasAttribute('data-fx-garde')).toBe(true);
    expect(form.querySelectorAll('[type="submit"]')).toHaveLength(0);
    expect(conteneur.querySelector('textarea')!.hasAttribute('readonly')).toBe(true);
  });

  it('temoin : un formulaire nu du HTML est vu fuyant (bouton actif, GET, champ nomme)', async () => {
    const conteneur = await serveur(
      <form>
        <textarea name="independance-education.temoin" />
        <button type="submit">Envoyer</button>
      </form>,
    );
    expect(fuites(conteneur.querySelector('form')!)).toHaveLength(3);
  });

  it('temoin : aria-disabled seul ne compte pas comme inactif', async () => {
    const conteneur = await serveur(
      <form method="post">
        <button type="submit" aria-disabled="true">
          Envoyer
        </button>
      </form>,
    );
    expect(fuites(conteneur.querySelector('form')!)).toHaveLength(1);
  });
});

describe('l adresse inerte de React, et elle seule, est exceptee', () => {
  it('temoin : une adresse javascript: ecrite a la main est vue fuyante', () => {
    const form = document.createElement('form');
    form.setAttribute('method', 'post');
    form.setAttribute('action', 'javascript:void 0');
    form.append(document.createElement('button'));
    expect(fuites(form)).toEqual([expect.stringContaining('bouton d envoi actif')]);
  });
});

describe('une action serveur sans champ sert avant l hydratation et ne porte rien du membre', () => {
  for (const [nom, c] of Object.entries(SANS_CHAMP)) {
    it(`${nom} : un formulaire, aucun champ nomme, un bouton d envoi actif, jamais en GET`, async () => {
      // React erases the `method` of a form whose action is a function and warns once per load only,
      // so the rendered form cannot show a GET ; its source can: no `method=` nor `formMethod=` written in it.
      const source = readFileSync(path.resolve(import.meta.dirname, '../..', c.fichier), 'utf8');
      expect(source).not.toMatch(/\b(form)?method\s*=/i);
      const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {});
      let dits: string[] = [];
      let conteneur: HTMLDivElement;
      try {
        conteneur = await serveur(await c.rendu());
      } finally {
        dits = erreurs.mock.calls.map((a) => a.map(String).join(' '));
        erreurs.mockRestore();
      }
      // React says so when a form whose action is a function is given a method or an encType: it overrides them.
      expect(dits).toEqual([]);
      const formes = [...conteneur.querySelectorAll('form')];
      expect(formes).toHaveLength(1);
      const form = formes[0]!;
      expect(champsNommes(form)).toEqual([]);
      const envois = [...form.querySelectorAll(ENVOIS)];
      expect(envois).toHaveLength(1);
      expect(envois[0]!.matches('button[type="submit"]')).toBe(true);
      // It works with no script at all, so its button is never natively disabled.
      expect(envois[0]!.hasAttribute('disabled')).toBe(false);
      // A button can override its form (a GET with the action id in the address, another target).
      for (const a of ['formmethod', 'formaction', 'formenctype', 'formtarget'])
        expect(envois[0]!.hasAttribute(a)).toBe(false);
      const methode = (form.getAttribute('method') ?? '').toLowerCase();
      expect(methode).not.toBe('get');
      // Here a plain function, so React's inert `javascript:` address ; under Next, a native POST.
      const action = form.getAttribute('action') ?? '';
      expect(action === actionInerte || methode === 'post').toBe(true);
    });
  }

  it('temoin : le champ cache de React est excepte, un champ nomme par nous est vu', async () => {
    const conteneur = await serveur(
      <form method="post">
        <input type="hidden" name="$ACTION_ID_fictif" />
        <input name="note" />
        <button type="submit">Envoyer</button>
      </form>,
    );
    expect(champsNommes(conteneur.querySelector('form')!)).toEqual(['note']);
  });
});

describe('une fois hydrate, le formulaire sert de nouveau', () => {
  const HYDRATES = [
    'reponse libre (cartes, seance, avant, apres, si-alors, lettre)',
    'auto-evaluation',
    'test de notion',
    'simulateur',
    'Commencer (action de React)',
  ] as const;
  /** Hydrates the server's HTML in its container ; a hydration that fell back to a client render fails the test. */
  async function hydrater(conteneur: HTMLElement, el: ReactElement) {
    const ecarts: unknown[] = [];
    await act(async () => {
      racines.push(hydrateRoot(conteneur, el, { onRecoverableError: (e) => ecarts.push(e) }));
    });
    expect(ecarts).toEqual([]);
  }
  for (const nom of HYDRATES) {
    it(`${nom} : le bouton d envoi n est plus inactif pour le navigateur, le formulaire se dit pret`, async () => {
      const c = CAS[nom]!;
      const conteneur = await serveur(c.rendu());
      const form = conteneur.querySelector('form')!;
      expect(form.hasAttribute('data-fx-pret')).toBe(false);
      await hydrater(conteneur, c.rendu());
      const apres = conteneur.querySelector('form')!;
      expect(apres.hasAttribute('data-fx-pret')).toBe(true);
      const boutons = [...apres.querySelectorAll<HTMLButtonElement>('button[type="submit"]')];
      expect(boutons.length).toBeGreaterThan(0);
      for (const b of boutons) expect(b.disabled).toBe(false);
    });
  }

  const LIBRE = 'reponse libre (cartes, seance, avant, apres, si-alors, lettre)';
  it('un texte tape avant l hydratation reste dans le champ une fois hydrate', async () => {
    const conteneur = await serveur(CAS[LIBRE]!.rendu());
    conteneur.querySelector('textarea')!.value = 'Texte fictif tape avant la vie de la page';
    await hydrater(conteneur, CAS[LIBRE]!.rendu());
    expect(conteneur.querySelector('textarea')!.value).toBe(
      'Texte fictif tape avant la vie de la page',
    );
  });

  it('le brouillon garde par le script en ligne est repris par le champ hydrate, son bouton dit pret', async () => {
    const conteneur = await serveur(CAS[LIBRE]!.rendu());
    const texte = 'Texte fictif garde par la reprise en ligne';
    conteneur.querySelector('textarea')!.value = texte;
    window.sessionStorage.setItem(
      'fx-carte-brouillon:nom-fictif:independance-education.production-fictive',
      texte,
    );
    await hydrater(conteneur, CAS[LIBRE]!.rendu());
    expect(conteneur.querySelector('textarea')!.value).toBe(texte);
    const bouton = conteneur.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(bouton.disabled).toBe(false);
    expect(bouton.hasAttribute('aria-disabled')).toBe(false);
  });

  it('un choix coche avant l hydratation reste coche une fois hydrate', async () => {
    const c = CAS['auto-evaluation']!;
    const conteneur = await serveur(c.rendu());
    const choix = conteneur.querySelector<HTMLInputElement>('input[type="radio"]')!;
    choix.checked = true;
    await hydrater(conteneur, c.rendu());
    expect(conteneur.querySelector<HTMLInputElement>('input[type="radio"]')!.checked).toBe(true);
  });

  it('le premier formulaire garde qui vit retire l avis de la reprise, devenu faux', async () => {
    const conteneur = await serveur(CAS[LIBRE]!.rendu());
    const avis = document.createElement('p');
    avis.className = 'fx-reprise-avis';
    document.body.append(avis);
    await hydrater(conteneur, CAS[LIBRE]!.rendu());
    expect(document.querySelector('.fx-reprise-avis')).toBeNull();
  });

  it('la reponse libre garde la cle de son brouillon sur le champ, jamais un nom', async () => {
    const conteneur = await serveur(
      CAS['reponse libre (cartes, seance, avant, apres, si-alors, lettre)']!.rendu(),
    );
    const zone = conteneur.querySelector('textarea')!;
    expect(zone.hasAttribute('name')).toBe(false);
    expect(zone.getAttribute('data-fx-brouillon')).toBe(
      'fx-carte-brouillon:nom-fictif:independance-education.production-fictive',
    );
    const lien = conteneur.querySelector('input[inputmode="url"]')!;
    expect(lien.hasAttribute('name')).toBe(false);
    expect(lien.getAttribute('data-fx-brouillon')).toBe(
      'fx-carte-brouillon:nom-fictif:independance-education.production-fictive:lien',
    );
  });
});

describe('la liste des formulaires suit le code de la formation', () => {
  it('chaque formulaire de la formation a son cas ici, compte par fichier', () => {
    const SRC = path.resolve(import.meta.dirname, '../..');
    const racines = ['components/pedagogie', 'app/(pedagogie)', 'lib/pedagogie'];
    const vus: Record<string, number> = {};
    const parcourir = (rel: string) => {
      for (const e of readdirSync(path.join(SRC, rel), { withFileTypes: true })) {
        const r = `${rel}/${e.name}`;
        if (e.isDirectory()) parcourir(r);
        else if (/\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name)) {
          // A <form> of HTML, or the <Form> of next/form: each one counted.
          const n = (readFileSync(path.join(SRC, r), 'utf8').match(/<form\b|<Form\b/g) ?? [])
            .length;
          if (n > 0) vus[r] = n;
        }
      }
    };
    for (const r of racines) parcourir(r);
    expect(Object.keys(vus).length).toBeGreaterThan(0);
    // One form per file today: a second form in a file reddens here until it has its own case.
    const attendus = Object.fromEntries(Object.values(CAS).map((c) => [c.fichier, 1]));
    // The second kind, a server action with no field, has its own table and is counted the same way.
    for (const c of Object.values(SANS_CHAMP)) attendus[c.fichier] = 1;
    // The report of modules 4 and 5: two forms that post to their own server action, their button held by the same
    // guard ; judged before and after the hydration in compte-rendu.test.tsx.
    attendus['components/pedagogie/compte-rendu.tsx'] = 2;
    expect(vus).toEqual(attendus);
  });
});
