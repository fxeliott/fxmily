import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Browser, type Page } from '@playwright/test';
import react from '@vitejs/plugin-react';
import { build } from 'vite';

/**
 * Every schema that moves must show its FINAL drawing at
 * rest. Judged on the render, in Chromium, not on the text of the sheet; but on a page built here by hand, not on the
 * card page a member sees.
 *
 * What it judges. Each of the eight schemas named by the fixture page, mounted alone (`createRoot`, client render
 * only) in a page written here: `html.dark`, a body painted #0b0b0f, a `main[data-formation]` (720 px at most, 16 px
 * padding) and, for `analogie-carte-3` only, ONE rebuilt ancestor, `aside.fx-analogie`; the seven others sit in a plain
 * `div` right under `main`. ONE sheet: the real `formation.css`, read at run time and injected (`addStyleTag`), plus
 * one rule that hides the "Rejouer" foot in both states (it exists only where motion may play, measured r3; it is
 * not the drawing). Two widths, 390 (height 844) and 1440 (height 900), scale 1, dark scheme, a desktop pointer. The
 * drawing sits below the fold, after a 1300 px spacer (checked: never entered). At rest (motion allowed), its capture must equal,
 * pixel for pixel, its capture under reduced motion: a waiting state that applies on THIS page (written in
 * `formation.css` or in the schema's TSX: any property, prefix, `@starting-style`, inline style) shows as differing
 * pixels. Before each capture, no animation or transition may still be running or waiting in its delay
 * (`document.getAnimations()`): one still running when the 4 s wait ends fails the test. The reduced capture carries
 * an ink floor PER SCHEMA: the ink of its whole box (text, surface and drawing together).
 *
 * What it does not judge: any other sheet (a CSS file imported by a schema is
 * dropped by the bundle, which keeps the JS chunk only), `globals.css`, Tailwind and its utility classes, the real
 * ancestors and containers of a card (`.fx-carte-corps`, the card page and its layout), the 640-1023 px band,
 * `(hover: none)` (Playwright's mobile emulation does not switch it in Chromium), an animation still running at the
 * moment of the capture when it started after the wait (a script timer, a later state), the server render then
 * hydration, WebKit and Firefox, and the ink of the drawing alone: a drawing emptied in both states passes while the
 * text and surface of its schema stay above the floor (both drawings of `placement-ou-trading`). The eight names are
 * written by hand (fixture page and `PLANCHER`): a schema that moves, added to the app without them, is judged by
 * nothing.
 */
const WEB = path.resolve(import.meta.dirname, '..', '..');
const LARGEURS = [390, 1440] as const;
type Largeur = (typeof LARGEURS)[number];
const HAUTEUR: Record<Largeur, number> = { 390: 844, 1440: 900 };

/**
 * Ink of each schema under reduced motion: the share (%) of the pixels of its whole box (text, surface and drawing
 * together, not the drawing alone) farther than 40 (on one channel) from its ground, its commonest colour (the page,
 * or the surface the schema paints). Floor = HALF of what Playwright's Chromium measured on this page
 * (Windows, fallback fonts): a margin for the fonts of another machine, never measured elsewhere. What falls under it:
 * the whole trace of the analogy hidden in both states (2.74 against 3.35 at 390). What stays above
 * it: one of the analogy's two curves hidden (5.62), both drawings of `placement-ou-trading` hidden (2.93 against 2.34).
 */
const PLANCHER: Record<string, Record<Largeur, number>> = {
  // measured (390 | 1440): 6.70 | 3.56, 6.33 | 3.57, 4.53 | 3.71, 6.14 | 2.81, 6.07 | 4.23, 4.69 | 4.05, 7.02 | 4.32
  // Measured again with its curves of light: 14.32 | 12.05.
  'analogie-carte-3': { 390: 7.16, 1440: 6.02 },
  // Measured again with their lights: 10.31 | 6.48, 14.2 | 10.6, 11.4 | 8.2.
  'ce-qui-peut-partir': { 390: 5.15, 1440: 3.24 },
  'celui-qui-a-analyse-et-toi': { 390: 7.1, 1440: 5.3 },
  'cinq-profils': { 390: 2.15, 1440: 1.17 },
  'deux-facons-de-juger-une-perte': { 390: 5.7, 1440: 4.1 },
  // Measured with its line of light: 11.93 at 390, 6.58 at 1440.
  'la-chaine-du-besoin': { 390: 5.96, 1440: 3.29 },
  'placement-ou-trading': { 390: 9.95, 1440: 8.24 },
  'quatre-cases': { 390: 3.51, 1440: 2.16 },
};

type Dessins = { monter: (nom: string, ou: Element | null) => void; noms: () => string[] };

let script = '';
let feuille = '';

test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'rendu mesure dans Chromium (projet chromium de la CI)',
);

test.beforeAll(async () => {
  const sortie = await build({
    configFile: false,
    root: WEB,
    logLevel: 'error',
    mode: 'production',
    plugins: [react()],
    resolve: { alias: { '@': path.join(WEB, 'src') } },
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    build: {
      write: false,
      minify: false,
      copyPublicDir: false,
      lib: {
        entry: path.join(WEB, 'tests/e2e/fixtures/dessins-au-repos.tsx'),
        formats: ['iife'],
        name: 'Dessins',
      },
    },
  });
  const lots = (Array.isArray(sortie) ? sortie : [sortie]) as unknown as {
    output: { type: string; code?: string }[];
  }[];
  script = lots.flatMap((l) => l.output).find((o) => o.type === 'chunk')?.code ?? '';
  feuille = readFileSync(path.join(WEB, 'src/app/(pedagogie)/formation.css'), 'utf8');
  expect(script.length).toBeGreaterThan(1000);
  expect(feuille.length).toBeGreaterThan(1000);
});

/** One drawing, below the fold (never entered), settled; returns its PNG. */
async function capturer(
  browser: Browser,
  nom: string,
  largeur: Largeur,
  mouvement: 'reduce' | 'no-preference',
): Promise<Buffer> {
  const ctx = await browser.newContext({
    viewport: { width: largeur, height: HAUTEUR[largeur] },
    deviceScaleFactor: 1,
    reducedMotion: mouvement,
    colorScheme: 'dark',
  });
  try {
    const p = await ctx.newPage();
    const erreurs: string[] = [];
    p.on('pageerror', (e) => erreurs.push(e.message));
    const place =
      nom === 'analogie-carte-3'
        ? '<aside class="fx-analogie"><p>Texte fictif.</p><div id="d"></div></aside>'
        : '<div id="d"></div>';
    await p.setContent(
      `<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#0b0b0f"><main data-formation style="max-width:720px;margin:0 auto;padding:16px"><div style="height:1300px"></div>${place}<div style="height:1300px"></div></main></body></html>`,
    );
    await p.addStyleTag({ content: feuille });
    await p.addStyleTag({ content: '[data-rejouer] { display: none !important; }' });
    await p.addScriptTag({ content: script });
    await p.evaluate(
      (n) =>
        (window as unknown as { Dessins: Dessins }).Dessins.monter(n, document.getElementById('d')),
      nom,
    );
    await p.evaluate(() => document.fonts.ready.then(() => undefined));
    // A drawing at rest has nothing running: an animation or transition still running (or waiting in its delay) when
    // the 4 s wait ends fails the test, never captured as it is. Not checked again at the capture.
    await p.waitForFunction(
      () =>
        Boolean(document.getElementById('d')?.firstElementChild) &&
        document.getAnimations().every((a) => a.playState !== 'running'),
      null,
      { timeout: 4000 },
    );
    await p.waitForTimeout(200);
    const boite = await p.evaluate(() => {
      const r = document.getElementById('d')!.getBoundingClientRect();
      return {
        x: r.x + scrollX,
        y: r.y + scrollY,
        width: Math.max(1, r.width),
        height: Math.max(1, r.height),
        vu: r.top < innerHeight,
      };
    });
    expect(boite.vu, 'le dessin ne doit jamais etre entre dans l ecran').toBe(false);
    const { vu: _vu, ...clip } = boite;
    const png = await p.screenshot({ fullPage: true, clip });
    expect(erreurs, 'erreurs de la page').toEqual([]);
    return png;
  } finally {
    await ctx.close();
  }
}

/** Decodes both PNGs in the page: their sizes, the pixels that differ, the ink of each. */
function mesurer(p: Page, repos: Buffer, reduit: Buffer) {
  return p.evaluate(
    async ({ a, b }) => {
      const lire = async (src: string) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = img.width;
        cv.height = img.height;
        const g = cv.getContext('2d')!;
        g.drawImage(img, 0, 0);
        return {
          taille: `${img.width}x${img.height}`,
          d: g.getImageData(0, 0, img.width, img.height).data,
        };
      };
      // The ground is the commonest colour (the page, or the drawing's own surface), never one corner pixel.
      const encre = (d: Uint8ClampedArray) => {
        const vus = new Map<number, number>();
        for (let i = 0; i < d.length; i += 4) {
          const c = (d[i]! << 16) | (d[i + 1]! << 8) | d[i + 2]!;
          vus.set(c, (vus.get(c) ?? 0) + 1);
        }
        let fond = 0;
        let max = 0;
        for (const [c, n] of vus)
          if (n > max) {
            max = n;
            fond = c;
          }
        const [r, g, b] = [(fond >> 16) & 255, (fond >> 8) & 255, fond & 255];
        let n = 0;
        for (let i = 0; i < d.length; i += 4)
          if (Math.max(Math.abs(d[i]! - r), Math.abs(d[i + 1]! - g), Math.abs(d[i + 2]! - b)) > 40)
            n++;
        return Math.round((n / (d.length / 4)) * 10000) / 100;
      };
      const [x, y] = [await lire(a), await lire(b)];
      let ecarts = -1;
      if (x.taille === y.taille) {
        ecarts = 0;
        for (let i = 0; i < x.d.length; i += 4)
          if (
            x.d[i] !== y.d[i] ||
            x.d[i + 1] !== y.d[i + 1] ||
            x.d[i + 2] !== y.d[i + 2] ||
            x.d[i + 3] !== y.d[i + 3]
          )
            ecarts++;
      }
      return {
        tailles: [x.taille, y.taille],
        ecarts,
        encreRepos: encre(x.d),
        encreReduit: encre(y.d),
      };
    },
    {
      a: `data:image/png;base64,${repos.toString('base64')}`,
      b: `data:image/png;base64,${reduit.toString('base64')}`,
    },
  );
}

test('les huit dessins qui bougent ont chacun leur plancher', async ({ page }) => {
  await page.setContent('<!doctype html><html><body></body></html>');
  await page.addScriptTag({ content: script });
  const noms = await page.evaluate(() =>
    (window as unknown as { Dessins: Dessins }).Dessins.noms(),
  );
  expect(noms.sort()).toEqual(Object.keys(PLANCHER).sort());
});

for (const nom of Object.keys(PLANCHER)) {
  for (const largeur of LARGEURS) {
    test(`${nom} a ${largeur} px : au repos, le dessin du mouvement reduit au pixel, et jamais vide`, async ({
      browser,
      page,
    }) => {
      const repos = await capturer(browser, nom, largeur, 'no-preference');
      const reduit = await capturer(browser, nom, largeur, 'reduce');
      await page.setContent('<!doctype html><html><body></body></html>');
      const m = await mesurer(page, repos, reduit);
      process.stdout.write(`MESURE ${nom} ${largeur} ${JSON.stringify(m)}\n`);
      expect(m.tailles[0], 'taille au repos | reduit').toBe(m.tailles[1]);
      expect(m.ecarts, 'pixels du repos qui different du mouvement reduit').toBe(0);
      expect(
        m.encreReduit,
        `encre du dessin final, plancher ${PLANCHER[nom]![largeur]} %`,
      ).toBeGreaterThanOrEqual(PLANCHER[nom]![largeur]);
    });
  }
}
