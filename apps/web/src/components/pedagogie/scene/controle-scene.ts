import { motsDans } from '@/lib/pedagogie/glossaire';

/**
 * What an eye would catch on a scene at rest, read from the page itself: a word that leaves the screen or is cut, a name or a
 * button that covers another one, a line of the drawing through a name, straight, curved or round, two names or two blocks of
 * words too close to be told apart, a target too small for a finger or half covered by what stands beside it, a stage crushed
 * by its words, a word of the trade the stage writes before any moment has explained it (`data-mots`). It says, it never throws:
 * the bench of the authors and the browser trials call it at each picture. Nothing of the app does.
 */
const MIN = 44;
/** Under this, a thing is on its way in or out: not looked at yet. */
const VU = 0.3;
/** Of the size of a letter: the air over its capitals in its own box, and the least there must be between two blocks of words. */
const AIR = 0.2;
/** Of the size of a letter: what separates two names, one box under the other. Less, and they read as two lines of one text ;
    which they are when they share an edge or their middle: a name, and what it says under it. */
const ENTRE_NOMS = 0.3;
/** What is left of the ink of a line that an eye still sees across letters ; how far apart its points are looked at, in pixels. */
const ENCRE = 0.45;
const PAS = 3;
const court = (e: Element) =>
  (e.textContent?.trim() || e.getAttribute('aria-label') || e.className).slice(0, 24);

/** Seen for real: shown, and no parent has faded it away. */
function opacite(e: Element): number {
  let o = 1;
  for (let x: Element | null = e; x && !x.matches('.fx-scene'); x = x.parentElement) {
    const s = getComputedStyle(x);
    if (s.display === 'none' || s.visibility === 'hidden') return 0;
    o *= Number(s.opacity || 1);
  }
  return o;
}
const croise = (a: DOMRect, b: DOMRect, jeu: number) =>
  a.left < b.right - jeu && b.left < a.right - jeu && a.top < b.bottom - jeu && b.top < a.bottom - jeu; // prettier-ignore

/** The letters of a block as they are seen, one box round them, and the size of the largest: neither the air a letter keeps above
    it, nor what the block hides or says to a voice only. */
function lettresDe(bloc: Element): { readonly r: DOMRect; readonly corps: number } | null {
  const textes = document.createTreeWalker(bloc, NodeFilter.SHOW_TEXT);
  let [g, h, d, b, corps] = [Infinity, Infinity, -Infinity, -Infinity, 0];
  for (let n = textes.nextNode(); n; n = textes.nextNode()) {
    const e = n.parentElement;
    if (!e || !n.nodeValue?.trim() || e.closest('.fx-scene-hors') || opacite(e) <= VU) continue;
    const ici = document.createRange();
    ici.selectNodeContents(n);
    const r = ici.getBoundingClientRect?.();
    if (!r?.width) continue;
    const taille = parseFloat(getComputedStyle(e).fontSize) || 16;
    [g, h, d, b] = [Math.min(g, r.left), Math.min(h, r.top + AIR * taille), Math.max(d, r.right), Math.max(b, r.bottom)]; // prettier-ignore
    corps = Math.max(corps, taille);
  }
  return b > h ? { r: new DOMRect(g, h, d - g, b - h), corps } : null;
}

/** How much ink a line has at each of its places: its paint is one colour, or a gradient laid along the stage, read at that very
    place. Null: a paint this reading does not know. */
function encreDe(e: Element, paint: string): ((x: number, y: number) => number) | null {
  if (paint === 'none') return null;
  const id = /^url\(["']?#([^"')]+)/.exec(paint)?.[1];
  if (id === undefined) return () => 1;
  const g = e.ownerDocument.getElementById(id);
  if (g?.tagName !== 'linearGradient' || g.getAttribute('gradientUnits') !== 'userSpaceOnUse')
    return null;
  const nombre = (x: Element, k: string, sinon = 0) => {
    const v = x.getAttribute(k) ?? '';
    return v === '' ? sinon : parseFloat(v) / (v.endsWith('%') ? 100 : 1);
  };
  const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((k) => nombre(g, k)) as [number, number, number, number]; // prettier-ignore
  const long = (x2 - x1) ** 2 + (y2 - y1) ** 2 || 1;
  const arrets = [...g.children].map(
    (s) => [nombre(s, 'offset'), nombre(s, 'stop-opacity', 1)] as const,
  );
  return (x, y) => {
    const u = ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / long;
    const i = arrets.findIndex(([ou]) => ou >= u);
    if (i <= 0) return (i === 0 ? arrets[0] : arrets.at(-1))?.[1] ?? 1;
    const [[a, p], [b, q]] = [arrets[i - 1]!, arrets[i]!];
    return p + ((q - p) * (u - a)) / (b - a || 1);
  };
}

/** How high and how wide a target answers from its middle, as a finger would find it: what lies over it takes its share. Two words
    of the trade on two lines of one text are closer than two fingers: they share what is between them, never their letters. */
function reponse(e: Element): readonly [number, number] | null {
  const page = e.ownerDocument;
  if (typeof page.elementFromPoint !== 'function') return null;
  const r = e.getBoundingClientRect();
  const [x, y] = [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
  const la = (u: number, v: number) => {
    const touche = page.elementFromPoint(u, v);
    if (touche === null || e.contains(touche)) return touche !== null;
    const loin = Math.abs(v - y) > (parseFloat(getComputedStyle(e).fontSize) || 16) / 2;
    return loin && e.matches('.fx-mot') && touche.closest('.fx-mot') !== null;
  };
  if (!la(x, y)) return [0, 0];
  const vers = (dx: number, dy: number) => {
    let n = 0;
    while (n < MIN && la(x + dx * (n + 1), y + dy * (n + 1))) n++;
    return n;
  };
  return [vers(0, -1) + vers(0, 1) + 1, vers(-1, 0) + vers(1, 0) + 1];
}

const dedans = (a: DOMRect, b: DOMRect) =>
  a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;

export function defautsDeScene(page: ParentNode): string[] {
  const scene = page.querySelector('.fx-scene');
  if (!scene) return ['aucune scene'];
  const o: string[] = [];
  const cadre = scene.getBoundingClientRect();
  const mots = scene.querySelector('.fx-scene-moment[data-la] > .fx-scene-dits');
  const ouvert = scene.hasAttribute('data-loin');
  // Longer than their place, the words scroll in it: above its edge, nothing of them is seen.
  const place = scene.querySelector('.fx-scene-mots')?.getBoundingClientRect();
  const haut = place?.top ?? -Infinity;
  /** On a phone on its side the words stand beside the stage, over the whole height: they take nothing of its own. */
  const cote = place !== undefined && place.left > cadre.left + cadre.width * 0.3;

  for (const e of [
    ...(mots?.querySelectorAll('*') ?? []),
    ...scene.querySelectorAll('.fx-scene-fil *'),
  ]) {
    if (e.closest('.fx-scene-hors, [data-texte], [inert], .fx-scene-segs[data-depart], svg'))
      continue;
    const r = e.getBoundingClientRect();
    if (!r.width || opacite(e) === 0) continue;
    if (r.right > cadre.right + 1 || r.left < cadre.left - 1) o.push(`sort : ${court(e)}`);
    if (e.childElementCount === 0 && e.clientWidth && e.scrollWidth > e.clientWidth + 1)
      o.push(`coupe : ${court(e)}`);
  }
  if (!cote && mots) {
    const reste = Math.max(haut, mots.getBoundingClientRect().top) - cadre.top;
    if (reste < cadre.height * 0.2)
      o.push(`mots trop hauts : la scene n a que ${Math.round(reste)} px`);
  }
  // The words of the trade read now, on the stage or under it, against those explained up to this moment.
  const moments = [...scene.querySelectorAll('.fx-scene-moment')];
  const ici = moments.findIndex((e) => e.hasAttribute('data-la'));
  const connus = new Set(
    moments.slice(0, ici + 1).flatMap((e) => (e.getAttribute('data-mots') ?? '').split(' ')),
  );
  if (ici >= 0)
    for (const e of [
      ...scene.querySelectorAll('.fx-scene-surface > *, .fx-scene-dessin text'),
      ...(mots ? [mots] : []),
    ]) {
      if (e !== mots && opacite(e) <= VU) continue;
      for (const x of motsDans(e.textContent ?? ''))
        if (!connus.has(x)) o.push(`mot sans explication : ${x}`);
    }
  if (ouvert) return [...new Set(o)];
  // The box of a button says what was drawn ; this, what answers. Longer than its place, the words scroll: what stands across an
  // edge comes back whole. What a word means, once open, lies over them all.
  const lieu = scene.querySelector('.fx-scene-mots');
  const bas = Math.min(place?.bottom ?? Infinity, cadre.bottom);
  if (!scene.querySelector('.fx-scene-terme'))
    for (const e of mots?.querySelectorAll('button:not(:disabled), a[href]') ?? []) {
      const r = e.getBoundingClientRect();
      if (!r.width || opacite(e) <= VU || r.bottom > bas + 1) continue;
      if (r.top < haut - 1 && (lieu?.scrollTop ?? 0) > 0) continue;
      const [h, l] = reponse(e) ?? [MIN, MIN];
      if (Math.min(h, l) < MIN - 1.5) o.push(`ne repond que sur ${l} x ${h} px : ${court(e)}`);
    }
  // The names and the drawing share one box, whatever the screen has grown them to: else a name stands beside its thing.
  const [dessin, surface] = ['.fx-scene-dessin', '.fx-scene-surface'].map((s) =>
    scene.querySelector(s)?.getBoundingClientRect(),
  );
  if (
    dessin &&
    surface &&
    (['left', 'top', 'right', 'bottom'] as const).some(
      (k) => Math.abs(dessin[k] - surface[k]) > 1.5,
    )
  )
    // prettier-ignore
    o.push('les noms ne sont pas poses sur le dessin');

  // What stands on the stage. A `zone` may hold a smaller button laid over it later: both stay within reach.
  const poses = [...scene.querySelectorAll('.fx-scene-surface > *')]
    .filter((e) => court(e) && opacite(e) > VU)
    .map((e) => ({ e, r: e.getBoundingClientRect(), main: e.matches('button') }))
    .filter(({ r }) => r.width > 0);
  const fil = scene.querySelector('.fx-scene-fil')?.getBoundingClientRect();
  const parts = [...(mots?.children ?? [])].flatMap((e) => (e.matches('.fx-scene-tete, .fx-scene-suite') ? [...e.children] : [e])); // prettier-ignore
  const titres = parts.map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.bottom > haut); // prettier-ignore
  // One block of words after the other: some air between their letters, whatever the screen has grown. A title or a large number
  // beside a line of reading is not judged: its box is far wider than its letters.
  const blocs = parts.flatMap((e) => {
    const l = lettresDe(e);
    return l ? [{ e, ...l }] : [];
  });
  blocs.forEach(({ e, r, corps }, i) => {
    for (const { e: f, r: s, corps: c } of blocs.slice(i + 1)) {
      const air = Math.max(s.top - r.bottom, r.top - s.bottom);
      const pareils = Math.max(corps, c) < 1.5 * Math.min(corps, c);
      if (pareils && r.left < s.right && s.left < r.right && air < AIR * Math.min(corps, c))
        o.push(`mots colles : ${court(e)} / ${court(f)}`);
    }
  });
  // The small line under the bar on a desk, by its words and not by its box: nothing of the stage is written over it.
  const note = scene.querySelector('.fx-scene-note');
  const ligne = note && opacite(note) > VU ? document.createRange() : null;
  if (note && ligne) ligne.selectNodeContents(note);
  const dite = ligne?.getBoundingClientRect?.();
  // The lines of the drawing that are seen: through the letters of a name, nobody reads it any more. A straight one is its box ;
  // a curve, a circle, a line that fades is followed from place to place. A line cut by a shape or under a veil laid over it is
  // not judged: where it goes is not where it is seen.
  const voiles = [...scene.querySelectorAll('.fx-scene-dessin rect')].filter(
    (e) => getComputedStyle(e).fill.startsWith('url') && opacite(e) > VU,
  );
  const sousVoile = (e: Element, r: DOMRect) =>
    voiles.some((v) => (e.compareDocumentPosition(v) & 4) > 0 && dedans(r, v.getBoundingClientRect())); // prettier-ignore
  const traits = [
    ...scene.querySelectorAll<SVGGeometryElement>('.fx-scene-dessin :is(path, line, circle)'),
  ].flatMap((e) => {
    if (e.closest('[clip-path], [mask], clipPath, mask')) return [];
    const [t, s] = [e.getBoundingClientRect(), getComputedStyle(e)];
    const vu = opacite(e) * Number(s.strokeOpacity || 1);
    const encre = vu > ENCRE && Math.max(t.width, t.height) > 1 ? encreDe(e, s.stroke) : null;
    if (!encre) return [];
    const mince = Math.min(t.width, t.height) <= Math.max(1, parseFloat(s.strokeWidth) || 0) + 1;
    return [{ e, t, vu, encre, plein: mince && !s.stroke.startsWith('url') }];
  });
  const passeDans = ({ e, t, vu, encre, plein }: (typeof traits)[number], lettres: DOMRect) => {
    if (!croise(lettres, t, 0)) return false;
    if (plein) return true;
    const m = e.getScreenCTM?.();
    if (!m) return false;
    const long = e.getTotalLength();
    for (let d = 0; d <= long; d += PAS / (m.a || 1)) {
      const p = e.getPointAtLength(d);
      const [x, y] = [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f];
      if (x < lettres.left || x > lettres.right || y < lettres.top || y > lettres.bottom) continue;
      if (vu * encre(p.x, p.y) > ENCRE) return true;
    }
    return false;
  };
  /** The size of the letters of a name as they are seen: the stage is drawn once, then grown. */
  const corpsDe = (e: Element, r: DOMRect) =>
    (parseFloat(getComputedStyle(e).fontSize) || 16) * (r.height / ((e as HTMLElement).offsetHeight || r.height)); // prettier-ignore
  poses.forEach(({ e, r, main }, i) => {
    const zone = (e as HTMLElement).dataset['genre'] === 'zone';
    if (
      r.left < cadre.left - 1 ||
      r.right > cadre.right + 1 ||
      r.top < cadre.top - 1 ||
      r.bottom > cadre.bottom + 1
    )
      // prettier-ignore
      o.push(`sort de la scene : ${court(e)}`);
    if (main && (r.width < MIN - 0.5 || r.height < MIN - 0.5))
      o.push(`cible de moins de ${MIN} px : ${court(e)}`);
    const lettres = { left: r.left + 4, right: r.right - 4, top: r.top + r.height * AIR, bottom: r.bottom - r.height * AIR } as DOMRect; // prettier-ignore
    if (!main && traits.some((x) => passeDans(x, lettres) && !sousVoile(x.e, r)))
      o.push(`trait sur le nom : ${court(e)}`);
    if (main && fil && !zone && croise(r, fil, 3)) o.push(`sous la barre : ${court(e)}`);
    if (!zone && dite && dite.width > 0 && croise(r, dite, 1)) o.push(`sur la note : ${court(e)}`);
    if (!zone && r.bottom > haut + 3 && titres.some((t) => croise(r, t, 3)))
      o.push(`sous les mots : ${court(e)}`);
    for (const { e: f, r: s, main: autre } of poses.slice(i + 1)) {
      if (!croise(r, s, 2.5)) {
        const air = Math.max(s.top - r.bottom, r.top - s.bottom);
        const petite = Math.min(corpsDe(e, r), corpsDe(f, s));
        const [g, d] = [r.left - s.left, r.right - s.right];
        const unTexte = Math.min(Math.abs(g), Math.abs(d), Math.abs(g + d) / 2) < 2;
        const dessous = !main && !autre && r.left < s.right && s.left < r.right;
        if (dessous && !unTexte && air < ENTRE_NOMS * petite)
          o.push(`noms serres : ${court(e)} / ${court(f)}`);
        continue;
      }
      // Over a zone, anything ; under it, a name only: a button there would never be touched.
      const sousZone = !main && (f as HTMLElement).dataset['genre'] === 'zone' && dedans(r, s);
      if (!(zone && dedans(s, r)) && !sousZone) o.push(`chevauche : ${court(e)} / ${court(f)}`);
    }
  });
  return [...new Set(o)];
}
