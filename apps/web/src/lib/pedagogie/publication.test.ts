import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it, vi } from 'vitest';

/**
 * The single source of what a member can open. The structure
 * (`PARCOURS`, `chaineOuverte`) keeps its open modules ; `PUBLIES` says which of them are published.
 * Two states on every function these tests touch: « module 1 alone » (the real state) and « modules 1
 * and 2 ». Fictive journal only, no base: `ouEnEst` is pure.
 */
vi.mock('@/lib/db', () => ({ db: {} }));

import { relectureAnnoncee } from '@/lib/legal/preavis-formation';

import { moduleOuvert, preuvesDuModule, type ActesModule } from './etats';
import { CLE_ENTREE, cleSeance } from './evenements';
import { ouEnEst, type LigneJournal, type Lu } from './faits';
import {
  chaineOuverte,
  chainePubliee,
  moduleParcours,
  ORDRE,
  PUBLICATION,
  publication,
  PUBLIES,
  type ModuleId,
} from './parcours';

const M1: ModuleId = 'independance-education';
const M2: ModuleId = 'parametres-tradingview';
const CHAINE = chaineOuverte().map((m) => m.id);
const SEUL = publication([M1]);
const UN_ET_DEUX = publication([M1, M2]);

type Actes = Readonly<Partial<Record<ModuleId, ActesModule>>>;
/** Every step of a module submitted. */
const franchi = (m: ModuleId): ActesModule => ({
  soumis: new Set(moduleParcours(m).etapes.map((e) => e.type)),
  videoValidee: true,
});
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

describe('la source unique : l etat reel', () => {
  // The mirror reads more than one text again: no module is published, and nothing opens to all, without the sentence
  // that names them (`ouverture-core.test.ts`).
  it('la page de confidentialite dit que ses textes sont relus, avant tout autre module', () => {
    expect(relectureAnnoncee()).toBe(true);
  });

  it('PUBLIES vaut exactement le module 1, et la publication par defaut le suit', () => {
    expect(PUBLIES).toEqual([M1]);
    expect([...PUBLICATION]).toEqual([M1]);
    expect(chainePubliee().map((m) => m.id)).toEqual([M1]);
  });

  it('la chaine publiee suit la publication passee, dans l ordre de la structure', () => {
    expect(chainePubliee(UN_ET_DEUX).map((m) => m.id)).toEqual([M1, M2]);
    expect(chainePubliee(publication(CHAINE))).toEqual(chaineOuverte());
  });
});

describe('publication : les refus au chargement', () => {
  it('refuse un module qui n est pas ouvert dans la structure', () => {
    const aVenir = ORDRE.find((id) => moduleParcours(id).etat === 'a-venir');
    expect(aVenir).toBeDefined();
    expect(() => publication([...CHAINE, aVenir!])).toThrow(/pas ouvert dans la structure/);
  });

  it('refuse une liste qui n est pas un debut de la chaine ouverte : publier le 3 sans le 2', () => {
    expect(() => publication([CHAINE[0]!, CHAINE[2]!])).toThrow(/pas le module 2 de la chaîne/);
    expect(() => publication([M2])).toThrow(/pas le module 1 de la chaîne/);
    expect(() => publication([M1, M1])).toThrow(/pas le module 2 de la chaîne/);
  });

  it('refuse une liste vide : le module 1 est toujours publie', () => {
    expect(() => publication([])).toThrow(/publication vide/);
  });
});

const SRC = fileURLToPath(new URL('../../', import.meta.url));
function fichiers(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? fichiers(join(dir, e.name))
      : /\.(?:tsx?|mjs|cjs|js)$/.test(e.name)
        ? [relative(SRC, join(dir, e.name)).split(sep).join('/')]
        : [],
  );
}

describe('lecture du code : une seule source', () => {
  it('ni PUBLIES ni publication( hors de parcours.ts et des fichiers de test : la production ne passe jamais p', () => {
    const MOTIF = /\bPUBLIES\b|\bpublication\(/;
    const lus = fichiers(SRC);
    // The detector reads the real source: it sees the single source itself.
    expect(lus).toContain('lib/pedagogie/parcours.ts');
    expect(MOTIF.test(readFileSync(join(SRC, 'lib/pedagogie/parcours.ts'), 'utf8'))).toBe(true);
    const fautifs = lus.filter(
      (f) =>
        f !== 'lib/pedagogie/parcours.ts' &&
        !/\.test(-aide)?\.tsx?$/.test(f) &&
        MOTIF.test(readFileSync(join(SRC, f), 'utf8')),
    );
    expect(fautifs).toEqual([]);
  });

  it('ni PUBLIES ni publication( dans apps/web/scripts, et l aide TOUS importee par des fichiers de test seulement', () => {
    const MOTIF = /\bPUBLIES\b|\bpublication\(/;
    const scripts = fichiers(fileURLToPath(new URL('../../../scripts/', import.meta.url)));
    expect(scripts).toContain('../scripts/formation-ouverture.ts');
    expect(scripts.filter((f) => MOTIF.test(readFileSync(join(SRC, f), 'utf8')))).toEqual([]);
    const AIDE = /tous-publies\.test-aide/;
    const lus = fichiers(SRC);
    expect(lus).toContain('lib/pedagogie/tous-publies.test-aide.ts');
    expect(
      lus.filter(
        (f) => !/\.test(-aide)?\.tsx?$/.test(f) && AIDE.test(readFileSync(join(SRC, f), 'utf8')),
      ),
    ).toEqual([]);
  });
});

describe('module 1 seul, puis modules 1 et 2 : chaque fonction touchee', () => {
  const apres1: Actes = { [M1]: franchi(M1) };
  /** Module 1 done and his return on the sentence stored under module 2. */
  const pret: Actes = {
    [M1]: franchi(M1),
    [M2]: { soumis: new Set(), videoValidee: false, seanceRangee: true },
  };

  it('moduleOuvert : le module 2 reste ferme tant qu il n est pas publie', () => {
    expect(moduleOuvert(M1, {}, SEUL)).toBe(true);
    expect(moduleOuvert(M2, apres1, SEUL)).toBe(false);
    expect(moduleOuvert(M2, apres1)).toBe(false);
    expect(moduleOuvert(M2, apres1, UN_ET_DEUX)).toBe(true);
    expect(moduleOuvert(M2, {}, UN_ET_DEUX)).toBe(false);
  });

  it('preuvesDuModule(module 2) : vide meme avec le module 1 franchi et le retour range', () => {
    expect([...preuvesDuModule(M2, pret, SEUL)]).toEqual([]);
    expect([...preuvesDuModule(M2, pret)]).toEqual([]);
    expect([...preuvesDuModule(M2, pret, UN_ET_DEUX)]).toEqual([
      moduleParcours(M2).etapes[0]!.ouvrePar,
    ]);
    expect([...preuvesDuModule(M1, {}, SEUL)]).toEqual([...preuvesDuModule(M1, {}, UN_ET_DEUX)]);
    expect(preuvesDuModule(M1, {}, SEUL).size).toBeGreaterThan(0);
  });

  it('ouEnEst apres le module 1 : module nul et retour attendu sur le module 2 ; avec 1 et 2, le module 2 et sa seance', () => {
    const fini1 = lu([ENTREE, ...tout(M1)]);
    const attendu = { module: null, etape: null, seance: false, retourAttendu: M2 };
    expect(ouEnEst(fini1, MAINTENANT, undefined, SEUL)).toMatchObject(attendu);
    expect(ouEnEst(fini1, MAINTENANT)).toMatchObject(attendu);
    expect(ouEnEst(fini1, MAINTENANT, undefined, UN_ET_DEUX)).toMatchObject({
      module: M2,
      etape: null,
      seance: true,
      retourAttendu: null,
    });
  });

  it('ouEnEst, le retour range : plus rien d attendu seul ; avec 1 et 2, la premiere etape du module 2', () => {
    const range = lu([ENTREE, ...tout(M1), fait(cleSeance(M2))]);
    expect(ouEnEst(range, MAINTENANT, undefined, SEUL)).toMatchObject({
      module: null,
      seance: false,
      retourAttendu: null,
    });
    expect(ouEnEst(range, MAINTENANT, undefined, UN_ET_DEUX)).toMatchObject({
      module: M2,
      etape: moduleParcours(M2).etapes[0]!.type,
      seance: false,
      retourAttendu: null,
    });
  });

  it('ouEnEst au depart : le module 1 dans les deux etats, rien d attendu', () => {
    for (const p of [SEUL, UN_ET_DEUX])
      expect(ouEnEst(lu([ENTREE]), MAINTENANT, undefined, p)).toMatchObject({
        module: M1,
        retourAttendu: null,
      });
  });
});
