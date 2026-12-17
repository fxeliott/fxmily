// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { SYSTEME_IMAGINAIRE, resumerTirages, simuler } from '@/lib/pedagogie/simulateur';

import { Schema } from './simulateur-risque';

/** The simulator as a member meets it: before he plays, while it plays, once it is over, and when doubling empties it. */
const GRAINE = 0.11;
const graine = Math.floor(GRAINE * 2 ** 31);
/** What the sheet decides alone, its comments out. */
const REGLES = [
  ...readFileSync(
    path.resolve(
      import.meta.dirname,
      '..',
      '..',
      '..',
      '..',
      'app',
      '(pedagogie)',
      'formation.css',
    ),
    'utf8',
  )
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map(([, s, corps]) => [s!.trim().replace(/\s+/g, ' '), corps!] as const);
/** The last rule with this exact selector, outside any word before it. */
const regle = (selecteur: string) => REGLES.filter(([s]) => s === selecteur).at(0)?.[1] ?? '';
const double = simuler({
  ...SYSTEME_IMAGINAIRE,
  risquePct: 2,
  graine,
  dimensionnement: 'double-apres-perte',
});

function milieu(reduit: boolean) {
  vi.stubGlobal('matchMedia', () => ({
    matches: reduit,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}
beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(GRAINE);
  milieu(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const monter = () =>
  render(
    <Schema
      id="simulateur-risque"
      lignes={[]}
      texte=""
      attributs={{ id: 'simulateur-risque', reglage: 'double' }}
      carte={7}
      videoId={null}
    />,
  ).container;
const jouer = (c: HTMLElement, risque = '2') => {
  fireEvent.change(c.querySelector('input.fx-sim-champ')!, { target: { value: risque } });
  fireEvent.submit(c.querySelector('form.fx-sim-reglages')!);
};
const doubler = (c: HTMLElement) =>
  fireEvent.click(c.querySelectorAll('.fx-sim-modes input[type="radio"]')[1]!);
/** The drawing is 320 wide in a page without a layout, 24 of them kept at its right: 1.48 a trade, 240 high. */
const PAS = 1.48;
const DESSUS = 34;
const SOL = 202;
const points = (d: string | null) =>
  [...(d ?? '').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(
    (m) => [Number(m[1]), Number(m[2])] as const,
  );
const courbeDe = (c: HTMLElement, nom: string) =>
  points(c.querySelector(`.fx-sim-courbe[data-courbe="${nom}"]`)!.getAttribute('d'));
const angles = (c: HTMLElement, courbe: string) =>
  (c.querySelector(`.fx-sim-courbe[data-courbe="${courbe}"]`)!.getAttribute('d') ?? '').split('L')
    .length - 1;

describe('simulateur de risque, ce que le membre voit', () => {
  it('avant de jouer : la ligne de depart seule, ni parcours, ni cent points, ni chiffre propose', () => {
    const apercu = monter().querySelector('.fx-sim-apercu')!;
    expect(apercu.querySelectorAll('.fx-sim-depart')).toHaveLength(1);
    expect(apercu.querySelectorAll('path')).toHaveLength(0);
    expect(apercu.querySelectorAll('.fx-sim-apercu-point')).toHaveLength(1);
    expect(apercu.querySelectorAll('.fx-sim-seuil, svg text')).toHaveLength(0);
    expect(apercu.textContent).not.toMatch(/\d/);
    expect(apercu.getAttribute('aria-hidden')).toBe('true');
  });

  it('le parcours garde chacun de ses angles : deux cents trades, deux cents segments droits', () => {
    const c = monter();
    jouer(c);
    expect(angles(c, 'seule')).toBe(200);
    expect(c.querySelector('.fx-sim-courbe')!.getAttribute('d')).not.toContain('C');
  });

  it('a la fin, plus aucune lumiere sous la main ; la serie et la pire baisse sont nommees', () => {
    const c = monter();
    jouer(c);
    expect(c.querySelector('.fx-sim-tete [data-halo]')).toBeNull();
    expect(c.querySelector('.fx-sim-graphe')!.hasAttribute('data-fini')).toBe(true);
    expect(c.querySelector('.fx-sim-serie text')!.textContent).toBe('7 pertes de suite');
    expect(c.querySelector('.fx-sim-baisse text')!.textContent).toMatch(/^24.%$/);
  });

  it('pendant le parcours, la lumiere est au trade joue, et la matiere ne va pas plus loin', () => {
    milieu(false);
    const images: ((t: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => {
      images.push(f);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const c = monter();
    jouer(c);
    act(() => images.at(-1)!(performance.now() + 1000));
    const rond = c.querySelector('.fx-sim-tete circle:not([data-halo])')!;
    const n = angles(c, 'seule');
    expect(n).toBeGreaterThan(20);
    expect(n).toBeLessThan(120);
    expect(c.querySelectorAll('.fx-sim-tete [data-halo]')).toHaveLength(1);
    expect(Number(rond.getAttribute('cx'))).toBeCloseTo(n * PAS, 5);
    const xs = [
      ...c
        .querySelector('.fx-sim-corps')!
        .getAttribute('d')!
        .matchAll(/(-?[\d.]+) -?[\d.]+/g),
    ].map((m) => Number(m[1]));
    expect(Math.max(...xs)).toBeCloseTo(n * PAS, 1);
  });

  it('doubler : les deux parcours sur les memes trades, la matiere est celle de la taille doublee', () => {
    const c = monter();
    jouer(c);
    const fixe = c.querySelector('.fx-sim-corps')!.getAttribute('d');
    doubler(c);
    const corps = c.querySelector('.fx-sim-corps')!;
    expect(corps.getAttribute('data-mode')).toBe('double-apres-perte');
    expect(corps.getAttribute('d')).not.toBe(fixe);
    // After two losses in a row the light is about four times as tall: the size of the trade, from the engine.
    const p = points(corps.getAttribute('d')).map(([, py]) => py);
    const large = (i: number) => p[p.length - 1 - i]! - p[1 + i]!;
    const attendue = (perdus: number) =>
      Math.log2(1 + 0.02 * SYSTEME_IMAGINAIRE.gainEnR * 2 ** perdus) -
      Math.log2(1 - 0.02 * 2 ** perdus);
    const i = double.issues.findIndex(
      (_, k) => k > 1 && !double.issues[k - 1] && !double.issues[k - 2],
    );
    const pertes = double.issues.slice(0, i).reverse().indexOf(true);
    expect(pertes).toBeGreaterThan(1);
    expect(large(i) / large(0)).toBeGreaterThan(3);
    expect(large(i) / large(0) / (attendue(pertes) / attendue(0))).toBeCloseTo(1, 1);
    expect(angles(c, 'fixe')).toBe(200);
    expect(angles(c, 'double')).toBe(double.issues.length);
  });

  it('un compte vide s eteint au trade ou il se vide, et son nom le dit', () => {
    expect(double.ruine).toBe(true);
    const c = monter();
    jouer(c);
    expect(c.querySelector('.fx-sim-eteint')).toBeNull();
    doubler(c);
    const rond = c.querySelector('.fx-sim-eteint')!;
    expect(Number(rond.getAttribute('cx'))).toBeCloseTo(double.issues.length * PAS, 5);
    expect(c.querySelector('.fx-sim-baisse text')!.textContent).toBe(
      COPY['simulateur.graphe.vide'],
    );
    // No worst fall is drawn over an account that is gone.
    expect(c.querySelector('.fx-sim-creux')).toBeNull();
  });

  it('le parcours s arrete avant le bord, sur un rond tenu, et sa surface fond apres lui : jamais un mur', () => {
    const c = monter();
    jouer(c);
    const graphe = c.querySelector('.fx-sim-graphe')!;
    const largeur = Number(graphe.getAttribute('width'));
    const fin = courbeDe(c, 'seule').at(-1)!;
    expect(largeur - fin[0]).toBeGreaterThanOrEqual(24);
    const rond = graphe.querySelector('.fx-sim-tete circle')!;
    expect(Number(rond.getAttribute('cx'))).toBeCloseTo(fin[0], 0);
    expect(Math.abs(Number(rond.getAttribute('cy')) - fin[1])).toBeLessThan(0.1);
    // The ground goes on past the round, under a veil whose light is nothing where it ends.
    const sol = graphe.querySelector('.fx-sim-matiere')!;
    const contour = points(sol.getAttribute('d'));
    const bord = Math.max(...contour.map(([px]) => px));
    expect(bord).toBeCloseTo(largeur, 1);
    // Level with the round to its end, so nothing slants past it.
    const hautDuBord = Math.min(...contour.filter(([px]) => px === bord).map(([, py]) => py));
    const fondDuBord = Math.max(...contour.filter(([px]) => px === bord).map(([, py]) => py));
    expect(Math.min(Math.abs(hautDuBord - fin[1]), Math.abs(fondDuBord - fin[1]))).toBeLessThan(
      0.1,
    );
    expect(fondDuBord - hautDuBord).toBeGreaterThan(2);
    const nomDe = (v: string | null) => /#([^)"']+)/.exec(v ?? '')?.[1] ?? '';
    const par = (nom: string) => [...graphe.querySelectorAll('[id]')].find((e) => e.id === nom)!;
    const voile = par(nomDe(sol.getAttribute('mask')));
    const fondu = par(nomDe(voile.querySelector('rect')!.getAttribute('style')));
    expect(Number(fondu.getAttribute('x1'))).toBeCloseTo(fin[0], 0);
    expect(Number(fondu.getAttribute('x2'))).toBeCloseTo(bord, 1);
    expect([...fondu.children].at(-1)!.getAttribute('stop-opacity')).toBe('0');
  });

  it('en doublant, les cent comptes d abord : autant de ronds pleins que de comptes vides, le sien a la fin seulement', () => {
    milieu(false);
    const images: ((t: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => {
      images.push(f);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const c = monter();
    jouer(c);
    expect(c.querySelector('.fx-sim-sort')).toBeNull();
    doubler(c);
    const cent = c.querySelector('.fx-sim-sort')!;
    const vides = resumerTirages(
      { ...SYSTEME_IMAGINAIRE, risquePct: 2, graine, dimensionnement: 'double-apres-perte' },
      100,
    ).ruinesSur100;
    expect(vides).toBeGreaterThan(30);
    expect(cent.textContent).toBe(COPY['simulateur.cent.vides'].replace('{k}', String(vides)));
    expect(cent.querySelectorAll('circle')).toHaveLength(100);
    expect(cent.querySelectorAll('circle[data-vide]')).toHaveLength(vides);
    expect(cent.querySelectorAll('circle[data-tien]')).toHaveLength(0);
    // Before his path, in the order of the page.
    const graphe = c.querySelector('.fx-sim-graphe')!;
    expect(cent.compareDocumentPosition(graphe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    act(() => images.at(-1)!(performance.now() + 60000));
    const tien = cent.querySelectorAll('circle[data-tien]');
    expect(tien).toHaveLength(1);
    expect(tien[0]!.hasAttribute('data-vide')).toBe(double.ruine);
    expect(cent.querySelectorAll('circle')).toHaveLength(100);
    // Seen once, and heard with the result.
    const vu = c.cloneNode(true) as HTMLElement;
    const dit = vu.querySelector('.fx-sim-lecteur')!;
    expect(dit.textContent).toContain(cent.textContent!);
    dit.remove();
    expect(vu.textContent!.split(cent.textContent!)).toHaveLength(2);
  });

  it('en doublant, aucun compte de la meme taille ne sort du repli, ni vu ni entendu ; a la meme taille ils sont dits', () => {
    for (const [g, risque] of [
      [GRAINE, '2'],
      [0.42, '2'],
      [0.66, '2'],
    ] as const) {
      vi.spyOn(Math, 'random').mockReturnValue(g);
      const c = monter();
      jouer(c, risque);
      const { baisse20Sur100, moitieSur100 } = resumerTirages(
        {
          ...SYSTEME_IMAGINAIRE,
          risquePct: Number(risque),
          graine: Math.floor(g * 2 ** 31),
          dimensionnement: 'fixe',
        },
        100,
      );
      const dehors = () => {
        const copie = c.cloneNode(true) as HTMLElement;
        copie.querySelector('.fx-sim-cent-repli')!.remove();
        return copie.textContent!;
      };
      const phrases = [
        COPY['simulateur.cent.baisse20'].replace('{k}', String(baisse20Sur100)),
        COPY['simulateur.cent.moitie'].replace('{k}', String(moitieSur100)),
      ];
      for (const p of phrases) expect(dehors()).toContain(p);
      const entendu = COPY['simulateur.sr.cent'].split('{b50}')[0]!.split('{b20}')[1]!;
      expect(dehors()).toContain(`${baisse20Sur100}${entendu}${moitieSur100}`);
      doubler(c);
      // Neither sentence, whatever its figure ; nor the figure said in another one.
      for (const p of ['simulateur.cent.baisse20', 'simulateur.cent.moitie'] as const)
        expect(dehors()).not.toContain(COPY[p].split('{k}')[1]!);
      expect(dehors()).not.toContain(entendu);
      const nombres: string[] = dehors().match(/\d+(?:,\d+)?/g) ?? [];
      expect(nombres).not.toContain(String(baisse20Sur100));
      expect(nombres).not.toContain(String(moitieSur100));
      // Its hundred points are still one tap away, under their name.
      expect(c.querySelectorAll('.fx-sim-cent-repli .fx-sim-points')).toHaveLength(2);
      cleanup();
    }
  });

  it('en doublant, la ligne d un parcours qui tient recule a la fin, et se lit encore dans les deux themes', () => {
    const trait = /stroke: color-mix\(in srgb, var\(--fx-bleu\) (\d+)%, var\(--fx-sol\)\);/.exec(
      regle("[data-formation] .fx-sim-graphe[data-survit] .fx-sim-courbe[data-courbe='double']"),
    );
    const part = Number(trait?.[1]) / 100;
    expect(part).toBeLessThanOrEqual(0.8);
    const rvb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const clarte = (c: number[]) => {
      const [r, v, b] = c.map((x) =>
        x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
    };
    const themes = REGLES.map(([, corps]) =>
      ['bleu', 'sol'].map((n) => new RegExp(`--fx-${n}: (#[0-9a-f]{6});`).exec(corps)?.[1]),
    ).filter(([bleu, sol]) => bleu && sol);
    expect(themes.length).toBeGreaterThanOrEqual(2);
    for (const [bleu, sol] of themes) {
      const fond = rvb(sol!);
      const ligne = rvb(bleu!).map((x, i) => part * x + (1 - part) * fond[i]!);
      const [clair, sombre] = [clarte(ligne), clarte(fond)].sort((a, b) => b - a);
      expect((clair! + 0.05) / (sombre! + 0.05)).toBeGreaterThanOrEqual(3);
    }
    // It goes back as its light goes out, never at once ; nothing else of the drawing takes this paleness.
    expect(regle("[data-formation] .fx-sim-courbe[data-courbe='double']")).toContain(
      'transition: stroke var(--fx-d-contenu) var(--fx-reponse);',
    );
  });

  it('en doublant, la meme taille garde sa hauteur : un parcours chanceux ne l ecrase plus et ne sort pas du dessin', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.42);
    const c = monter();
    jouer(c);
    doubler(c);
    const hauteur = (courbe: string) => {
      const ys = courbeDe(c, courbe).map(([, py]) => py);
      return Math.max(...ys) - Math.min(...ys);
    };
    // This path is one of the lucky ones: about eight times the gain of the same size.
    expect(c.querySelector('.fx-sim-eteint')).toBeNull();
    expect(hauteur('double') / hauteur('fixe')).toBeLessThan(4);
    expect(Math.min(...courbeDe(c, 'double').map(([, py]) => py))).toBeGreaterThanOrEqual(DESSUS);
  });

  it('ce qui est en jeu reste dans le dessin, aux deux tailles, du plus petit au plus grand risque, et aucun mot n est dessus', () => {
    const fautes: unknown[] = [];
    for (const g of [0.05, 0.11, 0.2, 0.31, 0.42, 0.5, 0.58, 0.66, 0.77, 0.85, 0.93])
      for (const risque of ['0,1', '1', '2', '5', '20', '25']) {
        vi.spyOn(Math, 'random').mockReturnValue(g);
        const c = monter();
        jouer(c, risque);
        for (const taille of ['fixe', 'double']) {
          if (taille === 'double') doubler(c);
          const corps = points(c.querySelector('.fx-sim-corps')!.getAttribute('d'));
          const ys = corps.map(([, py]) => py);
          if (Math.min(...ys) < DESSUS - 0.01 || Math.max(...ys) > SOL + 0.01)
            fautes.push([g, risque, taille, 'sort', Math.min(...ys), Math.max(...ys)]);
          const mot = c.querySelector('.fx-sim-baisse text');
          if (!mot) continue;
          // The light of a doubled path that survives is out once it is drawn, when the figure comes.
          const eteinte = c.querySelector('.fx-sim-graphe')!.hasAttribute('data-survit');
          const [mx, my] = [Number(mot.getAttribute('x')), Number(mot.getAttribute('y'))];
          const l = mot.textContent!.length * 9.6;
          const ancre = mot.getAttribute('text-anchor');
          const x0 = ancre === 'start' ? mx : ancre === 'end' ? mx - l : mx - l / 2;
          const dedans = (y: number) => y > my - 12 && y < my;
          const depart = Number(c.querySelector('.fx-sim-depart')!.getAttribute('y')) + 1;
          // Neither the level of the start nor a corner of the light under the figure.
          if (dedans(depart)) fautes.push([g, risque, taille, 'depart']);
          if (!eteinte && corps.some(([px, py]) => px > x0 && px < x0 + l && dedans(py)))
            fautes.push([g, risque, taille, 'lumiere sous le mot']);
        }
        cleanup();
      }
    expect(fautes).toEqual([]);
  });

  it('a gros risque, le rond de la meme taille reste au bout de sa ligne quand ce compte est vide', () => {
    let vides = 0;
    for (const g of [0.05, 0.11, 0.2, 0.31, 0.42, 0.5, 0.58, 0.66, 0.77, 0.85, 0.93]) {
      vi.spyOn(Math, 'random').mockReturnValue(g);
      const c = monter();
      jouer(c, '25');
      doubler(c);
      const ligne = courbeDe(c, 'fixe');
      if (ligne.length < 201) vides += 1;
      const rond = c.querySelector('.fx-sim-borne')!;
      const [cx, cy] = [Number(rond.getAttribute('cx')), Number(rond.getAttribute('cy'))];
      expect([
        Math.abs(cx - ligne.at(-1)![0]) < 0.1,
        Math.abs(cy - ligne.at(-1)![1]) < 0.1,
      ]).toEqual([true, true]);
      cleanup();
    }
    expect(vides).toBeGreaterThan(0);
  });

  it('en doublant, un parcours qui tient garde sa ligne et perd sa lumiere a la fin, jamais avant ; un compte vide garde la sienne', () => {
    milieu(false);
    const images: ((t: number) => void)[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => {
      images.push(f);
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const survit = (g: number) => {
      vi.spyOn(Math, 'random').mockReturnValue(g);
      const c = monter();
      jouer(c);
      const graphe = () => c.querySelector('.fx-sim-graphe')!.hasAttribute('data-survit');
      act(() => images.at(-1)!(performance.now() + 60000));
      const seule = graphe();
      doubler(c);
      const avant = graphe();
      act(() => images.at(-1)!(performance.now() + 60000));
      const apres = graphe();
      cleanup();
      return [seule, avant, apres];
    };
    expect(survit(0.42)).toEqual([false, false, true]);
    expect(survit(GRAINE)).toEqual([false, false, false]);
    expect(
      regle('[data-formation] .fx-sim-graphe[data-survit] :is(.fx-sim-corps, .fx-sim-matiere)'),
    ).toContain('opacity: 0;');
    expect(
      regle("[data-formation] .fx-sim-graphe[data-survit] .fx-sim-courbe[data-courbe='double']"),
    ).toContain('filter: none;');
  });

  it('le nombre de la pire baisse est a cote de son point, au telephone comme au grand ecran', () => {
    const GRAINES = Array.from({ length: 24 }, (_, i) => 0.02 + i * 0.041);
    const loin: unknown[] = [];
    let vus = 0;
    let plusLoin = 0;
    for (const largeur of [320, 830]) {
      vi.stubGlobal(
        'ResizeObserver',
        class {
          dire: (e: unknown[]) => void;
          constructor(dire: (e: unknown[]) => void) {
            this.dire = dire;
          }
          observe() {
            this.dire([{ contentRect: { width: largeur } }]);
          }
          disconnect() {}
        },
      );
      for (const g of GRAINES)
        for (const risque of ['1', '2', '5']) {
          vi.spyOn(Math, 'random').mockReturnValue(g);
          const c = monter();
          jouer(c, risque);
          for (const taille of ['fixe', 'double']) {
            if (taille === 'double') doubler(c);
            const point = c.querySelector('.fx-sim-baisse circle');
            if (!point) continue;
            const mot = c.querySelector('.fx-sim-baisse text')!;
            const [mx, my] = [Number(mot.getAttribute('x')), Number(mot.getAttribute('y'))];
            const l = mot.textContent!.length * 9.6;
            const ancre = mot.getAttribute('text-anchor');
            const x0 = ancre === 'start' ? mx : ancre === 'end' ? mx - l : mx - l / 2;
            const [px, py] = [Number(point.getAttribute('cx')), Number(point.getAttribute('cy'))];
            const dx = Math.max(x0 - px, 0, px - x0 - l);
            const dy = Math.max(my - 12 - py, 0, py - my);
            vus += 1;
            // Nor on the level of the start.
            const depart = Number(c.querySelector('.fx-sim-depart')!.getAttribute('y')) + 1;
            if (depart > my - 11 && depart < my) loin.push([largeur, g, risque, taille, 'depart']);
            const ecart = Math.round(Math.hypot(dx, dy));
            if (ecart > 30) plusLoin += 1;
            if (ecart > 50) loin.push([largeur, g, risque, taille, ecart]);
          }
          cleanup();
        }
    }
    expect(vus).toBeGreaterThan(180);
    // Beside it nearly always ; where curves and light leave no room, at two words of it at most.
    expect(plusLoin / vus).toBeLessThan(0.02);
    expect(loin).toEqual([]);
    // 288 drawings: more than the five seconds of a test on a loaded machine.
  }, 30_000);

  it('parmi les cent, son compte reste est un rond ouvert, jamais plein comme ceux qui sont vides', () => {
    const plein = regle('[data-formation] .fx-sim-sort circle[data-tien]');
    const ouvert = regle('[data-formation] .fx-sim-sort circle[data-tien]:not([data-vide])');
    expect(plein).toContain('fill: var(--fx-bleu);');
    expect(ouvert).toContain('fill: var(--fx-sur-remplir);');
    expect(ouvert).toContain('stroke: var(--fx-bleu);');
    vi.spyOn(Math, 'random').mockReturnValue(0.42);
    const c = monter();
    jouer(c);
    doubler(c);
    expect(c.querySelector('.fx-sim-sort circle[data-tien]')!.hasAttribute('data-vide')).toBe(
      false,
    );
  });

  it('cent parcours, cent points ronds, un seul est le sien, aux deux tailles la meme grandeur', () => {
    const c = monter();
    jouer(c);
    doubler(c);
    const rangs = [...c.querySelectorAll('.fx-sim-points')];
    expect(rangs).toHaveLength(2);
    const tailles = rangs.map((rang) => {
      expect(rang.querySelectorAll('circle')).toHaveLength(100);
      expect(rang.querySelectorAll('circle[data-tien]')).toHaveLength(1);
      return rang.querySelector('circle:not([data-tien])')!.getAttribute('r');
    });
    expect(tailles[0]).toBe(tailles[1]);
  });
});
