import { describe, expect, it } from 'vitest';

import { EvenementSchema } from '@/lib/pedagogie/evenements';
import { moduleParcours } from '@/lib/pedagogie/parcours';

import { bougiesSynthetiques, exerciceSynthetique } from './exercice-synthetique';
import {
  CLE_PRATIQUE,
  dansLOrdre,
  lireLigne,
  MODULE_PRATIQUE,
  pratiqueOuverte,
  rejuger,
  suivantDe,
} from './pratique';

// SYNTHETIC fixtures only: the repository of the app is public.
const etapes = moduleParcours(MODULE_PRATIQUE).etapes.map((e) => e.type);
const actes = (soumis: readonly (typeof etapes)[number][]) => ({
  [MODULE_PRATIQUE]: { soumis: new Set(soumis), videoValidee: true },
});
const servi = (id: string, difficulte: number) => ({
  id,
  exercice: { ...exerciceSynthetique(), id, difficulte },
});
const ligne = (o: { body?: unknown; contentKey?: string } = {}) => ({
  contentKey: exerciceSynthetique().id,
  body: { exercice: exerciceSynthetique(), bougies: bougiesSynthetiques() },
  hash: 'h',
  ...o,
});

describe('pratique : ouverture', () => {
  it('fermee tant que le module 5 n est pas fini, ouverte quand toutes ses etapes sont deposees', () => {
    expect(pratiqueOuverte({})).toBe(false);
    expect(pratiqueOuverte(actes(etapes.slice(0, 1)))).toBe(false);
    expect(pratiqueOuverte(actes(etapes))).toBe(true);
  });
});

describe('pratique : la liste', () => {
  it('du plus simple au plus exigeant, puis par id, jamais par ce qu un membre a fait', () => {
    const liste = [servi('c', 3), servi('b', 1), servi('a', 3)];
    expect(dansLOrdre(liste).map((x) => x.id)).toEqual(['b', 'a', 'c']);
    expect(liste.map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });

  it('le suivant dans cet ordre, rien apres le dernier ni pour un id inconnu', () => {
    const liste = [servi('c', 3), servi('b', 1), servi('a', 3)];
    expect(suivantDe(liste, 'b')?.id).toBe('a');
    expect(suivantDe(liste, 'c')).toBeNull();
    expect(suivantDe(liste, 'inconnu')).toBeNull();
  });
});

describe('pratique : le serveur rejuge', () => {
  const ex = exerciceSynthetique();
  it('un choix par etape, chacun dans ses options : la note du processus', () => {
    expect(rejuger(ex, [1, 0, 1, 0])?.jugees).toBeGreaterThan(0);
  });
  it('un choix hors des options, negatif, non entier, ou un compte faux : rien', () => {
    for (const choix of [
      [9, 0, 1, 0],
      [-1, 0, 1, 0],
      [0.5, 0, 1, 0],
      [1, 0, 1],
      [1, 0, 1, 0, 0],
    ])
      expect(rejuger(ex, choix), JSON.stringify(choix)).toBeNull();
  });
});

describe('pratique : une ligne lue comme l app la sert', () => {
  it('une ligne entiere se lit', () => {
    expect(lireLigne(ligne())?.id).toBe(exerciceSynthetique().id);
  });
  it('des bougies vides, un autre id, une autre coupe : la ligne ne se sert pas', () => {
    const vides = bougiesSynthetiques();
    vides.film = { ...vides.film, bougies: [] };
    expect(
      lireLigne(ligne({ body: { exercice: exerciceSynthetique(), bougies: vides } })),
    ).toBeNull();
    expect(lireLigne(ligne({ contentKey: 'autre-id' }))).toBeNull();
    const coupe = { ...bougiesSynthetiques(), coupe: '2001-01-01T00:00:00Z' };
    expect(
      lireLigne(ligne({ body: { exercice: exerciceSynthetique(), bougies: coupe } })),
    ).toBeNull();
    expect(lireLigne(ligne({ body: null }))).toBeNull();
  });
});

describe('pratique : l evenement du journal', () => {
  const partie = (o: Record<string, unknown> = {}, payload: Record<string, unknown> = {}) => ({
    kind: 'exercice_joue',
    eventKey: '00000000-0000-4000-8000-000000000001',
    occurredAt: '2030-01-01T00:00:00Z', // allow-absolute-date invented prices, never compared with the clock
    unitKey: CLE_PRATIQUE,
    payload: {
      exercice: 'pratique',
      id: 'eurusd-2030-01-07-fictif', // allow-absolute-date invented prices, never compared with the clock
      choix: [0, 2],
      certitudes: ['plutot', 'certain'],
      version: 1,
      ...payload,
    },
    ...o,
  });
  it('une partie : l exercice, ses choix par rang, sa certitude, sous la cle pratique', () => {
    expect(EvenementSchema.safeParse(partie()).success).toBe(true);
  });
  it('refusee : sous la cle d une carte, une certitude de moins, une note, une certitude inconnue', () => {
    expect(EvenementSchema.safeParse(partie({ unitKey: 'prop-firms.carte.x' })).success).toBe(
      false,
    );
    expect(EvenementSchema.safeParse(partie({}, { certitudes: ['plutot'] })).success).toBe(false);
    expect(EvenementSchema.safeParse(partie({}, { note: 2 })).success).toBe(false);
    expect(EvenementSchema.safeParse(partie({}, { certitudes: ['oui', 'non'] })).success).toBe(
      false,
    );
  });
  it('un geste d une carte ne passe jamais sous la cle pratique', () => {
    const vingt = { exercice: 'vingt-avenirs', prediction: 'stop', version: 1 };
    expect(EvenementSchema.safeParse({ ...partie(), payload: vingt }).success).toBe(false);
    expect(
      EvenementSchema.safeParse({ ...partie(), unitKey: 'prop-firms.carte.x', payload: vingt })
        .success,
    ).toBe(true);
  });
});
