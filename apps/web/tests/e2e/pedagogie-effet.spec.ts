import { expect, test, type Page } from '@playwright/test';

import {
  CHROMIUM_ARGS,
  MUTANTS,
  PERMIS,
  SEUILS,
  TEMOIN_DEGRADE,
  TEMOIN_PERMIS,
  ancetres,
  cacherPermis,
  classer,
  mesurer,
  montrerPermis,
  plusPetitTexte,
  poserMutant,
} from './pedagogie/effet-pixels.mjs';

/**
 * The effect measure of the course (`pedagogie/effet-pixels.mjs`) judged on pages written here: its thresholds, its
 * witnesses (candles and a course image hidden, two of his blues blended the short way, his blue and the greys) and its
 * mutants, one per writing the colour guards of `formation.css` do not read, plus two more writings it found open.
 * Each mutant must leave at least one stain, posed
 * by the same `poserMutant` the bench uses inside the real screens. Runs in both projects of the config (Chromium, and
 * WebKit through the iPhone project) at scale 1 and without the mobile layout, so that one pixel of the capture is one
 * CSS pixel; Chromium without its coloured text smoothing (see the module). The REAL screens of the module are judged
 * by the bench's walk, which imports the same file; this spec proves that the measure sees what it claims to see.
 */
test.use({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 1,
  isMobile: false,
  hasTouch: false,
  colorScheme: 'dark',
  launchOptions: [
    async ({ browserName }, use) => {
      await use(browserName === 'chromium' ? { args: [...CHROMIUM_ARGS] } : {});
    },
    { scope: 'worker' },
  ],
});

const page_ = (corps: string, fond = '#0b0b0f') =>
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:16px;background:${fond};color:#e4e4e7;font:16px/1.4 sans-serif">${corps}</body></html>`;

const GRAND = 'font:700 48px/1.2 sans-serif;margin:8px 0';

async function juger(
  page: Page,
  html: string,
  mutant?: { html: string; css?: string; enLigne?: [string, string] },
) {
  await page.setContent(html);
  if (mutant) await page.evaluate(poserMutant, mutant);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  const caches = await page.evaluate(cacherPermis, [...PERMIS]);
  await page.evaluate(
    () => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(() => f(null)))),
  );
  const png = await page.screenshot({ fullPage: true });
  await page.evaluate(montrerPermis);
  const aide = await page.context().newPage();
  try {
    await aide.setContent('<!doctype html><html><body></body></html>');
    const m = await mesurer(aide, png);
    process.stdout.write(
      `MESURE ${test.info().project.name} ${test.info().title} ${JSON.stringify({ caches, ...m, taches: m.taches.slice(0, 3) })}\n`,
    );
    return { caches, ...m };
  } finally {
    await aide.close();
  }
}

test('seuils : les quatre bleus et les gris dans la liste, les deux couleurs du marche hors', async ({
  page,
}) => {
  await page.setContent('<!doctype html><html><body></body></html>');
  const couleurs = [
    [59, 130, 246], // #3b82f6
    [37, 99, 235], // #2563eb
    [96, 165, 250], // #60a5fa
    [29, 78, 216], // #1d4ed8
    [24, 24, 27], // zinc-900
    [228, 228, 231], // zinc-200
    [11, 11, 15], // dark ground
    [255, 255, 255],
    [113, 113, 122], // zinc-500, the ground of a posed mutant
    [0, 15, 30], // #000f1e, the app's near-black navy shadow: reads as black
    [8, 153, 129], // #089981 hausse
    [242, 54, 69], // #f23645 baisse
    [92, 15, 23], // #5c0f17, a dark red that must stay red
    [36, 8, 10], // #24080a, his red at 15 % on black, under the dark lightness: must stay red
  ];
  const r = await classer(page, couleurs);
  process.stdout.write(`MESURE seuils ${JSON.stringify(r)}\n`);
  expect(r.map((c) => c.classe)).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1, 1, 1]);
});

test('les couleurs du marche hors des elements permis sont des taches', async ({ page }) => {
  const m = await juger(
    page,
    page_(
      '<div style="width:40px;height:40px;background:#089981"></div><p>Texte.</p><div style="width:40px;height:40px;background:#f23645"></div>',
    ),
  );
  expect(m.n_taches).toBe(2);
  expect(m.taches.map((t) => t.classe).sort()).toEqual(['rouge', 'vert']);
});

test('temoin MPX6 : bougies, image du cours et toile de la lumiere sont cachees, aucune tache', async ({
  page,
}) => {
  const m = await juger(page, page_(TEMOIN_PERMIS));
  expect(m.caches).toBe(13);
  expect(m.n_taches).toBe(0);
});

test('temoin de MPX1 : le meme degrade par le chemin court reste dans son bleu', async ({
  page,
}) => {
  const m = await juger(page, page_(TEMOIN_DEGRADE));
  expect(m.n_taches).toBe(0);
});

test('temoin : son bleu, ses gris, du texte et la boite grise d un mutant ne font aucune tache', async ({
  page,
}) => {
  const m = await juger(
    page,
    page_(
      `<p style="${GRAND};color:#3b82f6">Bleu</p><p style="${GRAND};color:#60a5fa">Clair</p><div style="height:40px;background:#2563eb"></div><div style="height:40px;background:#1d4ed8;border:4px solid #a1a1aa"></div><p>Un paragraphe gris sur fond sombre, avec ses lettres lissees.</p><p style="font-size:12px">Et un petit texte gris de douze pixels.</p>`,
    ),
    { html: '<p>Texte dans la boite.</p>' },
  );
  expect(m.n_taches).toBe(0);
});

for (const mu of MUTANTS) {
  test(`mutant ${mu.id} : au moins une tache`, async ({ page }) => {
    const m = await juger(page, page_(''), mu);
    expect(m.n_taches).toBeGreaterThanOrEqual(1);
  });
}

test("l'encre : une page vide ou laissee a opacite 0 tombe sous le plancher, un texte le passe", async ({
  page,
}) => {
  const vide = await juger(page, page_(''));
  const cachee = await juger(
    page,
    page_(
      '<main style="opacity:0"><h1>Titre</h1><p>Un paragraphe entier que personne ne voit.</p></main>',
    ),
  );
  const pleine = await juger(
    page,
    page_(
      '<h1>Ton module</h1><p>Un paragraphe lisible, comme sur un vrai ecran de la formation, avec assez de mots pour une ligne pleine.</p><p>Et une seconde ligne.</p>',
    ),
  );
  expect(vide.encre).toBeLessThan(SEUILS.encreMin);
  expect(cachee.encre).toBeLessThan(SEUILS.encreMin);
  expect(pleine.encre).toBeGreaterThanOrEqual(SEUILS.encreMin);
});

test('le plus petit texte dessine dans le cours, SVG mis a l echelle et texte aria-hidden compris', async ({
  page,
}) => {
  await page.setContent(
    page_(
      '<nav><span style="font-size:10px">barre</span></nav><main data-formation><p>Texte courant.</p><span style="font-size:12px">petit</span></main>',
    ),
  );
  expect((await page.evaluate(plusPetitTexte, '[data-formation]'))?.px).toBe(12);
  await page.setContent(
    page_(
      '<main data-formation><p>Texte courant.</p><svg aria-hidden="true" width="100" height="25" viewBox="0 0 400 100"><text x="0" y="60" font-size="40">mot</text></svg></main>',
    ),
  );
  const svg = await page.evaluate(plusPetitTexte, '[data-formation]');
  expect(svg?.px).toBeGreaterThan(9.5);
  expect(svg?.px).toBeLessThan(10.5);
  await page.setContent(
    page_(
      '<main data-formation><p>Texte courant.</p><div style="opacity:0"><span style="font-size:9px">cache</span></div></main>',
    ),
  );
  expect((await page.evaluate(plusPetitTexte, '[data-formation]'))?.px).toBe(16);
});

test("une tache est nommee par l'element qui la porte", async ({ page }) => {
  const m = await juger(
    page,
    page_(
      '<div style="height:600px"></div><div class="temoin-rouge" style="width:60px;height:60px;background:#f23645"></div>',
    ),
  );
  expect(m.n_taches).toBe(1);
  const qui = await page.evaluate(ancetres, m.taches);
  expect(qui[0]).toContain('temoin-rouge');
});
