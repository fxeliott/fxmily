// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { acces, dues, rapport } = vi.hoisted(() => ({
  acces: vi.fn(),
  dues: vi.fn(),
  rapport: vi.fn(),
}));
// The block never reads the gate (the page is it) ; the gate stays mocked here so a call to it is seen.
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesFormation: acces }));
vi.mock('@/lib/pedagogie/revisions-lecture', () => ({ lireRevisionsDues: dues }));
vi.mock('@/lib/pedagogie/rapport-erreur', () => ({ rapporterErreur: rapport }));

import { COPY } from '@/lib/pedagogie/copy';

import { BlocARevoir } from './bloc-a-revoir';

const MEMBRE = 'membre-fictif';

const rendre = async () => {
  const el = await BlocARevoir({ userId: MEMBRE });
  const div = document.createElement('div');
  div.innerHTML = el ? renderToStaticMarkup(el) : '';
  return div;
};

beforeEach(() => {
  acces.mockReset();
  dues.mockReset();
  rapport.mockReset();
  acces.mockResolvedValue({ userId: 'membre-fictif' });
});

describe('BlocARevoir : le bloc calme « A revoir »', () => {
  it('absent sans question due', async () => {
    dues.mockResolvedValue([]);
    expect(await BlocARevoir({ userId: MEMBRE })).toBeNull();
  });

  it('ce qui prend sa ligne sans question due, ou quand la lecture echoue ; jamais les deux', async () => {
    const lignes = async () =>
      renderToStaticMarkup(await BlocARevoir({ userId: MEMBRE, sinon: 'une autre ligne' }));
    dues.mockResolvedValue([]);
    expect(await lignes()).toBe('une autre ligne');
    dues.mockRejectedValue(new Error('base fictive'));
    expect(await lignes()).toBe('une autre ligne');
    dues.mockResolvedValue([{ notionId: 'independance-education.notion-fictive' }]);
    expect(await lignes()).not.toContain('une autre ligne');
  });

  it('present quand une question est due : son titre, sa phrase, un lien vers /formation/revoir', async () => {
    dues.mockResolvedValue([{ notionId: 'independance-education.notion-fictive' }]);
    const div = await rendre();
    expect(div.textContent).toContain(COPY['revoir.titre']);
    expect(div.textContent).toContain(COPY['revoir.attend']);
    const lien = div.querySelector('a')!;
    expect(lien.getAttribute('href')).toBe('/formation/revoir');
    expect(lien.textContent).toBe(COPY['revoir.bouton']);
  });

  it('jamais le bouton plein de l ecran : son lien est toujours calme', async () => {
    dues.mockResolvedValue([{ notionId: 'independance-education.notion-fictive' }]);
    const div = await rendre();
    for (const b of div.querySelectorAll('a, button'))
      expect(b.classList.contains('fx-btn-calme'), b.outerHTML).toBe(true);
  });

  it('ni nombre ni date a venir : deux questions dues ne s ecrivent pas « 2 »', async () => {
    dues.mockResolvedValue([
      { notionId: 'independance-education.notion-un' },
      { notionId: 'independance-education.notion-deux' },
    ]);
    expect((await rendre()).textContent).not.toMatch(/[0-9]/);
  });

  it('une lecture qui echoue ne montre rien et se rapporte', async () => {
    dues.mockRejectedValue(new Error('base fictive'));
    expect(await BlocARevoir({ userId: MEMBRE })).toBeNull();
    expect(rapport).toHaveBeenCalledWith('formation.read', expect.any(Error));
  });

  it('ne relit jamais la porte : son userId vient de la page, une porte en echec ne le touche pas', async () => {
    acces.mockRejectedValue(new Error('NEXT_NOT_FOUND'));
    dues.mockResolvedValue([{ notionId: 'independance-education.notion-fictive' }]);
    expect((await rendre()).textContent).toContain(COPY['revoir.titre']);
    expect(acces).not.toHaveBeenCalled();
    expect(dues).toHaveBeenCalledWith(MEMBRE, expect.any(Date));
  });

  it('un calcul des revisions qui jette : le bloc est absent sans rejeter, la page reste', async () => {
    dues.mockImplementation(() => {
      throw new Error('calcul fictif');
    });
    await expect(BlocARevoir({ userId: MEMBRE })).resolves.toBeNull();
    expect(rapport).toHaveBeenCalledWith('formation.read', expect.any(Error));
  });
});
