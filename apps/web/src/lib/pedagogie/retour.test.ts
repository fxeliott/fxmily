import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { dues, legal } = vi.hoisted(() => ({
  dues: vi.fn(),
  /** Section 9 as it is served today. */
  legal: { servie: [] as readonly BlocDuTexte[] },
}));
vi.mock('./revisions-lecture', () => ({ lireRevisionsDues: dues }));
// Section 9 with the sentence the return waits for, as if it were already said there.
vi.mock('@/lib/legal/preavis-formation', async (importOriginal) => {
  const vrai = await importOriginal<typeof import('@/lib/legal/preavis-formation')>();
  legal.servie = vrai.PRIVACY_SECTION_9;
  const dite = { lead: '', text: 'quand tu rouvres la formation' };
  return { ...vrai, PRIVACY_SECTION_9: [...vrai.PRIVACY_SECTION_9, dite] };
});

import { PRIVACY_SECTION_9, type BlocDuTexte } from '@/lib/legal/preavis-formation';

import type { ActesModule } from './etats';
import type { OuEnEst } from './faits';
import { A_APPROUVER, estUnRetour, motsDuRetour, retourAllume, revisionDuRetour } from './retour';

const M = 'independance-education' as const;
const LE = new Date('2026-01-20T12:00:00Z');
const ou = (o: Partial<OuEnEst> = {}): OuEnEst => ({
  entreeVue: true,
  entreeLe: null,
  module: M,
  etape: 'carte',
  carte: 'carte-fictive',
  palier: null,
  retour: true,
  seance: false,
  ...o,
});
const faits = (soumis: ActesModule['soumis'] = new Set(['video']), sousUnites: string[] = []) => ({
  actes: { [M]: { soumis, videoValidee: soumis.has('video') } },
  sousUnites: new Set(sousUnites),
});
/** Section 9 without one of the two sentences the setting waits for. */
const sans = (phrase: string): readonly BlocDuTexte[] =>
  PRIVACY_SECTION_9.map((b) => ({ ...b, text: b.text.replace(phrase, '') }));

beforeEach(() => {
  dues.mockReset();
  dues.mockResolvedValue([{ itemId: 'q1' }, { itemId: 'q2' }]);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('le reglage du retour', () => {
  it.each([undefined, '', 'non', 'true', '1', 'OUI', 'oui '])('« %s » : eteint', (valeur) => {
    vi.stubEnv('PEDAGOGIE_RETOUR', valeur);
    expect(retourAllume()).toBe(false);
  });

  it('« oui » devant la page servie, qui ne dit pas ce calcul a son retour : eteint', () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    expect(legal.servie.length).toBeGreaterThan(0);
    expect(retourAllume(legal.servie)).toBe(false);
  });

  it('« oui », la page qui le dit, avec la phrase proposee : allume', () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    const text = A_APPROUVER['confidentialite.retour'];
    expect(retourAllume([...legal.servie, { lead: '', text }])).toBe(true);
    expect(retourAllume()).toBe(true);
  });

  it.each([
    'si tu n’as rien fait dans la formation depuis une semaine',
    'Deux questions au plus par 24 heures',
    'quand tu rouvres la formation',
  ])('« oui » sans « %s » dans la page de confidentialite : eteint', (phrase) => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    expect(JSON.stringify(PRIVACY_SECTION_9)).toContain(phrase);
    expect(retourAllume(sans(phrase))).toBe(false);
  });
});

describe('qui revient', () => {
  it('sept jours sans rien, dans un module commence : une etape rendue, ou une carte finie', () => {
    expect(estUnRetour(ou(), faits())).toBe(true);
    expect(estUnRetour(ou(), faits(new Set(), [`${M}.carte.carte-fictive`]))).toBe(true);
  });

  it.each([
    ['present cette semaine', ou({ retour: false })],
    ['pas encore commence', ou({ entreeVue: false })],
    ['tout est fini', ou({ module: null, etape: null, carte: null })],
    ['tout est fini, le module suivant attend son retour', ou({ module: null, retourAttendu: M })],
    ['son retour sur sa phrase est du', ou({ seance: true, etape: null })],
  ])('%s : personne ne revient', (_, etat) => {
    expect(estUnRetour(etat, faits())).toBe(false);
  });

  it('premier passage au module suivant : rien de fait dedans, ce n est pas un retour', () => {
    const suivant = ou({ module: 'parametres-tradingview', etape: 'video', carte: null });
    expect(estUnRetour(suivant, faits())).toBe(false);
    expect(estUnRetour(suivant, faits(new Set(['video']), [`${M}.carte.carte-fictive`]))).toBe(
      false,
    );
    expect(
      estUnRetour(suivant, {
        actes: {
          'parametres-tradingview': { soumis: new Set(), videoValidee: false, seanceRangee: true },
        },
        sousUnites: new Set(),
      }),
    ).toBe(false);
  });
});

describe('ce qu il lit', () => {
  it('le titre de sa carte, ou son etape quand ce n est pas une carte', () => {
    expect(motsDuRetour('pour-l-argent-tu-vas-perdre', 'Le cours écrit')).toEqual({
      phrase: "Tu en étais à la carte « Venir pour l'argent ».",
      bouton: "Reprends ici\u00a0: Venir pour l'argent",
    });
    for (const carte of [null, 'carte-sans-titre'])
      expect(motsDuRetour(carte, 'La question libre').phrase).toBe(
        "Tu en étais à l'étape « La question libre ».",
      );
  });

  it('aucun compte de jours, aucun reproche', () => {
    for (const mot of Object.values(A_APPROUVER))
      expect(mot).not.toMatch(/[0-9]|jour|semaine|absen|s[ée]rie|perdu|retard|longtemps/i);
  });
});

describe('sa question', () => {
  it('eteint : rien n est lu', async () => {
    expect(await revisionDuRetour('membre-fictif', LE)).toBeNull();
    expect(dues).not.toHaveBeenCalled();
  });

  it('allume : la premiere de sa derniere carte finie, une seule ; aucune de due, aucune', async () => {
    vi.stubEnv('PEDAGOGIE_RETOUR', 'oui');
    expect(await revisionDuRetour('membre-fictif', LE)).toEqual({ itemId: 'q1' });
    expect(dues.mock.calls).toEqual([['membre-fictif', LE, true]]);
    dues.mockResolvedValue([]);
    expect(await revisionDuRetour('membre-fictif', LE)).toBeNull();
  });
});
