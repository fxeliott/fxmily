import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({
  db: {
    user: { findFirst: vi.fn() },
    formationPreference: { findUnique: vi.fn() },
    learningEvent: { groupBy: vi.fn(), findMany: vi.fn() },
    formationFreeAnswer: { aggregate: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
    learningQuizAttempt: { aggregate: vi.fn(), findMany: vi.fn() },
    learningTrace: { findMany: vi.fn() },
  },
}));
vi.mock('@/lib/pedagogie/lecons', () => ({
  CarteRefusee: class CarteRefusee extends Error {},
  cartesServies: vi.fn(),
}));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({ questionsDesRevisions: vi.fn() }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));

import { db } from '@/lib/db';
import { empreinteItem } from '@/lib/pedagogie/empreinte';
import { cleCarte, cleEtape, CLE_ENTREE, cleVideo } from '@/lib/pedagogie/evenements';
import { cartesServies } from '@/lib/pedagogie/lecons';
import { moduleParcours } from '@/lib/pedagogie/parcours';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { questionsDesRevisions } from '@/lib/pedagogie/revisions-lecture';

import { lireAvantAppel } from './avant-appel-service';

/**
 * One member before a call, read for the owner: what is asked to the base, what never is, and what comes out. The rules
 * of the points are judged in `avant-appel.test.ts`. Fictive member, questions and answers only.
 */
const ID = 'cmfictifavantappel0000001';
const M1 = 'independance-education' as const;
const N = `${M1}.notion-fictive`;
const VIDEO = moduleParcours(M1).videos[0]!;
// A card of the course whose title the copy writes: the link of a point needs one.
const CARTE = 'ou-tu-en-es-reellement';
const le = (jour: string, heure = '09') => new Date(`2026-01-${jour}T${heure}:00:00Z`);
const MAINTENANT = le('20');

const ligne = (o: Record<string, unknown> = {}) => ({
  attemptKey: 'essai-1',
  itemId: 'q-fictive-1',
  notionId: N,
  seriesId: 'serie-1',
  reussie: false,
  binaire: false,
  contexteNeuf: false,
  ordre: 0,
  answeredAt: le('18'),
  choix: ['Option B fictive'],
  certitude: 'certain',
  piege: null,
  contentHash: null,
  ...o,
});
const question = (id: string, ancre: { videoId: string; debutMs: number } | null) => ({
  module: M1,
  famille: 'banque-tests' as const,
  item: {
    id,
    notionId: N,
    enonce: `Énoncé de ${id}`,
    options: ['A', 'B', 'C'],
    reponse: 0,
    explication: null,
    ancre,
  },
});
const groupe = (kind: string, unitKey: string | null, dernier: Date) => ({
  kind,
  unitKey,
  _min: { recordedAt: dernier },
  _max: { recordedAt: dernier },
});
const DEUX_FAUX = [
  ligne(),
  ligne({ attemptKey: 'essai-2', itemId: 'q-fictive-2', seriesId: 's-2', answeredAt: le('19') }),
];

const appelDe = (f: unknown) =>
  vi.mocked(f as () => unknown).mock.calls[0] as unknown as [
    { where: Record<string, unknown>; select: Record<string, unknown> },
  ];
const suivi = (suiviRefuse: boolean | null) =>
  vi
    .mocked(db.formationPreference.findUnique)
    .mockResolvedValue(
      (suiviRefuse === null ? null : { adaptationRefused: false, suiviRefuse }) as never,
    );
const journal = (...groupes: ReturnType<typeof groupe>[]) =>
  vi.mocked(db.learningEvent.groupBy).mockResolvedValue(groupes as never);
const commence = groupe('unite_deverrouillee', CLE_ENTREE, le('02'));
const module1 = async () => (await lireAvantAppel(ID, MAINTENANT))!.modules[0]!;
const signes = async () =>
  (await module1()).points.map((p) => p.signaux.map((s) => s.genre).join('+'));
/** His choices of the tracking, in order, as their events keep them: refused or not, and when. */
const choixDuSuivi = (...choix: (readonly [unknown, Date])[]) =>
  vi.mocked(db.learningEvent.findMany).mockImplementation((async (q: {
    where: { kind: string };
  }) =>
    q.where.kind === 'preference_modifiee'
      ? choix.map(([valeur, recordedAt]) => ({
          payload: { champ: 'refusSuivi', valeur, version: 1 },
          recordedAt,
        }))
      : []) as never);

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(db.user.findFirst).mockResolvedValue({
    firstName: 'Membre',
    lastName: 'Fictif',
    email: 'fictif@example.test',
  } as never);
  suivi(null);
  journal(commence);
  choixDuSuivi([false, le('01')]);
  vi.mocked(db.formationFreeAnswer.aggregate).mockResolvedValue({
    _max: { createdAt: null },
  } as never);
  vi.mocked(db.learningQuizAttempt.aggregate).mockResolvedValue({
    _max: { answeredAt: null },
  } as never);
  vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue([] as never);
  vi.mocked(db.learningTrace.findMany).mockResolvedValue([] as never);
  vi.mocked(questionsDesRevisions).mockResolvedValue([
    question('q-fictive-1', null),
    question('q-fictive-2', { videoId: VIDEO.vimeoId, debutMs: 758_900 }),
  ] as never);
  vi.mocked(cartesServies).mockResolvedValue([
    { lecon: { carte: CARTE, videoId: VIDEO.vimeoId, notions: [N] }, hash: 'h', debutMs: 0 },
  ] as never);
});

describe('qui est lu', () => {
  it('un compte absent ou supprime : rien, et rien d autre n est lu', async () => {
    vi.mocked(db.user.findFirst).mockResolvedValue(null as never);
    expect(await lireAvantAppel(ID, MAINTENANT)).toBeNull();
    expect(appelDe(db.user.findFirst)[0].where).toEqual({ id: ID, status: { not: 'deleted' } });
    expect(db.learningQuizAttempt.findMany).not.toHaveBeenCalled();
    expect(db.learningEvent.groupBy).not.toHaveBeenCalled();
  });

  it('chaque lecture porte son identifiant, et les reponses sont celles des modules publies', async () => {
    suivi(false);
    await lireAvantAppel(ID, MAINTENANT);
    expect(appelDe(db.learningQuizAttempt.findMany)[0].where).toEqual({
      userId: ID,
      OR: [{ notionId: { startsWith: `${M1}.` } }],
    });
    expect(appelDe(db.learningEvent.findMany)[0].where).toEqual({
      userId: ID,
      kind: 'erreur_expliquee',
    });
    expect(appelDe(db.learningTrace.findMany)[0].where).toEqual({
      userId: ID,
      kind: { in: ['carte', 'video'] },
    });
  });

  it('aucun texte ecrit par lui n est lu : la date de sa derniere reponse seulement', async () => {
    suivi(false);
    await lireAvantAppel(ID, MAINTENANT);
    expect(db.formationFreeAnswer.findMany).not.toHaveBeenCalled();
    expect(db.formationFreeAnswer.findFirst).not.toHaveBeenCalled();
    expect(appelDe(db.formationFreeAnswer.aggregate)[0]).toEqual({
      where: { userId: ID },
      _max: { createdAt: true },
    } as never);
  });
});

describe('son accord du suivi', () => {
  const sansTraces = async (refuse: boolean | null) => {
    suivi(refuse);
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(DEUX_FAUX as never);
    const vue = await lireAvantAppel(ID, MAINTENANT);
    expect(vue!.suivi).toBe(false);
    expect(db.learningTrace.findMany).not.toHaveBeenCalled();
    // Nor the dates of his choices: the reasons of his errors are the only events read one by one.
    expect(db.learningEvent.findMany).toHaveBeenCalledTimes(1);
    expect(vue!.modules[0]!.points[0]!.signaux.flatMap((s) => s.lectures)).toEqual([]);
  };
  it('jamais choisi : ses traces ne sont pas meme demandees a la base', () => sansTraces(null));
  it('refuse : ses traces ne sont pas meme demandees a la base', () => sansTraces(true));

  it('accepte : le signe de sa lecture sort, avec la carte par son titre et son adresse', async () => {
    suivi(false);
    journal(commence, groupe('unite_completee', cleCarte(M1, CARTE), le('17', '10')));
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue([ligne()] as never);
    const mesure = { visibleMs: 30_000, blocsAtteints: 2, blocsTotal: 10, remontees: 0 };
    const trace = (o: Record<string, unknown>) => ({
      kind: 'carte',
      unitKey: cleCarte(M1, CARTE),
      visite: 'v-1',
      payload: mesure,
      notions: [N],
      recordedAt: le('17'),
      ...o,
    });
    vi.mocked(db.learningTrace.findMany).mockResolvedValue([
      // Written in form 2: read as the first, its new fields change nothing here.
      trace({ payload: { ...mesure, cause: 'cachee', dernierGeste: '2026-01-01T08:00:00Z' } }),
      // A measure out of its form, and a row without its notions, are skipped, never an error.
      trace({ payload: { ...mesure, blocsAtteints: 11 } }),
      trace({ payload: { ...mesure, blocsAtteints: 9 }, notions: null }),
    ] as never);
    const [point] = (await module1()).points;
    expect(point!.signaux.map((s) => s.genre)).toEqual(['passe-sans-lire']);
    const [fait] = point!.signaux[0]!.lectures;
    expect(fait).toEqual(
      expect.objectContaining({ type: 'carte-survolee', atteints: 2, total: 10 }),
    );
    expect(fait!.href).toBe(`/formation/${M1}/${CARTE}`);
    // Its title as the course writes it, whatever its words.
    expect(fait!.titre!.length).toBeGreaterThan(1);
  });

  it('accepte : une video declaree vue avant d etre ouverte ici ne passe jamais pour sautee', async () => {
    suivi(false);
    const cle = cleVideo(M1, VIDEO);
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue([ligne()] as never);
    vi.mocked(db.learningTrace.findMany).mockResolvedValue([
      {
        kind: 'video',
        unitKey: cle,
        visite: 'v-1',
        notions: null,
        recordedAt: le('17'),
        payload: {
          plages: [[0, 60]],
          positionSec: 60,
          dureeSec: VIDEO.dureeSec,
          lectureMs: 60_000,
          pauses: 0,
          sautsAvant: 4,
          sautsArriere: 0,
          fin: false,
          pageVisible: true,
        },
      },
    ] as never);
    const type = async () => (await module1()).points[0]!.signaux[0]!.lectures[0]?.type;
    expect(await type()).toBe('video-survolee');
    journal(commence, groupe('video_declaree_vue', cle, le('16')));
    expect(await signes()).toEqual(['une-fois']);
    // The gate writes the declaration with every answer: after the first slice it excuses nothing.
    journal(commence, groupe('video_declaree_vue', cle, le('18')));
    expect(await type()).toBe('video-survolee');
  });

  const survolee = () => {
    suivi(false);
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue([ligne()] as never);
    vi.mocked(db.learningTrace.findMany).mockResolvedValue([
      {
        kind: 'carte',
        unitKey: cleCarte(M1, CARTE),
        visite: 'v-1',
        payload: { visibleMs: 8_000, blocsAtteints: 2, blocsTotal: 10, remontees: 0 },
        notions: [N],
        recordedAt: le('17'),
      },
    ] as never);
    journal(commence, groupe('unite_completee', cleCarte(M1, CARTE), le('17', '10')));
  };

  it('accepte : sa date d accord se lit dans ses choix, et seul l accord d avant l entree fait parler la vitesse', async () => {
    survolee();
    expect(await signes()).toEqual(['passe-sans-lire']);
    expect(
      vi
        .mocked(db.learningEvent.findMany)
        .mock.calls.map((c) => c[0]!)
        .find((q) => q.where!.kind === 'preference_modifiee'),
    ).toEqual({
      where: {
        userId: ID,
        kind: 'preference_modifiee',
        payload: { path: ['champ'], equals: 'refusSuivi' },
      },
      orderBy: { recordedAt: 'asc' },
      select: { payload: true, recordedAt: true },
    });
    // Entered on the 2nd, accepted on the 5th: the card was open with nothing noted.
    choixDuSuivi([true, le('01')], [false, le('05')]);
    expect(await signes()).toEqual(['une-fois']);
  });

  it('accepte : un retrait puis un nouvel accord repart du nouveau, deux accords de suite du premier', async () => {
    survolee();
    choixDuSuivi([false, le('01')], [true, le('03')], [false, le('05')]);
    expect(await signes()).toEqual(['une-fois']);
    choixDuSuivi([false, le('01')], [false, le('05')]);
    expect(await signes()).toEqual(['passe-sans-lire']);
  });

  it('accepte, mais aucun choix lisible : rien n est dit de sa vitesse, et aucune date de choix ne sort', async () => {
    survolee();
    choixDuSuivi(['illisible', le('01')]);
    expect(await signes()).toEqual(['une-fois']);
    choixDuSuivi();
    expect(await signes()).toEqual(['une-fois']);
    choixDuSuivi([false, le('01', '07')]);
    expect(JSON.stringify(await lireAvantAppel(ID, MAINTENANT))).not.toContain(
      le('01', '07').toISOString(),
    );
  });

  it('accepte : une carte franchie avant sa premiere trace ne passe jamais pour survolee', async () => {
    survolee();
    expect(await signes()).toEqual(['passe-sans-lire']);
    journal(commence, groupe('unite_completee', cleCarte(M1, CARTE), le('10')));
    expect(await signes()).toEqual(['une-fois']);
    // Not crossed yet: he is reading it.
    journal(commence);
    expect(await signes()).toEqual(['une-fois']);
  });
});

describe('ce qui sort', () => {
  it('la preuve : la question, son choix, la certitude, la raison, la date, la minute et son adresse', async () => {
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(DEUX_FAUX as never);
    vi.mocked(db.learningEvent.findMany).mockResolvedValue([
      { payload: { attemptKey: 'essai-2', raison: 'pas-repere', version: 1 } },
      { payload: { attemptKey: 'essai-1', raison: 'raison-inconnue', version: 1 } },
      { payload: null },
    ] as never);
    const [point] = (await module1()).points;
    expect(point!.signaux.map((s) => s.genre)).toEqual(['sur-et-faux']);
    expect(point!.signaux[0]!.le).toEqual([le('19').toISOString(), le('18').toISOString()]);
    expect(point!.preuves).toEqual([
      {
        id: 'essai-2',
        changee: false,
        enonce: 'Énoncé de q-fictive-2',
        choix: 'Option B fictive',
        reussie: false,
        certitude: 'certain',
        raison: 'pas-repere',
        le: le('19').toISOString(),
        video: {
          debutMs: 758_900,
          href: `/formation/video/${M1}?v=${VIDEO.vimeoId}&a=758`,
        },
      },
      {
        id: 'essai-1',
        changee: false,
        enonce: 'Énoncé de q-fictive-1',
        choix: 'Option B fictive',
        reussie: false,
        certitude: 'certain',
        raison: null,
        le: le('18').toISOString(),
        video: null,
      },
    ]);
  });

  it('une question sortie du cours et un choix non garde : la preuve reste, sans les inventer', async () => {
    vi.mocked(questionsDesRevisions).mockResolvedValue([] as never);
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(
      DEUX_FAUX.map((l) => ({ ...l, choix: null })) as never,
    );
    const preuve = (await module1()).points[0]!.preuves[0]!;
    expect({ enonce: preuve.enonce, choix: preuve.choix, video: preuve.video }).toEqual({
      enonce: null,
      choix: null,
      video: null,
    });
    expect(preuve.changee).toBe(false);
  });

  it('une question reecrite depuis sa reponse : ni son enonce ni sa minute d aujourd hui, et c est dit', async () => {
    const item = question('q-fictive-2', { videoId: VIDEO.vimeoId, debutMs: 758_900 }).item;
    const preuves = async (contentHash: string | null) => {
      vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(
        DEUX_FAUX.map((l) => ({ ...l, itemId: 'q-fictive-2', contentHash })) as never,
      );
      const [p] = (await module1()).points[0]!.preuves;
      return { changee: p!.changee, enonce: p!.enonce, minute: p!.video?.debutMs ?? null };
    };
    const aujourdhui = { changee: false, enonce: 'Énoncé de q-fictive-2', minute: 758_900 };
    expect(await preuves('empreinte-ancienne')).toEqual({
      changee: true,
      enonce: null,
      minute: null,
    });
    expect(appelDe(db.learningQuizAttempt.findMany)[0].select).toEqual(
      expect.objectContaining({ contentHash: true }),
    );
    expect(await preuves(empreinteItem(item))).toEqual(aujourdhui);
    // A row written before the fingerprint: nothing says it changed.
    expect(await preuves(null)).toEqual(aujourdhui);
  });

  it('une reponse qui prouve plusieurs signes ne sort qu une fois, la plus recente d abord', async () => {
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(
      DEUX_FAUX.map((l) => ({ ...l, piege: 'code-fictif' })) as never,
    );
    const [point] = (await module1()).points;
    expect(point!.signaux.map((s) => s.genre)).toEqual(['sur-et-faux', 'meme-idee']);
    expect(point!.signaux.map((s) => s.le.length)).toEqual([2, 2]);
    expect(point!.preuves.map((p) => p.id)).toEqual(['essai-2', 'essai-1']);
  });

  it('le code d une idee fausse ne sort jamais, son option si', async () => {
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(
      DEUX_FAUX.map((l) => ({ ...l, piege: 'code-fictif', certitude: null })) as never,
    );
    const m = await module1();
    expect(m.points[0]!.signaux.map((s) => s.genre)).toEqual(['meme-idee']);
    expect(JSON.stringify(m)).not.toContain('code-fictif');
    expect(JSON.stringify(m)).toContain('Option B fictive');
  });

  it('la carte du point : par son titre et son adresse, franchie ou non, et le compte dit ce qu il a lu', async () => {
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(DEUX_FAUX as never);
    const avant = await module1();
    expect(avant.points[0]!.carte!.href).toBe(`/formation/${M1}/${CARTE}`);
    expect(avant.points[0]!.carte!.titre.length).toBeGreaterThan(1);
    expect(avant.cartes).toEqual({ lues: 0, total: 1 });
    journal(commence, groupe('unite_completee', cleCarte(M1, CARTE), le('10')));
    const apres = await module1();
    expect(apres.points[0]!.carte).toEqual(avant.points[0]!.carte);
    expect(apres.cartes).toEqual({ lues: 1, total: 1 });
  });

  it('ou il en est : ses etapes faites, et la date la plus recente de ce qu il a fait', async () => {
    journal(commence, groupe('unite_completee', cleEtape(M1, 'video'), le('10')));
    vi.mocked(db.learningQuizAttempt.aggregate).mockResolvedValue({
      _max: { answeredAt: le('12') },
    } as never);
    vi.mocked(db.formationFreeAnswer.aggregate).mockResolvedValue({
      _max: { createdAt: le('11') },
    } as never);
    const vue = (await lireAvantAppel(ID, MAINTENANT))!;
    expect(vue.membre).toEqual({ id: ID, nom: 'Membre Fictif' });
    expect(vue.derniereActivite).toBe(le('12').toISOString());
    expect(vue.modules[0]!.etapes.filter((e) => e.faite)).toEqual([{ type: 'video', faite: true }]);
    expect(vue.modules.map((m) => m.id)).toEqual([M1]);
  });

  it('arret en route : sept jours sans rien, et l etape qui l attend ; jamais avant, ni sans avoir commence', async () => {
    const arret = async () => (await lireAvantAppel(ID, MAINTENANT))!.arret;
    journal(commence, groupe('unite_completee', cleEtape(M1, 'video'), le('13')));
    expect(await arret()).toEqual(
      expect.objectContaining({ numero: 1, etape: 'carte', carte: expect.any(String) }),
    );
    journal(commence, groupe('unite_completee', cleEtape(M1, 'video'), le('13', '10')));
    expect(await arret()).toBeNull();
    journal(groupe('preference_modifiee', null, le('02')));
    expect(await arret()).toBeNull();
  });

  it('l heure d un choix de « Tes choix » ne sort jamais : ni derniere activite, ni fin d un arret', async () => {
    const etape = groupe('unite_completee', cleEtape(M1, 'video'), le('10'));
    journal(commence, etape, groupe('preference_modifiee', null, le('19')));
    const vue = (await lireAvantAppel(ID, MAINTENANT))!;
    expect(vue.derniereActivite).toBe(le('10').toISOString());
    expect(vue.arret!.etape).toBe('carte');
  });

  it('arret en route : un module fini dont rien n attend plus n est pas un arret', async () => {
    journal(
      commence,
      ...moduleParcours(M1).etapes.map((e) =>
        groupe('unite_completee', cleEtape(M1, e.type), le('05')),
      ),
    );
    expect((await lireAvantAppel(ID, MAINTENANT))!.arret).toBeNull();
  });

  it('une notion sortie du cours : son point s en va ; sans cartes lues, rien n est dit sorti', async () => {
    const sortie = `${M1}.sortie-fictive`;
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue([
      ...DEUX_FAUX.map((l) => ({ ...l, attemptKey: `${l.attemptKey}-x`, notionId: sortie })),
      ...DEUX_FAUX,
    ] as never);
    const notions = async () => (await module1()).points.map((p) => p.notionId);
    expect(await notions()).toEqual([N]);
    // Asked by a question, or taught by a card, it is still in the course.
    const q = question('q-sortie', null);
    vi.mocked(questionsDesRevisions).mockResolvedValue([
      { ...q, item: { ...q.item, notionId: sortie } },
    ] as never);
    expect((await notions()).sort()).toEqual([N, sortie].sort());
    vi.mocked(questionsDesRevisions).mockResolvedValue([] as never);
    vi.mocked(cartesServies).mockResolvedValue([
      { lecon: { carte: CARTE, videoId: VIDEO.vimeoId, notions: [sortie] }, hash: 'h', debutMs: 0 },
    ] as never);
    expect(await notions()).toEqual([sortie]);
    vi.mocked(cartesServies).mockRejectedValue(new Error('panne fictive'));
    expect((await notions()).sort()).toEqual([N, sortie].sort());
  });

  it('une carte refusee : rapportee par son nom, et ses points restent', async () => {
    const panne = new Error('carte refusee fictive');
    vi.mocked(cartesServies).mockRejectedValue(panne);
    vi.mocked(db.learningQuizAttempt.findMany).mockResolvedValue(DEUX_FAUX as never);
    expect((await module1()).points).toHaveLength(1);
    expect(rapporterErreur).toHaveBeenCalledWith('formation.avant-appel.cartes', panne);
  });

  it('une panne de la base remonte : jamais un « rien a reprendre » faux', async () => {
    vi.mocked(db.learningQuizAttempt.findMany).mockRejectedValue(new Error('base en panne'));
    await expect(lireAvantAppel(ID, MAINTENANT)).rejects.toThrow('base en panne');
  });
});
