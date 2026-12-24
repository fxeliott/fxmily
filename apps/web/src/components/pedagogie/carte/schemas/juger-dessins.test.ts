import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createElement } from 'react';
import { afterAll, describe, expect, it, vi } from 'vitest';

// The registry carries « Un passé, vingt avenirs », whose reads pass the formation's gate: replaced here, as in
// carte-ecran-dom.test.tsx (the server render of the drawing calls none of them).
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));
// `lireLecon` lives beside the reads of the base ; none is called here.
vi.mock('@/lib/db', () => ({ db: {} }));
// The missing image of the invented course is reported: nothing of it leaves a test.
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));

import { MARQUE_ABANDON } from '../../../../../../../scripts/pedagogie/lib/commun.mjs';
import {
  CHAMPS_TEXTE,
  TYPES_DESSINES,
  blocsDeDessin,
  ecartsALaListe,
  lireListe,
  refusDessins,
} from '../../../../../../../scripts/pedagogie/lib/dessins.mjs';

import { lireCarte } from '@/lib/pedagogie/lecon/schema';
import { lireLecon } from '@/lib/pedagogie/lecons';
import { OBJECTIFS } from '@/lib/pedagogie/objectifs';

import { titreDeCarte } from '../carte-lecon';
import { ecartsDesCaptures } from '../juger-captures';

import { lignesDuBloc, type SchemaProps } from './commun';
import { BAS, HAUT } from './fait-carte-6';
import { jugerCarte, jugerNoeuds, texteVisible, type DessinJuge } from './juger-dessins';

/**
 * The guard of the drawings, its two halves.
 *
 * The half that draws (juger-dessins.ts), on fictive cards first: each refusal is the shape of a real failure. The
 * stand-in is what card 1 showed from Nov 2 to Nov 10, 2026 (its first line had lost its targets) ; « rien » is what
 * `quatre-cases` renders when its matrix does not read.
 *
 * The half that reads (scripts/pedagogie/lib/dessins.mjs), which the loader plays on every course it loads: the
 * drawing blocks of a module are those of the list kept with the course, or the course does not enter.
 *
 * Then the REAL course, only when `FXMILY_COURS` names a tree of its repository (the private one: no word of it lives
 * here, so the public CI has one test fewer, none skipped). Each card is read as the screen reads it (`lireLecon`),
 * each drawing is drawn with its text, and each one must match its line of the list, down to the text a member reads
 * in it. `FXMILY_DESSINS=ecrire` rewrites the list, never when a drawing is refused, and never passes: the diff of the
 * list, in clear, is what someone reads before it counts.
 */
const carte = (...blocs: string[]) => ['Un texte fictif.', ...blocs].join('\n\n');
const bloc = (tete: string, ...lignes: string[]) => [`::: ${tete}`, ...lignes, ':::'].join('\n');

const JUGER_LU = bloc(
  'schema id=deux-facons-de-juger-une-perte',
  'Un cote fictif : cible une, cible deux. Rien de fictif a en tirer.',
  'L autre cote fictif : une question fictive ? Issue une : une suite fictive. Issue deux : une autre suite.',
);
const JUGER_SANS_CIBLES = bloc(
  'schema id=deux-facons-de-juger-une-perte',
  'Un cote fictif, sans ses cibles. Rien de fictif a en tirer.',
  'L autre cote fictif : une question fictive ? Issue une : une suite fictive. Issue deux : une autre suite.',
);
const CASES = [
  'Decision fictive A, resultat fictif X : verdict fictif un.',
  'Decision fictive B, resultat fictif X : verdict fictif deux.',
  'Decision fictive A, resultat fictif Y : verdict fictif trois.',
  'Decision fictive B, resultat fictif Y : verdict fictif quatre.',
];
// One word of a decision changes on one line: three decisions are read where the grid wants two.
const CASES_TROIS_DECISIONS = [...CASES.slice(0, 3), CASES[3]!.replace('fictive B', 'fictive C')];

describe('jugerCarte : chaque dessin est dessine avec son texte', () => {
  it('un dessin que son composant lit : aucun refus, rendu avec ses lignes, et le texte qu un membre y lit', () => {
    const r = jugerCarte(carte(JUGER_LU));
    expect(r.refus).toEqual([]);
    expect(r.dessins).toHaveLength(1);
    const d = r.dessins[0]!;
    expect({ type: d.type, attributs: d.attributs, lignes: d.lignes }).toEqual({
      type: 'schema',
      attributs: { id: 'deux-facons-de-juger-une-perte' },
      lignes: JUGER_LU.split('\n').slice(1, -1),
    });
    // The words of the block are in the drawing, and no tag, no entity, no line break is left in what is kept.
    expect(d.rendu).toContain('cible une');
    expect(d.rendu).toContain('une question fictive');
    expect(d.rendu).not.toMatch(/[<>\n]|&[a-z#0-9]+;| {2}/u);
  });

  it('le defaut du 2 novembre : une ligne sans ses cibles donne le dessin de remplacement, refuse', () => {
    expect(jugerCarte(carte(JUGER_SANS_CIBLES)).refus).toEqual([
      { id: 'deux-facons-de-juger-une-perte', raison: 'remplacement' },
    ]);
  });

  it('un composant qui ne rend rien : refuse, « rien »', () => {
    expect(jugerCarte(carte(bloc('schema id=quatre-cases', ...CASES))).refus).toEqual([]);
    expect(
      jugerCarte(carte(bloc('schema id=quatre-cases', ...CASES_TROIS_DECISIONS))).refus,
    ).toEqual([{ id: 'quatre-cases', raison: 'rien' }]);
  });

  it('un id que le registre ne connait pas : refuse, pour un schema comme pour une analogie', () => {
    expect(jugerCarte(carte(bloc('schema id=dessin-inconnu', 'Une ligne.'))).refus).toEqual([
      { id: 'dessin-inconnu', raison: 'id-absent' },
    ]);
    expect(jugerCarte(carte(bloc('analogie id=dessin-inconnu', 'Une image.'))).refus).toEqual([
      { id: 'dessin-inconnu', raison: 'id-absent' },
    ]);
  });

  it('un id qui porte le nom d une fonction de tout objet n est pas un dessin : refuse, sans erreur', () => {
    expect(jugerCarte(carte(bloc('schema id=constructor', 'Une ligne.'))).refus).toEqual([
      { id: 'constructor', raison: 'id-absent' },
    ]);
  });

  it('une analogie sans dessin : rien a dessiner, aucun refus, mais elle est nommee ; une carte sans bloc : rien', () => {
    expect(jugerCarte(carte(bloc('analogie', 'Une image en mots.')))).toEqual({
      refus: [],
      dessins: [{ type: 'analogie', attributs: {}, lignes: ['Une image en mots.'], rendu: '' }],
    });
    expect(jugerCarte(carte())).toEqual({ refus: [], dessins: [] });
  });

  it('plusieurs dessins dans une carte : chacun est juge, seul le mauvais est refuse', () => {
    const r = jugerCarte(carte(JUGER_LU, bloc('schema id=quatre-cases', ...CASES_TROIS_DECISIONS)));
    expect(r.dessins.map((d) => d.attributs['id'])).toEqual([
      'deux-facons-de-juger-une-perte',
      'quatre-cases',
    ]);
    expect(r.refus).toEqual([{ id: 'quatre-cases', raison: 'rien' }]);
  });

  // The screen is carte-ecran.tsx: it hands a drawing its video, and no `onRevoir` today.
  // Handed one here, the guard would draw minutes no member sees.
  it('un dessin est juge avec ce que l ecran lui donne : sa video, et de quoi revoir une minute seulement si on le lui passe', () => {
    const Temoin = ({ id, onRevoir, videoId }: SchemaProps) =>
      createElement(
        'div',
        { 'data-schema': id },
        onRevoir ? 'avec revoir' : 'sans revoir',
        ` ${videoId ?? 'sans video'}`,
      );
    const noeuds = lireCarte(carte(bloc('schema id=dessin-temoin', 'Une ligne.')));
    const registre = { 'dessin-temoin': Temoin };
    const rendus = (options: Parameters<typeof jugerNoeuds>[1]) =>
      jugerNoeuds(noeuds, options).dessins.map((d) => d.rendu);
    expect(rendus({ registre, videoId: '100000001' })).toEqual(['sans revoir 100000001']);
    expect(rendus({ registre, onRevoir: () => {} })).toEqual(['avec revoir sans video']);
  });

  // A tripwire, not a proof: it reads the one caller of the card. The day the screen hands `onRevoir`, this turns red,
  // and the test of the real course below must hand it too before the list of the course is rewritten.
  it('l ecran ne donne pas onRevoir aux dessins aujourd hui (le jour ou il le donne, le garde le donne aussi)', () => {
    const ecran = readFileSync(new URL('../carte-ecran.tsx', import.meta.url), 'utf8');
    expect(ecran).toContain('<CarteLecon');
    expect(ecran).not.toMatch(/onRevoir\s*=/u);
  });

  it('le texte d un rendu : balises otees, entites relues, espaces replies', () => {
    // Two paragraphs that touch are two words apart ; a line break inside one is a single space.
    expect(
      texteVisible('<p class="a">Un &amp;\n  <b>deux</b></p><p>l&#x27;autre &lt;ici&gt;</p>'),
    ).toBe("Un & deux l'autre <ici>");
    expect(texteVisible('')).toBe('');
  });
});

/** The drawing blocks of a card as the screen's reader gives them. */
const commeLEcran = (texte: string) =>
  lireCarte(texte).flatMap((n) =>
    n.nature === 'bloc' && TYPES_DESSINES.includes(n.bloc.type)
      ? [{ type: n.bloc.type, attributs: n.bloc.attributs, lignes: lignesDuBloc(n.bloc.texte) }]
      : [],
  );

describe('blocsDeDessin : le chargeur lit les blocs de dessin comme l ecran', () => {
  it('memes blocs, memes attributs, memes lignes : en-tete, commentaire, retrait, fin de ligne Windows', () => {
    const texte = [
      '---',
      'module: module-fictif',
      '---',
      'Un texte fictif.',
      '',
      '<!-- un commentaire qui porte un bloc :',
      '::: schema id=dans-un-commentaire',
      ':::',
      '-->',
      '  ::: simulateur id=simulateur-risque reglage=serie',
      '   Une consigne fictive.   ',
      '',
      '  :::',
      '::: definition',
      'Un mot fictif.',
      ':::',
      '::: analogie',
      'Une image en mots.',
      ':::',
      '::: schema id=dessin-fictif autre=valeur',
      ':::',
    ].join('\r\n');
    const lus = blocsDeDessin(texte);
    expect(lus).toEqual(commeLEcran(texte));
    expect(lus).toEqual([
      {
        type: 'simulateur',
        attributs: { id: 'simulateur-risque', reglage: 'serie' },
        lignes: ['Une consigne fictive.'],
      },
      { type: 'analogie', attributs: {}, lignes: ['Une image en mots.'] },
      { type: 'schema', attributs: { id: 'dessin-fictif', autre: 'valeur' }, lignes: [] },
    ]);
  });

  it.each([
    ['un bloc dans un bloc', '::: schema id=un\n::: schema id=deux\n:::\n:::'],
    ['un attribut mal forme', '::: schema id\n:::'],
    ['une fermeture sans bloc', 'Un texte fictif.\n:::'],
    ['un bloc jamais ferme', '::: schema id=un\nUne ligne.'],
  ])('une carte que l ecran refuse leve ici aussi : %s', (_nom, texte) => {
    expect(() => lireCarte(texte)).toThrow();
    expect(() => blocsDeDessin(texte)).toThrow();
  });

  it('les trois types de dessin sont ceux que le garde dessine', () => {
    expect(TYPES_DESSINES).toEqual(['schema', 'simulateur', 'analogie', 'graphique']);
    expect(
      jugerCarte(carte(bloc('definition', 'Un mot.'), bloc('citation', 'Une phrase.'))).dessins,
    ).toEqual([]);
  });
});

interface Ligne extends DessinJuge {
  readonly carte: string;
  readonly nombres?: readonly string[];
}

const un = (plus: Partial<Ligne> = {}): Ligne => ({
  carte: 'carte-fictive-un.md',
  type: 'schema',
  attributs: { id: 'dessin-fictif' },
  lignes: ['Une ligne fictive.', 'Une autre ligne fictive.'],
  rendu: 'Un rendu fictif.',
  ...plus,
});
const deux = un({ carte: 'carte-fictive-deux.md', attributs: { id: 'autre-dessin' } });

describe('ecartsALaListe : un bloc de dessin qui change, bouge ou disparait ne ressemble plus a sa ligne', () => {
  it('les memes blocs, les cartes dans un autre ordre et les attributs ecrits dans un autre ordre : aucun ecart', () => {
    const simulateur = un({
      type: 'simulateur',
      attributs: { id: 'dessin-fictif', reglage: 'double' },
    });
    const memeAutrement = { ...simulateur, attributs: { reglage: 'double', id: 'dessin-fictif' } };
    expect(ecartsALaListe([un(), simulateur, deux], [deux, un(), memeAutrement])).toEqual([]);
    expect(ecartsALaListe([], [])).toEqual([]);
  });

  // The first and the last drawing of one card swapped their places, every byte kept, all green.
  it('deux dessins d une meme carte qui echangent leur place : chacun est nomme des deux cotes', () => {
    const second = un({ attributs: { id: 'second-dessin' } });
    expect(ecartsALaListe([un(), second, deux], [second, un(), deux])).toEqual([
      'carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace',
      'carte-fictive-un.md schema second-dessin : attendu par la liste, absent, change ou deplace',
      'carte-fictive-un.md schema second-dessin : bloc neuf, change ou deplace, pas dans la liste',
      'carte-fictive-un.md schema dessin-fictif : bloc neuf, change ou deplace, pas dans la liste',
    ]);
  });

  it('un bloc dont le texte change (deux lignes echangees suffisent) : nomme des deux cotes', () => {
    const echange = un({ lignes: [...un().lignes].reverse() });
    expect(ecartsALaListe([un(), deux], [echange, deux])).toEqual([
      'carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace',
      'carte-fictive-un.md schema dessin-fictif : bloc neuf, change ou deplace, pas dans la liste',
    ]);
  });

  it('un bloc supprime, un bloc ajoute, un bloc passe dans une autre carte : chacun est un ecart', () => {
    expect(ecartsALaListe([un(), deux], [deux])).toEqual([
      'carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace',
    ]);
    expect(ecartsALaListe([deux], [un(), deux])).toEqual([
      'carte-fictive-un.md schema dessin-fictif : bloc neuf, change ou deplace, pas dans la liste',
    ]);
    expect(ecartsALaListe([un()], [un({ carte: 'carte-fictive-deux.md' })])).toHaveLength(2);
  });

  it('un attribut qui change, une analogie qui perd son id, un bloc lu deux fois pour une ligne : des ecarts', () => {
    const double = un({
      type: 'simulateur',
      attributs: { id: 'dessin-fictif', reglage: 'double' },
    });
    const serie = { ...double, attributs: { id: 'dessin-fictif', reglage: 'serie' } };
    expect(ecartsALaListe([double], [serie])).toHaveLength(2);
    const analogie = un({ type: 'analogie' });
    expect(ecartsALaListe([analogie], [{ ...analogie, attributs: {} }])).toEqual([
      'carte-fictive-un.md analogie dessin-fictif : attendu par la liste, absent, change ou deplace',
      'carte-fictive-un.md analogie (sans id) : bloc neuf, change ou deplace, pas dans la liste',
    ]);
    expect(ecartsALaListe([un()], [un(), un()])).toEqual([
      'carte-fictive-un.md schema dessin-fictif : bloc neuf, change ou deplace, pas dans la liste',
    ]);
  });

  it('le texte seul par defaut ; avec le rendu et les nombres, ce que le composant montre compte aussi', () => {
    const autreRendu = un({ rendu: 'Un rendu ou une ligne manque.' });
    const avecNombres = un({ nombres: ['11', '22'] });
    expect(ecartsALaListe([un()], [autreRendu])).toEqual([]);
    expect(ecartsALaListe([un()], [avecNombres])).toEqual([]);
    const tous = [...CHAMPS_TEXTE, 'rendu', 'nombres'];
    expect(ecartsALaListe([un()], [un()], tous)).toEqual([]);
    expect(ecartsALaListe([un()], [autreRendu], tous)).toHaveLength(2);
    expect(ecartsALaListe([un()], [avecNombres], tous)).toHaveLength(2);
    expect(ecartsALaListe([avecNombres], [un({ nombres: ['11', '23'] })], tous)).toHaveLength(2);
  });
});

const texteDe = (l: Ligne, autour = 'Un texte fictif.') =>
  [
    autour,
    '',
    `::: ${l.type} ${Object.entries(l.attributs)
      .map(([k, v]) => `${k}=${v}`)
      .join(' ')}`.trimEnd(),
    ...l.lignes,
    ':::',
  ].join('\n');
const CARTE_UN = { carte: un().carte, texte: texteDe(un()) };
const SANS_DESSIN = { carte: 'carte-fictive-trois.md', texte: 'Un texte fictif, sans dessin.' };

describe('refusDessins : ce que le chargeur refuse d un module, sur le texte seul', () => {
  it('les blocs sont ceux de la liste : aucun refus ; un module sans dessin et sans liste ne doit rien', () => {
    expect(refusDessins([CARTE_UN, SANS_DESSIN], [un()])).toEqual([]);
    expect(refusDessins([SANS_DESSIN], undefined)).toEqual([]);
    expect(refusDessins([SANS_DESSIN], [])).toEqual([]);
    expect(refusDessins([], [])).toEqual([]);
  });

  it('un dessin sans liste, une liste illisible, une liste dont les cartes ont disparu : refuses', () => {
    expect(refusDessins([CARTE_UN], undefined)).toEqual(['liste des dessins absente']);
    expect(refusDessins([CARTE_UN], null)).toEqual(['liste des dessins illisible']);
    expect(refusDessins([], [un()])).toEqual([
      'carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace',
    ]);
  });

  it('une ligne du bloc retouchee, un bloc efface, un dessin neuf (une analogie nommee par une autre cle) : refuses', () => {
    const retouche = { ...CARTE_UN, texte: CARTE_UN.texte.replace('Une autre ligne', 'Une ligne') };
    expect(refusDessins([retouche], [un()])).toHaveLength(2);
    expect(refusDessins([SANS_DESSIN], [un()])).toHaveLength(1);
    const neuve = {
      carte: SANS_DESSIN.carte,
      texte: carte(bloc('analogie dessin=dessin-fictif', 'Une image.')),
    };
    expect(refusDessins([CARTE_UN, neuve], [un()])).toEqual([
      'carte-fictive-trois.md analogie (sans id) : bloc neuf, change ou deplace, pas dans la liste',
    ]);
  });

  it('une carte que l ecran ne lirait pas est nommee, et ses dessins manquent a la liste', () => {
    const cassee = { ...CARTE_UN, texte: CARTE_UN.texte.replace(/\n:::$/u, '') };
    expect(refusDessins([cassee], [un()])).toEqual([
      'carte-fictive-un.md : carte illisible (bloc non ferme)',
      'carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace',
    ]);
    expect(refusDessins([cassee], undefined)).toEqual([
      'carte-fictive-un.md : carte illisible (bloc non ferme)',
    ]);
  });

  it('les nombres qu un dessin ecrit lui-meme : sa carte doit les dire, ailleurs que dans un commentaire', () => {
    const liste = [un({ nombres: ['11', '22'] })];
    const dit = (autour: string) => [{ carte: un().carte, texte: texteDe(un(), autour) }];
    expect(refusDessins(dit('De 11 a 22 comptes fictifs sur 100.'), liste)).toEqual([]);
    expect(refusDessins(dit('De 11 a 23 comptes fictifs sur 100.'), liste)).toEqual([
      'carte-fictive-un.md schema dessin-fictif : la carte ne dit plus 22',
    ]);
    expect(refusDessins(dit('Ils sont 11, ou 22.'), liste)).toEqual([]);
    // 122 is not 22, nor is 22,5 or 0,22 ; a comment, a cited minute and the header of a block say nothing to a member.
    for (const muet of [
      'De 11 a 122 comptes fictifs.',
      'De 11 a 22,5 comptes fictifs.',
      'De 11 a 0.22 compte fictif.',
      'De 11 comptes fictifs, a 22:05 de la video.',
      'De 11 comptes fictifs, a 05:22 de la video.',
      'De 11 comptes fictifs. <!-- la source dit 11-22 -->',
      'De 11 comptes fictifs [100000001 22:05].',
      'De 11 comptes fictifs.\n\n::: definition id=mot-22\nUn mot.\n:::',
    ])
      expect(refusDessins(dit(muet), liste), muet).toEqual([
        'carte-fictive-un.md schema dessin-fictif : la carte ne dit plus 22',
      ]);
  });

  it('lireListe : la forme du contrat, ou rien', () => {
    expect(lireListe(JSON.stringify([un(), un({ nombres: ['11'] })]))).toHaveLength(2);
    expect(lireListe('[]')).toEqual([]);
    for (const mauvais of [
      'pas du json',
      '{}',
      '[null]',
      JSON.stringify([{ ...un(), lignes: 'Une ligne.' }]),
      JSON.stringify([{ ...un(), type: 'definition' }]),
      JSON.stringify([{ ...un(), attributs: ['id'] }]),
      JSON.stringify([{ ...un(), rendu: undefined }]),
      JSON.stringify([{ ...un(), nombres: ['onze'] }]),
    ])
      expect(lireListe(mauvais), mauvais).toBeNull();
  });
});

// The loader's source as its own `sourceDisque` and `sourceGit` build it: an image block is checked on its bytes.
type Source = {
  commit: string;
  noms: string[];
  lire: (nom: string) => string;
  octets: (nom: string) => Buffer;
};
type Lot = {
  refus: string[];
  contenus: {
    family: string;
    content_key: string;
    module_id: string | null;
    body: { texte?: string };
  }[];
};
// A computed URL, never a literal: tsc does not type the loader (banques.test.ts does the same).
const chargeur = async () =>
  (await import(
    /* @vite-ignore */ new URL(
      '../../../../../../../scripts/pedagogie/chargeur.mjs',
      import.meta.url,
    ).href
  )) as { construire: (src: Source, portee: string | null) => Lot };

describe(
  'le chargeur : un cours dont un dessin ne ressemble plus a sa ligne n entre pas',
  { timeout: 120_000 },
  () => {
    const construire = async (depot: Record<string, string>) =>
      (await chargeur()).construire(
        // `octets` as both loader sources have it (sourceDisque, sourceGit): a fictive tree carries its bytes too.
        {
          commit: 'racine-fictive',
          noms: Object.keys(depot),
          lire: (nom) => depot[nom]!,
          octets: (nom) => Buffer.from(depot[nom]!, 'utf8'),
        },
        null,
      );
    const M = 'prop-firms';
    const CARTE = `cours/${M}/carte-fictive-un.md`;
    const LISTE = `dessins/${M}.json`;
    const liste = (...l: Ligne[]) => JSON.stringify(l);

    it('la carte et sa liste disent la meme chose : aucun refus, la carte est chargee', async () => {
      const lot = await construire({ [CARTE]: CARTE_UN.texte, [LISTE]: liste(un()) });
      expect(lot.refus).toEqual([]);
      expect(lot.contenus.map((c) => c.content_key)).toEqual([`${M}/carte-fictive-un`]);
    });

    it('une carte sans dessin et sans liste se charge comme avant ce garde', async () => {
      expect((await construire({ [CARTE]: SANS_DESSIN.texte })).refus).toEqual([]);
    });

    it('un bloc retouche, une liste absente, une liste illisible : refuses, par le nom du module', async () => {
      const retouche = CARTE_UN.texte.replace('Une autre ligne', 'Une ligne');
      expect((await construire({ [CARTE]: retouche, [LISTE]: liste(un()) })).refus).toEqual([
        `dessins ${M} carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace`,
        `dessins ${M} carte-fictive-un.md schema dessin-fictif : bloc neuf, change ou deplace, pas dans la liste`,
      ]);
      expect((await construire({ [CARTE]: CARTE_UN.texte })).refus).toEqual([
        `dessins ${M} liste des dessins absente`,
      ]);
      expect((await construire({ [CARTE]: CARTE_UN.texte, [LISTE]: '{' })).refus).toEqual([
        `dessins ${M} liste des dessins illisible`,
      ]);
    });

    it('une liste dont le module n a plus de carte, et un nombre que la carte ne dit plus : refuses', async () => {
      expect((await construire({ [LISTE]: liste(un()) })).refus).toEqual([
        `dessins ${M} carte-fictive-un.md schema dessin-fictif : attendu par la liste, absent, change ou deplace`,
      ]);
      const lot = await construire({
        [CARTE]: CARTE_UN.texte,
        [LISTE]: liste(un({ nombres: ['11'] })),
      });
      expect(lot.refus).toEqual([
        `dessins ${M} carte-fictive-un.md schema dessin-fictif : la carte ne dit plus 11`,
      ]);
    });

    it('une ligne marquee du cadre abandonne est retiree avant de comparer : la liste est celle du texte stocke', async () => {
      const marquee = CARTE_UN.texte.replace(
        'Une autre ligne fictive.',
        `Une autre ligne fictive.\nUne ligne retiree ${MARQUE_ABANDON}`,
      );
      expect((await construire({ [CARTE]: marquee, [LISTE]: liste(un()) })).refus).toEqual([]);
    });
  },
);

const COURS = process.env['FXMILY_COURS'];
const ECRIRE = process.env['FXMILY_DESSINS'] === 'ecrire';

/** A whole course judged from its tree: the number of drawings judged, and every refusal of the loader and the screen. */
async function jugerLeCours(
  racine: string,
  ecrire: boolean,
): Promise<{ juges: number; refus: string[] }> {
  // The whole tree through the loader's own `construire`: its refusals, and the text it would store (one source of
  // the stored text: this test had its own reading of the cards, a second copy of the loader's).
  const noms = (readdirSync(racine, { recursive: true }) as string[])
    .map((n) => n.replaceAll('\\', '/'))
    .filter((n) => !/^\.git(\/|$)/u.test(n) && statSync(join(racine, n)).isFile());
  const lot = (await chargeur()).construire(
    // `octets` as the loader's own `sourceDisque` has it: an image block is checked on its bytes (image-illisible).
    {
      commit: 'arbre',
      noms,
      lire: (n) => readFileSync(join(racine, n), 'utf8'),
      octets: (n) => readFileSync(join(racine, n)),
    },
    null,
  );
  // What the loader refuses is a refusal here too ; a run that rewrites the list is rewriting what it says of the drawings.
  const refus = lot.refus
    .filter((r) => !(ecrire && r.startsWith('dessins ')))
    .map((r) => `chargeur : ${r}`);
  const cartesDe = new Map<string, { carte: string; texte: string }[]>();
  for (const c of lot.contenus)
    if (c.family === 'carte' && c.module_id)
      cartesDe.set(c.module_id, [
        ...(cartesDe.get(c.module_id) ?? []),
        { carte: `${c.content_key.slice(c.module_id.length + 1)}.md`, texte: c.body.texte ?? '' },
      ]);
  const duRendu: string[] = [];
  // The twin guard (juger-captures.ts): each capture block of each card has its image in this tree. Never mixed with
  // `duRendu`: it says nothing of the drawings, and does not hold back the writing of their list.
  const desCaptures: string[] = [];
  vi.stubEnv('PEDAGOGIE_MEDIA_RACINE', racine);
  let juges = 0;
  for (const [m, cartes] of cartesDe) {
    const vus: Ligne[] = [];
    for (const { carte: f, texte } of cartes) {
      // The card as the screen reads it, validated whole: a card the screen refuses is not served, and its module
      // with it (a simulator setting the schema refuses was drawn and passed).
      let lecon;
      try {
        lecon = lireLecon({
          contentKey: `${m}/${f.slice(0, -3)}`,
          moduleId: m,
          body: { texte },
        }).lecon;
      } catch (e) {
        duRendu.push(`${m}/${f} : ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
      if (JSON.stringify(blocsDeDessin(texte)) !== JSON.stringify(commeLEcran(texte)))
        duRendu.push(`${m}/${f} : le chargeur et l ecran ne lisent pas les memes blocs de dessin`);
      const r = jugerNoeuds(lecon.noeuds, { videoId: lecon.videoId });
      for (const x of r.refus) duRendu.push(`${m}/${f} ${x.id || '(sans id)'} : ${x.raison}`);
      desCaptures.push(...(await ecartsDesCaptures(`${m}/${f}`, texte, lecon.noeuds)));
      for (const d of r.dessins)
        vus.push({
          carte: f,
          ...d,
          // This drawing writes its two figures itself: the list says them, and the loader holds the card to them.
          ...(d.attributs['id'] === 'fait-carte-6' ? { nombres: [String(BAS), String(HAUT)] } : {}),
        });
    }
    juges += vus.length;
    const fichier = join(racine, 'dessins', `${m}.json`);
    if (ecrire) {
      // Never over a refused drawing: a list written then would hold the stand-in as the expected render.
      if (duRendu.length === 0) {
        mkdirSync(join(racine, 'dessins'), { recursive: true });
        writeFileSync(fichier, `${JSON.stringify(vus, null, 2)}\n`);
      }
      continue;
    }
    // The loader has compared the text (its refusals are above) ; what only the app can see is the render.
    const liste = existsSync(fichier) ? lireListe(readFileSync(fichier, 'utf8')) : null;
    if (liste && !lot.refus.some((r) => r.startsWith(`dessins ${m} `)))
      for (const e of ecartsALaListe(liste, vus, [...CHAMPS_TEXTE, 'rendu', 'nombres']))
        duRendu.push(`${m} ${e} (ce que le dessin montre)`);
  }
  return { juges, refus: [...refus, ...duRendu, ...desCaptures] };
}
afterAll(() => {
  vi.unstubAllEnvs();
});

describe('le garde du vrai cours, sur un cours invente', { timeout: 120_000 }, () => {
  it('une carte dont une capture n a pas son image : le cours entier est refuse, par la carte et l id du bloc', async () => {
    const M = 'prop-firms';
    const racine = mkdtempSync(join(tmpdir(), 'cours-invente-'));
    try {
      mkdirSync(join(racine, 'cours', M), { recursive: true });
      writeFileSync(
        join(racine, 'cours', M, 'carte-fictive.md'),
        [
          '---',
          `module: ${M}`,
          'carte: carte-fictive',
          'videoId: null',
          'premiereDuModule: false',
          `notions: [${M}.notion-fictive]`,
          `objectif: ${OBJECTIFS.find((o) => o.module === M)!.id}`,
          'chapitre: 1',
          '---',
          'Un texte fictif.',
          '',
          bloc('capture id=100000009_1', 'Une legende fictive.'),
          '',
          bloc('question-libre id=production-fictive', 'Une consigne fictive ?'),
        ].join('\n'),
      );
      expect((await jugerLeCours(racine, false)).refus).toContain(
        `${M}/carte-fictive.md capture 100000009_1 : image-absente`,
      );
    } finally {
      rmSync(racine, { recursive: true, force: true });
    }
  });
});

// Registered only with the variable: a skipped test is a red for the bench, and it would be a lie here.
const avecLeCours = COURS ? describe : () => {};

avecLeCours('les dessins du vrai cours (FXMILY_COURS)', { timeout: 120_000 }, () => {
  it('le chargeur accepte le cours, chaque carte se lit comme a l ecran, chaque dessin est dessine avec son vrai texte, et rien n a change sans avoir ete lu', async () => {
    const { juges, refus } = await jugerLeCours(COURS!, ECRIRE);
    // A run that judges nothing is never green: a wrong root is a failure, not a pass.
    expect(juges).toBeGreaterThan(0);
    expect(refus).toEqual([]);
    // A run that writes the list never passes: the list counts only after someone read its diff.
    expect(
      ECRIRE,
      'liste des dessins ecrite : lis son diff mot par mot (git diff --word-diff : lignes et rendu de chaque dessin), puis rejoue sans FXMILY_DESSINS',
    ).toBe(false);
  });

  it('chaque carte du cours a son titre ecrit : sans lui, l ecran montrait le nom de son fichier', () => {
    const noms = (readdirSync(join(COURS!, 'cours'), { recursive: true }) as string[])
      .filter((n) => n.endsWith('.md'))
      .map((n) => n.replaceAll('\\', '/').split('/').pop()!.slice(0, -3));
    expect(noms.length).toBeGreaterThan(0);
    expect(noms.filter((n) => titreDeCarte(n) === n)).toEqual([]);
  });
});
