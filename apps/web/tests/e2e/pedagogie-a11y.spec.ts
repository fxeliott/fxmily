/**
 * V4-A7 (« lisible pour tous », WCAG 2.2 AA): axe-core over the screens of the formation, for a MEMBER signed in, in
 * both themes. The form of a11y-core.spec.ts (its tags, its report mode, one JSON per scan): it MEASURES and writes, per
 * screen and theme, the number of violations and each one named (rule, impact, nodes, how many inside the formation,
 * help, first target), then the contrasts axe left unsettled, in test-results/a11y/pedagogie-resume-<project>.txt and,
 * when the real browser of the course sets BP_JR, in that folder too (it brings it back). Each scan first proves the
 * screen it scans (its address, the formation drawn, the theme's own ground), so a 404, a redirect or a theme not
 * applied can never pass for a page without violations.
 *
 * Data, as the bench's seed lays it (outils seed.ts): the formation opens to a member only through its switch (an admin
 * never reads it, acces-formation.ts), set by the app's own decision core, `runFormationOuverture`, and closed by it
 * after when this spec opened it, so the audit log keeps each opening with its closing. Three members: one new (the
 * entry, « Avant de commencer ») ; one who accepted the tracking and whose module 1 stands at its notion test (the
 * module screen with its step links, the first card, the end of the module) ; one who REFUSED it, at the same point (the
 * module and the first card without any resume). Their rows are written as the app writes them, his choice first
 * (pedagogie-a11y-aide.ts). The group runs in series: a retry replays it whole, so the summary and the last test never
 * read the memory of a worker that died. A base without any served card (GitHub's: the course is private) skips the
 * two members with a card, with its reason, and the last test expects the new member's screens only ; under the real
 * browser, no card is an error.
 */

import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import type { Page, TestInfo } from '@playwright/test';
import { expect, test } from './fixtures';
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
  type Violation,
} from './pedagogie-a11y-aide';

import { db } from '@/lib/db';
import {
  REGLAGE_ID,
  runFormationOuverture,
  writeSwitchOn,
  type OuvertureDeps,
} from '@/lib/pedagogie/ouverture-core';
import { cleanupTestUsers, seedMemberUser, type SeededUser } from '@/test/db-helpers';
import { loginAs } from '@/test/e2e-auth';

const REPORT_ONLY = true;
/** The summary's folders, and one summary per project of the config (Chromium, the iPhone's WebKit). */
const DOSSIERS_RESUME = dossiersDuResume(process.env);
const resumeDe = (dossier: string, testInfo: TestInfo) =>
  path.join(dossier, `pedagogie-resume-${testInfo.project.name}.txt`);
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** The screens scanned. The last test holds this list to the scans really made, in both themes. */
const ECRANS = [
  'entree',
  'avant-de-commencer',
  'module',
  'carte',
  'fin',
  'module-refus',
  'carte-refus',
] as const;
type Ecran = (typeof ECRANS)[number];
/** Each theme and the ground the formation draws in it (formation.css, JETONS-SOMBRE and JETONS-CLAIR). */
const THEMES = [
  { nom: 'dark', sol: '#000000' },
  { nom: 'light', sol: '#f5f5f7' },
] as const;

const MODULE = MODULE_A11Y;
const FIN = `/formation/fin/${MODULE}`;
const NOUVEAU = {
  email: 'a11y.formation.nouveau.e2e.test@fxmily.local',
  password: 'A11yFormNew-2026!',
};
const AU_TEST = {
  email: 'a11y.formation.test.e2e.test@fxmily.local',
  password: 'A11yFormTest-2026!',
};
const REFUS = {
  email: 'a11y.formation.refus.e2e.test@fxmily.local',
  password: 'A11yFormRefus-2026!',
};

/** The switch read and written as scripts/formation-ouverture.ts does it: the same core, the same one writer. */
const DEPS: OuvertureDeps = {
  readReglage: () =>
    db.formationReglage.findUnique({
      where: { id: REGLAGE_ID },
      select: { etat: true, comptesTest: true, comptesTestVus: true, ouverteLe: true },
    }),
  writeSwitch: (next, audit) => db.$transaction((tx) => writeSwitchOn(tx, next, audit)),
  findUsers: (ids) =>
    db.user.findMany({
      where: { id: { in: ids } },
      select: { id: true, role: true, status: true, deletedAt: true },
    }),
  now: () => new Date(),
  // A base of this pass alone, no member reads its privacy page: the opening is not held here.
  relectureAnnoncee: () => true,
  log: (line) => console.log(`[a11y] ${line}`),
};

let nouveau: SeededUser | null = null;
let auTest: SeededUser | null = null;
let refus: SeededUser | null = null;
let interrupteurPoseIci = false;
let enteteEcrite = false;
/** Whether the base serves the course (coursServi), read first by beforeAll. */
let cours = true;
const scannes = new Set<string>();

/**
 * His module 1 at its notion test, his choice of the tracking first: its event and his state in ONE transaction, as
 * `changerPreference` writes them (a refusal erases his traces: he has none), with the entry and the steps after it.
 */
async function jusquAuTest(userId: string, suiviRefuse: boolean): Promise<void> {
  const evenements = evenementsJusquAuTest(suiviRefuse, Date.now() - 60 * 60 * 1000);
  await db.$transaction([
    db.learningEvent.createMany({
      data: evenements.map((e) => ({
        userId,
        eventKey: e.eventKey,
        kind: e.kind,
        unitKey: 'unitKey' in e ? e.unitKey : null,
        payload: e.payload,
        occurredAt: new Date(e.occurredAt),
      })),
    }),
    db.formationPreference.upsert({
      where: { userId },
      create: { userId, suiviRefuse },
      update: { suiviRefuse },
    }),
  ]);
}

/** Opens a screen in one theme and proves it is that screen, drawn, in that theme. */
async function ouvrir(page: Page, adresse: string, theme: (typeof THEMES)[number]): Promise<void> {
  await page.emulateMedia({ colorScheme: theme.nom });
  await page.evaluate((t) => {
    try {
      localStorage.setItem('theme', t);
    } catch {
      /* the check of the ground below says it */
    }
  }, theme.nom);
  const reponse = await page.goto(adresse);
  await page.waitForLoadState('networkidle');
  expect(reponse?.status(), `${adresse} : statut`).toBeLessThan(400);
  expect(new URL(page.url()).pathname, `${adresse} : aucune redirection`).toBe(adresse);
  await expect(page.locator('[data-formation]').first()).toBeVisible();
  const sol = await page.evaluate(() =>
    getComputedStyle(document.querySelector('[data-formation]')!)
      .getPropertyValue('--fx-sol')
      .trim()
      .toLowerCase(),
  );
  // Colors, never texts: a minified build writes `#000` for `#000000`.
  expect(couleurHexLongue(sol), `${adresse} : le sol du theme ${theme.nom} (lu « ${sol} »)`).toBe(
    couleurHexLongue(theme.sol),
  );
}

async function scanner(
  page: Page,
  testInfo: TestInfo,
  ecran: Ecran,
  adresse: string,
): Promise<void> {
  for (const theme of THEMES) {
    await ouvrir(page, adresse, theme);
    const label = `pedagogie-${testInfo.project.name}-${ecran}-${theme.nom}`;
    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    const violations: Violation[] = [];
    for (const v of results.violations) {
      const cibles = v.nodes.map((n) => String(n.target?.[0] ?? ''));
      const dansFormation = await page.evaluate(
        (sels) =>
          sels.filter((s) => {
            try {
              return Boolean(s && document.querySelector(s)?.closest('[data-formation]'));
            } catch {
              return false;
            }
          }).length,
        cibles,
      );
      violations.push({
        id: v.id,
        impact: v.impact ?? 'unknown',
        help: v.help,
        nodes: v.nodes.length,
        dansFormation,
        sampleTarget: cibles[0] ?? '',
      });
    }
    const nonTranches = contrastesNonTranches(results.incomplete);
    await mkdir(DOSSIER_A11Y, { recursive: true });
    await writeFile(
      path.join(DOSSIER_A11Y, `${label}.json`),
      JSON.stringify(
        {
          label,
          url: page.url(),
          violations: results.violations,
          incomplete: results.incomplete.filter((r) => r.id === 'color-contrast'),
        },
        null,
        2,
      ),
    );
    const lignes = lignesDuResume(ecran, theme.nom, adresse, violations, nonTranches);
    for (const dossier of DOSSIERS_RESUME) {
      await mkdir(dossier, { recursive: true });
      if (!enteteEcrite)
        await writeFile(
          resumeDe(dossier, testInfo),
          `axe ${WCAG_TAGS.join(', ')} ; formation, module 1, membre connecte ; ${testInfo.project.name}\n`,
        );
      await appendFile(resumeDe(dossier, testInfo), `${lignes.join('\n')}\n`);
    }
    enteteEcrite = true;
    console.log(`[a11y] ${lignes.join('\n[a11y] ')}`);
    for (const v of violations)
      testInfo.annotations.push({
        type: 'a11y-violation',
        description: `[${label}] ${v.impact}: ${v.id} (${v.nodes} node(s), ${v.dansFormation} in the formation) - ${v.help} - e.g. ${v.sampleTarget}`,
      });
    scannes.add(`${ecran} ${theme.nom}`);
    if (!REPORT_ONLY)
      expect(violations, `${label} must have zero WCAG A/AA violations`).toEqual([]);
  }
}

/** The step of the cards is done: its link, in the sheet of the module, leads to the first card, to read again (L4B). */
async function premiereCarte(page: Page): Promise<string> {
  await page.locator('[popovertarget="feuille-module"]').first().click();
  const lien = page.locator(`a.fx-etape-lien[href^="/formation/${MODULE}/"]`).first();
  await expect(lien).toBeVisible();
  const carte = (await lien.getAttribute('href')) ?? '';
  expect(carte).toMatch(new RegExp(`^/formation/${MODULE}/[a-z0-9-]+$`));
  return carte;
}

test.describe('a11y de la formation, module 1, membre connecte (axe-core, report mode)', () => {
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    // The served cards of module 1, as the app reads them (lecons.ts) ; none under the real browser is an error.
    cours = coursServi(
      await db.formationContenu.count({
        where: { moduleId: MODULE, family: 'carte', retiredAt: null },
      }),
      process.env,
    );
    await cleanupTestUsers();
    nouveau = await seedMemberUser({ ...NOUVEAU, firstName: 'A11y', lastName: 'Nouveau' });
    auTest = await seedMemberUser({ ...AU_TEST, firstName: 'A11y', lastName: 'Test' });
    refus = await seedMemberUser({ ...REFUS, firstName: 'A11y', lastName: 'Refus' });
    await jusquAuTest(auTest.id, false);
    await jusquAuTest(refus.id, true);
    const lu = await DEPS.readReglage();
    if (lu?.etat === 'test')
      throw new Error('interrupteur pose a « test » : un membre n entre pas, base non preparee');
    if (lu?.etat !== 'tous') {
      const code = await runFormationOuverture(['ouvrir-a-tous', '--confirmer'], DEPS);
      if (code !== 0) throw new Error(`ouverture a tous refusee (code ${code})`);
      interrupteurPoseIci = true;
    }
  });

  test.afterAll(async () => {
    if (interrupteurPoseIci) {
      const code = await runFormationOuverture(['fermer', '--confirmer'], DEPS);
      if (code !== 0) throw new Error(`fermeture refusee (code ${code})`);
    }
    interrupteurPoseIci = false;
    await cleanupTestUsers();
    nouveau = null;
    auTest = null;
    refus = null;
  });

  test('un membre nouveau : l entree et Avant de commencer', async ({
    page,
    request,
  }, testInfo) => {
    if (!nouveau) throw new Error('seed missing - beforeAll did not run');
    await page.goto('/login');
    await loginAs(page, request, nouveau.email, NOUVEAU.password);
    await scanner(page, testInfo, 'entree', '/formation');
    await scanner(page, testInfo, 'avant-de-commencer', '/formation/avant-de-commencer');
  });

  test('un membre au test du module 1 : le module, la premiere carte, la fin du module', async ({
    page,
    request,
  }, testInfo) => {
    test.skip(!cours, SANS_COURS);
    if (!auTest) throw new Error('seed missing - beforeAll did not run');
    await page.goto('/login');
    await loginAs(page, request, auTest.email, AU_TEST.password);
    await scanner(page, testInfo, 'module', '/formation');
    const carte = await premiereCarte(page);
    await scanner(page, testInfo, 'carte', carte);
    await scanner(page, testInfo, 'fin', FIN);
  });

  test('un membre qui refuse le suivi : le module et la premiere carte, sans reprise', async ({
    page,
    request,
  }, testInfo) => {
    test.skip(!cours, SANS_COURS);
    if (!refus) throw new Error('seed missing - beforeAll did not run');
    await page.goto('/login');
    await loginAs(page, request, refus.email, REFUS.password);
    await scanner(page, testInfo, 'module-refus', '/formation');
    const carte = await premiereCarte(page);
    await scanner(page, testInfo, 'carte-refus', carte);
  });

  test('chaque ecran prevu a ete scanne dans les deux themes', () => {
    const attendus = scansAttendus(
      ECRANS,
      THEMES.map((t) => t.nom),
      cours,
    );
    expect([...scannes].sort()).toEqual(attendus);
  });
});
