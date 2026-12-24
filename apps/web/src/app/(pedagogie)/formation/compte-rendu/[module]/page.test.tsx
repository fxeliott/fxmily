// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RUBRIQUES_AVANT } from '@/lib/pedagogie/compte-rendu';
import { COPY } from '@/lib/pedagogie/copy';
import { CRISIS_RESOURCES_FR } from '@/lib/safety/crisis-detection';

/**
 * The page of the replay report opened again, nothing sent: what the base keeps is read by the real reader
 * (`lireCompteRendu`) and drawn by the real screen. Invented texts and members only.
 */
const base = vi.hoisted(() => ({
  membre: 'membre-fictif-un',
  scelle: null as Record<string, string> | null,
  libres: [] as { moment: string; answerText: string }[],
}));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/lib/db', () => ({
  db: {
    trainingExAnte: {
      findUnique: async () =>
        base.scelle ? { rubrics: base.scelle, sealedAt: new Date('2026-03-02T10:00:00Z') } : null,
    },
    formationFreeAnswer: { findMany: async () => base.libres },
  },
}));
vi.mock('@/lib/pedagogie/acces-formation', () => ({
  accesFormation: async () => ({ userId: base.membre }),
}));
vi.mock('@/lib/pedagogie/faits', () => ({
  lireOuEnEst: async () => ({}),
  ouEnEst: () => ({}),
  faitsDuMembre: vi.fn(),
}));
vi.mock('@/lib/pedagogie/vue-parcours', async (orig) => ({
  ...(await orig<typeof import('@/lib/pedagogie/vue-parcours')>()),
  stationsDuParcours: () => [],
  etapesDuModule: () => [{ type: 'compte-rendu', etat: 'ouverte' }],
}));
vi.mock('@/lib/pedagogie/limite-textes', () => ({ envoiTexteRefuse: () => false }));
vi.mock('@/lib/pedagogie/maitrises-ecriture', () => ({ rangerGains: vi.fn() }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({
  rapporterErreur: vi.fn(),
  signalerInjection: vi.fn(),
}));
vi.mock('../actions', () => ({
  deposerAvantCompteRenduAction: vi.fn(),
  deposerApresCompteRenduAction: vi.fn(),
}));

import CompteRenduPage from './page';

const M4 = 'comprehension-de-marche';
const scelle = (champs: Record<string, string> = {}) => ({
  ...Object.fromEntries(RUBRIQUES_AVANT.map((id) => [id, 'Scelle invente.'])),
  ...champs,
});
const ouvrir = async () =>
  render(await CompteRenduPage({ params: Promise.resolve({ module: M4 }) }));
const numeros = () =>
  [...document.querySelectorAll('.fx-aide a')].map((a) => a.getAttribute('href'));
const TOUS = [...CRISIS_RESOURCES_FR.map((r) => `tel:${r.phone}`), 'tel:15', 'tel:112', 'sms:114'];
/** The crisis lexicon reads these « high » and « medium » (detection.test.ts). */
const DETRESSE = 'Si je perds encore, alors je pense au suicide.';
const DETRESSE_MOYENNE = "Je n'en peux plus.";

beforeEach(() => {
  window.sessionStorage.clear();
  base.membre = 'membre-fictif-un';
  base.scelle = null;
  base.libres = [];
});
afterEach(cleanup);

describe('un texte de detresse deja range, la page rouverte sans aucun envoi', () => {
  it.each([
    ['forte', DETRESSE],
    ['moyenne', DETRESSE_MOYENNE],
  ])('dans son « avant », detresse %s : tous les numeros, sans prendre le focus', async (_n, t) => {
    base.scelle = scelle({ entree: t });
    const { container } = await ouvrir();
    expect(container.textContent).toContain(t);
    expect(numeros()).toEqual(TOUS);
    expect(document.querySelector('.fx-aide')!.contains(document.activeElement)).toBe(false);
  });

  it('dans son « apres », une fois depose : tous les numeros', async () => {
    base.scelle = scelle();
    base.libres = [{ moment: 'apres', answerText: DETRESSE }];
    const { container } = await ouvrir();
    expect(container.textContent).toContain(DETRESSE);
    expect(numeros()).toEqual(TOUS);
  });

  it('temoin : aucun mot de detresse, aucune aide', async () => {
    base.scelle = scelle();
    base.libres = [{ moment: 'apres', answerText: 'Retenu invente.' }];
    await ouvrir();
    expect(numeros()).toEqual([]);
  });
});

describe('un onglet partage', () => {
  it('le brouillon d un membre ne se montre jamais a un autre, et l attend encore quand il revient', async () => {
    const champs = () => [...document.querySelectorAll('textarea')].map((t) => t.value);
    await ouvrir();
    fireEvent.change(document.querySelector('textarea')!, {
      target: { value: 'Texte du premier.' },
    });
    cleanup();
    base.membre = 'membre-fictif-deux';
    await ouvrir();
    expect(screen.getByRole('button', { name: COPY['compte-rendu.avant.sceller'] })).toBeTruthy();
    expect(champs()).toEqual(RUBRIQUES_AVANT.map(() => ''));
    cleanup();
    base.membre = 'membre-fictif-un';
    await ouvrir();
    expect(champs()[0]).toBe('Texte du premier.');
    // The name of the key says nothing of him.
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain('membre-fictif');
  });
});
