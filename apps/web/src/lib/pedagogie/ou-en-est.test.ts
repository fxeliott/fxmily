import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * L1b, step 8 (L1B-DECISION Q3): "where the member is" is read in three bounded requests
 * (`lireOuEnEst`) and computed by a PURE function (`ouEnEst`). A fictive base: `groupBy` groups the
 * journal by kind and key with its first and last server time, as PostgreSQL would ; each aggregate
 * hands back its `_max`. Fictive user, fictive card names only.
 */
const { journal, groupBy, aggReponses, aggTentatives } = vi.hoisted(() => {
  type Ligne = { kind: string; unitKey: string | null; recordedAt: Date };
  type Groupe = {
    kind: string;
    unitKey: string | null;
    _min: { recordedAt: Date };
    _max: { recordedAt: Date };
  };
  const journal: Ligne[] = [];
  return {
    journal,
    groupBy: vi.fn(async (_a: unknown): Promise<Groupe[]> => {
      const groupes = new Map<string, Groupe>();
      for (const l of journal) {
        const cle = `${l.kind}|${l.unitKey}`;
        const g = groupes.get(cle);
        if (!g)
          groupes.set(cle, {
            kind: l.kind,
            unitKey: l.unitKey,
            _min: { recordedAt: l.recordedAt },
            _max: { recordedAt: l.recordedAt },
          });
        else {
          if (l.recordedAt < g._min.recordedAt) g._min = { recordedAt: l.recordedAt };
          if (l.recordedAt > g._max.recordedAt) g._max = { recordedAt: l.recordedAt };
        }
      }
      return [...groupes.values()];
    }),
    aggReponses: vi.fn(async (_a: unknown) => ({ _max: { createdAt: null as Date | null } })),
    aggTentatives: vi.fn(async (_a: unknown) => ({ _max: { answeredAt: null as Date | null } })),
  };
});
vi.mock('@/lib/db', () => ({
  db: {
    learningEvent: { groupBy },
    formationFreeAnswer: { aggregate: aggReponses },
    learningQuizAttempt: { aggregate: aggTentatives },
  },
}));

import { JOURS_ABSENCE_RETOUR } from './constants';
import { CLE_ENTREE } from './evenements';
import { lireJournal, lireOuEnEst, ouEnEst, type LigneJournal, type Lu } from './faits';
import { chaineOuverte, moduleParcours, type ModuleId } from './parcours';
import { TOUS } from './tous-publies.test-aide';

const USER = 'usr_fictif_1000000001';
const JOUR = 86_400_000;
const D0 = new Date(Date.UTC(2026, 0, 5, 9));
const plus = (d: Date, jours: number) => new Date(d.getTime() + jours * JOUR);
const M1 = 'independance-education';
const M2 = 'parametres-tradingview';
/** One group of the journal: a kind, a key, its first and last server time. */
const J = (
  kind: string,
  unitKey: string | null,
  premier = D0,
  dernier = premier,
): LigneJournal => ({
  kind,
  unitKey,
  premier,
  dernier,
});
const ENTREE = J('unite_deverrouillee', CLE_ENTREE);
const fait = (cle: string, le = D0) => J('unite_completee', cle, le);
/** Every step of these modules submitted, along their chain. */
const tout = (...modules: ModuleId[]) =>
  modules.flatMap((m) => moduleParcours(m).etapes.map((e) => fait(`${m}.${e.type}`)));
const lu = (
  j: readonly LigneJournal[],
  derniereReponse: Date | null = null,
  derniereTentative: Date | null = null,
): Lu => ({ journal: j, derniereReponse, derniereTentative });
const MAINTENANT = plus(D0, 1);
const RIEN = {
  entreeVue: false,
  entreeLe: null,
  module: M1,
  etape: 'video',
  carte: null,
  palier: null,
  retour: false,
  seance: false,
  retourAttendu: null,
};
const CHAINE = chaineOuverte().map((m) => m.id);
const CARTES = ['carte-fictive-a', 'carte-fictive-b', 'carte-fictive-c'];

beforeEach(() => {
  journal.splice(0, journal.length);
  groupBy.mockClear();
  aggReponses.mockClear();
  aggTentatives.mockClear();
  aggReponses.mockResolvedValue({ _max: { createdAt: null } });
  aggTentatives.mockResolvedValue({ _max: { answeredAt: null } });
});

describe('lireOuEnEst (L1b, 8)', () => {
  it('trois lectures en parallele, chacune bornee : le journal groupe et deux agregats', async () => {
    let liberer = () => {};
    groupBy.mockImplementationOnce(
      () =>
        new Promise((ok) => {
          liberer = () => ok([]);
        }),
    );
    const attente = lireOuEnEst(USER);
    // The two aggregates left while the journal still waits: in parallel, never one after the other.
    expect(aggReponses).toHaveBeenCalledWith({
      where: { userId: USER },
      _max: { createdAt: true },
    });
    expect(aggTentatives).toHaveBeenCalledWith({
      where: { userId: USER },
      _max: { answeredAt: true },
    });
    liberer();
    expect(await attente).toEqual(lu([]));
    expect(groupBy).toHaveBeenCalledTimes(1);
    expect(groupBy).toHaveBeenCalledWith({
      by: ['kind', 'unitKey'],
      where: { userId: USER },
      _min: { recordedAt: true },
      _max: { recordedAt: true },
    });
    expect(aggReponses).toHaveBeenCalledTimes(1);
    expect(aggTentatives).toHaveBeenCalledTimes(1);
  });

  it('les deux dates d activite hors du journal passent telles quelles', async () => {
    aggReponses.mockResolvedValue({ _max: { createdAt: plus(D0, 2) } });
    aggTentatives.mockResolvedValue({ _max: { answeredAt: plus(D0, 3) } });
    journal.push({ kind: 'unite_deverrouillee', unitKey: CLE_ENTREE, recordedAt: D0 });
    expect(await lireOuEnEst(USER)).toEqual(lu([ENTREE], plus(D0, 2), plus(D0, 3)));
  });

  it('lireJournal : un second Commencer dix jours plus tard ne deplace pas l entree', async () => {
    journal.push(
      { kind: 'unite_deverrouillee', unitKey: CLE_ENTREE, recordedAt: plus(D0, 10) },
      { kind: 'unite_deverrouillee', unitKey: CLE_ENTREE, recordedAt: D0 },
    );
    const lus = await lireJournal(USER);
    expect(lus).toEqual([J('unite_deverrouillee', CLE_ENTREE, D0, plus(D0, 10))]);
    expect(ouEnEst(lu(lus), plus(D0, 11), undefined, TOUS).entreeLe).toEqual(D0);
  });
});

describe('ouEnEst', () => {
  it('ouEnEst : rien commence, le premier module et sa video, rien d autre', () => {
    expect(ouEnEst(lu([]), MAINTENANT, undefined, TOUS)).toStrictEqual(RIEN);
  });

  it('ouEnEst : entree vue, sa date est la premiere ecriture de l entree', () => {
    const r = ouEnEst(
      lu([J('unite_deverrouillee', CLE_ENTREE, D0, plus(D0, 10))]),
      plus(D0, 11),
      undefined,
      TOUS,
    );
    expect(r).toStrictEqual({ ...RIEN, entreeVue: true, entreeLe: D0 });
  });

  it('ouEnEst : deux cartes faites, la carte suivante servie', () => {
    const j = [
      ENTREE,
      fait(`${M1}.video`),
      ...CARTES.slice(0, 2).map((c) => fait(`${M1}.carte.${c}`)),
    ];
    expect(ouEnEst(lu(j), MAINTENANT, { module: M1, noms: CARTES }, TOUS)).toStrictEqual({
      ...RIEN,
      entreeVue: true,
      entreeLe: D0,
      etape: 'carte',
      carte: 'carte-fictive-c',
    });
  });

  it('ouEnEst : la carte se lit seulement pour le module passe, a l etape carte', () => {
    const j = [ENTREE, fait(`${M1}.video`), fait(`${M1}.carte.carte-fictive-a`)];
    expect(ouEnEst(lu(j), MAINTENANT, undefined, TOUS).carte).toBeNull();
    expect(ouEnEst(lu(j), MAINTENANT, { module: M2, noms: CARTES }, TOUS).carte).toBeNull();
    expect(ouEnEst(lu([ENTREE]), MAINTENANT, { module: M1, noms: CARTES }, TOUS).carte).toBeNull();
    const toutes = [...j, ...CARTES.map((c) => fait(`${M1}.carte.${c}`))];
    expect(ouEnEst(lu(toutes), MAINTENANT, { module: M1, noms: CARTES }, TOUS)).toMatchObject({
      etape: 'carte',
      carte: null,
    });
  });

  it('ouEnEst : module 1 fini, le module 2 commence par son retour sur la phrase, puis par sa video', () => {
    // Product decision: the return on the member's sentence comes first, before any step.
    expect(ouEnEst(lu([ENTREE, ...tout(M1)]), MAINTENANT, undefined, TOUS)).toMatchObject({
      module: M2,
      etape: null,
      seance: true,
      palier: null,
    });
    expect(
      ouEnEst(lu([ENTREE, ...tout(M1), fait(`${M2}.seance`)]), MAINTENANT, undefined, TOUS),
    ).toMatchObject({
      module: M2,
      etape: 'video',
      seance: false,
      palier: null,
    });
  });

  it('ouEnEst : le module 3 commence par son retour, puis par carte', () => {
    expect(ouEnEst(lu([ENTREE, ...tout(M1, M2)]), MAINTENANT, undefined, TOUS)).toMatchObject({
      module: 'prop-firms',
      etape: null,
      seance: true,
    });
    expect(
      ouEnEst(
        lu([ENTREE, ...tout(M1, M2), fait('prop-firms.seance')]),
        MAINTENANT,
        undefined,
        TOUS,
      ),
    ).toMatchObject({ module: 'prop-firms', etape: 'carte', seance: false });
  });

  it('ouEnEst : tout fait, ni module ni etape ni carte', () => {
    const r = ouEnEst(
      lu([ENTREE, ...tout(...CHAINE)]),
      MAINTENANT,
      { module: M1, noms: CARTES },
      TOUS,
    );
    expect(r).toMatchObject({ module: null, etape: null, carte: null });
  });

  it('ouEnEst : le palier se lit par palierAtteint', () => {
    const palier = (...m: ModuleId[]) =>
      ouEnEst(lu([ENTREE, ...tout(...m)]), MAINTENANT, undefined, TOUS).palier;
    expect(palier(M1)).toBeNull();
    expect(palier(M1, M2)).toBe('installe');
    expect(palier(...CHAINE.slice(0, 4))).toBe('lecteur-de-marche');
    expect(palier(...CHAINE)).toBe('redacteur-de-plans');
  });

  it('ouEnEst : le module suit la chaine ouverte, la premiere etape ouverte non soumise', () => {
    const sauf = (m: ModuleId, type: string) => tout(m).filter((l) => l.unitKey !== `${m}.${type}`);
    // The last step of module 1 submitted out of order: module 2 opens, but module 1 comes first.
    const r = ouEnEst(lu([ENTREE, ...sauf(M1, 'carte'), ...tout(M2)]), MAINTENANT, undefined, TOUS);
    expect(r).toMatchObject({ module: M1, etape: 'carte' });
    for (const [i, id] of CHAINE.entries())
      expect(
        ouEnEst(lu([ENTREE, ...tout(...CHAINE.slice(0, i))]), MAINTENANT, undefined, TOUS).module,
      ).toBe(id);
  });

  it('ouEnEst : retour, sans aucune activite jamais', () => {
    expect(ouEnEst(lu([]), plus(D0, 365), undefined, TOUS).retour).toBe(false);
  });

  it('ouEnEst : retour apres JOURS_ABSENCE_RETOUR jours sans activite, pas avant', () => {
    const j = [fait(`${M1}.video`)];
    expect(ouEnEst(lu(j), plus(D0, JOURS_ABSENCE_RETOUR), undefined, TOUS).retour).toBe(true);
    expect(
      ouEnEst(lu(j), new Date(plus(D0, JOURS_ABSENCE_RETOUR).getTime() - 1), undefined, TOUS)
        .retour,
    ).toBe(false);
  });

  it('ouEnEst : retour, une reponse recente sans evenement n est pas un retour', () => {
    expect(
      ouEnEst(lu([fait(`${M1}.video`)], plus(D0, 29)), plus(D0, 30), undefined, TOUS).retour,
    ).toBe(false);
    // A free answer is activity on its own: the last one, thirty days ago, is a return.
    expect(ouEnEst(lu([], D0), plus(D0, 30), undefined, TOUS).retour).toBe(true);
  });

  it('ouEnEst : retour, une tentative recente sans evenement n est pas un retour', () => {
    expect(
      ouEnEst(lu([fait(`${M1}.video`)], null, plus(D0, 29)), plus(D0, 30), undefined, TOUS).retour,
    ).toBe(false);
    expect(ouEnEst(lu([], null, D0), plus(D0, 30), undefined, TOUS).retour).toBe(true);
  });

  it('ouEnEst : retour lit la derniere ecriture d un groupe, jamais la premiere', () => {
    const j = [J('unite_completee', `${M1}.video`, D0, plus(D0, 29))];
    expect(ouEnEst(lu(j), plus(D0, 30), undefined, TOUS).retour).toBe(false);
  });

  it('ouEnEst : jamais une duree, jamais une adresse', () => {
    const r = ouEnEst(lu([ENTREE, fait(`${M1}.video`)], D0, D0), plus(D0, 40), undefined, TOUS);
    expect(Object.keys(r).sort()).toEqual(
      [
        'carte',
        'entreeLe',
        'entreeVue',
        'etape',
        'module',
        'palier',
        'retour',
        'retourAttendu',
        'seance',
      ].sort(),
    );
    expect(Object.values(r).filter((v) => typeof v === 'number')).toEqual([]);
  });
});
