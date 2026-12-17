'use client';

import { ChevronRight, LogOut, Menu as MenuIcon, Play, Search } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Dialog } from 'radix-ui';
import { useEffect, useState } from 'react';

import { ServiceWorkerRegister } from '@/components/account/sw-register';
import { BrandMark } from '@/components/brand/brand-mark';
import { ThemeSegments, ThemeToggle } from '@/components/theme-toggle';
import { Avatar } from '@/components/ui/avatar';
import { isPublic } from '@/lib/auth/public-paths';

import { barreDuBas, isNavItemActive, NAV_GROUPS, type NavItem } from './nav-items';

// AppShell wraps EVERY authenticated page: keeping the palette out of the
// shared entry chunk trims first-load JS everywhere. It renders a closed
// dialog (nothing visible), so the async mount causes no layout shift; the
// ⌘K listener lives inside and attaches as soon as the chunk lands.
const CommandPalette = dynamic(() => import('./command-palette').then((m) => m.CommandPalette), {
  ssr: false,
});

interface SessionLite {
  name: string;
  email: string;
  isAdmin: boolean;
  /** Resolved read URL for the member's/admin's own photo, or null → initials
   * disc. Fetched once in the root layout so the face shows in the column +
   * the Menu immediately (independent of the nightly board). */
  avatarUrl: string | null;
  /** First name, used only for the avatar image alt text (accessibility). */
  firstName: string;
}

interface AppShellProps {
  session: SessionLite | null;
  signOutAction: () => Promise<void>;
  /** Tour 10 — slot RSC optionnel (pill micro-objectif) épinglé au-dessus du
   * compte, colonne desktop + Menu du téléphone. Rendu côté serveur (le client
   * ne fait que le placer), null quand rien à épingler. */
  pill?: React.ReactNode;
  /** Slot RSC optionnel (classement du membre : avatar + rang) épinglé juste
   * au-dessus du compte, sous le `pill`. Rend le « leaderboard mis en avant sur
   * chaque compte » + le visage du membre omniprésents dans le chrome. Null pour
   * l'admin ou tant qu'aucun snapshot n'existe. */
  rankSlot?: React.ReactNode;
  /** Phase 06, decision 3 : présent seulement quand `formationPermise()` le permet
   * (lui seul jusqu'à l'ouverture). `reprise` est un slot RSC (Suspense) : l'image
   * du module en cours et « Reprendre », lus par le lecteur unique `ouEnEst`. Null :
   * la barre et la colonne restent exactement celles d'aujourd'hui. B3 bis : href nul quand la
   * formation est en pause pour lui (pause) : ni onglet, ni lien, le bloc dit pourquoi. */
  formation?: { href: string | null; label: string; reprise: React.ReactNode } | null;
  children: React.ReactNode;
}

/**
 * AppShell — chrome de navigation globale des routes AUTHENTIFIÉES.
 *
 * Avant : aucune nav globale, toutes les pages atteignables seulement en
 * scrollant un dashboard « tout sur une page ». Maintenant : colonne groupée
 * (desktop ≥lg) + barre du bas (mobile, pattern PWA) + le Menu, une page
 * entière posée sur l'écran, la barre restant en place (A16 b).
 *
 * Monté UNE fois dans le root layout. Se retire de lui-même (rend seulement
 * `children`) sur les routes publiques ou hors session — même source de vérité
 * que le gate d'auth (`@/lib/auth/public-paths`), zéro divergence possible.
 * Rien n'est habillé ici : la barre du bas, la colonne, le Menu et les
 * décalages mobile (FAB, footer, cookie) vivent en CSS sous leurs `data-slot`
 * (globals.css, sections « APP SHELL »).
 *
 * Le Menu est dessiné par la coque, pas servi comme une route (relecture du
 * brouillon, REACT-1 et REACT-2) : il s'ouvre tout de suite, même sans réseau,
 * et la page dessous garde ce qu'elle tenait (un champ, une vidéo). Une boîte de
 * dialogue non modale : la barre du bas reste utilisable sous lui.
 */
export function AppShell({
  session,
  signOutAction,
  pill,
  rankSlot,
  formation = null,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  // The Menu lies over a page and leaves with it (a line touched, a tab of the bar, the back gesture). Set during the
  // render, as React asks for a state that follows a prop, never in an effect (react-hooks/set-state-in-effect).
  const [pageDuMenu, setPageDuMenu] = useState(pathname);
  if (pageDuMenu !== pathname) {
    setPageDuMenu(pathname);
    setMenuOpen(false);
  }
  const closeMenu = () => setMenuOpen(false);
  // The Menu is a phone's page: from 64rem up the sheet hides it and the column takes its place. A screen that widens
  // while it is open (a tablet turned) closes it: left open for React, unseen, it would keep Escape and the focus,
  // hold the page out of reach, and come back by itself when the screen narrows again (review of the lot).
  useEffect(() => {
    const large = window.matchMedia('(min-width: 64rem)');
    const fermer = (e: MediaQueryListEvent) => {
      if (e.matches) setMenuOpen(false);
    };
    large.addEventListener('change', fermer);
    return () => large.removeEventListener('change', fermer);
  }, []);
  // L3-bis (MINEUR 6): the tab's href and label come from the server (formationDeLaCoque), only when
  // the one access rule permits it; the icon is the one part of the tab that lives in this file.
  // B3 bis: while he waits (a null href), no tab ; the block stays, as no link.
  const onglet: NavItem | null = formation?.href
    ? { href: formation.href, label: formation.label, icon: Play }
    : null;
  const barre = barreDuBas(onglet);
  const surFormation = onglet !== null && isNavItemActive(pathname, onglet.href);
  // S20 — mobile wayfinding : ~15 routes live ONLY in the Menu, so on those
  // the bottom bar showed no "you are here" anchor at all. When the current path
  // matches no bottom-nav tab, light up the Menu button (the entry to that
  // section) with the same active affordance as the tabs. With the formation tab,
  // its pages light the tab, never the Menu (phase 06, decision 3).
  const onDeepRoute = !barre.some((item) => isNavItemActive(pathname, item.href));

  if (!session || isPublic(pathname)) {
    // Surfaces publiques (splash / login / onboarding / legal) : aucun chrome,
    // mais le toggle de thème reste accessible via un bouton flottant discret.
    return (
      <>
        {children}
        <ThemeToggle />
      </>
    );
  }

  const groups = NAV_GROUPS.filter((g) => !g.admin || session.isAdmin);
  /**
   * The groups of the navigation. In the column: a name is a plain line (a heading there would stand before the h1 of
   * every page), and the line of the page one is on says so. In the Menu: a name is a heading under the Menu's own, each
   * line has its chevron, and none is the current one (the chosen mock-up: the Menu is the page). What closes the
   * Menu when a line is touched is the Menu's own handler, one for every link it holds.
   */
  const sections = (menu: boolean) =>
    groups.map((group) => (
      <section key={group.label ?? 'root'}>
        {group.label ? menu ? <h2>{group.label}</h2> : <p>{group.label}</p> : null}
        <ul>
          {group.items.map((item) => (
            <li key={item.href}>
              <NavLink
                item={item}
                active={!menu && isNavItemActive(pathname, item.href)}
                chevron={menu}
              />
            </li>
          ))}
        </ul>
        {group.label === null && formation ? (
          <FormationBloc
            href={formation.href}
            active={!menu && surFormation}
            reprise={formation.reprise}
            chevron={menu}
          />
        ) : null}
      </section>
    ));

  return (
    <>
      {/* Register the Service Worker once on every authenticated app open
          (incl. /dashboard launches), so push notificationclick routing + SW
          refresh work even for members who never open /account/notifications
          (audit PWA-2). Renders null; register() is idempotent. */}
      <ServiceWorkerRegister />

      {/* ── Colonne desktop (≥ lg) ───────────────────────────────────
          A16 c (the chosen mock-up): a macOS-like column. */}
      <aside data-slot="app-sidebar" aria-label="Navigation principale">
        <Brand />
        <SearchTrigger raccourci onClick={() => setCmdOpen(true)} />
        <nav aria-label="Sections">{sections(false)}</nav>
        <div data-slot="app-epingles">
          {pill}
          {rankSlot}
        </div>
        <Compte session={session} signOutAction={signOutAction} taille={32} />
      </aside>

      {/* ── Zone de contenu (décalée sous la colonne en desktop) ─────
          Named for the sheet, which takes it out of sight under an open Menu (globals.css) ; `inert` takes it out of
          reach of the keyboard and of a reader, which a rule of visibility alone does not hold (a descendant can set
          itself visible again). */}
      <div data-slot="app-contenu" inert={menuOpen} className="flex flex-1 flex-col lg:pl-64">
        {children}
      </div>

      <Dialog.Root open={menuOpen} onOpenChange={setMenuOpen} modal={false}>
        {/* ── Barre du bas (mobile < lg) ─────────────────────────────
            A16 (product decision: the classic bar): five entries of one make. Nothing is dressed here: the
            bar, its cells and « you are here » live in globals.css under this data-slot, read on `aria-current` (a
            tab) and `data-ici` (the Menu: open, or on a page reached from it alone). While the Menu is open it is the
            page in sight: no tab says « you are here ». */}
        <nav data-slot="app-bottom-nav" aria-label="Navigation">
          {barre.map((item) => (
            <BottomLink
              key={item.href}
              item={item}
              active={!menuOpen && isNavItemActive(pathname, item.href)}
              slot={item === onglet ? 'formation-tab' : null}
            />
          ))}
          <Dialog.Trigger asChild>
            <button type="button" data-ici={menuOpen || onDeepRoute ? '' : undefined}>
              <MenuIcon aria-hidden />
              <span>Menu</span>
            </button>
          </Dialog.Trigger>
        </nav>

        {/* ── Le Menu (mobile) ───────────────────────────────────────
            A16 b: a whole page over the screen, like the Settings of an iPhone, the bar in place under it. Not modal:
            a touch on a tab of the bar closes it and goes there, a touch on its own entry closes it (the trigger's
            toggle), Escape closes it and gives the focus back to that entry. At the keyboard, Tab turns inside it, as
            in any dialog (measured in the review of the lot: the first writing said it could leave for the bar) ; a
            focus set outside by a touch or a mouse does not dismiss it before the click lands. Every link followed
            from it closes it at once: a line, the block of the formation, a pinned card, even the link of the page
            one is on, where the path does not change and nothing else would close it. */}
        <Dialog.Content
          data-slot="app-menu"
          aria-describedby={undefined}
          onFocusOutside={(event) => event.preventDefault()}
          onClick={(event) => {
            if ((event.target as Element).closest('a[href]')) closeMenu();
          }}
        >
          {/* The compact title of an iPhone, once the large one has left the screen (the sheet shows it on scroll). */}
          <div data-slot="app-menu-titre" aria-hidden>
            Menu
          </div>
          <Dialog.Title asChild>
            <h1>Menu</h1>
          </Dialog.Title>
          <SearchTrigger
            onClick={() => {
              closeMenu();
              setCmdOpen(true);
            }}
          />
          <nav aria-label="Toutes les sections">{sections(true)}</nav>
          <div data-slot="app-epingles">
            {pill}
            {rankSlot}
          </div>
          <Compte session={session} signOutAction={signOutAction} taille={40} />
        </Dialog.Content>
      </Dialog.Root>

      {/* ── ⌘K command palette (global, role-gated) ────────────────── */}
      <CommandPalette isAdmin={session.isAdmin} open={cmdOpen} onOpenChange={setCmdOpen} />
    </>
  );
}

/** Search affordance that opens the ⌘K palette — so touch users (no keyboard)
 *  can reach it too. In the desktop column it shows and announces its shortcut ;
 *  in the Menu of the phone it has none to show. */
function SearchTrigger({
  onClick,
  raccourci = false,
}: {
  onClick: () => void;
  raccourci?: boolean;
}) {
  return (
    <button
      type="button"
      data-slot="app-recherche"
      onClick={onClick}
      aria-keyshortcuts={raccourci ? 'Control+K Meta+K' : undefined}
      aria-haspopup="dialog"
    >
      <Search aria-hidden />
      <span>Rechercher</span>
      {raccourci ? <kbd aria-hidden>⌘K</kbd> : null}
    </button>
  );
}

function Brand() {
  return (
    <Link href="/dashboard" data-slot="app-marque">
      <span className="rounded-control grid h-7 w-7 place-items-center border border-[var(--b-acc)] bg-[var(--acc-dim)] text-[var(--acc)] shadow-[var(--acc-glow)]">
        <BrandMark className="w-[17px]" />
      </span>
      <span className="f-display">Fxmily</span>
    </Link>
  );
}

/** One line of the navigation: its icon, its label, and in the Menu the chevron of a line that leads somewhere. */
function NavLink({ item, active, chevron }: { item: NavItem; active: boolean; chevron: boolean }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={active ? 'page' : undefined}>
      <Icon aria-hidden />
      <span>{item.label}</span>
      {chevron ? <ChevronRight aria-hidden data-slot="app-chevron" /> : null}
    </Link>
  );
}

/**
 * Une entrée de la barre du bas : une icône, son libellé, rien d'autre. Toutes
 * sortent de ce composant, celle de la formation comprise (A16 : toutes de la même
 * taille, décision produit) ; `slot` ne fait que la nommer pour les
 * tests et l'outil du vrai navigateur, aucun style ne s'y accroche.
 */
function BottomLink({
  item,
  active,
  slot,
}: {
  item: NavItem;
  active: boolean;
  slot: string | null;
}) {
  const Icon = item.icon;
  return (
    <Link href={item.href} aria-current={active ? 'page' : undefined} data-slot={slot ?? undefined}>
      <Icon aria-hidden />
      <span>{item.label}</span>
    </Link>
  );
}

/**
 * Dans la colonne et dans le Menu, la formation est un bloc SOUS « Accueil »,
 * avec l'image du module en cours et « Reprendre ».
 * Son contenu vient du serveur (slot `reprise`).
 */
function FormationBloc({
  href,
  active,
  reprise,
  chevron,
}: {
  href: string | null;
  active: boolean;
  reprise: React.ReactNode;
  chevron: boolean;
}) {
  // B3 bis: a member who waits reads why and until when ; no link, no chevron, and the press of the block (globals.css) is off.
  if (href === null) {
    return (
      <div data-slot="formation-bloc" style={SANS_APPUI}>
        {reprise}
      </div>
    );
  }
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} data-slot="formation-bloc">
      {reprise}
      {chevron ? <ChevronRight aria-hidden data-slot="app-chevron" /> : null}
    </Link>
  );
}

/** The block of a member who waits is no link: it never shrinks under a press. */
const SANS_APPUI = { transform: 'none' } as const;

/**
 * The account, the appearance and the way out: at the foot of the column, at the end of the Menu. A region of its own,
 * named for a reader: after the last group of the list it would else read as part of it.
 */
function Compte({
  session,
  signOutAction,
  taille,
}: {
  session: SessionLite;
  signOutAction: () => Promise<void>;
  taille: number;
}) {
  return (
    <section data-slot="app-compte" aria-label="Ton compte">
      <div data-slot="app-compte-qui">
        <Avatar
          url={session.avatarUrl}
          initials={initials(session.name)}
          firstName={session.firstName}
          size={taille}
        />
        <p>
          <span>{session.name}</span>
          <span>{session.isAdmin ? 'Admin' : 'Membre'}</span>
        </p>
      </div>
      <div data-slot="app-apparence">
        <span aria-hidden>Apparence</span>
        <ThemeSegments />
      </div>
      <form action={signOutAction}>
        <button type="submit">
          <LogOut aria-hidden />
          <span>Déconnexion</span>
        </button>
      </form>
    </section>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'F';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}
