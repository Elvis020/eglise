import { fail } from '@sveltejs/kit';
import {
  configuredSiteUrl,
  createSupabaseRecoveryClient,
  isPrototypeAuthMode
} from '$lib/server/supabase';
import type { Actions } from './$types';

export type ActionData = {
  email?: string;
  error?: string;
  field?: 'email';
  sent?: true;
};

function validEmail(value: string): boolean {
  return /^\S+@\S+\.\S+$/.test(value);
}

export const actions: Actions = {
  default: async (event) => {
    const formData = await event.request.formData();
    const email = String(formData.get('email') ?? '')
      .trim()
      .toLocaleLowerCase();

    if (!validEmail(email)) {
      return fail(400, {
        email,
        error: 'Enter a valid email address.',
        field: 'email' as const
      });
    }

    if (isPrototypeAuthMode()) {
      return fail(503, { email, error: 'Password recovery is not available in this prototype.' });
    }

    const supabase = createSupabaseRecoveryClient(event);

    if (!supabase) {
      return fail(503, {
        email,
        error: 'Password recovery is not configured yet.'
      });
    }

    const callbackUrl = new URL('/auth/recovery/callback', configuredSiteUrl(event.url.origin));

    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl.toString()
    });

    // Auth providers can report delivery and throttling errors only after
    // finding an account. Keep this response identical to the unknown-email
    // case so the endpoint cannot become an account-discovery oracle.

    return { email, sent: true };
  }
};
