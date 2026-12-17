// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { CHAMP, ENTREE } from '@/lib/pedagogie/gravure/c-cartes12-bougies';

import { eclatA, Schema as Juger } from './deux-facons-de-juger-une-perte';

/** Card 1, held: what a member sees and does. Fictive lines only. */
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const JUGER = [
  'Un cote fictif : cible une, cible deux, cible trois. Rien de fictif a en tirer.',
  'L autre cote fictif : une question fictive ? Plan fictif : une suite fictive. Écart fictif : une autre suite.',
];
const props = (id: string, lignes: readonly string[]) => ({
  id,
  lignes,
  texte: 'Texte fictif.',
  attributs: {},
  carte: 1,
  videoId: null,
});
const juger = (lignes: readonly string[] = JUGER) =>
  render(<Juger {...props('deux-facons-de-juger-une-perte', lignes)} />).container;

/** Start and end of every piece of the drawing, read on the page. */
const pieces = (racine: Element) =>
  [...racine.querySelectorAll<HTMLElement>('[data-pas]')].map((e) => ({
    e,
    a: Number(e.style.getPropertyValue('--a')),
    d: Number(e.style.getPropertyValue('--d')),
  }));
const debut = (racine: Element, sel: string) =>
  Number(racine.querySelector<HTMLElement>(sel)!.style.getPropertyValue('--a'));

describe('carte 1 : le trade perdu, puis les deux chemins, tenus a la regle', () => {
  it('au repos le dessin est entier, et la regle du temps est une vraie glissiere', () => {
    const c = juger();
    expect(c.querySelector<HTMLElement>('.fx-juger')!.style.getPropertyValue('--fx-t')).toBe('1');
    expect(screen.getByRole('slider', { name: COPY['schema.tenue.regle'] })).toBeTruthy();
  });

  it('seules les bougies se tiennent : un appui sur un mot ne change rien', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 200,
    } as DOMRect);
    const c = juger();
    const t = () => c.querySelector<HTMLElement>('.fx-juger')!.style.getPropertyValue('--fx-t');
    const souris = { pointerId: 1, pointerType: 'mouse', button: 0, isPrimary: true, clientX: 50 };
    const doigt = { ...souris, pointerType: 'touch' };
    for (const mot of [
      '.fx-juger-rien',
      '.fx-juger-tete',
      '.fx-juger-cible',
      '.fx-juger-question',
      '.fx-juger-issue-suite',
      '.fx-juger-racine-mot',
      '.fx-juger-plan',
    ])
      for (const main of [souris, doigt]) {
        fireEvent.pointerDown(c.querySelector(mot)!, main);
        fireEvent.pointerUp(c.querySelector(mot)!, main);
        expect([mot, t()]).toEqual([mot, '1']);
      }
    fireEvent.pointerDown(c.querySelector('.fx-juger-marche')!, souris);
    expect(t()).toBe('0.2500');
    vi.restoreAllMocks();
  });

  it('un second doigt pose sur les mots lache le dessin : il zoome la page', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      width: 200,
    } as DOMRect);
    const c = juger();
    const marche = c.querySelector('.fx-juger-marche')!;
    const doigt = { pointerId: 1, pointerType: 'touch', button: 0, isPrimary: true, clientX: 50 };
    fireEvent.pointerDown(marche, doigt);
    fireEvent.pointerDown(c.querySelector('.fx-juger-question')!, {
      ...doigt,
      pointerId: 2,
      isPrimary: false,
    });
    fireEvent.pointerUp(marche, doigt);
    expect(c.querySelector<HTMLElement>('.fx-juger')!.style.getPropertyValue('--fx-t')).toBe('1');
    vi.restoreAllMocks();
  });

  it('au telephone la regle collee en bas reste sous la premiere image : elle entre avec elle, donc le dessin joue', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const telephone = feuille.slice(feuille.indexOf('Its margin keeps it under the first picture'));
    const marge = (racine: string) =>
      telephone.split(`[data-formation] ${racine} > .fx-tenue-regle {`)[1]?.split('}')[0]?.trim();
    expect(marge('.fx-juger')).toBe('margin-top: var(--fx-juger-scene);');
    expect(marge('.fx-recul-temps')).toBe('margin-top: calc(57% + 80px);');
  });

  it('aucun mot ne s efface jamais : la feuille ne touche qu a leur encre', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const vivante = feuille.slice(feuille.indexOf('/* VIVANT debut */'));
    const fautes = [...vivante.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) =>
        /\.fx-juger-(?:contenu|tete|question|rien|cible|issue|chemins)(?![\w-])/.test(m[1]!),
      )
      .filter((m) => /(?:^|[;\s])(?:opacity|visibility|clip-path|filter):/.test(m[2]!))
      .filter((m) => !/::(?:before|after)/.test(m[1]!));
    expect(fautes.map((m) => m[1]!.trim())).toEqual([]);
  });

  it('les deux issues sont le meme trade perdu : meme entree, meme stop ; seule l issue de l ecart depasse', () => {
    const c = juger();
    const trait = (issue: string, nom: string) =>
      c.querySelector(`.fx-juger-plan[data-issue="${issue}"] [data-trait="${nom}"]`);
    const forme = (issue: string, nom: string) => {
      const e = trait(issue, nom)!;
      return ['d', 'cx', 'cy', 'r', 'x', 'y', 'width', 'height'].map((a) => e.getAttribute(a));
    };
    for (const nom of ['stop', 'depart', 'fait', 'enjeu'])
      expect([nom, forme('ecart', nom)]).toEqual([nom, forme('suivi', nom)]);
    for (const nom of ['tenu'])
      expect([trait('suivi', nom), trait('ecart', nom)].map(Boolean)).toEqual([true, false]);
    for (const nom of ['suite', 'trop', 'perdu'])
      expect([nom, Boolean(trait('suivi', nom)), Boolean(trait('ecart', nom))]).toEqual([
        nom,
        false,
        true,
      ]);
    // What he accepted to lose and what went past are two surfaces, each with its own ramp, and no two drawings share one.
    const rampes = [...c.querySelectorAll('.fx-juger-plan linearGradient')].map((e) => e.id);
    expect(new Set(rampes).size).toBe(rampes.length);
    for (const e of c.querySelectorAll<SVGElement>('[data-trait="enjeu"], [data-trait="trop"]'))
      expect(rampes.some((id) => e.getAttribute('style')?.includes(`#${id}`))).toBe(true);
  });

  it('deux lignes partent de la perte, et celle qui accuse part avant celle de sa decision', () => {
    const c = juger();
    const de = (ligne: string) => debut(c, `.fx-juger-ligne[data-ligne="${ligne}"]`);
    expect(de('accuser')).toBeGreaterThan(debut(c, '.fx-juger-racine-point'));
    expect(de('juger')).toBeGreaterThan(debut(c, '.fx-juger-rien'));
    // Each is a soft curve, to its own side: never a broken line ; the blue one has one stroke for each place of its column.
    const d = [...c.querySelectorAll('.fx-juger-ligne path')].map((e) => e.getAttribute('d')!);
    expect(d).toHaveLength(3);
    for (const trace of d) expect(trace).toMatch(/^M\d+ 0C[^LHV]+$/);
    expect(d.map((trace) => trace.split(' ')[0])).toEqual(['M100', 'M0', 'M65']);
    expect(c.querySelectorAll('[data-ligne="accuser"] path')).toHaveLength(1);
    expect(
      [...c.querySelectorAll('[data-ligne="juger"] path')].map((e) =>
        e.getAttribute('data-ligne-de'),
      ),
    ).toEqual(['juger', 'etroit']);
  });

  it('au telephone la ligne bleue est un seul trait, et un seul des deux se voit a chaque largeur', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const vu = (trait: string) =>
      [
        ...feuille.matchAll(
          new RegExp(
            `\\.fx-juger-ligne \\[data-ligne-de='${trait}'\\] \\{\\s*display: (\\w+);`,
            'g',
          ),
        ),
      ].map((m) => m[1]);
    expect(vu('juger')).toEqual(['none', 'inline']);
    expect(vu('etroit')).toEqual(['none']);
    expect(feuille).not.toMatch(/fx-juger-(?:tronc|retour(?!-h))/);
  });

  it('« Une perte » vient avec la perte, en fondu, et ne repart plus ; ses autres mots attendent, lisibles', () => {
    const c = juger();
    const mot = c.querySelector<HTMLElement>('.fx-juger-racine-mot')!;
    const a = Number(mot.style.getPropertyValue('--a'));
    const d = Number(mot.style.getPropertyValue('--d'));
    expect(a).toBeGreaterThan(debut(c, '.fx-juger-racine-point'));
    expect(d).toBeGreaterThanOrEqual(0.08);
    expect(a + d).toBeLessThan(debut(c, '[data-chemin="exterieur"] .fx-juger-tete'));
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const vivante = feuille.slice(feuille.indexOf('/* VIVANT debut */'));
    expect(vivante.split('[data-formation] .fx-juger-racine-mot {')[1]!.split('}')[0]).toMatch(
      /opacity: var\(--p\);/,
    );
  });

  it('les marques : bleue cerclee de blanc pour ce qu il a decide, une petite marque d encre pour la perte', () => {
    const c = juger();
    expect(
      [...c.querySelectorAll('.fx-juger-point')].map((e) => e.getAttribute('data-point')),
    ).toEqual(['entree', 'stop', 'prix']);
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const vivante = feuille.slice(feuille.indexOf('/* VIVANT debut */'));
    const regle = (s: string) => vivante.split(`[data-formation] ${s} {`)[1]!.split('}')[0]!;
    expect(regle('.fx-juger-racine-point')).not.toMatch(/border:/);
    expect(regle('.fx-juger-racine-point')).toMatch(/background: var\(--fx-t1\);/);
    expect(regle('.fx-juger-point')).toMatch(/border: 2\.5px solid var\(--fx-sur-remplir\);/);
    expect(regle(".fx-juger-plan [data-trait='perdu']")).toMatch(/stroke: none;/);
  });

  describe('la lumiere de la main va jusqu a la fin', () => {
    it('elle passe du prix a la ligne grise, meurt avec elle, revient de la perte avec la bleue, et rien au repos', () => {
      for (const t of [0, 0.15, 0.3, 1]) expect([t, eclatA(t).force]).toEqual([t, 0]);
      for (const t of [0.42, 0.5, 0.6])
        expect([t, eclatA(t)]).toEqual([t, { cote: 'accuser', force: 1 }]);
      expect(eclatA(0.705).force).toBeLessThan(0.1);
      for (const t of [0.78, 0.85, 0.91])
        expect([t, eclatA(t)]).toEqual([t, { cote: 'juger', force: 1 }]);
      for (let t = 0.8; t < 0.92; t += 0.01) expect(eclatA(t).force).toBeGreaterThan(0.9);
    });

    it('elle est au bout de ce qui se dessine, et la ligne s arrete sous elle', () => {
      const c = juger();
      const place = (e: Element, left: number, top: number, width: number, height: number) => {
        e.getBoundingClientRect = () => ({ left, top, width, height }) as DOMRect;
      };
      place(c.querySelector('.fx-tenue-dessin')!, 10, 20, 300, 900);
      place(c.querySelector('[data-ligne="accuser"] svg')!, 15, 160, 100, 50);
      place(c.querySelector('[data-ligne="juger"] svg')!, 115, 160, 80, 50);
      [...c.querySelectorAll('.fx-juger-rang')].forEach((e, i) =>
        place(e, 14, 210 + i * 40, 280, 40),
      );
      const tenirA = (v: number) =>
        fireEvent.input(screen.getByRole('slider'), { target: { value: String(v) } });
      // The light and its mark, together: where both are, in px of the drawing.
      const ou = () => {
        const [a, b] = [...c.querySelectorAll<HTMLElement>('.fx-juger-bout')].map((e) =>
          (e.style.transform.match(/-?[\d.]+/g) ?? []).map(Number),
        );
        expect(a).toEqual(b);
        return a!;
      };
      const long = (cote: string) => {
        const v = c
          .querySelector<HTMLElement>(`.fx-juger-ligne[data-ligne="${cote}"]`)!
          .style.getPropertyValue('--trace');
        return v === '' ? 'entiere' : Number.parseFloat(v);
      };
      const cotes = () =>
        [...c.querySelectorAll<HTMLElement>('.fx-juger-bout')].map((e) => e.dataset['cote']);
      tenirA(38);
      expect([ou(), long('accuser')]).toEqual([[105, 140], 0]);
      tenirA(44.99);
      // Its end: the left of its box, the top of the column ; the blue one has not left the loss.
      expect(ou()[0]).toBeCloseTo(5, 0);
      expect(ou()[1]).toBeGreaterThan(188);
      expect(long('accuser')).toBeGreaterThan(110);
      expect(long('juger')).toBe(0);
      tenirA(47);
      expect([ou(), long('accuser'), cotes()]).toEqual([
        [5, 210],
        'entiere',
        ['accuser', 'accuser'],
      ]);
      tenirA(72);
      expect([ou(), cotes()]).toEqual([
        [105, 140],
        ['juger', 'juger'],
      ]);
      tenirA(100);
      expect([long('accuser'), long('juger')]).toEqual(['entiere', 'entiere']);
      for (const e of c.querySelectorAll<HTMLElement>('.fx-juger-bout'))
        expect(Number(e.style.opacity)).toBe(0);
    });

    it('sans un geste, aucune lumiere et les deux lignes entieres', () => {
      const c = juger();
      for (const e of c.querySelectorAll<HTMLElement>('.fx-juger-ligne'))
        expect(e.style.getPropertyValue('--trace')).toBe('');
      const feuille = readFileSync(
        path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
        'utf8',
      );
      expect(feuille).toMatch(/stroke-dasharray: var\(--trace, none\);/);
      expect(feuille.split('[data-formation] .fx-juger-bout {')[1]!.split('}')[0]).toMatch(
        /opacity: 0;/,
      );
    });
  });

  it('la lumiere part de la main, suit le prix jusqu a son entree, puis jusqu a son stop', () => {
    const c = juger();
    const marque = () => {
      const [x, y] = (
        c.querySelector<HTMLElement>('.fx-juger-lumiere')!.style.transform.match(/-?[\d.]+/g) ?? []
      ).map(Number);
      return { x: x!, y: y! };
    };
    const tenirA = (v: number) => {
      fireEvent.input(screen.getByRole('slider'), { target: { value: String(v) } });
      return marque();
    };
    const force = () => Number(c.querySelector<HTMLElement>('.fx-juger-lumiere')!.style.opacity);
    // At the very start nothing is lit, and the mark waits by the first candle, on the side of the hand.
    expect([tenirA(0).x, force()]).toEqual([-87.5, 0]);
    expect(tenirA(5).x).toBeLessThan(-40);
    expect(force()).toBe(1);
    const entree = tenirA(10);
    expect(entree.x).toBe(0);
    expect(entree.y).toBeCloseTo((ENTREE.y / CHAMP.hauteur) * 100, 1);
    expect(tenirA(18).y).toBeLessThan(entree.y);
    const stop = tenirA(30);
    expect(stop.x).toBe(100);
    expect(stop.y).toBeGreaterThan(entree.y);
    expect([tenirA(80), force()]).toEqual([stop, 0]);
    // Both, the light and its mark, are one.
    const deux = [...c.querySelectorAll<HTMLElement>('.fx-juger-lumiere')].map(
      (e) => e.style.transform,
    );
    expect([deux.length, new Set(deux).size]).toEqual([2, 1]);
  });

  it('un pas n ecrit que les pieces qui changent ; au bout, toutes sont entieres', () => {
    const c = juger();
    const tenirA = (v: number) =>
      fireEvent.input(screen.getByRole('slider'), { target: { value: String(v) } });
    const part = (sel: string) => c.querySelector<HTMLElement>(sel)!.style.getPropertyValue('--p');
    // Nothing is written before a gesture: the sheet says whole.
    for (const { e } of pieces(c)) expect(e.style.getPropertyValue('--p')).toBe('');
    tenirA(40);
    for (const { e, a, d } of pieces(c)) {
      const p = Math.max(0, Math.min(1, (0.4 - a) / d));
      const lu = e.style.getPropertyValue('--p');
      expect(Number(lu === '' ? 1 : lu)).toBeCloseTo(p, 3);
    }
    let ecrits = 0;
    for (const { e } of pieces(c)) {
      const vrai = e.style.setProperty.bind(e.style);
      e.style.setProperty = (nom: string, valeur: string | null) => {
        if (nom === '--p') ecrits++;
        vrai(nom, valeur);
      };
    }
    tenirA(40.4);
    expect(ecrits).toBeGreaterThan(0);
    expect(ecrits).toBeLessThan(6);
    expect(part('.fx-juger-rien')).toBe('0.0000');
    tenirA(100);
    for (const { e } of pieces(c)) {
      const lu = e.style.getPropertyValue('--p');
      expect(Number(lu === '' ? 1 : lu)).toBe(1);
    }
  });

  it('le temps s arrete a la porte du dessin : aucune piece de la feuille ne le lit', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const vivante = feuille
      .slice(feuille.indexOf('/* VIVANT debut */'))
      .replace(/\/\*[\s\S]*?\*\//g, '');
    expect(vivante).toMatch(/\.fx-juger > \.fx-tenue-dessin \{\s*--fx-t: 1;/);
    const lecteurs = [...vivante.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, s, r]) => /fx-juger/.test(s!) && /var\(--fx-t\)/.test(r!))
      .map(([, s]) => s!.trim());
    expect(lecteurs).toEqual([]);
    expect(vivante).toMatch(/\.fx-juger \[data-pas\] \{\s*--p: 1;/);
  });

  it('chaque ligne douce finit au milieu du premier rond de sa colonne, et la colonne part de la', () => {
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const vivante = feuille.slice(feuille.indexOf('/* VIVANT debut */'));
    const regle = (s: string) => vivante.split(`[data-formation] ${s} {`)[1]!.split('}')[0]!;
    expect(regle('.fx-juger-tete')).toContain('--fx-juger-y: var(--fx-juger-tete-y);');
    expect(regle('.fx-juger-rang.fx-juger-tete::before')).toMatch(/^\s*top: var\(--fx-juger-y\);/);
    expect(regle('.fx-juger-ligne')).toContain(
      'bottom: calc(-1 * (var(--fx-juger-air) + var(--fx-juger-tete-y)));',
    );
    expect(vivante).toContain('bottom: calc(100% - var(--fx-juger-air) - var(--fx-juger-tete-y));');
    // Its glow starts out of nothing there: no square of light.
    expect(regle('.fx-juger-rang.fx-juger-tete::before')).toMatch(
      /mask-image:[^;]*linear-gradient\(transparent, var\(--fx-t1\) 18px\)/,
    );
  });

  it('il joue assez longtemps pour qu on le suive', () => {
    const images: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => images.push(f));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const c = juger();
    fireEvent.click(screen.getByRole('button', { name: COPY['carte.schema.rejouer'] }));
    images.at(-1)!(performance.now() + 400 + 1800);
    const t = Number(c.querySelector<HTMLElement>('.fx-juger')!.style.getPropertyValue('--fx-t'));
    expect(t).toBeGreaterThan(0.45);
    expect(t).toBeLessThan(0.55);
  });

  it('tenir la regle avance tout le dessin d un seul nombre', () => {
    const c = juger();
    fireEvent.input(screen.getByRole('slider'), { target: { value: '40' } });
    expect(c.querySelector<HTMLElement>('.fx-juger')!.style.getPropertyValue('--fx-t')).toBe(
      '0.4000',
    );
  });

  it('chaque piece finit avant la fin du temps : au bout, rien ne manque', () => {
    const p = pieces(juger());
    expect(p.length).toBeGreaterThan(25);
    for (const { a, d } of p) {
      expect(d).toBeGreaterThan(0);
      expect(a + d).toBeLessThanOrEqual(1);
    }
  });

  it('au tout debut la planche n est pas vide : le marche etait la avant lui', () => {
    const dejaLa = pieces(juger()).filter(({ a, d }) => a + d <= 0);
    expect(dejaLa.length).toBeGreaterThanOrEqual(8);
    expect(dejaLa.every(({ e }) => e.classList.contains('fx-bougie'))).toBe(true);
  });

  it('l ordre de la lecture : le trade, la perte, accuser, rien a apprendre, puis juger sa decision', () => {
    const c = juger();
    const ordre = [
      Math.max(
        ...[...c.querySelectorAll<HTMLElement>('[data-marche="trade"] .fx-bougie')].map((e) =>
          Number(e.style.getPropertyValue('--a')),
        ),
      ),
      debut(c, '.fx-juger-racine-point'),
      debut(c, '.fx-juger-racine-mot'),
      debut(c, '.fx-juger-ligne[data-ligne="accuser"]'),
      debut(c, '[data-chemin="exterieur"] .fx-juger-tete'),
      debut(c, '[data-chemin="exterieur"] li'),
      debut(c, '.fx-juger-rien'),
      debut(c, '.fx-juger-ligne[data-ligne="juger"]'),
      debut(c, '[data-chemin="decision"] .fx-juger-tete'),
      debut(c, '.fx-juger-question'),
      debut(c, '[data-chemin="decision"] li'),
    ];
    expect(ordre).toEqual([...ordre].sort((x, y) => x - y));
    expect(new Set(ordre).size).toBe(ordre.length);
  });

  it('les cibles s eteignent une a une : la suivante n est montree qu une fois la precedente barree', () => {
    const c = juger();
    const rangs = [...c.querySelectorAll<HTMLElement>('[data-chemin="exterieur"] li')];
    const hachures = [...c.querySelectorAll<HTMLElement>('.fx-juger-cible')];
    expect(rangs).toHaveLength(3);
    const de = (e: HTMLElement) => Number(e.style.getPropertyValue('--a'));
    const fin = (e: HTMLElement) => de(e) + Number(e.style.getPropertyValue('--d'));
    hachures.forEach((h, i) => {
      expect(de(h)).toBeGreaterThan(de(rangs[i]!));
      if (rangs[i + 1]) expect(fin(h)).toBeLessThanOrEqual(de(rangs[i + 1]!) + 0.0002);
    });
    expect(fin(hachures[2]!)).toBeLessThanOrEqual(debut(c, '.fx-juger-rien') + 0.0002);
  });

  it('chaque cible garde son mot, barree d un seul trait, quel que soit leur nombre', () => {
    const c = juger(['Un cote fictif : a, b, c, d, e. Rien de fictif a en tirer.', JUGER[1]!]);
    expect([...c.querySelectorAll('.fx-juger-cible')].map((e) => e.textContent)).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
    for (const e of c.querySelectorAll('.fx-juger-cible'))
      expect(e.querySelectorAll('.fx-juger-cible-mot')).toHaveLength(1);
    const feuille = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const barre = feuille.split('[data-formation] .fx-juger-cible-mot::after {')[1]!.split('}')[0]!;
    expect(barre).toMatch(/height: 1\.5px;/);
    // The stroke lies over the word: it lets every press through, so the word is still selected.
    expect(barre).toMatch(/pointer-events: none;/);
    expect(barre).toMatch(/transform: scaleX\(var\(--p\)\);/);
    // In the system's colours the stroke keeps its own.
    expect(feuille.slice(feuille.lastIndexOf('.fx-juger-cible-mot::after'))).toMatch(
      /^[^}]*background: CanvasText;\s*forced-color-adjust: none;/,
    );
  });

  it('l ecart au plan se dessine devant l issue qui le nomme, le plan suivi devant l autre', () => {
    const c = juger();
    expect(
      [...c.querySelectorAll('.fx-juger-plan')].map((e) => e.getAttribute('data-issue')),
    ).toEqual(['suivi', 'ecart']);
    cleanup();
    const inverse = juger([
      JUGER[0]!,
      'L autre cote fictif : une question ? Ecart fictif : une suite. Plan fictif : une autre.',
    ]);
    expect(
      [...inverse.querySelectorAll('.fx-juger-plan')].map((e) => e.getAttribute('data-issue')),
    ).toEqual(['ecart', 'suivi']);
  });

  it('les mots se lisent dans l ordre de la carte, et les dessins restent muets pour un lecteur d ecran', () => {
    const c = juger();
    const texte = c.querySelector('.fx-tenue-dessin')!.textContent!;
    const places = [
      COPY['schema.deux-facons-de-juger-une-perte.racine'],
      'Un cote fictif',
      'cible trois',
      'Rien de fictif a en tirer',
      'L autre cote fictif',
      'une question fictive ?',
      'une suite fictive',
      'une autre suite',
    ].map((mot) => texte.indexOf(mot));
    expect(places.every((p) => p >= 0)).toBe(true);
    expect(places).toEqual([...places].sort((x, y) => x - y));
    for (const svg of c.querySelectorAll('.fx-tenue-dessin svg'))
      expect(svg.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('une bougie porte la couleur de son sens, jamais celle d un mot', () => {
    const c = juger();
    const sens = [...c.querySelectorAll('[data-bougie]')].map((e) => e.getAttribute('data-bougie'));
    expect(new Set(sens)).toEqual(new Set(['hausse', 'baisse']));
    for (const b of c.querySelectorAll('[data-bougie]'))
      expect(b.matches('.fx-bougies > svg.fx-bougies-sens')).toBe(true);
    const apres = [...c.querySelectorAll('[data-marche="apres"] .fx-bougie')];
    expect(apres.length).toBeGreaterThan(10);
    expect(apres.some((b) => b.closest('[data-bougie]'))).toBe(false);
  });

  it('rejouer relance le dessin', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const c = juger();
    expect(c.querySelector('.fx-juger')!.getAttribute('data-joue')).toBe('0');
    fireEvent.click(screen.getByRole('button', { name: COPY['carte.schema.rejouer'] }));
    expect(c.querySelector('.fx-juger')!.getAttribute('data-joue')).toBe('1');
  });

  it('un bloc reecrit qui ne se lit plus ne montre jamais une moitie de dessin', () => {
    const c = juger(['Une ligne fictive sans cible.', JUGER[1]!]);
    expect(c.querySelector('[data-stub]')).not.toBeNull();
    expect(c.querySelector('.fx-juger')).toBeNull();
  });
});
