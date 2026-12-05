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
      '/attendance',
      '/attendance/new',
      '/people/123',
      '/resources',
      '/feedback',
      '/api/people'
    ]) {
      expect(assignedRoleRedirect('facilitator', path)).toBeNull();
    }

    for (const path of [
      '/',
      '/people',
      '/schools/healing',
      '/resources/new',
      '/people/add',
      '/people/import',
      '/finance/offering'
    ]) {
      expect(assignedRoleRedirect('facilitator', path)).toBe('/attendance');
    }
  });

  it('keeps school facilitators in school enrollment and participant workflows', () => {
    for (const path of [
      '/schools/healing',
      '/schools/healing/new',
      '/resources',
      '/schools/marriage-counseling/participants/123'
    ]) {
      expect(assignedRoleRedirect('school_facilitator', path)).toBeNull();
    }

    for (const path of ['/', '/people', '/attendance', '/resources/new', '/schools/other']) {
      expect(assignedRoleRedirect('school_facilitator', path)).toBe('/schools/healing');
    }
  });

  it('routes each assigned role from root to its landing', () => {
    expect(assignedRoleRedirect('admin', '/')).toBe('/people');
    expect(assignedRoleRedirect('facilitator', '/')).toBe('/attendance');
    expect(assignedRoleRedirect('school_facilitator', '/')).toBe('/schools/healing');
  });

  it('allows admin People workflows and settings but blocks reports', () => {
    for (const path of [
      '/people/1',
      '/people',
      '/people/add',
      '/people/import',
      '/attendance/new',
      '/finance/offering/new',
      '/schools/healing/new',
      '/resources',
      '/settings'
    ]) {
      expect(assignedRoleRedirect('admin', path)).toBeNull();
    }

    for (const path of ['/reports/sunday']) {
      expect(assignedRoleRedirect('admin', path)).toBe('/people');
    }
  });
});
