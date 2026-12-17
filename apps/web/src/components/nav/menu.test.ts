import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  contraste,
  couleur,
  declarations,
  lireGlobals,
  pose,
  reglesDe,
  type Couleur,
} from '@/test/feuille';

/**
 * A16 b and c (product request: the Menu redone for phone and computer, Apple-like):
 * on a phone the Menu is a whole page over the screen, like the Settings of an iPhone,
 * the bar in place under it ; on a computer, a macOS-like column. Read on the sheet: the colours and what a reader
 * can still read of them, the two glasses, the widths at which the column comes, what a line weighs, what lies
 * behind an open Menu. That the Menu and the column come out right is proved on the rendered shell
 * (app-shell-formation.test.tsx, menu-du-telephone.test.tsx) ; that they look right is judged in the real browser.
 */
const CSS = lireGlobals();
const REGLES = reglesDe(CSS);
const MENU = "[data-slot='app-menu']";
const COLONNE = "[data-slot='app-sidebar']";
const SEGMENTS = "[data-slot='app-segments']";
const SANS_FLOU =
  '@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))';
const DEFILEMENT = '@supports (animation-timeline: scroll())';

const corps = (prelude: string, contexte = '') =>
  REGLES.find((r) => r.prelude === prelude && r.contexte === contexte)?.corps ?? '';
const regle = (debut: string, contexte = '') =>
  REGLES.find((r) => r.prelude.startsWith(debut) && r.contexte === contexte);
/** The rules of the Menu (the phone's, the column, the parts they share): never the page's clearances (`:has`). */
const DU_MENU = REGLES.filter(
  (r) =>
    /\[data-slot='app-(menu|menu-titre|epingles|sidebar|marque|recherche|chevron|compte|compte-qui|apparence|segments|contenu)'\]/.test(
      r.prelude,
    ) && !/:has\(\[data-slot='app-sidebar'\]\)/.test(r.prelude),
);

/** The token a rule gives as its text colour (`color: var(--m-...)`), or nothing when the rule is absent. */
const jeton = (corpsDeRegle: string) =>
  /^var\((--m-[a-z0-9-]+)\)$/.exec(declarations(corpsDeRegle).color ?? '')?.[1];
/**
 * The second line of the formation's block in the column (« Commencer », « Reprendre », 12 px): the token of its
 * state's own rule, else of its base rule, as the cascade gives it (review of the lot, FEUILLE-1 and TESTS-1).
 */
const LIGNE_DU_BLOC = `${COLONNE} [data-slot='formation-bloc-ligne']`;
const LIGNE_DU_BLOC_ICI =
  jeton(
    corps(
      `${COLONNE} [data-slot='formation-bloc'][aria-current='page'] [data-slot='formation-bloc-ligne']`,
    ),
  ) ??
  jeton(corps(LIGNE_DU_BLOC)) ??
  '';
const LIGNE_DU_BLOC_SURVOL =
  jeton(
    corps(
      `${COLONNE} [data-slot='formation-bloc']:hover [data-slot='formation-bloc-ligne']`,
      '@media (hover: hover)',
    ),
  ) ??
  jeton(corps(LIGNE_DU_BLOC)) ??
  '';

const SOMBRE = declarations(corps(`${MENU}, ${COLONNE}`));
const CLAIR = declarations(corps(`.light ${MENU}, .light ${COLONNE}`));
const THEMES = [
  // The grounds a reader can meet under the column's glass: the app's canvas and its nearest plain card.
  { nom: 'sombre', j: SOMBRE, sols: ['#000000', '#1c1c1e'] },
  { nom: 'clair', j: CLAIR, sols: ['#f1f3f7', '#ffffff'] },
] as const;

describe('le Menu, ses couleurs (A16 b et c)', () => {
  it('les deux themes declarent les memes jetons, et rien que des couleurs lisibles', () => {
    const noms = (j: Record<string, string>) =>
      Object.keys(j)
        .filter((k) => k.startsWith('--m-'))
        .sort();
    expect(noms(SOMBRE).length).toBeGreaterThanOrEqual(20);
    expect(noms(CLAIR)).toEqual(noms(SOMBRE));
    for (const j of [SOMBRE, CLAIR])
      for (const k of noms(j)) expect(() => couleur(j[k]!), k).not.toThrow();
  });

  it('chaque texte tient 4,5:1 sur le fond ou il se pose, en clair et en sombre (WCAG 1.4.3) ; chaque icone et chaque etat 3:1 (1.4.11)', () => {
    const faibles: string[] = [];
    for (const { nom, j, sols } of THEMES) {
      const c = (k: string) => couleur(j[k] ?? '');
      const fond = c('--m-fond');
      const carte = c('--m-carte');
      const paires: [string, Couleur, Couleur, number][] = [
        ['titre du Menu sur son fond', c('--m-texte'), fond, 4.5],
        ['libelle d une ligne sur sa carte', c('--m-texte'), carte, 4.5],
        ['nom d un groupe sur le fond du Menu', c('--m-texte-2'), fond, 4.5],
        ['texte secondaire sur une carte', c('--m-texte-2'), carte, 4.5],
        ['Deconnexion sur sa carte', c('--m-rouge'), carte, 4.5],
        ['mot de la recherche sur son champ', c('--m-recherche'), pose(c('--m-champ'), fond), 4.5],
        ['icone d une ligne sur sa carte', c('--m-accent'), carte, 3],
        ['segment : son mot sur la piste', c('--m-texte'), pose(c('--m-champ'), carte), 4.5],
        ['segment choisi : son mot sur son fond', c('--m-texte'), c('--m-segment'), 4.5],
        [
          'segment choisi : son lisere contre la piste',
          c('--m-segment-bord'),
          pose(c('--m-champ'), carte),
          3,
        ],
        ['titre compact sur son verre', c('--m-texte'), pose(c('--m-verre-titre'), fond), 4.5],
      ];
      // The column: its glass over each ground of the app, and its plain matter.
      for (const sol of [...sols.map((s) => pose(c('--m-verre'), couleur(s))), c('--m-plein')]) {
        paires.push(
          ['colonne : libelle d une ligne', c('--m-texte'), sol, 4.5],
          ['colonne : nom d un groupe, role du compte', c('--m-texte-2'), sol, 4.5],
          ['colonne : mot de la recherche', c('--m-recherche'), pose(c('--m-champ'), sol), 4.5],
          ['colonne : icone d une ligne', c('--m-accent'), sol, 3],
          [
            'colonne : libelle de la ligne ou l on est, sur sa teinte',
            c('--m-accent-ici'),
            pose(c('--m-ici'), sol),
            4.5,
          ],
          ['colonne : texte de la ligne survolee', c('--m-texte'), pose(c('--m-appui'), sol), 4.5],
          [
            'colonne : seconde ligne du bloc de la formation, sur la teinte de la page en cours',
            c(LIGNE_DU_BLOC_ICI),
            pose(c('--m-ici'), sol),
            4.5,
          ],
          [
            'colonne : seconde ligne du bloc de la formation, bloc survole',
            c(LIGNE_DU_BLOC_SURVOL),
            pose(c('--m-appui'), sol),
            4.5,
          ],
          [
            'colonne : lisere du segment choisi contre la piste',
            c('--m-segment-bord'),
            pose(c('--m-champ'), sol),
            3,
          ],
        );
      }
      for (const [quoi, texte, sol, seuil] of paires) {
        const r = contraste(texte, sol);
        if (r < seuil) faibles.push(`${nom} : ${quoi} : ${r.toFixed(2)} (${seuil} attendu)`);
      }
    }
    expect(faibles).toEqual([]);
    // Witnesses: the mock-up's own red and secondary grey fail here, and a chosen segment told by its ground alone
    // does not stand off its track.
    expect(contraste(couleur('#ff3b30'), couleur('#ffffff'))).toBeLessThan(4.5);
    expect(contraste(couleur('#6e6e73'), couleur('#ececf0'))).toBeLessThan(4.5);
    expect(
      contraste(
        couleur(CLAIR['--m-segment']!),
        pose(couleur(CLAIR['--m-champ']!), couleur(CLAIR['--m-carte']!)),
      ),
    ).toBeLessThan(3);
  });

  it('un seul accent : celui de la barre du bas, dans chaque theme', () => {
    const barre = (theme: string) =>
      declarations(corps(`${theme}[data-slot='app-bottom-nav']`))['--nav-actif'];
    expect(SOMBRE['--m-accent']).toBe(barre(''));
    expect(CLAIR['--m-accent']).toBe(barre('.light '));
    expect(SOMBRE['--m-accent']).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('le Menu du telephone', () => {
  it('une page entiere posee sur l ecran, qui passe SOUS la barre en verre comme sur un iPhone ; elle defile seule, et sa derniere carte finit au-dessus de la barre', () => {
    const m = declarations(corps(MENU));
    const barre = declarations(corps("[data-slot='app-bottom-nav']"));
    expect(m.position).toBe('fixed');
    // The whole screen: stopped at the bar's top it covered the bar's own hairline by a pixel (seen in the workshop).
    expect(m.inset).toBe('0');
    // Under the bar, whose glass then reads the Menu through it ; above the page it lies on.
    expect(Number(m['z-index'])).toBeLessThan(Number(barre['z-index']));
    expect(Number(m['z-index'])).toBeGreaterThan(10);
    // The room of the bar is kept at the foot of the Menu and for a line the keyboard brings into view: the bar's
    // cell is 3.5rem high, the same height here.
    expect(declarations(corps("[data-slot='app-bottom-nav'] > :is(a, button)")).height).toBe(
      '3.5rem',
    );
    expect(m.padding).toBe(
      'calc(22px + env(safe-area-inset-top)) 16px calc(3.5rem + env(safe-area-inset-bottom) + 32px)',
    );
    expect(m['scroll-padding-bottom']).toBe('calc(3.5rem + env(safe-area-inset-bottom) + 8px)');
    expect(m['overflow-y']).toBe('auto');
    expect(m['overscroll-behavior']).toBe('contain');
    expect(m.background).toBe('var(--m-fond)');
    expect(m['font-size']).toBe('17px');
    // On a computer the column is the Menu: the phone's is hidden there, at the width the column comes.
    expect(declarations(corps(MENU, '@media (min-width: 64rem)')).display).toBe('none');
  });

  it('ses cartes a 12 px, ses lignes a 48 px, un filet d un pixel d ecran qui part apres l icone', () => {
    const cartes = declarations(regle(`${MENU} nav ul,`)?.corps ?? '');
    expect(cartes['border-radius']).toBe('12px');
    expect(cartes['background-color']).toBe('var(--m-carte)');
    expect(declarations(corps(`${MENU} nav li > a`)).height).toBe('48px');
    const filet = declarations(corps(`${MENU} nav li + li > a::before`));
    expect(filet['border-top']).toBe('0.5px solid var(--m-filet)');
    // 16 px of padding, 22 px of icon, 14 px of gap.
    expect(filet.left).toBe('52px');
    const icone = declarations(corps(`${MENU} nav li > a > svg:first-child`));
    expect([icone.width, icone.height, icone['margin-right']]).toEqual(['22px', '22px', '14px']);
  });

  it('l appui se voit tout de suite, sans mouvement : un voile pose sur le fond de la carte, jamais a sa place', () => {
    const appui = regle(`${MENU} nav a:active`);
    expect(declarations(appui?.corps ?? '')).toEqual({
      'background-image': 'linear-gradient(var(--m-appui), var(--m-appui))',
    });
    expect(appui?.prelude ?? '').toContain("[data-slot='app-compte'] > form > button:active");
  });

  it('le titre compact : seulement la ou le defilement du Menu peut le montrer, jamais un obstacle au doigt ni au clavier', () => {
    expect(declarations(corps("[data-slot='app-menu-titre']")).display).toBe('none');
    const t = declarations(corps("[data-slot='app-menu-titre']", DEFILEMENT));
    expect(t.position).toBe('fixed');
    expect(t['pointer-events']).toBe('none');
    expect(t.opacity).toBe('0');
    // Tied to the Menu's own scroll, by name: a fixed box has no scroller of its own to follow.
    const m = declarations(corps(MENU, DEFILEMENT));
    expect(m['scroll-timeline']).toBe('--app-menu block');
    expect(t['animation-timeline']).toBe('--app-menu');
    // A line brought into view by the keyboard stops under the title, never behind it (WCAG 2.4.11).
    expect(m['scroll-padding-top']).toBe('calc(52px + env(safe-area-inset-top))');
    expect(t.height).toBe('calc(44px + env(safe-area-inset-top))');
  });

  it('« Apparence » : le mot garde sa place, la commande retrecit puis passe dessous, jamais dessus', () => {
    const ligne = declarations(corps(`${MENU} [data-slot='app-apparence']`));
    expect(ligne['flex-wrap']).toBe('wrap');
    expect(ligne.height).toBeUndefined();
    expect(declarations(corps(`${MENU} [data-slot='app-apparence'] > span`)).flex).toBe('none');
    const commande = declarations(corps(`${MENU} ${SEGMENTS}`));
    expect(commande.flex).toBe('1 1 150px');
    expect(commande['max-width']).toBe('192px');
  });

  it('sous un Menu ouvert, la page est hors de vue et hors de portee, la ou le Menu se montre', () => {
    const derriere = REGLES.find(
      (r) => r.prelude.startsWith(`body:has(${MENU})`) && /visibility/.test(r.corps),
    );
    expect(derriere?.contexte).toBe('@media not all and (min-width: 64rem)');
    expect(declarations(derriere?.corps ?? '')).toEqual({ visibility: 'hidden' });
    // The exact list, never « at least these »: one name more (the bar, the Menu itself) and the member loses the
    // very entry that closes the Menu (review TESTS-3). The skip link is in it: it targets the hidden page and would
    // show over the Menu (review FEUILLE-3).
    const liste = /:is\(([^)]*)\)/.exec(derriere?.prelude ?? '')?.[1] ?? '';
    expect(liste.split(',').map((s) => s.trim())).toEqual(
      [
        'app-contenu',
        'evitement',
        'legal-footer',
        'log-express-fab',
        'cookie-banner',
        'a2hs-hint',
        'ios-install-hint',
      ].map((slot) => `[data-slot='${slot}']`),
    );
    // And no rule at all, in any context, hides the bar or the Menu under an open Menu.
    const SOUS_UN_MENU = /^(?:html|body):has\(\[data-slot='app-menu'\]\)/;
    expect(
      REGLES.filter(
        (r) =>
          SOUS_UN_MENU.test(r.prelude) &&
          /(?:^|[;\s])(?:visibility|display|opacity)\s*:/.test(r.corps) &&
          /\[data-slot='app-(?:bottom-nav|menu)'\]/.test(r.prelude.replace(SOUS_UN_MENU, '')),
      ).map((r) => r.prelude),
    ).toEqual([]);
    // The shell names its content for this rule, and takes it out of reach itself: a rule of visibility can be undone
    // by a descendant (review FEUILLE-5), `inert` cannot.
    const coque = readFileSync(path.resolve(import.meta.dirname, 'app-shell.tsx'), 'utf8');
    expect(coque).toMatch(
      /<div data-slot="app-contenu" inert=\{menuOpen\} className="flex flex-1 flex-col lg:pl-64">/,
    );
    const disposition = readFileSync(
      path.resolve(import.meta.dirname, '../../app/layout.tsx'),
      'utf8',
    );
    expect(disposition).toMatch(/href="#main-content"\s+data-slot="evitement"/);
  });
});

describe('la colonne de l ordinateur', () => {
  it('cachee sous 64rem, la a 64rem (la largeur ou le contenu lui laisse sa place et ou la barre du bas s en va), large de 16rem', () => {
    const c = declarations(corps(COLONNE));
    expect(c.display).toBe('none');
    expect(c.position).toBe('fixed');
    expect(c.width).toBe('16rem');
    expect(declarations(corps(COLONNE, '@media (min-width: 64rem)')).display).toBe('flex');
    expect(
      REGLES.filter(
        (r) =>
          [COLONNE, MENU].includes(r.prelude) &&
          /@media \((?:min|max)-width: \d+px\)/.test(r.contexte),
      ),
    ).toEqual([]);
  });

  it('sa matiere : un verre opaque a 80 % au moins sans le flou, flou et sature, un filet d un pixel d ecran ; pleine quand la transparence est reduite ou que le navigateur ne floute pas', () => {
    const c = declarations(corps(COLONNE));
    for (const j of [SOMBRE, CLAIR]) {
      const verre = couleur(j['--m-verre'] ?? '');
      expect(verre.a).toBeGreaterThanOrEqual(0.8);
      expect(verre.a).toBeLessThan(1);
      expect(couleur(j['--m-plein'] ?? '')).toEqual({ ...verre, a: 1 });
      const titre = couleur(j['--m-verre-titre'] ?? '');
      expect(titre.a).toBeGreaterThanOrEqual(0.8);
      expect(couleur(j['--m-plein-titre'] ?? '')).toEqual({ ...titre, a: 1 });
    }
    expect(c.background).toBe('var(--m-verre)');
    expect(c['backdrop-filter']).toBe('saturate(180%) blur(20px)');
    expect(c['-webkit-backdrop-filter']).toBe(c['backdrop-filter']);
    expect(c['border-right']).toBe('0.5px solid var(--m-filet)');
    const reduite = declarations(corps(COLONNE, '@media (prefers-reduced-transparency: reduce)'));
    expect(reduite.background).toBe('var(--m-plein)');
    expect(reduite['backdrop-filter']).toBe('none');
    expect(declarations(corps(COLONNE, SANS_FLOU))).toEqual({ background: 'var(--m-plein)' });
  });

  it('une ligne de 32 px ; la ligne ou l on est : sa teinte, son libelle en bleu et plus gras, sans trait ni lueur', () => {
    expect(declarations(corps(`${COLONNE} nav li > a`)).height).toBe('32px');
    expect(declarations(corps(`${COLONNE} nav a[aria-current='page']`))).toEqual({
      background: 'var(--m-ici)',
      color: 'var(--m-accent-ici)',
      'font-weight': '600',
    });
    expect(DU_MENU.filter((r) => /::(before|after)/.test(r.prelude)).map((r) => r.prelude)).toEqual(
      [`${MENU} nav li + li > a::before`],
    );
  });

  it('la liste defile sous un pied fixe : son fondu de 36 px, la meme place sous sa derniere ligne et pour une ligne amenee au clavier', () => {
    const liste = declarations(corps(`${COLONNE} > nav`));
    expect(liste['overflow-y']).toBe('auto');
    expect(liste['mask-image']).toBe(
      'linear-gradient(to bottom, #000 calc(100% - 36px), transparent)',
    );
    expect(liste['-webkit-mask-image']).toBe(liste['mask-image']);
    expect(liste.padding).toBe('8px 10px 36px');
    expect(liste['scroll-padding-bottom']).toBe('36px');
  });
});

describe('le Menu, ce qui vaut pour ses deux ecrans', () => {
  it('chaque survol vit sous @media (hover: hover) ; rien ne bouge, sauf le titre compact que le defilement montre', () => {
    const survols = DU_MENU.filter((r) => r.prelude.includes(':hover'));
    expect(survols.length).toBeGreaterThan(0);
    expect(
      survols.filter((r) => !r.contexte.includes('@media (hover: hover)')).map((r) => r.prelude),
    ).toEqual([]);
    // The one `transform` is the one that takes the block's own press away in the Menu (`none`).
    expect(
      DU_MENU.filter((r) =>
        /(?:^|[;\s])(transform|animation|transition)(?:-[a-z]+)?\s*:/.test(r.corps),
      ).map((r) => [r.prelude, declarations(r.corps).transform ?? 'aucun']),
    ).toEqual([
      ["[data-slot='app-menu-titre']", 'aucun'],
      [`${MENU} [data-slot='formation-bloc']:active`, 'none'],
    ]);
  });

  it('aucune ombre, sauf le segment choisi (son lisere, son relief) et le filet de la touche du raccourci', () => {
    const ombres = DU_MENU.filter((r) =>
      /(?:^|[;\s])box-shadow\s*:(?!\s*none\s*(?:;|$))/.test(r.corps),
    );
    expect(ombres.map((r) => r.prelude.split(',')[0]!.trim())).toEqual([
      `${SEGMENTS} > label:has(> input:checked)`,
      "[data-slot='app-recherche'] > kbd",
    ]);
  });

  it('l apparence : de vrais boutons radio, invisibles mais presents sur tout leur segment ; le segment choisi a un lisere, et se dit aussi sans couleur', () => {
    const bouton = declarations(corps(`${SEGMENTS} > label > input`));
    expect([bouton.position, bouton.inset, bouton.opacity]).toEqual(['absolute', '0', '0']);
    // Never `display: none` nor `visibility: hidden`: the keyboard and a reader would lose the buttons.
    expect(bouton.display).toBeUndefined();
    expect(bouton.visibility).toBeUndefined();
    const choisi = regle(`${SEGMENTS} > label:has(> input:checked)`);
    const d = declarations(choisi?.corps ?? '');
    expect(d.background).toBe('var(--m-segment)');
    expect(d['box-shadow']).toMatch(/^0 0 0 1px var\(--m-segment-bord\),/);
    // Before the hydration: the segment of the theme already on <html>, so nothing jumps for a member in Clair or in
    // Sombre. Known and left (review FEUILLE-6): for a member in Auto, <html> carries the theme in use, never his
    // choice, so the column shows that theme chosen for an instant, then Auto.
    expect(choisi?.prelude).toContain(
      `html.dark ${SEGMENTS}:not(:has(input:checked)) > label:has(> input[value='dark'])`,
    );
    expect(choisi?.prelude).toContain(
      `html.light ${SEGMENTS}:not(:has(input:checked)) > label:has(> input[value='light'])`,
    );
    // The rail keeps its 2 px around the segments: the shared reset must not take them.
    expect(declarations(corps(SEGMENTS)).padding).toBe('2px');
    expect(
      REGLES.filter((r) => /:is\(h1, h2, p, ul[^)]*fieldset/.test(r.prelude)).map((r) => r.prelude),
    ).toEqual([]);
    expect(corps(`${SEGMENTS} > label:has(> input:focus-visible)`)).toContain(
      'outline: 2px solid var(--m-accent)',
    );
    // High contrast (review FEUILLE-2): the chosen segment is told by its border, never by an outline. The focus is
    // an outline, and in a group of radio buttons the segment that has the focus is always the chosen one: with two
    // outlines of the same weight, the later rule won and the focus was never seen. Each segment keeps a border of
    // the ground's colour (a transparent one would be drawn by the system), the chosen one takes Highlight.
    const HAUT = '@media (forced-colors: active)';
    const rang = (prelude: string) =>
      REGLES.findIndex((r) => r.prelude === prelude && r.contexte === HAUT);
    expect(declarations(corps(`${SEGMENTS} > label`, HAUT))).toEqual({
      border: '2px solid Canvas',
    });
    expect(declarations(corps(`${SEGMENTS} > label:has(> input:checked)`, HAUT))).toEqual({
      'border-color': 'Highlight',
    });
    expect(declarations(corps(`${SEGMENTS} > label:has(> input:focus-visible)`, HAUT))).toEqual({
      outline: '3px solid CanvasText',
      'outline-offset': '2px',
    });
    expect(rang(`${SEGMENTS} > label:has(> input:focus-visible)`)).toBeGreaterThan(
      rang(`${SEGMENTS} > label:has(> input:checked)`),
    );
  });

  it('au clavier : un contour dans la ligne, sans le halo de l app ; en contraste eleve il est plus epais et en CanvasText ; le bloc de la formation garde le sien, dehors', () => {
    const cible = `:is(${MENU}, ${COLONNE}) :is(a, button):not([data-slot='formation-bloc']):focus-visible`;
    expect(declarations(corps(cible))).toEqual({
      outline: '2px solid var(--m-accent)',
      'outline-offset': '-2px',
      'box-shadow': 'none',
    });
    expect(declarations(corps(cible, '@media (forced-colors: active)'))).toEqual({
      outline: '3px solid CanvasText',
      'outline-offset': '-3px',
    });
  });

  it('le nom du compte se lit en entier : un nom long passe a la ligne, il n est jamais coupe (WCAG 1.4.12)', () => {
    const nom = declarations(corps("[data-slot='app-compte-qui'] > p > span:first-child"));
    expect([nom['white-space'], nom['overflow-wrap'], nom['font-weight']]).toEqual([
      'normal',
      'anywhere',
      '600',
    ]);
    // No other rule of the two screens puts the name back on one line, whatever its context.
    expect(
      REGLES.filter(
        (r) =>
          r.prelude !== "[data-slot='app-compte-qui'] > p > span" &&
          /app-compte-qui'\] > p > span(?!:last-child)/.test(r.prelude) &&
          /nowrap|line-clamp|text-overflow/.test(r.corps),
      ),
    ).toEqual([]);
  });

  it('les encarts epingles prennent la boite de l ecran, et rien ne s affiche quand le membre n en a aucun', () => {
    // One column that cannot grow with what it holds. An `auto` track takes the width of its longest line (the title
    // of an objective, which the component cuts on purpose): the card then ran out of the column, over the page. Seen
    // in the workshop, the first time a member with an objective was drawn there.
    expect(declarations(corps("[data-slot='app-epingles']"))).toEqual({
      display: 'grid',
      'grid-template-columns': 'minmax(0, 1fr)',
    });
    expect(declarations(corps("[data-slot='app-epingles']:not(:has(a))")).display).toBe('none');
    expect(declarations(corps("[data-slot='app-epingles'] a")).border).toBe('0');
    expect(declarations(corps(`${COLONNE} [data-slot='app-epingles'] a`)).background).toBe(
      'transparent',
    );
    // The rank's badge is cut out of its card by a ring of the card's own ground: it follows the new grounds, or it
    // shows as a grey circle on the Menu's white card (review FEUILLE-4).
    expect(declarations(corps(`${MENU} [data-slot='rank-footer']`))).toEqual({
      '--bg-2': 'var(--m-carte)',
    });
    expect(declarations(corps(`${COLONNE} [data-slot='rank-footer']`))).toEqual({
      '--bg-2': 'var(--m-plein)',
    });
  });

  // Review TESTS-4: every test above reads ONE rule by its exact selector, never the cascade. For the properties that
  // carry the two screens (where they sit, what they cover, whether they show), every rule that declares one on the
  // Menu or on the column themselves is listed here: a new one, in any context, reddens and is read.
  it('ce qui pose le Menu et la colonne sur l ecran n est declare que par les regles connues', () => {
    const PORTEUSES = ['position', 'inset', 'z-index', 'display', 'visibility', 'overflow-y'];
    /** The selectors of a rule: its prelude cut at the commas that are not inside a parenthesis (`:is(a, b) c`). */
    const selecteurs = (prelude: string) => {
      const liste: string[] = [];
      let fond = 0;
      let courant = '';
      for (const c of prelude) {
        if (c === '(') fond++;
        if (c === ')') fond--;
        if (c === ',' && fond === 0) {
          liste.push(courant.trim());
          courant = '';
        } else courant += c;
      }
      return [...liste, courant.trim()];
    };
    // Witness of the cut: a line of the two screens is not the screen itself.
    expect(selecteurs(`:is(${MENU}, ${COLONNE}) nav a`)).toEqual([
      `:is(${MENU}, ${COLONNE}) nav a`,
    ]);
    const vues = REGLES.filter((r) =>
      selecteurs(r.prelude).some((s) => /\[data-slot='app-(?:menu|sidebar)'\]$/.test(s)),
    )
      .map((r) => {
        const noms = Object.keys(declarations(r.corps)).filter((k) => PORTEUSES.includes(k));
        return [r.contexte, r.prelude, noms.join(' ')];
      })
      .filter(([, , noms]) => noms !== '');
    expect(vues).toEqual([
      ['', MENU, 'position inset z-index display overflow-y'],
      ['@media (min-width: 64rem)', MENU, 'display'],
      ['', COLONNE, 'position inset z-index display'],
      ['@media (min-width: 64rem)', COLONNE, 'display'],
    ]);
  });
});
