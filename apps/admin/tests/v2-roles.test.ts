import { describe, expect, it } from 'vitest';

import {
  allV2Roles,
  canViewAllV2Feedback,
  getV2RoleMeta,
  resolveActiveV2Role,
  v2RoleStorageKey,
  v2LandingHref,
  v2FeedbackAreasForRole,
  v2FeedbackSourcesForRole,
  v2NavigationGroupsForRole
} from '../src/lib/v2-roles';

describe('v2-roles', () => {
  it('restores roles per authenticated workspace and rejects unavailable roles', () => {
    const owner = {
      authMode: 'supabase',
      userId: 'user',
      workspaceId: 'church',
      workspaceRole: 'owner'
    } as const;
    const editor = { ...owner, workspaceRole: 'people_editor' } as const;
    const prototype = { authMode: 'prototype' } as const;

    expect(resolveActiveV2Role(owner, null)).toBe('owner');
    expect(getV2RoleMeta(resolveActiveV2Role(owner, null)).defaultHref).toBe(
      '/home-v2/reports/sunday'
    );
    expect(resolveActiveV2Role(owner, 'admin')).toBe('admin');
    expect(resolveActiveV2Role(editor, 'owner')).toBe('facilitator');
    expect(v2LandingHref(owner, 'owner')).toBe('/home-v2/reports/sunday');
    expect(v2LandingHref(owner, 'facilitator')).toBe('/home-v2/attendance');
    expect(v2LandingHref(editor, 'facilitator')).toBe('/home-v2');
    expect(v2LandingHref(prototype, 'owner')).toBe('/home-v2');
    expect(resolveActiveV2Role(prototype, null)).toBe('admin');
    expect(resolveActiveV2Role(prototype, 'owner')).toBe('owner');
    expect(v2RoleStorageKey(owner)).not.toBe(v2RoleStorageKey(prototype));
    expect(v2RoleStorageKey(owner)).not.toBe(v2RoleStorageKey({ ...owner, workspaceId: 'other' }));
    expect(v2RoleStorageKey(owner)).not.toBe(v2RoleStorageKey({ ...owner, userId: 'other' }));
  });

  it('uses the assigned persisted role regardless of a stored preview', () => {
    for (const role of ['admin', 'facilitator', 'school_facilitator'] as const) {
      const scope = {
        authMode: 'supabase',
        userId: 'user',
        workspaceId: 'church',
        workspaceRole: role
      } as const;

      expect(resolveActiveV2Role(scope, 'owner')).toBe(role);
      expect(v2LandingHref(scope, role)).toBe(getV2RoleMeta(role).defaultHref);
    }
  });

  it('pins the stored people administrator alias to Admin', () => {
    const scope = {
      authMode: 'supabase',
      userId: 'user',
      workspaceId: 'church',
      workspaceRole: 'people_administrator'
    } as const;

    expect(resolveActiveV2Role(scope, 'owner')).toBe('admin');
    expect(v2LandingHref(scope, resolveActiveV2Role(scope, 'owner'))).toBe('/home-v2');
  });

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
    expect(
      groups.flatMap((group) => group.items).find((item) => item.label === 'Tithe')?.disabled
    ).toBe(true);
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
    expect(getV2RoleMeta('admin').canAccessSettings).toBe(true);
  });

  it('gives each facilitator role Resources alongside its own ministry', () => {
    const facilitatorGroups = v2NavigationGroupsForRole('facilitator');

    expect(facilitatorGroups[1]?.items.map((item) => item.label)).toEqual(['Resources']);
    expect(facilitatorGroups).toHaveLength(2);
    expect(facilitatorGroups[0]?.label).toBe('People');
    expect(facilitatorGroups[0]?.items.map((item) => item.label)).toEqual(['Attendance']);

    const schoolGroups = v2NavigationGroupsForRole('school_facilitator');

    expect(schoolGroups[1]?.items.map((item) => item.label)).toEqual(['Resources']);
    expect(schoolGroups).toHaveLength(2);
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

  it('omits disabled navigation items from role-specific feedback areas', () => {
    expect(v2FeedbackSourcesForRole('facilitator').map((item) => item.label)).toEqual([
      'Attendance',
      'Resources'
    ]);
    expect(v2FeedbackSourcesForRole('school_facilitator').map((item) => item.label)).toEqual([
      'Healing & Deliverance',
      'Marriage Counseling',
      'Resources'
    ]);
    expect(v2FeedbackAreasForRole('admin').map((item) => item.label)).toEqual([
      'Membership',
      'Attendance',
      'Offering',
      'Welfare',
      'Healing & Deliverance',
      'Marriage Counseling',
      'Resources',
      'Announcements',
      'Settings'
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
