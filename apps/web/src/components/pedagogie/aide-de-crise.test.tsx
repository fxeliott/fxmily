// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RUBRIQUES_AVANT, type Avant } from '@/lib/pedagogie/compte-rendu';
import { COPY } from '@/lib/pedagogie/copy';
import { CRISIS_RESOURCES_FR } from '@/lib/safety/crisis-detection';

import { BlocQuestionLibre, type EnvoyerReponse } from './carte/bloc-question-libre';
import { ReponseNonEnregistree } from './carte/envoi';
import { CompteRendu } from './compte-rendu';

/** The crisis help: one piece, the same numbers everywhere, and no send that succeeds takes it away. Invented texts. */
const SCELLE = Object.fromEntries(RUBRIQUES_AVANT.map((id) => [id, 'Scelle invente.'])) as Avant;
const aide = () => document.querySelector('.fx-aide');
const numeros = () =>
  [...document.querySelectorAll('.fx-aide a')].map((a) => a.getAttribute('href'));
const TOUS = [...CRISIS_RESOURCES_FR.map((r) => `tel:${r.phone}`), 'tel:15', 'tel:112', 'sms:114'];
const vider = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });

beforeEach(() => window.sessionStorage.clear());
afterEach(cleanup);

describe('le compte rendu', () => {
  type Props = Parameters<typeof CompteRendu>[0];
  const props = (p: Partial<Props> = {}): Props => ({
    module: 'comprehension-de-marche',
    avant: null,
    apres: null,
    issue: null,
    niveau: null,
    adresseFin: '/formation/fin/comprehension-de-marche',
    deposerAvant: vi.fn(async () => ({ ok: true as const, crisisLevel: 'high' as const })),
    deposerApres: vi.fn(async () => ({ ok: true as const, crisisLevel: 'high' as const })),
    ...p,
  });
  const envoyer = async () => {
    for (const t of document.querySelectorAll('textarea'))
      fireEvent.change(t, { target: { value: 'Texte invente.' } });
    fireEvent.submit(document.querySelector('form')!);
    await vider();
  };

  it('« avant » enregistre : l aide reste quand la page passe a la suite, au-dessus, tous ses numeros', async () => {
    const { rerender, container } = render(<CompteRendu {...props()} />);
    expect(aide()).toBeNull();
    await envoyer();
    expect(numeros()).toEqual(TOUS);
    // What the server sends back with the answer: the « avant » sealed, its form gone.
    rerender(<CompteRendu {...props({ avant: SCELLE })} />);
    expect(screen.queryByRole('button', { name: COPY['compte-rendu.avant.sceller'] })).toBeNull();
    expect(numeros()).toEqual(TOUS);
    expect(container.firstElementChild).toBe(aide());
    // On screen and heard, wherever he was in the form.
    expect(document.activeElement).toBe(aide());
  });

  it('« apres » depose : l aide reste sur l ecran depose, au-dessus', async () => {
    const { rerender, container } = render(<CompteRendu {...props({ avant: SCELLE })} />);
    await envoyer();
    rerender(<CompteRendu {...props({ avant: SCELLE, apres: 'Retenu invente.' })} />);
    expect(screen.getByRole('link', { name: COPY['compte-rendu.suite'] })).toBeTruthy();
    expect(numeros()).toEqual(TOUS);
    expect(container.firstElementChild).toBe(aide());
  });

  it('un envoi refuse la montre, puis le meme formulaire renvoye sans ses mots de detresse ne la retire pas', async () => {
    const deposerAvant = vi
      .fn<Props['deposerAvant']>()
      .mockResolvedValueOnce({ ok: false, error: 'unknown', crisisLevel: 'high' })
      .mockResolvedValue({ ok: true });
    const { rerender } = render(<CompteRendu {...props({ deposerAvant })} />);
    await envoyer();
    expect(numeros()).toEqual(TOUS);
    await envoyer();
    expect(deposerAvant).toHaveBeenCalledTimes(2);
    rerender(<CompteRendu {...props({ avant: SCELLE })} />);
    expect(numeros()).toEqual(TOUS);
  });

  it('son texte range relu en detresse par le serveur, son envoi l avait deja dit : une seule aide', async () => {
    const { rerender } = render(<CompteRendu {...props()} />);
    await envoyer();
    rerender(<CompteRendu {...props({ avant: SCELLE, niveau: 'high' })} />);
    expect(numeros()).toEqual(TOUS);
    expect(document.activeElement).toBe(aide());
  });

  it('aucune detresse : aucune aide', async () => {
    render(<CompteRendu {...props({ deposerAvant: async () => ({ ok: true }) })} />);
    await envoyer();
    expect(aide()).toBeNull();
  });
});

describe('la reponse ecrite', () => {
  it('un refus la montre, puis le texte renvoye sans ses mots de detresse est enregistre : elle reste', async () => {
    const envoyer = vi
      .fn<EnvoyerReponse>()
      .mockRejectedValueOnce(new ReponseNonEnregistree('high', 'unknown'))
      .mockResolvedValue({ niveau: 'none' });
    const { container } = render(
      <BlocQuestionLibre id="m.q" consigne="Consigne." videoId={null} envoyer={envoyer} />,
    );
    fireEvent.change(container.querySelector('textarea')!, { target: { value: 'Texte un.' } });
    fireEvent.submit(container.querySelector('form')!);
    await vider();
    expect(numeros()).toEqual(TOUS);
    fireEvent.change(container.querySelector('textarea')!, { target: { value: 'Texte deux.' } });
    fireEvent.submit(container.querySelector('form')!);
    await vider();
    expect(container.textContent).toContain(COPY['carte.question.franchie']);
    expect(numeros()).toEqual(TOUS);
  });
});
