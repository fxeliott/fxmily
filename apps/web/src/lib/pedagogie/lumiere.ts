/**
 * The curves of the drawings: smooth lines through points, and the ground under them. Pure and deterministic, so the same
 * path is drawn on the server, in the browser and on paper.
 */
export type Point = readonly [number, number];

const n = (v: number) => Number(v.toFixed(2)).toString();

/** A smooth path through every point, in order (a centripetal pull of a sixth on each side) ; '' without a point. */
export function courbe(points: readonly Point[]): string {
  const premier = points[0];
  if (!premier) return '';
  let d = `M${n(premier[0])} ${n(premier[1])}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const avant = points[i - 2] ?? a;
    const apres = points[i + 1] ?? b;
    d += `C${n(a[0] + (b[0] - avant[0]) / 6)} ${n(a[1] + (b[1] - avant[1]) / 6)} ${n(b[0] - (apres[0] - a[0]) / 6)} ${n(b[1] - (apres[1] - a[1]) / 6)} ${n(b[0])} ${n(b[1])}`;
  }
  return d;
}

/** The ground between the curve and a level, closed ; '' with fewer than two points. */
export function aire(points: readonly Point[], sol: number): string {
  const premier = points[0];
  const dernier = points[points.length - 1];
  if (!premier || !dernier || points.length < 2) return '';
  return `${courbe(points)}L${n(dernier[0])} ${n(sol)}L${n(premier[0])} ${n(sol)}Z`;
}

/** The ground between a line kept as it is (a path of an account: each corner is a fact) and a level, closed. */
export function surface(points: readonly Point[], sol: number): string {
  const premier = points[0];
  const dernier = points[points.length - 1];
  if (!premier || !dernier || points.length < 2) return '';
  const ligne = points.map(([px, py]) => `${n(px)} ${n(py)}`).join('L');
  return `M${ligne}L${n(dernier[0])} ${n(sol)}L${n(premier[0])} ${n(sol)}Z`;
}

/** The points of a path made of one move and cubic segments, drawn from left to right. */
function pointsDe(courbe: string): Point[] {
  const n = (courbe.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const points: Point[] = [];
  for (let i = 0; i + 7 < n.length; i += 6) {
    const p = (k: number) => n[i + k]!;
    for (let k = i === 0 ? 0 : 1; k <= 48; k++) {
      const t = k / 48;
      const u = 1 - t;
      const b = (o: number) =>
        u * u * u * p(o) +
        3 * u * u * t * p(o + 2) +
        3 * u * t * t * p(o + 4) +
        t * t * t * p(o + 6);
      points.push([b(0), b(1)]);
    }
  }
  return points;
}

function hauteurA(points: readonly Point[], x: number): number {
  let j = 0;
  while (j < points.length - 2 && points[j + 1]![0] < x) j++;
  const [xa, ya] = points[j]!;
  const [xb, yb] = points[j + 1]!;
  return xb === xa ? ya : ya + ((yb - ya) * (x - xa)) / (xb - xa);
}

/** The height of the curve at this share of its width, from 0 to 1 ; 0 for a curve with no point. */
export function hauteurDe(courbe: string, part: number): number {
  const points = pointsDe(courbe);
  const premier = points[0];
  const dernier = points[points.length - 1];
  if (!premier || !dernier) return 0;
  return hauteurA(points, premier[0] + (dernier[0] - premier[0]) * part);
}
