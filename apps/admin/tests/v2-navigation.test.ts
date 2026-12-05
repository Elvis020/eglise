import { describe, expect, it } from 'vitest';

import {
  isV2ItemActive,
  v2ComingSoonContent,
  v2MobileWorkspaceLabel,
  v2NavigationGroups,
  v2SectionForPath
} from '../src/lib/v2-navigation';

describe('v2-navigation', () => {
  it('matches exact and prefix active navigation items accurately', () => {
    expect(isV2ItemActive('/people', { exact: true, href: '/people' })).toBe(true);
    expect(isV2ItemActive('/attendance', { exact: true, href: '/people' })).toBe(false);
    expect(isV2ItemActive('/finance/offering', { href: '/finance' })).toBe(true);
    expect(isV2ItemActive('/finance/tithe', { disabled: true, href: '/finance/tithe' })).toBe(
      false
    );
  });

  it('uses canonical navigation paths and provides coming-soon content', () => {
    for (const group of v2NavigationGroups) {
      for (const item of group.items) {
        expect(item.href).toMatch(/^\//);
        expect(item.href).not.toMatch(/^\/home-v2(?:\/|$)/);
      }
    }

    expect(v2ComingSoonContent('/finance/offering').title).toBe('Offering');
    expect(v2ComingSoonContent('/finance/welfare').title).toBe('Welfare');
    expect(v2ComingSoonContent('/reports/sunday').title).toBe('Sunday service reports');
    expect(v2ComingSoonContent('/reports/mid-week').title).toBe('Mid-Week service reports');
    expect(v2ComingSoonContent('/schools/healing').title).toBe('Healing & Deliverance');
    expect(v2ComingSoonContent('/resources').title).toBe('Resources');
    expect(v2ComingSoonContent('/announcements').title).toBe('Announcements');
    expect(v2ComingSoonContent('/unknown-section').title).toBe('This workspace is being prepared');
  });

  it('maps v2 paths to their accordion section and mobile label', () => {
    expect(v2SectionForPath('/people')).toBe('People');
    expect(v2SectionForPath('/finance/offering')).toBe('Finance');
    expect(v2SectionForPath('/reports/sunday')).toBe('Reports');
    expect(v2SectionForPath('/schools/healing')).toBe('Schools');
    expect(v2SectionForPath('/resources')).toBe('Communication & resources');
    expect(v2SectionForPath('/settings')).toBe('Workspace');

    expect(v2MobileWorkspaceLabel('/people')).toBe('Membership');
    expect(v2MobileWorkspaceLabel('/finance/offering')).toBe('Finance');
    expect(v2MobileWorkspaceLabel('/reports/mid-week')).toBe('Reports');
  });

  it('defines the expected v2 sidebar group order', () => {
    expect(v2NavigationGroups.map((group) => group.label)).toEqual([
      'People',
      'Finance',
      'Reports',
      'Schools',
      'Communication & resources'
    ]);
  });
});
