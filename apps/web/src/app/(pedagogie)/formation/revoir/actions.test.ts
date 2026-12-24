import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Ligne = Record<string, unknown> & { userId: string; attemptKey: string; itemId: string };

const { lignes, completions, dues, acces, course, servies, faits } = vi.hoisted(() => ({
  lignes: [] as Ligne[],
  /** The served cards of the module, read after a wrong answer only, and the cards he crossed. */
  servies: vi.fn(),
  faits: vi.fn(),
  completions: vi.fn(),
  dues: vi.fn(),
  acces: vi.fn(),
  /** A row another send writes between the two reads of one key: the race the unique index settles. */
  course: { ligne: null as Ligne | null },
}));

vi.mock('@/lib/db', () => ({
  db: {
    learningQuizAttempt: {
      findUnique: vi.fn(
        async (a: { where: { userId_attemptKey: { userId: string; attemptKey: string } } }) => {
          const k = a.where.userId_attemptKey;
          return lignes.find((l) => l.userId === k.userId && l.attemptKey === k.attemptKey) ?? null;
        },
      ),
      createMany: vi.fn(async (a: { data: Ligne[] }) => {
        if (course.ligne) lignes.push(course.ligne);
        for (const l of a.data)
          if (!lignes.some((x) => x.userId === l.userId && x.attemptKey === l.attemptKey))
            lignes.push(l);
      }),
    },
    learningEvent: { createMany: completions },
  },
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: acces }));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({
  lireRevisionsDues: dues,
  questionsDesRevisions: vi.fn(async () =>
    [...ITEMS, A_IMAGE].map((item) => ({ module: MODULE, item })),
  ),
}));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
// Section 9 with the sentence the return waits for (retour.ts), as if it were already said there.
vi.mock('@/lib/legal/preavis-formation', async (importOriginal) => {
  const vrai = await importOriginal<typeof import('@/lib/legal/preavis-formation')>();
  const dite = { lead: '', text: 'quand tu rouvres la formation' };
  return { ...vrai, PRIVACY_SECTION_9: [...vrai.PRIVACY_SECTION_9, dite] };
});
vi.mock('@/lib/pedagogie/lecons', () => ({ cartesServies: servies }));
vi.mock('@/lib/pedagogie/faits', () => ({ faitsDuMembre: faits }));

import { COPY } from '@/lib/pedagogie/copy';
import { etatNotion } from '@/lib/pedagogie/etats';
import { rapporterErreur } from '@/lib/pedagogie/rapport-erreur';
import { PREFIXE_REVISION } from '@/lib/pedagogie/revisions';
import { videosPrincipales } from '@/lib/pedagogie/vue-parcours';

import { tenterRevisionAction } from './actions';

const rangerGainsMock = vi.hoisted(() => vi.fn(async (_userId: string) => 0));
vi.mock('@/lib/pedagogie/maitrises-ecriture', () => ({ rangerGains: rangerGainsMock }));

const MODULE = 'independance-education';
const NOTION = `${MODULE}.notion-fictive`;
const item = (id: string, horsVideo = false) => ({
  id,
  notionId: NOTION,
  enonce: `Enonce fictif ${id}`,
  options: ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'],
  reponse: 1,
  explication: `Explication fictive ${id}`,
  ancre: horsVideo ? null : { videoId: '123456789', debutMs: 75_000 },
});
const ITEMS = [item('q1'), item('q2'), item('q3', true)];
/** A question read on a capture no served card carries: it is never due. */
const A_IMAGE = { ...item('q-image'), image: '1000000001_591' };
const due = (i: ReturnType<typeof item>) => ({
  module: MODULE,
  notionId: NOTION,
  itemId: i.id,
  item: i,
});
const cle = () => crypto.randomUUID();
/** A valid deroule of a choice, fictive figures in the form the test of a module stores. */
const DEROULE = {
  v: 1,
  avantPremierChoixMs: 3000,
  dernierChoixMs: 9000,
  changements: 2,
  totalMs: 15000,
  cacheMs: 0,
  sorties: 0,
  essais: 1,
};

beforeEach(() => {
  lignes.length = 0;
  course.ligne = null;
  completions.mockReset();
  dues.mockReset();
  acces.mockReset();
  acces.mockResolvedValue({ userId: 'membre-fictif' });
  dues.mockResolvedValue([due(ITEMS[0]!)]);
  servies.mockReset();
  servies.mockResolvedValue([]);
  faits.mockReset();
  faits.mockResolvedValue({
    sousUnites: new Set([
      `${MODULE}.carte.pour-l-argent-tu-vas-perdre`,
      `${MODULE}.carte.ou-tu-en-es-reellement`,
    ]),
  });
  vi.mocked(rapporterErreur).mockReset();
});

const deroulesRevision = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => 'ecrit'));
vi.mock('@/lib/pedagogie/noter-deroule', () => ({ noterDeroules: deroulesRevision }));

describe('tenterRevisionAction : une question de revision, jugee sans IA', () => {
  it('passe d abord par la porte de la formation : refusee, rien n est lu', async () => {
    acces.mockRejectedValue(new Error('NEXT_NOT_FOUND'));
    await expect(
      tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 }),
    ).rejects.toThrow();
    expect(dues).not.toHaveBeenCalled();
  });

  it('une question hors de la liste recalculee est refusee, rien n est ecrit', async () => {
    dues.mockResolvedValue([]);
    expect(await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 })).toEqual({
      ok: false,
      error: 'unknown_item',
    });
    dues.mockResolvedValue([due(ITEMS[1]!)]);
    expect(await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 })).toEqual({
      ok: false,
      error: 'unknown_item',
    });
    expect(lignes).toHaveLength(0);
  });

  it('son image s est perdue depuis l affichage : refusee sans la dire disparue, rien n est ecrit', async () => {
    dues.mockResolvedValue([]);
    expect(await tenterRevisionAction({ attemptKey: cle(), itemId: 'q-image', choix: 1 })).toEqual({
      ok: false,
      error: 'invalid_input',
    });
    expect(lignes).toHaveLength(0);
  });

  it('jugee sur la banque stockee : rend la correction, l explication et la minute', async () => {
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(r).toEqual({
      ok: true,
      correction: {
        itemId: 'q1',
        reussie: false,
        reponse: 'Option fictive 1',
        explication: 'Explication fictive q1',
        ancre: { videoId: '123456789', debutMs: 75_000 },
        // A fictive video, not one the module plays: its minute stays text.
        video: null,
        // No served card teaches its notion here, so no link.
        carte: null,
      },
    });
    expect(lignes[0]).toMatchObject({ reussie: false, choix: ['Option fictive 0'], ordre: 0 });
  });

  // « Pas compris » leads to the card of the notion, read after the answer, for a wrong one only.
  const CARTE_DE_LA_NOTION = {
    lecon: { carte: 'pour-l-argent-tu-vas-perdre', videoId: '123456789', notions: [NOTION] },
    hash: 'h'.repeat(64),
    debutMs: 0,
  };
  const LIEN = {
    href: `/formation/${MODULE}/pour-l-argent-tu-vas-perdre`,
    titre: COPY['carte.titre.pour-l-argent-tu-vas-perdre'],
  };

  it('fausse, la correction porte la carte de sa notion, lue dans les cartes servies de son module', async () => {
    servies.mockResolvedValue([CARTE_DE_LA_NOTION]);
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(r.ok && r.correction.carte).toEqual(LIEN);
    expect(servies).toHaveBeenCalledWith(MODULE);
  });

  it('la carte de sa notion pas encore franchie : pas de lien, pour le membre lu', async () => {
    servies.mockResolvedValue([CARTE_DE_LA_NOTION]);
    faits.mockResolvedValue({ sousUnites: new Set() });
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(r).toMatchObject({ ok: true, correction: { reussie: false, carte: null } });
    expect(faits).toHaveBeenCalledWith('membre-fictif');
  });

  it('la minute de la question choisit la carte de son chapitre', async () => {
    servies.mockResolvedValue([
      CARTE_DE_LA_NOTION,
      {
        lecon: { carte: 'ou-tu-en-es-reellement', videoId: '123456789', notions: [NOTION] },
        hash: 'h'.repeat(64),
        debutMs: 60_000,
      },
    ]);
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(r.ok && r.correction.carte).toEqual({
      href: `/formation/${MODULE}/ou-tu-en-es-reellement`,
      titre: COPY['carte.titre.ou-tu-en-es-reellement'],
    });
  });

  it('juste, aucune carte lue ni portee', async () => {
    servies.mockResolvedValue([CARTE_DE_LA_NOTION]);
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 });
    expect(r.ok && r.correction.reussie).toBe(true);
    expect(r.ok && 'carte' in r.correction).toBe(false);
    expect(servies).not.toHaveBeenCalled();
  });

  it('juste ou fausse, la correction porte l adresse de sa video a sa minute, sans rien lire de plus', async () => {
    const video = videosPrincipales(MODULE)[0]!.vimeoId;
    dues.mockResolvedValue([due({ ...item('q1'), ancre: { videoId: video, debutMs: 921_200 } })]);
    const adresse = `/formation/video/${MODULE}?v=${video}&a=921`;
    const juste = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 });
    expect(juste).toMatchObject({ ok: true, correction: { reussie: true, video: adresse } });
    expect(servies).not.toHaveBeenCalled();
    const fausse = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(fausse).toMatchObject({ ok: true, correction: { reussie: false, video: adresse } });
  });

  it('la lecture des cartes echoue : la correction vient quand meme, sans lien, et l erreur est dite', async () => {
    servies.mockRejectedValue(new Error('carte refusee fictive'));
    const k = cle();
    const r = await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 });
    expect(r).toMatchObject({ ok: true, correction: { reussie: false, carte: null } });
    expect(rapporterErreur).toHaveBeenCalledWith('formation.revoir.carte', expect.any(Error));
    // The resend of that key reads its row again: still the correction, never PANNE (unknown).
    dues.mockResolvedValue([]);
    expect(await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 })).toMatchObject({
      ok: true,
      correction: { reussie: false, carte: null },
    });
  });

  it('la lecture de ses etapes echoue : la correction vient quand meme, sans lien, et l erreur est dite', async () => {
    servies.mockResolvedValue([CARTE_DE_LA_NOTION]);
    faits.mockRejectedValue(new Error('journal fictif illisible'));
    const k = cle();
    const r = await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 });
    expect(r).toMatchObject({ ok: true, correction: { reussie: false, carte: null } });
    expect(rapporterErreur).toHaveBeenCalledWith('formation.revoir.carte', expect.any(Error));
    dues.mockResolvedValue([]);
    expect(await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 })).toMatchObject({
      ok: true,
      correction: { reussie: false, carte: null },
    });
  });

  it('le renvoi d une reponse fausse rend la meme correction, avec sa carte', async () => {
    servies.mockResolvedValue([CARTE_DE_LA_NOTION]);
    const k = cle();
    const a = await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 });
    dues.mockResolvedValue([]);
    const b = await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 });
    expect(b).toEqual(a);
    expect(b.ok && b.correction.carte).toEqual(LIEN);
  });

  it('n ecrit aucune completion, meme juste', async () => {
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 });
    expect(r.ok && r.correction.reussie).toBe(true);
    expect(completions).not.toHaveBeenCalled();
  });

  it('le seriesId du client est ignore : le serveur pose revision.<uuid>', async () => {
    const duClient = cle();
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1, seriesId: duClient });
    const serie = String(lignes[0]!.seriesId);
    expect(serie.startsWith(PREFIXE_REVISION)).toBe(true);
    expect(serie).not.toContain(duClient);
    expect(serie.slice(PREFIXE_REVISION.length)).toMatch(/^[0-9a-f-]{36}$/);
    expect(serie.length).toBeLessThanOrEqual(64);
  });

  it('renvoi de la meme cle : une seule ligne, et la meme correction', async () => {
    const k = cle();
    const a = await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 1 });
    dues.mockResolvedValue([]);
    const b = await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 });
    expect(lignes).toHaveLength(1);
    expect(b).toEqual(a);
    expect(await tenterRevisionAction({ attemptKey: k, itemId: 'q2', choix: 1 })).toEqual({
      ok: false,
      error: 'invalid_input',
    });
  });

  it('un choix qui ne nomme aucune option est refuse, rien n est ecrit', async () => {
    for (const choix of [7, 'Texte libre fictif', [], [1, 1]])
      expect(await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix })).toEqual({
        ok: false,
        error: 'invalid_input',
      });
    expect(lignes).toHaveLength(0);
  });

  it('trois justes sur trois questions dont une hors video : la notion devient acquise', async () => {
    for (const [ordre, i] of ITEMS.entries()) {
      dues.mockResolvedValue([due(i)]);
      await tenterRevisionAction({ attemptKey: cle(), itemId: i.id, choix: 1 });
      lignes[ordre]!.answeredAt = new Date(Date.UTC(2026, 0, 10, 9, ordre));
    }
    const t = lignes.map((l, ordre) => ({
      itemId: String(l.itemId),
      reussie: l.reussie === true,
      binaire: l.binaire === true,
      contexteNeuf: l.contexteNeuf === true,
      le: l.answeredAt as Date,
      ordre,
    }));
    expect(etatNotion(t)).toBe('acquise');
  });

  it('renvoi de la cle d une ligne hors revision (son test) : refuse, aucune correction', async () => {
    const k = cle();
    lignes.push({
      userId: 'membre-fictif',
      attemptKey: k,
      itemId: 'q1',
      reussie: true,
      seriesId: 'serie-fictive-du-test',
    });
    expect(await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 })).toEqual({
      ok: false,
      error: 'invalid_input',
    });
    expect(lignes).toHaveLength(1);
  });

  it('course : une ligne hors revision prend la cle entre les deux lectures, createMany saute : refuse', async () => {
    const k = cle();
    const duTest = {
      userId: 'membre-fictif',
      attemptKey: k,
      itemId: 'q1',
      reussie: true,
      seriesId: 'serie-fictive-du-test',
    };
    course.ligne = duTest;
    expect(await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 0 })).toEqual({
      ok: false,
      error: 'invalid_input',
    });
    expect(lignes).toEqual([duTest]);
  });

  it('un deroule valide part au suivi apres la reponse, jamais dans sa ligne, comme au test', async () => {
    deroulesRevision.mockClear();
    const k = cle();
    await tenterRevisionAction({ attemptKey: k, itemId: 'q1', choix: 1, deroule: DEROULE });
    expect(lignes[0]).toMatchObject({ reussie: true });
    expect(lignes[0]).not.toHaveProperty('deroule');
    expect(deroulesRevision).toHaveBeenCalledTimes(1);
    expect(deroulesRevision.mock.calls[0]?.[1]).toEqual([
      expect.objectContaining({
        reponse: k,
        question: 'q1',
        serie: (lignes[0] as Record<string, unknown>)['seriesId'],
        deroule: DEROULE,
      }),
    ]);
  });

  it('un deroule mal forme laisse la reponse rangee, rien au suivi ; une binaire n en envoie aucun', async () => {
    deroulesRevision.mockClear();
    await tenterRevisionAction({
      attemptKey: cle(),
      itemId: 'q1',
      choix: 1,
      deroule: { v: 'mal' },
    });
    expect(lignes[0]).toMatchObject({ reussie: true });
    expect(lignes[0]).not.toHaveProperty('deroule');
    const oui = { ...item('q-oui'), options: ['Option fictive 0', 'Option fictive 1'] };
    dues.mockResolvedValue([due(oui)]);
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'q-oui', choix: 1, deroule: DEROULE });
    expect(lignes[1]).toMatchObject({ binaire: true, reussie: true });
    expect(lignes[1]).not.toHaveProperty('deroule');
    expect(deroulesRevision).not.toHaveBeenCalled();
  });

  it('revision : le suivi en panne ne refuse jamais la reponse', async () => {
    deroulesRevision.mockClear();
    deroulesRevision.mockResolvedValueOnce('panne');
    const r = await tenterRevisionAction({
      attemptKey: cle(),
      itemId: 'q1',
      choix: 1,
      deroule: DEROULE,
    });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).toMatchObject({ reussie: true });
  });

  it('contexteNeuf suit l ancre : faux pour une question d une video, vrai hors video', async () => {
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 });
    dues.mockResolvedValue([due(ITEMS[2]!)]);
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'q3', choix: 1 });
    expect(lignes.map((l) => l.contexteNeuf)).toEqual([false, true]);
  });
});

describe('question de cas : le piege choisi est garde avec la reponse, jamais rendu', () => {
  const CAS = {
    ...item('cas-1'),
    difficulte: 2,
    pieges: ['croit-le-premier', null, 'croit-le-dernier'],
  };
  const dueCas = { ...due(CAS), famille: 'banque-cas' };

  it('fausse : le code de l option choisie est ecrit avec sa ligne', async () => {
    dues.mockResolvedValue([dueCas]);
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 2 });
    expect(r).toMatchObject({ ok: true, correction: { reussie: false } });
    expect(lignes[0]).toMatchObject({ reussie: false, piege: 'croit-le-dernier' });
  });

  it('juste : aucun code garde', async () => {
    dues.mockResolvedValue([dueCas]);
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 1 });
    expect(lignes[0]).toMatchObject({ reussie: true });
    expect(lignes[0]).not.toHaveProperty('piege');
  });

  it('juste : aucun code garde, meme si la banque en a pose un sur la bonne option (la page dit « quand tu te trompes »)', async () => {
    const mal = {
      ...CAS,
      pieges: ['croit-le-premier', 'code-pose-sur-la-bonne', 'croit-le-dernier'],
    };
    dues.mockResolvedValue([{ ...due(mal), famille: 'banque-cas' }]);
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 1 });
    expect(lignes[0]).toMatchObject({ reussie: true });
    expect(lignes[0]).not.toHaveProperty('piege');
  });

  it('une question des deux banques ne garde aucun code', async () => {
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(lignes[0]).not.toHaveProperty('piege');
  });

  it('la correction rendue au membre ne porte ni piege ni difficulte', async () => {
    dues.mockResolvedValue([dueCas]);
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 0 });
    expect(r.ok).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/croit-le-|pieges|difficulte/);
  });

  it('un cas est une situation neuve, meme quand son idee a une minute de la video', async () => {
    dues.mockResolvedValue([dueCas]);
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 1 });
    expect(CAS.ancre).not.toBeNull();
    expect(lignes[0]).toMatchObject({ contexteNeuf: true });
  });

  it('un cas repose n est plus une situation neuve, meme sans minute de video', async () => {
    dues.mockResolvedValue([{ ...dueCas, item: { ...CAS, ancre: null }, dejaPosee: true }]);
    await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 1 });
    expect(lignes[0]).toMatchObject({ contexteNeuf: false });
  });

  it('deux onglets : le cas repondu dans l un quitte la liste, l autre est refuse, une seule ligne', async () => {
    dues.mockResolvedValueOnce([dueCas]).mockResolvedValueOnce([]);
    const un = await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 2 });
    const deux = await tenterRevisionAction({ attemptKey: cle(), itemId: 'cas-1', choix: 1 });
    expect(un).toMatchObject({ ok: true });
    expect(deux).toEqual({ ok: false, error: 'unknown_item' });
    expect(lignes).toHaveLength(1);
  });
});

describe('certitude (K2C) : la revision la garde, refuse une valeur inconnue sans rien ecrire', () => {
  it.each(['devine', 'plutot', 'certain'])('%s est gardee avec la reponse', async (certitude) => {
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1, certitude });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).toMatchObject({ certitude });
  });

  it('une quatrieme valeur est refusee : rien n est ecrit', async () => {
    const r = await tenterRevisionAction({
      attemptKey: cle(),
      itemId: 'q1',
      choix: 1,
      certitude: 'sur',
    });
    expect(r).toEqual({ ok: false, error: 'invalid_input' });
    expect(lignes).toHaveLength(0);
  });

  it('absente : la reponse est gardee, sans certitude', async () => {
    expect(await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 })).toMatchObject(
      {
        ok: true,
      },
    );
    expect(lignes[0]).not.toHaveProperty('certitude');
  });
});

describe('heure d affichage : la revision la pose depuis son jeton, jamais un refus', () => {
  const J = () => import('@/lib/pedagogie/jeton-affichage');
  const ilYa = (ms: number) => new Date(Date.now() - ms);

  it('un jeton vrai de cette revision pose l heure du serveur', async () => {
    const { jetonAffichage, CIBLES } = await J();
    const le = ilYa(45_000);
    const affichage = jetonAffichage('membre-fictif', CIBLES.revision('q1'), le);
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1, affichage });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).toMatchObject({ itemId: 'q1', presentedAt: le });
  });

  it('le jeton d un autre membre ne pose aucune heure, la reponse est gardee', async () => {
    const { jetonAffichage, CIBLES } = await J();
    const affichage = jetonAffichage('autre-membre-fictif', CIBLES.revision('q1'), ilYa(45_000));
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1, affichage });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).not.toHaveProperty('presentedAt');
  });

  it('le jeton de la question apres la video ne date pas une revision', async () => {
    const { jetonAffichage, CIBLES } = await J();
    const affichage = jetonAffichage('membre-fictif', CIBLES.visionnage('q1'), ilYa(45_000));
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1, affichage });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).not.toHaveProperty('presentedAt');
  });

  it('un jeton faux ne refuse rien : la reponse est gardee sans heure', async () => {
    const r = await tenterRevisionAction({
      attemptKey: cle(),
      itemId: 'q1',
      choix: 1,
      affichage: 'a1.1700000000000.faux',
    });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).not.toHaveProperty('presentedAt');
  });

  it('sans jeton, la reponse de revision est gardee sans heure', async () => {
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 1 });
    expect(r).toMatchObject({ ok: true });
    expect(lignes[0]).not.toHaveProperty('presentedAt');
  });
});

describe('les gains de « Tes maitrises » apres une revision', () => {
  it('ranges une fois sa reponse gardee ; une panne des gains ne change pas sa correction', async () => {
    rangerGainsMock.mockClear();
    rangerGainsMock.mockRejectedValueOnce(new Error('panne des gains'));
    const r = await tenterRevisionAction({ attemptKey: cle(), itemId: 'q1', choix: 0 });
    expect(r).toMatchObject({ ok: true });
    expect(rangerGainsMock).toHaveBeenCalledTimes(1);
  });

  it('une reponse refusee ne range rien', async () => {
    rangerGainsMock.mockClear();
    await tenterRevisionAction({ attemptKey: 'pas-une-cle', itemId: 'q1', choix: 0 });
    expect(rangerGainsMock).not.toHaveBeenCalled();
  });
});

describe('tenterRevisionAction : la question du retour, hors des deux premieres de la liste', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  const envoyer = (itemId: string) => tenterRevisionAction({ attemptKey: cle(), itemId, choix: 1 });
  beforeEach(() => {
    // The list of the day asks q1 ; the last card he finished has q2 due.
    dues.mockImplementation(async (_u: string, _le: Date, carte?: boolean) => [
      due(ITEMS[carte ? 1 : 0]!),
    ]);
  });

  it('reglage allume : sa reponse est rangee comme une revision, elle compte dans les deux du jour', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    expect(await envoyer('q2')).toMatchObject({ ok: true });
    expect(lignes).toHaveLength(1);
    expect(String(lignes[0]!.seriesId).startsWith(PREFIXE_REVISION)).toBe(true);
    expect(await envoyer('q3')).toEqual({ ok: false, error: 'unknown_item' });
    expect(lignes).toHaveLength(1);
  });

  it('reglage eteint : refusee comme aujourd hui, sans seconde lecture', async () => {
    expect(await envoyer('q2')).toEqual({ ok: false, error: 'unknown_item' });
    expect(lignes).toHaveLength(0);
    expect(dues).toHaveBeenCalledTimes(1);
  });
});
