import { redirect, type RequestHandler } from '@sveltejs/kit';
import { buildLoginErrorRedirect, ensureGoogleWorkspaceAccess } from '$lib/server/google-auth';
import { safeNextPath } from '$lib/server/navigation';
import {
  consumeGoogleSignInAttempt,
  isGoogleFlowId,
  matchesGoogleSignInProof,
  stageGoogleCallback
} from '$lib/server/google-sign-in-gate';
import { isPrototypeAuthMode } from '$lib/server/supabase';
import { invalidateWorkspaceAccessForUser } from '$lib/server/workspace-access-cache';

export const GET: RequestHandler = async ({ cookies, locals, url }) => {
  const flowIds = url.searchParams.getAll('sb_flow_id');
  const flowId = flowIds.length === 1 && isGoogleFlowId(flowIds[0]) ? flowIds[0] : null;
  const attempt = flowId ? consumeGoogleSignInAttempt(cookies, flowId) : null;
  const next = attempt?.next ?? safeNextPath(url.searchParams.get('next'));

  if (isPrototypeAuthMode() || !locals.supabase) {
    throw redirect(303, buildLoginErrorRedirect('google_not_configured', next));
  }

  const oauthError = url.searchParams.get('error');

  if (oauthError) {
    const errorCode = oauthError === 'access_denied' ? 'google_cancelled' : 'google_failed';

    throw redirect(303, buildLoginErrorRedirect(errorCode, next));
  }

  const code = url.searchParams.get('code');

  if (!code) {
    throw redirect(303, buildLoginErrorRedirect('google_failed', next));
  }

  if (!attempt || !flowId) {
    throw redirect(303, buildLoginErrorRedirect('google_restart', next));
  }

  const { client, commit } = stageGoogleCallback(cookies);

  if (!client) {
    throw redirect(303, buildLoginErrorRedirect('google_not_configured', next));
  }

  const { data, error: exchangeError } = await client.auth.exchangeCodeForSession(code, { flowId });

  if (exchangeError || !data.user) {
    throw redirect(303, buildLoginErrorRedirect('google_failed', next));
  }

  let proofError: 'google_email_mismatch' | 'google_failed' | undefined;

  try {
    if (
      !data.user.email ||
      !(await matchesGoogleSignInProof(attempt.proof, data.user.email, flowId, next))
    ) {
      proofError = 'google_email_mismatch';
    }
  } catch {
    proofError = 'google_failed';
  }

  if (proofError) {
    await client.auth.signOut({ scope: 'local' });
    invalidateWorkspaceAccessForUser(data.user.id);

    throw redirect(303, buildLoginErrorRedirect(proofError, next));
  }

  const access = await ensureGoogleWorkspaceAccess(data.user);

  if (!access.ok) {
    await client.auth.signOut({ scope: 'local' });
    invalidateWorkspaceAccessForUser(data.user.id);

    throw redirect(303, buildLoginErrorRedirect(access.reason, next));
  }

  commit();
  invalidateWorkspaceAccessForUser(data.user.id);

  throw redirect(303, next);
};
