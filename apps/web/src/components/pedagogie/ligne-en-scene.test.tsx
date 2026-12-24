// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { lieu, monter } = vi.hoisted(() => {
  const lieu = {
    vue: vi.fn(),
    pose: vi.fn(),
    choisis: vi.fn(),
    proche: vi.fn((_x: number) => 0),
    suis: vi.fn(),
    detruis: vi.fn(),
  };
  return { lieu, monter: vi.fn((..._a: unknown[]) => lieu as typeof lieu | null) };
});
vi.mock('@/components/pedagogie/scene/lieu-de-la-ligne', () => ({ monterLeLieu: monter }));

import type { Arret } from '@/lib/pedagogie/ligne-du-parcours';

import { DoigtSurLaLigne, LigneEnScene, MotsDuPoint, useRevisionRendue } from './ligne-en-scene';

const arret = (cle: string, etat: Arret['etat'], o: Partial<Arret> = {}): Arret => ({
  cle,
  etat,
  petit: false,
  nom: `nom ${cle}`,
  titre: `titre ${cle}`,
  dit: `dit ${cle}`,
  lien: null,
  ...o,
});
const ARRETS = [
  arret('a', 'faite', { lien: { href: '/relire', mot: 'Relire la carte' } }),
  arret('b', 'ici'),
  arret('c', 'fermee'),
];
const Page = ({ arrets = ARRETS }: { arrets?: readonly Arret[] }) => (
  <LigneEnScene vue="module" vues={{ 'ton-parcours': 'parcours' }} arrets={arrets}>
    <div data-ligne-vue="">
      <DoigtSurLaLigne />
      <h1 id="titre" tabIndex={-1}>
        Titre
      </h1>
      <MotsDuPoint>
        <p>Les mots de la page</p>
      </MotsDuPoint>
    </div>
    <section id="ton-parcours" tabIndex={-1} data-ligne-vue="">
      <a href="#titre">Retour</a>
      <details>
        <summary>Un module</summary>
      </details>
    </section>
  </LigneEnScene>
);
const ligne = () => screen.getByRole('slider');
const valeur = () => ligne().getAttribute('aria-valuenow');
/** The address changes as a link of the page changes it. */
const vers = (cible: string) =>
  act(() => {
    window.history.replaceState(null, '', cible === '' ? window.location.pathname : `#${cible}`);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
const souris = (type: string, x: number, pointerType = 'mouse') => {
  const e = new MouseEvent(type, { bubbles: true, clientX: x, button: 0 });
  Object.defineProperty(e, 'pointerType', { value: pointerType });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  act(() => {
    ligne().dispatchEvent(e);
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  lieu.proche.mockImplementation((x) => Math.round(x / 100));
  window.history.replaceState(null, '', window.location.pathname);
});
afterEach(cleanup);

describe('les vues, par leur adresse', () => {
  it('l adresse change la vue, le focus suit ; le retour rend la main au titre', () => {
    render(<Page />);
    expect(monter.mock.calls[0]![1]).toMatchObject({ vue: 'module', due: null, lent: false });
    // The page opens as the server wrote it: it takes no focus.
    expect(document.activeElement).toBe(document.body);
    vers('ton-parcours');
    expect(lieu.vue).toHaveBeenLastCalledWith('parcours');
    expect(document.activeElement?.id).toBe('ton-parcours');
    // Said by the line itself: a page put back by the app under this address gives no `:target` back.
    const racine = document.querySelector('.fx-ligne')!;
    expect(racine.getAttribute('data-ouverte')).toBe('ton-parcours');
    vers('titre');
    expect(lieu.vue).toHaveBeenLastCalledWith('module');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
    // The Back button leaves no address at all: the title again, never the body.
    vers('ton-parcours');
    vers('');
    expect(lieu.vue).toHaveBeenLastCalledWith('module');
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('une adresse deja la, au chargement, ouvre la bonne vue ; une adresse inconnue ne change rien', () => {
    window.history.replaceState(null, '', '#ton-parcours');
    render(<Page />);
    expect(monter.mock.calls[0]![1]).toMatchObject({ vue: 'parcours' });
    vers('autre-chose');
    expect(lieu.vue).toHaveBeenLastCalledWith('module');
    expect(document.querySelector('.fx-ligne')!.getAttribute('data-ouverte')).toBe('');
  });

  it('rendue par le serveur, elle ne dit rien : l adresse decide seule, sans script', async () => {
    const { renderToString } = await import('react-dom/server');
    window.history.replaceState(null, '', '#ton-parcours');
    const html = renderToString(<Page />);
    expect(html).not.toContain('data-ouverte');
    expect(html).toContain('id="ton-parcours"');
    expect(html).toContain('Les mots de la page');
  });

  it('un module qui se deplie emmene la ligne avec lui ; la page quittee rend le lieu', () => {
    const { unmount } = render(<Page />);
    fireEvent(document.querySelector('details')!, new Event('toggle'));
    expect(lieu.suis).toHaveBeenCalledTimes(1);
    unmount();
    expect(lieu.detruis).toHaveBeenCalledTimes(1);
  });

  it('sans toile, chaque mot et chaque geste restent', () => {
    monter.mockReturnValueOnce(null);
    render(<Page />);
    fireEvent.keyDown(ligne(), { key: 'ArrowRight' });
    expect(screen.getByText(/dit c/)).toBeTruthy();
    vers('ton-parcours');
    expect(screen.getByRole('link', { name: 'Retour' })).toBeTruthy();
  });
});

describe('son doigt sur la ligne', () => {
  it('la souris qui passe montre, puis rend sa place ; celle qui presse garde, et le lien reste a portee', () => {
    render(<Page />);
    expect(valeur()).toBe('2');
    souris('pointermove', 0);
    expect(valeur()).toBe('1');
    souris('pointerout', 0);
    expect(valeur()).toBe('2');
    souris('pointerdown', 0);
    souris('pointerup', 0);
    souris('pointerout', 0);
    expect(valeur()).toBe('1');
    expect(screen.getByRole('link', { name: 'Relire la carte' }).getAttribute('href')).toBe(
      '/relire',
    );
    // Kept: a mouse that passes again on its way to the link does not take it away.
    souris('pointermove', 200);
    expect(valeur()).toBe('1');
  });

  it('un doigt qui effleure sans presser ne choisit rien', () => {
    render(<Page />);
    souris('pointermove', 0, 'touch');
    expect(valeur()).toBe('2');
    souris('pointerdown', 0, 'touch');
    souris('pointermove', 200, 'touch');
    expect(valeur()).toBe('3');
  });

  it('les mots : ceux de la page sur le sien, ceux de l arret tenu ailleurs, lus aussi par la valeur', () => {
    render(<Page />);
    expect(screen.getByText('Les mots de la page')).toBeTruthy();
    fireEvent.keyDown(ligne(), { key: 'End' });
    expect(screen.queryByText('Les mots de la page')).toBeNull();
    expect(ligne().getAttribute('aria-valuetext')).toBe('nom c. titre c. dit c');
    expect(lieu.choisis).toHaveBeenLastCalledWith(2, true);
  });

  it('le serveur dit d autres arrets : ce qu il tenait est oublie, une etape faite n est plus dite fermee', () => {
    const { rerender } = render(<Page />);
    fireEvent.keyDown(ligne(), { key: 'Home' });
    expect(valeur()).toBe('1');
    const suivants = [arret('a', 'faite'), arret('b', 'faite'), arret('c', 'ici')];
    rerender(<Page arrets={suivants} />);
    expect(valeur()).toBe('3');
    expect(screen.getByText('Les mots de la page')).toBeTruthy();
    expect(lieu.pose).toHaveBeenCalledWith(suivants, null);
    // The same stops served again (every action revalidates the page) move nothing.
    rerender(<Page arrets={[...suivants]} />);
    expect(lieu.pose).toHaveBeenCalledTimes(1);
  });
});

describe('ce que la ligne dit d elle-meme', () => {
  it('sans arret (l accord), aucun mot pose sur l image ; avec, son point, ce qui revient et ses etapes', () => {
    const { container, rerender } = render(<LigneEnScene vue="voit">rien</LigneEnScene>);
    expect(container.querySelector('.fx-ligne-noms')).toBeNull();
    rerender(<Page />);
    const noms = [...container.querySelectorAll('.fx-ligne-nom')].map((e) => e.textContent);
    expect(noms).toEqual(['nom b', 'À revoir', 'nom a', 'nom b', 'nom c']);
  });

  it('la question du point qui revient est rendue sur la page : il s eteint sans relire le serveur, et se rallume si elle ne l est plus', () => {
    const Rendue = ({ oui }: { oui: boolean }) => {
      useRevisionRendue(oui);
      return null;
    };
    const ici = (oui: boolean) => (
      <LigneEnScene vue="module" arrets={ARRETS} due={0}>
        <Rendue oui={oui} />
      </LigneEnScene>
    );
    const { rerender } = render(ici(false));
    expect(monter.mock.lastCall![1]).toMatchObject({ due: 0 });
    expect(lieu.pose).not.toHaveBeenCalled();
    rerender(ici(true));
    expect(lieu.pose).toHaveBeenLastCalledWith(ARRETS, null);
    rerender(ici(false));
    expect(lieu.pose).toHaveBeenLastCalledWith(ARRETS, 0);
  });
});

describe('la feuille de style de la ligne', () => {
  const css = readFileSync(
    path.join(import.meta.dirname, '..', '..', 'app', '(pedagogie)', 'formation-ligne.css'),
    'utf8',
  ).replace(/\/\*[\s\S]*?\*\//g, '');

  it('une vue s ouvre par son adresse, sans script : la sienne se montre, la premiere s efface', () => {
    const regle = /([^{}]*)\{\s*display: none;\s*\}/g;
    const caches = [...css.matchAll(regle)].flatMap((m) => m[1]!.split(/,\n/)).map((s) => s.trim());
    for (const s of [
      '.fx-ligne:not([data-ouverte]) .fx-ligne-vue[id]:not(:target)',
      '.fx-ligne:not([data-ouverte]):has(.fx-ligne-vue:target) .fx-ligne-vue:not([id])',
      ".fx-ligne[data-ouverte=''] .fx-ligne-vue[id]",
      ".fx-ligne[data-ouverte]:not([data-ouverte='']) .fx-ligne-vue:not([id])",
    ])
      expect(caches).toContain(`[data-formation] ${s}`);
  });

  it('une feuille n est posee par-dessus la page que la ou le navigateur sait l ouvrir', () => {
    const sait = css.indexOf('@supports selector(:popover-open)');
    expect(sait).toBeGreaterThan(0);
    expect(css.slice(0, sait)).not.toMatch(/\.fx-ligne-feuille \{[^}]*position: fixed/);
  });

  it('la salle de la video pend de la page : elle a tout l ecran, jamais la marge des blocs d apres', () => {
    const marge = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(
      ([, s, c]) => /\.fx-page:has\(\.fx-ligne\)\s*>/.test(s!) && /margin-top: 40px/.test(c!),
    );
    expect(marge).toHaveLength(1);
    document.body.innerHTML =
      '<div data-formation=""><main class="fx-page"><div class="fx-ligne"></div><div class="fx-scene fx-av"></div><section class="fx-bloc"></section></main></div>';
    const touches = [...document.querySelectorAll(marge[0]![1]!.trim())].map((e) => e.className);
    expect(touches).toEqual(['fx-bloc']);
  });

  it('sa premiere reponse envoyee tient en une ligne ; avec l aide de crise, tout reste', () => {
    const replis = [...css.matchAll(/([^{}]*)\{\s*display: none;\s*\}/g)]
      .map((m) => m[1]!.trim())
      .filter((s) => s.includes(".fx-question[data-etat='envoyee']"));
    expect(replis).toHaveLength(1);
    const reste = (etat: string) => {
      document.body.innerHTML = `<div data-formation=""><div class="fx-ligne"><div class="fx-ouverture-avant"><section class="fx-question" data-etat="${etat}"><p>libelle</p><div>consigne</div><form class="fx-question-formulaire"><textarea></textarea><p>note</p><div class="fx-question-pied"><p class="fx-question-etat">rangee</p><p class="fx-question-franchi">Franchi</p></div></form></section></div></div></div>`;
      for (const e of document.querySelectorAll(replis[0]!)) e.remove();
      return [...document.querySelectorAll('section p, section textarea, section div')].map(
        (e) => e.className || e.textContent || e.tagName,
      );
    };
    expect(reste('envoyee')).toEqual(['fx-question-pied', 'fx-question-etat']);
    for (const etat of ['aide', 'vide', 'en-cours', 'envoi', 'erreur'])
      expect([etat, reste(etat).length]).toEqual([etat, 7]);
    document.body.innerHTML = '';
  });

  it('aucune lettre sous 14 px, a aucune taille d ecran', () => {
    const tailles = [...css.matchAll(/font-size: ([^;]+);/g)].map((m) => m[1]!);
    expect(tailles.length).toBeGreaterThan(20);
    for (const v of tailles)
      expect(
        Math.min(...[...v.matchAll(/([\d.]+)px/g)].map((m) => Number(m[1]))),
        v,
      ).toBeGreaterThanOrEqual(14);
  });

  it('ce qui bouge attend que le mouvement soit permis', () => {
    const permis = css.indexOf('@media (prefers-reduced-motion: no-preference)');
    expect(permis).toBeGreaterThan(0);
    expect(css.slice(0, permis)).not.toMatch(/animation:|transition:[^;]*translate/);
  });
});
