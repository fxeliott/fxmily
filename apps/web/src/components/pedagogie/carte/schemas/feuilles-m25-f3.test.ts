import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/** Four drawings of modules 3 to 5: what their sheet alone decides. Each rule is read in its context, comments aside. */
const CSS = readFileSync(
  path.resolve(import.meta.dirname, '..', '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
  'utf8',
).replace(/\/\*[^]*?\*\//g, '');

function regles(): { selecteur: string; corps: string; contexte: string }[] {
  const out: { selecteur: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < CSS.length; i++) {
    if (CSS[i] !== '{' && CSS[i] !== '}') continue;
    const texte = CSS.slice(debut, i).trim().replace(/\s+/g, ' ');
    if (CSS[i] === '{') ouvertes.push(texte);
    else {
      const selecteur = ouvertes.pop() ?? '';
      if (!selecteur.startsWith('@'))
        out.push({ selecteur, corps: texte, contexte: ouvertes.join(' ') });
    }
    debut = i + 1;
  }
  return out;
}
const TOUTES = regles();
/** What the rules whose selector holds these words say, in this context ('' : outside of any). */
const dit = (mots: string, contexte = '') =>
  TOUTES.filter(
    (r) =>
      r.selecteur.includes(mots) &&
      (contexte === '' ? r.contexte === '' : r.contexte.includes(contexte)),
  )
    .map((r) => r.corps)
    .join(' ');
const FORCEES = 'forced-colors: active';

describe('la route des pommes, sa feuille', () => {
  it('une zone est en encre, sans bord, et ne se renforce que par le passage du prix', () => {
    expect(dit('.fx-pommes-zone')).not.toMatch(/fx-bleu|border/);
    expect(dit(".fx-pommes-zone[data-zone='a']")).toMatch(/var\(--fx-pommes-a, 0\)/);
    expect(dit(".fx-pommes-zone[data-zone='b']")).toMatch(/var\(--fx-pommes-b, 0\)/);
  });

  it('la route devant la main s eteint a la fin ; la seconde fond avant d arriver', () => {
    expect(dit("[data-route='devant']")).toMatch(
      /opacity: calc\([0-9.]+ \* clamp\(0, \(1 - var\(--fx-t\)\) \* 7, 1\)\)/,
    );
    for (const sorte of ['devant', 'toute'])
      expect(dit(`[data-route='${sorte}']`)).toMatch(
        /[^-]mask-image: linear-gradient\([^;]*transparent 99%/,
      );
  });

  it('en couleurs forcees les zones, la route et ses points restent', () => {
    expect(dit('.fx-pommes-zone', FORCEES)).toMatch(/border-block: 1px solid GrayText/);
    expect(dit('.fx-pommes-route path', FORCEES)).toMatch(/stroke: CanvasText/);
    expect(dit('.fx-pommes-point', FORCEES)).toMatch(/background: CanvasText/);
  });
});

describe('le chemin d un retrait, sa feuille', () => {
  const C = ".fx-pf-scene[data-scene='chemin'] ";

  it('la marge est plus fine apres la demande, et pas une masse', () => {
    const vif = /stop-opacity: ([0-9.]+)/.exec(dit(`${C}[data-arret='vif']`))!;
    expect(Number(vif[1])).toBeLessThan(0.2);
    const part =
      /color-mix\(in srgb, var\(--fx-t1\) (\d+)%, transparent\) calc\( ?var\(--fx-pf-cycle\)/.exec(
        dit(`${C}.fx-pf-lumiere`),
      );
    expect(Number(part![1])).toBeLessThan(65);
  });

  it('le compte a venir et la porte ont leur place dans cette feuille meme', () => {
    expect(dit(`${C}:is(.fx-pf-avenir, .fx-pf-battants)`)).toMatch(/position: absolute; inset: 0;/);
    expect(dit(`${C}[data-trait='avenir']`)).toMatch(/fill: none; stroke: /);
  });

  it('ce que la societe tient est en encre : la porte, et le brin qu elle garde', () => {
    for (const a of ['battant', 'garde', 'garde-parti'])
      expect([a, dit(`${C}[data-arret='${a}']`).includes('stop-color: var(--fx-t1)')]).toEqual([
        a,
        true,
      ]);
  });

  it('le point pose vient comme celui des autres dessins : le chemin n a pas sa propre regle', () => {
    expect(dit(`${C}.fx-pf-decide`)).toBe('');
  });

  it('sur le papier la marge garde son seul fondu, sans mur', () => {
    expect(dit(`${C}.fx-pf-lumiere`, 'print')).toBe('--fx-pf-fond: var(--fx-pf-bords);');
  });

  it('le faisceau est parti quand le dernier mot vient a sa place', () => {
    expect(dit(`${C}.fx-main-fil`)).toMatch(
      /opacity: clamp\(0, \(0\.93 - var\(--fx-t\)\) \* 14, 1\)/,
    );
  });

  it('en couleurs forcees les brins, la porte et le compte a venir restent', () => {
    expect(dit(".fx-pf-ruban [data-trait='brin']", FORCEES)).toMatch(/stroke: Highlight/);
    expect(dit(".fx-pf-battants [data-trait='battant']", FORCEES)).toMatch(/stroke: CanvasText/);
    expect(dit(`${C}[data-trait='avenir']`, FORCEES)).toMatch(/stroke: GrayText/);
  });
});

describe('le terrain puis la strategie, sa feuille', () => {
  it('le marche a lire est un fil de deux pixels au plus, qui se defait sous la main', () => {
    const large = /stroke-width: ([0-9.]+)px/.exec(dit('.fx-terrain-flou path'))!;
    expect(Number(large[1])).toBeLessThanOrEqual(2);
    expect(dit('.fx-terrain-flou')).toMatch(
      /[^-]mask-image: linear-gradient\( ?90deg, transparent calc\(var\(--fx-main-x\)/,
    );
  });

  it('les deux bouts sont entiers sans script, leur rond a une seule taille', () => {
    expect(dit(':is(.fx-terrain-bout, .fx-terrain-lumiere)')).toMatch(
      /opacity: var\(--fx-terrain-bout, 1\)/,
    );
    for (const b of ['position', 'aucune'])
      for (const ou of ['', FORCEES])
        expect(dit(`[data-bout='${b}'] .fx-terrain-rond`, ou)).toBe('');
  });

  it('le faisceau monte avant d arriver aux mots', () => {
    expect(dit('.fx-terrain-dessin .fx-main-fil')).toMatch(
      /bottom: calc\(-10px \+ 46% \* var\(--fx-terrain-monte, 0\)\)/,
    );
  });
});

describe('la baisse a mesurer, sa feuille', () => {
  const encre = (corps: string) =>
    Number(/background: color-mix\(in srgb, var\(--fx-t1\) (\d+)%, transparent\)/.exec(corps)![1]);

  it('un trait est fin, d une epaisseur entiere, plus pale que les bougies, et se compte encore', () => {
    const trait = dit('.fx-mesurer-echelle > span');
    expect(trait).toMatch(/height: 2px; margin-top: -1px;/);
    expect(encre(trait)).toBeGreaterThanOrEqual(50);
    expect(encre(trait)).toBeLessThanOrEqual(60);
    expect(encre(dit('.fx-mesurer-echelle > [data-long]'))).toBeLessThanOrEqual(80);
  });

  it('l echelle lue ne s allume que sous la main, autour de son niveau', () => {
    const lue = dit('.fx-mesurer-lue');
    expect(lue).toMatch(/opacity: var\(--fx-main-tenu\)/);
    expect(lue).toMatch(
      /[^-]mask-image: radial-gradient\( ?circle 44px at 100% var\(--fx-main-y, 50%\)/,
    );
    expect(dit(".fx-mesurer-echelle[data-echelle='lue']", 'print')).toBe('display: none;');
    expect(dit(".fx-mesurer-echelle[data-echelle='lue']", FORCEES)).toBe('display: none;');
  });

  it('la lecture est un fil droit, un rond a son bout, et rien ne reste au repos', () => {
    expect(dit('.fx-mesurer-lecture::after')).toMatch(
      /border-radius: 50%; background: var\(--fx-bleu\)/,
    );
    expect(dit('.fx-mesurer-lecture')).toMatch(/opacity: var\(--fx-main-tenu\)/);
  });
});
