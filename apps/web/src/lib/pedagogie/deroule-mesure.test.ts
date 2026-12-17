import { afterEach, describe, expect, it, vi } from 'vitest';

import { DerouleChoixSchema, DerouleEcritSchema } from './deroule';
import { mesurerChoix, mesurerEcrit, SEUIL_PAUSE_MS } from './deroule-mesure';

/**
 * The browser's side of the déroulé (conception §1, §2, §5): suites of events and the values they must give. A clock
 * moved by hand ; `performance.now()` by default. No text is ever handed to the measure, so none can come out of it.
 */
function horloge(depart = 0) {
  let t = depart;
  return {
    lire: () => t,
    aller: (x: number) => {
      t = x;
    },
  };
}
const entiersBooleensNull = (o: object) =>
  Object.values(o).every(
    (x) => x === null || typeof x === 'boolean' || (typeof x === 'number' && Number.isInteger(x)),
  );

afterEach(() => vi.restoreAllMocks());

describe('le deroule d une reponse ecrite (mesure du navigateur)', () => {
  it('une suite de saisies : les temps, les frappes, un effacement et un collage', () => {
    const h = horloge(1_000);
    const m = mesurerEcrit(h.lire);
    h.aller(4_000);
    m.saisie(0, 1, 'insertText');
    h.aller(4_500);
    m.saisie(1, 2, 'insertText');
    h.aller(5_000);
    m.saisie(2, 1, 'deleteContentBackward');
    h.aller(5_200);
    m.saisie(1, 31, 'insertFromPaste');
    h.aller(9_000);
    m.envoi();
    expect(m.figer()).toEqual({
      v: 1,
      avantPremiereFrappeMs: 3_000,
      ecritureMs: 5_000,
      totalMs: 8_000,
      cacheMs: 0,
      sorties: 0,
      frappes: 4,
      pauses: 0,
      pauseMaxMs: 0,
      effacements: 1,
      caracteresEffaces: 1,
      collages: 1,
      caracteresColles: 30,
      brouillonRepris: false,
      essais: 1,
    });
  });

  it('aucune saisie avant l envoi : le temps avant la premiere frappe et l ecriture sont null', () => {
    const h = horloge(0);
    const m = mesurerEcrit(h.lire);
    h.aller(2_500);
    m.envoi();
    expect(m.figer()).toMatchObject({
      avantPremiereFrappeMs: null,
      ecritureMs: null,
      totalMs: 2_500,
      frappes: 0,
      essais: 1,
    });
  });

  it('seuil de pause : 1 999 ms entre deux saisies n en est pas une, 2 000 ms en est une', () => {
    expect(SEUIL_PAUSE_MS).toBe(2_000);
    const h = horloge(0);
    const m = mesurerEcrit(h.lire);
    m.saisie(0, 1, 'insertText');
    h.aller(1_999);
    m.saisie(1, 2, 'insertText');
    expect(m.figer()).toMatchObject({ pauses: 0, pauseMaxMs: 0 });
    h.aller(3_999);
    m.saisie(2, 3, 'insertText');
    expect(m.figer()).toMatchObject({ pauses: 1, pauseMaxMs: 2_000 });
    h.aller(10_000);
    m.saisie(3, 4, 'insertText');
    expect(m.figer()).toMatchObject({ pauses: 2, pauseMaxMs: 6_001 });
  });

  it('une baisse de longueur sans type d entree compte un effacement et ses caracteres', () => {
    const m = mesurerEcrit(horloge().lire);
    m.saisie(0, 5);
    m.saisie(5, 3);
    expect(m.figer()).toMatchObject({ frappes: 2, effacements: 1, caracteresEffaces: 2 });
  });

  it('un effacement que le navigateur nomme compte meme quand la longueur ne baisse pas', () => {
    const m = mesurerEcrit(horloge().lire);
    m.saisie(0, 0, 'deleteContentBackward');
    expect(m.figer()).toMatchObject({ frappes: 1, effacements: 1, caracteresEffaces: 0 });
  });

  it('le depot et la citation collee comptent comme collages, une frappe jamais', () => {
    const m = mesurerEcrit(horloge().lire);
    m.saisie(0, 4, 'insertFromDrop');
    m.saisie(4, 10, 'insertFromPasteAsQuotation');
    m.saisie(10, 11, 'insertText');
    expect(m.figer()).toMatchObject({
      frappes: 3,
      collages: 2,
      caracteresColles: 10,
      effacements: 0,
    });
  });

  it('la page cachee : son temps et ses sorties ; encore cachee a l envoi, elle compte jusqu a l envoi', () => {
    const h = horloge(0);
    const m = mesurerEcrit(h.lire);
    h.aller(1_000);
    m.visibilite(true);
    h.aller(4_000);
    m.visibilite(false);
    h.aller(4_500);
    m.visibilite(false);
    h.aller(6_000);
    m.visibilite(true);
    h.aller(6_500);
    m.visibilite(true);
    h.aller(7_000);
    expect(m.figer()).toMatchObject({ cacheMs: 4_000, sorties: 2, totalMs: 7_000 });
  });

  it('un brouillon repris est dit', () => {
    const m = mesurerEcrit(horloge().lire);
    expect(m.figer().brouillonRepris).toBe(false);
    m.reprendreBrouillon();
    m.reprendreBrouillon();
    expect(m.figer().brouillonRepris).toBe(true);
  });

  it('deux envois : deux essais, et chaque instantane suit l horloge sans rien changer', () => {
    const h = horloge(0);
    const m = mesurerEcrit(h.lire);
    h.aller(1_000);
    m.envoi();
    expect(m.figer()).toMatchObject({ essais: 1, totalMs: 1_000 });
    h.aller(3_000);
    m.envoi();
    const b = m.figer();
    expect(b).toMatchObject({ essais: 2, totalMs: 3_000 });
    expect(m.figer()).toEqual(b);
  });

  it('un instantane ne porte que des entiers, des booleens et null, que le schema du serveur accepte', () => {
    const h = horloge(1_000.4);
    const m = mesurerEcrit(h.lire);
    h.aller(3_337.9);
    m.saisie(0, 3, 'insertText');
    h.aller(6_100.25);
    m.saisie(3, 1);
    h.aller(6_200.6);
    m.visibilite(true);
    h.aller(8_000.75);
    m.envoi();
    const d = m.figer();
    expect(entiersBooleensNull(d)).toBe(true);
    expect(DerouleEcritSchema.safeParse(d).success).toBe(true);
    expect(Object.keys(d).sort()).toEqual(Object.keys(DerouleEcritSchema.shape).sort());
  });

  it('une horloge a rebours ou un onglet ouvert des semaines : les bornes du schema, jamais un refus', () => {
    const h = horloge(5_000);
    const m = mesurerEcrit(h.lire);
    h.aller(0);
    m.saisie(0, 1);
    expect(m.figer()).toMatchObject({ totalMs: 0, avantPremiereFrappeMs: 0, ecritureMs: 0 });
    h.aller(1e13);
    const d = m.figer();
    expect(d.totalMs).toBe(2_592_000_000);
    expect(DerouleEcritSchema.safeParse(d).success).toBe(true);
  });

  it('par defaut, l horloge est performance.now()', () => {
    const maintenant = vi.spyOn(performance, 'now').mockReturnValue(100);
    const m = mesurerEcrit();
    maintenant.mockReturnValue(350);
    expect(m.figer().totalMs).toBe(250);
  });
});

describe('le deroule d une question a choix (mesure du navigateur)', () => {
  it('le temps du premier et du dernier choix, et les changements, jamais quelle option', () => {
    const h = horloge(0);
    const m = mesurerChoix(h.lire);
    h.aller(2_000);
    m.choix(1);
    h.aller(2_500);
    m.choix(1);
    h.aller(4_000);
    m.choix(0);
    h.aller(5_000);
    m.choix(2);
    h.aller(6_000);
    m.envoi();
    expect(m.figer()).toEqual({
      v: 1,
      avantPremierChoixMs: 2_000,
      dernierChoixMs: 5_000,
      changements: 2,
      totalMs: 6_000,
      cacheMs: 0,
      sorties: 0,
      essais: 1,
    });
  });

  it('une question jamais choisie : null, et jamais le choix abandonne', () => {
    const m = mesurerChoix(horloge().lire);
    const d = m.figer();
    expect(d).toMatchObject({ avantPremierChoixMs: null, dernierChoixMs: null, changements: 0 });
    expect(d).not.toHaveProperty('premierChoix');
    expect(DerouleChoixSchema.safeParse(d).success).toBe(true);
  });

  it('l ecran cache pendant la question : son temps et ses sorties', () => {
    const h = horloge(0);
    const m = mesurerChoix(h.lire);
    h.aller(1_000);
    m.visibilite(true);
    h.aller(3_000);
    m.visibilite(false);
    h.aller(4_000);
    expect(m.figer()).toMatchObject({ cacheMs: 2_000, sorties: 1, totalMs: 4_000 });
  });

  it('le choix abandonne n est jamais dans le deroule, quel que soit son index', () => {
    const h = horloge(0);
    const m = mesurerChoix(h.lire);
    h.aller(700);
    m.choix(51);
    h.aller(900);
    m.choix(0);
    const d = m.figer();
    expect(d).not.toHaveProperty('premierChoix');
    expect(Object.keys(d).sort()).toEqual(
      [
        'avantPremierChoixMs',
        'cacheMs',
        'changements',
        'dernierChoixMs',
        'essais',
        'sorties',
        'totalMs',
        'v',
      ].sort(),
    );
    expect(d).toMatchObject({ avantPremierChoixMs: 700, changements: 1 });
    expect(DerouleChoixSchema.safeParse(d).success).toBe(true);
  });

  it('deux envois : deux essais ; l instantane n a que des entiers et le schema du serveur l accepte', () => {
    const h = horloge(10.3);
    const m = mesurerChoix(h.lire);
    h.aller(1_500.8);
    m.choix(0);
    h.aller(2_250.1);
    m.choix(1);
    m.envoi();
    h.aller(4_000.9);
    m.envoi();
    const d = m.figer();
    expect(d).toMatchObject({ essais: 2, changements: 1 });
    expect(d).not.toHaveProperty('premierChoix');
    expect(entiersBooleensNull(d)).toBe(true);
    expect(DerouleChoixSchema.safeParse(d).success).toBe(true);
  });
});
