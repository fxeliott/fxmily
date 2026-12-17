// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, render } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Visuel p9, P9-A2: the entry of the formation (its pile, its line under the title, its type, its
 * spacing), what it says of every module, and the shell's block, guarded on the files and on rendered components. New
 * guards only, in their own file: those of p8 stay in formation-langage.test.ts and page.test.tsx. Fictive data only.
 */
const { ouMock } = vi.hoisted(() => ({ ouMock: vi.fn() }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
  formationPermise: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: async () => ({}), ouEnEst: ouMock }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import {
  FormationBlocContenu,
  FormationReprise,
  ligneDeReprise,
} from '@/components/pedagogie/formation-nav';
import { MethodeVue, modulesSansVideo } from '@/components/pedagogie/methode-vue';
import { ParcoursVue } from '@/components/pedagogie/parcours-vue';
import { PileDesPlaques, RANGS_MAX } from '@/components/pedagogie/plaques';
import { formulesInterdites } from '@/lib/pedagogie/constants';
import { COPY } from '@/lib/pedagogie/copy';
import { OBJECTIFS } from '@/lib/pedagogie/objectifs';
import { chaineOuverte, numeroAffiche, publication, type ModuleId } from '@/lib/pedagogie/parcours';
import {
  methodeDuParcours,
  resumeParcours,
  stationsDuParcours,
} from '@/lib/pedagogie/vue-parcours';
import { TOUS } from '@/lib/pedagogie/tous-publies.test-aide';

afterEach(() => {
  cleanup();
  ouMock.mockReset();
});

const sansCommentaires = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const CSS = readFileSync(path.join(import.meta.dirname, 'formation.css'), 'utf8');
const GLOBALS = sansCommentaires(
  readFileSync(path.join(import.meta.dirname, '..', 'globals.css'), 'utf8'),
);

type Regle = { prelude: string; corps: string; contexte: string };

/** Every rule of a sheet without comments, with the at-rule that holds it ('' at the top level), bodies on one line. */
function regles(css: string, contexte = ''): Regle[] {
  const sortie: Regle[] = [];
  let i = 0;
  while (i < css.length) {
    const ouvre = css.indexOf('{', i);
    if (ouvre < 0) break;
    const avant = css.slice(i, ouvre);
    const prelude = avant
      .slice(avant.lastIndexOf(';') + 1)
      .trim()
      .replace(/\s+/g, ' ');
    let profondeur = 1;
    let j = ouvre + 1;
    while (j < css.length && profondeur > 0) {
      if (css[j] === '{') profondeur++;
      else if (css[j] === '}') profondeur--;
      j++;
    }
    const interieur = css.slice(ouvre + 1, j - 1);
    if (/^@(media|supports|layer|container)\b/.test(prelude))
      sortie.push(...regles(interieur, prelude));
    else sortie.push({ prelude, corps: interieur.replace(/\s+/g, ' ').trim(), contexte });
    i = j;
  }
  return sortie;
}
const FORMATION = regles(sansCommentaires(CSS));
const COQUE = regles(GLOBALS);

/** The bodies of the rules of exactly this selector, in this at-rule ('' at the top level). */
const corps = (prelude: string, contexte = '') =>
  FORMATION.filter((r) => r.prelude === prelude && r.contexte === contexte).map((r) => r.corps);

/** Accents removed (the source stays ASCII): NFD, then the combining marks dropped. */
const MARQUES = new RegExp(`[${String.fromCodePoint(0x300)}-${String.fromCodePoint(0x36f)}]`, 'g');
const sansAccents = (s: string) => s.normalize('NFD').replace(MARQUES, '');
const INSECABLE = String.fromCodePoint(0xa0);

/** The seven modules of the path, in their order (parcours.ts). */
const SEPT: readonly ModuleId[] = [
  'independance-education',
  'parametres-tradingview',
  'prop-firms',
  'comprehension-de-marche',
  'analyse-technique-et-gestion',
  'gestion-du-risque',
  'sites-importants',
];

// Written for five open modules, these tests read the publication of `TOUS`
// (tous-publies.test-aide.ts) through the mock of parcours ; `pub.p = null` gives back the single source.
const pub = vi.hoisted(() => ({ p: null as ReadonlySet<string> | null }));
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return {
    ...vrai,
    get PUBLICATION() {
      return pub.p ?? vrai.PUBLICATION;
    },
  };
});
pub.p = TOUS;

describe('la pile de l entree, dans son cadre', () => {
  const pile = (derriere: readonly ModuleId[]) =>
    render(
      createElement(PileDesPlaques, {
        devant: createElement('div', { className: 'fx-plaque fx-pile-devant' }),
        derriere,
      }),
    ).container.querySelector<HTMLElement>('.fx-pile')!;

  it('six modules ouverts : trois cartes derriere au plus, rangs 1 a 3, leur nombre pose par le serveur', () => {
    expect(RANGS_MAX).toBe(3);
    const p = pile(SEPT.slice(1, 6));
    const cartes = [...p.querySelectorAll<HTMLElement>('.fx-pile-plaque')];
    expect(cartes.map((c) => c.style.getPropertyValue('--fx-rang'))).toEqual(['1', '2', '3']);
    // No plate any more (REGLES l.536, PORT-b): a module without its cover of D26 is a calm tile, no image.
    expect(cartes.map((c) => c.querySelector('img'))).toEqual([null, null, null]);
    expect(cartes.map((c) => c.querySelectorAll('.fx-tuile').length)).toEqual([1, 1, 1]);
    expect(p.style.getPropertyValue('--fx-rangs')).toBe('3');
  });

  it('une carte derriere : --fx-rangs a 1 ; aucune : 0', () => {
    expect(pile(SEPT.slice(1, 2)).style.getPropertyValue('--fx-rangs')).toBe('1');
    cleanup();
    expect(pile([]).style.getPropertyValue('--fx-rangs')).toBe('0');
  });

  it('la reserve et le retrait se lisent dans --fx-rangs, plus aucun 4 ecrit en dur ; un pas de 12 a 28 px', () => {
    const [base] = corps('[data-formation] .fx-pile');
    expect(base).toContain(
      `padding: calc(var(--fx-rangs, ${RANGS_MAX}) * var(--fx-pile-haut)) 0 0;`,
    );
    // Inside the page's margins, never across them (the phone's pile used to span the screen).
    expect(base).not.toMatch(/margin-inline:/);
    expect(corps('[data-formation] .fx-pile-scene')[0]).toContain(
      `margin-right: calc(var(--fx-rangs, ${RANGS_MAX}) * var(--fx-pile-droite));`,
    );
    expect(sansCommentaires(CSS)).not.toMatch(
      /\b4 \* var\(--fx-pile-haut\)|\(4 - var\(--fx-rang\)\)/,
    );
    const haut = /--fx-pile-haut: clamp\((\d+)px, [\d.]+vw, (\d+)px\);/.exec(base!);
    expect([Number(haut?.[1]) >= 12, Number(haut?.[2]) <= 28]).toEqual([true, true]);
    const [large] = corps('[data-formation] .fx-pile', '@media (min-width: 640px)');
    const pas = Number(/--fx-pile-haut: (\d+)px;/.exec(large!)?.[1]);
    expect(pas >= 12 && pas <= 28).toBe(true);
  });
});

/**
 * K8-53: the end of the cascade of the pile, delay included: the card of rank 1 starts last, at the base delay plus
 * (number of cards - 1) steps, then plays its whole duration. The number is `--fx-rangs` (a `4` written in the old one).
 */
function finDeLaCascade(regle: string, rangs: number): number {
  const duree = Number(/animation: fx-poser (\d+)ms/.exec(regle)?.[1]);
  const delai =
    /animation-delay: calc\((\d+)ms \+ \((?:var\(--fx-rangs(?:, \d+)?\)|(\d+)) - var\(--fx-rang\)\) \* (\d+)ms\);/.exec(
      regle,
    );
  if (!delai || !Number.isFinite(duree)) throw new Error('cascade illisible');
  const nombre = delai[2] === undefined ? rangs : Number(delai[2]);
  return Number(delai[1]) + (nombre - 1) * Number(delai[3]) + duree;
}

describe('la cascade de la pile', () => {
  it('elle finit en 800 ms au plus, delai compris, au nombre maximal de cartes', () => {
    const regle = corps('[data-formation] .fx-pile-plaque').find((c) => c.includes('animation:'));
    expect(finDeLaCascade(regle!, RANGS_MAX)).toBeLessThanOrEqual(800);
  });

  it('temoin : la formule de p8 finissait a 940 ms', () => {
    const p8 =
      'animation: fx-poser 650ms linear(0, 1) both; animation-delay: calc(80ms + (4 - var(--fx-rang)) * 70ms);';
    expect(finDeLaCascade(p8, RANGS_MAX)).toBe(940);
  });
});

type Rgb = readonly [number, number, number];
function jetons(nom: string): Record<string, string> {
  const bloc = new RegExp(`/\\* ${nom} debut \\*/([\\s\\S]*?)/\\* ${nom} fin \\*/`).exec(CSS);
  if (!bloc) throw new Error(`bloc ${nom} absent`);
  return Object.fromEntries(
    [...bloc[1]!.matchAll(/(--fx-[a-z0-9-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]),
  );
}
function rgb(hex: string | undefined): Rgb {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? '');
  if (!m) throw new Error(`couleur illisible : ${hex}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}
function luminance([r, g, b]: Rgb): number {
  const lin = (x: number) => {
    const s = x / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function contraste(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
/** The floor laid at opacity `o` over what lies under it (a cover), channel by channel. */
const pose = (sol: Rgb, dessous: Rgb, o: number): Rgb => [
  sol[0] * o + dessous[0] * (1 - o),
  sol[1] * o + dessous[1] * (1 - o),
  sol[2] * o + dessous[2] * (1 - o),
];

type Geometrie = {
  readonly hauteurPile: number;
  readonly retrait: number;
  readonly fondu: { readonly hauteur: number; readonly plein: number } | null;
};

/**
 * A1-3: the opacity of the floor under the top of the surtitre's first line on the phone (one column). The text rises
 * `retrait` px into the pile ; the fade of the pile covers its bottom `hauteur` (a fraction of its height), opaque
 * from `plein` of it on. The composed pair is then judged like an opaque one (the guards of p8 only judge opaque pairs).
 */
function solSousLeSurtitre(g: Geometrie): number {
  if (g.retrait <= 0) return 1;
  if (!g.fondu) return 0;
  const debut = g.hauteurPile * (1 - g.fondu.hauteur);
  const ligne = g.hauteurPile - g.retrait;
  if (ligne <= debut) return 0;
  return Math.min(1, (ligne - debut) / (g.hauteurPile * g.fondu.hauteur * g.fondu.plein));
}

/**
 * Does a rule of this context apply at `largeur` px? Its widths read ; a forced-colors block only in forced colours
 * (`forcees`), never as the normal layout ; any other condition counted as met (worst case).
 */
function sApplique(contexte: string, largeur: number, forcees = false): boolean {
  if (!forcees && contexte.includes('(forced-colors: active)')) return false;
  for (const [, borne, n] of contexte.matchAll(/\((min|max)-width: (\d+)px\)/g))
    if (borne === 'min' ? largeur < Number(n) : largeur > Number(n)) return false;
  return true;
}

/**
 * The bodies of a selector at `largeur` px, in the order of the sheet: the top level and every @media that applies,
 * forced colours on (`forcees`) or off.
 */
const cascade = (sheet: readonly Regle[], prelude: string, largeur: number, forcees = false) =>
  sheet
    .filter((r) => r.prelude === prelude && sApplique(r.contexte, largeur, forcees))
    .map((r) => r.corps)
    .join(' ');

/** The last value a cascade gives (at equal weight the later rule wins). */
const derniere = (lu: string, motif: RegExp) => [...lu.matchAll(motif)].at(-1);

/**
 * The geometry a sheet writes at `largeur` px wide (16 px margins), ONE reader for today's sheet and for its witness
 * (RP9-6 b): the step and the ranks of the pile (its reserve `calc(N * var(--fx-pile-haut) + E)`, N read in the
 * fallback of `--fx-rangs`), the inset of its scene, the rise of the text and the fade, every @media that applies read.
 */
function geometrie(sheet: readonly Regle[], largeur: number): Geometrie {
  const pile = cascade(sheet, '[data-formation] .fx-pile', largeur);
  const haut = derniere(pile, /--fx-pile-haut: clamp\((\d+)px, ([\d.]+)vw, (\d+)px\);/g);
  const droite = derniere(pile, /--fx-pile-droite: (\d+)px;/g);
  const reserve = derniere(
    pile,
    /padding: calc\((?:var\(--fx-rangs, (\d+)\)|(\d+)) \* var\(--fx-pile-haut\)(?: \+ (\d+)px)?\)/g,
  );
  if (!haut || !droite || !reserve) throw new Error('pile illisible');
  const pas = Math.min(
    Number(haut[3]),
    Math.max(Number(haut[1]), (Number(haut[2]) * largeur) / 100),
  );
  const rangs = Number(reserve[1] ?? reserve[2]);
  const scene = cascade(sheet, '[data-formation] .fx-pile-scene', largeur);
  const inset = /margin-right: calc\(var\(--fx-rangs, \d+\) \* var\(--fx-pile-droite\)\);/.test(
    scene,
  )
    ? rangs * Number(droite[1])
    : 0;
  const montee = derniere(
    cascade(sheet, '[data-formation] .fx-entree .fx-heros-texte', largeur),
    /margin-top: (-?\d+)px;/g,
  );
  const fondu = cascade(sheet, '[data-formation] .fx-pile::after', largeur);
  return {
    hauteurPile: rangs * pas + Number(reserve[3] ?? 0) + ((largeur - 2 * 16 - inset) * 9) / 16,
    retrait: montee ? -Number(montee[1]) : 0,
    fondu:
      fondu === '' || /display: none/.test(fondu)
        ? null
        : {
            hauteur: Number(derniere(fondu, /height: (\d+)%;/g)?.[1]) / 100,
            plein: Number(derniere(fondu, /var\(--fx-sol\) (\d+)%/g)?.[1]) / 100,
          },
  };
}
const geometrieDuCode = (largeur: number) => geometrie(FORMATION, largeur);

/** The rules of p8 (d7738685) this reader reads, copied from that commit: four ranks plus 24 px, the plate the page's
 * width, the text risen 72 px into a fade of 42 % opaque from 70 % of it (A1-3). */
const P8 = regles(`
[data-formation] .fx-pile {
  --fx-pile-haut: clamp(24px, 9vw, 38px);
  --fx-pile-droite: 3px;
  --fx-pile-echelle: 0.06;
  margin-inline: calc(-1 * var(--fx-marge));
  padding: calc(4 * var(--fx-pile-haut) + 24px) var(--fx-marge) 0;
  overflow: hidden;
}
[data-formation] .fx-pile::after {
  height: 42%;
  background: linear-gradient(to bottom, transparent, var(--fx-sol) 70%);
}
[data-formation] .fx-pile-scene {
  position: relative;
}
[data-formation] .fx-entree .fx-heros-texte {
  margin-top: -72px;
}
`);
const geometrieP8 = (largeur: number) => geometrie(P8, largeur);

describe('le surtitre de l entree sur un sol plein', () => {
  const clair = jetons('JETONS-CLAIR');
  const sombre = jetons('JETONS-SOMBRE');
  const paire = (g: Geometrie) => {
    const o = solSousLeSurtitre(g);
    return {
      // At worst: a black cover under the light floor, a white one under the dark floor.
      clair: contraste(rgb(clair['--fx-t2']), pose(rgb(clair['--fx-sol']), [0, 0, 0], o)),
      sombre: contraste(rgb(sombre['--fx-t2']), pose(rgb(sombre['--fx-sol']), [255, 255, 255], o)),
    };
  };

  it.each([320, 375, 430])('a %i px de large, 4,5:1 au moins dans les deux themes', (largeur) => {
    const p = paire(geometrieDuCode(largeur));
    expect([largeur, p.clair >= 4.5, p.sombre >= 4.5]).toEqual([largeur, true, true]);
  });

  it('temoin : la geometrie de p8 tombait sous 4,5:1 en clair a 320, 375 et 430 px', () => {
    const mesures = [320, 375, 430].map((l) => paire(geometrieP8(l)).clair);
    expect(mesures.every((c) => c < 4.5)).toBe(true);
    expect(mesures[0]).toBeCloseTo(2.17, 1);
  });

  it('temoin du lecteur : un retrait remis sous une @media qui s applique est vu', () => {
    const remis = regles(
      `${sansCommentaires(CSS)}\n@media (max-width: 639px) { [data-formation] .fx-entree .fx-heros-texte { margin-top: -72px; } }`,
    );
    expect(geometrie(remis, 375).retrait).toBe(72);
    expect(paire(geometrie(remis, 375)).clair < 4.5).toBe(true);
    expect(geometrie(remis, 700).retrait).toBe(0);
  });
});

describe('typographie et rythme de la formation (visuel p9 §4)', () => {
  it('interlettrage 0 sur le texte courant ; negatif des 32 px seulement, -0,02 em au plus ; positif en capitales seulement', () => {
    const racine = FORMATION.find(
      (r) =>
        r.prelude === '[data-formation]' && r.contexte === '' && /(^|[;\s])font:/.test(r.corps),
    );
    expect(racine?.corps).toMatch(/(^|[;\s])letter-spacing: 0;/);
    expect(racine?.corps).toMatch(/font-feature-settings: 'cv05' 1;/);
    const fautives = FORMATION.flatMap((r) => {
      const m = /(?:^|[;\s])letter-spacing: (-?[\d.]+)(em|px)?;/.exec(r.corps);
      if (!m || Number(m[1]) === 0) return [];
      if (Number(m[1]) > 0) return /text-transform: uppercase;/.test(r.corps) ? [] : [r.prelude];
      const taille =
        /font-size: clamp\((\d+)px,/.exec(r.corps) ?? /font-size: (\d+)px;/.exec(r.corps);
      return Number(taille?.[1] ?? 0) >= 32 && m[2] === 'em' && Number(m[1]) >= -0.02
        ? []
        : [r.prelude];
    });
    expect(fautives).toEqual([]);
    expect(corps('[data-formation] .fx-titre')[0]).toMatch(/letter-spacing: -0\.02em;/);
    // RP9-6 (a): the title never goes under 32 px, so no tracking is negative under 32 px.
    expect(corps('[data-formation] .fx-titre')[0]).toMatch(/font-size: clamp\(32px, /);
  });

  it('un espacement fixe entre sections, le meme avant le pied de page : 48 px au telephone, 64 px au bureau', () => {
    const [page] = corps('[data-formation] .fx-page');
    expect(page).toMatch(/(^|[;\s])gap: 48px;/);
    expect(page).toMatch(/padding-block: 16px 48px;/);
    const [bureau] = corps('[data-formation] .fx-page', '@media (min-width: 1024px)');
    expect(bureau).toMatch(/(^|[;\s])gap: 64px;/);
    expect(bureau).toMatch(/padding-block: 48px 64px;/);
  });
});

describe('la ligne sous le titre de l entree (visuel p9 §4)', () => {
  /** Each know-how the line names, and the real objectives of the open modules it comes from (objectifs.ts). */
  const SAVOIRS: readonly (readonly [string, readonly string[]])[] = [
    [
      'lire le marche',
      ['comprehension-de-marche.situer-le-contexte', 'comprehension-de-marche.lire-la-cloture'],
    ],
    [
      'ecrire ton scenario et ton risque',
      [
        'analyse-technique-et-gestion.construire-scenario-et-invalidation',
        'analyse-technique-et-gestion.calculer-le-rr',
        'prop-firms.calculer-la-marge-journaliere',
      ],
    ],
    ['decider avec ton plan', ['independance-education.juger-sur-le-plan']],
  ];

  // This guard once described a line that COUNTED the open modules (« {n} premiers modules ») ; with module 1 alone
  // that line is false. Same rigour, new form: the promise counts nothing ; the planned and the open modules are two
  // sentences whose numbers come from the data.
  it('chaque savoir-faire nomme vient d un objectif reel d un module ouvert ; aucun gain, aucun resultat promis', () => {
    const ligne = sansAccents(COPY['entree.promesse']);
    const ouverts = new Set<string>(chaineOuverte().map((m) => m.id));
    for (const [savoir, ids] of SAVOIRS) {
      expect([savoir, ligne.includes(savoir)]).toEqual([savoir, true]);
      for (const id of ids) {
        const objectif = OBJECTIFS.find((o) => o.id === id);
        expect([id, objectif !== undefined && ouverts.has(objectif.module)]).toEqual([id, true]);
      }
    }
    expect(ligne).not.toMatch(/\{|module/i);
    // A published module is « disponible », never « ouvert » (the word of what the member can open, station by
    // station) ; as strict, only the word changes.
    expect(COPY['entree.modules.un']).toMatch(/^\{total\} modules .*le premier est disponible/);
    expect(COPY['entree.modules.un']).not.toMatch(/\{n\}/);
    expect(COPY['entree.modules.plusieurs']).toMatch(
      /^\{total\} modules .*les \{n\} premiers sont disponibles/,
    );
    const cles = ['entree.promesse', 'entree.modules.un', 'entree.modules.plusieurs'] as const;
    for (const cle of cles) {
      const texte = sansAccents(COPY[cle]);
      expect([cle, /gagn|gain|rentab|profit|argent|revenu|euro|resultat|\d/i.test(texte)]).toEqual([
        cle,
        false,
      ]);
      expect(formulesInterdites(COPY[cle])).toEqual([]);
    }
  });
});

describe('ce qui se dit de chaque module se verifie sur toute la chaine ouverte', () => {
  it('les textes qui parlent de chaque module sont les deux verifies ici, aucun autre', () => {
    const disent = Object.entries(COPY)
      .filter(([, valeur]) => /chaque module|dans chacun/i.test(sansAccents(valeur)))
      .map(([cle]) => cle)
      .sort();
    expect(disent).toEqual(['entree.texte', 'methode.titre']);
  });

  it('le texte d entree ne promet la video d abord que quand le module en a une', () => {
    // Witness: the module opened without a video (product decision) is in the open chain.
    expect(chaineOuverte().some((m) => !m.etapes.some((e) => e.type === 'video'))).toBe(true);
    expect(sansAccents(COPY['entree.texte'])).toMatch(/toute la video quand il en a une/);
  });

  it('la methode : chaque module ouvert suit le chemin dessine, ou ce qui lui manque est ecrit sous lui', () => {
    const methode = methodeDuParcours();
    const noeuds = methode.etapes.map((e) => e.type);
    const manques = chaineOuverte().map(
      (m) => [m.id, noeuds.filter((t) => !m.etapes.some((e) => e.type === t))] as const,
    );
    // The video is the one thing a module may lack: any other gap would be said by no note.
    for (const [id, manque] of manques)
      expect([id, manque.every((t) => t === 'video')]).toEqual([id, true]);
    const sansVideo = manques
      .filter(([, manque]) => manque.length > 0)
      .map(([id]) => numeroAffiche(id));
    expect(sansVideo).toHaveLength(1);
    expect(modulesSansVideo()).toEqual(sansVideo);
    const { container } = render(createElement(MethodeVue, { methode }));
    const notes = [...container.querySelectorAll('.fx-methode-note')].map((p) => p.textContent);
    expect(notes).toContain(
      COPY['methode.sans-video.un'].replace('{liste}', () => String(sansVideo[0])),
    );
  });
});

// A16 (product decision: the classic bar). Two presses shrank in the shell, the tab's round and
// the block ; the round is gone and the bar that replaces it never moves under a press (components/nav/barre-du-bas.test.ts
// refuses any transform or transition in it). One press is left to calm, the block's: the sweep now also takes any press
// of the bar, should one ever shrink.
describe('mouvement reduit : le bloc de la coque ne s ecrase plus a l appui, la barre ne bouge jamais', () => {
  it('chaque appui qui reduit (scale) a sa version sans reduction sous prefers-reduced-motion', () => {
    const appuis = COQUE.filter(
      (r) =>
        !r.contexte.includes('prefers-reduced-motion') &&
        /formation-bloc|app-bottom-nav/.test(r.prelude) &&
        r.prelude.includes(':active') &&
        /scale\(/.test(r.corps),
    );
    expect(appuis.map((r) => r.prelude)).toEqual(["[data-slot='formation-bloc']:active"]);
    for (const appui of appuis) {
      const reduit = COQUE.find(
        (r) => r.contexte.includes('prefers-reduced-motion: reduce') && r.prelude === appui.prelude,
      );
      const sansEcrasement =
        reduit !== undefined && /transform:/.test(reduit.corps) && !/scale\(/.test(reduit.corps);
      expect([appui.prelude, sansEcrasement]).toEqual([appui.prelude, true]);
      // RP9-6 (c): at equal weight the later rule wins, so the reduced one comes after the press it calms.
      expect([appui.prelude, COQUE.indexOf(reduit!) > COQUE.indexOf(appui)]).toEqual([
        appui.prelude,
        true,
      ]);
    }
  });
});

describe('le bloc Formation de la coque', () => {
  it('sans couverture D26, une tuile calme, jamais une plaque ni un fond CSS (REGLES l.536)', async () => {
    ouMock.mockReturnValue({
      entreeVue: true,
      entreeLe: null,
      module: 'parametres-tradingview',
      etape: 'video',
      carte: null,
      palier: null,
      retour: false,
      seance: false,
    });
    const { container } = render(await FormationReprise({ userId: 'u-fictif' }));
    const cadre = container.querySelector('[data-slot="formation-bloc-image"]')!;
    expect(cadre.querySelector('img')).toBeNull();
    expect(cadre.querySelectorAll('.fx-tuile')).toHaveLength(1);
    expect(cadre.getAttribute('style')).toBeNull();
    expect(container.innerHTML).not.toMatch(/background-image/);
  });

  it('apres le dernier module publie : Revoir le module 1 quand il est seul, la cle de toujours sinon', () => {
    const fini = { entreeVue: true, module: null };
    expect(ligneDeReprise(fini, publication(['independance-education']))).toBe(
      'Revoir le module 1',
    );
    expect(ligneDeReprise(fini, TOUS)).toBe(COPY['nav.formation.revoir']);
  });

  it('le resume du parcours : les modules ouverts sur sept, la duree des seuls modules ouverts', () => {
    const avant = { entreeVue: false, module: null, etape: null } as const;
    const resume = (p: typeof TOUS) =>
      render(
        createElement(ParcoursVue, {
          stations: stationsDuParcours(avant, p),
          resume: resumeParcours(avant, p),
        }),
      )
        .container.textContent!.split(INSECABLE)
        .join(' ');
    expect(resume(publication(['independance-education']))).toContain(
      '1 module disponible sur 7 · 19 min de vidéo',
    );
    expect(resume(TOUS)).toContain('5 modules disponibles sur 7 · 3 h 03 de vidéo');
  });

  it('Reprendre · Module 1 ecrit en entier : le libelle, et une ligne qui passe a la ligne plutot que de se couper', () => {
    const ligne = ligneDeReprise({ entreeVue: true, module: 'independance-education' });
    expect(ligne).toBe(`Reprendre${INSECABLE}· Module${INSECABLE}1`);
    const { container } = render(createElement(FormationBlocContenu, { ligne, plaque: null }));
    const span = container.querySelector<HTMLElement>('[data-slot="formation-bloc-ligne"]')!;
    expect(span.textContent).toBe(ligne);
    expect(span.style.whiteSpace).toBe('normal');
  });
});

describe('l entree de la vague 2 : promesse, parcours en cartes, methode a gauche (visuel p9, W2-B)', () => {
  const large = (prelude: string) => corps(prelude, '@container (min-width: 900px)').join(' ');

  it('le parcours au bureau : une rangee qui defile et s arrete sur chaque carte de 260 a 280 px, le module en cours en carte double', () => {
    const route = large('[data-formation] .fx-route');
    expect(route).toMatch(/grid-auto-flow: column;/);
    expect(route).toMatch(/overflow-x: auto;/);
    expect(route).toMatch(/scroll-snap-type: x mandatory;/);
    const carte = Number(/grid-auto-columns: (\d+)px;/.exec(route)?.[1]);
    expect(carte >= 260 && carte <= 280).toBe(true);
    expect(large('[data-formation] .fx-station')).toMatch(/scroll-snap-align: start;/);
    expect(large("[data-formation] .fx-station[data-etat='courant']")).toMatch(
      /grid-column: span 2;/,
    );
    // The line between the modules: a bar of 2 px, blue up to the member's module.
    expect(large('[data-formation] .fx-station:not(:first-child)::before')).toMatch(/height: 2px;/);
    expect(large("[data-formation] .fx-station[data-etat='fait']::before")).toMatch(
      /var\(--fx-bleu\)/,
    );
  });

  it('la promesse : au telephone une rangee de tuiles de 280 px qu on fait glisser, aimantee ; trois colonnes au bureau', () => {
    const rangee = corps('[data-formation] .fx-promesse-tuiles')[0] ?? '';
    expect(rangee).toMatch(/grid-auto-columns: 280px;/);
    expect(rangee).toMatch(/overflow-x: auto;/);
    expect(rangee).toMatch(/scroll-snap-type: x mandatory;/);
    expect(corps('[data-formation] .fx-promesse-tuile')[0]).toMatch(/scroll-snap-align: start;/);
    expect(large('[data-formation] .fx-promesse-tuiles')).toMatch(
      /grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/,
    );
  });

  it('l image d un module ferme est eclaircie d un demi-diaphragme, jamais attenuee ; rien ne bouge dans la promesse ni le parcours', () => {
    const ferme =
      corps(
        "[data-formation] .fx-station:is([data-etat='plus-tard'], [data-etat='a-venir']) .fx-station-vignette img",
      )[0] ?? '';
    expect(ferme).toMatch(/opacity: 1;/);
    expect(Number(/brightness\(([\d.]+)\)/.exec(ferme)?.[1])).toBeGreaterThanOrEqual(1.3);
    const bougent = FORMATION.filter(
      (r) =>
        /fx-(promesse|route|station)/.test(r.prelude) &&
        /(^|[;\s])(animation|transition)/.test(r.corps),
    );
    expect(bougent.map((r) => r.prelude)).toEqual([]);
  });

  it('la methode au bureau, alignee a gauche : son premier rond sur le bord du titre (K2J)', () => {
    const noeud =
      corps('[data-formation] .fx-methode-noeud', '@container (min-width: 600px)')[0] ?? '';
    expect(noeud).toMatch(/justify-items: start;/);
    expect(noeud).not.toMatch(/text-align: center;/);
  });
});

/**
 * Past about 1230 px the drawing of the entry stopped on two hard edges, the scene
 * bleeding only by the margin of the page. The drawing now runs the whole window, centred on the page ; the formation
 * that holds it clips its sides (clip, never hidden: no scroll container), so no sideways scroll appears.
 */
describe('le dessin de l entree court sur toute la fenetre, sans defilement de cote (C3, relecture E1r)', () => {
  it('la toile prend la largeur de la fenetre, centree sur la page, et aucune autre regle ne la retrecit', () => {
    const dessin = corps('[data-formation] .fx-entree-dessin');
    expect(dessin).toHaveLength(1);
    expect(dessin[0]).toMatch(/(^|; )width: 100vw;/);
    expect(dessin[0]).toMatch(/(^|; )margin-inline: calc\(50% - 50vw\);/);
    expect(
      FORMATION.filter(
        (r) =>
          r.prelude.includes('.fx-entree-dessin') &&
          /(^|; )(width|max-width|margin|margin-inline|margin-left|margin-right):/.test(r.corps),
      ),
    ).toHaveLength(1);
  });

  it('la formation qui la porte coupe ses cotes par clip ; rien entre elle et la toile ne coupe le dessin', () => {
    expect(corps('[data-formation]:has(.fx-entree-scene)')).toEqual(['overflow-x: clip;']);
    for (const prelude of [
      '[data-formation] .fx-page',
      '[data-formation] .fx-heros',
      '[data-formation] .fx-entree.fx-heros',
      '[data-formation] .fx-entree-scene',
      '[data-formation] .fx-entree-dessin',
    ])
      expect([
        prelude,
        FORMATION.filter((r) => r.prelude === prelude && /overflow|contain:/.test(r.corps)).length,
      ]).toEqual([prelude, 0]);
  });
});

/**
 * With 300 px fixed above the words, « Commencer » ended under the app's bar on a
 * small phone (103 px at 375 x 667) and with Safari's bars shown (62 px at 390 x 660), measured on the real entry.
 * The words' block (surtitre, title, promise, call) was measured in a real browser on 34 widths
 * (measured outside the repository): it does not depend on the height. The page
 * starts the words 16 px down ; the bar is 3.5rem + 1px (57 px) plus the safe area ; 12 px of air above it.
 */
describe('« Commencer » finit au-dessus de la barre du telephone (C1, relecture E1r)', () => {
  const BLOC: Readonly<Record<number, number>> = {
    320: 401,
    330: 406,
    340: 410,
    345: 412,
    350: 414,
    355: 391,
    360: 393,
    365: 396,
    367: 397,
    370: 397,
    374: 397,
    375: 397,
    380: 397,
    384: 397,
    390: 349,
    393: 349,
    400: 349,
    412: 349,
    414: 349,
    420: 349,
    428: 349,
    430: 349,
    440: 349,
    480: 324,
    520: 324,
    560: 324,
    600: 324,
    639: 324,
    640: 276,
    700: 276,
    768: 276,
    820: 276,
    900: 276,
    999: 276,
  };
  const HAUT_DE_PAGE = 16;
  // The bar is 3.5rem + 1px (globals.css), 57 px at the browser's default 16 px ; a member who set a larger base font
  // (20 px: 71 px) gets a taller bar while the words, in px, keep their size.
  const barre = (racine: number) => 3.5 * racine + 1;
  const AIR = 12;

  /** The last value a cascade gives to `nom`, a long value laid on several lines read without the space after its brackets. */
  const valeur = (lu: string, nom: string) =>
    derniere(lu, new RegExp(`(?:^|[;\\s])${nom}: ([^;]+);`, 'g'))?.[1]
      ?.replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')');

  /** The space the sheet writes above the words at this size: a length, or the shared clamp of the hero. */
  function espace(
    sheet: readonly Regle[],
    largeur: number,
    hauteur: number,
    zone: number,
    racine = 16,
  ): number {
    const texte = valeur(
      cascade(sheet, '[data-formation] .fx-entree .fx-heros-texte', largeur),
      'padding-top',
    );
    if (texte === undefined) throw new Error('aucun espace au-dessus des mots');
    const fixe = /^(\d+)px$/.exec(texte);
    if (fixe) return Number(fixe[1]);
    const heros = cascade(sheet, '[data-formation] .fx-entree.fx-heros', largeur);
    const partage = valeur(heros, '--fx-entree-espace');
    const f =
      texte === 'var(--fx-entree-espace)'
        ? /^clamp\((\d+)px, calc\(100svh - ([\d.]+)rem - (\d+)px - env\(safe-area-inset-bottom, 0px\) - var\(--fx-entree-bloc\)\), (\d+)px\)$/.exec(
            partage ?? '',
          )
        : null;
    const bloc = /^(\d+)px$/.exec(valeur(heros, '--fx-entree-bloc') ?? '')?.[1];
    if (!f || bloc === undefined) throw new Error(`espace illisible : ${texte} / ${partage}`);
    const voulu = hauteur - Number(f[2]) * racine - Number(f[3]) - zone - Number(bloc);
    return Math.min(Number(f[4]), Math.max(Number(f[1]), voulu));
  }

  /** The height of the drawing's scene at this size: a length, or a share of the space above the words. */
  function scene(sheet: readonly Regle[], largeur: number, hauteur: number, zone = 0): number {
    const h = valeur(cascade(sheet, '[data-formation] .fx-entree-scene', largeur), 'height');
    const fixe = /^(\d+)px$/.exec(h ?? '');
    if (fixe) return Number(fixe[1]);
    const part = /^calc\(var\(--fx-entree-espace\) \* (\d+) \/ (\d+)\)$/.exec(h ?? '');
    if (!part) throw new Error(`scene illisible : ${h}`);
    return (espace(sheet, largeur, hauteur, zone) * Number(part[1])) / Number(part[2]);
  }

  /** Air between the bottom of « Commencer » and the top of the bar (negative: under it). */
  const air = (sheet: readonly Regle[], largeur: number, hauteur: number, zone = 0, racine = 16) =>
    hauteur -
    barre(racine) -
    zone -
    (HAUT_DE_PAGE + espace(sheet, largeur, hauteur, zone, racine) + BLOC[largeur]!);

  const HAUTEURS = [568, 600, 640, 667, 700, 736, 800, 844, 932] as const;

  it('12 px d air au moins sur 34 largeurs mesurees et 9 hauteurs, de 568 a 932 px', () => {
    const fautes = Object.keys(BLOC)
      .map(Number)
      .flatMap((l) => HAUTEURS.map((h) => [`${l}x${h}`, air(FORMATION, l, h)] as const))
      .filter(([, a]) => a < AIR);
    expect(fautes).toEqual([]);
  });

  it('les sept telephones du passage, barres de Safari comprises, et un iPhone en application (zone de 34 px)', () => {
    for (const [l, h] of [
      [390, 844],
      [390, 660],
      [375, 667],
      [320, 568],
      [360, 640],
      [414, 736],
      [430, 932],
    ] as const)
      expect([`${l}x${h}`, air(FORMATION, l, h) >= AIR]).toEqual([`${l}x${h}`, true]);
    for (const [l, h] of [
      [390, 844],
      [375, 667],
      [430, 932],
    ] as const)
      expect([`${l}x${h} zone 34`, air(FORMATION, l, h, 34) >= AIR]).toEqual([
        `${l}x${h} zone 34`,
        true,
      ]);
  });

  it('une police de base a 20 px (barre de 71 px) et un iPhone SE sous Safari (375 x 548) gardent leurs 12 px', () => {
    for (const [l, h] of [
      [390, 844],
      [390, 660],
      [375, 667],
      [320, 568],
      [360, 640],
      [414, 736],
      [430, 932],
    ] as const)
      expect([`${l}x${h} police 20`, air(FORMATION, l, h, 0, 20) >= AIR]).toEqual([
        `${l}x${h} police 20`,
        true,
      ]);
    expect(air(FORMATION, 375, 548) >= AIR).toBe(true);
  });

  // The words' block was measured with THESE texts and ONE open module (« le premier est disponible ») : a text that
  // changes, or a second module published (the « plusieurs » sentence), may take a line more, and BLOC is then false.
  it('le texte mesure est celui du bloc : un texte change ou un module de plus se remesure (mesurer-bloc.mjs)', async () => {
    const mesure = [
      COPY['entree.surtitre'],
      COPY['entree.titre'],
      COPY['entree.promesse'],
      COPY['entree.modules.un'],
      COPY['entree.commencer'],
    ].join(' | ');
    expect(mesure).toBe(
      `Ta formation | Bienvenue dans le parcours | Dans cette formation, tu apprends à lire le marché, à écrire ton scénario et ton risque, et à décider avec ton plan, seul. | {total} modules sont prévus${INSECABLE}: le premier est disponible, les autres arrivent un par un. | Commencer`,
    );
    // The real publication, not this file's mock (which opens five modules for the other tests).
    const vraie = await vi.importActual<typeof import('@/lib/pedagogie/parcours')>(
      '@/lib/pedagogie/parcours',
    );
    expect([vraie.PUBLICATION.size, SEPT.length]).toEqual([1, 7]);
  });

  it('un grand telephone garde 300 px de dessin au-dessus des mots ; jamais moins de 64 px sous la puce', () => {
    expect(espace(FORMATION, 390, 844, 0)).toBe(300);
    expect(espace(FORMATION, 430, 932, 0)).toBe(300);
    expect(espace(FORMATION, 320, 480, 0)).toBeGreaterThanOrEqual(64);
  });

  // Measured on the real entry (measured outside the repository): with the space
  // alone shrinking, a scene fixed at 470 px put the words in the drawing's crowd (surtitre at 1.05:1 at 375 x 667).
  // The words start at 300 / 470 of the scene on a tall phone, where the contrast holds (8.06:1 dark, 6.21:1 light).
  it('la toile suit l espace : les mots commencent toujours a 300 / 470 de sa hauteur, 470 px sur un grand telephone', () => {
    expect(scene(FORMATION, 390, 844)).toBe(470);
    for (const [l, h] of [
      [390, 660],
      [375, 667],
      [320, 568],
      [360, 640],
      [414, 736],
    ] as const)
      expect([
        `${l}x${h}`,
        espace(FORMATION, l, h, 0) / scene(FORMATION, l, h) >= 300 / 470 - 0.001,
      ]).toEqual([`${l}x${h}`, true]);
  });

  it('temoin : une toile fixe a 470 px mettait les mots a 181 / 470 de sa hauteur a 375 x 667', () => {
    const fixe = regles(
      `${sansCommentaires(CSS)}\n[data-formation] .fx-entree-scene { height: 470px; }`,
    );
    expect(espace(fixe, 375, 667, 0)).toBe(181);
    expect(espace(fixe, 375, 667, 0) / scene(fixe, 375, 667) < 0.4).toBe(true);
  });

  it('temoin : 300 px fixes laissaient Commencer 103 px sous la barre a 375 x 667 et 62 px a 390 x 660', () => {
    const fixe = regles(
      `${sansCommentaires(CSS)}\n[data-formation] .fx-entree .fx-heros-texte { padding-top: 300px; }`,
    );
    expect(air(fixe, 375, 667) + AIR).toBe(-103 + AIR);
    expect(air(fixe, 390, 660) + AIR).toBe(-62 + AIR);
  });

  // Forced colours (the contrast mode of Windows) hide the drawing on purpose: a canvas keeps its own pixels. The
  // geometry above is the normal layout's, so a forced-colors block is never read as it.
  it('temoin du lecteur : un bloc des couleurs forcees n est pas lu comme la mise en page normale', () => {
    const forcee = regles(
      `${sansCommentaires(CSS)}\n@media (forced-colors: active) { [data-formation] .fx-entree .fx-heros-texte { padding-top: 0px; } }`,
    );
    for (const [l, h] of [
      [390, 844],
      [375, 667],
    ] as const) {
      expect(espace(forcee, l, h, 0)).toBe(espace(FORMATION, l, h, 0));
      expect(air(forcee, l, h)).toBe(air(FORMATION, l, h));
    }
  });

  it('en couleurs forcees, le dessin cache ne laisse pas son vide : les mots commencent 24 px sous la puce', () => {
    for (const largeur of [320, 390, 639, 640, 999, 1000, 1440]) {
      const lu = (prelude: string, nom: string) =>
        valeur(cascade(FORMATION, prelude, largeur, true), nom) ?? '';
      const px = (prelude: string, nom: string) => Number(/^(\d+)px$/.exec(lu(prelude, nom))?.[1]);
      const puce =
        px('[data-formation] .fx-entree-puce', 'top') +
        px('[data-formation] .fx-entree-puce', 'height');
      expect([largeur, lu('[data-formation] .fx-entree .fx-heros-texte', 'padding-top')]).toEqual([
        largeur,
        `${puce + 24}px`,
      ]);
    }
  });
});

/**
 * Seen on the real entry (captured outside the repository): a
 * hard line along the top of the drawing on a computer, the light theme most, where the canvas starts under the page's
 * top margin. The mask now fades the drawing in at its top as it fades it out at its foot.
 */
describe('le haut du dessin de l entree se fond dans la page, sans ligne (vu sur ordinateur)', () => {
  const masque = (decl: string) =>
    derniere(
      corps('[data-formation] .fx-entree-dessin').join(' '),
      new RegExp(`(?:^|; )${decl}: ([^;]+);`, 'g'),
    )?.[1]
      // a long value laid on several lines reads with a space after its brackets: dropped
      ?.replace(/\(\s+/g, '(')
      .replace(/\s+\)/g, ')');

  // On a low scene (100 px on a 4-inch phone) a fixed 56 px came after the 42 % stop: the browser pulls that stop up to
  // 56 px and the drawing was full on one row only. The fade-in is now min(56px, a share of the scene)
  // whose share never passes the opaque stop, so the stops keep their order at every height.
  it('le masque part du transparent en haut, plein a 32 px au moins, et finit transparent en bas, dans l ordre a toute hauteur', () => {
    const m = masque('mask-image');
    const arrets =
      /^linear-gradient\(180deg, transparent 0(?:px)?, #000 min\((\d+)px, (\d+)%\), #000 (\d+)%, transparent 100%\)$/.exec(
        m ?? '',
      );
    expect([m, arrets !== null]).toEqual([m, true]);
    expect(Number(arrets![1])).toBeGreaterThanOrEqual(32);
    expect(Number(arrets![3])).toBeGreaterThanOrEqual(40);
    for (const hauteur of [100, 160, 240, 470, 640]) {
      const entree = Math.min(Number(arrets![1]), (Number(arrets![2]) * hauteur) / 100);
      expect([hauteur, entree <= (Number(arrets![3]) * hauteur) / 100]).toEqual([hauteur, true]);
    }
  });

  it('Safari lit le meme masque (prefixe identique)', () => {
    expect(masque('-webkit-mask-image')).toBe(masque('mask-image'));
  });
});
