import { Play } from 'lucide-react';
import { describe, expect, it } from 'vitest';

import { barreDuBas, BOTTOM_NAV, isNavItemActive, NAV_GROUPS, type NavItem } from './nav-items';

/** The tab as the AppShell builds it: href and label from the server (formationDeLaCoque), its icon here. */
const ONGLET: NavItem = { href: '/formation', label: 'Formation', icon: Play };

/**
 * Phase 06, decision 3 (product decision: centered and raised) : with the
 * formation, the bar keeps five places (four links + Menu), the formation in the MIDDLE, Progression
 * out of the bar but still in the Menu ; without it, the bar of every member is unchanged.
 */
describe('barreDuBas', () => {
  it('sans la formation, la barre est celle d aujourd hui, a l identique', () => {
    expect(barreDuBas(null)).toBe(BOTTOM_NAV);
    expect(barreDuBas(null).map((i) => i.href)).toEqual([
      '/dashboard',
      '/checkin',
      '/journal',
      '/progression',
    ]);
  });

  it('avec la formation : quatre liens, la formation au milieu de la barre a cinq places', () => {
    const barre = barreDuBas(ONGLET).map((i) => i.href);
    expect(barre).toEqual(['/dashboard', '/checkin', '/formation', '/journal']);
    // Menu is the fifth place, rendered by the AppShell: index 2 of 5 is the centre.
    expect(barre.indexOf(ONGLET.href)).toBe(2);
  });

  it('Progression quitte la barre mais reste dans le Menu', () => {
    expect(barreDuBas(ONGLET).some((i) => i.href === '/progression')).toBe(false);
    expect(NAV_GROUPS.flatMap((g) => g.items).some((i) => i.href === '/progression')).toBe(true);
  });

  it('la formation s allume sur ses sous-pages', () => {
    expect(isNavItemActive('/formation', '/formation')).toBe(true);
    expect(isNavItemActive('/formation/independance-education', '/formation')).toBe(true);
    expect(isNavItemActive('/formations', '/formation')).toBe(false);
  });
});

/**
 * F7 Layer 2 — `/checkin/history` is a nav sibling of `/checkin`, so the active
 * logic must pick the MOST SPECIFIC item (no double-highlight) while keeping the
 * parent lit on sub-routes that are NOT nav items (the wizards).
 */
describe('isNavItemActive', () => {
  it('lights the exact match', () => {
    expect(isNavItemActive('/checkin', '/checkin')).toBe(true);
    expect(isNavItemActive('/checkin/history', '/checkin/history')).toBe(true);
  });

  it('keeps the parent active on a sub-route that is NOT a nav item (wizards)', () => {
    expect(isNavItemActive('/checkin/morning', '/checkin')).toBe(true);
    expect(isNavItemActive('/checkin/evening', '/checkin')).toBe(true);
  });

  it('does NOT light the parent when a deeper nav item matches (most-specific wins)', () => {
    // The core F7 fix: on /checkin/history only ONE item lights up.
    expect(isNavItemActive('/checkin/history', '/checkin')).toBe(false);
    expect(isNavItemActive('/checkin/history', '/checkin/history')).toBe(true);
  });

  it('keeps /dashboard exact-only (never lit on deep routes)', () => {
    expect(isNavItemActive('/dashboard', '/dashboard')).toBe(true);
    expect(isNavItemActive('/checkin', '/dashboard')).toBe(false);
    expect(isNavItemActive('/dashboard/x', '/dashboard')).toBe(false);
  });

  it('requires a segment boundary (no substring false positive)', () => {
    expect(isNavItemActive('/tracking', '/track')).toBe(false);
    expect(isNavItemActive('/track/habits', '/track')).toBe(true);
  });

  it('keeps a parent active on a detail sub-route with no deeper nav item', () => {
    // /admin/members/[id] is not itself a nav item → /admin/members stays lit.
    expect(isNavItemActive('/admin/members/abc123', '/admin/members')).toBe(true);
  });
});

/**
 * 2026-07-07 audit — /admin/a-traiter (triage queue) and /admin/invite (member
 * invitation) are real, shipped admin surfaces that were reachable ONLY via the
 * /admin hub, never from the sidebar/drawer/⌘K. Guard against that class of
 * wayfinding drift: every admin operating surface must live in the Admin group.
 */
describe('NAV_GROUPS admin coverage', () => {
  it('exposes every admin operating surface in the Admin group (no orphan surfaces)', () => {
    const adminGroup = NAV_GROUPS.find((g) => g.admin);
    const hrefs = adminGroup?.items.map((i) => i.href) ?? [];
    for (const href of [
      '/admin/members',
      '/admin/a-traiter',
      '/admin/access-requests',
      '/admin/invite',
      '/admin/cards',
      '/admin/reunions',
      '/admin/seances',
      '/admin/reports',
      '/admin/health',
      '/admin/system',
    ]) {
      expect(hrefs).toContain(href);
    }
  });

  it('marks every Admin group item admin-only (never leaks to members)', () => {
    const adminGroup = NAV_GROUPS.find((g) => g.admin);
    expect(adminGroup?.items.every((i) => i.admin === true)).toBe(true);
  });
});
