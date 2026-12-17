// @vitest-environment jsdom
/**
 * The end of a module staged: « Ce que tu sais faire » lit line after line as it comes into view, the light of
 * « Acquis », the line of certainty after them, the mirror after a breath. Every word from the server ; nothing held nor
 * played without JavaScript, under reduced motion or when already in view ; `backwards` only. Invented texts only.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/(pedagogie)/formation/actions', () => ({ refuserAdaptationAction: vi.fn() }));

import { ControleDuModule } from '@/components/pedagogie/controle-du-module';
import { MARGE_REVELATION } from '@/components/pedagogie/moment-fort';

const SRC = path.join(import.meta.dirname, '..', '..');
const lire = (...p: string[]) => readFileSync(path.join(SRC, ...p), 'utf8');
const CSS = lire('app', '(pedagogie)', 'formation.css').replace(/\/\*[\s\S]*?\*\//g, '');

const VERDICTS = [
  { id: 'independance-education.un', texte: 'Objectif un', etat: 'acquis' as const },
  { id: 'independance-education.deux', texte: 'Objectif deux', etat: 'pas-encore' as const },
];

class FauxObservateur {
  static tous: FauxObservateur[] = [];
  vus: Element[] = [];
  coupe = false;
  constructor(
    private rappel: IntersectionObserverCallback,
    public options?: IntersectionObserverInit,
  ) {
    FauxObservateur.tous.push(this);
  }
  observe(el: Element) {
    this.vus.push(el);
  }
  disconnect() {
    this.coupe = true;
  }
  unobserve() {}
  takeRecords() {
    return [];
  }
  voir(isIntersecting: boolean) {
    this.rappel(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

/** The page as the member gets it: below the fold or in view, reduced motion or not. */
function poser({ haut = 2000, reduit = false, observateur = true } = {}) {
  FauxObservateur.tous = [];
  if (observateur) vi.stubGlobal('IntersectionObserver', FauxObservateur);
  else vi.stubGlobal('IntersectionObserver', undefined);
  // The exact query: « no-preference » holds the letters of « reduce » too.
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: reduit && q === '(prefers-reduced-motion: reduce)',
  }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    top: haut,
  } as DOMRect);
}
async function monter() {
  const hote = document.createElement('div');
  document.body.append(hote);
  const racine = createRoot(hote);
  await act(async () => {
    racine.render(<ControleDuModule verdicts={VERDICTS} evaluations={[]} revisionsActives />);
  });
  const section = hote.querySelector('section')!;
  return { section, demonter: () => act(() => racine.unmount()) };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('la fin du module, sans JavaScript', () => {
  it('le texte complet est rendu par le serveur, sans attribut d apparition ni style', () => {
    const html = renderToStaticMarkup(
      <ControleDuModule verdicts={VERDICTS} evaluations={[]} revisionsActives />,
    );
    for (const mot of ['Objectif un', 'Objectif deux', 'Acquis', 'Pas encore'])
      expect(html).toContain(mot);
    expect(html).not.toContain('data-apparition');
    expect(html).not.toContain('style=');
  });

  it('les deux sections portent l apparition, chacune par l id de son titre', () => {
    const cm = lire('components', 'pedagogie', 'controle-du-module.tsx');
    const fm = lire('components', 'pedagogie', 'fin-du-module.tsx');
    expect(cm).toContain('id="controle-titre"');
    expect(cm).toMatch(/<ApparitionAuDefilement cible="controle-titre" \/>\s*<\/section>/);
    expect(fm).toContain('<h2 id={titre} className="fx-h2">');
    expect(fm).toMatch(/<ApparitionAuDefilement cible=\{titre\} \/>\s*<\/section>/);
  });
});

describe('ApparitionAuDefilement, dans le navigateur', () => {
  it('sous le pli : tenue, puis jouee seulement a l entree dans l ecran, une fois', async () => {
    poser();
    const { section } = await monter();
    expect(section.dataset['apparition']).toBe('attente');
    const [o] = FauxObservateur.tous;
    expect(o!.vus).toEqual([section]);
    expect(o!.options?.rootMargin).toBe(MARGE_REVELATION);
    act(() => o!.voir(false));
    expect(section.dataset['apparition']).toBe('attente');
    act(() => o!.voir(true));
    expect(section.dataset['apparition']).toBe('joue');
    expect(o!.coupe).toBe(true);
  });

  it('mouvement reduit : aucun attribut, aucun observateur, sous le pli comme deja dans l ecran', async () => {
    for (const haut of [2000, 10]) {
      poser({ reduit: true, haut });
      const { section, demonter } = await monter();
      expect([haut, section.hasAttribute('data-apparition')]).toEqual([haut, false]);
      expect(FauxObservateur.tous).toEqual([]);
      await demonter();
    }
  });

  it('deja dans l ecran : rien n est tenu, la lumiere passe (vue) ; sans IntersectionObserver : tout est la, immobile', async () => {
    poser({ haut: 10 });
    const vue = await monter();
    expect(vue.section.dataset['apparition']).toBe('vue');
    expect(FauxObservateur.tous).toEqual([]);
    await vue.demonter();
    expect(vue.section.hasAttribute('data-apparition')).toBe(false);
    poser({ observateur: false });
    const sans = await monter();
    expect(sans.section.hasAttribute('data-apparition')).toBe(false);
  });

  it('demontee, la section ne reste jamais tenue', async () => {
    poser();
    const { section, demonter } = await monter();
    expect(section.dataset['apparition']).toBe('attente');
    await demonter();
    expect(section.hasAttribute('data-apparition')).toBe(false);
    expect(FauxObservateur.tous[0]!.coupe).toBe(true);
  });
});

/** Top-level blocks of the sheet, each with its prelude. */
function blocs(css: string) {
  const out: { prelude: string; corps: string }[] = [];
  let profondeur = 0;
  let debut = 0;
  let ouverture = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      if (profondeur === 0) ouverture = i;
      profondeur++;
    } else if (css[i] === '}') {
      profondeur--;
      if (profondeur === 0) {
        out.push({
          prelude: css.slice(debut, ouverture).trim(),
          corps: css.slice(ouverture + 1, i),
        });
        debut = i + 1;
      }
    }
  }
  return out;
}
const MOMENTS = blocs(CSS).filter((b) =>
  /data-apparition|fx-moment-(?:rang|dernier)/.test(b.corps + b.prelude),
);
/** The body of a rule ; `dernier`: its last occurrence (the delay of the light comes after its animation). */
const corpsDe = (selecteur: string, dernier = false) => {
  const i = dernier ? CSS.lastIndexOf(`${selecteur} {`) : CSS.indexOf(`${selecteur} {`);
  expect(i).toBeGreaterThan(-1);
  return CSS.slice(i + selecteur.length + 2, CSS.indexOf('}', i));
};
const jeton = (k: string) => Number(new RegExp(`${k}:\\s*(\\d+)ms`).exec(CSS)![1]);
/** What a delay plays, its tokens and ranks replaced by their values. */
const delai = (corps: string, rang: number) => {
  const expr = /animation-delay:\s*([^;]+);/
    .exec(corps)![1]!
    .replace(/var\(--fx-moment-(?:rang|dernier), 0\)/g, String(rang))
    .replace(/var\((--fx-d-[a-z]+)\)/g, (_, k: string) => String(jeton(k)))
    .replace(/min\(/g, 'Math.min(')
    .replace(/calc\(/g, '(')
    .replace(/(\d+)ms/g, '$1');
  return Number(new Function(`return ${expr}`)());
};
const LIGNE = "[data-formation] .fx-controle[data-apparition='joue'] .fx-controle-ligne";
const LUEUR = "[data-formation] .fx-controle[data-apparition='joue'] dd[data-etat='acquis']::after";
const SUITE = "[data-formation] .fx-controle[data-apparition='joue'] > .fx-choix-lignes";
const MIROIR =
  "[data-formation] .fx-miroir[data-apparition='joue'] > :is(.fx-h2, [data-ordre]:not(p))";

/** Commas at depth 0 only, each selector on one line. */
function auPremierNiveau(liste: string): string[] {
  const out: string[] = [];
  let profondeur = 0;
  let cur = '';
  for (const c of liste) {
    if (c === '(') profondeur++;
    if (c === ')') profondeur--;
    if (c === ',' && profondeur === 0) {
      out.push(cur);
      cur = '';
    } else cur += c;
  }
  return [...out, cur].map((s) => s.replace(/\s+/g, ' ').trim());
}
/** The rules inside the blocks of the end of a module. */
const REGLES = MOMENTS.flatMap((b) => blocs(b.corps));
/** The selectors of one state whose body holds `propriete`, pseudo-elements left out (the DOM cannot match them). */
const selecteursDe = (etat: string, propriete: RegExp) =>
  REGLES.filter((r) => propriete.test(r.corps))
    .flatMap((r) => auPremierNiveau(r.prelude))
    .filter((s) => s.includes(`[data-apparition='${etat}']`) && !s.includes('::'));
const tenu = (el: Element, etat: string) =>
  selecteursDe(etat, /opacity:\s*0/).some((s) => el.matches(s));
const joue = (el: Element, etat: string) =>
  selecteursDe(etat, /animation:/).some((s) => el.matches(s));
/** The body of the rule that plays an element. */
const regleQuiJoue = (el: Element) =>
  REGLES.find(
    (r) =>
      /animation:/.test(r.corps) &&
      auPremierNiveau(r.prelude).some((s) => !s.includes('::') && el.matches(s)),
  )?.corps;
/** « Ce que tu sais faire » as the server renders it, in the formation, in one state. */
function controle(etat: string, revisionsActives: boolean) {
  document.body.innerHTML = `<div data-formation>${renderToStaticMarkup(
    <ControleDuModule verdicts={VERDICTS} evaluations={[]} revisionsActives={revisionsActives} />,
  )}</div>`;
  const section = document.querySelector('section')!;
  section.dataset['apparition'] = etat;
  return section;
}

describe('formation.css, la fin du module, element par element', () => {
  it('en attente, chaque ligne et la ligne des revisions ou du choix sont tenues ; en jeu, chacune entre', () => {
    for (const actives of [true, false]) {
      const s = controle('attente', actives);
      const suivantes = [
        ...s.querySelectorAll(
          '.fx-controle-ligne, .fx-controle > .fx-controle-revisions, .fx-controle > .fx-choix-lignes',
        ),
      ];
      expect(suivantes.length).toBe(3);
      for (const el of suivantes)
        expect([el.className, tenu(el, 'attente')]).toEqual([el.className, true]);
      expect(tenu(s.querySelector('.fx-h2')!, 'attente')).toBe(false);
      s.dataset['apparition'] = 'joue';
      for (const el of suivantes)
        expect([el.className, joue(el, 'joue')]).toEqual([el.className, true]);
      // The reviews or the choice come after the last line, played by the delayed rule.
      const derniere = s.lastElementChild!;
      expect(derniere.className).toMatch(/^fx-(?:controle-revisions|choix-lignes)$/);
      expect(regleQuiJoue(derniere)).toBe(corpsDe(SUITE));
    }
  });

  it('deja dans l ecran (vue) : aucune ligne tenue ni rejouee, seule la lumiere d Acquis passe une fois, sans attendre', () => {
    const s = controle('vue', true);
    for (const el of s.querySelectorAll('.fx-controle > *, .fx-controle-ligne'))
      expect([el.className, tenu(el, 'vue'), joue(el, 'vue')]).toEqual([
        el.className,
        false,
        false,
      ]);
    const lumiere = REGLES.filter((r) => r.corps.includes('fx-moment-lueur'));
    expect(lumiere.map((r) => auPremierNiveau(r.prelude))).toEqual([
      [LUEUR.replace("'joue'", "'vue'"), LUEUR],
    ]);
    expect(
      REGLES.filter((r) => r.prelude.includes("'vue'") && /animation-delay/.test(r.corps)),
    ).toEqual([]);
  });

  it('La suite reste inchangee : son paragraphe n est ni tenu ni joue, en attente comme en jeu', () => {
    const fm = lire('components', 'pedagogie', 'fin-du-module.tsx');
    expect(fm).toMatch(/\{suite \? \(\s*<p data-ordre=\{miroir\.lettre \? '4' : '3'\}>/);
    document.body.innerHTML =
      '<div data-formation><section class="fx-miroir"><h2 class="fx-h2">T</h2>' +
      '<div data-ordre="1">a</div><div data-ordre="2">b</div><div data-ordre="3">c</div>' +
      '<p data-ordre="4"><a class="fx-btn" href="/x">s</a></p></section></div>';
    const s = document.querySelector('section')!;
    const suite = [s.querySelector('p')!, s.querySelector('a')!];
    for (const etat of ['attente', 'joue']) {
      s.dataset['apparition'] = etat;
      for (const el of suite)
        expect([etat, el.tagName, tenu(el, etat), joue(el, etat)]).toEqual([
          etat,
          el.tagName,
          false,
          false,
        ]);
      for (const el of s.querySelectorAll('h2, div'))
        expect([etat, el.tagName, etat === 'attente' ? tenu(el, etat) : joue(el, etat)]).toEqual([
          etat,
          el.tagName,
          true,
        ]);
    }
  });
});

describe('formation.css, la fin du module', () => {
  it('tenue et jouee seulement sur un ecran, hors mouvement reduit', () => {
    const tenus = MOMENTS.filter((b) => b.corps.includes('data-apparition'));
    expect(tenus.length).toBeGreaterThanOrEqual(2);
    for (const b of tenus)
      expect(b.prelude).toBe('@media screen and (prefers-reduced-motion: no-preference)');
  });

  it('remplissage backwards seulement, durees par jetons, jamais both ni forwards', () => {
    const animations = [
      ...CSS.matchAll(/animation:\s*([^;]*fx-moment-(?:paraitre|ligne|monter|lueur)[^;]*);/g),
    ].flatMap(([, v]) => v!.split(','));
    expect(animations.length).toBe(6);
    for (const couche of animations) {
      expect(couche).toMatch(
        /^\s*fx-moment-(?:paraitre|ligne|monter|lueur) var\(--fx-d-(?:contenu|scene)\) var\(--fx-[a-z-]+\) backwards$/,
      );
      expect(couche).not.toMatch(/\b(?:both|forwards)\b/);
    }
    expect(MOMENTS.map((b) => b.corps).join('')).not.toMatch(/animation-fill-mode/);
  });

  it('les images cles ne touchent que transform et opacity', () => {
    const cles = [
      ...CSS.matchAll(/@keyframes fx-moment-(?:paraitre|ligne|monter|lueur) \{([\s\S]*?\})\s*\}/g),
    ];
    expect(cles.length).toBe(4);
    for (const [, corps] of cles)
      for (const [, p] of corps!.matchAll(/([a-z-]+)\s*:/g))
        expect(['opacity', 'transform']).toContain(p);
  });

  it('les lignes, 240 ms d ecart, six pas au plus ; la lumiere apres sa ligne ; la suite apres la derniere', () => {
    expect(jeton('--fx-d-petit')).toBe(240);
    for (const [n, r] of [
      [2, 1],
      [3, 2],
      [4, 3],
      [5, 4],
    ])
      expect(corpsDe(`[data-formation] .fx-controle-ligne:nth-child(${n})`)).toContain(
        `--fx-moment-rang: ${r};`,
      );
    expect(corpsDe('[data-formation] .fx-controle-ligne:nth-child(n + 6)')).toContain(
      '--fx-moment-rang: 5;',
    );
    const lignes = [0, 1, 2, 3, 4, 5].map((r) => delai(corpsDe(LIGNE), r));
    expect(lignes).toEqual([0, 240, 480, 720, 960, 1200]);
    for (const r of [0, 1, 5]) expect(delai(corpsDe(LUEUR, true), r)).toBeGreaterThan(lignes[r]!);
    for (const dernier of [0, 2, 5])
      expect(delai(corpsDe(SUITE), dernier)).toBeGreaterThanOrEqual(
        lignes[dernier]! + jeton('--fx-d-contenu'),
      );
    expect(corpsDe(SUITE)).toContain(
      'fx-moment-paraitre var(--fx-d-contenu) var(--fx-reponse) backwards;',
    );
  });

  it('la lumiere traverse Acquis une fois, en scene et courbe expressive ; Pas encore reste calme, sans rouge', () => {
    expect(corpsDe(LUEUR)).toContain(
      'animation: fx-moment-lueur var(--fx-d-scene) var(--fx-expressif) backwards;',
    );
    expect(corpsDe(LUEUR)).toContain('opacity: 0;');
    const texte = MOMENTS.map((b) => b.prelude + b.corps).join('');
    expect(texte).not.toMatch(/pas-encore|je-ne-sais-pas|rouge|red\b/);
    expect(CSS).toMatch(/> dd:is\(\[data-etat='pas-encore'\][^{]*\{\s*color: var\(--fx-t2\);/);
  });

  it('le miroir entre apres une respiration ; le logo et l image gardent leur revelation', () => {
    expect(delai(corpsDe(MIROIR), 0)).toBe(jeton('--fx-d-contenu'));
    expect(MOMENTS.map((b) => b.corps).join('')).not.toMatch(/fx-signature|\.fx-moment(?![-\w])/);
  });
});
