import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * The sheet of the scenes holds the language of formation.css: its scope, its tokens, no small text, no animation of its
 * own (motion belongs to the clock of the scene), no colour of the market outside the market.
 */
const lire = (f: string) => readFileSync(path.join(import.meta.dirname, f), 'utf8');
const CSS = lire('formation-scene.css').replace(/\/\*[\s\S]*?\*\//g, '');
const FORMATION = lire('formation.css').replace(/\/\*[\s\S]*?\*\//g, '');

/** Every innermost rule: its selector on one line, its body. */
const regles = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  ([, sel, corps]) => [sel!.trim().replace(/\s+/g, ' '), corps!] as const,
);
/** Commas at depth 0 only. */
const parts = (sel: string) => {
  const out: string[] = [];
  let [p, debut] = [0, 0];
  for (let i = 0; i < sel.length; i++) {
    if (sel[i] === '(') p += 1;
    if (sel[i] === ')') p -= 1;
    if (sel[i] === ',' && p === 0) {
      out.push(sel.slice(debut, i).trim());
      debut = i + 1;
    }
  }
  return [...out, sel.slice(debut).trim()];
};

/** The smallest screen draws at 0,84 of the drawing (`--fx-scene-e`): what a measure is worth there, in pixels. */
const PLUS_PETIT = 0.84;
const plancher = (v: string): number => {
  const px = /^(?:max\()?([\d.]+)px/.exec(v);
  if (px) return Number(px[1]);
  const echelle = /^calc\(([\d.]+) \* var\(--fx-scene-[elt]\)\)$/.exec(v);
  if (echelle) return Number(echelle[1]) * PLUS_PETIT;
  return v === 'var(--fx-scene-petit)' ? 14 : Number.NaN;
};
const valeurs = (corps: string, nom: RegExp) =>
  [...corps.matchAll(new RegExp(`(?:^|[\\s;])(?:${nom.source}):\\s*([^;]+);`, 'g'))].map((m) =>
    m[1]!.replace(/\s+/g, ' '),
  );

describe('formation-scene.css', () => {
  it('importee par la formation, apres formation.css', () => {
    const layout = lire('layout.tsx');
    expect(layout.indexOf("'./formation-scene.css'")).toBeGreaterThan(
      layout.indexOf("'./formation.css'"),
    );
  });

  it('chaque regle vit sous [data-formation], ou efface l app derriere une scene prise', () => {
    const PRISE = 'html:has([data-formation] .fx-scene[data-prise])';
    // The one thing the formation changes in the app around it: the bar at the bottom is whole there. That rule says nothing else.
    const BARRE = "html:has([data-formation]) [data-slot='app-bottom-nav']";
    expect(regles.filter(([sel]) => sel === BARRE).map(([, corps]) => corps.trim())).toEqual([
      '--nav-verre: var(--nav-plein);',
    ]);
    const hors = regles
      .flatMap(([sel]) => parts(sel))
      .filter(
        (s) => !/^(?:\.light )?\[data-formation\]/.test(s) && !s.startsWith(PRISE) && s !== BARRE,
      );
    expect(hors).toEqual([]);
  });

  it('chaque jeton employe est pose, ici ou dans formation.css', () => {
    const poses = new Set(
      [...`${CSS}${FORMATION}`.matchAll(/(--fx-[a-z0-9-]+)\s*:/g)].map((m) => m[1]),
    );
    // Four are measures of the moment: what the keyboard left, how much the stage has grown. The script writes them.
    const ecran = lire('../../components/pedagogie/scene/scene-lecon.tsx');
    for (const [, j] of ecran.matchAll(/setProperty\('(--fx-[a-z-]+)'/g)) poses.add(j);
    const employes = new Set([...CSS.matchAll(/var\((--fx-[a-z0-9-]+)/g)].map((m) => m[1]!));
    expect(employes.size).toBeGreaterThan(20);
    expect([...employes].filter((j) => !poses.has(j))).toEqual([]);
  });

  it('chaque jeton du sombre qui depend du fond a sa valeur en clair', () => {
    const [sombre, clair] = ['[data-formation] .fx-scene', '.light [data-formation] .fx-scene'].map(
      (s) => regles.find(([sel]) => sel === s)![1],
    );
    for (const j of ['t3', 'champ', 'champ-fort', 'halo', 'voile', 'loin', 'prise', 'lueur'])
      for (const theme of [sombre!, clair!]) expect(theme).toContain(`--fx-scene-${j}:`);
  });

  it('aucun texte sous 14 px', () => {
    // The box the script measures holds no word ; a title gives way to its longest word (`--long`), from far above.
    const tailles = regles
      .filter(([s]) => !s.endsWith('.fx-scene-cadre'))
      .flatMap(([, x]) => valeurs(x, /font-size/));
    const titres = tailles.filter((t) => t.startsWith('min('));
    const autres = tailles.filter((t) => !t.startsWith('min('));
    expect(autres.length).toBeGreaterThan(30);
    expect(autres.filter((t) => !(plancher(t) >= 14))).toEqual([]);
    expect(titres.length).toBeGreaterThan(4);
    for (const t of titres) {
      expect(t).toContain('var(--long, 1)');
      expect(Number(/([\d.]+) \* var\(--fx-scene-t\)/.exec(t)?.[1])).toBeGreaterThan(22);
    }
    expect(CSS).toMatch(/--fx-scene-petit:\s*max\(14px,/);
  });

  it('quatre familles, par la taille de la scene et jamais de la fenetre', () => {
    const conteneurs = [...CSS.matchAll(/@container fx-scene ([^{]+)\{/g)].map((m) => m[1]);
    expect(conteneurs).toHaveLength(3);
    const places = [...CSS.matchAll(/--fx-scene-place:\s*([a-z]+)/g)].map((m) => m[1]);
    // The fold borrows the place of a phone on its side.
    expect(places).toEqual(['debout', 'tablette', 'couche', 'large', 'couche']);
    expect(CSS).not.toMatch(/@media[^{]*(?:min|max)-(?:width|height)/);
    // The help of crisis alone takes its share of the window: it stands outside the scene.
    const scene = regles.filter(([s]) => !s.includes('.fx-aide')).map(([, x]) => x);
    expect(scene.filter((x) => /\d(?:vw|vh|dvh|svh)\b/.test(x))).toEqual([]);
    expect(regles.find(([s]) => s === '[data-formation] .fx-scene[data-prise]')?.[1]).toContain(
      'container: fx-scene / size',
    );
  });

  it('les quatre bords laissent l encoche et la barre du systeme', () => {
    for (const cote of ['top', 'right', 'bottom', 'left'])
      expect(CSS).toContain(`env(safe-area-inset-${cote})`);
  });

  it('rien ne se place ailleurs que dans la feuille : le script n a aucun seuil de largeur', () => {
    const ecran = lire('../../components/pedagogie/scene/scene-lecon.tsx');
    expect(ecran).toContain("getPropertyValue('--fx-scene-place')");
    expect(ecran).not.toMatch(/clientWidth\s*[<>]|p\.l\s*[<>]=?\s*\w/);
  });

  it('aucune animation a elle : le mouvement est a l horloge, et rien ne transite en mouvement reduit', () => {
    expect(CSS).not.toMatch(/@keyframes|animation/);
    const reduit = /prefers-reduced-motion: reduce\)\s*\{([\s\S]*?\})\s*\}/.exec(CSS)?.[1] ?? '';
    expect(reduit).toContain('transition: none');
  });

  it('un mot du metier passe au-dessus des lignes voisines, et la premiere ligne lui laisse sa hauteur', () => {
    const corps = (sel: string) => regles.find(([s]) => s === sel)![1];
    const mot = corps('[data-formation] .fx-mot');
    expect(valeurs(mot, /position/)).toEqual(['relative']);
    // Its letters over every other word of the trade: they would not be if the word kept them in a layer of its own.
    expect(valeurs(mot, /z-index/)).toEqual([]);
    const lettres = corps('[data-formation] .fx-mot > span');
    expect(valeurs(lettres, /position/)).toEqual(['relative']);
    expect(Number(valeurs(lettres, /z-index/)[0])).toBeGreaterThan(0);
    // His words are cut at their edge: over the first line, half of what 44 px have more than a line of 16 px.
    expect(plancher(valeurs(corps('[data-formation] .fx-scene > *'), /--fx-scene-doigt/)[0]!)).toBeGreaterThanOrEqual((44 - 1.3 * 16) / 2); // prettier-ignore
    const place = corps('[data-formation] .fx-scene[data-prise] .fx-scene-mots');
    expect(valeurs(place, /padding/)[0]).toMatch(/^var\(--fx-scene-doigt\) /);
    // Nor do the words lose it when they are long: their place grows by as much.
    for (const [sel, c] of regles.filter(([s]) => /\.fx-scene-mots(?::has|$)/.test(s)))
      for (const v of valeurs(c, /max-height/).filter((x) => x.includes('--fx-scene-part')))
        expect(v, sel).toContain('+ var(--fx-scene-doigt)');
    // The stage gives nothing for it: what the words take at their head, the air over them gives back.
    expect(valeurs(corps('[data-formation] .fx-scene-cadre'), /padding-bottom/)[0]).toContain('- var(--fx-scene-doigt)'); // prettier-ignore
  });

  it('chaque cible fait 44 px de haut au moins', () => {
    for (const c of [
      'sortir',
      'segs > *',
      'plus',
      'loin-fermer',
      'poignee',
      'glisse',
      'principal',
      'choix button',
      'cases button',
      'fiche button',
      'ajouter',
      'avant',
      'bouton',
    ]) {
      // prettier-ignore
      const corps = regles.filter(([s]) => s.endsWith(`.fx-scene-${c}`)).map(([, x]) => x);
      const hauteurs = corps.flatMap((x) => valeurs(x, /(?:min-)?height/)).map(plancher);
      expect(hauteurs.length, c).toBeGreaterThan(0);
      for (const h of hauteurs) expect(h, c).toBeGreaterThan(43);
    }
  });

  it('la barre du bas de l app se cache pendant une scene, et rien n y reste au clavier', () => {
    const cache = regles.find(([s, c]) => s.startsWith('html:has') && c.includes('visibility'));
    expect(cache?.[1]).toContain('visibility: hidden');
    const shell = lire('../../components/nav/app-shell.tsx');
    // The three parts of the shell stand side by side: hiding one never hides another, so each is named. The bar was taken for a
    // child of the content once, and it covered the button of his self-assessment.
    const contenu = shell.slice(shell.indexOf('<div data-slot="app-contenu"'));
    expect(contenu.indexOf('</div>')).toBeLessThan(contenu.indexOf('data-slot="app-bottom-nav"'));
    for (const part of ['app-contenu', 'app-sidebar', 'app-bottom-nav']) {
      expect(shell).toContain(`data-slot="${part}"`);
      expect(cache?.[0]).toContain(`[data-slot='${part}']`);
    }
  });
});
