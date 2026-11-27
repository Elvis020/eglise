import { beforeEach, describe, expect, it, vi } from 'vitest';

const recoveryClient = vi.hoisted(() => ({ current: null as object | null }));
const authMode = vi.hoisted(() => ({ prototype: false }));
const recoveryGrant = vi.hoisted(() => ({
  clear: vi.fn(),
  create: vi.fn(),
  store: vi.fn()
}));
const recoveryCookies = vi.hoisted(() => ({ clear: vi.fn() }));

vi.mock('$lib/server/supabase', () => ({
  clearSupabaseRecoveryCookies: recoveryCookies.clear,
  configuredSiteUrl: (fallback: string) => fallback,
  createSupabaseRecoveryClient: () => recoveryClient.current,
  isPrototypeAuthMode: () => authMode.prototype
}));

vi.mock('$lib/server/password-recovery', () => ({
  clearRecoveryGrant: recoveryGrant.clear,
  createVerifiedRecoveryClient: recoveryGrant.create,
  storeVerifiedRecoveryGrant: recoveryGrant.store
}));

import { actions as forgotActions } from '../src/routes/forgot-password/+page.server';
import { GET as recoveryCallback } from '../src/routes/auth/recovery/callback/+server';
import { actions as resetActions } from '../src/routes/auth/recovery/reset/+page.server';

function requestWithForm(path: string, values: Record<string, string>): Request {
  const form = new FormData();

  Object.entries(values).forEach(([name, value]) => form.set(name, value));

  return new Request(`https://eglise.test${path}`, { body: form, method: 'POST' });
}

function event(path: string, request = new Request(`https://eglise.test${path}`)) {
  return {
    cookies: { delete: vi.fn(), get: vi.fn(), getAll: vi.fn(() => []), set: vi.fn() },
    request,
    url: new URL(`https://eglise.test${path}`)
  } as never;
}

describe('password recovery', () => {
  beforeEach(() => {
    authMode.prototype = false;
    recoveryClient.current = null;
    vi.clearAllMocks();
  });

  it('masks provider delivery failures with the same sent response', async () => {
    const resetPasswordForEmail = vi.fn().mockResolvedValue({
      error: { message: 'SMTP rejected recipient', status: 500 }
    });

    recoveryClient.current = {
      auth: {
        resetPasswordForEmail
      }
    };

    const result = await forgotActions.default(
      event('/forgot-password', requestWithForm('/forgot-password', { email: 'member@church.org' }))
    );

    expect(result).toEqual({ email: 'member@church.org', sent: true });
    expect(resetPasswordForEmail).toHaveBeenCalledWith('member@church.org', {
      redirectTo: 'https://eglise.test/auth/recovery/callback'
    });
  });

  it('never calls Supabase recovery from prototype mode', async () => {
    const resetPasswordForEmail = vi.fn();

    authMode.prototype = true;
    recoveryClient.current = { auth: { resetPasswordForEmail } };

    const result = await forgotActions.default(
      event('/forgot-password', requestWithForm('/forgot-password', { email: 'member@church.org' }))
    );

    expect(result).toMatchObject({
      data: { error: 'Password recovery is not available in this prototype.' },
      status: 503
    });
    expect(resetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('only stores a grant after the SDK verified a recovery-specific exchange', async () => {
    recoveryGrant.store.mockResolvedValue(true);
    recoveryClient.current = {
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({
          data: {
            redirectType: 'signin',
            session: { access_token: 'not-a-recovery-token', refresh_token: 'refresh' },
            user: { id: 'person-1' }
          },
          error: null
        })
      }
    };

    await expect(
      recoveryCallback(event('/auth/recovery/callback?code=code'))
    ).rejects.toMatchObject({
      location: '/auth/recovery/reset?invalid=1'
    });

    expect(recoveryGrant.store).not.toHaveBeenCalled();
    expect(recoveryGrant.clear).toHaveBeenCalled();
    expect(recoveryCookies.clear).toHaveBeenCalled();
  });

  it('does not update a password without a verified recovery grant', async () => {
    recoveryGrant.create.mockResolvedValue(null);
    const updateUser = vi.fn();

    const result = await resetActions.default(
      event(
        '/auth/recovery/reset',
        requestWithForm('/auth/recovery/reset', {
          confirmPassword: 'a-safe-password',
          password: 'a-safe-password'
        })
      )
    );

    expect(result).toMatchObject({
      data: { error: 'This password-reset link is no longer valid.' },
      status: 403
    });
    expect(updateUser).not.toHaveBeenCalled();
  });

  it.each([
    ['weak_password', 'Choose a stronger password.'],
    ['same_password', 'Choose a password different from your current password.']
  ])('keeps provider %s errors beside the password field', async (code, error) => {
    const updateUser = vi.fn().mockResolvedValue({ error: { code, status: 400 } });

    recoveryGrant.create.mockResolvedValue({
      client: { auth: { updateUser } },
      userId: 'person-1'
    });

    const result = await resetActions.default(
      event(
        '/auth/recovery/reset',
        requestWithForm('/auth/recovery/reset', {
          confirmPassword: 'a-safe-password',
          password: 'a-safe-password'
        })
      )
    );

    expect(result).toMatchObject({ data: { error, field: 'password' }, status: 400 });
  });

  it('updates the password, dismisses the recovery session, and clears the grant', async () => {
    const signOut = vi.fn().mockResolvedValue({ error: null });
    const updateUser = vi.fn().mockResolvedValue({ error: null });

    recoveryGrant.create.mockResolvedValue({
      client: { auth: { signOut, updateUser } },
      userId: 'person-1'
    });

    await expect(
      resetActions.default(
        event(
          '/auth/recovery/reset',
          requestWithForm('/auth/recovery/reset', {
            confirmPassword: 'a-safe-password',
            password: 'a-safe-password'
          })
        )
      )
    ).rejects.toMatchObject({ location: '/login?reset=success' });

    expect(updateUser).toHaveBeenCalledWith({ password: 'a-safe-password' });
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(recoveryGrant.clear).toHaveBeenCalled();
  });

  it('completes the reset when local recovery-session dismissal throws', async () => {
    const signOut = vi.fn().mockRejectedValue(new Error('network interrupted'));
    const updateUser = vi.fn().mockResolvedValue({ error: null });

    recoveryGrant.create.mockResolvedValue({
      client: { auth: { signOut, updateUser } },
      userId: 'person-1'
    });

    await expect(
      resetActions.default(
        event(
          '/auth/recovery/reset',
          requestWithForm('/auth/recovery/reset', {
            confirmPassword: 'a-safe-password',
            password: 'a-safe-password'
          })
        )
      )
    ).rejects.toMatchObject({ location: '/login?reset=success' });

    expect(recoveryGrant.clear).toHaveBeenCalled();
  });

  it('validates both password fields before touching a recovery session', async () => {
    recoveryGrant.create.mockClear();

    const result = await resetActions.default(
      event(
        '/auth/recovery/reset',
        requestWithForm('/auth/recovery/reset', {
          confirmPassword: 'different',
          password: 'too-short'
        })
      )
    );

    expect(result).toMatchObject({ data: { field: 'password' }, status: 400 });
    expect(recoveryGrant.create).not.toHaveBeenCalled();
  });
});
