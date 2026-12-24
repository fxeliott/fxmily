// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import type { Miroir } from '@/lib/pedagogie/fin-du-module';

const { siAlorsMock, lettreMock, autoMock, refreshMock } = vi.hoisted(() => ({
  siAlorsMock: vi.fn(),
  lettreMock: vi.fn(),
  autoMock: vi.fn(),
  refreshMock: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: vi.fn(),
  deposerSiAlorsAction: siAlorsMock,
  deposerLettreAction: lettreMock,
  declarerVisionnageAction: vi.fn(),
  deposerAutoEvaluationAction: autoMock,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: refreshMock }) }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { AutoEvaluationEtape } from './auto-evaluation';
import { BrouillonsDuMembre } from './brouillon-onglet';
import { MiroirDuModule } from './fin-du-module';
import { EcranDeLaFin, FinEnScene, phraseEntiere, propre, type EcranFin } from './fin-en-scene';

const MIROIR: Miroir = {
  avant: { question: 'Question fictive ?', reponse: 'Avant fictif' },
  apres: { question: 'Question fictive ?', reponse: 'Apres fictif' },
  evaluations: [],
  siAlors: null,
  rappel: null,
  lettre: 'a-ecrire',
  lettreRendue: null,
  palier: null,
  seul: false,
  niveau: null,
};
const ECRANS: readonly EcranFin[] = ['controle', 'miroir', 'si-alors', 'lettre', 'fait', 'suivant'];
const APRES = { nom: 'Module fictif', promesse: 'Promesse fictive.', numero: 2, publie: false, places: 7 }; // prettier-ignore

const ICI = { BrouillonsDuMembre, EcranDeLaFin, FinEnScene, MiroirDuModule };
type FinFictive = (p: { miroir?: Miroir }) => ReactNode;
/** The page, from the modules of one document: a reload is another document. */
const laFin = ({ BrouillonsDuMembre, EcranDeLaFin, FinEnScene, MiroirDuModule }: typeof ICI) =>
  function Fin({ miroir = MIROIR }) {
    return (
      <div data-formation="">
        <BrouillonsDuMembre nom="membre-fictif">
          <FinEnScene
            module="independance-education"
            numero={1}
            nom="Nom fictif"
            ecrans={ECRANS}
            aFaire={miroir.siAlors === null}
            crise={miroir.niveau !== null}
            phrase={miroir.siAlors}
            apres={APRES}
            suite="/formation"
          >
            <EcranDeLaFin nom="controle" titre="Titre fictif">
              <p>Controle fictif</p>
            </EcranDeLaFin>
            <MiroirDuModule
              module="independance-education"
              miroir={miroir}
              siAlors={{ enonce: 'Enonce si', enonceVu: 'v1' }}
              lettre={{ enonce: 'Enonce lettre', enonceVu: 'v2' }}
              suite="/formation"
            />
          </FinEnScene>
        </BrouillonsDuMembre>
      </div>
    );
  } as FinFictive;
const Fin = laFin(ICI);
/** What a reload leaves of a page: the storage of the tab alone, and modules read again. */
async function recharger(): Promise<
  typeof ICI & { AutoEvaluationEtape: typeof AutoEvaluationEtape }
> {
  const onglet = { ...window.sessionStorage };
  cleanup();
  window.sessionStorage.clear();
  for (const [k, v] of Object.entries(onglet)) window.sessionStorage.setItem(k, v);
  vi.resetModules();
  const [a, b, c, d] = await Promise.all([
    import('./brouillon-onglet'),
    import('./fin-en-scene'),
    import('./fin-du-module'),
    import('./auto-evaluation'),
  ]);
  return { ...a, ...b, ...c, ...d };
}
const salle = () => document.querySelector<HTMLElement>('.fx-fin-salle[data-prise]');
const la = () => document.querySelector<HTMLElement>('[data-ecran][data-la]')!;
const bouton = (nom: string) => within(la()).getByRole('button', { name: nom });
const touche = (nom: string) => fireEvent.click(bouton(nom));
const ouvrir = () => fireEvent.click(document.querySelector('.fx-fin-ouvrir')!);
const CONTINUER = COPY['etape.continuer'];
const REPONDRE = COPY['carte.question.repondre'];
const jusquaLaPhrase = () => {
  ouvrir();
  touche(CONTINUER);
  touche(CONTINUER);
};
const RANGEE: Miroir = { ...MIROIR, siAlors: 'Si je vois A, alors B.' };
const jusquaLaLettre = () => {
  jusquaLaPhrase();
  touche(CONTINUER);
};
const composer = () => {
  fireEvent.click(within(la()).getByText(COPY['fin.vu.1']));
  touche(CONTINUER);
  touche(COPY['fin.suite.1.1']);
  touche(CONTINUER);
};
const zone = () => la().querySelector<HTMLTextAreaElement>('.fx-question-zone')!;
const ecrire = (e: Element, value: string) => fireEvent.input(e, { target: { value } });
/** A send whose answer comes when the test says so. */
const enVol = (mock: typeof siAlorsMock) => {
  let rendre: (r: unknown) => void = () => undefined;
  mock.mockImplementationOnce(() => new Promise((f) => (rendre = f)));
  return (r: unknown) => act(async () => rendre(r));
};

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  siAlorsMock.mockResolvedValue({ ok: true });
  lettreMock.mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe('the room of the end', () => {
  it('opens on its first screen, one at a time, and closed gives the whole page back with its button', () => {
    render(<Fin />);
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-fin-suite')!.hasAttribute('data-a-ouvrir')).toBe(true);
    ouvrir();
    expect(salle()!.getAttribute('aria-label')).toBe('Nom fictif');
    expect(la().dataset['ecran']).toBe('controle');
    expect(document.querySelectorAll('[data-ecran][data-la]')).toHaveLength(1);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-fin-suite')!.hasAttribute('data-a-ouvrir')).toBe(false);
    expect(screen.getByText('Controle fictif')).toBeTruthy();
    expect(document.querySelector('.fx-fin-ouvrir')!.textContent).toBe(COPY['revoir.bouton']);
  });

  it('never opens over a text of distress he had stored: his help and the page, nothing else', () => {
    render(<Fin miroir={{ ...MIROIR, siAlors: 'Texte fictif', niveau: 'high' }} />);
    expect(document.querySelector('.fx-fin-ouvrir')).toBeNull();
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-aide')).toBeTruthy();
  });

  it('a reload brings him back to the screen where he was', () => {
    render(<Fin />);
    ouvrir();
    touche(CONTINUER);
    expect(la().dataset['ecran']).toBe('miroir');
    // A reload unmounts nothing: the tab alone carries his place.
    const onglet = { ...window.sessionStorage };
    cleanup();
    for (const [k, v] of Object.entries(onglet)) window.sessionStorage.setItem(k, v);
    render(<Fin />);
    expect(la().dataset['ecran']).toBe('miroir');
  });

  it('he leaves by a link and comes back: the room does not open by itself', () => {
    render(<Fin />);
    ouvrir();
    touche(CONTINUER);
    cleanup();
    render(<Fin />);
    expect(salle()).toBeNull();
  });

  it('his sentence: what he sees, then what he does ; the field holds it whole, and it leaves as he reads it', async () => {
    render(<Fin />);
    jusquaLaPhrase();
    expect((bouton(CONTINUER) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(la()).getByText(COPY['fin.vu.3']));
    touche(CONTINUER);
    touche(COPY['fin.suite.3.1']);
    touche(CONTINUER);
    const champ = la().querySelector<HTMLTextAreaElement>('.fx-question-zone')!;
    const phrase = `Si je vois ${COPY['fin.vu.3']}, alors ${COPY['fin.suite.3.1']}.`;
    expect(champ.value).toBe(phrase);
    expect(siAlorsMock).not.toHaveBeenCalled();
    await act(async () => touche(COPY['carte.question.repondre']));
    expect(siAlorsMock.mock.calls[0]![0]).toMatchObject({ reponse: phrase, enonceVu: 'v1' });
    await waitFor(() => bouton(CONTINUER));
    touche(CONTINUER);
    expect(la().dataset['ecran']).toBe('lettre');
  });

  it('« Changer » then another choice: the field starts again from the new sentence, never the old one', () => {
    render(<Fin />);
    jusquaLaPhrase();
    fireEvent.click(within(la()).getByText(COPY['fin.vu.1']));
    touche(CONTINUER);
    touche(COPY['fin.suite.1.1']);
    touche(CONTINUER);
    const champ = () => la().querySelector<HTMLTextAreaElement>('.fx-question-zone')!;
    fireEvent.change(champ(), { target: { value: 'Texte à lui' } });
    touche(COPY['fin.changer']);
    touche(COPY['fin.suite.1.3']);
    touche(CONTINUER);
    expect(champ().value).toContain(COPY['fin.suite.1.3']);
    expect(champ().value).not.toContain('Texte à lui');
  });

  it('a send that says he is not well: the numbers show, nothing is celebrated, and going on closes the room', async () => {
    siAlorsMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
    render(<Fin />);
    jusquaLaPhrase();
    fireEvent.click(within(la()).getByText(COPY['fin.vu.1']));
    touche(CONTINUER);
    touche(COPY['fin.suite.1.1']);
    touche(CONTINUER);
    await act(async () => touche(COPY['carte.question.repondre']));
    await waitFor(() => expect(la().querySelector('.fx-aide')).toBeTruthy());
    expect(la().textContent).not.toContain(COPY['fin.ensemble']);
    touche(CONTINUER);
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-aide')).toBeTruthy();
  });

  it('a lost send says so on the screen, keeps his words, and the same button sends again', async () => {
    siAlorsMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(<Fin />);
    jusquaLaPhrase();
    touche(COPY['fin.mes-mots']);
    touche(COPY['fin.moment.2']);
    fireEvent.change(within(la()).getByRole('textbox', { name: COPY['fin.je-vois'] }), {
      target: { value: 'Si je vois mon stop.' },
    });
    touche(CONTINUER);
    fireEvent.change(within(la()).getByRole('textbox', { name: COPY['fin.alors'] }), {
      target: { value: 'alors je respire' },
    });
    touche(CONTINUER);
    await act(async () => touche(COPY['carte.question.repondre']));
    await waitFor(() => bouton(COPY['carte.question.reessayer']));
    expect(la().textContent).toContain(COPY['carte.question.erreur']);
    await act(async () => touche(COPY['carte.question.reessayer']));
    expect(siAlorsMock.mock.calls[1]![0].reponse).toBe('Si je vois mon stop, alors je respire.');
  });

  it('« Passer » sends nothing: neither his sentence nor his letter', () => {
    render(<Fin />);
    jusquaLaPhrase();
    touche(COPY['avant-test.passer']);
    touche(COPY['avant-test.passer']);
    expect(la().dataset['ecran']).toBe('fait');
    expect(siAlorsMock).not.toHaveBeenCalled();
    expect(lettreMock).not.toHaveBeenCalled();
    touche(COPY['module.suivant.voir']);
    expect(la().textContent).toContain('Module fictif');
    expect(within(la()).getByRole('link').getAttribute('href')).toBe('/formation');
  });

  it('a letter begun for him is written in his own field: he reads it before it leaves', async () => {
    render(<Fin miroir={{ ...MIROIR, siAlors: 'Si je vois A, alors B.' }} />);
    ouvrir();
    for (let i = 0; i < 3; i++) touche(CONTINUER);
    touche(COPY['fin.lettre.4']);
    const champ = la().querySelector<HTMLTextAreaElement>('.fx-question-zone')!;
    expect(champ.value).toBe(COPY['fin.lettre.4.phrase']);
    expect(lettreMock).not.toHaveBeenCalled();
    await act(async () => touche(COPY['carte.question.repondre']));
    expect(lettreMock.mock.calls[0]![0].reponse).toBe(COPY['fin.lettre.4.phrase']);
  });
});

describe('the numbers stay with him', () => {
  it('his stored sentence comes back read as a crisis before its answer: the room stays on the numbers, and going on leads to them', async () => {
    const rendre = enVol(siAlorsMock);
    const { rerender } = render(<Fin />);
    jusquaLaPhrase();
    composer();
    touche(REPONDRE);
    // The answer of an action brings the new page with it.
    rerender(<Fin miroir={{ ...MIROIR, siAlors: 'Texte fictif', niveau: 'high' }} />);
    expect(salle()).toBeTruthy();
    await rendre({ ok: true, crisisLevel: 'high' });
    expect(la().dataset['ecran']).toBe('si-alors');
    const numeros = la().querySelector<HTMLElement>('.fx-aide')!;
    expect(document.activeElement).toBe(numeros);
    const vers = vi.fn();
    numeros.scrollIntoView = vers;
    touche(CONTINUER);
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-fin-ouvrir')).toBeNull();
    // The same numbers, lower on the page: the screen goes to them.
    await waitFor(() => expect(vers).toHaveBeenCalled());
    expect(document.activeElement).toBe(numeros);
  });

  it('a text of distress stored elsewhere comes while he reads: he goes on to the numbers, never to the feast', async () => {
    const { rerender } = render(<Fin miroir={RANGEE} />);
    jusquaLaLettre();
    rerender(<Fin miroir={{ ...RANGEE, niveau: 'high' }} />);
    touche(COPY['avant-test.passer']);
    expect(salle()).toBeNull();
    const numeros = document.querySelector('.fx-miroir > .fx-aide');
    expect(numeros).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(numeros));
  });

  it('his letter says he is not well, then the page is loaded again: the help stands, the room stays closed', async () => {
    lettreMock.mockResolvedValue({ ok: true, crisisLevel: 'high' });
    render(<Fin miroir={RANGEE} />);
    jusquaLaLettre();
    ecrire(zone(), 'Texte de detresse invente.');
    await act(async () => touche(REPONDRE));
    expect(la().querySelector('.fx-aide')).toBeTruthy();
    // The screen he was on leaves the tab with the numbers: past the ten minutes of the help, no room opens over him.
    expect(Object.keys(window.sessionStorage).filter((k) => k.startsWith('fx-fin-ecran'))).toEqual(
      [],
    );
    const Rechargee = laFin(await recharger());
    render(<Rechargee miroir={{ ...RANGEE, lettre: 'gardee' }} />);
    expect(document.querySelector(".fx-aide[data-rangee='gardee']")).toBeTruthy();
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-fin-ouvrir')).toBeNull();
    expect(document.body.textContent).not.toContain('Promesse fictive');
  });

  it('the help kept by the tab is on the page: a screen still kept opens no room over it', async () => {
    const page = window.location.pathname;
    window.sessionStorage.setItem('fx-aide-gardee:membre-fictif', `${Date.now()} ${page}`);
    window.sessionStorage.setItem('fx-fin-ecran:membre-fictif:independance-education', 'fait');
    const Rechargee = laFin(await recharger());
    render(<Rechargee />);
    expect(document.querySelector('.fx-aide')).toBeTruthy();
    expect(salle()).toBeNull();
    expect(document.querySelector('.fx-fin-suite')!.hasAttribute('data-a-ouvrir')).toBe(false);
  });

  it('nor over the self-assessment: the help on the page, its objectives are asked on the page', async () => {
    const page = window.location.pathname;
    window.sessionStorage.setItem('fx-aide-gardee:membre-fictif', `${Date.now()} ${page}`);
    const M = await recharger();
    render(
      <M.BrouillonsDuMembre nom="membre-fictif">
        <M.AutoEvaluationEtape
          objectifs={[{ id: 'm.un', contenu: 'Objectif fictif un' }]}
          cleEtape="m.auto-evaluation"
        />
      </M.BrouillonsDuMembre>,
    );
    expect(document.querySelector('.fx-aide')).toBeTruthy();
    expect(document.querySelector('.fx-fin-ouvrir')).toBeNull();
    expect(screen.getByRole('button', { name: COPY['auto-evaluation.ranger'] }).className).toBe(
      'fx-btn',
    );
  });

  it('gone on while his letter leaves, it comes back read as a crisis: the screen of the numbers comes back', async () => {
    const rendre = enVol(lettreMock);
    render(<Fin miroir={RANGEE} />);
    jusquaLaLettre();
    ecrire(zone(), 'Texte de detresse invente.');
    touche(REPONDRE);
    touche(COPY['avant-test.passer']);
    expect(la().dataset['ecran']).toBe('fait');
    await rendre({ ok: true, crisisLevel: 'high' });
    expect(la().dataset['ecran']).toBe('lettre');
    expect(la().querySelector('.fx-aide')).toBeTruthy();
  });
});

describe('what he wrote is never taken from him', () => {
  const debut = () => within(la()).queryByRole('button', { name: COPY['fin.lettre.1'] });

  it('a letter begun with his own words: no beginning can take their place, emptied they come back', () => {
    render(<Fin miroir={RANGEE} />);
    jusquaLaLettre();
    touche(COPY['fin.lettre.4']);
    expect(debut()).toBeTruthy();
    ecrire(zone(), `${COPY['fin.lettre.4.phrase']} Et `);
    expect(debut()).toBeNull();
    ecrire(zone(), '');
    expect(debut()).toBeTruthy();
  });

  it('his own letter, the page loaded again: his text is there, and no beginning over it', () => {
    window.sessionStorage.setItem('fx-fin-ecran:membre-fictif:independance-education', 'lettre');
    window.sessionStorage.setItem(
      'fx-carte-brouillon:membre-fictif:independance-education:lettre',
      'Ma lettre fictive',
    );
    render(<Fin miroir={RANGEE} />);
    expect(zone().value).toBe('Ma lettre fictive');
    expect(debut()).toBeNull();
  });

  it('while it leaves, neither his letter nor his sentence can be changed for another', async () => {
    const lettre = enVol(lettreMock);
    const phrase = enVol(siAlorsMock);
    render(<Fin />);
    jusquaLaPhrase();
    composer();
    touche(REPONDRE);
    expect((bouton(COPY['fin.changer']) as HTMLButtonElement).disabled).toBe(true);
    await phrase({ ok: true });
    touche(CONTINUER);
    touche(COPY['fin.lettre.4']);
    touche(REPONDRE);
    expect(debut()).toBeNull();
    await lettre({ ok: false, error: 'unknown' });
    expect(debut()).toBeTruthy();
  });

  it('the second half in his own words: nothing offered takes its place, and a word changed in the first one keeps it', () => {
    render(<Fin />);
    jusquaLaPhrase();
    touche(COPY['fin.mes-mots']);
    touche(COPY['fin.moment.2']);
    const champ = () => la().querySelector<HTMLTextAreaElement>('.fx-fin-phrase')!;
    ecrire(champ(), 'ma moitie fictive');
    touche(CONTINUER);
    const offerte = () => within(la()).queryByRole('button', { name: COPY['fin.suite.2.1'] });
    expect(offerte()).toBeTruthy();
    ecrire(champ(), 'je respire');
    expect(offerte()).toBeNull();
    touche(COPY['fin.revenir']);
    ecrire(champ(), 'ma moitie corrigee');
    touche(CONTINUER);
    expect(champ().value).toBe('je respire');
  });

  it('the two halves he types live in the tab at every key, and leave it with his sentence', async () => {
    render(<Fin />);
    jusquaLaPhrase();
    touche(COPY['fin.mes-mots']);
    touche(COPY['fin.moment.2']);
    const vu = () => within(la()).getByRole<HTMLTextAreaElement>('textbox', { name: COPY['fin.je-vois'] }); // prettier-ignore
    const alors = () => within(la()).getByRole<HTMLTextAreaElement>('textbox', { name: COPY['fin.alors'] }); // prettier-ignore
    ecrire(vu(), 'ma moitie fictive');
    let Page = laFin(await recharger());
    render(<Page />);
    expect(vu().value).toBe('ma moitie fictive');
    expect(bouton(COPY['fin.moment.2']).getAttribute('aria-pressed')).toBe('true');
    ecrire(vu(), '');
    ecrire(vu(), 'autre moitie');
    touche(CONTINUER);
    ecrire(alors(), 'je resp');
    Page = laFin(await recharger());
    render(<Page />);
    expect(alors().value).toBe('je resp');
    ecrire(alors(), '');
    // The moment he chose came back too: what is offered goes with it.
    expect(bouton(COPY['fin.suite.2.3'])).toBeTruthy();
    ecrire(alors(), 'je respire');
    touche(CONTINUER);
    expect(zone().value).toBe('Si je vois autre moitie, alors je respire.');
    await act(async () => touche(REPONDRE));
    expect(Object.keys(window.sessionStorage).filter((k) => k.startsWith('fx-carte'))).toEqual([]);
  });
});

describe('two tabs', () => {
  beforeEach(() => {
    siAlorsMock.mockResolvedValue({ ok: false, error: 'already_answered' });
    lettreMock.mockResolvedValue({ ok: false, error: 'already_answered' });
  });

  it('his sentence was already stored: it is said, nothing holds for the new one, and he goes on', async () => {
    render(<Fin />);
    jusquaLaPhrase();
    composer();
    await act(async () => touche(REPONDRE));
    expect(la().textContent).toContain(COPY['carte.question.deja']);
    expect(la().textContent).not.toContain(COPY['fin.ensemble']);
    expect(within(la()).queryByRole('button', { name: COPY['fin.changer'] })).toBeNull();
    touche(CONTINUER);
    expect(la().dataset['ecran']).toBe('lettre');
  });

  it('his letter too, and nothing says the new one is kept', async () => {
    render(<Fin miroir={RANGEE} />);
    jusquaLaLettre();
    touche(COPY['fin.lettre.2']);
    await act(async () => touche(REPONDRE));
    expect(la().textContent).toContain(COPY['carte.question.deja']);
    expect(la().textContent).not.toContain(COPY['miroir.lettre.gardee']);
    touche(CONTINUER);
    expect(la().dataset['ecran']).toBe('fait');
  });
});

describe('his words, cleaned of what the sentence already says', () => {
  it.each([
    ['Si je vois le prix partir.', 'le prix partir'],
    ['je vois   mon stop ', 'mon stop'],
    ['alors je laisse...', 'je laisse'],
    ['le prix', 'le prix'],
  ])('%s', (dit, reste) => expect(propre(dit)).toBe(reste));
  it('a sign of a replacement pattern in his words stays as he wrote it', () => {
    expect(phraseEntiere('un $& et $1', 'je note {alors}')).toBe(
      'Si je vois un $& et $1, alors je note {alors}.',
    );
  });
});

describe('his self-assessment in the room', () => {
  const OBJ = [
    { id: 'm.un', contenu: 'Objectif fictif un' },
    { id: 'm.deux', contenu: 'Objectif fictif deux' },
  ];
  const mot = (etat: 'je-sais-le-faire' | 'pas-encore' | 'je-ne-sais-pas') =>
    within(la()).getByLabelText(COPY[`carte.auto-eval.${etat}`]);
  const poser = () => {
    render(<AutoEvaluationEtape objectifs={OBJ} cleEtape="m.auto-evaluation" />);
    ouvrir();
  };

  it('one objective a screen ; Enter goes on and sends nothing ; all placed, the one send carries them all', async () => {
    autoMock.mockResolvedValue({ ok: true });
    poser();
    expect(la().textContent).toContain('Objectif fictif un');
    fireEvent.keyDown(mot('pas-encore'), { key: 'Enter' });
    expect(la().dataset['ecran']).toBe('o0');
    fireEvent.click(mot('pas-encore'), { detail: 0 });
    fireEvent.keyDown(mot('pas-encore'), { key: 'Enter' });
    expect(la().dataset['ecran']).toBe('o1');
    expect(autoMock).not.toHaveBeenCalled();
    fireEvent.click(mot('je-sais-le-faire'), { detail: 0 });
    touche(CONTINUER);
    expect(la().dataset['ecran']).toBe('range');
    await act(async () => touche(COPY['auto-evaluation.ranger']));
    const { evaluations } = autoMock.mock.calls[0]![0];
    expect(evaluations.map((e: { payload: unknown }) => e.payload)).toEqual([
      { objectifId: 'm.un', reponse: 'pas-encore', contexte: 'chaud', version: 1 },
      { objectifId: 'm.deux', reponse: 'je-sais-le-faire', contexte: 'chaud', version: 1 },
    ]);
    expect(la().textContent).toContain(COPY['auto-evaluation.rangee']);
  });

  it('a stone says its objective, and touching it opens it again', () => {
    poser();
    fireEvent.click(mot('pas-encore'), { detail: 0 });
    touche(CONTINUER);
    fireEvent.click(mot('je-ne-sais-pas'), { detail: 0 });
    touche(CONTINUER);
    const pierres = [...document.querySelectorAll<HTMLElement>('.fx-arche-pierre')];
    const un = pierres.find((p) => p.getAttribute('aria-label') === 'Objectif fictif un')!;
    fireEvent.click(un);
    expect(la().dataset['ecran']).toBe('o0');
    fireEvent.click(mot('je-sais-le-faire'), { detail: 0 });
    touche(CONTINUER);
    expect(la().dataset['ecran']).toBe('range');
  });

  it('left in the middle, his choices wait: he comes back to the first one still to place', () => {
    poser();
    fireEvent.click(mot('pas-encore'), { detail: 0 });
    fireEvent.click(screen.getByRole('button', { name: COPY['fin.quitter'] }));
    expect(salle()).toBeNull();
    ouvrir();
    expect(la().dataset['ecran']).toBe('o1');
  });
});
