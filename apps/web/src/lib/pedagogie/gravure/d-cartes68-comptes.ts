/**
 * Card 6, the hundred accounts on their board, ten by ten: where each stands, and the one soft line that follows the
 * member's count. Pure.
 */
export const CASE = 20;
export const COTE = CASE * 10;

/** The centre of the account `n` (1 to 100). */
export function centre(n: number): readonly [number, number] {
  return [(((n - 1) % 10) + 0.5) * CASE, (Math.floor((n - 1) / 10) + 0.5) * CASE];
}

/** The hundred accounts in one path, each a round point of the radius its place gives it. */
export function centPoints(rayon: (x: number, y: number) => number): string {
  return Array.from({ length: 100 }, (_, k) => {
    const [x, y] = centre(k + 1);
    const r = Number(rayon(x, y).toFixed(2));
    return `M${Number((x - r).toFixed(2))} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  }).join('');
}

/** A point nobody counted, a counted one, and all of them before his first count: the same, no place counts more. */
export const PETIT = 3;
export const AU_REPOS = 4.2;
export const PLEIN = 6.8;

/**
 * His line, where he stops at `n` (0 to 100): under the accounts he counts, over the others, one soft bend from one to
 * the other. A whole row leaves it straight. Always the same pieces, so it glides from one count to the next.
 */
export function limite(n: number): string {
  const rang = Math.floor(n / 10);
  const colonne = n % 10;
  const haut = rang * CASE;
  const bas = colonne === 0 ? haut : haut + CASE;
  const x = (colonne === 0 ? 1 : colonne) * CASE;
  const m = CASE / 2;
  return `M0 ${bas}L${x - m} ${bas}C${x} ${bas} ${x} ${haut} ${x + m} ${haut}L${COTE} ${haut}`;
}
