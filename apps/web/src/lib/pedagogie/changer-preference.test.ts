import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * « Tes choix »: one change of one choice, in ONE transaction, on a fictive base that keeps its traces in
 * memory and writes down, in order, what each call did (inside the transaction, or outside it). Fictive members only.
 */
type Trace = { userId: string; traceKey: string };
const h = vi.hoisted(() => {
  const journal: string[] = [];
  const etat = { traces: [] as Trace[] };
  const tx = {
    $executeRaw: vi.fn(async (_s: TemplateStringsArray, ...valeurs: unknown[]) => {
      journal.push(`verrou:${String(valeurs[0])}`);
      return 1;
    }),
    formationPreference: {
      upsert: vi.fn(async (_a: unknown) => {
        journal.push('etat');
        return {};
      }),
    },
    learningEvent: {
      // The read of « Avant de commencer » (`premierChoix`), under the lock: never chosen by default.
      findFirst: vi.fn(async (_a: unknown): Promise<{ id: string } | null> => {
        journal.push('lu');
        return null;
      }),
      createMany: vi.fn(async (_a: unknown) => {
        journal.push('evenement');
        return { count: 1 };
      }),
    },
    learningTrace: {
      deleteMany: vi.fn(async (a: { where?: { userId?: string } }) => {
        journal.push('effacement');
        const vise = (t: Trace) => a.where?.userId === undefined || t.userId === a.where.userId;
        const avant = etat.traces.length;
        etat.traces = etat.traces.filter((t) => !vise(t));
        return { count: avant - etat.traces.length };
      }),
    },
  };
  const db = {
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => {
      journal.push('debut');
      const r = await fn(tx);
      journal.push('fin');
      return r;
    }),
    formationPreference: { findUnique: vi.fn() },
    learningEvent: { findFirst: vi.fn() },
    // A write that would leave the transaction: seen apart, and it erases everything.
    learningTrace: {
      deleteMany: vi.fn(async () => {
        journal.push('effacement-hors-transaction');
        etat.traces = [];
        return { count: 0 };
      }),
    },
  };
  return { journal, etat, tx, db, rapport: vi.fn() };
});
vi.mock('@/lib/db', () => ({ db: h.db }));
vi.mock('@/lib/pedagogie/rapport-erreur', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/rapport-erreur')>()),
  rapporterErreur: h.rapport,
}));

import {
  changerPreference,
  CHAMPS_DE_CHOIX,
  ecranSuivi,
  lireChoix,
  suiviDejaChoisi,
  suiviDuMembre,
} from './changer-preference';
import { SUIVI_REFUSE_PAR_DEFAUT } from './traces';

const MEMBRE = 'usr_fictif_2000000001';
const AUTRE = 'usr_fictif_2000000002';
const evenement = (champ: string, valeur: boolean, userId = MEMBRE) => ({
  userId,
  eventKey: '00000000-0000-4000-8000-000000000901',
  kind: 'preference_modifiee' as const,
  unitKey: null,
  objectifId: null,
  payload: { champ, valeur },
  contentHash: null,
  occurredAt: new Date(0),
});

beforeEach(() => {
  vi.clearAllMocks();
  h.journal.length = 0;
  h.etat.traces = [
    { userId: MEMBRE, traceKey: 't-fictive-1' },
    { userId: MEMBRE, traceKey: 't-fictive-2' },
    { userId: AUTRE, traceKey: 't-fictive-3' },
  ];
});

describe('changerPreference', () => {
  it('les deux champs, une liste fermee', () => {
    expect(CHAMPS_DE_CHOIX).toEqual(['revisions', 'suivi']);
  });

  it('refus du suivi : verrou, evenement, etat puis effacement, dans une seule transaction', async () => {
    await changerPreference(MEMBRE, 'suivi', true, evenement('refusSuivi', true));
    expect(h.db.$transaction).toHaveBeenCalledTimes(1);
    expect(h.journal).toEqual([
      'debut',
      `verrou:${MEMBRE}`,
      'evenement',
      'etat',
      'effacement',
      'fin',
    ]);
  });

  it('refus du suivi : les traces du membre effacees, celles d un autre membre intactes', async () => {
    await changerPreference(MEMBRE, 'suivi', true, evenement('refusSuivi', true));
    expect(h.tx.learningTrace.deleteMany).toHaveBeenCalledWith({ where: { userId: MEMBRE } });
    expect(h.etat.traces).toEqual([{ userId: AUTRE, traceKey: 't-fictive-3' }]);
  });

  it('refus du suivi : l etat suiviRefuse, jamais adaptationRefused, la ligne creee si elle manque', async () => {
    await changerPreference(MEMBRE, 'suivi', true, evenement('refusSuivi', true));
    expect(h.tx.formationPreference.upsert).toHaveBeenCalledWith({
      where: { userId: MEMBRE },
      create: { userId: MEMBRE, suiviRefuse: true },
      update: { suiviRefuse: true },
    });
  });

  it('accepter de nouveau le suivi : rien efface, rien rendu', async () => {
    await changerPreference(MEMBRE, 'suivi', false, evenement('refusSuivi', false));
    // « Tes choix »: no read of « already chosen », an acceptance always passes there.
    expect(h.tx.learningEvent.findFirst).not.toHaveBeenCalled();
    expect(h.journal).not.toContain('effacement');
    expect(h.etat.traces).toHaveLength(3);
    expect(h.tx.formationPreference.upsert).toHaveBeenCalledWith({
      where: { userId: MEMBRE },
      create: { userId: MEMBRE, suiviRefuse: false },
      update: { suiviRefuse: false },
    });
  });

  it('refus des revisions : adaptationRefused, aucune trace effacee', async () => {
    await changerPreference(MEMBRE, 'revisions', true, evenement('refusAdaptation', true));
    expect(h.tx.formationPreference.upsert).toHaveBeenCalledWith({
      where: { userId: MEMBRE },
      create: { userId: MEMBRE, adaptationRefused: true },
      update: { adaptationRefused: true },
    });
    expect(h.journal).not.toContain('effacement');
    expect(h.etat.traces).toHaveLength(3);
  });

  it('l evenement est ecrit pour ce membre, meme si sa ligne en nomme un autre ; un renvoi n ecrit rien', async () => {
    await changerPreference(MEMBRE, 'revisions', false, evenement('refusAdaptation', false, AUTRE));
    expect(h.tx.learningEvent.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ userId: MEMBRE, kind: 'preference_modifiee' })],
      skipDuplicates: true,
    });
  });

  it('une base en echec : l erreur remonte a l action, rien n est efface', async () => {
    h.tx.formationPreference.upsert.mockRejectedValueOnce(new Error('base fictive'));
    await expect(
      changerPreference(MEMBRE, 'suivi', true, evenement('refusSuivi', true)),
    ).rejects.toThrow('base fictive');
    expect(h.etat.traces).toHaveLength(3);
  });

  it('cle deja ecrite : ni etat ni effacement, l histoire et l etat ne se separent pas', async () => {
    h.tx.learningEvent.createMany.mockImplementationOnce(async () => {
      h.journal.push('evenement');
      return { count: 0 };
    });
    await changerPreference(MEMBRE, 'suivi', true, evenement('refusSuivi', true));
    expect(h.journal).toEqual(['debut', `verrou:${MEMBRE}`, 'evenement', 'fin']);
    expect(h.tx.formationPreference.upsert).not.toHaveBeenCalled();
    expect(h.etat.traces).toHaveLength(3);
  });

  it('cle deja ecrite pour les revisions : ni etat ni evenement de plus', async () => {
    h.tx.learningEvent.createMany.mockImplementationOnce(async () => {
      h.journal.push('evenement');
      return { count: 0 };
    });
    await changerPreference(MEMBRE, 'revisions', true, evenement('refusAdaptation', true));
    expect(h.journal).toEqual(['debut', `verrou:${MEMBRE}`, 'evenement', 'fin']);
    expect(h.tx.learningEvent.createMany).toHaveBeenCalledTimes(1);
    expect(h.tx.formationPreference.upsert).not.toHaveBeenCalled();
  });
});

describe('lireChoix et suiviDuMembre', () => {
  it('sans ligne : rien choisi, le defaut de traces.ts ; les deux champs lus pour ce membre', async () => {
    h.db.formationPreference.findUnique.mockResolvedValueOnce(null);
    expect(await lireChoix(MEMBRE)).toEqual({
      revisionsArretees: false,
      suiviRefuse: SUIVI_REFUSE_PAR_DEFAUT,
    });
    expect(h.db.formationPreference.findUnique).toHaveBeenCalledWith({
      where: { userId: MEMBRE },
      select: { adaptationRefused: true, suiviRefuse: true },
    });
  });

  it('une ligne : ses deux choix, tels qu ecrits', async () => {
    h.db.formationPreference.findUnique.mockResolvedValueOnce({
      adaptationRefused: true,
      suiviRefuse: true,
    });
    expect(await lireChoix(MEMBRE)).toEqual({ revisionsArretees: true, suiviRefuse: true });
  });

  it('suivi refuse : l ecran ne mesure pas ; accepte : il mesure', async () => {
    h.db.formationPreference.findUnique.mockResolvedValueOnce({
      adaptationRefused: false,
      suiviRefuse: true,
    });
    expect(await suiviDuMembre(MEMBRE)).toBe(0);
    h.db.formationPreference.findUnique.mockResolvedValueOnce({
      adaptationRefused: false,
      suiviRefuse: false,
    });
    // Under the older words, the first form: the new fields never leave the screen.
    h.db.learningEvent.findFirst.mockResolvedValueOnce({
      payload: { valeur: false, mots: 'avant-de-commencer.1' },
    });
    expect(await suiviDuMembre(MEMBRE)).toBe(1);
    // He refused, then accepted in « Tes choix »: its words announce the first form.
    h.db.formationPreference.findUnique.mockResolvedValueOnce({ suiviRefuse: false });
    h.db.learningEvent.findFirst.mockResolvedValueOnce({
      payload: { valeur: false, mots: 'tes-choix.1' },
    });
    expect(await suiviDuMembre(MEMBRE)).toBe(1);
  });

  it('le test et une revision : mesures sous des mots qui l annoncent seulement, jamais sous un accord ancien', async () => {
    const accord = (suiviRefuse: boolean, mots: string) => {
      h.db.formationPreference.findUnique.mockResolvedValueOnce({ suiviRefuse });
      h.db.learningEvent.findFirst.mockResolvedValueOnce({ payload: { valeur: false, mots } });
    };
    accord(false, 'avant-de-commencer.2');
    expect(await ecranSuivi(MEMBRE)).toBe(true);
    accord(false, 'avant-de-commencer.1');
    expect(await ecranSuivi(MEMBRE)).toBe(false);
    h.db.learningEvent.findFirst.mockReset();
    h.db.formationPreference.findUnique.mockResolvedValueOnce({ suiviRefuse: true });
    expect(await ecranSuivi(MEMBRE)).toBe(false);
    expect(h.db.learningEvent.findFirst).not.toHaveBeenCalled();
    // A failed read measures nothing, and the screen stays.
    h.db.formationPreference.findUnique.mockResolvedValueOnce({ suiviRefuse: false });
    h.db.learningEvent.findFirst.mockRejectedValueOnce(new Error('base fictive'));
    expect(await ecranSuivi(MEMBRE)).toBe(false);
    expect(h.rapport).toHaveBeenCalledWith('formation.preference', expect.any(Error));
  });

  it('une lecture en echec : rien mesure, rapporte par son nom', async () => {
    h.db.formationPreference.findUnique.mockRejectedValueOnce(new Error('base fictive'));
    expect(await suiviDuMembre(MEMBRE)).toBe(0);
    expect(h.rapport).toHaveBeenCalledWith('formation.preference', expect.any(Error));
  });
});

// The screen « Avant de commencer » is shown until his first choice of the tracking.
describe('suiviDejaChoisi', () => {
  it('un evenement refusSuivi de ce membre : il a deja choisi ; la lecture ne vise que ce champ', async () => {
    h.db.learningEvent.findFirst.mockResolvedValueOnce({ id: 'evt-fictif' });
    await expect(suiviDejaChoisi('usr_fictif_choix')).resolves.toBe(true);
    expect(h.db.learningEvent.findFirst).toHaveBeenLastCalledWith({
      where: {
        userId: 'usr_fictif_choix',
        kind: 'preference_modifiee',
        payload: { path: ['champ'], equals: 'refusSuivi' },
      },
      select: { id: true },
    });
  });

  it('aucun evenement : jamais choisi, meme si une ligne a ete creee par les revisions', async () => {
    h.db.learningEvent.findFirst.mockResolvedValueOnce(null);
    await expect(suiviDejaChoisi('usr_fictif_choix')).resolves.toBe(false);
  });
});

// Withdrawing consent is as easy as giving it (GDPR, article 7(3)): on « Avant de commencer », « already chosen » is
// judged under the lock of his tracking, in the transaction of the write.
describe('changerPreference depuis Avant de commencer (premierChoix)', () => {
  const CLES = ['00000000-0000-4000-8000-000000000911', '00000000-0000-4000-8000-000000000912'];

  function dejaChoisi() {
    h.tx.learningEvent.findFirst.mockImplementationOnce(async () => {
      h.journal.push('lu');
      return { id: 'evt-fictif' };
    });
  }

  it('jamais choisi : le test sous le verrou, dans la transaction, puis le choix ecrit', async () => {
    await expect(
      changerPreference(MEMBRE, 'suivi', false, evenement('refusSuivi', false), true),
    ).resolves.toBe(false);
    expect(h.journal).toEqual(['debut', `verrou:${MEMBRE}`, 'lu', 'evenement', 'etat', 'fin']);
    expect(h.tx.learningEvent.findFirst).toHaveBeenCalledWith({
      where: {
        userId: MEMBRE,
        kind: 'preference_modifiee',
        payload: { path: ['champ'], equals: 'refusSuivi' },
      },
      select: { id: true },
    });
    expect(h.db.learningEvent.findFirst).not.toHaveBeenCalled();
  });

  it('deja decide + refuser : le refus passe quand meme, verrou, evenement, etat puis effacement', async () => {
    dejaChoisi();
    await expect(
      changerPreference(MEMBRE, 'suivi', true, evenement('refusSuivi', true), true),
    ).resolves.toBe(true);
    expect(h.journal).toEqual([
      'debut',
      `verrou:${MEMBRE}`,
      'lu',
      'evenement',
      'etat',
      'effacement',
      'fin',
    ]);
    expect(h.tx.formationPreference.upsert).toHaveBeenCalledWith({
      where: { userId: MEMBRE },
      create: { userId: MEMBRE, suiviRefuse: true },
      update: { suiviRefuse: true },
    });
    expect(h.etat.traces).toEqual([{ userId: AUTRE, traceKey: 't-fictive-3' }]);
  });

  it('deja decide + accepter : un accord perime n ecrit rien', async () => {
    dejaChoisi();
    await expect(
      changerPreference(MEMBRE, 'suivi', false, evenement('refusSuivi', false), true),
    ).resolves.toBe(true);
    expect(h.journal).toEqual(['debut', `verrou:${MEMBRE}`, 'lu', 'fin']);
    expect(h.tx.learningEvent.createMany).not.toHaveBeenCalled();
    expect(h.tx.formationPreference.upsert).not.toHaveBeenCalled();
    expect(h.etat.traces).toHaveLength(3);
  });

  it('deux envois contraires en meme temps : le second attend le verrou et lit le premier, le refus gagne', async () => {
    for (const ordre of [
      [true, false],
      [false, true],
    ]) {
      const base = { ecrits: [] as unknown[], suiviRefuse: null as boolean | null };
      let file: Promise<void> = Promise.resolve();
      // One fictive transaction: its lock waits for the one taken before to end, its reads see what that one wrote.
      const transaction = async (fn: (t: typeof h.tx) => Promise<unknown>) => {
        const relacher: (() => void)[] = [];
        const tx = {
          ...h.tx,
          $executeRaw: vi.fn(async () => {
            const avant = file;
            file = new Promise<void>((r) => relacher.push(() => r()));
            await avant;
            return 1;
          }),
          formationPreference: {
            upsert: vi.fn(async (a: { update: { suiviRefuse?: boolean } }) => {
              base.suiviRefuse = a.update.suiviRefuse ?? base.suiviRefuse;
              return {};
            }),
          },
          learningEvent: {
            findFirst: vi.fn(async () => (base.ecrits.length ? { id: 'evt-fictif' } : null)),
            createMany: vi.fn(async (a: { data: { payload: unknown }[] }) => {
              base.ecrits.push(...a.data.map((d) => d.payload));
              return { count: a.data.length };
            }),
          },
        };
        try {
          return await fn(tx as unknown as typeof h.tx);
        } finally {
          for (const r of relacher) r();
        }
      };
      h.db.$transaction.mockImplementationOnce(transaction).mockImplementationOnce(transaction);
      const rendus = await Promise.all(
        ordre.map((valeur, i) => {
          const e = { ...evenement('refusSuivi', valeur), eventKey: CLES[i]! };
          return changerPreference(MEMBRE, 'suivi', valeur, e, true);
        }),
      );
      const ou = `ordre ${ordre.join(',')}`;
      const entrees = rendus.filter((deja) => !deja);
      expect(base.suiviRefuse, ou).toBe(true);
      expect(entrees, ou).toHaveLength(1);
    }
  });
});
