/**
 * V4-A7: the axe spec of the formation (tests/e2e/pedagogie-a11y.spec.ts) runs only in the real browser. This reads its
 * text, so a screen dropped from it, a tag lost, a summary no longer written or an admin in place of a member turns red
 * on the bench, before the browser runs ; and it runs its pure parts (tests/e2e/pedagogie-a11y-aide.ts): the rows of a
 * member in the order the app writes them, the lines of the summary, its folders. The spec's own last test holds the
 * same list of screens to the scans really made.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { CLE_ENTREE, cleEtape } from '@/lib/pedagogie/evenements';

import {
  DOSSIER_A11Y,
  MODULE_A11Y,
  SANS_COURS,
  contrastesNonTranches,
  couleurHexLongue,
  coursServi,
  dossiersDuResume,
  evenementsJusquAuTest,
  lignesDuResume,
  scansAttendus,
} from '../../../tests/e2e/pedagogie-a11y-aide';

const SPEC = readFileSync(
  path.join(import.meta.dirname, '..', '..', '..', 'tests', 'e2e', 'pedagogie-a11y.spec.ts'),
  'utf8',
);
/** The code alone: a screen kept only in a comment is not scanned. */
const CODE = SPEC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('la spec axe de la formation', () => {
  it('scanne les ecrans demandes et ceux du membre qui refuse, chacun par un appel, en etiquettes WCAG 2.2 AA, et ecrit son resume', () => {
    const ecrans = /const ECRANS = \[([^\]]*)\] as const;/.exec(CODE)?.[1] ?? '';
    expect(ecrans.match(/'[a-z-]+'/g)).toEqual([
      "'entree'",
      "'avant-de-commencer'",
      "'module'",
      "'carte'",
      "'fin'",
      "'module-refus'",
      "'carte-refus'",
    ]);
    const appels = [
      ...CODE.matchAll(/await scanner\(page, testInfo, '([a-z-]+)', ([^)]+)\);/g),
    ].map((m) => [m[1], m[2]]);
    expect(appels).toEqual([
      ['entree', "'/formation'"],
      ['avant-de-commencer', "'/formation/avant-de-commencer'"],
      ['module', "'/formation'"],
      ['carte', 'carte'],
      ['fin', 'FIN'],
      ['module-refus', "'/formation'"],
      ['carte-refus', 'carte'],
    ]);
    expect(MODULE_A11Y).toBe('independance-education');
    expect(CODE).toMatch(/const MODULE = MODULE_A11Y;/);
    expect(CODE).toMatch(/const FIN = `\/formation\/fin\/\$\{MODULE\}`;/);
    expect(CODE).toMatch(/new AxeBuilder\(\{ page \}\)\.withTags\(WCAG_TAGS\)\.analyze\(\)/);
    expect(/const WCAG_TAGS = \[([^\]]*)\]/.exec(CODE)?.[1]).toContain("'wcag22aa'");
    // A readable result: per screen and theme, the lines of the summary, appended in each of its folders.
    expect(CODE).toMatch(
      /const lignes = lignesDuResume\(ecran, theme\.nom, adresse, violations, nonTranches\);/,
    );
    expect(CODE).toMatch(/await appendFile\(resumeDe\(dossier, testInfo\), /);
    expect(CODE).toMatch(/const nonTranches = contrastesNonTranches\(results\.incomplete\);/);
    // A member, never an admin: the formation opens to him through its switch, as the bench lays it.
    expect(CODE).not.toMatch(/seedAdminUser/);
  });

  it('ecrit le choix du suivi avant l entree, comme l app : accepte pour le membre au test, refuse pour le troisieme', () => {
    for (const refuse of [false, true]) {
      const debut = Date.parse('2026-11-29T10:00:00.000Z');
      const evenements = evenementsJusquAuTest(refuse, debut);
      expect(evenements.map((e) => [e.kind, 'unitKey' in e ? e.unitKey : null])).toEqual([
        ['preference_modifiee', null],
        ['unite_deverrouillee', CLE_ENTREE],
        ...(['video', 'carte', 'auto-evaluation', 'question-libre'] as const).map((t) => [
          'unite_completee',
          cleEtape(MODULE_A11Y, t),
        ]),
      ]);
      expect(evenements[0]!.payload).toEqual({ champ: 'refusSuivi', valeur: refuse });
      // His choice comes first in time too: the app reads his history in the order it happened.
      const instants = evenements.map((e) => Date.parse(e.occurredAt));
      expect(instants[0]).toBe(debut);
      expect(instants.every((t, i) => i === 0 || t > instants[i - 1]!)).toBe(true);
      expect(new Set(evenements.map((e) => e.eventKey)).size).toBe(evenements.length);
    }
    // The spec writes his choice and his state in one transaction, accepted for one member and refused for the third.
    expect(CODE).toMatch(
      /db\.formationPreference\.upsert\(\{\s*where: \{ userId \},\s*create: \{ userId, suiviRefuse \},/,
    );
    expect(CODE).toMatch(/await jusquAuTest\(auTest\.id, false\);/);
    expect(CODE).toMatch(/await jusquAuTest\(refus\.id, true\);/);
    expect(CODE).toMatch(/loginAs\(page, request, refus\.email, REFUS\.password\)/);
  });

  it('le resume compte les violations et les contrastes qu axe n a pas tranches, chacun nomme', () => {
    const incomplets = [
      { id: 'color-contrast', nodes: [{ target: ['.fx-a'] }, { target: ['.fx-b'] }] },
      { id: 'aria-valid-attr-value', nodes: [{ target: ['.fx-c'] }] },
    ];
    expect(contrastesNonTranches(incomplets)).toEqual(['.fx-a', '.fx-b']);
    const violation = {
      id: 'target-size',
      impact: 'serious',
      help: 'aide',
      nodes: 2,
      dansFormation: 1,
      sampleTarget: '.fx-d',
    };
    expect(lignesDuResume('carte', 'dark', '/x', [violation], ['.fx-a', '.fx-b'])).toEqual([
      'carte (dark) /x : 1 violation(s) ; 2 contraste(s) non tranche(s) par axe',
      '  - serious target-size : 2 noeud(s), dont 1 dans la formation ; aide ; ex. .fx-d',
      '  ? color-contrast non tranche : .fx-a',
      '  ? color-contrast non tranche : .fx-b',
    ]);
    expect(lignesDuResume('fin', 'light', '/y', [], [])).toEqual([
      'fin (light) /y : 0 violation(s) ; 0 contraste(s) non tranche(s) par axe',
    ]);
  });

  it('ecrit son resume dans test-results/a11y et, quand BP_JR le nomme, dans ce dossier aussi', () => {
    expect(DOSSIER_A11Y).toBe(path.join('test-results', 'a11y'));
    expect(dossiersDuResume({})).toEqual([DOSSIER_A11Y]);
    expect(dossiersDuResume({ BP_JR: '  ' })).toEqual([DOSSIER_A11Y]);
    expect(dossiersDuResume({ BP_JR: '/srv/jr/run-1' })).toEqual([DOSSIER_A11Y, '/srv/jr/run-1']);
    expect(CODE).toMatch(/const DOSSIERS_RESUME = dossiersDuResume\(process\.env\);/);
  });

  it('rejoue son groupe entier apres un echec et referme l interrupteur par le coeur de l app', () => {
    // A retry starts a new worker: in series, the whole group replays, so the summary and the last test hold.
    expect(CODE).toMatch(/test\.describe\.configure\(\{ mode: 'serial' \}\);/);
    // Opened by the app's decision core and closed by it: each opening of the audit log has its closing.
    expect(CODE).toMatch(/runFormationOuverture\(\['ouvrir-a-tous', '--confirmer'\], DEPS\)/);
    expect(CODE).toMatch(
      /test\.afterAll\(async \(\) => \{\s*if \(interrupteurPoseIci\) \{\s*const code = await runFormationOuverture\(\['fermer', '--confirmer'\], DEPS\);/,
    );
    expect(CODE).not.toMatch(/formationReglage\.delete/);
  });

  it('compare des couleurs, pas des textes : le noir minifie (#000) est le noir du theme', () => {
    expect(couleurHexLongue('#000')).toBe('#000000');
    expect(couleurHexLongue(' #000000 ')).toBe('#000000');
    expect(couleurHexLongue('#F5F5F7')).toBe('#f5f5f7');
    expect(couleurHexLongue('#0008')).toBe('#00000088');
    for (const autre of ['#00000', '#0000000', 'black', 'rgb(0, 0, 0)', '', '#ggg'])
      expect(couleurHexLongue(autre), autre).toBeNull();
    expect(CODE).toMatch(/couleurHexLongue\(sol\)/);
    expect(CODE).toMatch(/couleurHexLongue\(theme\.sol\)/);
    expect(CODE).not.toMatch(/\.toBe\(theme\.sol\)/);
  });

  it('sans aucune carte servie, saute les deux membres a carte avec sa raison, jamais sous le vrai navigateur', () => {
    expect(coursServi(3, {})).toBe(true);
    expect(coursServi(1, { BP_JR: '/srv/jr/run-1' })).toBe(true);
    expect(coursServi(0, {})).toBe(false);
    expect(coursServi(0, { BP_JR: '  ' })).toBe(false);
    expect(() => coursServi(0, { BP_JR: '/srv/jr/run-1' })).toThrow(SANS_COURS);
    const ecrans = [
      'entree',
      'avant-de-commencer',
      'module',
      'carte',
      'fin',
      'module-refus',
      'carte-refus',
    ];
    expect(scansAttendus(ecrans, ['dark', 'light'], false)).toEqual([
      'avant-de-commencer dark',
      'avant-de-commencer light',
      'entree dark',
      'entree light',
    ]);
    expect(scansAttendus(ecrans, ['dark', 'light'], true)).toEqual(
      ecrans.flatMap((e) => [`${e} dark`, `${e} light`]).sort(),
    );
    // In the spec: the cards counted as the app reads them, each skip with its reason, the last test held to that list.
    expect(CODE).toMatch(/where: \{ moduleId: MODULE, family: 'carte', retiredAt: null \}/);
    expect(CODE.match(/test\.skip\(!cours, SANS_COURS\);/g)).toHaveLength(2);
    expect(CODE).toMatch(/cours = coursServi\(/);
    expect(CODE).toMatch(/scansAttendus\(\s*ECRANS,/);
  });
});
