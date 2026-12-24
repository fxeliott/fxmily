// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { CHAMP_PLANCHER, placeY } from '@/lib/pedagogie/gravure/marge';

import { Schema } from './plancher-qui-suit';

/** The block of the card « le plancher qui suit », word for word as it is versed after the answer of the exercise. */
const LIGNES = [
  'Phrase fictive, des soirs 1 à 4 on lit 100, 103, 101, 104. Au soir 4 le plus haut lu est 106. Écart permis : 6.',
  'Phrase fictive : 94 sans bouger. Au soir 4, ce qui reste vaut 10.',
  'Phrase fictive, on lit dans l’ordre 94, 97, 97, 98. Au soir 3, rien ne descend. Au soir 4, il reste 6.',
  'Phrase fictive, la plus serrée : 100 le soir 4. Pour 104 lus, il reste 4.',
];

const espaces = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="plancher-qui-suit"
        lignes={lignes}
        texte={lignes.join('\n')}
        attributs={{}}
        carte={1}
        videoId={null}
      />
    </div>,
  );
  const un = <E extends Element = HTMLElement>(s: string) => container.querySelector<E>(s);
  const tous = (s: string) => [...container.querySelectorAll<HTMLElement>(s)];
  return {
    container,
    un,
    lu: () => espaces(un('.fx-marge-lu')?.textContent),
    planchers: () => tous('[data-plancher]').map((e) => e.textContent),
    avant: () => tous('.fx-marge-perle[data-avant]').map((e) => Number(e.dataset['soir'])),
    trait: (nom: string) => un(`[data-trait="${nom}"]`)?.getAttribute('d') ?? '',
    // The buttons are the shared piece ChoixDeVue (vues.tsx): they carry data-vue-bouton, not data-vue.
    choisir: (vue: string) => fireEvent.click(un(`button[data-vue-bouton="${vue}"]`)!),
    presse: () => tous('button[data-vue-bouton]').map((b) => b.getAttribute('aria-pressed')),
    doigt: () => un('.fx-marge-doigt')!.style,
    tenirA: (t: number) =>
      fireEvent.input(un('input[type="range"]')!, { target: { value: String(t * 100) } }),
  };
}

/** The points of a path of the 100 by 100 box. */
const points = (d: string) =>
  [...d.matchAll(/[ML]([\d.]+) ([\d.]+)/gu)].map((m) => [Number(m[1]), Number(m[2])] as const);

function permettre() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('plancher-qui-suit : les phrases du bloc et leurs nombres', () => {
  it('le registre le connaît, et les quatre phrases de la carte se dessinent', () => {
    const registre = readFileSync(path.join(import.meta.dirname, 'index.ts'), 'utf8');
    expect(registre).toContain("import { Schema as PlancherQuiSuit } from './plancher-qui-suit';");
    expect(registre).toContain("'plancher-qui-suit': PlancherQuiSuit,");
    const d = poser();
    expect(d.un('[data-stub]')).toBeNull();
    const phrases = [...d.container.querySelectorAll('.fx-pf-phrases li')].map((li) =>
      espaces(li.textContent),
    );
    expect(phrases).toEqual(LIGNES.map(espaces));
  });

  it.each([
    ['un plus haut de 105', 0, '106', '105'],
    ['une marge fixe de 6', 1, 'vaut 10', 'vaut 6'],
    ['un plancher du soir 4 à 99', 2, '97, 98.', '97, 99.'],
    ['un suiveur d équité à 98', 3, '100 le soir', '98 le soir'],
  ])('une phrase qui dit %s ne se dessine pas', (_nom, i, de, vers) => {
    const lignes = [...LIGNES];
    lignes[i] = lignes[i]!.replace(de, vers);
    expect(lignes[i]).not.toBe(LIGNES[i]);
    expect(poser(lignes).un('[data-stub]')).not.toBeNull();
  });
});

describe('plancher-qui-suit : trois planchers, un bouton', () => {
  // The two floors not chosen were drawn in thin lines, and a reader no longer knew which one was
  // the right one. A chosen view shows one floor.
  it('au départ, « Fixe » : 94 chaque soir, marge 10 le soir 4, et UN seul plancher dessiné', () => {
    const d = poser();
    expect(d.presse()).toEqual(['true', 'false', 'false']);
    expect(d.planchers()).toEqual(['94', '94', '94', '94']);
    expect(d.lu()).toBe('Marge 10');
    expect(d.container.querySelectorAll('[data-trait="autre"]')).toHaveLength(0);
    expect(d.container.querySelectorAll('[data-trait="plancher"]')).toHaveLength(1);
    d.choisir('equite');
    expect(d.container.querySelectorAll('.fx-marge-dessin path')).toHaveLength(3);
  });

  it('sans script, rien à choisir : les trois vues l une sous l autre, chacune nommée, sans bouton', () => {
    const html = renderToStaticMarkup(
      <div data-formation="">
        <Schema
          id="plancher-qui-suit"
          lignes={LIGNES}
          texte={LIGNES.join('\n')}
          attributs={{}}
          carte={1}
          videoId={null}
        />
      </div>,
    );
    const hote = document.createElement('div');
    hote.innerHTML = html;
    const vues = [...hote.querySelectorAll('.fx-marge-dessin')].map((e) =>
      e.getAttribute('data-vue'),
    );
    expect(vues).toEqual(['fixe', 'soirs', 'equite']);
    const noms = [...hote.querySelectorAll('.fx-marge-nom')].map((e) => e.textContent);
    expect(noms).toEqual(
      (['fixe', 'soirs', 'equite'] as const).map((v) => COPY[`schema.plancher-qui-suit.vue.${v}`]),
    );
    expect(hote.querySelectorAll('[data-trait="plancher"]')).toHaveLength(3);
    expect(hote.querySelector('.fx-vues, button, input')).toBeNull();
  });

  it('le bouton choisi se marque par son rond plein ; deux lignes propres, « Fixe » à gauche des deux qui suivent', () => {
    const d = poser();
    expect(d.un('.fx-vues')).not.toBeNull();
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const feuille = css.slice(css.indexOf('/* MARGE debut'), css.indexOf('/* MARGE fin */'));
    expect(feuille).toMatch(/\.fx-marge \.fx-vues \{[^}]*grid-template-columns: auto auto;/u);
    expect(feuille).toMatch(/\.fx-vues \.fx-carte-bouton:first-child \{\s*grid-row: span 2;/u);
    expect(feuille).toMatch(
      /@container fx-surface \(min-width: 640px\) \{\s*\[data-formation\] \.fx-marge \.fx-vues \{\s*display: flex;/u,
    );
    expect(d.un('.fx-vues button')!.getAttribute('data-vue-bouton')).toBe('fixe');
    // The round itself is drawn once, for every drawing that has views (the RSI block): never again here.
    expect(css).toMatch(
      /\n\[data-formation\] \.fx-vues \.fx-carte-bouton\[aria-pressed='true'\]::before \{[^}]*background: var\(--fx-bleu\)/u,
    );
    expect(feuille).not.toContain("[aria-pressed='true']");
    expect(feuille).not.toMatch(/data-trait='autre'|fx-marge-vues/u);
  });

  it('« Il suit tes soirs » : 94, 97, 97, 98, marge 6, et le plancher ne redescend jamais', () => {
    const d = poser();
    d.choisir('soirs');
    expect(d.presse()).toEqual(['false', 'true', 'false']);
    expect(d.planchers()).toEqual(['94', '97', '97', '98']);
    expect(d.lu()).toBe('Marge 6');
    const ys = points(d.trait('plancher')).map(([, y]) => y);
    expect(ys.every((y, i) => i === 0 || y <= ys[i - 1]!)).toBe(true);
    expect(new Set(ys).size).toBe(3);
  });

  it('« Il suit ton équité » : 100 le soir 4, marge 4', () => {
    const d = poser();
    d.choisir('equite');
    expect(d.planchers()).toEqual(['94', '97', '97', '100']);
    expect(d.lu()).toBe('Marge 4');
    expect(d.un('[data-dessin]')!.getAttribute('data-vue')).toBe('equite');
  });

  it('le dessin est caché au lecteur d écran ; les boutons sont un groupe nommé', () => {
    const d = poser();
    expect(d.un('.fx-marge-dessin')!.getAttribute('aria-hidden')).toBe('true');
    const groupe = d.un('[role="group"]')!;
    expect(groupe.getAttribute('aria-label')).toBe(COPY['schema.plancher-qui-suit.vues']);
    expect(groupe.querySelectorAll('button')).toHaveLength(3);
  });

  it('sans mouvement, aucun « Rejouer »', () => {
    expect(poser().un('[data-rejouer]')).toBeNull();
  });
});

describe('plancher-qui-suit : la main va de soir en soir', () => {
  it('au soir 2 : marge 6, les soirs 3 et 4 pâles, le plancher s arrête sous la main', () => {
    permettre();
    const d = poser();
    d.choisir('soirs');
    d.tenirA(0.5);
    expect(d.lu()).toBe('Marge 6');
    expect(d.avant()).toEqual([3, 4]);
    expect(points(d.trait('plancher')).at(-1)?.[0]).toBe(45);
    d.tenirA(0.75);
    expect(d.lu()).toBe('Marge 4');
    expect(d.avant()).toEqual([4]);
  });

  it('un autre plancher choisi sous la main se dessine jusqu au même soir', () => {
    permettre();
    const d = poser();
    d.tenirA(0.75);
    expect(d.lu()).toBe('Marge 7');
    d.choisir('equite');
    expect(d.lu()).toBe('Marge 4');
    expect(points(d.trait('plancher')).at(-1)?.[0]).toBe(65);
    expect(d.avant()).toEqual([4]);
  });

  it('au départ : marge 6, aucune lumière encore, et le nombre reste dans le dessin', () => {
    permettre();
    const d = poser();
    d.tenirA(0);
    expect(d.lu()).toBe('Marge 6');
    expect(d.trait('bande')).toBe('');
    expect(d.un('.fx-marge-lu')!.dataset['cote']).toBe('debut');
  });
});

const H = 232;
const yPc = (v: number) => placeY(CHAMP_PLANCHER, v);

describe('plancher-qui-suit : la marge est une distance, et aucun trait ne passe sur un mot', () => {
  it('la main est un trait du compte au plancher, sa bulle au milieu, et elle descend sous les noms des soirs', () => {
    permettre();
    const d = poser();
    expect(parseFloat(d.doigt().top)).toBeCloseTo(yPc(104), 3);
    expect(parseFloat(d.doigt().bottom)).toBeCloseTo(100 - yPc(94), 3);
    d.choisir('equite');
    expect(parseFloat(d.doigt().bottom)).toBeCloseTo(100 - yPc(100), 3);
    expect(parseFloat(d.un('.fx-marge-lu')!.style.top)).toBeCloseTo((yPc(104) + yPc(100)) / 2, 3);
    for (const vue of ['fixe', 'soirs', 'equite']) {
      d.choisir(vue);
      for (let i = 0; i <= 4; i += 1) {
        d.tenirA(i / 4);
        // The names of the evenings sit in the top 18 px ; the stroke starts lower, at the account.
        expect((parseFloat(d.doigt().top) / 100) * H, `${vue} ${i}`).toBeGreaterThan(24);
        // The bubble hangs between the account and the floor, 24 px tall: never over the floor or its number.
        const haut = (parseFloat(d.doigt().top) / 100) * H;
        const bas = H - (parseFloat(d.doigt().bottom) / 100) * H;
        const milieu = (parseFloat(d.un('.fx-marge-lu')!.style.top) / 100) * H;
        expect(milieu - 12, `${vue} ${i}`).toBeGreaterThan(haut);
        expect(milieu + 12, `${vue} ${i}`).toBeLessThan(bas);
      }
    }
  });

  it('« Ton compte » se pose sur deux lignes, avant le premier soir', () => {
    const d = poser();
    const mot = d.un('[data-mot="compte"]')!;
    expect(parseFloat(mot.style.left)).toBe(5);
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    expect(css).toMatch(/\[data-mot='compte'\] \{\s*width: min-content;\s*margin-top: -40px;/u);
    // Its longest line, « compte », 0,6 em a letter at 14 px, ends 6 px before the column of the first evening at 320 px.
    expect(0.05 * 320 + 6 * 0.6 * 14).toBeLessThan(0.25 * 320 - 6);
  });
});

describe('plancher-qui-suit : ses mots', () => {
  it('aucun mot qui juge, aucun argent, aucune promesse', () => {
    const textes = Object.entries(COPY)
      .filter(([cle]) => cle.startsWith('schema.plancher-qui-suit.'))
      .map(([, v]) => v);
    expect(textes.length).toBe(8);
    expect(textes.join(' ')).not.toMatch(
      /trop|raisonnable|conseill|recommand|idéal|€|\$|dollar|euro|garanti|danger|alerte/iu,
    );
  });
});
