import type { AssignedWorkspaceRole } from '$lib/access';
import { getV2RoleMeta } from '$lib/v2-roles';

export function assignedRoleLanding(role: AssignedWorkspaceRole): string {
  return getV2RoleMeta(role).defaultHref;
}

function isWithin(pathname: string, root: string): boolean {
  return pathname === root || pathname.startsWith(`${root}/`);
}

/** Returns a safe landing when a page is outside the assigned role's workspace. */
export function assignedRoleRedirect(role: AssignedWorkspaceRole, pathname: string): string | null {
  if (pathname === '/offline' || isWithin(pathname, '/api') || isWithin(pathname, '/auth')) {
    return null;
  }

  if (pathname === '/') return assignedRoleLanding(role);

  const shared =
    isWithin(pathname, '/home-v2/feedback') || /^\/home-v2\/resources\/?$/.test(pathname);
  const attendance = isWithin(pathname, '/home-v2/attendance');
  const schools =
    isWithin(pathname, '/home-v2/schools/healing') ||
    isWithin(pathname, '/home-v2/schools/marriage-counseling');
  const personDetail = /^\/home-v2\/people\/(?!add\/?$|import\/?$)[^/]+\/?$/.test(pathname);
  const adminArea =
    pathname === '/home-v2' ||
    isWithin(pathname, '/settings') ||
    isWithin(pathname, '/home-v2/settings') ||
    isWithin(pathname, '/people') ||
    isWithin(pathname, '/home-v2/people') ||
    isWithin(pathname, '/home-v2/finance') ||
    isWithin(pathname, '/home-v2/resources') ||
    isWithin(pathname, '/home-v2/announcements');

  if (
    shared ||
    (role === 'admin' && (adminArea || attendance || schools)) ||
    (role === 'facilitator' && (attendance || personDetail)) ||
    (role === 'school_facilitator' && schools)
  ) {
    return null;
  }

  return assignedRoleLanding(role);
}
