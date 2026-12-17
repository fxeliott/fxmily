import { describe, expect, it } from 'vitest';

import {
  chaineOuverte,
  MODULES,
  numeroAffiche,
  ORDRE,
  PARCOURS,
  PREUVE_PRODUITE,
} from './parcours';

describe('parcours', () => {
  it('ORDRE est une permutation des sept slugs', () => {
    expect([...ORDRE].sort()).toEqual([...MODULES].sort());
    expect(new Set(ORDRE).size).toBe(MODULES.length);
    expect(PARCOURS.map((m) => m.id).sort()).toEqual([...MODULES].sort());
  });
  it('numeros affiches calcules depuis ORDRE', () => {
    ORDRE.forEach((id, i) => expect(numeroAffiche(id)).toBe(i + 1));
  });
  it('chaque etape est ouverte par la preuve de la precedente', () => {
    for (const m of PARCOURS)
      m.etapes.forEach((e, i) => {
        if (i > 0) expect(e.ouvrePar).toBe(PREUVE_PRODUITE[m.etapes[i - 1]!.type]);
      });
    const chaine = chaineOuverte();
    expect(chaine[0]!.etapes[0]!.ouvrePar).toBe('premiere-visite');
    for (const m of chaine.slice(1)) expect(m.etapes[0]!.ouvrePar).toBe('module-precedent-franchi');
  });
  it("un module a venir n'entre pas dans la chaine", () => {
    for (const m of PARCOURS.filter((x) => x.etat === 'a-venir')) {
      expect(m.etapes).toHaveLength(0);
      expect(chaineOuverte().map((x) => x.id)).not.toContain(m.id);
    }
  });
  it("aucun identifiant video en double, et l'alias non indexe absent", () => {
    const ids = PARCOURS.flatMap((m) => m.videos.map((v) => v.vimeoId));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).not.toContain(String(1224412913));
  });
  it('la validation de chaque module ouvert porte sur ses propres etapes', () => {
    for (const m of chaineOuverte()) {
      expect(m.validation.length).toBeGreaterThan(0);
      for (const t of m.validation) expect(m.etapes.map((e) => e.type)).toContain(t);
    }
  });
});
