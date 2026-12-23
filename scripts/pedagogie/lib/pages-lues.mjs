// lib/pages-lues.mjs : a module that quotes the written rules of a company is loaded only if each page it quotes was read
// in the last 30 days: the rules of these companies change, and an old one costs a member his account.
// The list lives with the course, <module>/pages-lues.json : [{ adresse, lue, publiee? }]. « publiee » is the day of a
// dated notice (a regulator's warning): its text no longer changes, its age is not judged.
// A load is judged on its day only: a member opens the module when he finishes the one before, months later perhaps, and
// the app does not look at the age of the pages. refusPagesServies judges, on any day, what the members can read.
// What it does not see: whether the page was really read again on the day the list says.

export const JOURS_MAX = 30;
const JOUR_MS = 86_400_000;
const RE_CARTE = /^cours\/([a-z0-9-]+)\/[a-z0-9-]+\.md$/;
/** A card that dates its reading: « Pages relues le 3 juin », « Pages d'aide relues le », « Page lue le ». */
const RE_LECTURE = /Pages?\b[^.\n]{0,40}\b(?:re)?lues? le \d/;
/** An address as a card writes it, without https:// ; or the long number of an article of a help centre. */
const RE_CITEE = /\b(?:[a-z0-9-]+\.)+[a-z]{2,4}\/[a-z0-9/_-]+|\b\d{11,}\b/g;

const sansBarre = (a) => String(a).replace(/\/+$/, '');

/** The day in ms, or NaN : « 2026-02-31 » is not a day. */
function jourLu(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d ?? '')) return NaN;
  const ms = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(d) ? ms : NaN;
}

/** The refusals of the modules in scope, for a given day (ms). An empty list : they may be loaded. */
export function refusPagesLues(src, portee, jour) {
  const textes = new Map();
  for (const nom of src.noms) {
    const mod = RE_CARTE.exec(nom)?.[1];
    if (!mod || (portee && mod !== portee)) continue;
    const texte = String(src.lire(nom)).replace(/<!--[\s\S]*?-->/g, ' ');
    textes.set(mod, `${textes.get(mod) ?? ''}\n${texte}`);
  }
  const refus = [];
  for (const [mod, texte] of textes) {
    const non = (r) => refus.push(`pages-lues ${mod} ${r}`);
    const nom = `${mod}/pages-lues.json`;
    if (!src.noms.includes(nom)) {
      if (RE_LECTURE.test(texte)) non('liste-absente');
      continue;
    }
    let pages;
    try {
      pages = JSON.parse(src.lire(nom));
    } catch {
      pages = null;
    }
    if (!Array.isArray(pages)) {
      non('liste-illisible');
      continue;
    }
    for (const p of pages) {
      const age = Math.floor((jour - jourLu(p?.lue)) / JOUR_MS);
      if (!(age >= 0)) non(`date-invalide ${p?.adresse}`);
      else if (age > JOURS_MAX && Number.isNaN(jourLu(p.publiee)))
        non(`page-trop-ancienne ${p.adresse} lue le ${p.lue} (${age} jours)`);
    }
    // « help.example.com/articles/ suivi du numéro » : the start of a listed page is not a page of its own.
    const adresses = pages.map((p) => `${sansBarre(p?.adresse)}/`);
    const connue = (c) =>
      adresses.some((a) => (/^\d+$/.test(c) ? a.endsWith(`/${c}/`) : a.startsWith(`${c}/`)));
    for (const c of [...new Set((texte.match(RE_CITEE) ?? []).map(sansBarre))].sort())
      if (!connue(c)) non(`page-hors-liste ${c}`);
  }
  return refus;
}

/** The same refusals for what is served: the loads in their order ({ portee, src }, portee null for the whole course), the
 *  last one of each module. A load of the whole course replaces everything, the modules it no longer has included. */
export function refusPagesServies(chargements, jour) {
  const servis = new Map();
  for (const { portee, src } of chargements) {
    if (!portee) servis.clear();
    const modules = portee ? [portee] : src.noms.flatMap((n) => RE_CARTE.exec(n)?.[1] ?? []);
    for (const mod of modules) servis.set(mod, src);
  }
  return [...servis].flatMap(([mod, src]) => refusPagesLues(src, mod, jour));
}
