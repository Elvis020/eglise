import { error } from '@sveltejs/kit';
import {
  createInviteToken,
  hashInviteToken,
  normaliseEmail,
  normaliseFullName
} from '$lib/server/invite-crypto';

export const inviteRoles = ['people_administrator', 'people_editor', 'people_viewer'] as const;

export type InviteRole = (typeof inviteRoles)[number];

export function isValidInviteRole(value: string): value is InviteRole {
  return inviteRoles.includes(value as InviteRole);
}

export { createInviteToken, hashInviteToken, normaliseEmail, normaliseFullName };

export async function requireOwnerWorkspace(locals: App.Locals) {
  if (!locals.supabase || !locals.user) {
    throw error(401, 'Sign in to manage workspace access.');
  }

  const { data: membership, error: membershipError } = await locals.supabase
    .from('workspace_memberships')
    .select('workspace:workspaces(id)')
    .eq('user_id', locals.user.id)
    .eq('role', 'owner')
    .is('revoked_at', null)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  const workspace = Array.isArray(membership?.workspace)
    ? membership.workspace[0]
    : membership?.workspace;

  if (membershipError || !workspace || typeof workspace.id !== 'string') {
    throw error(403, 'Only the workspace owner can manage access.');
  }

  return workspace.id;
}
