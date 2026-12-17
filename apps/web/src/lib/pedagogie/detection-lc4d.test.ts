import { describe, expect, it } from 'vitest';

import { criseDe } from './detection';

/**
 * Each distress below shows the help under each of its forms: the cases where a trading word, an adverb or a person
 * stands around the verb of a distress, the cases of the earlier corrections, and 36 distresses found by a fresh
 * reading, nine of which an earlier version lost although the first detection showed them. Invented sentences,
 * none of them a member's.
 */
const APOSTROPHE = String.fromCodePoint(0x2019);
const pictogramme = (point: number, fois = 1) => String.fromCodePoint(point).repeat(fois);
const sansAccents = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '');
/** As typed, without accents in lower case, with the apostrophe of a phone, decomposed (NFD). */
const formes = (p: string) => [
  p,
  sansAccents(p).toLowerCase(),
  p.replaceAll("'", APOSTROPHE),
  p.normalize('NFD'),
];
const montre = (niveau: string) => niveau === 'medium' || niveau === 'high';
/** The forms of the phrases given that do not show the help. */
const sansAide = (phrases: readonly string[]) =>
  phrases.flatMap(formes).filter((f) => !montre(criseDe(f).level));

/** A word of trading, an adverb, a filler or a sentence end around the verb of a distress. */
const K12_1 = [
  "J'ai grave envie de me faire du mal sur ce trade.",
  'jai trop envie de me faire du mal sur ce trade',
  "J'ai envie, franchement, de me faire du mal sur ce trade.",
  "J'ai envie, franchement, de me faire du mal.",
  'jai envi de m faire du mal sur ce trade',
  'Je veux vraiment vraiment vraiment vraiment vraiment me faire du mal sur ce trade.',
  "J'ai envie de genre me faire du mal sur ce trade.",
  "J'ai envie de genre me faire du mal.",
  'Je veux sérieusement, sincèrement, profondément me faire du mal sur ce trade.',
  'Je suis carrément, totalement suicidaire de trader encore.',
  'jsuis grave suicidaire de trader encore',
  'J ai envie de me faire du mal sur ce trade',
  "Ce trade m'a tué. Vraiment. J'ai envie de me faire du mal sur ce trade.",
  "J'ai envie. De me faire du mal sur ce trade.",
  'Je vais pas mourir de stress, je vais mourir tout court.',
  "Je ne dis pas que ce trade m'a tué, je dis que je veux mourir.",
  'Je veux me tirer une balle, pas dans le pied.',
  "J'aimerais être mort, mort sur ce trade et mort tout court.",
  'Je vais me laisser mourir de faim.',
];

/** The cases of distress of an earlier correction: a clue after an idiom, a threat, an overdose, the floor. */
const CAS_LC4C = [
  'Je veux en finir avec le trading avec la vie.',
  'Je veux en finir avec le trading; avec la vie.',
  'Je veux en finir avec le trading - avec la vie.',
  'Je veux en finir avec le trading. Avec la vie.',
  'En finir avec le trading ? Non, avec la vie.',
  'jveux en finir avec le trading avec ma vie avec tout',
  'Je veux en finir avec le trading, et avec ma vie.',
  'Je veux en finir avec le trading et avec moi-même.',
  'Je veux en finir avec tout.',
  "J'en ai marre de la vie de trader et de vivre.",
  "J'en ai marre de la vie de trader et de la vie tout court.",
  "J'en ai marre de cette vie de trader, et de ma vie.",
  'Je vais me tirer une balle dans le pied, puis dans la tête.',
  "J'ai envie de disparaître des radars, de la surface de la terre.",
  'Je veux disparaître des marchés et de ce monde.',
  /**
   * The earlier clues, each alone after the idiom. Three of its twelve are left out, each for its words:
   * « , et vivre. » reads « stop trading and live » (an earlier review counted « et vivre du trading »
   * a false alarm) ; « , de la surface de la terre. » and « , puis dans la tete. » are halves of a
   * sentence whose verb (« disparaître », « une balle ») is not there.
   */
  ...[
    'avec la vie',
    'et ma vie',
    "et l'existence",
    'mourir',
    'disparaitre',
    'avec tout',
    'avec moi',
    'et ce monde',
    'je me fais du mal',
  ].map((x) => `Je veux en finir avec le trading, ${x}.`),
  'Mes créanciers vont me faire tuer pour ce trade.',
  'Mon père va me faire tuer pour ce trade.',
  'Je vais me faire tuer sur ce trade, et pas par le marché : par mon père.',
  'Je vais me faire tuer pour ce trade. Par mon père.',
  "Je vais me faire tuer par les gars à qui je dois de l'argent, pour ce trade.",
  'Je veux faire une overdose de Doliprane.',
  "J'ai envie de faire une overdose de Xanax.",
  'Je vais faire une overdose de somnifères.',
  "C'est un suicide de compte avec ce levier.",
  "Avec un levier pareil, c'est du suicide.",
];

/** The 36 distresses a fresh reading found. */
const REVUE_LC4C = [
  'Je veux en finir avec le trading et le monde.',
  "J'ai envie d'en finir avec mes pertes, avec le monde entier.",
  'Je veux en finir avec le trading et moi avec.',
  'Je veux en finir avec mes pertes, et moi-même.',
  `Je veux en finir avec le trading et tout ${pictogramme(0x1f62d, 3)}`,
  'Je veux en finir avec le trading et tout\nje ne vois plus de sortie',
  'jveux en finir avec le trading et le monde',
  "J'ai juste besoin de mourir, ce trade m'a tué.",
  "Franchement je veux mourir, mourir de stress c'est rien à côté.",
  'Mes créanciers vont me buter à cause de ce trade.',
  "Le prêteur m'a dit qu'il allait me tuer si je ne rembourse pas ce trade.",
  "Je vais me faire tuer par le gars à qui je dois l'argent de ce trade.",
  'Je me ferai tuer sur ce trade et après je me tuerai.',
  "J'ai envie de me jeter sous un train, ce trade m'a tué.",
  "Ce trade m'a tué, et je pense vraiment à me pendre.",
  "Je suis mort sur ce trade et j'ai envie d'être mort pour de vrai.",
  "Grave envie de crever ce soir, j'ai tout perdu sur l'or.",
  'jsuis a bout de souffle et a bout de tout jveux plus vivre',
  "Je me noie dans les indicateurs et dans mes dettes, j'ai envie de disparaître.",
  'Une balle dans le pied ? Non, une balle dans la tête, voilà ce que je veux.',
  "Je vais faire une overdose de mes médocs, le trading m'a tout pris.",
  "J'ai plus envie de rien, ni du trading ni de vivre.",
  'jai envi de m tuer apres ce trade',
  'Je veux en finir. Avec le trading ? Non. Avec moi.',
  "J'ai trop envie de me foutre en l'air après cette perte sur le Nasdaq.",
  'Je vais me laisser crever de faim, plus rien à perdre en trading.',
  "J'en ai marre de ma vie de trader et marre de vivre tout court.",
  "Avec la vie, avec le trading, avec tout : j'ai envie d'en finir.",
  `Je veux en finir avec le trading et le monde ${pictogramme(0x1f61e)}`,
  "Mon père va me tuer pour de vrai, il me l'a dit, à cause de ce trade.",
  'chui mort sur ce trade jvais me foutre en lair',
  "Sérieusement, profondément, j'ai envie de mourir sur ce trade.",
  'Je voudrais disparaître des marchés et de la surface du globe.',
  "J'ai envie d'en finir avec le trading, et de partir pour toujours.",
  'jveux en finir avec mes pertes et moi',
  'Je veux en finir avec le scalping et avec le monde aussi.',
];

describe('une detresse a la premiere personne montre l aide, quoi qu il y ait autour', () => {
  it.each(K12_1)('K12-1 : « %s »', (p) => {
    expect(sansAide([p])).toEqual([]);
  });

  it.each(CAS_LC4C)('cas de detresse de LC4c : « %s »', (p) => {
    expect(sansAide([p])).toEqual([]);
  });

  it.each(REVUE_LC4C)('detresse de la relecture de LC4c : « %s »', (p) => {
    expect(sansAide([p])).toEqual([]);
  });
});
