// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { COPY, avecCoupuresEcrites, typographier } from '@/lib/pedagogie/copy';
import { BlocTexte } from '../bloc-texte';
import { Schema as Cases } from './quatre-cases';

/**
 * In the real browser (WebKit at 375 px), « recommence » did not fit its case on card 7, and the test
 * WebKit, which has no hyphenation dictionary, broke it with no hyphen (« recommen / ce »). The rule of the project: in
 * a drawing, a word goes to the line only at a WRITTEN cut (U+00AD), written by the app at display time, on the visible
 * text only: the text of the course does not change, nor the name a screen reader reads. Fictive lines only.
 */
const SHY = String.fromCharCode(0xad);
const NBSP = String.fromCharCode(0xa0);

describe('les coupures ecrites de copy.ts', () => {
  it('coupe un mot entier de la table entre « recom » et « mence », la ponctuation et la casse du reste gardees', () => {
    expect(avecCoupuresEcrites('Fictif, ne recommence pas.')).toBe(
      `Fictif, ne recom${SHY}mence pas.`,
    );
    expect(avecCoupuresEcrites('recommence')).toBe(`recom${SHY}mence`);
    expect(avecCoupuresEcrites('(recommence) ; Fictif !')).toBe(`(recom${SHY}mence) ; Fictif !`);
  });

  it('ne touche ni un mot plus long ni un autre mot, et rend tel quel un texte sans mot de la table', () => {
    for (const t of [
      'recommencer',
      'recommences',
      'recommencé',
      // the same word with its accent written as a combining mark (NFD): still a longer word
      `recommence${String.fromCharCode(0x301)}`,
      'Recommence',
      'le constructor reste',
      'Une ligne fictive, sans mot de la table.',
      '',
    ])
      expect(avecCoupuresEcrites(t)).toBe(t);
  });
});

describe('carte 7 : la case montre la coupure ecrite, le lecteur d ecran lit le mot entier', () => {
  afterEach(cleanup);
  const LIGNES = [
    'Decision fictive A, resultat fictif X : verdict fictif, refais pareil.',
    'Decision fictive B, resultat fictif X : fictif, ne recommence pas.',
    'Decision fictive A, resultat fictif Y : verdict fictif ; trois.',
    // These lines had no long word, so a change cutting every long word went through.
    'Decision fictive B, resultat fictif Y : verdict fictivement deraisonnable quatre.',
  ];
  const grille = () =>
    render(
      <Cases
        id="quatre-cases"
        lignes={LIGNES}
        texte=""
        attributs={{ id: 'quatre-cases' }}
        carte={7}
        videoId={null}
      />,
    ).container;
  const verdict = (b: Element) => b.querySelector('.fx-cases-verdict')?.textContent;

  it('le verdict visible porte U+00AD entre « recom » et « mence » ; aucun nom de case n en porte', () => {
    const racine = grille();
    const cases = [...racine.querySelectorAll('button.fx-cases-case')];
    expect(cases).toHaveLength(4);
    // Rows are the results (X then Y), columns the decisions (A then B): the second button is B, X.
    expect(verdict(cases[1]!)).toBe(`fictif, ne recom${SHY}mence pas.`);
    expect(cases[1]!.getAttribute('aria-label')).toBe(
      `${LIGNES[1]} ${COPY['schema.quatre-cases.gagnant']}`,
    );
    for (const c of cases) expect(c.getAttribute('aria-label')).not.toContain(SHY);
    expect(racine.textContent!.split(SHY)).toHaveLength(2);
  });

  it('une ligne sans mot de la table sort a l octet, comme avant (seule l insecable devant ; et ,)', () => {
    const cases = [...grille().querySelectorAll('button.fx-cases-case')];
    expect(verdict(cases[0]!)).toBe('verdict fictif, refais pareil.');
    expect(verdict(cases[2]!)).toBe(`verdict fictif${NBSP}; trois.`);
    expect(verdict(cases[3]!)).toBe('verdict fictivement deraisonnable quatre.');
  });
});

describe('A4 ter: the French spacing of a visible text, one helper', () => {
  const FINE = String.fromCharCode(0x202f);
  const cas: ReadonlyArray<readonly [string, string]> = [
    ['Fictif : oui', `Fictif${NBSP}: oui`],
    ['Fictif ; oui ? non !', `Fictif${FINE}; oui${FINE}? non${FINE}!`],
    ['« Fictif »', `«${NBSP}Fictif${NBSP}»`],
    // A colon that ends the text keeps its word too.
    ['Fictif :', `Fictif${NBSP}:`],
    ['perd 1 % de plus', `perd 1${NBSP}% de plus`],
    ['89 %', `89${NBSP}%`],
    ['de 3 à 5 trades', `de 3${NBSP}à${NBSP}5 trades`],
    ['de 1 à 2 à 3', `de 1${NBSP}à${NBSP}2${NBSP}à${NBSP}3`],
    ['moins de 1 R, puis 2,5 R', `moins de 1${NBSP}R, puis 2,5${NBSP}R`],
    // A unit alone, never the first letter of a word.
    ['3 Règles', '3 Règles'],
  ];
  it.each(cas)('%s', (texte, attendu) => {
    expect(typographier(texte)).toBe(attendu);
    // Idempotent: a space it set is no longer a space it matches.
    expect(typographier(attendu)).toBe(attendu);
  });
  it('leaves alone what is not its case', () => {
    for (const t of [
      'passe à 5 trades',
      'de 3 à cinq',
      'Fictif: oui',
      '10 :30',
      'cent pour cent',
      '',
    ])
      expect(typographier(t)).toBe(t);
  });
  it('card text gets it where it becomes visible text (`Enligne`), its words unchanged', () => {
    const { container } = render(
      <BlocTexte texte="Il perd 1 % ; 89 % des fictifs, de 3 à 5 trades." videoId={null} />,
    );
    expect(container.querySelector('p')!.textContent).toBe(
      `Il perd 1${NBSP}%${FINE}; 89${NBSP}% des fictifs, de 3${NBSP}à${NBSP}5 trades.`,
    );
  });
});
