import { error, redirect, type Handle } from '@sveltejs/kit';
import { isAssignedWorkspaceRole, isWorkspaceRole, normaliseWorkspaceRole } from '$lib/access';
import { assignedRoleRedirect } from '$lib/server/assigned-role-routes';
import {
  buildLoginErrorRedirect,
  hasGoogleOAuthSessionClaims,
  hasVerifiedGoogleIdentity,
  isUnauthorizedLoginError
} from '$lib/server/google-auth';
import {
  createSupabaseServerClient,
  isAuthenticationConfigurationValid,
  isPrototypeAuthMode
} from '$lib/server/supabase';
import {
  cacheWorkspaceAccess,
  invalidateWorkspaceAccessForSession,
  readWorkspaceAccess
} from '$lib/server/workspace-access-cache';

function isPublicAuthRoute(pathname: string): boolean {
  return (
    pathname === '/login' ||
    pathname === '/forgot-password' ||
    pathname === '/signup' ||
    pathname.startsWith('/accept-invite') ||
    pathname.startsWith('/auth/')
  );
}

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.supabase = createSupabaseServerClient(event);
  event.locals.sessionId = null;
  event.locals.user = null;
  event.locals.workspace = null;

  if (!isAuthenticationConfigurationValid()) {
    throw error(503, 'Authentication configuration is incomplete.');
  }

  if (event.locals.supabase) {
    const { data: claimData } = await event.locals.supabase.auth.getClaims();
    const claims = claimData?.claims as Record<string, unknown> | undefined;
    const userId = typeof claims?.sub === 'string' ? claims.sub : null;
    const sessionId = typeof claims?.session_id === 'string' ? claims.session_id : null;

    if (claims && userId && sessionId) {
      if (!hasGoogleOAuthSessionClaims(claims)) {
        invalidateWorkspaceAccessForSession(sessionId);
        await event.locals.supabase.auth.signOut({ scope: 'local' });
      } else {
        event.locals.sessionId = sessionId;
        const cachedAccess = readWorkspaceAccess(sessionId, userId);

        if (cachedAccess) {
          event.locals.user = {
            email: typeof claims.email === 'string' ? claims.email : null,
            id: userId,
            user_metadata:
              claims.user_metadata && typeof claims.user_metadata === 'object'
                ? (claims.user_metadata as Record<string, unknown>)
                : {}
          };
          event.locals.workspace = {
            ...cachedAccess,
            role: normaliseWorkspaceRole(cachedAccess.role)
          };
        } else {
          const {
            data: { user },
            error: userError
          } = await event.locals.supabase.auth.getUser();

          const isTransientUserError =
            Boolean(userError) &&
            (!('status' in userError!) ||
              typeof userError.status !== 'number' ||
              userError.status >= 500);

          if (isTransientUserError) {
            if (!isPublicAuthRoute(event.url.pathname)) {
              throw error(503, 'Unable to verify your session.');
            }
          } else if (!user || user.id !== userId || !hasVerifiedGoogleIdentity(user)) {
            invalidateWorkspaceAccessForSession(sessionId);
            await event.locals.supabase.auth.signOut({ scope: 'local' });
            event.locals.sessionId = null;
          } else {
            const { data: membership, error: membershipError } = await event.locals.supabase
              .from('workspace_memberships')
              .select('role, workspace:workspaces(id, name)')
              .eq('user_id', user.id)
              .is('revoked_at', null)
              .order('created_at', { ascending: true })
              .limit(1)
              .maybeSingle();

            if (membershipError) {
              if (!isPublicAuthRoute(event.url.pathname)) {
                throw error(503, 'Unable to verify workspace access.');
              }
            } else {
              const workspace = Array.isArray(membership?.workspace)
                ? membership.workspace[0]
                : membership?.workspace;

              if (!membership || !workspace || !isWorkspaceRole(membership.role)) {
                invalidateWorkspaceAccessForSession(sessionId);
                await event.locals.supabase.auth.signOut({ scope: 'local' });
                event.locals.sessionId = null;

                if (!isPublicAuthRoute(event.url.pathname)) {
                  const destination = `${event.url.pathname}${event.url.search}`;

                  throw redirect(303, buildLoginErrorRedirect('unauthorized', destination));
                }
              } else {
                event.locals.user = {
                  email: user.email ?? null,
                  id: user.id,
                  user_metadata: user.user_metadata
                };
                event.locals.workspace = {
                  id: workspace.id as string,
                  name: workspace.name as string,
                  role: normaliseWorkspaceRole(membership.role)
                };
                cacheWorkspaceAccess(sessionId, user.id, event.locals.workspace);
              }
            }
          }
        }
      }
    }
  }

  if (!isPrototypeAuthMode() && !event.locals.user && !isPublicAuthRoute(event.url.pathname)) {
    const destination = `${event.url.pathname}${event.url.search}`;

    throw redirect(303, `/login?next=${encodeURIComponent(destination)}`);
  }

  const workspaceRole = event.locals.workspace?.role;

  if (
    !isPrototypeAuthMode() &&
    isAssignedWorkspaceRole(workspaceRole) &&
    !isPublicAuthRoute(event.url.pathname) &&
    event.route.id !== null
  ) {
    const destination = assignedRoleRedirect(workspaceRole, event.url.pathname);

    if (destination && destination !== event.url.pathname) {
      throw redirect(
        303,
        event.url.pathname === '/' ? destination + event.url.search : destination
      );
    }
  }

  const response = await resolve(event);

  if (
    !isPrototypeAuthMode() &&
    event.url.pathname === '/login' &&
    event.request.method === 'GET' &&
    isUnauthorizedLoginError(event.url.searchParams.get('error')) &&
    response.status === 200 &&
    response.headers.get('content-type')?.includes('text/html')
  ) {
    return new Response(response.body, {
      headers: response.headers,
      status: 401
    });
  }

  return response;
};
