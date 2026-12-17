// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import {
  ENTREE,
  CREUX,
  BOUGIES,
  CHAMP,
  COUPE,
  LIMITE,
  RANGS,
  SORTIE,
  chaleurA,
} from '@/lib/pedagogie/gravure/b-carte5-recul';

import { quiEtQuoi, Schema } from './celui-qui-a-analyse-et-toi';

/**
 * Card 5: one market twice, one clock. What a member sees and does: the same candles on both sides, one ruler for both, the
 * map drawn ahead on one side only, and on the other a cut that is there or is not. Fictive lines only.
 */
const INSECABLE = String.fromCharCode(0xa0);
const LIGNES = [
  'Celui du premier cote (une precision fictive) : une phrase fictive du premier.',
  'Celui du second cote : une phrase fictive du second.',
];
const FEUILLE = readFileSync(
  path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
  'utf8',
).replace(/\/\*[\s\S]*?\*\//g, '');
/** The body of the rules whose prelude, flattened, holds this text. */
const regles = (texte: string) =>
  [...FEUILLE.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ prelude: m[1]!.replace(/\s+/g, ' ').trim(), corps: m[2]!.replace(/\s+/g, ' ') }))
    .filter((r) => r.prelude.includes(texte));

function milieu(reduit: boolean) {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal('matchMedia', (requete: string) => ({
    matches: reduit && requete.includes('reduce'),
    media: requete,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}
const monter = (lignes: readonly string[] = LIGNES) =>
  render(
    <Schema
      id="celui-qui-a-analyse-et-toi"
      lignes={lignes}
      texte={lignes.join('\n')}
      attributs={{}}
      carte={5}
      videoId={null}
    />,
  ).container;
const champ = (racine: Element, cote: 'analyste' | 'copieur') =>
  racine.querySelector(`.fx-recul-champ[data-cote="${cote}"]`)!;
/** Every candle made in a field, where it stands, one entry each. */
const corps = (racine: Element) =>
  [...racine.querySelectorAll('.fx-bougies-sens:not([data-en-cours]) [data-part="corps"]')]
    .flatMap((e) => e.getAttribute('d')!.split('M').filter(Boolean))
    .sort();
const corpsDUn = (s: Element) =>
  s.querySelector('[data-part="corps"]')!.getAttribute('d')!.split('M').filter(Boolean);
const tenirA = (pourcent: number) =>
  fireEvent.input(screen.getByRole('slider'), { target: { value: String(pourcent) } });
const racineDe = (c: Element) => c.querySelector<HTMLElement>('.fx-tenue')!;

beforeEach(() => milieu(true));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('celui qui a analyse et toi', () => {
  it('une ligne se coupe a son premier deux-points, sa parenthese a part ; sans deux-points, tout est le nom', () => {
    expect(quiEtQuoi('Lui (une precision) : il sait : oui')).toEqual({
      qui: 'Lui',
      precision: '(une precision)',
      quoi: 'il sait : oui',
    });
    expect(quiEtQuoi('Toi : rien')).toEqual({ qui: 'Toi', precision: '', quoi: 'rien' });
    expect(quiEtQuoi('Sans rien')).toEqual({ qui: 'Sans rien', precision: '', quoi: '' });
    expect(quiEtQuoi('')).toEqual({ qui: '', precision: '', quoi: '' });
  });

  it('le meme marche des deux cotes : les memes bougies, une par une', () => {
    const c = monter();
    const lui = corps(champ(c, 'analyste'));
    expect(lui).toHaveLength(BOUGIES.length);
    expect(corps(champ(c, 'copieur'))).toEqual(lui);
  });

  it('la poignee va aussi loin que le prix : le rond reste au-dessus d elle, d un bout a l autre', () => {
    const [regle] = regles('.fx-recul-temps > .fx-tenue-regle').filter((r) =>
      r.corps.includes('margin-inline'),
    );
    const [champ5] = regles('.fx-recul-champ').filter((r) => /margin: 0 [\d.]+%;/.test(r.corps));
    const marge = /margin: 0 ([\d.]+)%;/.exec(champ5!.corps)![1]!;
    expect(regle!.corps).toContain(`margin-inline: calc(${marge}% - 22px)`);
    expect(regle!.corps).toContain(`width: calc(${100 - 2 * Number(marge)}% + 44px)`);
  });

  it('une seule regle tient les deux dessins', () => {
    const c = monter();
    expect(screen.getAllByRole('slider')).toHaveLength(1);
    expect(c.querySelectorAll('.fx-tenue')).toHaveLength(1);
    expect(c.querySelectorAll('.fx-tenue .fx-recul-champ')).toHaveLength(2);
  });

  it('sa carte est dessinee d avance et ne bouge pas ; chez celui qui copie, rien n est ecrit d avance', () => {
    const c = monter();
    const lui = champ(c, 'analyste');
    const toi = champ(c, 'copieur');
    for (const trait of ['.fx-recul-zone', '.fx-recul-limite', '[data-trait="scenario"]'])
      expect([trait, Boolean(lui.querySelector(trait)), Boolean(toi.querySelector(trait))]).toEqual(
        [trait, true, false],
      );
    // The name of his level is a word the app already says, never a new one.
    expect(lui.textContent).toBe('correctionreprise' + COPY['graphique.mot.stop']);
    // Nothing of the sheet hides his map, whatever the hand does.
    for (const carte of ["data-calque='carte'", '.fx-recul-zone', '.fx-recul-limite'])
      expect(
        regles(carte).filter((r) => /clip-path|opacity|transform|--fx-t\b/.test(r.corps)),
      ).toEqual([]);
    // The two words of the copier walk behind the hand, and stop where he cuts.
    const suit = toi.querySelector('.fx-recul-suit')!;
    expect([...suit.querySelectorAll('.fx-recul-mot')].map((m) => m.textContent)).toEqual([
      'ton ventre',
      `moins 1${INSECABLE}%`,
    ]);
    expect(regles('.fx-recul-suit')[0]?.corps).toContain(
      'translateX(calc(100% * (min(var(--fx-t), var(--fx-recul-tc)) - var(--fx-recul-tc))))',
    );
  });

  it('« correction » est au pied du recul qu il nomme : dans sa zone, contre le creux, jamais sous la montee d avant', () => {
    const c = monter() as unknown as { container?: Element };
    const racine = c.container ?? document.body;
    const scenes = racine.querySelector<HTMLElement>('.fx-recul-scenes')!;
    const droite = Number.parseFloat(scenes.style.getPropertyValue('--fx-recul-mot-x')) / 100;
    const fin = CHAMP.largeur * (1 - droite);
    // 85 px of word ; the field of a page of 320, 390 and 1200 px.
    for (const large of [258, 325, 560]) {
      const debut = fin - (85 * CHAMP.largeur) / large;
      expect(debut).toBeGreaterThan(ENTREE.x - 6);
    }
    expect(CREUX.x - fin).toBeGreaterThan(0);
    expect(CREUX.x - fin).toBeLessThan(45);
  });

  it('apres la coupe, les memes bougies continuent sans lui : sans couleur', () => {
    const c = monter();
    const marche = (nom: string) => [
      ...champ(c, 'copieur').querySelectorAll(`[data-marche="${nom}"] .fx-bougies-sens`),
    ];
    const compte = (nom: string) => marche(nom).flatMap(corpsDUn).length;
    expect(compte('sans')).toBe(BOUGIES.length - RANGS.coupe - 1);
    expect(marche('sans').some((s) => s.hasAttribute('data-bougie'))).toBe(false);
    expect(compte('avec')).toBe(RANGS.coupe + 1);
    expect(marche('avec').map((s) => s.getAttribute('data-bougie'))).toEqual(['hausse', 'baisse']);
    expect(champ(c, 'analyste').querySelector('[data-marche="sans"]')).toBeNull();
  });

  it('son ventre chauffe sous la main : le sol s epaissit a mesure que le prix recule, et au repos il est a son comble', () => {
    const c = monter();
    const r = racineDe(c);
    const chaleur = () => Number(r.style.getPropertyValue('--fx-recul-chaleur'));
    expect(champ(c, 'copieur').querySelector('[data-trait="ventre"]')).not.toBeNull();
    expect(champ(c, 'analyste').querySelector('[data-trait="ventre"]')).toBeNull();
    const lues = [25, 35, 45, 57].map((t) => (tenirA(t), chaleur()));
    expect(lues).toEqual([...lues].sort((x, y) => x - y));
    expect(new Set(lues).size).toBe(4);
    expect(lues[2]).toBe(Number(chaleurA(0.45 * CHAMP.largeur).toFixed(3)));
    for (const bout of ['froid', 'chaud'])
      expect(regles(`[data-bout='${bout}']`)[0]!.corps).toMatch(
        /stop-opacity: calc\([\d.]+ \+ [\d.]+ \* var\(--fx-recul-chaleur, 1\)\);/,
      );
  });

  it('la main tient les deux : les deux marques suivent le prix, celle de celui qui copie reste ou il a coupe', () => {
    const c = monter();
    const r = racineDe(c);
    const enY = (y: number) => `${((y / CHAMP.hauteur) * 100).toFixed(2)}%`;
    tenirA(40);
    expect(r.style.getPropertyValue('--fx-t')).toBe('0.4000');
    expect(r.style.getPropertyValue('--fx-recul-y-copie')).toBe(
      r.style.getPropertyValue('--fx-recul-y'),
    );
    tenirA(100);
    expect(r.style.getPropertyValue('--fx-recul-y')).toBe(enY(SORTIE.y));
    expect(r.style.getPropertyValue('--fx-recul-y-copie')).toBe(enY(COUPE.y));
    expect(r.style.getPropertyValue('--fx-recul-faits')).toBe('1.0000');
  });

  it('la bougie en cours se fait des deux cotes ; passe la coupe, sans lui ; en revenant, avec lui', () => {
    const c = monter();
    const enCours = (cote: 'analyste' | 'copieur') => c.querySelector(`[data-en-cours="${cote}"]`)!;
    tenirA(64);
    expect(enCours('analyste').getAttribute('data-bougie')).toBe('hausse');
    expect(enCours('copieur').hasAttribute('data-bougie')).toBe(false);
    expect(enCours('copieur').hasAttribute('data-sans-lui')).toBe(true);
    expect(enCours('copieur').innerHTML).toBe(enCours('analyste').innerHTML);
    for (const p of enCours('analyste').children) expect(p.getAttribute('d')).toMatch(/^M[\d.]+ /);
    expect(enCours('analyste').hasAttribute('data-absente')).toBe(false);
    tenirA(27);
    expect(enCours('copieur').getAttribute('data-bougie')).toBe('baisse');
    expect(enCours('copieur').hasAttribute('data-sans-lui')).toBe(false);
    tenirA(100);
    expect(enCours('analyste').hasAttribute('data-absente')).toBe(true);
  });

  it('la coupure est nette : sa lumiere s eteint d un coup, son marche perd sa couleur, la marque et « tu coupes tout » sont la ou n y sont pas', () => {
    const c = monter();
    const toi = champ(c, 'copieur');
    expect(toi.querySelector('.fx-recul-lame')).not.toBeNull();
    expect(toi.querySelector('[data-point="coupe"]')).not.toBeNull();
    expect(toi.querySelector('[data-mot="coupe"]')!.textContent).toBe('tu coupes tout');
    // One switch, on the very step of the hand, on his side alone ; the light of the other never reads it but as zero.
    const bascule = regles('.fx-recul-champ').filter((r) => /--fx-recul-eteint:/.test(r.corps));
    expect(
      bascule.map((r) => [r.prelude, /--fx-recul-eteint: ([^;]+);/.exec(r.corps)![1]]),
    ).toEqual([
      ['[data-formation] .fx-recul-champ', '0'],
      [
        "[data-formation] .fx-recul-champ[data-cote='copieur']",
        'clamp(0, (var(--fx-t) - var(--fx-recul-tc) + 0.0001) * 99999, 1)',
      ],
    ]);
    const net = regles(".fx-recul-mot[data-mot='coupe']").find((r) => /opacity/.test(r.corps))!;
    expect(net.prelude).toContain("[data-point='coupe']");
    expect(net.corps).toContain('opacity: var(--fx-recul-eteint);');
    // The blow itself is there on that very step, whole, and gone well before the end: nothing of it is left at rest.
    const lame =
      /opacity: calc\( ?var\(--fx-recul-eteint\) \* clamp\(0, \(var\(--fx-recul-tc\) \+ ([\d.]+) - var\(--fx-t\)\) \* (\d+), 1\) ?\);/.exec(
        regles('.fx-recul-lame').find((r) => /opacity/.test(r.corps))!.corps,
      );
    const [tient, vite] = [Number(lame?.[1]), Number(lame?.[2])];
    expect(tient * vite).toBeGreaterThanOrEqual(1);
    expect(0.5834 + tient).toBeLessThan(0.9);
    expect(regles('.fx-recul-lumiere')[0]!.corps).toContain('* (1 - var(--fx-recul-eteint))');
    expect(
      regles("[data-cote='copieur'] .fx-recul-marche[data-marche='avec']")[0]!.corps,
    ).toContain('saturate(calc(1 - var(--fx-recul-eteint)))');
    for (const r of regles('.fx-recul-').filter((x) => !/fx-recul-dessin/.test(x.prelude)))
      expect([r.prelude, /transition|animation/.test(r.corps)]).toEqual([r.prelude, false]);
  });

  it('la lumiere de la main : aucune au repos, chacun la sienne tant qu il tient', () => {
    const c = monter();
    for (const cote of ['analyste', 'copieur'] as const)
      for (const piece of ['.fx-recul-fil', '.fx-recul-halo'])
        expect(
          champ(c, cote).querySelectorAll(`.fx-recul-lumiere > .fx-recul-porte > ${piece}`),
        ).toHaveLength(1);
    expect(regles('.fx-recul-lumiere')[0]!.corps).toContain(
      'opacity: calc(clamp(0, (1 - var(--fx-t)) * 12, 1)',
    );
  });

  it('sa limite a la facture du stop de la carte 1 : un trait plein de 2,5 px, dans son bleu', () => {
    for (const trait of ['.fx-recul-limite', ".fx-juger-niveau[data-niveau='stop']"]) {
      const corpsDuTrait = regles(trait)
        .map((r) => r.corps)
        .join(' ');
      expect([trait, /height: 2\.5px;/.test(corpsDuTrait)]).toEqual([trait, true]);
      expect([trait, /background: var\(--fx-bleu\);/.test(corpsDuTrait)]).toEqual([trait, true]);
    }
    const c = monter();
    expect(champ(c, 'analyste').querySelector('.fx-recul-limite')).not.toBeNull();
    expect(champ(c, 'copieur').querySelector('.fx-recul-limite')).toBeNull();
  });

  it('sa limite porte la marque de ce qu il a decide, a son bout ; son entree est la des le debut', () => {
    const c = monter();
    const lui = champ(c, 'analyste');
    const marque = lui.querySelector<HTMLElement>('[data-point="limite"]')!;
    expect([marque.style.left, marque.style.top].map(Number.parseFloat)).toEqual([
      100,
      Number(((LIMITE / CHAMP.hauteur) * 100).toFixed(2)),
    ]);
    expect(champ(c, 'copieur').querySelector('[data-point="limite"]')).toBeNull();
    // It ends on its mark, and melts where it starts: never a bare end.
    const limite = regles("[data-cote='analyste'] .fx-recul-limite")[0]!.corps;
    expect(limite).toContain('right: 0;');
    expect(limite).toMatch(
      /mask-image: linear-gradient\(90deg, transparent, var\(--fx-t1\) \d+%\);/,
    );
    // Only the entry of the copier waits for its moment.
    expect(
      regles("[data-point='entree']")
        .filter((r) => /opacity/.test(r.corps))
        .every((r) => r.prelude.includes("[data-cote='copieur']")),
    ).toBe(true);
  });

  it('chez celui qui copie, aucune marque cerclee : rien n est a lui, une petite marque d encre', () => {
    const sienne = regles(".fx-recul-champ[data-cote='copieur'] .fx-recul-point").map(
      (r) => r.corps,
    );
    expect(sienne[0]).toContain('border: 0;');
    expect(sienne[0]).toContain('background: var(--fx-t1);');
    expect(sienne.join(' ')).not.toMatch(/--fx-sur-remplir|--fx-bleu/);
  });

  it('une surface ne finit jamais par un mur : elle fond sur ses 24 derniers pixels, sous la main', () => {
    const tenu = regles(".fx-recul-calque[data-calque='tenu']");
    expect(tenu[0]!.corps).toMatch(
      /[^-]mask-image: linear-gradient\( ?90deg, var\(--fx-t1\) calc\(100% \* var\(--fx-recul-x\) - 24px\), transparent calc\(100% \* var\(--fx-recul-x\)\) ?\);/,
    );
    expect(tenu[1]!.corps).toContain('--fx-recul-x: min(var(--fx-t), var(--fx-recul-tc));');
  });

  it('la lampe est entiere autour de sa marque : plus petite pres d un bord, jamais une demi-lampe', () => {
    expect(regles('[data-formation] .fx-recul-halo')[0]!.corps).toContain(
      'scale: min(1, 0.36 + 3 * min(var(--fx-t), 1 - var(--fx-t)));',
    );
    const boite = regles('[data-formation] .fx-recul-lumiere')[0]!.corps;
    expect(boite).toContain(
      'inset: calc(-1 * var(--fx-recul-bord)) calc(-1 * var(--fx-recul-cote));',
    );
  });

  it('au telephone : chaque nom, son dessin, sa phrase, puis la regle', () => {
    const rang = (texte: string) =>
      Number(
        /grid-(?:row|area): (\d+)/.exec(
          regles(texte).find((r) => /grid-(row|area)/.test(r.corps))!.corps,
        )![1],
      );
    expect(
      [
        '.fx-recul-texte .fx-recul-qui',
        '[data-formation] .fx-recul-champ',
        '.fx-recul-texte .fx-recul-quoi',
        ".fx-recul-texte[data-cote='copieur'] .fx-recul-qui",
        ".fx-recul-champ[data-cote='copieur']",
        ".fx-recul-texte[data-cote='copieur'] .fx-recul-quoi",
      ].map(rang),
    ).toEqual([1, 2, 3, 4, 5, 6]);
    // The sentences stand out of what is held: they are read and selected.
    const c = monter();
    expect(c.querySelector('.fx-tenue .fx-recul-quoi')).toBeNull();
  });

  it('un mot de celui qui copie vient en fondu quand il a sa place derriere la main, entier avant la coupe', () => {
    for (const mot of ['ventre', 'moins-un']) {
      const corpsDuMot = regles(`[data-mot='${mot}']`)
        .map((r) => r.corps)
        .join(' ');
      const m = /opacity: clamp\(0, \(var\(--fx-t\) - ([\d.]+)\) \* (\d+), 1\)/.exec(corpsDuMot);
      const [debut, vite] = [Number(m?.[1]), Number(m?.[2])];
      // 83 px of word behind the hand, in the 230 px of the field of a phone of 320.
      expect(debut).toBeGreaterThanOrEqual(0.4);
      expect(1 / vite).toBeGreaterThanOrEqual(0.08);
      expect(debut + 1 / vite).toBeLessThan(0.5833);
    }
  });

  it('le bleu est du cote de celui qui a decide, jamais chez celui qui copie', () => {
    const bleues = regles('.fx-recul-').filter(
      (r) => /--fx-bleu/.test(r.corps) && !/fx-recul-(?:dessin|cote)\b/.test(r.prelude),
    );
    expect(bleues.length).toBeGreaterThan(2);
    for (const r of bleues.filter((x) => x.prelude !== '[data-formation] .fx-recul-champ'))
      expect(r.prelude).toContain("[data-cote='analyste']");
    // The field lends its ink to its marks and its light: blue, and the first ink on the side of the one who copies.
    const encre = regles('.fx-recul-champ').filter((r) => /--fx-recul-encre:/.test(r.corps));
    expect(encre.map((r) => [r.prelude, /--fx-recul-encre: ([^;]+);/.exec(r.corps)![1]])).toEqual([
      ['[data-formation] .fx-recul-champ', 'var(--fx-bleu)'],
      ["[data-formation] .fx-recul-champ[data-cote='copieur']", 'var(--fx-t1)'],
    ]);
    const base = regles('[data-formation] .fx-recul-champ').filter(
      (r) => r.prelude === '[data-formation] .fx-recul-champ' && /--fx-bleu/.test(r.corps),
    );
    expect(base.map((r) => r.corps.match(/--fx-bleu/g)!.length)).toEqual([1]);
  });

  it('au repos, sans un geste : le dessin entier, les marques a leur fin', () => {
    const c = monter();
    expect(racineDe(c).style.getPropertyValue('--fx-t')).toBe('1');
    const scenes = c.querySelector<HTMLElement>('.fx-recul-scenes')!;
    expect(scenes.style.getPropertyValue('--fx-recul-te')).toBe('0.2500');
    expect(scenes.style.getPropertyValue('--fx-recul-tc')).toBe('0.5833');
    expect(scenes.style.getPropertyValue('--fx-recul-fin')).toBe('24.44%');
    expect(scenes.style.getPropertyValue('--fx-recul-fin-copie')).toBe('63.33%');
    for (const e of c.querySelectorAll('[data-en-cours]'))
      expect(e.hasAttribute('data-absente')).toBe(true);
  });

  it('au lecteur d ecran : chaque nom suivi de sa phrase, puis la regle ; les dessins et leurs mots se taisent', () => {
    const c = monter();
    const lus = [...c.querySelectorAll('h3, p, input')].map((e) =>
      e.tagName === 'INPUT' ? 'regle' : e.textContent,
    );
    expect(lus).toEqual([
      'Celui du premier cote (une precision fictive)',
      'une phrase fictive du premier.',
      'Celui du second cote',
      'une phrase fictive du second.',
      'regle',
    ]);
    expect(c.querySelector('.fx-recul-scenes')!.getAttribute('aria-hidden')).toBe('true');
    expect(c.querySelector('.fx-recul-scenes :is(a, button, input, [tabindex])')).toBeNull();
  });

  it('mouvement reduit : aucun bouton Rejouer, la regle reste', () => {
    monter();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByRole('slider')).toBeTruthy();
  });

  it('mouvement permis : Rejouer relance le temps depuis le debut', () => {
    milieu(false);
    const image = vi.fn<(pas: (t: number) => void) => number>(() => 1);
    vi.stubGlobal('requestAnimationFrame', image);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    const c = monter();
    fireEvent.click(screen.getByRole('button'));
    expect(image).toHaveBeenCalled();
    image.mock.calls[0]![0](performance.now() + 500);
    expect(Number(racineDe(c).style.getPropertyValue('--fx-t'))).toBeLessThan(0.5);
  });

  it('ce qui ne bouge pas est a part : ce qu il a dessine avant, et le marche deja fait', () => {
    const c = monter();
    const fixes = [...c.querySelectorAll<HTMLElement>('.fx-recul-fixe')];
    expect(fixes.length).toBe(4);
    expect([...fixes[0]!.children].map((e) => e.getAttribute('class'))).toEqual([
      'fx-recul-zone',
      'fx-recul-limite',
      'fx-recul-point',
      'fx-recul-calque',
    ]);
    // The cover that follows the hand stays outside, what it uncovers is inside ; the candle being made is never in it.
    for (const f of fixes.slice(1)) expect(f.parentElement!.matches('.fx-recul-marche')).toBe(true);
    const pieces = '[data-en-cours], [data-calque="tenu"], .fx-recul-porte, .fx-recul-position';
    for (const f of fixes) expect(f.querySelectorAll(pieces).length).toBe(0);
  });

  it('une ligne absente ne casse rien : le dessin reste entier', () => {
    const c = monter(['Seul : une phrase.']);
    expect(corps(champ(c, 'copieur'))).toHaveLength(BOUGIES.length);
    expect(c.querySelectorAll('p')).toHaveLength(1);
  });
});
