import { fail, redirect } from '@sveltejs/kit';
import { googleLoginErrorMessage, isUnauthorizedLoginError } from '$lib/server/google-auth';
import {
  checkGoogleSignIn,
  createGoogleSignInProof,
  googleSignInCookieName,
  GOOGLE_SIGN_IN_MAX_AGE,
  isGoogleFlowId
} from '$lib/server/google-sign-in-gate';
import { normaliseEmail } from '$lib/server/manual-invites';
import { safeNextPath } from '$lib/server/navigation';
import { isPrototypeAuthMode } from '$lib/server/supabase';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ setHeaders, url }) => {
  const errorParam = url.searchParams.get('error');
  const unauthorized = isUnauthorizedLoginError(errorParam);

  setHeaders({ 'cache-control': 'private, no-store' });

  return {
    authMode: isPrototypeAuthMode() ? ('prototype' as const) : ('supabase' as const),
    next: safeNextPath(url.searchParams.get('next')),
    oauthError: googleLoginErrorMessage(errorParam),
    unauthorized
  };
};

export const actions = {
  google: async ({ cookies, getClientAddress, locals, request, url }) => {
    const form = await request.formData();
    const rawEmail = form.get('email');
    const email = typeof rawEmail === 'string' ? normaliseEmail(rawEmail) : '';
    const rawNext = form.get('next');
    const next = safeNextPath(typeof rawNext === 'string' ? rawNext : url.searchParams.get('next'));

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return fail(400, {
        email: email.slice(0, 254),
        next,
        emailError: 'Enter a valid email address.'
      });
    }

    if (isPrototypeAuthMode() || !locals.supabase) {
      return fail(503, { email, next, signInError: 'Google sign-in is not configured yet.' });
    }

    let googleUrl: string;

    try {
      const eligibility = await checkGoogleSignIn(email, getClientAddress() || 'unknown');

      if (eligibility === 'rate_limited') {
        return fail(429, {
          email,
          next,
          signInError: 'Too many attempts. Try again in five minutes.'
        });
      }

      if (eligibility === 'denied') {
        return fail(403, {
          email,
          next,
          emailError: 'This email doesn’t have access. Ask your workspace owner for an invitation.'
        });
      }

      const { data, error } = await locals.supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          queryParams: { login_hint: email, prompt: 'select_account' },
          redirectTo: new URL('/auth/callback', url.origin).toString(),
          skipBrowserRedirect: true
        }
      });

      if (error || !data.url || !isGoogleFlowId(data.flowId)) {
        return fail(503, {
          email,
          next,
          signInError: 'Couldn’t start Google sign-in. Please try again.'
        });
      }

      googleUrl = data.url;

      const proof = await createGoogleSignInProof(email, data.flowId, next);

      cookies.set(googleSignInCookieName(data.flowId), JSON.stringify({ next, proof }), {
        httpOnly: true,
        maxAge: GOOGLE_SIGN_IN_MAX_AGE,
        path: '/auth/callback',
        sameSite: 'lax',
        secure: url.protocol === 'https:'
      });
    } catch {
      return fail(503, {
        email,
        next,
        signInError: 'Sign-in is temporarily unavailable. Please try again.'
      });
    }

    throw redirect(303, googleUrl);
  }
} satisfies Actions;
