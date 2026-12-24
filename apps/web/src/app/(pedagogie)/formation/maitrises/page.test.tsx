import { readFileSync } from 'node:fs';
import path from 'node:path';

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { PLAN_CONVERGENCE_PX } from '@/lib/pedagogie/maitrises-relief';

/**
 * « Tes maîtrises »: what the page renders from his stored gains, with no script (server markup only), and its sheet.
 * Fictive user and gains only ; the gate is `accesFormation()` (its own tests), the reads are mocked.
 */
const m = vi.hoisted(() => ({
  gains: vi.fn(),
  travailles: vi.fn(),
  choix: vi.fn(),
  rapport: vi.fn(),
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: 'u-fictif' }),
}));
vi.mock('@/lib/pedagogie/maitrises-lecture', () => ({
  lireGains: m.gains,
  lireModulesTravailles: m.travailles,
}));
vi.mock('@/lib/pedagogie/changer-preference', () => ({ lireChoix: m.choix }));
vi.mock('@/lib/observability', () => ({ reportError: m.rapport }));

const { default: PageMaitrises } = await import('./page');

const ICI = import.meta.dirname;
const FEUILLE = readFileSync(path.join(ICI, 'maitrises.css'), 'utf8');
const FORMATION = readFileSync(path.join(ICI, '..', '..', 'formation.css'), 'utf8');

/** The visible text of the markup: tags out, entities back, no-break spaces read as spaces. */
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');
const compter = (dans: string, quoi: string) => dans.split(quoi).length - 1;
const g = (cle: string, iso: string) => ({ cle, gagneLe: new Date(iso) });

const INSTALLE = [
  g('palier:le-cadre:1', '2026-01-10T09:00:00Z'),
  g('palier:la-preparation:1', '2026-01-12T09:00:00Z'),
  g('niveau:installe', '2026-01-12T09:00:00Z'),
];
const LECTEUR = [
  ...INSTALLE,
  g('badge:certitude-juste', '2026-01-20T09:00:00Z'),
  g('badge:erreur-localisee', '2026-02-01T09:00:00Z'),
  g('palier:le-cadre:2', '2026-02-02T09:00:00Z'),
  g('palier:la-preparation:2', '2026-02-03T09:00:00Z'),
  g('palier:le-risque-et-le-compte:1', '2026-02-05T09:00:00Z'),
  g('palier:la-lecture-du-marche:1', '2026-02-06T09:00:00Z'),
  g('niveau:lecteur-de-marche', '2026-02-06T09:00:00Z'),
];

async function rendre(
  gains: readonly { cle: string; gagneLe: Date }[],
  { travailles = [] as string[], revisionsArretees = false } = {},
) {
  m.gains.mockResolvedValueOnce(gains);
  m.travailles.mockResolvedValueOnce(new Set(travailles));
  m.choix.mockResolvedValueOnce({ revisionsArretees });
  const html = renderToStaticMarkup(await PageMaitrises());
  return { html, vu: texte(html) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-03-01T12:00:00Z'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe('Tes maitrises, donnees fictives', () => {
  it('sans aucun gain : Pas encore de niveau, sept familles Pas encore travaillee, celle des captures dite a part, aucun Gagne le', async () => {
    const { vu } = await rendre([]);
    expect(vu).toContain(COPY['maitrises.titre']);
    expect(vu).toContain(COPY['maitrises.niveau.aucun']);
    expect(compter(vu, COPY['maitrises.famille.jamais'])).toBe(7);
    // its family state, and the road at the third level
    expect(compter(vu, COPY['maitrises.famille.capture'])).toBe(2);
    expect(vu).not.toContain('Gagné le');
    expect(vu).toContain(
      'Prochaine étape, Installé : il te reste 2 familles à acquérir (Le cadre, La préparation).',
    );
    expect(m.gains).toHaveBeenCalledWith('u-fictif');
  });

  it('module 1 travaille sans gain : Le cadre Pas encore acquise, six autres jamais travaillees, celle des captures dite a part', async () => {
    const { vu } = await rendre([], { travailles: ['independance-education'] });
    expect(compter(vu, COPY['maitrises.famille.pas-encore'])).toBe(1);
    expect(compter(vu, COPY['maitrises.famille.jamais'])).toBe(6);
    // its family state, and the road at the third level
    expect(compter(vu, COPY['maitrises.famille.capture'])).toBe(2);
  });

  it('Installe : le niveau, sa date et sa preuve ; la famille datee ; la route le dit en mots', async () => {
    const { html, vu } = await rendre(INSTALLE, { travailles: ['independance-education'] });
    expect(html).toMatch(/<p class="fx-mt-nom" data-atteint="oui">Installé<\/p>/);
    expect(vu).toContain('Gagné le 12 janv., par : les paliers que ce niveau demande.');
    expect(vu).toContain('Le cadre');
    expect(vu).toContain('Acquis le 10 janv.');
    expect(html).toMatch(/<li data-etat="actuel"[^>]*>.*?Ton niveau, atteint le 12 janv\./);
  });

  it('Lecteur de marche et deux badges : chaque badge gagne dit sa date et sa preuve, les deux autres en creux, aucun compteur', async () => {
    const { html, vu } = await rendre(LECTEUR);
    expect(html).toMatch(/<p class="fx-mt-nom" data-atteint="oui">Lecteur de marché<\/p>/);
    expect(compter(html, 'data-gagne="oui"')).toBe(2);
    expect(compter(html, 'data-gagne="non"')).toBe(2);
    expect(vu).toContain('Gagné le 20 janv., par : quand tu as dit « Certain »');
    expect(vu).toContain('Gagné le 1 févr., par : sur trois notions');
    expect(vu).toContain(`Pas encore. ${COPY['maitrises.badge.regard-neuf.demande']}`);
    const badges = texte(html.slice(html.indexOf('maitrises-badges')));
    expect(badges).not.toMatch(/\d+\s*(?:\/|sur)\s*\d+/);
    expect(badges).not.toMatch(/\d+\s+badges?\b/i);
  });

  it('paliers III a V et niveaux 4 a 7 : marques apres la formation, en mots et pour le lecteur d ecran', async () => {
    const { html } = await rendre(INSTALLE);
    const apres = [...html.matchAll(/<li data-etat="apres" style="--i:\d"[^>]*>(.*?)<\/li>/g)];
    expect(apres.map((x) => texte(x[1]!).trim())).toEqual([
      'Praticien du replay Après la formation',
      'Praticien en séance Après la formation',
      'Responsable de ses comptes Après la formation',
      'Indépendant Après la formation',
    ]);
    const familles = html.split('<details').slice(1);
    expect(familles).toHaveLength(8);
    for (const f of familles) {
      expect(texte(f.match(/aria-label="([^"]*)"/)![1]!)).toContain('III à V après la formation');
      expect(compter(f, '<li data-etat="apres">')).toBe(3);
      // the legend follows the last family: each one is read up to its own end
      expect(compter(texte(f.split('</details>')[0]!), COPY['maitrises.palier.apres'])).toBe(3);
    }
  });

  it('la fin en mots, le pied, aucun mot de comparaison entre membres', async () => {
    const { vu } = await rendre(LECTEUR);
    expect(vu).toContain(COPY['maitrises.niveau.sommet']);
    expect(vu).toContain(texte(COPY['maitrises.pied']));
    const horsPied = vu.replace(texte(COPY['maitrises.pied']), '');
    expect(horsPied).not.toMatch(
      /classement|moyenne|percentile|mieux que|meilleur|autres membres|top \d|\brang\b|%/i,
    );
  });

  it('la convergence : une lumiere par famille, une seule vivante, ses cinq paliers sur sa ligne de plan', async () => {
    const { html } = await rendre(INSTALLE);
    // the relief is gone: no drawn crest, no line of the server
    expect(compter(html, 'class="fx-mt-svg"')).toBe(0);
    expect(compter(html, 'class="fx-mt-crete"')).toBe(0);
    expect(compter(html, 'fx-mt-lumiere')).toBe(8);
    // one light lives: the family he works next (the first one asked for his next level) ; the seven others still
    const toiles = [...html.matchAll(/<canvas[^>]*fx-mt-lumiere[^>]*>/g)].map((m) => m[0]);
    expect(toiles.filter((t) => !t.includes('data-immobile')).length).toBe(1);
    // the first tier asked for, inside a family (the route of the levels, above, has its own « vise »)
    const premiereVisee = html.indexOf('data-etat="vise" data-rang=');
    const vivante = html.indexOf(toiles.find((t) => !t.includes('data-immobile'))!);
    const familleVivante = html.lastIndexOf('data-famille=', vivante);
    const familleVisee = html.lastIndexOf('data-famille=', premiereVisee);
    expect(familleVivante).toBe(familleVisee);
    // the five tiers sit on the plan line of the light, whatever is won
    const hauts = [...html.matchAll(/class="fx-mt-pt"[^>]*style="left:[^;]+;top:([\d.]+)px"/g)].map(
      (m) => m[1],
    );
    expect(hauts.length).toBe(40);
    expect(new Set(hauts)).toEqual(new Set([String(PLAN_CONVERGENCE_PX)]));
    // Lecteur de marche asks the cadre and the preparation at II, the risk and the reading at I
    expect(compter(html, 'data-etat="vise" data-rang=')).toBe(4);
    const prepa = html.slice(html.indexOf('data-famille="la-preparation"'));
    expect(texte(prepa.match(/aria-label="([^"]*)"/)![1]!)).toContain(
      'II pas encore, demandé pour ta prochaine étape',
    );
    const legende = texte(
      html.slice(html.indexOf('fx-mt-legende'), html.indexOf('maitrises-badges')),
    );
    for (const t of [
      COPY['maitrises.legende.gagne'],
      COPY['maitrises.legende.vise'],
      COPY['maitrises.route.pas-encore'],
      COPY['maitrises.palier.apres'],
    ])
      expect(legende).toContain(t);
  });

  // Since style A the lights of the families are a client canvas (a decor): every state stays in the server's markup.
  it('sans JavaScript : tout le sens est dans le balisage du serveur, replis natifs ; seule la lumiere est un composant client', async () => {
    const { html } = await rendre(INSTALLE);
    expect(compter(html, '<details')).toBe(8);
    expect(compter(html, '<summary>')).toBe(8);
    expect(html).not.toContain('<script');
    for (const fichier of [
      path.join(ICI, 'page.tsx'),
      path.join(ICI, '..', '..', '..', '..', 'components', 'pedagogie', 'maitrises-ecran.tsx'),
      path.join(ICI, '..', '..', '..', '..', 'components', 'pedagogie', 'gain-du-moment.tsx'),
    ])
      expect(readFileSync(fichier, 'utf8')).not.toMatch(/['"]use client['"]/);
  });

  it('revisions arretees : la page dit que le palier Ancre les attend', async () => {
    const { vu } = await rendre(INSTALLE, { revisionsArretees: true });
    expect(vu).toContain(texte(COPY['maitrises.revisions-arretees']));
    const { vu: sans } = await rendre(INSTALLE);
    expect(sans).not.toContain(texte(COPY['maitrises.revisions-arretees']));
  });

  it('une lecture ratee : la page tombe par sa barriere, rapportee par son nom, jamais un Pas encore faux', async () => {
    m.gains.mockRejectedValueOnce(new Error('lecture-fictive'));
    m.travailles.mockResolvedValueOnce(new Set());
    m.choix.mockResolvedValueOnce({ revisionsArretees: false });
    await expect(PageMaitrises()).rejects.toThrow('formation.maitrises');
    expect(m.rapport).toHaveBeenCalled();
  });
});

describe('la feuille de Tes maitrises', () => {
  const sansCommentaires = FEUILLE.replace(/\/\*[\s\S]*?\*\//g, '');
  // The rules without the sheet's own token declarations (they are judged apart, below).
  const regles = sansCommentaires.replace(/^\s*--fx-[\w-]+:[^;]+;/gm, '');

  it('aucune couleur ni duree ni courbe en dur : les jetons de la formation seulement', () => {
    expect(regles).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(regles).not.toMatch(/\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color-mix)\(/i);
    expect(regles).not.toMatch(/\b(?:white|black|transparent|currentcolor)\b(?!-)/i);
    expect(regles).not.toMatch(/\b\d+(?:\.\d+)?m?s\b/);
    expect(regles).not.toMatch(/cubic-bezier\(|linear\(|\bease\b|\bease-|\blinear\b(?!-gradient)/);
    // The sheet's own tokens: derived from the formation's, never a hex nor an rgb ; a duration or a curve only for
    // the four motion tokens of DESIGN §1 this copy lacks.
    const jetons = [...sansCommentaires.matchAll(/^\s*(--fx-[\w-]+):\s*([^;]+);/gm)];
    expect(jetons.length).toBeGreaterThan(10);
    for (const [, nom, valeur] of jetons) {
      expect(valeur, nom).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i);
      if (/\d+m?s\b|cubic-bezier/.test(valeur!))
        expect(['--fx-d-petit', '--fx-d-scene', '--fx-echelon', '--fx-expressif']).toContain(nom);
    }
    for (const m of sansCommentaires.matchAll(/(?<![-\w])color:\s*([^;]+);/g))
      expect(m[1]).toMatch(/^var\(--fx-(?:t1|t2|bleu-texte|sur-remplir)\)$/);
  });

  it('le mouvement : seulement avec un script et sans mouvement reduit, la courbe expressive, rempli backwards', () => {
    const garde = '@media (scripting: enabled) and (prefers-reduced-motion: no-preference) {';
    const debut = sansCommentaires.indexOf(garde);
    const fin = sansCommentaires.indexOf('@keyframes');
    expect(debut).toBeGreaterThan(-1);
    const animations = [...sansCommentaires.matchAll(/\b(?:animation|transition)(?:-[a-z]+)?:/g)];
    expect(animations.length).toBeGreaterThan(0);
    for (const a of animations) {
      expect(a.index).toBeGreaterThan(debut);
      expect(a.index).toBeLessThan(fin);
    }
    expect(sansCommentaires).toContain('var(--fx-d-scene) var(--fx-expressif) backwards');
    expect(sansCommentaires).not.toMatch(/\b(?:both|forwards)\b/);
    expect(sansCommentaires).toContain(
      'min(calc(var(--i) * var(--fx-echelon)), var(--fx-d-petit))',
    );
  });

  it('la ligne d une famille a la meme hauteur partout, son dessin pendu en haut : rien ne monte sur ses mots au telephone', () => {
    // The relief's height per family (`--h`, 30 px for a family with nothing won) let the light climb onto the words.
    expect(sansCommentaires).not.toMatch(/var\(--h\)/);
    const dessin = sansCommentaires.split('.fx-mt-dessin {')[1]!.split('}')[0]!;
    expect(dessin).toMatch(/inset-block-start: 0/);
    expect(dessin).not.toMatch(/inset-block-end/);
  });

  it('cibles de 24px au moins : le repli d une famille, le lien, chaque niveau de la route', () => {
    for (const regle of ['.fx-mt-famille > summary {', '.fx-mt-lien {', '.fx-mt-route > li {']) {
      const tailles = sansCommentaires
        .split(regle)
        .slice(1)
        .flatMap((b) => {
          const m = b.split('}')[0]!.match(/min-block-size:\s*(\d+)px/);
          return m ? [Number(m[1])] : [];
        });
      expect(tailles.length, regle).toBeGreaterThan(0);
      for (const taille of tailles) expect(taille, regle).toBeGreaterThanOrEqual(24);
    }
  });

  // The base of the formation resets headings, paragraphs and lists with `[data-formation] :is(...)` (one attribute and
  // one element), and its blocks are `[data-formation] .fx-...` rules (two classes). A rule of this sheet on an element
  // the base resets, or on an element that also wears a class of the formation, must be STRONGER than that rule, or it
  // is beaten in silence : ten margins, five weights, two list paddings and two gaps were (on the real page).
  // Classes are read from both components the sheet dresses, literal or inside an expression.
  it('chaque regle sur un element que la base ou un bloc de la formation habille est plus forte qu eux', () => {
    const cmp = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]! || a[2]! - b[2]!;
    // The specificity of a selector : :where() counts nothing, :is() and :not() count their first argument.
    const specificite = (s: string) => {
      let t = s.replace(/:where\((?:[^()]|\([^()]*\))*\)/g, '');
      t = t.replace(/:(?:is|not|has)\(((?:[^(),]|\([^()]*\))*)[^)]*\)/g, ' $1');
      const a = (t.match(/#[\w-]+/g) ?? []).length;
      const b = (t.match(/\.[\w-]+|\[[^\]]+\]|(?<!:):(?!:)[\w-]+(?:\([^)]*\))?/g) ?? []).length;
      const c =
        (t.match(/(?:^|[\s>+~(])([a-z][\w-]*)/g) ?? []).length +
        (t.match(/::[\w-]+/g) ?? []).length;
      return [a, b, c];
    };
    // The subject of a selector : its last compound, combinators inside parentheses kept.
    const sujetDe = (s: string) => {
      let prof = 0,
        debut = 0;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i]!;
        if (ch === '(') prof++;
        else if (ch === ')') prof--;
        else if (prof === 0 && /[\s>+~]/.test(ch)) debut = i + 1;
      }
      return s.slice(debut);
    };
    const base = /\[data-formation\] :is\(([^)]+)\) \{\s*margin: 0;/.exec(FORMATION);
    expect(base).not.toBeNull();
    const RESET = new Set(base![1]!.split(',').map((x) => x.trim()));
    expect(RESET.has('p')).toBe(true);
    // What a known component renders ; an unknown one is taken as an element the base resets.
    const RENDU: Record<string, string> = { Link: 'a', ChevronDown: 'svg' };
    const seuil = new Map<string, number[]>();
    const exiger = (c: string, s: number[]) => {
      const v = seuil.get(c);
      if (!v || cmp(s, v) > 0) seuil.set(c, s);
    };
    for (const f of ['maitrises-ecran.tsx', 'gain-du-moment.tsx']) {
      const src = readFileSync(
        path.join(ICI, '..', '..', '..', '..', 'components', 'pedagogie', f),
        'utf8',
      );
      for (const m of src.matchAll(
        /<([A-Za-z][\w.]*)\b((?:[^>{]|\{[^}]*\})*?)\bclassName=(?:"([^"]+)"|\{([^}]*)\})/g,
      )) {
        const balise = /^[A-Z]/.test(m[1]!) ? (RENDU[m[1]!] ?? 'p') : m[1]!;
        const brut =
          m[3] ?? [...(m[4] ?? '').matchAll(/['"`]([^'"`$]+)['"`]/g)].map((x) => x[1]).join(' ');
        const classes = brut.split(/\s+/).filter(Boolean);
        const mt = classes.filter((c) => c.startsWith('fx-mt-'));
        if (RESET.has(balise)) for (const c of mt) exiger(c, [0, 1, 1]);
        if (classes.some((c) => c.startsWith('fx-') && !c.startsWith('fx-mt-')))
          for (const c of mt) exiger(c, [0, 2, 0]);
      }
    }
    expect(seuil.size).toBeGreaterThan(15);
    expect(seuil.get('fx-mt-entree')).toEqual([0, 2, 0]);
    const faibles: string[] = [];
    for (const m of sansCommentaires.matchAll(/([^{}]+)\{[^{}]*\}/g))
      for (const s of m[1]!.split(',').map((x) => x.trim())) {
        if (!s || s.startsWith('@') || /^(?:from|to|\d)/.test(s)) continue;
        const sujet = sujetDe(s);
        if (sujet.includes('::')) continue;
        const balise = /^([a-z][\w-]*)/.exec(sujet.replace(/^:(?:is|where)\(/, ''))?.[1];
        let exige: number[] | null = balise && RESET.has(balise) ? [0, 1, 1] : null;
        for (const c of sujet.matchAll(/\.([\w-]+)/g)) {
          const v = seuil.get(c[1]!);
          if (v && (!exige || cmp(v, exige) > 0)) exige = v;
        }
        if (exige && cmp(specificite(s), exige) <= 0)
          faibles.push(`${s} (${specificite(s).join(',')} contre ${exige.join(',')})`);
      }
    expect(faibles).toEqual([]);
  });

  it('contraste AA mesure sur les jetons, en sombre puis en clair : texte 4,5, traits et points 3', () => {
    const valeurs = (nom: string) =>
      [...FORMATION.matchAll(new RegExp(`${nom}:\\s*(#[0-9a-f]{6})\\b`, 'gi'))].map((x) => x[1]!);
    const lum = (hex: string) => {
      const [r, v, b] = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
    };
    const ratio = (a: string, b: string) => {
      const [h, l] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (h! + 0.05) / (l! + 0.05);
    };
    const melange = (a: string, b: string, part: number) =>
      '#' +
      [1, 3, 5]
        .map((i) =>
          Math.round(
            parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part),
          )
            .toString(16)
            .padStart(2, '0'),
        )
        .join('');
    for (const theme of [0, 1]) {
      const sol = valeurs('--fx-sol')[theme]!;
      // The relief's ground (the black, or the white plate), the badges' cards, and the line of a family over its ground.
      const plaque = theme === 0 ? sol : valeurs('--fx-matiere')[theme]!;
      const carte = valeurs('--fx-carte-fond')[theme]!;
      for (const t of ['--fx-t1', '--fx-t2', '--fx-bleu-texte'])
        expect(ratio(valeurs(t)[theme]!, carte), `${t} carte ${theme}`).toBeGreaterThanOrEqual(4.5);
      for (const t of ['--fx-t1', '--fx-t3', '--fx-bleu'])
        expect(ratio(valeurs(t)[theme]!, plaque), `${t} plaque ${theme}`).toBeGreaterThanOrEqual(3);
      const bloc =
        theme === 0
          ? /\n\[data-formation\] \{([\s\S]*?)\}/
          : /\n\.light \[data-formation\] \{([\s\S]*?)\}/;
      const part = Number(
        FEUILLE.match(bloc)![1]!.match(
          /--fx-mt-ligne: color-mix\(in srgb, var\(--fx-t1\) (\d+)%/,
        )![1],
      );
      expect(part).toBeGreaterThan(0);
      const ligne = melange(valeurs('--fx-t1')[theme]!, plaque, part / 100);
      expect(ratio(ligne, plaque), `ligne ${theme}`).toBeGreaterThanOrEqual(3);
      for (const t of ['--fx-t1', '--fx-t2', '--fx-bleu-texte'])
        expect(ratio(valeurs(t)[theme]!, sol), `${t} ${theme}`).toBeGreaterThanOrEqual(4.5);
      for (const t of ['--fx-bleu', '--fx-trace'])
        expect(ratio(valeurs(t)[theme]!, sol), `${t} ${theme}`).toBeGreaterThanOrEqual(3);
      expect(
        ratio(valeurs('--fx-sur-remplir')[theme]!, valeurs('--fx-remplir')[theme]!),
      ).toBeGreaterThanOrEqual(3);
    }
  });
});
