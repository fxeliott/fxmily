import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DETAIL_DES_TEXTES,
  DETAIL_DES_TEXTES_TITRE,
  PRIVACY,
  PRIVACY_SECTION_9,
  TERMS,
  TESTER_CONSENT,
} from '@/lib/legal/preavis-formation';

/**
 * P6 c: the consent screen of a test account. Its gate is `accesAccord()` (the rule's own reader, tested in
 * `acces-formation.test.ts`) ; here, what it renders: the title, the text, the button that calls the action, « Pas
 * maintenant » back to the home page without writing anything, and the detail of what changes in the legal pages
 * under the text, from the one source. Fictive user only.
 */
const accesAccordMock = vi.hoisted(() => vi.fn());
const donnerAccordMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/pedagogie/acces-formation', () => ({ accesAccord: accesAccordMock }));
vi.mock('./actions', () => ({ donnerAccord: donnerAccordMock }));

const { default: PageAccord } = await import('./page');

/** The visible text of the markup: tags out, the five entities React escapes back. */
const texte = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

// The approved wording no longer names the notice e-mail: the screen must say exactly it.
const CORPS =
  'Merci de m’aider à la rendre parfaite. Tu entres avant les autres membres. Dès maintenant, l’app garde ce que tu fais dans la formation ; juste avant ta première carte, elle te demandera si elle peut aussi noter comment tu lis, regardes les vidéos et réponds ; et tu retrouves tout dans ton export. Le détail exact est juste en dessous. Si tu préfères attendre, choisis « Pas maintenant » : tu pourras revenir ici quand tu veux. Si tu ne reviens pas, tu entreras avec tous les membres, à l’ouverture.';

beforeEach(() => {
  accesAccordMock.mockReset();
  donnerAccordMock.mockReset();
});

describe('l ecran d accord du compte de test', () => {
  it('le titre, le texte attendu mot pour mot, le bouton, puis le detail des textes sous le texte', async () => {
    accesAccordMock.mockResolvedValueOnce({ userId: 'usr_fictif_1000000001' });
    const html = renderToStaticMarkup(await PageAccord());
    const vu = texte(html);
    expect(TESTER_CONSENT.body).toBe(CORPS);
    expect(vu).toContain(TESTER_CONSENT.title);
    expect(vu).toContain(CORPS);
    expect(html).toMatch(
      new RegExp(`<button[^>]*type="submit"[^>]*>${TESTER_CONSENT.accept}</button>`),
    );
    const apresCorps = vu.slice(vu.indexOf(CORPS));
    expect(apresCorps).toContain(DETAIL_DES_TEXTES_TITRE);
    for (const page of DETAIL_DES_TEXTES) {
      expect(apresCorps).toContain(page.title);
      for (const s of page.sections) {
        expect(apresCorps).toContain(s.title);
        if (s.text) expect(apresCorps).toContain(s.text.replace(/\s+/g, ' '));
        for (const b of s.blocks ?? []) {
          expect(apresCorps).toContain(b.lead);
          expect(apresCorps).toContain(b.text);
          for (const item of b.items ?? []) expect(apresCorps).toContain(item);
          if (b.after) expect(apresCorps).toContain(b.after);
        }
      }
    }
    expect(accesAccordMock).toHaveBeenCalledTimes(1);
  });

  it('le detail sous le texte cite chaque texte neuf de la politique, et aucun mot du bloc « Tes choix » de l ecran', async () => {
    accesAccordMock.mockResolvedValueOnce({ userId: 'usr_fictif_1000000001' });
    const vu = texte(renderToStaticMarkup(await PageAccord()));
    expect(vu.indexOf(CORPS)).toBeGreaterThan(0);
    expect(vu.indexOf(CORPS)).toBeLessThan(vu.indexOf(DETAIL_DES_TEXTES_TITRE));
    const detail = vu.slice(vu.indexOf(DETAIL_DES_TEXTES_TITRE));
    for (const neuf of [
      PRIVACY.collects,
      `${PRIVACY.dataItemLabel} : ${PRIVACY.dataItemText}`,
      PRIVACY.vimeoNotice,
      PRIVACY.purpose4,
      PRIVACY.vimeo,
      ...PRIVACY_SECTION_9.flatMap((b) => [`${b.lead} ${b.text}`, ...(b.items ?? [])]),
    ]) {
      expect(detail, neuf).toContain(neuf);
    }
    // A refusal cannot be written before the consent: the words of « Tes choix » live on the next screen only.
    for (const ecran of [
      'Refuser ce suivi',
      'Accepter ce suivi',
      'Tes révisions sont actives',
      'Les arrêter',
      'Oui, je refuse',
      'sauf si tu le refuses juste en dessous',
      'Accepter et commencer',
      'Refuser et commencer',
    ]) {
      expect(detail, ecran).not.toContain(ecran);
    }
    // A tester sees the removal of the 14-day promise on both pages before accepting, as the second notice says it.
    expect(detail).toContain('Section 8, « Modifications »');
    expect(detail).toContain(PRIVACY.s8Notice);
    expect(detail).toContain(TERMS.s10Notice);
    expect(detail).not.toContain('t’est annoncée avant de s’appliquer');
  });

  it('« Pas maintenant » est un lien vers l Accueil : rien n est ecrit, l action n est pas appelee', async () => {
    accesAccordMock.mockResolvedValueOnce({ userId: 'usr_fictif_1000000001' });
    const html = renderToStaticMarkup(await PageAccord());
    expect(html).toMatch(new RegExp(`<a[^>]*href="/dashboard"[^>]*>${TESTER_CONSENT.later}</a>`));
    expect(donnerAccordMock).not.toHaveBeenCalled();
  });

  it('refusee par sa porte, la page ne rend rien', async () => {
    accesAccordMock.mockRejectedValueOnce(new Error('NEXT_NOT_FOUND'));
    await expect(PageAccord()).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
