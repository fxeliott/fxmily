import { A_REVOIR, EpreuveSchema, SEANCE, VUES, type Bougie, type Epreuve } from './contenu.ts';

/**
 * An invented exam: markets drawn by a seed, no real price. Every price is odd or even by its place and none comes twice in a
 * market, so a price of the future found in a page is named without a doubt.
 */
const M = 'independance-education';
const alea = (graine: number) => {
  let x = graine * 7919 + 13;
  return () => ((x = (x * 48271) % 2147483647) / 2147483647) % 1;
};
/** `pente`, what each candle of the morning adds. */
export function marche(graine: number, pente: number, vif = 1): Bougie[] {
  const r = alea(graine);
  let p = 5000;
  const brut = Array.from({ length: VUES + SEANCE }, (_, i) => {
    const o = p;
    const c = o + (r() - 0.5) * 260 * vif + (i >= VUES ? pente : 0);
    const h = Math.max(o, c) + 8 + r() * 60 * vif;
    const l = Math.min(o, c) - 8 - r() * 60 * vif;
    p = c;
    return { o, h, l, c, f: (r() > 0.5 ? 1 : 0) as 0 | 1 };
  });
  const vues = brut.slice(0, VUES);
  const lo = Math.min(...vues.map((b) => b.l));
  const hi = Math.max(...vues.map((b) => b.h));
  const u = (v: number) => Math.round(((v - lo) / (hi - lo)) * 1000);
  return brut.map((b): Bougie => [u(b.o), u(b.h), u(b.l), u(b.c), b.f]);
}

/** A buy, or its mirror, lost at the stop ; `suivi`, entered at his line. */
function instant(n: number, sens: 'achat' | 'vente', suivi: boolean) {
  const plat = (o: number, c: number): Bougie => [o, Math.max(o, c) + 5, Math.min(o, c) - 5, c, 1];
  const b: Bougie[] = Array.from({ length: VUES + SEANCE }, (_, i) => plat(600 + (i % 3), 602));
  b[36] = suivi ? [600, 610, 480, 560, 1] : [600, 700, 590, 690, 1];
  for (let i = 37; i < 40; i++) b[i] = suivi ? plat(560, 550) : plat(690, 680);
  b[40] = suivi ? [550, 560, 380, 390, 1] : [680, 690, 560, 570, 1];
  for (let i = 41; i < 48; i++) b[i] = plat(suivi ? 390 : 570, suivi ? 395 : 575);
  const lu = { ligne: suivi ? 500 : 300, stop: suivi ? 400 : 590, entree: suivi ? 500 : 690 };
  const s = sens === 'achat' ? 1 : -1;
  const miroir = ([o, h, l, c, f]: Bougie): Bougie =>
    s > 0 ? [o, h, l, c, f] : [1000 - o, 1000 - l, 1000 - h, 1000 - c, f];
  const v = (x: number) => (s > 0 ? x : 1000 - x);
  return {
    id: `instant-0${n}`,
    nom: `un marché inventé pour l'instant ${n}, le ${n} mars 2031`,
    sens,
    ligne: v(lu.ligne),
    stop: v(lu.stop),
    entree: v(lu.entree),
    rangEntree: 36,
    rangSortie: 40,
    planSuivi: suivi,
    bougies: b.map(miroir),
  };
}

export const CARTE = 'la-regularite-bat-l-intensite';
export const epreuveInventee = (): Epreuve =>
  EpreuveSchema.parse({
    version: 1,
    source: 'Des marchés tirés au sort par une graine, aucun prix réel.',
    objectifs: {
      [`${M}.juger-sur-le-plan`]: ['instant', 'case'],
      [`${M}.rediger-sa-reunion-du-matin`]: ['cherche'],
      [`${M}.decider-seul`]: ['matin'],
    },
    risque: { carte: CARTE, nom: 'risque' },
    revoir: Object.fromEntries(
      A_REVOIR.map((g) => [g, { carte: CARTE, titre: `Le passage ${g}`, seconde: 60 }]),
    ),
    matins: [1, 2, 3, 4, 5, 6].map((n) => ({
      id: `matin-0${n}`,
      nom: `un marché inventé numéro ${n}, le ${n} février 2031`,
      bougies: marche(n, [90, -90, 0, 160, -160, 20][n - 1]!),
    })),
    instants: [
      instant(1, 'achat', true),
      instant(2, 'vente', false),
      instant(3, 'vente', true),
      instant(4, 'achat', false),
    ],
  });
