import { describe, expect, it } from 'vitest';

import { EVENEMENTS_SUIVIS, lireMessage, lirePosition, ORIGINE_VIMEO } from './vimeo-messages';

// Two stand-ins for windows: the contentWindow of THIS frame, and any other one (another frame, the page itself).
const cadre = {};
const autre = {};
const recu = (data: unknown, source: unknown = cadre, origin: string = ORIGINE_VIMEO) =>
  lireMessage({ data, source, origin }, cadre);

describe('lecteur des messages du cadre Vimeo', () => {
  it('ready en chaine JSON, comme le premier message reel, et en objet : accepte', () => {
    expect(recu('{"event":"ready"}')).toEqual({ type: 'ready' });
    expect(recu({ event: 'ready' })).toEqual({ type: 'ready' });
  });

  it('un evenement de lecture rend sa position et la duree annoncee, en chaine comme en objet', () => {
    const donnee = {
      event: 'timeupdate',
      data: { seconds: 12.5, percent: 0.011, duration: 1131.5 },
    };
    expect(recu(donnee)).toEqual({ type: 'timeupdate', seconds: 12.5, duree: 1131.5 });
    expect(recu(JSON.stringify(donnee))).toEqual({
      type: 'timeupdate',
      seconds: 12.5,
      duree: 1131.5,
    });
    expect(recu({ event: 'ended', data: { seconds: 40 } })).toEqual({
      type: 'ended',
      seconds: 40,
      duree: null,
    });
  });

  it('la reponse a « ou en es-tu » : sa position, jamais celle d une autre question ni d ailleurs', () => {
    const lire = (data: unknown, source: unknown = cadre, origin: string = ORIGINE_VIMEO) =>
      lirePosition({ data, source, origin }, cadre);
    const reponse = { method: 'getCurrentTime', value: 12.5 };
    expect([lire(reponse), lire(JSON.stringify(reponse)), lire({ ...reponse, value: 0 })]).toEqual([
      12.5, 12.5, 0,
    ]);
    expect(recu(reponse)).toBeNull();
    for (const faux of [
      lire({ method: 'getDuration', value: 12.5 }),
      lire({ ...reponse, value: '12' }),
      lire({ ...reponse, value: -1 }),
      lire(reponse, autre),
      lire(reponse, cadre, 'https://exemple.invalid'),
    ])
      expect(faux).toBeNull();
  });

  it('origine etrangere ignoree, meme venue de la fenetre du cadre', () => {
    expect(recu({ event: 'ready' }, cadre, 'https://exemple.invalid')).toBeNull();
    expect(recu({ event: 'ready' }, cadre, `${ORIGINE_VIMEO}.exemple.invalid`)).toBeNull();
    expect(
      recu({ event: 'play', data: { seconds: 1 } }, cadre, 'http://player.vimeo.com'),
    ).toBeNull();
  });

  it('message d une autre fenetre ignore, meme de la bonne origine ; aucun cadre pose, rien n est lu', () => {
    expect(recu({ event: 'ready' }, autre)).toBeNull();
    expect(recu({ event: 'play', data: { seconds: 1 } }, null)).toBeNull();
    expect(
      lireMessage({ data: { event: 'ready' }, source: null, origin: ORIGINE_VIMEO }, null),
    ).toBeNull();
  });

  it('message mal forme ou incompris ignore sans erreur', () => {
    const mauvais: unknown[] = [
      '{pas du json',
      '',
      'null',
      '[1,2]',
      42,
      null,
      undefined,
      [],
      { event: 'timeupdate' },
      { event: 'timeupdate', data: { seconds: -1 } },
      { event: 'timeupdate', data: { seconds: 'dix' } },
      { event: 'progress', data: { seconds: 3 } },
      { event: 'playing', data: { seconds: 3 } },
      { method: 'addEventListener', value: 'play' },
    ];
    for (const data of mauvais) {
      expect(() => recu(data)).not.toThrow();
      expect(recu(data)).toBeNull();
    }
  });

  it('seuls les cinq evenements qui servent sont suivis', () => {
    expect(EVENEMENTS_SUIVIS).toEqual(['play', 'pause', 'timeupdate', 'seeked', 'ended']);
  });
});
