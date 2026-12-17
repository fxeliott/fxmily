import { describe, expect, it, vi } from 'vitest';

// The error reporter `jetonOuRien` imports: never the real observability here.
vi.mock('@/lib/observability', () => ({ reportError: vi.fn(), reportWarning: vi.fn() }));

import {
  AFFICHAGE_MAX_MS,
  CIBLES,
  heureAffichage,
  jetonAffichage,
  lireAffichage,
  signerAffichage,
} from './jeton-affichage';

/**
 * The token of the display of a question, signed by the server, read back with the answer. One test
 * per case (true, forged, other member, future, too old, absent) and the display before the answer.
 * Fictive member keys and a fictive secret only.
 */

const SECRET = 'secret-fictif-du-banc-au-moins-32-caracteres';
const MEMBRE = 'usr_fictif_affichage_1';
const AUTRE = 'usr_fictif_affichage_2';
const CIBLE = CIBLES.visionnage('item-fictif-1');
const MAINTENANT = new Date('2026-11-28T10:00:00.000Z');
const ilYa = (ms: number) => new Date(MAINTENANT.getTime() - ms);
const lire = (brut: unknown, userId = MEMBRE, cible = CIBLE) =>
  lireAffichage(SECRET, brut, userId, cible, MAINTENANT);

describe('jeton d affichage', () => {
  it('vrai : le jeton signe par le serveur rend l heure de l affichage', () => {
    const le = ilYa(90_000);
    expect(lire(signerAffichage(SECRET, MEMBRE, CIBLE, le))).toEqual(le);
  });

  it('affichage avant la reponse : l heure rendue est celle de la page, pas celle de la reponse', () => {
    const affiche = ilYa(5 * 60_000);
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLE, affiche);
    const rendue = lire(jeton);
    expect(rendue).toEqual(affiche);
    expect(rendue!.getTime()).toBeLessThan(MAINTENANT.getTime());
    expect(MAINTENANT.getTime() - rendue!.getTime()).toBe(5 * 60_000);
  });

  it('faux : une signature changee ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLE, ilYa(1000));
    const i = jeton.lastIndexOf('.') + 1;
    const autre = jeton[i] === 'A' ? 'B' : 'A';
    expect(lire(`${jeton.slice(0, i)}${autre}${jeton.slice(i + 1)}`)).toBeNull();
  });

  it('faux : une heure changee sous la meme signature ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLE, ilYa(60_000));
    const [v, ms, sig] = jeton.split('.');
    expect(lire(`${v}.${Number(ms) + 30_000}.${sig}`)).toBeNull();
  });

  it('faux : signe sous une autre cle ne rend aucune heure', () => {
    const jeton = signerAffichage(`${SECRET}-autre`, MEMBRE, CIBLE, ilYa(1000));
    expect(lire(jeton)).toBeNull();
  });

  it('faux : un zero devant l heure ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLE, ilYa(1000));
    expect(lire(jeton.replace('a1.', 'a1.0'))).toBeNull();
  });

  it('autre membre : le jeton d un autre membre ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, AUTRE, CIBLE, ilYa(1000));
    expect(lire(jeton)).toBeNull();
    expect(lire(jeton, AUTRE)).toEqual(ilYa(1000));
  });

  it('autre question : le jeton d une autre question ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLES.visionnage('item-fictif-2'), ilYa(1000));
    expect(lire(jeton)).toBeNull();
  });

  it('autre ecran : le jeton de la meme question sur un autre ecran ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLES.revision('item-fictif-1'), ilYa(1000));
    expect(lire(jeton)).toBeNull();
    const toutes = [
      CIBLES.visionnage('x'),
      CIBLES.test('x'),
      CIBLES.revision('x'),
      CIBLES.ecrit('x', 'x'),
    ];
    expect([Object.keys(CIBLES).length, new Set(toutes).size]).toEqual([4, 4]);
  });

  it('futur : un jeton date apres le serveur ne rend aucune heure', () => {
    const futur = new Date(MAINTENANT.getTime() + 1);
    expect(lire(signerAffichage(SECRET, MEMBRE, CIBLE, futur))).toBeNull();
  });

  it('au moment meme : un jeton signe a l instant rend son heure', () => {
    expect(lire(signerAffichage(SECRET, MEMBRE, CIBLE, MAINTENANT))).toEqual(MAINTENANT);
  });

  it('trop vieux : un jeton de plus de 30 jours ne rend aucune heure', () => {
    const vieux = ilYa(AFFICHAGE_MAX_MS + 1);
    expect(lire(signerAffichage(SECRET, MEMBRE, CIBLE, vieux))).toBeNull();
  });

  it('30 jours pile : le jeton rend encore son heure', () => {
    const borne = ilYa(AFFICHAGE_MAX_MS);
    expect(lire(signerAffichage(SECRET, MEMBRE, CIBLE, borne))).toEqual(borne);
  });

  it('absent : rien, une chaine vide, un nombre ou un objet ne rendent aucune heure', () => {
    for (const brut of [undefined, null, '', 0, 1_700_000_000_000, {}, ['a1'], true])
      expect(lire(brut)).toBeNull();
  });

  it('trop long : une valeur plus longue qu un jeton ne rend aucune heure', () => {
    const jeton = signerAffichage(SECRET, MEMBRE, CIBLE, ilYa(1000));
    expect(lire(`${jeton}${'A'.repeat(200)}`)).toBeNull();
  });

  it('cle du serveur : jetonAffichage et heureAffichage se relisent, sous AUTH_SECRET', () => {
    const le = new Date(Date.now() - 60_000);
    const jeton = jetonAffichage(MEMBRE, CIBLE, le);
    expect(heureAffichage(jeton, MEMBRE, CIBLE)).toEqual(le);
    expect(heureAffichage(jeton, AUTRE, CIBLE)).toBeNull();
    expect(lireAffichage(SECRET, jeton, MEMBRE, CIBLE, new Date())).toBeNull();
  });
});
