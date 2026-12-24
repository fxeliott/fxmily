import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ItemBanque } from './banques';

/**
 * The announced length of a module counts what a member does. The banks, the cards and the before-test are faked ; the
 * reading of the words and the formula have their own tests (controle.test.ts).
 */
const banques = vi.hoisted(() => ({
  tests: [] as unknown[],
  questions: [] as unknown[],
  avant: [] as string[],
}));
vi.mock('@/lib/db', () => ({ db: {} }));
vi.mock('./lecons', () => ({ cartesServies: async () => [] }));
vi.mock('./banques', async (original) => ({
  ...(await original<typeof import('./banques')>()),
  lireBanque: async (famille: string) =>
    famille === 'banque-tests' ? banques.tests : banques.questions,
  idsDeLAvantTest: async () => banques.avant,
}));

import { lireLigneDuree } from './controle-lecture';
import { moduleParcours, type RoleVideo } from './parcours';

/** The real video of a module by its role, read where it lives: a public repository never copies an id. */
const videoDe = (module: Parameters<typeof moduleParcours>[0], role: RoleVideo) =>
  moduleParcours(module).videos.find((v) => v.role === role)!.vimeoId;
const VIDEO_1 = videoDe('independance-education', 'principale');
const item = (id: string, videoId: string | null, options = 3): ItemBanque => ({
  id,
  notionId: 'independance-education.fictive',
  enonce: `Enonce fictif ${id}`,
  options: Array.from({ length: options }, (_, i) => `Option fictive ${i}`),
  reponse: 0,
  explication: null,
  ancre: videoId === null ? null : { videoId, debutMs: 1_000 },
});
const plusieurs = (n: number, videoId: string | null, nom = 'q') =>
  Array.from({ length: n }, (_, i) => item(`${nom}-${i}`, videoId));
const minutes = async (module: Parameters<typeof lireLigneDuree>[0]) => {
  const ligne = await lireLigneDuree(module, []);
  const m = /(?:(\d+) h )?(\d+)(?: min)? en tout/u.exec((ligne ?? '').replace(/\s/gu, ' '));
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
};

beforeEach(() => {
  banques.tests = [];
  banques.questions = [];
  banques.avant = [];
});

describe('lireLigneDuree : ce qu un membre fait, pas ce que les banques contiennent', () => {
  it('cinquante questions sur la video du module 1 : il en voit deux au plus, la duree ne bouge pas', async () => {
    // The video lasts 18 min 52 s ; twenty-two questions of the test, eleven minutes.
    banques.tests = plusieurs(22, null, 't');
    banques.questions = plusieurs(2, VIDEO_1);
    const deux = await minutes('independance-education');
    expect(deux).toBe(35);
    banques.questions = plusieurs(50, VIDEO_1);
    expect(await minutes('independance-education')).toBe(deux);
  });

  it('les questions d un replay joint, ou sans video, ne se comptent pas', async () => {
    // 4023 s of video and five questions: 27 seconds under the step, so one question more would show.
    banques.tests = plusieurs(5, null, 't');
    const seule = await minutes('comprehension-de-marche');
    expect(seule).toBe(70);
    banques.questions = [
      ...plusieurs(40, videoDe('comprehension-de-marche', 'satellite')),
      ...plusieurs(40, null, 'sans'),
    ];
    expect(await minutes('comprehension-de-marche')).toBe(seule);
  });

  it('un module sans video servie ne compte aucune question de video ; ses questions de fin, si', async () => {
    banques.questions = plusieurs(40, videoDe('prop-firms', 'archivee'));
    expect(await minutes('prop-firms')).toBeNull();
    banques.tests = plusieurs(20, null, 't');
    expect(await minutes('prop-firms')).toBe(10);
  });

  it('les questions d avant la video se comptent aussi', async () => {
    banques.tests = plusieurs(20, null, 't');
    banques.avant = ['t-0', 't-1', 't-2', 't-3'];
    expect(await minutes('prop-firms')).toBe(15);
  });
});
