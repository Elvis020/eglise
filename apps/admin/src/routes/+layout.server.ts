import type { LayoutServerLoad } from './$types';
import { env } from '$env/dynamic/private';
import { isPrototypeAuthMode } from '$lib/server/supabase';

export const load: LayoutServerLoad = async ({ locals }) => {
  if (isPrototypeAuthMode()) {
    return {
      authMode: 'prototype' as const,
      largeDemo: env.EGLISE_DEMO_DATA?.trim() === 'large',
      user: null,
      workspace: null
    };
  }

  if (!locals.user || !locals.workspace) {
    return { authMode: 'supabase' as const, largeDemo: false, user: null, workspace: null };
  }

  let feedbackUnreadCount = 0;

  if (locals.supabase) {
    try {
      const { data, error } = await locals.supabase.rpc('count_unread_workspace_feedback', {
        candidate_workspace_id: locals.workspace.id
      });

      if (!error && Number.isSafeInteger(data) && Number(data) >= 0)
        feedbackUnreadCount = Number(data);
    } catch {
      // Read receipts may not be deployed yet; client refresh remains the fallback.
    }
  }

  return {
    authMode: 'supabase' as const,
    largeDemo: false,
    user: {
      email: locals.user.email ?? '',
      id: locals.user.id,
      name:
        typeof locals.user.user_metadata.full_name === 'string' &&
        locals.user.user_metadata.full_name.trim()
          ? locals.user.user_metadata.full_name.trim()
          : typeof locals.user.user_metadata.name === 'string'
            ? locals.user.user_metadata.name.trim()
            : ''
    },
    workspace: locals.workspace,
    feedbackUnreadCount
  };
};
