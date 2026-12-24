import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ObjectifDuControle } from './controle';
import { FAMILLES, type Gain } from './maitrises';
import { lireOptionsRejeu, rejouerGains, type ClientRejeu } from './maitrises-rejeu';
import { OBJECTIFS } from './objectifs';

const m = vi.hoisted(() => ({
  attempts: vi.fn(),
  answers: vi.fn(),
  events: vi.fn(),
  gains: vi.fn(),
  banque: vi.fn(),
  cartes: vi.fn(),
  objectifs: vi.fn(),
  rapport: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: {
    learningQuizAttempt: { findMany: m.attempts },
    formationFreeAnswer: { findMany: m.answers },
    learningEvent: { findMany: m.events },
    formationGain: { createMany: m.gains, findMany: async () => [] },
  },
}));
vi.mock('./banques', () => ({
  lireBanque: m.banque,
  servable: () => true,
}));
vi.mock('./epreuve/suivi', () => ({
  lireEpreuve: async () => null,
  lireEpreuves: async () => new Map(),
}));
vi.mock('./lecons', () => ({ cartesServies: m.cartes }));
vi.mock('./rapport-erreur', () => ({ rapporterErreur: m.rapport }));
vi.mock('./controle', async (orig) => ({
  ...(await orig<typeof import('./controle')>()),
  objectifsDuControle: m.objectifs,
}));

const { lireDonneesMaitrises, rangerGains } = await import('./maitrises-ecriture');
const { lireControleDuModule } = await import('./controle-lecture');

const USER = 'membre-fictif';
const D1 = new Date('2026-01-10T10:00:00.000Z');
const CADRE: readonly ObjectifDuControle[] = FAMILLES[0].objectifs.map((id) => ({
  id,
  texte: id,
  notions: OBJECTIFS.find((o) => o.id === id)!.notions,
  ecrit: false,
  attendLeCompteRendu: false,
  questionsEcrites: [],
}));
const NOTIONS = [...new Set(CADRE.flatMap((o) => o.notions))];
const ligne = (n: string, i: number) => ({
  attemptKey: `k${i}`,
  itemId: `q:${n}`,
  notionId: n,
  seriesId: 's1',
  reussie: true,
  binaire: false,
  contexteNeuf: false,
  ordre: i,
  answeredAt: D1,
  certitude: 'certain',
});

/** A store with the unique index (userId, cle): `skipDuplicates` keeps the first row. */
let rangees: Map<string, unknown>;
beforeEach(() => {
  vi.clearAllMocks();
  rangees = new Map();
  m.attempts.mockResolvedValue(NOTIONS.map(ligne));
  m.answers.mockResolvedValue([]);
  m.events.mockResolvedValue([]);
  m.cartes.mockResolvedValue([]);
  m.objectifs.mockReturnValue(CADRE);
  m.banque.mockResolvedValue(
    NOTIONS.map((n) => ({ id: `q:${n}`, notionId: n, options: ['a', 'b', 'c'] })),
  );
  m.gains.mockImplementation(
    async (a: { data: { userId: string; cle: string }[]; skipDuplicates: boolean }) => {
      let count = 0;
      for (const d of a.data) {
        const k = `${d.userId}|${d.cle}`;
        if (rangees.has(k) && a.skipDuplicates) continue;
        rangees.set(k, d);
        count++;
      }
      return { count };
    },
  );
});

describe('lireDonneesMaitrises', () => {
  it('ne lit que ses lignes, ses erreurs expliquees, et les modules ou il a repondu', async () => {
    m.events.mockResolvedValue([
      { id: 'e1', payload: { attemptKey: 'k1', raison: 'oublie', version: 1 } },
      { id: 'e2', payload: { autre: 1 } },
    ]);
    m.answers.mockResolvedValue([{ questionKey: 'q', moment: 'apres', createdAt: D1 }]);
    const d = await lireDonneesMaitrises(USER);
    expect(m.attempts.mock.calls[0]![0].where).toEqual({ userId: USER });
    expect(m.answers.mock.calls[0]![0].where).toEqual({ userId: USER });
    expect(m.answers.mock.calls[0]![0].select).not.toHaveProperty('answerText');
    expect(m.events.mock.calls[0]![0].where).toEqual({ userId: USER, kind: 'erreur_expliquee' });
    expect(d.modules.map((x) => x.module)).toEqual(['independance-education']);
    expect(d.erreursExpliquees).toEqual([{ id: 'e1', attemptKey: 'k1' }]);
    expect([...d.ecrits]).toEqual([['q|apres', D1]]);
  });

  it('ses choix d avant-test ne sont pas des ecrits des maitrises : la lecture les ecarte', async () => {
    m.answers.mockResolvedValue([
      { questionKey: 'q', moment: 'apres', createdAt: D1 },
      { questionKey: 'independance-education.avant-test-t-1', moment: 'pre', createdAt: D1 },
    ]);
    const d = await lireDonneesMaitrises(USER);
    expect([...d.ecrits]).toEqual([['q|apres', D1]]);
  });
});

describe('une carte franchie par la main prouve aux maitrises ce qu elle prouve au controle', () => {
  const M = 'independance-education';
  const CARTE = `${M}.carte.fictive`;
  const TEXTE = `${M}.q-fictive|carte`;
  const D2 = new Date('2026-01-12T10:00:00.000Z');
  const TARD = new Date('2026-02-01T00:00:00.000Z');
  beforeEach(() =>
    m.objectifs.mockReturnValue(
      CADRE.map((o, i) =>
        i > 0 ? o : { ...o, ecrit: true, questionsEcrites: [TEXTE], parLaMain: { [TEXTE]: CARTE } },
      ),
    ),
  );
  /** A journal that answers only the kind it is asked for. */
  const faite = (le: Date) =>
    m.events.mockImplementation(async ({ where }: { where: { kind: string } }) =>
      where.kind === 'unite_completee' ? [{ unitKey: CARTE, recordedAt: le }] : [],
    );
  const auControle = async () => [
    ...new Set((await lireControleDuModule(USER, M, [])).map((v) => v.etat)),
  ];

  it('le controle dit tout acquis : le premier palier est gagne, a l heure ou la carte a ete faite', async () => {
    faite(D2);
    expect(await auControle()).toEqual(['acquis']);
    expect(await rangerGains(USER, TARD)).toBe(1);
    expect(m.gains.mock.calls[0]![0].data[0]).toMatchObject({
      cle: 'palier:le-cadre:1',
      gagneLe: D2,
    });
  });

  it('ni la carte, ni un texte : ni l un ni l autre', async () => {
    expect(await auControle()).toContain('pas-encore');
    expect(await rangerGains(USER, TARD)).toBe(0);
  });

  it('un texte laisse avant suffit toujours, aux deux', async () => {
    m.answers.mockResolvedValue([
      { questionKey: `${M}.q-fictive`, moment: 'carte', createdAt: D1 },
    ]);
    expect(await auControle()).toEqual(['acquis']);
    expect(await rangerGains(USER, TARD)).toBe(1);
  });
});

describe('rangerGains', () => {
  it('range le palier gagne avec skipDuplicates ; un second appel ne range rien de plus', async () => {
    expect(await rangerGains(USER, new Date('2026-02-01T00:00:00.000Z'))).toBe(1);
    expect(m.gains.mock.calls[0]![0]).toMatchObject({
      skipDuplicates: true,
      data: [
        { userId: USER, genre: 'palier', cle: 'palier:le-cadre:1', gagneLe: D1, versionRegle: 1 },
      ],
    });
    expect(await rangerGains(USER, new Date('2026-02-02T00:00:00.000Z'))).toBe(0);
    expect([...rangees.keys()]).toEqual([`${USER}|palier:le-cadre:1`]);
  });

  it('un membre sans aucune donnee : rien a ranger, aucune ecriture', async () => {
    m.attempts.mockResolvedValue([]);
    expect(await rangerGains(USER)).toBe(0);
    expect(m.gains).not.toHaveBeenCalled();
    expect(m.banque).not.toHaveBeenCalled();
  });

  it('une panne d ecriture ou de lecture ne jette jamais : rapportee, puis 0', async () => {
    m.gains.mockRejectedValueOnce(new Error('base absente'));
    await expect(rangerGains(USER)).resolves.toBe(0);
    expect(m.rapport).toHaveBeenCalledWith('formation.gains', expect.any(Error));
    m.attempts.mockRejectedValueOnce(new Error('lecture impossible'));
    await expect(rangerGains(USER)).resolves.toBe(0);
    expect(m.rapport).toHaveBeenCalledTimes(2);
  });

  it('un module illisible est rapporte et ne fait pas tomber le calcul', async () => {
    m.banque.mockRejectedValueOnce(new Error('banque absente'));
    await expect(rangerGains(USER)).resolves.toBe(0);
    expect(m.rapport).toHaveBeenCalledWith('formation.gains', expect.any(Error));
  });
});

const gain = (cle: string): Gain => ({
  genre: 'palier',
  cle,
  gagneLe: D1,
  preuve: {},
  versionRegle: 1,
});
const client = (o: Partial<ClientRejeu> = {}) => {
  const lignes: string[] = [];
  const c = {
    membres: vi.fn(async () => ['id-a', 'id-b']),
    constater: vi.fn(async () => [gain('palier:le-cadre:1'), gain('palier:le-cadre:2')]),
    dejaGagnes: vi.fn(async (u: string) => new Set(u === 'id-a' ? ['palier:le-cadre:1'] : [])),
    ranger: vi.fn(async (_u: string, g: readonly Gain[]) => g.length),
    ecrireLigne: (l: string) => void lignes.push(l),
    ...o,
  };
  return { c, lignes };
};

describe('le rejeu du passe', () => {
  it.each([
    ['--confirme'],
    ['--confirmer', '--force'],
    ['confirmer'],
    ['--membre'],
    ['--membre', '--confirmer'],
    ['--membre', 'a', '--membre', 'b'],
  ])('refuse %j avant toute lecture, et n ecrit rien', async (...argv) => {
    const { c, lignes } = client();
    expect(await rejouerGains(argv, c)).toBe(2);
    expect(c.membres).not.toHaveBeenCalled();
    expect(c.ranger).not.toHaveBeenCalled();
    expect(JSON.parse(lignes[0]!)).toMatchObject({ event: 'refused' });
  });

  it('a sec par defaut : dit ce qu il rangerait, n ecrit rien, ne nomme aucun membre', async () => {
    const { c, lignes } = client();
    expect(await rejouerGains([], c)).toBe(0);
    expect(c.ranger).not.toHaveBeenCalled();
    expect(lignes.map((l) => JSON.parse(l))).toEqual([
      { event: 'dry_run', rang: 0, gains: ['palier:le-cadre:2'], ranges: 0 },
      { event: 'dry_run', rang: 1, gains: ['palier:le-cadre:1', 'palier:le-cadre:2'], ranges: 0 },
      { event: 'summary', confirmer: false, membres: 2, dus: 3, ranges: 0 },
    ]);
    expect(lignes.join('\n')).not.toMatch(/id-a|id-b/);
  });

  it('avec --confirmer, ne range que ce qui manque ; --membre vise un seul membre', async () => {
    const { c } = client();
    expect(await rejouerGains(['--confirmer'], c)).toBe(0);
    expect(vi.mocked(c.ranger).mock.calls.map(([u, g]) => [u, g.map((x) => x.cle)])).toEqual([
      ['id-a', ['palier:le-cadre:2']],
      ['id-b', ['palier:le-cadre:1', 'palier:le-cadre:2']],
    ]);
    const seul = client();
    await rejouerGains(['--membre', 'id-b', '--confirmer'], seul.c);
    expect(vi.mocked(seul.c.ranger).mock.calls.map(([u]) => u)).toEqual(['id-b']);
  });

  it('lireOptionsRejeu : les deux options connues, rien d autre', () => {
    expect(lireOptionsRejeu([])).toEqual({ confirmer: false, membre: null });
    expect(lireOptionsRejeu(['--membre', 'x', '--confirmer'])).toEqual({
      confirmer: true,
      membre: 'x',
    });
    expect(lireOptionsRejeu(['--dry-run'])).toBe('unknown_option');
  });
});
