import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The captures of a card, resolved on the server. Fictive files only: a few bytes that say a size, never a real image ;
 * the two video ids are read in parcours.ts, where a real id lives, and the third belongs to no module.
 */
const { rapporterErreur } = vi.hoisted(() => ({ rapporterErreur: vi.fn() }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  lireAccesFormation: async () => ({ statut: 'permis' }),
}));

import { GET } from '@/app/api/media-pedagogie/[...chemin]/route';

import { cleDeCapture, dimensionsWebp, lireCaptures } from './captures';
import { lireCarte } from './lecon/schema';
import { moduleParcours, PUBLICATION } from './parcours';

const VIDEO_M1 = moduleParcours('independance-education').videos[0]!.vimeoId;
const VIDEO_M2 = moduleParcours('parametres-tradingview').videos[0]!.vimeoId;
const VIDEO_SANS_MODULE = '100000009';

const entete = (forme: string) => {
  const b = Buffer.alloc(30);
  b.write('RIFF', 0, 'latin1');
  // The length of a whole file of 30 bytes, the 8 bytes before left out.
  b.writeUInt32LE(22, 4);
  b.write('WEBP', 8, 'latin1');
  b.write(forme, 12, 'latin1');
  return b;
};
/** The lossy form: the two high bits of each side are a scale, never part of the size. */
const vp8 = (l: number, h: number) => {
  const b = entete('VP8 ');
  b.writeUIntBE(0x9d012a, 23, 3);
  b.writeUInt16LE(l | 0x4000, 26);
  b.writeUInt16LE(h | 0x8000, 28);
  return b;
};
/** The lossless form: the bit after the height says an alpha channel, never part of the size. */
const vp8l = (l: number, h: number) => {
  const b = entete('VP8L');
  b[20] = 0x2f;
  b.writeUInt32LE(((l - 1) | ((h - 1) << 14) | (1 << 28)) >>> 0, 21);
  return b;
};
const vp8x = (l: number, h: number) => {
  const b = entete('VP8X');
  b.writeUIntLE(l - 1, 24, 3);
  b.writeUIntLE(h - 1, 27, 3);
  return b;
};

let parent = '';
let racine = '';
const poser = (video: string, n: number, octets: Buffer) => {
  fs.mkdirSync(path.join(racine, 'captures', video), { recursive: true });
  fs.writeFileSync(path.join(racine, 'captures', video, `${video}_${n}.webp`), octets);
};
/** A card that carries these captures, read by the app's own reader. */
const carte = (...tetes: string[]) =>
  lireCarte(tetes.map((t) => `::: capture ${t}\nUne legende fictive.\n:::`).join('\n\n'));
const noms = () => rapporterErreur.mock.calls.map((c) => (c[1] as Error).name).sort();

beforeAll(() => {
  parent = fs.mkdtempSync(path.join(os.tmpdir(), 'captures-'));
  racine = path.join(parent, 'racine');
  poser(VIDEO_M1, 1, vp8(1600, 526));
  poser(VIDEO_M1, 2, vp8x(986, 806));
  // As long as its own bytes say: only its form refuses it.
  const faux = Buffer.from('octets fictifs, jamais une image, assez longs');
  faux.writeUInt32LE(faux.length - 8, 4);
  poser(VIDEO_M1, 3, faux);
  poser(VIDEO_M2, 1, vp8(1600, 546));
  poser(VIDEO_SANS_MODULE, 1, vp8(1600, 546));
  // A folder of captures that leads out of the root, as a link made later would.
  const dehors = path.join(parent, 'dehors');
  fs.mkdirSync(dehors, { recursive: true });
  const lien = moduleParcours('comprehension-de-marche').videos[0]!.vimeoId;
  fs.writeFileSync(path.join(dehors, `${lien}_1.webp`), vp8(1600, 546));
  fs.symlinkSync(dehors, path.join(racine, 'captures', lien), 'junction');
});
afterAll(() => {
  vi.unstubAllEnvs();
  fs.rmSync(parent, { recursive: true, force: true });
});
beforeEach(() => {
  rapporterErreur.mockReset();
  vi.stubEnv('PEDAGOGIE_MEDIA_RACINE', racine);
});

describe('la cle et la taille d une capture', () => {
  it('la cle vient de l id du bloc, dans la grammaire de la route ; hors d elle, aucune', () => {
    expect(cleDeCapture('100000009_12')).toBe('captures/100000009/100000009_12.webp');
    for (const id of [
      '',
      '100000009',
      '_1',
      '100000009_',
      '100000009_12345',
      '12_1',
      'constructor',
    ])
      expect([id, cleDeCapture(id)]).toEqual([id, null]);
    for (const id of ['../100000009_1', '100000009_1/../x_1', '100000009_1.webp', '100000009_1 '])
      expect([id, cleDeCapture(id)]).toEqual([id, null]);
  });

  it('la taille se lit dans les trois formes d un WebP, sans leurs bits voisins', () => {
    expect(dimensionsWebp(vp8(1600, 526))).toEqual({ largeur: 1600, hauteur: 526 });
    expect(dimensionsWebp(vp8l(1250, 740))).toEqual({ largeur: 1250, hauteur: 740 });
    expect(dimensionsWebp(vp8x(986, 806))).toEqual({ largeur: 986, hauteur: 806 });
  });

  it('un fichier coupe, d une autre forme, sans sa marque ou sans taille : aucune taille', () => {
    expect(dimensionsWebp(vp8(1600, 526).subarray(0, 29))).toBeNull();
    expect(dimensionsWebp(Buffer.alloc(0))).toBeNull();
    expect(
      dimensionsWebp(Buffer.from('un texte de plus de trente octets, rien d autre')),
    ).toBeNull();
    expect(dimensionsWebp(entete('VP8L'))).toBeNull();
    expect(dimensionsWebp(entete('ALPH'))).toBeNull();
    const sansMarque = vp8(1600, 526);
    sansMarque[23] = 0;
    expect(dimensionsWebp(sansMarque)).toBeNull();
    expect(dimensionsWebp(vp8(0, 526))).toBeNull();
    expect(dimensionsWebp(vp8(1600, 0))).toBeNull();
  });
});

describe('les captures d une carte, resolues sur le serveur', () => {
  it('presente, d une video publiee : son adresse et la taille de son fichier, rien de signale', async () => {
    expect(
      await lireCaptures(
        carte(`id=${VIDEO_M1}_1 source=tradingview`, `id=${VIDEO_M1}_2`),
        PUBLICATION,
      ),
    ).toEqual({
      [`${VIDEO_M1}_1`]: {
        src: `/api/media-pedagogie/captures/${VIDEO_M1}/${VIDEO_M1}_1.webp`,
        largeur: 1600,
        hauteur: 526,
      },
      [`${VIDEO_M1}_2`]: {
        src: `/api/media-pedagogie/captures/${VIDEO_M1}/${VIDEO_M1}_2.webp`,
        largeur: 986,
        hauteur: 806,
      },
    });
    expect(rapporterErreur).not.toHaveBeenCalled();
  });

  it('une carte sans capture ne lit rien et ne signale rien, meme sans racine', async () => {
    vi.stubEnv('PEDAGOGIE_MEDIA_RACINE', '');
    expect(
      await lireCaptures(
        lireCarte('Un texte fictif.\n\n::: analogie\nUne image.\n:::'),
        PUBLICATION,
      ),
    ).toEqual({});
    expect(rapporterErreur).not.toHaveBeenCalled();
  });

  it('deux fichiers absents : aucune capture, un seul signalement, sous le nom du defaut', async () => {
    expect(await lireCaptures(carte(`id=${VIDEO_M1}_8`, `id=${VIDEO_M1}_9`), PUBLICATION)).toEqual(
      {},
    );
    expect(rapporterErreur.mock.calls.map((c) => c[0])).toEqual(['formation.captures']);
    expect(noms()).toEqual(['CaptureIntrouvableError']);
  });

  it('un id absent ou mal forme : aucune capture, signale, jamais une exception', async () => {
    expect(
      await lireCaptures(carte('source=tradingview', 'id=constructor', 'id=../x_1'), PUBLICATION),
    ).toEqual({});
    expect(noms()).toEqual(['CaptureMalFormeeError']);
  });

  it('un module non publie, ou une video qu aucun module ne porte : aucune capture, meme sur le disque', async () => {
    expect(await lireCaptures(carte(`id=${VIDEO_M2}_1`), PUBLICATION)).toEqual({});
    expect(await lireCaptures(carte(`id=${VIDEO_SANS_MODULE}_1`), PUBLICATION)).toEqual({});
    expect(noms()).toEqual(['CaptureNonPublieeError', 'CaptureNonPublieeError']);
  });

  it('la publication est celle qu on lui donne : le module 2 publie, sa capture se resout', async () => {
    const servies = await lireCaptures(
      carte(`id=${VIDEO_M2}_1`),
      new Set(['independance-education', 'parametres-tradingview'] as const),
    );
    expect(Object.keys(servies)).toEqual([`${VIDEO_M2}_1`]);
    expect(rapporterErreur).not.toHaveBeenCalled();
  });

  it('un fichier qui n est pas une image : laisse, signale illisible', async () => {
    expect(await lireCaptures(carte(`id=${VIDEO_M1}_3`), PUBLICATION)).toEqual({});
    expect(noms()).toEqual(['CaptureIllisibleError']);
  });

  it('un fichier coupe en route, d un seul octet ou juste apres sa tete : laisse, signale ; entier, servi', async () => {
    const entier = Buffer.concat([vp8(1600, 526), Buffer.alloc(34)]);
    entier.writeUInt32LE(entier.length - 8, 4);
    poser(VIDEO_M1, 4, entier);
    poser(VIDEO_M1, 5, entier.subarray(0, entier.length - 1));
    poser(VIDEO_M1, 6, entier.subarray(0, 30));
    for (const [n, servis] of [
      [4, [`${VIDEO_M1}_4`]],
      [5, []],
      [6, []],
    ] as const) {
      rapporterErreur.mockReset();
      expect(Object.keys(await lireCaptures(carte(`id=${VIDEO_M1}_${n}`), PUBLICATION))).toEqual(
        servis,
      );
      expect([n, noms()]).toEqual([n, servis.length === 0 ? ['CaptureIllisibleError'] : []]);
    }
  });

  it('racine absente ou introuvable : aucune capture, signale, jamais une exception', async () => {
    for (const r of ['', path.join(parent, 'nulle-part')]) {
      rapporterErreur.mockReset();
      vi.stubEnv('PEDAGOGIE_MEDIA_RACINE', r);
      expect(await lireCaptures(carte(`id=${VIDEO_M1}_1`), PUBLICATION)).toEqual({});
      expect(noms()).toEqual(['CaptureRacineError']);
    }
  });

  it('un lien qui sort de la racine : aucune capture', async () => {
    const lien = moduleParcours('comprehension-de-marche').videos[0]!.vimeoId;
    expect(
      await lireCaptures(carte(`id=${lien}_1`), new Set(['comprehension-de-marche'] as const)),
    ).toEqual({});
    expect(noms()).toEqual(['CaptureIntrouvableError']);
  });

  it('une capture qui manque ne retire pas les autres de la carte', async () => {
    const servies = await lireCaptures(
      carte(`id=${VIDEO_M1}_9`, `id=${VIDEO_M1}_1`, 'id=constructor'),
      PUBLICATION,
    );
    expect(Object.keys(servies)).toEqual([`${VIDEO_M1}_1`]);
    expect(noms()).toEqual(['CaptureIntrouvableError', 'CaptureMalFormeeError']);
  });

  it('la route sert chaque adresse resolue, et refuse chaque capture laissee', async () => {
    const statut = async (cle: string) =>
      (
        await GET(new Request(`http://localhost/api/media-pedagogie/${cle}`), {
          params: Promise.resolve({ chemin: cle.split('/') }),
        })
      ).status;
    const ids = [
      `${VIDEO_M1}_1`,
      `${VIDEO_M1}_2`,
      `${VIDEO_M1}_9`,
      `${VIDEO_M2}_1`,
      `${VIDEO_SANS_MODULE}_1`,
    ];
    const servies = await lireCaptures(carte(...ids.map((id) => `id=${id}`)), PUBLICATION);
    for (const id of ids) {
      const servie = servies[id];
      const cle = servie ? servie.src.slice('/api/media-pedagogie/'.length) : cleDeCapture(id)!;
      expect([id, await statut(cle)]).toEqual([id, servie ? 200 : 404]);
    }
    expect(Object.keys(servies).sort()).toEqual([`${VIDEO_M1}_1`, `${VIDEO_M1}_2`]);
  });
});
