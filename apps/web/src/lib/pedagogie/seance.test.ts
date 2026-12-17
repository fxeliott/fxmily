import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Product decision: a module after the first opens by his return,
 * in one line, on how his sentence « si... alors » of the module before went in a real session, or « pas encore tradé ».
 * Proven on the REAL path (never a copy of the chain): the gate (`seancePassee`, `seanceOuverte`, `preuvesDuModule`), its
 * key in the journal's contract, the facts and « where the member is », the view of the steps, the sentence read again.
 * Fictive user and fictive sentences only.
 */
const { findUnique } = vi.hoisted(() => ({
  findUnique: vi.fn<(...a: unknown[]) => Promise<{ answerText: string } | null>>(),
}));
vi.mock('@/lib/db', () => ({ db: { formationFreeAnswer: { findUnique } } }));

import { COPY } from './copy';
import {
  etapeOuverte,
  etatModule,
  moduleOuvert,
  preuvesDuModule,
  seanceOuverte,
  seancePassee,
  type ActesModule,
} from './etats';
import { CLE_ENTREE, cleSeance, clesDesSeances, EvenementSchema, UNIT_KEY_MAX } from './evenements';
import { faitsDepuisCles, ouEnEst, type LigneJournal } from './faits';
import { moduleDontRevientLaPhrase, MOMENT_SEANCE, phraseARelire } from './fin-du-module';
import { chaineOuverte, moduleParcours, type ModuleId, type TypeEtape } from './parcours';
import { etapesDuModule } from './vue-parcours';
import { TOUS } from './tous-publies.test-aide';

const USER = 'usr_fictif_1000000001';
const M1: ModuleId = 'independance-education';
const M2: ModuleId = 'parametres-tradingview';
const M3: ModuleId = 'prop-firms';
type Actes = Readonly<Partial<Record<ModuleId, ActesModule>>>;
/** Every step of the module submitted: its last step is what opens the next module. */
const franchi = (id: ModuleId): ActesModule => ({
  soumis: new Set(moduleParcours(id).etapes.map((e) => e.type)),
  videoValidee: true,
});
const rien = (seanceRangee = false): ActesModule => ({
  soumis: new Set<TypeEtape>(),
  videoValidee: false,
  ...(seanceRangee ? { seanceRangee } : {}),
});
const premiere = (id: ModuleId) => moduleParcours(id).etapes[0]!;
const seconde = (id: ModuleId) => moduleParcours(id).etapes[1]!;

beforeEach(() => {
  findUnique.mockReset();
});

describe('la porte du retour sur sa phrase (etats.ts), sur le parcours réel', () => {
  it('module 1 : aucun retour, jamais dû, sa première étape ouverte à la première visite', () => {
    expect(seancePassee(M1, {})).toBe(true);
    expect(seanceOuverte(M1, {})).toBe(false);
    expect(etapeOuverte(premiere(M1), preuvesDuModule(M1, {}, TOUS))).toBe(true);
  });

  it('module 2 après la fin du module 1 : le retour est dû, aucune étape ouverte, aucune preuve', () => {
    const actes: Actes = { [M1]: franchi(M1) };
    expect(moduleOuvert(M2, actes, TOUS)).toBe(true);
    expect(seanceOuverte(M2, actes)).toBe(true);
    expect(preuvesDuModule(M2, actes, TOUS).size).toBe(0);
    expect(etapeOuverte(premiere(M2), preuvesDuModule(M2, actes, TOUS))).toBe(false);
  });

  it('son retour rangé : la première étape du module 2 s ouvre, la suivante reste fermée', () => {
    const actes: Actes = { [M1]: franchi(M1), [M2]: rien(true) };
    expect(seanceOuverte(M2, actes)).toBe(false);
    expect(etapeOuverte(premiere(M2), preuvesDuModule(M2, actes, TOUS))).toBe(true);
    expect(etapeOuverte(seconde(M2), preuvesDuModule(M2, actes, TOUS))).toBe(false);
  });

  it('un module commencé avant cette porte garde ses étapes ouvertes, sans retour demandé', () => {
    const actes: Actes = {
      [M1]: franchi(M1),
      [M2]: { soumis: new Set<TypeEtape>([premiere(M2).type]), videoValidee: true },
    };
    expect(seancePassee(M2, actes)).toBe(true);
    expect(seanceOuverte(M2, actes)).toBe(false);
    expect(etapeOuverte(seconde(M2), preuvesDuModule(M2, actes, TOUS))).toBe(true);
  });

  it('le module 1 pas fini : aucun retour dû, et un retour rangé n ouvre rien', () => {
    const actes: Actes = {
      [M1]: { soumis: new Set<TypeEtape>([premiere(M1).type]), videoValidee: true },
      [M2]: rien(true),
    };
    expect(seanceOuverte(M2, actes)).toBe(false);
    expect(preuvesDuModule(M2, actes, TOUS).size).toBe(0);
  });

  it('le module 3 attend aussi le retour sur la phrase du module 2, puis s ouvre', () => {
    const avant: Actes = { [M1]: franchi(M1), [M2]: { ...franchi(M2), seanceRangee: true } };
    expect(seanceOuverte(M3, avant)).toBe(true);
    expect(etapeOuverte(premiere(M3), preuvesDuModule(M3, avant, TOUS))).toBe(false);
    expect(
      etapeOuverte(premiere(M3), preuvesDuModule(M3, { ...avant, [M3]: rien(true) }, TOUS)),
    ).toBe(true);
  });

  it('le retour seul ne valide rien et ne retire rien : le module 2 reste « à faire »', () => {
    expect(etatModule(moduleParcours(M2), rien(true))).toBe('a-faire');
    expect(etatModule(moduleParcours(M2), rien())).toBe('a-faire');
  });

  it('sa phrase revient du module d avant lui dans la chaîne ; le module 1 n en a aucune', () => {
    expect(moduleDontRevientLaPhrase(M1)).toBeNull();
    expect(moduleDontRevientLaPhrase(M2)).toBe(M1);
    expect(moduleDontRevientLaPhrase(M3)).toBe(M2);
  });
});

describe('la clé du retour dans le contrat du journal (evenements.ts)', () => {
  it('une par module ouvert après le premier, jamais le module 1 ni un module à venir, chacune dans la colonne', () => {
    const attendues = chaineOuverte()
      .slice(1)
      .map((m) => `${m.id}.seance`);
    expect(clesDesSeances()).toEqual(attendues);
    expect(cleSeance(M2)).toBe(`${M2}.seance`);
    expect(clesDesSeances()).not.toContain(`${M1}.seance`);
    expect(clesDesSeances()).not.toContain('gestion-du-risque.seance');
    for (const k of clesDesSeances()) expect(k.length).toBeLessThanOrEqual(UNIT_KEY_MAX);
  });

  it('le contrat accepte la complétion du retour d un module servi après le premier, et refuse les autres', () => {
    const accepte = (unitKey: string) =>
      EvenementSchema.safeParse({
        kind: 'unite_completee',
        eventKey: '00000000-0000-4000-8000-000000000001',
        occurredAt: '2026-11-03T08:00:00Z',
        unitKey,
        payload: {},
      }).success;
    expect(accepte(`${M2}.seance`)).toBe(true);
    expect(accepte(`${M3}.seance`)).toBe(true);
    expect(accepte(`${M1}.seance`)).toBe(false);
    expect(accepte('gestion-du-risque.seance')).toBe(false);
    expect(accepte(`${M2}.seances`)).toBe(false);
  });

  it('son moment, fige : un moment déplacé rendrait orphelin chaque retour déjà rangé', () => {
    expect(MOMENT_SEANCE).toBe('seance');
  });
});

describe('les faits et la position du membre (faits.ts)', () => {
  const J = (kind: string, unitKey: string | null): LigneJournal => ({
    kind,
    unitKey,
    premier: new Date('2026-11-03T08:00:00Z'),
    dernier: new Date('2026-11-03T08:00:00Z'),
  });
  const MAINTENANT = new Date('2026-11-03T09:00:00Z');
  const tout = (id: ModuleId) =>
    moduleParcours(id).etapes.map((e) => J('unite_completee', `${id}.${e.type}`));
  const journal = [J('unite_deverrouillee', CLE_ENTREE), ...tout(M1)];
  const lu = (j: readonly LigneJournal[]) => ({
    journal: j,
    derniereReponse: null,
    derniereTentative: null,
  });

  it('la complétion du retour marque son module, sans aucune étape soumise ; une clé que le contrat refuse ne compte pas', () => {
    const f = faitsDepuisCles(
      [`${M2}.seance`, 'module-inconnu.seance', `${M1}.seance`, 'gestion-du-risque.seance'],
      true,
    );
    expect(f.actes[M2]).toEqual({ soumis: new Set(), videoValidee: false, seanceRangee: true });
    expect(Object.keys(f.actes)).toEqual([M2]);
  });

  it('le module 1 fini : il en est au module 2, en attente de son retour, sans étape', () => {
    expect(ouEnEst(lu(journal), MAINTENANT, undefined, TOUS)).toMatchObject({
      module: M2,
      etape: null,
      seance: true,
    });
  });

  it('son retour rangé : il en est à la première étape du module 2', () => {
    expect(
      ouEnEst(lu([...journal, J('unite_completee', `${M2}.seance`)]), MAINTENANT, undefined, TOUS),
    ).toMatchObject({ module: M2, etape: premiere(M2).type, seance: false });
  });

  it('au début du parcours, aucun retour n est attendu (témoin)', () => {
    expect(
      ouEnEst(lu([J('unite_deverrouillee', CLE_ENTREE)]), MAINTENANT, undefined, TOUS),
    ).toMatchObject({
      module: M1,
      seance: false,
    });
  });
});

describe('la vue des étapes du module en attente (vue-parcours.ts)', () => {
  it('sa première étape fermée, ouverte par son retour ; sans retour dû, la même position l ouvre (témoin)', () => {
    const attente = etapesDuModule(
      M2,
      { entreeVue: true, module: M2, etape: null, seance: true },
      undefined,
      TOUS,
    );
    expect(attente[0]!.etat).toBe('fermee');
    expect(attente[0]!.ouvreQuand).toBe(
      COPY['etape.fermee'].replace('{preuve}', () => COPY['preuve.seance']),
    );
    expect(attente.every((e) => e.etat === 'fermee')).toBe(true);
    const ouverte = etapesDuModule(
      M2,
      { entreeVue: true, module: M2, etape: null },
      undefined,
      TOUS,
    );
    expect(ouverte[0]!.etat).toBe('ouverte');
    expect(ouverte[1]!.ouvreQuand).toBe(
      COPY['etape.fermee'].replace(
        '{preuve}',
        () => COPY[`preuve.${seconde(M2).ouvrePar}` as keyof typeof COPY],
      ),
    );
  });
});

describe('sa phrase relue à l ouverture (fin-du-module.ts)', () => {
  it('celle du module d avant, sous sa clé et son moment ; aucune lecture pour le module 1', async () => {
    findUnique.mockResolvedValueOnce({ answerText: 'Phrase fictive du module 1.' });
    expect(await phraseARelire(USER, M2)).toBe('Phrase fictive du module 1.');
    expect(findUnique).toHaveBeenCalledWith({
      where: {
        userId_questionKey_moment: {
          userId: USER,
          questionKey: `${M1}.si-alors`,
          moment: 'si-alors',
        },
      },
      select: { answerText: true },
    });
    findUnique.mockClear();
    expect(await phraseARelire(USER, M1)).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('jamais écrite : null, l écran le dit et « Continuer » ouvre le module', async () => {
    findUnique.mockResolvedValueOnce(null);
    expect(await phraseARelire(USER, M2)).toBeNull();
  });
});
