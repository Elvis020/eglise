import { beforeEach, describe, expect, it, vi } from 'vitest';

const authConfig = vi.hoisted(() => ({
  configured: true,
  prototype: false,
  serverClient: null as unknown,
  valid: true
}));

vi.mock('$lib/server/supabase', () => ({
  createSupabaseServerClient: () => authConfig.serverClient,
  isAuthenticationConfigurationValid: () => authConfig.valid,
  isPrototypeAuthMode: () => authConfig.prototype,
  isSupabaseAuthConfigured: () => authConfig.configured
}));

import { handle } from '../src/hooks.server';
import * as loginServer from '../src/routes/login/+page.server';
import { load as acceptInviteLoad } from '../src/routes/accept-invite/+page.server';
import { load as forgotPasswordLoad } from '../src/routes/forgot-password/+page.server';
import { GET as recoveryCallbackGet } from '../src/routes/auth/recovery/callback/+server';
import { load as recoveryResetLoad } from '../src/routes/auth/recovery/reset/+page.server';
import { actions as settingsActions } from '../src/routes/(workspace)/settings/+page.server';
import { resetWorkspaceAccessCacheForTests } from '../src/lib/server/workspace-access-cache';

describe('Google-only auth routes and hooks', () => {
  beforeEach(() => {
    authConfig.configured = true;
    authConfig.prototype = false;
    authConfig.serverClient = null;
    authConfig.valid = true;
    resetWorkspaceAccessCacheForTests();
    vi.clearAllMocks();
  });

  it('exposes only the Google form action on /login and flags 401 unauthorized state', () => {
    expect(Object.keys(loginServer.actions)).toEqual(['google']);

    const headers: Record<string, string> = {};
    const result = loginServer.load({
      setHeaders: (nextHeaders: Record<string, string>) => Object.assign(headers, nextHeaders),
      url: new URL('https://eglise.test/login?error=unauthorized&next=/people')
    } as never) as {
      authMode: string;
      next: string;
      oauthError: string | null;
      unauthorized: boolean;
    };

    expect(result.authMode).toBe('supabase');
    expect(result.unauthorized).toBe(true);
    expect(result.next).toBe('/people');
    expect(result.oauthError).toContain('does not have a role');
    expect(headers['cache-control']).toBe('private, no-store');
  });

  it('redirects retired password recovery and token invite routes to /login', () => {
    expect(() => acceptInviteLoad({} as never)).toThrowError(
      expect.objectContaining({ location: '/login', status: 303 })
    );
    expect(() => forgotPasswordLoad({} as never)).toThrowError(
      expect.objectContaining({ location: '/login', status: 303 })
    );
    expect(() => recoveryCallbackGet({} as never)).toThrowError(
      expect.objectContaining({ location: '/login', status: 303 })
    );
    expect(() => recoveryResetLoad({} as never)).toThrowError(
      expect.objectContaining({ location: '/login', status: 303 })
    );
  });

  it('returns HTTP 401 on HTML GET /login?error=unauthorized while keeping JSON data loads 200', async () => {
    const htmlResponse = await handle({
      event: {
        cookies: { getAll: () => [], set: vi.fn() },
        locals: {},
        request: new Request('https://eglise.test/login?error=unauthorized', { method: 'GET' }),
        url: new URL('https://eglise.test/login?error=unauthorized')
      } as never,
      resolve: async () =>
        new Response('<html><body>No workspace role assigned</body></html>', {
          headers: { 'content-type': 'text/html; charset=utf-8' },
          status: 200
        })
    });

    expect(htmlResponse.status).toBe(401);

    const jsonResponse = await handle({
      event: {
        cookies: { getAll: () => [], set: vi.fn() },
        locals: {},
        request: new Request('https://eglise.test/login?error=unauthorized', { method: 'GET' }),
        url: new URL('https://eglise.test/login?error=unauthorized')
      } as never,
      resolve: async () =>
        new Response('{}', {
          headers: { 'content-type': 'application/json' },
          status: 200
        })
    });

    expect(jsonResponse.status).toBe(200);
  });

  it('clears legacy password sessions in hooks.server.ts and redirects to /login', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });

    authConfig.serverClient = {
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: {
            claims: {
              amr: [{ method: 'password', timestamp: 1700000000 }],
              app_metadata: { provider: 'email', providers: ['email'] },
              session_id: 'legacy-session-1',
              sub: 'user-legacy-1'
            }
          }
        }),
        signOut
      }
    };

    await expect(
      handle({
        event: {
          cookies: { getAll: () => [], set: vi.fn() },
          locals: {},
          request: new Request('https://eglise.test/people', { method: 'GET' }),
          url: new URL('https://eglise.test/people')
        } as never,
        resolve: vi.fn()
      })
    ).rejects.toMatchObject({
      location: '/login?next=%2Fpeople',
      status: 303
    });

    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
  });

  it('returns 503 instead of signing out when getUser fails transiently', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });

    authConfig.serverClient = {
      auth: {
        getClaims: vi.fn().mockResolvedValue({
          data: {
            claims: {
              amr: [{ method: 'oauth', timestamp: 1700000000 }],
              app_metadata: { provider: 'google', providers: ['google'] },
              session_id: 'oauth-session-1',
              sub: 'user-oauth-1'
            }
          }
        }),
        getUser: vi.fn().mockResolvedValue({
          data: { user: null },
          error: { message: 'Upstream timeout', status: 503 }
        }),
        signOut
      }
    };

    await expect(
      handle({
        event: {
          cookies: { getAll: () => [], set: vi.fn() },
          locals: {},
          request: new Request('https://eglise.test/people', { method: 'GET' }),
          url: new URL('https://eglise.test/people')
        } as never,
        resolve: vi.fn()
      })
    ).rejects.toMatchObject({ status: 503 });

    expect(signOut).not.toHaveBeenCalled();
  });

  it('saves direct email-and-role invitations in settings without creating link URLs', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: '22222222-2222-4222-8222-222222222222',
      error: null
    });
    const supabase = {
      from: vi.fn().mockReturnValue({
        select: () => ({
          eq: () => ({
            eq: () => ({
              is: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: { workspace: { id: '11111111-1111-4111-8111-111111111111' } },
                      error: null
                    })
                  })
                })
              })
            })
          })
        })
      }),
      rpc
    };

    const formData = new FormData();

    formData.set('email', '  New.Member@Gmail.com ');
    formData.set('role', 'facilitator');

    const result = await settingsActions.invite({
      locals: {
        supabase,
        user: { email: 'owner@gmail.com', id: 'owner-1' },
        workspace: { id: '11111111-1111-4111-8111-111111111111', role: 'admin' }
      },
      request: new Request('https://eglise.test/settings?/invite', {
        body: formData,
        method: 'POST'
      })
    } as never);

    expect(rpc).toHaveBeenCalledWith(
      'create_workspace_invite',
      expect.objectContaining({
        candidate_workspace_id: '11111111-1111-4111-8111-111111111111',
        invited_email: 'new.member@gmail.com',
        invited_role: 'facilitator'
      })
    );
    expect(result).toEqual({
      accessMessage: 'Invited new.member@gmail.com as Facilitator.',
      invitationId: '22222222-2222-4222-8222-222222222222',
      invitedEmail: 'new.member@gmail.com',
      invitedRole: 'Facilitator'
    });
  });

  it('rejects facilitator invitations before calling the database', async () => {
    const rpc = vi.fn();
    const formData = new FormData();

    formData.set('email', 'person@example.com');
    formData.set('role', 'admin');

    await expect(
      settingsActions.invite({
        locals: {
          supabase: { rpc },
          user: { id: 'facilitator' },
          workspace: { id: 'workspace', role: 'facilitator' }
        },
        request: new Request('https://eglise.test/settings?/invite', {
          body: formData,
          method: 'POST'
        })
      } as never)
    ).rejects.toMatchObject({ status: 403 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['changeRole', 'userId'],
    ['changeInvitationRole', 'invitationId'],
    ['revokeMembership', 'userId'],
    ['revokeInvitation', 'invitationId']
  ] as const)(
    'denies %s when the selected workspace role is Admin, even if another workspace is owned',
    async (action, idField) => {
      const rpc = vi.fn();
      const from = vi.fn();
      const formData = new FormData();

      formData.set(idField, '22222222-2222-4222-8222-222222222222');
      formData.set('role', 'admin');

      await expect(
        settingsActions[action]({
          locals: {
            supabase: { rpc, from },
            user: { id: 'owner-of-another-workspace' },
            workspace: { id: 'selected-workspace', role: 'admin' }
          },
          request: new Request('https://eglise.test/settings', { body: formData, method: 'POST' })
        } as never)
      ).rejects.toMatchObject({ status: 403 });
      expect(from).not.toHaveBeenCalled();
      expect(rpc).not.toHaveBeenCalled();
    }
  );

  it.each([
    ['changeRole', 'userId', 'change_workspace_member_role'],
    ['changeInvitationRole', 'invitationId', 'change_workspace_invite_role']
  ] as const)(
    'persists canonical roles through %s and rejects legacy assignments',
    async (action, idField, rpcName) => {
      const rpc = vi.fn().mockResolvedValue({ error: null });
      const supabase = {
        from: vi.fn().mockReturnValue({
          select: () => ({
            eq: () => ({
              eq: () => ({
                is: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: vi.fn().mockResolvedValue({
                        data: { workspace: { id: '11111111-1111-4111-8111-111111111111' } },
                        error: null
                      })
                    })
                  })
                })
              })
            })
          })
        }),
        rpc
      };
      const formData = new FormData();

      formData.set(idField, '22222222-2222-4222-8222-222222222222');
      formData.set('role', 'school_facilitator');

      const event = () =>
        ({
          locals: {
            supabase,
            user: { id: 'owner-1' },
            workspace: { id: '11111111-1111-4111-8111-111111111111', role: 'owner' }
          },
          request: new Request('https://eglise.test/settings', { body: formData, method: 'POST' })
        }) as never;

      await settingsActions[action](event());
      expect(rpc).toHaveBeenCalledWith(
        rpcName,
        expect.objectContaining({
          candidate_workspace_id: '11111111-1111-4111-8111-111111111111',
          next_role: 'school_facilitator'
        })
      );

      rpc.mockClear();
      formData.set('role', 'people_editor');
      expect(await settingsActions[action](event())).toMatchObject({ status: 400 });
      expect(rpc).not.toHaveBeenCalled();
    }
  );
});
