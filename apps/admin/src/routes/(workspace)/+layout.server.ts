import { error } from '@sveltejs/kit';
import { buildPeopleAccess, type WorkspaceRole } from '$lib/access';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ parent }) => {
  const parentData = await parent();
  const peopleAccess = buildPeopleAccess(
    parentData.authMode,
    parentData.workspace?.role as WorkspaceRole | undefined
  );

  if (!peopleAccess) {
    throw error(403, 'Your workspace access is not available.');
  }

  return { peopleAccess };
};
