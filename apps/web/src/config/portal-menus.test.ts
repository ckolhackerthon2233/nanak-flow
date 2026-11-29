import { PORTAL_ROLES, type Portal } from '@nanak-flow/shared';
import { describe, expect, it } from 'vitest';
import { PORTAL_MENUS, menuFor, portalFromPath } from './portal-menus';

const portals = Object.keys(PORTAL_ROLES) as Portal[];

describe('PORTAL_MENUS', () => {
  it('gives every portal its own menu, linking only into itself or the scanner', () => {
    for (const portal of portals) {
      const items = PORTAL_MENUS[portal].flatMap((s) => s.items);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect(item.href === '/scan' || item.href.startsWith(`/${portal}`)).toBe(true);
      }
    }
  });

  it('never puts query strings (so no identifiers or PHI) in menu links', () => {
    const hrefs = portals.flatMap((p) => PORTAL_MENUS[p].flatMap((s) => s.items.map((i) => i.href)));
    expect(hrefs.some((h) => h.includes('?'))).toBe(false);
  });

  it('offers the QR scanner in the doctor and pharmacy menus only to roles that can scan', () => {
    for (const portal of ['doctor', 'pharmacy'] as const) {
      const withScan = menuFor(portal, ['patient_qr:scan']).flatMap((s) => s.items);
      expect(withScan.some((i) => i.href === '/scan')).toBe(true);
      const without = menuFor(portal, []).flatMap((s) => s.items);
      expect(without.some((i) => i.href === '/scan')).toBe(false);
    }
  });

  it('lets patients reach their details and QR code', () => {
    const hrefs = menuFor('patient', []).flatMap((s) => s.items.map((i) => i.href));
    expect(hrefs).toEqual(expect.arrayContaining(['/patient#details', '/patient#qr']));
  });
});

describe('portalFromPath', () => {
  it('maps portal paths and ignores everything else', () => {
    expect(portalFromPath('/doctor')).toBe('doctor');
    expect(portalFromPath('/pharmacy/anything')).toBe('pharmacy');
    expect(portalFromPath('/scan')).toBeNull();
    expect(portalFromPath('/')).toBeNull();
    expect(portalFromPath('/constructor')).toBeNull();
  });
});
