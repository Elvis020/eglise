import { describe, expect, it } from 'vitest';

import {
  allV2Roles,
  canViewAllV2Feedback,
  getV2RoleMeta,
  v2FeedbackAreasForRole,
  v2FeedbackSourcesForRole,
  v2NavigationGroupsForRole
} from '../src/lib/v2-roles';

describe('v2-roles', () => {
  it('defines all four development roles with distinct landing pages', () => {
    expect(allV2Roles).toEqual(['owner', 'admin', 'facilitator', 'school_facilitator']);
    expect(getV2RoleMeta('owner').defaultHref).toBe('/home-v2/reports/sunday');
    expect(getV2RoleMeta('admin').defaultHref).toBe('/home-v2');
    expect(getV2RoleMeta('facilitator').defaultHref).toBe('/home-v2/attendance');
    expect(getV2RoleMeta('school_facilitator').defaultHref).toBe('/home-v2/schools/healing');
  });

  it('returns the exact sidebar groups for Owner', () => {
    const groups = v2NavigationGroupsForRole('owner');

    expect(groups.map((g) => g.label)).toEqual([
      'Reports',
      'People',
      'Finance',
      'Schools',
      'Communication & resources'
    ]);
    expect(getV2RoleMeta('owner').canAccessSettings).toBe(true);
    expect(getV2RoleMeta('owner').canRecordOfferings).toBe(false);
  });

  it('returns the exact sidebar groups for Admin with offering entry permission', () => {
    const groups = v2NavigationGroupsForRole('admin');

    expect(groups.map((g) => g.label)).toEqual([
      'People',
      'Finance',
      'Schools',
      'Communication & resources'
    ]);
    expect(getV2RoleMeta('admin').canRecordOfferings).toBe(true);
    expect(getV2RoleMeta('admin').canAccessSettings).toBe(false);
  });

  it('scopes Facilitator to Attendance only and School facilitator to Schools only', () => {
    const facilitatorGroups = v2NavigationGroupsForRole('facilitator');

    expect(facilitatorGroups).toHaveLength(1);
    expect(facilitatorGroups[0]?.label).toBe('People');
    expect(facilitatorGroups[0]?.items.map((item) => item.label)).toEqual(['Attendance']);

    const schoolGroups = v2NavigationGroupsForRole('school_facilitator');

    expect(schoolGroups).toHaveLength(1);
    expect(schoolGroups[0]?.label).toBe('Schools');
    expect(schoolGroups[0]?.items.map((item) => item.label)).toEqual([
      'Healing & Deliverance',
      'Marriage Counseling'
    ]);
  });

  it('scopes feedback visibility to all roles for Admin and own role for others', () => {
    expect(canViewAllV2Feedback('admin')).toBe(true);
    expect(canViewAllV2Feedback('owner')).toBe(false);
    expect(canViewAllV2Feedback('facilitator')).toBe(false);
    expect(canViewAllV2Feedback('school_facilitator')).toBe(false);
  });

  it('limits feedback areas strictly to each role active sidebar links excluding Feedback and disabled Tithe', () => {
    expect(v2FeedbackSourcesForRole('facilitator').map((item) => item.label)).toEqual([
      'Attendance'
    ]);
    expect(v2FeedbackSourcesForRole('school_facilitator').map((item) => item.label)).toEqual([
      'Healing & Deliverance',
      'Marriage Counseling'
    ]);
    expect(v2FeedbackAreasForRole('admin').map((item) => item.label)).toEqual([
      'Membership',
      'Attendance',
      'Offering',
      'Welfare',
      'Healing & Deliverance',
      'Marriage Counseling',
      'Resources',
      'Announcements'
    ]);
    const ownerLabels = v2FeedbackAreasForRole('owner').map((item) => item.label);

    expect(ownerLabels).toContain('Sunday service');
    expect(ownerLabels).toContain('Mid-Week service');
    expect(ownerLabels).toContain('Friday service');
    expect(ownerLabels).toContain('Settings');
    expect(ownerLabels).not.toContain('Feedback');
    expect(ownerLabels).not.toContain('Tithe');
  });
});
