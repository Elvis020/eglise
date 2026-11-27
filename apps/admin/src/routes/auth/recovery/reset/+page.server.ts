import { fail, redirect } from '@sveltejs/kit';
import { clearRecoveryGrant, createVerifiedRecoveryClient } from '$lib/server/password-recovery';
import type { Actions, PageServerLoad } from './$types';

export type ActionData = {
  error?: string;
  field?: 'confirmPassword' | 'password';
};

export const load: PageServerLoad = async (event) => {
  const recovery = await createVerifiedRecoveryClient(event);

  if (!recovery) {
    clearRecoveryGrant(event);
  }

  return { canReset: Boolean(recovery) };
};

export const actions: Actions = {
  default: async (event) => {
    const formData = await event.request.formData();
    const password = String(formData.get('password') ?? '');
    const confirmPassword = String(formData.get('confirmPassword') ?? '');

    if (password.length < 12) {
      return fail(400, {
        error: 'Use a password with at least 12 characters.',
        field: 'password' as const
      });
    }

    if (password !== confirmPassword) {
      return fail(400, {
        error: 'Your passwords do not match.',
        field: 'confirmPassword' as const
      });
    }

    const recovery = await createVerifiedRecoveryClient(event);

    if (!recovery) {
      clearRecoveryGrant(event);

      return fail(403, { error: 'This password-reset link is no longer valid.' });
    }

    const { error } = await recovery.client.auth.updateUser({ password });

    if (error) {
      if (error.status === 401 || error.status === 403) {
        clearRecoveryGrant(event);

        return fail(403, { error: 'This password-reset link is no longer valid.' });
      }

      if (error.code === 'weak_password' || error.code === 'same_password') {
        return fail(400, {
          error:
            error.code === 'weak_password'
              ? 'Choose a stronger password.'
              : 'Choose a password different from your current password.',
          field: 'password' as const
        });
      }

      return fail(503, { error: 'We could not update your password. Please try again.' });
    }

    try {
      await recovery.client.auth.signOut({ scope: 'local' });
    } catch {
      // The password change already succeeded. Local cookies are cleared below.
    } finally {
      clearRecoveryGrant(event);
    }

    throw redirect(303, '/login?reset=success');
  }
};
