import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/db', () => ({ db: {} }));

import { normalizeEmail as normaliserDeLaListe } from '@/lib/email/suppression';

import { normalizeEmail } from './preavis-2-rule';

/**
 * T7 (B3): the address normalization that the formation's gate and the numbers command import from this pure module
 * is the suppression list's own (`suppression.ts`, server-only, which a script cannot load), so an address is always
 * looked up the way the list stored it. Pinned on ten fictive addresses: case, spaces, empty.
 */
const NBSP = String.fromCharCode(0xa0);
const TAB = String.fromCharCode(9);
const LF = String.fromCharCode(10);
const ADRESSES = [
  'Membre@Exemple.invalid',
  '  membre@exemple.invalid  ',
  'MEMBRE@EXEMPLE.INVALID' + LF,
  TAB + 'Prenom.Nom+essai@Example.com',
  '',
  '   ',
  NBSP + 'membre@exemple.invalid' + NBSP,
  'ÉLÈVE@EXEMPLE.INVALID',
  'deja.vu@example.org',
  'A@B.C',
];

describe('normalizeEmail du module pur (T7)', () => {
  it('rend la meme adresse que normalizeEmail de la liste de suppression, sur dix adresses', () => {
    expect(ADRESSES).toHaveLength(10);
    for (const a of ADRESSES) {
      expect(normalizeEmail(a), JSON.stringify(a)).toBe(normaliserDeLaListe(a));
    }
  });

  it('la casse et les espaces tombent, le vide reste vide', () => {
    expect(normalizeEmail('  Membre@Exemple.invalid ')).toBe('membre@exemple.invalid');
    expect(normalizeEmail('   ')).toBe('');
  });
});

/**
 * R2: the same parity on a generated corpus, deterministic (fixed lists combined, no randomness): at least
 * 300 distinct fictive addresses in twelve named classes, none empty. `suppression.ts` stays as it is (a deliberate choice:
 * the shared files the formation touches do not grow), so this corpus is what holds the two copies equal.
 */
const CR = String.fromCharCode(13);
/** Space, tab, line feed, carriage return, no-break space. */
const BLANCS = [' ', TAB, LF, CR, NBSP];
const LOCAUX = ['membre', 'testeur', 'adresse', 'membre.test', 'testeur-2026'];
const DOMAINES = ['example.invalid', 'exemple.invalid'];
/** Every local part on every fictive domain, as `f(local, domaine)` spells it. */
const croiser = (locaux: string[], f: (l: string, d: string) => string[]) =>
  locaux.flatMap((l) => DOMAINES.flatMap((d) => f(l, d)));
const nfd = (a: string) => a.normalize('NFD');
const horsAscii = (s: string) => [...s].some((c) => c.charCodeAt(0) > 127);
const SIMPLES = croiser(LOCAUX, (l, d) => [`${l}@${d}`]);

const enDents = (a: string) =>
  [...a].map((c, i) => (i % 2 === 0 ? c.toUpperCase() : c.toLowerCase())).join('');
const capitale = (p: string) => p.charAt(0).toUpperCase() + p.slice(1);
const capitales = (a: string) => a.split('@').map(capitale).join('@');
const CASSE = SIMPLES.flatMap((a) => [a.toUpperCase(), capitales(a), enDents(a)]);

const entoure = (a: string, b: string) => [b + a, a + b, b + a + b, b + b + a + b + b];
const AUTOUR = SIMPLES.flatMap((a) => BLANCS.flatMap((b) => entoure(a, b)));
/** Vertical tab, form feed, em space, line separator, ideographic space, byte order mark: `trim()` drops them too. */
const AUTRES_BLANCS = [...String.fromCharCode(0x0b, 0x0c, 0x2003, 0x2028, 0x3000, 0xfeff)];
const AUTOUR_UNICODE = SIMPLES.flatMap((a) => AUTRES_BLANCS.flatMap((b) => entoure(a, b)));

const dedans = (l: string, d: string, b: string) => [`${l}${b}@${d}`, `${l}@${b}${d}`];
const INTERIEUR = croiser(LOCAUX, (l, d) => BLANCS.flatMap((b) => dedans(l, d, b)));

const ETIQUETTES = ['+essai', '+lot-b3', '+', '+PLUS+deux'];
const PLUS = croiser(LOCAUX, (l, d) => ETIQUETTES.map((p) => `${l}${p}@${d}`));

const LOCAUX_POINTS = [
  'm.e.m.b.r.e',
  '.membre',
  'membre.',
  'membre..test',
  'testeur.adresse.membre',
];
const POINTS = [
  ...croiser(LOCAUX_POINTS, (l, d) => [`${l}@${d}`, `${l}@${d}`.toUpperCase()]),
  // A final dot after the domain (`example.invalid.`).
  ...croiser(['membre'], (l, d) => [`${l}@${d}.`, `${l}@${d}.`.toUpperCase()]),
];

/** The zero width space, which `trim()` keeps: in the local part, at its start, inside and at its end. */
const ZWSP = String.fromCharCode(0x200b);
const INVISIBLES = croiser(LOCAUX, (l, d) => [
  `${ZWSP}${l}@${d}`,
  `${l.slice(0, 3)}${ZWSP}${l.slice(3)}@${d}`,
  `${l}${ZWSP}@${d}`,
]);

const MOTS_LATINS = ['élève', 'adressé', 'ÉLÈVE', 'façade', 'über', 'ñandú', 'naïve', 'œuvre'];
const MOTS_AUTRES = ['μέλος', 'ΜΈΛΟΣ', 'ёлка', 'тест', '测试', 'テスト'];
const MOTS = [...MOTS_LATINS, ...MOTS_AUTRES].map((m) => m.normalize('NFC'));
const COMPOSEE = croiser(MOTS, (m, d) => [`${m}@${d}`, `membre.${m}@${d}`]);
const DECOMPOSEE = COMPOSEE.map(nfd).filter((a) => a !== a.normalize('NFC'));

const SOUS_DOMAINES = ['école', 'ÉCOLE', 'δοκιμή', 'тест', '测试'].map((s) => s.normalize('NFC'));
const sousDomaine = (l: string, d: string) => SOUS_DOMAINES.map((s) => `${l}@${s}.${d}`);
const DOMAINE = croiser(['membre', 'testeur'], sousDomaine).flatMap((a) => [a, nfd(a)]);

const PAIRES = BLANCS.flatMap((b) => BLANCS.map((c) => b + c));
const VIDES = ['', ...BLANCS, ...PAIRES, ...BLANCS.map((b) => b.repeat(3))];

const LONGUEURS = [64, 65, 254, 320, 1000, 5000];
const local = (n: number) => 'membre'.repeat(Math.ceil(n / 6)).slice(0, n);
const LONGUES = LONGUEURS.flatMap((n) => DOMAINES.map((d) => `${local(n)}@${d}`));
const TRES_LONGUE = LONGUES.flatMap((a) => [a, a.toUpperCase(), ' ' + NBSP + a + TAB]);

const CLASSES: Array<[string, string[]]> = [
  ['casse', CASSE],
  ['blancs autour', AUTOUR],
  ['autres blancs Unicode', AUTOUR_UNICODE],
  ['blancs a l interieur', INTERIEUR],
  ['etiquettes plus', PLUS],
  ['points', POINTS],
  ['invisibles', INVISIBLES],
  ['hors ASCII composee', COMPOSEE],
  ['hors ASCII decomposee', DECOMPOSEE],
  ['domaine hors ASCII', DOMAINE],
  ['vide et blancs seuls', VIDES],
  ['tres longue', TRES_LONGUE],
];
const CORPUS = CLASSES.flatMap(([, a]) => a);
const FICTIVE = /@.*ex[ae]mple\.invalid\.?$/su;

describe('normalizeEmail du module pur, corpus genere (R2)', () => {
  it('le corpus compte au moins 300 adresses distinctes, fictives, en classes nommees dont aucune vide', () => {
    const distinctes = new Set(CORPUS).size;
    const parClasse = CLASSES.map(([nom, a]) => `${nom} ${a.length}`).join(', ');
    console.info(`R2 : ${CORPUS.length} adresses, ${distinctes} distinctes ; ${parClasse}`);
    expect(distinctes).toBeGreaterThanOrEqual(300);
    for (const [nom, adresses] of CLASSES) expect(adresses.length, nom).toBeGreaterThan(0);
    for (const [nom, adresses] of CLASSES.filter(([n]) => n !== 'vide et blancs seuls')) {
      for (const a of adresses) {
        expect(FICTIVE.test(a.trim().toLowerCase()), `${nom} ${JSON.stringify(a)}`).toBe(true);
      }
    }
    // Each class holds what its name says, so a fault on it has something to turn red.
    for (const a of CASSE) expect(a, a).not.toBe(a.toLowerCase());
    for (const a of AUTOUR) expect(a, JSON.stringify(a)).not.toBe(a.trim());
    for (const a of AUTOUR_UNICODE) expect(a, JSON.stringify(a)).not.toBe(a.trim());
    for (const a of INVISIBLES) expect(a.trim(), JSON.stringify(a)).toContain(ZWSP);
    expect(POINTS.filter((a) => a.endsWith('.'))).toHaveLength(4);
    for (const a of INTERIEUR) expect(a.trim(), JSON.stringify(a)).toMatch(/\s/u);
    for (const a of PLUS) expect(a).toContain('+');
    for (const a of COMPOSEE) expect(horsAscii(a) && a === a.normalize('NFC'), a).toBe(true);
    for (const a of DECOMPOSEE) expect(a, a).not.toBe(a.normalize('NFC'));
    for (const a of DOMAINE) expect(horsAscii(a.slice(a.indexOf('@'))), a).toBe(true);
    for (const a of VIDES) expect(a.trim(), JSON.stringify(a)).toBe('');
    for (const a of TRES_LONGUE) expect(a.trim().indexOf('@')).toBeGreaterThanOrEqual(64);
  });

  it.each(CLASSES)(
    'classe %s : chaque adresse rend celle de normalizeEmail de la liste de suppression',
    (nom, adresses) => {
      expect(adresses.length, nom).toBeGreaterThan(0);
      for (const a of adresses) {
        expect(normalizeEmail(a), `${nom} ${JSON.stringify(a)}`).toBe(normaliserDeLaListe(a));
      }
    },
  );
});
