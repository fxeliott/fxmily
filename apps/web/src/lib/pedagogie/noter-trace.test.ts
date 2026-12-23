import { createHash } from 'node:crypto';

import { inspect } from 'node:util';

import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The one writer of the traces of reading: its guards in their order (the contract of the trace, the unit
 * open to this member, the cap of a day, the refusal of the follow-up read in the same transaction as the insert),
 * then one row. A fake base as the suite of the formation actions: the unique index of (member, trace key) is played
 * by the fake, as the base would. Fictive member, fictive cards, fictive hashes.
 */
const h = vi.hoisted(() => {
  const lignes: Record<string, unknown>[] = [];
  const cles = new Set<string>();
  const txCreate = vi.fn(
    async ({
      data,
      skipDuplicates,
    }: {
      data: Record<string, unknown>[];
      skipDuplicates?: boolean;
    }) => {
      let count = 0;
      for (const l of data) {
        const cle = `${String(l['userId'])}|${String(l['traceKey'])}`;
        if (cles.has(cle)) {
          if (!skipDuplicates) throw new Error('P2002 fictive');
          continue;
        }
        cles.add(cle);
        lignes.push(l);
        count += 1;
      }
      return { count };
    },
  );
  const txPref = vi.fn();
  // The last choice of the tracking, as the journal keeps it.
  const txChoix = vi.fn();
  // The member's lock, as Prisma hands a tagged template: the text pieces, then the bound values.
  const txLock = vi.fn(async (..._args: unknown[]) => 1);
  const tx = {
    $executeRaw: txLock,
    formationPreference: { findUnique: txPref },
    learningEvent: { findFirst: txChoix },
    learningTrace: { createMany: txCreate },
  };
  return {
    lignes,
    cles,
    txCreate,
    txPref,
    txChoix,
    txLock,
    transaction: vi.fn(async (f: (t: typeof tx) => Promise<unknown>) => f(tx)),
    count: vi.fn(),
    horsTransaction: { pref: vi.fn(), create: vi.fn(), lock: vi.fn(async () => 1) },
    evenements: vi.fn(),
    faits: vi.fn(),
    servies: vi.fn(),
    reportError: vi.fn(),
    publies: new Set<string>(),
    appareil: vi.fn(async (): Promise<{ appareil?: string }> => ({})),
  };
});

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: {
    $transaction: h.transaction,
    $executeRaw: h.horsTransaction.lock,
    learningTrace: { count: h.count, createMany: h.horsTransaction.create },
    formationPreference: { findUnique: h.horsTransaction.pref },
    learningEvent: { create: h.evenements, createMany: h.evenements },
  },
}));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: h.faits }));
vi.mock('@/lib/pedagogie/appareil-requete', () => ({ appareilDeLaRequete: h.appareil }));
vi.mock('@/lib/pedagogie/lecons', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/lecons')>()),
  cartesServies: h.servies,
}));
// The publication is the one source every gate reads (parcours.ts): a set the tests can empty.
vi.mock('@/lib/pedagogie/parcours', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/parcours')>()),
  PUBLICATION: h.publies,
}));
vi.mock('@/lib/observability', () => ({ reportError: h.reportError, reportWarning: vi.fn() }));
vi.mock('@sentry/nextjs', () => ({
  init: vi.fn(),
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));

const { noterTrace, verrouillerSuivi } = await import('./noter-trace');
const { moduleParcours, ORDRE } = await import('@/lib/pedagogie/parcours');

const USER = 'usr_fictif_1000000001';
const M = 'independance-education';
const HASH_A = 'a1'.repeat(32);
const HASH_B = 'b2'.repeat(32);
// A card may teach several notions ; invented ids.
const NOTIONS_A = ['notion-fictive-a1', 'notion-fictive-a2'];
const NOTIONS_B = ['notion-fictive-b'];
const sha256 = (texte: string) => createHash('sha256').update(texte, 'utf8').digest('hex');
const VIDEOS = moduleParcours(M).videos;
/** The duration of the video of rank 1, read in the path (never typed here). */
const DUREE = VIDEOS[0]!.dureeSec;
/** Entry seen, no act: the first step of the first module is open, nothing else. */
const RIEN = { actes: {}, comptesRendusDeposes: 0, entreeVue: true, sousUnites: new Set<string>() };
/** « Commencer » never touched: every step closed. */
const JAMAIS_ENTRE = { ...RIEN, entreeVue: false };

let n = 0;
const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const commun = () => ({ traceKey: uuid(), occurredAt: '2026-09-27T08:00:00Z', visite: uuid() });
const carte = (c = 'carte-a') => ({
  ...commun(),
  kind: 'carte',
  unitKey: `${M}.carte.${c}`,
  mesure: { visibleMs: 42000, blocsAtteints: 3, blocsTotal: 5, remontees: 1 },
});
const video = (plages: number[][] = [[0, 30]], unitKey = `${M}.video.1`) => ({
  ...commun(),
  kind: 'video',
  unitKey,
  mesure: {
    plages,
    positionSec: 30,
    dureeSec: DUREE,
    lectureMs: 30000,
    pauses: 0,
    sautsAvant: 0,
    sautsArriere: 0,
    fin: false,
    pageVisible: true,
  },
});
const aucuneLecture = () => {
  expect(h.faits).not.toHaveBeenCalled();
  expect(h.servies).not.toHaveBeenCalled();
  expect(h.count).not.toHaveBeenCalled();
  expect(h.transaction).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  h.lignes.length = 0;
  h.cles.clear();
  h.publies.clear();
  h.publies.add(M);
  h.faits.mockResolvedValue(RIEN);
  h.servies.mockImplementation(async (m: string) =>
    m === M
      ? [
          { lecon: { carte: 'carte-a', notions: NOTIONS_A }, hash: HASH_A },
          { lecon: { carte: 'carte-b', notions: NOTIONS_B }, hash: HASH_B },
        ]
      : [],
  );
  h.count.mockResolvedValue(0);
  h.txPref.mockResolvedValue({ suiviRefuse: false });
  h.txChoix.mockResolvedValue({
    payload: { champ: 'refusSuivi', valeur: false, mots: 'avant-de-commencer.1' },
  });
});

describe('noterTrace, un accord ancien ne couvre pas une mesure neuve', () => {
  const FIN = { cause: 'inactif', dernierGeste: '2026-09-27T07:55:00Z' };
  const carte2 = () => {
    const t = carte();
    return { ...t, mesure: { ...t.mesure, ...FIN } };
  };
  const video2 = () => {
    const t = video();
    return { ...t, mesure: { ...t.mesure, pauseMaxMs: 9000 } };
  };
  const ecran = (cle = 'revision') => ({ ...carte2(), kind: 'ecran', unitKey: `${M}.${cle}` });
  const accepte = (payload: unknown) => h.txChoix.mockResolvedValue({ payload });
  const NEUF = { champ: 'refusSuivi', valeur: false, mots: 'avant-de-commencer.2' };

  it('accord ancien : la carte et la video s ecrivent en forme 1, sans les champs neufs', async () => {
    const [c, v] = [carte2(), video2()];
    expect(await noterTrace(USER, c)).toBe('ecrite');
    expect(await noterTrace(USER, v)).toBe('ecrite');
    expect(h.lignes.map((l) => l['payload'])).toEqual([carte().mesure, video().mesure]);
    for (const l of h.lignes) expect(l).not.toHaveProperty('schemaVersion');
  });

  it('accord neuf : la forme 2 entiere, sous son numero', async () => {
    accepte(NEUF);
    const [c, v] = [carte2(), video2()];
    expect(await noterTrace(USER, c)).toBe('ecrite');
    expect(await noterTrace(USER, v)).toBe('ecrite');
    expect(h.lignes.map((l) => l['payload'])).toEqual([c.mesure, v.mesure]);
    expect(h.lignes.map((l) => l['schemaVersion'])).toEqual([2, 2]);
  });

  it('accord neuf, un onglet d avant : sa forme 1 est ecrite en forme 1, sans relire son accord', async () => {
    accepte(NEUF);
    const t = carte();
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes[0]!['payload']).toEqual(t.mesure);
    expect(h.lignes[0]).not.toHaveProperty('schemaVersion');
    expect(h.txChoix).not.toHaveBeenCalled();
  });

  it('un accord sans la version de ses mots, un dernier choix qui refuse, aucun choix lu : la forme 1', async () => {
    for (const choix of [
      { payload: { champ: 'refusSuivi', valeur: false } },
      { payload: { ...NEUF, valeur: true } },
      null,
    ]) {
      h.txChoix.mockResolvedValueOnce(choix);
      expect(await noterTrace(USER, carte2())).toBe('ecrite');
      expect(h.lignes.at(-1)!['payload']).toEqual(carte().mesure);
    }
  });

  it('son accord se lit sous le verrou, dans la transaction : son dernier choix du suivi, le sien', async () => {
    expect(await noterTrace(USER, carte2())).toBe('ecrite');
    expect(h.txChoix.mock.calls).toEqual([
      [
        {
          where: {
            userId: USER,
            kind: 'preference_modifiee',
            payload: { path: ['champ'], equals: 'refusSuivi' },
          },
          orderBy: { recordedAt: 'desc' },
          select: { payload: true },
        },
      ],
    ]);
    const ordre = [h.txLock, h.txPref, h.txChoix, h.txCreate].map(
      (f) => f.mock.invocationCallOrder[0]!,
    );
    expect(ordre).toEqual([...ordre].sort((a, b) => a - b));
  });

  it('une revision ou un test quittes : rien sous un accord ancien, une ligne sous un accord neuf', async () => {
    expect(await noterTrace(USER, ecran())).toBe('suivi-refuse');
    expect(h.lignes).toHaveLength(0);
    accepte(NEUF);
    const t = ecran();
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes).toEqual([
      {
        userId: USER,
        traceKey: t.traceKey,
        kind: 'ecran',
        unitKey: `${M}.revision`,
        visite: t.visite,
        payload: t.mesure,
        schemaVersion: 2,
        contentHash: null,
        occurredAt: new Date(t.occurredAt),
      },
    ]);
  });

  it('le test d un module : seulement quand son etape est ouverte a ce membre ; une revision, son module', async () => {
    accepte(NEUF);
    expect(await noterTrace(USER, ecran('test-de-notion'))).toBe('unite-fermee');
    h.faits.mockResolvedValue(JAMAIS_ENTRE);
    expect(await noterTrace(USER, ecran())).toBe('unite-fermee');
    expect(h.lignes).toHaveLength(0);
    // Every step before the test done, then the test itself: the last slice of a sent test leaves after its answers.
    const etapes = moduleParcours(M).etapes.map((e) => e.type);
    for (const faites of [etapes.slice(0, etapes.indexOf('test-de-notion')), etapes]) {
      const actes = { [M]: { soumis: new Set(faites), videoValidee: true } };
      h.faits.mockResolvedValue({ ...RIEN, actes });
      expect(await noterTrace(USER, ecran('test-de-notion'))).toBe('ecrite');
    }
    expect(h.lignes.map((l) => l['unitKey'])).toEqual(Array(2).fill(`${M}.test-de-notion`));
  });

  it('suivi refuse : la forme 2 non plus n est pas ecrite, et son accord n est pas relu', async () => {
    accepte(NEUF);
    h.txPref.mockResolvedValue({ suiviRefuse: true });
    expect(await noterTrace(USER, carte2())).toBe('suivi-refuse');
    expect(await noterTrace(USER, ecran())).toBe('suivi-refuse');
    expect(h.lignes).toHaveLength(0);
    expect(h.txChoix).not.toHaveBeenCalled();
  });
});

describe('noterTrace, le seul ecrivain des traces', () => {
  it('une trace de carte servie et ouverte : une ligne, avec l empreinte de la carte servie posee par le serveur', async () => {
    const t = carte();
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes).toEqual([
      {
        userId: USER,
        traceKey: t.traceKey,
        kind: 'carte',
        unitKey: t.unitKey,
        visite: t.visite,
        payload: t.mesure,
        contentHash: HASH_A,
        notions: NOTIONS_A,
        occurredAt: new Date(t.occurredAt),
      },
    ]);
  });

  it('une trace de video : une ligne, avec l empreinte de la video posee par le serveur, sans notion', async () => {
    const t = video();
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]).toMatchObject({ kind: 'video', unitKey: t.unitKey, payload: t.mesure });
    expect(h.lignes[0]!['contentHash']).toBe(sha256(`${VIDEOS[0]!.vimeoId}:${DUREE}`));
    expect(h.lignes[0]).not.toHaveProperty('notions');
    expect(h.servies).not.toHaveBeenCalled();
  });

  it('l empreinte de la video vient du parcours, jamais de la duree envoyee par le navigateur', async () => {
    const base = video();
    const t = { ...base, mesure: { ...base.mesure, dureeSec: DUREE + 7 } };
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes[0]!['contentHash']).toBe(sha256(`${VIDEOS[0]!.vimeoId}:${DUREE}`));
    expect(h.lignes[0]!['contentHash']).not.toBe(sha256(`${VIDEOS[0]!.vimeoId}:${DUREE + 7}`));
  });

  it('la trace d une carte porte toutes les notions de cette carte, jamais celles d une autre', async () => {
    h.faits.mockResolvedValue({ ...RIEN, sousUnites: new Set([`${M}.carte.carte-a`]) });
    const t = carte('carte-b');
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]).toMatchObject({
      unitKey: t.unitKey,
      contentHash: HASH_B,
      notions: NOTIONS_B,
    });
  });

  it('une notion envoyee par le navigateur est refusee : la notion vient de la carte servie', async () => {
    expect(await noterTrace(USER, { ...carte(), notions: ['notion-du-navigateur'] })).toBe(
      'invalide',
    );
    expect(h.lignes).toHaveLength(0);
  });

  it('la trace porte la classe de l appareil lue par le serveur ; sans elle, la ligne est ecrite sans la colonne', async () => {
    h.appareil.mockResolvedValueOnce({ appareil: 'telephone' });
    expect(await noterTrace(USER, carte())).toBe('ecrite');
    expect(h.lignes[0]).toMatchObject({ appareil: 'telephone' });
    expect(await noterTrace(USER, { ...carte(), appareil: 'ordinateur' })).toBe('invalide');
  });

  it('renvoi de la meme cle : une seule ligne, deja-ecrite', async () => {
    const t = carte();
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(await noterTrace(USER, t)).toBe('deja-ecrite');
    expect(h.lignes).toHaveLength(1);
  });

  it('suivi refuse : rien n est ecrit', async () => {
    h.txPref.mockResolvedValue({ suiviRefuse: true });
    expect(await noterTrace(USER, carte())).toBe('suivi-refuse');
    expect(await noterTrace(USER, video())).toBe('suivi-refuse');
    expect(h.txCreate).not.toHaveBeenCalled();
    expect(h.lignes).toHaveLength(0);
  });

  // The tracking is off until the member accepts it, so a
  // member without any preference row is NOT tracked (the old expectation, « written by default », is now false).
  it('aucune ligne de preference : rien n est ecrit, le suivi est eteint au depart', async () => {
    h.txPref.mockResolvedValue(null);
    expect(await noterTrace(USER, carte())).toBe('suivi-refuse');
    expect(h.lignes).toHaveLength(0);
  });

  it('la lecture de la preference et l insertion passent par la meme transaction', async () => {
    expect(await noterTrace(USER, carte())).toBe('ecrite');
    expect(h.transaction).toHaveBeenCalledTimes(1);
    expect(h.txPref).toHaveBeenCalledTimes(1);
    expect(h.txPref.mock.calls[0]![0]).toMatchObject({ where: { userId: USER } });
    expect(h.txPref.mock.invocationCallOrder[0]).toBeLessThan(
      h.txCreate.mock.invocationCallOrder[0]!,
    );
    expect(h.horsTransaction.pref).not.toHaveBeenCalled();
    expect(h.horsTransaction.create).not.toHaveBeenCalled();
  });

  // The race with a refusal: at read committed, a trace that read « not refused » could insert after the refusal
  // erased the traces. Both transactions take the member's lock first, so one waits for the other.
  it('le verrou du membre est pris en premier dans la transaction, sur tx, avant la lecture de la preference', async () => {
    expect(await noterTrace(USER, carte())).toBe('ecrite');
    expect(h.txLock).toHaveBeenCalledTimes(1);
    expect(h.txLock.mock.invocationCallOrder[0]).toBeLessThan(
      h.txPref.mock.invocationCallOrder[0]!,
    );
    expect(h.horsTransaction.lock).not.toHaveBeenCalled();
  });

  it('le verrou est pris aussi quand le suivi est refuse : la lecture du refus attend le refus en cours', async () => {
    h.txPref.mockResolvedValue({ suiviRefuse: true });
    expect(await noterTrace(USER, video())).toBe('suivi-refuse');
    expect(h.txLock).toHaveBeenCalledTimes(1);
    expect(h.txLock.mock.invocationCallOrder[0]).toBeLessThan(
      h.txPref.mock.invocationCallOrder[0]!,
    );
  });

  it('verrouillerSuivi : un verrou de transaction, le membre en parametre lie, jamais dans le texte', async () => {
    const lock = vi.fn(async (..._args: unknown[]) => 1);
    await verrouillerSuivi({ $executeRaw: lock } as never, 'usr_fictif_1000000002');
    expect(lock).toHaveBeenCalledTimes(1);
    const [morceaux, ...valeurs] = lock.mock.calls[0]! as [readonly string[], ...unknown[]];
    expect(valeurs).toEqual(['usr_fictif_1000000002']);
    expect(morceaux.join('$1')).toBe(
      "SELECT pg_advisory_xact_lock(hashtext('suivi:' || $1::text))",
    );
    expect(morceaux.join('')).not.toContain('usr_fictif');
    expect(h.horsTransaction.lock).not.toHaveBeenCalled();
  });

  it('une carte non servie est refusee, meme quand toutes les cartes servies sont faites', async () => {
    h.faits.mockResolvedValue({
      ...RIEN,
      sousUnites: new Set([`${M}.carte.carte-a`, `${M}.carte.carte-b`]),
    });
    expect(await noterTrace(USER, carte('carte-inventee'))).toBe('unite-fermee');
    expect(h.count).not.toHaveBeenCalled();
    expect(h.transaction).not.toHaveBeenCalled();
  });

  it('la carte d apres une carte non faite est refusee ; ouverte quand celle d avant est faite', async () => {
    expect(await noterTrace(USER, carte('carte-b'))).toBe('unite-fermee');
    expect(h.lignes).toHaveLength(0);
    h.faits.mockResolvedValue({ ...RIEN, sousUnites: new Set([`${M}.carte.carte-a`]) });
    expect(await noterTrace(USER, carte('carte-b'))).toBe('ecrite');
    expect(h.lignes[0]!['contentHash']).toBe(HASH_B);
  });

  it('avant « Commencer », une carte servie est refusee', async () => {
    h.faits.mockResolvedValue(JAMAIS_ENTRE);
    expect(await noterTrace(USER, carte())).toBe('unite-fermee');
    expect(h.transaction).not.toHaveBeenCalled();
  });

  it('un module non publie : sa carte et sa video sont refusees', async () => {
    h.publies.clear();
    expect(await noterTrace(USER, carte())).toBe('unite-fermee');
    expect(await noterTrace(USER, video())).toBe('unite-fermee');
    expect(h.transaction).not.toHaveBeenCalled();
  });

  it('une video d un module non ouvert a ce membre est refusee, et un rang absent du parcours aussi', async () => {
    h.faits.mockResolvedValue(JAMAIS_ENTRE);
    expect(await noterTrace(USER, video())).toBe('unite-fermee');
    h.faits.mockResolvedValue(RIEN);
    // A rank absent from the path never reaches the writer: the contract lists the video keys of the path.
    expect(await noterTrace(USER, video(undefined, `${M}.video.${VIDEOS.length + 1}`))).toBe(
      'invalide',
    );
    expect(await noterTrace(USER, video(undefined, `${M}.video.0`))).toBe('invalide');
    expect(h.transaction).not.toHaveBeenCalled();
  });

  // The module judged is the one of the key, never the first one: a member entered, module 1 open to him, sends a
  // trace of the video of the next module. Its key is one of the path, so the contract lets it reach the unit guard.
  it('une video d un autre module, non ouvert, est refusee meme quand le module 1 est ouvert', async () => {
    const autre = 'parametres-tradingview';
    expect(moduleParcours(autre).videos.length).toBeGreaterThan(0);
    expect(await noterTrace(USER, video(undefined, `${autre}.video.1`))).toBe('unite-fermee');
    // Refused after the facts were read: the key passed the contract and its video was found in the path.
    expect(h.faits).toHaveBeenCalledTimes(1);
    expect(h.count).not.toHaveBeenCalled();
    expect(h.transaction).not.toHaveBeenCalled();
    expect(h.lignes).toHaveLength(0);
    // The witness: the same facts open the video of module 1.
    expect(await noterTrace(USER, video())).toBe('ecrite');
  });

  it('500 lignes sur un jour : la 501e est jetee et signalee une fois, sans le membre ; la 502e ne signale plus', async () => {
    const avant = Date.now();
    h.count.mockResolvedValueOnce(499);
    expect(await noterTrace(USER, carte())).toBe('ecrite');
    const { where } = h.count.mock.lastCall![0] as {
      where: { recordedAt: { gte: Date } } & Record<string, unknown>;
    };
    expect(where).toEqual({
      userId: USER,
      unitKey: `${M}.carte.carte-a`,
      recordedAt: { gte: expect.any(Date) },
    });
    const JOUR = 24 * 60 * 60 * 1000;
    expect(where.recordedAt.gte.getTime()).toBeGreaterThanOrEqual(avant - JOUR);
    expect(where.recordedAt.gte.getTime()).toBeLessThanOrEqual(Date.now() - JOUR);
    expect(h.reportError).not.toHaveBeenCalled();

    h.count.mockResolvedValue(500);
    expect(await noterTrace(USER, carte())).toBe('plafond');
    expect(h.lignes).toHaveLength(1);
    expect(h.reportError).toHaveBeenCalledTimes(1);
    const [scope, erreur] = h.reportError.mock.lastCall as [string, Error];
    expect([scope, erreur.name]).toEqual(['formation.traces', 'PlafondDeTracesError']);
    expect(inspect(h.reportError.mock.calls)).not.toContain(USER);

    expect(await noterTrace(USER, carte())).toBe('plafond');
    expect(h.lignes).toHaveLength(1);
    expect(h.reportError).toHaveBeenCalledTimes(1);
    expect(h.transaction).toHaveBeenCalledTimes(1);
  });

  it('une plage au-dela de la duree plus une seconde est coupee, une plage tout entiere au-dela est retiree', async () => {
    const borne = DUREE + 1;
    const t = video([
      [0, 10],
      [DUREE - 5, DUREE + 30],
      [borne, borne + 3],
      [borne + 1, borne + 9],
    ]);
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes[0]!['payload']).toEqual({
      ...t.mesure,
      plages: [
        [0, 10],
        [DUREE - 5, borne],
        [borne, borne],
      ],
    });
  });

  // The bound is the duration of the video of the key: on a module whose videos differ, the bound of another video
  // would cut or drop the ranges of this one. The fourth module of the path, published and open to this member.
  it('la coupe des plages suit la duree de la video de rang 2, jamais celle du rang 1', async () => {
    const m4 = 'comprehension-de-marche';
    const [premiere, seconde] = moduleParcours(m4).videos;
    const d2 = seconde!.dureeSec;
    expect(d2).not.toBe(premiere!.dureeSec);
    for (const id of ORDRE.slice(0, ORDRE.indexOf(m4) + 1)) h.publies.add(id);
    // Module 3 ended (its last step submitted) and his return on its sentence stored: module 4 opens.
    h.faits.mockResolvedValue({
      ...RIEN,
      actes: {
        'prop-firms': {
          soumis: new Set(moduleParcours('prop-firms').etapes.map((e) => e.type)),
          videoValidee: true,
        },
        [m4]: { soumis: new Set(), videoValidee: false, seanceRangee: true },
      },
    });
    const borne = d2 + 1;
    const base = video(
      [
        [0, 10],
        [d2 - 5, d2 + 30],
        [borne, borne + 3],
        [borne + 1, borne + 9],
      ],
      `${m4}.video.2`,
    );
    const t = { ...base, mesure: { ...base.mesure, dureeSec: d2 } };
    expect(await noterTrace(USER, t)).toBe('ecrite');
    expect(h.lignes[0]!['payload']).toEqual({
      ...t.mesure,
      plages: [
        [0, 10],
        [d2 - 5, borne],
        [borne, borne],
      ],
    });
  });

  it.each([
    ['rien', null],
    ['un texte', 'trace'],
    ['un objet vide', {}],
    ['une empreinte envoyee par le navigateur', { ...carte(), contentHash: HASH_A }],
    ['un champ de plus', { ...carte(), souris: 3 }],
    ['une mesure de video sous une carte', { ...video(), kind: 'carte' }],
  ] as const)(
    'un corps invalide (%s) : invalide, aucune lecture de la base',
    async (_nom, corps) => {
      expect(await noterTrace(USER, corps)).toBe('invalide');
      aucuneLecture();
      expect(h.lignes).toHaveLength(0);
    },
  );

  it('rien n est ecrit dans le journal learningEvent', async () => {
    expect(await noterTrace(USER, carte())).toBe('ecrite');
    expect(await noterTrace(USER, video())).toBe('ecrite');
    expect(h.lignes).toHaveLength(2);
    expect(h.evenements).not.toHaveBeenCalled();
  });
});
