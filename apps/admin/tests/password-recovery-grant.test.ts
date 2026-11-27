import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/server/supabase', () => ({
  passwordRecoveryEncryptionSecret: () => 'test-only-recovery-secret'
}));

vi.mock('$env/dynamic/private', () => ({ env: {} }));

import {
  createVerifiedRecoveryClient,
  storeVerifiedRecoveryGrant
} from '../src/lib/server/password-recovery';

function recoveryEvent() {
  const values = new Map<string, string>();

  return {
    cookies: {
      delete: vi.fn((name: string) => values.delete(name)),
      get: vi.fn((name: string) => values.get(name)),
      set: vi.fn((name: string, value: string) => values.set(name, value))
    },
    url: new URL('https://eglise.test/auth/recovery/reset'),
    values
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('password recovery grant', () => {
  it('rejects a modified token even when its signed grant remains intact', async () => {
    const event = recoveryEvent();
    const stored = await storeVerifiedRecoveryGrant(
      event as never,
      {
        access_token: 'original-access-token',
        expires_at: 4_102_444_800,
        refresh_token: 'refresh'
      },
      'person-1'
    );

    expect(stored).toBe(true);
    event.values.set('eglise-recovery-access-token', 'modified-access-token');

    await expect(createVerifiedRecoveryClient(event as never)).resolves.toBeNull();
  });

  it('rejects an expired signed grant before creating an authenticated client', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));

    const event = recoveryEvent();
    const stored = await storeVerifiedRecoveryGrant(
      event as never,
      {
        access_token: 'access-token',
        expires_at: Math.floor(Date.now() / 1000) + 60,
        refresh_token: 'refresh'
      },
      'person-1'
    );

    expect(stored).toBe(true);
    vi.setSystemTime(new Date('2026-01-01T00:02:00Z'));

    await expect(createVerifiedRecoveryClient(event as never)).resolves.toBeNull();
  });
});
