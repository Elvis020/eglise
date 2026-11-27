import { redirect } from '@sveltejs/kit';
import { clearSupabaseRecoveryCookies, createSupabaseRecoveryClient } from '$lib/server/supabase';
import { clearRecoveryGrant, storeVerifiedRecoveryGrant } from '$lib/server/password-recovery';
import type { RequestHandler } from './$types';

const invalidDestination = '/auth/recovery/reset?invalid=1';

export const GET: RequestHandler = async (event) => {
  clearRecoveryGrant(event);

  const code = event.url.searchParams.get('code');
  const supabase = createSupabaseRecoveryClient(event);

  if (!code || !supabase) {
    clearSupabaseRecoveryCookies(event);
    throw redirect(303, invalidDestination);
  }

  let grantStored = false;

  try {
    const flowId = event.url.searchParams.get('sb_flow_id');
    const { data, error } = await supabase.auth.exchangeCodeForSession(
      code,
      flowId ? { flowId } : undefined
    );
    const recoveryExchange = data as typeof data & { redirectType?: string | null };

    if (!error && recoveryExchange.redirectType === 'recovery' && data.session && data.user) {
      grantStored = await storeVerifiedRecoveryGrant(event, data.session, data.user.id);
    }
  } catch {
    grantStored = false;
  } finally {
    clearSupabaseRecoveryCookies(event);
  }

  if (!grantStored) {
    clearRecoveryGrant(event);

    throw redirect(303, invalidDestination);
  }

  throw redirect(303, '/auth/recovery/reset');
};
