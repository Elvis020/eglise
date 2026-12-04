export const workspaceRoles = [
  'owner',
  'admin',
  'facilitator',
  'school_facilitator',
  'people_administrator',
  'people_editor',
  'people_viewer'
] as const;

export const assignedWorkspaceRoles = ['admin', 'facilitator', 'school_facilitator'] as const;

export const workspaceRoleMetadata = {
  owner: { label: 'Owner', description: 'Reports and full workspace visibility' },
  admin: { label: 'Admin', description: 'Finance, schools, people, and resources' },
  facilitator: {
    label: 'Facilitator',
    description: 'Attendance, Word Digest, Mid-Week, and Friday'
  },
  school_facilitator: {
    label: 'School facilitator',
    description: 'Healing & Deliverance and Marriage Counseling'
  },
  people_administrator: {
    label: 'Admin',
    description: 'Finance, schools, people, and resources'
  },
  people_editor: { label: 'People editor', description: 'People editor access' },
  people_viewer: { label: 'People viewer', description: 'People viewer access' }
} as const;

export type AssignedWorkspaceRole = (typeof assignedWorkspaceRoles)[number];

export type WorkspaceRole = (typeof workspaceRoles)[number];

export type PeopleCapability = 'view' | 'edit' | 'manage_membership' | 'manage_records' | 'import';

const peopleCapabilities: Record<WorkspaceRole, readonly PeopleCapability[]> = {
  owner: ['view', 'edit', 'manage_membership', 'manage_records', 'import'],
  admin: ['view', 'edit', 'manage_membership', 'manage_records', 'import'],
  facilitator: [],
  school_facilitator: [],
  people_administrator: ['view', 'edit', 'manage_membership', 'manage_records', 'import'],
  people_editor: ['view', 'edit'],
  people_viewer: ['view']
};

export function isAssignedWorkspaceRole(
  value: string | null | undefined
): value is AssignedWorkspaceRole {
  return assignedWorkspaceRoles.includes(value as AssignedWorkspaceRole);
}

export function isWorkspaceRole(value: string | null | undefined): value is WorkspaceRole {
  return workspaceRoles.includes(value as WorkspaceRole);
}

export function normaliseWorkspaceRole(role: WorkspaceRole): WorkspaceRole {
  return role === 'people_administrator' ? 'admin' : role;
}

export function canManageWorkspaceAccess(role: WorkspaceRole): boolean {
  return role === 'owner';
}

export function canUsePeopleCapability(role: WorkspaceRole, capability: PeopleCapability): boolean {
  return peopleCapabilities[role].includes(capability);
}

export type PeopleAccessContext = {
  canEdit: boolean;
  canImport: boolean;
  canManageMembership: boolean;
  canManageRecords: boolean;
  role: WorkspaceRole;
  storage: 'prototype' | 'shared-directory';
};

export function buildPeopleAccess(
  authMode: 'prototype' | 'supabase',
  role: WorkspaceRole | undefined
): PeopleAccessContext | null {
  if (authMode === 'prototype') {
    return {
      canEdit: true,
      canImport: true,
      canManageMembership: true,
      canManageRecords: true,
      role: 'owner',
      storage: 'prototype'
    };
  }

  if (!role) return null;

  return {
    canEdit: canUsePeopleCapability(role, 'edit'),
    canImport: canUsePeopleCapability(role, 'import'),
    canManageMembership: canUsePeopleCapability(role, 'manage_membership'),
    canManageRecords: canUsePeopleCapability(role, 'manage_records'),
    role,
    storage: 'shared-directory'
  };
}
