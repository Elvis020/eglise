import { beforeEach, describe, expect, it, vi } from 'vitest';

const envState = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>
}));
const authMode = vi.hoisted(() => ({ prototype: false }));
const adminState = vi.hoisted(() => ({ client: null as unknown }));
const cacheMocks = vi.hoisted(() => ({
  invalidateUser: vi.fn()
}));

vi.mock('$env/dynamic/private', () => ({ env: envState.env }));

vi.mock('$lib/server/supabase', () => ({
  createSupabaseAdminClient: () => {
    if (!adminState.client) {
      throw new Error('Supabase administrator configuration is incomplete.');
    }

    return adminState.client;
  },
  isPrototypeAuthMode: () => authMode.prototype
}));

vi.mock('$lib/server/workspace-access-cache', () => ({
  invalidateWorkspaceAccessForUser: cacheMocks.invalidateUser
}));

import {
  defaultGoogleWorkspaceRole,
  deriveGoogleProfileFullName,
  ensureGoogleWorkspaceAccess,
  googleLoginErrorMessage,
  isGoogleOpenAccessEnabled,
  OAUTH_NEXT_COOKIE_NAME
} from '../src/lib/server/google-auth';
import { POST as googleSignIn } from '../src/routes/auth/google/+server';
import { GET as authCallback } from '../src/routes/auth/callback/+server';

type MockTables = {
  auditInserts: Array<Record<string, unknown>>;
  inviteUpdates: Array<{ payload: Record<string, unknown>; id: string }>;
  membershipInserts: Array<Record<string, unknown>>;
  membershipInsertError?: { code?: string; message?: string } | null;
  membershipAfterConflict?: { revoked_at: string | null } | null;
  memberships: Array<{ workspace_id: string; role: string; revoked_at: string | null }>;
  pendingInvite?: {
    id: string;
    workspace_id: string;
    role: string;
    created_by: string | null;
  } | null;
  profileUpserts: Array<Record<string, unknown>>;
  workspace?: { id: string } | null;
};

function createAdminMock(overrides: Partial<MockTables> = {}) {
  const state: MockTables = {
    auditInserts: [],
    inviteUpdates: [],
    membershipInserts: [],
    memberships: [],
    pendingInvite: null,
    profileUpserts: [],
    workspace: { id: '11111111-1111-4111-8111-111111111111' },
    ...overrides
  };

  const client = {
    from(table: string) {
      if (table === 'workspace_memberships') {
        return {
          select(columns: string) {
            if (columns === 'revoked_at') {
              return {
                eq() {
                  return {
                    eq() {
                      return {
                        maybeSingle: vi.fn().mockResolvedValue({
                          data: state.membershipAfterConflict ?? null,
                          error: null
                        })
                      };
                    }
                  };
                }
              };
            }

            return {
              eq: vi.fn().mockResolvedValue({ data: state.memberships, error: null })
            };
          },
          insert: vi.fn((payload: Record<string, unknown>) => {
            state.membershipInserts.push(payload);

            return Promise.resolve({ error: state.membershipInsertError ?? null });
          })
        };
      }

      if (table === 'workspace_invites') {
        return {
          select() {
            const chain = {
              eq: () => chain,
              gt: () => chain,
              is: () => chain,
              limit: () => chain,
              maybeSingle: vi.fn().mockResolvedValue({ data: state.pendingInvite, error: null }),
              order: () => chain
            };

            return chain;
          },
          update(payload: Record<string, unknown>) {
            return {
              eq(_col: string, id: string) {
                return {
                  is: vi.fn(() => {
                    state.inviteUpdates.push({ id, payload });

                    return Promise.resolve({ error: null });
                  })
                };
              }
            };
          }
        };
      }

      if (table === 'workspaces') {
        return {
          select() {
            const chain = {
              eq: () => chain,
              limit: () => chain,
              maybeSingle: vi.fn().mockResolvedValue({ data: state.workspace, error: null }),
              order: () => chain
            };

            return chain;
          }
        };
      }

      if (table === 'profiles') {
        return {
          upsert: vi.fn((payload: Record<string, unknown>) => {
            state.profileUpserts.push(payload);

            return Promise.resolve({ error: null });
          })
        };
      }

      if (table === 'audit_events') {
        return {
          insert: vi.fn((payload: Record<string, unknown>) => {
            state.auditInserts.push(payload);

            return Promise.resolve({ error: null });
          })
        };
      }

      throw new Error(`Unexpected table: ${table}`);
    }
  };

  return { client: client as never, state };
}

function createCookieJar(initial: Record<string, string> = {}) {
  const store = new Map(Object.entries(initial));

  return {
    delete: vi.fn((name: string) => {
      store.delete(name);
    }),
    get: vi.fn((name: string) => store.get(name)),
    set: vi.fn((name: string, value: string) => {
      store.set(name, value);
    }),
    store
  };
}

describe('google-auth helpers', () => {
  beforeEach(() => {
    for (const key of Object.keys(envState.env)) {
      delete envState.env[key];
    }
    authMode.prototype = false;
    adminState.client = null;
    vi.clearAllMocks();
  });

  it('defaults temporary open Google access to enabled and disables cleanly via env', () => {
    expect(isGoogleOpenAccessEnabled()).toBe(true);

    envState.env.EGLISE_GOOGLE_OPEN_ACCESS = 'false';
    expect(isGoogleOpenAccessEnabled()).toBe(false);

    envState.env.EGLISE_GOOGLE_OPEN_ACCESS = '0';
    expect(isGoogleOpenAccessEnabled()).toBe(false);

    envState.env.EGLISE_GOOGLE_OPEN_ACCESS = 'true';
    expect(isGoogleOpenAccessEnabled()).toBe(true);
  });

  it('defaults auto-provisioned Google role to people_administrator and never allows owner', () => {
    expect(defaultGoogleWorkspaceRole()).toBe('people_administrator');

    envState.env.EGLISE_GOOGLE_DEFAULT_ROLE = 'people_viewer';
    expect(defaultGoogleWorkspaceRole()).toBe('people_viewer');

    envState.env.EGLISE_GOOGLE_DEFAULT_ROLE = 'owner';
    expect(defaultGoogleWorkspaceRole()).toBe('people_administrator');
  });

  it('maps only allowlisted OAuth error codes to user-facing messages', () => {
    expect(googleLoginErrorMessage('google_cancelled')).toContain('cancelled');
    expect(googleLoginErrorMessage('access_unavailable')).toContain('not available');
    expect(googleLoginErrorMessage('arbitrary_injected_text')).toBeNull();
    expect(googleLoginErrorMessage(null)).toBeNull();
  });

  it('derives a valid profile name from Google metadata or email fallback', () => {
    expect(
      deriveGoogleProfileFullName({
        email: 'ama@gmail.com',
        id: 'user-1',
        user_metadata: { full_name: '  Ama   Owusu  ' }
      })
    ).toBe('Ama Owusu');

    expect(
      deriveGoogleProfileFullName({
        email: 'kojo@gmail.com',
        id: 'user-2',
        user_metadata: { name: 'Kojo Mensah' }
      })
    ).toBe('Kojo Mensah');

    expect(
      deriveGoogleProfileFullName({
        email: 'member@gmail.com',
        id: 'user-3',
        user_metadata: {}
      })
    ).toBe('member');
  });
});

describe('ensureGoogleWorkspaceAccess', () => {
  beforeEach(() => {
    for (const key of Object.keys(envState.env)) {
      delete envState.env[key];
    }
    vi.clearAllMocks();
  });

  it('allows an existing active workspace member without re-provisioning', async () => {
    const mock = createAdminMock({
      memberships: [
        {
          revoked_at: null,
          role: 'owner',
          workspace_id: '11111111-1111-4111-8111-111111111111'
        }
      ]
    });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'owner@gmail.com',
        id: 'user-owner',
        user_metadata: { full_name: 'Workspace Owner' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: true, provisioned: false, role: 'owner' });
    expect(mock.state.membershipInserts).toHaveLength(0);
  });

  it('never reinstates a revoked workspace membership', async () => {
    const mock = createAdminMock({
      memberships: [
        {
          revoked_at: '2026-11-01T10:00:00Z',
          role: 'people_editor',
          workspace_id: '11111111-1111-4111-8111-111111111111'
        }
      ]
    });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'revoked@gmail.com',
        id: 'user-revoked',
        user_metadata: { full_name: 'Revoked User' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: false, reason: 'access_unavailable' });
    expect(mock.state.membershipInserts).toHaveLength(0);
  });

  it('provisions any Google account into the workspace while temporary open access is enabled', async () => {
    const mock = createAdminMock();

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'new.person@gmail.com',
        id: 'user-google-1',
        user_metadata: { full_name: 'Ama Owusu' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: true, provisioned: true, role: 'people_administrator' });
    expect(mock.state.profileUpserts).toEqual([{ full_name: 'Ama Owusu', id: 'user-google-1' }]);
    expect(mock.state.membershipInserts).toEqual([
      {
        created_by: null,
        role: 'people_administrator',
        user_id: 'user-google-1',
        workspace_id: '11111111-1111-4111-8111-111111111111'
      }
    ]);
    expect(mock.state.auditInserts).toHaveLength(1);
    expect(mock.state.auditInserts[0]).toMatchObject({
      action: 'google_workspace_access_granted',
      actor_user_id: 'user-google-1'
    });
  });

  it('honors a pending workspace invitation even after open Google access is turned off', async () => {
    envState.env.EGLISE_GOOGLE_OPEN_ACCESS = 'false';

    const mock = createAdminMock({
      pendingInvite: {
        created_by: 'user-owner',
        id: 'invite-1',
        role: 'people_administrator',
        workspace_id: '11111111-1111-4111-8111-111111111111'
      }
    });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'invited@gmail.com',
        id: 'user-invited',
        user_metadata: { full_name: 'Invited Admin' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: true, provisioned: true, role: 'people_administrator' });
    expect(mock.state.membershipInserts[0]).toMatchObject({
      created_by: 'user-owner',
      role: 'people_administrator',
      user_id: 'user-invited'
    });
    expect(mock.state.inviteUpdates).toHaveLength(1);
    expect(mock.state.inviteUpdates[0]?.id).toBe('invite-1');
  });

  it('denies uninvited Google accounts when temporary open access is disabled', async () => {
    envState.env.EGLISE_GOOGLE_OPEN_ACCESS = 'false';
    const mock = createAdminMock();

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'uninvited@gmail.com',
        id: 'user-uninvited',
        user_metadata: { full_name: 'Uninvited User' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: false, reason: 'access_unavailable' });
    expect(mock.state.membershipInserts).toHaveLength(0);
  });

  it('reports workspace_unavailable when no workspace has been bootstrapped', async () => {
    const mock = createAdminMock({ workspace: null });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'someone@gmail.com',
        id: 'user-1',
        user_metadata: { full_name: 'Someone' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: false, reason: 'workspace_unavailable' });
  });
});

describe('Google OAuth endpoints', () => {
  beforeEach(() => {
    for (const key of Object.keys(envState.env)) {
      delete envState.env[key];
    }
    authMode.prototype = false;
    adminState.client = null;
    vi.clearAllMocks();
  });

  it('starts Google OAuth using the current origin callback and stores a safe next path cookie', async () => {
    const cookies = createCookieJar();
    const signInWithOAuth = vi.fn().mockResolvedValue({
      data: { url: 'https://supabase.test/auth/v1/authorize?provider=google' },
      error: null
    });
    const body = new FormData();

    body.set('next', '/reports?period=month');

    await expect(
      googleSignIn({
        cookies,
        locals: { supabase: { auth: { signInWithOAuth } } },
        request: new Request('https://eglise.test/auth/google', { body, method: 'POST' }),
        url: new URL('https://eglise.test/auth/google')
      } as never)
    ).rejects.toMatchObject({
      location: 'https://supabase.test/auth/v1/authorize?provider=google',
      status: 303
    });

    expect(signInWithOAuth).toHaveBeenCalledWith({
      options: {
        queryParams: { prompt: 'select_account' },
        redirectTo: 'https://eglise.test/auth/callback',
        skipBrowserRedirect: true
      },
      provider: 'google'
    });
    expect(cookies.set).toHaveBeenCalledWith(
      OAUTH_NEXT_COOKIE_NAME,
      '/reports?period=month',
      expect.objectContaining({
        httpOnly: true,
        path: '/auth/callback',
        sameSite: 'lax',
        secure: true
      })
    );
  });

  it('exchanges the OAuth code, provisions access, and redirects to the stored destination', async () => {
    const mock = createAdminMock();

    adminState.client = mock.client;

    const cookies = createCookieJar({ [OAUTH_NEXT_COOKIE_NAME]: '/attendance?tab=open' });
    const exchangeCodeForSession = vi.fn().mockResolvedValue({
      data: {
        user: {
          app_metadata: { provider: 'google' },
          email: 'google.user@gmail.com',
          id: 'user-callback-1',
          user_metadata: { full_name: 'Google User' }
        }
      },
      error: null
    });

    await expect(
      authCallback({
        cookies,
        locals: {
          supabase: {
            auth: {
              exchangeCodeForSession,
              signOut: vi.fn()
            }
          }
        },
        url: new URL('https://eglise.test/auth/callback?code=oauth-code-1&sb_flow_id=flow-9')
      } as never)
    ).rejects.toMatchObject({
      location: '/attendance?tab=open',
      status: 303
    });

    expect(cookies.delete).toHaveBeenCalledWith(OAUTH_NEXT_COOKIE_NAME, {
      path: '/auth/callback'
    });
    expect(exchangeCodeForSession).toHaveBeenCalledWith('oauth-code-1', { flowId: 'flow-9' });
    expect(mock.state.membershipInserts).toHaveLength(1);
    expect(cacheMocks.invalidateUser).toHaveBeenCalledWith('user-callback-1');
  });

  it('signs out and redirects to login when Google workspace access is denied', async () => {
    envState.env.EGLISE_GOOGLE_OPEN_ACCESS = 'false';

    const mock = createAdminMock();

    adminState.client = mock.client;

    const cookies = createCookieJar();
    const signOut = vi.fn().mockResolvedValue({ error: null });

    await expect(
      authCallback({
        cookies,
        locals: {
          supabase: {
            auth: {
              exchangeCodeForSession: vi.fn().mockResolvedValue({
                data: {
                  user: {
                    app_metadata: { provider: 'google' },
                    email: 'blocked@gmail.com',
                    id: 'user-blocked',
                    user_metadata: { full_name: 'Blocked User' }
                  }
                },
                error: null
              }),
              signOut
            }
          }
        },
        url: new URL('https://eglise.test/auth/callback?code=oauth-code-2')
      } as never)
    ).rejects.toMatchObject({
      location: '/login?error=access_unavailable',
      status: 303
    });

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('returns a friendly cancellation error when the user cancels Google sign-in', async () => {
    const cookies = createCookieJar({ [OAUTH_NEXT_COOKIE_NAME]: '/home-v2' });

    await expect(
      authCallback({
        cookies,
        locals: { supabase: { auth: {} } },
        url: new URL('https://eglise.test/auth/callback?error=access_denied')
      } as never)
    ).rejects.toMatchObject({
      location: '/login?error=google_cancelled',
      status: 303
    });
  });
});
