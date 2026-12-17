import { readFileSync } from 'node:fs';
import path from 'node:path';

import { Suspense, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The decision of the shell lives in ONE
 * server function, `formationDeLaCoque(session)`, which asks the one access rule `accesDeLaCoque(session)` with the
 * session the root layout already read, and nothing else: the tab (its href, its label from copy.ts) and the block's
 * slot under Suspense when the rule says `permis` ; the consent screen for the mark `accord` ; for `pause`, a block
 * that says why, with no href ; null otherwise. No member waits for a date
 * any more ; the dated and undated waiting blocks are out, and a decision still carrying the old mark shows nothing.
 * The rule is a stand-in here, fictive sessions and users only.
 */
const { coqueMock } = vi.hoisted(() => ({ coqueMock: vi.fn() }));
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesDeLaCoque: coqueMock }));
vi.mock('@/lib/pedagogie/faits', () => ({ lireOuEnEst: vi.fn(), ouEnEst: vi.fn() }));
vi.mock('@/lib/observability', () => ({ reportError: vi.fn() }));

import { renderToStaticMarkup } from 'react-dom/server';

import { PAUSE_BLOCK } from '@/lib/legal/preavis-formation';
import { COPY } from '@/lib/pedagogie/copy';
import { lireOuEnEst, ouEnEst } from '@/lib/pedagogie/faits';

import {
  FormationBlocAttente,
  formationDeLaCoque,
  FormationReprise,
  masquesDeLaCoque,
} from './formation-nav';

const SESSION = { user: { id: 'u-fictif', status: 'active', role: 'member' } };

afterEach(() => {
  coqueMock.mockReset();
});

describe('formationDeLaCoque, la decision de la coque par la seule regle', () => {
  it.each([
    ['ferme nu', { statut: 'ferme' }],
    ['sans-session', { statut: 'sans-session' }],
  ])(
    'null pour %s : la coque d un membre ne change pas, jamais un lien vers /formation',
    async (_cas, acces) => {
      coqueMock.mockResolvedValueOnce(acces);
      await expect(formationDeLaCoque(SESSION)).resolves.toBeNull();
      expect(coqueMock).toHaveBeenCalledTimes(1);
      expect(coqueMock).toHaveBeenCalledWith(SESSION);
    },
  );

  it('un compte de test sans accord voit l onglet, qui mene a l ecran d accord, et le bloc ne lit rien de lui', async () => {
    const { FormationBlocContenu } = await import('./formation-nav');
    coqueMock.mockResolvedValueOnce({ statut: 'ferme', marque: 'accord' });
    const coque = await formationDeLaCoque(SESSION);
    expect(coque?.href).toBe('/formation/accord');
    expect(coque?.label).toBe(COPY['formation.titre']);
    const bloc = coque?.reprise as ReactElement<{ ligne: unknown; plaque: unknown }>;
    expect(bloc.type).toBe(FormationBlocContenu);
    expect(bloc.props).toEqual({ ligne: null, plaque: null });
  });

  it('le slot quand elle est permise : son lien, le libelle de copy.ts, la reprise sous Suspense', async () => {
    coqueMock.mockResolvedValueOnce({ statut: 'permis', userId: 'u-fictif' });
    const coque = await formationDeLaCoque(SESSION);
    expect(coqueMock).toHaveBeenCalledTimes(1);
    expect(coqueMock).toHaveBeenCalledWith(SESSION);
    expect(coque?.href).toBe('/formation');
    expect(coque?.label).toBe(COPY['formation.titre']);
    const slot = coque?.reprise as ReactElement<{
      children: ReactElement<{ userId: string }>;
    }>;
    expect(slot.type).toBe(Suspense);
    expect(slot.props.children.type).toBe(FormationReprise);
    expect(slot.props.children.props.userId).toBe('u-fictif');
  });

  it('le layout racine passe sa session deja lue a formationDeLaCoque, sans brancher sur elle', () => {
    const layout = readFileSync(path.resolve(import.meta.dirname, '../../app/layout.tsx'), 'utf8');
    expect(layout).toContain('await formationDeLaCoque(session)');
    expect(layout).not.toContain('formationPermise');
    expect(layout).toMatch(/formation=\{formation\}/);
    expect(layout).not.toMatch(/session\?\.user\?\.id\s*\?\s*await formation/);
  });
});

describe('B3 bis : la pause, un bloc qui dit pourquoi, sans onglet ni lien, qui ne lit rien du membre', () => {
  // Its words frozen here in full: a change of PAUSE_BLOCK, or of the block that shows it, turns this test red.
  const TITRE = 'La formation est en pause.';
  const RAISON =
    'Tout ce que tu as fait est gardé. Tu reprendras exactement où tu t’es arrêté dès qu’elle rouvre.';

  it('pause : son titre et sa raison mot pour mot, aucun href', async () => {
    expect(PAUSE_BLOCK).toEqual({ title: TITRE, reason: RAISON });
    coqueMock.mockResolvedValueOnce({ statut: 'ferme', marque: 'pause' });
    const coque = await formationDeLaCoque(SESSION);
    expect(coqueMock).toHaveBeenCalledTimes(1);
    expect(coqueMock).toHaveBeenCalledWith(SESSION);
    expect(coque?.href).toBeNull();
    expect(coque?.label).toBe(COPY['formation.titre']);
    const bloc = coque?.reprise as ReactElement<{ titre: string; raison: string }>;
    expect(bloc.type).toBe(FormationBlocAttente);
    expect(bloc.props).toEqual({ titre: TITRE, raison: RAISON });
    const html = renderToStaticMarkup(bloc);
    expect(html).toContain(TITRE);
    expect(html).toContain(RAISON);
    expect(html).not.toMatch(/<a\b|href=|\/formation/);
    expect(lireOuEnEst).not.toHaveBeenCalled();
    expect(ouEnEst).not.toHaveBeenCalled();
  });
});

describe('plus aucun membre n attend une date, aucun bloc d attente', () => {
  // Built from now, never written: the old rule gave a day ahead, the old block wrote it.
  const ENTREE_LE = new Date(Date.now() + 13 * 86_400_000);
  const ANCIENNES: [string, object][] = [
    ['attente datee', { statut: 'ferme', marque: 'attente', entreeLe: ENTREE_LE }],
    ['attente sans date', { statut: 'ferme', marque: 'attente', entreeLe: null }],
  ];

  it.each(ANCIENNES)(
    '%s, si une telle decision arrivait encore : null, comme un membre ferme sans marque, aucun masque',
    async (_cas, acces) => {
      coqueMock.mockResolvedValueOnce(acces);
      const coque = await formationDeLaCoque(SESSION);
      expect(coque).toBeNull();
      expect(masquesDeLaCoque(coque)).toEqual([]);
    },
  );

  it.each([
    ['ferme nu', { statut: 'ferme' }],
    ['sans-session', { statut: 'sans-session' }],
    ['accord', { statut: 'ferme', marque: 'accord' }],
    ['pause', { statut: 'ferme', marque: 'pause' }],
    ...ANCIENNES,
  ])(
    '%s : ni « s’ouvre pour toi le » ni « arrive pour toi » dans le bloc rendu',
    async (_cas, acces) => {
      coqueMock.mockResolvedValueOnce(acces);
      const coque = await formationDeLaCoque(SESSION);
      const html = coque ? renderToStaticMarkup(coque.reprise as ReactElement) : '';
      expect(html).not.toMatch(/s['’]ouvre pour toi|arrive pour toi/);
    },
  );

  it('la barre ne lit plus les mots ni le jour de l attente', () => {
    const source = readFileSync(path.resolve(import.meta.dirname, 'formation-nav.tsx'), 'utf8');
    expect(source).not.toMatch(/WAITING_BLOCKS_PENDING|waitingDay|acces\.entreeLe|'attente'/);
    expect(source).toContain('PAUSE_BLOCK');
  });
});

describe('le + ne se masque que sous le lien de la coque, jamais sous un href nul', () => {
  it.each([
    ['permis', { statut: 'permis', userId: 'u-fictif' }, ['/formation']],
    ['accord', { statut: 'ferme', marque: 'accord' }, ['/formation/accord']],
    ['pause', { statut: 'ferme', marque: 'pause' }, []],
    ['ferme nu', { statut: 'ferme' }, []],
  ])('%s : les masques de la coque rendue', async (_cas, acces, masques) => {
    coqueMock.mockResolvedValueOnce(acces);
    expect(masquesDeLaCoque(await formationDeLaCoque(SESSION))).toEqual(masques);
  });

  it('le layout racine passe ces masques au +, sans les recalculer', () => {
    const layout = readFileSync(path.resolve(import.meta.dirname, '../../app/layout.tsx'), 'utf8');
    expect(layout).toContain('<LogExpressFab masquesEnPlus={masquesDeLaCoque(formation)} />');
  });
});
