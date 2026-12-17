// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Schema as CoteACote } from './regles-cote-a-cote';
import { Schema as FundingPips } from './regles-funding-pips';
import { Schema as The5ers } from './regles-the5ers';

/** Module 3, the rules of a firm as a member reads them. Fictive lines, written as the blocks of the cards are. */
const A = [
  'Formule Une :',
  'objectifs 9 % puis 7 % ; limite du jour 2 % ou 4 %.',
  'Plancher fixe à 11 % ; 2 jours tradés au moins.',
  'Formule Nue :',
  'aucune épreuve ; limite du jour 1 %.',
  'Plancher suiveur à 6 %.',
  'Perte fictive : jamais plus de 3 % du compte.',
  'Commissions : une sorte 8 $ par lot.',
];
const B = [
  'Essor, exemple.test/essor/ :',
  'une épreuve, objectif 9 % ; limite du jour 2 %.',
  'Plancher à 7 % ; 4 jours profitables ; levier 1:20.',
  'Camp, exemple.test/camp/ :',
  'trois épreuves, objectif 8 % et plancher à 6 % chacune ; levier 1:20.',
];
const FACE = [
  'Maison Une, Formule A :',
  'base du jour, la plus haute de deux choses.',
  'Maison Deux, Formule B :',
  'limite du jour 3 % ; sa base, la page ne l écrit pas.',
];
const INSECABLE = String.fromCharCode(0xa0);
const nu = (s: string | null | undefined) => (s ?? '').split(INSECABLE).join(' ');

function poser(Schema: typeof FundingPips, lignes: readonly string[]) {
  const { container } = render(
    <Schema id="x" lignes={lignes} texte="" attributs={{}} carte={9} videoId={null} />,
  );
  const roles = (r: string, dans: ParentNode = container) => [
    ...dans.querySelectorAll<HTMLElement>(`[role="${r}"]`),
  ];
  return { container, roles, textes: (r: string) => roles(r).map((e) => nu(e.textContent)) };
}

afterEach(cleanup);

describe('les regles d une firme, un vrai tableau', () => {
  it('il garde ses roles de tableau, ses tetes de colonne et de rangee, dans l ordre du bloc', () => {
    const c = poser(FundingPips, A);
    expect(c.roles('table').map((t) => t.getAttribute('aria-label'))).toEqual([
      'Formule Une, Formule Nue',
    ]);
    expect(c.textes('columnheader')).toEqual(['objectifs', 'limite du jour', 'Plancher', 'jours']);
    expect(c.textes('rowheader')).toEqual(['Formule Une', 'Formule Nue']);
    const rangee = c.roles('row')[1]!;
    expect(
      c.roles('cell', rangee).map((t) => nu(t.querySelector('.fx-regles-mots')?.textContent)),
    ).toEqual(['9 % puis 7 %', '2 % ou 4 %', 'fixe à 11 %', '2 jours tradés au moins']);
  });

  it('une absence reste une case vide, jamais un signe', () => {
    const c = poser(FundingPips, A);
    const vides = [...c.container.querySelectorAll('td[data-vide]')];
    expect(vides.map((v) => v.textContent)).toEqual(['']);
  });

  it('un nombre est en gras et ne se coupe jamais de son unite', () => {
    const c = poser(FundingPips, A);
    expect([...c.container.querySelectorAll('tbody b, tfoot b')].map((b) => b.textContent)).toEqual(
      ['9%', '7%', '2%', '4%', '11%', '1%', '6%', '3%', '8$'].map((n) =>
        n.replace(/([%$])$/u, `${INSECABLE}$1`),
      ),
    );
  });

  it('les noms des regles repetes pour un ecran etroit sont caches au lecteur d ecran', () => {
    const noms = [...poser(FundingPips, A).container.querySelectorAll('.fx-regles-nom')];
    expect(noms.length).toBe(7);
    expect(noms.filter((n) => n.getAttribute('aria-hidden') !== 'true')).toEqual([]);
  });

  it('les deux tableaux rangent leurs regles dans le meme ordre', () => {
    const ordre = (S: typeof FundingPips, l: readonly string[]) => {
      const t = poser(S, l)
        .textes('columnheader')
        .map((x) => x.replace(/s$/, ''));
      cleanup();
      return t.slice(0, 3);
    };
    expect(ordre(The5ers, B)).toEqual(ordre(FundingPips, A));
  });

  it('une phrase qui dit deux regles court de l une a l autre quand rien n est dit entre les deux', () => {
    const c = poser(The5ers, B);
    expect(c.textes('columnheader')).toEqual([
      'objectif',
      'limite du jour',
      'Plancher',
      'jours',
      'levier',
    ]);
    const rangee = c.roles('row')[2]!;
    const cases = c.roles('cell', rangee);
    expect(cases.map((t) => [nu(t.textContent), t.getAttribute('aria-colspan')])).toEqual([
      ['trois épreuves, objectif 8 % et plancher à 6 % chacune', '3'],
      ['', null],
      ['levier1:20', null],
    ]);
    expect(cases[0]!.style.getPropertyValue('--fx-regles-large')).toBe('3');
  });

  it('une note occupe toute la largeur de son modele, le pied toute celle du tableau', () => {
    const c = poser(FundingPips, A);
    const note = c.container.querySelector('.fx-regles-note td')!;
    expect([nu(note.textContent), note.getAttribute('aria-colspan')]).toEqual([A[6], '5']);
    const pied = c.container.querySelector('.fx-regles-pied td')!;
    expect([nu(pied.textContent), pied.getAttribute('aria-colspan')]).toEqual([A[7], '5']);
  });

  it('un mot qui n est pas celui de la tete reste dans sa case, et devient son nom au telephone', () => {
    const c = poser(FundingPips, [...A, 'Formule Seule :', 'objectif 5 % ; limite du jour 2 %.']);
    const ligne = c.roles('row').at(-2)!;
    expect(nu(ligne.querySelector('.fx-regles-mots')?.textContent)).toBe('objectif 5 %');
    expect(ligne.querySelector('.fx-regles-nom')?.textContent).toBe('objectif');
    expect(c.container.querySelector('table')!.getAttribute('data-colonnes')).toBe('4');
    expect(c.container.querySelector('table')!.style.getPropertyValue('--fx-regles-n')).toBe('4');
  });

  it('une phrase qui dit deux regles n est dite qu une fois, meme quand une autre regle est dite entre les deux', () => {
    const c = poser(FundingPips, [
      ...B.slice(0, 4),
      'trois épreuves, objectif 8 % et plancher à 6 % chacune ; limite du jour 2 % ; levier 1:20.',
    ]);
    const cases = c.roles('cell', c.roles('row')[2]!);
    expect(cases.map((t) => [nu(t.textContent), t.getAttribute('aria-colspan')])).toEqual([
      ['trois épreuves, objectif 8 % et plancher à 6 % chacune', null],
      ['limite du jour2 %', null],
      ['', null],
      ['', null],
      ['levier1:20', null],
    ]);
  });

  it('la minute d une regle garde sa puce, jamais ses crochets', () => {
    const c = render(
      <FundingPips
        id="x"
        lignes={['Formule Une :', 'limite du jour 2 % [12345678 01:02].']}
        texte=""
        attributs={{}}
        carte={9}
        videoId="12345678"
        onRevoir={() => undefined}
      />,
    ).container;
    const mots = c.querySelector('.fx-regles-mots')!;
    expect(mots.textContent).not.toContain('[');
    expect(mots.textContent).toContain('1:02');
    expect(mots.querySelector('b')!.textContent).toBe(`2${INSECABLE}%`);
  });

  it('le membre tient son modele : un seul a la fois, et un second appui le lache', () => {
    const c = poser(FundingPips, A);
    const boutons = [...c.container.querySelectorAll('button')];
    const etat = () => boutons.map((b) => b.getAttribute('aria-pressed'));
    const allumes = () =>
      [...c.container.querySelectorAll('tbody')].map((t) => t.hasAttribute('data-tenu'));
    expect(etat()).toEqual(['false', 'false']);
    fireEvent.click(boutons[0]!);
    expect([etat(), allumes()]).toEqual([
      ['true', 'false'],
      [true, false],
    ]);
    fireEvent.click(boutons[1]!);
    expect(etat()).toEqual(['false', 'true']);
    fireEvent.click(boutons[1]!);
    expect([etat(), allumes()]).toEqual([
      ['false', 'false'],
      [false, false],
    ]);
  });

  it('cote a cote : rien a tenir, aucune preferee, et ce que la page ne dit pas est marque', () => {
    const c = poser(CoteACote, FACE);
    expect(c.container.querySelectorAll('button').length).toBe(0);
    expect(c.textes('columnheader')).toEqual(['Maison UneFormule A', 'Maison DeuxFormule B']);
    expect(c.textes('rowheader')).toEqual(['base du jour']);
    expect([...c.container.querySelectorAll('.fx-face-qui')].map((q) => q.textContent)).toEqual([
      'Maison Une, Formule A',
      'Maison Deux, Formule B',
    ]);
    expect(
      [...c.container.querySelectorAll('.fx-face-phrase')].map((p) => [
        nu(p.textContent).trim(),
        p.hasAttribute('data-muette'),
      ]),
    ).toEqual([
      ['la plus haute de deux choses', false],
      ['limite du jour 3 %', false],
      ['sa base, la page ne l écrit pas', true],
    ]);
    const classes = [...c.container.querySelectorAll('td[role="cell"], th')].map(
      (e) => e.className,
    );
    expect([...new Set(classes)]).toEqual(['']);
  });

  it('cote a cote : une minute dans une phrase que la page ne dit pas devient sa puce, jamais des crochets', () => {
    const c = render(
      <CoteACote
        id="x"
        lignes={[...FACE.slice(0, 3), 'sa base, la page ne l écrit pas [12345678 01:02].']}
        texte=""
        attributs={{}}
        carte={9}
        videoId="12345678"
        onRevoir={() => undefined}
      />,
    ).container;
    const muette = c.querySelector('[data-muette]')!;
    expect(muette.textContent).not.toContain('[');
    expect(muette.textContent).toContain('1:02');
  });

  it('cote a cote : une ligne d avant les societes reste au-dessus du tableau', () => {
    const c = poser(CoteACote, ['Une ligne fictive.', ...FACE]);
    const ligne = c.container.querySelector('.fx-face-avant')!;
    expect(nu(ligne.textContent)).toBe('Une ligne fictive.');
    expect(
      ligne.compareDocumentPosition(c.container.querySelector('table')!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });
});
