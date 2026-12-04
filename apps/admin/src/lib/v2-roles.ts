import { writable } from 'svelte/store';
import type { FeedbackSource } from '$lib/feedback';
import {
  isAssignedWorkspaceRole,
  normaliseWorkspaceRole,
  workspaceRoleMetadata,
  type WorkspaceRole
} from '$lib/access';
import type { V2NavGroup, V2NavItem } from '$lib/v2-navigation';

export type V2Role = 'owner' | 'admin' | 'facilitator' | 'school_facilitator';

export type V2RoleMeta = {
  canAccessSettings: boolean;
  canRecordOfferings: boolean;
  defaultHref: string;
  defaultSection: string;
  description: string;
  label: string;
  value: V2Role;
};

export const v2RoleDefinitions: V2RoleMeta[] = [
  {
    value: 'owner',
    ...workspaceRoleMetadata.owner,
    defaultHref: '/home-v2/reports/sunday',
    defaultSection: 'Reports',
    canAccessSettings: true,
    canRecordOfferings: false
  },
  {
    value: 'admin',
    ...workspaceRoleMetadata.admin,
    defaultHref: '/home-v2',
    defaultSection: 'People',
    canAccessSettings: false,
    canRecordOfferings: true
  },
  {
    value: 'facilitator',
    ...workspaceRoleMetadata.facilitator,
    defaultHref: '/home-v2/attendance',
    defaultSection: 'People',
    canAccessSettings: false,
    canRecordOfferings: false
  },
  {
    value: 'school_facilitator',
    ...workspaceRoleMetadata.school_facilitator,
    defaultHref: '/home-v2/schools/healing',
    defaultSection: 'Schools',
    canAccessSettings: false,
    canRecordOfferings: false
  }
];

export const allV2Roles: V2Role[] = v2RoleDefinitions.map((role) => role.value);

export function isV2Role(value: string | null | undefined): value is V2Role {
  return allV2Roles.includes(value as V2Role);
}

export function getV2RoleMeta(role: V2Role): V2RoleMeta {
  return v2RoleDefinitions.find((item) => item.value === role) ?? v2RoleDefinitions[1];
}

export function canRecordV2Offerings(
  role: V2Role,
  authMode: 'prototype' | 'supabase',
  workspaceRole?: WorkspaceRole
): boolean {
  return (
    getV2RoleMeta(role).canRecordOfferings &&
    (authMode === 'prototype' ||
      workspaceRole === 'owner' ||
      workspaceRole === 'admin' ||
      workspaceRole === 'people_administrator')
  );
}

const peopleFullGroup: V2NavGroup = {
  label: 'People',
  items: [
    { exact: true, href: '/home-v2', icon: 'users-group', label: 'Membership' },
    { href: '/home-v2/attendance', icon: 'calendar-check', label: 'Attendance' }
  ]
};

const peopleFacilitatorGroup: V2NavGroup = {
  label: 'People',
  items: [{ href: '/home-v2/attendance', icon: 'calendar-check', label: 'Attendance' }]
};

const financeGroup: V2NavGroup = {
  label: 'Finance',
  items: [
    { href: '/home-v2/finance/offering', icon: 'coins', label: 'Offering' },
    { href: '/home-v2/finance/welfare', icon: 'heart-handshake', label: 'Welfare' },
    { disabled: true, href: '/home-v2/finance/tithe', icon: 'coins', label: 'Tithe' }
  ]
};

const reportsGroup: V2NavGroup = {
  label: 'Reports',
  items: [
    { href: '/home-v2/reports/sunday', icon: 'chart-bar', label: 'Sunday service' },
    { href: '/home-v2/reports/mid-week', icon: 'chart-bar', label: 'Mid-Week service' },
    { href: '/home-v2/reports/friday', icon: 'chart-bar', label: 'Friday service' }
  ]
};

const schoolsGroup: V2NavGroup = {
  label: 'Schools',
  items: [
    { href: '/home-v2/schools/healing', icon: 'school', label: 'Healing & Deliverance' },
    { href: '/home-v2/schools/marriage-counseling', icon: 'heart', label: 'Marriage Counseling' }
  ]
};

const resourcesItem: V2NavItem = { href: '/home-v2/resources', icon: 'folder', label: 'Resources' };

const facilitatorResourcesGroup: V2NavGroup = {
  label: 'Communication & resources',
  items: [resourcesItem]
};

const communicationGroup: V2NavGroup = {
  label: 'Communication & resources',
  items: [
    resourcesItem,
    { href: '/home-v2/announcements', icon: 'speakerphone', label: 'Announcements' }
  ]
};

export function v2NavigationGroupsForRole(role: V2Role): V2NavGroup[] {
  switch (role) {
    case 'owner':
      return [reportsGroup, peopleFullGroup, financeGroup, schoolsGroup, communicationGroup];
    case 'admin':
      return [peopleFullGroup, financeGroup, schoolsGroup, communicationGroup];
    case 'facilitator':
      return [peopleFacilitatorGroup, facilitatorResourcesGroup];
    case 'school_facilitator':
      return [schoolsGroup, facilitatorResourcesGroup];
  }
}

export type V2FeedbackAreaOption = {
  href: string;
  label: string;
  source: FeedbackSource;
  value: string;
};

function feedbackSourceForV2Href(href: string): FeedbackSource {
  if (href === '/home-v2') return 'people';
  if (href.startsWith('/home-v2/attendance')) return 'attendance';
  if (href.startsWith('/home-v2/finance')) return 'welfare';
  if (href.startsWith('/home-v2/reports')) return 'reports';
  if (href.startsWith('/home-v2/schools')) return 'care-school';
  if (href.startsWith('/home-v2/resources')) return 'resources';
  if (href.startsWith('/home-v2/announcements')) return 'announcements';
  if (href.startsWith('/home-v2/settings')) return 'settings';

  return 'general';
}

export function canViewAllV2Feedback(role: V2Role): boolean {
  return role === 'admin';
}

export function v2FeedbackAreasForRole(role: V2Role): V2FeedbackAreaOption[] {
  const areas: V2FeedbackAreaOption[] = [];

  for (const group of v2NavigationGroupsForRole(role)) {
    for (const item of group.items) {
      if (item.disabled || !item.href) continue;

      areas.push({
        href: item.href,
        label: item.label,
        source: feedbackSourceForV2Href(item.href),
        value: item.href
      });
    }
  }

  if (getV2RoleMeta(role).canAccessSettings) {
    areas.push({
      href: '/home-v2/settings',
      label: 'Settings',
      source: 'settings',
      value: '/home-v2/settings'
    });
  }

  return areas;
}

export function v2FeedbackAreaForPath(pathname: string, role: V2Role): V2FeedbackAreaOption {
  const areas = v2FeedbackAreasForRole(role);
  const exact = areas.find((area) => area.href === pathname);

  if (exact) return exact;

  const prefixMatches = areas
    .filter((area) => area.href !== '/home-v2' && pathname.startsWith(`${area.href}/`))
    .sort((left, right) => right.href.length - left.href.length);

  return prefixMatches[0] ?? areas[0];
}

export function v2FeedbackSourcesForRole(role: V2Role): { label: string; value: string }[] {
  return v2FeedbackAreasForRole(role).map((area) => ({
    label: area.label,
    value: area.value
  }));
}

const STORAGE_KEY = 'eglise-v2-active-role';

export type V2RoleScope =
  | { authMode: 'prototype' }
  | { authMode: 'supabase'; userId: string; workspaceId: string; workspaceRole: WorkspaceRole };

export function v2RoleStorageKey(scope: V2RoleScope): string {
  return scope.authMode === 'prototype'
    ? STORAGE_KEY
    : `${STORAGE_KEY}:${encodeURIComponent(scope.userId)}:${encodeURIComponent(scope.workspaceId)}`;
}

export function resolveActiveV2Role(scope: V2RoleScope, saved: string | null): V2Role {
  if (scope.authMode === 'supabase') {
    const role = normaliseWorkspaceRole(scope.workspaceRole);

    if (isAssignedWorkspaceRole(role)) return role;
  }

  const privileged = scope.authMode === 'prototype' || scope.workspaceRole === 'owner';
  const defaultRole =
    scope.authMode === 'prototype'
      ? 'admin'
      : scope.workspaceRole === 'owner'
        ? 'owner'
        : 'facilitator';

  return isV2Role(saved) && (privileged || saved === 'facilitator') ? saved : defaultRole;
}

export function v2LandingHref(scope: V2RoleScope, role: V2Role): string {
  return scope.authMode === 'supabase' &&
    (scope.workspaceRole === 'owner' ||
      isAssignedWorkspaceRole(normaliseWorkspaceRole(scope.workspaceRole)))
    ? getV2RoleMeta(role).defaultHref
    : '/home-v2';
}

export const activeV2Role = writable<V2Role>('admin');

export function initialiseActiveV2Role(scope: V2RoleScope): V2Role {
  if (typeof window === 'undefined') return resolveActiveV2Role(scope, null);

  let saved: string | null = null;

  try {
    saved = window.sessionStorage.getItem(v2RoleStorageKey(scope));
  } catch {
    // Ignore storage access errors in restricted browsers.
  }

  const role = resolveActiveV2Role(scope, saved);

  activeV2Role.set(role);

  return role;
}

export function setActiveV2Role(role: V2Role, scope: V2RoleScope): void {
  role = resolveActiveV2Role(scope, role);
  activeV2Role.set(role);

  if (typeof window === 'undefined') return;

  try {
    window.sessionStorage.setItem(v2RoleStorageKey(scope), role);
  } catch {
    // Ignore storage access errors in restricted browsers.
  }
}
