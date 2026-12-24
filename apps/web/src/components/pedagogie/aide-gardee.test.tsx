// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The crisis help through a reload: the app offers one after a refused send, and Next makes one by itself when the
 * answer to a send comes from a newer build. A reload is a new document: fresh modules, the tab's storage alone kept.
 */
const NOM = 'nom-fictif';
type Envoyer = Parameters<
  typeof import('./carte/bloc-question-libre').BlocQuestionLibre
>[0]['envoyer'];

/** A page of the formation as this document loads it. */
async function document_() {
  vi.resetModules();
  const [{ BrouillonsDuMembre }, { BlocQuestionLibre }] = await Promise.all([
    import('./brouillon-onglet'),
    import('./carte/bloc-question-libre'),
  ]);
  return (envoyer: Envoyer, nom = NOM) =>
    render(
      <BrouillonsDuMembre nom={nom}>
        <BlocQuestionLibre id="module.fictif" consigne="Ecris." videoId={null} envoyer={envoyer} />
      </BrouillonsDuMembre>,
    );
}
const gardee = () => document.querySelector(".fx-aide[data-rangee='gardee']");
const champ = () => document.querySelector('textarea')!;
/** The help the field itself shows, in its own section. */
const sienne = () => document.querySelector('.fx-question .fx-aide');
async function envoyer(texte: string) {
  fireEvent.change(champ(), { target: { value: texte } });
  await act(async () => {
    fireEvent.submit(document.querySelector('form')!);
    for (let i = 0; i < 20; i++) await Promise.resolve();
  });
}
const accepte: Envoyer = async () => ({ niveau: 'high' });
const calme: Envoyer = async () => ({ niveau: 'none' });
// The error class of this document: the screen tells it by `instanceof`.
const refuse = async (): Promise<Envoyer> => {
  const { ReponseNonEnregistree: Erreur } = await import('./carte/envoi');
  return async () => {
    throw new Erreur('high', 'content_changed');
  };
};

beforeEach(() => window.sessionStorage.clear());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('l aide de crise survit a un rechargement', () => {
  it('un envoi refuse, puis « Recharger la page » : son texte revient, et les numeros avec lui', async () => {
    const page = await document_();
    page(await refuse());
    await envoyer('Texte de detresse invente.');
    expect(document.querySelector('.fx-aide')).not.toBeNull();
    // Shown by the screen itself: the tab adds nothing to it.
    expect(gardee()).toBeNull();
    cleanup();
    const rechargee = await document_();
    const { container } = rechargee(calme);
    expect(champ().value).toBe('Texte de detresse invente.');
    expect(gardee()!.querySelector('a[href="tel:15"]')).not.toBeNull();
    expect(container.firstElementChild).toBe(gardee());
  });

  it('un envoi range, puis Next recharge la page : l aide revient', async () => {
    (await document_())(accepte);
    await envoyer('Texte de detresse invente.');
    cleanup();
    (await document_())(calme);
    expect(gardee()).not.toBeNull();
  });

  it('un envoi calme ne garde rien', async () => {
    (await document_())(calme);
    await envoyer('Texte calme invente.');
    expect(Object.keys(window.sessionStorage).filter((k) => k.startsWith('fx-aide'))).toEqual([]);
    cleanup();
    (await document_())(calme);
    expect(gardee()).toBeNull();
  });

  it('jamais au membre suivant du meme onglet, ni dix minutes plus tard, ni a la page d apres', async () => {
    (await document_())(accepte);
    await envoyer('Texte de detresse invente.');
    // What the tab keeps says neither why nor his words.
    const cle = `fx-aide-gardee:${NOM}`;
    expect(window.sessionStorage.getItem(cle)).toMatch(/^\d{13} \/$/);
    cleanup();
    // The next card is a whole load of its own, another page: the help does not follow him there.
    window.history.pushState(null, '', '/formation/module/carte-d-apres');
    (await document_())(calme);
    expect(gardee()).toBeNull();
    window.history.pushState(null, '', '/');
    cleanup();
    (await document_())(calme, 'un-autre-membre');
    expect(gardee()).toBeNull();
    cleanup();
    const page = await document_();
    page(calme);
    expect(gardee()).not.toBeNull();
    cleanup();
    // The next page of the same document, reached by a link.
    page(calme);
    expect(gardee()).toBeNull();
    cleanup();
    window.sessionStorage.setItem(cle, `${Date.now() - 10 * 60_000 - 1} /`);
    (await document_())(calme);
    expect(gardee()).toBeNull();
  });

  it('son texte refuse revient par un lien, ou dix minutes plus tard : les numeros reviennent avec lui', async () => {
    const page = await document_();
    page(await refuse());
    await envoyer('Texte de detresse invente.');
    cleanup();
    // Back by a link of the same document: what the page kept at its load is over.
    page(calme);
    expect(champ().value).toBe('Texte de detresse invente.');
    expect(gardee()).toBeNull();
    expect(sienne()!.querySelector('a[href="tel:15"]')).not.toBeNull();
    cleanup();
    window.sessionStorage.setItem(`fx-aide-gardee:${NOM}`, `${Date.now() - 10 * 60_000 - 1} /`);
    (await document_())(calme);
    expect(champ().value).toBe('Texte de detresse invente.');
    expect(gardee()).toBeNull();
    expect(sienne()).not.toBeNull();
    // Sent again without its words of distress: stored, the draft leaves, the numbers on screen stay.
    await envoyer('Texte calme invente.');
    expect(document.querySelector('.fx-question')!.getAttribute('data-etat')).toBe('envoyee');
    expect(sienne()).not.toBeNull();
    expect(Object.keys(window.sessionStorage).filter((k) => k.startsWith('fx-carte'))).toEqual([]);
  });

  it('l aide du brouillon part avec lui : efface, ou jamais montree, ou a un autre membre, rien', async () => {
    const page = await document_();
    page(await refuse());
    await envoyer('Texte de detresse invente.');
    cleanup();
    page(calme, 'un-autre-membre');
    expect(sienne()).toBeNull();
    cleanup();
    page(calme);
    fireEvent.change(champ(), { target: { value: '' } });
    fireEvent.change(champ(), { target: { value: 'Texte neuf invente.' } });
    expect(sienne()).toBeNull();
    cleanup();
    page(calme);
    expect(champ().value).toBe('Texte neuf invente.');
    expect(sienne()).toBeNull();
  });

  it('une seule aide a la fois : la feuille retire la gardee des qu un ecran montre la sienne', () => {
    const css = readFileSync(
      path.join(import.meta.dirname, '../../app/(pedagogie)/formation.css'),
      'utf8',
    );
    // The rule itself, asked to a real tree.
    const regle = /\*\/\s*(\[data-formation\]:has\(\.fx-aide[^{]*)\{\s*display: none;/.exec(
      css,
    )![1]!;
    const cachee = (ecran: string) => {
      document.body.innerHTML = `<div data-formation><div class="fx-aide" data-rangee="gardee"></div>${ecran}</div>`;
      return gardee()!.matches(regle);
    };
    const sienne = '<div class="fx-aide"></div>';
    const rangee = '<div class="fx-aide" data-rangee=""></div>';
    // As `ReponseEliottAccueil` draws it: folded, its help is closed with it.
    const eliott = `<section class="fx-eliott"><details>${rangee}</details></section>`;
    expect(cachee('')).toBe(false);
    expect(cachee(sienne)).toBe(true);
    expect(cachee(rangee)).toBe(true);
    // The help over the owner's answer never takes the place of the one at the top: folded, or at the end of a card.
    expect(cachee(eliott)).toBe(false);
    expect(cachee(eliott + sienne)).toBe(true);
    document.body.innerHTML = '';
  });
});
