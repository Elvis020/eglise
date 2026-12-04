import type { Cookies } from '@sveltejs/kit';
import { normaliseEmail } from '$lib/server/manual-invites';
import { safeNextPath } from '$lib/server/navigation';
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
  requiredGoogleSignInSecret
} from '$lib/server/supabase';

export const GOOGLE_SIGN_IN_MAX_AGE = 10 * 60;

const encoder = new TextEncoder();

async function signingKey() {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(requiredGoogleSignInSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function sign(value: string): Promise<string> {
  const signature = await crypto.subtle.sign('HMAC', await signingKey(), encoder.encode(value));

  return Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, '0')).join(
    ''
  );
}

export async function checkGoogleSignIn(email: string, address: string) {
  const clientKey = await sign(`google-sign-in/client/${address}`);
  const { data, error } = await createSupabaseAdminClient().rpc('check_google_sign_in', {
    candidate_email: email,
    client_key: clientKey
  });

  if (error || (data !== 'eligible' && data !== 'denied' && data !== 'rate_limited')) {
    throw new Error('Google sign-in eligibility lookup failed.');
  }

  return data as 'eligible' | 'denied' | 'rate_limited';
}

export function isGoogleFlowId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
}

export function googleSignInCookieName(flowId: string) {
  return `eglise-google-sign-in-${flowId}`;
}

function proofMessage(flowId: string, expires: number, next: string, email: string) {
  return JSON.stringify(['google-sign-in/attempt', flowId, expires, next, normaliseEmail(email)]);
}

export async function createGoogleSignInProof(email: string, flowId: string, next: string) {
  const expires = Math.floor(Date.now() / 1000) + GOOGLE_SIGN_IN_MAX_AGE;
  const signature = await sign(proofMessage(flowId, expires, next, email));

  return `${expires}.${signature}`;
}

export async function matchesGoogleSignInProof(
  proof: string,
  email: string,
  flowId: string,
  next: string
): Promise<boolean> {
  const match = /^(\d{10})\.([0-9a-f]{64})$/.exec(proof);

  if (!match || Number(match[1]) <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const signature = Uint8Array.from(match[2].match(/../g)!, (pair) => parseInt(pair, 16));
  const value = encoder.encode(proofMessage(flowId, Number(match[1]), next, email));

  return crypto.subtle.verify('HMAC', await signingKey(), signature, value);
}

export function consumeGoogleSignInAttempt(cookies: Cookies, flowId: string) {
  const name = googleSignInCookieName(flowId);
  const raw = cookies.get(name);

  if (!raw) {
    return null;
  }

  cookies.delete(name, { path: '/auth/callback' });

  try {
    const { next, proof } = JSON.parse(raw);

    if (typeof next === 'string' && typeof proof === 'string') {
      return { next: safeNextPath(next), proof };
    }
  } catch {
    // An incomplete cookie requires a fresh sign-in.
  }

  return null;
}

// Supabase exchanges persist a session immediately, and local sign-out also clears
// pending PKCE verifiers. Keep both operations request-local until access is granted.
export function stageGoogleCallback(cookies: Cookies) {
  const values = new Map(cookies.getAll().map(({ name, value }) => [name, value]));
  const changes = new Map<string, Parameters<Cookies['set']>>();
  const client = createSupabaseServerClient({
    cookies: {
      getAll: () => Array.from(values, ([name, value]) => ({ name, value })),
      set(name, value, options) {
        changes.set(name, [name, value, options]);

        if (options.maxAge === 0) {
          values.delete(name);
        } else {
          values.set(name, value);
        }
      }
    }
  });

  return {
    client,
    commit() {
      for (const change of changes.values()) {
        cookies.set(...change);
      }
    }
  };
}
