import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: vi.fn() }));
// The screen of a card carries the registry of the drawings, whose reads pass the formation's gate: replaced as in
// schemas/juger-dessins.test.ts.
vi.mock('@/app/(pedagogie)/formation/vingt-avenirs-actions', () => ({
  passeAction: vi.fn(),
  bougieSuivanteAction: vi.fn(),
  vingtAvenirsAction: vi.fn(),
}));

import { lireCaptures } from '@/lib/pedagogie/captures';
import { lireCarte } from '@/lib/pedagogie/lecon/schema';
import { moduleParcours, PUBLICATION } from '@/lib/pedagogie/parcours';

import { ecartsDesCaptures, jugerCaptures } from './juger-captures';

/**
 * The guard of the captures on an invented course: its folder of images, its cards, the server's own read and the
 * app's own screen of a card. The REAL course passes the same guard in schemas/juger-dessins.test.ts, when `FXMILY_COURS`
 * names its tree.
 */
const VIDEO = moduleParcours('independance-education').videos[0]!.vimeoId;
/** A video of a module that is not published. */
const VIDEO_FERMEE = moduleParcours('comprehension-de-marche').videos[0]!.vimeoId;
let cours = '';

beforeAll(() => {
  cours = fs.mkdtempSync(path.join(os.tmpdir(), 'cours-invente-'));
  // A lossy WebP that says 1600 x 526, and nothing more: no image of anyone.
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'latin1');
  b.writeUInt32LE(22, 4);
  b.write('WEBPVP8 ', 8, 'latin1');
  b.writeUIntBE(0x9d012a, 23, 3);
  b.writeUInt16LE(1600, 26);
  b.writeUInt16LE(526, 28);
  for (const [video, n] of [
    [VIDEO, 1],
    [VIDEO, 2],
    [VIDEO_FERMEE, 1],
  ] as const) {
    fs.mkdirSync(path.join(cours, 'captures', video), { recursive: true });
    fs.writeFileSync(path.join(cours, 'captures', video, `${video}_${n}.webp`), b);
  }
});
afterAll(() => {
  vi.unstubAllEnvs();
  fs.rmSync(cours, { recursive: true, force: true });
});
beforeEach(() => {
  vi.stubEnv('PEDAGOGIE_MEDIA_RACINE', cours);
});

const bloc = (tete: string, legende = 'Une legende fictive.') =>
  `::: capture ${tete}\n${legende}\n:::`;
/** A card judged as it is served: read by the app's reader, its captures resolved by the server. */
const juger = async (...blocs: string[]) => {
  const noeuds = lireCarte(['Un texte fictif.', ...blocs].join('\n\n'));
  return jugerCaptures(noeuds, await lireCaptures(noeuds, PUBLICATION));
};

describe('jugerCaptures : aucune carte servie n a une capture sans image', () => {
  it('chaque capture du cours invente a son image : aucun refus, chacune est jugee', async () => {
    expect(await juger(bloc(`id=${VIDEO}_1 source=tradingview`), bloc(`id=${VIDEO}_2`))).toEqual({
      juges: 2,
      refus: [],
    });
  });

  it('une image absente du cours : refusee, par l id de son bloc, les autres gardees', async () => {
    expect(await juger(bloc(`id=${VIDEO}_1`), bloc(`id=${VIDEO}_9`))).toEqual({
      juges: 2,
      refus: [{ id: `${VIDEO}_9`, raison: 'image-absente' }],
    });
  });

  it('un id mal forme, un id absent, une legende vide : refuses, chacun par sa raison', async () => {
    expect(
      (await juger(bloc('id=constructor'), bloc('source=video'), bloc(`id=${VIDEO}_1`, ''))).refus,
    ).toEqual([
      { id: 'constructor', raison: 'id-mal-forme' },
      { id: '', raison: 'id-mal-forme' },
      { id: `${VIDEO}_1`, raison: 'legende-vide' },
    ]);
  });

  it('un bloc dessine sans son image : refuse', async () => {
    const noeuds = lireCarte(bloc(`id=${VIDEO}_1`));
    const captures = await lireCaptures(noeuds, PUBLICATION);
    expect(jugerCaptures(noeuds, captures, () => null).refus).toEqual([
      { id: `${VIDEO}_1`, raison: 'rien' },
    ]);
  });

  it('une carte sans capture : rien a juger, rien de refuse', async () => {
    expect(await juger('::: analogie\nUne image en mots.\n:::')).toEqual({ juges: 0, refus: [] });
  });
});

describe('ecartsDesCaptures : une carte du cours, dite par son nom', () => {
  const ecarts = (texte: string, noeuds = lireCarte(texte)) =>
    ecartsDesCaptures('module/carte-fictive.md', texte, noeuds);
  const DEUX = [
    'Un texte fictif.',
    bloc(`id=${VIDEO}_1 source=tradingview`),
    `<!--\n${bloc(`id=${VIDEO}_9`)}\n-->`,
    bloc(`id=${VIDEO}_2`),
  ].join('\n\n');

  it('chaque capture ecrite est jugee, aucune en commentaire : aucun ecart', async () => {
    expect(await ecarts(DEUX)).toEqual([]);
    expect(await ecarts('Un texte fictif, sans capture.')).toEqual([]);
  });

  it('une capture ecrite que rien ne juge : un ecart, meme sans aucun refus', async () => {
    expect(await ecarts(DEUX, [])).toEqual([
      'module/carte-fictive.md : captures ecrites 2, jugees 0',
    ]);
  });

  it('un module ferme est juge comme ouvert : son image presente ne dit rien, son image absente est dite', async () => {
    expect(await ecarts(bloc(`id=${VIDEO_FERMEE}_1`))).toEqual([]);
    expect(await ecarts([bloc(`id=${VIDEO_FERMEE}_2`), bloc('source=video')].join('\n\n'))).toEqual(
      [
        `module/carte-fictive.md capture ${VIDEO_FERMEE}_2 : image-absente`,
        'module/carte-fictive.md capture (sans id) : id-mal-forme',
      ],
    );
  });
});

describe('la feuille d une capture', () => {
  const feuille = fs
    .readFileSync(
      path.join(import.meta.dirname, '..', '..', '..', 'app', '(pedagogie)', 'formation.css'),
      'utf8',
    )
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const regle = (selecteur: string) =>
    feuille
      .split(`\n[data-formation] ${selecteur} {`)[1]
      ?.split('}')[0]
      ?.trim()
      .split(/;\s*/)
      .filter(Boolean) ?? [];

  it('le cadre seul defile sur le cote ; l image le remplit des 640 px, jamais au-dela de 960', () => {
    expect(regle('.fx-capture-cadre')).toEqual(
      expect.arrayContaining(['overflow-x: auto', 'overscroll-behavior-x: contain']),
    );
    // Never 100 % alone (a phone would draw the whole chart on 288 px), never 960 px alone (a small computer would cut it).
    expect(regle('.fx-capture-cadre > img')).toEqual([
      'display: block',
      'max-width: min(960px, max(100%, 640px))',
      'height: auto',
    ]);
  });

  it('sur papier rien ne defile : l image entiere, a la largeur de la page', () => {
    expect(feuille).toMatch(
      /@media print \{\s*\[data-formation\] \.fx-capture-cadre > img \{\s*width: 100%;\s*\}\s*\}/,
    );
  });
});
