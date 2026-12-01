import type { SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import { isWorkspaceRole, type WorkspaceRole } from '$lib/access';
import {
  isValidInviteRole,
  normaliseEmail,
  normaliseFullName,
  type InviteRole
} from '$lib/server/manual-invites';
import { createSupabaseAdminClient } from '$lib/server/supabase';

export const OAUTH_NEXT_COOKIE_NAME = 'eglise-oauth-next';
export const OAUTH_NEXT_COOKIE_MAX_AGE = 10 * 60;

export type GoogleLoginErrorCode =
  | 'google_cancelled'
  | 'google_failed'
  | 'access_unavailable'
  | 'workspace_unavailable'
  | 'google_not_configured';

export type GoogleAuthUser = {
  app_metadata?: Record<string, unknown> | null;
  email?: string | null;
  id: string;
  identities?: Array<{ provider?: string | null }> | null;
  user_metadata?: Record<string, unknown> | null;
};

export type GoogleWorkspaceAccessOutcome =
  | { ok: true; provisioned: boolean; role?: WorkspaceRole }
  | {
      ok: false;
      reason: 'access_unavailable' | 'workspace_unavailable' | 'google_failed';
    };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const googleLoginErrors: Record<GoogleLoginErrorCode, string> = {
  access_unavailable:
    'Your workspace access is not available. Ask a workspace owner for an invitation.',
  google_cancelled:
    'Google sign-in was cancelled. Try again or sign in with your email and password.',
  google_failed: 'We could not complete Google sign-in. Please try again.',
  google_not_configured: 'Google sign-in is not configured yet.',
  workspace_unavailable:
    'No church workspace is configured yet. Ask an administrator to finish setup.'
};

export function googleLoginErrorMessage(code: string | null): string | null {
  if (!code) {
    return null;
  }

  return code in googleLoginErrors ? googleLoginErrors[code as GoogleLoginErrorCode] : null;
}

export function isGoogleOpenAccessEnabled(): boolean {
  const configured = env.EGLISE_GOOGLE_OPEN_ACCESS?.trim().toLocaleLowerCase();

  if (!configured) {
    return true;
  }

  return !['false', '0', 'no', 'off'].includes(configured);
}

export function defaultGoogleWorkspaceRole(): InviteRole {
  const configured = env.EGLISE_GOOGLE_DEFAULT_ROLE?.trim() ?? '';

  return isValidInviteRole(configured) ? configured : 'people_administrator';
}

export function configuredGoogleWorkspaceId(): string | null {
  const configured = env.EGLISE_GOOGLE_WORKSPACE_ID?.trim() ?? '';

  return UUID_PATTERN.test(configured) ? configured : null;
}

export function hasGoogleProvider(user: GoogleAuthUser): boolean {
  if (user.app_metadata?.provider === 'google') {
    return true;
  }

  if (
    Array.isArray(user.app_metadata?.providers) &&
    user.app_metadata.providers.includes('google')
  ) {
    return true;
  }

  return Boolean(user.identities?.some((identity) => identity.provider === 'google'));
}

export function deriveGoogleProfileFullName(user: GoogleAuthUser): string {
  const metadata = user.user_metadata ?? {};
  const candidates = [
    typeof metadata.full_name === 'string' ? metadata.full_name : '',
    typeof metadata.name === 'string' ? metadata.name : '',
    typeof user.email === 'string' ? (user.email.split('@')[0] ?? '') : ''
  ];

  for (const candidate of candidates) {
    const normalised = normaliseFullName(candidate).slice(0, 120).trim();

    if (normalised) {
      return normalised;
    }
  }

  return 'Workspace member';
}

export function buildLoginErrorRedirect(errorCode: GoogleLoginErrorCode, next: string): string {
  const params = new URLSearchParams({ error: errorCode });

  if (next && next !== '/home-v2') {
    params.set('next', next);
  }

  return `/login?${params.toString()}`;
}

async function resolveTargetWorkspaceId(admin: SupabaseClient): Promise<{
  error: boolean;
  workspaceId: string | null;
}> {
  const configuredId = configuredGoogleWorkspaceId();

  if (configuredId) {
    const { data, error } = await admin
      .from('workspaces')
      .select('id')
      .eq('id', configuredId)
      .maybeSingle();

    if (error) {
      return { error: true, workspaceId: null };
    }

    return { error: false, workspaceId: typeof data?.id === 'string' ? data.id : null };
  }

  const { data, error } = await admin
    .from('workspaces')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { error: true, workspaceId: null };
  }

  return { error: false, workspaceId: typeof data?.id === 'string' ? data.id : null };
}

async function upsertProfile(admin: SupabaseClient, user: GoogleAuthUser): Promise<boolean> {
  const { error } = await admin.from('profiles').upsert(
    {
      full_name: deriveGoogleProfileFullName(user),
      id: user.id
    },
    { ignoreDuplicates: true, onConflict: 'id' }
  );

  return !error;
}

async function insertMembership(
  admin: SupabaseClient,
  input: {
    createdBy?: string | null;
    role: WorkspaceRole;
    userId: string;
    workspaceId: string;
  }
): Promise<'created' | 'exists_active' | 'exists_revoked' | 'failed'> {
  const { error } = await admin.from('workspace_memberships').insert({
    created_by: input.createdBy ?? null,
    role: input.role,
    user_id: input.userId,
    workspace_id: input.workspaceId
  });

  if (!error) {
    return 'created';
  }

  if (error.code === '23505') {
    const { data: existing, error: existingError } = await admin
      .from('workspace_memberships')
      .select('revoked_at')
      .eq('workspace_id', input.workspaceId)
      .eq('user_id', input.userId)
      .maybeSingle();

    if (existingError || !existing) {
      return 'failed';
    }

    return existing.revoked_at === null ? 'exists_active' : 'exists_revoked';
  }

  return 'failed';
}

export async function ensureGoogleWorkspaceAccess(
  user: GoogleAuthUser,
  adminClient?: SupabaseClient
): Promise<GoogleWorkspaceAccessOutcome> {
  let admin: SupabaseClient;

  try {
    admin = adminClient ?? createSupabaseAdminClient();
  } catch {
    return { ok: false, reason: 'google_failed' };
  }

  const { data: memberships, error: membershipsError } = await admin
    .from('workspace_memberships')
    .select('workspace_id, role, revoked_at')
    .eq('user_id', user.id);

  if (membershipsError) {
    return { ok: false, reason: 'google_failed' };
  }

  const rows = Array.isArray(memberships) ? memberships : [];
  const activeMembership = rows.find(
    (row) => row.revoked_at === null && isWorkspaceRole(row.role as string)
  );

  if (activeMembership) {
    return { ok: true, provisioned: false, role: activeMembership.role as WorkspaceRole };
  }

  // Never automatically reinstate access that a workspace owner explicitly revoked.
  if (rows.length > 0) {
    return { ok: false, reason: 'access_unavailable' };
  }

  const email = normaliseEmail(user.email ?? '');

  if (!hasGoogleProvider(user) || !email) {
    return { ok: false, reason: 'access_unavailable' };
  }

  // If a pending invitation exists for this Google email, honor its role and claim it.
  const { data: pendingInvite, error: pendingInviteError } = await admin
    .from('workspace_invites')
    .select('id, workspace_id, role, created_by')
    .eq('email', email)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (pendingInviteError) {
    return { ok: false, reason: 'google_failed' };
  }

  if (
    pendingInvite &&
    typeof pendingInvite.workspace_id === 'string' &&
    isWorkspaceRole(pendingInvite.role as string)
  ) {
    const profileSaved = await upsertProfile(admin, user);

    if (!profileSaved) {
      return { ok: false, reason: 'google_failed' };
    }

    const membershipStatus = await insertMembership(admin, {
      createdBy: typeof pendingInvite.created_by === 'string' ? pendingInvite.created_by : null,
      role: pendingInvite.role as WorkspaceRole,
      userId: user.id,
      workspaceId: pendingInvite.workspace_id
    });

    if (membershipStatus === 'exists_revoked') {
      return { ok: false, reason: 'access_unavailable' };
    }

    if (membershipStatus === 'failed') {
      return { ok: false, reason: 'google_failed' };
    }

    await admin
      .from('workspace_invites')
      .update({
        accepted_at: new Date().toISOString(),
        accepted_by: user.id
      })
      .eq('id', pendingInvite.id)
      .is('accepted_at', null);

    if (membershipStatus === 'created') {
      await admin.from('audit_events').insert({
        action: 'workspace_invite_accepted',
        actor_user_id: user.id,
        metadata: { provider: 'google', role: pendingInvite.role },
        target_id: user.id,
        target_type: 'workspace_membership',
        workspace_id: pendingInvite.workspace_id
      });
    }

    return { ok: true, provisioned: membershipStatus === 'created', role: pendingInvite.role };
  }

  if (!isGoogleOpenAccessEnabled()) {
    return { ok: false, reason: 'access_unavailable' };
  }

  const targetWorkspace = await resolveTargetWorkspaceId(admin);

  if (targetWorkspace.error) {
    return { ok: false, reason: 'google_failed' };
  }

  if (!targetWorkspace.workspaceId) {
    return { ok: false, reason: 'workspace_unavailable' };
  }

  const profileSaved = await upsertProfile(admin, user);

  if (!profileSaved) {
    return { ok: false, reason: 'google_failed' };
  }

  const role = defaultGoogleWorkspaceRole();
  const membershipStatus = await insertMembership(admin, {
    role,
    userId: user.id,
    workspaceId: targetWorkspace.workspaceId
  });

  if (membershipStatus === 'exists_revoked') {
    return { ok: false, reason: 'access_unavailable' };
  }

  if (membershipStatus === 'failed') {
    return { ok: false, reason: 'google_failed' };
  }

  if (membershipStatus === 'created') {
    await admin.from('audit_events').insert({
      action: 'google_workspace_access_granted',
      actor_user_id: user.id,
      metadata: { mode: 'temporary_open_access', provider: 'google', role },
      target_id: user.id,
      target_type: 'workspace_membership',
      workspace_id: targetWorkspace.workspaceId
    });
  }

  return { ok: true, provisioned: membershipStatus === 'created', role };
}
