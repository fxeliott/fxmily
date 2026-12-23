import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import type { ItemBanque } from './banques';
import {
  bornesDeLaDerniereSerie,
  cleEcrite,
  defautsDuContenu,
  derniereSerieDuTest,
  mesureDuCours,
  objectifsDuControle,
  type QuestionDuTest,
  rappelsDuControle,
  verdictsDuControle,
} from './controle';
import { COPY } from './copy';
import type { Certitude } from './etats';
import type { Lecon } from './lecon/schema';
import { OBJECTIFS } from './objectifs';
import { objectifsPortes } from './ouverture';
import { moduleParcours, type ModuleParcours } from './parcours';
import { revisionsDues, type LigneRevision } from './revisions';
import { MS_PAR_JOUR } from './seuils';
import { dureeEstimeeSec, ligneDureeEstimee } from './vue-parcours';

/** The check at the end of a module, its recalls, its content check, its length. Fictive data only. */
const M = 'independance-education' as const;
const N = (s: string) => `${M}.${s}`;
const VIDEO = moduleParcours(M).videos.find((v) => v.role === 'principale')!.vimeoId;

const bloc = (type: string, texte: string, attributs: Record<string, string> = {}) => ({
  nature: 'bloc',
  bloc: { type, attributs, texte },
});
const lecon = (carte: string, objectif: string, noeuds: unknown[]): Lecon =>
  ({
    module: M,
    carte,
    videoId: VIDEO,
    premiereDuModule: false,
    objectif,
    notions: [],
    noeuds,
  }) as unknown as Lecon;

const CARTES = [
  lecon('c-plan', N('juger-sur-le-plan'), [{ nature: 'texte', texte: 'Un texte de cinq mots.' }]),
  lecon('c-seul', N('decider-seul'), [bloc('question-libre', 'Passe-le.', { id: 'passe' })]),
  lecon('c-reunion', N('rediger-sa-reunion-du-matin'), [
    bloc('question-libre', 'Ta reunion.', { id: 'ta-reunion' }),
    bloc('question-libre', 'Avant.', { id: 'pour-trader-seul', moment: 'avant' }),
    bloc('question-libre', 'Apres.', { id: 'pour-trader-seul', moment: 'apres' }),
  ]),
  lecon('c-cinq', N('repondre-aux-cinq-questions'), [
    bloc('question-libre', 'Tes cinq.', { id: 'tes-cinq' }),
  ]),
];
const OBJS = objectifsDuControle(M, CARTES);
const ECRITS = new Set([
  cleEcrite(N('passe'), 'carte'),
  cleEcrite(N('ta-reunion'), 'carte'),
  cleEcrite(N('pour-trader-seul'), 'apres'),
  cleEcrite(N('tes-cinq'), 'carte'),
]);

const q = (id: string, notion: string, n = 3): QuestionDuTest => ({
  id,
  notionId: N(notion),
  options: Array.from({ length: n }, (_, i) => `option ${i}`),
});
const TEST = [
  q('t1', 'respect-du-plan'),
  q('t2', 'respect-du-plan'),
  q('t3', 'test-de-la-disparition'),
  q('t4', 'dependance-a-celui-copie'),
  q('t5', 'reunion-du-matin'),
  q('t6', 'reunion-du-matin', 2),
];

const J0 = Date.UTC(2026, 0, 10);
const jour = (j: number) => new Date(J0 + j * MS_PAR_JOUR);
const ligne = (
  itemId: string,
  notion: string,
  seriesId: string,
  reussie: boolean,
  le: Date,
  ordre = 0,
  certitude: Certitude | undefined = 'certain',
): LigneRevision => ({
  itemId,
  notionId: N(notion),
  seriesId,
  reussie,
  binaire: false,
  contexteNeuf: false,
  le,
  ordre,
  ...(certitude ? { certitude } : {}),
  choix: null,
});
/** One series of the test, every question in its order, each right unless named. */
const serie = (
  id: string,
  le: Date,
  ratees: readonly string[] = [],
  devinees: readonly string[] = [],
) =>
  TEST.map((x, i) =>
    ligne(
      x.id,
      x.notionId.slice(M.length + 1),
      id,
      !ratees.includes(x.id),
      le,
      i,
      devinees.includes(x.id) ? 'devine' : 'certain',
    ),
  );
const etats = (lignes: readonly LigneRevision[], ecrits: ReadonlySet<string> = ECRITS) =>
  Object.fromEntries(
    verdictsDuControle({ objectifs: OBJS, questionsDuTest: TEST, lignes, ecrits }).map((v) => [
      v.id.slice(M.length + 1),
      v.etat,
    ]),
  );

describe('controle du module, la regle par objectif', () => {
  it('aucun essai : chaque objectif est pas encore', () => {
    const v = verdictsDuControle({
      objectifs: OBJS,
      questionsDuTest: TEST,
      lignes: [],
      ecrits: ECRITS,
    });
    expect(v.map((x) => x.etat)).toEqual(['pas-encore', 'pas-encore', 'pas-encore', 'pas-encore']);
    expect(v.every((x) => x.depuis === null)).toBe(true);
  });

  it('tout juste sans deviner a la derniere serie : acquis, date de cette serie', () => {
    const v = verdictsDuControle({
      objectifs: OBJS,
      questionsDuTest: TEST,
      lignes: serie('s1', jour(0)),
      ecrits: ECRITS,
    });
    expect(v.find((x) => x.id === N('juger-sur-le-plan'))).toMatchObject({
      etat: 'acquis',
      depuis: jour(0),
    });
  });

  it('test non fini : une question de ses notions absente de la derniere serie, pas encore', () => {
    const lignes = serie('s1', jour(0)).filter((l) => l.itemId !== 't2');
    expect(etats(lignes)['juger-sur-le-plan']).toBe('pas-encore');
  });

  it('une question a image, non posee ce jour la, ne prive pas de l objectif ; posee, elle compte', () => {
    const etat = (lignes: readonly LigneRevision[], plus: Partial<QuestionDuTest>, sans = ['t2']) =>
      verdictsDuControle({
        objectifs: OBJS,
        questionsDuTest: TEST.map((x) => (sans.includes(x.id) ? { ...x, ...plus } : x)),
        lignes,
        ecrits: ECRITS,
      }).find((v) => v.id === N('juger-sur-le-plan'))!.etat;
    const image = '1000000001_591';
    const sansT2 = serie('s1', jour(0)).filter((l) => l.itemId !== 't2');
    expect(etat(sansT2, { image })).toBe('acquis');
    // Asked and missed, it counts ; its statement stands without its image, it was asked: not answered, not proven.
    expect(etat(serie('s1', jour(0), ['t2']), { image })).toBe('pas-encore');
    expect(etat(sansT2, { image, imageFacultative: true })).toBe('pas-encore');
    // None of its questions asked that day: nothing proved it.
    const aucune = serie('s1', jour(0)).filter((l) => !['t1', 't2'].includes(l.itemId));
    expect(etat(aucune, { image }, ['t1', 't2'])).toBe('pas-encore');
  });

  it('la seconde notion de decider seul compte : ratee, l objectif est pas encore', () => {
    expect(etats(serie('s1', jour(0), ['t4']))['decider-seul']).toBe('pas-encore');
    expect(etats(serie('s1', jour(0)))['decider-seul']).toBe('acquis');
  });

  it('un seul rate parmi ses questions : pas encore', () => {
    const e = etats(serie('s1', jour(0), ['t2']));
    expect(e['juger-sur-le-plan']).toBe('pas-encore');
    expect(e['decider-seul']).toBe('acquis');
  });

  it('juste en devinant : pas encore', () => {
    expect(etats(serie('s1', jour(0), [], ['t1']))['juger-sur-le-plan']).toBe('pas-encore');
  });

  it('une question a deux choix ne compte jamais : ratee, l objectif reste acquis', () => {
    expect(etats(serie('s1', jour(0), ['t6']))['rediger-sa-reunion-du-matin']).toBe('acquis');
  });

  it('un objectif sans question comptee du test : jamais acquis', () => {
    expect(etats(serie('s1', jour(0)))['repondre-aux-cinq-questions']).toBe('pas-encore');
  });

  it('seule la derniere serie compte, dans les deux sens', () => {
    expect(
      etats([...serie('s1', jour(0)), ...serie('s2', jour(1), ['t1'])])['juger-sur-le-plan'],
    ).toBe('pas-encore');
    expect(
      etats([...serie('s1', jour(0), ['t1']), ...serie('s2', jour(1))])['juger-sur-le-plan'],
    ).toBe('acquis');
  });

  it('une revision ne remplace pas la derniere serie du test', () => {
    const lignes = [
      ...serie('s1', jour(0)),
      ligne('t1', 'respect-du-plan', 'revision.a', true, jour(3)),
    ];
    expect(derniereSerieDuTest(TEST, lignes).every((l) => l.seriesId === 's1')).toBe(true);
    expect(etats(lignes)['juger-sur-le-plan']).toBe('acquis');
  });

  it('les bornes du gain du moment : la derniere serie du test, jamais une revision, rien sans serie', () => {
    const lignes = [
      ...serie('s1', jour(0)),
      ...serie('s2', jour(1)),
      ligne('t1', 'respect-du-plan', 'revision.a', true, jour(3)),
    ];
    const s2 = derniereSerieDuTest(TEST, lignes);
    expect(s2.every((l) => l.seriesId === 's2')).toBe(true);
    expect(bornesDeLaDerniereSerie(TEST, lignes)).toEqual({ debut: s2[0]!.le, fin: s2.at(-1)!.le });
    expect(bornesDeLaDerniereSerie(TEST, lignes)!.fin.getTime()).toBeLessThan(jour(3).getTime());
    expect(bornesDeLaDerniereSerie(TEST, [])).toBeNull();
  });

  it('objectif d ecriture : texte non envoye, pas encore ; envoye, acquis', () => {
    const sans = new Set([...ECRITS].filter((c) => c !== cleEcrite(N('passe'), 'carte')));
    expect(etats(serie('s1', jour(0)), sans)['decider-seul']).toBe('pas-encore');
    expect(etats(serie('s1', jour(0)))['decider-seul']).toBe('acquis');
    expect(etats(serie('s1', jour(0)), sans)['juger-sur-le-plan']).toBe('acquis');
  });

  it('objectif d ecriture : la question avant ne compte pas, chacune des autres doit etre envoyee', () => {
    const reunion = OBJS.find((o) => o.id === N('rediger-sa-reunion-du-matin'))!;
    expect(reunion.questionsEcrites).toEqual([
      cleEcrite(N('ta-reunion'), 'carte'),
      cleEcrite(N('pour-trader-seul'), 'apres'),
    ]);
    const sansApres = new Set(
      [...ECRITS].filter((c) => c !== cleEcrite(N('pour-trader-seul'), 'apres')),
    );
    expect(etats(serie('s1', jour(0)), sansApres)['rediger-sa-reunion-du-matin']).toBe(
      'pas-encore',
    );
  });

  it('un rappel rate plus tard sur ses notions : pas encore ; reussi, reste acquis', () => {
    const test = serie('s1', jour(0));
    expect(
      etats([...test, ligne('v1', 'respect-du-plan', 'revision.a', false, jour(3))])[
        'juger-sur-le-plan'
      ],
    ).toBe('pas-encore');
    expect(
      etats([...test, ligne('v1', 'respect-du-plan', 'revision.a', true, jour(3))])[
        'juger-sur-le-plan'
      ],
    ).toBe('acquis');
  });
});

describe('controle du module, le rappel des objectifs acquis', () => {
  const ancre = { videoId: VIDEO, debutMs: 1000 };
  const item = (x: QuestionDuTest): ItemBanque => ({ ...x, ancre }) as unknown as ItemBanque;
  const QUESTIONS = [...TEST.map(item), item(q('v1', 'respect-du-plan'))];
  const TEST_M1 = [
    ligne('v1', 'respect-du-plan', 'video.1', true, jour(-1)),
    ...serie('s1', jour(0)),
  ];
  const dues = (lignes: readonly LigneRevision[], maintenant: Date, refus = false) => {
    const verdicts = verdictsDuControle({
      objectifs: OBJS,
      questionsDuTest: TEST,
      lignes,
      ecrits: ECRITS,
    });
    const controles = rappelsDuControle(OBJS, verdicts);
    return revisionsDues({ lignes, questions: QUESTIONS, maintenant, refus, controles });
  };

  it('au module 1, un objectif acquis au test fait revenir sa notion en rappel 7 jours apres', () => {
    // The adaptive calendar replays his answers of the day before the test and of the test itself: day 7.
    const de = (j: number) =>
      dues(TEST_M1, jour(j)).find((x) => x.notionId === N('respect-du-plan'));
    expect(de(6.9)).toBeUndefined();
    expect(de(7)).toMatchObject({ genre: 'rappel', itemId: 'v1' });
  });

  it('une notion juste au test revient aussi quand son objectif reste pas encore', () => {
    // The written answers not sent: « pas encore » whatever the test says. What he got right still comes back.
    const seule = serie('s1', jour(0)).filter((l) => l.notionId === N('reunion-du-matin'));
    const sansEcrits = verdictsDuControle({
      objectifs: OBJS,
      questionsDuTest: TEST,
      lignes: seule,
      ecrits: new Set(),
    });
    expect(sansEcrits.map((v) => v.etat)).not.toContain('acquis');
    const revient = (j: number) =>
      revisionsDues({ lignes: seule, questions: QUESTIONS, maintenant: jour(j), refus: false });
    expect(revient(1.9)).toEqual([]);
    expect(revient(3)).toMatchObject([{ notionId: N('reunion-du-matin'), genre: 'rappel' }]);
  });

  it('avant 2 jours, aucun rappel du controle', () => {
    expect(dues(TEST_M1, jour(1))).toEqual([]);
  });

  // Mutant ctrl-d2 survived the case above (another rule already holds a recall back on day 1): here only the calendar
  // decides.
  it('un rappel reussi au troisieme jour : aucun rappel du controle avant le dix-septieme, puis un', () => {
    // Every notion recalled right on day 3 (a review series, never a test series): only the calendar decides. Up to
    // day 17 the adaptive calendar has none due (right and sure on days 0 and 3) ; on day 17, the first ones. (Two reviews a
    // day at most: which notion comes back first is not this test's question.)
    const lignes = [
      ...TEST_M1,
      ...serie('revision.r', jour(3)),
      ligne('v1', 'respect-du-plan', 'revision.a', true, jour(3)),
    ];
    expect(dues(lignes, jour(16.9)).filter((x) => x.genre === 'rappel')).toEqual([]);
    expect(dues(lignes, jour(17)).filter((x) => x.genre === 'rappel').length).toBeGreaterThan(0);
  });

  it('un rappel rate : l objectif repasse pas encore et le point revient comme un point rate', () => {
    const lignes = [...TEST_M1, ligne('v1', 'respect-du-plan', 'revision.a', false, jour(3))];
    expect(etats(lignes)['juger-sur-le-plan']).toBe('pas-encore');
    expect(dues(lignes, jour(6)).find((x) => x.notionId === N('respect-du-plan'))?.genre).toBe(
      'faible',
    );
  });

  it('revisions arretees : aucun rappel du controle', () => {
    expect(dues(TEST_M1, jour(2), true)).toEqual([]);
  });
});

describe('controle du module, le contenu', () => {
  it('une carte a objectif inconnu rend le controle rouge', () => {
    const d = defautsDuContenu(M, [...CARTES, lecon('c-x', N('objectif-fictif'), [])], TEST);
    expect(d).toContainEqual({
      defaut: 'objectif-inconnu',
      carte: 'c-x',
      objectif: N('objectif-fictif'),
    });
  });

  it('un objectif porte sans question comptee du test rend le controle rouge', () => {
    const d = defautsDuContenu(M, CARTES, TEST);
    expect(d).toEqual([
      { defaut: 'objectif-sans-question-du-test', objectif: N('repondre-aux-cinq-questions') },
    ]);
  });

  it('un objectif d ecriture sans question libre rend le controle rouge', () => {
    const d = defautsDuContenu(M, [lecon('c-d', N('decider-seul'), [])], TEST);
    expect(d).toEqual([
      { defaut: 'objectif-ecrit-sans-question-libre', objectif: N('decider-seul') },
    ]);
  });

  it('les cartes du module 1 avec une question du test par objectif : vert', () => {
    const cartes = [...CARTES, lecon('c-placement', N('distinguer-trading-et-placement'), [])];
    const test = [...TEST, q('t7', 'cinq-questions'), q('t8', 'investissement-confie-au-temps')];
    expect(defautsDuContenu(M, cartes, test)).toEqual([]);
  });

  it('les objectifs portes montrent le texte du membre, jamais le texte de conception', () => {
    for (const p of objectifsPortes(M, CARTES)) {
      const o = OBJECTIFS.find((x) => x.id === p.id)!;
      expect(p.contenu).toBe(o.texte);
      expect(p.contenu).not.toBe(o.contenu);
    }
    expect(OBJS.map((o) => o.texte)).toEqual(
      OBJS.map((o) => OBJECTIFS.find((x) => x.id === o.id)!.texte),
    );
  });

  it('mesure du cours : les mots et les questions libres des cartes servies du module', () => {
    expect(mesureDuCours(M, CARTES)).toEqual({ mots: 5 + 1 + 2 + 1 + 1 + 2, questionsLibres: 5 });
  });

  it('mesure du cours : un graphique compte sa legende, jamais ses prix ni ses reperes', () => {
    const texte = '@bougies 1,4,1,3 3,5,2,2\nRegarde la fin.\n  @zone 1 5 2 golden zone';
    const cartes = [lecon('c-graphique', N('decider-seul'), [bloc('graphique', texte)])];
    expect(mesureDuCours(M, cartes)).toEqual({ mots: 3, questionsLibres: 0 });
  });

  it('une carte en scene compte les mots de ses moments, jamais les donnees de sa scene', () => {
    const cartes = [
      lecon('c-scene', N('juger-sur-le-plan'), [
        bloc('scene', 'Une image fictive.\n@donnees { "etats": { "un": {} } }', {
          acteur: 'lumieres',
        }),
        bloc('moment', '# Un titre\n@suite Continuer', { id: 'un' }),
      ]),
    ];
    expect(mesureDuCours(M, cartes)).toEqual({ mots: 3, questionsLibres: 0 });
  });
});

describe('duree estimee du module', () => {
  const principale = moduleParcours(M).videos.find((v) => v.role === 'principale')!;
  const fictif = (videos: ModuleParcours['videos']): ModuleParcours => ({
    ...moduleParcours(M),
    videos,
  });
  const AVEC_SATELLITE = fictif([
    { ...principale, dureeSec: 1132 },
    { ...principale, vimeoId: '999999999', role: 'satellite', dureeSec: 600 },
  ] as ModuleParcours['videos']);

  it('la video principale, la lecture, les questions, arrondies aux 5 minutes du dessus', () => {
    const mesure = { mots: 2720, questionsAChoix: 65, questionsLibres: 11 };
    // 1132 + 816 + 1950 + 11 x 360 = 7858 s, rounded up to 8100 s: 2 h 15.
    expect(dureeEstimeeSec(AVEC_SATELLITE, mesure)).toBe(8100);
    expect(ligneDureeEstimee(AVEC_SATELLITE, mesure)).toBe(
      COPY['module.duree-estimee'].replace('{duree}', '2 h 15'),
    );
  });

  it('une duree exacte au pas de 5 minutes reste la meme', () => {
    const m = fictif([{ ...principale, dureeSec: 600 }] as ModuleParcours['videos']);
    expect(dureeEstimeeSec(m, { mots: 0, questionsAChoix: 0, questionsLibres: 0 })).toBe(600);
  });

  it('un compte invalide ou rien a compter : aucune ligne', () => {
    expect(
      dureeEstimeeSec(AVEC_SATELLITE, { mots: -1, questionsAChoix: 0, questionsLibres: 0 }),
    ).toBeNull();
    expect(
      dureeEstimeeSec(AVEC_SATELLITE, { mots: Number.NaN, questionsAChoix: 0, questionsLibres: 0 }),
    ).toBeNull();
    expect(
      dureeEstimeeSec(AVEC_SATELLITE, { mots: 1.5, questionsAChoix: 0, questionsLibres: 0 }),
    ).toBeNull();
    expect(
      ligneDureeEstimee(fictif([]), { mots: 0, questionsAChoix: 0, questionsLibres: 0 }),
    ).toBeNull();
  });
});
