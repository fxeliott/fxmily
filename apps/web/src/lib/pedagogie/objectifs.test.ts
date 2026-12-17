import { describe, expect, it } from 'vitest';

import {
  aligne,
  espacesFrancaises,
  formeDe,
  OBJECTIFS,
  VERBES,
  VERBES_A_CAPTURE,
} from './objectifs';
import { PARCOURS } from './parcours';

const sansAccents = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '');

/**
 * The law of copy.ts (copy.test.ts « typographie francaise »), on the member's texts: U+00A0 before « : », U+202F before
 * « ; ! ? », a time such as 11:30 left as it is. An earlier check let a « ; » with U+00A0 by.
 */
const INSECABLE = String.fromCodePoint(0xa0);
const FINE = String.fromCodePoint(0x202f);
const heure = (avant: string | undefined, signe: string | undefined, apres: string | undefined) =>
  signe === ':' && /\d/.test(avant ?? '') && /\d/.test(apres ?? '');
const fautes = (texte: string) =>
  [...texte.matchAll(/([\s\S])?([:;!?])(?=([\s\S]?))/g)].flatMap(([, avant, signe, apres]) =>
    avant === (signe === ':' ? INSECABLE : FINE) || heure(avant, signe, apres)
      ? []
      : [JSON.stringify(`${avant ?? ''}${signe}`)],
  );

describe('objectifs', () => {
  it('identifiants uniques et de la forme module.slug', () => {
    const ids = OBJECTIFS.map((o) => o.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const o of OBJECTIFS) expect(o.id).toMatch(new RegExp(`^${o.module}\\.[a-z0-9-]+$`));
  });
  it('chaque contenu commence par son verbe', () => {
    for (const o of OBJECTIFS) expect(sansAccents(o.contenu).startsWith(`${o.verbe} `)).toBe(true);
  });
  it('aucun verbe interdit', () => {
    const interdits = /^(comprendre|savoir|connaitre|maitriser|apprehender|etre sensibilise)/i;
    for (const o of OBJECTIFS) expect(sansAccents(o.contenu)).not.toMatch(interdits);
    for (const v of Object.keys(VERBES)) expect(v).not.toMatch(interdits);
  });
  it('aligne refuse un item dont la forme ne mesure pas le processus', () => {
    const justifier = OBJECTIFS.find((o) => o.verbe === 'justifier')!;
    expect(aligne(justifier, { objectifId: justifier.id, forme: 'compte-rendu' })).toBe(true);
    expect(aligne(justifier, { objectifId: justifier.id, forme: 'test-de-notion' })).toBe(false);
    expect(aligne(justifier, { objectifId: 'autre.objectif', forme: 'compte-rendu' })).toBe(false);
  });
  it('un module decisionnel porte au moins un objectif a reponse construite', () => {
    for (const m of ['comprehension-de-marche', 'analyse-technique-et-gestion'])
      expect(OBJECTIFS.some((o) => o.module === m && formeDe(o).correcteur === 'eliott')).toBe(
        true,
      );
  });
  it('chaque module ouvert porte au moins un objectif, aucun module a venir', () => {
    for (const m of PARCOURS) {
      const n = OBJECTIFS.filter((o) => o.module === m.id).length;
      if (m.etat === 'ouvert') expect(n).toBeGreaterThan(0);
      else expect(n).toBe(0);
    }
  });
  it('chaque notion citee appartient au module de son objectif', () => {
    for (const o of OBJECTIFS)
      for (const n of o.notions) expect(n.startsWith(`${o.module}.`)).toBe(true);
  });
  // A missed recall on a notion shared by two objectives turns both back to « pas encore ».
  it('une notion dans un seul objectif de son module', () => {
    const vues = new Map<string, string>();
    const doubles: string[] = [];
    for (const o of OBJECTIFS)
      for (const n of o.notions) {
        const deja = vues.get(n);
        if (deja !== undefined) doubles.push(`${n} : ${deja} et ${o.id}`);
        vues.set(n, o.id);
      }
    expect(doubles).toEqual([]);
  });
  it('chaque objectif a son texte pour le membre, sauf celui qu aucune carte ne porte', () => {
    expect(OBJECTIFS.filter((o) => !o.texte).map((o) => o.id)).toEqual([
      'independance-education.situer-son-profil',
    ]);
  });
  it('les textes du membre suivent la loi des espaces de copy.ts : insecable avant :, fine avant ; ! ?', () => {
    expect(OBJECTIFS.filter((o) => o.texte?.includes(':')).length).toBeGreaterThan(0);
    expect(OBJECTIFS.flatMap((o) => fautes(o.texte ?? '').map((f) => `${o.id} ${f}`))).toEqual([]);
    expect(espacesFrancaises('a : b ; c ! d ? e 11:30')).toBe(
      `a${INSECABLE}: b${FINE}; c${FINE}! d${FINE}? e 11:30`,
    );
  });
  it('les verbes a capture sont des verbes de compte rendu : placer et tracer', () => {
    expect([...VERBES_A_CAPTURE].sort()).toEqual(['placer', 'tracer']);
    for (const v of VERBES_A_CAPTURE) expect(VERBES[v]).toBe('compte-rendu');
  });
});
