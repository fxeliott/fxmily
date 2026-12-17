/**
 * « Tes maîtrises » as he reads it: his stored gains (`formation_gains`) put into words. PURE: no I/O, no clock read.
 * No rule is computed here: a tier, a level or a badge is his when its row exists (`maitrises.ts` decides) ;
 * this module only says which level is his, what the next one asks and how each state reads. Every state is said in
 * words, never by a color alone, and nothing here counts badges or compares him with anyone.
 */
import { COPY, type CleCopy } from './copy';
import {
  BADGES,
  cleBadge,
  cleNiveau,
  clePalier,
  FAMILLES,
  NIVEAUX,
  PALIERS_FAMILLE,
  type BadgeId,
  type FamilleId,
  type GenreGain,
  type RangPalier,
} from './maitrises';
import { OBJECTIFS, VERBES_A_CAPTURE } from './objectifs';

/** A gain as stored: its key and the server's hour it was won. */
export type GainGarde = { readonly cle: string; readonly gagneLe: Date };

const t = (cle: string): string => COPY[cle as CleCopy];
const remplir = (texte: string, valeurs: Readonly<Record<string, string>>) =>
  texte.replace(/\{(\w+)\}/g, (tout, nom: string) => valeurs[nom] ?? tout);

const PARIS = 'Europe/Paris';
const JOUR = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: PARIS });
const JOUR_AN = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: PARIS,
});
const AN = new Intl.DateTimeFormat('fr-FR', { year: 'numeric', timeZone: PARIS });

/** « 12 déc. » (Paris), with its year only when it is not the year of `maintenant`. */
export function dateCourte(d: Date, maintenant: Date): string {
  return (AN.format(d) === AN.format(maintenant) ? JOUR : JOUR_AN).format(d);
}

const ROMAINS = ['I', 'II', 'III', 'IV', 'V'] as const;
export const romain = (rang: RangPalier) => ROMAINS[rang - 1]!;
export const nomFamille = (id: FamilleId) => t(`maitrises.famille.${id}`);
const nomPalier = (rang: RangPalier) => t(`maitrises.palier.${rang}`);
const nomNiveau = (id: string) => t(`maitrises.niveau.${id}`);
const nomBadge = (id: BadgeId) => t(`maitrises.badge.${id}`);
const gagne = (date: string, preuve: string) => remplir(t('maitrises.gagne'), { date, preuve });

export type EtatNiveau = 'atteint' | 'actuel' | 'pas-encore' | 'apres';
export type NiveauVu = {
  readonly rang: number;
  readonly id: string;
  readonly nom: string;
  readonly etat: EtatNiveau;
  readonly mots: string;
};
/** `vise`: not won yet and asked by his next level (never a tier that only its captures can win). */
export type EtatPalier = 'gagne' | 'vise' | 'pas-encore' | 'apres';
export type PalierVu = {
  readonly rang: RangPalier;
  readonly romain: string;
  readonly nom: string;
  readonly etat: EtatPalier;
  readonly mots: string;
};
export type FamilleVue = {
  readonly id: FamilleId;
  readonly nom: string;
  /** « Acquis le 12 déc. », « Pas encore acquise », « Pas encore travaillée ». */
  readonly mots: string;
  /** The five points in words, for the reader that does not see them. */
  readonly points: string;
  readonly paliers: readonly PalierVu[];
  readonly objectifs: readonly string[];
};
export type BadgeVu = {
  readonly id: BadgeId;
  readonly nom: string;
  readonly gagne: boolean;
  readonly phrase: string;
};
export type VueNiveau = {
  readonly nom: string;
  readonly atteint: boolean;
  /** « Gagné le {date}, par : {preuve} » of his level, or null. */
  readonly gagne: string | null;
  /** The next computed level and what it still asks, in words ; null when none is left before the course ends. */
  readonly prochaine: string | null;
  /** The tiers won by each family, in the order of `FAMILLES`: what the relief is drawn from. */
  readonly reliefs: readonly (readonly RangPalier[])[];
};
export type VueMaitrises = VueNiveau & {
  readonly route: readonly NiveauVu[];
  readonly familles: readonly FamilleVue[];
  readonly badges: readonly BadgeVu[];
  readonly revisionsArretees: boolean;
};

const parCle = (gains: readonly GainGarde[]) => new Map(gains.map((g) => [g.cle, g.gagneLe]));

/**
 * A family one of whose objectives is proved by a capture (objectifs.ts `VERBES_A_CAPTURE`): the check keeps that
 * objective « pas encore » until the replay report exists, so no answer can win its tiers today. The rule of
 * « acquis » stays the check's ; only the words change: never « il te reste » for what no answer can win.
 */
export function attendSesCaptures(famille: FamilleId): boolean {
  const f = FAMILLES.find((x) => x.id === famille);
  const ids: readonly string[] = f ? f.objectifs : [];
  return ids.some((id) => {
    const o = OBJECTIFS.find((x) => x.id === id);
    return o !== undefined && VERBES_A_CAPTURE.includes(o.verbe);
  });
}

/** Its tier I is not stored and only its captures can win it: what it still asks is said apart. */
const enAttenteDesCaptures = (famille: FamilleId, le: ReadonlyMap<string, Date>) =>
  attendSesCaptures(famille) && !le.has(clePalier(famille, 1));

/**
 * What the next level still asks: one count per kind of tier (to acquire, to anchor), the families named ; a
 * family that waits for its captures is never counted, it is named with what wins it.
 */
function phraseProchaine(
  niveau: (typeof NIVEAUX)[number],
  le: ReadonlyMap<string, Date>,
): string | null {
  const manque = (niveau.exige ?? []).filter((e) => !le.has(clePalier(e.famille, e.palier)));
  const bloquee = (e: (typeof manque)[number]) => enAttenteDesCaptures(e.famille, le);
  const captures = [...new Set(manque.filter(bloquee).map((e) => nomFamille(e.famille)))];
  const capture =
    captures.length === 0
      ? null
      : remplir(
          t(captures.length === 1 ? 'maitrises.capture.une' : 'maitrises.capture.plusieurs'),
          {
            liste: captures.join(', '),
          },
        );
  const parties = ([1, 2] as const).flatMap((rang) => {
    const noms = manque
      .filter((e) => e.palier === rang && !bloquee(e))
      .map((e) => nomFamille(e.famille));
    if (noms.length === 0) return [];
    const cle = noms.length === 1 ? 'maitrises.reste.un' : 'maitrises.reste.plusieurs';
    return [
      remplir(t(cle), {
        n: String(noms.length),
        verbe: t(`maitrises.verbe.${rang}`),
        liste: noms.join(', '),
      }),
    ];
  });
  const nom = nomNiveau(niveau.id);
  if (parties.length === 0)
    // Every tier is there and the level row is not yet: nothing true to say about what is left.
    return capture ? remplir(t('maitrises.prochaine.capture'), { niveau: nom, capture }) : null;
  const reste = parties.join(t('maitrises.reste.et'));
  return capture
    ? remplir(t('maitrises.prochaine.avec-capture'), { niveau: nom, reste, capture })
    : remplir(t('maitrises.prochaine'), { niveau: nom, reste });
}

/** His level (the highest one stored), its date and proof, and the next step in words. */
export function vueNiveau(gains: readonly GainGarde[], maintenant: Date): VueNiveau {
  const le = parCle(gains);
  const sien = NIVEAUX.filter((n) => n.exige && le.has(cleNiveau(n.id))).at(-1);
  const prochain = NIVEAUX.find((n) => n.exige && !le.has(cleNiveau(n.id)));
  return {
    nom: sien ? nomNiveau(sien.id) : t('maitrises.niveau.aucun'),
    atteint: sien !== undefined,
    gagne: sien
      ? gagne(dateCourte(le.get(cleNiveau(sien.id))!, maintenant), t('maitrises.niveau.preuve'))
      : null,
    prochaine: prochain ? phraseProchaine(prochain, le) : null,
    reliefs: FAMILLES.map((f) =>
      PALIERS_FAMILLE.filter((p) => le.has(clePalier(f.id, p.rang))).map((p) => p.rang),
    ),
  };
}

/** The tiers his next level still asks and an answer can win: the ones marked « demandé pour ta prochaine étape ». */
function demandes(le: ReadonlyMap<string, Date>): ReadonlySet<string> {
  const prochain = NIVEAUX.find((n) => n.exige && !le.has(cleNiveau(n.id)));
  return new Set(
    (prochain?.exige ?? [])
      .filter((e) => !le.has(clePalier(e.famille, e.palier)))
      .filter((e) => !enAttenteDesCaptures(e.famille, le))
      .map((e) => clePalier(e.famille, e.palier)),
  );
}

function pointsEnMots(paliers: readonly PalierVu[]): string {
  const calcules = paliers
    .filter((p) => p.etat !== 'apres')
    .map((p) => remplir(t(`maitrises.point.${p.etat}`), { n: p.romain }));
  return remplir(t('maitrises.points'), {
    liste: [...calcules, t('maitrises.points.apres')].join(', '),
  });
}

/** The whole page: his level, the road of the seven levels, the eight families, the badges. */
export function vueMaitrises(
  gains: readonly GainGarde[],
  {
    maintenant,
    travailles,
    revisionsArretees,
  }: {
    maintenant: Date;
    /** The modules where he answered at least once: their families are « pas encore acquise ». */
    travailles: ReadonlySet<string>;
    revisionsArretees: boolean;
  },
): VueMaitrises {
  const le = parCle(gains);
  const date = (cle: string) => dateCourte(le.get(cle)!, maintenant);
  const rangSien = Math.max(
    0,
    ...NIVEAUX.filter((n) => n.exige && le.has(cleNiveau(n.id))).map((n) => n.rang),
  );
  const route = NIVEAUX.map((n): NiveauVu => {
    const cle = cleNiveau(n.id);
    const etat: EtatNiveau = !n.exige
      ? 'apres'
      : !le.has(cle)
        ? 'pas-encore'
        : n.rang === rangSien
          ? 'actuel'
          : 'atteint';
    const mots =
      etat === 'apres'
        ? t('maitrises.palier.apres')
        : etat === 'pas-encore'
          ? (n.exige ?? []).some((e) => enAttenteDesCaptures(e.famille, le))
            ? t('maitrises.route.capture')
            : t('maitrises.route.pas-encore')
          : remplir(t(`maitrises.route.${etat}`), { date: date(cle) });
    return { rang: n.rang, id: n.id, nom: nomNiveau(n.id), etat, mots };
  });
  const vises = demandes(le);
  const familles = FAMILLES.map((f): FamilleVue => {
    const captures = enAttenteDesCaptures(f.id, le);
    const paliers = PALIERS_FAMILLE.map((p): PalierVu => {
      const cle = clePalier(f.id, p.rang);
      const etat: EtatPalier = !p.calcule
        ? 'apres'
        : le.has(cle)
          ? 'gagne'
          : vises.has(cle)
            ? 'vise'
            : 'pas-encore';
      const mots =
        etat === 'apres'
          ? t('maitrises.palier.apres')
          : etat === 'gagne'
            ? gagne(date(cle), t(`maitrises.palier.${p.rang}.preuve`))
            : captures
              ? t('maitrises.palier.capture')
              : t(`maitrises.palier.${p.rang}.regle`);
      return { rang: p.rang, romain: romain(p.rang), nom: nomPalier(p.rang), etat, mots };
    });
    const haut = paliers.filter((p) => p.etat === 'gagne').at(-1);
    const leModule = f.objectifs[0].split('.')[0]!;
    const mots = haut
      ? remplir(t('maitrises.famille.etat'), {
          palier: haut.nom,
          date: date(clePalier(f.id, haut.rang)),
        })
      : captures
        ? t('maitrises.famille.capture')
        : t(travailles.has(leModule) ? 'maitrises.famille.pas-encore' : 'maitrises.famille.jamais');
    // An objective no served card carries has no member text (objectifs.ts `texte`): never an empty line.
    const objectifs = f.objectifs.flatMap((id) => {
      const texte = OBJECTIFS.find((x) => x.id === id)?.texte;
      return texte ? [texte] : [];
    });
    return {
      id: f.id,
      nom: nomFamille(f.id),
      mots,
      points: pointsEnMots(paliers),
      paliers,
      objectifs,
    };
  });
  const badges = BADGES.map((id): BadgeVu => {
    const cle = cleBadge(id);
    return {
      id,
      nom: nomBadge(id),
      gagne: le.has(cle),
      phrase: le.has(cle)
        ? gagne(date(cle), t(`maitrises.badge.${id}.preuve`))
        : remplir(t('maitrises.badge.pas-encore'), { demande: t(`maitrises.badge.${id}.demande`) }),
    };
  });
  return { ...vueNiveau(gains, maintenant), route, familles, badges, revisionsArretees };
}

export type GainNomme = { readonly cle: string; readonly genre: GenreGain; readonly nom: string };

/** The name of one stored gain ; null for a key this version does not know (it is never shown as a raw key). */
export function nomDuGain(cle: string): GainNomme | null {
  const [genre, a, b] = cle.split(':');
  if (genre === 'palier') {
    const f = FAMILLES.find((x) => x.id === a);
    const p = PALIERS_FAMILLE.find((x) => String(x.rang) === b);
    if (!f || !p) return null;
    return {
      cle,
      genre,
      nom: remplir(t('maitrises.gain.palier'), {
        famille: nomFamille(f.id),
        palier: nomPalier(p.rang),
      }),
    };
  }
  if (genre === 'niveau') {
    const n = NIVEAUX.find((x) => x.id === a);
    return n
      ? { cle, genre, nom: remplir(t('maitrises.gain.niveau'), { niveau: nomNiveau(n.id) }) }
      : null;
  }
  if (genre === 'badge') {
    const id = BADGES.find((x) => x === a);
    return id
      ? { cle, genre, nom: remplir(t('maitrises.gain.badge'), { badge: nomBadge(id) }) }
      : null;
  }
  return null;
}

/** The gains won inside his last test series of this module (its first and last answer, both included). */
export function gainsDuMoment(
  gains: readonly GainGarde[],
  serie: { readonly debut: Date; readonly fin: Date } | null,
): readonly GainNomme[] {
  if (!serie) return [];
  const [de, a] = [serie.debut.getTime(), serie.fin.getTime()];
  return gains
    .filter((g) => g.gagneLe.getTime() >= de && g.gagneLe.getTime() <= a)
    .flatMap((g) => {
      const n = nomDuGain(g.cle);
      return n ? [n] : [];
    });
}
