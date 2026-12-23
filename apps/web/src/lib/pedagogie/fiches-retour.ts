/**
 * When a sheet comes back, and what moved. Pure: the rows he left, the place he stands at, the hour, nothing else.
 *
 * His last answer is never handed before his new one: a sheet to fill says that there is one and its day, no more ; the
 * two stand side by side once the new one is kept. Every sentence describes (« Plan écrit avant : non, puis oui. »):
 * never a judgement of him, never his money.
 */
import { demande, ficheDe, FICHES, NOMS_FICHES, valeursDeFiche } from './fiches';
import type { Champ, Fiche, NomFiche, Retour, Valeur, Valeurs } from './fiches';
import { joursEntre, jourParis } from './maitrises';
import { MODULES, type ModuleId } from './parcours';

/** A place where a sheet is filled or comes back. */
export type Endroit =
  | { readonly ou: 'ouverture' | 'fin' | 'compte-rendu'; readonly module: ModuleId }
  | { readonly ou: 'visite' }
  /** `<module>.<card>` */
  | { readonly ou: 'carte'; readonly carte: string };

/** The key of a place in the journal: a card has its own, the others live under `fiche.`. */
export const cleEndroit = (e: Endroit): string =>
  e.ou === 'carte'
    ? e.carte.replace('.', '.carte.')
    : e.ou === 'visite'
      ? 'fiche.visite'
      : `fiche.${e.ou}.${e.module}`;
export function lireEndroit(cle: string): Endroit | null {
  if (cle === 'fiche.visite') return { ou: 'visite' };
  const [tete, ou, nom] = cle.split('.');
  const estModule = (x: string | undefined): x is ModuleId => MODULES.some((m) => m === x);
  if (ou === 'carte' && estModule(tete) && nom) return { ou, carte: `${tete}.${nom}` };
  return tete === 'fiche' &&
    (ou === 'ouverture' || ou === 'fin' || ou === 'compte-rendu') &&
    estModule(nom)
    ? { ou, module: nom }
    : null;
}

/** One row of a sheet, as the journal gives it back. */
export interface Depot {
  readonly fiche: NomFiche;
  readonly sujet: string;
  readonly valeurs: Valeurs;
  readonly endroit: Endroit;
  readonly le: Date;
}
/** A stored row ; null when its sheet is gone. An answer the app no longer offers is left out, never guessed. */
export function depotDe(ligne: {
  readonly unitKey: string | null;
  readonly payload: unknown;
  readonly recordedAt: Date;
}): Depot | null {
  const p = ligne.payload as {
    fiche?: unknown;
    sujet?: unknown;
    valeurs?: Record<string, unknown>;
  } | null;
  const endroit = lireEndroit(ligne.unitKey ?? '');
  const [fiche, sujet] = [String(p?.fiche), String(p?.sujet)];
  if (!endroit || !ficheDe(fiche)) return null;
  const valeurs = Object.assign(
    {},
    ...Object.entries(p?.valeurs ?? {}).map(([k, v]) => valeursDeFiche(fiche, sujet, { [k]: v })),
  ) as Valeurs;
  return Object.keys(valeurs).length > 0
    ? { fiche: fiche as NomFiche, sujet, valeurs, endroit, le: ligne.recordedAt }
    : null;
}

/** A sheet as he left it at one place: the cards of a module fill the same one, a visit is one day of Paris. */
interface Remplie {
  readonly cle: string;
  readonly le: Date;
  readonly valeurs: Valeurs;
}
const placeDe = (e: Endroit, le: Date): string =>
  e.ou === 'carte'
    ? `carte:${e.carte.slice(0, e.carte.indexOf('.'))}`
    : e.ou === 'visite'
      ? `visite:${jourParis(le)}`
      : `${e.ou}:${e.module}`;

/**
 * His sheets on one subject, oldest first. An answer changed afterwards replaces the one before, until the next sheet
 * is begun: from then on the older one stands as it was, or the past would move under the comparison.
 */
function remplies(depots: readonly Depot[]): readonly Remplie[] {
  const suite: Remplie[] = [];
  for (const d of [...depots].sort((x, y) => x.le.getTime() - y.le.getTime())) {
    const cle = placeDe(d.endroit, d.le);
    const la = suite.at(-1);
    if (la?.cle === cle)
      suite[suite.length - 1] = { cle, le: d.le, valeurs: { ...la.valeurs, ...d.valeurs } };
    else if (!suite.some((r) => r.cle === cle)) suite.push({ cle, le: d.le, valeurs: d.valeurs });
  }
  return suite;
}
const de = (depots: readonly Depot[], fiche: NomFiche, sujet: string) =>
  depots.filter((d) => d.fiche === fiche && d.sujet === sujet);

// ---------------------------------------------------------------------------------------------
// What moved

const bas = (t: string) => t.charAt(0).toLocaleLowerCase('fr') + t.slice(1);
/** The words of an answer, as they stand inside a sentence. */
export const motsDe = (c: Champ, v: Valeur): string =>
  typeof v === 'number'
    ? `${String(v).replace('.', ',')} ${c.nombre?.unite ?? ''}`.trim()
    : (typeof v === 'string' ? [v] : v).map((k) => bas(c.options?.[k] ?? '')).join(', ');

export interface LigneComparee {
  readonly cle: string;
  readonly nom: string;
  readonly avant: string | null;
  readonly maintenant: string | null;
  readonly bouge: boolean;
}
export interface Comparaison {
  readonly lignes: readonly LigneComparee[];
  /** One sentence at most, on the first field that moved ; null when nothing did, or nothing was there before. */
  readonly phrase: string | null;
}
/** Two sheets of the same kind, side by side, on these fields. */
export function comparer(
  fiche: Fiche,
  avant: Valeurs,
  maintenant: Valeurs,
  champs: readonly string[] = Object.keys(fiche.champs),
): Comparaison {
  let phrase: string | null = null;
  const lignes = Object.entries(fiche.champs).flatMap(([cle, c]): LigneComparee[] => {
    const [x, y] = [avant[cle], maintenant[cle]];
    if (!champs.includes(cle) || (x === undefined && y === undefined)) return [];
    const [dit, redit] = [x, y].map((v) => (v === undefined ? null : motsDe(c, v))) as [
      string | null,
      string | null,
    ];
    const bouge = dit !== null && redit !== null && dit !== redit;
    if (bouge) phrase ??= phraseDe(c, x!, y!, dit, redit);
    return [{ cle, nom: c.nom, avant: dit, maintenant: redit, bouge }];
  });
  return { lignes, phrase };
}
function phraseDe(c: Champ, x: Valeur, y: Valeur, dit: string, redit: string): string {
  if (typeof x !== 'object' || typeof y !== 'object') return `${c.nom} : ${dit}, puis ${redit}.`;
  const plus = y.filter((k) => !x.includes(k));
  const moins = x.filter((k) => !y.includes(k));
  const parts = [
    ...(plus.length > 0 ? [`en plus, ${motsDe(c, plus)}`] : []),
    ...(moins.length > 0 ? [`en moins, ${motsDe(c, moins)}`] : []),
  ];
  return `${c.nom} : ${parts.length > 0 ? parts.join(' ; ') : 'les mêmes, dans un autre ordre'}.`;
}

// ---------------------------------------------------------------------------------------------
// What comes back here, now

export interface Rappel {
  readonly nom: string;
  readonly dit: string;
  readonly le: Date;
}
interface AuSujet {
  readonly fiche: NomFiche;
  readonly sujet: string;
  readonly titre: string;
  readonly rappels: readonly Rappel[];
}
export interface ChampDemande extends Champ {
  readonly cle: string;
}
/** A sheet to fill now. Of the one before: its day, never its answers. */
export interface FicheAFaire extends AuSujet {
  readonly champs: readonly ChampDemande[];
  /** What he already answered here: a sheet left half way goes on. */
  readonly deja: Valeurs;
  readonly depuis: Date | null;
}
/** A sheet filled here: the two side by side, or his alone when there was none before. */
export interface FicheFaite extends AuSujet, Comparaison {
  readonly champs: readonly ChampDemande[];
  readonly depuis: Date | null;
  readonly le: Date;
}
export interface FichesIci {
  readonly aFaire: readonly FicheAFaire[];
  readonly faites: readonly FicheFaite[];
  /** Nothing to answer: his last words, shown where they serve. */
  readonly rappels: readonly AuSujet[];
}

const revientIci = (r: Retour, e: Endroit): boolean =>
  r.ou === e.ou &&
  (e.ou === 'visite' ||
    (e.ou === 'carte' ? r.cartes?.includes(e.carte) : r.modules?.includes(e.module)) === true);

/** A visit is due some days of Paris after his last answer: calendar days, so an hour that changes moves nothing. */
function visiteDue(r: Retour, miens: readonly Depot[], ici: string, maintenant: Date): boolean {
  const avant = miens.filter((d) => placeDe(d.endroit, d.le) !== ici);
  const dernier = avant.reduce<Depot | null>((m, d) => (m && m.le >= d.le ? m : d), null);
  return (
    dernier !== null &&
    (r.encore === true || dernier.endroit.ou !== 'visite') &&
    joursEntre(dernier.le, maintenant) >= (r.apresJours ?? 1)
  );
}

export function fichesIci(depots: readonly Depot[], endroit: Endroit, maintenant: Date): FichesIci {
  const [aFaire, faites, rappels]: [FicheAFaire[], FicheFaite[], AuSujet[]] = [[], [], []];
  const place = placeDe(endroit, maintenant);
  for (const nom of NOMS_FICHES) {
    const def = FICHES[nom];
    for (const r of def.revient.filter((x) => revientIci(x, endroit)))
      for (const sujet of r.sujets ?? Object.keys(def.sujets)) {
        const miens = de(depots, nom, sujet);
        const suite = remplies(miens);
        const rang = suite.findIndex((x) => x.cle === place);
        const ici = rang < 0 ? null : suite[rang]!;
        const avant =
          suite
            .slice(0, rang < 0 ? suite.length : rang)
            .findLast((x) => r.champs.some((c) => x.valeurs[c] !== undefined)) ?? null;
        const ailleurs = miens.some((d) => placeDe(d.endroit, d.le) !== place);
        if (!r.nait && !ailleurs) continue;
        if (endroit.ou === 'visite' && !visiteDue(r, miens, place, maintenant)) continue;
        if (
          r.si &&
          !Object.keys(def.sujets).some(
            (s) =>
              s !== sujet &&
              remplies(de(depots, nom, s)).find((x) => x.cle === place)?.valeurs[r.si!.champ] ===
                r.si!.vaut,
          )
        )
          continue;
        const auSujet: AuSujet = {
          fiche: nom,
          sujet,
          titre: def.sujets[sujet]!,
          rappels: (r.rappelle ?? []).flatMap((c) => derniere(def.champs[c]!, c, miens) ?? []),
        };
        if (r.champs.length === 0) {
          if (auSujet.rappels.length > 0) rappels.push(auSujet);
          continue;
        }
        const champs = r.champs.map((cle) => ({ cle, ...def.champs[cle]! }));
        const deja = ici?.valeurs ?? {};
        const depuis = avant?.le ?? null;
        const poses = champs.filter((c) => demande(c, deja)).map((c) => c.cle);
        if (!ici || poses.some((c) => deja[c] === undefined))
          aFaire.push({ ...auSujet, champs, deja, depuis });
        else
          faites.push({
            ...auSujet,
            champs,
            depuis,
            le: ici.le,
            // An answer that no longer stands after another one was changed is not shown again.
            ...comparer(def, avant?.valeurs ?? {}, deja, poses),
          });
      }
  }
  return { aFaire, faites, rappels };
}
/** The last answer he gave to a field, wherever it was. */
function derniere(c: Champ, cle: string, miens: readonly Depot[]): Rappel | null {
  const d = miens
    .filter((x) => x.valeurs[cle] !== undefined)
    .reduce<Depot | null>((m, x) => (m && m.le > x.le ? m : x), null);
  return d && { nom: c.nom, dit: motsDe(c, d.valeurs[cle]!), le: d.le };
}

/** What the cards of this module already know of a sheet: a second card shows it filled, he only corrects it. */
export function connuDuModule(
  depots: readonly Depot[],
  fiche: NomFiche,
  sujet: string,
  module: ModuleId,
): Valeurs {
  return remplies(de(depots, fiche, sujet)).find((x) => x.cle === `carte:${module}`)?.valeurs ?? {};
}

// ---------------------------------------------------------------------------------------------
// Counts, over time: written, shut by its setting (fiches-serveur.ts)

export interface Compte {
  readonly fiche: NomFiche;
  readonly champ: string;
  readonly phrase: string;
}
const FENETRE = 5;
/** « Plan écrit avant, oui : 1 sur 5, puis 4 sur 5. »: his first sheets, then his last ones, as many of each. */
export function compter(depots: readonly Depot[]): readonly Compte[] {
  return NOMS_FICHES.flatMap((fiche) => {
    const def = FICHES[fiche];
    const toutes = Object.keys(def.sujets)
      .flatMap((s) => remplies(de(depots, fiche, s)))
      .sort((x, y) => x.le.getTime() - y.le.getTime());
    return Object.entries(def.champs).flatMap(([champ, c]) => {
      const dites = toutes.flatMap((x) => x.valeurs[champ] ?? []);
      const n = Math.min(FENETRE, Math.floor(dites.length / 2));
      if (!c.mieux || n < 2) return [];
      const fois = (l: readonly unknown[]) => l.filter((v) => v === c.mieux).length;
      const phrase = `${c.nom}, ${motsDe(c, c.mieux)} : ${fois(dites.slice(0, n))} sur ${n}, puis ${fois(dites.slice(-n))} sur ${n}.`;
      return [{ fiche, champ, phrase }];
    });
  });
}
