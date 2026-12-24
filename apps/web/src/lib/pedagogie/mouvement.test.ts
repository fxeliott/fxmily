/**
 * One motion language, two readings: the tokens of formation.css and mouvement.ts hold the same numbers ; no duration
 * is written by hand in a motion declaration ; the expressive curve stays reserved ; the passage from card to card
 * gives each card a name of its own (never paired: no card travels from the old scroll to the new one), mirrors itself
 * on a step back, fades under reduced motion, and keeps the plain link of the card.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

import { SCRIPT_RETOUR } from '@/components/pedagogie/carte/retour-de-vue';

import { COURBES, MOUVEMENT, echelonDe } from './mouvement';

const SRC = path.join(import.meta.dirname, '..', '..');
const lire = (...p: string[]) => readFileSync(path.join(SRC, ...p), 'utf8');
const CSS = lire('app', '(pedagogie)', 'formation.css');
const SANS_COMMENTAIRES = CSS.replace(/\/\*[\s\S]*?\*\//g, '');
const CARTE = lire('components', 'pedagogie', 'carte', 'carte-lecon.tsx');
const ECRAN = lire('components', 'pedagogie', 'carte', 'carte-ecran.tsx');

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const corps = (selecteur: string) =>
  new RegExp(`(?:^|\\n)${echapper(selecteur)} \\{([^}]*)\\}`).exec(SANS_COMMENTAIRES)?.[1] ?? '';
const jetons = (texte: string) =>
  Object.fromEntries(
    [...texte.matchAll(/(--fx-[a-z-]+)\s*:\s*([^;]+);/g)].map(([, k, v]) => [
      k!,
      v!.trim().replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')'),
    ]),
  );
const BLOC = jetons(corps('[data-formation]'));
const VUE = jetons(corps('::view-transition'));

/** Commas at depth 0 only. */
function couches(valeur: string): string[] {
  const out: string[] = [];
  let profondeur = 0;
  let cur = '';
  for (const c of valeur) {
    if (c === '(') profondeur++;
    if (c === ')') profondeur--;
    if (c === ',' && profondeur === 0) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  return [...out, cur];
}

/** A math function (calc, min, max, clamp) becomes one mark: what it holds is a delay or a stagger, judged apart. */
function sansMaths(v: string): string {
  let out = '';
  for (let i = 0; i < v.length; ) {
    const m = /^(?:calc|min|max|clamp)\(/.exec(v.slice(i));
    if (m && (i === 0 || !/[\w-]/.test(v[i - 1]!))) {
      let j = i + m[0].length;
      for (let p = 1; j < v.length && p > 0; j++) p += v[j] === '(' ? 1 : v[j] === ')' ? -1 : 0;
      out += '@';
      i = j;
    } else out += v[i++];
  }
  return out;
}

/** Each duration written by hand: the first time of a shorthand layer, every time of a -duration longhand. */
function dureesEnDur(texte: string): string[] {
  const trouvees: string[] = [];
  const sans = texte.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, , longue, valeur] of sans.matchAll(
    /(?:^|[;{\s])(animation|transition)(-duration|-delay)?\s*:\s*([^;{}]+)/g,
  )) {
    if (longue === '-delay') continue;
    for (const couche of couches(valeur!)) {
      const temps = [
        ...sansMaths(couche).matchAll(
          /var\(--fx-(?:d-[a-z]+|echelon)\)|(?<![\w.-])\d*\.?\d+m?s\b/g,
        ),
      ].map((m) => m[0]);
      for (const t of longue === '-duration' ? temps : temps.slice(0, 1))
        if (!t.startsWith('var(')) trouvees.push(couche.trim().replace(/\s+/g, ' '));
    }
  }
  return trouvees;
}

describe('mouvement : les jetons de la feuille et mouvement.ts, une seule verite', () => {
  const NOMS: Record<keyof typeof MOUVEMENT, string> = {
    appui: '--fx-d-appui',
    sortie: '--fx-d-sortie',
    petit: '--fx-d-petit',
    contenu: '--fx-d-contenu',
    voyage: '--fx-d-voyage',
    scene: '--fx-d-scene',
    echelon: '--fx-echelon',
    echelonPlafond: '',
  };

  it('chaque duree de mouvement.ts vaut son jeton de [data-formation]', () => {
    for (const [cle, jeton] of Object.entries(NOMS)) {
      if (!jeton) continue;
      expect([cle, BLOC[jeton]]).toEqual([cle, `${MOUVEMENT[cle as keyof typeof MOUVEMENT]}ms`]);
    }
    // The ceiling of the stagger is the one the sheet writes after `var(--fx-echelon)`.
    expect(SANS_COMMENTAIRES).toContain(
      `min(calc(var(--i, 0) * var(--fx-echelon)), ${MOUVEMENT.echelonPlafond}ms)`,
    );
  });

  it('les quatre courbes : les trois de mouvement.ts valent leurs jetons, le ressort reste un linear() sans depassement', () => {
    expect(BLOC['--fx-reponse']).toBe(COURBES.reponse);
    expect(BLOC['--fx-quitte']).toBe(COURBES.quitte);
    expect(BLOC['--fx-expressif']).toBe(COURBES.expressif);
    const ressort = /^linear\((.*)\)$/.exec(BLOC['--fx-ressort-contenu'] ?? '')?.[1];
    expect(Math.max(...ressort!.split(',').map(Number))).toBe(1);
  });

  it('les jetons recopies pour les transitions de vue valent ceux de [data-formation]', () => {
    // --fx-d-petit since the step back slides in 240 ms: a token missing here would give the pseudo-elements a duration
    // of 0 (R1-CRITIQUE point 3).
    expect(Object.keys(VUE).sort()).toEqual([
      '--fx-d-contenu',
      '--fx-d-petit',
      '--fx-d-sortie',
      '--fx-d-voyage',
      '--fx-quitte',
      '--fx-reponse',
      '--fx-ressort-contenu',
    ]);
    for (const [k, v] of Object.entries(VUE)) expect([k, v]).toEqual([k, BLOC[k]]);
  });

  it('echelonDe : un ecart par rang, plafond a 240 ms, zero hors des rangs', () => {
    expect([0, 1, 2, 6, 7, 100].map(echelonDe)).toEqual([0, 40, 80, 240, 240, 240]);
    expect([-1, Number.NaN, Number.POSITIVE_INFINITY, 2.7].map(echelonDe)).toEqual([0, 0, 0, 80]);
  });
});

describe('mouvement : aucune duree ecrite a la main', () => {
  it('seules restent la pile de l entree et les deux marches de visibilite', () => {
    const restes = dureesEnDur(CSS).map((c) =>
      c.startsWith('fx-poser 600ms') ? 'fx-poser 600ms' : c,
    );
    expect(restes).toEqual([
      'fx-poser 600ms',
      'visibility 0s linear var(--fx-d-petit)',
      'visibility 0s',
    ]);
    // Witnesses: a duration by hand is seen, a delay is not a duration, a token is not by hand.
    expect(dureesEnDur('a { transition: opacity 300ms ease; }')).toHaveLength(1);
    expect(dureesEnDur('a { animation-duration: 0.3s; }')).toHaveLength(1);
    expect(dureesEnDur('a { transition: opacity var(--fx-d-petit) ease 300ms; }')).toEqual([]);
  });

  it('les echelonnements passent par --fx-echelon, chacun borne par min()', () => {
    const sansCascade = SANS_COMMENTAIRES.replace(
      'calc(40ms + (var(--fx-rangs, 3) - var(--fx-rang)) * 70ms)',
      '',
    );
    expect(sansCascade).not.toMatch(/\*\s*(?:70|90)ms/);
    const appels = [
      ...SANS_COMMENTAIRES.matchAll(/min\(calc\([^;]*?var\(--fx-echelon\)\)?\),\s*(\d+)ms\)/g),
    ];
    expect(appels.length).toBeGreaterThanOrEqual(6);
    expect(appels.filter(([, borne]) => Number(borne) > 640)).toEqual([]);
  });
});

describe('mouvement : la courbe expressive reste reservee', () => {
  /** The screens allowed to use it, three at most (the strong moments). */
  const PERMIS: readonly string[] = [
    // « Ce que tu sais faire », the peak of the end of a module: the light that crosses « Acquis » once, played as
    // the section comes into view or already in view.
    "[data-formation] .fx-controle[data-apparition='vue'] dd[data-etat='acquis']::after,\n  [data-formation] .fx-controle[data-apparition='joue'] dd[data-etat='acquis']::after",
  ];

  it('aucun usage de --fx-expressif dans la feuille ni dans le code, hors des ecrans permis', () => {
    const usages = [...SANS_COMMENTAIRES.matchAll(/([^{};]+)\{[^}]*var\(--fx-expressif\)/g)].map(
      ([, sel]) => sel!.trim(),
    );
    expect(usages).toEqual(PERMIS);
    expect(PERMIS.length).toBeLessThanOrEqual(3);
    const code = (dossier: string): string[] =>
      readdirSync(dossier, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? code(path.join(dossier, e.name))
          : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)
            ? [path.join(dossier, e.name)]
            : [],
      );
    const fichiers = code(SRC).filter((f) =>
      /fx-expressif|COURBES\.expressif/.test(readFileSync(f, 'utf8')),
    );
    expect(fichiers.map((f) => path.relative(SRC, f))).toEqual([]);
  });
});

describe('mouvement : le film de carte en carte', () => {
  it('les transitions entre documents ne valent que pour la feuille de la formation', () => {
    expect(SANS_COMMENTAIRES).toMatch(/@view-transition \{\s*navigation: auto;\s*\}/);
  });

  it('une page qui passe a deja sa barre de defilement : la creer pendant le passage tue WebKit', () => {
    // A page that starts to scroll while its passage plays (its second half comes from the network, a screen comes
    // alive) makes WebKit build the bar of the page under the captured root, and the page dies: 6 in 6 on two bare
    // pages, 0 in 6 with the bar there from the first frame. So every sheet that opens the passages between documents
    // keeps the bar, whatever the motion asked (a reduced passage still fades), and nothing on the root takes it back.
    const feuilles = readdirSync(path.join(SRC, 'app'), { recursive: true, encoding: 'utf8' })
      .filter((f) => f.endsWith('.css'))
      .map((f) => f.replaceAll(path.sep, '/'))
      .map((f) => ({ f, texte: lire('app', f).replace(/\/\*[\s\S]*?\*\//g, '') }));
    const ouvrent = feuilles.filter(({ texte }) => /@view-transition\s*\{/.test(texte));
    expect(ouvrent.map(({ f }) => f)).toEqual(['(pedagogie)/formation.css']);
    for (const { f, texte } of ouvrent)
      expect([
        f,
        /(?:^|\n)@supports \(hanging-punctuation: first\) \{\s*html:active-view-transition \{\s*overflow-y: scroll;\s*\}\s*\}/.test(
          texte,
        ),
      ]).toEqual([f, true]);
    // What else writes the scrolling, or the scroll bar, of the page itself: only the scene that takes the whole screen,
    // and it stays hidden after the passage (taken back at its end, the bar would be made while it is torn down).
    const racine =
      /^(?:html|body|:root)(?![\w-])(?::(?!:)[\w-]+(?:\((?:[^()]|\([^()]*\))*\))?|[.#[][^\s>+~:.#[]*)*(?:::-webkit-scrollbar)?$/;
    const autres = feuilles.flatMap(({ f, texte }) =>
      [...texte.matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, prelude, regle]) =>
        (/(?:^|[;\s])(?:overflow(?:-[a-z]+)?|scrollbar-[a-z]+)\s*:/.test(regle!) ||
          prelude!.includes('::-webkit-scrollbar')) &&
        prelude!
          .trim()
          .split(/,(?![^()]*\))/)
          .some((s) => racine.test(s.trim()))
          ? [`${f} ${prelude!.trim()} { ${regle!.trim().replace(/\s+/g, ' ')} }`]
          : [],
      ),
    );
    expect(autres).toEqual([
      '(pedagogie)/formation-scene.css html:has([data-formation] .fx-scene[data-prise]) { overflow: hidden; }',
      '(pedagogie)/formation.css html:active-view-transition { overflow-y: scroll; }',
    ]);
  });

  it('chaque carte porte un nom a elle, jamais apparie, et la classe fx-carte que la feuille anime', () => {
    // A name shared by the two cards made their group travel from the old card's place, scrolled far up after « Carte
    // suivante » at the bottom, to the new one at the top: hundreds of pixels in 400 ms instead of the 24 px step
    // (seen on films of the real app). One name per card: each keeps its own place.
    expect(CARTE.match(/viewTransitionName: `fx-carte-\$\{numero\}`/g)).toHaveLength(1);
    expect(CARTE.match(/viewTransitionName/g)).toHaveLength(1);
    expect(CARTE).not.toMatch(/fx-rail|fx-carte-contenu/);
    expect(SANS_COMMENTAIRES).not.toMatch(/view-transition-name\s*:/);
    expect(corps('[data-formation] article.fx-carte').trim()).toBe(
      'view-transition-class: fx-carte;',
    );
  });

  it('mouvement reduit : chaque image neuve vit sous no-preference, le trio du reduit garde un fondu court', () => {
    const permis = [
      ...SANS_COMMENTAIRES.matchAll(
        /@media \(prefers-reduced-motion: no-preference\) \{([\s\S]*?)\n\}/g,
      ),
    ]
      .map((m) => m[1]!)
      .join('\n');
    const images = /::view-transition-(?:old|new)\(\.?fx-[a-z-]+\)[^{,]*\{/g;
    const toutes = SANS_COMMENTAIRES.match(images) ?? [];
    expect(toutes.length).toBe(5);
    expect(permis.match(images) ?? []).toEqual(toutes);
    expect(corps('::view-transition-group(.fx-carte)')).not.toMatch(/!important/);
    const reduit = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(
      SANS_COMMENTAIRES,
    )![1]!;
    expect(reduit).toMatch(/::view-transition-group\(\*\) \{\s*animation: none !important;/);
    expect(reduit).toMatch(
      /::view-transition-old\(\*\),\s*::view-transition-new\(\*\) \{\s*animation-duration: var\(--fx-d-sortie\) !important;/,
    );
    // The keyframes of the film move only transform and opacity.
    for (const [, nom, regles] of SANS_COMMENTAIRES.matchAll(
      /@keyframes (fx-vue-[a-z]+) \{([\s\S]*?)\n\}/g,
    ))
      expect([
        nom,
        [...regles!.matchAll(/([a-z-]+):/g)].every(([, p]) => p === 'opacity' || p === 'transform'),
      ]).toEqual([nom, true]);
  });

  /** The body of a rule, wherever it sits (indented inside a block or not). */
  const corpsOu = (selecteur: string) =>
    new RegExp(`(?:^|\\s)${echapper(selecteur)} \\{([^}]*)\\}`).exec(SANS_COMMENTAIRES)?.[1] ?? '';
  /** Each layer of an animation shorthand: its name, its duration, its curve. */
  const couchesDe = (selecteur: string) =>
    couches(/animation:\s*([^;]+);/.exec(corpsOu(selecteur))?.[1] ?? '').map((c) =>
      c.trim().split(/\s+/).slice(0, 3),
    );
  const cle = (nom: string) =>
    (new RegExp(`@keyframes ${nom} \\{([\\s\\S]*?)\\n\\}`).exec(SANS_COMMENTAIRES)?.[1] ?? '')
      .replace(/\s+/g, ' ')
      .trim();

  // Measured in the real app (film of the way forward): the foot of the card
  // read showed through the head of the next for about a tenth of a second, the defect the way back had. The way forward
  // now waits as the way back does: the old leaves left in 150 ms, then the new comes from the right in 240 ms.
  it('carte vers carte : l ancien part a gauche en 150 ms, puis le neuf arrive de la droite en 240 ms ; opacite sur la reponse, deplacement a part', async () => {
    const { MOUVEMENT: M } = await import('@/lib/pedagogie/mouvement');
    expect(couchesDe('::view-transition-old(.fx-carte):only-child')).toEqual([
      ['fx-vue-efface', 'var(--fx-d-sortie)', 'var(--fx-reponse)'],
      ['fx-vue-part', 'var(--fx-d-sortie)', 'var(--fx-quitte)'],
    ]);
    expect(couchesDe('::view-transition-new(.fx-carte):only-child')).toEqual([
      ['fx-vue-parait', 'var(--fx-d-petit)', 'var(--fx-reponse)'],
      ['fx-vue-vient', 'var(--fx-d-petit)', 'var(--fx-ressort-contenu)'],
    ]);
    const delais = (s: string) =>
      couches(/animation:\s*([^;]+);/.exec(corpsOu(s))?.[1] ?? '').map(
        (c) => c.trim().split(/\s+/)[3],
      );
    expect(delais('::view-transition-new(.fx-carte):only-child')).toEqual([
      'var(--fx-d-sortie)',
      'var(--fx-d-sortie)',
    ]);
    expect(M.sortie + M.petit).toBeLessThanOrEqual(M.contenu);
    const cles = [
      'fx-vue-part',
      'fx-vue-vient',
      'fx-vue-repart',
      'fx-vue-revient',
      'fx-vue-efface',
      'fx-vue-parait',
    ];
    expect(cles.map(cle)).toEqual([
      'to { transform: translateX(-24px); }',
      'from { transform: translateX(24px); }',
      'to { transform: translateX(24px); }',
      'from { transform: translateX(-24px); }',
      'to { opacity: 0; }',
      'from { opacity: 0; }',
    ]);
    // Every arrival is one side alone now (one name per card): the rise of an arrival without a card would play on
    // every card ; it is gone with its keyframes.
    expect(SANS_COMMENTAIRES).not.toMatch(/fx-vue-monte/);
  });

  // WebKit bug 331003 (fixed in its source on 11 November 2026, in no Safari yet): an animation set on an image that does
  // not exist (the new one of the card that leaves, the old one of the card that comes) outlives the transition, and the
  // next document.getAnimations() kills the page as soon as two of them remain. Seen on card 2 in WebKit 26.5.
  it('seule l image qui existe est animee : celle qui manque a sa carte ne recoit aucune animation', () => {
    const regles = [
      ...SANS_COMMENTAIRES.matchAll(
        /([^{};]*::view-transition-(?:old|new)\(\.fx-carte\)[^{]*)\{([^}]*)\}/g,
      ),
    ].map(([, selecteur, regle]) => [
      selecteur!.trim().replace(/\s+/g, ' '),
      /animation:\s*none;/.test(regle!),
    ]);
    expect(regles[0]).toEqual([
      '::view-transition-old(.fx-carte), ::view-transition-new(.fx-carte)',
      true,
    ]);
    expect(regles).toHaveLength(5);
    for (const [selecteur, nulle] of regles.slice(1))
      expect([selecteur, /\(\.fx-carte\):only-child$/.test(String(selecteur)), nulle]).toEqual([
        selecteur,
        true,
        false,
      ]);
  });

  it('un pas en arriere refait le chemin a l envers (glissement inverse) : l ancien part a droite en 150 ms, le neuf revient de la gauche en 240 ms', () => {
    const retour = 'html:active-view-transition-type(retour)::view-transition-';
    expect(couchesDe(`${retour}old(.fx-carte):only-child`)).toEqual([
      ['fx-vue-efface', 'var(--fx-d-sortie)', 'var(--fx-reponse)'],
      ['fx-vue-repart', 'var(--fx-d-sortie)', 'var(--fx-quitte)'],
    ]);
    expect(couchesDe(`${retour}new(.fx-carte):only-child`)).toEqual([
      ['fx-vue-parait', 'var(--fx-d-petit)', 'var(--fx-reponse)'],
      ['fx-vue-revient', 'var(--fx-d-petit)', 'var(--fx-ressort-contenu)'],
    ]);
  });

  // Measured in the real app (film of the way back): both texts showed at once for about a
  // quarter of the fade. The card that comes back waits until the one that leaves is gone (its own 150 ms), on the
  // tokens, with no duration and no way of the slide changed ; it still ends inside the 400 ms of the card group.
  it('au retour, la carte qui revient attend que celle qui part soit effacee : son delai est la sortie, tout finit dans le groupe', async () => {
    const { MOUVEMENT: M } = await import('@/lib/pedagogie/mouvement');
    const retour = 'html:active-view-transition-type(retour)::view-transition-';
    const delais = (s: string) =>
      couches(/animation:\s*([^;]+);/.exec(corpsOu(s))?.[1] ?? '').map(
        (c) => c.trim().split(/\s+/)[3],
      );
    expect(delais(`${retour}new(.fx-carte):only-child`)).toEqual([
      'var(--fx-d-sortie)',
      'var(--fx-d-sortie)',
    ]);
    expect(delais(`${retour}old(.fx-carte):only-child`)).toEqual(['both', 'both']);
    expect(M.sortie + M.petit).toBeLessThanOrEqual(M.contenu);
  });

  it('le reste de la page passe en fondu court, sur les jetons, jamais les valeurs du navigateur', () => {
    expect(corpsOu('::view-transition-group(root)').trim()).toBe(
      'animation-duration: var(--fx-d-sortie);',
    );
    expect(corpsOu('::view-transition-old(root),\n::view-transition-new(root)').trim()).toBe(
      'animation-timing-function: var(--fx-reponse);',
    );
  });

  it('descendre d un niveau dans la page : la carte et l etape qui s ouvre montent de 16px et apparaissent, une fois, jamais deux fois sous une transition de vue', () => {
    expect(SANS_COMMENTAIRES.replace(/\s+/g, ' ')).toContain(
      [
        '@media (prefers-reduced-motion: no-preference) {',
        "[data-formation] article.fx-carte, [data-formation] .fx-etape-ecran[id^='etape-'] {",
        'transition: opacity var(--fx-d-contenu) var(--fx-reponse), transform var(--fx-d-contenu) var(--fx-ressort-contenu); }',
        '@starting-style {',
        "[data-formation] article.fx-carte, [data-formation] .fx-etape-ecran[id^='etape-'] {",
        'opacity: 0; transform: translateY(16px); } }',
        '[data-formation]:is(:active-view-transition *) article.fx-carte { transition: none; } }',
      ].join(' '),
    );
    // The card is the element the film names ; the three steps of the module page carry the ids the sheet reads.
    expect(CARTE).toMatch(
      /<article\s+className="fx-carte"[^>]*?viewTransitionName: `fx-carte-\$\{numero\}`/,
    );
    expect(lire('components', 'pedagogie', 'auto-evaluation.tsx')).toContain(
      '<section id="etape-auto-evaluation" className="fx-etape-ecran"',
    );
    expect(lire('components', 'pedagogie', 'question-apres.tsx')).toMatch(
      /id="etape-question-libre"\s+className="fx-etape-ecran"/,
    );
    expect(lire('components', 'pedagogie', 'test-de-notion.tsx')).toContain(
      '<section id="etape-test-de-notion" className="fx-etape-ecran"',
    );
  });

  /** Plays the inline script against a fake page: the types its transition receives. */
  function typesApres(options: {
    navigationType?: string;
    sansNavigation?: boolean;
    sansVue?: boolean;
    sansTypes?: boolean;
  }): string[] {
    let ecouteur: ((e: unknown) => void) | undefined;
    const ajouter = (nom: string, f: (e: unknown) => void) => {
      if (nom === 'pagereveal') ecouteur = f;
    };
    const navigation = options.sansNavigation
      ? undefined
      : { activation: options.navigationType ? { navigationType: options.navigationType } : null };
    const types = new Set<string>();
    new Function('addEventListener', 'navigation', SCRIPT_RETOUR)(ajouter, navigation);
    ecouteur!({
      viewTransition: options.sansVue ? null : options.sansTypes ? {} : { types },
    });
    return [...types];
  }

  it('le type retour se pose pour un pas en arriere de l historique, et seulement lui', () => {
    expect(typesApres({ navigationType: 'traverse' })).toEqual(['retour']);
    for (const navigationType of ['push', 'replace', 'reload'])
      expect([navigationType, typesApres({ navigationType })]).toEqual([navigationType, []]);
    expect(typesApres({})).toEqual([]);
    expect(typesApres({ navigationType: 'traverse', sansNavigation: true })).toEqual([]);
    expect(() => typesApres({ navigationType: 'traverse', sansVue: true })).not.toThrow();
    expect(() => typesApres({ navigationType: 'traverse', sansTypes: true })).not.toThrow();
  });

  it('un passage que le navigateur abandonne n est pas une erreur de la page, tout autre refus le reste', () => {
    let ecouteur: ((e: unknown) => void) | undefined;
    new Function('addEventListener', 'navigation', SCRIPT_RETOUR)(
      (nom: string, f: (e: unknown) => void) => {
        if (nom === 'unhandledrejection') ecouteur = f;
      },
      undefined,
    );
    const arrete = (reason: unknown) => {
      const e = { reason, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn() };
      ecouteur!(e);
      return [e.preventDefault, e.stopImmediatePropagation].map((f) => f.mock.calls.length);
    };
    expect(arrete(new Error('Transition was skipped'))).toEqual([1, 1]);
    expect(arrete(new Error('Old view transition aborted by new view transition.'))).toEqual([
      1, 1,
    ]);
    for (const reason of [
      new Error('Failed to fetch'),
      new Error('The transition failed'),
      undefined,
      'x',
    ])
      expect(arrete(reason)).toEqual([0, 0]);
  });

  it('le script du retour est lu avant la page, en tete du gabarit de la formation, une seule fois', () => {
    // At the end of the card it was read after the whole card: a first paint before it left the step back without its
    // type, so it slid forward (1 film in 5). First in the layout, it is read before any page of the formation.
    const gabarit = lire('app', '(pedagogie)', 'layout.tsx');
    expect(gabarit.match(/<RetourDeVue \/>/g)).toHaveLength(1);
    expect(gabarit).toMatch(/<div data-formation="">\s*<RetourDeVue \/>/);
    expect(CARTE).not.toMatch(/RetourDeVue/);
  });

  it('la carte suivante reste un lien simple, avec le meme href que la page donne', () => {
    expect(CARTE.match(/<a className="fx-carte-suivante" href=\{suivante\.href\}>/g)).toHaveLength(
      1,
    );
    expect(CARTE).not.toMatch(/from 'next\/link'/);
    expect(ECRAN.match(/href: suivante\.href/g)).toHaveLength(2);
  });
});
