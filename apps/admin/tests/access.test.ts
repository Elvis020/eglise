import { describe, expect, it } from 'vitest';

import {
  canManageWorkspaceAccess,
  canUsePeopleCapability,
  workspaceRoles
} from '../src/lib/access';

describe('workspace access policy', () => {
  it('limits workspace settings to owners', () => {
    expect(canManageWorkspaceAccess('owner')).toBe(true);
    expect(canManageWorkspaceAccess('people_administrator')).toBe(false);
    expect(canManageWorkspaceAccess('admin')).toBe(false);
    expect(canManageWorkspaceAccess('people_editor')).toBe(false);
    expect(canManageWorkspaceAccess('people_viewer')).toBe(false);
  });

  it('assigns only the intended People capabilities to each role', () => {
    expect(workspaceRoles).toEqual([
      'owner',
      'admin',
      'facilitator',
      'school_facilitator',
      'people_administrator',
      'people_editor',
      'people_viewer'
    ]);
    expect(canUsePeopleCapability('admin', 'import')).toBe(true);
    expect(canUsePeopleCapability('facilitator', 'edit')).toBe(false);
    expect(canUsePeopleCapability('school_facilitator', 'view')).toBe(false);
    expect(canUsePeopleCapability('people_editor', 'edit')).toBe(true);
    expect(canUsePeopleCapability('people_editor', 'import')).toBe(false);
    expect(canUsePeopleCapability('people_viewer', 'view')).toBe(true);
    expect(canUsePeopleCapability('people_viewer', 'edit')).toBe(false);
  });
});
