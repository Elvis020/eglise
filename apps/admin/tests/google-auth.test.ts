import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect, type Cookies } from '@sveltejs/kit';
import { createHash } from 'node:crypto';

const authMode = vi.hoisted(() => ({ prototype: false }));
const adminState = vi.hoisted(() => ({ client: null as unknown }));
const createCallbackClient = vi.hoisted(() => vi.fn());
const getSignInSecret = vi.hoisted(() => vi.fn(() => 'test-only-google-sign-in-secret-for-vitest'));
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
  createSupabaseServerClient: createCallbackClient,
  isPrototypeAuthMode: () => authMode.prototype,
  requiredGoogleSignInSecret: getSignInSecret
}));

vi.mock('$lib/server/workspace-access-cache', () => ({
  invalidateWorkspaceAccessForUser: cacheMocks.invalidateUser
}));

vi.mock('$env/dynamic/private', () => ({
  env: {
    SUPABASE_URL: 'https://project.supabase.test',
    SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  }
}));

import {
  deriveGoogleProfileFullName,
  ensureGoogleWorkspaceAccess,
  googleLoginErrorMessage,
  hasGoogleOAuthSessionClaims,
  hasVerifiedGoogleIdentity,
  isUnauthorizedLoginError
} from '../src/lib/server/google-auth';
import {
  createGoogleSignInProof,
  googleSignInCookieName,
  matchesGoogleSignInProof
} from '../src/lib/server/google-sign-in-gate';
import { POST as legacyGoogleSignIn } from '../src/routes/auth/google/+server';
import { GET as authCallback } from '../src/routes/auth/callback/+server';
import { actions as loginActions } from '../src/routes/login/+page.server';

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
    getAll: () => Array.from(store, ([name, value]) => ({ name, value })),
    set: vi.fn((name: string, value: string, options?: { maxAge?: number }) => {
      if (options?.maxAge === 0) {
        store.delete(name);
      } else {
        store.set(name, value);
      }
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
      'admin',
      'facilitator',
      'school_facilitator',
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

      expect(outcome).toEqual({
        ok: true,
        provisioned: false,
        role: role === 'people_administrator' ? 'admin' : role
      });
      expect(mock.state.membershipInserts).toHaveLength(0);
    }
  });

  it.each([
    'admin',
    'facilitator',
    'school_facilitator',
    'people_administrator',
    'people_editor'
  ] as const)('claims an invitation with role %s via the atomic RPC', async (role) => {
    const mock = createAdminMock({
      rpcError: null,
      rpcResult: {
        role,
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

    expect(outcome).toEqual({
      ok: true,
      provisioned: true,
      role: role === 'people_administrator' ? 'admin' : role
    });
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

    expect(outcome).toEqual({ ok: true, provisioned: true, role: 'admin' });
    expect(mock.state.membershipUpdates).toHaveLength(1);
    expect(mock.state.membershipUpdates[0]).toMatchObject({
      revoked_at: null,
      revoked_by: null,
      role: 'admin'
    });
  });

  it('writes the canonical Admin role when accepting an older invite through the fallback', async () => {
    const mock = createAdminMock({
      pendingInvite: {
        created_by: 'user-owner',
        id: 'invite-admin',
        role: 'people_administrator',
        workspace_id: '11111111-1111-4111-8111-111111111111'
      }
    });

    const outcome = await ensureGoogleWorkspaceAccess(
      {
        app_metadata: { provider: 'google' },
        email: 'invited@gmail.com',
        email_confirmed_at: '2026-12-03T12:05:00Z',
        id: 'user-invited'
      },
      mock.client
    );

    expect(outcome).toEqual({ ok: true, provisioned: true, role: 'admin' });
    expect(mock.state.membershipInserts[0]).toMatchObject({ role: 'admin' });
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

const authorizeUrl = 'https://supabase.test/auth/v1/authorize?provider=google';
const firstFlow = '1234567890abcdef1234567890abcdef';
const secondFlow = 'abcdef1234567890abcdef1234567890';

function createLoginRequest(
  email: string,
  next = '/attendance?tab=open#service',
  flowId = firstFlow,
  cookies = createCookieJar()
) {
  const signInWithOAuth = vi.fn().mockResolvedValue({
    data: { flowId, url: authorizeUrl },
    error: null
  });
  const body = new FormData();

  body.set('email', email);
  body.set('next', next);

  const event = {
    cookies,
    getClientAddress: () => '192.0.2.41',
    locals: { supabase: { auth: { signInWithOAuth } } },
    request: new Request('https://eglise.test/login?/google', { body, method: 'POST' }),
    url: new URL('https://eglise.test/login?/google')
  };

  return { cookies, event, signInWithOAuth };
}

describe('Google sign-in email check', () => {
  beforeEach(() => {
    authMode.prototype = false;
    adminState.client = null;
    vi.clearAllMocks();
  });

  it('starts OAuth for the eligible normalized email and preserves the intended destination', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'eligible', error: null });
    const { cookies, event, signInWithOAuth } = createLoginRequest('  Invited.Admin@GMAIL.com ');

    adminState.client = { rpc };

    await expect(loginActions.google(event as never)).rejects.toMatchObject({
      location: authorizeUrl,
      status: 303
    });

    expect(rpc).toHaveBeenCalledWith('check_google_sign_in', {
      candidate_email: 'invited.admin@gmail.com',
      client_key: expect.stringMatching(/^[0-9a-f]{64}$/)
    });
    expect(signInWithOAuth).toHaveBeenCalledWith({
      options: {
        queryParams: expect.objectContaining({ login_hint: 'invited.admin@gmail.com' }),
        redirectTo: 'https://eglise.test/auth/callback',
        skipBrowserRedirect: true
      },
      provider: 'google'
    });
    expect(cookies.set).toHaveBeenCalledWith(
      googleSignInCookieName(firstFlow),
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        maxAge: expect.any(Number),
        path: '/auth/callback',
        sameSite: 'lax',
        secure: true
      })
    );
    const attempt = JSON.parse(cookies.get(googleSignInCookieName(firstFlow)) ?? '');

    expect(attempt.next).toBe('/attendance?tab=open#service');
    await expect(
      matchesGoogleSignInProof(attempt.proof, 'invited.admin@gmail.com', firstFlow, attempt.next)
    ).resolves.toBe(true);
  });

  it.each(['', 'not-an-email'])(
    'rejects invalid email %j before checking access',
    async (email) => {
      const rpc = vi.fn();
      const { cookies, event, signInWithOAuth } = createLoginRequest(email);

      adminState.client = { rpc };

      await expect(loginActions.google(event as never)).resolves.toMatchObject({
        data: { emailError: expect.any(String) },
        status: 400
      });

      expect(rpc).not.toHaveBeenCalled();
      expect(signInWithOAuth).not.toHaveBeenCalled();
      expect(cookies.set).not.toHaveBeenCalled();
    }
  );

  it.each([
    { decision: 'denied', error: null, field: 'emailError', status: 403 },
    { decision: 'rate_limited', error: null, field: 'signInError', status: 429 },
    { decision: null, error: { message: 'Connection error' }, field: 'signInError', status: 503 }
  ])(
    'keeps the user on the login form with status $status',
    async ({ decision, error, field, status }) => {
      const rpc = vi.fn().mockResolvedValue({ data: decision, error });
      const { cookies, event, signInWithOAuth } = createLoginRequest('google.user@gmail.com');

      adminState.client = { rpc };

      await expect(loginActions.google(event as never)).resolves.toMatchObject({
        data: {
          [field]: expect.any(String),
          email: 'google.user@gmail.com',
          next: '/attendance?tab=open#service'
        },
        status
      });

      expect(rpc).toHaveBeenCalledTimes(1);
      expect(signInWithOAuth).not.toHaveBeenCalled();
      expect(cookies.set).not.toHaveBeenCalled();
    }
  );

  it('redirects the old Google POST to email entry with its safe destination', async () => {
    const destination = '/reports?period=month#attendance';
    const { cookies, event, signInWithOAuth } = createLoginRequest(
      'invited@gmail.com',
      destination
    );
    const url = new URL('https://eglise.test/auth/google');
    const body = await event.request.formData();

    await expect(async () =>
      legacyGoogleSignIn({
        ...event,
        request: new Request(url, { body, method: 'POST' }),
        url
      } as never)
    ).rejects.toMatchObject({
      location: '/login?next=' + encodeURIComponent(destination),
      status: 303
    });

    expect(signInWithOAuth).not.toHaveBeenCalled();
    expect(cookies.set).not.toHaveBeenCalled();
  });
});

async function startAttempt(
  cookies: ReturnType<typeof createCookieJar>,
  email: string,
  flowId = firstFlow,
  next = '/'
) {
  adminState.client = { rpc: vi.fn().mockResolvedValue({ data: 'eligible', error: null }) };

  const { event } = createLoginRequest(email, next, flowId, cookies);

  await expect(loginActions.google(event as never)).rejects.toMatchObject({
    location: authorizeUrl,
    status: 303
  });
}

function finishAttempt(cookies: ReturnType<typeof createCookieJar>, query: string) {
  return authCallback({
    cookies,
    locals: { supabase: {} },
    url: new URL('https://eglise.test/auth/callback?' + query)
  } as never);
}

function mockExchange(email: string) {
  const user = {
    app_metadata: { provider: 'google' },
    email,
    email_confirmed_at: '2026-12-03T12:00:00Z',
    id: 'callback-user',
    user_metadata: { full_name: 'Google User' }
  };
  const exchangeCodeForSession = vi.fn().mockResolvedValue({ data: { user }, error: null });
  const signOut = vi.fn().mockResolvedValue({ error: null });

  createCallbackClient.mockImplementation(
    ({ cookies }: { cookies: Pick<Cookies, 'getAll' | 'set'> }) => ({
      auth: {
        exchangeCodeForSession(code: string, options: { flowId: string }) {
          cookies.set('sdk-session', email, { path: '/' });

          return exchangeCodeForSession(code, options);
        },
        signOut(options: { scope: string }) {
          expect(cookies.getAll()).toContainEqual({ name: 'sdk-session', value: email });
          cookies.set('sdk-session', '', { path: '/', maxAge: 0 });
          cookies.set('another-pending-verifier', '', { path: '/', maxAge: 0 });

          return signOut(options);
        }
      }
    })
  );

  return { exchangeCodeForSession, signOut };
}

function mockInvitedUser() {
  const mock = createAdminMock({
    rpcError: null,
    rpcResult: {
      role: 'people_administrator',
      status: 'created',
      workspace_id: '11111111-1111-4111-8111-111111111111'
    }
  });

  adminState.client = mock.client;
}

describe('Google OAuth callback', () => {
  beforeEach(() => {
    authMode.prototype = false;
    adminState.client = null;
    createCallbackClient.mockReset();
    vi.clearAllMocks();
  });

  it.each(['first@gmail.com', 'second@gmail.com'])(
    'completes overlapping sign-ins in reverse order with a second account of %s',
    async (secondEmail) => {
      const cookies = createCookieJar();

      await startAttempt(cookies, 'first@gmail.com', firstFlow, '/reports?period=month#details');
      await startAttempt(cookies, secondEmail, secondFlow, '/attendance?tab=open');
      mockInvitedUser();

      const second = mockExchange(secondEmail);

      await expect(
        finishAttempt(cookies, 'code=code-2&sb_flow_id=' + secondFlow)
      ).rejects.toMatchObject({
        location: '/attendance?tab=open',
        status: 303
      });
      expect(second.exchangeCodeForSession).toHaveBeenCalledWith('code-2', { flowId: secondFlow });
      expect(cookies.get('sdk-session')).toBe(secondEmail);
      expect(cookies.delete).toHaveBeenCalledWith(googleSignInCookieName(secondFlow), {
        path: '/auth/callback'
      });
      expect(cookies.get(googleSignInCookieName(firstFlow))).toBeDefined();

      const first = mockExchange('first@gmail.com');

      await expect(
        finishAttempt(cookies, 'code=code-1&sb_flow_id=' + firstFlow)
      ).rejects.toMatchObject({
        location: '/reports?period=month#details',
        status: 303
      });
      expect(first.exchangeCodeForSession).toHaveBeenCalledWith('code-1', { flowId: firstFlow });
      expect(cookies.get('sdk-session')).toBe('first@gmail.com');
      expect(cacheMocks.invalidateUser).toHaveBeenCalledWith('callback-user');
    }
  );

  it.each(['first@gmail.com', 'second@gmail.com'])(
    'cancels one attempt while the pending sign-in for %s still completes',
    async (secondEmail) => {
      const cookies = createCookieJar();

      await startAttempt(cookies, 'first@gmail.com', firstFlow, '/reports');
      await startAttempt(cookies, secondEmail, secondFlow, '/attendance');
      await expect(
        finishAttempt(cookies, 'error=access_denied&sb_flow_id=' + firstFlow)
      ).rejects.toMatchObject({
        location: '/login?error=google_cancelled&next=%2Freports',
        status: 303
      });
      expect(cookies.get(googleSignInCookieName(firstFlow))).toBeUndefined();
      expect(createCallbackClient).not.toHaveBeenCalled();
      mockInvitedUser();
      mockExchange(secondEmail);
      await expect(
        finishAttempt(cookies, 'code=code-2&sb_flow_id=' + secondFlow)
      ).rejects.toMatchObject({
        location: '/attendance',
        status: 303
      });
    }
  );

  it.each([
    '',
    '&sb_flow_id=invalid',
    '&sb_flow_id=' + secondFlow,
    '&sb_flow_id=' + firstFlow + '&sb_flow_id=' + secondFlow
  ])(
    'keeps the pending attempt intact when the callback has no matching flow (%s)',
    async (suffix) => {
      const cookies = createCookieJar();

      await startAttempt(cookies, 'first@gmail.com');
      await expect(finishAttempt(cookies, 'code=code-1' + suffix)).rejects.toMatchObject({
        location: '/login?error=google_restart',
        status: 303
      });
      expect(cookies.delete).not.toHaveBeenCalled();
      expect(createCallbackClient).not.toHaveBeenCalled();
    }
  );

  it.each([
    { email: 'other@gmail.com', expectedError: 'google_email_mismatch' },
    { email: 'member@gmail.com', expectedError: 'google_failed' },
    { email: 'member@gmail.com', expectedError: 'unauthorized' }
  ])(
    'signs out the new session and retains other pending verifiers on $expectedError',
    async ({ email, expectedError }) => {
      const cookies = createCookieJar({ 'another-pending-verifier': 'still-valid' });

      await startAttempt(cookies, 'member@gmail.com');
      await startAttempt(cookies, 'next@gmail.com', secondFlow, '/people');

      const { signOut } = mockExchange(email);
      const from = vi.fn();

      adminState.client = expectedError === 'unauthorized' ? createAdminMock().client : { from };

      if (expectedError === 'google_failed') {
        getSignInSecret.mockImplementationOnce(() => {
          throw new Error('Unavailable signing key');
        });
      }

      await expect(
        finishAttempt(cookies, 'code=code-1&sb_flow_id=' + firstFlow)
      ).rejects.toMatchObject({
        location: '/login?error=' + expectedError,
        status: 303
      });
      expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(cookies.get('sdk-session')).toBeUndefined();
      expect(cookies.get('another-pending-verifier')).toBe('still-valid');
      expect(cookies.get(googleSignInCookieName(firstFlow))).toBeUndefined();
      expect(cookies.get(googleSignInCookieName(secondFlow))).toBeDefined();
      expect(from).not.toHaveBeenCalled();

      mockInvitedUser();
      mockExchange('next@gmail.com');
      await expect(
        finishAttempt(cookies, 'code=code-2&sb_flow_id=' + secondFlow)
      ).rejects.toMatchObject({
        location: '/people',
        status: 303
      });
    }
  );

  it('rejects altered, expired or copied sign-in proofs', async () => {
    vi.useFakeTimers();

    try {
      const email = 'member@gmail.com';
      const next = '/people';
      const proof = await createGoogleSignInProof(email, firstFlow, next);
      const replacement = proof.endsWith('0') ? '1' : '0';
      const modified = proof.slice(0, -1) + replacement;

      await expect(matchesGoogleSignInProof(proof, email, firstFlow, next)).resolves.toBe(true);
      await expect(matchesGoogleSignInProof(modified, email, firstFlow, next)).resolves.toBe(false);
      await expect(matchesGoogleSignInProof(proof, email, secondFlow, next)).resolves.toBe(false);
      await expect(matchesGoogleSignInProof(proof, email, firstFlow, '/reports')).resolves.toBe(
        false
      );

      vi.setSystemTime(new Date(Date.now() + 24 * 60 * 60 * 1000));

      await expect(matchesGoogleSignInProof(proof, email, firstFlow, next)).resolves.toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves a real SDK PKCE verifier when a parallel callback signs out locally', async () => {
    const { createSupabaseServerClient } = await vi.importActual<
      typeof import('../src/lib/server/supabase')
    >('../src/lib/server/supabase');
    const cookies = createCookieJar();
    const challenges = new Map<string, string>();
    const returnedFlows: string[] = [];
    const signedOut = vi.fn();

    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init: RequestInit) => {
      const endpoint = new URL(String(input));

      if (endpoint.pathname.endsWith('/logout')) {
        signedOut(endpoint.searchParams.get('scope'));

        return new Response(null, { status: 204 });
      }

      expect(endpoint.pathname).toBe('/auth/v1/token');

      const { auth_code, code_verifier } = JSON.parse(String(init.body));
      const challenge = createHash('sha256').update(code_verifier).digest('base64url');
      const email = auth_code === 'first-code' ? 'different@gmail.com' : 'second@gmail.com';

      expect(challenge).toBe(challenges.get(auth_code));

      return Response.json({
        access_token: 'test-access-' + auth_code,
        refresh_token: 'test-refresh-' + auth_code,
        expires_in: 3600,
        user: {
          id: 'test-user',
          email,
          email_confirmed_at: '2026-12-03T12:00:00Z',
          app_metadata: { provider: 'google' }
        }
      });
    });

    try {
      createCallbackClient.mockImplementation(createSupabaseServerClient);
      adminState.client = { rpc: vi.fn().mockResolvedValue({ data: 'eligible', error: null }) };

      for (const prefix of ['first', 'second']) {
        const { event } = createLoginRequest(
          prefix + '@gmail.com',
          '/' + prefix,
          firstFlow,
          cookies
        );
        const supabase = createSupabaseServerClient({ cookies });
        const result = await loginActions
          .google({ ...event, locals: { supabase } } as never)
          .catch((error: unknown) => error);

        if (!isRedirect(result)) {
          throw new Error('Expected a redirect to the provider.');
        }

        const authorize = new URL(result.location);
        const callback = new URL(authorize.searchParams.get('redirect_to') ?? '');
        const flowId = callback.searchParams.get('sb_flow_id') ?? '';

        expect(flowId).toMatch(/^[0-9a-f]{32}$/);
        returnedFlows.push(flowId);
        challenges.set(prefix + '-code', authorize.searchParams.get('code_challenge') ?? '');
      }

      expect(returnedFlows[0]).not.toBe(returnedFlows[1]);
      await expect(
        finishAttempt(cookies, 'code=first-code&sb_flow_id=' + returnedFlows[0])
      ).rejects.toMatchObject({
        location: '/login?error=google_email_mismatch&next=%2Ffirst'
      });
      expect(signedOut).toHaveBeenCalledWith('local');

      mockInvitedUser();
      await expect(
        finishAttempt(cookies, 'code=second-code&sb_flow_id=' + returnedFlows[1])
      ).rejects.toMatchObject({ location: '/second' });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
