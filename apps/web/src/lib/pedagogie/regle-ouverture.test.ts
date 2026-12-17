import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  faitsNecessaires,
  regleOuverture,
  STATUTS_ADMIS,
  type FaitsDuMembre,
  type ReglageOuverture,
} from './regle-ouverture';

/**
 * The whole table of the opening rule, without the 14-day notice: no proof, no date, no clock. Fictive accounts and
 * dates only. The trap of the change: in `tous` the gate reads no fact (`faits` is null), so `tous` must be decided
 * before the line that closes on absent facts, or everyone is closed.
 */

const MEMBRE = { userId: 'usr_fictif_1000000001', admin: false };
const TESTEUR = { userId: 'usr_fictif_1000000002', admin: false };
const ADMIN = { userId: 'usr_fictif_1000000003', admin: true };
const OUVERTE = new Date('2026-01-02T09:00:00.000Z');

const reglage = (
  etat: ReglageOuverture['etat'],
  ouverteLe: Date | null = null,
): ReglageOuverture => ({
  etat,
  comptesTest: [TESTEUR.userId],
  ouverteLe,
});
const faits = (f: Partial<FaitsDuMembre> = {}): FaitsDuMembre => ({
  accord: false,
  aCommence: false,
  ...f,
});
const juger = (r: ReglageOuverture | null, f: FaitsDuMembre | null, compte = MEMBRE) =>
  regleOuverture(compte, r, f);

describe('les trois etats, admin, compte de test, membre', () => {
  it('un admin actif entre dans chaque etat, meme sans reglage ni faits', () => {
    for (const r of [null, reglage('fermee'), reglage('test'), reglage('tous', OUVERTE)])
      expect(juger(r, null, ADMIN)).toEqual({ statut: 'permis' });
  });

  it('sans ligne de reglage, tout membre est ferme, faits presents ou non', () => {
    expect(juger(null, faits(), MEMBRE)).toEqual({ statut: 'ferme' });
    expect(juger(null, null, MEMBRE)).toEqual({ statut: 'ferme' });
  });

  it('tous, membre actif sans aucun fait (faits null) : permis, ouverte_le pose ou non', () => {
    expect(juger(reglage('tous', OUVERTE), null)).toEqual({ statut: 'permis' });
    expect(juger(reglage('tous'), null)).toEqual({ statut: 'permis' });
  });

  it('tous, faits presents : permis, quels qu ils soient', () => {
    for (const f of [faits(), faits({ aCommence: true }), faits({ accord: true })])
      expect(juger(reglage('tous', OUVERTE), f)).toEqual({ statut: 'permis' });
  });

  it('tous : le compte de test entre aussi, sans son accord', () => {
    expect(juger(reglage('tous', OUVERTE), null, TESTEUR)).toEqual({ statut: 'permis' });
    expect(juger(reglage('tous', OUVERTE), faits(), TESTEUR)).toEqual({ statut: 'permis' });
  });

  it('fermee jamais ouverte : ferme sans marque, pour le membre et pour le compte de test, accord compris', () => {
    expect(juger(reglage('fermee'), faits())).toEqual({ statut: 'ferme' });
    expect(juger(reglage('fermee'), faits({ aCommence: true }))).toEqual({ statut: 'ferme' });
    expect(juger(reglage('fermee'), faits({ accord: true }), TESTEUR)).toEqual({
      statut: 'ferme',
    });
  });

  it('test : le membre ordinaire reste ferme (test n est pas tous)', () => {
    expect(juger(reglage('test'), faits())).toEqual({ statut: 'ferme' });
    expect(juger(reglage('test'), faits({ accord: true }))).toEqual({ statut: 'ferme' });
  });

  it('test : le compte de la liste sans accord est ferme avec la marque accord', () => {
    expect(juger(reglage('test'), faits(), TESTEUR)).toEqual({
      statut: 'ferme',
      marque: 'accord',
    });
  });

  it('test : le compte de la liste avec son accord entre', () => {
    expect(juger(reglage('test'), faits({ accord: true }), TESTEUR)).toEqual({
      statut: 'permis',
    });
  });

  it('test ou fermee, faits absents (lecture en panne) : ferme sans marque, testeur compris', () => {
    for (const r of [reglage('test'), reglage('fermee'), reglage('fermee', OUVERTE)]) {
      expect(juger(r, null)).toEqual({ statut: 'ferme' });
      expect(juger(r, null, TESTEUR)).toEqual({ statut: 'ferme' });
    }
  });
});

describe('refermer apres l ouverture', () => {
  it('fermee apres une ouverture, membre qui avait commence : ferme avec la marque pause', () => {
    expect(juger(reglage('fermee', OUVERTE), faits({ aCommence: true }))).toEqual({
      statut: 'ferme',
      marque: 'pause',
    });
    expect(juger(reglage('test', OUVERTE), faits({ aCommence: true }))).toEqual({
      statut: 'ferme',
      marque: 'pause',
    });
  });

  it('fermee apres une ouverture, membre qui n avait pas commence : ferme sans marque', () => {
    expect(juger(reglage('fermee', OUVERTE), faits())).toEqual({ statut: 'ferme' });
  });
});

describe('faitsNecessaires : ce que la porte lit, et quand', () => {
  it('faux sans reglage', () => {
    expect(faitsNecessaires(null, MEMBRE.userId)).toBe(false);
  });

  it('faux en tous : plus rien a lire, ouverte_le pose ou non, testeur compris', () => {
    expect(faitsNecessaires(reglage('tous'), MEMBRE.userId)).toBe(false);
    expect(faitsNecessaires(reglage('tous', OUVERTE), MEMBRE.userId)).toBe(false);
    expect(faitsNecessaires(reglage('tous', OUVERTE), TESTEUR.userId)).toBe(false);
  });

  it('vrai apres une ouverture, en fermee comme en test ; faux en fermee jamais ouverte', () => {
    expect(faitsNecessaires(reglage('fermee', OUVERTE), MEMBRE.userId)).toBe(true);
    expect(faitsNecessaires(reglage('test', OUVERTE), MEMBRE.userId)).toBe(true);
    expect(faitsNecessaires(reglage('fermee'), MEMBRE.userId)).toBe(false);
  });

  it('en test jamais ouverte : vrai pour un compte de la liste seulement (Z10)', () => {
    expect(faitsNecessaires(reglage('test'), TESTEUR.userId)).toBe(true);
    expect(faitsNecessaires(reglage('test'), MEMBRE.userId)).toBe(false);
  });
});

describe('les statuts admis', () => {
  it('STATUTS_ADMIS : active seulement, une liste d inclusion', () => {
    expect(STATUTS_ADMIS).toEqual(['active']);
  });
});

// The sweep: the three readers of the rule import nothing of the removed notice, read from disk. The name is written
// in two pieces, as in `sans-preavis-formation.test.ts`, whose sweep of the whole tree must not find this file.
const PREAVIS = 'formation-' + 'notice';
const ICI = path.dirname(fileURLToPath(import.meta.url));
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g;
const chemins = (texte: string) => [...texte.matchAll(IMPORT)].map((m) => m[1]!);

describe('balayage : plus aucun import du preavis', () => {
  it('temoin : le balayage voit un import statique, un import dynamique et un import nu', () => {
    expect(
      chemins(
        [
          `import { a } from '@/lib/email/${PREAVIS}-rule';`,
          `const b = await import('../email/${PREAVIS}-dispatch');`,
          `import 'x/${PREAVIS}';`,
        ].join('\n'),
      ).filter((c) => c.includes(PREAVIS)),
    ).toHaveLength(3);
  });

  it('regle-ouverture.ts, acces-formation.ts et chiffres-core.ts n importent rien dont le chemin nomme le preavis', () => {
    for (const f of ['regle-ouverture.ts', 'acces-formation.ts', 'chiffres-core.ts']) {
      const texte = fs.readFileSync(path.join(ICI, f), 'utf8');
      expect(texte, f).toMatch(/^export /m);
      const lus = chemins(texte);
      expect(
        lus.filter((c) => c.includes(PREAVIS)),
        f,
      ).toEqual([]);
    }
  });

  it('regle-ouverture.ts reste pure : aucun import de lib/email', () => {
    const lus = chemins(fs.readFileSync(path.join(ICI, 'regle-ouverture.ts'), 'utf8'));
    expect(lus.filter((c) => /(^|\/)email\//.test(c))).toEqual([]);
  });
});
