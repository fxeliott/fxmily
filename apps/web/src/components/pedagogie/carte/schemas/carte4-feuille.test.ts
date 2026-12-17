import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { COURBE, DE, HAUT, LARGE } from '@/lib/pedagogie/gravure/carte4-place';
import { hauteurDe } from '@/lib/pedagogie/lumiere';

/** Card 4, what its sheet alone decides: the light, the marks, the rest, the forced colours. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
);
const VIVANT = CSS.slice(CSS.indexOf('/* VIVANT debut */'));
/** The bodies of every rule whose selector is exactly this one, in the order of the sheet. */
const corps = (selecteur: string) =>
  VIVANT.split(`\n[data-formation] ${selecteur} {`)
    .slice(1)
    .map((r) => r.slice(0, r.indexOf('}')));
const REGLES = [...VIVANT.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, selecteur, r]) => [selecteur!.trim(), r!] as const)
  .filter(([selecteur]) => /fx-arene/.test(selecteur));

describe('carte 4, la matiere', () => {
  it('ni hachure, ni trait coupe, ni cadre : le champ est la page', () => {
    expect(REGLES.length).toBeGreaterThan(25);
    for (const [selecteur, r] of REGLES)
      expect([selecteur, /repeating-|dasharray|dashed|dotted|fx-carte-plan/.test(r)]).toEqual([
        selecteur,
        false,
      ]);
    const champ = REGLES.find(([s]) => /\.light \[data-formation\] \.fx-arene-dessin$/.test(s))![1];
    expect(champ).toContain('border: 0');
    expect(champ).toContain('background: none');
    // Nothing of the light is cut by the edge of the field.
    expect(champ).toContain('overflow: visible');
  });

  it('la surface du placement fond sur ses 24 derniers pixels, sous la main et a la fin', () => {
    const [fond] = corps(".fx-arene-dessin[data-dessin='placement'] .fx-arene-lumiere");
    expect(fond).toMatch(
      /var\(--fx-t1\) calc\(var\(--fx-arene-x\) - 24px\),\s+transparent var\(--fx-arene-x\)/,
    );
    expect(fond).toContain('mask-composite: intersect');
  });

  it('une bande pese par son encre, de la plus grosse a la plus fine', () => {
    const encres = ['banques', 'fonds', 'algorithmes', 'pros'].map((a) =>
      Number(
        /opacity: calc\(([\d.]+) \*/.exec(corps(`.fx-arene-bandes [data-acteur='${a}']`)[0]!)![1],
      ),
    );
    expect(encres).toEqual([...encres].sort((a, b) => b - a));
    expect(new Set(encres).size).toBe(4);
  });

  it('les fronts sont des courbes nettes, la plus grosse en haut', () => {
    const fronts = ['banques', 'fonds', 'algorithmes', 'pros'].map((a) =>
      Number(
        /stroke-width: ([\d.]+)px/.exec(corps(`.fx-arene-bandes [data-front='${a}']`)[0]!)![1],
      ),
    );
    expect(fronts).toEqual([...fronts].sort((a, b) => b - a));
    expect([new Set(fronts).size, fronts[3]! >= 2]).toEqual([4, true]);
  });
});

describe('carte 4, la lumiere de la main', () => {
  it('au repos ni faisceau ni halo', () => {
    const champ = REGLES.find(([s]) => /fx-arene-dessin$/.test(s))![1];
    expect(champ).toContain('--fx-arene-tenu: clamp(0, calc((1 - var(--fx-t)) * 12), 1)');
    expect(corps('.fx-arene-fil')[0]).toContain('opacity: var(--fx-arene-tenu)');
    expect(corps('.fx-arene-halo')[0]).toContain('opacity: var(--fx-arene-tenu)');
    // Nothing is painted inside the mark itself.
    expect(corps('.fx-arene-bout::before')).toEqual([]);
  });

  it('le halo n est jamais coupe : plus petit pres des deux bords', () => {
    const [halo] = corps('.fx-arene-halo');
    const m =
      /scale\(clamp\(0, ([\d.]+) \+ ([\d.]+) \* min\(var\(--fx-t\), 1 - var\(--fx-t\)\), 1\)\)/.exec(
        halo!,
      )!;
    const rayon = Number(/width: (\d+)px/.exec(halo!)![1]) / 2;
    // From the narrowest field of a phone, its page gutter (34 px) with it.
    for (const large of [252, 322, 447])
      for (let k = 0; k <= 100; k++) {
        const pres = Math.min(k, 100 - k) / 100;
        const bord = 34 + large * (DE / LARGE) + large * (1 - (2 * DE) / LARGE) * pres;
        expect(rayon * Math.min(1, Number(m[1]) + Number(m[2]) * pres)).toBeLessThanOrEqual(bord);
      }
  });

  it('la lumiere ne teinte jamais la poignee : elle passe sous elle', () => {
    const [regle] = corps('.fx-arene-panneau .fx-tenue-regle');
    expect(regle).toContain('position: relative');
    expect(regle).toContain('z-index: 1');
    for (const s of ['.fx-arene-halo', '.fx-arene-fil', '.fx-arene-lumiere'])
      for (const r of corps(s)) expect(r).not.toContain('z-index');
  });

  it('la lumiere de sa place fond avant les deux bords, au dela de la marge du dessin', () => {
    const [lumiere] = corps(".fx-arene-dessin[data-dessin='arene'] .fx-arene-lumiere");
    expect(lumiere).toContain('inset: 0 -24px');
    // As much wider as it goes out, and its drawing as wide as the field: the light stands where his mark is.
    expect(lumiere).toContain('width: calc(100% + 48px)');
    const [dessin] = corps(".fx-arene-dessin[data-dessin='arene'] .fx-arene-lumiere svg");
    expect(dessin).toContain('left: 24px');
    expect(dessin).toContain('width: calc(100% - 48px)');
    expect(lumiere).toMatch(
      /90deg,\s+transparent,\s+var\(--fx-t1\) (\d+)px calc\(100% - \1px\),\s+transparent/,
    );
    expect(lumiere).toContain('mask-image: var(--fx-arene-cotes)');
  });

  it('le rond de ce qu il confie est sur le depart de sa courbe', () => {
    const point = REGLES.find(([s]) => /\.light \[data-formation\] \.fx-arene-point$/.test(s))![1];
    const haut = Number(/top: ([\d.]+)%/.exec(point)![1]);
    expect(Math.abs(haut - (hauteurDe(COURBE, 0) / HAUT) * 100)).toBeLessThan(0.6);
  });

  it('la poignee va aussi loin que le dessin : le rond reste au-dessus d elle, d un bout a l autre', () => {
    const [regle] = corps('.fx-arene-panneau .fx-tenue-regle');
    const marge = `${(DE / LARGE) * 100}%`;
    expect(regle).toContain(`margin-inline: calc(${marge} - 22px)`);
    expect(regle).toContain(`width: calc(${100 - ((2 * DE) / LARGE) * 100}% + 44px)`);
    expect(REGLES.find(([s]) => /fx-arene-dessin$/.test(s))![1]).toContain(
      `--fx-arene-x: calc(${marge} + ${100 - ((2 * DE) / LARGE) * 100}% * var(--fx-t))`,
    );
  });

  it('le faisceau du trading part de sous son mot, jamais a travers', () => {
    const mot = /top: calc\(var\(--fx-arene-y\) \+ (\d+)px\)/;
    const [toi] = corps(".fx-arene-mot[data-mot='toi']");
    const [fil] = corps(".fx-arene-dessin[data-dessin='arene'] .fx-arene-fil");
    expect(Number(mot.exec(fil!)![1]) - Number(mot.exec(toi!)![1])).toBeGreaterThanOrEqual(22);
  });

  it('le mot du temps est sous la poignee, jamais sous le faisceau ; sans poignee il remonte sous le dessin', () => {
    const tops = corps(".fx-arene-mot[data-mot='temps']").map((r) => /top: ([^;]+);/.exec(r)![1]);
    expect(tops[0]).toBe('calc(100% + 39px)');
    const replis = [...VIVANT.matchAll(/@media (\(scripting: none\)|print) \{/g)]
      .map((m) => VIVANT.slice(m.index, VIVANT.indexOf('\n}\n', m.index)))
      .filter((b) => /fx-arene-mot\[data-mot='temps'\] \{\s+top: calc\(100% \+ 2px\)/.test(b));
    expect(replis.length).toBe(2);
  });

  it('sans script le repere du placement est deja au bout de sa ligne', () => {
    const repli = (r: string) => Number(/top: var\(--fx-arene-y, ([\d.]+)%\)/.exec(r)![1]);
    const placement = corps('.fx-arene-bout').find((r) => r.includes('top:'))!;
    expect(Math.abs(repli(placement) - (hauteurDe(COURBE, 1) / HAUT) * 100)).toBeLessThan(0.6);
  });

  it('les deux ronds du langage : bleu cerne de blanc, ce qu il a confie ; blanc cerne de bleu, ou il en est', () => {
    const point = REGLES.find(([s]) => /\.light \[data-formation\] \.fx-arene-point$/.test(s))![1];
    expect(point).toContain('border: 2.5px solid var(--fx-sur-remplir)');
    expect(point).toContain('background: var(--fx-bleu)');
    const bout = corps('.fx-arene-bout').find((r) => r.includes('border:'))!;
    expect(bout).toContain('border: 3.5px solid var(--fx-bleu)');
    expect(bout).toContain('background: var(--fx-sur-remplir)');
  });
});

describe('carte 4, sans couleur', () => {
  it('en couleurs forcees chaque front se voit, sa masse s efface, et aucun bord ne coupe un nom', () => {
    const regle = REGLES.find(([s]) => /fx-arene-bandes path\[data-front\]/.test(s))![1];
    expect(regle).toContain('stroke: CanvasText');
    expect(regle).toContain('stroke-opacity: 1');
    const forcees = VIVANT.split('@media (forced-colors: active) {')
      .slice(1)
      .map((b) => b.slice(0, b.indexOf('\n}\n')))
      .filter((b) => b.includes('fx-arene'))
      .join('');
    expect(forcees).toMatch(/\.fx-arene-masses \{\s+display: none;/);
    expect(forcees).not.toContain('path[data-acteur]');
    // The system lays a plate behind a word: no taller than the word, it stays off the front under it.
    expect(forcees).toMatch(/\.fx-arene-nom \{\s+line-height: 1;\s+font-size: 15px;/);
  });
});
