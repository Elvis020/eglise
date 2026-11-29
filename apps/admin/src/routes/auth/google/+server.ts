import { redirect, type RequestHandler } from '@sveltejs/kit';
import {
  buildLoginErrorRedirect,
  OAUTH_NEXT_COOKIE_MAX_AGE,
  OAUTH_NEXT_COOKIE_NAME
} from '$lib/server/google-auth';
import { safeNextPath } from '$lib/server/navigation';
import { isPrototypeAuthMode } from '$lib/server/supabase';

export const POST: RequestHandler = async ({ cookies, locals, request, url }) => {
  let rawNext: string | null = url.searchParams.get('next');

  try {
    const formData = await request.formData();
    const formNext = formData.get('next');

    if (typeof formNext === 'string') {
      rawNext = formNext;
    }
  } catch {
    // Allow empty POST bodies without failing sign-in initiation.
  }

  const next = safeNextPath(rawNext);

  if (isPrototypeAuthMode() || !locals.supabase) {
    throw redirect(303, buildLoginErrorRedirect('google_not_configured', next));
  }

  const callbackUrl = new URL('/auth/callback', url.origin);
  const { data, error } = await locals.supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      queryParams: {
        prompt: 'select_account'
      },
      redirectTo: callbackUrl.toString(),
      skipBrowserRedirect: true
    }
  });

  if (error || !data?.url) {
    throw redirect(303, buildLoginErrorRedirect('google_failed', next));
  }

  cookies.set(OAUTH_NEXT_COOKIE_NAME, next, {
    httpOnly: true,
    maxAge: OAUTH_NEXT_COOKIE_MAX_AGE,
    path: '/auth/callback',
    sameSite: 'lax',
    secure: url.protocol === 'https:'
  });

  throw redirect(303, data.url);
};
