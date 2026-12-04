import { redirect } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ parent }) => {
  const parentData = await parent();
  const canRecord =
    parentData.authMode === 'prototype' ||
    parentData.workspace?.role === 'owner' ||
    parentData.workspace?.role === 'admin' ||
    parentData.workspace?.role === 'people_administrator';

  if (!canRecord) {
    throw redirect(303, '/home-v2/finance/offering');
  }

  return {};
};
