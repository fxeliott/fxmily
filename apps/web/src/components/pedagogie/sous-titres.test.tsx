// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { adresseSousTitres } from '@/lib/pedagogie/sous-titres-vue';

import { AfficheVideo, BoutonRegarder, LecteurDuModule } from './affiche-video';

// The player is a fake frame (jsdom never loads Vimeo): its messages keep their real shapes. Fictive words only.
const ORIGINE = 'https://player.vimeo.com';
const VIDEO = { vimeoId: '300000007', duree: '19 min', cleVideo: 'm.video.1' };
const SERVIS = {
  lignes: [
    { debutMs: 1000, finMs: 3000, texte: 'Une phrase fictive,\nsur deux lignes.' },
    { debutMs: 3000, finMs: 5000, texte: 'Une autre phrase.' },
    { debutMs: 20_000, finMs: 22_000, texte: 'La suite.' },
  ],
  retires: [{ debutMs: 6000, finMs: 19_000 }],
};
const demandes = vi.fn(
  async (_adresse: string, _init?: RequestInit): Promise<Response> => Response.json(SERVIS),
);

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal('fetch', demandes);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  demandes.mockClear();
});

type Geste = 'sous-titres.bouton' | 'sous-titres.paroles';
async function lancer(suivi: 0 | 1 = 0) {
  await act(async () => {
    render(
      <LecteurDuModule videos={[{ ...VIDEO, suivi }]} numero={1}>
        <AfficheVideo couverture={null} />
        <BoutonRegarder />
      </LecteurDuModule>,
    );
  });
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: COPY['lecteur.regarder'] }).at(-1)!);
  });
  const fenetre = document.querySelector('iframe')!.contentWindow!;
  const poste = vi.spyOn(fenetre, 'postMessage').mockImplementation(() => undefined);
  return { fenetre, poste };
}
const bouton = (cle: Geste) => screen.getByRole('button', { name: COPY[cle] });
const allume = () => bouton('sous-titres.bouton').getAttribute('aria-pressed');
const toucher = (cle: Geste) =>
  act(async () => {
    fireEvent.click(bouton(cle));
  });
const temps = (source: Window, seconds: number, origin = ORIGINE) =>
  act(() => {
    const data = { event: 'timeupdate', data: { seconds } };
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  });
/** The player's answer to « where are you » : its method and its value, no event. */
const repondre = (source: Window, seconds: unknown, origin = ORIGINE) =>
  act(() => {
    const data = { method: 'getCurrentTime', value: seconds };
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  });
const OU = [{ method: 'getCurrentTime', value: undefined }, ORIGINE] as const;
const ligne = () => document.querySelector('.fx-st-ligne > p:not(.fx-st-cale)')?.textContent;
const demandees = () =>
  demandes.mock.calls.filter(([a]) => a === adresseSousTitres(VIDEO.vimeoId)).length;

describe('sous-titres : a sa demande, sous l image', () => {
  it('rien avant son geste : ni demande, ni message au lecteur, ni texte', async () => {
    const { fenetre, poste } = await lancer();
    temps(fenetre, 2);
    expect(demandes).not.toHaveBeenCalled();
    expect(poste).not.toHaveBeenCalled();
    expect(ligne()).toBeUndefined();
    expect(allume()).toBe('false');
  });

  it('la ligne suit le lecteur, se tait entre deux, et dit le passage sorti du cours', async () => {
    const { fenetre } = await lancer();
    await toucher('sous-titres.bouton');
    expect(ligne()).toBe(COPY['sous-titres.plein-ecran']);
    temps(fenetre, 1.2);
    expect(ligne()).toBe(SERVIS.lignes[0]!.texte);
    temps(fenetre, 3);
    expect(ligne()).toBe(SERVIS.lignes[1]!.texte);
    temps(fenetre, 5.5);
    expect(ligne()).toBe('');
    temps(fenetre, 12);
    expect(ligne()).toBe(COPY['sous-titres.retire']);
    temps(fenetre, 20.1, 'https://ailleurs.exemple.invalid');
    expect(ligne()).toBe(COPY['sous-titres.retire']);
    expect(demandees()).toBe(1);
  });

  it('jamais dans le cadre du lecteur, jamais une region que le lecteur d ecran annonce', async () => {
    const { fenetre } = await lancer();
    await toucher('sous-titres.bouton');
    temps(fenetre, 1.2);
    const boite = document.querySelector('.fx-st-ligne')!;
    expect(boite.closest('.fx-affiche-lecteur')).toBeNull();
    expect(boite.closest('[aria-live], [role=status], [role=alert]')).toBeNull();
    expect(document.querySelectorAll('.fx-st-cale:not([aria-hidden=true])')).toHaveLength(0);
  });

  it('non suivi : son geste demande l horloge au lecteur seul, eteindre la rend, et rien ne part a l app', async () => {
    const { fenetre, poste } = await lancer(0);
    const dits = () => poste.mock.calls.map(([d, o]) => [d, o] as unknown);
    const attendus = (method: string) =>
      ['timeupdate', 'seeked'].map((value) => [{ method, value }, ORIGINE]);
    await toucher('sous-titres.bouton');
    expect(dits()).toEqual(attendus('addEventListener'));
    temps(fenetre, 1.2);
    await toucher('sous-titres.bouton');
    expect(dits().slice(2)).toEqual(attendus('removeEventListener'));
    expect(demandes.mock.calls.map(([a, i]) => [a, i?.method, i?.body])).toEqual([
      [adresseSousTitres(VIDEO.vimeoId), undefined, undefined],
    ]);
  });

  it('suivi : la mesure a deja demande l horloge, rien n est demande deux fois ni retire', async () => {
    const { poste } = await lancer(1);
    await toucher('sous-titres.bouton');
    await toucher('sous-titres.bouton');
    expect(poste).not.toHaveBeenCalled();
  });

  it('garde sur cet appareil : la video suivante les montre sans un geste ; eteints, rien ne reste', async () => {
    await lancer();
    await toucher('sous-titres.bouton');
    cleanup();
    await lancer();
    expect(allume()).toBe('true');
    expect(demandees()).toBe(2);
    await toucher('sous-titres.bouton');
    expect(window.localStorage).toHaveLength(0);
  });

  it('un navigateur qui ne garde rien : la touche marche quand meme', async () => {
    const refus = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('refus');
    });
    await lancer();
    await toucher('sous-titres.bouton');
    expect(allume()).toBe('true');
    refus.mockRestore();
  });

  it('pas encore de sous-titres : dit', async () => {
    demandes.mockResolvedValueOnce(new Response('Not found', { status: 404 }));
    await lancer();
    await toucher('sous-titres.bouton');
    expect(screen.getByRole('status').textContent).toBe(COPY['sous-titres.absents']);
  });

  it('une panne est dite, et sa touche suivante redemande sans les eteindre', async () => {
    demandes.mockResolvedValueOnce(new Response('x', { status: 503 }));
    await lancer();
    await toucher('sous-titres.bouton');
    expect(screen.getByRole('status').textContent).toBe(COPY['sous-titres.erreur']);
    await toucher('sous-titres.bouton');
    expect(allume()).toBe('true');
    expect(demandees()).toBe(2);
    expect(ligne()).toBe(COPY['sous-titres.plein-ecran']);
  });

  it('une panne venue des paroles se reprend aussi par la touche des sous-titres', async () => {
    demandes.mockResolvedValueOnce(new Response('x', { status: 503 }));
    await lancer();
    await toucher('sous-titres.paroles');
    await toucher('sous-titres.bouton');
    expect(demandees()).toBe(2);
    expect(allume()).toBe('true');
    expect(screen.getByRole('list', { name: COPY['sous-titres.liste'] })).toBeTruthy();
  });
});

describe('les paroles : le meme texte en entier', () => {
  /** jsdom lays nothing out: each entry stands at 100 px per rank. */
  const poser = () =>
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.tagName === 'LI' ? [...this.parentElement!.children].indexOf(this) * 100 : 0;
    });
  const liste = () => screen.getByRole('list', { name: COPY['sous-titres.liste'] });
  const arret = () =>
    [...liste().querySelectorAll<HTMLButtonElement>('button')]
      .filter((b) => b.tabIndex === 0)
      .map((b) => b.textContent);

  it('ouvertes dans le passage sorti du cours : le clavier s arrete a la premiere phrase apres lui', async () => {
    const haut = poser();
    const { fenetre } = await lancer();
    await toucher('sous-titres.bouton');
    temps(fenetre, 12);
    await toucher('sous-titres.paroles');
    expect(arret()).toEqual(['0:20La suite.']);
    expect(liste().scrollTop).toBe(200);
    haut.mockRestore();
  });

  it('un passage sorti qui finit la video : l arret est la derniere phrase avant lui', async () => {
    const fin = { lignes: SERVIS.lignes.slice(0, 2), retires: SERVIS.retires };
    demandes.mockResolvedValueOnce(Response.json(fin));
    const { fenetre } = await lancer();
    await toucher('sous-titres.bouton');
    temps(fenetre, 12);
    await toucher('sous-titres.paroles');
    expect(arret()).toEqual(['0:03Une autre phrase.']);
  });

  it('en pause : sa touche demande au lecteur ou il en est, et la liste s y pose, une seule fois', async () => {
    const haut = poser();
    for (const suivi of [0, 1] as const) {
      const { fenetre, poste } = await lancer(suivi);
      await toucher('sous-titres.paroles');
      expect(poste.mock.calls.filter(([d]) => d.method === 'getCurrentTime')).toEqual([OU]);
      expect([arret(), liste().scrollTop]).toEqual([
        ['0:01Une phrase fictive, sur deux lignes.'],
        0,
      ]);
      repondre(fenetre, 20.5, 'https://ailleurs.exemple.invalid');
      repondre(fenetre, 'x');
      expect(liste().scrollTop).toBe(0);
      repondre(fenetre, 20.5);
      expect([arret(), liste().scrollTop]).toEqual([['0:20La suite.'], 300]);
      temps(fenetre, 1.2);
      expect([arret(), liste().scrollTop]).toEqual([['0:20La suite.'], 300]);
      cleanup();
    }
    haut.mockRestore();
  });

  it('l endroit connu avant le texte, et entre deux phrases : la derniere dite', async () => {
    const haut = poser();
    let rendre!: (r: Response) => void;
    demandes.mockReturnValueOnce(new Promise<Response>((r) => (rendre = r)));
    const { fenetre } = await lancer();
    await toucher('sous-titres.paroles');
    repondre(fenetre, 5.5);
    await act(async () => rendre(Response.json(SERVIS)));
    expect([arret(), liste().scrollTop]).toEqual([['0:03Une autre phrase.'], 100]);
    haut.mockRestore();
  });

  it('il a deja pris la liste en main : l endroit qui arrive tard ne la bouge pas', async () => {
    const haut = poser();
    for (const prendre of [
      () => fireEvent.wheel(liste()),
      () => fireEvent.pointerDown(liste()),
      () => act(() => liste().querySelectorAll('button')[1]!.focus()),
    ]) {
      const { fenetre } = await lancer();
      await toucher('sous-titres.paroles');
      prendre();
      repondre(fenetre, 20.5);
      expect(liste().scrollTop).toBe(0);
      cleanup();
    }
    haut.mockRestore();
  });

  it('refermees puis rouvertes : l ancien endroit ne sert plus, il est redemande', async () => {
    const haut = poser();
    const { fenetre, poste } = await lancer(1);
    await toucher('sous-titres.paroles');
    repondre(fenetre, 20.5);
    await toucher('sous-titres.paroles');
    await toucher('sous-titres.paroles');
    expect(liste().scrollTop).toBe(0);
    expect(poste).toHaveBeenCalledTimes(2);
    repondre(fenetre, 3.1);
    expect([arret(), liste().scrollTop]).toEqual([['0:03Une autre phrase.'], 100]);
    haut.mockRestore();
  });

  it('chaque phrase mene le lecteur a sa minute, et le passage sorti du cours est dit a sa place', async () => {
    const { poste } = await lancer(1);
    await toucher('sous-titres.paroles');
    poste.mockClear();
    expect([...liste().children].map((x) => x.textContent)).toEqual([
      '0:01Une phrase fictive, sur deux lignes.',
      '0:03Une autre phrase.',
      COPY['sous-titres.retire-de'].replace('{a}', '0:06').replace('{b}', '0:19'),
      '0:20La suite.',
    ]);
    const suite = () => screen.getByRole('button', { name: /La suite/ });
    fireEvent.click(suite());
    expect(poste.mock.calls.map(([d]) => d as unknown)).toEqual([
      { method: 'setCurrentTime', value: 20 },
      { method: 'play', value: undefined },
    ]);
    expect(suite().getAttribute('aria-current')).toBe('true');
  });

  it('au clavier, un seul arret : les fleches passent d une phrase a l autre, sans sortir', async () => {
    await lancer();
    await toucher('sous-titres.paroles');
    const boutons = () => [
      ...document.querySelectorAll<HTMLButtonElement>('.fx-st-paroles button'),
    ];
    const arrets = () => boutons().filter((b) => b.tabIndex === 0);
    expect(arrets()).toEqual([boutons()[0]]);
    boutons()[0]!.focus();
    const pas = [
      ['ArrowDown', 1],
      ['ArrowDown', 2],
      ['ArrowDown', 2],
      ['Home', 0],
      ['ArrowUp', 0],
      ['End', 2],
    ] as const;
    for (const [key, i] of pas) {
      fireEvent.keyDown(document.activeElement!, { key });
      const ici = boutons().indexOf(document.activeElement as HTMLButtonElement);
      expect([key, ici]).toEqual([key, i]);
      expect(arrets()).toEqual([boutons()[i]]);
    }
  });
});
