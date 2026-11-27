import { createServerClient } from '@supabase/ssr';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from '$env/dynamic/private';
import type { RequestEvent } from '@sveltejs/kit';

function requiredEnvironmentValue(name: keyof typeof env): string | null {
  const value = env[name]?.trim();

  return value || null;
}

export function isPrototypeAuthMode(): boolean {
  return requiredEnvironmentValue('EGLISE_AUTH_MODE') === 'prototype';
}

export function isSupabaseAuthConfigured(): boolean {
  if (isPrototypeAuthMode()) {
    return false;
  }

  return Boolean(
    requiredEnvironmentValue('SUPABASE_URL') && requiredEnvironmentValue('SUPABASE_PUBLISHABLE_KEY')
  );
}

export function isAuthenticationConfigurationValid(): boolean {
  return isPrototypeAuthMode() || isSupabaseAuthConfigured();
}

export function createSupabaseServerClient(event: RequestEvent): SupabaseClient | null {
  const url = requiredEnvironmentValue('SUPABASE_URL');
  const publishableKey = requiredEnvironmentValue('SUPABASE_PUBLISHABLE_KEY');

  if (!url || !publishableKey) {
    return null;
  }

  return createServerClient(url, publishableKey, {
    cookies: {
      getAll: () => event.cookies.getAll(),
      setAll: (cookies) => {
        cookies.forEach(({ name, options, value }) => {
          event.cookies.set(name, value, { ...options, path: '/' });
        });
      }
    }
  });
}

const RECOVERY_AUTH_COOKIE_NAME = 'eglise-recovery-auth';

/**
 * Creates an isolated PKCE client for password recovery. Its verifier and the
 * temporary session produced while exchanging a recovery code never share the
 * application's normal authentication cookie namespace.
 */
export function createSupabaseRecoveryClient(event: RequestEvent): SupabaseClient | null {
  if (isPrototypeAuthMode()) {
    return null;
  }

  const url = requiredEnvironmentValue('SUPABASE_URL');
  const publishableKey = requiredEnvironmentValue('SUPABASE_PUBLISHABLE_KEY');

  if (!url || !publishableKey) {
    return null;
  }

  return createServerClient(url, publishableKey, {
    cookieOptions: {
      httpOnly: true,
      maxAge: 15 * 60,
      name: RECOVERY_AUTH_COOKIE_NAME,
      path: '/auth/recovery',
      sameSite: 'lax',
      secure: event.url.protocol === 'https:'
    },
    cookies: {
      getAll: () => event.cookies.getAll(),
      setAll: (cookies) => {
        cookies.forEach(({ name, options, value }) => {
          event.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            maxAge: Math.min(options.maxAge ?? 15 * 60, 15 * 60),
            path: '/auth/recovery',
            sameSite: 'lax',
            secure: event.url.protocol === 'https:'
          });
        });
      }
    }
  });
}

export function clearSupabaseRecoveryCookies(event: RequestEvent): void {
  event.cookies.getAll().forEach(({ name }) => {
    if (name.startsWith(RECOVERY_AUTH_COOKIE_NAME)) {
      event.cookies.delete(name, { path: '/auth/recovery' });
    }
  });
}

export function createSupabaseAdminClient(): SupabaseClient {
  const url = requiredEnvironmentValue('SUPABASE_URL');
  const serviceRoleKey = requiredEnvironmentValue('SUPABASE_SERVICE_ROLE_KEY');

  if (!url || !serviceRoleKey) {
    throw new Error('Supabase administrator configuration is incomplete.');
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
}

export function invitationEncryptionSecret(): string {
  const secret =
    requiredEnvironmentValue('EGLISE_INVITE_ENCRYPTION_KEY') ??
    requiredEnvironmentValue('SUPABASE_SERVICE_ROLE_KEY');

  if (!secret) {
    throw new Error('Invitation encryption configuration is incomplete.');
  }

  return secret;
}

export function passwordRecoveryEncryptionSecret(): string | null {
  return (
    requiredEnvironmentValue('EGLISE_RECOVERY_ENCRYPTION_KEY') ??
    requiredEnvironmentValue('EGLISE_INVITE_ENCRYPTION_KEY') ??
    requiredEnvironmentValue('SUPABASE_SERVICE_ROLE_KEY')
  );
}

export function configuredSiteUrl(fallback: string): string {
  return requiredEnvironmentValue('PUBLIC_SITE_URL') ?? fallback;
}
