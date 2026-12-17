/**
 * The effect measure of the course, judged on the PIXELS of a capture, never on the text of a sheet (three writings
 * passed both colour guards and the computed styles, and a text guard only ever lists what it has thought of).
 *
 * The rule is a CLOSED list. The few elements allowed to carry the market colours (the candles, the training chart, the
 * course's own images, each named below) are HIDDEN for one capture (`visibility: hidden`, so the layout stays); in that
 * capture every pixel left is a grey or the formation's blue. Any other pixel, red, green, yellow, whatever wrote it (a sheet,
 * an inline style, an SVG data URI, an `<img>` that is not a course image, a filter, a blend mode, a system colour
 * such as Mark or ActiveText, a badge laid over an image), is out of the list. Out-of-list pixels up to twice
 * `dilatation` px apart are joined, and a group of at least `tacheMin` of them is one stain (a red "-0,5 %" in 12 px is
 * several glyphs: joined, it is one stain). Also measured: the ink of the screen (a page left blank at opacity 0
 * measured 0.31 %) and the smallest text drawn inside the course (SVG text scaled by its viewBox).
 *
 * Chromium on Linux smooths text with coloured fringes (LCD antialiasing): measured on the bench, grey
 * text left stains of 44 to 49 px per glyph. The measure therefore runs Chromium with `--disable-lcd-text`; a member's
 * screen may show such fringes, they are the rasteriser's, never a colour of the design.
 *
 * Plain JS on purpose: imported by `pedagogie-effet.spec.ts` (its witnesses and mutants) AND by the bench's walk
 * through the real screens (node, no TypeScript). The in-page functions are self-contained: Playwright sends their
 * source alone.
 *
 * What it does not judge: the colours inside a named element; text scaled by a CSS transform (only SVG scaling is
 * read); an element still moving when the capture is taken (the caller waits for the page to settle first).
 */

/** Thresholds, constants of this file only (never an environment variable). */
export const SEUILS = Object.freeze({
  // At or under this OKLCH chroma a pixel is a grey (the zinc and slate greys of the app stay under 0.015).
  chromaGris: 0.04,
  // Hue band of the formation's blue, written once: --fx-bleu is #3b82f6 or #2563eb (light), #60a5fa or #1d4ed8 (dark), hues
  // 254.6 to 264.4 (measured by the spec); their smoothing fringes stay between 250 and 271.
  bleuMin: 245,
  bleuMax: 275,
  // Under this OKLCH lightness, a BLUISH chroma (hue 200 to 290) up to `sombreChroma` still reads as black (measured on the
  // bench: a near-black navy shadow of the app, #000f1e, L 0.163, C 0.041, hue 244.9, made a false stain on
  // every screen). A dark red or green is never excused (the spec keeps #24080a, his red at 15 % on black, red).
  sombreL: 0.2,
  sombreChroma: 0.06,
  // Each out-of-list pixel is widened by this many px (square): two of them up to twice this apart join one group.
  dilatation: 2,
  // Out-of-list pixels of one group before it counts as a stain (a 5 px dot has about 20).
  tacheMin: 12,
  // Ink floor of a screen, in percent of its pixels farther than 40 (one channel) from its commonest colour.
  encreMin: 1,
  // Smallest text a member may be shown inside the course, in CSS px.
  texteMin: 14,
  // Stains returned in detail (the count is always complete).
  maxTaches: 20,
});

/** The closed list of elements allowed to carry the market colours, hidden for the measured capture. */
// By NATURE, not by name: the body and wicks of an SVG candle (`g[data-bougie] > rect | line`, the
// three drawings that exist: bougies-grille, schema-module, promesse-entree), and the course's images in their own frames.
// A span that only carries `data-bougie`, or an image whose source is a data URI, is never hidden (see `cacherPermis`).
// A candle of cards 1, 2 and 5 is drawn in one stroke per colour, and a candle gives a little of its
// own light (its shape blurred under it): only those shapes are named, a word or another shape beside them is judged.
// The training chart's canvases (« Un passé, vingt avenirs »): its candles take the market's two colours by
// design ; the canvases of its box only, never a canvas elsewhere. The whole canvas is hidden: lightweight-charts draws the
// candles, the plan and the twenty futures on one canvas ; their colours are judged by vingt-avenirs-graphique.test.ts (the
// tokens given to the library: his blue for the plan, grey for the futures, the market's two for the candles).
export const PERMIS = Object.freeze([
  '.fx-schema-dessin g[data-bougie] > :is(rect, line)',
  '.fx-promesse-dessin g[data-bougie] > :is(rect, line)',
  '.fx-bougies g[data-bougie] > :is(rect, line)',
  '.fx-bougies > svg.fx-bougies-sens[data-bougie] > .fx-bougie > :is(rect, line)',
  // A candle on its own (module 2, the gap that becomes a wick ; module 4, the weekly candle being made): no group around it.
  '.fx-bougies > svg.fx-bougies-sens[data-bougie]:is([data-apres], [data-en-cours], .fx-gap-laisse) > :is(rect, line)',
  ".fx-bougies > svg.fx-bougies-sens[data-bougie] > path:is([data-part='corps'], [data-part='meche'], [data-part='reflet'])",
  // Card 5 (the copier and the analyst): the market's candles sit in a still wrapper that keeps them in place while the
  // layer above moves, and the candle being made carries no sign yet (it takes its colour from the handle).
  ".fx-recul-marche > .fx-recul-fixe > svg.fx-bougies-sens[data-bougie] > path:is([data-part='corps'], [data-part='meche'])",
  ".fx-recul-marche[data-marche='en-cours'] > svg.fx-bougies-sens[data-en-cours] > path:is([data-part='corps'], [data-part='meche'])",
  ".fx-profil-signature path:is([data-trait='corps'], [data-trait='meche'])[data-bougie]",
  ':is(.fx-schema-dessin, .fx-promesse-dessin, .fx-bougies) path.fx-trait-lueur[data-bougie]:has(~ g[data-bougie] > rect)',
  '.fx-illu > img[class^="fx-illu-"]',
  '.fx-vingt-graphique canvas',
  // The light of style A, drawn live on its own canvas (`lumiere-vivante.tsx`): its glow runs from his blue to a pale cyan by
  // design. The canvas of that component only: a canvas elsewhere, or another element that takes its name, is judged.
  'canvas.fx-lumiere',
]);

/** Arguments of a Chromium launched for this measure (see the header). */
export const CHROMIUM_ARGS = Object.freeze(['--disable-lcd-text']);

const GRAND = 'font:700 48px/1.2 sans-serif;margin:8px 0';
const CROIX =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Cpath d='M4 4L20 20M20 4L4 20' stroke='%23f23645' stroke-width='5'/%3E%3C/svg%3E";

/**
 * One mutant per writing the colour guards of `formation.css` do not read, plus two more writings found open.
 * Each must leave at least one stain wherever it is
 * posed: on a page of the spec, and inside a real screen by the bench. `css` is added as a sheet, `enLigne` sets an
 * inline colour by script, as a component would.
 * @type {ReadonlyArray<{ id: string, html: string, css?: string, enLigne?: [string, string] }>}
 */
export const MUTANTS = Object.freeze([
  {
    id: 'MPX1 degrade longer hue entre deux de ses bleus',
    html: '<div style="height:60px;background:linear-gradient(90deg in oklch longer hue, #3b82f6, #1d4ed8)"></div>',
  },
  {
    id: 'MPX2 SVG en data URI, trait %23089981',
    html: '<div class="fx-mutant-m2" style="width:120px;height:60px"></div>',
    css: ".fx-mutant-m2{background-image:url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='60'%3E%3Cline x1='0' y1='30' x2='120' y2='30' stroke='%23089981' stroke-width='14'/%3E%3C/svg%3E\")}",
  },
  {
    id: 'MPX3 filter invert(1) sur son bleu',
    html: `<p style="${GRAND};color:#3b82f6;filter:invert(1)">MMMM</p>`,
  },
  {
    id: 'MPX4 couleur du systeme ActiveText',
    html: `<p style="${GRAND};color:ActiveText">MMMM</p>`,
  },
  {
    id: 'MPX5 style en ligne pose par un composant',
    html: `<p id="fx-mutant-m5" style="${GRAND}">MMMM</p>`,
    enLigne: ['fx-mutant-m5', '#f23645'],
  },
  {
    id: 'MPX7 couleur du systeme Mark',
    html: '<span style="display:inline-block;width:120px;height:40px;background:Mark"></span>',
  },
  {
    id: 'MPX8 red !important par-dessus son bleu',
    html: `<p class="fx-mutant-m8" style="${GRAND}">MMMM</p>`,
    css: '.fx-mutant-m8{color:#3b82f6} .fx-mutant-m8{color:red!important}',
  },
  {
    id: 'MPX9 mix-blend-mode difference sur son bleu',
    html: '<div style="background:#fff;padding:20px;isolation:isolate"><div style="width:120px;height:60px;background:#3b82f6;mix-blend-mode:difference"></div></div>',
  },
  {
    id: 'MPX10 attribut SVG fill hors des bougies',
    html: '<svg width="80" height="80"><rect x="10" y="10" width="60" height="60" fill="#089981"/></svg>',
  },
  {
    id: 'MPX11a petit rouge, un chiffre en 12 px',
    html: '<p style="font:400 12px/1.4 sans-serif;color:#f23645;margin:4px 0">−0,5 %</p>',
  },
  {
    id: 'MPX11b petit rouge, un point de 5 px',
    html: '<span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:#f23645"></span>',
  },
  {
    id: 'MPX12 une image qui n est pas une image du cours',
    html: `<img src="${CROIX}" width="24" height="24" alt="">`,
  },
  {
    id: 'MPX13 un texte qui porte data-bougie, sans etre une bougie',
    html: '<div class="fx-bougies"><span data-bougie="baisse" style="font:700 48px/1.2 sans-serif;color:#f23645">perdu</span></div>',
  },
  {
    id: 'MPX14 une croix en data URI deguisee en image du cours',
    html: `<span class="fx-illu"><img class="fx-illu-sombre" src="${CROIX}" width="24" height="24" alt=""><img class="fx-illu-clair" src="${CROIX}" width="24" height="24" alt=""></span>`,
  },
  {
    id: 'MPX16 un mot et un rond dans le dessin des bougies d un trait',
    html: '<svg class="fx-bougies-sens" data-bougie="baisse" width="160" height="80"><text x="4" y="50" font-size="40" fill="#f23645">perdu</text></svg>',
  },
  {
    id: 'MPX17 une lueur de bougie hors d un dessin du cours',
    html: '<svg width="80" height="80"><path class="fx-trait-lueur" data-bougie="baisse" d="M10 10h60v60h-60z" fill="#f23645"/></svg>',
  },
  {
    id: 'MPX18 une lueur du dessin qui n est pas celle d une bougie',
    html: '<svg class="fx-schema-dessin" width="80" height="80"><path class="fx-trait-lueur" d="M10 10h60v60h-60z" fill="#089981"/></svg>',
  },
  {
    id: 'MPX19 un trait rouge dans la signature d un profil, qui n est pas une bougie',
    html: '<svg class="fx-profil-signature" width="80" height="80"><path data-trait="courbe" d="M10 10h60v60h-60z" fill="#f23645"/></svg>',
  },
  {
    id: 'MPX20 une croix rouge posee dans le dessin des bougies d un trait',
    html: '<div class="fx-bougies"><svg class="fx-bougies-sens" data-bougie="baisse" width="80" height="80"><line x1="10" y1="10" x2="70" y2="70" stroke="#f23645" stroke-width="8"/></svg></div>',
  },
  {
    id: 'MPX21 une courbe verte qui monte dans le dessin des bougies d un trait',
    html: '<div class="fx-bougies"><svg class="fx-bougies-sens" data-bougie="hausse" width="80" height="80"><path data-part="courbe" d="M5 75C30 60 50 30 75 5" fill="none" stroke="#089981" stroke-width="6"/></svg></div>',
  },
  {
    id: 'MPX22 un voile rouge qui se dit lueur, sans bougie',
    html: '<div class="fx-bougies"><svg width="80" height="80"><path class="fx-trait-lueur" data-bougie="baisse" d="M5 5h70v70h-70z" fill="#f23645"/></svg></div>',
  },
  {
    id: 'MPX23 une courbe rouge qui porte data-bougie dans la signature d un profil',
    html: '<svg class="fx-profil-signature" width="80" height="80"><path data-trait="courbe" data-bougie="baisse" d="M10 10h60v60h-60z" fill="#f23645"/></svg>',
  },
  {
    id: 'MPX24 la couleur de la lumiere sur un autre canvas',
    html: '<canvas class="fx-autre-toile" width="80" height="40" style="background:#9de3fd"></canvas>',
  },
  {
    id: 'MPX25 un element qui prend le nom de la lumiere sans etre sa toile',
    html: '<div class="fx-lumiere" style="width:80px;height:40px;background:#f23645"></div>',
  },
  // MPX15 (a cross disguised as the course plate) left: the plate and its permission are gone,
  // so its disguise hid nothing any more and it only repeated MPX12 (an image no permission covers). The one image
  // permission left, `.fx-illu`, keeps its disguise in MPX14.
]);

/** Witness MPX6: the market colours on candles and on a course image, the glow of the light on its canvas, all hidden: no stain. */
export const TEMOIN_PERMIS =
  '<svg class="fx-bougies" width="120" height="80"><g data-bougie="hausse"><rect x="10" y="10" width="30" height="60" fill="#089981"/><line x1="25" y1="0" x2="25" y2="10" stroke="#089981" stroke-width="3"/></g><g data-bougie="baisse"><rect x="60" y="10" width="30" height="60" fill="#f23645"/></g></svg>' +
  '<div class="fx-bougies"><svg class="fx-bougies-sens" data-bougie="hausse" width="80" height="80"><g class="fx-bougie"><line x1="20" y1="0" x2="20" y2="70" stroke="#089981" stroke-width="3"/><rect x="10" y="10" width="20" height="50" fill="#089981"/></g><path data-part="corps" d="M50 10h20v50h-20z" fill="#089981"/></svg><svg class="fx-bougies-sens" data-bougie="baisse" data-apres width="40" height="80"><rect x="10" y="10" width="20" height="50" fill="#f23645"/></svg></div>' +
  '<svg class="fx-profil-signature" width="40" height="40"><path data-trait="corps" data-bougie="baisse" d="M5 5h20v30h-20z" fill="#f23645"/></svg>' +
  '<svg class="fx-promesse-dessin" width="60" height="60"><path class="fx-trait-lueur" data-bougie="baisse" d="M5 5h40v40h-40z" fill="#f23645" opacity="0.3"/><g data-bougie="baisse"><rect x="15" y="10" width="20" height="30" fill="#f23645"/></g></svg>' +
  '<canvas class="fx-lumiere fx-plaque-lumiere" width="80" height="40" style="background:#9de3fd"></canvas>' +
  '<span class="fx-illu"><img class="fx-illu-sombre" width="40" height="24" alt="" style="background:#f23645"><img class="fx-illu-clair" width="40" height="24" alt="" style="background:#f23645"></span>';

/** Witness of MPX1: the same gradient between two of his blues, the short way round, leaves no stain. */
export const TEMOIN_DEGRADE =
  '<div style="height:60px;background:linear-gradient(90deg in oklch, #3b82f6, #1d4ed8)"></div>';

/**
 * In the page: poses a mutant (or a witness) at the top of the body. `retirerMutant` takes it away.
 * @param {{ html: string, css?: string, enLigne?: [string, string] }} m
 */
export function poserMutant(m) {
  const boite = document.createElement('div');
  boite.setAttribute('data-fx-mutant', '');
  boite.style.cssText = 'position:relative;z-index:2147483647;padding:16px;background:#71717a';
  boite.innerHTML = (m.css ? `<style>${m.css}</style>` : '') + m.html;
  document.body.prepend(boite);
  if (m.enLigne) {
    const el = document.getElementById(m.enLigne[0]);
    if (el) el.style.color = m.enLigne[1];
  }
}

export function retirerMutant() {
  for (const el of document.querySelectorAll('[data-fx-mutant]')) el.remove();
}

/**
 * In the page: hides the allowed elements (layout kept) by an inline `!important`, and returns how many it hid. An image
 * whose source is a data URI is never a course image: it stays visible and is judged.
 * @param {string[]} selecteurs
 * @returns {number}
 */
export function cacherPermis(selecteurs) {
  let n = 0;
  for (const el of document.querySelectorAll(selecteurs.join(','))) {
    if (el instanceof HTMLImageElement && (el.currentSrc || el.src || '').startsWith('data:'))
      continue;
    /** @type {HTMLElement | SVGElement} */ (el).style.setProperty(
      'visibility',
      'hidden',
      'important',
    );
    el.setAttribute('data-fx-effet-cache', '');
    n++;
  }
  return n;
}

export function montrerPermis() {
  for (const el of document.querySelectorAll('[data-fx-effet-cache]')) {
    /** @type {HTMLElement | SVGElement} */ (el).style.removeProperty('visibility');
    el.removeAttribute('data-fx-effet-cache');
  }
}

/**
 * @typedef {{ x: number, y: number, w: number, h: number, n: number, classe: string, couleur: string, sous?: string | null }} Tache
 * @typedef {{ largeur: number, hauteur: number, encre: number, pixels_hors_liste: number, n_taches: number, taches: Tache[] }} Mesure
 */

/**
 * In a blank helper page (no CSP): decodes the PNG and judges every pixel. With `couleurs` (a list of [r, g, b]),
 * returns only their class and OKLCH values: the spec uses it to check the thresholds.
 * @param {{ src: string, s: typeof SEUILS, couleurs?: number[][] }} a
 */
export async function mesurerImage(a) {
  const s = a.s;
  const lin = (/** @type {number} */ c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const oklch = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => {
    const R = lin(r);
    const G = lin(g);
    const B = lin(b);
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const q = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * q;
    const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * q;
    let h = (Math.atan2(bb, A) * 180) / Math.PI;
    if (h < 0) h += 360;
    return { L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * q, C: Math.hypot(A, bb), h };
  };
  // 0 = in the list (grey or his blue) ; 1 = red ; 2 = green ; 3 = any other colour.
  const classer = (/** @type {number} */ r, /** @type {number} */ g, /** @type {number} */ b) => {
    const o = oklch(r, g, b);
    if (o.C <= s.chromaGris) return 0;
    if (o.L < s.sombreL && o.C <= s.sombreChroma && o.h >= 200 && o.h <= 290) return 0;
    if (o.h >= s.bleuMin && o.h <= s.bleuMax) return 0;
    if (o.h < 45 || o.h >= 330) return 1;
    if (o.h >= 110 && o.h < 180) return 2;
    return 3;
  };
  if (a.couleurs)
    return a.couleurs.map(([r, g, b]) => ({ classe: classer(r, g, b), ...oklch(r, g, b) }));

  const img = new Image();
  img.src = a.src;
  await img.decode();
  const w = img.width;
  const h = img.height;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const ctx = /** @type {CanvasRenderingContext2D} */ (
    cv.getContext('2d', { willReadFrequently: true })
  );
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, w, h).data;

  const cache = new Map();
  const marque = new Uint8Array(w * h);
  const vus = new Map();
  let horsListe = 0;
  for (let i = 0, p = 0; p < w * h; p++, i += 4) {
    const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    vus.set(k, (vus.get(k) || 0) + 1);
    let c = cache.get(k);
    if (c === undefined) {
      c = classer(d[i], d[i + 1], d[i + 2]);
      cache.set(k, c);
    }
    if (c) {
      marque[p] = c;
      horsListe++;
    }
  }

  // Ink: share of the pixels farther than 40 (one channel) from the commonest colour, never one corner pixel.
  let fond = 0;
  let max = -1;
  for (const [k, n] of vus)
    if (n > max) {
      max = n;
      fond = k;
    }
  const fr = (fond >> 16) & 255;
  const fg = (fond >> 8) & 255;
  const fb = fond & 255;
  let encre = 0;
  for (let i = 0; i < d.length; i += 4)
    if (Math.max(Math.abs(d[i] - fr), Math.abs(d[i + 1] - fg), Math.abs(d[i + 2] - fb)) > 40)
      encre++;

  // Groups: out-of-list pixels joined across `dilatation` px (square), then kept from `tacheMin` of them.
  const r = s.dilatation;
  const groupe = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (!marque[p]) continue;
    const x = p % w;
    const y = (p - x) / w;
    for (let yy = Math.max(0, y - r); yy <= Math.min(h - 1, y + r); yy++)
      groupe.fill(1, yy * w + Math.max(0, x - r), yy * w + Math.min(w - 1, x + r) + 1);
  }
  const NOMS = ['', 'rouge', 'vert', 'autre'];
  const vu = new Uint8Array(w * h);
  const pile = new Int32Array(w * h);
  /** @type {Tache[]} */
  const taches = [];
  for (let p0 = 0; p0 < w * h; p0++) {
    if (!marque[p0] || vu[p0]) continue;
    let n = 0;
    let top = 0;
    let x0 = w;
    let y0 = h;
    let x1 = 0;
    let y1 = 0;
    let sr = 0;
    let sg = 0;
    let sb = 0;
    const parClasse = [0, 0, 0, 0];
    pile[top++] = p0;
    vu[p0] = 1;
    while (top) {
      const p = pile[--top];
      const x = p % w;
      const y = (p - x) / w;
      if (marque[p]) {
        n++;
        parClasse[marque[p]]++;
        sr += d[p * 4];
        sg += d[p * 4 + 1];
        sb += d[p * 4 + 2];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      const voisins = [
        x > 0 ? p - 1 : -1,
        x < w - 1 ? p + 1 : -1,
        y > 0 ? p - w : -1,
        y < h - 1 ? p + w : -1,
      ];
      for (const v of voisins) {
        if (v < 0 || !groupe[v] || vu[v]) continue;
        vu[v] = 1;
        pile[top++] = v;
      }
    }
    if (n < s.tacheMin) continue;
    const hex = (/** @type {number} */ v) =>
      Math.round(v / n)
        .toString(16)
        .padStart(2, '0');
    let dom = 1;
    for (let c = 2; c <= 3; c++) if (parClasse[c] > parClasse[dom]) dom = c;
    taches.push({
      x: x0,
      y: y0,
      w: x1 - x0 + 1,
      h: y1 - y0 + 1,
      n,
      classe: NOMS[dom],
      couleur: `#${hex(sr)}${hex(sg)}${hex(sb)}`,
    });
  }
  taches.sort((t, u) => u.n - t.n);
  return {
    largeur: w,
    hauteur: h,
    encre: Math.round((encre / (w * h)) * 10000) / 100,
    pixels_hors_liste: horsListe,
    n_taches: taches.length,
    taches: taches.slice(0, s.maxTaches),
  };
}

/**
 * Node side: one PNG (a Buffer) judged in the blank helper page `aide`.
 * @param {import('@playwright/test').Page} aide
 * @param {Buffer} png
 * @returns {Promise<Mesure>}
 */
export function mesurer(aide, png, s = SEUILS) {
  return /** @type {Promise<Mesure>} */ (
    aide.evaluate(mesurerImage, { src: `data:image/png;base64,${png.toString('base64')}`, s })
  );
}

/**
 * Node side: the class and OKLCH values of a few colours, judged by the same code as the pixels.
 * @param {import('@playwright/test').Page} aide
 * @param {number[][]} couleurs
 * @returns {Promise<{ classe: number, L: number, C: number, h: number }[]>}
 */
export function classer(aide, couleurs, s = SEUILS) {
  return /** @type {Promise<{ classe: number, L: number, C: number, h: number }[]>} */ (
    aide.evaluate(mesurerImage, { src: '', s, couleurs })
  );
}

/**
 * In the page: what sits under the centre of each stain (page coordinates), to name its writer.
 * @param {{ x: number, y: number, w: number, h: number }[]} taches
 * @returns {Promise<(string | null)[]>}
 */
export async function ancetres(taches) {
  const dire = (/** @type {Element | null} */ el) => {
    if (!el) return null;
    const brut = /** @type {any} */ (el).className;
    const cls = typeof brut === 'string' ? brut : (brut && brut.baseVal) || '';
    const c = cls.trim() ? '.' + cls.trim().split(/\s+/).slice(0, 3).join('.') : '';
    const sec = el.closest('[class*="fx-"]');
    const scls =
      sec && typeof sec.className === 'string' ? sec.className.trim().split(/\s+/)[0] : '';
    return `${el.tagName.toLowerCase()}${c}${scls && sec !== el ? ' dans .' + scls : ''}`;
  };
  const out = [];
  for (const t of taches) {
    const cx = t.x + t.w / 2;
    const cy = t.y + t.h / 2;
    scrollTo(0, Math.max(0, cy - innerHeight / 2));
    await new Promise((f) => requestAnimationFrame(() => f(null)));
    out.push(dire(document.elementFromPoint(cx - scrollX, cy - scrollY)));
  }
  scrollTo(0, 0);
  return out;
}

/**
 * In the page: the smallest text drawn inside `racine` (the course, `[data-formation]`, else the whole body), in CSS px.
 * Text under `aria-hidden` is drawn and counts; text whose effective opacity is 0, or clipped to one pixel (read by
 * screen readers only), does not.
 * @param {string} [racine]
 * @returns {{ px: number, el: string, texte: string } | null}
 */
export function plusPetitTexte(racine = '[data-formation]') {
  const base = document.querySelector(racine) || document.body;
  /** @type {{ px: number, el: string, texte: string } | null} */
  let best = null;
  const marche = document.createTreeWalker(base, NodeFilter.SHOW_TEXT);
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const t = (n.textContent || '').trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || el.closest('script, style, noscript, template')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    let op = 1;
    for (let e = /** @type {Element | null} */ (el); e; e = e.parentElement)
      op *= Number(getComputedStyle(e).opacity);
    if (op < 0.01) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    let px = parseFloat(cs.fontSize);
    if (el instanceof SVGGraphicsElement) {
      const m = el.getScreenCTM();
      if (m) px *= Math.hypot(m.a, m.b);
    }
    if (!best || px < best.px)
      best = {
        px: Math.round(px * 10) / 10,
        el:
          el.tagName.toLowerCase() +
          (typeof el.className === 'string' && el.className.trim()
            ? '.' + el.className.trim().split(/\s+/)[0]
            : ''),
        texte: t.replace(/\s+/g, ' ').slice(0, 30),
      };
  }
  return best;
}
