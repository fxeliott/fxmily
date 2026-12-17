// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * « Tes choix »: his two refusals, judged as the server sends them, before any script. Stopping or refusing
 * asks a confirmation with two buttons that opens with no script (a popover) ; taking back or accepting is one touch.
 * Each form is an action of the server bound to its event: here the binding is caught, to read what each touch sends.
 */
const { bindMock } = vi.hoisted(() => ({
  bindMock: vi.fn((_ceci: unknown, entree: unknown) => Object.assign(async () => {}, { entree })),
}));
vi.mock('@/app/(pedagogie)/formation/actions', () => ({
  refuserAdaptationAction: { bind: bindMock },
}));

import { COPY, type CleCopy } from '@/lib/pedagogie/copy';
import { MOTS_DU_SUIVI } from '@/lib/pedagogie/mots-du-suivi';

import { TesChoix } from './tes-choix';

const SOURCE = path.resolve(import.meta.dirname, 'tes-choix.tsx');
const ACCORD = path.resolve(import.meta.dirname, '../../app/(pedagogie)/formation/accord/page.tsx');

function serveur(
  revisionsArretees: boolean,
  suiviRefuse: boolean,
  suiviJamaisChoisi = false,
): HTMLDivElement {
  const conteneur = document.createElement('div');
  conteneur.innerHTML = renderToString(
    <TesChoix choix={{ revisionsArretees, suiviRefuse }} suiviJamaisChoisi={suiviJamaisChoisi} />,
  );
  document.body.appendChild(conteneur);
  return conteneur;
}

/**
 * The words rendered under `racine`, text node by text node in the order of the document,
 * walked against the keys of a version of the words, in their order: the keys each word matched, and the words no key
 * further down the list holds (a word of the block that its version does not name, or names out of order).
 */
function motsSousLaVersion(racine: Element, cles: readonly string[]) {
  const copie = COPY as Readonly<Record<string, string>>;
  const lus: string[] = [];
  const hors: string[] = [];
  const marche = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  let i = 0;
  for (let n = marche.nextNode(); n; n = marche.nextNode()) {
    const mot = n.textContent ?? '';
    if (!mot.trim()) continue;
    const j = cles.findIndex((c, k) => k >= i && copie[c] === mot);
    if (j < 0) hors.push(mot);
    else {
      lus.push(cles[j]!);
      i = j + 1;
    }
  }
  return { lus, hors };
}

const bouton = (c: HTMLElement, cle: CleCopy) =>
  [...c.querySelectorAll('button')].find((b) => b.textContent === COPY[cle]);

const envoisLies = () =>
  bindMock.mock.calls.map(
    (a) => (a[1] as { evenement: { kind: string; eventKey: string; payload: unknown } }).evenement,
  );

afterEach(() => {
  document.body.innerHTML = '';
  bindMock.mockClear();
});

const LIGNES = [
  {
    nom: 'revisions',
    arreter: 'choix.revisions.arreter',
    confirmer: 'choix.revisions.confirmer',
    oui: 'choix.revisions.oui',
    non: 'choix.revisions.non',
    reprendre: 'choix.revisions.reprendre',
  },
  {
    nom: 'suivi',
    arreter: 'choix.suivi.refuser',
    confirmer: 'choix.suivi.confirmer',
    oui: 'choix.suivi.oui',
    non: 'choix.suivi.non',
    reprendre: 'choix.suivi.accepter',
  },
] as const;

/** The three states of the tracking line, and the one of a member with no choice while a default tracks him. */
const ETATS_DU_SUIVI = [
  ['accepte', false, false, 'accepte', 'choix.suivi.actif'],
  ['refuse', true, false, 'refuse', 'choix.suivi.refuse'],
  ['jamais-accepte', true, true, 'jamais-accepte', 'choix.suivi.jamais'],
  ['accepte par defaut', false, true, 'accepte', 'choix.suivi.actif'],
] as const;

describe('Tes choix', () => {
  it('actifs : les mots rendus sont ceux de copy.ts, titre, deux lignes et leurs confirmations', () => {
    const texte = serveur(false, false).textContent ?? '';
    const cles: CleCopy[] = [
      'choix.titre',
      'choix.revisions.actives',
      'choix.revisions.arreter',
      'choix.revisions.confirmer',
      'choix.revisions.oui',
      'choix.revisions.non',
      'choix.suivi.actif',
      'choix.suivi.refuser',
      'choix.suivi.confirmer',
      'choix.suivi.oui',
      'choix.suivi.non',
    ];
    for (const cle of cles) expect(texte, cle).toContain(COPY[cle]);
    for (const cle of ['choix.revisions.arretees', 'choix.suivi.refuse'] as const)
      expect(texte, cle).not.toContain(COPY[cle]);
  });

  it('arretes : les mots rendus sont ceux de copy.ts, et plus aucune confirmation', () => {
    const texte = serveur(true, true).textContent ?? '';
    const cles: CleCopy[] = [
      'choix.titre',
      'choix.revisions.arretees',
      'choix.revisions.reprendre',
      'choix.suivi.refuse',
      'choix.suivi.accepter',
    ];
    for (const cle of cles) expect(texte, cle).toContain(COPY[cle]);
    expect(texte).not.toContain(COPY['choix.revisions.confirmer']);
    expect(texte).not.toContain(COPY['choix.suivi.confirmer']);
  });

  it.each(LIGNES)(
    '$nom : arreter demande une confirmation a deux boutons, ouverte sans script',
    (l) => {
      const c = serveur(false, false);
      const declencheur = bouton(c, l.arreter)!;
      expect(declencheur.getAttribute('type')).toBe('button');
      const id = declencheur.getAttribute('popovertarget')!;
      const confirmation = c.querySelector(`[id="${id}"]`)!;
      expect(confirmation.hasAttribute('popover')).toBe(true);
      expect(confirmation.textContent).toContain(COPY[l.confirmer]);
      const formes = confirmation.querySelectorAll('form');
      expect(formes).toHaveLength(1);
      expect(formes[0]!.querySelector('button[type="submit"]')!.textContent).toBe(COPY[l.oui]);
      const non = bouton(confirmation as HTMLElement, l.non)!;
      expect(non.getAttribute('type')).toBe('button');
      expect(non.getAttribute('popovertarget')).toBe(id);
      expect(non.getAttribute('popovertargetaction')).toBe('hide');
      // No touch outside the confirmation sends anything: the line's one submit lives in it.
      const ligne = declencheur.closest('li')!;
      for (const b of ligne.querySelectorAll('button[type="submit"]'))
        expect(b.closest('[popover]')).not.toBeNull();
    },
  );

  it.each(LIGNES)('$nom : reprendre ou accepter se fait d un toucher, sans confirmation', (l) => {
    const c = serveur(true, true);
    const reprendre = bouton(c, l.reprendre)!;
    expect(reprendre.getAttribute('type')).toBe('submit');
    expect(reprendre.closest('form')).not.toBeNull();
    expect(reprendre.closest('li')!.querySelector('[popover]')).toBeNull();
  });

  it('chaque toucher envoie son champ et sa valeur, un evenement neuf de preference', () => {
    serveur(false, false);
    const actifs = envoisLies();
    expect(actifs.map((e) => e.payload)).toEqual([
      { champ: 'refusAdaptation', valeur: true },
      { champ: 'refusSuivi', valeur: true },
    ]);
    serveur(true, true);
    expect(
      envoisLies()
        .slice(2)
        .map((e) => e.payload),
    ).toEqual([
      { champ: 'refusAdaptation', valeur: false },
      { champ: 'refusSuivi', valeur: false },
    ]);
    const envois = envoisLies();
    for (const e of envois) expect(e.kind).toBe('preference_modifiee');
    expect(new Set(envois.map((e) => e.eventKey)).size).toBe(envois.length);
  });

  it('marche sans script : aucun champ nomme par nous, boutons actifs, jamais de methode ecrite', () => {
    const c = serveur(false, true);
    const nommes = [
      ...c.querySelectorAll('input[name], textarea[name], select[name], button[name]'),
    ]
      .map((e) => e.getAttribute('name') ?? '')
      .filter((n) => !n.startsWith('$ACTION_'));
    expect(nommes).toEqual([]);
    const envois = [...c.querySelectorAll('button[type="submit"]')];
    expect(envois).toHaveLength(2);
    for (const b of envois) expect(b.hasAttribute('disabled')).toBe(false);
    expect(readFileSync(SOURCE, 'utf8')).not.toMatch(/\b(form)?method\s*=/i);
  });

  it('ni compteur ni relance : aucun chiffre rendu', () => {
    for (const [a, b] of [
      [false, false],
      [true, true],
      [true, false],
    ] as const)
      expect(serveur(a, b).textContent).not.toMatch(/\d/);
    expect(serveur(false, true, true).textContent).not.toMatch(/[0-9]/);
  });

  // The tracking is off until he accepts it ; never accepted nor refused, its line says so.
  it('jamais accepte : la ligne du suivi dit que l app ne note pas, et son seul toucher est Accepter ce suivi', () => {
    const c = serveur(false, true, true);
    const ligne = c.querySelector('[data-etat-suivi]')!;
    expect(ligne.getAttribute('data-etat-suivi')).toBe('jamais-accepte');
    expect(ligne.querySelector('p')!.textContent).toBe(COPY['choix.suivi.jamais']);
    const absents = [
      'choix.suivi.refuse',
      'choix.suivi.actif',
      'choix.suivi.refuser',
      'choix.suivi.confirmer',
    ] as const;
    for (const cle of absents) expect(c.textContent, cle).not.toContain(COPY[cle]);
    const accepter = bouton(c, 'choix.suivi.accepter')!;
    expect(accepter.getAttribute('type')).toBe('submit');
    expect(accepter.closest('li')).toBe(ligne);
    expect(ligne.querySelector('[popover]')).toBeNull();
    expect(envoisLies().map((e) => e.payload)).toEqual([
      { champ: 'refusAdaptation', valeur: true },
      { champ: 'refusSuivi', valeur: false },
    ]);
  });

  it.each(ETATS_DU_SUIVI)(
    '%s : data-etat-suivi et ses mots, sur la seule ligne du suivi',
    (_nom, refuse, jamais, etat, mots) => {
      const c = serveur(false, refuse, jamais);
      const lignes = c.querySelectorAll('[data-etat-suivi]');
      expect(lignes).toHaveLength(1);
      expect(lignes[0]!.getAttribute('data-etat-suivi')).toBe(etat);
      expect(lignes[0]!.querySelector('p')!.textContent).toBe(COPY[mots]);
    },
  );

  it('chaque mot rendu du bloc, dans chacun de ses etats, est sous la version des mots de Tes choix, dans l ordre de l ecran', () => {
    const etats: [boolean, boolean, boolean][] = [
      [false, false, false],
      [true, true, false],
      [false, true, true],
      [true, false, false],
    ];
    for (const [revisionsArretees, suiviRefuse, jamais] of etats) {
      const c = serveur(revisionsArretees, suiviRefuse, jamais);
      const { lus, hors } = motsSousLaVersion(
        c.querySelector('section.fx-choix')!,
        MOTS_DU_SUIVI['tes-choix'].cles,
      );
      expect(hors, `${revisionsArretees} ${suiviRefuse} ${jamais}`).toEqual([]);
      expect(lus[0]).toBe('choix.titre');
      expect(lus.length).toBeGreaterThanOrEqual(5);
      document.body.innerHTML = '';
    }
  });

  it('jamais sur l ecran d accord des testeurs', () => {
    expect(readFileSync(ACCORD, 'utf8')).not.toMatch(/tes-choix|TesChoix/);
  });
});
