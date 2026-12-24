// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  A,
  BASCULE,
  CHAMP_JOUR,
  EQUITE,
  NIVEAU,
  SOLDE,
  placeY,
  valeurA,
} from '@/lib/pedagogie/gravure/marge';

import { SOLDE_SEUL, Schema } from './compteur-du-jour';

/** The registry read as text: importing it loads every schema, some of them server code this test does not need. */
const registre = () => readFileSync(path.join(import.meta.dirname, 'index.ts'), 'utf8');

/** The block of the card « la perte du jour », word for word as it is versed after the answer of the exercise. */
const LIGNES = [
  'Phrase fictive, le matin : les deux à 100, départ 100, limite 5, arrêt 95. Il reste donc de quoi perdre, cela vaut 5.',
  'Phrase fictive, plus tard : moins 2, on lit alors 98.',
  'Phrase fictive, ensuite : moins 1,5, on lit 96,5 et ta marge 1,5. Un regard trop court lirait 3.',
  'Phrase fictive, encore après : moins 1, on lit 97. Plus 1 ailleurs, on lit 98, et il reste 3.',
  'Phrase fictive, le soir : on garde 98 et jamais 97. Limite 4,9, arrêt 93,1, et on repart avec 4,9.',
];

const espaces = (s: string | null | undefined) => (s ?? '').replace(/\s/g, ' ');

function poser(lignes: readonly string[] = LIGNES) {
  const { container } = render(
    <div data-formation="">
      <Schema
        id="compteur-du-jour"
        lignes={lignes}
        texte={lignes.join('\n')}
        attributs={{}}
        carte={1}
        videoId={null}
      />
    </div>,
  );
  const un = <E extends Element = HTMLElement>(s: string) => container.querySelector<E>(s);
  return {
    container,
    un,
    lu: () => espaces(un('.fx-marge-lu')?.textContent),
    trait: (nom: string) => un(`[data-trait="${nom}"]`)?.getAttribute('d') ?? '',
    tenirA: (t: number) =>
      fireEvent.input(un('input[type="range"]')!, { target: { value: String(t * 100) } }),
  };
}

/** The last x of a path of the 100 by 100 box. */
const finDe = (d: string) => Number(/([\d.]+) [\d.]+$/u.exec(d)?.[1] ?? NaN);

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

describe('compteur-du-jour : les phrases du bloc et leurs nombres', () => {
  it('le registre le connaît, et les cinq phrases de la carte se dessinent', () => {
    expect(registre()).toContain("import { Schema as CompteurDuJour } from './compteur-du-jour';");
    expect(registre()).toContain("'compteur-du-jour': CompteurDuJour,");
    const d = poser();
    expect(d.un('[data-stub]')).toBeNull();
    expect(d.un('[data-dessin="jour"]')).not.toBeNull();
    const phrases = [...d.container.querySelectorAll('.fx-pf-phrases li')].map((li) =>
      espaces(li.textContent),
    );
    expect(phrases).toEqual(LIGNES.map(espaces));
  });

  it.each([
    ['une équité de 96,4', 2, '96,5', '96,4'],
    ['une limite du lendemain de 5', 4, 'Limite 4,9', 'Limite 5'],
    ['une marge crue de 3 au lieu de 1,5', 2, 'ta marge 1,5', 'ta marge 3'],
    ['un nombre de plus', 0, 'vaut 5.', 'vaut 5 sur 100.'],
  ])('une phrase qui dit %s ne se dessine pas', (_nom, i, de, vers) => {
    const lignes = [...LIGNES];
    lignes[i] = lignes[i]!.replace(de, vers);
    expect(lignes[i]).not.toBe(LIGNES[i]);
    const d = poser(lignes);
    expect(d.un('[data-stub]')).not.toBeNull();
    expect(d.un('[data-dessin]')).toBeNull();
  });

  it('une phrase en moins ne se dessine pas', () => {
    expect(poser(LIGNES.slice(0, 4)).un('[data-stub]')).not.toBeNull();
  });
});

describe('compteur-du-jour : la journée entière, sans geste', () => {
  it('au repos, la journée est là jusqu au lendemain, et la marge sous la main vaut 4,9', () => {
    const d = poser();
    expect(finDe(d.trait('equite'))).toBe(95);
    expect(finDe(d.trait('solde'))).toBe(95);
    expect(d.trait('bande')).toMatch(/Z$/u);
    expect(d.lu()).toBe('Marge 4,9');
    expect(d.un('.fx-marge-lu')!.dataset['cote']).toBe('fin');
  });

  it('au moment de l exercice : 1,5 de marge, et 3 avec le seul solde, la barre creuse au-dessus de la pleine', () => {
    const d = poser();
    expect(d.un('[data-nombre="marge"]')!.textContent).toBe('1,5');
    expect(d.un('[data-nombre="solde"]')!.textContent).toBe('3');
    const creux = parseFloat(d.un('.fx-marge-creux')!.style.top);
    const plein = parseFloat(d.un('.fx-marge-plein')!.style.top);
    expect(creux).toBeLessThan(plein);
    expect(d.un('.fx-marge-creux')!.style.bottom).toBe(d.un('.fx-marge-plein')!.style.bottom);
  });

  it('le niveau descend à la remise à zéro : 95, puis 93,1', () => {
    const d = poser();
    expect(espaces(d.un('[data-mot="niveau"]')!.textContent)).toBe('Niveau 95');
    expect(espaces(d.un('[data-mot="niveau-demain"]')!.textContent)).toBe('Niveau 93,1');
    expect(d.un('[data-mot="remise"]')!.textContent).toBe(COPY['schema.compteur-du-jour.remise']);
    expect(d.un<HTMLElement>('.fx-marge-remise')!.style.left).toBe('80%');
  });

  it('le dessin est caché au lecteur d écran, qui lit les phrases décrites par la poignée', () => {
    const d = poser();
    expect(d.un('.fx-marge-dessin')!.getAttribute('aria-hidden')).toBe('true');
    expect(d.un('.fx-marge-legende')!.getAttribute('aria-hidden')).toBe('true');
    const decrit = d.un('input[type="range"]')!.getAttribute('aria-describedby');
    expect(decrit).toBeTruthy();
    expect(d.container.querySelector(`[id="${decrit}"]`)!.className).toBe('fx-pf-phrases');
  });

  it('sans mouvement, aucun « Rejouer » ; avec, il est là', () => {
    expect(poser().un('[data-rejouer]')).toBeNull();
    cleanup();
    permettre();
    expect(poser().un('[data-rejouer]')).not.toBeNull();
  });
});

describe('compteur-du-jour : la main tient la journée', () => {
  it('au moment de l exercice, la marge sous la main vaut 1,5, et la journée s arrête sous la main', () => {
    permettre();
    const d = poser();
    d.tenirA((44 - 5) / 90);
    expect(d.lu()).toBe('Marge 1,5');
    expect(finDe(d.trait('equite'))).toBeCloseTo(44, 2);
    expect(finDe(d.trait('solde'))).toBeCloseTo(44, 2);
    expect(parseFloat(d.un<HTMLElement>('.fx-marge-doigt')!.style.left)).toBeCloseTo(44, 2);
    expect(d.un('.fx-marge-lu')!.dataset['cote']).toBe('milieu');
  });

  it('juste avant la remise à zéro, 3 ; juste après, 4,9', () => {
    permettre();
    const d = poser();
    d.tenirA(0.83);
    expect(d.lu()).toBe('Marge 3');
    d.tenirA(0.84);
    expect(d.lu()).toBe('Marge 4,9');
  });

  it('au départ, la marge vaut 5 et son nombre reste dans le dessin', () => {
    permettre();
    const d = poser();
    d.tenirA(0);
    expect(d.lu()).toBe('Marge 5');
    expect(d.un('.fx-marge-lu')!.dataset['cote']).toBe('debut');
  });
});

/**
 * The boxes of the drawing, computed from the inline places and the rules of the sheet (formation.css, MARGE block, read
 * by the last test of this file): a word of 14 px is counted 0,6 em a letter, a number of 15 px 9 px a letter, wider than
 * they are drawn, so that a box found free is free on the screen too.
 */
const HAUT = 232;
type Boite = { nom: string; x0: number; x1: number; y0: number; y1: number };
const pct = (v: string | undefined) => parseFloat(v ?? '') / 100;

function boites(racine: HTMLElement, w: number): { lu: Boite; autres: Boite[] } {
  const autres: Boite[] = [];
  racine.querySelectorAll<HTMLElement>('.fx-marge-mot').forEach((el) => {
    const remise = el.parentElement?.classList.contains('fx-marge-remise');
    const x = pct(remise ? el.parentElement!.style.left : el.style.left) * w;
    const y = remise ? 0 : pct(el.style.top) * HAUT;
    const larg = espaces(el.textContent).length * 0.6 * 14;
    const c = el.dataset['cote'];
    const x0 =
      c === 'debut'
        ? x
        : c === 'apres'
          ? x + 6
          : c === 'fin'
            ? x - larg
            : c === 'avant'
              ? x - 6 - larg
              : x - larg / 2;
    const p = el.dataset['place'];
    const y0 = p === 'dessus' ? y - 22 : p === 'dessous' ? y + 4 : p === 'milieu' ? y - 9 : y;
    autres.push({ nom: el.dataset['mot'] ?? 'mot', x0, x1: x0 + larg, y0, y1: y0 + 18 });
  });
  racine.querySelectorAll<HTMLElement>('.fx-marge-nombre').forEach((el) => {
    const x = pct(el.style.left) * w;
    const y = pct(el.style.top) * HAUT - 10;
    const larg = (el.textContent ?? '').length * 9;
    const solde = el.dataset['nombre'] === 'solde';
    const x0 = solde ? x + 10 : x - 12 - larg;
    autres.push({
      nom: `nombre ${el.dataset['nombre']}`,
      x0,
      x1: x0 + larg + (solde ? 8 : 0),
      y0: y,
      y1: y + 20,
    });
  });
  for (const [classe, demi] of [
    ['creux', 7],
    ['plein', 4],
  ] as const) {
    const el = racine.querySelector<HTMLElement>(`.fx-marge-${classe}`)!;
    const x = pct(el.style.left) * w;
    const y0 = pct(el.style.top) * HAUT;
    autres.push({
      nom: classe,
      x0: x - demi,
      x1: x + demi,
      y0,
      y1: HAUT - pct(el.style.bottom) * HAUT,
    });
  }
  const el = racine.querySelector<HTMLElement>('.fx-marge-lu')!;
  const x = pct(el.style.left) * w;
  const larg = espaces(el.textContent).length * 9 + 16;
  const c = el.dataset['cote'];
  const x0 = c === 'debut' ? x : c === 'fin' ? x - larg : x - larg / 2;
  // An inline top would put the number back between the lines ; without one, its lane at the foot of the drawing.
  const y0 = el.style.top ? pct(el.style.top) * HAUT - 12 : HAUT - 24;
  return { lu: { nom: 'lu', x0, x1: x0 + larg, y0, y1: y0 + 24 }, autres };
}

const croise = (a: Boite, b: Boite) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const yPx = (v: number) => (placeY(CHAMP_JOUR, v) / 100) * HAUT;

describe('compteur-du-jour : chaque mot à sa place, rien sous la bulle', () => {
  it.each([320, 390])(
    'à %i px, à chaque position de la main, la bulle ne couvre ni barre, ni nombre, ni nom',
    (w) => {
      permettre();
      const d = poser();
      const racine = d.un('.fx-marge-dessin')!;
      const touches: string[] = [];
      for (let i = 0; i <= 100; i += 1) {
        fireEvent.input(d.un('input[type="range"]')!, { target: { value: String(i) } });
        const { lu, autres } = boites(racine, w);
        autres.filter((b) => croise(lu, b)).forEach((b) => touches.push(`${i} ${b.nom}`));
      }
      expect(touches).toEqual([]);
    },
  );

  it.each([320, 390])(
    'à %i px, « Remise à zéro » et « Niveau 93,1 » finissent 6 px avant le trait de la remise',
    (w) => {
      const { autres } = boites(poser().un('.fx-marge-dessin')!, w);
      const trait = (BASCULE / 100) * w;
      for (const nom of ['remise', 'niveau-demain']) {
        const b = autres.find((x) => x.nom === nom)!;
        expect(b.x1).toBeCloseTo(trait - 6, 6);
      }
      const demain = autres.find((x) => x.nom === 'niveau-demain')!;
      expect((demain.y0 + demain.y1) / 2).toBeCloseTo(yPx(valeurA(NIVEAU, A)), 6);
    },
  );

  it('« Équité » et « Solde » se posent chacun au-dessus de sa ligne, là où elle court seule en haut', () => {
    const d = poser();
    const { autres } = boites(d.un('.fx-marge-dessin')!, 320);
    const equite = autres.find((x) => x.nom === 'equite')!;
    const solde = autres.find((x) => x.nom === 'solde')!;
    expect(equite.x0).toBeCloseTo(0.8 * 320 + 6, 6);
    expect((solde.x0 + solde.x1) / 2).toBeCloseTo((SOLDE_SEUL / 100) * 320, 6);
    // The hand at rest drops from the equity: it passes under « Équité », never through it.
    const doigt = d.un<HTMLElement>('.fx-marge-doigt')!;
    expect((parseFloat(doigt.style.top) / 100) * HAUT).toBeGreaterThanOrEqual(equite.y1);
    // After the reset the equity runs above the balance, the level of tomorrow below both.
    expect(valeurA(EQUITE, BASCULE)).toBeGreaterThan(valeurA(SOLDE, BASCULE));
    expect(equite.y1).toBeLessThanOrEqual(yPx(valeurA(EQUITE, A)));
    // Under « Solde », at 320 px, the balance is the top line and the equity runs at least 6 px below it.
    for (let px = solde.x0; px <= solde.x1; px += 1) {
      const x = (px / 320) * 100;
      expect(solde.y1, `${x}`).toBeLessThanOrEqual(yPx(valeurA(SOLDE, x)));
      expect(yPx(valeurA(EQUITE, x)) - yPx(valeurA(SOLDE, x)), `${x}`).toBeGreaterThanOrEqual(6);
    }
  });

  it.each([320, 390])(
    'à %i px, chaque nom garde 6 px d air autour des barres et des nombres',
    (w) => {
      const { autres } = boites(poser().un('.fx-marge-dessin')!, w);
      const mots = autres.filter((b) => !/^(nombre|creux|plein)/u.test(b.nom));
      const marques = autres.filter((b) => /^(nombre|creux|plein)/u.test(b.nom));
      const air = (b: Boite): Boite => ({
        ...b,
        x0: b.x0 - 6,
        x1: b.x1 + 6,
        y0: b.y0 - 6,
        y1: b.y1 + 6,
      });
      const proches = mots.flatMap((m) =>
        marques.filter((b) => croise(air(m), b)).map((b) => `${m.nom} ${b.nom}`),
      );
      expect(proches).toEqual([]);
    },
  );
});

describe('compteur-du-jour : ses mots et sa feuille', () => {
  it('aucun mot qui juge, aucun argent, aucune promesse', () => {
    const textes = Object.entries(COPY)
      .filter(([cle]) => cle.startsWith('schema.compteur-du-jour.'))
      .map(([, v]) => v);
    expect(textes.length).toBe(7);
    expect(textes.join(' ')).not.toMatch(
      /trop|raisonnable|conseill|recommand|idéal|€|\$|dollar|euro|garanti|danger|alerte/iu,
    );
  });

  it('la feuille : ni masque, ni couleur mêlée, aucun texte sous 14 px, couleurs forcées prévues', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const debut = css.indexOf('/* MARGE debut');
    const fin = css.indexOf('/* MARGE fin */');
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeLessThan(css.indexOf('/* MODULES 2 A 5 fin */'));
    const feuille = css.slice(debut, fin).replace(/\/\*[\s\S]*?\*\//gu, '');
    expect(feuille).not.toMatch(/mask|color-mix|calc\(|blur/u);
    const tailles = [...feuille.matchAll(/font-size:\s*(\d+)px/gu)].map((m) => Number(m[1]));
    expect(tailles.length).toBeGreaterThanOrEqual(3);
    expect(tailles.filter((t) => t < 14)).toEqual([]);
    expect(feuille).toContain('@media (forced-colors: active)');
    expect(feuille).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|red\b/iu);
    // The places the boxes of this file count on.
    expect(feuille).toMatch(/\.fx-marge-dessin \{[^}]*height: 232px/u);
    expect(feuille).toMatch(
      /\[data-cote='avant'\] \{\s*margin-left: -6px;\s*transform: translateX\(-100%\);/u,
    );
    expect(feuille).toMatch(/\[data-dessin='jour'\] \.fx-marge-lu \{\s*bottom: 0;/u);
    // The 3 has its own ground: the equity that climbs back passes under it, not through it.
    expect(feuille).toMatch(
      /\[data-nombre='solde'\] \{[^}]*margin-left: 10px;[^}]*background: var\(--fx-carte-fond\)/u,
    );
  });
});
