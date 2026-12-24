import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { moduleParcours } from '@/lib/pedagogie/parcours';
import { LIGNES_PAR_JOUR } from '@/lib/pedagogie/unite-ouverte';

import { bougiesSynthetiques, exerciceSynthetique } from './exercice-synthetique';
import { MODULE_PRATIQUE } from './pratique';

// The writer of a play of the practice (`jouerPratiqueAction`), against a base held in memory. SYNTHETIC fixtures.
const m = vi.hoisted(() => ({
  acces: vi.fn(async () => ({ userId: 'usr_fictif_1' })),
  faits: vi.fn(),
  lire: vi.fn(),
  count: vi.fn(),
  lignes: [] as { eventKey: string }[],
  plafond: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/pedagogie/maitrises-ecriture', () => ({ rangerGains: vi.fn(async () => 0) }));
vi.mock('@/lib/pedagogie/limite-textes', () => ({ envoiTexteRefuse: vi.fn(async () => false) }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: m.acces }));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: m.faits }));
vi.mock('@/lib/pedagogie/pratique/lecture', () => ({ lireExercice: m.lire }));
vi.mock('@/lib/pedagogie/unite-ouverte', async (original) => ({
  ...(await original<typeof import('@/lib/pedagogie/unite-ouverte')>()),
  signalerPlafondUneFois: m.plafond,
}));
vi.mock('@/lib/db', () => ({
  db: {
    learningEvent: {
      count: m.count,
      // The unique (member, event key) of the base, as `skipDuplicates` keeps it.
      createMany: vi.fn(
        async ({
          data,
          skipDuplicates,
        }: {
          data: { eventKey: string }[];
          skipDuplicates?: boolean;
        }) => {
          for (const d of data) {
            if (!m.lignes.some((l) => l.eventKey === d.eventKey)) m.lignes.push(d);
            else if (!skipDuplicates) throw new Error('P2002 unique (member, event key)');
          }
        },
      ),
    },
  },
}));

const { jouerPratiqueAction } = await import('@/app/(pedagogie)/formation/actions');

const ID = exerciceSynthetique().id;
const ouvert = {
  actes: {
    [MODULE_PRATIQUE]: {
      soumis: new Set(moduleParcours(MODULE_PRATIQUE).etapes.map((e) => e.type)),
      videoValidee: true,
    },
  },
};
const envoi = (choix = [1, 0, 1, 0], o: Record<string, unknown> = {}) => ({
  evenement: {
    kind: 'exercice_joue',
    eventKey: '00000000-0000-4000-8000-000000000001',
    occurredAt: '2030-01-01T00:00:00Z', // allow-absolute-date invented prices, never compared with the clock
    unitKey: 'pratique',
    payload: {
      exercice: 'pratique',
      id: ID,
      choix,
      certitudes: choix.map(() => 'plutot'),
      version: 1,
    },
    ...o,
  },
});

beforeEach(() => {
  m.lignes.length = 0;
  m.faits.mockResolvedValue(ouvert);
  m.lire.mockResolvedValue({
    id: ID,
    exercice: exerciceSynthetique(),
    bougies: bougiesSynthetiques(),
    hash: 'empreinte-servie',
  });
  m.count.mockResolvedValue(0);
});
afterEach(() => vi.clearAllMocks());

describe('jouerPratiqueAction', () => {
  it('garde une ligne : l exercice, ses choix par rang, sa certitude, l empreinte servie, rien d autre', async () => {
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: true });
    expect(m.lignes).toHaveLength(1);
    expect(m.lignes[0]).toMatchObject({
      kind: 'exercice_joue',
      unitKey: 'pratique',
      contentHash: 'empreinte-servie',
      payload: {
        exercice: 'pratique',
        id: ID,
        choix: [1, 0, 1, 0],
        certitudes: ['plutot', 'plutot', 'plutot', 'plutot'],
        version: 1,
      },
    });
    expect(Object.keys((m.lignes[0] as unknown as { payload: object }).payload).sort()).toEqual([
      'certitudes',
      'choix',
      'exercice',
      'id',
      'version',
    ]);
  });

  it('un envoi rejoue ne s ecrit qu une fois ; deux onglets, deux parties', async () => {
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: true });
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: true });
    expect(m.lignes).toHaveLength(1);
    await jouerPratiqueAction(
      envoi([1, 0, 1, 0], { eventKey: '00000000-0000-4000-8000-000000000002' }),
    );
    expect(m.lignes).toHaveLength(2);
  });

  it('pas ouverte : refusee, rien d ecrit', async () => {
    m.faits.mockResolvedValue({ actes: {} });
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: false, error: 'step_closed' });
    expect(m.lignes).toHaveLength(0);
  });

  it('exercice inconnu ou retire : refuse, rien d ecrit', async () => {
    m.lire.mockResolvedValue(null);
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: false, error: 'unknown_item' });
    expect(m.lignes).toHaveLength(0);
  });

  it('choix hors des options ou compte faux : le serveur rejuge et refuse', async () => {
    for (const choix of [
      [9, 0, 1, 0],
      [1, 0, 1],
    ])
      expect(await jouerPratiqueAction(envoi(choix)), JSON.stringify(choix)).toEqual({
        ok: false,
        error: 'invalid_input',
      });
    expect(m.lignes).toHaveLength(0);
  });

  it('sous la cle d une carte ou d une autre forme : invalide', async () => {
    expect(await jouerPratiqueAction(envoi(undefined, { unitKey: 'prop-firms.carte.x' }))).toEqual({
      ok: false,
      error: 'invalid_input',
    });
    expect(await jouerPratiqueAction({ evenement: { kind: 'exercice_joue' } })).toEqual({
      ok: false,
      error: 'invalid_input',
    });
  });

  it('la limite d envois par exercice et par jour s applique, avec son signalement', async () => {
    m.count.mockResolvedValue(LIGNES_PAR_JOUR);
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: true });
    expect(m.lignes).toHaveLength(0);
    expect(m.plafond).toHaveBeenCalledWith(
      'formation.gestes',
      'usr_fictif_1',
      `pratique.${ID}`,
      expect.any(Error),
    );
    expect(m.count.mock.calls[0]![0]).toMatchObject({
      where: { unitKey: 'pratique', payload: { path: ['id'], equals: ID } },
    });
  });

  it('une lecture en panne : unknown, rien d ecrit', async () => {
    m.lire.mockRejectedValue(new Error('base'));
    expect(await jouerPratiqueAction(envoi())).toEqual({ ok: false, error: 'unknown' });
    expect(m.lignes).toHaveLength(0);
  });
});
