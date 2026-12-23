// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BrouillonsDuMembre } from '@/components/pedagogie/brouillon-onglet';
import { CompteRendu } from '@/components/pedagogie/compte-rendu';
import { APRES_MAX, RUBRIQUES_AVANT, RUBRIQUE_MAX } from '@/lib/pedagogie/compte-rendu';
import { COPY } from '@/lib/pedagogie/copy';

/** The screen of the replay report: its two forms, its drafts, its errors, its sealed « avant ». */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const M4 = 'comprehension-de-marche' as const;
const SCELLE = Object.fromEntries(
  RUBRIQUES_AVANT.map((id, i) => [id, `Scelle invente ${i + 1}.`]),
) as Record<(typeof RUBRIQUES_AVANT)[number], string>;
/** Testing Library reads a label with its spaces collapsed (the no-break ones too): the query is read the same way. */
const plat = (t: string) => t.replace(/\s+/g, ' ');
const question = (id: string) => plat(COPY[`compte-rendu.avant.${id}` as keyof typeof COPY]);

function ecran(p: Partial<Parameters<typeof CompteRendu>[0]> = {}) {
  const props = {
    module: M4,
    avant: null,
    apres: null,
    issue: null,
    niveau: null,
    adresseFin: '/formation/fin/comprehension-de-marche',
    deposerAvant: vi.fn(async () => ({ ok: true as const })),
    deposerApres: vi.fn(async () => ({ ok: true as const })),
    ...p,
  };
  return {
    props,
    ...render(
      <BrouillonsDuMembre nom="nom-fictif">
        <CompteRendu {...props} />
      </BrouillonsDuMembre>,
    ),
  };
}
const remplirAvant = () =>
  RUBRIQUES_AVANT.forEach((id, i) =>
    fireEvent.change(screen.getByLabelText(question(id)), {
      target: { value: `Texte invente ${i}.` },
    }),
  );

beforeEach(() => window.sessionStorage.clear());
afterEach(cleanup);

describe("l'avant", () => {
  it('six champs nommes, etiquetes, obligatoires, bornes ; le formulaire part en POST', () => {
    const { container } = ecran();
    for (const id of RUBRIQUES_AVANT) {
      const champ = screen.getByLabelText(question(id)) as HTMLTextAreaElement;
      expect(champ.name).toBe(id);
      expect(champ.required).toBe(true);
      expect(champ.maxLength).toBe(RUBRIQUE_MAX);
      // Its hint is read with it.
      expect(champ.getAttribute('aria-describedby')).toBeTruthy();
    }
    const form = container.querySelector('form')!;
    expect((form.querySelector('input[name="module"]') as HTMLInputElement).value).toBe(M4);
  });

  it('un compte gratuit ne rejoue pas le H4 : le meme exercice a la main est ecrit avant les questions', () => {
    const { container } = ecran();
    const aide = [...container.querySelectorAll('p')].find(
      (p) => p.textContent === COPY['compte-rendu.avant.sans-replay'],
    )!;
    expect(aide).toBeTruthy();
    const premier = container.querySelector('textarea')!;
    expect(aide.compareDocumentPosition(premier) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('double clic : un seul envoi', async () => {
    let finir: (v: { ok: true }) => void = () => {};
    const deposerAvant = vi.fn(() => new Promise<{ ok: true }>((r) => (finir = r)));
    ecran({ deposerAvant });
    remplirAvant();
    const bouton = screen.getByRole('button', { name: COPY['compte-rendu.avant.sceller'] });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    fireEvent.submit(bouton.closest('form')!);
    expect(deposerAvant).toHaveBeenCalledTimes(1);
    await act(async () => finir({ ok: true }));
  });

  it('le reseau coupe : le texte reste, le message le dit, on peut renvoyer', async () => {
    const deposerAvant = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    ecran({ deposerAvant });
    remplirAvant();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: COPY['compte-rendu.avant.sceller'] }));
    });
    expect(screen.getByRole('alert').textContent).toBe(COPY['compte-rendu.erreur.reseau']);
    expect((screen.getByLabelText(question('entree')) as HTMLTextAreaElement).value).toBe(
      'Texte invente 4.',
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: COPY['compte-rendu.avant.sceller'] }));
    });
    expect(deposerAvant).toHaveBeenCalledTimes(2);
  });

  it('un champ refuse par le serveur : marque invalide, son erreur reliee', async () => {
    const deposerAvant = vi.fn(async () => ({
      ok: false as const,
      error: 'invalid_input' as const,
      champs: [{ champ: 'zones-h4', raison: 'vide' as const }],
    }));
    ecran({ deposerAvant });
    remplirAvant();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: COPY['compte-rendu.avant.sceller'] }));
    });
    const champ = screen.getByLabelText(question('zones-h4'));
    expect(champ.getAttribute('aria-invalid')).toBe('true');
    const ids = champ.getAttribute('aria-describedby')!.split(' ');
    expect(ids.map((i) => document.getElementById(i)?.textContent)).toContain(
      COPY['compte-rendu.erreur.vide'],
    );
  });

  it('un envoi refuse avec l aide : son texte revient par un lien, les numeros aussi ; ranges, ils restent a l ecran', async () => {
    const sceller = () =>
      act(async () => {
        fireEvent.click(screen.getByRole('button', { name: COPY['compte-rendu.avant.sceller'] }));
      });
    const aides = () => document.querySelectorAll('.fx-aide').length;
    ecran({
      deposerAvant: vi.fn(async () => ({
        ok: false as const,
        error: 'unknown' as const,
        crisisLevel: 'high' as const,
      })),
    });
    remplirAvant();
    await sceller();
    expect(aides()).toBe(1);
    cleanup();
    ecran();
    expect((screen.getByLabelText(question('entree')) as HTMLTextAreaElement).value).toBe(
      'Texte invente 4.',
    );
    expect(aides()).toBe(1);
    // It came back with the page, not with a send: the focus stays where he is.
    expect(document.activeElement).toBe(document.body);
    await sceller();
    expect(window.sessionStorage.getItem(`fx-compte-rendu:nom-fictif:${M4}:entree`)).toBeNull();
    expect(aides()).toBe(1);
    cleanup();
    ecran();
    expect(document.querySelector('.fx-aide:not([data-rangee])')).toBeNull();
  });

  it('le brouillon de cet onglet revient apres un rechargement', () => {
    ecran();
    fireEvent.change(screen.getByLabelText(question('entree')), {
      target: { value: 'Brouillon invente.' },
    });
    cleanup();
    ecran();
    expect((screen.getByLabelText(question('entree')) as HTMLTextAreaElement).value).toBe(
      'Brouillon invente.',
    );
  });
});

describe("l'apres", () => {
  it("l'avant scelle se lit au-dessus, sans champ ; l'apres se demande dessous", () => {
    const { container } = ecran({ avant: SCELLE });
    expect(screen.queryByLabelText(question('entree'))).toBeNull();
    const texte = container.textContent!;
    const lecon = screen.getByLabelText(
      plat(COPY['compte-rendu.apres.lecon']),
    ) as HTMLTextAreaElement;
    expect(lecon.required).toBe(true);
    expect(lecon.maxLength).toBe(APRES_MAX);
    expect(texte.indexOf(SCELLE.entree)).toBeGreaterThanOrEqual(0);
    expect(texte.indexOf(SCELLE.entree)).toBeLessThan(
      texte.indexOf(COPY['compte-rendu.apres.lecon']),
    );
    // The outcome is optional: no radio is required.
    for (const r of screen.getAllByRole('radio'))
      expect((r as HTMLInputElement).required).toBe(false);
  });

  it('depose : tout se relit, aucun formulaire, la fin du module suit', () => {
    const { container } = ecran({ avant: SCELLE, apres: 'Retenu invente.', issue: 'cible' });
    expect(container.querySelector('form')).toBeNull();
    expect(container.textContent).toContain('Retenu invente.');
    const lien = screen.getByRole('link', { name: COPY['compte-rendu.suite'] });
    expect(lien.getAttribute('href')).toBe('/formation/fin/comprehension-de-marche');
  });
});

describe('avant le chargement', () => {
  it('le HTML du serveur porte un formulaire POST, ses champs nommes, et son bouton attend', () => {
    // What a server action is for React's server renderer (`$$FORM_ACTION`, set by Next on every server reference): never a
    // GET ; its button natively disabled, so a refusal is never an empty page without a word.
    const action = Object.assign(async () => ({ ok: true as const }), {
      $$FORM_ACTION: () => ({
        name: '$ACTION_ID_fictif',
        action: '',
        encType: 'multipart/form-data',
        method: 'POST',
        target: null,
        data: null,
      }),
    });
    const html = renderToString(
      <CompteRendu
        module={M4}
        avant={null}
        apres={null}
        issue={null}
        niveau={null}
        adresseFin="/formation/fin/comprehension-de-marche"
        deposerAvant={action}
        deposerApres={action}
      />,
    );
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const form = doc.querySelector('form')!;
    expect(form.getAttribute('method')?.toLowerCase()).toBe('post');
    expect(form.querySelector('[name="$ACTION_ID_fictif"]')).not.toBeNull();
    expect(form.getAttribute('action')).not.toMatch(/^javascript:/);
    expect(doc.querySelectorAll('textarea[name]')).toHaveLength(RUBRIQUES_AVANT.length);
    expect(doc.querySelector('button[type="submit"]')!.hasAttribute('disabled')).toBe(true);
    expect(form.hasAttribute('data-fx-garde')).toBe(true);
  });
});
