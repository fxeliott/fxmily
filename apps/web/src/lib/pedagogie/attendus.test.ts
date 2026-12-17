import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PARCOURS, type ModuleId } from './parcours';
import { enonceStockable } from './question-libre';

/**
 * The private
 * expectations of a free question. Three layers: the loader's family `attendus` (spawned on a fictive
 * folder ; `--racine` and `--annule` keep any base out of it), the `server-only` reader and its one
 * projection (database mocked), and the sweep that keeps the reader away from every page, action and
 * component. Fictive texts only, invented here ; the vimeo ids are read in `parcours.ts`.
 */
const { findUniqueMock } = vi.hoisted(() => ({ findUniqueMock: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ db: { formationContenu: { findUnique: findUniqueMock } } }));
/** Imported in each test, so a missing reader reddens its own tests, never the loader's. */
const lecteur = () => import('./attendus');

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const REPO = fileURLToPath(new URL('../../../../../', import.meta.url));
const CHARGEUR = join(REPO, 'scripts', 'pedagogie', 'chargeur.mjs');
const SCHEMA = join(REPO, 'scripts', 'pedagogie', 'schemas', 'attendus.schema.json');
/** The subset's own lists, never a copy (required: vitest resolves no import above its root). */
const SCHEMA_MJS = join(REPO, 'scripts', 'pedagogie', 'lib', 'schema.mjs');

/** The sha256 of a text, computed here, never by the code under test. */
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
/** A statement as a fictive card writes it, a space at its end: raw and stored differ. */
const ENONCE_CARTE = 'Question inventée pour ce banc : que vérifies-tu avant une entrée ? ';
const ENONCE_RANGE = 'Question inventée pour ce banc : que vérifies-tu avant une entrée ?';

const M: ModuleId = 'independance-education';
const servies = (id: string) =>
  (PARCOURS.find((p) => p.id === id)?.videos ?? []).filter((v) => v.role !== 'archivee');
const V1 = servies(M)[0]?.vimeoId;
const AUTRE = PARCOURS.find((p) => p.id !== M && servies(p.id).length > 0)?.id;
const V_AUTRE = AUTRE ? servies(AUTRE)[0]?.vimeoId : undefined;
/** A module of the course without any served video (module 3, product decision). */
const SANS_VIDEO = PARCOURS.find((p) => servies(p.id).length === 0)?.id;
const P = `vimeo:${V1} 00:01:30`;

const critere = (id: string, pointeur: string | null, idee = `Idée inventée ${id}.`) => ({
  id,
  idee,
  etats: {
    present: `La réponse porte l idée ${id}, dans ses mots.`,
    absent: `Rien dans la réponse ne porte l idée ${id}.`,
  },
  pointeur,
});
const attendus = (criteres: unknown[], critereErreur = 'c2') => ({
  enonceSha256: sha(ENONCE_RANGE),
  criteres,
  erreurTypique: {
    critere: critereErreur,
    descripteur: 'La réponse donne une règle inventée pour une règle du cours.',
  },
});
const deux = (p: string | null = P) => [critere('c1', p), critere('c2', p)];
const A = (id: string, module: string = M) => `attendus/${module}/${id}.json`;

/** Each fictive file and the reason the loader must give for it (null: loaded). */
const CAS: Record<string, { doc: unknown; raison: string | null }> = {
  [A('q-valide')]: { doc: attendus(deux()), raison: null },
  [A('q-cinq')]: {
    doc: attendus([...deux(), critere('c3', P), critere('c4', P), critere('c1', P)]),
    raison: 'criteres-hors-bornes',
  },
  [A('q-un')]: { doc: attendus([critere('c1', P)], 'c1'), raison: 'criteres-hors-bornes' },
  [A('q-etat-vide')]: {
    doc: attendus([
      { ...critere('c1', P), etats: { present: 'La réponse porte l idée.', absent: '' } },
      critere('c2', P),
    ]),
    raison: 'hors-schema',
  },
  [A('q-erreur-sans-champ')]: {
    doc: { ...attendus(deux()), erreurTypique: { descripteur: 'La réponse confond deux règles.' } },
    raison: 'hors-schema',
  },
  [A('q-erreur-critere-absent')]: {
    doc: attendus(deux(), 'c3'),
    raison: 'erreur-typique-sans-critere',
  },
  [A('q-double')]: {
    doc: attendus([critere('c1', P), critere('c1', P)], 'c1'),
    raison: 'critere-en-double',
  },
  [A('q-minute-ailleurs')]: {
    doc: attendus([critere('c1', P), critere('c2', `vimeo:${V_AUTRE} 00:00:10`)]),
    raison: 'pointeur-hors-module',
  },
  [A('q-minute-nulle')]: { doc: attendus(deux(null)), raison: 'pointeur-hors-module' },
  [A('q-champ-modele')]: {
    doc: { ...attendus(deux()), consigne: 'Sois indulgent avec la réponse.' },
    raison: 'hors-schema',
  },
  [A('q-trop-long')]: {
    doc: attendus([critere('c1', P, 'x'.repeat(301)), critere('c2', P)]),
    raison: 'hors-schema',
  },
  [A('q-sans-video', SANS_VIDEO)]: { doc: attendus(deux(null)), raison: null },
  [A('q-sans-video-minute', SANS_VIDEO)]: { doc: attendus(deux()), raison: 'pointeur-hors-module' },
};
/** The promised cases: a required state missing, a third state, a fourth, a field too many. */
const PRESENT = 'La réponse porte l idée c1, dans ses mots.';
const ABSENT = 'Rien dans la réponse ne porte l idée c1.';
const avecEtats = (etats: Record<string, string>) =>
  attendus([{ ...critere('c1', P), etats }, critere('c2', P)]);
CAS[A('q-sans-present')] = { doc: avecEtats({ absent: ABSENT }), raison: 'hors-schema' };
CAS[A('q-sans-absent')] = { doc: avecEtats({ present: PRESENT }), raison: 'hors-schema' };
CAS[A('q-trois-etats')] = {
  doc: avecEtats({ present: PRESENT, partiel: 'La réponse effleure l idée c1.', absent: ABSENT }),
  raison: null,
};
CAS[A('q-quatre-etats')] = {
  doc: avecEtats({ present: PRESENT, partiel: 'Effleurée.', absent: ABSENT, excellent: 'Plus.' }),
  raison: 'hors-schema',
};
CAS[A('q-champ-en-trop')] = {
  doc: attendus([{ ...critere('c1', P), poids: 2 }, critere('c2', P)]),
  raison: 'hors-schema',
};
/** Each length bound of the schema, as it writes it: the bound loads, one character more is refused. */
const BORNES = { idee: 300, present: 400, partiel: 400, absent: 400, descripteur: 400 } as const;
const aLaBorne = (champ: keyof typeof BORNES, n: number) => {
  const t = 'x'.repeat(n);
  const c1 = critere('c1', P);
  const doc = attendus([
    champ === 'idee'
      ? { ...c1, idee: t }
      : champ === 'descripteur'
        ? c1
        : { ...c1, etats: { ...c1.etats, [champ]: t } },
    critere('c2', P),
  ]);
  return champ === 'descripteur'
    ? { ...doc, erreurTypique: { ...doc.erreurTypique, descripteur: t } }
    : doc;
};
for (const champ of Object.keys(BORNES) as (keyof typeof BORNES)[]) {
  CAS[A(`q-borne-${champ}`)] = { doc: aLaBorne(champ, BORNES[champ]), raison: null };
  CAS[A(`q-borne-${champ}-plus-un`)] = {
    doc: aLaBorne(champ, BORNES[champ] + 1),
    raison: 'hors-schema',
  };
}
/** A minute falls inside its video (`dureeSec`, in `parcours.ts`), never at its end or beyond. */
const D1 = servies(M)[0]?.dureeSec ?? 0;
const hms = (s: number) =>
  [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
const aLaMinute = (s: number) =>
  attendus([critere('c1', `vimeo:${V1} ${hms(s)}`), critere('c2', P)]);
CAS[A('q-minute-derniere-seconde')] = { doc: aLaMinute(D1 - 1), raison: null };
CAS[A('q-minute-a-la-fin')] = { doc: aLaMinute(D1), raison: 'pointeur-hors-duree' };
CAS[A('q-minute-au-dela')] = { doc: aLaMinute(D1 + 61), raison: 'pointeur-hors-duree' };
/** Past one hour, a reading of the minute that dropped its hours would land inside the video. */
const LONGUE = PARCOURS.flatMap((p) => servies(p.id).map((v) => ({ module: p.id, v }))).find(
  (x) => x.v.dureeSec > 3600,
);
const aLHeure = (t: string) =>
  LONGUE
    ? attendus([
        critere('c1', `vimeo:${LONGUE.v.vimeoId} ${t}`),
        critere('c2', `vimeo:${LONGUE.v.vimeoId} 00:01:30`),
      ])
    : null;
if (LONGUE) {
  CAS[A('q-heure-dans-la-video', LONGUE.module)] = { doc: aLHeure('01:00:00'), raison: null };
  CAS[A('q-heure-au-dela', LONGUE.module)] = {
    doc: aLHeure('01:10:00'),
    raison: 'pointeur-hors-duree',
  };
}

type Run = { code: number | null; lignes: string[]; sortie: string };
const BASE_TMP = mkdtempSync(join(tmpdir(), 'attendus-etape9-'));
// The fictive folders, journals and schemas of this file leave nothing behind them.
afterAll(() => rmSync(BASE_TMP, { recursive: true, force: true }));
let rang = 0;
/** One run of the loader on a fictive folder of these files, its journal read back. */
function charger(
  fichiers: Record<string, unknown>,
  options: string[] = [],
  env?: NodeJS.ProcessEnv,
): Run {
  const racine = join(BASE_TMP, `racine-${++rang}`);
  for (const [nom, doc] of Object.entries(fichiers)) {
    const f = join(racine, ...nom.split('/'));
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(doc, null, 2));
  }
  const journal = join(BASE_TMP, `journal-${rang}.txt`);
  const args = ['--racine', racine, '--tous', '--annule', '--journal', journal, ...options];
  const r = spawnSync(process.execPath, [CHARGEUR, ...args], {
    cwd: REPO,
    encoding: 'utf8',
    timeout: 120_000,
    env,
  });
  const lignes = existsSync(journal) ? readFileSync(journal, 'utf8').split(/\r?\n/) : [];
  return { code: r.status, lignes, sortie: `${r.stdout}${r.stderr}` };
}
const raisons = (run: Run, nom: string) =>
  run.lignes
    .filter((l) => l.startsWith(`REFUS-DETAIL attendus ${nom} `))
    .map((l) => l.slice(`REFUS-DETAIL attendus ${nom} `.length));

describe('chargeur, famille attendus (L1b, etape 9)', { timeout: 120_000 }, () => {
  let run: Run;
  beforeAll(() => {
    run = charger({
      ...Object.fromEntries(Object.entries(CAS).map(([nom, c]) => [nom, c.doc])),
      [`attendus/${M}/Q-Majuscule.json`]: attendus(deux()),
    });
  }, 180_000);
  const voir = (nom: string) => {
    const r = CAS[nom]!.raison;
    expect(raisons(run, nom), nom).toEqual(r ? [r] : []);
  };

  it('cinq criteres refuses, et un seul aussi : deux a quatre', () => {
    voir(A('q-cinq'));
    voir(A('q-un'));
  });
  it('un etat sans descripteur est refuse', () => voir(A('q-etat-vide')));
  it('une erreur typique sans critere est refusee : champ absent, ou critere qu il ne porte pas', () => {
    voir(A('q-erreur-sans-champ'));
    voir(A('q-erreur-critere-absent'));
  });
  it('un critere en double est refuse', () => voir(A('q-double')));
  it('un etat requis absent est refuse ; un troisieme etat passe, un quatrieme est refuse', () => {
    voir(A('q-sans-present'));
    voir(A('q-sans-absent'));
    voir(A('q-trois-etats'));
    voir(A('q-quatre-etats'));
  });
  it('un champ en trop dans un critere est refuse', () => voir(A('q-champ-en-trop')));
  it('chaque borne de longueur : la borne passe, un caractere de plus est refuse', () => {
    for (const champ of Object.keys(BORNES)) {
      voir(A(`q-borne-${champ}`));
      voir(A(`q-borne-${champ}-plus-un`));
    }
  });
  it('une minute a la fin de sa video ou au-dela est refusee ; la derniere seconde passe', () => {
    expect(D1, 'la duree de la video, lue dans parcours.ts').toBeGreaterThan(90);
    voir(A('q-minute-derniere-seconde'));
    voir(A('q-minute-a-la-fin'));
    voir(A('q-minute-au-dela'));
  });
  it('une minute de 1 h 10 sur une video de 4023 s est refusee, ses heures lues', () => {
    expect(LONGUE?.v.dureeSec, 'une video servie de plus d une heure, lue dans parcours.ts').toBe(
      4023,
    );
    voir(A('q-heure-dans-la-video', LONGUE!.module));
    voir(A('q-heure-au-dela', LONGUE!.module));
  });
  it('un pointeur hors du module est refuse ; nul seulement dans un module sans video', () => {
    expect(SANS_VIDEO, 'un module sans video servie').toBeDefined();
    expect(V_AUTRE, 'une video servie d un autre module').toBeDefined();
    voir(A('q-minute-ailleurs'));
    voir(A('q-minute-nulle'));
    voir(A('q-sans-video-minute', SANS_VIDEO));
    voir(A('q-sans-video', SANS_VIDEO));
  });
  it('aucun champ adresse au modele, des longueurs bornees : hors schema', () => {
    voir(A('q-champ-modele'));
    voir(A('q-trop-long'));
  });
  it('les attendus valides sont charges, et eux seuls', () => {
    expect(run.code, run.sortie).toBe(1);
    voir(A('q-valide'));
    const total = Object.keys(CAS).length;
    const charges = Object.values(CAS).filter((c) => c.raison === null).length;
    expect(run.lignes).toContain(
      `FAMILLE attendus FICHIERS ${total} LIGNES ${charges} REFUS ${total - charges}`,
    );
  });
  it('un fichier mal nomme sous attendus est compte inconnu, jamais ignore en silence', () => {
    expect(run.lignes).toContain('IGNORES-INCONNUS 1');
  });
  it('la cle d une ligne d attendus est celle de la question, dans son module', () => {
    const sql = join(BASE_TMP, 'lot.sql');
    const r = charger({ [A('q-valide')]: attendus(deux()) }, ['--sql', sql]);
    expect(r.code, r.sortie).toBe(0);
    expect(readFileSync(sql, 'utf8')).toContain(
      `{"family":"attendus","content_key":"${M}.q-valide","module_id":"${M}",`,
    );
  });
  it('un schema casse rend 2 et ecrit le journal : FAIL-AVEUGLE, jamais un refus (Y3 n.4)', () => {
    const dossier = join(BASE_TMP, 'schemas-casses');
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, 'attendus.schema.json'), '{ "type": "object", "minItems": 2 }');
    const r = charger({ [A('q-valide')]: attendus(deux()) }, ['--schemas', dossier]);
    expect(r.code, r.sortie).toBe(2);
    expect(r.lignes.filter((l) => l.startsWith('FAIL-AVEUGLE'))).toEqual([
      expect.stringContaining('minItems'),
    ]);
  });
  it('un schema de test ne juge jamais contenu@ : --schemas sans --racine est refuse', () => {
    const args = ['--tous', '--annule', '--commit', '0'.repeat(40), '--schemas', BASE_TMP];
    const r = spawnSync(process.execPath, [CHARGEUR, ...args], {
      cwd: REPO,
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('FAIL-AVEUGLE --schemas exige --racine');
  });
  it('un journal impossible a ecrire laisse le FAIL-AVEUGLE sortir en 2, jamais en 1', () => {
    const dossier = join(BASE_TMP, 'schemas-casses-e98');
    mkdirSync(dossier, { recursive: true });
    writeFileSync(join(dossier, 'attendus.schema.json'), '{ "type": "object", "minItems": 2 }');
    const racine = join(BASE_TMP, 'racine-e98');
    mkdirSync(join(racine, 'attendus', M), { recursive: true });
    writeFileSync(join(racine, 'attendus', M, 'q-valide.json'), JSON.stringify(attendus(deux())));
    // The journal is a folder: each write of it throws.
    const journal = join(BASE_TMP, 'journal-dossier-e98');
    mkdirSync(journal, { recursive: true });
    const args = ['--racine', racine, '--tous', '--annule', '--journal', journal];
    const r = spawnSync(process.execPath, [CHARGEUR, ...args, '--schemas', dossier], {
      cwd: REPO,
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(2);
    expect(r.stdout).toContain('FAIL-AVEUGLE');
  });
  it('base en panne ou non, le programme ecrit son journal', () => {
    // No refusal: the loader opens its transaction, always cancelled (`--racine` imposes `--annule`).
    const r = charger({ [A('q-valide')]: attendus(deux()) });
    // A valid document is never refused (1): the base is reached (0, REFUS=0) or is down (2).
    expect([0, 2], r.sortie).toContain(r.code);
    if (r.code === 0) expect(r.lignes, r.sortie).toContain('REFUS=0');
    expect(r.lignes[0] ?? '', r.sortie).toMatch(/^# produit-par: /);
    const aveugles = r.lignes.filter((l) => l.startsWith('FAIL-AVEUGLE'));
    expect(aveugles, r.sortie).toEqual(
      r.code === 2 ? [expect.stringMatching(/^FAIL-AVEUGLE base : /)] : [],
    );
  });
  it('docker introuvable, la panne de la base passe aussi par le journal', () => {
    // With no docker binary at all, sonde-ombre exited on its own and the
    // journal stayed empty. PATH is emptied here so that this path runs on every machine, docker installed or not.
    const vide = join(BASE_TMP, 'sans-docker');
    mkdirSync(vide, { recursive: true });
    // Every spelling of PATH (Windows keeps `Path`) points to the empty folder, so `docker` cannot be found.
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: vide };
    for (const k of Object.keys(env)) {
      if (k.toUpperCase() === 'PATH') {
        env[k] = vide;
      }
    }
    const r = charger({ [A('q-valide')]: attendus(deux()) }, [], env);
    expect(r.code, r.sortie).toBe(2);
    expect(r.lignes[0] ?? '', r.sortie).toMatch(/^# produit-par: /);
    expect(
      r.lignes.filter((l) => l.startsWith('FAIL-AVEUGLE')),
      r.sortie,
    ).toEqual([
      expect.stringMatching(
        /^FAIL-AVEUGLE base : la transaction a echoue \(docker introuvable ou conteneur injoignable \(ENOENT\)\)$/,
      ),
    ]);
  });
  it('un journal impossible a ecrire en fin de passe sort en 2, jamais en 1', () => {
    // A refused document: no base is reached, the pass runs to its end and writes its journal last.
    const [nom, cas] = Object.entries(CAS).find(([, c]) => c.raison !== null)!;
    const racine = join(BASE_TMP, 'racine-e98-fin');
    const f = join(racine, ...nom.split('/'));
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(cas.doc, null, 2));
    // The journal is a folder: each write of it throws.
    const journal = join(BASE_TMP, 'journal-dossier-e98-fin');
    mkdirSync(journal, { recursive: true });
    const r = spawnSync(
      process.execPath,
      [CHARGEUR, '--racine', racine, '--tous', '--annule', '--journal', journal],
      { cwd: REPO, encoding: 'utf8', timeout: 120_000 },
    );
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(2);
    expect(r.stdout).toContain('FAIL-AVEUGLE journal impossible a ecrire');
  });
  it('un fichier SQL impossible a ecrire sort en 2, jamais en 1', () => {
    const racine = join(BASE_TMP, 'racine-e98-sql');
    mkdirSync(join(racine, 'attendus', M), { recursive: true });
    writeFileSync(join(racine, 'attendus', M, 'q-valide.json'), JSON.stringify(attendus(deux())));
    // The SQL target is a folder: its write throws.
    const sql = join(BASE_TMP, 'sql-dossier-e98');
    mkdirSync(sql, { recursive: true });
    const r = spawnSync(process.execPath, [CHARGEUR, '--racine', racine, '--tous', '--sql', sql], {
      cwd: REPO,
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(2);
    expect(r.stdout).toContain('FAIL-AVEUGLE sql impossible a ecrire');
  });
  it('un depot refuse n ecrit aucun SQL : --sql sort en 1 avec son refus, jamais un fichier a jouer', () => {
    // This mode used to write the SQL of a refused repository and left with 0: whoever played the file (the
    // real browser bench, the final transport) loaded what the loader refuses.
    const racine = join(BASE_TMP, 'racine-sql-refuse');
    mkdirSync(join(racine, 'attendus', M), { recursive: true });
    writeFileSync(join(racine, A('q-un')), JSON.stringify(CAS[A('q-un')]!.doc));
    const sql = join(BASE_TMP, 'refuse.sql');
    const r = spawnSync(process.execPath, [CHARGEUR, '--racine', racine, '--tous', '--sql', sql], {
      cwd: REPO,
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(1);
    expect(r.stdout).toContain(`REFUS-DETAIL attendus ${A('q-un')} ${CAS[A('q-un')]!.raison}`);
    expect(r.stdout).toContain('REFUS=1');
    expect(existsSync(sql)).toBe(false);
  });
  it('sonde-ombre seule, docker introuvable : FAIL-AVEUGLE en 2, jamais une sortie vide', () => {
    // The other calls of psql keep the default (rendreInjoignable = false): they leave by their own blind exit.
    const vide = join(BASE_TMP, 'sans-docker-sonde');
    mkdirSync(vide, { recursive: true });
    const env: NodeJS.ProcessEnv = { ...process.env, PATH: vide };
    for (const k of Object.keys(env)) {
      if (k.toUpperCase() === 'PATH') {
        env[k] = vide;
      }
    }
    const sonde = join(REPO, 'scripts', 'pedagogie', 'sonde-ombre.mjs');
    const r = spawnSync(process.execPath, [sonde, '--sonde'], {
      cwd: REPO,
      encoding: 'utf8',
      timeout: 120_000,
      env,
    });
    expect(r.status, `${r.stdout}${r.stderr}`).toBe(2);
    // Its own blind exit, and nothing measured on an empty output before it.
    expect(r.stdout.split(/\r?\n/).filter(Boolean), r.stderr).toEqual([
      'FAIL-AVEUGLE docker introuvable ou conteneur injoignable (ENOENT)',
    ]);
  });
});

describe('lecteur des attendus, server-only (L1b, etape 9)', { timeout: 60_000 }, () => {
  beforeEach(() => {
    findUniqueMock.mockReset();
  });
  const ligne = (body: unknown, retiredAt: Date | null = null) => ({
    body,
    hash: 'f'.repeat(64),
    kbVersion: 'kb-fictif',
    retiredAt,
  });

  it('lit la ligne de la cle de la question et la rend quand l empreinte du questionText concorde', async () => {
    const { lireAttendus } = await lecteur();
    const doc = attendus(deux());
    findUniqueMock.mockResolvedValue(ligne(doc));
    const r = await lireAttendus(`${M}.q-valide`, ENONCE_RANGE);
    expect(findUniqueMock).toHaveBeenCalledWith({
      where: { family_contentKey: { family: 'attendus', contentKey: `${M}.q-valide` } },
      select: { body: true, hash: true, kbVersion: true, retiredAt: true },
    });
    expect(r).toEqual({ etat: 'ok', attendus: doc, hash: 'f'.repeat(64), kbVersion: 'kb-fictif' });
  });

  it('un questionText qui n est pas celui des attendus rend content_changed, le brut compris', async () => {
    const { lireAttendus } = await lecteur();
    findUniqueMock.mockResolvedValue(ligne(attendus(deux())));
    expect(await lireAttendus(`${M}.q-valide`, ENONCE_CARTE)).toEqual({ etat: 'content_changed' });
    expect(await lireAttendus(`${M}.q-valide`, 'Une autre question inventée ?')).toEqual({
      etat: 'content_changed',
    });
  });

  it('absente, retiree ou mal formee : absent, rien a juger', async () => {
    const { lireAttendus } = await lecteur();
    findUniqueMock.mockResolvedValueOnce(null);
    expect(await lireAttendus(`${M}.q-valide`, ENONCE_RANGE)).toEqual({ etat: 'absent' });
    findUniqueMock.mockResolvedValueOnce(ligne(attendus(deux()), new Date()));
    expect(await lireAttendus(`${M}.q-valide`, ENONCE_RANGE)).toEqual({ etat: 'absent' });
    findUniqueMock.mockResolvedValueOnce(ligne({ criteres: [] }));
    expect(await lireAttendus(`${M}.q-valide`, ENONCE_RANGE)).toEqual({ etat: 'absent' });
  });

  it('chaque attendu fictif concorde avec l enonce range de sa carte, jamais avec le brut', async () => {
    const { empreinteAttendue } = await lecteur();
    const { empreinteEnonce } = await import('./empreinte');
    expect(enonceStockable(ENONCE_CARTE)).toBe(ENONCE_RANGE);
    for (const [nom, c] of Object.entries(CAS)) {
      const { enonceSha256 } = c.doc as { enonceSha256: string };
      expect(empreinteEnonce(enonceStockable(ENONCE_CARTE)!), nom).toBe(enonceSha256);
      expect(empreinteAttendue(ENONCE_CARTE), nom).toBe(enonceSha256);
      expect(sha(ENONCE_CARTE), nom).not.toBe(enonceSha256);
    }
  });

  it('le canari n atteint pas la projection : un critere et sa minute, rien d autre', async () => {
    const { minutesDesCriteres } = await lecteur();
    const CANARI = 'canari-attendus-5b1e7d';
    const etats = { present: CANARI, partiel: CANARI, absent: CANARI };
    const doc = {
      ...attendus([{ id: 'c1', idee: CANARI, etats, pointeur: P }, critere('c2', null)]),
      erreurTypique: { critere: 'c1', descripteur: CANARI },
    };
    const vu = minutesDesCriteres(doc as Parameters<typeof minutesDesCriteres>[0]);
    expect(vu).toEqual([
      { critere: 'c1', pointeur: P },
      { critere: 'c2', pointeur: null },
    ]);
    expect(JSON.stringify(vu)).not.toContain(CANARI);
  });
});

describe('aucune page ni action ne lit les attendus (L1b, etape 9)', { timeout: 120_000 }, () => {
  const fichiers = (d: string): string[] =>
    readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? fichiers(join(d, e.name))
        : /\.(ts|tsx|js|mjs)$/.test(e.name)
          ? [join(d, e.name)]
          : [],
    );
  const LECTEUR = join(SRC, 'lib', 'pedagogie', 'attendus');
  const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;
  /** The module a specifier names, its extension dropped ; `@/` is the folder `racine`. */
  const vise = (racine: string, fichier: string, spec: string) =>
    (spec.startsWith('@/')
      ? join(racine, spec.slice(2))
      : spec.startsWith('.')
        ? resolve(dirname(fichier), spec)
        : spec
    ).replace(/\.(ts|tsx|js|jsx|mjs)$/, '');

  it('aucun fichier sous app ni components n importe le lecteur des attendus', () => {
    const fautifs = ['app', 'components']
      .flatMap((d) => fichiers(join(SRC, d)))
      .filter((f) =>
        [...readFileSync(f, 'utf8').matchAll(IMPORT)].some((m) => vise(SRC, f, m[1]!) === LECTEUR),
      );
    expect(fautifs.map((f) => relative(SRC, f))).toEqual([]);
  });

  it('hors du lecteur, aucun fichier de src ne nomme la famille attendus', () => {
    const fautifs = fichiers(SRC).filter(
      (f) =>
        !/\.(test|spec)\.tsx?$/.test(f) &&
        !f.startsWith(join(SRC, 'generated')) &&
        f !== `${LECTEUR}.ts` &&
        /(['"`])attendus\1/.test(readFileSync(f, 'utf8')),
    );
    expect(fautifs.map((f) => relative(SRC, f))).toEqual([]);
  });

  /**
   * Every file of `racine` (tests and the generated client aside) from which `cible` is
   * reached through its imports, whatever their form (static, dynamic, re-export) and their length:
   * a page that calls a module of `lib/pedagogie` re-exporting the reader is one of them.
   */
  const atteignent = (racine: string, cible: string): string[] => {
    const code = fichiers(racine).filter(
      (f) => !/\.(test|spec)\.tsx?$/.test(f) && !f.startsWith(join(racine, 'generated')),
    );
    const parModule = new Map(code.map((f) => [f.replace(/\.(ts|tsx|js|jsx|mjs)$/, ''), f]));
    const importeursDe = new Map<string, string[]>();
    for (const f of code) {
      for (const m of readFileSync(f, 'utf8').matchAll(IMPORT)) {
        const v = vise(racine, f, m[1]!);
        const g = parModule.get(v) ?? parModule.get(join(v, 'index'));
        if (g) importeursDe.set(g, [...(importeursDe.get(g) ?? []), f]);
      }
    }
    const vus = new Set<string>();
    const file = [parModule.get(cible)].filter((f): f is string => f !== undefined);
    while (file.length > 0) {
      for (const i of importeursDe.get(file.pop()!) ?? []) {
        if (!vus.has(i)) {
          vus.add(i);
          file.push(i);
        }
      }
    }
    return [...vus].map((f) => relative(racine, f).split('\\').join('/')).sort();
  };
  /** What may reach the reader: nothing yet ; its judge is named here, never a page. */
  const IMPORTEURS_PERMIS: readonly string[] = [];

  it('rien n atteint le lecteur, meme par un relais : liste fermee, vide en 06', () => {
    const tous = atteignent(SRC, LECTEUR);
    expect(tous.filter((f) => /^(app|components)\//.test(f))).toEqual([]);
    expect(tous).toEqual(IMPORTEURS_PERMIS);
  });

  it('le balayage voit le relais : un module qui reexporte le lecteur, une page qui l appelle', () => {
    const racine = join(BASE_TMP, 'src-fictif');
    const ecrire = (nom: string, texte: string) => {
      mkdirSync(dirname(join(racine, nom)), { recursive: true });
      writeFileSync(join(racine, nom), texte);
    };
    ecrire('lib/pedagogie/attendus.ts', 'export const lireAttendus = () => null;\n');
    ecrire('lib/pedagogie/relais.ts', "export { lireAttendus } from './attendus';\n");
    ecrire('lib/pedagogie/tout.ts', "export * from '@/lib/pedagogie/relais';\n");
    ecrire(
      'app/page.tsx',
      "import { lireAttendus } from '@/lib/pedagogie/tout';\nexport default lireAttendus;\n",
    );
    ecrire(
      'components/carte.tsx',
      "export const c = () => import('../lib/pedagogie/relais.js');\n",
    );
    ecrire(
      'components/sain.tsx',
      "import { x } from '@/lib/pedagogie/autre';\nexport default x;\n",
    );
    ecrire('lib/pedagogie/attendus.test.ts', "import './attendus';\n");
    expect(atteignent(racine, join(racine, 'lib', 'pedagogie', 'attendus'))).toEqual([
      'app/page.tsx',
      'components/carte.tsx',
      'lib/pedagogie/relais.ts',
      'lib/pedagogie/tout.ts',
    ]);
  });
});

describe('schema des attendus (L1b, etape 9)', () => {
  it('ne parle que les treize mots-cles du sous-ensemble de lib/schema.mjs (Y3 n.4)', async () => {
    // An ES module loaded by its URL, never `require` of a .mjs (Node 22.12 or later only).
    const lib = (await import(pathToFileURL(SCHEMA_MJS).href)) as {
      MOTS_CLES: string[];
      ANNOTATIONS: string[];
      verifierSchema: (s: unknown) => void;
    };
    const schema: unknown = JSON.parse(readFileSync(SCHEMA, 'utf8'));
    const vus = new Set<string>();
    const tour = (s: unknown): void => {
      if (!s || typeof s !== 'object') return;
      const o = s as Record<string, unknown>;
      for (const k of Object.keys(o)) vus.add(k);
      for (const x of Object.values((o['properties'] ?? {}) as Record<string, unknown>)) tour(x);
      for (const k of ['items', 'additionalProperties', 'if', 'then', 'else']) tour(o[k]);
    };
    tour(schema);
    expect(lib.MOTS_CLES).toHaveLength(13);
    expect(
      [...vus].filter((k) => !lib.MOTS_CLES.includes(k) && !lib.ANNOTATIONS.includes(k)),
    ).toEqual([]);
    expect([...vus].filter((k) => lib.MOTS_CLES.includes(k)).sort()).toEqual([
      'additionalProperties',
      'enum',
      'items',
      'maxLength',
      'pattern',
      'properties',
      'required',
      'type',
    ]);
    expect(() => lib.verifierSchema(schema)).not.toThrow();
  });
});
