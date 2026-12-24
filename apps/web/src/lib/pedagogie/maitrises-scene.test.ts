import { describe, expect, it } from 'vitest';

import { archeDuControle, placesDuModule } from './fin-en-arche';
import { sceneDesMaitrises } from './maitrises-scene';

const g = (cle: string, jour: string) => ({ cle, gagneLe: new Date(`${jour}T12:00:00Z`) });
const MAINTENANT = new Date('2026-03-01T12:00:00Z');
const GAINS = [
  g('palier:la-preparation:1', '2026-01-19'),
  g('palier:le-cadre:1', '2026-01-09'),
  g('niveau:installe', '2026-01-19'),
];

describe('the road of his gains, from their own dates', () => {
  it('no gain: nothing to go back to, the next step is said', () => {
    const s = sceneDesMaitrises([], MAINTENANT);
    expect(s.etapes).toEqual([]);
    expect(s.niveau).toBe(-1);
    expect(s.gains.flat().every((x) => x === null)).toBe(true);
    expect(s.prochaine).toEqual({ nom: 'Installé', reste: 'Il te reste 2 familles à acquérir.', capture: null }); // prettier-ignore
  });

  it('one stop a day, in the order of time whatever the order of the rows, with the level of that day', () => {
    const s = sceneDesMaitrises(GAINS, MAINTENANT);
    expect(s.etapes.map((e) => [e.date, e.niveau, e.estNiveau])).toEqual([
      ['9 janv.', 'Pas encore de niveau', false],
      ['19 janv.', 'Installé', true],
    ]);
    expect(s.etapes[1]!.dit).toBe('La préparation\u00a0: palier Acquis. Niveau Installé.');
    expect(s.etapes[0]!.t).toBeGreaterThan(0);
    expect(s.etapes[0]!.t).toBeLessThan(s.etapes[1]!.t);
    expect(s.gains[0]![0]).toBe(s.etapes[0]!.t);
    expect(s.niveaux).toEqual([s.etapes[1]!.t]);
  });

  it('a gain dated after now never leaves the line, and a key this version does not know draws nothing', () => {
    const s = sceneDesMaitrises([g('palier:le-cadre:1', '2026-03-09'), g('palier:inconnue:1', '2026-02-01')], MAINTENANT); // prettier-ignore
    expect(s.gains[0]![0]).toBe(1);
    expect(s.etapes).toHaveLength(1);
  });

  it('a family only his captures can win is never one he still has to acquire', () => {
    const s = sceneDesMaitrises(
      [
        ...GAINS,
        ...['le-cadre:2', 'la-preparation:2', 'le-risque-et-le-compte:1', 'la-lecture-du-marche:1'].map((x) => g(`palier:${x}`, '2026-02-10')), // prettier-ignore
        g('niveau:lecteur-de-marche', '2026-02-10'),
      ],
      MAINTENANT,
    );
    expect(s.vises).toEqual([0, 0, 2, 2, 1, 0, 1, 1]);
    expect(s.captures).toEqual([false, false, false, false, false, true, false, false]);
    expect(s.prochaine!.reste).toBe('Il te reste 3 familles à acquérir et 2 familles à ancrer.');
    expect(s.prochaine!.capture).toMatch(/^La famille Les zones et l'entrée se gagne avec tes captures/); // prettier-ignore
  });
});

describe('the arch of the check', () => {
  const v = (id: string, etat: 'acquis' | 'pas-encore') => ({ id, texte: `Texte ${id}`, etat });
  const e = (id: string, etat: 'je-sais-le-faire' | 'je-ne-sais-pas' | null) => ({ id, objectif: `Dit ${id}`, etat }); // prettier-ignore

  it('opens on the objective where he and his answers are the furthest apart, whichever way', () => {
    const a = archeDuControle(
      [v('a', 'acquis'), v('b', 'pas-encore'), v('c', 'acquis')],
      [e('a', 'je-sais-le-faire'), e('b', 'je-sais-le-faire'), e('c', 'je-ne-sais-pas')],
    )!;
    expect(a.premiere).toBe(2);
    expect(a.vue).toEqual({
      quoi: 'controle',
      toi: ['je-sais-le-faire', 'je-sais-le-faire', 'je-ne-sais-pas'],
      reponses: ['acquis', 'pas-encore', 'acquis'],
    });
  });

  it('an objective he never assessed claims nothing ; the check not read leaves what he said ; neither, no arch', () => {
    expect(archeDuControle([v('a', 'acquis')], [])!.vue).toMatchObject({ toi: [null] });
    expect(archeDuControle([], [e('a', null)])!.vue).toEqual({ quoi: 'range', etats: [null] });
    expect(archeDuControle([], [])).toBeNull();
  });

  it('the next module shows as many places as it has objectives', () => {
    expect(placesDuModule('parametres-tradingview')).toBe(4);
    expect(placesDuModule('prop-firms')).toBe(7);
    expect(placesDuModule('gestion-du-risque')).toBe(4);
  });
});
