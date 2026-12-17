import { open, readFile, realpath, stat, type FileHandle } from 'node:fs/promises';
import path from 'node:path';

import { cache } from 'react';

import {
  extensionMedia,
  MOMENTS_ILLUSTRATION,
  type MomentIllustration,
} from '@/lib/pedagogie/media-cles';
import { MODULES, moduleParcours, type ModuleId } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { versionDuFichier } from '@/lib/pedagogie/version-plaques';
import { etapesDuModule, videosPrincipales } from '@/lib/pedagogie/vue-parcours';

/**
 * The illustrations of Claude: the cover of each module and the thumbnail of each video, in the app's two themes,
 * from the private content repository (`illustrations/` under `PEDAGOGIE_MEDIA_RACINE`), never under `apps/` (the
 * app's repository is public). Their index, `illustrations/illustrations.json`, is the one authority: the images route
 * serves a file only while an entry names it, and a cover is drawn only when its parts run exactly from 1 to its
 * module's number of steps, read in parcours.ts and never in the drawing (the first PORT stopped on four parts drawn
 * for five steps). A cover completes with the member's progress: its ground always, its layers 1 to k at his step k,
 * and no layer above k ever reaches the page. Every image is served whole: the bytes the route serves are the file its
 * entry names (the line V of the gates 06, 07, 08, 10 and 11).
 */

export const PROVENANCE_ILLUSTRATION = 'illustration de Claude';
const THEMES = ['clair', 'sombre'] as const;
export type ThemeIllustration = (typeof THEMES)[number];

/**
 * One entry of the index, as the index fixes it: a module's cover (`slug`, a layer by its `partie`) or a video's
 * thumbnail.
 */
export type EntreeIllustration = {
  readonly slug: ModuleId | null;
  readonly id: string | null;
  readonly theme: ThemeIllustration;
  readonly fichier: string;
  readonly partie: number | null;
  /** A strong moment of the module (card 8, the mirror) ; null for its cover and for a thumbnail. */
  readonly moment: MomentIllustration | null;
};

/** The index read once: its valid entries whose file is on disk, and the version of each file (`versionDuFichier`). */
export type Illustrations = {
  readonly entrees: readonly EntreeIllustration[];
  readonly versions: Readonly<Partial<Record<string, string>>>;
};

/** One image in the two themes: the address of each file, at its version, through the one images route. */
export type ImageDeuxThemes = Readonly<Record<ThemeIllustration, string>>;

/** What the page draws: a ground, then the layers lit at the member's step (1 to k), never one above it. */
export type CouvertureServie = {
  readonly fond: ImageDeuxThemes;
  readonly calques: readonly ImageDeuxThemes[];
};

/** The covers of the modules that have their own, at the member's step, and the thumbnails of the videos. */
export type Couvertures = {
  readonly modules: Readonly<Partial<Record<ModuleId, CouvertureServie>>>;
  readonly videos: Readonly<Partial<Record<string, CouvertureServie>>>;
};

/** Where the member stands, as the steps of a module read it (`etapesDuModule`). */
export type OuDesEtapes = Parameters<typeof etapesDuModule>[1];

/**
 * What a read of the index finds wrong, by the name the formation's error barrier receives:
 * the index absent while the folder of its images exists, present but unreadable, of another form than a
 * list `illustrations`, or a raw entry refused, by the first rule it breaks (its provenance, its theme, its form, its
 * part). The page reports each name once per read ; the images route, which reads the same index, never reports.
 */
export type DefautIndex =
  | 'IndexAbsentError'
  | 'IndexIllisibleError'
  | 'IndexFormeError'
  | 'EntreeProvenanceError'
  | 'EntreeThemeError'
  | 'EntreeFormeError'
  | 'EntreePartieError';

/** A parsed index: its entries, and the names of what it holds wrong, each once. */
export type LectureIndex = {
  readonly entrees: readonly EntreeIllustration[];
  readonly defauts: readonly DefautIndex[];
};

export const SANS_ILLUSTRATIONS: Illustrations = { entrees: [], versions: {} };

const ID_VIDEO = /^[0-9]{6,12}$/;
const estModule = (x: unknown): x is ModuleId =>
  typeof x === 'string' && (MODULES as readonly string[]).includes(x);

/**
 * One raw entry, kept only as the index fixes it: provenance « illustration de Claude », a theme, a file name the
 * images
 * route accepts (flat, under `illustrations/`), exactly one of `slug` (a module of the path) and `id` (a video), and a
 * `partie` only on a cover's layer, a whole number from 1. Otherwise the name of the first rule it breaks.
 */
function entreeDe(brute: unknown): EntreeIllustration | DefautIndex {
  if (brute === null || typeof brute !== 'object') return 'EntreeFormeError';
  const { slug, id, theme, fichier, provenance, partie, moment } = brute as Record<string, unknown>;
  if (provenance !== PROVENANCE_ILLUSTRATION) return 'EntreeProvenanceError';
  const t = theme === 'clair' || theme === 'sombre' ? theme : null;
  if (t === null) return 'EntreeThemeError';
  if (typeof fichier !== 'string' || extensionMedia(`illustrations/${fichier}`) === null)
    return 'EntreeFormeError';
  const s = estModule(slug) && id === undefined ? slug : null;
  const v = typeof id === 'string' && ID_VIDEO.test(id) && slug === undefined ? id : null;
  if (s === null && v === null) return 'EntreeFormeError';
  const fond = partie === undefined || partie === null;
  const calque =
    s !== null && typeof partie === 'number' && Number.isInteger(partie) && partie >= 1;
  if (!fond && !calque) return 'EntreePartieError';
  // A moment belongs to a module and its file carries its name ; a cover's or a thumbnail's file never does
  // (else a moment's layer, indexed without its moment, would be drawn as a layer of the cover).
  const m =
    moment === undefined || moment === null
      ? null
      : estMoment(moment) && s !== null
        ? moment
        : undefined;
  if (m === undefined) return 'EntreeFormeError';
  if (m !== null && !fichier.startsWith(`${s}-${m}-`)) return 'EntreeFormeError';
  if (m === null && MOMENT_DANS_LE_NOM.test(fichier)) return 'EntreeFormeError';
  return {
    slug: s,
    id: v,
    theme: t,
    fichier,
    partie: calque ? (partie as number) : null,
    moment: m,
  };
}

const estMoment = (x: unknown): x is MomentIllustration =>
  typeof x === 'string' && Object.hasOwn(MOMENTS_ILLUSTRATION, x);

/** A file name that carries a moment (`<module>-<moment>(-pN)-<theme>`). */
const MOMENT_DANS_LE_NOM = new RegExp(
  `-(?:${Object.keys(MOMENTS_ILLUSTRATION).join('|')})(?:-p[0-9]+)?-(?:clair|sombre)\\.`,
);

/** A parsed index: its entries and, once each, the names of what it holds wrong (no list: `IndexFormeError`). */
export function lectureDeLIndex(brut: unknown): LectureIndex {
  const liste =
    brut !== null && typeof brut === 'object'
      ? (brut as { illustrations?: unknown }).illustrations
      : undefined;
  if (!Array.isArray(liste)) return { entrees: [], defauts: ['IndexFormeError'] };
  const entrees: EntreeIllustration[] = [];
  const defauts = new Set<DefautIndex>();
  for (const brute of liste) {
    const e = entreeDe(brute);
    if (typeof e === 'string') defauts.add(e);
    else entrees.push(e);
  }
  return { entrees, defauts: [...defauts] };
}

/** The entries in a parsed index, and only them: any other entry is none, never served, never drawn. */
export function entreesDeLIndex(brut: unknown): EntreeIllustration[] {
  return [...lectureDeLIndex(brut).entrees];
}

/** The real path of a name under `illustrations/`, kept only while it stays under the real root (the route's rule). */
async function sousLaRacine(racineReelle: string, nom: string): Promise<string | null> {
  try {
    const f = await realpath(path.join(racineReelle, 'illustrations', nom));
    return f.startsWith(racineReelle + path.sep) ? f : null;
  } catch {
    return null;
  }
}

/** An index present but unreadable (not a file, not JSON): no entry, and its name. */
const ILLISIBLE: LectureIndex = { entrees: [], defauts: ['IndexIllisibleError'] };

/** The last index parsed, with its fingerprint (its real path, its size and its date): parsed again once they change. */
let indexLu: { readonly empreinte: string; readonly lecture: LectureIndex } | null = null;

/**
 * The index under this real root, parsed ; null when it is missing. The images route asks for it at each image: it is
 * parsed again only when its fingerprint changes.
 */
async function lectureSous(racineReelle: string): Promise<LectureIndex | null> {
  const f = await sousLaRacine(racineReelle, 'illustrations.json');
  if (!f) return null;
  // One descriptor: the fingerprint and the text parsed are those of one file, even one replaced in between.
  let fichier: FileHandle;
  try {
    fichier = await open(f, 'r');
  } catch {
    return ILLISIBLE;
  }
  try {
    const empreinte = `${f}\n${versionDuFichier(await fichier.stat())}`;
    if (indexLu?.empreinte === empreinte) return indexLu.lecture;
    const lecture = lectureDeLIndex(JSON.parse(await readFile(fichier, 'utf8')));
    indexLu = { empreinte, lecture };
    return lecture;
  } catch {
    return ILLISIBLE;
  } finally {
    await fichier.close().catch(() => {});
  }
}

/**
 * The valid entries of the index under this real root, for the images route ; none when it is missing or unreadable.
 * The route reports nothing: what the index holds wrong, the page reports it, once per request.
 */
export async function entreesSous(racineReelle: string): Promise<readonly EntreeIllustration[]> {
  return (await lectureSous(racineReelle))?.entrees ?? [];
}

/** The folder of the images under the real root: a real folder, under it. */
async function dossierDesImages(racineReelle: string): Promise<boolean> {
  try {
    const d = await realpath(path.join(racineReelle, 'illustrations'));
    return d.startsWith(racineReelle + path.sep) && (await stat(d)).isDirectory();
  } catch {
    return false;
  }
}

/**
 * The index and the versions of its files, read once per render: React's `cache` keeps them for one server request,
 * so the page and the two blocks of the tab share one read. What that read finds wrong goes to the formation's
 * error barrier by its name alone, never in silence: an index unreadable or of another form, a raw entry
 * refused, and the folder of the images without its index (a configuration at odds with itself). An entry whose
 * file is missing is dropped: the page never asks for an address that would answer 404 ; a cover or a thumbnail the
 * index names but can no longer draw whole is reported too. No root (a test, a closed environment), or no folder
 * of images: no illustration, nothing to report.
 */
export const lireIllustrations = cache(async function lireIllustrations(): Promise<Illustrations> {
  const racine = process.env.PEDAGOGIE_MEDIA_RACINE;
  if (!racine) return SANS_ILLUSTRATIONS;
  let racineReelle: string;
  try {
    racineReelle = await realpath(racine);
  } catch {
    return SANS_ILLUSTRATIONS;
  }
  const lecture = await lectureSous(racineReelle);
  if (lecture === null) {
    if (await dossierDesImages(racineReelle)) signaler('IndexAbsentError');
    return SANS_ILLUSTRATIONS;
  }
  for (const defaut of lecture.defauts) signaler(defaut);
  const { entrees } = lecture;
  const versions: Record<string, string> = {};
  await Promise.all(
    [...new Set(entrees.map((e) => e.fichier))].map(async (nom) => {
      const f = await sousLaRacine(racineReelle, nom);
      if (!f) return;
      try {
        const s = await stat(f);
        if (s.isFile()) versions[nom] = versionDuFichier(s);
      } catch {
        // Unreadable: no version, so no address.
      }
    }),
  );
  const ix = { entrees: entrees.filter((e) => versions[e.fichier] !== undefined), versions };
  signalerIncompletes(entrees, ix);
  return ix;
});

/** An error the barrier reports by its name alone (`rapporterErreur` keeps nothing else). */
function signaler(
  nom:
    | DefautIndex
    | 'CouvertureIncompleteError'
    | 'MiniatureIncompleteError'
    | 'MomentIncompletError',
): void {
  const e = new Error(nom);
  e.name = nom;
  rapporterErreur('formation.illustrations', e);
}

/**
 * A module or a video the index names whose cover or thumbnail cannot be drawn whole (a part, a theme or a file
 * missing): the page shows its calm tile or nothing (no plate any more, REGLES l.536), and the barrier says it.
 */
function signalerIncompletes(nommees: readonly EntreeIllustration[], ix: Illustrations): void {
  // A moment's entries name a module but are not its cover: a module with a moment and no cover has none
  // to report, and a moment that cannot be drawn whole is reported by its own name.
  const slugs = new Set(
    nommees.flatMap((e) => (e.slug === null || e.moment !== null ? [] : [e.slug])),
  );
  const ids = new Set(nommees.flatMap((e) => (e.id === null ? [] : [e.id])));
  if ([...slugs].some((s) => couvertureDe(ix, s, 0) === null))
    signaler('CouvertureIncompleteError');
  if ([...ids].some((id) => miniatureDe(ix, id) === null)) signaler('MiniatureIncompleteError');
  if (
    nommees.some(
      (e) => e.slug !== null && e.moment !== null && momentFortDe(ix, e.slug, e.moment) === null,
    )
  )
    signaler('MomentIncompletError');
}

function adresse(nom: string, version: string | undefined): string {
  const a = `/api/media-pedagogie/illustrations/${nom}`;
  return version ? `${a}?v=${encodeURIComponent(version)}` : a;
}

/** The one entry of each theme that `garde` selects, or null when a theme has none or more than one. */
function image(
  ix: Illustrations,
  garde: (e: EntreeIllustration) => boolean,
): ImageDeuxThemes | null {
  const [clair, sombre] = THEMES.map((t) => {
    const e = ix.entrees.filter((x) => x.theme === t && garde(x));
    return e.length === 1 ? adresse(e[0]!.fichier, ix.versions[e[0]!.fichier]) : null;
  });
  return clair && sombre ? { clair, sombre } : null;
}

/**
 * The cover of a module at `faites` steps done: its ground, then its layers 1 to k (k = `faites`, kept between 0 and
 * the module's number of steps). Null unless the index holds, in each theme, one ground and one layer for each part
 * from 1 to that number, and none above it: no cover that completes, a calm tile instead (couverture-se-complete).
 */
export function couvertureDe(
  ix: Illustrations,
  slug: ModuleId,
  faites: number,
): CouvertureServie | null {
  // A moment's entries carry the module's slug too ; the cover reads its own only (`moment === null`).
  const couv = (e: EntreeIllustration) => e.slug === slug && e.moment === null;
  const fond = image(ix, (e) => couv(e) && e.partie === null);
  if (!fond) return null;
  const n = moduleParcours(slug).etapes.length;
  if (ix.entrees.some((e) => couv(e) && e.partie !== null && e.partie > n)) return null;
  const calques = Array.from({ length: n }, (_, i) =>
    image(ix, (e) => couv(e) && e.partie === i + 1),
  ).filter((c): c is ImageDeuxThemes => c !== null);
  if (calques.length !== n) return null;
  const k = Number.isFinite(faites) ? Math.min(n, Math.max(0, Math.trunc(faites))) : 0;
  return { fond, calques: calques.slice(0, k) };
}

/**
 * A strong moment of a module (card 8, the mirror), served whole: its ground and its layers 1 to N, N the
 * moment's number in `MOMENTS_ILLUSTRATION`, never according to the member's step (the screen reveals them in turn).
 * Null unless the index holds, in each theme, one ground and exactly one layer for each part from 1 to N, and none
 * above it: no half moment, nothing drawn instead.
 */
export function momentFortDe(
  ix: Illustrations,
  slug: ModuleId,
  moment: MomentIllustration,
): CouvertureServie | null {
  const du = (e: EntreeIllustration) => e.slug === slug && e.moment === moment;
  const fond = image(ix, (e) => du(e) && e.partie === null);
  if (!fond) return null;
  const n = MOMENTS_ILLUSTRATION[moment];
  if (ix.entrees.some((e) => du(e) && e.partie !== null && e.partie > n)) return null;
  const calques = Array.from({ length: n }, (_, i) =>
    image(ix, (e) => du(e) && e.partie === i + 1),
  ).filter((c): c is ImageDeuxThemes => c !== null);
  return calques.length === n ? { fond, calques } : null;
}

/**
 * The card that carries a moment, by its NAME in the module, never by its rank (a reordered module would move the
 * image to another card): card 8 of module 1, « L'indépendance » (product decision: the module's peak).
 */
export const MOMENT_DE_CARTE: Readonly<
  Partial<Record<ModuleId, Readonly<Record<string, MomentIllustration>>>>
> = { 'independance-education': { 'l-independance': 'carte-8' } };

/** A card's strong moment as its screen draws it: its name (its text for a screen reader) and its illustration. */
export type MomentDeLaCarte = {
  readonly nom: MomentIllustration;
  readonly illustration: CouvertureServie;
};

/** The moment of a card, drawn whole, when the card carries one and the index holds it whole ; null otherwise. */
export function momentDeLaCarte(
  ix: Illustrations,
  slug: ModuleId,
  carte: string,
): MomentDeLaCarte | null {
  // A card named like a property of every object (`constructor`) reads a function here: no entry carries it, so null.
  const nom = MOMENT_DE_CARTE[slug]?.[carte];
  const illustration = nom ? momentFortDe(ix, slug, nom) : null;
  return nom && illustration ? { nom, illustration } : null;
}

/** The thumbnail of a video: whole, in the two themes ; null without its two entries. */
export function miniatureDe(ix: Illustrations, vimeoId: string): CouvertureServie | null {
  const fond = image(ix, (e) => e.id === vimeoId);
  return fond ? { fond, calques: [] } : null;
}

/** The steps of a module done, as the one progress reader says them (`etapesDuModule`, from `ouEnEst`). */
export function etapesFaites(id: ModuleId, ou: OuDesEtapes): number {
  return etapesDuModule(id, ou).filter((e) => e.etat === 'faite').length;
}

/** Each module's cover at the member's step, when it has one, and each video's thumbnail. */
export function couverturesDu(ix: Illustrations, ou: OuDesEtapes): Couvertures {
  const modules: Partial<Record<ModuleId, CouvertureServie>> = {};
  for (const id of MODULES) {
    const c = couvertureDe(ix, id, etapesFaites(id, ou));
    if (c) modules[id] = c;
  }
  const videos: Partial<Record<string, CouvertureServie>> = {};
  for (const id of new Set(ix.entrees.flatMap((e) => (e.id === null ? [] : [e.id])))) {
    const m = miniatureDe(ix, id);
    if (m) videos[id] = m;
  }
  return { modules, videos };
}

/** The covers and thumbnails of a render, read once (the index, then the versions of its files). */
export async function lireCouvertures(ou: OuDesEtapes): Promise<Couvertures> {
  return couverturesDu(await lireIllustrations(), ou);
}

/**
 * The thumbnails of a module's principal videos, in their order, those the index holds whole: small, in the line
 * of the video step (the poster of the module draws the living light of style A, never an image).
 */
export function miniaturesDu(c: Couvertures, id: ModuleId): CouvertureServie[] {
  return videosPrincipales(id).flatMap((v) => {
    const m = c.videos[v.vimeoId];
    return m ? [m] : [];
  });
}
