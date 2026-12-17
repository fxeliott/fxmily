import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { hauteurA, HAUTEUR, VENDRE } from '@/lib/pedagogie/gravure/a-carte3-deux-chemins';

import { ENTREE, STOP } from '@/lib/pedagogie/gravure/c-cartes12-bougies';

/** Cards 1, 2, 3 and 5, what their sheet alone decides: what is not drawn yet, the light of the hand, the inks. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
);
/** The bodies of every rule whose selector is exactly this one, in the order of the sheet. */
const corps = (selecteur: string) =>
  CSS.split(`\n[data-formation] ${selecteur} {`)
    .slice(1)
    .map((r) => r.slice(0, r.indexOf('}')));
const lumiere = (hex: string) => {
  const [r, v, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * v! + 0.0722 * b!;
};
const contraste = (a: string, b: string) => {
  const [haut, bas] = [lumiere(a), lumiere(b)].sort((x, y) => y - x);
  return (haut! + 0.05) / (bas! + 0.05);
};
/** A colour token in the dark theme, then in the light one. */
const jeton = (nom: string) =>
  [...CSS.matchAll(new RegExp(`--fx-${nom}: (#[0-9a-f]{6});`, 'g'))].slice(0, 2).map((m) => m[1]!);

/** The rules of these drawings, in the last part of the sheet: each one its selector and its body. */
const REGLES = [...CSS.slice(CSS.indexOf('/* VIVANT debut */')).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map(([, selecteur, r]) => [selecteur!, r!] as const)
  .filter(([selecteur]) => /fx-(reunions|chaine|profil)/.test(selecteur));

describe('cartes 2 et 3, la matiere', () => {
  it('ni hachure, ni graduation, ni trait coupe : des lignes pleines et des degrades', () => {
    expect(REGLES.length).toBeGreaterThan(60);
    for (const [selecteur, r] of REGLES) {
      expect([selecteur, /repeating-|hachure|regle-temps|dasharray|dashed|dotted/.test(r)]).toEqual(
        [selecteur, false],
      );
      expect([selecteur, /rotate\(|rotate: \d|skew/.test(r)]).toEqual([selecteur, false]);
    }
  });

  it('tout repere est rond', () => {
    for (const s of ['.fx-reunions-point', '.fx-chaine-maillon[data-rang] .fx-chaine-noeud'])
      expect(corps(s).at(-1)).toContain('border-radius: 50%');
    expect(corps('.fx-chaine-noeud::before').at(-1)).toContain('display: none');
  });
});

describe('carte 3, la lumiere de la main', () => {
  it('au repos ni halo ni faisceau : la lumiere suit ce qu il reste a tenir', () => {
    const [dessin] = corps('.fx-reunions-dessin').slice(-1);
    expect(dessin).toContain('--fx-reunions-tenu: clamp(0, calc((1 - var(--fx-t)) * 12), 1)');
    for (const s of ['.fx-reunions-halo', '.fx-reunions-fil'])
      expect(corps(s)[0]).toContain('opacity: var(--fx-reunions-tenu)');
    expect(corps('.fx-chaine-main::before')[0]).toContain(
      'opacity: clamp(0, calc((1 - var(--fx-chaine-t, 1)) * 12), 1)',
    );
  });

  it('le faisceau part du chemin qui mene, donc sous les deux noms', () => {
    expect(corps('.fx-reunions-fil')[0]).toMatch(
      /min\(var\(--fx-reunions-v, [\d.]+\), var\(--fx-reunions-p, [\d.]+\)\)/,
    );
  });

  it('le halo n elargit jamais la page : il est peint dans une boite qui tient sous le bord du champ', () => {
    const halo = corps('.fx-reunions-halo')[0]!;
    expect(halo).toContain('inset: -90px calc(-14px - var(--fx-reunions-bord))');
    expect(halo).not.toMatch(/translate|left:|width: \d/);
  });

  it('les deux noms sont la des le depart : au debut du temps le dessin dit deja de quoi il parle', () => {
    const [noms] = corps(".fx-reunions-mot:is([data-mot='vendre'], [data-mot='produit'])");
    expect(noms).toContain('top: var(--fx-reunions-haut)');
    expect(noms).not.toMatch(/opacity|visibility|display/);
  });

  it('le halo est rond, et plus petit pres du bord, jamais ecrase', () => {
    expect(corps('.fx-reunions-halo')[0]).toContain(
      'circle min(90px, var(--fx-reunions-large-halo)) at',
    );
  });

  it('la lumiere entre les deux chemins fond sur ses 24 derniers pixels, sous la main et a la fin', () => {
    const [plan] = corps(".fx-reunions-trace [data-plan='lumiere']");
    expect(plan).toContain('var(--fx-t1) calc(100% * var(--fx-t) - 24px)');
    expect(plan).toContain('transparent calc(100% * var(--fx-t))');
    expect(plan).toContain('mask-image: var(--fx-reunions-fond)');
  });

  it('un repere du marche est un petit rond d encre sans cerne, tous de la meme taille', () => {
    const [rond] = corps(".fx-reunions-point:not([data-point='fin-produit'])");
    expect(rond).toContain('width: 9px');
    expect(rond).toContain('background: var(--fx-t1)');
    expect(rond).not.toContain('border');
  });
});

describe('carte 3, la chaine', () => {
  it('un maillon pas encore atteint attend en encre normale, lisible dans les deux themes', () => {
    expect(corps('.fx-chaine-maillon:not([data-vu]) .fx-chaine-texte')[0]).toContain(
      'color: var(--fx-t2)',
    );
    const [encres, sols] = [jeton('t2'), jeton('sol')];
    expect(encres.length).toBe(2);
    encres.forEach((e, k) => expect(contraste(e, sols[k]!)).toBeGreaterThanOrEqual(4.5));
  });

  it('atteint, ses mots passent en encre forte sans changer de largeur : aucune ligne ne saute', () => {
    const [lu] = corps('.fx-chaine-maillon[data-vu] .fx-chaine-texte');
    expect(lu).toContain('color: var(--fx-t1)');
    expect(lu).not.toMatch(/font-weight|font-size|letter-spacing|padding/);
  });

  it('aucune boule sur la ligne : la place d un maillon n est dessinee qu en couleurs forcees', () => {
    const [noeud] = corps('.fx-chaine-maillon[data-rang] .fx-chaine-noeud');
    for (const r of ['border: 0', 'background: none', 'box-shadow: none'])
      expect(noeud).toContain(r);
    const peints = REGLES.filter(
      ([s, r]) => /fx-chaine-noeud/.test(s) && /(?:background|border|fill): (?!none|0)/.test(r),
    );
    expect(peints.map(([, r]) => /CanvasText/.test(r))).toEqual([true, true]);
    expect(corps('.fx-chaine-axe').at(-1)).toContain('z-index: 2');
  });

  it('le besoin ne brille pas comme un but atteint : aucune lueur sur la chaine, hors de la main', () => {
    const lueurs = REGLES.filter(
      ([s, r]) =>
        /fx-chaine-(?:brin|fil|voile|corps|noeud|axe|accent)/.test(s) &&
        /drop-shadow|box-shadow: (?!none)|text-shadow|radial-gradient/.test(r),
    );
    expect(lueurs.map(([s]) => s.trim())).toEqual([]);
  });

  it('deux troncons se touchent sans se recouvrir : un corps s arrete aux deux bouts de sa boite', () => {
    expect(corps('.fx-chaine-brin svg:first-child').join('')).toMatch(
      /clip-path: inset\(0 -60px(?: -0\.\d+px)?\);/,
    );
  });

  it('ce qui se perd ne se montre qu une fois le dernier maillon atteint, jamais devant la main', () => {
    expect(
      corps('.fx-chaine-maillon:not([data-vu]) > .fx-chaine-brin[data-fin]').join(''),
    ).toContain('opacity: 0');
    expect(corps('.fx-chaine-brin[data-fin]::before').join('')).toContain('display: none');
  });

  it('en couleurs forcees le fil reste entier : son encre n est jamais celle d un dessin cache', () => {
    const forcees = CSS.slice(CSS.indexOf('/* VIVANT debut */'))
      .split('@media (forced-colors: active) {')
      .slice(1)
      .map((b) => b.slice(0, b.indexOf('\n}\n')))
      .filter((b) => b.includes('fx-chaine-brin'))
      .join('');
    expect(forcees).toMatch(/\.fx-chaine-brin:not\(\[data-fin\]\) stop \{\s+stop-opacity: 1;/);
    expect(forcees).toMatch(/\.fx-chaine-voile \{\s+display: none;/);
    expect(forcees).not.toMatch(/fx-chaine-corps-de-plume|fx-chaine-brin svg/);
  });

  it('le besoin est d encre, de plus en plus foncee : le seul bleu est celui de la main', () => {
    const chaine = REGLES.filter(([s]) =>
      /fx-chaine-(?:brin|fil|voile|corps|noeud|axe|maillon|main|marque|accent)/.test(s),
    );
    expect(chaine.length).toBeGreaterThan(12);
    const bleues = chaine
      .filter(([, r]) => /--fx-bleu|--fx-remplir/.test(r))
      .map(([s]) => s.trim());
    expect(bleues.length).toBeGreaterThan(1);
    for (const s of bleues) expect(s).toMatch(/fx-chaine-(?:main|marque)/);
    // One ink for the thread and its body: the drawing says how much of it, the sheet only which.
    expect(corps('.fx-chaine-brin stop')[0]).toContain('stop-color: var(--fx-t1)');
    expect(corps('.fx-chaine-fil')[0]).toContain('fill: none');
  });

  it('la marque de la main est devant les noeuds, sa lumiere derriere', () => {
    const z = (s: string) =>
      Number(/z-index: (-?\d+)/.exec(corps(s).find((r) => r.includes('z-index'))!)![1]);
    expect(z('.fx-chaine-marque')).toBeGreaterThan(z('.fx-chaine-axe'));
    expect(z('.fx-chaine-main')).toBeLessThan(z('.fx-chaine-axe'));
  });
});

describe('carte 3, le repos de l analogie', () => {
  it('au repos la feuille dit la meme hauteur que le premier geste : aucun saut', () => {
    const dits = REGLES.flatMap(([, r]) => [
      ...r.matchAll(/var\(--fx-reunions-v, ([\d.]+)\)/g),
    ]).map((m) => Number(m[1]));
    expect(dits.length).toBe(2);
    for (const d of dits) expect(Math.abs(d - hauteurA(VENDRE, 1) / HAUTEUR)).toBeLessThan(0.0005);
  });
});

describe('carte 2, les profils fermes', () => {
  it('une ligne fermee ne garde aucune place pour sa definition ; ouverte, elle la montre', () => {
    expect(corps('.fx-profil .fx-profil-bouton > .fx-profil-dessous')[0]).toContain(
      'display: none',
    );
    expect(corps('.fx-profil[data-ouvert] .fx-profil-bouton > .fx-profil-dessous')[0]).toContain(
      'display: block',
    );
  });

  it('une signature est en encre des le repos, a 48 px ; ses bougies ont la couleur de leur sens', () => {
    const [s] = corps('.fx-profil .fx-profil-signature');
    expect(s).toContain('height: 48px');
    expect(s).toContain('stroke: var(--fx-t1)');
    expect(s).toContain('stroke-width: 2.5px');
    // The colour of a candle comes from the one rule of the language, never from here.
    expect(corps(".fx-profil-signature [data-trait='meche']")[0]).toContain('stroke: currentColor');
    expect(CSS).not.toMatch(/fx-profil-signature [^{]*\{[^}]*--fx-(hausse|baisse)/);
  });
});

describe('ce qui n est pas encore arrive ne se voit pas', () => {
  it('carte 3 : les deux chemins se decouvrent jusqu a la main', () => {
    const trace = corps('.fx-reunions-trace').at(-1);
    expect(trace).toContain('clip-path: inset(');
    expect(trace).toContain('100% - 100% * var(--fx-t)');
  });

  it('carte 5 : les bougies a venir sont cachees, des deux cotes', () => {
    const marche = corps(".fx-recul-marche:is([data-marche='avec'], [data-marche='sans'])")[0];
    expect(marche).toContain('clip-path: inset(');
    expect(marche).toContain('100% - 100% * var(--fx-recul-faits, var(--fx-t))');
  });

  it('carte 1 : la ligne de son entree est a la hauteur de la bougie ou il entre, sur les deux tailles', () => {
    const mesures = [...CSS.matchAll(/--fx-juger-stop: (\d+)px;\s+--fx-juger-entree: (\d+)px;/g)];
    expect(mesures).toHaveLength(2);
    for (const [, stop, entree] of mesures)
      expect(Math.abs(Number(entree) - (Number(stop) * ENTREE.y) / STOP)).toBeLessThan(1);
  });
});

describe('sur le papier', () => {
  it('aucune regle et aucun mot qui demande de la tenir', () => {
    const papier = CSS.slice(CSS.indexOf('/* VIVANT debut */')).split('@media print {').slice(1);
    const cache = papier.map((b) => b.slice(0, b.indexOf('display: none'))).join('');
    for (const s of ['.fx-tenue-regle', '.fx-reunions-consigne', '.fx-carte-schema-consigne'])
      expect(cache).toContain(s);
  });
});
