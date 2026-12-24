import { afterEach, describe, expect, it, vi } from 'vitest';

import { ORDRE } from './parcours';
import { A_VENIR, videosAVenir } from './videos-a-venir';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('les videos a venir', () => {
  it.each([undefined, '', 'non', 'true', '1', 'OUI', 'oui '])(
    'reglage « %s » : aucune ligne',
    (valeur) => {
      vi.stubEnv('PEDAGOGIE_VIDEOS_A_VENIR', valeur);
      expect(videosAVenir()).toEqual({});
    },
  );

  it('« oui » : une ligne par module du parcours', () => {
    vi.stubEnv('PEDAGOGIE_VIDEOS_A_VENIR', 'oui');
    expect(Object.keys(videosAVenir())).toEqual([...ORDRE]);
  });

  it('aucune date, aucun nombre, dix mots au plus, une seule phrase', () => {
    const promesse =
      /[0-9]|bient[oô]t|demain|semaine prochaine|mois|janvier|f[ée]vrier|mars|avril|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre|deux|trois/i;
    for (const ligne of Object.values(A_VENIR)) {
      expect(ligne).toMatch(/^À venir\u00a0: (une|la) vidéo [^.]+[.]$/);
      expect(ligne).not.toMatch(promesse);
      expect(ligne.split(' ').length).toBeLessThanOrEqual(10);
    }
  });
});
