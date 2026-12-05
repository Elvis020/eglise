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

export const v2NavigationGroups: V2NavGroup[] = [
  {
    label: 'People',
    items: [
      { exact: true, href: '/people', icon: 'users-group', label: 'Membership' },
      { href: '/attendance', icon: 'calendar-check', label: 'Attendance' }
    ]
  },
  {
    label: 'Finance',
    items: [
      { href: '/finance/offering', icon: 'coins', label: 'Offering' },
      { href: '/finance/welfare', icon: 'heart-handshake', label: 'Welfare' },
      { disabled: true, href: '/finance/tithe', icon: 'coins', label: 'Tithe' }
    ]
  },
  {
    label: 'Reports',
    items: [
      { href: '/reports/sunday', icon: 'chart-bar', label: 'Sunday service' },
      { href: '/reports/mid-week', icon: 'chart-bar', label: 'Mid-Week service' },
      { href: '/reports/friday', icon: 'chart-bar', label: 'Friday service' }
    ]
  },
  {
    label: 'Schools',
    items: [
      { href: '/schools/healing', icon: 'school', label: 'Healing & Deliverance' },
      { href: '/schools/marriage-counseling', icon: 'heart', label: 'Marriage Counseling' }
    ]
  },
  {
    label: 'Communication & resources',
    items: [
      { href: '/resources', icon: 'folder', label: 'Resources' },
      { href: '/announcements', icon: 'speakerphone', label: 'Announcements' }
    ]
  }
];

export function isV2ItemActive(
  pathname: string,
  item: Pick<V2NavItem, 'disabled' | 'exact' | 'href'>
): boolean {
  if (item.disabled || !item.href) return false;
  if (item.exact) return pathname === item.href;

  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function v2SectionForPath(pathname: string): string {
  if (pathname.startsWith('/finance')) return 'Finance';
  if (pathname.startsWith('/reports')) return 'Reports';
  if (pathname.startsWith('/schools')) return 'Schools';
  if (pathname.startsWith('/resources') || pathname.startsWith('/announcements')) {
    return 'Communication & resources';
  }
  if (pathname.startsWith('/settings') || pathname.startsWith('/feedback')) {
    return 'Workspace';
  }

  return 'People';
}

export function v2MobileWorkspaceLabel(pathname: string): string {
  if (pathname.startsWith('/attendance')) return 'Attendance';
  if (pathname.startsWith('/finance')) return 'Finance';
  if (pathname.startsWith('/reports')) return 'Reports';
  if (pathname.startsWith('/schools')) return 'Schools';
  if (pathname.startsWith('/resources')) return 'Resources';
  if (pathname.startsWith('/announcements')) return 'Announcements';
  if (pathname.startsWith('/settings')) return 'Settings';
  if (pathname.startsWith('/feedback')) return 'Feedback';

  return 'Membership';
}

export function v2ComingSoonContent(pathname: string): V2ComingSoonConfig {
  if (pathname.startsWith('/finance/offering')) {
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

  if (pathname.startsWith('/finance/welfare')) {
    return {
      eyebrow: 'Finance',
      title: 'Welfare',
      description:
        'Track welfare contributions, member support disbursements, and pastoral care approvals.',
      highlights: [
        'Dedicated welfare ledger',
        'Linked with service welfare offerings and member profiles'
      ],
      icon: 'heart-handshake'
    };
  }

  if (pathname.startsWith('/finance/tithe')) {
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

  if (pathname.startsWith('/reports/sunday')) {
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

  if (pathname.startsWith('/reports/mid-week')) {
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

  if (pathname.startsWith('/reports/friday')) {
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

  if (pathname.startsWith('/schools/healing')) {
    return {
      eyebrow: 'Schools',
      title: 'Healing & Deliverance',
      description: 'Manage Healing & Deliverance cohorts, attendance, and graduation milestones.',
      highlights: [
        'Dedicated school facilitator roster and session tracking',
        'Private records scoped to authorised school leaders'
      ],
      icon: 'school'
    };
  }

  if (pathname.startsWith('/schools/marriage-counseling')) {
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

  if (pathname.startsWith('/resources')) {
    return {
      eyebrow: 'Communication & resources',
      title: 'Resources',
      description:
        'Store and share church guides, study materials, and ministry documents inside the workspace.',
      highlights: [
        'Organised by ministry group and access scope',
        'Shared guides for ministry teams'
      ],
      icon: 'folder'
    };
  }

  if (pathname.startsWith('/announcements')) {
    return {
      eyebrow: 'Communication & resources',
      title: 'Announcements',
      description:
        'Draft, schedule, and publish church announcements for service teams and congregation updates.',
      highlights: [
        'Weekly service notice drafts and publishing history',
        'Published notices and upcoming announcements'
      ],
      icon: 'speakerphone'
    };
  }

  return {
    eyebrow: v2SectionForPath(pathname),
    title: 'This workspace is being prepared',
    description:
      'This section is not live yet. You can continue working in Membership or share notes in Feedback.',
    highlights: [],
    icon: 'users-group'
  };
}
