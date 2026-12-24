// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { envoi, refresh } = vi.hoisted(() => ({ envoi: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  tenterTestAction: envoi,
  expliquerErreurAction: vi.fn(async () => ({ ok: true })),
  declarerVisionnageAction: vi.fn(),
}));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';
import type { CorrectionVue } from '@/lib/pedagogie/fin-du-module';

import { annoncerLEnvoi, CLE_CORRIGE } from './salle-des-corrections';
import { CorrectionsDuTest, TestDeNotion } from './test-de-notion';

/** One question a screen: what the room adds to the form, and what it never changes. */
const ITEMS = [
  { id: 'q-1', enonce: 'Tu perds une fois. Que fais-tu ?', options: ['Rien', 'Tout', 'Un peu'] },
  { id: 'q-2', enonce: 'Que notes-tu ?', options: ['Ceci', 'Cela', 'Autre'] },
  { id: 'q-3', enonce: 'Quand ?', options: ['Avant', 'Apres', 'Jamais'] },
];
const test = (p: Partial<Parameters<typeof TestDeNotion>[0]> = {}) =>
  render(<TestDeNotion items={ITEMS} cleEtape="etape-fictive" membre="membre-fictif" {...p} />);
const ecran = () => document.querySelectorAll<HTMLElement>('.fx-q-ecran[data-la]');
const ici = () => {
  expect(ecran()).toHaveLength(1);
  return within(ecran()[0]!);
};
/** By the hand: a real click has a place, so a detail ; the arrows of a radio have none. */
const toucher = (texte: string) =>
  fireEvent.click(ici().getByText(texte).closest('label')!, { detail: 1 });
const cocher = (texte: string) => fireEvent.click(ici().getByRole('radio', { name: texte }));
const continuer = () =>
  fireEvent.click(ici().getByRole('button', { name: COPY['etape.continuer'] }));
const repondre = (texte: string, certitude: string = COPY['certitude.plutot']) => {
  toucher(texte);
  cocher(certitude);
  continuer();
};

beforeEach(() => {
  envoi.mockReset();
  refresh.mockReset();
  window.sessionStorage.clear();
  annoncerLEnvoi(null);
});
afterEach(cleanup);

describe('le test, une question par ecran', () => {
  it('une seule question a l ecran, toutes dans le formulaire ; ce qui est demande est son titre, le texte entier', () => {
    test();
    expect(document.querySelectorAll('form fieldset.fx-q-question')).toHaveLength(3);
    expect(
      ici().getByText('Que fais-tu ?', { normalizer: (t) => t.replace(/\s/g, ' ') }),
    ).toBeTruthy();
    expect(
      ecran()[0]!.querySelector('.fx-question-libelle')!.textContent!.replace(/\s/g, ' '),
    ).toBe(ITEMS[0]!.enonce);
    expect(screen.getByRole('button', { name: `1 sur 3. ${COPY['salle.toutes']}` })).toBeTruthy();
  });

  it('au clavier, parcourir les reponses ne quitte pas la question ; « Continuer » ou Entree va plus loin', () => {
    test();
    cocher('Rien');
    cocher('Tout');
    expect(ecran()[0]!.dataset['etape']).toBe('choix');
    fireEvent.keyDown(ici().getByRole('radio', { name: 'Tout' }), { key: 'Enter' });
    expect(ecran()[0]!.dataset['etape']).toBe('certitude');
    // The keyboard goes straight to the three words: an arrow there never changes his answer.
    expect((ici().getByRole('radio', { name: 'Tout' }) as HTMLInputElement).tabIndex).toBe(-1);
    fireEvent.click(ici().getByRole('button', { name: /^Revenir à/ }));
    expect(ecran()[0]!.dataset['etape']).toBe('choix');
    expect((ici().getByRole('radio', { name: 'Tout' }) as HTMLInputElement).checked).toBe(true);
    continuer();
    expect(ecran()[0]!.dataset['etape']).toBe('certitude');
  });

  /** What the browser does with Enter on a radio, when nothing holds it back: it sends the form by its hidden button. */
  const entree = (radio: HTMLElement) => {
    if (fireEvent.keyDown(radio, { key: 'Enter' })) fireEvent.submit(radio.closest('form')!);
  };
  const mot = (texte: string) => ici().getByRole('radio', { name: texte });

  it('au clavier, Entree sur un mot de la certitude avance comme « Continuer », et rien d autre', () => {
    test();
    toucher('Rien');
    // No word taken yet: nothing moves, nothing is said on a line he does not see.
    entree(mot(COPY['certitude.devine']));
    expect(ecran()[0]!.dataset['etape']).toBe('certitude');
    expect(ici().getByText(/^Tu perds une fois/)).toBeTruthy();
    expect(screen.getByRole('status', { hidden: true }).textContent).toBe('');
    cocher(COPY['certitude.plutot']);
    entree(mot(COPY['certitude.plutot']));
    expect(ici().getByText(/^Que notes-tu/)).toBeTruthy();
    expect(envoi).not.toHaveBeenCalled();
  });

  it('au clavier, a la derniere question, Entree mene a toutes ses reponses ; la serie ne part que de la', async () => {
    envoi.mockResolvedValue({ ok: true });
    test();
    repondre('Rien');
    repondre('Ceci');
    toucher('Avant');
    cocher(COPY['certitude.certain']);
    await act(async () => entree(mot(COPY['certitude.certain'])));
    expect(envoi).not.toHaveBeenCalled();
    expect(ici().getAllByRole('button', { name: /^Question/ })).toHaveLength(3);
    // Sent some other way from a question, by an assistive tool: he is led to his answers, nothing leaves.
    fireEvent.click(ici().getByRole('button', { name: /^Question 3/ }));
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(envoi).not.toHaveBeenCalled();
    fireEvent.click(ici().getByRole('button', { name: COPY['test.valider'] }));
    await act(async () => undefined);
    expect(envoi).toHaveBeenCalledTimes(1);
  });

  it('sous la main, sa reponse mene a sa certitude, puis a la question suivante, puis a toutes ses reponses', () => {
    test();
    repondre('Rien');
    expect(ici().getByText(/^Que notes-tu/)).toBeTruthy();
    repondre('Cela', COPY['certitude.certain']);
    repondre('Avant', COPY['certitude.devine']);
    const lignes = ici().getAllByRole('button', { name: /^Question/ });
    expect(lignes.map((b) => b.getAttribute('aria-label'))).toEqual([
      `Question 1, ${COPY['certitude.plutot']}`,
      `Question 2, ${COPY['certitude.certain']}`,
      `Question 3, ${COPY['certitude.devine']}`,
    ]);
    // Changing one of them comes back here, not to the one after it.
    fireEvent.click(lignes[0]!);
    repondre('Un peu');
    expect(ici().getAllByRole('button', { name: /^Question/ })).toHaveLength(3);
  });

  it('avant l envoi, rien ne dit juste ni faux ; une question laissee se dit, et rien ne part', async () => {
    test();
    repondre('Rien');
    fireEvent.click(screen.getByRole('button', { name: `2 sur 3. ${COPY['salle.toutes']}` }));
    for (const mot of [COPY['carte.test.juste'], COPY['carte.test.a-revoir']])
      expect(document.body.textContent).not.toContain(mot);
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(envoi).not.toHaveBeenCalled();
    expect(screen.getByRole('status').textContent).toBe(COPY['test.manquant']);
    // From there, a question he left opens again, and the next one missing follows it.
    fireEvent.click(ici().getByRole('button', { name: 'Question 3' }));
    repondre('Avant');
    expect(ici().getByText(/^Que notes-tu/)).toBeTruthy();
  });

  it('un rechargement reprend a la premiere question qui manque ; tout donne, a toutes ses reponses', () => {
    const { unmount } = test();
    repondre('Rien');
    unmount();
    const encore = test();
    expect(ici().getByText(/^Que notes-tu/)).toBeTruthy();
    repondre('Ceci');
    repondre('Apres');
    encore.unmount();
    test();
    expect(ici().getAllByRole('button', { name: /^Question/ })).toHaveLength(3);
  });

  it('un envoi qui echoue le laisse devant toutes ses reponses, avec le meme bouton', async () => {
    envoi.mockRejectedValueOnce(new Error('reseau fictif'));
    test();
    for (const o of ['Rien', 'Ceci', 'Avant']) repondre(o);
    await act(async () => {
      fireEvent.submit(document.querySelector('form')!);
    });
    expect(screen.getByRole('status').textContent).toBe(COPY['carte.erreur.inconnue']);
    expect(ici().getAllByRole('button', { name: /^Question/ })).toHaveLength(3);
    expect(window.sessionStorage.getItem(CLE_CORRIGE)).toBeNull();
  });

  it('range, l onglet ne garde rien ; ses corrections s ouvrent des qu elles arrivent, et le rechargement du filet ne les perd pas', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const recharger = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload: recharger });
    try {
      envoi.mockResolvedValue({ ok: true });
      const { unmount } = test();
      for (const o of ['Rien', 'Ceci', 'Avant']) repondre(o);
      await act(async () => {
        fireEvent.submit(document.querySelector('form')!);
      });
      // How often the gesture was explained stays, a count that says nothing of him.
      expect(Object.keys(window.sessionStorage).filter((c) => c !== 'fx-lumiere-vue')).toEqual([]);
      act(() => void vi.advanceTimersByTime(9_000));
      expect(recharger).toHaveBeenCalledTimes(1);
      // What the page knew is gone with it: the tab alone says it, by a key that names nobody.
      const cle = (envoi.mock.calls[0]![0] as { reponses: { attemptKey: string }[] }).reponses[0]!
        .attemptKey;
      expect(window.sessionStorage.getItem(CLE_CORRIGE)).toBe(cle);
      unmount();
      annoncerLEnvoi(null);
      render(<CorrectionsDuTest corrections={[corrige(1, { attemptKey: cle })]} />);
      expect(screen.queryByRole('dialog', { name: COPY['test.corrections'] })).not.toBeNull();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('ecrit par le serveur : chaque question, chaque reponse, et la page se lit sans script', () => {
    const html = renderToString(<TestDeNotion items={ITEMS} cleEtape="etape-fictive" />);
    for (const i of ITEMS) for (const o of i.options) expect(html).toContain(o);
    // The one line that gives it the screen runs in the browser ; without it, no attribute hides anything.
    expect(html).not.toMatch(/data-prise=""/);
    expect(html).toContain("setAttribute('data-prise'");
  });
});

const corrige = (n: number, plus: Partial<CorrectionVue> = {}): CorrectionVue => ({
  itemId: `q-${n}`,
  enonce: `Recit ${n}. Demande ${n} ?`,
  reussie: false,
  reponse: 'Bonne',
  explication: 'Une raison. Une autre raison.',
  ancre: null,
  attemptKey: `cle-${n}`,
  options: ['Bonne', 'Sienne', 'Autre'],
  choix: 1,
  certitude: 'certain',
  compte: true,
  ...plus,
});
const SERIE = [
  corrige(1),
  corrige(2, { reussie: true, choix: 0 }),
  corrige(3, { certitude: 'devine' }),
];

describe('les corrections, sur tout l ecran', () => {
  const verdict = () => ecran()[0]!.querySelector('.fx-porte-validee')!.textContent;
  const salle = () => screen.queryByRole('dialog', { name: COPY['test.corrections'] });

  it('la serie qui vient de partir ouvre la salle ; celle d un autre, ou d un autre jour, jamais', () => {
    const { unmount } = render(<CorrectionsDuTest corrections={SERIE} />);
    expect(salle()).toBeNull();
    unmount();
    window.sessionStorage.setItem(CLE_CORRIGE, 'cle-d-une-autre-serie');
    const autre = render(<CorrectionsDuTest corrections={SERIE} />);
    expect(salle()).toBeNull();
    autre.unmount();
    window.sessionStorage.setItem(CLE_CORRIGE, 'cle-1');
    render(<CorrectionsDuTest corrections={SERIE} />);
    expect(salle()).not.toBeNull();
  });

  it('le miroir, puis ce qui est a revoir, un par un, puis tout ; fermee, elle ne revient pas seule', () => {
    window.sessionStorage.setItem(CLE_CORRIGE, 'cle-1');
    const { unmount } = render(<CorrectionsDuTest corrections={SERIE} />);
    expect(ici().getByText('2 à revoir, 1 juste')).toBeTruthy();
    fireEvent.click(ici().getByRole('button', { name: COPY['revoir.bouton'] }));
    expect(verdict()).toContain('Demande 1');
    continuer();
    expect(verdict()).toContain('Demande 3');
    continuer();
    expect(
      ici()
        .getAllByRole('button', { name: /^Question/ })
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Question 1, À revoir', 'Question 2, Juste', 'Question 3, À revoir']);
    fireEvent.click(ici().getByRole('button', { name: 'Question 2, Juste' }));
    expect(verdict()).toContain('Demande 2');
    continuer();
    continuer();
    expect(salle()).toBeNull();
    expect(window.sessionStorage.getItem(CLE_CORRIGE)).toBeNull();
    unmount();
    render(<CorrectionsDuTest corrections={SERIE} />);
    expect(salle()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: COPY['revoir.bouton'] }));
    expect(salle()).not.toBeNull();
  });

  const ouvrir = (c: CorrectionVue) => {
    render(<CorrectionsDuTest corrections={[c]} />);
    fireEvent.click(screen.getByRole('button', { name: COPY['revoir.bouton'] }));
    fireEvent.click(ici().getByRole('button', { name: COPY['revoir.bouton'] }));
    return [...ecran()[0]!.querySelectorAll('.fx-q-rangs li')].map((l) => l.textContent!.trim());
  };
  it('la bonne reponse et la sienne, chacune par son nom', () => {
    expect(ouvrir(corrige(1))).toEqual([
      `${COPY['carte.test.bonne-reponse']} Bonne`,
      `${COPY['carte.reponse.label']} Sienne`,
      'Autre',
    ]);
  });
  it('sa reponse inconnue (une ligne d avant) : jamais une autre a sa place', () => {
    const { choix: _, ...sans } = corrige(1);
    expect(ouvrir(sans)).toEqual([`${COPY['carte.test.bonne-reponse']} Bonne`, 'Sienne', 'Autre']);
  });
  it('la bonne reponse n est plus dans ses options : elle se dit seule', () => {
    expect(ouvrir(corrige(1, { reponse: 'Reformulee' }))).toEqual([
      `${COPY['carte.test.bonne-reponse']} Reformulee`,
    ]);
  });

  it('sur un graphique aussi : ce qui etait demande, la bonne reponse et la sienne, l enonce entier a une touche', () => {
    const niveaux = [110, 180, 80].map((p, i) => `@trait 1 ${p} stop ${i + 1}`);
    const bougies = Array.from({ length: 10 }, (_, i) => `${100 + i * 10},${120 + i * 10},${90 + i * 10},${115 + i * 10}`); // prettier-ignore
    const lignes = ouvrir(
      corrige(1, {
        options: ['Le stop 1.', 'Le stop 2.', 'Le stop 3.'],
        reponse: 'Le stop 1.',
        graphique: {
          attributs: { id: 'question', paire: 'EURUSD', unite: 'H4', prix: 'video' },
          texte: [`@bougies ${bougies.join(' ')}`, ...niveaux].join('\n'),
        },
      }),
    );
    expect(verdict()).toContain(COPY['carte.test.a-revoir']);
    expect(verdict()!.replace(/\s/g, ' ')).toContain('Demande 1 ?');
    expect(lignes).toEqual([
      `${COPY['carte.test.bonne-reponse']} Le stop 1.`,
      `${COPY['carte.reponse.label']} Le stop 2.`,
    ]);
    // On the chart, their names alone: anything more would cover the market.
    expect([...document.querySelectorAll('.fx-q-lieu')].map((e) => e.textContent)).toEqual([
      'stop 1',
      'stop 2',
      'stop 3',
    ]);
    fireEvent.click(ici().getByRole('button', { name: COPY['scene.loin'] }));
    expect(
      screen.getByRole('dialog', { name: COPY['scene.loin'] }).textContent!.replace(/\s/g, ' '),
    ).toContain('Recit 1. Demande 1 ?');
  });

  it('« Aller plus loin » : l enonce entier ; Echap referme la feuille, jamais la salle', () => {
    ouvrir(corrige(1));
    fireEvent.click(ici().getByRole('button', { name: COPY['scene.loin'] }));
    const feuille = screen.getByRole('dialog', { name: COPY['scene.loin'] });
    expect(feuille.textContent!.replace(/\s/g, ' ')).toContain('Recit 1. Demande 1 ?');
    expect(feuille.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(feuille.hasAttribute('data-ouvert')).toBe(false);
    expect(salle()).not.toBeNull();
  });
});

describe('des reponses qui sont des lieux du graphique', () => {
  const BOUGIES = Array.from({ length: 10 }, (_, i) => `${100 + i * 10},${120 + i * 10},${90 + i * 10},${115 + i * 10}`).join(' '); // prettier-ignore
  const item = {
    id: 'q-g',
    enonce: 'Quel stop ?',
    options: ['Le stop 1.', 'Le stop 2.'],
    graphique: {
      attributs: { id: 'question', paire: 'EURUSD', unite: 'H4', prix: 'video' },
      texte: `@bougies ${BOUGIES}\n@trait 1 260 stop 1\n@trait 1 80 stop 2`,
    },
  };
  it('le doigt touche le lieu ; le clavier et l oreille gardent les reponses', () => {
    test({ items: [item] });
    const lieux = [...document.querySelectorAll<HTMLButtonElement>('.fx-q-lieu')];
    expect(lieux.map((b) => [b.textContent, b.tabIndex, b.getAttribute('aria-hidden')])).toEqual([
      ['stop 1', -1, 'true'],
      ['stop 2', -1, 'true'],
    ]);
    expect(ici().getAllByRole('radio')).toHaveLength(2);
    fireEvent.click(lieux[1]!, { detail: 1 });
    expect(ecran()[0]!.dataset['etape']).toBe('certitude');
    expect((ici().getAllByRole('radio')[1] as HTMLInputElement).checked).toBe(true);
  });
});
