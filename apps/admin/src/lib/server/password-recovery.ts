import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { RequestEvent } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import { passwordRecoveryEncryptionSecret } from './supabase';

const RECOVERY_GRANT_COOKIE_NAME = 'eglise-recovery-grant';
const RECOVERY_ACCESS_TOKEN_COOKIE_NAME = 'eglise-recovery-access-token';
const RECOVERY_REFRESH_TOKEN_COOKIE_NAME = 'eglise-recovery-refresh-token';
const RECOVERY_GRANT_TTL_SECONDS = 15 * 60;

type RecoveryGrant = {
  expiresAt: number;
  tokenHash: string;
  userId: string;
};

function bytesToBase64url(bytes: Uint8Array): string {
  let binary = '';

  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });

  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function base64urlToBytes(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    return null;
  }

  try {
    const padding = '='.repeat((4 - (value.length % 4)) % 4);
    const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/') + padding);

    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function ownedArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);

  copy.set(bytes);

  return copy.buffer;
}

async function signingKey(): Promise<CryptoKey | null> {
  const secret = passwordRecoveryEncryptionSecret();

  if (!secret) {
    return null;
  }

  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { hash: 'SHA-256', name: 'HMAC' },
    false,
    ['sign', 'verify']
  );
}

async function sealGrant(grant: RecoveryGrant): Promise<string | null> {
  const key = await signingKey();

  if (!key) {
    return null;
  }

  const payload = bytesToBase64url(new TextEncoder().encode(JSON.stringify(grant)));
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));

  return `${payload}.${bytesToBase64url(new Uint8Array(signature))}`;
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));

  return bytesToBase64url(new Uint8Array(digest));
}

async function unsealGrant(value: string | undefined): Promise<RecoveryGrant | null> {
  if (!value) {
    return null;
  }

  const [payload, signature, extra] = value.split('.');
  const key = await signingKey();

  if (!payload || !signature || extra || !key) {
    return null;
  }

  const signatureBytes = base64urlToBytes(signature);

  if (!signatureBytes) {
    return null;
  }

  const verified = await crypto.subtle.verify(
    'HMAC',
    key,
    ownedArrayBuffer(signatureBytes),
    new TextEncoder().encode(payload)
  );

  if (!verified) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      new TextDecoder().decode(base64urlToBytes(payload) ?? new Uint8Array())
    );

    if (
      typeof parsed.tokenHash !== 'string' ||
      typeof parsed.userId !== 'string' ||
      typeof parsed.expiresAt !== 'number' ||
      parsed.expiresAt <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return parsed as RecoveryGrant;
  } catch {
    return null;
  }
}

export async function storeVerifiedRecoveryGrant(
  event: RequestEvent,
  session: { access_token: string; expires_at?: number; refresh_token: string },
  userId: string
): Promise<boolean> {
  const expiresAt = Math.min(
    session.expires_at ?? Math.floor(Date.now() / 1000) + RECOVERY_GRANT_TTL_SECONDS,
    Math.floor(Date.now() / 1000) + RECOVERY_GRANT_TTL_SECONDS
  );
  const grant = await sealGrant({
    expiresAt,
    tokenHash: await hashToken(session.access_token),
    userId
  });

  if (!grant) {
    return false;
  }

  const cookieOptions = {
    httpOnly: true,
    maxAge: RECOVERY_GRANT_TTL_SECONDS,
    path: '/auth/recovery',
    sameSite: 'lax' as const,
    secure: event.url.protocol === 'https:'
  };

  event.cookies.set(RECOVERY_ACCESS_TOKEN_COOKIE_NAME, session.access_token, cookieOptions);
  event.cookies.set(RECOVERY_REFRESH_TOKEN_COOKIE_NAME, session.refresh_token, cookieOptions);
  event.cookies.set(RECOVERY_GRANT_COOKIE_NAME, grant, cookieOptions);

  return true;
}

export function clearRecoveryGrant(event: RequestEvent): void {
  event.cookies.delete(RECOVERY_ACCESS_TOKEN_COOKIE_NAME, { path: '/auth/recovery' });
  event.cookies.delete(RECOVERY_REFRESH_TOKEN_COOKIE_NAME, { path: '/auth/recovery' });
  event.cookies.delete(RECOVERY_GRANT_COOKIE_NAME, { path: '/auth/recovery' });
}

export async function createVerifiedRecoveryClient(
  event: RequestEvent
): Promise<{ client: SupabaseClient; userId: string } | null> {
  const grant = await unsealGrant(event.cookies.get(RECOVERY_GRANT_COOKIE_NAME));
  const accessToken = event.cookies.get(RECOVERY_ACCESS_TOKEN_COOKIE_NAME);
  const refreshToken = event.cookies.get(RECOVERY_REFRESH_TOKEN_COOKIE_NAME);
  const url = env.SUPABASE_URL?.trim();
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY?.trim();

  if (
    !grant ||
    !accessToken ||
    !refreshToken ||
    grant.tokenHash !== (await hashToken(accessToken)) ||
    !url ||
    !publishableKey
  ) {
    return null;
  }

  const client = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await client.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken
  });

  if (error || data.user?.id !== grant.userId) {
    return null;
  }

  return { client, userId: grant.userId };
}
