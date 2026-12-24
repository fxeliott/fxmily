import { describe, expect, it } from 'vitest';

import { COPY } from './copy';
import { passageDit, recitEtDemande, secondesDe, titreEtReste } from './enonce-en-salle';

describe('un enonce coupe pour la salle, jamais reecrit', () => {
  it.each([
    ['Tu entres. Tu perds. Que fais-tu ?', 'Tu entres. Tu perds. ', 'Que fais-tu ?'],
    ['Que fais-tu ?', '', 'Que fais-tu ?'],
    ['Il dit : « Copie-moi. Tu gagneras. » Que fais-tu ?', 'Il dit : « Copie-moi. Tu gagneras. » ', 'Que fais-tu ?'], // prettier-ignore
    ['Le prix vaut 2.650. Tu sors ?', 'Le prix vaut 2.650. ', 'Tu sors ?'],
    ['', '', ''],
  ])('%s', (enonce, recit, demande) => {
    expect(recitEtDemande(enonce)).toEqual({ recit, demande });
    expect(recit + demande).toBe(enonce);
  });

  it('un message : sa premiere phrase fait le titre, et rien ne se perd', () => {
    for (const cle of ['avant-test.fin', 'visionnage.a-revoir'] as const) {
      const { titre, reste } = titreEtReste(COPY[cle]);
      expect(`${titre} ${reste}`).toBe(COPY[cle]);
      expect(titre.length).toBeLessThan(20);
    }
    expect(titreEtReste('Seule')).toEqual({ titre: 'Seule', reste: '' });
  });

  it('une duree ecrite par la page, en secondes ; autre chose : null', () => {
    expect(['19 min', '1 h 04', '2 h', '1 h 04 min'].map(secondesDe)).toEqual([
      1140, 3840, 7200, 3840,
    ]);
    expect(['', 'bientot', '0 min'].map(secondesDe)).toEqual([null, null, null]);
  });

  it('le passage grise est celui que la ligne du module 2 vient de dire', () => {
    expect(passageDit(COPY['module.parametres-tradingview.avant-video'])).toEqual([690, 824]);
    expect(passageDit(undefined)).toBeNull();
    expect(passageDit('de 13:44 à 11:30')).toBeNull();
  });
});
