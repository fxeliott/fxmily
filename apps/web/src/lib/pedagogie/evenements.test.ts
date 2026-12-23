import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { etatNotion, type Tentative } from './etats';
import {
  CLE_ENTREE,
  cleCarte,
  cleVideo,
  clesDuParcours,
  EVENT_KINDS,
  EvenementSchema,
  OBJECTIF_ID_MAX,
  ObjectifIdSchema,
  tentativeDepuisLigne,
  UNIT_KEY_MAX,
  UNIT_KINDS,
  UnitKeySchema,
  UNLOCK_SOURCES,
  type LigneTentative,
} from './evenements';
import { CARTE_NOM_MAX } from './lecon/schema';
import { OBJECTIFS } from './objectifs';
import { MODULES, PARCOURS } from './parcours';

/** Values of one enum of the Prisma schema, read as text (the house pattern of export.test.ts). */
function valeursEnum(nom: string): string[] {
  const schema = readFileSync(
    fileURLToPath(new URL('../../../prisma/schema.prisma', import.meta.url)),
    'utf8',
  ).replace(/\r\n/g, '\n');
  const bloc = new RegExp(`^enum ${nom} \\{\\n([\\s\\S]*?)^\\}`, 'm').exec(schema);
  if (!bloc) throw new Error(`enum ${nom} absent de schema.prisma`);
  return bloc[1]!
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, '').trim())
    .filter((l) => l && !l.startsWith('@@'))
    .map((l) => l.split(/\s+/)[0]!);
}

const UUID = '0b6f4c2e-8f1a-4d3b-9c5e-2a7d1e4f6b80';
const QUAND = '2026-01-05T09:00:00+01:00';

// One gesture of each exercise, as its card sends it (fictive values).
const SIMULATEUR = {
  exercice: 'simulateur-risque',
  reglage: 'serie',
  dimensionnement: 'fixe',
  risque: 2.5,
  graine: 123456789,
  prediction: 7,
  version: 1,
} as const;
const VINGT = { exercice: 'vingt-avenirs', prediction: 'stop', version: 1 } as const;
const CASES = {
  exercice: 'quatre-cases',
  gagnant: 'Decision fictive A',
  perdant: null,
  version: 1,
} as const;
const NON = { exercice: 'dire-non', situation: 20, choix: 'passe', version: 1 } as const;
/** A moment of a card in scene, and a sheet: names, ranks and keys, never a text. */
const SCENE = {
  exercice: 'scene',
  moment: 'combien',
  valeurs: { combien: 40 },
  version: 1,
} as const;
const FICHE = {
  exercice: 'fiche',
  fiche: 'trade',
  sujet: 'perdant',
  moment: null,
  valeurs: { plan: 'oui' },
  version: 1,
} as const;

describe('evenements', () => {
  it('les valeurs de LearningUnitKind egalent TYPES_ETAPE', () => {
    expect(valeursEnum('LearningUnitKind')).toEqual(UNIT_KINDS);
  });

  it('les valeurs de UnlockSource egalent PREUVES', () => {
    expect(valeursEnum('UnlockSource')).toEqual(UNLOCK_SOURCES);
  });

  it('les valeurs de LearningEventKind egalent les genres du contrat', () => {
    expect(valeursEnum('LearningEventKind')).toEqual([...EVENT_KINDS]);
    const genres = EvenementSchema.options.map((o) => o.shape.kind.value);
    expect(genres).toEqual([...EVENT_KINDS]);
  });

  it('l accord du compte de test est un genre du journal, sous une seule cle, avec sa seule version', async () => {
    const { CLE_ACCORD } = await import('./evenements');
    expect(EVENT_KINDS).toContain('accord_testeur');
    const accord = {
      kind: 'accord_testeur',
      eventKey: CLE_ACCORD,
      occurredAt: '2026-11-11T10:00:00.000Z',
      payload: { version: 1 },
    };
    expect(EvenementSchema.safeParse(accord).success).toBe(true);
    // One key for every consent: the base's unique (member, key) keeps one row, whatever the clicks.
    expect(
      EvenementSchema.safeParse({ ...accord, eventKey: '9b2f4c1e-7d3a-4f5b-8e6c-1a2b3c4d5e6f' })
        .success,
    ).toBe(false);
    expect(
      EvenementSchema.safeParse({ ...accord, payload: { version: 1, texte: 'x' } }).success,
    ).toBe(false);
    expect(EvenementSchema.safeParse({ ...accord, unitKey: CLE_ENTREE }).success).toBe(false);
  });

  it('chaque cle du parcours et chaque objectif tiennent dans leur colonne et passent le contrat', () => {
    const cles = clesDuParcours();
    expect(cles.length).toBeGreaterThan(0);
    expect(new Set(cles).size).toBe(cles.length);
    for (const c of cles) expect(UnitKeySchema.safeParse(c).success, c).toBe(true);
    expect(Math.max(...cles.map((c) => c.length))).toBeLessThanOrEqual(UNIT_KEY_MAX);
    const ids = OBJECTIFS.map((o) => o.id);
    for (const id of ids) expect(ObjectifIdSchema.safeParse(id).success, id).toBe(true);
    expect(Math.max(...ids.map((id) => id.length))).toBeLessThanOrEqual(OBJECTIF_ID_MAX);
  });

  it('une cle a un caractere de trop est refusee (temoin a 65, R l.479)', () => {
    const tete = 'analyse-technique-et-gestion.';
    const longue = tete + 'x'.repeat(UNIT_KEY_MAX + 1 - tete.length);
    expect(longue).toHaveLength(65);
    expect(UnitKeySchema.safeParse(longue).success).toBe(false);
  });

  it('une cle ou un objectif que le parcours ne produit pas sont refuses', () => {
    // prop-firms has a single video: its rank 2 names nothing (a pattern accepted it).
    expect(UnitKeySchema.safeParse('prop-firms.video.2').success).toBe(false);
    expect(UnitKeySchema.safeParse('independance-education.video.0').success).toBe(false);
    expect(UnitKeySchema.safeParse('independance-education.1000000001').success).toBe(false);
    expect(ObjectifIdSchema.safeParse('prop-firms.objectif-fictif').success).toBe(false);
  });

  /**
   * The ranks known so far, written by hand: a stored key `<module>.video.<rang>`
   * must keep naming the same video. The key stays the rank, never the Vimeo id (R l.479): the order
   * of a module's videos only grows.
   */
  const RANGS_CONNUS: Readonly<Record<string, string>> = {
    'independance-education.video.1': '1224381885',
    'parametres-tradingview.video.1': '1224254123',
    'prop-firms.video.1': '1136399814',
    'comprehension-de-marche.video.1': '1224034094',
    'comprehension-de-marche.video.2': '1217738742',
    'comprehension-de-marche.video.3': '1224410356',
    'analyse-technique-et-gestion.video.1': '1215237065',
    'analyse-technique-et-gestion.video.2': '1215237066',
    'analyse-technique-et-gestion.video.3': '1224412609',
    'analyse-technique-et-gestion.video.4': '1215581743',
  };
  /** The table of today, read in the route: one key per video, the number written on it. */
  const rangsActuels = (): Record<string, string> =>
    Object.fromEntries(
      PARCOURS.flatMap((m) => m.videos.map((v) => [cleVideo(m.id, v), v.vimeoId])),
    );
  /**
   * What breaks the append-only order: a known key missing or naming another video ; a key whose rank
   * does not follow the ranks of its module (a new video enters at the rank after the last one).
   */
  function ecartsDeRangs(
    connus: Readonly<Record<string, string>>,
    actuels: Readonly<Record<string, string>>,
  ): string[] {
    const ecarts: string[] = [];
    for (const [cle, id] of Object.entries(connus))
      if (actuels[cle] !== id) ecarts.push(`connue changee ou retiree : ${cle}`);
    const rangs = new Map<string, number[]>();
    for (const cle of Object.keys(actuels)) {
      const [module, , rang] = cle.split('.');
      rangs.set(module!, [...(rangs.get(module!) ?? []), Number(rang)]);
    }
    for (const [module, liste] of rangs)
      [...liste]
        .sort((a, b) => a - b)
        .forEach((r, i) => {
          if (r !== i + 1) ecarts.push(`rang hors de la suite : ${module}.video.${r}`);
        });
    return ecarts;
  }
  const sansCle = (table: Readonly<Record<string, string>>, cle: string) =>
    Object.fromEntries(Object.entries(table).filter(([k]) => k !== cle));

  it("l'ordre des videos est en ajout seul", () => {
    expect(ecartsDeRangs(RANGS_CONNUS, rangsActuels())).toEqual([]);
  });

  // The key is the number written on the video, never its place in the list.
  it('deux videos d un module n ont jamais le meme numero', () => {
    for (const m of PARCOURS) {
      const numeros = m.videos.map((v) => v.cle);
      expect(new Set(numeros).size, m.id).toBe(numeros.length);
      for (const n of numeros) expect(Number.isInteger(n) && n > 0, `${m.id} ${n}`).toBe(true);
    }
  });

  it('une video se trouve par le numero ecrit sur elle, jamais par son rang', async () => {
    const { videoDeCle } = await import('./evenements');
    const m = PARCOURS[0]!.id;
    // Fictive: a remade video listed first under the next number, the old one after it under its own.
    const refaite = { cle: 2, nom: 'refaite' };
    const ancienne = { cle: 1, nom: 'ancienne' };
    expect(videoDeCle(m, [refaite, ancienne], `${m}.video.1`)).toBe(ancienne);
    expect(videoDeCle(m, [refaite, ancienne], `${m}.video.2`)).toBe(refaite);
    expect(videoDeCle(m, [refaite, ancienne], `${m}.video.3`)).toBeUndefined();
    expect(cleVideo(m, refaite)).toBe(`${m}.video.2`);
  });

  it('l instantane des rangs refuse une ligne changee', () => {
    const autre = RANGS_CONNUS['parametres-tradingview.video.1']!;
    const changee = { ...RANGS_CONNUS, 'independance-education.video.1': autre };
    expect(ecartsDeRangs(RANGS_CONNUS, changee)).toEqual([
      'connue changee ou retiree : independance-education.video.1',
    ]);
  });

  it('l instantane des rangs refuse une ligne retiree', () => {
    const cle = 'analyse-technique-et-gestion.video.4';
    expect(ecartsDeRangs(RANGS_CONNUS, sansCle(RANGS_CONNUS, cle))).toEqual([
      `connue changee ou retiree : ${cle}`,
    ]);
  });

  it('l instantane des rangs accepte une video neuve au rang qui suit le dernier de son module', () => {
    // Only the place is judged: the id of the new video is any of the known ones.
    const neuve = RANGS_CONNUS['prop-firms.video.1']!;
    const ajout = {
      ...RANGS_CONNUS,
      'prop-firms.video.2': neuve,
      'gestion-du-risque.video.1': neuve,
    };
    expect(ecartsDeRangs(RANGS_CONNUS, ajout)).toEqual([]);
  });

  it('l instantane des rangs refuse une video neuve hors du rang suivant', () => {
    const neuve = RANGS_CONNUS['prop-firms.video.1']!;
    expect(ecartsDeRangs(RANGS_CONNUS, { ...RANGS_CONNUS, 'prop-firms.video.3': neuve })).toEqual([
      'rang hors de la suite : prop-firms.video.3',
    ]);
  });

  it('un genre ou une cle inconnus sont refuses', () => {
    const ok = {
      kind: 'unite_deverrouillee',
      eventKey: UUID,
      occurredAt: QUAND,
      unitKey: CLE_ENTREE,
      payload: { source: 'premiere-visite' },
    };
    expect(EvenementSchema.safeParse(ok).success).toBe(true);
    expect(EvenementSchema.safeParse({ ...ok, kind: 'score' }).success).toBe(false);
    expect(EvenementSchema.safeParse({ ...ok, note: 3 }).success).toBe(false);
    expect(
      EvenementSchema.safeParse({ ...ok, payload: { source: 'premiere-visite', resultR: 2 } })
        .success,
    ).toBe(false);
    expect(EvenementSchema.safeParse({ ...ok, eventKey: 'cle-maison' }).success).toBe(false);
  });

  // The journal stores ONE unlock, the entry seen, written by the
  // server at the gesture « Commencer » ; every other unlock is computed at read time, never stored.
  it('le seul deverrouillage stocke est l entree vue : premiere-visite sur la premiere etape (L1b, 2)', () => {
    expect(CLE_ENTREE).toBe('independance-education.video');
    const entree = {
      kind: 'unite_deverrouillee',
      eventKey: UUID,
      occurredAt: QUAND,
      unitKey: CLE_ENTREE,
      payload: { source: 'premiere-visite' },
    };
    expect(EvenementSchema.safeParse(entree).success).toBe(true);
    for (const source of UNLOCK_SOURCES.map((s) => s.replaceAll('_', '-')).filter(
      (s) => s !== 'premiere-visite',
    ))
      expect(EvenementSchema.safeParse({ ...entree, payload: { source } }).success, source).toBe(
        false,
      );
    expect(EvenementSchema.safeParse({ ...entree, unitKey: 'prop-firms.carte' }).success).toBe(
      false,
    );
  });

  it('la cle d une carte batie par le serveur passe, bornee par la colonne (L1b, 2)', () => {
    const fin = (unitKey: string) => ({
      kind: 'unite_completee',
      eventKey: UUID,
      occurredAt: QUAND,
      unitKey,
      payload: {},
    });
    const cle = cleCarte('independance-education', 'carte-fictive');
    expect(cle).toBe('independance-education.carte.carte-fictive');
    expect(EvenementSchema.safeParse(fin(cle)).success).toBe(true);
    // Review of block 1, 8: computed, never typed. The longest module of MODULES with a card name of
    // CARTE_NOM_MAX (the bound checked at load) fits the column, or a served card would be refused at
    // the write of its production ; one character more than the column is refused.
    const plusLong = [...MODULES].sort((a, b) => b.length - a.length)[0]!;
    const pleine = cleCarte(plusLong, 'x'.repeat(CARTE_NOM_MAX));
    expect(pleine.length).toBeLessThanOrEqual(UNIT_KEY_MAX);
    expect(EvenementSchema.safeParse(fin(pleine)).success).toBe(true);
    const trop = cleCarte(plusLong, 'x'.repeat(UNIT_KEY_MAX + 1 - cleCarte(plusLong, '').length));
    expect(trop).toHaveLength(UNIT_KEY_MAX + 1);
    expect(EvenementSchema.safeParse(fin(trop)).success).toBe(false);
    expect(EvenementSchema.safeParse(fin('module-fictif.carte.carte-fictive')).success).toBe(false);
    expect(EvenementSchema.safeParse(fin('independance-education.carte.')).success).toBe(false);
    expect(EvenementSchema.safeParse(fin('independance-education.carte.Carte')).success).toBe(
      false,
    );
    // A card key is never a declared-watched video.
    expect(EvenementSchema.safeParse({ ...fin(cle), kind: 'video_declaree_vue' }).success).toBe(
      false,
    );
  });

  // Strictness was proven for one kind only ; `rappel` is built by
  // `.extend` from `auto_evaluation`, and an extension that lost strictness would have passed unseen.
  const RIGUEUR = [
    ['unite_deverrouillee', 'independance-education.video', { source: 'premiere-visite' }],
    ['unite_completee', 'prop-firms.carte', {}],
    ['video_declaree_vue', 'prop-firms.video.1', {}],
    [
      'auto_evaluation',
      undefined,
      {
        objectifId: 'prop-firms.calculer-la-marge-journaliere',
        reponse: 'pas-encore',
        contexte: 'chaud',
        version: 1,
      },
    ],
    [
      'rappel',
      undefined,
      {
        objectifId: 'prop-firms.calculer-la-marge-journaliere',
        reponse: 'pas-encore',
        contexte: 'froid',
        version: 1,
      },
    ],
    ['preference_modifiee', undefined, { champ: 'toutAfficher', valeur: true }],
    ['preference_modifiee', undefined, { champ: 'refusSuivi', valeur: true }],
    ['exercice_joue', 'prop-firms.carte.carte-fictive', SIMULATEUR],
    ['exercice_joue', 'prop-firms.carte.carte-fictive', VINGT],
    ['exercice_joue', 'prop-firms.carte.carte-fictive', CASES],
    ['exercice_joue', 'prop-firms.carte.carte-fictive', SCENE],
    ['exercice_joue', 'prop-firms.carte.carte-fictive', FICHE],
    ['exercice_joue', 'fiche.visite', FICHE],
    ['exercice_joue', 'fiche.compte-rendu.analyse-technique-et-gestion', FICHE],
  ] as const;
  const valide = (kind: string, unitKey: string | undefined, payload: object) => ({
    kind,
    eventKey: UUID,
    occurredAt: QUAND,
    ...(unitKey ? { unitKey } : {}),
    payload,
  });

  // Review of block 1, 7: the client's content hash is refused for EVERY kind, on the same table.
  it.each(RIGUEUR)(
    '%s : une empreinte de contenu venue du client est refusee (L1b, 2)',
    (kind, unitKey, payload) => {
      const ok = valide(kind, unitKey, payload);
      expect(EvenementSchema.safeParse(ok).success).toBe(true);
      expect(EvenementSchema.safeParse({ ...ok, contentHash: 'a'.repeat(64) }).success).toBe(false);
    },
  );

  it.each(RIGUEUR)('%s : une cle en trop dans la charge est refusee', (kind, unitKey, payload) => {
    const ok = valide(kind, unitKey, payload);
    expect(EvenementSchema.safeParse(ok).success).toBe(true);
    expect(EvenementSchema.safeParse({ ...ok, payload: { ...payload, intrus: 1 } }).success).toBe(
      false,
    );
    expect(EvenementSchema.safeParse({ ...ok, intrus: 1 }).success).toBe(false);
  });

  it('une heure client invalide ou une carte declaree vue sont refusees', () => {
    const vue = {
      kind: 'video_declaree_vue',
      eventKey: UUID,
      occurredAt: QUAND,
      unitKey: 'prop-firms.video.1',
      payload: {},
    };
    expect(EvenementSchema.safeParse(vue).success).toBe(true);
    expect(EvenementSchema.safeParse({ ...vue, occurredAt: '27/09/2026' }).success).toBe(false);
    const sansHeure: Record<string, unknown> = { ...vue };
    delete sansHeure.occurredAt;
    expect(EvenementSchema.safeParse(sansHeure).success).toBe(false);
    expect(EvenementSchema.safeParse({ ...vue, unitKey: 'prop-firms.carte' }).success).toBe(false);
  });

  // What an exercise keeps is what the member set and predicted, inside the bounds his screen gives him.
  it('un geste d exercice : sur une carte seulement, dans ses bornes, et rien d autre que ses champs', () => {
    const geste = (payload: object, unitKey = 'prop-firms.carte.carte-fictive') =>
      EvenementSchema.safeParse({
        kind: 'exercice_joue',
        eventKey: UUID,
        occurredAt: QUAND,
        unitKey,
        payload,
      }).success;
    for (const p of [SIMULATEUR, VINGT, CASES, NON]) expect(geste(p), p.exercice).toBe(true);
    // The bounds of the screen: 0.1 to 25 percent, a prediction among the 200 trades or none, both sizings.
    expect(geste({ ...SIMULATEUR, risque: 0.1, prediction: null, reglage: 'double' })).toBe(true);
    expect(geste({ ...SIMULATEUR, risque: 25, prediction: 200 })).toBe(true);
    expect(geste({ ...SIMULATEUR, dimensionnement: 'double-apres-perte' })).toBe(true);
    for (const faux of [
      { risque: 0.09 },
      { risque: 25.1 },
      { risque: '2' },
      { prediction: 201 },
      { prediction: -1 },
      { prediction: 1.5 },
      { graine: -1 },
      { graine: 1.5 },
      { reglage: 'triple' },
      { dimensionnement: 'martingale' },
      { version: 2 },
    ])
      expect(geste({ ...SIMULATEUR, ...faux }), JSON.stringify(faux)).toBe(false);
    expect(geste({ ...VINGT, prediction: 'objectif' })).toBe(true);
    expect(geste({ ...VINGT, prediction: 'les deux' })).toBe(false);
    expect(geste({ ...CASES, gagnant: null, perdant: 'Decision fictive B' })).toBe(true);
    expect(geste({ ...CASES, gagnant: '' })).toBe(false);
    expect(geste({ ...CASES, gagnant: 'x'.repeat(121) })).toBe(false);
    expect(geste({ ...CASES, exercice: 'exercice-inconnu' })).toBe(false);
    expect(geste({ ...NON, situation: 21 })).toBe(false);
    expect(geste({ ...NON, choix: 'juste' })).toBe(false);
    expect(geste({ ...NON, juste: true })).toBe(false);
    // A name, a rank, a key: no sentence of his passes by here, and a send that says nothing is not one.
    expect(geste({ ...SCENE, valeurs: { a: 'cle-x', b: [0, 2], c: ['plan', 'risque'] } })).toBe(
      true,
    );
    for (const valeurs of [
      {},
      { combien: 'Une phrase de lui.' },
      { combien: 'x'.repeat(41) },
      { 'Un nom': 1 },
      { combien: { de: 1 } },
      { combien: null },
      { combien: Array.from({ length: 41 }, () => 1) },
    ]) {
      expect(geste({ ...SCENE, valeurs }), JSON.stringify(valeurs)).toBe(false);
      expect(geste({ ...FICHE, valeurs }), JSON.stringify(valeurs)).toBe(false);
    }
    expect(geste({ ...SCENE, juste: true })).toBe(false);
    // Outside a card, a sheet and nothing else, at a place that exists.
    expect(geste(FICHE, 'fiche.visite')).toBe(true);
    expect(geste(SCENE, 'fiche.visite')).toBe(false);
    expect(geste(VINGT, 'fiche.visite')).toBe(false);
    expect(geste(FICHE, 'fiche.fin')).toBe(false);
    expect(geste(FICHE, 'fiche.fin.module-inconnu')).toBe(false);
    expect(geste(FICHE, 'pratique')).toBe(false);
    // Never on a step nor on a video: an exercise lives in a card.
    expect(geste(VINGT, 'prop-firms.carte')).toBe(false);
    expect(geste(VINGT, 'prop-firms.video.1')).toBe(false);
    const sansCle = EvenementSchema.safeParse({
      kind: 'exercice_joue',
      eventKey: UUID,
      occurredAt: QUAND,
      payload: VINGT,
    });
    expect(sansCle.success).toBe(false);
  });

  it('une auto-evaluation hors AUTO_EVALUATION ou un rappel a chaud sont refuses', () => {
    const auto = {
      kind: 'auto_evaluation',
      eventKey: UUID,
      occurredAt: QUAND,
      payload: {
        objectifId: 'prop-firms.calculer-la-marge-journaliere',
        reponse: 'pas-encore',
        contexte: 'chaud',
        version: 1,
      },
    };
    expect(EvenementSchema.safeParse(auto).success).toBe(true);
    expect(
      EvenementSchema.safeParse({ ...auto, payload: { ...auto.payload, reponse: 'bof' } }).success,
    ).toBe(false);
    expect(EvenementSchema.safeParse({ ...auto, kind: 'rappel' }).success).toBe(false);
    expect(
      EvenementSchema.safeParse({
        ...auto,
        kind: 'rappel',
        payload: { ...auto.payload, contexte: 'froid' },
      }).success,
    ).toBe(true);
  });

  it('une ligne de tentative se lit comme la Tentative de etats.ts', () => {
    const jour = (n: number) => new Date(Date.UTC(2026, 0, 5 + n, 9));
    const lignes: LigneTentative[] = [0, 1, 2, 3].map((i) => ({
      itemId: `item-${i}`,
      reussie: i > 0,
      binaire: false,
      contexteNeuf: true,
      ordre: i,
      answeredAt: jour(i),
    }));
    const attendues: Tentative[] = lignes.map((l) => ({
      itemId: l.itemId,
      reussie: l.reussie,
      binaire: l.binaire,
      contexteNeuf: l.contexteNeuf,
      le: l.answeredAt,
      ordre: l.ordre,
    }));
    const lues = lignes.map(tentativeDepuisLigne);
    expect(lues).toEqual(attendues);
    expect(etatNotion(lues)).toBe(etatNotion(attendues));
    expect(Object.keys(lues[0]!).sort()).toEqual(
      ['binaire', 'contexteNeuf', 'itemId', 'le', 'ordre', 'reussie'].sort(),
    );
  });
});
