import { describe, expect, it } from 'vitest';

import { isAssignedWorkspaceRole } from '../src/lib/access';
import { assignedRoleRedirect } from '../src/lib/server/assigned-role-routes';

describe('assigned workspace page access', () => {
  it('recognises only persisted roles governed by this policy', () => {
    expect(isAssignedWorkspaceRole('admin')).toBe(true);
    expect(isAssignedWorkspaceRole('facilitator')).toBe(true);
    expect(isAssignedWorkspaceRole('school_facilitator')).toBe(true);
    expect(isAssignedWorkspaceRole('owner')).toBe(false);
    expect(isAssignedWorkspaceRole('people_editor')).toBe(false);
  });

  it('keeps facilitators in attendance including check-in and linked people', () => {
    for (const path of [
      '/home-v2/attendance',
      '/home-v2/attendance/new',
      '/home-v2/people/123',
      '/home-v2/resources',
      '/home-v2/feedback',
      '/api/people'
    ]) {
      expect(assignedRoleRedirect('facilitator', path)).toBeNull();
    }

    for (const path of [
      '/',
      '/home-v2',
      '/people',
      '/home-v2/schools/healing',
      '/home-v2/resources/new',
      '/home-v2/people/add',
      '/home-v2/people/import',
      '/people/add',
      '/people/import',
      '/home-v2/finance/offering'
    ]) {
      expect(assignedRoleRedirect('facilitator', path)).toBe('/home-v2/attendance');
    }
  });

  it('keeps school facilitators in school enrollment and participant workflows', () => {
    for (const path of [
      '/home-v2/schools/healing',
      '/home-v2/schools/healing/new',
      '/home-v2/resources',
      '/home-v2/schools/marriage-counseling/participants/123'
    ]) {
      expect(assignedRoleRedirect('school_facilitator', path)).toBeNull();
    }

    for (const path of [
      '/',
      '/home-v2',
      '/people',
      '/home-v2/attendance',
      '/home-v2/resources/new',
      '/home-v2/schools/other'
    ]) {
      expect(assignedRoleRedirect('school_facilitator', path)).toBe('/home-v2/schools/healing');
    }
  });

  it('allows admin People workflows and settings but blocks reports', () => {
    for (const path of [
      '/home-v2',
      '/home-v2/people/1',
      '/people',
      '/people/add',
      '/people/import',
      '/people/1',
      '/home-v2/attendance/new',
      '/home-v2/finance/offering/new',
      '/home-v2/schools/healing/new',
      '/home-v2/resources',
      '/home-v2/settings',
      '/settings'
    ]) {
      expect(assignedRoleRedirect('admin', path)).toBeNull();
    }

    for (const path of ['/home-v2/reports/sunday']) {
      expect(assignedRoleRedirect('admin', path)).toBe('/home-v2');
    }
  });
});
