import { beforeEach, describe, expect, it, vi } from 'vitest';

const authMode = vi.hoisted(() => ({ prototype: false }));
const adminState = vi.hoisted(() => ({ client: null as unknown }));
const cacheMocks = vi.hoisted(() => ({
  invalidateUser: vi.fn()
}));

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
  deriveGoogleProfileFullName,
  ensureGoogleWorkspaceAccess,
  googleLoginErrorMessage,
  hasGoogleOAuthSessionClaims,
  hasVerifiedGoogleIdentity,
  isUnauthorizedLoginError,
  OAUTH_NEXT_COOKIE_NAME
} from '../src/lib/server/google-auth';
import { POST as googleSignIn } from '../src/routes/auth/google/+server';
import { GET as authCallback } from '../src/routes/auth/callback/+server';

type MockTables = {
  auditInserts: Array<Record<string, unknown>>;
  inviteUpdates: Array<{ id: string; payload: Record<string, unknown> }>;
  membershipInserts: Array<Record<string, unknown>>;
  membershipUpdates: Array<Record<string, unknown>>;
  memberships: Array<{
    created_at?: string | null;
    revoked_at: string | null;
    role: string;
    workspace_id: string;
  }>;
  pendingInvite?: {
    created_at?: string | null;
    created_by: string | null;
    id: string;
    role: string;
    workspace_id: string;
  } | null;
  profileUpserts: Array<Record<string, unknown>>;
  rpcError?: { code?: string; message?: string } | null;
  rpcResult?: Record<string, unknown> | null;
  workspace?: { id: string } | null;
};

function createAdminMock(overrides: Partial<MockTables> = {}) {
  const state: MockTables = {
    auditInserts: [],
    inviteUpdates: [],
    membershipInserts: [],
    membershipUpdates: [],
    memberships: [],
    pendingInvite: null,
    profileUpserts: [],
    rpcError: { code: 'PGRST202', message: 'Function not deployed yet' },
    rpcResult: null,
    workspace: { id: '11111111-1111-4111-8111-111111111111' },
    ...overrides
  };

  const client = {
    from(table: string) {
      if (table === 'workspace_memberships') {
        return {
          insert: vi.fn((payload: Record<string, unknown>) => {
            state.membershipInserts.push(payload);

            return Promise.resolve({ error: null });
          }),
          select() {
            return {
              eq: vi.fn().mockResolvedValue({ data: state.memberships, error: null })
            };
          },
          update(payload: Record<string, unknown>) {
            state.membershipUpdates.push(payload);

            return {
              eq() {
                return {
                  eq: vi.fn().mockResolvedValue({ error: null })
                };
              }
            };
          }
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
    },
    rpc: vi.fn().mockImplementation(() =>
      Promise.resolve({
        data: state.rpcResult,
        error: state.rpcError
      })
    )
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
    authMode.prototype = false;
    adminState.client = null;
    vi.clearAllMocks();
  });

  it('recognises unauthorized login error codes for 401 handling', () => {
    expect(isUnauthorizedLoginError('unauthorized')).toBe(true);
    expect(isUnauthorizedLoginError('access_unavailable')).toBe(true);
    expect(isUnauthorizedLoginError('google_cancelled')).toBe(false);
    expect(isUnauthorizedLoginError(null)).toBe(false);
  });

  it('maps only allowlisted OAuth error codes to user-facing messages', () => {
    expect(googleLoginErrorMessage('google_cancelled')).toContain('cancelled');
    expect(googleLoginErrorMessage('unauthorized')).toContain('does not have a role');
    expect(googleLoginErrorMessage('access_unavailable')).toContain('does not have a role');
    expect(googleLoginErrorMessage('arbitrary_injected_text')).toBeNull();
    expect(googleLoginErrorMessage(null)).toBeNull();
  });

  it('verifies Google identity and supports linked legacy email+google accounts', () => {
    expect(
      hasVerifiedGoogleIdentity({
        app_metadata: { provider: 'email', providers: ['email', 'google'] },
        email: 'existing@gmail.com',
        email_confirmed_at: '2026-10-05T10:00:00Z',
        id: 'user-linked',
        identities: [
          { provider: 'email' },
          {
            identity_data: { email: 'existing@gmail.com', email_verified: true },
            provider: 'google'
          }
        ]
      })
    ).toBe(true);

    expect(
      hasVerifiedGoogleIdentity({
        app_metadata: { provider: 'email', providers: ['email'] },
        email: 'password.only@gmail.com',
        email_confirmed_at: '2026-10-05T10:00:00Z',
        id: 'user-password',
        identities: [{ provider: 'email' }]
      })
    ).toBe(false);

    expect(
      hasVerifiedGoogleIdentity({
        app_metadata: { provider: 'google' },
        email: 'unconfirmed@gmail.com',
        email_confirmed_at: null,
        id: 'user-unconfirmed'
      })
    ).toBe(false);

    expect(
      hasVerifiedGoogleIdentity({
        app_metadata: { provider: 'google' },
        email: 'omitted-confirmed@gmail.com',
        id: 'user-omitted-confirmed'
      })
    ).toBe(false);

    expect(
      hasVerifiedGoogleIdentity({
        app_metadata: { provider: 'google' },
        email: 'primary@gmail.com',
        email_confirmed_at: '2026-12-03T10:00:00Z',
        id: 'user-mismatch',
        identities: [
          {
            identity_data: { email: 'other@gmail.com', email_verified: true },
            provider: 'google'
          }
        ]
      })
    ).toBe(false);
  });

  it('accepts only OAuth Google session claims and rejects legacy password session claims', () => {
    expect(
      hasGoogleOAuthSessionClaims({
        amr: [{ method: 'oauth', timestamp: 1700000000 }],
        app_metadata: { provider: 'google', providers: ['google'] }
      })
    ).toBe(true);

    expect(
      hasGoogleOAuthSessionClaims({
        amr: [{ method: 'oauth', timestamp: 1700000000 }],
        app_metadata: { provider: 'email', providers: ['email', 'google'] }
      })
    ).toBe(true);

    expect(
      hasGoogleOAuthSessionClaims({
        amr: [{ method: 'password', timestamp: 1700000000 }],
        app_metadata: { provider: 'email', providers: ['email', 'google'] }
      })
    ).toBe(false);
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
    vi.clearAllMocks();
  });

  it('preserves existing active user roles across linked email+google accounts', async () => {
    for (const role of [
      'owner',
      'people_administrator',
      'people_editor',
      'people_viewer'
    ] as const) {
      const mock = createAdminMock({
        memberships: [
          {
            revoked_at: null,
            role,
            workspace_id: '11111111-1111-4111-8111-111111111111'
          }
        ]
      });

      const outcome = await ensureGoogleWorkspaceAccess(
        {
          app_metadata: { provider: 'email', providers: ['email', 'google'] },
          email: `${role}@gmail.com`,
          email_confirmed_at: '2026-10-05T10:00:00Z',
          id: `user-${role}`,
          user_metadata: { full_name: 'Existing Member' }
        },
        mock.client
      );

      expect(outcome).toEqual({ ok: true, provisioned: false, role });
      expect(mock.state.membershipInserts).toHaveLength(0);
    }
  });

  it('claims a pending email-and-role invitation via the atomic RPC', async () => {
    const mock = createAdminMock({
      rpcError: null,
      rpcResult: {
        role: 'people_editor',
        status: 'created',
        workspace_id: '11111111-1111-4111-8111-111111111111'
      }
    });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'invited.editor@gmail.com',
        email_confirmed_at: '2026-12-03T12:00:00Z',
        id: 'user-invited',
        user_metadata: { full_name: 'Invited Editor' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: true, provisioned: true, role: 'people_editor' });
  });

  it('reinstates a previously removed member when re-invited after revocation', async () => {
    const mock = createAdminMock({
      memberships: [
        {
          revoked_at: '2026-11-01T10:00:00Z',
          role: 'people_viewer',
          workspace_id: '11111111-1111-4111-8111-111111111111'
        }
      ],
      pendingInvite: {
        created_at: '2026-12-03T12:00:00Z',
        created_by: 'user-owner',
        id: 'invite-reinstate',
        role: 'people_administrator',
        workspace_id: '11111111-1111-4111-8111-111111111111'
      }
    });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'reinvited@gmail.com',
        email_confirmed_at: '2026-12-03T12:05:00Z',
        id: 'user-reinvited',
        user_metadata: { full_name: 'Reinvited Admin' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: true, provisioned: true, role: 'people_administrator' });
    expect(mock.state.membershipUpdates).toHaveLength(1);
    expect(mock.state.membershipUpdates[0]).toMatchObject({
      revoked_at: null,
      revoked_by: null,
      role: 'people_administrator'
    });
  });

  it('denies a revoked member when no newer invitation exists', async () => {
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
        email_confirmed_at: '2026-11-01T09:00:00Z',
        id: 'user-revoked',
        user_metadata: { full_name: 'Revoked User' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: false, reason: 'unauthorized' });
    expect(mock.state.membershipInserts).toHaveLength(0);
  });

  it('returns unauthorized when a Google user has no role or invitation', async () => {
    const mock = createAdminMock();

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'uninvited@gmail.com',
        email_confirmed_at: '2026-12-03T12:00:00Z',
        id: 'user-uninvited',
        user_metadata: { full_name: 'Uninvited User' }
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: false, reason: 'unauthorized' });
    expect(mock.state.membershipInserts).toHaveLength(0);
  });

  it('reports workspace_unavailable when no workspace has been bootstrapped', async () => {
    const mock = createAdminMock({ workspace: null });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'someone@gmail.com',
        email_confirmed_at: '2026-12-03T12:00:00Z',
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

  it('exchanges the OAuth code, claims invited role, and redirects to the stored destination', async () => {
    const mock = createAdminMock({
      rpcError: null,
      rpcResult: {
        role: 'people_administrator',
        status: 'created',
        workspace_id: '11111111-1111-4111-8111-111111111111'
      }
    });

    adminState.client = mock.client;

    const cookies = createCookieJar({ [OAUTH_NEXT_COOKIE_NAME]: '/attendance?tab=open' });
    const exchangeCodeForSession = vi.fn().mockResolvedValue({
      data: {
        user: {
          app_metadata: { provider: 'google' },
          email: 'invited.admin@gmail.com',
          email_confirmed_at: '2026-12-03T12:00:00Z',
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
    expect(cacheMocks.invalidateUser).toHaveBeenCalledWith('user-callback-1');
  });

  it('signs out and redirects to /login?error=unauthorized when a Google user has no role', async () => {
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
                    email: 'no.role@gmail.com',
                    email_confirmed_at: '2026-12-03T12:00:00Z',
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
      location: '/login?error=unauthorized',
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
