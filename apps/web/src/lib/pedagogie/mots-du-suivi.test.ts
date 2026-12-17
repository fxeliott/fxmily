import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { COPY, type CleCopy } from './copy';
import { MOTS_DU_SUIVI, versionDesMots } from './mots-du-suivi';

/**
 * The version of the words of his choice of the follow-up against the words themselves: the
 * fingerprint of the words of each version, pinned the day the version was written. A word changed under a key of a
 * version without its next number turns the first test red ; a new version adds its line here, never replaces one.
 * Pinned again when the lists took every word of their screen, by a script that
 * reads the strings of `copy.ts` and first gave back the two fingerprints pinned before ; no line was in production.
 */
const EMPREINTES: Readonly<Record<string, string>> = {
  'avant-de-commencer.1': 'f1a53371b42a62ffa340aabc9c46a33868ba9cf4a305a34ae15d61b0a429a17b',
  'tes-choix.1': 'ff471471817e9b034dd9733d7b2b6fe807d04cdfdf1ecaf7a6e85d22b35accf9',
};
const empreinte = (cles: readonly CleCopy[]) =>
  createHash('sha256')
    .update(cles.map((c) => COPY[c]).join('\n'), 'utf8')
    .digest('hex');

describe('mots du suivi : la version des mots acceptes', () => {
  it('chaque version des mots garde l empreinte de ses mots : un mot change sans version neuve rougit', () => {
    for (const { version, cles } of Object.values(MOTS_DU_SUIVI))
      expect(empreinte(cles), version).toBe(EMPREINTES[version]);
  });

  it('chaque cle des mots existe dans copy.ts, une fois par ecran, et deux ecrans n ont jamais la meme version', () => {
    const versions = Object.values(MOTS_DU_SUIVI).map((e) => e.version);
    expect(new Set(versions).size).toBe(versions.length);
    for (const { version, cles } of Object.values(MOTS_DU_SUIVI)) {
      expect(new Set(cles).size, version).toBe(cles.length);
      for (const c of cles) expect(COPY[c], c).toEqual(expect.any(String));
    }
  });

  it('le premier choix prend les mots de son ecran, un choix plus tard ceux de Tes choix', () => {
    expect(versionDesMots(true)).toBe(MOTS_DU_SUIVI['avant-de-commencer'].version);
    expect(versionDesMots(false)).toBe(MOTS_DU_SUIVI['tes-choix'].version);
  });
});
