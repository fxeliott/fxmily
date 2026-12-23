import type { Donnees, Moment } from '../scene';

/** What the actor `cinq` needs, and everything that refuses it by name: a card whose data are false never loads (`JUGES`, scene.ts). */
export const NOMBRE = 5;

/** What the stage shows in a moment. */
const TABLEAUX = [
  /** Lights that wax and wane along the line: the opening. */
  'lunes',
  /** He slides over the lights: how many he believes he can answer. */
  'main',
  /** One light at a time, then the two rows: the steps of one moment. */
  'questions',
  /** One light turns like a coin. */
  'piece',
  /** The line moves in five ways, one under the other. */
  'lignes',
  /** His row, alone. */
  'rangee',
  /** His row, and the empty one that waits. */
  'retour',
] as const;
export type Tableau = (typeof TABLEAUX)[number];

interface Question {
  /** The step that asks whether he has an answer (his first choice: yes), then the one that asks which. */
  readonly su: string;
  readonly combien?: string;
  /** The field of the sheet, and the rank « I am stuck » has in it. */
  readonly champ: string;
  readonly bloque: number;
  /** Its name under the light, and in the sentence he keeps. */
  readonly nom: string;
  readonly je: string;
}
export interface DonneesCinq {
  readonly etats: Readonly<Record<string, { readonly montre: Tableau }>>;
  readonly unite: string;
  /** What the hand slides, said by a screen reader. */
  readonly glisse: string;
  readonly questions: readonly Question[];
  /** Said when the light has gone out and nothing came. */
  readonly rien: string;
  /** Two answers that cannot both be true: the step where it is said, the one it is held against, the pairs of ranks. */
  readonly contredit: {
    readonly au: string;
    readonly avec: string;
    readonly paires: readonly (readonly [number, number])[];
    readonly dit: string;
  };
  /** The step of the two rows, their names, and what is said when no question was left without an answer. */
  readonly photo: {
    readonly pas: string;
    readonly croyait: string;
    readonly repond: string;
    readonly toutes: string;
  };
  readonly retour: { readonly ici: string; readonly attend: string };
  /** The sentence he keeps: « I am stuck on » a, b « and » c ; or the other one. */
  readonly bilan: { readonly bloque: string; readonly et: string; readonly toutes: string };
  readonly lignes: readonly { readonly je: string; readonly dit: string }[];
}

/** What refuses the data of a card before they are drawn: no name that leads nowhere, no rank that means another answer. */
export function jugerCinq(donnees: Donnees, moments: readonly Moment[]): string[] {
  const d = donnees as unknown as Partial<DonneesCinq>;
  const fautes: string[] = [];
  const plein = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';
  for (const m of moments) {
    const montre = d.etats?.[m.id]?.montre;
    if (!TABLEAUX.some((t) => t === montre)) fautes.push(`etat ${m.id} : montre inconnu`);
    const g = m.geste;
    if (montre === 'main' && !(g?.type === 'scene' && g.mesure))
      fautes.push(`etat ${m.id} : la main veut @scene et @mesure`);
    if (montre === 'lignes' && g?.type !== 'scene')
      fautes.push(`etat ${m.id} : les lignes veulent @scene`);
    if (montre === 'piece' && !(g?.type === 'choix' && !g.libre))
      fautes.push(`etat ${m.id} : la piece veut un choix juge`);
  }
  const pas =
    moments.find((m) => d.etats?.[m.id]?.montre === 'questions')?.pas ?? ([] as readonly Moment[]);
  const rang = (id: string | undefined) => pas.findIndex((p) => p.id === id);
  const choix = (id: string | undefined) => {
    const g = pas[rang(id)]?.geste;
    return g?.type === 'choix' && g.libre ? g.options.length : 0;
  };
  const q = d.questions ?? [];
  if (q.length !== NOMBRE) fautes.push(`questions : ${NOMBRE}`);
  for (const x of q) {
    if (![x.nom, x.je, x.champ].every(plein)) fautes.push(`question ${x.su} : nom, je, champ`);
    if (choix(x.su) !== 2) fautes.push(`question ${x.su} : un pas, deux reponses`);
    // His answer keeps its rank in the sheet: « I am stuck » is the one that follows the last of them.
    if (x.bloque !== (x.combien === undefined ? 1 : choix(x.combien)))
      fautes.push(`question ${x.su} : bloque, le rang qui suit ses reponses`);
    if (x.combien !== undefined) {
      const p = moments.flatMap((m) => m.pas).find((y) => y.id === x.combien);
      if (
        !(p?.si?.id === x.su && p.si.de === 0 && p.si.a === 0) ||
        rang(x.combien) !== rang(x.su) + 1
      )
        fautes.push(`question ${x.su} : ${x.combien} vient juste apres, s il a repondu`);
    }
  }
  if (!plein(d.photo?.pas) || rang(d.photo.pas) !== pas.length - 1 || pas.length === 0)
    fautes.push('photo : le dernier pas des questions');
  const c = d.contredit;
  if (!c || !plein(c.dit) || !(rang(c.avec) >= 0 && rang(c.avec) < rang(c.au)))
    fautes.push('contredit : deux pas, le second apres le premier, et sa phrase');
  else if (!c.paires.every(([a, b]) => a < choix(c.avec) && b < choix(c.au)))
    fautes.push('contredit : une reponse qui n existe pas');
  const l = d.lignes ?? [];
  if (l.length !== NOMBRE || !l.every((x) => plein(x.je) && plein(x.dit)))
    fautes.push(`lignes : ${NOMBRE}, leur nom et leur phrase`);
  return fautes;
}
