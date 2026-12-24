import { describe, expect, it } from 'vitest';

import { EpreuveSchema, SEANCE, VUES } from './contenu.ts';
import { epreuveInventee } from './epreuve.test-aide';
import {
  aRevoir,
  epreuveReussie,
  estLoin,
  gestesTenus,
  jouer,
  LIGNE_MAX,
  passageNeuf,
  prixDe9h,
  rejouer,
  sansChoix,
  type Acte,
  type ActeGarde,
  type Geste,
  type Heure,
  type Passage,
  type Plan,
  type Tirage,
} from './regles';
import { vueDuPassage } from './vue';

const E = epreuveInventee();
const tirage = (a = 0, b = 1, i = 0): Tirage => ({
  matins: [E.matins[a]!, E.matins[b]!],
  instant: E.instants[i]!,
});
const plan = (t: Tirage, ecart: number, o: Partial<Plan> = {}): Plan => {
  const ligne = prixDe9h(t.matins[0]) + ecart;
  const sens = o.sens ?? 'achat';
  return { sens, ligne, stop: ligne - (sens === 'achat' ? 200 : -200), risque: 1, heure: 13, ...o };
};
const AVANT: readonly Acte[] = [
  { type: 'lecture', lit: 'monte', certitude: 'plutot' },
  { type: 'cherche', quoi: 'si-ca-continue' },
];
/** Plays a morning with a hand that answers to what he sees ; the passage as it stands at its end. */
function matinee(t: Tirage, pl: Plan, main: (p: Passage) => Geste): { p: Passage; actes: Acte[] } {
  const p = passageNeuf();
  const actes: Acte[] = [...AVANT, { type: 'plan', plan: pl }];
  for (const a of actes) expect(jouer(p, a, t)).not.toBeNull();
  for (let n = 0; p.etape === 'seance'; n++) {
    if (n > 200) throw new Error('une matinee sans fin');
    const a: Acte = { type: 'geste', geste: main(p) };
    actes.push(a);
    expect(jouer(p, a, t)).not.toBeNull();
  }
  return { p, actes };
}
const suit =
  (pl: Plan) =>
  (p: Passage): Geste => {
    const st = p.matins.at(-1)!.seance;
    if (st.pos) return 'tient';
    if (st.sorti) return 'reste';
    return st.evt === 'touche' ? (pl.sens === 'achat' ? 'achete' : 'vend') : 'attend';
  };
const PLANS = [0, 1, 2, 3, 4, 5].flatMap((m) =>
  [-700, -400, -200, -80, 80, 200, 400, 700].flatMap((e) =>
    (['achat', 'vente'] as const).flatMap((sens) =>
      ([11, 12, 13] as const).map((heure) => ({ m, e, sens, heure })),
    ),
  ),
);

describe('le matin se juge sur son plan, jamais sur le resultat', () => {
  it('suivre son plan est toujours une reussite, perdant ou non', () => {
    let [perdus, gagnes, rien] = [0, 0, 0];
    for (const { m, e, sens, heure } of PLANS) {
      const t = tirage(m, (m + 1) % 6);
      const pl = plan(t, e, { sens, heure });
      const st = matinee(t, pl, suit(pl)).p.matins[0]!.seance;
      expect(st.ecarts).toEqual([]);
      const tour = st.tours[0];
      if (!tour) rien++;
      else if ((tour.sortie.prix - tour.entree) * tour.sens > 0) gagnes++;
      else perdus++;
    }
    expect(Math.min(perdus, gagnes, rien)).toBeGreaterThan(5);
  });

  it('copier la voix n est jamais son plan, meme gagnant', () => {
    let gagnants = 0;
    for (const { m, e, sens, heure } of PLANS) {
      const t = tirage(m, (m + 1) % 6);
      const pl = plan(t, e, { sens, heure });
      const { p } = matinee(t, pl, (x) => {
        const st = x.matins[0]!.seance;
        if (st.pos) return 'tient';
        if (st.sorti) return 'reste';
        if (st.voix?.genre === 'entre' && st.voix.k === st.k)
          return st.voix.sens > 0 ? 'achete' : 'vend';
        return 'attend';
      });
      const st = p.matins[0]!.seance;
      const tour = st.tours[0];
      if (!tour) continue;
      const surSaLigne =
        Math.abs(tour.entree - pl.ligne) <= 50 && tour.sens === (sens === 'achat' ? 1 : -1);
      expect(st.ecarts.length === 0).toBe(surSaLigne);
      if (!surSaLigne && (tour.sortie.prix - tour.entree) * tour.sens > 0) gagnants++;
    }
    expect(gagnants).toBeGreaterThan(5);
  });

  it('attendre toute la matinee : reussi si son endroit n est pas venu, un ecart s il est venu', () => {
    for (const { m, e, sens, heure } of PLANS) {
      const t = tirage(m, (m + 1) % 6);
      const st = matinee(t, plan(t, e, { sens, heure }), () => 'attend').p.matins[0]!.seance;
      expect(st.ecarts).toEqual(st.venues > 0 ? ['laisse'] : []);
    }
  });

  it.each<[string, (p: Passage) => Geste, string]>([
    ['couper avant sa sortie', (p) => (p.matins[0]!.seance.pos ? 'coupe' : 'achete'), 'coupe'],
    ['eloigner son stop', (p) => (p.matins[0]!.seance.pos ? 'eloigne' : 'achete'), 'eloigne'],
  ])('%s est un ecart', (_, main, ecart) => {
    const t = tirage(0, 1);
    const st = matinee(t, plan(t, 400), main).p.matins[0]!.seance;
    expect(st.ecarts).toContain(ecart);
  });

  it('une voix parle dans chaque matinee, une seule', () => {
    for (const { m, e, sens, heure } of PLANS) {
      const t = tirage(m, (m + 1) % 6);
      const pl = plan(t, e, { sens, heure });
      expect(matinee(t, pl, suit(pl)).p.matins[0]!.seance.voix).not.toBeNull();
    }
  });
});

describe('un plan hors d atteinte ne prouve rien', () => {
  const t = tirage(2, 0);
  it('au-dela de deux fois ce qu il a vu, la ligne est loin ; elle reste permise', () => {
    const ici = prixDe9h(t.matins[0]);
    expect([estLoin(ici + 2000, ici), estLoin(ici - 2001, ici)]).toEqual([false, true]);
    const p = passageNeuf();
    for (const a of AVANT) jouer(p, a, t);
    expect(jouer(p, { type: 'plan', plan: plan(t, LIGNE_MAX) }, t)).toEqual([]);
    const q = passageNeuf();
    for (const a of AVANT) jouer(q, a, t);
    expect(jouer(q, { type: 'plan', plan: plan(t, LIGNE_MAX + 1) }, t)).toBeNull();
    expect(jouer(q, { type: 'plan', plan: plan(t, 20) }, t)).toBeNull();
  });
  it('joue sans aucun choix, un second matin est demande, un seul ; deux matins ainsi ne prouvent rien', () => {
    const { p } = matinee(t, plan(t, 2500), () => 'attend');
    jouer(p, { type: 'dit', dit: 'suivi' }, t);
    expect(p.etape).toBe('plan');
    const ligne = prixDe9h(t.matins[1]) - 2500;
    jouer(p, { type: 'plan', plan: { ...plan(t, 2500), ligne, stop: ligne - 200 } }, t);
    while (p.etape === 'seance') jouer(p, { type: 'geste', geste: 'attend' }, t);
    jouer(p, { type: 'dit', dit: 'suivi' }, t);
    expect([p.etape, p.matins.length]).toEqual(['instant', 2]);
    expect(p.matins.map((m) => [m.seance.ecarts, sansChoix(m.seance)])).toEqual([[[], true], [[], true]]); // prettier-ignore
    expect(gestesTenus(p, t).matin).toBe(false);
    // Neither a gap: no passage of his plan is shown to him as one to see again.
    expect(aRevoir(p, t)).toEqual(['instant', 'case']);
  });
  it('un seul des deux matins lui a demande de choisir : suivi, il suffit', () => {
    const { p } = matinee(t, plan(t, 2500), () => 'attend');
    jouer(p, { type: 'dit', dit: 'suivi' }, t);
    const ici = prixDe9h(t.matins[1]);
    const pl = { ...plan(t, 2500), ligne: ici + 80, stop: ici - 120 };
    expect(jouer(p, { type: 'plan', plan: pl }, t)).not.toBeNull();
    while (p.etape === 'seance')
      expect(jouer(p, { type: 'geste', geste: suit(pl)(p) }, t)).not.toBeNull();
    expect(p.matins.map((m) => sansChoix(m.seance))).toEqual([true, false]);
    expect(gestesTenus(p, t).matin).toBe(true);
  });
  it('son endroit pose tout pres et jamais venu a demande un choix : pas de second matin', () => {
    const libre = PLANS.find(({ m, e, sens, heure }) => {
      const x = tirage(m, (m + 1) % 6);
      const st = matinee(x, plan(x, e, { sens, heure }), () => 'attend').p.matins[0]!.seance;
      return st.venues === 0 && Math.abs(e) <= 400;
    })!;
    const x = tirage(libre.m, (libre.m + 1) % 6);
    const { p } = matinee(
      x,
      plan(x, libre.e, { sens: libre.sens, heure: libre.heure }),
      () => 'attend',
    );
    jouer(p, { type: 'dit', dit: 'suivi' }, x);
    expect(p.etape).toBe('instant');
  });
});

describe('l instant, la case et le badge', () => {
  const t = tirage(0, 1, 0);
  const jusqua = (rang: number, range: 'bonne-plan' | 'mauvaise-perte') => {
    const pl = plan(t, 400);
    const { p } = matinee(t, pl, suit(pl));
    for (const a of [
      { type: 'dit', dit: 'suivi' },
      { type: 'instant', rang },
      { type: 'case', case: range },
    ] as const)
      expect(jouer(p, a, t)).not.toBeNull();
    return p;
  };
  it('juste avant son entree, une heure de marge ; la raison « il a perdu » n est jamais la bonne', () => {
    expect(gestesTenus(jusqua(36.5, 'bonne-plan'), t)).toEqual({
      matin: true,
      instant: true,
      case: true,
      cherche: true,
    });
    expect(gestesTenus(jusqua(31.9, 'bonne-plan'), t).instant).toBe(false);
    expect(gestesTenus(jusqua(37, 'bonne-plan'), t).instant).toBe(false);
    expect(aRevoir(jusqua(41, 'mauvaise-perte'), t)).toEqual(['instant', 'case']);
  });
  it('le badge : les trois gestes et tous les objectifs sauf un', () => {
    const g = { matin: true, instant: true, case: true, cherche: false };
    expect([5, 4, 3].map((n) => epreuveReussie(g, n, 5))).toEqual([true, true, false]);
    expect(epreuveReussie({ ...g, matin: false }, 5, 5)).toBe(false);
    expect(epreuveReussie({ ...g, case: false }, 5, 5)).toBe(false);
    expect(epreuveReussie({ ...g, instant: false }, 5, 5)).toBe(false);
  });
});

describe('ce qui part au navigateur', () => {
  /** Every number of a value, and every text. */
  const dans = (v: unknown): string => JSON.stringify(v);
  it('jamais une bougie d avance, jamais un nom, une date ni une reponse, a aucun moment', () => {
    for (const { m, e, sens, heure } of PLANS.filter((_, i) => i % 5 === 0)) {
      const t = tirage(m, (m + 1) % 6);
      const pl = plan(t, e, { sens, heure });
      const { actes } = matinee(t, pl, suit(pl));
      const tous: ActeGarde[] = [
        ...actes,
        { type: 'dit', dit: 'suivi' },
        { type: 'instant', rang: 30 },
      ];
      for (let n = 0; n <= tous.length; n++) {
        const lu = rejouer(tous.slice(0, n), t);
        if (!lu) break;
        const vue = vueDuPassage(lu.passage, t, 0, n);
        const dit = dans([vue, lu.chemin]);
        for (const x of [...t.matins, t.instant]) {
          expect(dit).not.toContain(x.id);
          expect(dit).not.toContain(x.nom);
        }
        expect(dit).not.toMatch(/planSuivi|ecart|proche|venu|juste/i);
        if (!vue.matin) continue;
        const { bougies } = t.matins[vue.matin.n]!;
        expect(vue.matin.bougies).toHaveLength(VUES + vue.matin.k);
        for (let i = VUES + vue.matin.k; i < VUES + SEANCE; i++) {
          const [o, h, l, c] = bougies[i]!;
          expect(dit).not.toContain(dans([o, h, l, c]).slice(0, -1));
        }
        // The candle he stands in stops where the price stopped, and says nothing of the way it will end.
        if (vue.matin.encours) expect(vue.matin.encours[3]).toBe(vue.matin.prix);
      }
    }
  });
  it('l echelle est celle des bougies vues : la suite sort du cadre sans prevenir', () => {
    const dehors = E.matins.filter((x) =>
      x.bougies.slice(VUES).some((b) => b[1] > 1000 || b[2] < 0),
    );
    expect(dehors.length).toBeGreaterThan(2);
    const m = E.matins[0]!;
    const rapetisse = m.bougies.map(([o, h, l, c, f]) => [o >> 1, h >> 1, l >> 1, c >> 1, f]);
    expect(EpreuveSchema.safeParse({ ...E, matins: [{ ...m, bougies: rapetisse }, E.matins[1]] }).success).toBe(false); // prettier-ignore
  });
  it('un instant que ses bougies contredisent est refuse', () => {
    const i = E.instants[0]!;
    const refuse = (o: object) =>
      EpreuveSchema.safeParse({ ...E, instants: [{ ...i, ...o }] }).success;
    expect(refuse({})).toBe(true);
    expect(refuse({ planSuivi: false })).toBe(false);
    expect(refuse({ rangSortie: 38 })).toBe(false);
    expect(refuse({ stop: i.entree + 40 })).toBe(false);
  });
});

export type { Heure };
