import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

/** The sheet of the four prop firm drawings (module 3): what a jsdom render never sees. */
const CSS = readFileSync(path.join(import.meta.dirname, 'formation.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);

function reglesDe(texte: string): { prelude: string; corps: string; contexte: string }[] {
  const out: { prelude: string; corps: string; contexte: string }[] = [];
  const ouvertes: string[] = [];
  let debut = 0;
  for (let i = 0; i < texte.length; i++) {
    if (texte[i] === '{') {
      ouvertes.push(texte.slice(debut, i).trim().replace(/\s+/g, ' '));
      debut = i + 1;
    } else if (texte[i] === '}') {
      const prelude = ouvertes.pop() ?? '';
      if (!prelude.startsWith('@'))
        out.push({ prelude, corps: texte.slice(debut, i), contexte: ouvertes.join(' | ') });
      debut = i + 1;
    }
  }
  return out;
}

const REGLES = reglesDe(CSS).filter((r) => r.prelude.includes('fx-pf-'));
const corps = (prelude: string, contexte = '') =>
  REGLES.filter((r) => r.prelude === prelude && r.contexte.includes(contexte))
    .map((r) => r.corps)
    .join('\n');

const FILS =
  "[data-formation] .fx-pf-marche::after, [data-formation] .fx-pf-marche[data-etape='epreuve']::before";

describe('les quatre dessins des prop firms, leur feuille', () => {
  it('sur le papier leurs fonds sont imprimes', () => {
    const scene = corps('[data-formation] .fx-pf-scene');
    expect(scene).toMatch(/(?<!-)print-color-adjust: exact;/);
    expect(scene).toMatch(/-webkit-print-color-adjust: exact;/);
  });

  it('la lumiere de la main n est plus peinte sur son rond', () => {
    expect(corps('[data-formation] .fx-pf-scene')).toMatch(/isolation: isolate;/);
    expect(corps('[data-formation] .fx-pf-scene .fx-main-halo')).toMatch(/z-index: -1;/);
  });

  it('aucun flou, aucune animation gardee, ni barre, ni nappe, ni trainee', () => {
    const tout = REGLES.map((r) => `${r.prelude}{${r.corps}}`).join('\n');
    expect(tout).not.toMatch(/blur\(|will-change/);
    expect(tout).not.toMatch(/fx-pf-(barre|masse|fuite|tete-ruban)/);
  });

  it('les deux fils d une marche ont la meme encre : ni l objectif ni la limite n est promis', () => {
    const fils = REGLES.filter(
      (r) => /fx-pf-marche(\[[^\]]+\])?::/.test(r.prelude) && /background/.test(r.corps),
    );
    expect(fils.map((r) => [r.prelude, r.contexte])).toEqual([
      [FILS, ''],
      [FILS, '@media (forced-colors: active)'],
    ]);
  });

  it('un couloir s allume quand la main y est, et s eteint a son objectif', () => {
    const force = REGLES.filter((r) => /--fx-pf-force:/.test(r.corps));
    expect(force.length).toBe(1);
    expect(force[0]!.corps).toMatch(/\(var\(--fx-t\) - var\(--fx-pf-nait\)\) \* 16 \+ 1/);
    expect(force[0]!.corps).toMatch(/\(var\(--fx-pf-passe\) - var\(--fx-t\)\) \* 16 \+ 1/);
    expect(corps(FILS)).toMatch(/var\(--fx-pf-force\)/);
  });

  /** The arguments of each color-mix() of a value, the inner ones too. */
  const melanges = (v: string) => {
    const out: string[] = [];
    for (let i = v.indexOf('color-mix('); i >= 0; i = v.indexOf('color-mix(', i + 1)) {
      let fin = i + 9;
      for (let d = 0; fin < v.length; fin++) {
        d += v[fin] === '(' ? 1 : v[fin] === ')' ? -1 : 0;
        if (d === 0) break;
      }
      out.push(v.slice(i + 10, fin));
    }
    return out;
  };
  /** Its own share is computed: a calc() outside the colours it mixes. */
  const calcule = (m: string) =>
    melanges(m)
      .reduce((reste, dedans) => reste.replace(`color-mix(${dedans})`, ''), m)
      .includes('calc(');
  const imbriques = (css: string) => {
    const valeurs = [...css.matchAll(/([\w-]+)\s*:\s*([^;{}]*color-mix\([^;{}]*)/g)];
    const teintes = valeurs
      .filter(([, nom, v]) => nom!.startsWith('--') && melanges(v!).some(calcule))
      .map(([, nom]) => `var(${nom}`);
    return valeurs
      .filter(([, , v]) =>
        melanges(v!).some((m) => melanges(m).some(calcule) || teintes.some((t) => m.includes(t))),
      )
      .map(([, nom, v]) => `${nom}: ${v!.replace(/\s+/g, ' ')}`);
  };

  it('aucun melange calcule dans un autre melange : WebKit en meurt au passage de carte', () => {
    const feuilles = readdirSync(import.meta.dirname, { recursive: true, encoding: 'utf8' });
    for (const f of feuilles.filter((x) => x.endsWith('.css')))
      expect(
        imbriques(
          readFileSync(path.join(import.meta.dirname, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''),
        ),
        f,
      ).toEqual([]);
    // The rule that killed it, as it was, then written in one piece: the guard sees both.
    const teinte = 'color-mix(in srgb, red calc(var(--b) * 100%), blue)';
    const perle = (c: string, part = 'calc(var(--a) * 100%)') =>
      `background: color-mix(in srgb, ${c} ${part}, grey);`;
    expect(imbriques(`x { --teinte: ${teinte}; ${perle('var(--teinte)')} }`)).toHaveLength(1);
    expect(imbriques(`x { ${perle(teinte)} }`)).toHaveLength(1);
    expect(imbriques(`x { --teinte: ${teinte}; ${perle('var(--teinte)', '9%')} }`)).toHaveLength(1);
    expect(imbriques(`x { ${perle('color-mix(in srgb, red 46%, blue)')} }`)).toEqual([]);
  });

  it('un jour n a pas de tige, et une seule perle', () => {
    expect(REGLES.filter((r) => /fx-pf-jour[^,]*::before/.test(r.prelude))).toEqual([]);
    expect(corps('[data-formation] .fx-pf-jour::after')).toMatch(/border-radius: 50%;/);
  });

  it('en couleurs forcees un jour n est plein qu entre les deux fils', () => {
    const force = REGLES.filter(
      (r) => r.contexte.includes('forced-colors') && r.prelude.includes('fx-pf-jour'),
    );
    expect(force.map((r) => r.prelude)).toEqual([
      '[data-formation] .fx-pf-jour',
      '[data-formation] .fx-pf-jour::after',
    ]);
    expect(force[1]!.corps).toMatch(/Highlight calc\(var\(--fx-pf-compte\) \* 100%\), Canvas\)/);
  });

  it('en couleurs forcees la base, la limite, les fils et les marches restent', () => {
    for (const p of [
      "[data-formation] .fx-pf-niveau:is([data-niveau='base'], [data-niveau='limite'])",
      "[data-formation] .fx-pf-niveau:is([data-niveau='plafond'], [data-niveau='seuil'])",
      '[data-formation] .fx-pf-marche::after',
      '[data-formation] .fx-pf-cloture',
    ]) {
      const force = REGLES.filter(
        (r) =>
          r.contexte.includes('forced-colors') && r.prelude.split(', [data-formation]')[0] === p,
      );
      expect(force.map((r) => /background: CanvasText;/.test(r.corps))).toEqual([true]);
    }
  });

  it('un jour ne compte qu entre le seuil et le plafond, qui suit la main', () => {
    expect(corps('[data-formation] .fx-pf-jour[data-profitable]')).toMatch(
      /--fx-pf-compte: clamp\(0, calc\(\(var\(--fx-pf-haut\) - var\(--fx-pf-r\)\) \* 8 \+ 0\.5\), 1\);/,
    );
    expect(corps("[data-formation] .fx-pf-niveau[data-niveau='plafond']")).toMatch(
      /translateY\(calc\(var\(--fx-pf-haut\) \* var\(--fx-pf-u\) \* -1\)\)/,
    );
    expect(corps('[data-formation] .fx-pf-jour')).toMatch(
      /transform: translateY\(calc\(var\(--fx-pf-r\) \* var\(--fx-pf-u\) \* var\(--fx-pf-part\) \* -1\)\);/,
    );
  });

  it('les jours passes sans trade palissent jusqu au dernier, qui ne se ferme qu a la fin', () => {
    expect(corps("[data-formation] .fx-pf-scene[data-scene='calendrier']")).toMatch(
      /--fx-pf-vie: [^;]*var\(--fx-pf-dernier\)/,
    );
    expect(corps('[data-formation] .fx-pf-rang')).toMatch(/var\(--fx-t1\) var\(--fx-pf-vie\)/);
    expect(corps('[data-formation] .fx-pf-cloture')).toMatch(
      /--fx-pf-ferme: clamp\(0, calc\(\(var\(--fx-t\) - 1\) \* var\(--fx-pf-jours\) \+ 1\), 1\);/,
    );
  });

  /** How many pixels a share of the time is, on a field this wide: the hand has 92 % of it. */
  const pixels = (part: number, champ: number) => part * 0.92 * champ;
  const nombre = (nom: string, prelude: string, large: boolean) =>
    Number(
      new RegExp(`${nom}: ([\\d.]+);`).exec(
        REGLES.filter(
          (r) => r.prelude === prelude && r.contexte.includes('min-width: 640px') === large,
        )
          .map((r) => r.corps)
          .join('\n'),
      )?.[1],
    );

  it('un point pose attend que la main soit 14 px plus loin', () => {
    const siennes = REGLES.filter(
      (r) => r.prelude.includes('fx-pf-decide') && /opacity/.test(r.corps),
    );
    expect(siennes.map((r) => r.prelude)).toEqual(['[data-formation] .fx-pf-decide']);
    expect(siennes[0]!.corps).toMatch(
      /clamp\(0, calc\(\(var\(--fx-t\) - var\(--fx-pf-des\) - var\(--fx-pf-ecart\)\) \* 50\), 1\);/,
    );
    const ecart = (large: boolean) =>
      nombre('--fx-pf-ecart', '[data-formation] .fx-pf-scene', large);
    expect(pixels(ecart(false), 350)).toBeGreaterThan(14);
    expect(pixels(ecart(true), 640)).toBeGreaterThan(14);
  });

  it('une perle et le rond de la main ne se touchent pas : 14 px avant, 14 px apres', () => {
    const jour = corps('[data-formation] .fx-pf-jour').replace(/\s+/g, ' ');
    expect(jour).toMatch(
      /--fx-pf-pres: calc\(var\(--fx-t\) \* var\(--fx-pf-jours\) - var\(--fx-pf-j\)\);/,
    );
    expect(jour).toMatch(
      /opacity: clamp\( ?0, calc\(\(max\(var\(--fx-pf-pres\), -1 \* var\(--fx-pf-pres\)\) - var\(--fx-pf-cache\)\) \* 3\), 1 ?\);/,
    );
    const cache = (large: boolean) =>
      nombre('--fx-pf-cache', "[data-formation] .fx-pf-scene[data-scene='calendrier']", large);
    expect(pixels(cache(false) / 30, 350)).toBeGreaterThan(14);
    expect(pixels(cache(true) / 30, 640)).toBeGreaterThan(14);
  });

  it('les brins du retrait sont fins, et s arretent avant leur nom, qui est au bout', () => {
    const brin = REGLES.filter(
      (r) => r.prelude === "[data-formation] .fx-pf-ruban [data-trait='brin']" && !r.contexte,
    );
    expect(brin.map((r) => /stroke-width: 1px;/.test(r.corps))).toEqual([true]);
    const ruban = corps('[data-formation] .fx-pf-ruban');
    expect(ruban).toMatch(
      /--fx-pf-lie: min\(var\(--fx-main-x\), 100% - var\(--fx-pf-de\) - var\(--fx-pf-nom, 60px\)\);/,
    );
    expect(ruban).toMatch(/transparent var\(--fx-pf-lie\)/);
    expect(corps("[data-formation] .fx-pf-mot[data-mot='part']")).toMatch(
      /transform: translate\(-100%, -50%\);/,
    );
  });

  it('la lumiere de la marge vient aussi lentement qu elle s en va : aucun bord debout', () => {
    const bords = /--fx-pf-bords:([^;]*);/.exec(
      corps("[data-formation] .fx-pf-scene[data-scene='base'] .fx-pf-lumiere"),
    )![1]!;
    // How much of it is there, and how far from the photo to the place where it is whole (72 %).
    const pas = [...bords.matchAll(/var\(--fx-t1\) (\d+)%, transparent\) calc\(([\d.]+) \*/g)].map(
      (x) => [1 - Number(x[2]), Number(x[1]) / 100] as const,
    );
    expect(pas.length).toBe(4);
    expect(bords).toMatch(/var\(--fx-t1\) 72% 76%/);
    let avant = [0, 0] as readonly [number, number];
    for (const [f, part] of [...pas, [1, 1] as const]) {
      expect((part - avant[1]) / (f - avant[0])).toBeLessThan(1.5);
      avant = [f, part];
    }
    expect(pas[0]![1] / pas[0]![0]).toBeLessThan(0.5);
  });

  it('la marge d un dessin n est ecrite qu une fois : dans son composant', () => {
    for (const r of REGLES) expect(r.corps).not.toMatch(/--fx-pf-de:/);
  });
});
