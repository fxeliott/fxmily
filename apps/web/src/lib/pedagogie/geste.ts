/** Where a finger landed. */
export type Depart = { readonly x: number; readonly y: number };
type Doigt = { readonly clientX: number; readonly clientY: number };

const PRISE = 6;

export const departDe = (e: Doigt): Depart => ({ x: e.clientX, y: e.clientY });

/**
 * A finger holds a drawing once it has gone `PRISE` px sideways, and at least as far sideways as up or down: a thumb that
 * scrolls the page always leans a little.
 */
export function deCote(de: Depart, e: Doigt): boolean {
  const pas = Math.abs(e.clientX - de.x);
  return pas >= PRISE && pas >= Math.abs(e.clientY - de.y);
}
