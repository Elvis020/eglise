import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
  buildLoginErrorRedirect,
  ensureGoogleWorkspaceAccess,
  OAUTH_NEXT_COOKIE_NAME
} from '$lib/server/google-auth';
import { safeNextPath } from '$lib/server/navigation';
import { isPrototypeAuthMode } from '$lib/server/supabase';
import { invalidateWorkspaceAccessForUser } from '$lib/server/workspace-access-cache';

export const GET: RequestHandler = async ({ cookies, locals, url }) => {
  const cookieNext = cookies.get(OAUTH_NEXT_COOKIE_NAME) ?? null;

  cookies.delete(OAUTH_NEXT_COOKIE_NAME, { path: '/auth/callback' });

  const next = safeNextPath(cookieNext ?? url.searchParams.get('next'));

  if (isPrototypeAuthMode() || !locals.supabase) {
    throw redirect(303, buildLoginErrorRedirect('google_not_configured', next));
  }

  const oauthError = url.searchParams.get('error');

  if (oauthError) {
    const errorCode = oauthError === 'access_denied' ? 'google_cancelled' : 'google_failed';

    throw redirect(303, buildLoginErrorRedirect(errorCode, next));
  }

  const code = url.searchParams.get('code');

  if (!code || !locals.supabase) {
    throw redirect(303, buildLoginErrorRedirect('google_failed', next));
  }

  const flowId = url.searchParams.get('sb_flow_id');
  const { data, error: exchangeError } = await locals.supabase.auth.exchangeCodeForSession(
    code,
    flowId ? { flowId } : undefined
  );

  if (exchangeError || !data.user) {
    throw redirect(303, buildLoginErrorRedirect('google_failed', next));
  }

  const access = await ensureGoogleWorkspaceAccess(data.user);

  if (!access.ok) {
    await locals.supabase.auth.signOut();
    invalidateWorkspaceAccessForUser(data.user.id);

    throw redirect(303, buildLoginErrorRedirect(access.reason, next));
  }

  invalidateWorkspaceAccessForUser(data.user.id);

  throw redirect(303, next);
};
