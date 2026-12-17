// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * A16 b (product decision, on the mock-up): on a phone, a touch on « Menu » opens a whole page
 * over the screen, like the Settings of an iPhone, the bar in place under it. The shell draws it itself, over the
 * page, and does not serve it as a route (review of the draft, REACT-1 and REACT-2): it opens at once, with no
 * network, and the page under it keeps what it held. Proved here in a browser-like document, by the gestures: what
 * opens it, what it shows, what closes it, what does not. Its look is the sheet's (menu.test.ts) and the real
 * browser's. Fictive session only.
 */
const chemin = vi.hoisted(() => ({ courant: '/dashboard' }));
vi.mock('next/navigation', () => ({
  usePathname: () => chemin.courant,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
// The search palette is loaded apart, on the client only: here, a witness that says whether it is open.
vi.mock('next/dynamic', () => ({
  default: () =>
    function Palette({ open }: { open: boolean }) {
      return open ? <div data-testid="palette" /> : null;
    },
}));
// A plain anchor: Next's router is not in this document, and a click must not try to leave it.
vi.mock('next/link', () => ({
  default: ({ href, onClick, children, ...reste }: ComponentProps<'a'>) => (
    <a
      {...reste}
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
      }}
    >
      {children}
    </a>
  ),
}));
vi.mock('@/components/account/sw-register', () => ({ ServiceWorkerRegister: () => null }));

import Link from 'next/link';

import { AppShell } from './app-shell';
import { NAV_GROUPS } from './nav-items';

const SESSION = {
  name: 'Compte fictif',
  email: 'compte@fictif.test',
  isAdmin: false,
  avatarUrl: null,
  firstName: 'Compte',
};
type Options = { href?: string | null; page?: string; admin?: boolean; epingles?: boolean };

/**
 * The shell on a page: `href` undefined, no formation at all ; null, a member who waits. `epingles`: the two pinned
 * cards the server hands to the shell (the objective, the rank), here two fictive links of the same make.
 */
const coque = ({ href, admin = false, epingles = false }: Options) => (
  <AppShell
    session={{ ...SESSION, isAdmin: admin }}
    signOutAction={async () => {}}
    pill={epingles ? <Link href="/objectifs">Objectif fictif</Link> : null}
    rankSlot={epingles ? <Link href="/classement">Rang fictif</Link> : null}
    formation={
      href === undefined ? null : { href, label: 'Formation', reprise: <span>Bloc fictif</span> }
    }
  >
    <p>Page fictive</p>
  </AppShell>
);
function monter(options: Options = {}) {
  chemin.courant = options.page ?? '/dashboard';
  return render(coque(options));
}
const barre = () => screen.getByRole('navigation', { name: 'Navigation' });
const boutonMenu = () => within(barre()).getByRole('button', { name: 'Menu' });
const menu = () => screen.queryByRole('dialog', { name: 'Menu' });
/** Opens the Menu and lets the listeners of an open layer settle (they are set on the next tick). */
async function ouvrir() {
  fireEvent.click(boutonMenu());
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  const m = menu();
  if (!m) throw new Error('le Menu ne s est pas ouvert');
  return m;
}
const MEMBRE = NAV_GROUPS.filter((g) => !g.admin);
const LIBELLES_MEMBRE = MEMBRE.flatMap((g) => g.items.map((i) => i.label));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('le Menu du telephone : ce qui l ouvre, ce qu il est (A16 b)', () => {
  it('ferme, il n est pas dans la page ; un toucher sur Menu ouvre une page nommee Menu, non modale, et y pose le focus', async () => {
    monter({ href: '/formation' });
    const page = () => screen.getByText('Page fictive').closest('[data-slot="app-contenu"]')!;
    expect(menu()).toBeNull();
    expect(boutonMenu().getAttribute('aria-expanded')).toBe('false');
    expect(page().hasAttribute('inert')).toBe(false);
    const m = await ouvrir();
    expect(m.getAttribute('data-slot')).toBe('app-menu');
    expect(within(m).getByRole('heading', { level: 1, name: 'Menu' })).toBeTruthy();
    // Not modal: the bar stays in reach under it (a modal dialog hides its siblings from readers and from the finger).
    expect(barre().closest('[aria-hidden="true"]')).toBeNull();
    expect(document.body.style.pointerEvents).not.toBe('none');
    expect(boutonMenu().getAttribute('aria-expanded')).toBe('true');
    expect(m.contains(document.activeElement)).toBe(true);
    // The page under it is still there, with what it held, and out of reach while the Menu covers it: a rule of the
    // sheet hides it from the eye, `inert` from the keyboard and from readers (a descendant can set itself visible
    // again, review FEUILLE-5).
    expect(screen.getByText('Page fictive')).toBeTruthy();
    expect(page().hasAttribute('inert')).toBe(true);
  });

  it('ouvert, il est la page en vue : dans la barre, Menu est la seule entree courante, et plus aucun onglet', async () => {
    monter({ href: '/formation', page: '/journal' });
    const courants = () =>
      within(barre())
        .getAllByRole('link')
        .filter((a) => a.getAttribute('aria-current') === 'page')
        .map((a) => a.textContent);
    expect(courants()).toEqual(['Journal']);
    expect(boutonMenu().hasAttribute('data-ici')).toBe(false);
    await ouvrir();
    expect(courants()).toEqual([]);
    expect(boutonMenu().hasAttribute('data-ici')).toBe(true);
  });
});

describe('le Menu du telephone : ce qu il montre', () => {
  it('le rangement de nav-items.ts, dans son ordre, sous des titres de groupe ; chaque ligne une icone, un libelle, un chevron, sans classe ; aucune n est courante', async () => {
    monter({ page: '/classement' });
    const m = await ouvrir();
    const nav = within(m).getByRole('navigation', { name: 'Toutes les sections' });
    const lignes = within(nav).getAllByRole('link');
    expect(lignes.map((a) => a.textContent)).toEqual(LIBELLES_MEMBRE);
    expect(LIBELLES_MEMBRE.length).toBeGreaterThan(20);
    expect(
      within(nav)
        .getAllByRole('heading', { level: 2 })
        .map((h) => h.textContent),
    ).toEqual(MEMBRE.map((g) => g.label).filter((nom) => nom !== null));
    for (const a of lignes) {
      const nom = a.textContent;
      const dessins = [...a.querySelectorAll('svg')];
      expect([nom, dessins.length]).toEqual([nom, 2]);
      // Hidden from readers: a line is named by its label alone.
      expect([nom, dessins.every((s) => s.getAttribute('aria-hidden') === 'true')]).toEqual([
        nom,
        true,
      ]);
      expect([nom, dessins[1]!.getAttribute('data-slot')]).toEqual([nom, 'app-chevron']);
      expect([nom, a.hasAttribute('class') || a.hasAttribute('style')]).toEqual([nom, false]);
      // The Menu is the page in sight: no line says « you are here », even the one of the page under it.
      expect([nom, a.hasAttribute('aria-current')]).toEqual([nom, false]);
    }
  });

  it('le bloc de la formation, sous Accueil : un lien avec son chevron quand elle est permise ; sans lien ni chevron pour un membre qui attend ; absent sans elle', async () => {
    monter({ href: '/formation' });
    let m = await ouvrir();
    const lien = within(m).getByText('Bloc fictif').closest('[data-slot="formation-bloc"]')!;
    expect(lien.tagName).toBe('A');
    expect(lien.getAttribute('href')).toBe('/formation');
    expect(lien.querySelector('[data-slot="app-chevron"]')).not.toBeNull();
    // Under « Accueil »: right after the first list of the Menu.
    expect(lien.previousElementSibling?.tagName).toBe('UL');
    expect(lien.previousElementSibling?.textContent).toBe('Accueil');
    cleanup();

    monter({ href: null });
    m = await ouvrir();
    const bloc = within(m).getByText('Bloc fictif').closest('[data-slot="formation-bloc"]')!;
    expect(bloc.tagName).toBe('DIV');
    expect(bloc.querySelector('a, [data-slot="app-chevron"]')).toBeNull();
    cleanup();

    monter();
    m = await ouvrir();
    expect(m.querySelector('[data-slot="formation-bloc"]')).toBeNull();
  });

  it('le groupe Admin : pour un admin seulement', async () => {
    monter();
    let m = await ouvrir();
    expect(within(m).queryByRole('heading', { level: 2, name: 'Admin' })).toBeNull();
    cleanup();
    monter({ admin: true });
    m = await ouvrir();
    expect(within(m).getByRole('heading', { level: 2, name: 'Admin' })).toBeTruthy();
  });

  it('a la fin, le compte : une region nommee, le nom et le role, l apparence en trois vrais boutons radio, la sortie', async () => {
    monter();
    const m = await ouvrir();
    const compte = within(m).getByRole('region', { name: 'Ton compte' });
    expect(compte.textContent).toContain('Compte fictif');
    expect(compte.textContent).toContain('Membre');
    const apparence = within(compte).getByRole('group', { name: 'Apparence' });
    expect(
      within(apparence)
        .getAllByRole('radio')
        .map((r) => [(r as HTMLInputElement).value, r.closest('label')?.textContent]),
    ).toEqual([
      ['light', 'Clair'],
      ['dark', 'Sombre'],
      ['system', 'Auto'],
    ]);
    expect(
      within(compte).getByRole('button', { name: 'Déconnexion' }).closest('form'),
    ).not.toBeNull();
    // The last thing of the Menu: nothing of the list comes after the account.
    expect(m.lastElementChild).toBe(compte);
  });
});

describe('le Menu du telephone : ce qui le ferme, ce qui ne le ferme pas', () => {
  it('une ligne touchee le ferme, meme celle de la page ou l on est deja', async () => {
    monter({ page: '/classement' });
    const m = await ouvrir();
    fireEvent.click(within(m).getByRole('link', { name: 'Classement' }));
    expect(menu()).toBeNull();
  });

  // Review of the lot (COMPORTEMENT-1, TESTS-2): every link followed from the Menu closes it at once, not only the
  // lines of the list. On the page the link leads to, the path does not change: nothing else would close it.
  it('le bloc de la formation touche le ferme, meme sur la page de la formation', async () => {
    monter({ href: '/formation', page: '/formation' });
    const m = await ouvrir();
    fireEvent.click(within(m).getByText('Bloc fictif').closest('a')!);
    expect(menu()).toBeNull();
  });

  it('un encart epingle touche (l objectif, le rang) le ferme, meme sur sa page', async () => {
    for (const [page, nom] of [
      ['/classement', 'Rang fictif'],
      ['/objectifs', 'Objectif fictif'],
    ] as const) {
      monter({ page, epingles: true });
      const m = await ouvrir();
      fireEvent.click(within(m).getByRole('link', { name: nom }));
      expect([nom, menu()]).toEqual([nom, null]);
      cleanup();
    }
  });

  it('la touche Echap le ferme et rend le focus a son entree de la barre', async () => {
    monter();
    const m = await ouvrir();
    fireEvent.keyDown(m, { key: 'Escape' });
    expect(menu()).toBeNull();
    // The focus is given back on the tick after the Menu has left the document.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(document.activeElement).toBe(boutonMenu());
  });

  it('un second toucher sur Menu le ferme, sans le rouvrir aussitot', async () => {
    monter();
    await ouvrir();
    // What a finger does: the press lands outside the Menu, on its own entry, then the click.
    fireEvent.pointerDown(boutonMenu());
    fireEvent.click(boutonMenu());
    expect(menu()).toBeNull();
    expect(boutonMenu().getAttribute('aria-expanded')).toBe('false');
  });

  it('un toucher sur un onglet de la barre le ferme (et l onglet mene a sa page)', async () => {
    monter({ href: '/formation' });
    await ouvrir();
    fireEvent.pointerDown(within(barre()).getByRole('link', { name: 'Journal' }));
    expect(menu()).toBeNull();
  });

  it('la page qui change sous lui le ferme (le retour arriere, un lien suivi)', async () => {
    const { rerender } = monter({ page: '/dashboard' });
    await ouvrir();
    chemin.courant = '/journal';
    rerender(coque({}));
    expect(menu()).toBeNull();
    // And it does not come back by itself when that page comes back.
    chemin.courant = '/dashboard';
    rerender(coque({}));
    expect(menu()).toBeNull();
  });

  // What a finger really does (review TESTS-6): the press alone must not dismiss, or the Menu would close under the
  // finger and the click would land on what lay beneath ; the click that follows dismisses. Played on the tab of the
  // page one is on, where the path does not change and nothing else closes the Menu.
  it('au doigt, sur l onglet de la page en cours : l appui seul le laisse, le toucher qui suit le ferme', async () => {
    monter({ href: '/formation', page: '/journal' });
    await ouvrir();
    const onglet = within(barre()).getByRole('link', { name: 'Journal' });
    const appui = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    Object.defineProperty(appui, 'pointerType', { value: 'touch' });
    act(() => {
      onglet.dispatchEvent(appui);
    });
    expect(menu()).not.toBeNull();
    fireEvent.click(onglet);
    expect(menu()).toBeNull();
  });

  it('un foyer pose hors du Menu (un toucher, une souris sur la barre) ne le ferme pas', async () => {
    monter({ href: '/formation' });
    await ouvrir();
    const onglet = within(barre()).getByRole('link', { name: 'Accueil' });
    act(() => onglet.focus());
    expect(document.activeElement).toBe(onglet);
    expect(menu()).not.toBeNull();
  });

  // Review COMPORTEMENT-2: the first writing of this file said the keyboard could leave the Menu for the bar. It
  // cannot: as in any dialog, Tab turns inside it, and Escape (the test above) gives the bar back.
  it('au clavier, Tab tourne dans le Menu : de la sortie a la recherche, et retour', async () => {
    monter();
    const m = await ouvrir();
    const recherche = within(m).getByRole('button', { name: 'Rechercher' });
    const sortie = within(m).getByRole('button', { name: 'Déconnexion' });
    act(() => sortie.focus());
    fireEvent.keyDown(sortie, { key: 'Tab' });
    expect(document.activeElement).toBe(recherche);
    fireEvent.keyDown(recherche, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(sortie);
    expect(menu()).not.toBeNull();
  });

  // Review COMPORTEMENT-3: the sheet hides the Menu from 64rem up. Left open for React, it would keep Escape and the
  // focus on something unseen, and come back by itself when the screen narrows again.
  it('l ecran qui s elargit jusqu a la colonne (une tablette qu on tourne) le ferme', async () => {
    const ecouteurs: Array<(e: { matches: boolean }) => void> = [];
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: false,
      media,
      onchange: null,
      addEventListener: (_: string, f: (e: { matches: boolean }) => void) => ecouteurs.push(f),
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }));
    monter();
    await ouvrir();
    expect(ecouteurs.length).toBeGreaterThan(0);
    // Narrower again, or any change that is not the wide screen: it stays.
    act(() => ecouteurs.forEach((f) => f({ matches: false })));
    expect(menu()).not.toBeNull();
    act(() => ecouteurs.forEach((f) => f({ matches: true })));
    expect(menu()).toBeNull();
  });

  it('la recherche ferme le Menu et ouvre la palette ; elle n annonce aucun raccourci sur un telephone', async () => {
    monter();
    const m = await ouvrir();
    const recherche = within(m).getByRole('button', { name: 'Rechercher' });
    expect(recherche.hasAttribute('aria-keyshortcuts')).toBe(false);
    expect(recherche.querySelector('kbd')).toBeNull();
    expect(screen.queryByTestId('palette')).toBeNull();
    fireEvent.click(recherche);
    expect(menu()).toBeNull();
    expect(screen.getByTestId('palette')).toBeTruthy();
  });
});
