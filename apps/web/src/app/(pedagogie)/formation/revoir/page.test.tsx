// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { acces, dues, redirect } = vi.hoisted(() => ({
  acces: vi.fn(),
  dues: vi.fn(),
  redirect: vi.fn((vers: string) => {
    throw new Error(`NEXT_REDIRECT ${vers}`);
  }),
}));
vi.mock('next/navigation', () => ({ redirect, useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: acces }));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({ lireRevisionsDues: dues }));
vi.mock('@/app/(pedagogie)/formation/revoir/actions', () => ({ tenterRevisionAction: vi.fn() }));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({ declarerVisionnageAction: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { COPY } from '@/lib/pedagogie/copy';

import PageRevoir from './page';

const IL_Y_A_TROIS_JOURS = new Date(Date.now() - 3 * 86_400_000);
const enMots = (d: Date) =>
  new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Paris',
  }).format(d);

const DUE = {
  notionId: 'independance-education.notion-fictive',
  itemId: 'q-fictive',
  genre: 'faible',
  memeQuestion: false,
  module: 'independance-education',
  lieu: 'test',
  motifEnonce: 'Enonce fictif de sa ligne',
  motif: {
    itemId: 'q-ancienne',
    notionId: 'independance-education.notion-fictive',
    seriesId: 'serie-fictive',
    reussie: false,
    binaire: false,
    contexteNeuf: false,
    le: IL_Y_A_TROIS_JOURS,
    ordre: 0,
    choix: ['Option fictive choisie'],
  },
  item: {
    id: 'q-fictive',
    notionId: 'independance-education.notion-fictive',
    enonce: 'Enonce fictif servi',
    options: ['Option fictive 0', 'Option fictive 1'],
    reponse: 1,
    explication: 'EXPLICATION-FICTIVE-JAMAIS-SERVIE',
    ancre: null,
  },
};

beforeEach(() => {
  acces.mockReset();
  dues.mockReset();
  redirect.mockClear();
  acces.mockResolvedValue({ userId: 'membre-fictif' });
});

describe('/formation/revoir : la page des revisions', () => {
  it('passe d abord par la porte de la formation : fermee, rien n est lu', async () => {
    acces.mockRejectedValue(new Error('NEXT_NOT_FOUND'));
    await expect(PageRevoir()).rejects.toThrow('NEXT_NOT_FOUND');
    expect(dues).not.toHaveBeenCalled();
  });

  it('rien de du : retour a la formation, aucun ecran vide', async () => {
    dues.mockResolvedValue([]);
    await expect(PageRevoir()).rejects.toThrow('NEXT_REDIRECT /formation');
    expect(dues).toHaveBeenCalledWith('membre-fictif', expect.any(Date));
  });

  it('une question due : son titre, sa ligne « pourquoi » avec SON choix et SA date, la question seule', async () => {
    dues.mockResolvedValue([DUE]);
    const html = renderToStaticMarkup(await PageRevoir());
    expect(html).toContain(COPY['revoir.titre']);
    expect(html).toContain(`Le ${enMots(IL_Y_A_TROIS_JOURS)}, au test du module 1`);
    expect(html).toContain('Option fictive choisie');
    expect(html).toContain('Enonce fictif de sa ligne');
    expect(html).toContain('Enonce fictif servi');
    expect(html).not.toContain('EXPLICATION-FICTIVE-JAMAIS-SERVIE');
    expect(html).not.toContain('il y a');
  });

  it('melange : la page passe l ordre de ses options a la question', async () => {
    const options = ['Option fictive 0', 'Option fictive 1', 'Option fictive 2'];
    dues.mockResolvedValue([
      {
        ...DUE,
        item: { ...DUE.item, options },
        melange: { graine: 'graine-fictive', essai: 1 },
      },
    ]);
    const html = renderToStaticMarkup(await PageRevoir());
    const places = options.map((o) => html.indexOf(o));
    expect(places.every((p) => p > 0)).toBe(true);
    expect(places[2]!).toBeLessThan(places[1]!);
    expect(places[1]!).toBeLessThan(places[0]!);
  });

  it('un point lu et jamais demande : la page s ouvre sans citer de reponse, la question seule', async () => {
    dues.mockResolvedValue([
      {
        ...DUE,
        genre: 'lecture',
        famille: 'banque-cas',
        lieu: null,
        motif: null,
        motifEnonce: null,
        lueLe: IL_Y_A_TROIS_JOURS,
        dejaPosee: false,
      },
    ]);
    const html = renderToStaticMarkup(await PageRevoir());
    expect(html).toContain('Enonce fictif servi');
    // The apostrophe is written as an entity in the markup: the line is read without it.
    expect(html).toContain('Ta révision du jour t');
    expect(html).not.toContain('tu as répondu juste');
    expect(html).not.toContain('EXPLICATION-FICTIVE-JAMAIS-SERVIE');
  });
});
