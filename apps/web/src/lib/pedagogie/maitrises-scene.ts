/**
 * What « Tes maîtrises » in scene needs beside its words (`maitrises-vue.ts`): the day of each gain on one line, from a
 * little before his first one to now, and what he had at each of them. PURE, computed on the server: the browser is handed
 * the result, never the rules. Nothing here is new: the same rows, read by their date.
 */
import { COPY, type CleCopy } from './copy';
import { BADGES, cleBadge, cleNiveau, clePalier, FAMILLES, NIVEAUX } from './maitrises';
import {
  attendSesCaptures,
  dateCourte,
  nomDuGain,
  nomFamille,
  type GainGarde,
} from './maitrises-vue';

const JOUR_MS = 86_400_000;
/** Before his first gain, so the light has somewhere to start from. */
const AVANT_JOURS = 6;
const t = (cle: string): string => COPY[cle as CleCopy];

/** What he had on a day: the level, and what that day had brought. */
export interface Etape {
  readonly t: number;
  readonly date: string;
  readonly niveau: string;
  readonly dit: string;
  readonly estNiveau: boolean;
}
export interface SceneDesMaitrises {
  readonly gains: readonly (readonly [number | null, number | null])[];
  readonly vises: readonly (0 | 1 | 2)[];
  readonly captures: readonly boolean[];
  readonly niveau: number;
  readonly niveaux: readonly number[];
  readonly badges: readonly boolean[];
  readonly debut: number;
  readonly fin: number;
  readonly etapes: readonly Etape[];
  readonly prochaine: {
    readonly nom: string;
    /** « Il te reste 3 familles à acquérir et 2 familles à ancrer. » ; null, only his captures can win what is left. */
    readonly reste: string | null;
    readonly capture: string | null;
  } | null;
}

const maj = (x: string) => x.charAt(0).toLocaleUpperCase('fr') + x.slice(1);

export function sceneDesMaitrises(
  gains: readonly GainGarde[],
  maintenant: Date,
): SceneDesMaitrises {
  const le = new Map(gains.map((g) => [g.cle, g.gagneLe.getTime()]));
  const fin = maintenant.getTime();
  const connus = gains.flatMap((g) => {
    const n = nomDuGain(g.cle);
    return n ? [{ ...n, ms: Math.min(fin, g.gagneLe.getTime()) }] : [];
  });
  const debut = Math.min(fin - JOUR_MS, ...connus.map((g) => g.ms - AVANT_JOURS * JOUR_MS));
  const au = (ms: number | undefined) =>
    ms === undefined ? null : Math.max(0, Math.min(1, (ms - debut) / (fin - debut)));
  const calcules = NIVEAUX.filter((n) => n.exige);
  const niveau = calcules.findLastIndex((n) => le.has(cleNiveau(n.id)));
  const prochain = calcules.find((n) => !le.has(cleNiveau(n.id)));
  const manque = (prochain?.exige ?? []).filter((e) => !le.has(clePalier(e.famille, e.palier)));
  const attend = (id: (typeof FAMILLES)[number]['id']) =>
    attendSesCaptures(id) && !le.has(clePalier(id, 1));
  const parties = ([1, 2] as const).flatMap((rang) => {
    const n = manque.filter((e) => e.palier === rang && !attend(e.famille)).length;
    return n === 0
      ? []
      : [
          t(n === 1 ? 'maitrises.scene.une' : 'maitrises.scene.plusieurs')
            .replace('{n}', String(n))
            .replace('{verbe}', t(`maitrises.verbe.${rang}`)),
        ];
  });
  const captures = [
    ...new Set(manque.filter((e) => attend(e.famille)).map((e) => nomFamille(e.famille))),
  ];
  const capture =
    captures.length === 0
      ? null
      : `${maj(
          t(
            captures.length === 1 ? 'maitrises.capture.une' : 'maitrises.capture.plusieurs',
          ).replace('{liste}', () => captures.join(', ')),
        )}.`;
  // One stop for each day that brought something: what it brought, and the level he then had.
  const jours = new Map<string, typeof connus>();
  for (const g of [...connus].sort((a, b) => a.ms - b.ms)) {
    const jour = dateCourte(new Date(g.ms), maintenant);
    jours.set(jour, [...(jours.get(jour) ?? []), g]);
  }
  const etapes = [...jours].map(([date, siens]): Etape => {
    const ms = siens.at(-1)!.ms;
    const sien = calcules.findLast((n) => (le.get(cleNiveau(n.id)) ?? Infinity) <= ms);
    return {
      t: au(ms)!,
      date,
      niveau: t(sien ? `maitrises.niveau.${sien.id}` : 'maitrises.niveau.aucun'),
      dit: siens.map((g) => `${g.nom}.`).join(' '),
      estNiveau: siens.some((g) => g.genre === 'niveau'),
    };
  });
  return {
    gains: FAMILLES.map((f) => [au(le.get(clePalier(f.id, 1))), au(le.get(clePalier(f.id, 2)))]),
    vises: FAMILLES.map((f) => manque.find((e) => e.famille === f.id && !attend(f.id))?.palier ?? 0).map((r) => (r === 1 || r === 2 ? r : 0)), // prettier-ignore
    captures: FAMILLES.map((f) => manque.some((e) => e.famille === f.id) && attend(f.id)),
    niveau,
    niveaux: calcules.flatMap((n) => au(le.get(cleNiveau(n.id))) ?? []),
    badges: BADGES.map((id) => le.has(cleBadge(id))),
    debut,
    fin,
    etapes,
    prochaine: prochain
      ? {
          nom: t(`maitrises.niveau.${prochain.id}`),
          reste:
            parties.length === 0
              ? null
              : t('maitrises.scene.reste').replace('{reste}', () =>
                  parties.join(t('maitrises.reste.et')),
                ),
          capture,
        }
      : null,
  };
}
