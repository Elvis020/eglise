import type { SupabaseClient } from '@supabase/supabase-js';
import { isWorkspaceRole, normaliseWorkspaceRole, type WorkspaceRole } from '$lib/access';
import { normaliseEmail, normaliseFullName } from '$lib/server/manual-invites';
import { createSupabaseAdminClient } from '$lib/server/supabase';

export type GoogleLoginErrorCode =
  | 'unauthorized'
  | 'access_unavailable'
  | 'google_cancelled'
  | 'google_failed'
  | 'google_restart'
  | 'google_email_mismatch'
  | 'workspace_unavailable'
  | 'google_not_configured';

export type GoogleAuthIdentity = {
  identity_data?: Record<string, unknown> | null;
  provider?: string | null;
};

export type GoogleAuthUser = {
  app_metadata?: Record<string, unknown> | null;
  email?: string | null;
  email_confirmed_at?: string | null;
  id: string;
  identities?: Array<GoogleAuthIdentity> | null;
  user_metadata?: Record<string, unknown> | null;
};

export type GoogleWorkspaceAccessOutcome =
  | { ok: true; provisioned: boolean; role: WorkspaceRole }
  | {
      ok: false;
      reason: 'unauthorized' | 'workspace_unavailable' | 'google_failed';
    };

const googleLoginErrors: Record<GoogleLoginErrorCode, string> = {
  access_unavailable:
    'This Google account does not have a role in this workspace yet. Ask the workspace owner to invite your email address.',
  google_cancelled: 'Google sign-in was cancelled. Try again when you are ready.',
  google_failed: 'We could not complete Google sign-in. Please try again.',
  google_restart: 'Enter your email again to start Google sign-in.',
  google_email_mismatch: 'Enter your email again and choose the matching Google account.',
  google_not_configured: 'Google sign-in is not configured yet.',
  unauthorized:
    'This Google account does not have a role in this workspace yet. Ask the workspace owner to invite your email address.',
  workspace_unavailable:
    'No church workspace is configured yet. Ask an administrator to finish setup.'
};

export function isUnauthorizedLoginError(code: string | null | undefined): boolean {
  return code === 'unauthorized' || code === 'access_unavailable';
}

export function googleLoginErrorMessage(code: string | null): string | null {
  if (!code) {
    return null;
  }

  return code in googleLoginErrors ? googleLoginErrors[code as GoogleLoginErrorCode] : null;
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

export function hasVerifiedGoogleIdentity(user: GoogleAuthUser): boolean {
  const email = normaliseEmail(user.email ?? '');

  if (!email || !hasGoogleProvider(user)) {
    return false;
  }

  if (typeof user.email_confirmed_at !== 'string' || !user.email_confirmed_at.trim()) {
    return false;
  }

  if (Array.isArray(user.identities) && user.identities.length > 0) {
    const googleIdentity = user.identities.find((identity) => identity.provider === 'google');

    if (!googleIdentity) {
      return false;
    }

    const identityData = googleIdentity.identity_data;

    if (identityData && typeof identityData === 'object') {
      if ('email_verified' in identityData && identityData.email_verified !== true) {
        return false;
      }

      if (typeof identityData.email === 'string' && normaliseEmail(identityData.email) !== email) {
        return false;
      }
    }
  }

  return true;
}

export function hasGoogleOAuthSessionClaims(claims: Record<string, unknown>): boolean {
  const amr = claims.amr;
  const hasOAuthAmr =
    Array.isArray(amr) &&
    amr.some(
      (entry) =>
        entry === 'oauth' ||
        (entry !== null &&
          typeof entry === 'object' &&
          (entry as { method?: unknown }).method === 'oauth')
    );

  if (!hasOAuthAmr) {
    return false;
  }

  const appMetadata =
    claims.app_metadata && typeof claims.app_metadata === 'object'
      ? (claims.app_metadata as Record<string, unknown>)
      : null;

  if (!appMetadata) {
    return false;
  }

  if (appMetadata.provider === 'google') {
    return true;
  }

  return Array.isArray(appMetadata.providers) && appMetadata.providers.includes('google');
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

  if (next && next !== '/') {
    params.set('next', next);
  }

  return `/login?${params.toString()}`;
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

async function hasAnyWorkspace(admin: SupabaseClient): Promise<{
  error: boolean;
  exists: boolean;
}> {
  const { data, error } = await admin
    .from('workspaces')
    .select('id')
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { error: true, exists: false };
  }

  return { error: false, exists: typeof data?.id === 'string' };
}

type MembershipRow = {
  created_at?: string | null;
  revoked_at: string | null;
  role: string;
  workspace_id: string;
};

type InviteClaimResult =
  | { role: WorkspaceRole; status: 'created' | 'reinstated' | 'already_active' }
  | { status: 'no_invite' | 'unauthorized' | 'failed' };

async function claimInviteFallback(
  admin: SupabaseClient,
  user: GoogleAuthUser,
  email: string,
  memberships: MembershipRow[]
): Promise<InviteClaimResult> {
  const nowIso = new Date().toISOString();
  const { data: invite, error: inviteError } = await admin
    .from('workspace_invites')
    .select('id, workspace_id, role, created_by, created_at')
    .eq('email', email)
    .is('accepted_at', null)
    .is('revoked_at', null)
    .gt('expires_at', nowIso)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (inviteError) {
    return { status: 'failed' };
  }

  if (!invite || !isWorkspaceRole(invite.role as string)) {
    return { status: 'no_invite' };
  }

  const invitedRole = normaliseWorkspaceRole(invite.role as WorkspaceRole);
  const existing = memberships.find((row) => row.workspace_id === invite.workspace_id);

  if (existing && existing.revoked_at === null && isWorkspaceRole(existing.role)) {
    await upsertProfile(admin, user);
    await admin
      .from('workspace_invites')
      .update({ accepted_at: nowIso, accepted_by: user.id })
      .eq('id', invite.id)
      .is('accepted_at', null);

    return { role: normaliseWorkspaceRole(existing.role), status: 'already_active' };
  }

  if (existing && existing.revoked_at !== null) {
    const inviteCreatedMs = invite.created_at ? Date.parse(invite.created_at as string) : 0;
    const revokedMs = Date.parse(existing.revoked_at);

    if (!inviteCreatedMs || Number.isNaN(revokedMs) || inviteCreatedMs <= revokedMs) {
      await admin
        .from('workspace_invites')
        .update({ revoked_at: nowIso })
        .eq('id', invite.id)
        .is('accepted_at', null);

      return { status: 'unauthorized' };
    }

    const profileSaved = await upsertProfile(admin, user);

    if (!profileSaved) {
      return { status: 'failed' };
    }

    const { error: reinstateError } = await admin
      .from('workspace_memberships')
      .update({
        created_at: nowIso,
        created_by: (invite.created_by as string | null) ?? null,
        revoked_at: null,
        revoked_by: null,
        role: invitedRole
      })
      .eq('workspace_id', invite.workspace_id)
      .eq('user_id', user.id);

    if (reinstateError) {
      return { status: 'failed' };
    }

    await admin
      .from('workspace_invites')
      .update({ accepted_at: nowIso, accepted_by: user.id })
      .eq('id', invite.id)
      .is('accepted_at', null);

    await admin.from('audit_events').insert({
      action: 'workspace_invite_accepted',
      actor_user_id: user.id,
      metadata: { provider: 'google', reinstated: true, role: invitedRole },
      target_id: user.id,
      target_type: 'workspace_membership',
      workspace_id: invite.workspace_id
    });

    return { role: invitedRole, status: 'reinstated' };
  }

  const profileSaved = await upsertProfile(admin, user);

  if (!profileSaved) {
    return { status: 'failed' };
  }

  const { error: insertError } = await admin.from('workspace_memberships').insert({
    created_by: (invite.created_by as string | null) ?? null,
    role: invitedRole,
    user_id: user.id,
    workspace_id: invite.workspace_id
  });

  if (insertError) {
    if (insertError.code === '23505') {
      const { data: conflictMembership, error: conflictError } = await admin
        .from('workspace_memberships')
        .select('role, revoked_at')
        .eq('workspace_id', invite.workspace_id)
        .eq('user_id', user.id)
        .maybeSingle();

      if (conflictError || !conflictMembership) {
        return { status: 'failed' };
      }

      if (conflictMembership.revoked_at === null && isWorkspaceRole(conflictMembership.role)) {
        return { role: normaliseWorkspaceRole(conflictMembership.role), status: 'already_active' };
      }

      return { status: 'unauthorized' };
    }

    return { status: 'failed' };
  }

  await admin
    .from('workspace_invites')
    .update({ accepted_at: nowIso, accepted_by: user.id })
    .eq('id', invite.id)
    .is('accepted_at', null);

  await admin.from('audit_events').insert({
    action: 'workspace_invite_accepted',
    actor_user_id: user.id,
    metadata: { provider: 'google', role: invitedRole },
    target_id: user.id,
    target_type: 'workspace_membership',
    workspace_id: invite.workspace_id
  });

  return { role: invitedRole, status: 'created' };
}

async function claimGoogleWorkspaceInvite(
  admin: SupabaseClient,
  user: GoogleAuthUser,
  email: string,
  memberships: MembershipRow[]
): Promise<InviteClaimResult> {
  if (typeof admin.rpc === 'function') {
    const { data, error } = await admin.rpc('claim_google_workspace_invite', {
      invited_email: email,
      invited_full_name: deriveGoogleProfileFullName(user),
      invited_user_id: user.id
    });

    if (error) {
      if (error.code === 'PGRST202') {
        return claimInviteFallback(admin, user, email, memberships);
      }

      return { status: 'failed' };
    }

    const payload = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
    const status = typeof payload?.status === 'string' ? payload.status : '';
    const role = typeof payload?.role === 'string' ? payload.role : '';

    if (
      (status === 'created' || status === 'reinstated' || status === 'already_active') &&
      isWorkspaceRole(role)
    ) {
      return { role: normaliseWorkspaceRole(role), status };
    }

    if (status === 'no_invite') {
      return { status: 'no_invite' };
    }

    if (status === 'unauthorized' || status === 'access_unavailable') {
      return { status: 'unauthorized' };
    }

    return { status: 'failed' };
  }

  return claimInviteFallback(admin, user, email, memberships);
}

export async function ensureGoogleWorkspaceAccess(
  user: GoogleAuthUser,
  adminClient?: SupabaseClient
): Promise<GoogleWorkspaceAccessOutcome> {
  const email = normaliseEmail(user.email ?? '');

  if (!hasVerifiedGoogleIdentity(user) || !email) {
    return { ok: false, reason: 'unauthorized' };
  }

  let admin: SupabaseClient;

  try {
    admin = adminClient ?? createSupabaseAdminClient();
  } catch {
    return { ok: false, reason: 'google_failed' };
  }

  const { data: memberships, error: membershipsError } = await admin
    .from('workspace_memberships')
    .select('workspace_id, role, revoked_at, created_at')
    .eq('user_id', user.id);

  if (membershipsError) {
    return { ok: false, reason: 'google_failed' };
  }

  const rows: MembershipRow[] = Array.isArray(memberships) ? (memberships as MembershipRow[]) : [];

  // Existing active memberships remain unchanged in storage.
  const activeMembership = rows.find((row) => row.revoked_at === null && isWorkspaceRole(row.role));

  if (activeMembership) {
    await upsertProfile(admin, user);

    return {
      ok: true,
      provisioned: false,
      role: normaliseWorkspaceRole(activeMembership.role as WorkspaceRole)
    };
  }

  // Invited emails receive the role assigned to them when they sign in with Google.
  const claim = await claimGoogleWorkspaceInvite(admin, user, email, rows);

  if (
    claim.status === 'created' ||
    claim.status === 'reinstated' ||
    claim.status === 'already_active'
  ) {
    return {
      ok: true,
      provisioned: claim.status !== 'already_active',
      role: claim.role
    };
  }

  if (claim.status === 'failed') {
    return { ok: false, reason: 'google_failed' };
  }

  // Revoked members without a new invitation are never reinstated.
  if (rows.length > 0) {
    return { ok: false, reason: 'unauthorized' };
  }

  const workspaceCheck = await hasAnyWorkspace(admin);

  if (workspaceCheck.error) {
    return { ok: false, reason: 'google_failed' };
  }

  if (!workspaceCheck.exists) {
    return { ok: false, reason: 'workspace_unavailable' };
  }

  return { ok: false, reason: 'unauthorized' };
}
