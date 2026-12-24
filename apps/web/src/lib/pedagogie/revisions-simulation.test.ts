import { describe, expect, it } from 'vitest';

import type { ItemBanque, ItemCas } from './banques';
import type { Certitude } from './etats';
import { MODULES } from './parcours';
import {
  PREFIXE_REVISION,
  PROTEGE_TON_COMPTE,
  revisionsDues,
  type LigneRevision,
} from './revisions';
import { MS_PAR_JOUR } from './seuils';

/**
 * Fictive members who answer day after day, with chance taken from a fixed seed, so each run plays the same
 * stories. Three promises are held on them: a point he answered, or read, never leaves the reviews, a point he always
 * answers right is asked fifteen times a year at most, and no kind of review ever waits behind another for good.
 */
const J0 = Date.UTC(2026, 0, 5, 8);
const jour = (j: number) => new Date(J0 + j * MS_PAR_JOUR);
const N = 'independance-education.point-fictif';

/** A small generator of numbers between 0 and 1 (mulberry32): one seed, always the same numbers. */
function hasard(graine: number): () => number {
  let a = graine;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const item = (id: string, notionId: string, options = 3): ItemBanque => ({
  id,
  notionId,
  enonce: `Enonce fictif ${id}`,
  options: Array.from({ length: options }, (_, i) => `Option fictive ${i}`),
  reponse: 0,
  explication: null,
  ancre: null,
});
const cas = (id: string, notionId: string, k: number): ItemCas => ({
  ...item(id, notionId),
  difficulte: ((k % 3) + 1) as 1 | 2 | 3,
  pieges: [null, 'idee-commune', `idee-${k}`],
});

type Contenu = {
  readonly questions: readonly ItemBanque[];
  readonly reserve: readonly ItemCas[];
  readonly lues?: ReadonlyMap<string, Date>;
};
/** The contents played: a few questions, a few cases, the card read or not, and one yes/no question that never counts. */
const contenu = (questions: number, cases: number, lue = false): Contenu => ({
  questions: [
    ...Array.from({ length: questions }, (_, k) => item(`q${k}`, N)),
    item('oui-non', N, 2),
  ],
  reserve: Array.from({ length: cases }, (_, k) => cas(`c${k}`, N, k)),
  ...(lue ? { lues: new Map([[N, jour(0)]]) } : {}),
});

type Reponse = { readonly reussie: boolean; readonly certitude?: Certitude };
let rang = 0;
function ligne(q: ItemBanque, le: Date, serie: string, r: Reponse): LigneRevision {
  return {
    itemId: q.id,
    notionId: q.notionId,
    seriesId: serie,
    reussie: r.reussie,
    binaire: q.options.length === 2,
    contexteNeuf: 'pieges' in q,
    le,
    ordre: rang++,
    choix: null,
    ...(r.certitude ? { certitude: r.certitude } : {}),
    ...('pieges' in q && !r.reussie ? { piege: 'idee-commune' } : {}),
  };
}
const duesLe = (c: Contenu, lignes: readonly LigneRevision[], maintenant: Date) =>
  revisionsDues({ ...c, lignes, maintenant, refus: false });
const question = (c: Contenu, id: string): ItemBanque =>
  [...c.questions, ...c.reserve].find((q) => q.id === id)!;

const CERTITUDES = [undefined, 'devine', 'plutot', 'certain'] as const;
const tiree = (r: () => number, p: number): Reponse => {
  const certitude = CERTITUDES[Math.floor(r() * 4)];
  return { reussie: r() < p, ...(certitude ? { certitude } : {}) };
};

/** Thirty days of a member who comes four days out of five, misses one answer out of three, and redoes the test at times. */
function trenteJours(c: Contenu, graine: number): LigneRevision[] {
  const r = hasard(graine);
  const lignes: LigneRevision[] = [];
  const test = (le: Date) => {
    for (const q of c.questions) lignes.push(ligne(q, le, `test-${le.getTime()}`, tiree(r, 0.66)));
  };
  if (!c.lues) test(jour(0));
  for (let j = 1; j <= 30; j++) {
    const le = jour(j + r() / 2);
    if (r() < 0.05) test(jour(j - 0.1));
    if (r() < 0.2) continue;
    for (const d of duesLe(c, lignes, le))
      lignes.push(ligne(question(c, d.itemId), le, `${PREFIXE_REVISION}${j}`, tiree(r, 0.66)));
  }
  return lignes;
}

const CONTENUS = [
  ['une question, un cas', contenu(1, 1)],
  ['une question, huit cas', contenu(1, 8)],
  ['trois questions, un cas', contenu(3, 1)],
  ['lue, une question, un cas', contenu(1, 1, true)],
  ['lue, sans question du cours, trois cas', contenu(0, 3, true)],
] as const;

/** One review as it was asked: its day, its point and its kind. */
type Posee = { readonly j: number; readonly notionId: string; readonly genre: string };

/** A member who answers the first `parJour` questions of each day ; the points of `rates` are missed, always or by `juste`. */
function jouer(
  c: Contenu,
  lignes: LigneRevision[],
  o: {
    readonly de: number;
    readonly a: number;
    readonly parJour: number;
    readonly rates?: readonly string[];
    readonly juste?: (notionId: string) => boolean;
  },
): readonly Posee[] {
  const posees: Posee[] = [];
  for (let j = o.de; j <= o.a; j++)
    duesLe(c, lignes, jour(j + 0.1))
      .slice(0, o.parJour)
      .forEach((d, k) => {
        posees.push({ j, notionId: d.notionId, genre: d.genre });
        lignes.push(
          ligne(question(c, d.itemId), jour(j + 0.1), `${PREFIXE_REVISION}${j}-${k}`, {
            reussie: o.juste?.(d.notionId) ?? !(o.rates ?? []).includes(d.notionId),
          }),
        );
      });
  return posees;
}
const points = (nom: string, n: number) =>
  Array.from({ length: n }, (_, k) => `independance-education.${nom}-${k}`);
const premierJour = (posees: readonly Posee[], notionId: string) =>
  posees.find((p) => p.notionId === notionId)?.j ?? Infinity;

/** Fifty-three points read on day 0, then five points right and `n` points missed at the test of day 5. */
function moduleLu(n: number) {
  const lus = points('lu', 53);
  const sus = points('su', 5);
  const rates = points('rate', n);
  const c: Contenu = {
    questions: [...sus, ...rates].map((p) => item(`q-${p}`, p)),
    reserve: lus.map((p, k) => cas(`c-${p}`, p, k)),
    lues: new Map(lus.map((p) => [p, jour(0)])),
  };
  const lignes = c.questions.map((q) =>
    ligne(q, jour(5), 'test', { reussie: sus.includes(q.notionId) }),
  );
  return { lus, sus, rates, c, lignes };
}

/** Three hundred members by content, played once for the two tests that read them. */
const membres = new Map<string, readonly (readonly LigneRevision[])[]>();
function histoires(nom: string, c: Contenu): readonly (readonly LigneRevision[])[] {
  const deja = membres.get(nom);
  if (deja) return deja;
  const jouees = Array.from({ length: 300 }, (_, m) => trenteJours(c, m + 1));
  membres.set(nom, jouees);
  return jouees;
}

// A few seconds on a busy machine: each test is given a minute.
describe('simulation des revisions, graine fixe', () => {
  it('trois cents membres par contenu : aucune notion repondue ou lue ne disparait', () => {
    for (const [nom, c] of CONTENUS) {
      let perdues = 0;
      for (const lignes of histoires(nom, c)) {
        const derniere = Math.max(J0, ...lignes.map((l) => l.le.getTime()));
        // The longest gap is 90 days: one day later, a point he answered or read is due, whatever he answered.
        const plusTard = new Date(derniere + 91 * MS_PAR_JOUR);
        if (duesLe(c, lignes, plusTard).length === 0) perdues++;
      }
      expect(perdues, nom).toBe(0);
    }
  }, 60_000);

  it('la meme notion jamais deux fois en moins de 24 heures', () => {
    for (const [nom, c] of CONTENUS) {
      let troptot = 0;
      for (const lignes of histoires(nom, c))
        lignes.forEach((l, i) => {
          const avant = lignes[i - 1];
          if (avant && l.seriesId.startsWith(PREFIXE_REVISION))
            troptot += l.le.getTime() - avant.le.getTime() < MS_PAR_JOUR ? 1 : 0;
        });
      expect(troptot, nom).toBe(0);
    }
  }, 60_000);

  it('toujours juste, sure ou non : quinze retours par an au plus', () => {
    const suites: (readonly (Certitude | undefined)[])[] = [
      ['plutot'],
      ['certain'],
      [undefined],
      [undefined, 'plutot', 'certain'],
    ];
    for (const [nom, c] of CONTENUS)
      for (const certitudes of suites)
        for (let m = 1; m <= 3; m++) {
          const r = hasard(m);
          const lignes: LigneRevision[] = c.lues
            ? []
            : c.questions.map((q) => ligne(q, jour(0), 'test', { reussie: true }));
          const avant = lignes.length;
          for (let j = 1; j <= 365; j++) {
            const le = jour(j + r() / 2);
            for (const d of duesLe(c, lignes, le)) {
              const certitude = certitudes[Math.floor(r() * certitudes.length)];
              lignes.push(
                ligne(question(c, d.itemId), le, `${PREFIXE_REVISION}${j}`, {
                  reussie: true,
                  ...(certitude ? { certitude } : {}),
                }),
              );
            }
          }
          const retours = lignes.length - avant;
          expect(retours, `${nom} ${certitudes.join()}`).toBeGreaterThan(3);
          expect(retours, `${nom} ${certitudes.join()}`).toBeLessThanOrEqual(15);
        }
  }, 60_000);

  it('cinquante points lus le meme jour : tous poses, sans bloquer ni les points sus ni le point rate', () => {
    const lus = Array.from({ length: 50 }, (_, k) => `independance-education.lu-${k}`);
    const sus = Array.from({ length: 5 }, (_, k) => `independance-education.su-${k}`);
    const rate = 'independance-education.rate';
    const c: Contenu = {
      questions: [...sus, rate].map((n) => item(`q-${n}`, n)),
      reserve: lus.map((n, k) => cas(`c-${n}`, n, k)),
      lues: new Map(lus.map((n) => [n, jour(0)])),
    };
    // Five points right and one missed on day 5: due the very day the fifty points read arrive.
    const lignes = c.questions.map((q) =>
      ligne(q, jour(5), 'test', { reussie: q.notionId !== rate }),
    );
    const poses = new Map<string, number[]>();
    for (let j = 6; j <= 90; j++) {
      const dues = duesLe(c, lignes, jour(j + 0.1));
      expect(dues.length).toBeLessThanOrEqual(2);
      dues.forEach((d, k) => {
        poses.set(d.notionId, [...(poses.get(d.notionId) ?? []), j]);
        lignes.push(
          ligne(question(c, d.itemId), jour(j + 0.1), `${PREFIXE_REVISION}${j}-${k}`, {
            reussie: d.notionId !== rate,
          }),
        );
      });
    }
    expect(lus.filter((n) => !poses.has(n))).toEqual([]);
    // Two days after his answer, or a few days more: never behind the fifty.
    for (const n of sus) expect(poses.get(n)?.[0], n).toBeLessThanOrEqual(16);
    const jours = poses.get(rate)!;
    jours.forEach((j, i) => expect(j - (jours[i - 1] ?? 5)).toBeLessThanOrEqual(4));
  }, 60_000);

  it('cinquante-trois points lus et trois points toujours rates : le premier rappel d un point su reste au jour 8', () => {
    for (const n of [0, 1, 2, 3, 6]) {
      const { lus, sus, rates, c, lignes } = moduleLu(n);
      const posees = jouer(c, lignes, { de: 6, a: 90, parJour: 2, rates });
      const premiers = sus.map((p) => premierJour(posees, p));
      expect(Math.min(...premiers), `${n} rates`).toBe(8);
      expect(Math.max(...premiers), `${n} rates`).toBeLessThanOrEqual(14);
      expect(
        lus.filter((p) => premierJour(posees, p) > 80),
        `${n} rates`,
      ).toEqual([]);
      // The missed points keep their turn: never more than eleven days for one of them, even six of them.
      for (const p of rates) {
        const jours = posees.filter((d) => d.notionId === p).map((d) => d.j);
        [...jours, 90].forEach((j, i) =>
          expect(j - (jours[i - 1] ?? 5), `${n} rates`).toBeLessThanOrEqual(11),
        );
      }
    }
  }, 60_000);

  it('une seule question par jour et trois points toujours rates : il a ses rappels', () => {
    for (const n of [0, 1, 2, 3, 6]) {
      const { lus, sus, rates, c, lignes } = moduleLu(n);
      const posees = jouer(c, lignes, { de: 6, a: 60, parJour: 1, rates });
      const premiers = sus.map((p) => premierJour(posees, p));
      expect(Math.min(...premiers), `${n} rates`).toBeLessThanOrEqual(9);
      expect(Math.max(...premiers), `${n} rates`).toBeLessThanOrEqual(21);
      // One question out of three at least goes to each kind that waits: six missed points, six times three days.
      expect(lus.filter((p) => premierJour(posees, p) <= 60).length).toBeGreaterThanOrEqual(15);
      for (const p of rates) expect(premierJour(posees, p), `${n} rates`).toBeLessThanOrEqual(25);
    }
  }, 60_000);

  it('six points toujours rates : la verification d une erreur sure arrive a son septieme jour', () => {
    for (const parJour of [1, 2]) {
      const rates = points('rate', 6);
      const verifie = 'independance-education.verifie';
      const c: Contenu = {
        questions: [verifie, ...rates].map((p) => item(`q-${p}`, p)),
        reserve: [],
      };
      const lignes = [
        ligne(c.questions[0]!, jour(0), 'test', { reussie: false, certitude: 'certain' }),
        ...rates.map((p) => ligne(question(c, `q-${p}`), jour(0), 'test', { reussie: false })),
        ligne(c.questions[0]!, jour(1), 'test-2', { reussie: true, certitude: 'certain' }),
      ];
      const posees = jouer(c, lignes, { de: 2, a: 30, parJour, rates });
      expect(
        posees.filter((p) => p.genre === 'verification').map((p) => p.j),
        `${parJour} par jour`,
      ).toEqual([7]);
    }
  }, 60_000);

  it('cinq modules, deux par jour : le risque par trade dans les dix jours de sa carte, aucun module oublie', () => {
    // The five modules at their real size, one a week, each card on its day ; the point of the risk, late in the fifth.
    const TAILLES = [53, 44, 8, 79, 78] as const;
    const risque = 'analyse-technique-et-gestion.ton-risque-avant-d-entrer';
    const lus = new Map<string, Date>();
    TAILLES.forEach((n, m) => {
      for (let k = 0; k < n; k++) lus.set(`${MODULES[m]}.lu-${k}`, jour(m * 7 + (k * 7) / n));
    });
    lus.set(risque, jour(34));
    const c: Contenu = {
      questions: [],
      reserve: [...lus.keys()].flatMap((p) => [0, 1, 2].map((k) => cas(`c${k}-${p}`, p, k))),
      lues: lus,
    };
    // Present every day, then three days a week: the second one never has time for every point in a year.
    for (const jours of [
      [0, 1, 2, 3, 4, 5, 6],
      [0, 2, 4],
    ] as const) {
      const lignes: LigneRevision[] = [];
      const posees: Posee[] = [];
      for (let j = 0; j < 180; j++)
        if ((jours as readonly number[]).includes(j % 7))
          posees.push(...jouer(c, lignes, { de: j, a: j, parJour: 4 }));
      const nom = `${jours.length} jours par semaine`;
      const parJour = new Map<number, number>();
      for (const p of posees) parJour.set(p.j, (parJour.get(p.j) ?? 0) + 1);
      expect(Math.max(...parJour.values()), nom).toBe(2);
      expect(premierJour(posees, risque), nom).toBeLessThanOrEqual(44);
      // Every module with a point left to ask is asked again within three weeks, the first ones included.
      for (const m of [0, 1, 3, 4]) {
        const siens = posees.filter((p) => p.notionId.startsWith(`${MODULES[m]}.`)).map((p) => p.j);
        [...siens.filter((j) => j >= 42), 180].forEach((j, i, t) =>
          expect(j - (t[i - 1] ?? 42), `${nom}, ${MODULES[m]}`).toBeLessThanOrEqual(21),
        );
      }
    }
  }, 60_000);

  it('un an, trois jours par semaine, la liste ratee souvent : ses autres erreurs reviennent quand meme', () => {
    const autres = points('autre', 12);
    const tous = [...PROTEGE_TON_COMPTE, ...autres];
    for (const part of [0.4, 0.6]) {
      const r = hasard(7);
      const c: Contenu = {
        questions: tous.map((p) => item(`q-${p}`, p)),
        reserve: tous.flatMap((p) => [0, 1, 2].map((k) => cas(`c${k}-${p}`, p, k))),
      };
      const lignes = c.questions.map((q) => ligne(q, jour(0), 'test', { reussie: false }));
      const juste = (p: string) => r() < (PROTEGE_TON_COMPTE.has(p) ? part : 0.8);
      for (let j = 2; j < 365; j++)
        if ([0, 2, 4].includes(j % 7)) jouer(c, lignes, { de: j, a: j, parJour: 2, juste });
      // From each miss out of the list to the next time the point is asked, or to the end of the year.
      const attentes = lignes.flatMap((l, i) => {
        if (l.reussie || PROTEGE_TON_COMPTE.has(l.notionId)) return [];
        const retour = lignes.slice(i + 1).find((x) => x.notionId === l.notionId)?.le ?? jour(365);
        return [Math.round((retour.getTime() - l.le.getTime()) / MS_PAR_JOUR)];
      });
      expect(Math.max(...attentes), `${part} de justes sur la liste`).toBeLessThanOrEqual(45);
    }
  }, 60_000);

  it('soixante points sus en retard et six points rates : les points lus gardent leur tour', () => {
    for (const parJour of [1, 2]) {
      const sus = points('su', 60);
      const rates = points('rate', 6);
      const lus = points('lu', 8);
      const c: Contenu = {
        questions: [...sus, ...rates].map((p) => item(`q-${p}`, p)),
        reserve: lus.map((p, k) => cas(`c-${p}`, p, k)),
        lues: new Map(lus.map((p) => [p, jour(0)])),
      };
      const lignes = c.questions.map((q) =>
        ligne(q, jour(0), 'test', { reussie: sus.includes(q.notionId) }),
      );
      // Four kinds at most take turns: seven days, then one place out of four at the latest, eight times.
      const posees = jouer(c, lignes, { de: 3, a: 39, parJour, rates });
      expect(lus.filter((p) => premierJour(posees, p) === Infinity)).toEqual([]);
      expect(rates.filter((p) => premierJour(posees, p) === Infinity)).toEqual([]);
    }
  }, 60_000);
});
