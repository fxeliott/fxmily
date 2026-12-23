// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';

/**
 * He looks for the answer before he reads it. Fictitious words and a fictitious video id of nine digits
 * only, no word of a real card.
 */
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  deposerProductionAction: vi.fn(),
  jouerExerciceAction: vi.fn(),
}));
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import type { EtatQuestion } from './bloc-question-libre';
import { CarteEcran } from './carte-ecran';
import { CarteLecon } from './carte-lecon';

const V = '900000001';
const QUESTION = '::: question-libre id=production-fictive\nUne consigne fictive.\n:::\n';
const REPLAY = `::: lien-replay video=${V} debut=09:43 fin=16:39\nCompare ton texte fictif au sien.\n:::\n`;
const LECTURE =
  'Premier paragraphe fictif de sa lecture.\n\nSecond paragraphe fictif de sa lecture.\n';
const exercice = (type: string) => `::: ${type}\nUne situation fictive ?\n:::\n`;
const REPONSE = 'Réponse : un verdict fictif.\n';

type Plus = {
  envoyer?: () => Promise<{ niveau: 'none' }>;
  etat?: EtatQuestion;
  lie?: boolean;
  onGeste?: (g: unknown) => void;
  captures?: Record<string, { src: string; largeur: number; hauteur: number }>;
};
const carte = (corps: string, { envoyer, etat, lie = true, onGeste, captures }: Plus = {}) => {
  const noeuds = lireCarte(corps);
  const indice = noeuds.findIndex((n) => n.nature === 'bloc' && n.bloc.type === 'question-libre');
  const replays: Record<number, string> = {};
  noeuds.forEach((n, i) => {
    if (n.nature === 'bloc' && n.bloc.type === 'lien-replay') replays[i] = '/adresse-fictive?a=583';
  });
  return (
    <CarteLecon
      numero={2}
      total={9}
      titre="Carte fictive"
      videoId={null}
      noeuds={noeuds}
      faites={[true]}
      production={{ indice, cle: 'module-fictif.production-fictive' }}
      envoyer={envoyer ?? (async () => ({ niveau: 'none' as const }))}
      {...(etat ? { etatQuestion: etat, texteQuestion: 'Une réponse fictive.' } : {})}
      {...(lie ? { replays } : {})}
      {...(onGeste ? { onGeste } : {})}
      {...(captures ? { captures } : {})}
    />
  );
};
const APRES = `Un tronc fictif.\n\n${QUESTION}\n${REPLAY}\n${LECTURE}`;
const corpsDe = (c: ParentNode) => c.querySelector('.fx-carte-corps')!;
const replis = (c: ParentNode) => [...c.querySelectorAll<HTMLDetailsElement>('details')];
const lecture = (c: ParentNode) => c.querySelector('.fx-carte-lecture')!;
/** What the card shows with every fold closed: its text without what a closed fold holds. */
const montre = (c: ParentNode) => {
  const copie = corpsDe(c).cloneNode(true) as HTMLElement;
  for (const d of copie.querySelectorAll('details:not([open]) > :not(summary)')) d.remove();
  return copie.textContent!;
};
const envoyerUneReponse = async (c: HTMLElement) => {
  fireEvent.change(c.querySelector('textarea')!, { target: { value: 'Une réponse fictive.' } });
  fireEvent.submit(c.querySelector('form')!);
  await waitFor(() => expect(c.querySelector('article')!.hasAttribute('data-franchie')).toBe(true));
};

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

describe('la reponse d un exercice se cherche avant de se lire', () => {
  it.each(['exercice', 'exercice-court'])(
    'sous son bloc, elle attend derriere le bouton deja ecrit, ferme : %s',
    (type) => {
      const { container } = render(
        carte(`${exercice(type)}\n${REPONSE}\nSuite fictive.\n\n${QUESTION}`),
      );
      expect(
        replis(container).map((r) => [r.open, r.querySelector('summary')!.textContent]),
      ).toEqual([[false, COPY['test.repli.reponse']]]);
      expect(replis(container)[0]!.textContent).toContain('un verdict fictif');
      expect(montre(container)).not.toContain('un verdict fictif');
      expect(montre(container)).toContain('Une situation fictive');
      expect(montre(container)).toContain('Suite fictive.');
    },
  );

  it('un exercice a completer aussi ; un exemple travaille seul garde sa reponse a l ecran', () => {
    const a = render(
      carte(`::: exercice etayage=completion\nUn calcul fictif ?\n:::\n\n${REPONSE}\n${QUESTION}`),
    );
    expect(montre(a.container)).not.toContain('un verdict fictif');
    cleanup();
    const b = render(
      carte(
        `::: exercice etayage=exemple-travaille processus=bon issue=perte\nUn exemple fictif.\n:::\n\n${REPONSE}\n${QUESTION}`,
      ),
    );
    expect(replis(b.container)).toEqual([]);
    expect(montre(b.container)).toContain('un verdict fictif');
  });

  it('un pli entre l exercice et sa reponse ne la laisse pas a l ecran', () => {
    const pli = '::: approfondir\nUne etude fictive.\n:::\n';
    const { container } = render(
      carte(`${exercice('exercice-court')}\n${pli}\n${REPONSE}\n${QUESTION}`),
    );
    expect(montre(container)).not.toContain('un verdict fictif');
  });

  it('un texte qui n est pas sa reponse, ou une reponse loin de tout exercice, reste a l ecran', () => {
    const { container } = render(
      carte(`${exercice('exercice-court')}\nUn texte fictif.\n\n${REPONSE}\n${QUESTION}`),
    );
    expect(replis(container)).toEqual([]);
    expect(montre(container)).toContain('un verdict fictif');
  });

  it('un appui la montre, son bouton le dit, et rien n est note ni envoye', () => {
    const onGeste = vi.fn();
    const envoyer = vi.fn(async () => ({ niveau: 'none' as const }));
    const { container } = render(
      carte(`${exercice('exercice-court')}\n${REPONSE}\n${QUESTION}`, { onGeste, envoyer }),
    );
    const repli = replis(container)[0]!;
    act(() => {
      repli.open = true;
      repli.dispatchEvent(new Event('toggle'));
    });
    expect(montre(container)).toContain('un verdict fictif');
    expect(repli.querySelector('summary')!.textContent).toBe(COPY['test.repli.reponse-fermer']);
    expect([onGeste.mock.calls.length, envoyer.mock.calls.length]).toEqual([0, 0]);
    expect(container.querySelector('article')!.hasAttribute('data-franchie')).toBe(false);
  });

  it('la page servie sans script la porte, a sa place, sous un repli natif ferme', () => {
    const html = renderToString(carte(`${exercice('exercice-court')}\n${REPONSE}\n${QUESTION}`));
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const repli = replis(doc)[0]!;
    expect(repli.hasAttribute('open')).toBe(false);
    expect(repli.firstElementChild!.tagName).toBe('SUMMARY');
    expect(repli.previousElementSibling!.textContent).toContain('Une situation fictive');
    expect(repli.classList.contains('fx-carte-reponse')).toBe(true);
  });
});

describe('la lecture qui suit une question libre attend sa reponse', () => {
  it('avant l envoi : sa lecture entiere et son passage sont replies, une seule fois ; le reste est a l ecran', () => {
    const { container } = render(carte(APRES));
    expect(replis(container).map((r) => [r.open, r.querySelector('summary')!.textContent])).toEqual(
      [[false, COPY['carte.repli.ouvrir']]],
    );
    const vu = montre(container);
    expect(vu).toContain('Un tronc fictif.');
    expect(vu).toContain('Compare ton texte fictif au sien.');
    expect(vu).not.toContain('paragraphe fictif');
    expect(vu).not.toContain(COPY['carte.revoir']);
  });

  it('l envoi la montre, dans l ordre ecrit : le passage, puis ses paragraphes, chacun une fois', async () => {
    const { container } = render(carte(APRES));
    const avant = lecture(container);
    const rang = avant.getAttribute('data-bloc');
    await envoyerUneReponse(container);
    expect(replis(container)).toEqual([]);
    // The same element: the mark of its block, which the follow-up of the reading observes, stays on it.
    expect(lecture(container)).toBe(avant);
    expect([rang, avant.getAttribute('data-bloc')]).toEqual(['3', '3']);
    const t = corpsDe(container).textContent!;
    const places = ['Compare ton', COPY['carte.revoir'], 'Premier par', 'Second par'].map((m) => [
      t.indexOf(m) >= 0,
      t.indexOf(m) === t.lastIndexOf(m),
    ]);
    expect(places).toEqual(places.map(() => [true, true]));
    expect(t.indexOf('Compare ton') < t.indexOf(COPY['carte.revoir'])).toBe(true);
    expect(t.indexOf(COPY['carte.revoir']) < t.indexOf('Premier par')).toBe(true);
    expect(t.indexOf('Premier par') < t.indexOf('Second par')).toBe(true);
  });

  it('une carte deja franchie la montre d emblee, sans bouton', () => {
    const { container } = render(carte(APRES, { etat: 'envoyee' }));
    expect(replis(container)).toEqual([]);
    expect(montre(container)).toContain('Second paragraphe fictif');
  });

  it('un envoi refuse ne l enferme pas : un appui la montre', async () => {
    const { container } = render(
      carte(APRES, {
        envoyer: async () => {
          throw new Error('refus fictif');
        },
      }),
    );
    fireEvent.change(container.querySelector('textarea')!, { target: { value: 'Une réponse.' } });
    fireEvent.submit(container.querySelector('form')!);
    await waitFor(() =>
      expect(container.querySelector('.fx-question')!.getAttribute('data-etat')).toBe('erreur'),
    );
    const repli = replis(container)[0]!;
    expect(repli.open).toBe(false);
    act(() => {
      repli.open = true;
      repli.dispatchEvent(new Event('toggle'));
    });
    expect(montre(container)).toContain('Second paragraphe fictif');
    expect(container.querySelector('article')!.hasAttribute('data-franchie')).toBe(false);
  });

  it('la page servie sans script la porte entiere, sous un repli natif', () => {
    const doc = new DOMParser().parseFromString(renderToString(carte(APRES)), 'text/html');
    expect(replis(doc)[0]!.parentElement!.className).toBe('fx-carte-lecture');
    expect(replis(doc)[0]!.textContent).toContain('Second paragraphe fictif');
    expect(replis(doc)[0]!.querySelector('a')!.getAttribute('href')).toBe('/adresse-fictive?a=583');
  });

  it('un texte apres la question, sans passage a revoir, reste a l ecran : la prochaine etape n attend pas', () => {
    const { container } = render(carte(`${QUESTION}\nProchaine étape fictive.\n`));
    expect(replis(container)).toEqual([]);
    expect(montre(container)).toContain('Prochaine étape fictive.');
  });

  it('la lecture s arrete a la premiere image : ce qui la suit reste a l ecran', () => {
    const { container } = render(
      carte(
        `${QUESTION}\n${REPLAY}\n${LECTURE}\n::: capture id=900000001_12 source=tradingview\nUne légende fictive.\n:::\n\nUn texte fictif plus loin.\n`,
      ),
    );
    expect(montre(container)).toContain('Une légende fictive.');
    expect(montre(container)).toContain('Un texte fictif plus loin.');
    expect(montre(container)).not.toContain('paragraphe fictif');
  });
});

describe('l image qui est sa reponse attend, sa legende avec elle', () => {
  const CAPTURE =
    '::: capture id=900000001_12 source=tradingview\nUne légende fictive qui répond.\n:::\n';
  const captures = {
    '900000001_12': { src: '/image-fictive.webp', largeur: 1600, hauteur: 526 },
  };
  const figure = (c: ParentNode) => c.querySelector('figure.fx-capture')!;

  it('avant l envoi elle est marquee en attente ; l envoi rend l image et sa legende, au meme endroit', async () => {
    const { container } = render(carte(`${APRES}\n${CAPTURE}`, { captures }));
    const avant = figure(container);
    expect([avant.hasAttribute('data-attente'), avant.querySelectorAll('img').length]).toEqual([
      true,
      0,
    ]);
    await envoyerUneReponse(container);
    expect(figure(container)).toBe(avant);
    expect([avant.hasAttribute('data-attente'), avant.querySelectorAll('img').length]).toEqual([
      false,
      1,
    ]);
    expect(avant.textContent).toContain('Une légende fictive qui répond.');
  });

  it('une image du tronc n attend pas, et une image qui manque laisse sa legende seule', () => {
    const a = render(carte(`${CAPTURE}\n${APRES}`, { captures }));
    expect(figure(a.container).hasAttribute('data-attente')).toBe(false);
    cleanup();
    const b = render(carte(`${APRES}\n${CAPTURE}`));
    expect(b.container.querySelectorAll('[data-attente]').length).toBe(0);
    expect(montre(b.container)).toContain('Une légende fictive qui répond.');
  });
});

describe('un pli ouvert avant que la page soit prete', () => {
  it('dit le mot de son etat des que la page est prete, reste ouvert, et React n y voit aucune erreur', async () => {
    const signale = vi.spyOn(console, 'error').mockImplementation(() => {});
    const el = carte(`${exercice('exercice-court')}\n${REPONSE}\n${QUESTION}`);
    const container = document.createElement('div');
    document.body.append(container);
    container.innerHTML = renderToString(el);
    replis(container)[0]!.open = true;
    // Its `toggle` comes a moment later: it is over before the page is ready, so nobody hears it.
    await new Promise((ok) => setTimeout(ok, 50));
    await act(async () => {
      render(el, { container, hydrate: true });
    });
    const repli = replis(container)[0]!;
    expect([repli.open, repli.querySelector('summary')!.textContent]).toEqual([
      true,
      COPY['test.repli.reponse-fermer'],
    ]);
    const vues = signale.mock.calls.map((c) => c.map(String).join(' '));
    signale.mockRestore();
    expect(vues.filter((v) => /hydrat/i.test(v))).toEqual([]);
  });
});

describe('le passage a revoir mene a sa minute', () => {
  it('son lien porte l adresse de la page, les mots deja ecrits et sa minute, lue par son nom', () => {
    const { container } = render(carte(APRES, { etat: 'envoyee' }));
    const lien = lecture(container).querySelector('a')!;
    expect(lien.getAttribute('href')).toBe('/adresse-fictive?a=583');
    expect(lien.textContent).toBe(`${COPY['carte.revoir']}09:43`);
    expect(lien.getAttribute('aria-label')).toBe(
      COPY['carte.revoir.aria'].replace('{temps}', '09:43'),
    );
  });

  it('sans adresse (module ferme, video inconnue) : aucun lien, son texte et sa lecture restent', () => {
    const { container } = render(carte(APRES, { etat: 'envoyee', lie: false }));
    expect(corpsDe(container).querySelectorAll('a').length).toBe(0);
    expect(montre(container)).toContain('Compare ton texte fictif au sien.');
    expect(montre(container)).toContain('Second paragraphe fictif');
  });

  it('avant la question, un passage montre son lien sans attendre et ne prend pas le texte qui le suit', () => {
    const { container } = render(carte(`${REPLAY}\n${LECTURE}\n${QUESTION}`));
    expect(replis(container)).toEqual([]);
    expect(lecture(container).querySelector('a')!.getAttribute('href')).toBe(
      '/adresse-fictive?a=583',
    );
    expect(lecture(container).textContent).not.toContain('paragraphe fictif');
    expect(montre(container)).toContain('Second paragraphe fictif');
  });

  it('l ecran de la carte le rend avec l adresse que la page lui donne', () => {
    const noeuds = lireCarte(APRES);
    const { container } = render(
      <CarteEcran
        membre="nom-fictif"
        numero={2}
        total={9}
        cle="carte-fictive"
        videoId={null}
        noeuds={noeuds}
        faites={[true]}
        suivante={{ cle: null, href: '/formation' }}
        question={{ questionKey: 'module-fictif.production-fictive', enonceVu: 'x', indice: 1 }}
        replays={{ 2: '/adresse-fictive?a=583' }}
      />,
    );
    expect(lecture(container).querySelector('a')!.getAttribute('href')).toBe(
      '/adresse-fictive?a=583',
    );
  });
});
