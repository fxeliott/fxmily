import { describe, expect, it, vi } from 'vitest';

/**
 * What the member SEES of the publication. Two states on every public function of
 * `vue-parcours.ts` (and `modulesSansVideo`): « module 1 alone » (the real state, by default) and « modules 1 and 2 ».
 * After module 1, `ouEnEst` names no module ; that null must never read as « every module done ».
 * Fictive journal only, no base: `ouEnEst` is pure.
 */
vi.mock('@/lib/db', () => ({ db: {} }));

import { modulesSansVideo } from '@/components/pedagogie/methode-vue';

import { COPY } from './copy';
import { palierAtteint } from './etats';
import { CLE_ENTREE, cleSeance } from './evenements';
import { ouEnEst, type LigneJournal, type Lu } from './faits';
import { chaineOuverte, moduleParcours, ORDRE, publication, type ModuleId } from './parcours';
import { TOUS } from './tous-publies.test-aide';
import {
  etapesDuModule,
  methodeDuParcours,
  moduleSuivant,
  moduleSuivantPublie,
  resumeParcours,
  stationsDuParcours,
} from './vue-parcours';

const M1: ModuleId = 'independance-education';
const M2: ModuleId = 'parametres-tradingview';
const SEUL = publication([M1]);
const UN_ET_DEUX = publication([M1, M2]);

const D0 = new Date(Date.UTC(2026, 0, 5, 9));
const MAINTENANT = new Date(D0.getTime() + 86_400_000);
const J = (kind: string, unitKey: string): LigneJournal => ({
  kind,
  unitKey,
  premier: D0,
  dernier: D0,
});
const ENTREE = J('unite_deverrouillee', CLE_ENTREE);
const fait = (cle: string) => J('unite_completee', cle);
const tout = (m: ModuleId) => moduleParcours(m).etapes.map((e) => fait(`${m}.${e.type}`));
const lu = (journal: readonly LigneJournal[]): Lu => ({
  journal,
  derniereReponse: null,
  derniereTentative: null,
});
const AVANT = { entreeVue: false, module: null, etape: null } as const;
const A_VENIR = COPY['etat-ecran.module-a-venir.titre'];

describe('le module 1 fini, dans l etat reel (le module 1 seul)', () => {
  const fini1 = ouEnEst(lu([ENTREE, ...tout(M1)]), MAINTENANT);

  it('aucune etape des modules 2 a 7, le module 1 fait et six modules a venir, le resume du seul module 1', () => {
    expect(fini1.module).toBeNull();
    for (const m of ORDRE.slice(1)) expect(etapesDuModule(m, fini1)).toEqual([]);
    expect(stationsDuParcours(fini1).map((s) => s.etat)).toEqual([
      'fait',
      ...Array(6).fill('a-venir'),
    ]);
    expect(resumeParcours(fini1)).toEqual({ franchis: 1, total: 7, ouverts: 1, duree: '19 min' });
  });
});

describe('module 1 seul, puis modules 1 et 2 : chaque fonction publique des vues', () => {
  it('stationsDuParcours : 2 a 7 a venir, puis 3 a 7 ; un module non publie sans duree, ni promesse, ni etape', () => {
    const seul = stationsDuParcours(AVANT, SEUL);
    expect(seul.map((s) => s.etat)).toEqual(['courant', ...Array(6).fill('a-venir')]);
    for (const s of seul.slice(1)) {
      expect(s).toMatchObject({ dureeSec: null, meta: A_VENIR, promesse: null });
      expect(s.etapes).toEqual({ total: 0, faites: 0, ouverte: false });
    }
    expect(stationsDuParcours(AVANT)).toEqual(seul);
    const deux = stationsDuParcours(AVANT, UN_ET_DEUX);
    expect(deux.map((s) => s.etat)).toEqual(['courant', 'plus-tard', ...Array(5).fill('a-venir')]);
    expect(deux[1]!.dureeSec).not.toBeNull();
    expect(deux[1]!.promesse).not.toBeNull();
    expect(deux[1]!.etapes.total).toBe(moduleParcours(M2).etapes.length);
  });

  it('stationsDuParcours, le membre sur le module 2 publie : ses etapes comptees, la premiere ouverte', () => {
    const sur2 = ouEnEst(
      lu([ENTREE, ...tout(M1), fait(cleSeance(M2))]),
      MAINTENANT,
      undefined,
      UN_ET_DEUX,
    );
    const s = stationsDuParcours(sur2, UN_ET_DEUX);
    expect(s.map((x) => x.etat)).toEqual(['fait', 'courant', ...Array(5).fill('a-venir')]);
    expect(s[1]!.etapes).toEqual({
      total: moduleParcours(M2).etapes.length,
      faites: 0,
      ouverte: true,
    });
  });

  it('resumeParcours : 19 min, puis 57 min ; la duree des seuls modules publies', () => {
    expect(resumeParcours(AVANT, SEUL).duree).toBe('19 min');
    expect(resumeParcours(AVANT).duree).toBe('19 min');
    expect(resumeParcours(AVANT, UN_ET_DEUX).duree).toBe('57 min');
    expect(resumeParcours(AVANT, TOUS).duree).toBe('3 h 03');
  });

  it('etapesDuModule(module 2) : vide, puis sa chaine', () => {
    const fini1 = ouEnEst(lu([ENTREE, ...tout(M1)]), MAINTENANT, undefined, UN_ET_DEUX);
    expect(etapesDuModule(M2, AVANT, [], SEUL)).toEqual([]);
    expect(etapesDuModule(M2, fini1, [], SEUL)).toEqual([]);
    expect(etapesDuModule(M2, fini1, [], UN_ET_DEUX).map((e) => e.type)).toEqual(
      moduleParcours(M2).etapes.map((e) => e.type),
    );
    expect(etapesDuModule(M1, AVANT, [], SEUL)).toEqual(etapesDuModule(M1, AVANT, [], UN_ET_DEUX));
  });

  it('methodeDuParcours et modulesSansVideo : aucun compte rendu ni module sans video tant que 4, 5 et 3 sont a venir', () => {
    expect(methodeDuParcours(SEUL).avecCompteRendu).toEqual([]);
    expect(methodeDuParcours().avecCompteRendu).toEqual([]);
    expect(methodeDuParcours(UN_ET_DEUX).avecCompteRendu).toEqual([]);
    expect(methodeDuParcours(TOUS).avecCompteRendu).toEqual([4, 5]);
    expect(methodeDuParcours(SEUL).etapes.length).toBeGreaterThan(0);
    expect(modulesSansVideo(SEUL)).toEqual([]);
    expect(modulesSansVideo()).toEqual([]);
    expect(modulesSansVideo(UN_ET_DEUX)).toEqual([]);
    expect(modulesSansVideo(TOUS)).toEqual([3]);
  });

  it('moduleSuivantPublie(module 1) : nul, puis le module 2 ; moduleSuivant reste structurel', () => {
    expect(moduleSuivantPublie(M1, SEUL)).toBeNull();
    expect(moduleSuivantPublie(M1)).toBeNull();
    expect(moduleSuivantPublie(M1, UN_ET_DEUX)).toBe(M2);
    expect(moduleSuivantPublie(M2, UN_ET_DEUX)).toBeNull();
    expect(moduleSuivant(M1)).toBe(M2);
  });
});

describe('retourAttendu : le premier module NON publie, et lui seul', () => {
  it('un compte qui a fini les modules 1 et 2 avant le lot, son retour range : rien d attendu sur le module 3', () => {
    const avance = lu([ENTREE, ...tout(M1), fait(cleSeance(M2)), ...tout(M2)]);
    expect(ouEnEst(avance, MAINTENANT, undefined, SEUL).retourAttendu).toBeNull();
    expect(ouEnEst(avance, MAINTENANT).retourAttendu).toBeNull();
  });

  // TEST-CORRIGE: this test expected module 2 for a module 2 begun before the gate, a state where
  // `seancePassee` (etats.ts, product decision: a module already begun keeps its steps open) says the return is
  // passed. The rule is « the first module NOT published, and only if its return is due »: here nothing, never module 3.
  it('le module 2 commence avant la porte, sans retour range : sa seance est passee, rien d attendu, jamais le module 3', () => {
    const sansRetour = lu([ENTREE, ...tout(M1), ...tout(M2)]);
    expect(ouEnEst(sansRetour, MAINTENANT, undefined, SEUL).retourAttendu).toBeNull();
    expect(ouEnEst(sansRetour, MAINTENANT).retourAttendu).toBeNull();
  });

  it('le module 1 seul fini : le module 2 attendu ; modules 1 et 2 publies, le module 2 fini : le module 3, et lui seul', () => {
    expect(ouEnEst(lu([ENTREE, ...tout(M1)]), MAINTENANT, undefined, SEUL).retourAttendu).toBe(M2);
    const M3 = chaineOuverte()[2]!.id;
    const fini2 = lu([ENTREE, ...tout(M1), fait(cleSeance(M2)), ...tout(M2)]);
    expect(ouEnEst(fini2, MAINTENANT, undefined, UN_ET_DEUX).retourAttendu).toBe(M3);
    expect(ouEnEst(fini2, MAINTENANT, undefined, SEUL).retourAttendu).toBeNull();
  });
});

describe('etatModule sans p : son seul lecteur est le palier', () => {
  it('palierAtteint ne compte que « valide » : a-faire et nul y pesent pareil, la publication n y change rien', () => {
    const aFaire = Object.fromEntries(ORDRE.map((id) => [id, 'a-faire' as const]));
    const nuls = Object.fromEntries(ORDRE.map((id) => [id, null]));
    for (const n of [0, 1, 2, 5, 99]) expect(palierAtteint(aFaire, n)).toBe(palierAtteint(nuls, n));
    const fini1 = lu([ENTREE, ...tout(M1)]);
    expect(ouEnEst(fini1, MAINTENANT, undefined, SEUL).palier).toBe(
      ouEnEst(fini1, MAINTENANT, undefined, TOUS).palier,
    );
  });
});

describe('retour range avec le module 1 seul, puis le module 2 publie', () => {
  it('le retour se range sous la cle du module 2 : publie, il s ouvre sans reposer la question', () => {
    const range = lu([ENTREE, ...tout(M1), fait(cleSeance(M2))]);
    const seul = ouEnEst(range, MAINTENANT, undefined, SEUL);
    expect([seul.module, seul.retourAttendu ?? null]).toEqual([null, null]);
    for (const p of [UN_ET_DEUX, TOUS]) {
      const ou = ouEnEst(range, MAINTENANT, undefined, p);
      expect([ou.module, ou.seance]).toEqual([M2, false]);
    }
    // Witness: without his return, module 2 published asks it first.
    const du = ouEnEst(lu([ENTREE, ...tout(M1)]), MAINTENANT, undefined, UN_ET_DEUX);
    expect([du.module, du.seance]).toEqual([M2, true]);
  });
});
