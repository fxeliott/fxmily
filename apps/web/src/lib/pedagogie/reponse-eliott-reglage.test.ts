import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { PRIVACY_SECTION_9, type BlocDuTexte } from '@/lib/legal/preavis-formation';

import { A_APPROUVER } from './reponse-eliott-mots';
import { reponsesAllumees } from './reponse-eliott-reglage';

const NEUVE = A_APPROUVER['qui-lit.phrase'];
/** Section 9 as it read before it named every text the filter reads again. */
const ancienne = PRIVACY_SECTION_9.map((b) => ({
  ...b,
  text: b.text.replace(
    'et relit tes textes quand tu rouvres la page où tu les as écrits, ou quand l’app te les remontre.',
    'et relit ta phrase « si... alors » quand l’app te la remontre.',
  ),
}));
const gardee = (section: readonly BlocDuTexte[]) =>
  section.map((b) =>
    b.items ? { ...b, items: [...b.items, A_APPROUVER['confidentialite.garde']] } : b,
  );
/** Section 9 as it reads once the proposed line is in it. */
const APPROUVEE = gardee(PRIVACY_SECTION_9);
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('le réglage des réponses d’Eliott', () => {
  it('sans réglage, éteint, même avec la phrase neuve', () => {
    vi.stubEnv('PEDAGOGIE_REPONSES_ELIOTT', undefined);
    expect(reponsesAllumees(NEUVE, APPROUVEE)).toBe(false);
  });

  it.each(['', 'non', 'true', '1', 'OUI', 'oui '])('« %s » ne l’allume pas', (valeur) => {
    vi.stubEnv('PEDAGOGIE_REPONSES_ELIOTT', valeur);
    expect(reponsesAllumees(NEUVE, APPROUVEE)).toBe(false);
  });

  it('« oui » ne suffit pas tant que l’app dit au membre que personne ne lui répond', () => {
    vi.stubEnv('PEDAGOGIE_REPONSES_ELIOTT', 'oui');
    // The sentence served today, read in copy.ts by default.
    expect(reponsesAllumees(undefined, APPROUVEE)).toBe(false);
  });

  it.each([
    ['telle qu’elle est servie, sans ce que l’app garde de neuf', undefined],
    ['avec l’ancienne phrase sur ce que le filtre relit', gardee(ancienne)],
  ])('« oui » ne suffit pas devant la page de confidentialité %s', (_, section) => {
    vi.stubEnv('PEDAGOGIE_REPONSES_ELIOTT', 'oui');
    expect(reponsesAllumees(NEUVE, section)).toBe(false);
  });

  it('« oui », la phrase neuve et la page de confidentialité à jour : allumé', () => {
    vi.stubEnv('PEDAGOGIE_REPONSES_ELIOTT', 'oui');
    // The sentence of today is really the one replaced.
    expect(JSON.stringify(ancienne)).not.toBe(JSON.stringify(PRIVACY_SECTION_9));
    expect(reponsesAllumees(NEUVE, APPROUVEE)).toBe(true);
  });
});
