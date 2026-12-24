import { readFileSync } from 'node:fs';
import path from 'node:path';

import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import { COPY } from '@/lib/pedagogie/copy';
import { PRIX, rsi, trace, xDe, yRsi, type Vue } from '@/lib/pedagogie/gravure/rsi-divergence';

import { Corps, Schema, lignesJustes } from './rsi-divergence';
import { ChoixDeVue } from './vues';

/*
 * In the node environment: the page as the server writes it, the page once its script runs (`Corps` with `pret`), and
 * the buttons' wiring read on the elements. Test lines with the structure of the block, never the words of the course.
 */
const LIGNES = [
  'Surachat : au-dessus de 70 pendant 22 bougies.',
  'Divergence : deux creux du RSI, 9 puis 28.',
];
const NB = String.fromCharCode(0xa0);

const serveur = (lignes: readonly string[] = LIGNES) =>
  renderToStaticMarkup(
    <Schema
      id="rsi-divergence"
      lignes={lignes}
      texte={lignes.join('\n')}
      attributs={{}}
      carte={1}
      videoId={null}
    />,
  );
const vivant = (vue: Vue, onChoix = vi.fn()) =>
  renderToStaticMarkup(
    <Corps lignes={LIGNES} videoId={null} cle="k" pret vue={vue} onChoix={onChoix} />,
  );
const fil = (html: string, nom: string) =>
  new RegExp(`data-fil="${nom}" d="([^"]*)"`).exec(html)?.[1] ?? null;
const points = (d: string | null) =>
  [...(d ?? '').matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
const compte = (html: string, motif: RegExp) => (html.match(motif) ?? []).length;

describe('rsi-divergence : deux vues, un bouton chacune', () => {
  it('sans script (le serveur), les deux vues sont dessinées l une sous l autre, nommées, sans bouton', () => {
    const html = serveur();
    expect(compte(html, /class="fx-rsi-dessin"/g)).toBe(2);
    expect(html).toMatch(/data-vue="surachat"[\s\S]*data-vue="divergence"/);
    expect(html).not.toContain('fx-vues');
    expect(compte(html, /class="fx-rsi-nom"/g)).toBe(2);
  });

  it('le script prêt : une seule vue, et le bouton de la vue choisie le dit', () => {
    for (const vue of ['surachat', 'divergence'] as const) {
      const html = vivant(vue);
      expect(compte(html, /class="fx-rsi-dessin"/g)).toBe(1);
      expect(html).toContain(`data-vue="${vue}"`);
      expect(html).not.toContain('class="fx-rsi-nom"');
      const presses = [...html.matchAll(/data-vue-bouton="(\w+)" aria-pressed="true"/g)];
      expect(presses.map((m) => m[1])).toEqual([vue]);
      expect(compte(html, /<button type="button"[^>]*aria-pressed=/g)).toBe(2);
      expect(html).toContain(`aria-label="${COPY['schema.rsi-divergence.vues']}"`);
    }
  });

  it('chaque bouton choisit sa vue, et la surface donne la main au choix', () => {
    const onChoix = vi.fn();
    const groupe = ChoixDeVue({
      vues: ['surachat', 'divergence'] as const,
      noms: { surachat: 'S', divergence: 'D' },
      choisie: 'surachat',
      onChoix,
      libelle: 'x',
    }) as ReactElement<{ children: ReactElement<{ onClick: () => void }>[] }>;
    groupe.props.children[1]!.props.onClick();
    groupe.props.children[0]!.props.onClick();
    expect(onChoix.mock.calls).toEqual([['divergence'], ['surachat']]);
    const corps = Corps({
      lignes: LIGNES,
      videoId: null,
      cle: 'k',
      pret: true,
      vue: 'surachat',
      onChoix,
    }) as ReactElement<{ children: ReactElement<{ onChoix?: unknown }>[] }>;
    expect(corps.props.children[0]!.props.onChoix).toBe(onChoix);
  });

  it('le dessin est caché au lecteur d écran, qui lit les deux phrases du bloc, quelle que soit la vue', () => {
    for (const html of [serveur(), vivant('divergence')]) {
      expect(html).toContain('class="fx-rsi-dessin" data-vue');
      expect(compte(html, /class="fx-rsi-dessin" data-vue="\w+" aria-hidden="true"/g)).toBe(
        compte(html, /class="fx-rsi-dessin"/g),
      );
      expect(html).toContain('22 bougies');
      expect(html).toContain('9 puis 28');
    }
  });
});

describe('rsi-divergence : le RSI dessiné est celui des prix dessinés', () => {
  it('« Surachat » : le fil du RSI est le calcul de Wilder sur le fil du prix, et la bande couvre ses 22 bougies', () => {
    const html = vivant('surachat');
    const p = PRIX.surachat;
    const n = p.length;
    expect(fil(html, 'rsi')).toBe(
      trace(rsi(p).map((v, i) => (v === null ? null : [xDe(i, n), yRsi(v)]))),
    );
    expect(points(fil(html, 'prix'))).toHaveLength(n);
    const bande = /class="fx-rsi-suite" style="left:([\d.]+)%;width:([\d.]+)%"/.exec(html)!;
    expect(Number(bande[1])).toBe(xDe(19, n));
    expect(Number(bande[1]) + Number(bande[2])).toBeCloseTo(xDe(40, n), 3);
    expect(html).not.toContain('data-creux');
    expect(fil(html, 'creux-prix')).toBeNull();
    expect(html).toContain('data-forme="bande"');
  });

  it('« Divergence » : le trait des creux du prix descend, celui du RSI monte', () => {
    const html = vivant('divergence');
    const [[xa, ya], [xb, yb]] = points(fil(html, 'creux-prix')) as [number[], number[]];
    const [[xa2, ra], [xb2, rb]] = points(fil(html, 'creux-rsi')) as [number[], number[]];
    // Down the screen is a higher y: the price trait goes down, the RSI trait goes up.
    expect(yb!).toBeGreaterThan(ya!);
    expect(rb!).toBeLessThan(ra!);
    expect([xa2, xb2]).toEqual([xa, xb]);
    expect(compte(html, /data-creux="prix"/g)).toBe(2);
    expect(compte(html, /data-creux="rsi"/g)).toBe(2);
    expect(html).not.toContain('fx-rsi-suite');
    expect([...html.matchAll(/data-forme="(\w+)"/g)].map((m) => m[1])).toEqual([
      'descend',
      'monte',
    ]);
  });

  it('les lignes 70 et 30 sont à leur place, nommées par leur nombre', () => {
    const html = vivant('surachat');
    const niveaux = [
      ...html.matchAll(
        /class="fx-rsi-niveau" style="top:([\d.]+)%"><span class="fx-rsi-echelle">(\d+)</g,
      ),
    ];
    expect(niveaux.map((m) => [Number(m[2]), Number(m[1])])).toEqual([
      [70, yRsi(70)],
      [30, yRsi(30)],
    ]);
  });
});

describe('rsi-divergence : le bloc dit ce que le dessin dessine', () => {
  it.each([
    ['un autre nombre de bougies', [LIGNES[0]!.replace('22', '21'), LIGNES[1]!]],
    ['les creux inversés', [LIGNES[0]!, LIGNES[1]!.replace('9 puis 28', '28 puis 9')]],
    ['une vue mal nommée', [LIGNES[0]!.replace('Surachat', 'Survente'), LIGNES[1]!]],
    ['une ligne de moins', [LIGNES[0]!]],
    ['les lignes dans l autre ordre', [LIGNES[1]!, LIGNES[0]!]],
    ['un nombre de trop', [LIGNES[0]!, `${LIGNES[1]!} Et 3.`]],
  ])('%s : le dessin se met de côté', (_, lignes) => {
    expect(lignesJustes(lignes)).toBe(false);
    const html = serveur(lignes);
    expect(html).toContain('data-stub');
    expect(html).not.toContain('fx-rsi-dessin');
  });

  it('les lignes justes passent', () => {
    expect(lignesJustes(LIGNES)).toBe(true);
    expect(serveur()).not.toContain('data-stub');
  });
});

describe('rsi-divergence : ses mots et sa feuille', () => {
  it('aucun argent, aucune promesse, aucun nom de paire ; une espace insécable avant les deux-points', () => {
    const textes = Object.entries(COPY)
      .filter(([cle]) => cle.startsWith('schema.rsi-divergence.'))
      .map(([, v]) => v);
    expect(textes.length).toBeGreaterThanOrEqual(9);
    expect(textes.join(' ')).not.toMatch(
      /€|\$|dollar|euro|garanti|gagn|achète|vends|EURUSD|XAU|signal/iu,
    );
    expect(textes.filter((t) => / :/u.test(t))).toEqual([]);
    expect(COPY['schema.rsi-divergence.legende.prix']).toContain(`${NB}:`);
  });

  it('la feuille : ni masque, ni couleur mêlée, ni pointillé, aucun texte sous 14 px, couleurs forcées prévues', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    const debut = css.indexOf('/* RSI DIVERGENCE debut');
    const fin = css.indexOf('/* RSI DIVERGENCE fin */');
    expect(debut).toBeGreaterThan(0);
    expect(fin).toBeLessThan(css.indexOf('/* MODULES 2 A 5 fin */'));
    const feuille = css.slice(debut, fin).replace(/\/\*[\s\S]*?\*\//gu, '');
    expect(feuille).not.toMatch(/mask|color-mix|calc\(|dashed|dotted/u);
    const tailles = [...feuille.matchAll(/font-size:\s*(\d+)px/gu)].map((m) => Number(m[1]));
    expect(tailles.length).toBeGreaterThanOrEqual(3);
    expect(tailles.filter((t) => t < 14)).toEqual([]);
    for (const regle of feuille.split('}').filter((r) => /font-size:\s*14px/u.test(r)))
      expect(regle).toMatch(/letter-spacing:\s*0;/u);
    expect(feuille).toContain('@media (forced-colors: active)');
    expect(feuille).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(|red\b/iu);
  });
});
