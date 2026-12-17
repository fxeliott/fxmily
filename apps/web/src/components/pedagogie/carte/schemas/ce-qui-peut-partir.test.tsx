// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { AU_DELA, FORMATS, SORTIE } from '@/lib/pedagogie/gravure/d-cartes68-eau';

import { Schema } from './ce-qui-peut-partir';

/** Card 8 held: fictive lines only. */
let reduit = false;
beforeEach(() => {
  reduit = false;
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: reduit && requete.includes('reduce'),
    media: requete,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    'requestAnimationFrame',
    vi.fn(() => 1),
  );
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const LIGNES = [
  'Ce qui part : une chose fictive, une deuxieme, une troisieme.',
  'Ce qui tient : un savoir fictif, sa glose.',
];
const dessin = (lignes: readonly string[] = LIGNES) => (
  <Schema
    id="ce-qui-peut-partir"
    lignes={lignes}
    texte=""
    attributs={{}}
    carte={8}
    videoId={null}
  />
);
const monter = (lignes?: readonly string[]) => {
  const { container } = render(dessin(lignes));
  return {
    container,
    scenes: [...container.querySelectorAll('svg.fx-partir-scene')],
    racine: container.querySelector<HTMLElement>('.fx-partir')!,
  };
};
const regle = () =>
  screen.getByRole<HTMLInputElement>('slider', { name: COPY['schema.tenue.regle'] });

const CSS = readFileSync(
  path.resolve(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');

describe('carte 8 : une scene tenue', () => {
  it('ses mots se lisent dans leur ordre, chaque groupe sous son nom', () => {
    monter();
    const liste = screen.getByRole('list', { name: 'Ce qui part' });
    expect(
      within(liste)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['une chose fictive', 'une deuxieme', 'une troisieme']);
    const reste = screen.getByRole('group', { name: 'Ce qui tient' });
    expect(reste.textContent).toBe('un savoir fictifsa glose');
  });

  it('la scene ne dit aucun mot : cachee au lecteur d ecran, sans texte', () => {
    const { container, scenes } = monter();
    expect(scenes.map((s) => s.getAttribute('data-format'))).toEqual(['large', 'etroit']);
    const dessins = [...container.querySelectorAll('.fx-tenue-dessin > *')];
    expect(dessins.length).toBeGreaterThan(2);
    for (const s of dessins) {
      expect(s.getAttribute('aria-hidden')).toBe('true');
      expect(s.textContent).toBe('');
    }
  });

  it('chaque format montre les trois choses et le fil, le fil par-dessus', () => {
    for (const s of monter().scenes) {
      expect(
        [...s.querySelectorAll('[data-part]')].map((g) => g.getAttribute('data-part')),
      ).toEqual(['0', '1', '2']);
      expect(s.lastElementChild?.getAttribute('class')).toBe('fx-partir-fil');
      expect(s.querySelectorAll('.fx-partir-fil > path')).toHaveLength(1);
      // The fish is one full shape, the water three lines.
      expect(s.querySelectorAll("[data-part='0'] *")).toHaveLength(1);
      expect(s.querySelectorAll('.fx-partir-crete')).toHaveLength(3);
      // His point is the last thing drawn: nothing covers where the line enters the water.
      expect(s.querySelector('.fx-partir-fil')?.lastElementChild?.getAttribute('class')).toBe(
        'fx-partir-point',
      );
    }
  });

  it('la riviere partie, une seule vague est a lui ; la lumiere de la main n en rallume aucune', () => {
    for (const s of monter().scenes) {
      const siennes = [...s.querySelectorAll('.fx-partir-onde')];
      expect(siennes).toHaveLength(1);
      expect(siennes[0]!.getAttribute('d')).toBe(
        s.querySelectorAll('.fx-partir-crete')[1]!.getAttribute('d'),
      );
    }
    const reflet = /\[data-formation\] \.fx-partir-reflet \{([^}]*)\}/.exec(CSS)![1]!;
    expect(reflet.replace(/\s+/g, ' ')).toContain(
      '* (1 - clamp(0, (var(--fx-t) - 0.38) / 0.26, 1))',
    );
  });

  it('sous la main, une seule vague prend du bleu, la sienne ; les deux autres restent d encre', () => {
    const { container } = monter();
    const reflets = [...container.querySelectorAll('.fx-partir-reflet')];
    expect(reflets).toHaveLength(2);
    reflets.forEach((r, i) => {
      const vagues = [...r.querySelectorAll('.fx-partir-vague')];
      expect(vagues.map((v) => v.hasAttribute('data-sienne'))).toEqual([false, true, false]);
      // The wave his line enters, the one that stays blue when the river has gone.
      const onde = container.querySelectorAll('.fx-partir-onde')[i]!;
      expect(vagues[1]!.getAttribute('d')).toBe(onde.getAttribute('d'));
    });
    const trait = (sel: string) => {
      const i = CSS.indexOf(`[data-formation] ${sel} {`);
      expect([sel, i >= 0]).toEqual([sel, true]);
      return /[^-]stroke: ([^;]+);/.exec(CSS.slice(i, CSS.indexOf('}', i)))?.[1];
    };
    expect(trait('.fx-partir-reflet')).toMatch(
      /^color-mix\(in srgb, var\(--fx-t1\) \d+%, transparent\)$/,
    );
    expect(trait('.fx-partir-reflet [data-sienne]')).toBe('var(--fx-bleu)');
    // The same without the colours of the page.
    const forcees = CSS.slice(CSS.lastIndexOf('.fx-partir-reflet [data-sienne]'));
    expect(forcees.slice(0, forcees.indexOf('}'))).toContain('stroke: Highlight;');
    expect(CSS).toMatch(
      /\.fx-partir-reflet,\s+\[data-formation\] \.fx-partir-crete \{\s+stroke: CanvasText;/,
    );
  });

  it('la regle tenue fait avancer la scene, et ses mots avec elle', () => {
    const { container, racine } = monter();
    const tenue = container.querySelector<HTMLElement>('.fx-tenue')!;
    expect(tenue.style.getPropertyValue('--fx-t')).toBe('1');
    const liste = container.querySelector<HTMLElement>('.fx-partir-liste')!;
    expect(liste.style.getPropertyValue('--fx-partir-t')).toBe('');
    fireEvent.input(regle(), { target: { value: '25' } });
    expect(tenue.style.getPropertyValue('--fx-t')).toBe('0.2500');
    expect(liste.style.getPropertyValue('--fx-partir-t')).toBe('0.2500');
    fireEvent.input(regle(), { target: { value: '0' } });
    expect(liste.style.getPropertyValue('--fx-partir-t')).toBe('0.0000');
    // Told to the list alone: on the card, the scene would be restyled a second time at each step.
    expect(racine.style.length).toBe(0);
  });

  it('un seul degrade de la scene entend la main, celui du fil : les autres sont hors d elle', () => {
    for (const scene of monter().scenes) {
      const [fixes, tenus] = [...scene.querySelectorAll(':scope > defs')];
      expect(fixes!.hasAttribute('data-fixe')).toBe(true);
      expect(tenus!.hasAttribute('data-fixe')).toBe(false);
      expect([...tenus!.children].map((e) => e.id.split('-').pop())).toEqual(['fil']);
      expect(fixes!.querySelectorAll('.fx-partir-f0').length).toBe(0);
      expect(fixes!.querySelectorAll('mask').length).toBe(3);
    }
  });

  it('chaque chose part apres la precedente, jamais deux a la fois, et toutes sont parties au bout', () => {
    const DUREE = 0.26;
    const departs = [0, 1, 2].map((k) => {
      const m = new RegExp(
        String.raw`\.fx-partir-scene \[data-part='${k}'\] \{\s*--p: clamp\(0, \(var\(--fx-t\) - ([\d.]+)\) / ([\d.]+), 1\);`,
      ).exec(CSS);
      expect(m?.[2]).toBe(String(DUREE));
      return Number(m![1]);
    });
    for (let k = 1; k < departs.length; k++)
      expect(departs[k]).toBeGreaterThanOrEqual(departs[k - 1]! + DUREE);
    expect(departs[2]! + DUREE).toBeLessThanOrEqual(1);
    // The word of each thing leaves with it.
    const mots = [0, 1, 2].map((k) =>
      Number(
        new RegExp(
          String.raw`\.fx-partir-plaque\[data-part='${k}'\] \{\s*--fx-partir-depart: ([\d.]+);`,
        ).exec(CSS)?.[1],
      ),
    );
    expect(mots).toEqual(departs);
  });

  it('il se joue assez lentement pour lire ce qui part : 3,6 secondes apres le retour de sa regle', () => {
    const images: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
    const { container } = monter();
    fireEvent.click(screen.getByRole('button', { name: COPY['carte.schema.rejouer'] }));
    images[images.length - 1]!(performance.now() + 400 + 1800);
    const t = Number(
      container.querySelector<HTMLElement>('.fx-tenue')!.style.getPropertyValue('--fx-t'),
    );
    expect(t).toBeGreaterThan(0.45);
    expect(t).toBeLessThan(0.55);
  });

  it('chaque chose s eteint comme une lampe : sa forme reste a peine, et la lampe de son mot la suit', () => {
    const eteint = [
      ...CSS.matchAll(
        /([^{}]*(?:fx-partir-scene \[data-part\]|fx-partir-plaque::before)[^{}]*)\{[^{}]*opacity: calc\(1 - ([\d.]+) \* var\(--p\)\);/g,
      ),
    ].map((m) => Number(m[2]));
    expect(eteint.length).toBeGreaterThanOrEqual(2);
    // Out: the scene keeps an eighth of its light, never nothing ; a lamp, a fifth.
    expect(1 - eteint[0]!).toBeGreaterThanOrEqual(0.1);
    expect(1 - eteint[0]!).toBeLessThanOrEqual(0.15);
    expect(1 - eteint[1]!).toBeGreaterThanOrEqual(0.18);
    expect(1 - eteint[1]!).toBeLessThanOrEqual(0.34);
  });

  it('ce qui reste est le plus grand point : celui de savoir est plus grand que les lampes qui s eteignent', () => {
    const taille = (sel: string) =>
      [...CSS.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
        .filter(([, s, corps]) => s!.includes(sel) && /width: \d+px;/.test(corps!))
        .map(([, , corps]) => Number(/(?:^|\s)width: (\d+)px;/.exec(corps!)?.[1]))
        .pop()!;
    expect(taille('.fx-partir-plaque::before')).toBeLessThanOrEqual(10);
    expect(taille('.fx-partir-reste::before')).toBeGreaterThanOrEqual(16);
  });

  it('la canne sort de rien par la droite : aucun bord ne la coupe', () => {
    monter().scenes.forEach((s, i) => {
      const l = FORMATS[i]!.boite[0];
      const degrade = s.querySelector('linearGradient[id$="-canne"]')!;
      expect(['x1', 'x2', 'y1', 'y2'].map((a) => Number(degrade.getAttribute(a)))).toEqual([
        l,
        l - SORTIE,
        0,
        0,
      ]);
      expect(degrade.firstElementChild?.getAttribute('class')).toBe('fx-partir-k0');
      expect(s.querySelector('.fx-partir-canne')?.getAttribute('fill')).toContain('-canne');
    });
    expect(CSS).toMatch(/\.fx-partir-k0 \{\s*stop-opacity: 0;/);
  });

  it('le halo de la main n est jamais coupe : il tient entre les deux bords a chaque instant', () => {
    const corps = /\[data-formation\] \.fx-partir-main::after \{([^}]*)\}/.exec(CSS)![1]!;
    const rayon = Number(/width: (\d+)px;/.exec(corps)![1]) / 2;
    const m =
      /scale\(clamp\(0, ([\d.]+) \+ ([\d.]+) \* min\(var\(--fx-t\), 1 - var\(--fx-t\)\), 1\)\)/.exec(
        corps,
      )!;
    for (const largeur of [288, 358, 720, 886])
      for (let k = 0; k <= 100; k++) {
        const t = k / 100;
        const bord = 22 + (largeur - 44) * Math.min(t, 1 - t);
        expect(
          rayon * Math.min(1, Number(m[1]) + Number(m[2]) * Math.min(t, 1 - t)),
        ).toBeLessThanOrEqual(bord + 0.5);
      }
    // Born with the first step, never a spot at rest.
    expect(corps).toMatch(/opacity: clamp\(0, 5 \* var\(--fx-t\), 1\);/);
  });

  it('ni hachure, ni tirete, ni cadre : la scene est faite de courbes et de degrades', () => {
    const html = renderToString(dessin());
    const scene = html.slice(html.indexOf('fx-partir-tenue'), html.indexOf('fx-partir-liste'));
    expect(scene).not.toMatch(/<(pattern|line|polyline|polygon)\b/);
    expect(scene).not.toMatch(/dasharray/i);
    // The only box is the one a mask is made of.
    expect(scene.match(/<rect\b/g)?.length).toBe(scene.match(/<mask\b/g)?.length);
    for (const d of scene.matchAll(/ d="([^"]+)"/g)) expect(d[1]).not.toMatch(/[HVhv]/);
    const regles = [...CSS.matchAll(/([^{}]*\.fx-partir-[^{}]*)\{([^{}]*)\}/g)];
    const dessinees = regles.filter(([, sel]) => /scene|vague|crete|fil|ligne|rond/.test(sel!));
    expect(dessinees.length).toBeGreaterThan(5);
    for (const [, , corps] of dessinees) expect(corps).not.toMatch(/dasharray|repeating-/);
  });

  it('la lumiere suit la main, sous sa poignee, et n est plus la au repos', () => {
    const { container } = monter();
    expect(container.querySelector('.fx-partir-main')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelectorAll('.fx-partir-reflet')).toHaveLength(2);
    expect(CSS).toContain('--fx-partir-x: calc(22px + (100% - 44px) * var(--fx-t));');
    for (const nom of ['main', 'reflet']) {
      const corps = new RegExp(String.raw`\[data-formation\] \.fx-partir-${nom} \{([^}]*)\}`).exec(
        CSS,
      )![1]!;
      // Nothing left of it at 1, all of it from 0.92 down.
      expect(corps).toMatch(/opacity:[^;]*clamp\(0, \(1 - var\(--fx-t\)\) \/ 0\.08, 1\)/);
      expect(corps).toContain('var(--fx-partir-x)');
    }
    expect(CSS).toMatch(/:is\(\.fx-partir-main, \.fx-partir-reflet\) \{[^}]*pointer-events: none;/);
  });

  it('le doigt sur le dessin le mene d un bout a l autre, une marge de chaque cote', () => {
    const { container } = monter();
    const cible = container.querySelector<HTMLElement>('.fx-tenue-dessin')!;
    vi.spyOn(cible, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 0,
      right: 900,
      bottom: 300,
      width: 800,
      height: 300,
      x: 100,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    const en = (x: number) =>
      fireEvent.pointerDown(cible, {
        clientX: 100 + x,
        clientY: 10,
        button: 0,
        isPrimary: true,
        pointerType: 'mouse',
        pointerId: 3,
      });
    const t = () =>
      container.querySelector<HTMLElement>('.fx-tenue')!.style.getPropertyValue('--fx-t');
    en(32);
    expect(t()).toBe('0.0000');
    en(400);
    expect(t()).toBe('0.5000');
    en(768);
    expect(t()).toBe('1.0000');
  });

  it('l eau coule sous la main sans montrer son bout : jamais plus loin que ce qui en est dessine', () => {
    const m =
      /\.fx-partir-vague \{\s*transform: translateX\(calc\(\(var\(--fx-t\) - 1\) \* \((\d+)px \+ (\d+)px \* var\(--k\)\)\)\);/.exec(
        CSS,
      );
    const rangs = [...monter().container.querySelectorAll<SVGElement>('.fx-partir-vague')].map(
      (v) => Number(v.style.getPropertyValue('--k')),
    );
    expect(new Set(rangs)).toEqual(new Set([0, 1, 2]));
    expect(Number(m![1]) + Number(m![2]) * Math.max(...rangs)).toBeLessThanOrEqual(AU_DELA / 2);
  });

  it('sans script, ses mots sont ceux de la fin', () => {
    expect(CSS).toContain('(var(--fx-partir-t, 1) - var(--fx-partir-depart))');
  });

  it('le fil est le seul trait qui prend de la force en avancant, et il est a lui', () => {
    const regles = [...CSS.matchAll(/([^{}]*\.fx-partir-[^{}]*)\{([^{}]*)\}/g)];
    const bleues = regles.filter(([, , corps]) => /var\(--fx-bleu\)/.test(corps!));
    // Blue: his line, its point and its light on the water ; what he holds ; what stays.
    expect(
      bleues
        .filter(([, sel]) => !/fx-partir-(f0|ligne|point|onde|b0|main|reflet|reste)/.test(sel!))
        .map(([, sel]) => sel!.trim()),
    ).toEqual([]);
    expect(CSS).toMatch(/\.fx-partir-ligne \{[^}]*calc\(2\.5px \+ 1\.5px \* var\(--fx-t\)\)/);
    for (const s of monter().scenes)
      expect(s.querySelector('.fx-partir-ligne')!.getAttribute('stroke')).toContain('-fil)');
  });

  it('le fil tient a la pointe tant que le pecheur est la ; lui parti, il vient de rien, jamais un bout dans le vide', () => {
    monter().scenes.forEach((s, i) => {
      const { canne, entree } = FORMATS[i]!;
      const d = s.querySelector('linearGradient[id$="-fil"]')!;
      expect(['x1', 'y1', 'x2', 'y2'].map((a) => Number(d.getAttribute(a)))).toEqual([
        ...canne[3],
        ...entree,
      ]);
      expect([...d.children].map((e) => e.getAttribute('class'))).toEqual([
        'fx-partir-f0',
        'fx-partir-f1',
      ]);
    });
    // It starts to go with the rod, and is gone with it: the third of the things that leave.
    expect(CSS).toMatch(
      /\.fx-partir-f0 \{\s*stop-opacity: calc\(1 - clamp\(0, \(var\(--fx-t\) - 0\.7\) \/ 0\.26, 1\)\);/,
    );
  });

  it('en couleurs forcees, une lampe eteinte est un anneau vide, et le fil prend la couleur du systeme', () => {
    const forcees = CSS.split('@media (forced-colors: active)').slice(1).join('');
    expect(forcees).toMatch(
      /\.fx-partir-plaque::before \{[^}]*border: 2px solid CanvasText;[^}]*calc\(\(1 - var\(--p\)\) \* 100%\)/,
    );
    expect(forcees).toMatch(/\.fx-partir-fil path,[^{]*\{\s*stroke: Highlight;/);
    // A line of light on a white page would be gone.
    expect(forcees).toMatch(/\.fx-partir-crete \{\s*stroke: CanvasText;/);
  });

  it('un seul format a la fois : l etroit, puis le large quand la surface le permet', () => {
    expect(CSS).toMatch(/\.fx-partir-scene\[data-format='large'\] \{\s*display: none;/);
    expect(CSS).toMatch(/\.fx-partir-reflet\[data-format='large'\] \{\s*display: none;/);
    expect(CSS).toMatch(
      /@container fx-surface \(min-width: 560px\) \{\s*\[data-formation\] :is\(\.fx-partir-scene, \.fx-partir-reflet\)\[data-format='large'\] \{\s*display: block;\s*\}\s*\[data-formation\] :is\(\.fx-partir-scene, \.fx-partir-reflet\)\[data-format='etroit'\] \{\s*display: none;/,
    );
  });

  it('deux scenes sur une page : chacune ses degrades, et chaque appel trouve le sien', () => {
    const { container } = render(
      <>
        {dessin()}
        {dessin()}
      </>,
    );
    const ids = [...container.querySelectorAll('[id]')].map((e) => e.id);
    expect(ids.length).toBeGreaterThan(20);
    expect(new Set(ids).size).toBe(ids.length);
    const appels = [...container.innerHTML.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1]!);
    expect(appels.length).toBeGreaterThan(20);
    expect(appels.filter((h) => !ids.includes(h))).toEqual([]);
    // Each drawing lends only to itself: one that is not displayed lends nothing.
    for (const s of container.querySelectorAll('svg.fx-partir-scene'))
      for (const m of s.innerHTML.matchAll(/url\(#([^)]+)\)/g))
        expect(s.querySelector(`[id="${m[1]}"]`)).not.toBeNull();
  });

  it('« Rejouer » n est la que si le mouvement est permis', () => {
    monter();
    expect(screen.getByRole('button', { name: COPY['carte.schema.rejouer'] })).toBeTruthy();
    cleanup();
    reduit = true;
    monter();
    expect(screen.queryByRole('button', { name: COPY['carte.schema.rejouer'] })).toBeNull();
    // The rule stays: a drawing held by its hand is not a motion that plays.
    expect(regle().value).toBe('100');
  });

  it('un bloc qui ne se lit pas ainsi garde ses lignes, sans dessin a moitie', () => {
    const { container } = monter(['Une ligne sans deux points']);
    expect(container.querySelector('.fx-partir')).toBeNull();
    expect(container.textContent).toContain('Une ligne sans deux points');
  });
});
