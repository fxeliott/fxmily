// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const serveur = vi.hoisted(() => ({
  avant: [] as Record<string, unknown>[],
  porte: [] as { question: Record<string, unknown>; declaration: { eventKey: string } }[],
  jetons: [] as string[],
  refresh: vi.fn(),
  repondAvant: async (): Promise<unknown> => ({ ok: true }),
  repondPorte: async (): Promise<unknown> => ({ ok: true }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: serveur.refresh }) }));
vi.mock('@/app/(pedagogie)/formation/avant-test-actions', () => ({
  deposerAvantTestAction: (x: Record<string, unknown>) => {
    serveur.avant.push(x);
    return serveur.repondAvant();
  },
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  declarerVisionnageAction: (x: (typeof serveur.porte)[number]) => {
    serveur.porte.push(x);
    return serveur.repondPorte();
  },
}));
vi.mock('@/app/(pedagogie)/formation/jeton-question', () => ({
  jetonDeQuestionAction: async ({ itemId }: { itemId: string }) => {
    serveur.jetons.push(itemId);
    return `jeton-${itemId}`;
  },
}));

import { COPY } from '@/lib/pedagogie/copy';

import { AfficheVideo, BoutonRegarder, LecteurDuModule, type VideoAffiche } from './affiche-video';
import { AvantTest } from './avant-test';
import { EcranRetenu } from './ecran-retenu';
import { PorteVideo, type QuestionDeLaPorte } from './porte-video';
import { ATTENTE_REPRISE_MS } from './salle-avant';

const M = 'independance-education' as const;
const ORIGINE = 'https://player.vimeo.com';
// Fictive ids, computed: no real one is ever written in a test.
const [UNE, DEUX] = [1, 2].map((n) => String(3 * 10 ** 8 + n)) as [string, string];
const VIDEO: VideoAffiche = {
  vimeoId: UNE,
  duree: '19 min',
  cleVideo: 'm.video.1',
  dernierePosition: null,
  suivi: 1,
};
const item = (n: number) => ({
  id: `t-${n}`,
  enonce: `Tu perds ce que tu avais prevu. Question fictive ${n} ?`,
  options: [`Option ${n}a`, `Option ${n}b`, `Option ${n}c`],
});
const avant = (...ns: number[]) => ({
  total: 2,
  questions: ns.map((n) => ({ item: item(n), enonceVu: String(n).repeat(64), n })),
});
const PORTE: QuestionDeLaPorte[] = [item(7), item(8)];

type Montage = {
  videos?: VideoAffiche[];
  avantTest?: boolean;
  porte?: boolean;
  questions?: QuestionDeLaPorte[];
};
const Ecran = ({
  videos = [VIDEO],
  avantTest = true,
  porte = true,
  questions = PORTE,
}: Montage) => (
  <LecteurDuModule videos={videos} numero={1} avantTest={avantTest}>
    <h1 tabIndex={-1}>Module fictif</h1>
    <AfficheVideo couverture={<span>couverture fictive</span>} />
    <EcranRetenu>{avantTest ? <AvantTest module={M} avantTest={avant(1, 2)} /> : null}</EcranRetenu>
    <BoutonRegarder />
    <EcranRetenu gabarit>
      {porte ? <PorteVideo cleVideo="m.video.1" cleEtape="m.video" questions={questions} /> : null}
    </EcranRetenu>
  </LecteurDuModule>
);

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'],
  }); // prettier-ignore
  vi.stubGlobal('fetch', async () => ({ ok: true, status: 204 }));
  for (const l of [serveur.avant, serveur.porte, serveur.jetons]) l.length = 0;
  serveur.refresh.mockClear();
  serveur.repondAvant = async () => ({ ok: true });
  serveur.repondPorte = async () => ({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const passe = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const salle = () => screen.queryByRole('dialog');
const la = () => within(salle()!);
const page = (nom: string) => screen.getAllByRole('button', { name: nom }).at(-1)!;
const dans = (nom: string | RegExp) => la().getAllByRole('button', { name: nom }).at(-1)!;
const fermer = () => fireEvent.click(dans(COPY['scene.loin.fermer']));
const fenetre = () => document.querySelector('iframe')!.contentWindow!;
const dire = (event: string, seconds = 0) =>
  act(() => {
    const data = event === 'ready' ? { event } : { event, data: { seconds, duration: 1140 } };
    window.dispatchEvent(new MessageEvent('message', { data, origin: ORIGINE, source: fenetre() }));
  });
const deposer = async (texte: string) => {
  fireEvent.click(dans(texte));
  await passe(1600);
};
/** His hand on an answer: the click of a pointer has a count, the keyboard's own has none. */
const prendre = async (texte: string) => {
  fireEvent.click(la().getByText(texte), { detail: 1 });
  await passe(400);
};
const zone = () => salle()!.querySelector<HTMLElement>('.fx-certitude-envoi')!;
/** jsdom lays nothing out: the screen is one pixel wide, its middle at 0. */
const OU = { devine: -0.4, plutot: 0, certain: 0.4 } as const;
const main = (type: string, ou: keyof typeof OU) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: OU[ou], button: 0 });
  Object.defineProperties(e, { isPrimary: { value: true }, pointerId: { value: 1 } });
  act(() => void zone().dispatchEvent(e));
};
const lacher = (ou: keyof typeof OU) => {
  main('pointerdown', ou);
  main('pointerup', ou);
  const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
  act(() => void zone().querySelector('button')!.dispatchEvent(e));
};
const ouvrirLaPorte = async (questions = PORTE) => {
  render(<Ecran avantTest={false} questions={questions} />);
  fireEvent.click(page(COPY['visionnage.declarer']));
  await passe(600);
};
const porteDit =
  (reussie: boolean, etapeFaite = reussie) =>
  async () => ({
    ok: true,
    reussie,
    etapeFaite,
    porte: { itemId: 't-7', reussie, ancre: { videoId: '1', debutMs: 355_780 } },
  });

describe('les questions avant la video, dans la salle', () => {
  it('« Commencer » ouvre la salle ; chaque reponse part une fois, son rang de la banque, puis la suivante', async () => {
    render(<Ecran />);
    expect(salle()).toBeNull();
    expect(screen.queryByText(/Question fictive 1/)).toBeNull();
    expect(screen.queryByText('Question 1 sur 2')).toBeNull();
    fireEvent.click(page(COPY['entree.commencer']));
    await passe(600);
    expect(salle()!.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement!.textContent).toContain('Question 1 sur 2');
    fireEvent.click(dans('Option 1c'));
    // A second touch while the first one lands: nothing more leaves.
    fireEvent.click(dans('Option 1a'));
    await passe(1600);
    expect(serveur.avant).toEqual([
      { module: M, itemId: 't-1', enonceVu: '1'.repeat(64), choix: 2 },
    ]);
    expect(document.activeElement!.textContent).toContain('Question 2 sur 2');
    await deposer('Option 2a');
    expect(serveur.avant).toHaveLength(2);
    // The screen opens on the video, and says what was kept.
    expect(la().getByRole('heading').textContent).toBe("C'est noté.");
    expect(dans(COPY['lecteur.regarder'])).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('rien garde par le serveur : la salle passe a la video sans jamais dire que c est note', async () => {
    serveur.repondAvant = async () => {
      throw new TypeError('Failed to fetch');
    };
    render(<Ecran />);
    fireEvent.click(page(COPY['entree.commencer']));
    await passe(600);
    await deposer('Option 1a');
    await deposer('Option 2a');
    expect(document.body.textContent).not.toContain("C'est noté");
    expect(la().getByRole('heading').textContent).toBe('Vidéo du module 1');
  });

  it('« Passer » : rien ne part, la video est la ; la croix rend la page, et la suite l attend', async () => {
    render(<Ecran />);
    fireEvent.click(page(COPY['entree.commencer']));
    await passe(600);
    await deposer('Option 1a');
    fermer();
    expect(salle()).toBeNull();
    expect(screen.getByText('Question 2 sur 2')).toBeTruthy();
    fireEvent.click(page(COPY['etape.continuer']));
    await passe(600);
    fireEvent.click(dans(COPY['avant-test.passer']));
    expect(serveur.avant).toHaveLength(1);
    expect(dans(COPY['lecteur.regarder'])).toBeTruthy();
    fermer();
    expect(screen.queryByText(COPY['avant-test.titre'])).toBeNull();
  });

  it('page relue apres deux reponses, le serveur ne rend que le reste : « Question 3 sur 4 » et « Continuer » l attendent', async () => {
    render(
      <LecteurDuModule videos={[VIDEO]} numero={1} avantTest>
        <AvantTest module={M} avantTest={{ ...avant(3, 4), total: 4 }} />
      </LecteurDuModule>,
    );
    expect(screen.getByText('Question 3 sur 4')).toBeTruthy();
    expect(screen.queryByRole('button', { name: COPY['entree.commencer'] })).toBeNull();
    fireEvent.click(page(COPY['etape.continuer']));
    await passe(600);
    expect(document.activeElement!.textContent).toMatch(/^Question 3 sur 4\..*Question fictive 3/);
  });

  it('une reponse du serveur qui revient apres la croix ne rouvre jamais la salle', async () => {
    let repondre: (x: unknown) => void = () => undefined;
    render(<Ecran />);
    fireEvent.click(page(COPY['entree.commencer']));
    await passe(600);
    await deposer('Option 1a');
    // The last one: its answer is what opens the video.
    serveur.repondAvant = () => new Promise((f) => (repondre = f));
    fireEvent.click(dans('Option 2a'));
    await passe(200);
    fermer();
    await act(async () => repondre({ ok: true }));
    await passe(3000);
    expect(salle()).toBeNull();
    expect(serveur.avant).toHaveLength(2);
    expect(screen.getByText(COPY['avant-test.fin'])).toBeTruthy();
  });

  it('un module sans video : apres la derniere reponse, ou « Passer », la page revient, sans ecran vide', async () => {
    for (const passer of [false, true]) {
      render(<Ecran videos={[]} porte={false} />);
      fireEvent.click(page(COPY['entree.commencer']));
      await passe(600);
      expect(salle()!.getAttribute('aria-label')).toBe(COPY['avant-test.titre']);
      if (passer) fireEvent.click(dans(COPY['avant-test.passer']));
      else {
        await deposer('Option 1a');
        await deposer('Option 2a');
        expect(screen.getByText(COPY['avant-test.fin'])).toBeTruthy();
      }
      expect(salle()).toBeNull();
      cleanup();
    }
  });

  it('les questions repondues dans un autre onglet pendant que la salle est la : elle passe a la video', async () => {
    const { rerender } = render(<Ecran />);
    fireEvent.click(page(COPY['entree.commencer']));
    await passe(600);
    rerender(<Ecran avantTest={false} />);
    expect(dans(COPY['lecteur.regarder'])).toBeTruthy();
  });

  it('le mot « stop » est dit une fois, a la premiere question du premier module qui l emploie', async () => {
    const avecStop = (n: number) => ({
      item: { ...item(n), enonce: `Ton stop est touche. Question fictive ${n} ?` },
      enonceVu: 'a'.repeat(64),
      n,
    });
    const poser = async (module: 'independance-education' | 'parametres-tradingview') => {
      render(
        <LecteurDuModule videos={[VIDEO]} numero={1}>
          <AvantTest module={module} avantTest={{ total: 2, questions: [1, 2].map(avecStop) }} />
        </LecteurDuModule>,
      );
      fireEvent.click(page(COPY['entree.commencer']));
      await passe(600);
      const premiere = salle()!.textContent!.includes(COPY['avant-test.mot.stop']);
      await deposer('Option 1a');
      const seconde = salle()!.textContent!.includes(COPY['avant-test.mot.stop']);
      cleanup();
      return [premiere, seconde];
    };
    expect(await poser(M)).toEqual([true, false]);
    expect(await poser('parametres-tradingview')).toEqual([false, false]);
  });
});

describe('la video, dans la salle', () => {
  it('la croix et Echap rendent la page, le focus a son bouton ; la couverture se repose pendant ce temps', async () => {
    render(<Ecran avantTest={false} />);
    for (const quitter of [fermer, () => fireEvent.keyDown(window, { key: 'Escape' })]) {
      const bouton = page(COPY['lecteur.regarder']);
      bouton.focus();
      fireEvent.click(bouton);
      expect(document.activeElement!.tagName).toBe('IFRAME');
      expect(screen.queryByText('couverture fictive')).toBeNull();
      quitter();
      expect([salle(), document.querySelector('iframe')]).toEqual([null, null]);
      expect(document.activeElement).toBe(page(COPY['lecteur.regarder']));
      expect(screen.getByText('couverture fictive')).toBeTruthy();
    }
  });

  it('suivi : la minute ou il s arrete est offerte aussitot, et la video y reprend', async () => {
    render(<Ecran avantTest={false} />);
    fireEvent.click(page(COPY['lecteur.regarder']));
    dire('ready');
    dire('timeupdate', 452);
    fermer();
    expect(document.body.textContent).toContain('Reprise à 7 min');
    fireEvent.click(page(COPY['lecteur.regarder']));
    const poste = vi.spyOn(fenetre(), 'postMessage').mockImplementation(() => undefined);
    dire('ready');
    expect(poste).toHaveBeenLastCalledWith({ method: 'setCurrentTime', value: 452 }, ORIGINE);
  });

  it('suivi refuse : aucun message a Vimeo, aucune minute gardee, aucune question venue seule', async () => {
    render(<Ecran avantTest={false} videos={[{ ...VIDEO, suivi: 0 }]} />);
    fireEvent.click(page(COPY['lecteur.regarder']));
    const poste = vi.spyOn(fenetre(), 'postMessage').mockImplementation(() => undefined);
    dire('ready');
    dire('timeupdate', 452);
    dire('ended', 1140);
    await passe(5000);
    expect(poste).not.toHaveBeenCalled();
    expect(document.querySelector('iframe')).not.toBeNull();
    fermer();
    expect(document.body.textContent).not.toContain('Reprise');
  });

  /** Not followed: his player alone knows his minute. It answers « where are you » with its method and its value. */
  const nonSuivi = () => {
    render(<Ecran avantTest={false} videos={[{ ...VIDEO, suivi: 0 }]} />);
    page(COPY['lecteur.regarder']).focus();
    fireEvent.click(page(COPY['lecteur.regarder']));
    const cadre = document.querySelector('iframe')!;
    const poste = vi.spyOn(fenetre(), 'postMessage').mockImplementation(() => undefined);
    const ordres = () => poste.mock.calls.splice(0).map(([m]) => (m as { method: string }).method);
    return { cadre, ordres };
  };
  /** The very one, never one that looks like it (`toEqual` takes two frames of the same address for equal). */
  const memeCadre = (cadre: Element) => document.querySelector('iframe') === cadre;
  const estA = (value: number) =>
    act(() => {
      const data = { method: 'getCurrentTime', value };
      window.dispatchEvent(
        new MessageEvent('message', { data, origin: ORIGINE, source: fenetre() }),
      );
    });

  it('suivi refuse : quittee par tous ses chemins, la video attend en pause dans le meme cadre, puis reprend la', async () => {
    const envois = vi.fn(async () => ({ ok: true, status: 204 }));
    vi.stubGlobal('fetch', envois);
    const { cadre, ordres } = nonSuivi();
    const echap = () => fireEvent.keyDown(window, { key: 'Escape' });
    const vue = () => fireEvent.click(dans(COPY['visionnage.declarer']));
    for (const [quitter, revenir] of [
      [fermer, () => fireEvent.click(page(COPY['lecteur.regarder']))],
      [echap, () => fireEvent.click(page(COPY['lecteur.regarder']))],
      [vue, () => fireEvent.click(dans(COPY['lecteur.revoir']))],
    ] as const) {
      expect(ordres()).toEqual([]);
      expect(document.activeElement).toBe(cadre);
      quitter();
      expect(ordres()).toEqual(['pause', 'getCurrentTime']);
      estA(452);
      await passe(5000);
      // Hidden, out of reach, and still the very same frame.
      expect([memeCadre(cadre), cadre.closest('[hidden]') !== null]).toEqual([true, true]);
      if (quitter === vue) expect(la().getByText(/Question fictive 7/)).toBeTruthy();
      else {
        expect(salle()).toBeNull();
        expect(document.activeElement).toBe(page(COPY['lecteur.regarder']));
        expect(screen.getByText('couverture fictive')).toBeTruthy();
      }
      revenir();
      expect([memeCadre(cadre), cadre.closest('[hidden]')]).toEqual([true, null]);
      expect(ordres()).toEqual(['play']);
    }
    // Nothing of it is said nor sent.
    expect(document.body.textContent).not.toContain('Reprise');
    expect(envois).not.toHaveBeenCalled();
  });

  it('suivi refuse, quittee avant que rien n ait joue : le cadre s en va, rien ne part derriere la page', async () => {
    for (const reponse of [null, 0]) {
      nonSuivi();
      fermer();
      if (reponse !== null) estA(reponse);
      await passe(900);
      expect(document.querySelector('iframe')).not.toBeNull();
      await passe(200);
      expect([document.querySelector('iframe'), document.querySelector('.fx-av')]).toEqual([
        null,
        null,
      ]);
      // The next touch puts a new one.
      fireEvent.click(page(COPY['lecteur.regarder']));
      expect(document.querySelector('iframe')).not.toBeNull();
      cleanup();
    }
  });

  it('suivi refuse, revenu avant la reponse du lecteur : le cadre reste sous ses yeux', async () => {
    const { cadre } = nonSuivi();
    fermer();
    await passe(500);
    fireEvent.click(page(COPY['lecteur.regarder']));
    await passe(5000);
    expect([memeCadre(cadre), cadre.closest('[hidden]')]).toEqual([true, null]);
  });

  it('a sa fin, la question vient seule, un instant plus tard ; sans porte a ouvrir, rien ne bouge', async () => {
    const { rerender } = render(<Ecran avantTest={false} />);
    fireEvent.click(page(COPY['lecteur.regarder']));
    dire('ready');
    dire('ended', 1140);
    expect(la().queryByText(/Question fictive 7/)).toBeNull();
    await passe(1500);
    expect(la().getByText(/Question fictive 7/)).toBeTruthy();
    fermer();
    rerender(<Ecran avantTest={false} porte={false} />);
    fireEvent.click(page(COPY['lecteur.regarder']));
    dire('ended', 1140);
    await passe(5000);
    expect(document.querySelector('iframe')).not.toBeNull();
  });

  it('partie avant la fin de l attente : la question ne le rattrape pas', async () => {
    render(<Ecran avantTest={false} />);
    fireEvent.click(page(COPY['lecteur.regarder']));
    dire('ended', 1140);
    fermer();
    await passe(5000);
    expect(salle()).toBeNull();
  });

  it('deux parties : la question ne vient seule qu apres celle qu elle valide', async () => {
    const deux = [VIDEO, { ...VIDEO, vimeoId: DEUX, cleVideo: 'm.video.2' }];
    render(<Ecran avantTest={false} videos={deux} />);
    const partie = (i: number) => COPY['lecteur.regarder-partie'].replace('{i}', String(i));
    fireEvent.click(page(partie(1)));
    fermer();
    fireEvent.click(page(partie(2)));
    dire('ended', 1140);
    await passe(5000);
    expect(document.querySelector('iframe')!.src).toContain(DEUX);
  });
});

describe('la question de la video, dans la salle', () => {
  it('sa main prend une reponse, puis la lumiere : un seul envoi, apres le temps de la reprendre', async () => {
    await ouvrirLaPorte();
    await prendre('Option 7b');
    expect(document.activeElement!.textContent).toBe(COPY['certitude.question']);
    main('pointerdown', 'devine');
    main('pointermove', 'plutot');
    expect(zone().querySelector('[data-vif]')!.textContent).toBe(COPY['certitude.plutot']);
    main('pointerup', 'plutot');
    await passe(ATTENTE_REPRISE_MS - 300);
    expect(serveur.porte).toHaveLength(0);
    // Taken back in time, and held as long as he likes: nothing leaves under his finger.
    main('pointerdown', 'devine');
    await passe(4000);
    expect(serveur.porte).toHaveLength(0);
    // Only the last word leaves, once ; the click that follows the hand sends nothing by itself.
    lacher('certain');
    expect(serveur.porte).toHaveLength(0);
    await passe(ATTENTE_REPRISE_MS + 100);
    await passe(2000);
    expect(serveur.porte.map((e) => [e.question['choix'], e.question['certitude']])).toEqual([
      [1, 'certain'],
    ]);
  });

  it('un geste interrompu par le systeme ne dit rien ; le clavier, lui, envoie tout de suite', async () => {
    await ouvrirLaPorte();
    await prendre('Option 7a');
    main('pointerdown', 'certain');
    main('pointercancel', 'certain');
    await passe(4000);
    expect(serveur.porte).toHaveLength(0);
    fireEvent.click(dans(COPY['certitude.devine']));
    expect(serveur.porte.map((e) => e.question['certitude'])).toEqual(['devine']);
  });

  it('une reponse cochee sans la main (clavier, lecteur d ecran) : « Continuer » apparait, rien ne part seul', async () => {
    await ouvrirLaPorte();
    expect(la().queryByRole('button', { name: COPY['etape.continuer'] })).toBeNull();
    fireEvent.click(la().getByLabelText('Option 7b'));
    await passe(3000);
    expect(la().getByText(/Question fictive 7/)).toBeTruthy();
    fireEvent.click(dans(COPY['etape.continuer']));
    expect(dans(COPY['certitude.certain'])).toBeTruthy();
    // One step back keeps his answer, and another one can take its place.
    fireEvent.click(dans(/^Revenir à/));
    expect((la().getByLabelText('Option 7b') as HTMLInputElement).checked).toBe(true);
  });

  it('manquee : la minute d abord, jamais la bonne reponse ; la question suivante ne compte qu une fois montree', async () => {
    serveur.repondPorte = porteDit(false);
    await ouvrirLaPorte();
    await prendre('Option 7a');
    fireEvent.click(dans(COPY['certitude.certain']));
    await passe(50);
    const dit = salle()!.textContent!;
    expect(dit).toContain(COPY['certitude.apres.certain-faux']);
    expect(dit).not.toMatch(/Option [78]/);
    expect(serveur.jetons).toEqual(['t-7']);
    // The passage: the player opens at its second, and the question asked next is the next one.
    fireEvent.click(dans('À revoir dans la vidéo, à 5:55'));
    expect(document.querySelector('iframe')!.src).toContain('#t=355s');
    expect(serveur.jetons).toEqual(['t-7']);
    fireEvent.click(dans(COPY['visionnage.declarer']));
    await passe(50);
    expect(la().getByText(/Question fictive 8/)).toBeTruthy();
    expect(serveur.jetons).toEqual(['t-7', 't-8']);
  });

  it('la croix pendant l envoi, puis une reponse fausse : rouverte, la salle dit d abord la minute', async () => {
    let repondre: () => void = () => undefined;
    serveur.repondPorte = () =>
      new Promise((f) => (repondre = () => void porteDit(false)().then(f)));
    await ouvrirLaPorte();
    await prendre('Option 7a');
    fireEvent.click(dans(COPY['certitude.certain']));
    fermer();
    await act(async () => repondre());
    await passe(50);
    expect(salle()).toBeNull();
    fireEvent.click(page(COPY['visionnage.declarer']));
    await passe(50);
    expect(dans('À revoir dans la vidéo, à 5:55')).toBeTruthy();
    fireEvent.click(dans(COPY['carte.question.reessayer']));
    expect(la().getByText(/Question fictive 8/)).toBeTruthy();
  });

  it('un envoi perdu : « Réessayer » renvoie les memes cles et la meme certitude', async () => {
    serveur.repondPorte = async () => {
      throw new TypeError('Failed to fetch');
    };
    await ouvrirLaPorte();
    await prendre('Option 7b');
    fireEvent.click(dans(COPY['certitude.plutot']));
    await passe(50);
    fireEvent.click(dans(COPY['carte.question.reessayer']));
    await passe(50);
    const [a, b] = serveur.porte;
    expect(serveur.porte).toHaveLength(2);
    expect([b!.declaration, b!.question['attemptKey'], b!.question['certitude']]).toEqual([
      a!.declaration,
      a!.question['attemptKey'],
      'plutot',
    ]);
  });

  it('un envoi perdu, puis une autre reponse : l echec et « Réessayer » s effacent, la neuve part avec sa certitude', async () => {
    serveur.repondPorte = async () => {
      throw new TypeError('Failed to fetch');
    };
    await ouvrirLaPorte();
    await prendre('Option 7b');
    fireEvent.click(dans(COPY['certitude.plutot']));
    await passe(50);
    expect(dans(COPY['carte.question.reessayer'])).toBeTruthy();
    fireEvent.click(dans(/^Revenir à/));
    await prendre('Option 7a');
    expect(la().queryByRole('button', { name: COPY['carte.question.reessayer'] })).toBeNull();
    expect(la().getByRole('status').textContent).toBe('');
    fireEvent.click(dans(COPY['certitude.certain']));
    await passe(50);
    const [a, b] = serveur.porte;
    expect([b!.question['choix'], b!.question['certitude']]).toEqual([0, 'certain']);
    expect(b!.question['attemptKey']).not.toBe(a!.question['attemptKey']);
    // Lost too: its own retry carries its own certitude.
    fireEvent.click(dans(COPY['carte.question.reessayer']));
    await passe(50);
    expect(serveur.porte[2]!.question).toMatchObject({
      attemptKey: b!.question['attemptKey'],
      certitude: 'certain',
    });
  });

  it('l image de la question manque : rien ne part, elle revient sous ses yeux, jamais un « Réessayer » sans certitude', async () => {
    const image = {
      src: '/captures/fictive.webp',
      largeur: 800,
      hauteur: 450,
      legende: 'Capture fictive.',
    };
    await ouvrirLaPorte([{ ...PORTE[0]!, image }]);
    await prendre('Option 7b');
    fireEvent.click(dans(COPY['certitude.plutot']));
    await passe(50);
    expect(serveur.porte).toHaveLength(0);
    expect(la().getByText(COPY['seance.erreur'])).toBeTruthy();
    expect(la().queryByRole('button', { name: COPY['carte.question.reessayer'] })).toBeNull();
    const vue = salle()!.querySelector('img')!;
    expect(vue.closest('[hidden]')).toBeNull();
    // It arrives: his answer goes, how sure he is with it.
    Object.defineProperties(vue, { complete: { value: true }, naturalWidth: { value: 800 } });
    await prendre('Option 7b');
    // Nothing had left: nothing to send again, only how sure he is to say.
    expect(la().queryByRole('button', { name: COPY['carte.question.reessayer'] })).toBeNull();
    fireEvent.click(dans(COPY['certitude.plutot']));
    await passe(50);
    expect(serveur.porte.map((e) => e.question['certitude'])).toEqual(['plutot']);
  });

  it('validee : « Continuer » rafraichit, la salle reste tant que la page sert la porte, puis rend la page', async () => {
    serveur.repondPorte = porteDit(true);
    const { rerender } = render(<Ecran avantTest={false} />);
    fireEvent.click(page(COPY['visionnage.declarer']));
    await passe(600);
    await prendre('Option 7b');
    fireEvent.click(dans(COPY['certitude.certain']));
    await passe(50);
    expect(la().getByRole('status').textContent).toBe(COPY['visionnage.reussie']);
    // The page already serves the next step: his message stays under his eyes.
    rerender(<Ecran avantTest={false} porte={false} />);
    expect(salle()).not.toBeNull();
    fireEvent.click(dans(COPY['etape.continuer']));
    expect(serveur.refresh).toHaveBeenCalledTimes(1);
    expect(salle()).toBeNull();
    expect(document.activeElement!.tagName).toBe('H1');
  });
});

describe('la feuille de la salle', () => {
  const css = readFileSync(
    path.join(import.meta.dirname, '..', '..', 'app', '(pedagogie)', 'formation-avant.css'),
    'utf8',
  ).replace(/\s+/g, ' ');
  it('l aide de crise deja a l ecran reste au-dessus de la salle, qui prend le reste', () => {
    const aide = /html:has\(\[data-formation\] \.fx-av\[data-prise\]\) \[data-formation\] \.fx-aide \{([^}]*)\}/.exec(css)![1]!; // prettier-ignore
    expect(aide).toMatch(/position: fixed/);
    expect(aide).toMatch(/visibility: visible/);
    const haut = /height: (\d+vh)/.exec(aide)![1]!;
    expect(css).toContain(
      `html:has([data-formation] .fx-aide) [data-formation] .fx-av[data-prise] { inset: ${haut} 0 0; }`,
    );
  });
  it('un lecteur qui attend, ou la salle fermee sur lui, ne se voit pas', () => {
    expect(css).toContain('[data-formation] :is(.fx-av, .fx-av-cinema)[hidden] { display: none; }');
  });
  it('mouvement reduit : aucune entree animee', () => {
    // Every animation of the sheet lives in a block that only plays when he accepts motion.
    const hors = css.split('@media (prefers-reduced-motion: no-preference) {').map((bloc, i) => {
      if (i === 0) return bloc;
      let ouverts = 1;
      const fin = [...bloc].findIndex((c) => (ouverts += c === '{' ? 1 : c === '}' ? -1 : 0) === 0);
      return bloc.slice(fin);
    });
    expect(css).toContain('animation: fx-av-entre');
    expect(hors.join(' ')).not.toMatch(/animation: fx-av/);
  });
});
