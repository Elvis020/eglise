import { googleLoginErrorMessage, isUnauthorizedLoginError } from '$lib/server/google-auth';
import { safeNextPath } from '$lib/server/navigation';
import { isPrototypeAuthMode } from '$lib/server/supabase';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ setHeaders, url }) => {
  const errorParam = url.searchParams.get('error');
  const unauthorized = isUnauthorizedLoginError(errorParam);

  if (errorParam) {
    setHeaders({ 'cache-control': 'private, no-store' });
  }

  return {
    authMode: isPrototypeAuthMode() ? ('prototype' as const) : ('supabase' as const),
    next: safeNextPath(url.searchParams.get('next')),
    oauthError: googleLoginErrorMessage(errorParam),
    unauthorized
  };
};
