/**
 * The subtitles of a video, as the browser reads them. Pure: no window, no clock ; the caller passes the position of the
 * player. The cut (two lines of 42 signs at most, one to seven seconds) is made and judged by the loader
 * (scripts/pedagogie/lib/sous-titres.mjs), never here.
 */
export type Passage = { readonly debutMs: number; readonly finMs: number };
export type SousTitre = Passage & {
  readonly texte: string;
  /** Said in the place of another person's words, which are never written. It stands alone in the text. */
  readonly membre?: true | undefined;
};
export type SousTitresServis = {
  readonly lignes: readonly SousTitre[];
  /** The moments of the video that left the course: they carry no subtitle, and the screen says so. */
  readonly retires: readonly Passage[];
};

/** Where the route answers, for one video. */
export const adresseSousTitres = (vimeoId: string): string =>
  `/api/formation/sous-titres/${encodeURIComponent(vimeoId)}`;

/** The rank of the passage that holds this moment, or -1 between two. The passages are in order and never overlap. */
export function rangA(passages: readonly Passage[], ms: number): number {
  let a = 0;
  let b = passages.length - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    const p = passages[m]!;
    if (ms < p.debutMs) b = m - 1;
    else if (ms >= p.finMs) a = m + 1;
    else return m;
  }
  return -1;
}

/** The rank of the last passage begun at this moment, between two included ; before the first one, the first. */
export function rangDepuis(passages: readonly Passage[], ms: number): number {
  return Math.max(0, passages.filter((p) => p.debutMs <= ms).length - 1);
}

/** Past this, a sentence that never ends (he speaks fast, the machine heard no stop) is cut at the end of a subtitle. */
const PHRASE_MAX = 260;

/**
 * The same words as a text to read: the subtitles joined into sentences, each with the moment it starts at. A sentence
 * stops at its own stop, before a moment that left the course, around the line said in the place of a member's words, or
 * at the first subtitle past `PHRASE_MAX`.
 */
export function phrases({ lignes, retires }: SousTitresServis): readonly SousTitre[] {
  const out: SousTitre[] = [];
  let ici: SousTitre | null = null;
  for (const l of lignes) {
    const saut = ici && retires.some((r) => r.debutMs >= ici!.finMs && r.finMs <= l.debutMs);
    if (ici && (saut || l.membre)) {
      out.push(ici);
      ici = null;
    }
    const texte = l.texte.replace(/\n/g, ' ');
    ici = ici
      ? { debutMs: ici.debutMs, finMs: l.finMs, texte: `${ici.texte} ${texte}` }
      : { ...l, texte };
    if (/[.?!…]["»)]*$/u.test(texte) || ici.texte.length > PHRASE_MAX) {
      out.push(ici);
      ici = null;
    }
  }
  return ici ? [...out, ici] : out;
}

/**
 * The long texts: drawn unseen in the place of the subtitle, they hold its height at any width and any letter size. Not
 * the longest alone: a shorter one, whose words fall badly at the end of a narrow line, can take one line more.
 */
export function cales(lignes: readonly SousTitre[], part = 0.7): readonly string[] {
  const long = Math.max(0, ...lignes.map((l) => l.texte.length));
  return [...new Set(lignes.map((l) => l.texte))].filter((t) => t.length >= long * part);
}
