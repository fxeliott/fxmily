import { createHash } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { PRIVACY_SECTION_9 } from '@/lib/legal/preavis-formation';

import { COPY, type CleCopy } from './copy';
import { formeAnnoncee, MOTS_DU_SUIVI, versionDesMots } from './mots-du-suivi';

/**
 * The version of the words of his choice of the follow-up against the words themselves: the
 * fingerprint of the words of each version, pinned the day the version was written. A word changed under a key of a
 * version without its next number turns the first test red ; a new version adds its line here, never replaces one.
 * Pinned again when the lists took every word of their screen, by a script that
 * reads the strings of `copy.ts` and first gave back the two fingerprints pinned before ; no line was in production.
 */
const EMPREINTES: Readonly<Record<string, string>> = {
  'avant-de-commencer.1': 'f1a53371b42a62ffa340aabc9c46a33868ba9cf4a305a34ae15d61b0a429a17b',
  'avant-de-commencer.2': 'bbb7547ff9a735f3780f5bea3b4d62750fe52659d0db950f5802d00a3dc09233',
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

  it('avant-de-commencer.1 et .2 ne different que par ce que le suivi annonce : la preuve de l ancien accord se relit', () => {
    const avant = MOTS_DU_SUIVI['avant-de-commencer'].cles
      .map((c) => COPY[c])
      .join('\n')
      .replace(
        "(où tu hésites, combien de fois tu effaces, quand tu t'arrêtes)",
        '(où tu hésites, ce que tu effaces)',
      );
    expect(createHash('sha256').update(avant, 'utf8').digest('hex')).toBe(
      EMPREINTES['avant-de-commencer.1'],
    );
  });

  // A consent covers what its words said, no more: an old version keeps its form for ever.
  it('chaque version annonce sa forme des traces : l ancienne et Tes choix la premiere, la neuve la seconde', () => {
    expect(formeAnnoncee('avant-de-commencer.1')).toBe(1);
    expect(formeAnnoncee('tes-choix.1')).toBe(1);
    expect(formeAnnoncee('avant-de-commencer.2')).toBe(2);
  });

  // What form 2 adds (`traces.ts`), as the privacy page says it: without one of these words, no screen may announce it.
  it.each([
    ['dernierGeste', 'l’heure de ton dernier geste'],
    ['cause', 'si tu as quitté la page, si tu l’as cachée ou si tu n’as plus rien touché'],
    ['ecran', 'quand tu ouvres un test ou une révision, même si tu pars sans envoyer'],
    ['pauseMaxMs', 'tes pauses et la durée de la plus longue'],
  ])('un ecran n annonce la forme 2 que si la page de confidentialite dit %s', (_, mots) => {
    const lignes = PRIVACY_SECTION_9.flatMap((b) => b.items ?? []);
    const lecture = lignes.find((l) => l.startsWith('la façon dont tu lis et regardes')) ?? '';
    const annoncent = Object.values(MOTS_DU_SUIVI).filter((e) => formeAnnoncee(e.version) === 2);
    expect(annoncent).not.toHaveLength(0);
    for (const { version, cles } of annoncent) {
      expect(lecture, version).toContain(mots);
      expect(cles.map((c) => COPY[c]).join('\n'), version).toContain("quand tu t'arrêtes");
    }
  });

  it('une version inconnue annonce la premiere forme', () => {
    for (const inconnue of ['avant-de-commencer.999', '', 'constructor', '__proto__'])
      expect(formeAnnoncee(inconnue), inconnue).toBe(1);
  });

  it('le premier choix prend les mots de son ecran, un choix plus tard ceux de Tes choix', () => {
    expect(versionDesMots(true)).toBe(MOTS_DU_SUIVI['avant-de-commencer'].version);
    expect(versionDesMots(false)).toBe(MOTS_DU_SUIVI['tes-choix'].version);
  });
});
