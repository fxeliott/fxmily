import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * A fictive base: `journal` holds the rows ; `findMany` returns them one by one, `groupBy` one per
 * (kind, unitKey) with the latest `recordedAt`, as PostgreSQL would. `rendues` counts the rows a read
 * handed back: what L1b step 3 bounds.
 */
const { journal, rendues, findMany, groupBy, findUnique } = vi.hoisted(() => {
  type Ligne = { kind: string; unitKey: string | null; recordedAt: Date };
  const journal: Ligne[] = [];
  const rendues = { n: 0 };
  return {
    journal,
    rendues,
    findMany: vi.fn(async (a: { where: { kind?: string } }) => {
      const r = journal
        .filter((l) => a.where.kind === undefined || l.kind === a.where.kind)
        .map((l) => ({ unitKey: l.unitKey }));
      rendues.n += r.length;
      return r;
    }),
    groupBy: vi.fn(async () => {
      const groupes = new Map<
        string,
        {
          kind: string;
          unitKey: string | null;
          _min: { recordedAt: Date };
          _max: { recordedAt: Date };
        }
      >();
      for (const l of journal) {
        const cle = `${l.kind}|${l.unitKey}`;
        const g = groupes.get(cle);
        if (!g)
          groupes.set(cle, {
            kind: l.kind,
            unitKey: l.unitKey,
            _min: { recordedAt: l.recordedAt },
            _max: { recordedAt: l.recordedAt },
          });
        else {
          if (l.recordedAt < g._min.recordedAt) g._min = { recordedAt: l.recordedAt };
          if (l.recordedAt > g._max.recordedAt) g._max = { recordedAt: l.recordedAt };
        }
      }
      rendues.n += groupes.size;
      return [...groupes.values()];
    }),
    findUnique: vi.fn<(args: unknown) => Promise<{ adaptationRefused: boolean } | null>>(),
  };
});
vi.mock('@/lib/db', () => ({
  db: { learningEvent: { findMany, groupBy }, formationPreference: { findUnique } },
}));

import { preuvesDuModule } from './etats';
import { faitsDuMembre, lireJournal, refusAdaptationDe } from './faits';

/**
 * Phase 06: the facts of a member come from ONE read of his step completions, and only the keys of
 * the two closed lists (modules, step kinds) count. WP3d (E14): the refusal of the adaptation is ONE
 * read of his preference row, false without a row. Fictitious user only.
 */

const USER = 'usr_fictif_1000000001';
const T0 = Date.UTC(2026, 0, 5, 9);
/** Sets the fictive journal to these step completions, one row each, one minute apart. */
const lignes = (...cles: (string | null)[]) => {
  journal.splice(
    0,
    journal.length,
    ...cles.map((unitKey, i) => ({
      kind: 'unite_completee',
      unitKey,
      recordedAt: new Date(T0 + i * 60_000),
    })),
  );
};

beforeEach(() => {
  journal.splice(0, journal.length);
  rendues.n = 0;
  findMany.mockClear();
  groupBy.mockClear();
  findUnique.mockReset();
  findUnique.mockResolvedValue(null);
});

describe('faitsDuMembre', () => {
  it('une seule lecture du journal du seul utilisateur demandé, groupée par genre et clé (L1b, 3)', async () => {
    await faitsDuMembre(USER);
    expect(groupBy).toHaveBeenCalledTimes(1);
    expect(groupBy).toHaveBeenCalledWith({
      by: ['kind', 'unitKey'],
      where: { userId: USER },
      _min: { recordedAt: true },
      _max: { recordedAt: true },
    });
    expect(findMany).not.toHaveBeenCalled();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('cinq cents envois d une même étape se lisent en une seule ligne (L1b, 3)', async () => {
    lignes(...Array.from({ length: 500 }, () => 'independance-education.video'));
    const f = await faitsDuMembre(USER);
    expect(rendues.n).toBe(1);
    expect([...(f.actes['independance-education']?.soumis ?? [])]).toEqual(['video']);
  });

  it('l entrée vue se lit dans le journal : premiere-visite sur la première étape, rien d autre (L1b, 4)', async () => {
    expect((await faitsDuMembre(USER)).entreeVue).toBe(false);
    journal.push({
      kind: 'unite_completee',
      unitKey: 'independance-education.video',
      recordedAt: new Date(T0),
    });
    expect((await faitsDuMembre(USER)).entreeVue).toBe(false);
    journal.push({
      kind: 'unite_deverrouillee',
      unitKey: 'independance-education.video',
      recordedAt: new Date(T0),
    });
    expect((await faitsDuMembre(USER)).entreeVue).toBe(true);
  });

  it('lireJournal rend une ligne par genre et clé, avec l heure serveur de la dernière', async () => {
    lignes('independance-education.video', 'independance-education.video');
    journal.push({
      kind: 'unite_deverrouillee',
      unitKey: 'independance-education.video',
      recordedAt: new Date(T0),
    });
    const lu = await lireJournal(USER);
    expect(lu).toHaveLength(2);
    expect(lu.find((l) => l.kind === 'unite_completee')?.dernier).toEqual(new Date(T0 + 60_000));
  });

  it('aucun acte : aucun module dans les faits, aucun compte rendu', async () => {
    const f = await faitsDuMembre(USER);
    expect(f.actes).toEqual({});
    expect(f.comptesRendusDeposes).toBe(0);
  });

  it('chaque complétion range son type d étape dans son module', async () => {
    lignes(
      'independance-education.video',
      'independance-education.carte',
      'parametres-tradingview.video',
    );
    const f = await faitsDuMembre(USER);
    expect([...(f.actes['independance-education']?.soumis ?? [])].sort()).toEqual([
      'carte',
      'video',
    ]);
    expect([...(f.actes['parametres-tradingview']?.soumis ?? [])]).toEqual(['video']);
    expect(Object.keys(f.actes).sort()).toEqual([
      'independance-education',
      'parametres-tradingview',
    ]);
  });

  it('une clé hors des listes fermées est ignorée, jamais devinée', async () => {
    lignes(
      'module-inconnu.video',
      'independance-education.etape-inconnue',
      'independance-education.video.1000000001',
      'independance-education',
      null,
      '',
    );
    const f = await faitsDuMembre(USER);
    expect(f.actes).toEqual({});
  });

  it('les cles a trois parties (cartes, videos) vont aux sous-unites, jamais aux etapes (L1b, 6)', async () => {
    lignes(
      'independance-education.carte.carte-fictive-a',
      'independance-education.video.1',
      'independance-education.carte',
      'module-inconnu.carte.carte-fictive-a',
      'independance-education.test-de-notion.x',
    );
    const f = await faitsDuMembre(USER);
    expect([...f.sousUnites].sort()).toEqual([
      'independance-education.carte.carte-fictive-a',
      'independance-education.video.1',
    ]);
    expect([...(f.actes['independance-education']?.soumis ?? [])]).toEqual(['carte']);
  });

  it('la vidéo ne compte validée que par sa propre complétion', async () => {
    lignes('independance-education.carte');
    expect((await faitsDuMembre(USER)).actes['independance-education']?.videoValidee).toBe(false);
    lignes('independance-education.video');
    expect((await faitsDuMembre(USER)).actes['independance-education']?.videoValidee).toBe(true);
  });

  it('un compte rendu se compte une fois par module, même complété deux fois', async () => {
    lignes(
      'comprehension-de-marche.compte-rendu',
      'comprehension-de-marche.compte-rendu',
      'analyse-technique-et-gestion.compte-rendu',
    );
    expect((await faitsDuMembre(USER)).comptesRendusDeposes).toBe(2);
  });

  it('les faits lus ouvrent l étape suivante par preuvesDuModule', async () => {
    lignes('independance-education.video');
    const preuves = preuvesDuModule('independance-education', (await faitsDuMembre(USER)).actes);
    expect(preuves.has('premiere-visite')).toBe(true);
    expect(preuves.has('video-lue-ou-declaree')).toBe(true);
    expect(preuves.has('interaction-de-carte-soumise')).toBe(false);
  });
});

describe('entree vue', () => {
  it('un deverrouillage sur une autre cle ne vaut pas l entree vue (L1b, 4)', async () => {
    journal.push({
      kind: 'unite_deverrouillee',
      unitKey: 'prop-firms.carte',
      recordedAt: new Date(T0),
    });
    expect((await faitsDuMembre(USER)).entreeVue).toBe(false);
  });
});

describe('refusAdaptationDe', () => {
  it('une seule lecture : la ligne de préférence du seul utilisateur demandé, la seule colonne du refus', async () => {
    await refusAdaptationDe(USER);
    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(findUnique).toHaveBeenCalledWith({
      where: { userId: USER },
      select: { adaptationRefused: true },
    });
    expect(findMany).not.toHaveBeenCalled();
  });

  it('sans ligne : aucun refus, le même repli qu un profil absent', async () => {
    expect(await refusAdaptationDe(USER)).toBe(false);
  });

  it('la ligne dit le refus, puis son retrait', async () => {
    findUnique.mockResolvedValue({ adaptationRefused: true });
    expect(await refusAdaptationDe(USER)).toBe(true);
    findUnique.mockResolvedValue({ adaptationRefused: false });
    expect(await refusAdaptationDe(USER)).toBe(false);
  });
});
