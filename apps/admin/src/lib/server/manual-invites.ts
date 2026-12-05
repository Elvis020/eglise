import { error } from '@sveltejs/kit';
import { assignedWorkspaceRoles, isAssignedWorkspaceRole } from '$lib/access';
import {
  createInviteToken,
  hashInviteToken,
  normaliseEmail,
  normaliseFullName
} from '$lib/server/invite-crypto';

export const inviteRoles = assignedWorkspaceRoles;

export type InviteRole = (typeof inviteRoles)[number];

export function isValidInviteRole(value: string): value is InviteRole {
  return isAssignedWorkspaceRole(value);
}

export { createInviteToken, hashInviteToken, normaliseEmail, normaliseFullName };

export async function requireOwnerWorkspace(locals: App.Locals) {
  if (!locals.supabase || !locals.user) {
    throw error(401, 'Sign in to manage workspace access.');
  }

  if (!locals.workspace || locals.workspace.role !== 'owner') {
    throw error(403, 'Only the workspace owner can manage access.');
  }

  return locals.workspace.id;
}
