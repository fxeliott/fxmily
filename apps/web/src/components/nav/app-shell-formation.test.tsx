import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/**
 * B3 bis: the shell places the block of a paused member (`pause`) where it places the
 * block of the formation today, under « Accueil », but with no tab and no link: the server gives it a null href
 * (`formationDeLaCoque`). The witness: a permitted formation keeps its tab and its link. Fictive session only.
 * A16: the bottom bar is five entries of one make, the formation's among
 * them ; the current one is told by `aria-current` alone, the sheet does the rest (barre-du-bas.test.ts).
 */
const chemin = vi.hoisted(() => ({ courant: '/dashboard' }));
vi.mock('next/navigation', () => ({
  usePathname: () => chemin.courant,
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

import { AppShell } from './app-shell';
import { NAV_GROUPS } from './nav-items';

const SESSION = {
  name: 'Compte fictif',
  email: 'compte@fictif.test',
  isAdmin: false,
  avatarUrl: null,
  firstName: 'Compte',
};

/** The shell on a page: `href` undefined, no formation at all (the app before it) ; null, a paused member. */
function rendu(href?: string | null, page = '/dashboard'): string {
  chemin.courant = page;
  return renderToStaticMarkup(
    <AppShell
      session={SESSION}
      signOutAction={async () => {}}
      formation={
        href === undefined ? null : { href, label: 'Formation', reprise: <span>Bloc fictif</span> }
      }
    >
      <p>Page fictive</p>
    </AppShell>,
  );
}

describe('la coque et le bloc d un membre qui attend', () => {
  it('href nul : le bloc sous Accueil, sans lien ni onglet, et il ne bouge pas sous l appui', () => {
    const html = rendu(null);
    expect(html).toContain(
      '<div data-slot="formation-bloc" style="transform:none"><span>Bloc fictif</span></div>',
    );
    expect(html).not.toContain('formation-tab');
    expect(html).not.toMatch(/href="\/formation/);
  });

  it('temoin : permise, le bloc est un lien vers la formation et l onglet est la', () => {
    const html = rendu('/formation');
    expect(html).toContain('data-slot="formation-tab"');
    const bloc = /<a\b[^>]*data-slot="formation-bloc"[^>]*>/.exec(html)?.[0] ?? '';
    expect(bloc).toContain('href="/formation"');
  });
});

/** The cells of the bottom bar, in order: the tag, its attributes, what it holds. */
const interieurDeLaBarre = (html: string) =>
  /<nav\b[^>]*data-slot="app-bottom-nav"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
function cellules(html: string) {
  const barre = interieurDeLaBarre(html);
  return [...barre.matchAll(/<(a|button)\b([^>]*)>([\s\S]*?)<\/\1>/g)].map(
    ([, balise, attributs, dedans]) => ({
      balise: balise!,
      attributs: attributs!,
      libelle: /<span>([^<]*)<\/span>$/.exec(dedans!)?.[1] ?? '',
      dedans: dedans!,
    }),
  );
}
/** One icon hidden from readers, then one label: no round, no shim, no accent line, nothing styled in the markup. */
const DE_MEME_FACTURE = /^<svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*<\/svg><span>[^<]+<\/span>$/;

describe('la barre du bas, cinq entrees de meme facture', () => {
  it('avec la formation : Accueil, Check-in, Formation, Journal, Menu ; chacune une icone puis son libelle, rien de plus', () => {
    const html = rendu('/formation');
    const c = cellules(html);
    expect(c.map((x) => x.balise)).toEqual(['a', 'a', 'a', 'a', 'button']);
    // The five cells are the bar's DIRECT children and nothing else: the sheet dresses `> a` and `> button`, so a
    // wrapper around one of them would leave it bare. Nothing is left once they are taken out.
    expect(interieurDeLaBarre(html).replace(/<(a|button)\b[^>]*>[\s\S]*?<\/\1>/g, '')).toBe('');
    expect(interieurDeLaBarre(html)).toMatch(/^<a\b/);
    expect(c.map((x) => x.libelle)).toEqual([
      'Accueil',
      'Check-in',
      'Formation',
      'Journal',
      'Menu',
    ]);
    for (const x of c) {
      expect([x.libelle, DE_MEME_FACTURE.test(x.dedans)]).toEqual([x.libelle, true]);
      expect([x.libelle, /\b(class|style)=/.test(x.attributs)]).toEqual([x.libelle, false]);
    }
    expect(html).not.toMatch(/formation-tab-rond|formation-tab-libelle/);
  });

  it('sans la formation : Accueil, Check-in, Journal, Progression, Menu, de la meme facture', () => {
    const c = cellules(rendu());
    expect(c.map((x) => x.libelle)).toEqual([
      'Accueil',
      'Check-in',
      'Journal',
      'Progression',
      'Menu',
    ]);
    for (const x of c) {
      expect([x.libelle, DE_MEME_FACTURE.test(x.dedans)]).toEqual([x.libelle, true]);
      expect([x.libelle, /\b(class|style)=/.test(x.attributs)]).toEqual([x.libelle, false]);
    }
  });

  it('tu es ici : aria-current sur la seule entree courante, la formation comme les autres ; sur une page du Menu, le bouton le dit', () => {
    const ici = (html: string) =>
      cellules(html).map((x) =>
        /\baria-current="page"/.test(x.attributs)
          ? 'ici'
          : /\bdata-ici\b/.test(x.attributs)
            ? 'menu'
            : '',
      );
    expect(ici(rendu('/formation', '/dashboard'))).toEqual(['ici', '', '', '', '']);
    expect(ici(rendu('/formation', '/formation'))).toEqual(['', '', 'ici', '', '']);
    expect(ici(rendu('/formation', '/formation/module/carte'))).toEqual(['', '', 'ici', '', '']);
    expect(ici(rendu('/formation', '/journal/12'))).toEqual(['', '', '', 'ici', '']);
    // A page reached from the Menu only: no tab is current, the Menu button says where the member is.
    expect(ici(rendu('/formation', '/profile'))).toEqual(['', '', '', '', 'menu']);
  });
});

/** The inner markup of the first element that carries this data-slot, by its tag. */
function dans(html: string, balise: string, slot: string): string {
  const m = new RegExp(`<${balise}\\b[^>]*data-slot="${slot}"[^>]*>([\\s\\S]*?)</${balise}>`).exec(
    html,
  );
  return m?.[1] ?? '';
}
/** What a reader of the markup reads of a text: React writes « & » as an entity, decoded last so it decodes once. */
const texte = (s: string) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
/** The lines of a navigation: each link under a `li`, its attributes and what it holds. */
const lignes = (nav: string) =>
  [...nav.matchAll(/<li><a\b([^>]*)>([\s\S]*?)<\/a><\/li>/g)].map(([, attributs, dedans]) => ({
    attributs: attributs!,
    libelle: texte(/<span>([^<]*)<\/span>/.exec(dedans!)?.[1] ?? ''),
    dedans: dedans!,
  }));
const MEMBRE = NAV_GROUPS.filter((g) => !g.admin);
const LIBELLES_MEMBRE = MEMBRE.flatMap((g) => g.items.map((i) => i.label));

/**
 * A16 c (the chosen mock-up): the column of the computer, a macOS-like list.
 * Its markup carries no class: the sheet dresses it under `data-slot="app-sidebar"` (menu.test.ts). The Menu of the
 * phone, which opens over the page, is proved in a browser-like document (menu-du-telephone.test.tsx).
 */
describe('la colonne de l ordinateur', () => {
  const colonne = (html: string) => dans(html, 'aside', 'app-sidebar');
  const liste = (c: string) => /<nav aria-label="Sections">([\s\S]*?)<\/nav>/.exec(c)?.[1] ?? '';

  it('le rangement de nav-items.ts, dans son ordre ; la ligne ou l on est porte aria-current, elle seule ; ni chevron, ni classe', () => {
    const nav = liste(colonne(rendu('/formation', '/classement')));
    const l = lignes(nav);
    expect(l.map((x) => x.libelle)).toEqual(LIBELLES_MEMBRE);
    expect(LIBELLES_MEMBRE.length).toBeGreaterThan(20);
    expect(nav).not.toContain('app-chevron');
    expect(l.filter((x) => /aria-current="page"/.test(x.attributs)).map((x) => x.libelle)).toEqual([
      'Classement',
    ]);
    for (const x of l) {
      expect([x.libelle, /\b(class|style)=/.test(x.attributs)]).toEqual([x.libelle, false]);
      expect([x.libelle, DE_MEME_FACTURE.test(x.dedans)]).toEqual([x.libelle, true]);
    }
  });

  it('les noms de groupe sont des lignes simples, jamais des titres : un titre y passerait devant le h1 de chaque page', () => {
    const nav = liste(colonne(rendu('/formation')));
    expect([...nav.matchAll(/<p>([^<]*)<\/p>/g)].map((x) => texte(x[1]!))).toEqual(
      MEMBRE.map((g) => g.label).filter((nom) => nom !== null),
    );
    expect(colonne(rendu('/formation'))).not.toMatch(/<h[1-6]\b/);
  });

  it('le groupe Admin : pour un admin seulement', () => {
    const avec = (admin: boolean) => {
      chemin.courant = '/dashboard';
      return colonne(
        renderToStaticMarkup(
          <AppShell session={{ ...SESSION, isAdmin: admin }} signOutAction={async () => {}}>
            <p>Page fictive</p>
          </AppShell>,
        ),
      );
    };
    expect(avec(false)).not.toMatch(/<p>Admin<\/p>/);
    expect(avec(true)).toMatch(/<p>Admin<\/p>/);
  });

  it('en tete la marque puis la recherche et son raccourci ; puis la liste, les encarts epingles, le compte', () => {
    const c = colonne(rendu('/formation', '/formation/module/carte'));
    const marque = /^<a\b[^>]*>/.exec(c)?.[0] ?? '';
    expect(marque).toContain('data-slot="app-marque"');
    expect(marque).toContain('href="/dashboard"');
    // The search: a button, its word ; its shortcut is shown but not read (the button already announces it).
    const recherche = /<button\b[^>]*data-slot="app-recherche"[^>]*>[\s\S]*?<\/button>/.exec(
      c,
    )?.[0];
    expect(recherche).toContain('aria-keyshortcuts="Control+K Meta+K"');
    expect(recherche).toMatch(/<span>Rechercher<\/span><kbd aria-hidden="true">⌘K<\/kbd>/);
    const ordre = ['app-marque', 'app-recherche', '<nav ', 'app-epingles', 'app-compte'].map((s) =>
      c.indexOf(s),
    );
    expect(ordre.every((i) => i >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    // The block of the formation is the current line on its pages.
    const bloc = /<a\b[^>]*data-slot="formation-bloc"[^>]*>/.exec(c)?.[0] ?? '';
    expect(bloc).toContain('aria-current="page"');
  });

  it('le compte : une region nommee, le nom et le role, l apparence en trois vrais boutons radio, la sortie', () => {
    const c = colonne(rendu('/formation'));
    const compte = /<section\b[^>]*data-slot="app-compte"[^>]*>([\s\S]*?)<\/section>/.exec(c);
    expect(compte?.[0]).toContain('aria-label="Ton compte"');
    const dedans = compte?.[1] ?? '';
    expect(dedans).toMatch(/<span>Compte fictif<\/span><span>Membre<\/span>/);
    const radios = [
      ...dedans.matchAll(/<label><input\b([^>]*)\/?><span>([^<]*)<\/span><\/label>/g),
    ];
    expect(radios.map((r) => r[2])).toEqual(['Clair', 'Sombre', 'Auto']);
    expect(radios.map((r) => /value="([a-z]+)"/.exec(r[1]!)?.[1])).toEqual([
      'light',
      'dark',
      'system',
    ]);
    expect(radios.every((r) => /type="radio"/.test(r[1]!))).toBe(true);
    // One group: the three share one name, and the group is named for a reader.
    expect(new Set(radios.map((r) => /name="([^"]+)"/.exec(r[1]!)?.[1])).size).toBe(1);
    expect(dedans).toMatch(/<fieldset data-slot="app-segments"><legend>Apparence<\/legend>/);
    expect(dedans).toMatch(
      /<form\b[^>]*><button type="submit"><svg\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg><span>Déconnexion<\/span><\/button><\/form>/,
    );
  });
});

describe('le Menu du telephone, ferme', () => {
  it('rien du Menu n est dans la page tant qu il est ferme ; son entree de la barre le dit ; le contenu porte son nom pour la feuille', () => {
    const html = rendu('/formation');
    expect(html).not.toContain('data-slot="app-menu"');
    expect(html).not.toMatch(/role="dialog"/);
    const menu = cellules(html)[4]!;
    expect(menu.attributs).toContain('aria-haspopup="dialog"');
    expect(menu.attributs).toContain('aria-expanded="false"');
    expect(html).toContain('<div data-slot="app-contenu" class="flex flex-1 flex-col lg:pl-64">');
  });
});
