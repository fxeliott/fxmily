import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The replay report of modules 4 and 5: its two sends, judged on the server with the facts of the member.
 * Every case named by the mandate: double send, « après » without « avant », closed step, module without a report,
 * empty text, text too long, the deposit that opens what follows, the tracking refused.
 */

const USER = 'usr_fictif_cr_0000000001';
const exAnteCreate = vi.fn(async (_a: unknown) => ({}));
const exAnteFind = vi.fn(async (_a: unknown): Promise<unknown> => null);
const freeCreate = vi.fn(async (_a: unknown) => ({}));
const freeFind = vi.fn(async (_a: unknown): Promise<unknown[]> => []);
const eventsCreate = vi.fn(async (_a: unknown) => ({ count: 1 }));
const preferenceFind = vi.fn(async (_a: unknown): Promise<unknown> => null);
const transaction = vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops));
const faitsMock = vi.hoisted(() => vi.fn());
const refusMock = vi.hoisted(() => vi.fn((_u: string) => false));
const rapportMock = vi.hoisted(() => vi.fn());
const injectionMock = vi.hoisted(() => vi.fn());
const gainsMock = vi.hoisted(() => vi.fn(async (_u: string) => 0));
const revalidateMock = vi.hoisted(() => vi.fn());

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: revalidateMock }));
vi.mock('@/lib/db', () => ({
  db: {
    trainingExAnte: { create: exAnteCreate, findUnique: exAnteFind },
    formationFreeAnswer: { create: freeCreate, findMany: freeFind },
    learningEvent: { createMany: eventsCreate },
    formationPreference: { findUnique: preferenceFind },
    $transaction: transaction,
  },
}));
vi.mock('@/lib/pedagogie/faits', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/faits')>()),
  faitsDuMembre: faitsMock,
}));
vi.mock('@/lib/pedagogie/limite-textes', () => ({ envoiTexteRefuse: refusMock }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({
  rapporterErreur: rapportMock,
  signalerInjection: injectionMock,
}));
vi.mock('@/lib/pedagogie/maitrises-ecriture', () => ({ rangerGains: gainsMock }));
// Every module of the open chain published, so that modules 4 and 5 can be reached at all.
vi.mock('@/lib/pedagogie/parcours', async (orig) => {
  const vrai = await orig<typeof import('@/lib/pedagogie/parcours')>();
  return { ...vrai, PUBLICATION: vrai.publication(vrai.chaineOuverte().map((m) => m.id)) };
});

const { faitsDepuisCles } = await import('@/lib/pedagogie/faits');
const { cleEtape, cleSeance } = await import('@/lib/pedagogie/evenements');
const { chaineOuverte } = await import('@/lib/pedagogie/parcours');
const { etapeFermeeDans } = await import('@/lib/pedagogie/unite-ouverte');
const { RUBRIQUES_AVANT, RUBRIQUE_MAX, APRES_MAX, MOMENT_APRES, MOMENT_ISSUE } =
  await import('@/lib/pedagogie/compte-rendu');
const { deposerAvant, deposerApres, lireCompteRendu } =
  await import('@/lib/pedagogie/compte-rendu-serveur');

const M4 = 'comprehension-de-marche' as const;
const M5 = 'analyse-technique-et-gestion' as const;
const CLE_M4 = `${M4}.compte-rendu`;

/** Every step key of the chain up to `module` excluded, then the steps of `module` before its report. */
function clesAvant(module: typeof M4 | typeof M5, avecCompteRendu = false): string[] {
  const cles: string[] = [];
  for (const m of chaineOuverte()) {
    if (m.id === module) {
      for (const e of m.etapes)
        if (e.type !== 'compte-rendu' || avecCompteRendu) cles.push(cleEtape(m.id, e.type));
      break;
    }
    for (const e of m.etapes) cles.push(cleEtape(m.id, e.type));
  }
  return cles;
}
const OUVERT_M4 = faitsDepuisCles(clesAvant(M4), true);

function avant(champs: Partial<Record<string, string>> = {}, module: string = M4): FormData {
  const fd = new FormData();
  fd.set('module', module);
  RUBRIQUES_AVANT.forEach((id, i) => fd.set(id, champs[id] ?? `Texte invente numero ${i + 1}.`));
  return fd;
}
function apres(
  lecon = 'Je retiens une chose inventee.',
  issue = '',
  module: string = M4,
): FormData {
  const fd = new FormData();
  fd.set('module', module);
  fd.set('lecon', lecon);
  fd.set('issue', issue);
  return fd;
}
const scelle = () => {
  const fd = avant();
  return Object.fromEntries(RUBRIQUES_AVANT.map((id) => [id, String(fd.get(id))]));
};
const P2002 = () => Object.assign(new Error('unique'), { code: 'P2002' });
const rienEcrit = () => {
  expect(exAnteCreate).not.toHaveBeenCalled();
  expect(freeCreate).not.toHaveBeenCalled();
  expect(eventsCreate).not.toHaveBeenCalled();
};

beforeEach(() => {
  vi.clearAllMocks();
  faitsMock.mockResolvedValue(OUVERT_M4);
  refusMock.mockReturnValue(false);
  exAnteFind.mockResolvedValue(null);
  freeFind.mockResolvedValue([]);
  exAnteCreate.mockImplementation(async () => ({}));
  freeCreate.mockImplementation(async () => ({}));
});

describe("l'avant : six rubriques, scellees par le serveur", () => {
  it('ecrit une ligne TrainingExAnte, cle du module, version de la grille, sans module ni membre recu', async () => {
    expect(await deposerAvant(USER, avant())).toEqual({ ok: true });
    expect(exAnteCreate).toHaveBeenCalledTimes(1);
    expect(exAnteCreate.mock.calls[0]![0]).toEqual({
      data: {
        userId: USER,
        exAnteKey: CLE_M4,
        exerciseRef: null,
        instrumentVersion: 'compte-rendu-replay-v1',
        rubrics: scelle(),
      },
    });
    // The « avant » never completes the step: only the « après » does.
    expect(eventsCreate).not.toHaveBeenCalled();
  });

  it('double envoi du meme avant (double clic, retour arriere) : un seul scelle, le second repond ok', async () => {
    exAnteCreate.mockRejectedValueOnce(P2002());
    exAnteFind.mockResolvedValueOnce({ rubrics: scelle() });
    expect(await deposerAvant(USER, avant())).toEqual({ ok: true });
    expect(rapportMock).not.toHaveBeenCalled();
  });

  it('un autre avant deja scelle : refuse, jamais remplace', async () => {
    exAnteCreate.mockRejectedValueOnce(P2002());
    exAnteFind.mockResolvedValueOnce({
      rubrics: { ...scelle(), entree: 'Un autre texte invente.' },
    });
    expect(await deposerAvant(USER, avant())).toEqual({ ok: false, error: 'already_answered' });
  });

  it('texte vide : refuse, la rubrique nommee, rien ecrit', async () => {
    const r = await deposerAvant(USER, avant({ 'zones-h4': '   ' }));
    expect(r).toEqual({
      ok: false,
      error: 'invalid_input',
      champs: [{ champ: 'zones-h4', raison: 'vide' }],
    });
    rienEcrit();
  });

  it('texte trop long : refuse au-dela de la borne, accepte a la borne', async () => {
    const long = 'a'.repeat(RUBRIQUE_MAX + 1);
    expect(await deposerAvant(USER, avant({ entree: long }))).toEqual({
      ok: false,
      error: 'invalid_input',
      champs: [{ champ: 'entree', raison: 'trop-long' }],
    });
    rienEcrit();
    expect(await deposerAvant(USER, avant({ entree: 'a'.repeat(RUBRIQUE_MAX) }))).toEqual({
      ok: true,
    });
  });

  it('etape fermee : refuse avant toute ecriture', async () => {
    faitsMock.mockResolvedValue(faitsDepuisCles(clesAvant(M4).slice(0, -1), true));
    expect(await deposerAvant(USER, avant())).toEqual({ ok: false, error: 'step_closed' });
    rienEcrit();
  });

  it('module sans compte rendu, ou inconnu : refuse, sans lire ses faits', async () => {
    for (const m of ['independance-education', 'prop-firms', 'module-invente']) {
      expect(await deposerAvant(USER, avant({}, m))).toEqual({ ok: false, error: 'unknown_item' });
    }
    expect(faitsMock).not.toHaveBeenCalled();
    rienEcrit();
  });

  it('accord de suivi refuse : le depot se fait quand meme', async () => {
    preferenceFind.mockResolvedValue({ userId: USER, suivi: 'refuse', choisiLe: new Date() });
    expect(await deposerAvant(USER, avant())).toEqual({ ok: true });
    expect(exAnteCreate).toHaveBeenCalledTimes(1);
  });

  it('au-dela de la borne des envois de textes : refuse, rien lu, rien ecrit', async () => {
    refusMock.mockReturnValue(true);
    expect(await deposerAvant(USER, avant())).toEqual({ ok: false, error: 'rate_limited' });
    expect(faitsMock).not.toHaveBeenCalled();
    rienEcrit();
  });

  it('une panne de la base : repondue unknown et rapportee, jamais jetee', async () => {
    exAnteCreate.mockRejectedValueOnce(new Error('panne inventee'));
    expect(await deposerAvant(USER, avant())).toEqual({ ok: false, error: 'unknown' });
    expect(rapportMock).toHaveBeenCalledWith('formation.compte_rendu', expect.any(Error));
  });
});

describe("l'apres : ce qu'il en retient, et le resultat facultatif", () => {
  beforeEach(() => exAnteFind.mockResolvedValue({ rubrics: scelle(), sealedAt: new Date() }));

  it('apres sans avant : refuse, rien ecrit', async () => {
    exAnteFind.mockResolvedValue(null);
    expect(await deposerApres(USER, apres())).toEqual({ ok: false, error: 'needs_before' });
    rienEcrit();
  });

  it("ecrit l'apres et la completion de l'etape dans une seule transaction", async () => {
    expect(await deposerApres(USER, apres())).toEqual({ ok: true });
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(freeCreate).toHaveBeenCalledTimes(1);
    expect(freeCreate.mock.calls[0]![0]).toMatchObject({
      data: {
        userId: USER,
        questionKey: CLE_M4,
        moment: MOMENT_APRES,
        answerText: 'Je retiens une chose inventee.',
      },
    });
    const ev = (eventsCreate.mock.calls[0]![0] as { data: { unitKey: string; kind: string }[] })
      .data;
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ kind: 'unite_completee', unitKey: CLE_M4, userId: USER });
  });

  it('le resultat facultatif garde a part, sous le seul nom a exclure, jamais exige', async () => {
    expect(await deposerApres(USER, apres(undefined, 'cible'))).toEqual({ ok: true });
    const lignes = freeCreate.mock.calls.map(
      (c) => (c[0] as { data: { moment: string; answerText: string } }).data,
    );
    expect(lignes.map((l) => [l.moment, l.answerText])).toEqual([
      [MOMENT_APRES, 'Je retiens une chose inventee.'],
      [MOMENT_ISSUE, 'cible'],
    ]);
    expect(await deposerApres(USER, apres(undefined, 'gagne-beaucoup'))).toEqual({
      ok: false,
      error: 'invalid_input',
      champs: [{ champ: 'issue', raison: 'invalide' }],
    });
  });

  it("double envoi de l'apres : la meme cle d'evenement, un seul depot, le second repond ok", async () => {
    await deposerApres(USER, apres());
    const premiere = (eventsCreate.mock.calls[0]![0] as { data: { eventKey: string }[] }).data[0]!
      .eventKey;
    transaction.mockRejectedValueOnce(P2002());
    freeFind.mockResolvedValueOnce([
      { moment: MOMENT_APRES, answerText: 'Je retiens une chose inventee.' },
    ]);
    expect(await deposerApres(USER, apres())).toEqual({ ok: true });
    await deposerApres(USER, apres());
    const derniere = (eventsCreate.mock.calls.at(-1)![0] as { data: { eventKey: string }[] })
      .data[0]!.eventKey;
    expect(derniere).toBe(premiere);
    expect(premiere).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('un autre apres deja depose : refuse', async () => {
    transaction.mockRejectedValueOnce(P2002());
    freeFind.mockResolvedValueOnce([
      { moment: MOMENT_APRES, answerText: 'Un texte invente different.' },
    ]);
    expect(await deposerApres(USER, apres())).toEqual({ ok: false, error: 'already_answered' });
  });

  it('texte vide ou trop long : refuse, rien ecrit', async () => {
    expect(await deposerApres(USER, apres(' '))).toEqual({
      ok: false,
      error: 'invalid_input',
      champs: [{ champ: 'lecon', raison: 'vide' }],
    });
    expect(await deposerApres(USER, apres('b'.repeat(APRES_MAX + 1)))).toEqual({
      ok: false,
      error: 'invalid_input',
      champs: [{ champ: 'lecon', raison: 'trop-long' }],
    });
    rienEcrit();
  });

  it('etape fermee et module sans compte rendu : refuses', async () => {
    faitsMock.mockResolvedValue(faitsDepuisCles([], true));
    expect(await deposerApres(USER, apres())).toEqual({ ok: false, error: 'step_closed' });
    expect(await deposerApres(USER, apres(undefined, '', 'parametres-tradingview'))).toEqual({
      ok: false,
      error: 'unknown_item',
    });
    rienEcrit();
  });

  it('accord de suivi refuse : le depot se fait quand meme', async () => {
    preferenceFind.mockResolvedValue({ userId: USER, suivi: 'refuse', choisiLe: new Date() });
    expect(await deposerApres(USER, apres())).toEqual({ ok: true });
  });

  it('le depot ouvre la suite : le module 4 se valide et le module 5 s ouvre', async () => {
    await deposerApres(USER, apres());
    const ecrite = (eventsCreate.mock.calls[0]![0] as { data: { unitKey: string }[] }).data[0]!
      .unitKey;
    // Module 5 opens by his return on his sentence (`seance`) once module 4 is validated: with that return stored,
    // only the deposit decides.
    const retour = cleSeance(M5);
    const sansDepot = faitsDepuisCles([...clesAvant(M4), retour], true);
    expect(etapeFermeeDans(sansDepot, M5, 'debut-du-module')).toBe(true);
    const apresDepot = faitsDepuisCles([...clesAvant(M4), retour, ecrite], true);
    expect(apresDepot.comptesRendusDeposes).toBe(1);
    expect(etapeFermeeDans(apresDepot, M5, 'debut-du-module')).toBe(false);
  });
});

describe('la lecture : ce que la page montre, ailleurs que sur le telephone qui l a ecrit', () => {
  it("l'avant scelle et l'apres, lus par le serveur pour le membre de la session", async () => {
    const le = new Date('2026-12-16T10:00:00Z');
    exAnteFind.mockResolvedValue({ rubrics: scelle(), sealedAt: le });
    freeFind.mockResolvedValue([
      { moment: MOMENT_APRES, answerText: 'Retenu invente.' },
      { moment: MOMENT_ISSUE, answerText: 'invalidation' },
    ]);
    expect(await lireCompteRendu(USER, M4)).toEqual({
      avant: scelle(),
      scelleLe: le,
      apres: 'Retenu invente.',
      issue: 'invalidation',
      niveau: null,
    });
    expect(exAnteFind.mock.calls[0]![0]).toMatchObject({
      where: { userId_exAnteKey: { userId: USER, exAnteKey: CLE_M4 } },
    });
  });

  it('rien de scelle : tout vide', async () => {
    expect(await lireCompteRendu(USER, M5)).toEqual({
      avant: null,
      scelleLe: null,
      apres: null,
      issue: null,
      niveau: null,
    });
  });
});
