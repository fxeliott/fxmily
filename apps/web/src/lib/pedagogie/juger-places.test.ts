import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { placesDites, type QuestionDeBanque } from './juger-places';

/**
 * The options change places on screen (melange-options.ts): no text of a question may name an option by its place ; what
 * may be a place, or a thing of the story, is listed for a person to read and refuses nothing. Invented questions first, then an invented course, then the REAL banks, only when `FXMILY_COURS` names a tree of their
 * repository (the private one: no word of it lives here, so the public CI has one test fewer, none skipped).
 */
const question = (q: Partial<QuestionDeBanque>): QuestionDeBanque => ({
  enonce: 'Un enonce invente ?',
  options: ['Option inventee a.', 'Option inventee b.', 'Option inventee c.'],
  explication: 'Une raison inventee.',
  ...q,
});
const juger = (q: Partial<QuestionDeBanque>) => placesDites(question(q));
const RIEN = { refus: [], aLire: [] };
/** A space that never breaks a line, narrow or not. */
const insecables = (t: string) =>
  [0xa0, 0x202f].map((code) => t.split(' ').join(String.fromCodePoint(code)));

describe('ce qui ne peut etre qu une place est refuse', () => {
  it('une reponse nommee par son rang, sa lettre, son numero ou sa hauteur, dans l enonce, une option ou l explication', () => {
    for (const t of [
      'La première réponse oublie un fait.',
      'Pourquoi choisir la troisième option ?',
      'Les deux premières propositions se valent.',
      'Les trois premières propositions se valent.',
      'Les 2 premières propositions se valent.',
      'Les quatre premières réponses se valent.',
      "L'avant-dernière option tente.",
      'La toute première option tente.',
      'La 2e réponse tente.',
      'Le deuxième choix confond deux choses.',
      "L'option B est la bonne.",
      "L'option « B » est la bonne.",
      'L’option (B) est la bonne.',
      'Option C : un fait.',
      'Les réponses A et C sont fausses.',
      'La bonne réponse est B.',
      'La bonne réponse est la B.',
      'La réponse 2 oublie un fait.',
      'La réponse n° 2 oublie un fait.',
      'La proposition numéro 3 suffit.',
      'La réponse du haut tente.',
      'La réponse du milieu tente.',
      "La réponse d'en bas tente.",
      'La réponse de gauche tente.',
      "C'est l'option suivante qui convient.",
      'Les deux réponses précédentes se valent.',
      'Le contraire de la réponse ci-dessus.',
      'Le contraire de la réponse au-dessus.',
    ])
      for (const dit of [t, ...insecables(t)]) {
        expect(juger({ enonce: dit }).refus, dit).toHaveLength(1);
        expect(juger({ options: ['Option inventee a.', dit] }).refus, dit).toHaveLength(1);
        expect(juger({ explication: dit }).refus, dit).toHaveLength(1);
      }
  });

  it('une option faite des autres options, jamais une option qui parle d autre chose', () => {
    const option = (o: string) => juger({ options: ['Un fait.', o, 'Un autre fait.'] });
    for (const o of [
      'A et C sont vraies.',
      'A, B et C',
      'A ou B.',
      'La première et la troisième.',
      'Tout ce qui précède.',
      'Rien de ce qui précède.',
    ]) {
      expect(option(o).refus, o).toEqual([`option : ${o}`]);
      // The same words are no option of a list in an explanation.
      expect(juger({ explication: o }).refus, o).toEqual([]);
    }
    expect(option('Tout ce qui précède le trade compte.')).toEqual(RIEN);
    // Two members of the story may be called A and B.
    expect(option('A et B ont perdu.')).toEqual({ refus: [], aLire: ['option : A et B'] });
  });

  it('un nombre qui compte, ou un mot qui ne fait que suivre, n est pas une lettre ni un numero', () => {
    for (const explication of [
      'Le choix 2 fois.',
      'Une option 3 fois moins chère.',
      "La réponse D'un autre jour.",
      'La réponse a changé.',
      'Réponse 12 du cahier.',
    ])
      expect(juger({ explication }), explication).toEqual(RIEN);
  });
});

describe('ce qui est peut-etre une place se lit, sans etre refuse', () => {
  const aLire = (q: Partial<QuestionDeBanque>) => {
    const { refus, aLire: a } = juger(q);
    expect(refus, JSON.stringify(q)).toEqual([]);
    return a;
  };

  it('une chose que l enonce compte autant que d options, nommee par son rang', () => {
    const enonce = 'Trois réglages sont décrits. Lequel convient ?';
    for (const t of [
      'Le troisième réglage garde les deux.',
      'Seul le dernier réglage convient.',
      'Le réglage B garde les deux.',
      'Le réglage 3 garde les deux.',
    ]) {
      expect(aLire({ enonce, explication: t }), t).toHaveLength(1);
      expect(aLire({ enonce, options: ['Option a.', 'Option b.', t] }), t).toHaveLength(1);
    }
    expect(aLire({ enonce: 'Voici 3 avis. Lequel ?', explication: 'Le 3e avis.' })).toEqual([
      'explication : Le 3e avis',
    ]);
    // Four and five, in letters.
    const choix = (n: number) => Array.from({ length: n }, (_, i) => `Fait ${i} fictif.`);
    for (const [mot, n] of [
      ['Quatre', 4],
      ['Cinq', 5],
    ] as const) {
      const compte = (options: readonly string[]) =>
        aLire({ enonce: `${mot} avis. Lequel ?`, options, explication: 'Le troisième avis.' });
      expect(compte(choix(n)), mot).toEqual(['explication : Le troisième avis']);
      expect(compte(choix(n - 1)), mot).toEqual([]);
    }
  });

  it('une chose que l enonce demande, nommee par son rang', () => {
    for (const enonce of ['Quel réglage convient ?', 'Lequel des réglages convient ?'])
      expect(aLire({ enonce, explication: 'Le troisième réglage garde les deux.' })).toEqual([
        'explication : Le troisième réglage',
      ]);
  });

  it('un rang seul, dans l explication, quel que soit le verbe', () => {
    for (const t of [
      'La troisième tente parce qu elle rassure.',
      'La première propose de doubler.',
      'La première suppose un fait.',
      'La deuxième semble juste.',
      'La première cache le coût.',
      "La première n'a pas de raison.",
      'La première, elle, rassure.',
      'Seule la deuxième est juste.',
      'Le troisième oublie un fait.',
      'Le premier tente.',
      'Les deux premières se contredisent.',
      'Les 2 premières se valent.',
      'Les quatre premières se valent.',
      "L'avant-dernière tente.",
      'La toute première tente.',
      'Un fait : la dernière.',
      'Deux étapes : la première est le plan.',
      'Après deux pertes, la troisième est plus dure.',
      ...insecables('La première propose de doubler.'),
    ])
      expect(aLire({ explication: t }), t).toHaveLength(1);
  });

  it('un rang seul que l histoire a deja dit, ou que le cours cite, passe ; un autre rang, non', () => {
    const histoire = {
      enonce: 'Quatre poussées, dans cet ordre. Que lis-tu ?',
      options: ['La plus grande.', 'La dernière plus petite : un indice.', 'La moyenne.'],
    };
    expect(
      aLire({ ...histoire, explication: 'Elles grandissent, puis la dernière, plus petite.' }),
    ).toEqual([]);
    expect(aLire({ ...histoire, explication: 'La troisième tente.' })).toEqual([
      'explication : La troisième tente',
    ]);
    expect(
      aLire({ explication: 'La carte dit : « Chaque marche, sauf la dernière, compte ».' }),
    ).toEqual([]);
    expect(aLire({ explication: 'La carte dit « un fait ». La dernière tente.' })).toHaveLength(1);
  });

  it('celle du milieu, un choix numerote, une reponse que la suite dit', () => {
    for (const [explication, dit] of [
      ['Celle du milieu oublie un fait.', 'Celle du milieu'],
      ["Celui d'en bas tente.", "Celui d'en bas"],
      ['Le choix B tente.', 'choix B'],
      ['La première réponse du marché compte.', 'La première réponse'],
      ["Le premier choix qu'il fait compte.", 'Le premier choix'],
      ['La dernière option dont il parle.', 'La dernière option'],
    ] as const)
      expect(aLire({ explication }), explication).toEqual([`explication : ${dit}`]);
    expect(aLire({ enonce: 'Que dit la première réponse du marché ?' })).toEqual([
      'enonce : la première réponse',
    ]);
  });
});

describe('ce qui n est pas une place passe', () => {
  it('ce qui n est pas une place n est ni refuse, ni a lire', () => {
    for (const q of [
      { explication: null },
      { explication: 'Ta première réponse compte, et tes trois réponses aussi.' },
      { explication: "Attendre la réponse d'un seul. La réponse a changé." },
      { explication: 'Une deuxième option existe ailleurs. Le choix du haut de gamme.' },
      { explication: "Une bougie. C'est la première bougie, puis la dernière bougie grandit." },
      { enonce: 'Quel réglage ?', explication: "C'est le premier réglage qu'on voit." },
      { enonce: 'Quel réglage ?', explication: 'Le premier réglage dont il parle.' },
      { enonce: 'Trois réglages. Lequel ?', explication: 'Un quatrième réglage existe.' },
      { enonce: 'Trois épreuves. Quelle règle ?', explication: 'Un fait à la dernière épreuve.' },
      { enonce: 'Deux membres parlent. Lequel suit ?', explication: 'Le premier membre suit.' },
      {
        enonce: 'Deux corrections. La première est courte, la seconde longue. Laquelle ?',
        options: ['La première : un fait.', 'La seconde : un fait.'],
        explication: 'La seconde correction est longue. La seconde tente.',
      },
      // An option that ranks what the statement ranks is named by it.
      {
        enonce: 'Le premier avis, puis le second avis, puis le troisième. Quel avis ?',
        options: ['Le premier avis.', 'Le second avis.', 'Le troisième avis.'],
      },
    ])
      expect(juger(q), JSON.stringify(q)).toEqual(RIEN);
  });
});

/**
 * The questions of `questions` are asked right after the video, in bank order, BEFORE any card is open
 * (`questionsDeVisionnage`): a text that leans on « la carte » names what the member has not read. « ta carte » is his own.
 */
const AVANT_LES_CARTES = /(?<!\p{L})(?:la|cette|une|les) cartes?(?!\p{L})/iu;

/** Every question of the banks of a tree: how many were read, and each place said, by its file and its question. */
function jugerLesBanques(racine: string): { lues: number; refus: string[]; aLire: string[] } {
  const refus: string[] = [];
  const aLire: string[] = [];
  let lues = 0;
  for (const famille of ['questions', 'tests', 'cas']) {
    const dossier = join(racine, 'banques', famille);
    if (!existsSync(dossier)) continue;
    for (const nom of readdirSync(dossier).filter((n) => n.endsWith('.json'))) {
      const { items } = JSON.parse(readFileSync(join(dossier, nom), 'utf8')) as {
        items: readonly (QuestionDeBanque & { readonly id: string })[];
      };
      for (const item of items) {
        lues += 1;
        const dites = placesDites(item);
        refus.push(...dites.refus.map((p) => `${famille}/${nom} ${item.id}, ${p}`));
        aLire.push(...dites.aLire.map((p) => `${famille}/${nom} ${item.id}, ${p}`));
        const carte = AVANT_LES_CARTES.exec(
          [item.enonce, ...item.options, item.explication].join(' '),
        )?.[0];
        if (famille === 'questions' && carte)
          refus.push(`${famille}/${nom} ${item.id}, avant les cartes : ${carte}`);
      }
    }
  }
  return { lues, refus, aLire };
}

describe('les banques d un cours', () => {
  it('un cours invente : chaque place dite sort, par son fichier et sa question, dans les trois banques', () => {
    const racine = mkdtempSync(join(tmpdir(), 'banques-inventees-'));
    try {
      const poser = (famille: string, items: readonly unknown[]) => {
        mkdirSync(join(racine, 'banques', famille), { recursive: true });
        writeFileSync(
          join(racine, 'banques', famille, 'module-fictif.json'),
          JSON.stringify({ items }),
        );
      };
      poser('questions', [
        { id: 'q-saine', ...question({}) },
        { id: 'q-enonce', ...question({ enonce: 'Que dit la première réponse ?' }) },
        { id: 'q-carte', ...question({ explication: 'La carte le dit : un fait.' }) },
        { id: 'q-sa-carte', ...question({ enonce: 'Ta carte de transport expire. Et alors ?' }) },
      ]);
      poser('tests', [
        { id: 't-option', ...question({ options: ['Un fait.', 'Comme l’option A.'] }) },
      ]);
      poser('cas', [
        {
          id: 'c-explication',
          ...question({
            enonce: 'Trois réglages. Lequel ?',
            explication: 'La carte le dit : le troisième réglage.',
          }),
        },
      ]);
      expect(jugerLesBanques(racine)).toEqual({
        lues: 6,
        refus: [
          'questions/module-fictif.json q-enonce, enonce : la première réponse',
          'questions/module-fictif.json q-carte, avant les cartes : La carte',
          'tests/module-fictif.json t-option, option : option A',
        ],
        aLire: ['cas/module-fictif.json c-explication, explication : le troisième réglage'],
      });
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });
});

// Registered only with the variable: a skipped test is a red for the bench, and it would be a lie here.
const COURS = process.env['FXMILY_COURS'];
const avecLeCours = COURS ? describe : () => {};

avecLeCours('les banques du vrai cours (FXMILY_COURS)', () => {
  it('aucun enonce, aucune option, aucune explication ne designe une option par sa place', () => {
    const { lues, refus, aLire } = jugerLesBanques(COURS!);
    // What a person reads before the course goes out: it refuses nothing.
    process.stdout.write(`${lues} questions, ${aLire.length} a lire\n${aLire.join('\n')}\n`);
    // A run that reads nothing is never green: a wrong root is a failure, not a pass.
    expect(lues).toBeGreaterThan(0);
    expect(refus).toEqual([]);
  });
});
