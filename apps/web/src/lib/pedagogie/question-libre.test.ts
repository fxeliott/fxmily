import { describe, expect, it } from 'vitest';

import type { Lecon } from './lecon/schema';
import { cleQuestionLibre, ENONCE_MAX, enonceServi, questionValide } from './question-libre';

/**
 * Phase 06, WP3c: the one derivation of a free question key, shared by the card and the action, and
 * the statement the server re-reads in the served card. Fictive module content, invented texts only.
 */

const M = 'independance-education' as const;
const ENONCE = 'Question inventée pour ce banc ?';

const lecon = (
  attributs: Record<string, string>,
  texte = ENONCE,
  module: string = M,
  carte = 'carte-fictive',
): Lecon =>
  ({
    module,
    carte,
    videoId: '1000000001',
    premiereDuModule: true,
    objectif: 'independance-education.juger-sur-le-plan',
    notions: [],
    noeuds: [{ nature: 'bloc', bloc: { type: 'question-libre', attributs, texte } }],
  }) as unknown as Lecon;

describe('clé de la question libre', () => {
  it('la clé est <module>.<id>, moment carte par défaut', () => {
    expect(cleQuestionLibre(M, { id: 'question-fictive' })).toEqual({
      questionKey: `${M}.question-fictive`,
      moment: 'carte',
    });
  });

  it('sans attribut id, aucune clé : jamais dérivée du nom de la carte', () => {
    expect(cleQuestionLibre(M, { moment: 'avant' })).toBeNull();
  });

  it('une clé hors motif, un moment inconnu, un énoncé vide ou trop long ne sont pas valides', () => {
    expect(questionValide(`${M}.question-fictive`, 'carte', ENONCE)).toBe(true);
    expect(questionValide(`${M}.Question`, 'carte', ENONCE)).toBe(false);
    expect(questionValide(`${M}.question-fictive`, 'pendant', ENONCE)).toBe(false);
    expect(questionValide(`${M}.question-fictive`, 'carte', '')).toBe(false);
    expect(questionValide(`${M}.question-fictive`, 'carte', 'x'.repeat(ENONCE_MAX + 1))).toBe(
      false,
    );
  });
});

describe('énoncé relu dans la carte servie', () => {
  it('rend le texte du bloc de même clé et de même moment', () => {
    const lecons = [lecon({ id: 'question-fictive' })];
    expect(enonceServi(lecons, M, `${M}.question-fictive`, 'carte')).toBe(ENONCE);
  });

  it('une clé absente ou un autre moment ne rendent rien', () => {
    const lecons = [lecon({ id: 'question-fictive', moment: 'apres' })];
    expect(enonceServi(lecons, M, `${M}.autre-question`, 'apres')).toBeNull();
    expect(enonceServi(lecons, M, `${M}.question-fictive`, 'avant')).toBeNull();
  });

  it('une leçon d un autre module n est jamais lue', () => {
    const lecons = [lecon({ id: 'question-fictive' }, ENONCE, 'prop-firms')];
    expect(enonceServi(lecons, M, `${M}.question-fictive`, 'carte')).toBeNull();
  });

  it('un énoncé que la carte refuserait n est jamais servi', () => {
    const lecons = [lecon({ id: 'question-fictive' }, 'x'.repeat(ENONCE_MAX + 1))];
    expect(enonceServi(lecons, M, `${M}.question-fictive`, 'carte')).toBeNull();
  });
});

describe('clés figées par question, jamais tirées du nom de la carte', () => {
  it('une carte renommée garde la clé de sa question : la réponse stockée reste la sienne', () => {
    for (const carte of ['carte-fictive', 'carte-fictive-renommee'])
      expect(
        enonceServi(
          [lecon({ id: 'question-fictive' }, ENONCE, M, carte)],
          M,
          `${M}.question-fictive`,
          'carte',
        ),
      ).toBe(ENONCE);
  });

  it('un bloc sans id n est jamais servi, pas même sous le nom de sa carte', () => {
    const lecons = [lecon({ moment: 'carte' })];
    expect(enonceServi(lecons, M, `${M}.carte-fictive`, 'carte')).toBeNull();
  });
});
