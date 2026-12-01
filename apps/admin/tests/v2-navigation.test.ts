import { describe, expect, it } from 'vitest';

import {
  isV2ItemActive,
  isV2Path,
  v2ComingSoonContent,
  v2MobileWorkspaceLabel,
  v2NavigationGroups,
  v2SectionForPath
} from '../src/lib/v2-navigation';

describe('v2-navigation', () => {
  it('recognises /home-v2 and nested sub-routes only', () => {
    expect(isV2Path('/home-v2')).toBe(true);
    expect(isV2Path('/home-v2/finance/offering')).toBe(true);
    expect(isV2Path('/home-v20')).toBe(false);
    expect(isV2Path('/people')).toBe(false);
  });

  it('matches exact and prefix active navigation items accurately', () => {
    expect(isV2ItemActive('/home-v2', { exact: true, href: '/home-v2' })).toBe(true);
    expect(isV2ItemActive('/home-v2/attendance', { exact: true, href: '/home-v2' })).toBe(false);
    expect(isV2ItemActive('/home-v2/finance/offering', { href: '/home-v2/finance' })).toBe(true);
    expect(
      isV2ItemActive('/home-v2/finance/tithe', { disabled: true, href: '/home-v2/finance/tithe' })
    ).toBe(false);
  });

  it('keeps every v2 navigation item under /home-v2 and provides coming-soon content', () => {
    for (const group of v2NavigationGroups) {
      for (const item of group.items) {
        expect(isV2Path(item.href)).toBe(true);
      }
    }

    expect(v2ComingSoonContent('/home-v2/finance/offering').title).toBe('Offering');
    expect(v2ComingSoonContent('/home-v2/finance/welfare').title).toBe('Welfare');
    expect(v2ComingSoonContent('/home-v2/reports/sunday').title).toBe('Sunday service reports');
    expect(v2ComingSoonContent('/home-v2/reports/mid-week').title).toBe('Mid-Week service reports');
    expect(v2ComingSoonContent('/home-v2/schools/healing').title).toBe('Healing & Deliverance');
    expect(v2ComingSoonContent('/home-v2/resources').title).toBe('Resources');
    expect(v2ComingSoonContent('/home-v2/announcements').title).toBe('Announcements');
    expect(v2ComingSoonContent('/home-v2/unknown-section').title).toBe(
      'This workspace is being prepared'
    );
  });

  it('maps v2 paths to their accordion section and mobile label', () => {
    expect(v2SectionForPath('/home-v2')).toBe('People');
    expect(v2SectionForPath('/home-v2/finance/offering')).toBe('Finance');
    expect(v2SectionForPath('/home-v2/reports/sunday')).toBe('Reports');
    expect(v2SectionForPath('/home-v2/schools/healing')).toBe('Schools');
    expect(v2SectionForPath('/home-v2/resources')).toBe('Communication & resources');
    expect(v2SectionForPath('/home-v2/settings')).toBe('Workspace');

    expect(v2MobileWorkspaceLabel('/home-v2')).toBe('Membership');
    expect(v2MobileWorkspaceLabel('/home-v2/finance/offering')).toBe('Finance');
    expect(v2MobileWorkspaceLabel('/home-v2/reports/mid-week')).toBe('Reports');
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
