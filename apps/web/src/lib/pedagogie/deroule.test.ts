import { describe, expect, it } from 'vitest';

import { DerouleChoixSchema, DerouleEcritSchema, lireDeroule } from '@/lib/pedagogie/deroule';

/** A written déroulé as the browser sends it, every value invented. */
const ECRIT = {
  v: 1,
  avantPremiereFrappeMs: 4200,
  ecritureMs: 61000,
  totalMs: 70000,
  cacheMs: 3000,
  sorties: 1,
  frappes: 120,
  pauses: 3,
  pauseMaxMs: 9000,
  effacements: 7,
  caracteresEffaces: 18,
  collages: 0,
  caracteresColles: 0,
  brouillonRepris: false,
  essais: 1,
};

/** The déroulé of one question with options, every value invented. */
const CHOIX = {
  v: 1,
  avantPremierChoixMs: 3000,
  dernierChoixMs: 9000,
  changements: 2,
  totalMs: 15000,
  cacheMs: 0,
  sorties: 0,
  essais: 1,
};

const ecrit = (champs: Record<string, unknown>) =>
  lireDeroule(DerouleEcritSchema, { ...ECRIT, ...champs });
const choix = (champs: Record<string, unknown>) =>
  lireDeroule(DerouleChoixSchema, { ...CHOIX, ...champs });

describe('lireDeroule (serveur) : des nombres et des booleens, ou rien', () => {
  it('un deroule ecrit valide est lu tel quel', () => {
    expect(lireDeroule(DerouleEcritSchema, ECRIT)).toEqual(ECRIT);
    // No keystroke before the send: the two times are null, the déroulé stays valid.
    expect(ecrit({ avantPremiereFrappeMs: null, ecritureMs: null, frappes: 0 })).toMatchObject({
      avantPremiereFrappeMs: null,
      ecritureMs: null,
    });
    expect(ecrit({ brouillonRepris: true })).toMatchObject({ brouillonRepris: true });
  });

  it('un deroule de choix valide est lu tel quel ; le choix abandonne (premierChoix) le fait jeter entier', () => {
    expect(lireDeroule(DerouleChoixSchema, CHOIX)).toEqual(CHOIX);
    expect(choix({ avantPremierChoixMs: null, dernierChoixMs: null })).not.toBeNull();
    // Which option he gave up is kept no more than an erased word: even as an index, never.
    expect(choix({ premierChoix: 0 })).toBeNull();
  });

  it('absent ou null : null', () => {
    expect(lireDeroule(DerouleEcritSchema, undefined)).toBeNull();
    expect(lireDeroule(DerouleEcritSchema, null)).toBeNull();
    expect(lireDeroule(DerouleChoixSchema, undefined)).toBeNull();
    expect(lireDeroule(DerouleChoixSchema, null)).toBeNull();
  });

  it('une cle inconnue : null (schema strict)', () => {
    expect(ecrit({ inconnue: 1 })).toBeNull();
    expect(choix({ inconnue: 1 })).toBeNull();
    // The written déroulé is never read as a choice one, nor the other way.
    expect(lireDeroule(DerouleChoixSchema, ECRIT)).toBeNull();
    expect(lireDeroule(DerouleEcritSchema, CHOIX)).toBeNull();
  });

  it('un texte, dans une cle connue ou neuve : null, jamais un mot garde', () => {
    expect(ecrit({ motsEffaces: 'mot efface invente' })).toBeNull();
    expect(ecrit({ frappes: '120' })).toBeNull();
    expect(ecrit({ brouillonRepris: 'oui' })).toBeNull();
    expect(choix({ premierChoix: 'Option inventee' })).toBeNull();
    expect(choix({ changements: '2' })).toBeNull();
  });

  it('un nombre negatif : null', () => {
    expect(ecrit({ totalMs: -1 })).toBeNull();
    expect(ecrit({ effacements: -1 })).toBeNull();
    expect(choix({ changements: -1 })).toBeNull();
    expect(choix({ sorties: -1 })).toBeNull();
  });

  it('un nombre decimal, NaN ou infini : null', () => {
    expect(ecrit({ totalMs: 1.5 })).toBeNull();
    expect(ecrit({ pauses: 0.5 })).toBeNull();
    expect(ecrit({ cacheMs: Number.NaN })).toBeNull();
    expect(ecrit({ pauseMaxMs: Number.POSITIVE_INFINITY })).toBeNull();
    expect(choix({ totalMs: 1.5 })).toBeNull();
  });

  it('trop grand : null, la borne elle-meme lue (30 jours pour un temps, un million pour un compteur)', () => {
    expect(ecrit({ totalMs: 2_592_000_000 })).toMatchObject({ totalMs: 2_592_000_000 });
    expect(ecrit({ totalMs: 2_592_000_001 })).toBeNull();
    expect(ecrit({ frappes: 1_000_000 })).toMatchObject({ frappes: 1_000_000 });
    expect(ecrit({ frappes: 1_000_001 })).toBeNull();
    expect(choix({ dernierChoixMs: 2_592_000_001 })).toBeNull();
    expect(choix({ changements: 1_000_000 })).toMatchObject({ changements: 1_000_000 });
    expect(choix({ changements: 1_000_001 })).toBeNull();
  });

  it('une cle manquante ou une autre version : null', () => {
    const { essais: _e, ...sansEssais } = ECRIT;
    expect(lireDeroule(DerouleEcritSchema, sansEssais)).toBeNull();
    const { totalMs: _t, ...sansTotal } = CHOIX;
    expect(lireDeroule(DerouleChoixSchema, sansTotal)).toBeNull();
    expect(ecrit({ v: 2 })).toBeNull();
    expect(choix({ v: '1' })).toBeNull();
  });

  it('autre chose qu un objet : null, sans jamais lever', () => {
    for (const valeur of ['texte', 42, true, [], [ECRIT], () => ECRIT, Symbol('s'), 10n]) {
      expect(() => lireDeroule(DerouleEcritSchema, valeur)).not.toThrow();
      expect(lireDeroule(DerouleEcritSchema, valeur)).toBeNull();
      expect(lireDeroule(DerouleChoixSchema, valeur)).toBeNull();
    }
  });

  it('un deroule lu ne porte que des nombres, des booleens et null', () => {
    for (const lu of [
      lireDeroule(DerouleEcritSchema, ECRIT),
      lireDeroule(DerouleChoixSchema, CHOIX),
    ])
      for (const v of Object.values(lu ?? { vide: 'rien lu' }))
        expect(v === null || typeof v === 'number' || typeof v === 'boolean').toBe(true);
  });
});
