export type V2NavIconKey =
  | 'users-group'
  | 'calendar-check'
  | 'coins'
  | 'heart-handshake'
  | 'chart-bar'
  | 'school'
  | 'heart'
  | 'folder'
  | 'speakerphone';

export type V2NavItem = {
  disabled?: boolean;
  exact?: boolean;
  href: string;
  icon: V2NavIconKey;
  label: string;
};

export type V2NavGroup = {
  items: V2NavItem[];
  label: string;
};

export type V2ComingSoonConfig = {
  description: string;
  eyebrow: string;
  highlights: string[];
  icon: V2NavIconKey;
  title: string;
};

export const V2_ROOT_PATH = '/home-v2';

export const v2NavigationGroups: V2NavGroup[] = [
  {
    label: 'People',
    items: [
      { exact: true, href: '/home-v2', icon: 'users-group', label: 'Membership' },
      { href: '/home-v2/attendance', icon: 'calendar-check', label: 'Attendance' }
    ]
  },
  {
    label: 'Finance',
    items: [
      { href: '/home-v2/finance/offering', icon: 'coins', label: 'Offering' },
      { href: '/home-v2/finance/welfare', icon: 'heart-handshake', label: 'Welfare' },
      { disabled: true, href: '/home-v2/finance/tithe', icon: 'coins', label: 'Tithe' }
    ]
  },
  {
    label: 'Reports',
    items: [
      { href: '/home-v2/reports/sunday', icon: 'chart-bar', label: 'Sunday service' },
      { href: '/home-v2/reports/mid-week', icon: 'chart-bar', label: 'Mid-Week service' },
      { href: '/home-v2/reports/friday', icon: 'chart-bar', label: 'Friday service' }
    ]
  },
  {
    label: 'Schools',
    items: [
      { href: '/home-v2/schools/healing', icon: 'school', label: 'Healing & Deliverance' },
      { href: '/home-v2/schools/marriage-counseling', icon: 'heart', label: 'Marriage Counseling' }
    ]
  },
  {
    label: 'Communication & resources',
    items: [
      { href: '/home-v2/resources', icon: 'folder', label: 'Resources' },
      { href: '/home-v2/announcements', icon: 'speakerphone', label: 'Announcements' }
    ]
  }
];

export function isV2Path(pathname: string): boolean {
  return pathname === V2_ROOT_PATH || pathname.startsWith(`${V2_ROOT_PATH}/`);
}

export function isV2ItemActive(
  pathname: string,
  item: Pick<V2NavItem, 'disabled' | 'exact' | 'href'>
): boolean {
  if (item.disabled || !item.href) return false;
  if (item.exact) return pathname === item.href;

  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function v2SectionForPath(pathname: string): string {
  if (pathname.startsWith(`${V2_ROOT_PATH}/finance`)) return 'Finance';
  if (pathname.startsWith(`${V2_ROOT_PATH}/reports`)) return 'Reports';
  if (pathname.startsWith(`${V2_ROOT_PATH}/schools`)) return 'Schools';
  if (
    pathname.startsWith(`${V2_ROOT_PATH}/resources`) ||
    pathname.startsWith(`${V2_ROOT_PATH}/announcements`)
  ) {
    return 'Communication & resources';
  }
  if (
    pathname.startsWith(`${V2_ROOT_PATH}/settings`) ||
    pathname.startsWith(`${V2_ROOT_PATH}/feedback`)
  ) {
    return 'Workspace';
  }

  return 'People';
}

export function v2MobileWorkspaceLabel(pathname: string): string {
  if (pathname.startsWith(`${V2_ROOT_PATH}/attendance`)) return 'Attendance';
  if (pathname.startsWith(`${V2_ROOT_PATH}/finance`)) return 'Finance';
  if (pathname.startsWith(`${V2_ROOT_PATH}/reports`)) return 'Reports';
  if (pathname.startsWith(`${V2_ROOT_PATH}/schools`)) return 'Schools';
  if (pathname.startsWith(`${V2_ROOT_PATH}/resources`)) return 'Resources';
  if (pathname.startsWith(`${V2_ROOT_PATH}/announcements`)) return 'Announcements';
  if (pathname.startsWith(`${V2_ROOT_PATH}/settings`)) return 'Settings';
  if (pathname.startsWith(`${V2_ROOT_PATH}/feedback`)) return 'Feedback';

  return 'Membership';
}

export function v2ComingSoonContent(pathname: string): V2ComingSoonConfig {
  if (pathname.startsWith(`${V2_ROOT_PATH}/finance/offering`)) {
    return {
      eyebrow: 'Finance',
      title: 'Offering',
      description:
        'Record Sunday, Wednesday mid-week, and Friday service offerings separately by service and offering category.',
      highlights: [
        'Separate totals per Sunday service slot and venue',
        'Regular service, welfare, and project offering categories',
        'Admin-only entry with clear leadership summaries'
      ],
      icon: 'coins'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/finance/welfare`)) {
    return {
      eyebrow: 'Finance',
      title: 'Welfare',
      description:
        'Track welfare contributions, member support disbursements, and pastoral care approvals in v2.',
      highlights: [
        'Dedicated v2 welfare ledger separated from v1 pilot data',
        'Linked with service welfare offerings and member profiles'
      ],
      icon: 'heart-handshake'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/finance/tithe`)) {
    return {
      eyebrow: 'Finance',
      title: 'Tithe',
      description:
        'Tithe tracking is planned for a later finance phase once service offering workflows are confirmed.',
      highlights: [
        'Admin-only entry and audit history',
        'Aligned with the church finance reporting boundaries'
      ],
      icon: 'coins'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/reports/sunday`)) {
    return {
      eyebrow: 'Reports',
      title: 'Sunday service reports',
      description:
        'Review weekly Sunday service attendance, Word Digest participation, and offering summaries for leadership.',
      highlights: [
        'Attendance totals by service slot and venue',
        'Combined weekly attendance and offering overview for the Senior Pastor'
      ],
      icon: 'chart-bar'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/reports/mid-week`)) {
    return {
      eyebrow: 'Reports',
      title: 'Mid-Week service reports',
      description:
        'Review weekly Wednesday attendance across in-person English and Akan services, Gadels, online attendees, and home locations.',
      highlights: [
        'In-person English, Akan, and Gadels counts',
        'Online and home Bible study location breakdowns',
        'Prepared for the Senior Pastor weekly overview'
      ],
      icon: 'chart-bar'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/reports/friday`)) {
    return {
      eyebrow: 'Reports',
      title: 'Friday service reports',
      description:
        'Review Friday service attendance and offering summaries using the church’s own custom event names.',
      highlights: [
        'Supports church-defined Friday service names',
        'Combines attendance totals with service offering summaries'
      ],
      icon: 'chart-bar'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/schools/healing`)) {
    return {
      eyebrow: 'Schools',
      title: 'Healing & Deliverance',
      description:
        'Manage Healing & Deliverance cohorts, attendance, and graduation milestones in v2.',
      highlights: [
        'Dedicated school facilitator roster and session tracking',
        'Private records scoped to authorised school leaders'
      ],
      icon: 'school'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/schools/marriage-counseling`)) {
    return {
      eyebrow: 'Schools',
      title: 'Marriage Counseling',
      description:
        'Track Marriage Counseling cohorts, attendance, and milestone completion directly alongside member profiles.',
      highlights: [
        'Cohort enrollment and completion milestones',
        'Private records scoped to authorised leaders'
      ],
      icon: 'heart'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/resources`)) {
    return {
      eyebrow: 'Communication & resources',
      title: 'Resources',
      description:
        'Store and share church guides, study materials, and ministry documents inside the v2 workspace.',
      highlights: [
        'Organised by ministry group and access scope',
        'Clean v2 library separated from v1 pilot items'
      ],
      icon: 'folder'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/announcements`)) {
    return {
      eyebrow: 'Communication & resources',
      title: 'Announcements',
      description:
        'Draft, schedule, and publish church announcements for service teams and congregation updates.',
      highlights: [
        'Weekly service notice drafts and publishing history',
        'Clean v2 timeline separated from v1 pilot items'
      ],
      icon: 'speakerphone'
    };
  }

  if (pathname.startsWith(`${V2_ROOT_PATH}/people`)) {
    return {
      eyebrow: 'People',
      title: 'Member details & forms',
      description:
        'Creating, importing, and editing individual member profiles inside v2 is being prepared next.',
      highlights: [
        'Keeps your navigation inside the v2 workspace',
        'v1 people tools remain preserved separately when needed'
      ],
      icon: 'users-group'
    };
  }

  return {
    eyebrow: v2SectionForPath(pathname),
    title: 'This workspace is being prepared',
    description:
      'This new v2 section is not live yet. You can continue working in Membership or share notes in Feedback.',
    highlights: [],
    icon: 'users-group'
  };
}
