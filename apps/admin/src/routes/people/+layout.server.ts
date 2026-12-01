import { error, redirect } from '@sveltejs/kit';
import {
  buildPeopleAccess,
  canUsePeopleCapability,
  type PeopleCapability,
  type WorkspaceRole
} from '$lib/access';
import type { LayoutServerLoad } from './$types';

function requiredCapability(pathname: string): PeopleCapability | null {
  if (pathname === '/people/add' || pathname.endsWith('/edit') || pathname.endsWith('/journey')) {
    return 'edit';
  }

  if (pathname === '/people/import') return 'import';
  if (pathname.endsWith('/membership')) return 'manage_membership';
  if (pathname.endsWith('/record')) return 'manage_records';

  return null;
}

export const load: LayoutServerLoad = async ({ parent, url }) => {
  const parentData = await parent();
  const role = parentData.workspace?.role as WorkspaceRole | undefined;
  const peopleAccess = buildPeopleAccess(parentData.authMode, role);

  if (!peopleAccess) {
    throw error(403, 'Your workspace access is not available.');
  }

  if (parentData.authMode !== 'prototype' && role) {
    const capability = requiredCapability(url.pathname);

    if (capability && !canUsePeopleCapability(role, capability)) {
      throw redirect(303, '/people');
    }
  }

  return { peopleAccess };
};
