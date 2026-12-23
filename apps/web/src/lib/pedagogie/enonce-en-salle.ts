/**
 * A text cut for a screen that shows one thing at a time, never rewritten: the pieces put back together are the text, sign for
 * sign. Pure.
 */

/** Where each sentence ends, the space that follows included. A sign inside a quote still open ends nothing. */
function coupes(texte: string): readonly number[] {
  const fins: number[] = [];
  for (const m of texte.matchAll(/[.?!…](?:\s?»)?(?:\s+|$)/g)) {
    const fin = m.index + m[0].length;
    const lu = texte.slice(0, fin);
    if (lu.split('«').length === lu.split('»').length) fins.push(fin);
  }
  return fins;
}

/** A statement: what is told, then what is asked, its last sentence. One sentence alone is what is asked. */
export function recitEtDemande(enonce: string): {
  readonly recit: string;
  readonly demande: string;
} {
  const ici = coupes(enonce)
    .filter((n) => n < enonce.length)
    .at(-1);
  return { recit: enonce.slice(0, ici ?? 0), demande: enonce.slice(ici ?? 0) };
}

/** A message: its first sentence, the title of its screen, then the rest. */
export function titreEtReste(message: string): { readonly titre: string; readonly reste: string } {
  const ici = coupes(message)[0] ?? message.length;
  return { titre: message.slice(0, ici).trimEnd(), reste: message.slice(ici) };
}

/** « 19 min », « 1 h 04 »: the seconds of a length the page writes, null when it is not one. */
export function secondesDe(duree: string): number | null {
  const m = /^(?:(\d+)\s*h\s*)?(\d+)?(?:\s*min)?$/.exec(duree.trim());
  const s = m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 : 0;
  return s > 0 ? s : null;
}

/** The passage a line names (« de 11:30 à 13:44 »), in seconds: what the image greys is what the member has just read. */
export function passageDit(ligne: string | undefined): readonly [number, number] | null {
  const m = /(\d+):(\d\d)\s+à\s+(\d+):(\d\d)/.exec(ligne ?? '');
  if (!m) return null;
  const [a, b, c, d] = m.slice(1).map(Number) as [number, number, number, number];
  return a * 60 + b < c * 60 + d ? [a * 60 + b, c * 60 + d] : null;
}
