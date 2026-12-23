/**
 * Candles that go from turn to turn: each leg says where the price goes and in how many candles, the draw makes what is
 * between. Every candle goes the way of its leg and opens where the last one closed. Pure, prices rising as they are named.
 */
export interface Jambe {
  readonly prix: number;
  readonly n: number;
}
export interface Cours {
  readonly ouvre: number;
  readonly ferme: number;
  readonly haut: number;
  readonly bas: number;
}

export function coursDe(depart: number, jambes: readonly Jambe[], tirage: () => number): Cours[] {
  const entre = (a: number, b: number) => a + (b - a) * tirage();
  const cours: Cours[] = [];
  let prix = depart;
  for (const j of jambes) {
    const de = prix;
    // A short leg has candles of a size: one of them never makes the whole move.
    const ecart = j.n < 4 ? 0.25 : 0.65;
    const poids = Array.from({ length: j.n }, () => entre(1 - ecart, 1 + ecart));
    const somme = poids.reduce((s, p) => s + p, 0);
    let fait = 0;
    for (const p of poids) {
      fait += p;
      const ferme = de + ((j.prix - de) * fait) / somme;
      // A candle alone is a candle of commitment: hardly a wick. Among the others, one out of five hesitates.
      const meche = j.n === 1 ? 0.6 : tirage() < 0.2 ? 4.4 : 2.2;
      cours.push({
        ouvre: prix,
        ferme,
        haut: Math.max(prix, ferme) + meche * entre(0.3, 1),
        bas: Math.min(prix, ferme) - meche * entre(0.3, 1),
      });
      prix = ferme;
    }
  }
  return cours;
}
