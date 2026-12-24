import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActesModule } from './etats';
import type { FaitsMembre } from './faits';
import { MODULES } from './parcours';

/**
 * The sheets against a base that really filters: the rows of two fictitious members, read back through the one `where`
 * the code writes. The card is a real one of the format, its words invented but for the answers of the sheets.
 */
vi.mock('server-only', () => ({}));
type Ligne = {
  userId: string;
  kind: string;
  unitKey: string;
  payload: Record<string, unknown>;
  contentHash: string | null;
  recordedAt: Date;
};
type Ou = {
  userId: string;
  kind: string;
  unitKey?: string;
  payload?: { path: string[]; equals: unknown };
};
const { base, lireCarteMock, faitsMock } = vi.hoisted(() => ({
  base: [] as unknown[],
  lireCarteMock: vi.fn(),
  faitsMock: vi.fn(),
}));
vi.mock('@/lib/db', () => ({
  db: {
    learningEvent: {
      findMany: async ({ where: w }: { where: Ou }) =>
        (base as Ligne[])
          .filter(
            (l) =>
              l.userId === w.userId &&
              l.kind === w.kind &&
              (w.unitKey === undefined || l.unitKey === w.unitKey) &&
              (w.payload === undefined || l.payload[w.payload.path[0]!] === w.payload.equals),
          )
          .sort((x, y) => x.recordedAt.getTime() - y.recordedAt.getTime()),
    },
  },
}));
vi.mock('@/lib/pedagogie/faits', async (orig) => ({
  ...(await orig<typeof import('./faits')>()),
  faitsDuMembre: faitsMock,
}));
vi.mock('@/lib/pedagogie/unite-ouverte', async (orig) => ({
  ...(await orig<typeof import('./unite-ouverte')>()),
  lireCarte: lireCarteMock,
}));

const S = await import('./fiches-serveur');
const { EvenementSchema } = await import('./evenements');
const { FICHES } = await import('./fiches');
const { lireScene } = await import('./scene');

const [M1, M2, , M4] = MODULES;
const [A, B] = ['membre-a', 'membre-b'];
const CARTE = `${M1}.carte.carte-fictive`;
const bloc = (type: string, attributs: Record<string, string>, texte: string) => ({
  nature: 'bloc',
  bloc: { type, attributs, texte },
});
const mots = (c: string) => Object.values(FICHES.trade.champs[c]!.options!).join(' | ');
const NOEUDS = [
  bloc(
    'scene',
    { acteur: 'lumieres' },
    `Cent lumières.\n@donnees {"etats":{"debut":{},"ta-perte":{},"combien":{},"ecrit":{}},"fiches":{"ta-perte":{"fiche":"trade","sujet":"perdant","champs":["plan","qui"]}}}`,
  ),
  bloc('moment', { id: 'debut' }, '# Un début'),
  bloc(
    'moment',
    { id: 'ta-perte' },
    `# Et ta dernière perte ?\n@champ Mon plan était écrit | ${mots('plan')}\n@champ Qui a décidé | ${mots('qui')}`,
  ),
  bloc(
    'moment',
    { id: 'combien' },
    '# Combien ?\n@nombre min=0 max=100 depart=10 sur 100 | Ton estimation',
  ),
  bloc('moment', { id: 'ecrit' }, '# Écris-la.'),
  bloc('question-libre', { id: 'ta-regle' }, 'Quelle règle fictive gardes-tu ?'),
] as unknown as Parameters<typeof lireScene>[0];
const lue = lireScene(NOEUDS);

const evenement = (unitKey: string, payload: unknown) => {
  const r = EvenementSchema.safeParse({
    kind: 'exercice_joue',
    eventKey: '00000000-0000-4000-8000-000000000001',
    occurredAt: '2026-01-03T18:00:00Z',
    unitKey,
    payload,
  });
  if (!r.success) throw new Error('refuse par le contrat');
  return r.data as Parameters<typeof S.gesteAGarder>[1];
};
const moment = (m: string, valeurs: unknown) =>
  evenement(CARTE, { exercice: 'scene', moment: m, valeurs, version: 1 });
const ailleurs = (unitKey: string, fiche: string, sujet: string, valeurs: unknown) =>
  evenement(unitKey, { exercice: 'fiche', fiche, sujet, moment: null, valeurs, version: 1 });
const actes = (...soumis: string[]): ActesModule =>
  ({ soumis: new Set(soumis), videoValidee: true }) as unknown as ActesModule;
const faits = (a: FaitsMembre['actes'], entreeVue = true): FaitsMembre => ({
  actes: a,
  comptesRendusDeposes: 0,
  entreeVue,
  sousUnites: new Set(),
});
const FINIS = Object.fromEntries(
  MODULES.map((m) => [
    m,
    actes('video', 'carte', 'auto-evaluation', 'question-libre', 'test-de-notion', 'compte-rendu'),
  ]),
);
/** What the action writes, for this member, a moment later. */
let heure = Date.parse('2026-01-03T18:00:00Z');
const garder = async (userId: string, e: ReturnType<typeof evenement>) => {
  const r = await S.gesteAGarder(userId, e);
  if ('refus' in r) return r.refus;
  for (const { geste: payload } of r.gestes)
    base.push({
      userId,
      kind: 'exercice_joue',
      unitKey: e.unitKey,
      payload,
      contentHash: r.hash,
      recordedAt: new Date((heure += 60_000)),
    });
  return r.gestes.length;
};

beforeEach(() => {
  base.length = 0;
  heure = Date.parse('2026-01-03T18:00:00Z');
  faitsMock.mockResolvedValue(faits(FINIS));
  lireCarteMock.mockResolvedValue({
    carte: { lecon: { noeuds: NOEUDS, omissibles: [] }, hash: 'empreinte-1' },
    ouverte: true,
  });
});

describe('une carte en scene', () => {
  it('la carte du test est une carte que le format accepte', () => {
    expect(lue.fautes).toEqual([]);
  });

  it('garde sa fiche et ses gestes, avec l empreinte de la carte ; rouverte, elle les retrouve', async () => {
    expect(await garder(A!, moment('ta-perte', { 'ta-perte': [1, 3] }))).toBe(1);
    expect(await garder(A!, moment('combien', { combien: 40 }))).toBe(1);
    expect(await garder(A!, moment('combien', { combien: 70 }))).toBe(1);
    expect((base as Ligne[]).map((l) => [l.payload['exercice'], l.contentHash])).toEqual([
      ['fiche', 'empreinte-1'],
      ['scene', 'empreinte-1'],
      ['scene', 'empreinte-1'],
    ]);
    const reprise = (u: string, hash = 'empreinte-1') => S.repriseDeLaCarte(u, CARTE, NOEUDS, hash);
    expect(await reprise(A!)).toEqual({ gestes: { 'ta-perte': [1, 3], combien: 70 } });
    // Rewritten since: a rank would name another answer ; a sheet is kept by its keys.
    expect(await reprise(A!, 'empreinte-2')).toEqual({ gestes: { 'ta-perte': [1, 3] } });
    // The other member finds nothing of it.
    expect(await reprise(B!)).toEqual({});
    // A card that is no scene has nothing to find again, whatever the journal holds under its key.
    expect(await S.repriseDeLaCarte(A!, CARTE, NOEUDS.slice(-1), 'empreinte-1')).toEqual({});
  });

  it('dans l ordre de la carte, et rempli de ce qu une autre carte du module a deja demande', async () => {
    await garder(A!, moment('combien', { combien: 40 }));
    await garder(A!, moment('ta-perte', { 'ta-perte': [1, 3] }));
    const premiere = await S.repriseDeLaCarte(A!, CARTE, NOEUDS, 'empreinte-1');
    expect(Object.keys(premiere.gestes!)).toEqual(['ta-perte', 'combien']);
    const seconde = NOEUDS.map((n) =>
      n.nature === 'bloc'
        ? {
            ...n,
            bloc: {
              ...n.bloc,
              texte: n.bloc.texte
                .replace('@champ Mon plan', '@champ {carte-fictive/ta-perte.1} Mon plan')
                .replace('@champ Qui', '@champ {carte-fictive/ta-perte.2} Qui'),
            },
          }
        : n,
    );
    expect(await S.repriseDeLaCarte(A!, `${M1}.carte.seconde`, seconde, 'x')).toEqual({
      ailleurs: { 'carte-fictive/ta-perte': [1, 3] },
    });
    expect(await S.repriseDeLaCarte(A!, `${M2}.carte.seconde`, seconde, 'x')).toEqual({});
  });

  it('refuse ce que la carte n offre pas, une carte fermee pour lui, une carte absente ou sans scene', async () => {
    expect(await garder(A!, moment('combien', { combien: 101 }))).toBe('invalid_input');
    expect(await garder(A!, moment('debut', { solde: 1 }))).toBe('invalid_input');
    lireCarteMock.mockResolvedValueOnce({
      carte: { lecon: { noeuds: NOEUDS, omissibles: [] }, hash: 'x' },
      ouverte: false,
    });
    expect(await garder(A!, moment('combien', { combien: 40 }))).toBe('step_closed');
    lireCarteMock.mockResolvedValueOnce({ carte: undefined, ouverte: false });
    expect(await garder(A!, moment('combien', { combien: 40 }))).toBe('unknown_item');
    lireCarteMock.mockResolvedValueOnce({
      carte: { lecon: { noeuds: [], omissibles: [] }, hash: 'x' },
      ouverte: true,
    });
    expect(await garder(A!, moment('combien', { combien: 40 }))).toBe('unknown_item');
    // A sheet of a card is written from its scene alone, never handed ready made.
    expect(await garder(A!, ailleurs(CARTE, 'trade', 'perdant', { plan: 'oui' }))).toBe(
      'invalid_input',
    );
    expect(base).toEqual([]);
  });
});

describe('une fiche ailleurs', () => {
  const FIN = `fiche.fin.${M2}`;
  const NEUVE = { plan: 'oui', qui: 'plan', pendant: 'rien', accuse: 'moi' };

  it('ne s ecrit que la ou elle revient, pour ce membre, avec les seuls champs demandes', async () => {
    // Never begun by him: nothing comes back, nothing is written, whatever another member did.
    await garder(B!, moment('ta-perte', { 'ta-perte': [1, 3] }));
    expect(await garder(A!, ailleurs(FIN, 'trade', 'perdant', NEUVE))).toBe('unknown_item');
    await garder(A!, moment('ta-perte', { 'ta-perte': [1, 3] }));
    expect(await garder(A!, ailleurs(FIN, 'trade', 'perdant', { raison: 'oui' }))).toBe(
      'unknown_item',
    );
    expect(await garder(A!, ailleurs(FIN, 'photo', 'moi', { heures: 'zero' }))).toBe(
      'unknown_item',
    );
    expect(await garder(A!, ailleurs(FIN, 'trade', 'perdant', { plan: 'demain' }))).toBe(
      'invalid_input',
    );
    expect(await garder(A!, ailleurs(FIN, 'trade', 'perdant', NEUVE))).toBe(1);
    const { aFaire, faites } = await S.fichesDuMembre(A!, { ou: 'fin', module: M2 });
    expect(aFaire.map((f) => f.fiche)).toEqual(['regle']);
    expect(faites[0]!.phrase).toBe('Plan écrit avant : non, puis oui.');
    expect((await S.fichesDuMembre(B!, { ou: 'fin', module: M2 })).faites).toEqual([]);
    // Changed after the comparison was shown: still his to correct.
    expect(await garder(A!, ailleurs(FIN, 'trade', 'perdant', { plan: 'non' }))).toBe(1);
    expect((await S.fichesDuMembre(A!, { ou: 'fin', module: M2 })).faites[0]!.phrase).toBe(
      "Qui a décidé : l'envie de me refaire, puis mon plan.",
    );
  });

  it.each([
    ['la fin d un module pas fini', FIN, faits({ [M1]: FINIS[M1]!, [M2]: actes('video') })],
    [
      'l ouverture d un module pas encore atteint',
      `fiche.ouverture.${M2}`,
      faits({ [M1]: actes('video') }),
    ],
    ['un compte rendu pas encore ouvert', `fiche.compte-rendu.${M4}`, faits({ [M1]: FINIS[M1]! })],
    ['une visite avant « Commencer »', 'fiche.visite', faits({}, false)],
  ])('%s est ferme : rien n est garde', async (_nom, cle, ses) => {
    faitsMock.mockResolvedValue(ses);
    const valeurs = { quand: 'avant' };
    expect(await garder(A!, ailleurs(cle, 'regle', 'mienne', valeurs))).toBe('step_closed');
  });

  it('a l ouverture du premier module, puis d un module deja commence : ses reponses sont gardees', async () => {
    faitsMock.mockResolvedValue(faits({}));
    const cartes = { cartes: ['signal', 'plan', 'groupe'] };
    expect(
      await garder(A!, ailleurs(`fiche.ouverture.${M1}`, 'ordre', 'trader-seul', cartes)),
    ).toBe(1);
    await garder(A!, ailleurs(`fiche.fin.${M1}`, 'regle', 'mienne', { quand: 'perte' }));
    faitsMock.mockResolvedValue(faits({ [M1]: FINIS[M1]!, [M2]: actes('video') }));
    expect(
      await garder(A!, ailleurs(`fiche.fin.${M1}`, 'regle', 'mienne', { quand: 'perte' })),
    ).toBe(1);
    expect(
      await garder(A!, ailleurs(`fiche.ouverture.${M2}`, 'regle', 'mienne', { occasion: 'non' })),
    ).toBe(1);
  });

  it('sa regle tient son retour a l ouverture du module suivant, le moment qu il a choisi sous les yeux', async () => {
    expect(
      await garder(A!, ailleurs(`fiche.fin.${M1}`, 'regle', 'mienne', { quand: 'perte' })),
    ).toBe(1);
    faitsMock.mockResolvedValue(faits({ [M1]: FINIS[M1]! }));
    const { aFaire } = await S.fichesDuMembre(A!, { ou: 'ouverture', module: M2 });
    expect(aFaire[0]).toMatchObject({ fiche: 'regle', rappels: [{ dit: 'après une perte' }] });
    expect(
      await garder(
        A!,
        ailleurs(`fiche.ouverture.${M2}`, 'regle', 'mienne', { occasion: 'oui', fait: 'non' }),
      ),
    ).toBe(1);
  });
});

describe('le compte dans le temps', () => {
  const avec = [{ lead: 'x', text: `Un début, ${S.PHRASE_DU_COMPTE}` }];
  beforeEach(() => {
    vi.unstubAllEnvs();
    for (const [i, plan] of ['non', 'non', 'oui', 'oui'].entries())
      base.push({
        userId: A,
        kind: 'exercice_joue',
        unitKey: `fiche.fin.${[M1, M2, M4, MODULES[4]][i]}`,
        payload: {
          exercice: 'fiche',
          fiche: 'trade',
          sujet: 'perdant',
          moment: null,
          valeurs: { plan },
          version: 1,
        },
        contentHash: null,
        recordedAt: new Date(2026, i, 1),
      });
  });

  it('eteint par defaut ; le reglage seul ne l allume pas, la phrase seule non plus', async () => {
    expect(S.comptesAllumes()).toBe(false);
    expect(await S.comptesDuMembre(A!, avec)).toEqual([]);
    vi.stubEnv('PEDAGOGIE_FICHES_COMPTE', 'oui');
    // The page as it is served today does not say it.
    expect(S.comptesAllumes()).toBe(false);
    expect(await S.comptesDuMembre(A!)).toEqual([]);
    vi.stubEnv('PEDAGOGIE_FICHES_COMPTE', 'true');
    expect(S.comptesAllumes(avec)).toBe(false);
  });

  it('les deux ensemble l allument, pour lui seul', async () => {
    vi.stubEnv('PEDAGOGIE_FICHES_COMPTE', 'oui');
    expect(await S.comptesDuMembre(A!, avec)).toMatchObject([
      { phrase: 'Plan écrit avant, oui : 0 sur 2, puis 2 sur 2.' },
    ]);
    expect(await S.comptesDuMembre(B!, avec)).toEqual([]);
  });
});
