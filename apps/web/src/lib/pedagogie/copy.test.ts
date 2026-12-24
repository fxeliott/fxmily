import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { PRIVACY_SECTION_9 } from '@/lib/legal/preavis-formation';

import { formulesInterdites } from './constants';
import { COPY } from './copy';

/**
 * The sentence that says who reads an answer lives under ONE key of `copy.ts`,
 * `qui-lit.phrase`, reused by every screen: a second key would let two screens say two things.
 */
describe('une seule clé qui-lit (E13)', () => {
  it('copy.ts porte exactement une clé qui-lit, qui-lit.phrase, non vide', () => {
    expect(Object.keys(COPY).filter((k) => k.startsWith('qui-lit'))).toEqual(['qui-lit.phrase']);
    expect(COPY['qui-lit.phrase'].trim().length).toBeGreaterThan(0);
  });
});

/**
 * A short and frank note at the first free field of the module. Its duration
 * and its way to erase are those of the privacy text (section 9), read here so that the two never drift apart ; who
 * reads is said once, by the entry.
 */
describe('le premier champ libre du module', () => {
  it('ses mots exacts, et un lien discret', () => {
    expect(COPY['ouverture.avant.garde']).toBe(
      "C'est gardé tant que ton compte existe. Pour effacer une réponse, écris à fxeliott@fxmily.fr. Parle de ton trading, pas de ta santé.",
    );
    expect(COPY['ouverture.avant.garde-lien']).toBe("Ce que l'app garde");
  });

  it('la durée et la voie pour effacer sont celles de la section 9 du texte de confidentialité', () => {
    const section9 = JSON.stringify(PRIVACY_SECTION_9);
    expect(section9).toContain('Tant que ton compte existe.');
    expect(section9).toContain('écris à fxeliott@fxmily.fr');
    expect(COPY['ouverture.avant.garde']).not.toMatch(/\bIA\b|répond/);
  });
});

/**
 * Product decision: the admin reads them now, an AI later. The sentence said an AI read, treated
 * and answered: at the opening of module 1 no AI is wired, no screen showed him the answers, and the legal texts name
 * none for the formation (privacy, section 9: « Eliott, qui gère l'app, peut aussi les lire pour t'accompagner ;
 * aucun autre membre ne les voit. »). The screens say what exists, in the words of that section.
 */
describe("qui lit, à l'ouverture du module 1", () => {
  it('la phrase dit ce qui existe : enregistré, lu par Eliott, sans réponse, sans IA', () => {
    // The tracking is asked apart, on the screen « Avant de commencer » ; the sentence is
    // back to the earlier words, still no AI, no answer.
    expect(COPY['qui-lit.phrase']).toBe(
      "Ce que tu envoies est enregistré. Eliott peut le lire, aucun autre membre ne le voit. Personne ne te répond ici pour l'instant.",
    );
  });

  it.each(['miroir.lettre.aide', 'miroir.lettre.gardee'] as const)(
    "%s : Eliott peut la lire, sans nommer une IA que l'entrée n'annonce plus",
    (cle) => {
      expect(COPY[cle]).toContain('Eliott peut la lire, aucun autre membre ne la voit.');
      expect(COPY[cle]).not.toMatch(/\bIA\b/);
    },
  );

  // The keys that promise an answer (of the accompaniment, or a correction by Eliott) are written for the day it
  // exists. Until then none is rendered: the day one is, this list changes WITH the legal texts and the entry, which
  // informs each member before « Commencer » (there is no notice e-mail any more). First written over `app` and
  // `components`, for a key between single quotes: a first version walked around it three ways (a text built under
  // `lib`,
  // as vue-parcours.ts does ; a JSX attribute, which Prettier writes with double quotes ; a key built by a template,
  // or reached by the constant of the contract). All of `src` is read now.
  it('aucun écran ne rend une phrase qui promet une réponse', () => {
    const racine = path.join(import.meta.dirname, '..', '..');
    const promesses = [
      'ia.divulgation',
      'glossaire.question-libre',
      'glossaire.passage',
      'glossaire.correction',
      'etat-ecran.reponse-a-venir.titre',
      'etat-ecran.reponse-a-venir.texte',
      'etat-ecran.compte-rendu-depose-en-attente.texte',
    ];
    // A promise built or reached without its key written whole.
    const detours = [
      ...['glossaire', 'etat-ecran', 'ia'].map((prefixe) => '`' + prefixe + '.$' + '{'),
      'CLE_DIVULGATION',
    ];
    // Named without being rendered: the dictionary itself, and the contract of a pass that does not run.
    const ecartes = [
      path.join(racine, 'lib', 'pedagogie', 'copy.ts'),
      path.join(racine, 'lib', 'pedagogie', 'accompagnement') + path.sep,
    ];
    const sources = (dossier: string): string[] =>
      readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
        const chemin = path.join(dossier, e.name);
        if (e.isDirectory()) return sources(chemin);
        return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [chemin] : [];
      });
    const fichiers = sources(racine).filter((f) => !ecartes.some((e) => f.startsWith(e)));
    expect(fichiers.length).toBeGreaterThan(300);
    const rendues = fichiers.flatMap((f) => {
      const texte = readFileSync(f, 'utf8');
      return [
        ...promesses.filter((cle) => ["'", '"', '`'].some((g) => texte.includes(g + cle + g))),
        ...detours.filter((d) => texte.includes(d)),
      ].map((vu) => `${vu} dans ${path.relative(racine, f)}`);
    });
    expect(rendues).toEqual([]);
    // Witnesses: the scan sees a key that IS rendered, under `app` and under `lib`.
    const vue = (cle: string, sous: string) =>
      fichiers.some(
        (f) =>
          f.startsWith(path.join(racine, sous) + path.sep) &&
          readFileSync(f, 'utf8').includes(`'${cle}'`),
      );
    expect(vue('qui-lit.phrase', 'app')).toBe(true);
    expect(vue('etat-ecran.module-a-venir.titre', 'lib')).toBe(true);
  });
});

/**
 * The tracking of his reading is off until he accepts it. The
 * screen « Avant de commencer » asks it once, and « Tes choix » says when it was never accepted. Each text frozen to
 * the byte: a word changed is a sentence nobody approved.
 */
describe('« Avant de commencer » et le suivi jamais accepte', () => {
  it.each<[keyof typeof COPY, string]>([
    ['avant-de-commencer.surtitre', 'Avant de commencer'],
    ['avant-de-commencer.titre', 'Ton suivi, tes choix'],
    ['avant-de-commencer.revisions.titre', 'Tes révisions'],
    ['avant-de-commencer.suivi.titre', 'Le suivi de ta lecture'],
    [
      'avant-de-commencer.suivi.texte',
      "Tu veux que l'app note aussi comment tu lis les cartes, regardes les vidéos et réponds (où tu hésites, combien de fois tu effaces, quand tu t'arrêtes)\u202f? Eliott verra où tu vas vite, où tu reviens et où tu bloques, pour t'aider là où il faut. Et ta vidéo reprendra là où tu l'as laissée.",
    ],
    ['avant-de-commencer.accepter', 'Accepter et commencer'],
    ['avant-de-commencer.refuser', 'Refuser et commencer'],
    ['avant-de-commencer.changer', "Tu peux changer d'avis quand tu veux, dans « Tes choix »."],
    [
      'choix.suivi.jamais',
      "L'app ne note pas comment tu lis les cartes, regardes les vidéos et réponds.",
    ],
  ])('%s, a l octet', (cle, attendu) => {
    expect(COPY[cle]).toBe(attendu);
  });

  it('plus aucun texte ne dit que le suivi tourne tant qu il n est pas refuse', () => {
    expect(Object.values(COPY).join(' ')).not.toContain('sauf si tu le refuses');
  });
});

/**
 * The header of copy.ts says every value goes through `formulesInterdites` in a unit test: this is that test. The entry
 * texts are written against this filter and tested against it before the gate.
 */
describe('chaque texte passe le filtre des formules interdites', () => {
  it('aucune valeur de copy.ts ne porte une formule interdite', () => {
    const fautives = Object.entries(COPY).flatMap(([cle, valeur]) => {
      const f = formulesInterdites(valeur);
      return f.length > 0 ? [`${cle} : ${f.join(', ')}`] : [];
    });
    expect(fautives).toEqual([]);
  });

  it('le filtre voit une formule glissee dans un texte (temoin)', () => {
    expect(formulesInterdites('Ne rate pas ce module.')).toContain('urgence');
  });
});

/**
 * French spacing (WebKit opened a line on a lone « : »): a no-break space (U+00A0) before « : »,
 * a narrow one (U+202F) before « ; », « ! », « ? ». Written as escapes in copy.ts, never pasted invisible.
 */
describe('typographie francaise de copy.ts', () => {
  const INSECABLE = String.fromCodePoint(0xa0);
  const FINE = String.fromCodePoint(0x202f);
  /**
   * Every « : ; ! ? » of a text whose preceding character is not its own no-break space. A colon between two digits
   * is the separator of a time (« de 11:30 à 13:44 », as the player shows it), never a punctuation sign: no space on
   * either side, so no line can open there.
   */
  const heure = (avant: string | undefined, signe: string | undefined, apres: string | undefined) =>
    signe === ':' && /\d/.test(avant ?? '') && /\d/.test(apres ?? '');
  const fautes = (texte: string) =>
    [...texte.matchAll(/([\s\S])?([:;!?])(?=([\s\S]?))/g)].flatMap(([, avant, signe, apres]) =>
      avant === (signe === ':' ? INSECABLE : FINE) || heure(avant, signe, apres)
        ? []
        : [JSON.stringify(`${avant ?? ''}${signe}`)],
    );

  it('jamais une espace normale avant : ; ! ?, toujours la bonne espace insecable', () => {
    const fautives = Object.entries(COPY).flatMap(([cle, valeur]) =>
      fautes(valeur).map((f) => `${cle} ${f}`),
    );
    expect(fautives).toEqual([]);
  });

  it('le controle voit une espace normale, ou la mauvaise insecable, glissee avant un signe (temoins)', () => {
    expect(fautes('Et ensuite : la suite')).toHaveLength(1);
    expect(fautes('Pourquoi ?')).toHaveLength(1);
    expect(fautes(`Et ensuite${FINE}: la suite`)).toHaveLength(1);
    expect(fautes(`Et ensuite${INSECABLE}: la suite${FINE}; et toi${FINE}?`)).toEqual([]);
  });

  it('l heure d une video n est pas un signe : 11:30 passe, un deux-points apres un chiffre puis une espace non (temoins)', () => {
    expect(fautes('de 11:30 a 13:44, il ajoute')).toEqual([]);
    expect(fautes('Le module 1: la suite')).toHaveLength(1);
    expect(fautes('vers 11 :30')).toHaveLength(1);
    expect(fautes('vers 11:')).toHaveLength(1);
  });

  it('les espaces insecables sont ecrites par echappement, jamais collees invisibles dans le source', () => {
    const source = readFileSync(path.join(import.meta.dirname, 'copy.ts'), 'utf8');
    expect(source.includes(INSECABLE)).toBe(false);
    expect(source.includes(FINE)).toBe(false);
    expect(source).toMatch(/\\u00a0/);
    expect(source).toMatch(/\\u202f/);
  });

  // Card 2: under `text-wrap: balance`, Chromium 149 breaks « Où tu en / es réellement » on a phone
  // (measured at 320, 375 and 390 px). The no-break space keeps « en es » on one line.
  it('le titre de la carte 2 ne se coupe pas entre « en » et « es »', () => {
    expect(COPY['carte.titre.ou-tu-en-es-reellement']).toBe(`Où tu en${INSECABLE}es réellement`);
  });
});

/**
 * The tracking choice (the app also notes how a member reads the cards and watches the videos ; each member has his
 * own reviews and may
 * refuse that tracking): the approved words of the formation screens, frozen to the byte. A word, a comma or a capital
 * changed here is a sentence a member reads that nobody approved. `qui-lit.phrase` is frozen by the test above.
 */
describe('les mots approuves des ecrans de la formation', () => {
  it.each<[keyof typeof COPY, string]>([
    ['choix.titre', 'Tes choix'],
    [
      'choix.revisions.actives',
      'Tes révisions sont actives\u00a0: un point raté revient plus tard.',
    ],
    ['choix.revisions.arreter', 'Les arrêter'],
    [
      'choix.revisions.confirmer',
      'Arrêter tes révisions\u202f? Un point raté ne reviendra plus. Le cours reste le même, et tu peux les reprendre quand tu veux.',
    ],
    ['choix.revisions.oui', 'Oui, les arrêter'],
    ['choix.revisions.non', 'Non, les garder'],
    ['choix.revisions.arretees', 'Tu as arrêté tes révisions.'],
    ['choix.revisions.reprendre', 'Les reprendre'],
    ['choix.suivi.actif', "L'app note comment tu lis les cartes, regardes les vidéos et réponds."],
    ['choix.suivi.refuser', 'Refuser ce suivi'],
    [
      'choix.suivi.confirmer',
      "Refuser ce suivi\u202f? L'app arrête de noter comment tu lis, regardes et réponds, et efface ce qu'elle avait noté. Ta vidéo ne reprendra plus où tu l'avais laissée. Tes réponses, ta certitude et le temps de chaque réponse restent gardés.",
    ],
    ['choix.suivi.oui', 'Oui, je refuse'],
    ['choix.suivi.non', 'Non, je le garde'],
    [
      'choix.suivi.refuse',
      'Tu as refusé le suivi de ta lecture, de tes vidéos et de ta façon de répondre.',
    ],
    ['choix.suivi.accepter', 'Accepter ce suivi'],
    [
      'lecteur.tiers',
      'Rien ne se charge depuis Vimeo avant ton clic. Ensuite, Vimeo lit la vidéo avec son réglage « ne pas suivre »\u00a0: il ne pose que des cookies de sécurité contre les robots.',
    ],
    ['lecteur.reprise', 'Reprise à {min} min'],
    ['revoir.titre', 'À revoir'],
    ['revoir.attend', "Ta révision du jour t'attend."],
    ['revoir.bouton', 'Revoir'],
    [
      'revoir.pourquoi.test',
      "Le {date}, au test du module {n}, tu as choisi « {choix} » à la question « {question} ». Ce n'était pas encore ça\u00a0: on y revient.",
    ],
    [
      'revoir.pourquoi.video',
      "Le {date}, pendant la vidéo du module {n}, tu as choisi « {choix} » à la question « {question} ». Ce n'était pas encore ça\u00a0: on y revient.",
    ],
    [
      'revoir.pourquoi.revision',
      "Le {date}, à une révision, tu as choisi « {choix} » à la question « {question} ». Ce n'était pas encore ça\u00a0: on y revient.",
    ],
    [
      'revoir.pourquoi.secours',
      "Le {date}, ta réponse à une question sur ce point n'était pas encore juste\u00a0: on y revient.",
    ],
    [
      'revoir.pourquoi.rappel',
      'Le {date}, tu as répondu juste sur ce point. On vérifie que ça tient.',
    ],
    [
      'revoir.meme-question',
      "C'est la même question\u00a0: il n'y en a pas d'autre pour l'instant.",
    ],
  ])('%s : ses mots approuves, a l octet', (cle, attendu) => {
    expect(COPY[cle]).toBe(attendu);
  });

  // Never shown, and false now: the five texts of an old « Adaptation du parcours » screen (each member has his own
  // reviews instead), and an exercise note that said only the fact of answering was kept.
  it.each([
    'adaptation.titre',
    'adaptation.etat',
    'adaptation.refuser',
    'adaptation.refusee',
    'adaptation.retirer-refus',
    'carte.exercice.non-enregistre',
  ])('%s est retiree', (cle) => {
    expect(Object.keys(COPY)).not.toContain(cle);
  });

  /** Every placeholder of a text, whole, and every brace left alone, in their order. */
  const accolades = (texte: string | undefined) =>
    [...(texte ?? '').matchAll(/[{][^{}]*[}]|[{}]/g)].map(([trou]) => trou);

  it('le releve voit un trou repete et une accolade seule (temoins)', () => {
    expect(accolades('Le {date}, le {date}.')).toEqual(['{date}', '{date}']);
    expect(accolades('Le {date} } {n')).toEqual(['{date}', '}', '{']);
  });

  // The review page fills them from his own answers: a missing hole leaves a blank, a stray brace shows as is.
  it.each<[keyof typeof COPY, string[]]>([
    ['revoir.pourquoi.test', ['{date}', '{n}', '{choix}', '{question}']],
    ['revoir.pourquoi.video', ['{date}', '{n}', '{choix}', '{question}']],
    ['revoir.pourquoi.revision', ['{date}', '{choix}', '{question}']],
    ['revoir.pourquoi.secours', ['{date}']],
    ['revoir.pourquoi.rappel', ['{date}']],
  ])('%s porte chacun de ses trous une fois, et aucune autre accolade', (cle, trous) => {
    expect(accolades(COPY[cle])).toEqual(trous);
  });
});

describe('the card of the tracking and the refusal name the way he answers', () => {
  it('the card of the tracking asks for the cards, the videos and the way he answers', () => {
    expect(COPY['avant-de-commencer.suivi.texte']).toContain(
      "note aussi comment tu lis les cartes, regardes les vidéos et réponds (où tu hésites, combien de fois tu effaces, quand tu t'arrêtes)",
    );
  });

  it('the confirmation of the refusal keeps his answers, his certitude and the time of each, never his way of answering', () => {
    expect(COPY['choix.suivi.confirmer']).toContain(
      'Tes réponses, ta certitude et le temps de chaque réponse restent gardés.',
    );
    expect(COPY['choix.suivi.confirmer']).not.toContain('la façon dont tu y réponds');
  });
});
