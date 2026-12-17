import { describe, expect, it } from 'vitest';

import { FORMULES_INTERDITES, formulesInterdites } from './constants';

/**
 * Product rule (no affiliation, no broker or funding company named as a choice): a link and a named
 * provider are formulas of the one scan of member-facing text (law 2023-451 art. 4 V, CMF art. L. 533-12-7: the line
 * is the incitement to contract with a provider). Measured on what a member reads (the 514 texts of
 * copy.ts, the 511 texts of module 1): none ; and on the unpublished folder of module 3, where the same search finds
 * hundreds of both: it bites.
 *
 * What is NOT here, on purpose (« aucun conseil personnalisé »). Three formulas for the three forms of a
 * personalised advice were written, measured and thrown away the same day: on sentences written apart from them they
 * stopped 6 forbidden ones in 15, a fresh reading found twenty legitimate coaching sentences they held (« Tu devrais
 * prendre le temps de noter tes trades »), ten plain orders they let through, and an input that took one of them
 * twenty seconds. A scan by patterns cannot carry that rule. What carries it: every text addressed to a member is
 * READ for the three forms before it is published (module 1 was, in full, by three independent readers: none), and
 * the day an AI writes to members its output goes to a judge, not to more patterns. The three sets of sentences are
 * kept for that judge.
 *
 * Fictive sentences only: the hosts end in « .exemple », the providers are named for the test alone.
 */
const tenues = (texte: string) =>
  formulesInterdites(texte).filter((f) => f === 'lien-ou-affiliation' || f === 'prestataire-nomme');

describe('un lien, une affiliation, un prestataire nomme sont des formules du crible', () => {
  it('le crible porte les deux formules, sans drapeau global (un motif a etat sauterait une occurrence sur deux)', () => {
    for (const id of ['lien-ou-affiliation', 'prestataire-nomme']) {
      const f = FORMULES_INTERDITES.find((x) => x.id === id);
      expect([id, f?.motif.flags]).toEqual([id, 'i']);
    }
  });

  it('tout lien est retenu, avec ou sans protocole, comme les adresses courtes des messageries', () => {
    for (const t of [
      'Ouvre ton compte ici : https://courtier-fictif.exemple/inscription',
      'Passe par www.courtier-fictif.exemple pour commencer.',
      'http://courtier-fictif.exemple',
      'Rejoins le canal : t.me/canal-fictif',
      'Le lien court : bit.ly/offre-fictive',
      'discord.gg/salon-fictif',
      // No list of « good » hosts: a list is what a look-alike host or an « @ » walks through. A link to a regulator
      // or to the law is held like any other, and is written as a traced exemption the day a card needs one.
      'https://www.amf-france.org/fr',
      'https://amf-france.org@courtier-fictif.exemple/offre',
      'https://amf-france.org.courtier-fictif.exemple/offre',
    ])
      expect([t, tenues(t)]).toEqual([t, ['lien-ou-affiliation']]);
  });

  it('les marques d une affiliation sont retenues : un parametre de parrainage, un code promo, un lien d affiliation', () => {
    for (const t of [
      'courtier-fictif.exemple/offre?ref=fxmily',
      'offre&aff=1234',
      'page?utm_source=fxmily',
      'Avec le code promo de la communauté, les frais baissent.',
      "Voici mon lien d'affiliation.",
    ])
      expect([t, tenues(t)]).toEqual([t, ['lien-ou-affiliation']]);
  });

  it('un courtier ou une societe de financement nomme est retenu, par mot entier, quelle que soit la casse', () => {
    for (const t of [
      'Pour ton premier challenge, prends FTMO.',
      'Chez IC Markets, les spreads sont bas.',
      'le challenge the5ers est le moins cher',
      'Ouvre un compte chez eToro.',
    ])
      expect([t, tenues(t)]).toEqual([t, ['prestataire-nomme']]);
  });

  it('les mots du cours passent : dire non a l affiliation, un mot qui contient un nom, un outil qui n est pas un prestataire', () => {
    for (const t of [
      'Aucune commission, nulle part, ni parrainage.',
      'Urgence, liberté financière, parrainage ?',
      'Ton avantage, en une phrase : pourquoi le marché te paierait toi.',
      'Ouvre un compte sur TradingView pour suivre le module 2.',
      'Inscris-toi sur le calendrier de la communauté.',
      'Un compte de démonstration ne coûte rien.',
      'Le prix a touché 1.0850, puis 1.0900.',
      'Écris-moi : la réponse arrive sous un mois.',
      'Le fichier plan.pdf est dans ton export.',
    ])
      expect([t, tenues(t)]).toEqual([t, []]);
  });

  it('un texte long et repetitif ne ralentit pas le crible (le motif d un lien ne revient pas sur ses pas)', () => {
    const hostile = ['https://', 'www.', 't.me', 'a?ref', 'ftmo ftm', 'ic market'].map((m) =>
      m.repeat(4000),
    );
    const debut = performance.now();
    for (const t of hostile) formulesInterdites(t);
    // A generous bound, for a loaded machine: a pattern that backtracks takes seconds here, not milliseconds.
    expect(performance.now() - debut).toBeLessThan(2000);
  });
});
