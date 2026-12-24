import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

/**
 * The exchange between a member and the owner, played on a small base in memory that applies the `where` of each call
 * (never a list of expected calls): a filter forgotten shows another member's words here. Fictive members only.
 */
type Ligne = Record<string, unknown>;
const { base, reglage, rapporter } = vi.hoisted(() => ({
  base: {
    users: [] as Record<string, unknown>[],
    reponses: [] as Record<string, unknown>[],
    echanges: [] as Record<string, unknown>[],
    n: 0,
  },
  reglage: { allume: true },
  rapporter: vi.fn(),
}));

vi.mock('./reponse-eliott-reglage', () => ({ reponsesAllumees: () => reglage.allume }));
vi.mock('./rapport-erreur', () => ({ rapporterErreur: rapporter }));
vi.mock('./lecons', () => ({
  cartesServies: async (module: string) =>
    module === 'independance-education'
      ? [{ lecon: { carte: 'la-carte', noeuds: 'question-a' } }]
      : [],
}));
vi.mock('./lecon/schema', () => ({
  CHOIX_NEUTRE: {},
  assembler: (l: { noeuds: string }) => l.noeuds,
}));
vi.mock('./question-libre', () => ({
  productionDeLaCarte: (module: string, noeuds: string) => ({ questionKey: `${module}.${noeuds}` }),
}));
vi.mock('@/lib/db', () => {
  const relations: Record<string, (l: Ligne) => unknown> = {
    user: (l) => base.users.find((u) => u.id === l.userId),
    freeAnswer: (l) => base.reponses.find((r) => r.id === l.freeAnswerId),
    echanges: (l) => base.echanges.filter((e) => e.freeAnswerId === l.id),
  };
  const lire = (l: Ligne, cle: string) => (cle in relations ? relations[cle]!(l) : l[cle]);
  const va = (l: Ligne, where: Ligne = {}): boolean =>
    Object.entries(where).every(([cle, attendu]) => {
      // A compound unique key: its columns, each one.
      if (cle === 'userId_questionKey_moment' || cle === 'freeAnswerId_cle')
        return va(l, attendu as Ligne);
      const vu = lire(l, cle);
      if (attendu === null || typeof attendu !== 'object') return vu === attendu;
      const a = attendu as Ligne;
      if ('not' in a) return vu !== a.not;
      if ('in' in a) return (a.in as unknown[]).includes(vu);
      if ('notIn' in a) return !(a.notIn as unknown[]).includes(vu);
      if ('some' in a) return (vu as Ligne[]).some((x) => va(x, a.some as Ligne));
      if ('none' in a) return !(vu as Ligne[]).some((x) => va(x, a.none as Ligne));
      return vu !== undefined && va(vu as Ligne, a);
    });
  const trier = (lignes: Ligne[], ordre: unknown): Ligne[] => {
    const criteres = (Array.isArray(ordre) ? ordre : ordre ? [ordre] : []) as Ligne[];
    return [...lignes].sort((x, y) => {
      for (const c of criteres) {
        const [k, sens] = Object.entries(c)[0]!;
        const [a, b] = [x[k] as string, y[k] as string];
        if (+new Date(a) !== +new Date(b) || a !== b) {
          if (a < b) return sens === 'asc' ? -1 : 1;
          if (a > b) return sens === 'asc' ? 1 : -1;
        }
      }
      return 0;
    });
  };
  type Appel = { where?: Ligne; select?: Ligne; orderBy?: unknown; take?: number };
  const montrer = (l: Ligne, select?: Ligne): Ligne =>
    select
      ? Object.fromEntries(
          Object.entries(select).map(([k, s]) => {
            const vu = lire(l, k);
            if (s === true) return [k, vu];
            const a = s as Appel;
            return [
              k,
              Array.isArray(vu) ? chercher(vu as Ligne[], a) : montrer(vu as Ligne, a.select),
            ];
          }),
        )
      : l;
  const chercher = (lignes: Ligne[], a: Appel): Ligne[] =>
    trier(
      lignes.filter((l) => va(l, a.where)),
      a.orderBy,
    )
      .slice(0, a.take)
      .map((l) => montrer(l, a.select));
  const table = (lignes: () => Ligne[]) => ({
    findMany: async (a: Appel) => chercher(lignes(), a),
    findFirst: async (a: Appel) => chercher(lignes(), a)[0] ?? null,
    findUnique: async (a: Appel) => chercher(lignes(), a)[0] ?? null,
    createMany: async ({ data }: { data: Ligne[] }) => {
      let count = 0;
      for (const d of data) {
        if (base.echanges.some((e) => e.freeAnswerId === d.freeAnswerId && e.cle === d.cle))
          continue;
        base.n += 1;
        base.echanges.push({
          texte: null,
          ...d,
          id: `e${String(base.n).padStart(3, '0')}`,
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, base.n)),
        });
        count += 1;
      }
      return { count };
    },
  });
  return {
    db: {
      formationFreeAnswer: table(() => base.reponses),
      formationEchange: table(() => base.echanges),
    },
  };
});

import {
  demanderAEliott,
  dernieresReponses,
  echangeDeLaCarte,
  echangesPourEliott,
  fileDEliott,
  marquerLue,
  repondre,
  reponsesRecues,
} from './reponse-eliott';

const CLE_A = 'independance-education.question-a';
const reponse = (id: string, userId: string, o: Ligne = {}): Ligne => ({
  id,
  userId,
  questionKey: CLE_A,
  moment: 'carte',
  questionText: 'Question fictive',
  answerText: `Texte de ${userId}`,
  createdAt: new Date('2025-12-01T10:00:00Z'), // allow-absolute-date display-only
  ...o,
});
const ecrire = (freeAnswerId: string, texte: string, cle = `cle-${texte}`) =>
  repondre({ auteurId: 'eliott', freeAnswerId, cle, texte });

beforeEach(() => {
  vi.clearAllMocks();
  reglage.allume = true;
  base.n = 0;
  base.echanges = [];
  base.users = ['a', 'b', 'c'].map((x) => ({
    id: `membre-${x}`,
    status: x === 'c' ? 'deleted' : 'active',
    firstName: x.toUpperCase(),
    lastName: null,
    email: `${x}@example.test`,
  }));
  base.reponses = [
    reponse('ra', 'membre-a'),
    reponse('rb', 'membre-b'),
    reponse('rc', 'membre-c'),
    reponse('ra-apres', 'membre-a', { moment: 'apres', questionKey: 'independance-education.fin' }),
    reponse('ra-pre', 'membre-a', { moment: 'pre' }),
    reponse('ra-si', 'membre-a', { moment: 'si-alors' }),
  ];
});

describe('chacun ses mots', () => {
  it('le membre lit la réponse faite à la sienne, jamais celle faite à un autre', async () => {
    await ecrire('ra', 'Pour A.');
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.reponse?.texte).toBe('Pour A.');
    expect(await echangeDeLaCarte('membre-b', CLE_A)).toMatchObject({
      sienne: 'Texte de membre-b',
      reponse: null,
    });
    expect((await reponsesRecues('membre-a')).map((r) => r.reponse.texte)).toEqual(['Pour A.']);
    expect(await reponsesRecues('membre-b')).toEqual([]);
  });

  it('un autre membre ne marque pas lue une réponse qui n’est pas à lui', async () => {
    await ecrire('ra', 'Pour A.');
    const id = String(base.echanges[0]!.id);
    await marquerLue('membre-b', id);
    expect(base.echanges).toHaveLength(1);
    await marquerLue('membre-a', id);
    expect(base.echanges.at(-1)).toMatchObject({ genre: 'lue', userId: 'membre-a' });
  });

  it('la ligne de la réponse porte le membre de SA réponse, et la signature de celui qui écrit', async () => {
    await ecrire('rb', 'Pour B.');
    expect(base.echanges).toEqual([
      expect.objectContaining({
        userId: 'membre-b',
        freeAnswerId: 'rb',
        genre: 'reponse',
        auteurId: 'eliott',
        texte: 'Pour B.',
      }),
    ]);
  });
});

describe('demander', () => {
  it('sans réponse écrite, rien ne part', async () => {
    expect(await demanderAEliott('membre-a', 'independance-education.autre')).toBe('absente');
    expect(base.echanges).toEqual([]);
  });

  it('une demande par réponse, deux envois n’en font qu’une', async () => {
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.demandee).toBe(false);
    await demanderAEliott('membre-a', CLE_A);
    await demanderAEliott('membre-a', CLE_A);
    expect(base.echanges.map((e) => e.genre)).toEqual(['demande']);
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.demandee).toBe(true);
    expect((await echangeDeLaCarte('membre-b', CLE_A))?.demandee).toBe(false);
  });

  it('Eliott a déjà répondu : aucune demande ne s’ajoute', async () => {
    await ecrire('ra', 'Pour A.');
    expect(await demanderAEliott('membre-a', CLE_A)).toBe('faite');
    expect(base.echanges.map((e) => e.genre)).toEqual(['reponse']);
  });
});

describe('répondre, corriger', () => {
  it('une correction montre le dernier mot, dit qu’il est corrigé, et garde l’ancien', async () => {
    await ecrire('ra', 'Premier mot.');
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.reponse?.corrigee).toBe(false);
    await ecrire('ra', 'Mot corrigé.');
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.reponse).toMatchObject({
      texte: 'Mot corrigé.',
      corrigee: true,
    });
    const vus = await echangesPourEliott(['ra', 'rb']);
    expect(vus.get('ra')?.mots.map((m) => m.texte)).toEqual(['Premier mot.', 'Mot corrigé.']);
    expect(vus.get('rb')).toBeUndefined();
  });

  it('le même envoi reçu deux fois n’est gardé qu’une fois', async () => {
    await ecrire('ra', 'Une fois.', 'cle-1');
    await ecrire('ra', 'Une fois.', 'cle-1');
    await ecrire('ra', 'Une fois.', 'cle-2');
    expect(base.echanges).toHaveLength(1);
  });

  // The answer of a first send was lost on its way, he changed his words and sent the same form again: never dropped.
  it('un texte changé sous la même clé n’est jamais perdu en silence', async () => {
    await ecrire('ra', 'Avant.', 'cle-1');
    await ecrire('ra', 'Après.', 'cle-1');
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.reponse?.texte).toBe('Après.');
  });

  it('revenir à son premier mot est une correction de plus', async () => {
    for (const mot of ['A', 'B', 'A']) await ecrire('ra', mot, `cle-${base.n}`);
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.reponse?.texte).toBe('A');
    expect(base.echanges).toHaveLength(3);
  });

  it('ni la question d’un toucher, ni sa phrase à lui, ni un compte supprimé, ni une réponse absente', async () => {
    for (const id of ['ra-pre', 'ra-si', 'rc', 'rien'])
      expect(await ecrire(id, 'Mot.')).toBe('absente');
    expect(base.echanges).toEqual([]);
  });
});

describe('lue une seule fois', () => {
  it('lue, elle n’attend plus ; corrigée, elle attend de nouveau', async () => {
    await ecrire('ra', 'Premier mot.');
    expect((await reponsesRecues('membre-a'))[0]?.reponse.lue).toBe(false);
    await marquerLue('membre-a', 'e001');
    await marquerLue('membre-a', 'e001');
    expect(base.echanges).toHaveLength(2);
    expect((await reponsesRecues('membre-a'))[0]?.reponse.lue).toBe(true);
    await ecrire('ra', 'Mot corrigé.');
    expect((await reponsesRecues('membre-a'))[0]?.reponse.lue).toBe(false);
  });

  it('une réponse de carte mène à sa carte ; une autre se lit sur l’accueil', async () => {
    await ecrire('ra', 'Sur la carte.');
    await ecrire('ra-apres', 'Sur la fin.');
    const vues = await reponsesRecues('membre-a');
    expect(vues.map((r) => [r.reponse.texte, r.lien?.href ?? null])).toEqual([
      ['Sur la fin.', null],
      ['Sur la carte.', '/formation/independance-education/la-carte'],
    ]);
  });
});

describe('ce qui attend Eliott', () => {
  it('seulement ce qu’un membre lui envoie, le plus ancien d’abord, jusqu’à sa réponse', async () => {
    await demanderAEliott('membre-b', CLE_A);
    await demanderAEliott('membre-a', CLE_A);
    const file = await fileDEliott();
    expect(file.demandes.map((d) => d.reponse.id)).toEqual(['rb', 'ra']);
    await ecrire('rb', 'Pour B.');
    expect((await fileDEliott()).demandes.map((d) => d.reponse.id)).toEqual(['ra']);
  });

  it('un compte supprimé n’y est pas', async () => {
    await demanderAEliott('membre-c', CLE_A);
    expect((await fileDEliott()).demandes).toEqual([]);
  });

  it('au-delà d’une page, il le dit', async () => {
    for (let i = 0; i < 51; i++) {
      base.reponses.push(reponse(`r${i}`, 'membre-a', { questionKey: `m.q${i}` }));
      await demanderAEliott('membre-a', `m.q${i}`);
    }
    const file = await fileDEliott();
    expect([file.demandes.length, file.suite]).toEqual([50, true]);
  });
});

describe('ses dernières réponses', () => {
  const vues = async () => (await dernieresReponses()).map((r) => r.id);

  it('ce qui quitte la file arrive ici, la dernière écrite ou corrigée d’abord, une fois chacune', async () => {
    await demanderAEliott('membre-a', CLE_A);
    expect(await vues()).toEqual([]);
    await ecrire('ra', 'Pour A.');
    await ecrire('rb', 'Pour B.');
    expect(await vues()).toEqual(['rb', 'ra']);
    await ecrire('ra', 'Pour A, corrigé.');
    expect(await vues()).toEqual(['ra', 'rb']);
    expect((await dernieresReponses())[0]).toMatchObject({
      userId: 'membre-a',
      answerText: 'Texte de membre-a',
      user: { firstName: 'A' },
    });
  });

  it('dix au plus, et jamais celle d’un compte supprimé', async () => {
    for (let i = 0; i < 12; i++) {
      base.reponses.push(reponse(`r${i}`, 'membre-b', { questionKey: `m.q${i}` }));
      await ecrire(`r${i}`, `Mot ${i}`);
    }
    expect(await vues()).toEqual(Array.from({ length: 10 }, (_, i) => `r${11 - i}`));
    base.users.find((u) => u.id === 'membre-b')!.status = 'deleted';
    expect(await vues()).toEqual([]);
  });
});

describe('le filtre de détresse', () => {
  it('ne relit que ce que la page remontre : la carte lit le sien, l’accueil celui qui s’y lit', async () => {
    for (const r of base.reponses) r.answerText = 'Je veux mourir.';
    await ecrire('ra', 'Sur la carte.');
    await ecrire('ra-apres', 'Sur la fin.');
    expect((await echangeDeLaCarte('membre-a', CLE_A))?.niveau).toBe('high');
    expect((await reponsesRecues('membre-a')).map((r) => [r.lien === null, r.niveau])).toEqual([
      [true, 'high'],
      [false, null],
    ]);
  });
});

describe('éteint', () => {
  it('rien ne se lit et rien ne s’écrit, même devant des lignes déjà gardées', async () => {
    await ecrire('ra', 'Pour A.');
    await demanderAEliott('membre-b', CLE_A);
    const avant = base.echanges.length;
    reglage.allume = false;
    expect(await echangeDeLaCarte('membre-a', CLE_A)).toBeNull();
    expect(await reponsesRecues('membre-a')).toEqual([]);
    expect(await fileDEliott()).toEqual({ demandes: [], suite: false });
    expect(await dernieresReponses()).toEqual([]);
    expect((await echangesPourEliott(['ra'])).size).toBe(0);
    expect(await demanderAEliott('membre-a', CLE_A)).toBe('absente');
    expect(await ecrire('rb', 'Mot.')).toBe('absente');
    await marquerLue('membre-a', 'e001');
    expect(base.echanges).toHaveLength(avant);
  });
});
