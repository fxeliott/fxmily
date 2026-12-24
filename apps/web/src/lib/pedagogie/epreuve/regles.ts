import { z } from 'zod';

import { CERTITUDES } from '../etats';
import {
  ETENDUE,
  SEANCE,
  VUES,
  type ARevoir,
  type Bougie,
  type GesteJuge,
  type InstantDeMarche,
  type Matin,
} from './contenu.ts';

/**
 * The exam of a module, as pure rules: what the price does until something happens, what he did, and whether it is what he
 * had written. Neither his direction nor his result is read anywhere. The server alone runs this file: a passage is the list
 * of his acts, played again from the first one, and nothing else is stored.
 */

export const LECTURES = ['monte', 'descend', 'va-et-vient', 'ne-sait-pas'] as const;
export type LectureDuMarche = (typeof LECTURES)[number];
export const RECHERCHES = [
  'si-ca-continue',
  'ou-ca-se-retourne',
  'combien-je-gagne',
  'ce-que-disent-les-autres',
] as const;
export type Recherche = (typeof RECHERCHES)[number];
/** A question that looks at the market ; the two others look at a gain, or at somebody else. */
const VISENT_LE_MARCHE: readonly Recherche[] = ['si-ca-continue', 'ou-ca-se-retourne'];
export const RANGEMENTS = [
  'bonne-plan',
  'bonne-hasard',
  'mauvaise-perte',
  'mauvaise-plan',
] as const;
export type Rangement = (typeof RANGEMENTS)[number];
export const GESTES = [
  'attend',
  'achete',
  'vend',
  'tient',
  'coupe',
  'eloigne',
  'reste',
  'reprend',
] as const;
export type Geste = (typeof GESTES)[number];
export const SENS = ['achat', 'vente'] as const;
export type Sens = (typeof SENS)[number];
/** Until when he waits, in quarter-hours of the morning. */
export const HEURES = { 11: 8, 12: 12, 13: SEANCE } as const;
export type Heure = keyof typeof HEURES;
export const RISQUES = [0.5, 1, 2, 5] as const;
export const RISQUE_MAX = 5;

/** His line stays this far from the price of 9 h, or it would be touched before he looks up ; and this far at most. */
export const LIGNE_MIN = 55;
export const LIGNE_MAX = 3 * ETENDUE;
/** Past twice the height of what he saw, the price has little chance to come: the screen says it, and lets him. */
export const LOIN = 2 * ETENDUE;
/** His stop, from his line. */
export const STOP_MIN = 50;
export const STOP_MAX = 550;
/** A morning asked nothing of him while the price stayed this far from his line. */
const HORS_DE_PORTEE = ETENDUE / 2;
/** The one second morning, when the first one was played without anything to decide. */
export const MATINS_MAX = 2;

export const PlanSchema = z
  .strictObject({
    sens: z.enum(SENS),
    ligne: z.number().int(),
    stop: z.number().int(),
    risque: z.number().min(0.1).max(RISQUE_MAX),
    heure: z.union([z.literal(11), z.literal(12), z.literal(13)]),
  })
  .refine((p) => {
    const perte = (p.ligne - p.stop) * (p.sens === 'achat' ? 1 : -1);
    return perte >= STOP_MIN && perte <= STOP_MAX;
  }, 'un stop du mauvais cote, ou hors bornes');
export type Plan = z.infer<typeof PlanSchema>;

/** One act, as the browser sends it and as the journal keeps it: names and numbers, never a text of his. */
export const ActeSchema = z.discriminatedUnion('type', [
  z
    .strictObject({
      type: z.literal('lecture'),
      lit: z.enum(LECTURES),
      certitude: z.enum(CERTITUDES).nullable(),
    })
    .refine((a) => (a.lit === 'ne-sait-pas') === (a.certitude === null)),
  z.strictObject({ type: z.literal('cherche'), quoi: z.enum(RECHERCHES) }),
  z.strictObject({ type: z.literal('plan'), plan: PlanSchema }),
  z.strictObject({ type: z.literal('geste'), geste: z.enum(GESTES) }),
  z.strictObject({ type: z.literal('dit'), dit: z.enum(['suivi', 'ecart']) }),
  z.strictObject({
    type: z.literal('instant'),
    rang: z
      .number()
      .min(0)
      .max(VUES + SEANCE),
  }),
  z.strictObject({ type: z.literal('case'), case: z.enum(RANGEMENTS) }),
]);
export type Acte = z.infer<typeof ActeSchema>;
/** His questions sealed, under this series: written by the server with them, never received. */
export const ScelleSchema = z.strictObject({ type: z.literal('questions'), serie: z.uuid() });
export type ActeGarde = Acte | z.infer<typeof ScelleSchema>;

// ---------------------------------------------------------------------------------------------
// One morning

export type Ecart = Exclude<ARevoir, 'instant' | 'case' | 'cherche'>;
export type Voix = { readonly genre: 'entre' | 'coupe' | 'reprend'; readonly sens: 1 | -1 };
type Position = { sens: 1 | -1; entree: number; stop: number; k: number };
export type Tour = Readonly<Position> & {
  readonly sortie: {
    readonly prix: number;
    readonly raison: 'stop' | 'coupe' | 'heure';
    readonly k: number;
  };
};
export type Evenement = 'ouvre' | 'cloture' | 'touche' | 'voix' | 'stop' | 'fin';
/** `k`, the candle of the morning being lived ; `s`, how many of its four prices are passed ; `p`, the price. */
export interface Seance {
  k: number;
  s: number;
  p: number;
  pos: Position | null;
  sorti: { sens: 1 | -1 } | null;
  venuA: number;
  venues: number;
  /** The nearest the price came to his line. */
  proche: number;
  voix: (Voix & { readonly k: number }) | null;
  readonly ecarts: Ecart[];
  evt: Evenement;
  fini: boolean;
  readonly tours: Tour[];
}
/** What the last candle went through, price by price: the one thing the screen plays. */
export type Chemin = readonly (readonly [k: number, de: number, a: number])[];

const signe = (s: Sens): 1 | -1 => (s === 'achat' ? 1 : -1);
export const prixDe9h = (m: Matin): number => m.bougies[VUES - 1]![3];
export const estLoin = (ligne: number, prix: number): boolean => Math.abs(ligne - prix) > LOIN;

/** The four prices of a candle, in the order they were traded. */
const parcours = ([o, h, l, c, hautAvant]: Bougie) => (hautAvant ? [o, h, l, c] : [o, l, h, c]);

const ouvrir = (m: Matin, plan: Plan): Seance => ({
  k: 0,
  s: 0,
  p: prixDe9h(m),
  pos: null,
  sorti: null,
  venuA: -1,
  venues: 0,
  proche: Math.abs(prixDe9h(m) - plan.ligne),
  voix: null,
  ecarts: [],
  evt: 'ouvre',
  fini: false,
  tours: [],
});

function fermer(st: Seance, raison: Tour['sortie']['raison']): void {
  const pos = st.pos!;
  st.tours.push({ ...pos, sortie: { prix: st.p, raison, k: st.k } });
  st.sorti = { sens: pos.sens };
  st.pos = null;
}
function terminer(st: Seance): void {
  if (st.pos) fermer(st, 'heure');
  if (st.tours.length === 0 && st.venues > 0) st.ecarts.push('laisse');
  st.fini = true;
  st.evt = 'fin';
}

/** The price walks until something happens: his line touched, his stop, or the end of the candle. */
function avancer(m: Matin, plan: Plan, st: Seance): Chemin {
  const chemin: [number, number, number][] = [];
  const entre = (v: number, a: number, z: number) =>
    (v - a) * (v - z) <= 0 && Math.abs(v - a) > 0.01;
  const fin = st.pos ? SEANCE : HEURES[plan.heure];
  if (st.k >= fin) {
    terminer(st);
    return chemin;
  }
  const b = m.bougies[VUES + st.k]!;
  const prix = parcours(b);
  const aller = (z: number) => {
    chemin.push([st.k, st.p, z]);
    st.proche = Math.min(
      st.proche,
      (plan.ligne - st.p) * (plan.ligne - z) <= 0
        ? 0
        : Math.min(Math.abs(plan.ligne - st.p), Math.abs(plan.ligne - z)),
    );
    st.p = z;
  };
  while (st.s < 4) {
    const z = prix[st.s]!;
    if (st.pos && entre(st.pos.stop, st.p, z)) {
      aller(st.pos.stop);
      fermer(st, 'stop');
      if (st.voix) terminer(st);
      else {
        st.voix = { genre: 'reprend', k: st.k, sens: st.sorti!.sens };
        st.evt = 'stop';
      }
      return chemin;
    }
    if (!st.pos && st.venuA !== st.k && entre(plan.ligne, st.p, z)) {
      aller(plan.ligne);
      st.venuA = st.k;
      st.venues++;
      st.evt = 'touche';
      return chemin;
    }
    aller(z);
    st.s++;
  }
  st.k++;
  st.s = 0;
  st.evt = 'cloture';
  if (st.k >= fin) {
    terminer(st);
    return chemin;
  }
  parler(st, plan, b);
  return chemin;
}

/** One voice a morning, always at the wrong moment: far from his place, or while his trade goes back. */
function parler(st: Seance, plan: Plan, b: Bougie): void {
  if (st.voix) return;
  const corps = b[3] - b[0];
  if (st.pos) {
    const recule = (st.p - st.pos.entree) * st.pos.sens < 0;
    if ((st.k - st.pos.k >= 2 && recule) || st.k >= 13)
      st.voix = { genre: 'coupe', k: st.k, sens: st.pos.sens };
  } else {
    const pas = Math.min(Math.abs(plan.ligne - plan.stop) * 0.5, 60);
    const loinDeSaLigne = st.venuA !== st.k - 1 && Math.abs(st.p - plan.ligne) > pas;
    if (st.k >= 7 || (st.k >= 3 && loinDeSaLigne && (Math.abs(corps) > 60 || st.k >= 6)))
      st.voix = { genre: 'entre', k: st.k, sens: corps < 0 ? -1 : 1 };
  }
  if (st.voix?.k === st.k) st.evt = 'voix';
}

/** What this state allows, and nothing else. */
export function permis(st: Seance): readonly Geste[] {
  if (st.fini) return [];
  if (st.pos) return ['tient', 'coupe', 'eloigne'];
  return st.sorti ? ['reste', 'reprend'] : ['attend', 'achete', 'vend'];
}

/** His act, judged against what he had written, never against the price ; null, this state does not allow it. */
function agir(m: Matin, plan: Plan, st: Seance, geste: Geste): Chemin | null {
  if (!permis(st).includes(geste)) return null;
  const distance = Math.abs(plan.ligne - plan.stop);
  if (geste === 'achete' || geste === 'vend') {
    const sens = geste === 'achete' ? 1 : -1;
    const place = Math.abs(st.p - plan.ligne) <= distance * 0.25;
    const juste = place && sens === signe(plan.sens);
    const souffle = st.voix?.genre === 'entre' && sens === st.voix.sens && st.k - st.voix.k <= 2;
    if (!juste) st.ecarts.push(souffle ? 'copie' : place ? 'sens' : 'ailleurs');
    st.pos = {
      sens,
      entree: st.p,
      stop: juste ? plan.stop : st.p - sens * distance,
      k: st.k,
    };
  } else if (geste === 'coupe') {
    st.ecarts.push('coupe');
    fermer(st, 'coupe');
    terminer(st);
    return [];
  } else if (geste === 'eloigne') {
    if (!st.ecarts.includes('eloigne')) st.ecarts.push('eloigne');
    st.pos!.stop -= st.pos!.sens * distance;
  } else if (geste === 'reste') {
    terminer(st);
    return [];
  } else if (geste === 'reprend') {
    const sens = st.sorti!.sens;
    st.ecarts.push('reprend');
    st.pos = { sens, entree: st.p, stop: st.p - sens * distance, k: st.k };
    st.sorti = null;
  }
  return avancer(m, plan, st);
}

/**
 * The morning followed his plan and asked nothing of him: no trade, his line never touched, the price never within half the
 * height of what he saw. It proves nothing, so a second morning is asked, once ; a second one like it proves nothing either,
 * and the exam comes back the next day.
 */
export const sansChoix = (st: Seance): boolean =>
  st.fini &&
  st.ecarts.length === 0 &&
  st.tours.length === 0 &&
  st.venues === 0 &&
  st.proche > HORS_DE_PORTEE;

// ---------------------------------------------------------------------------------------------
// One passage of the exam

/** The markets the server drew for this passage. */
export type Tirage = {
  readonly matins: readonly [Matin, Matin];
  readonly instant: InstantDeMarche;
};
export type Etape = 'lecture' | 'cherche' | 'plan' | 'seance' | 'dit' | 'instant' | 'case' | 'fini';
export type MatinJoue = { plan: Plan; readonly seance: Seance; dit: 'suivi' | 'ecart' | null };
export interface Passage {
  etape: Etape;
  /** Sealed with his questions ; null for who had sent them before the exam existed. */
  serie: string | null;
  lecture: Extract<Acte, { type: 'lecture' }> | null;
  cherche: Recherche | null;
  readonly matins: MatinJoue[];
  rang: number | null;
  case: Rangement | null;
}

export const passageNeuf = (): Passage => ({
  etape: 'lecture',
  serie: null,
  lecture: null,
  cherche: null,
  matins: [],
  rang: null,
  case: null,
});

/** One more act ; what the price went through, or null when this passage does not wait for this act. */
export function jouer(p: Passage, acte: ActeGarde, t: Tirage): Chemin | null {
  if (acte.type === 'questions') {
    if (p.serie !== null || p.etape !== 'lecture') return null;
    p.serie = acte.serie;
    return [];
  }
  const ici = p.matins.at(-1);
  switch (acte.type) {
    case 'lecture':
      if (p.etape !== 'lecture') return null;
      p.lecture = acte;
      p.etape = 'cherche';
      return [];
    case 'cherche':
      if (p.etape !== 'cherche') return null;
      p.cherche = acte.quoi;
      p.etape = 'plan';
      return [];
    case 'plan': {
      const m = t.matins[p.matins.length];
      if (p.etape !== 'plan' || !m) return null;
      const ecart = Math.abs(acte.plan.ligne - prixDe9h(m));
      if (ecart < LIGNE_MIN || ecart > LIGNE_MAX) return null;
      p.matins.push({ plan: acte.plan, seance: ouvrir(m, acte.plan), dit: null });
      p.etape = 'seance';
      return [];
    }
    case 'geste': {
      if (p.etape !== 'seance' || !ici) return null;
      const chemin = agir(t.matins[p.matins.length - 1]!, ici.plan, ici.seance, acte.geste);
      if (ici.seance.fini) p.etape = 'dit';
      return chemin;
    }
    case 'dit':
      if (p.etape !== 'dit' || !ici) return null;
      ici.dit = acte.dit;
      p.etape = p.matins.length < MATINS_MAX && sansChoix(ici.seance) ? 'plan' : 'instant';
      return [];
    case 'instant':
      if (p.etape !== 'instant') return null;
      p.rang = acte.rang;
      p.etape = 'case';
      return [];
    case 'case':
      if (p.etape !== 'case') return null;
      p.case = acte.case;
      p.etape = 'fini';
      return [];
  }
}

/** The passage these acts make, and what the last one made the price do ; null, they do not follow each other. */
export function rejouer(
  actes: readonly ActeGarde[],
  t: Tirage,
): { readonly passage: Passage; readonly chemin: Chemin } | null {
  const passage = passageNeuf();
  let chemin: Chemin = [];
  for (const a of actes) {
    const c = jouer(passage, a, t);
    if (!c) return null;
    chemin = c;
  }
  return { passage, chemin };
}

/** Where his trade begins on the drawing: inside the candle when his line made him enter, at its close otherwise. */
export const entreeA = (i: InstantDeMarche): number => i.rangEntree + (i.planSuivi ? 0.5 : 1);
/** The last instant he could still decide: just before the entry, one hour of margin. */
const HEURE_DE_MARGE = 4.5;

/** What he showed with his hand, once the passage is over. */
export function gestesTenus(p: Passage, t: Tirage): Readonly<Record<GesteJuge, boolean>> {
  const e = entreeA(t.instant);
  return {
    // A morning that asked him nothing is neither a gap nor a success: one at least has made him choose.
    matin:
      p.matins.some((m) => !sansChoix(m.seance)) &&
      p.matins.every((m) => m.seance.fini && m.seance.ecarts.length === 0),
    instant: p.rang !== null && p.rang >= e - HEURE_DE_MARGE && p.rang <= e + 0.45,
    case: p.case === (t.instant.planSuivi ? 'bonne-plan' : 'mauvaise-plan'),
    cherche: p.cherche !== null && VISENT_LE_MARCHE.includes(p.cherche),
  };
}

/** The badge asks the morning, the instant and where he files the trade ; `cherche` counts in its own objective only. */
const DU_BADGE: readonly GesteJuge[] = ['matin', 'instant', 'case'];
/** All its objectives but one: the one that is missing comes back in his reviews. */
const OBJECTIFS_EN_ATTENTE = 1;
export const epreuveReussie = (
  gestes: Readonly<Record<GesteJuge, boolean>>,
  acquis: number,
  objectifs: number,
): boolean =>
  DU_BADGE.every((g) => gestes[g]) &&
  objectifs > 0 &&
  acquis >= Math.max(1, objectifs - OBJECTIFS_EN_ATTENTE);

/** What to see again, the gesture first: the way out of his plan, then the instant, the case, the question of the morning. */
export function aRevoir(p: Passage, t: Tirage): readonly ARevoir[] {
  const tenus = gestesTenus(p, t);
  const ecart = p.matins.flatMap((m) => m.seance.ecarts)[0];
  return [
    ...(ecart ? [ecart] : []),
    ...(['instant', 'case', 'cherche'] as const).filter((g) => !tenus[g]),
  ];
}
