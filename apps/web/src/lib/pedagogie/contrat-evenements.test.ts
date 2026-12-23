import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

import { CHAMPS_PEDAGOGIE } from '@/lib/account/export';

import { EVENT_KINDS } from './evenements';
import { faitsDepuisJournal, lireCleEtape, ouEnEst, type FaitsMembre } from './faits';

/**
 * The witness `contrat-evenements.json`, append only. One fictive line
 * per kind and per key form, with what each reader makes of it. Its writing side is checked by
 * `formation-actions.test.ts` (each line rebuilt by its action, every writer replayed against the
 * line of its form, one line per form) ; here, its reading side and its append-only rule. Fictive
 * values only.
 */
type LigneTemoin = {
  readonly id: string;
  readonly ecrivain: string | null;
  readonly envoi: Record<string, unknown>;
  readonly ecrite: Record<string, unknown> & { kind: string; unitKey: string | null };
  readonly recordedAt: string;
  readonly maintenant: string;
  readonly exporte: readonly string[];
  readonly faitsDepuisCles: unknown;
  readonly ouEnEst: unknown;
  readonly lireCleEtape: unknown;
};
const TEMOIN = JSON.parse(
  readFileSync(fileURLToPath(new URL('./contrat-evenements.json', import.meta.url)), 'utf8'),
) as { readonly versionDesLignes: number; readonly lignes: readonly LigneTemoin[] };
const LIGNES = TEMOIN.lignes;
const PAR_LIGNE = LIGNES.map((l): [string, LigneTemoin] => [l.id, l]);

/**
 * The fields the witness knows (a field renamed or removed turns this test red): of the
 * stored form, what is sent and the row written, and of each reader's output. A known field renamed or removed turns
 * red ; a field added (a new column of `ligne()`, the field L4 will give `ouEnEst` to resume the right video) does not.
 */
const CONNUS = {
  envoi: ['kind', 'eventKey', 'occurredAt', 'unitKey', 'payload'],
  ecrite: [
    'userId',
    'eventKey',
    'kind',
    'unitKey',
    'objectifId',
    'payload',
    'contentHash',
    'occurredAt',
  ],
  faitsDepuisCles: ['actes', 'comptesRendusDeposes', 'entreeVue', 'sousUnites'],
  ouEnEst: ['entreeVue', 'entreeLe', 'module', 'etape', 'carte', 'palier', 'retour'],
  lireCleEtape: ['module', 'type'],
} as const;
const LECTEURS = ['faitsDepuisCles', 'ouEnEst', 'lireCleEtape'] as const;
type Lecteur = (typeof LECTEURS)[number];

/** `o` on these fields only, in this order: a field it lacks reads `undefined`. */
const projete = (o: unknown, champs: readonly string[]) =>
  Object.fromEntries(champs.map((k) => [k, (o as Record<string, unknown>)[k]]));
/** `o` without the field `k`, or with it renamed: the two changes that turn it red. */
const sans = (o: object, k: string) =>
  Object.fromEntries(Object.entries(o).filter(([c]) => c !== k));
const renomme = (o: object, k: string) => ({
  ...sans(o, k),
  [`${k}Renomme`]: (o as Record<string, unknown>)[k],
});
/** The line with one part replaced: a change simulated here, never written to the witness. */
const avec = (l: LigneTemoin, partie: string, valeur: unknown) =>
  ({ ...l, [partie]: valeur }) as LigneTemoin;

/**
 * The stored form of a line, immutable once in base: its writer,
 * what is sent and the row written, each on its known fields. The readers' outputs are not in it:
 * they are judged by projection, so a field added to a reader asks no reseal.
 */
const formeStockee = (l: LigneTemoin) => ({
  ecrivain: l.ecrivain,
  envoi: projete(l.envoi, CONNUS.envoi),
  ecrite: projete(l.ecrite, CONNUS.ecrite),
});
const empreinte = (l: LigneTemoin) =>
  createHash('sha256')
    .update(JSON.stringify(formeStockee(l)))
    .digest('hex');
/**
 * The witness as frozen: the sha256 of each line's stored form (`empreinte`), in order. A line removed, or a known
 * field of its stored form changed, turns red ; a line added after the last one is accepted. The witness froze with
 * the first version of the log: the line `etape` has its step written under a key derived from the key received, and
 * the eight first lines were resealed, unchanged, when the fingerprint left the readers' outputs for the stored form
 * alone. Each later kind is sealed with the change that adds it, never after: added without its fingerprint, its line
 * could change with the contract and stay green. They are the ninth, `exercice` (a gesture of an exercise), the tenth,
 * `accord_testeur` (the consent of a test account), the eleventh, `preference_modifiee_suivi` (the refusal of the
 * tracking, a stored form of its own, written by the action of the first refusal, whose line stays as it was), the
 * twelfth, `erreur_expliquee` (the reason of one wrong answer, one per attempt, written by `expliquerErreurAction`)
 * the thirteenth, `preference_modifiee_suivi_mots` (the choice of the tracking with the version of the words
 * shown, written by the same action ; the eleventh stays as it was, marked `formeRemplacee`), the fourteenth,
 * `exercice_pratique` (a play of the practice on a real market, under its one key `pratique`), and the last three,
 * `exercice_scene` (a moment of a card in scene), `exercice_fiche` (a sheet, by the keys of its answers) and
 * `exercice_fiche_de_carte` (the same, from a card: sent by its ranks, written by its keys).
 */
const EMPREINTES = [
  '21c8284c8e0e16c7fd28adeb1670d7e584677d13e6e3030c36b89a24a71dd8cd',
  'cd32d50e63cb7de683ca1946d10601d13a23aef1ee6cbd902f5a807228ba9a89',
  '3f644bdd80d64c15883634a62c89bf93fab4ea467bf7d584c3a9be43f482b11a',
  '8c8139698d1dd8f1cdc5bb37875da79b1a458f7f2431e00153bdbe2edcae4d19',
  '3beec3cfb279d8d758691edb07eef664582aa1b33a97ef23bc1c66dcbcf16e67',
  '3f8f2eb2feb17ed80a272bbac7be0ec662e14c2ebcc8a8fce98fde0a1e1ad11d',
  'ad623f11e8291de316120372324b0355b465312a2b7ed2cb809a4e7a8eb20579',
  '3ec20a5483d851d80b14ba2c425c005a8ddfa08db3e5cab8fb171f03ed039ca5',
  '421dc411045ca26c4e0ce2ef0dce026e625dff6bfc7e20ab1f007c3e4d2eac2a',
  '360f67eaf904b9bf1982573afd76f13010eade6b8542d948cf74867a13666e73',
  '5d48fc2c65175d73314d3d8846f39073b96a7e69b605a2a8332fbc5535e80066',
  'b11633c93736e1fe92ffa74ac44b69cb6e4e7f0e898ec85d9869e66fa417db97',
  '2c5fec09af538ee1b9b5467472eec954d3644ff4fb6e6e5f76ad845ff495ef35',
  'd8ba9f4d2faad1b4de5badfca1c0dce4df68b33b00a55264e062bdf002e0d652',
  'd99853f897b993d604aa23a967b73a5b05cf243f636a5019196b32f17b3ead2d',
  '555c74c10ecfddb38b5cea7e20c9928f8084ad30cdfa9f1fb16a23be402b8d6c',
  'c9e7e43fdacbfa720013f1b824354deb13ca03bed44fee6dafae7918a50d8876',
];

/** A value as the witness spells it: a Date becomes `{ $date }`. */
const enTemoin = (o: object) =>
  Object.fromEntries(
    Object.entries(o).map(([k, v]) => [k, v instanceof Date ? { $date: v.toISOString() } : v]),
  );
/** The facts as the witness spells them: sets as sorted lists. */
const faitsEnTemoin = (f: FaitsMembre) => ({
  actes: Object.fromEntries(
    Object.entries(f.actes).map(([m, a]) => [
      m,
      { soumis: [...a.soumis].sort(), videoValidee: a.videoValidee },
    ]),
  ),
  comptesRendusDeposes: f.comptesRendusDeposes,
  entreeVue: f.entreeVue,
  sousUnites: [...f.sousUnites].sort(),
});
/** What each reader makes of a line's row, grouped as the journal holds it, spelled as the witness. */
const lectures = (l: LigneTemoin): Record<Lecteur, unknown> => {
  const le = new Date(l.recordedAt);
  const journal = [{ kind: l.ecrite.kind, unitKey: l.ecrite.unitKey, premier: le, dernier: le }];
  const lu = { journal, derniereReponse: null, derniereTentative: null };
  return {
    faitsDepuisCles: faitsEnTemoin(faitsDepuisJournal(journal)),
    ouEnEst: enTemoin(ouEnEst(lu, new Date(l.maintenant))),
    lireCleEtape: lireCleEtape(l.ecrite.unitKey),
  };
};
/**
 * A reader's output against the witness, by projection on the fields the witness writes, as
 * `faitsEnTemoin` already did for the facts: each comes back equal, and the witness writes every known field, so
 * rewriting it never hides a rename ; a field the reader adds is not judged. A null on either side is compared whole.
 */
function jugerSortie(sortie: unknown, attendu: unknown, connus: readonly string[]) {
  if (sortie === null || attendu === null || typeof attendu !== 'object') {
    expect(sortie).toStrictEqual(attendu);
    return;
  }
  const champs = Object.keys(attendu);
  expect(champs).toEqual(expect.arrayContaining([...connus]));
  expect(projete(sortie, champs)).toStrictEqual(attendu);
}

describe('temoin des evenements : ajout seul (L1b, 8)', () => {
  it('temoin en ajout seul : aucune ligne connue retiree ni changee, un ajout en fin accepte', () => {
    const empreintes = LIGNES.map(empreinte);
    expect(empreintes.length).toBeGreaterThanOrEqual(EMPREINTES.length);
    expect(empreintes.slice(0, EMPREINTES.length)).toEqual(EMPREINTES);
  });

  it('temoin : identifiants uniques et chaque genre du contrat present', () => {
    expect(new Set(LIGNES.map((l) => l.id)).size).toBe(LIGNES.length);
    const genres = new Set(LIGNES.map((l) => l.ecrite.kind));
    for (const genre of EVENT_KINDS) expect(genres.has(genre), genre).toBe(true);
  });
});

describe('temoin des evenements : empreinte de la forme stockee (L1b, 8d ; Y1 n.1)', () => {
  it.each(PAR_LIGNE)(
    'temoin : un champ ajoute hors des champs connus garde l empreinte (%s)',
    (_id, l) => {
      const e = empreinte(l);
      for (const lecteur of LECTEURS) {
        const sortie = l[lecteur];
        if (sortie !== null && typeof sortie === 'object')
          expect(empreinte(avec(l, lecteur, { ...sortie, champNeuf: 1 })), lecteur).toBe(e);
      }
      for (const partie of ['envoi', 'ecrite'] as const)
        expect(empreinte(avec(l, partie, { ...l[partie], champNeuf: 1 })), partie).toBe(e);
    },
  );

  // Every field the line writes, so a known field dropped from `CONNUS` shows here too.
  it.each(PAR_LIGNE)(
    'temoin : un champ connu renomme ou retire de la forme stockee change l empreinte (%s)',
    (_id, l) => {
      const e = empreinte(l);
      for (const partie of ['envoi', 'ecrite'] as const)
        for (const k of Object.keys(l[partie])) {
          expect(empreinte(avec(l, partie, renomme(l[partie], k))), `${partie}.${k}`).not.toBe(e);
          expect(empreinte(avec(l, partie, sans(l[partie], k))), `${partie}.${k}`).not.toBe(e);
        }
      expect(empreinte(avec(l, 'ecrivain', 'autreAction')), 'ecrivain').not.toBe(e);
      expect(empreinte(sans(l, 'ecrivain') as LigneTemoin), 'ecrivain').not.toBe(e);
    },
  );
});

/** The line whose three readers all answer an object: the entry. */
const ENTREE = LIGNES.find((l) => l.id === 'entree')!;
const sortieDe = (lecteur: Lecteur) => lectures(ENTREE)[lecteur] as object;
const temoinDe = (lecteur: Lecteur) => ENTREE[lecteur] as object;

// Simulated here, never in the code: a reader's output with one field more, renamed or removed.
describe('temoin des evenements : sorties jugees par projection (L1b, 8d ; Y1 n.1)', () => {
  it.each(LECTEURS)('temoin : un champ ajoute a la sortie de %s la laisse verte', (lecteur) => {
    const ajoutee = { ...sortieDe(lecteur), champNeuf: 1 };
    expect(() => jugerSortie(ajoutee, temoinDe(lecteur), CONNUS[lecteur])).not.toThrow();
  });

  it.each(LECTEURS)(
    'temoin : un champ connu renomme ou retire de la sortie de %s la rougit',
    (lecteur) => {
      const sortie = sortieDe(lecteur);
      for (const k of Object.keys(temoinDe(lecteur))) {
        expect(
          () => jugerSortie(renomme(sortie, k), temoinDe(lecteur), CONNUS[lecteur]),
          k,
        ).toThrow();
        expect(() => jugerSortie(sans(sortie, k), temoinDe(lecteur), CONNUS[lecteur]), k).toThrow();
      }
    },
  );

  it.each(LECTEURS)('temoin : un champ connu retire du temoin de %s le rougit', (lecteur) => {
    const sortie = sortieDe(lecteur);
    for (const k of Object.keys(temoinDe(lecteur))) {
      const attendu = sans(temoinDe(lecteur), k);
      expect(() => jugerSortie(sans(sortie, k), attendu, CONNUS[lecteur]), k).toThrow();
    }
  });
});

describe('temoin des evenements : version de chaque ligne', () => {
  const lire = (rel: string) =>
    readFileSync(fileURLToPath(new URL(`../../../${rel}`, import.meta.url)), 'utf8');

  it('chaque ligne du temoin est de la version 1, le defaut de la base et du schema', () => {
    expect(TEMOIN.versionDesLignes).toBe(1);
    const sql = lire('prisma/migrations/20261129100000_formation_versions_notions/migration.sql');
    for (const table of ['learning_events', 'learning_traces'])
      expect(sql).toContain(
        `ALTER TABLE "${table}" ADD COLUMN "schema_version" SMALLINT NOT NULL DEFAULT ${TEMOIN.versionDesLignes};`,
      );
    const defauts = lire('prisma/schema.prisma').match(
      /schemaVersion Int +@default\((\d+)\) @map\("schema_version"\) @db\.SmallInt/g,
    );
    expect(defauts).toHaveLength(2);
    for (const d of defauts ?? []) expect(d).toContain(`@default(${TEMOIN.versionDesLignes})`);
  });

  it('une forme remplacee nomme une ligne plus loin, du meme ecrivain et du meme genre', () => {
    const remplacees = LIGNES.flatMap((l, i) => {
      const nom = (l as { formeRemplacee?: string }).formeRemplacee;
      return nom ? [[i, nom] as const] : [];
    });
    expect(remplacees.length).toBeGreaterThan(0);
    for (const [i, nom] of remplacees) {
      const j = LIGNES.findIndex((l) => l.id === nom);
      expect(j, nom).toBeGreaterThan(i);
      expect(LIGNES[j]!.ecrivain).toBe(LIGNES[i]!.ecrivain);
      expect(LIGNES[j]!.ecrite.kind).toBe(LIGNES[i]!.ecrite.kind);
    }
  });
});

describe('temoin des evenements : lecture (L1b, 8)', () => {
  it.each(PAR_LIGNE)('temoin : chaque lecteur rend la sortie ecrite (%s)', (_id, l) => {
    const lu = lectures(l);
    for (const lecteur of LECTEURS) jugerSortie(lu[lecteur], l[lecteur], CONNUS[lecteur]);
    // The account export: the written columns it hands back, and the one it excludes, by name.
    const { exportes, exclus } = CHAMPS_PEDAGOGIE.learningEvent;
    expect(exportes.filter((c) => c in l.ecrite)).toEqual(l.exporte);
    expect(Object.keys(l.ecrite).filter((c) => !l.exporte.includes(c))).toEqual(
      Object.keys(exclus),
    );
  });
});
