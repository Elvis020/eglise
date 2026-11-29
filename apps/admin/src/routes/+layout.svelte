<script lang="ts">
  import { afterNavigate, goto } from '$app/navigation';
  import { onMount, untrack } from 'svelte';

  import { navigating, page } from '$app/state';
  import IconHome from '@tabler/icons-svelte-runes/icons/home';
  import IconBible from '@tabler/icons-svelte-runes/icons/bible';
  import IconArrowBarLeft from '@tabler/icons-svelte-runes/icons/arrow-bar-left';
  import IconArrowBarRight from '@tabler/icons-svelte-runes/icons/arrow-bar-right';
  import IconCalendarCheck from '@tabler/icons-svelte-runes/icons/calendar-check';
  import IconChartBar from '@tabler/icons-svelte-runes/icons/chart-bar';
  import IconFolder from '@tabler/icons-svelte-runes/icons/folder';
  import IconHeartHandshake from '@tabler/icons-svelte-runes/icons/heart-handshake';
  import IconMenu2 from '@tabler/icons-svelte-runes/icons/menu-2';
  import IconMessageCircle from '@tabler/icons-svelte-runes/icons/message-circle';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';
  import IconSettings from '@tabler/icons-svelte-runes/icons/settings';
  import IconSpeakerphone from '@tabler/icons-svelte-runes/icons/speakerphone';
  import IconUsersGroup from '@tabler/icons-svelte-runes/icons/users-group';

  import '../app.css';

  import AppToaster from '$lib/components/AppToaster.svelte';
  import AdministratorAccount from '$lib/components/AdministratorAccount.svelte';
  import EgliseChurchMark from '$lib/components/EgliseChurchMark.svelte';
  import MobileFeedbackActions from '$lib/components/MobileFeedbackActions.svelte';
  import MobileNavigationDrawer, {
    type MobileNavigationGroup
  } from '$lib/components/MobileNavigationDrawer.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { provideAppShellContext } from '$lib/app-shell-context';
  import { provideFeedbackWorkspaceContext } from '$lib/feedback-context';
  import { createPeopleWorkspace, providePeopleWorkspace } from '$lib/people-workspace';
  import { createStudyWorkspace, provideStudyWorkspace } from '$lib/study-workspace';
  import {
    clearFeedbackDrafts,
    createFeedbackClient,
    feedbackSourceForPath,
    type FeedbackContext
  } from '$lib/feedback';
  import { showErrorToast } from '$lib/toast';
  import { canUsePeopleCapability } from '$lib/access';
  import { createHostedDirectorySampleData, createLargeDemoData } from '$lib/demo-data';
  import {
    attendanceEvents,
    clearAttendanceActivities,
    replaceHostedDirectorySampleEvents
  } from '$lib/attendance';
  import { people as prototypePeople } from '$lib/people';
  import {
    clearWelfareActivities,
    replaceHostedDirectorySampleRecords,
    welfareRecords
  } from '$lib/welfare';
  import {
    initialisePrototypeSession,
    prototypeSession,
    signOutPrototypeAdministrator
  } from '$lib/prototype-session';

  let { children, data } = $props();
  let sidebarCollapsed = $state(false);
  let sessionReady = $state(false);
  let isLoggingOut = $state(false);
  let logoutGuard: ((continueLogout: () => Promise<void>) => boolean) | undefined;
  let navigationFeedbackTimer: number | undefined;
  let routeProgressVisible = $state(false);
  let routeAnimation: Animation | undefined;
  let mobileNavigationToggle = $state<HTMLButtonElement>();
  let mobileNavigationOpen = $state(false);
  let feedbackUnreadCount = $state(untrack(() => data.feedbackUnreadCount ?? 0));
  let feedbackPresenceRequest = 0;
  let feedbackUnreadScope = '';
  let mobileLogoutFocusRoute: string | undefined;
  let loadedStudyScope: string | undefined;
  let loadedPeopleScope: string | undefined;
  let seededPeopleActivityScope: string | undefined;

  const isAuthenticationRoute = $derived(
    page.url.pathname === '/login' ||
      page.url.pathname === '/signup' ||
      page.url.pathname === '/accept-invite' ||
      page.url.pathname === '/forgot-password' ||
      page.url.pathname === '/auth/recovery/reset'
  );
  const allowsSignedInAccess = $derived(
    page.url.pathname === '/forgot-password' ||
      page.url.pathname === '/auth/recovery/reset' ||
      (page.url.pathname === '/login' && page.url.searchParams.get('reset') === 'success')
  );
  // Action failures populate `page.form`; they are still part of the current
  // workspace screen and must retain its navigation and contextual feedback.
  const isErrorRoute = $derived(page.status >= 400 && !page.form);
  const requiresAuthentication = $derived(
    !isAuthenticationRoute && !isErrorRoute && page.url.pathname !== '/offline'
  );
  const skeletonDestination = $derived.by(() => {
    const target = navigating.to;

    if (
      !routeProgressVisible ||
      !requiresAuthentication ||
      !target?.route.id ||
      target.url.pathname === page.url.pathname
    ) {
      return null;
    }

    if (
      target.route.id === '/' ||
      target.route.id === '/planned/[module]' ||
      target.route.id === '/offline' ||
      target.route.id === '/login' ||
      target.route.id === '/signup' ||
      target.route.id === '/accept-invite' ||
      target.route.id === '/forgot-password' ||
      target.route.id.startsWith('/auth/')
    ) {
      return null;
    }

    return target.route.id;
  });
  const usesSupabaseAuth = $derived(data.authMode === 'supabase');
  const signedIn = $derived(usesSupabaseAuth ? data.user !== null : $prototypeSession.signedIn);
  const canAccessSettings = $derived(
    !usesSupabaseAuth ||
      data.workspace?.role === 'owner' ||
      data.workspace?.role === 'people_administrator'
  );
  const canManageStudy = $derived(
    signedIn &&
      (!usesSupabaseAuth ||
        data.workspace?.role === 'owner' ||
        data.workspace?.role === 'people_administrator')
  );
  const studyScopeKey = $derived(
    `${usesSupabaseAuth ? 'signed-in' : 'prototype'}:${signedIn}:${data.user?.id ?? $prototypeSession.administrator?.email ?? ''}:${data.workspace?.id ?? ''}:${canManageStudy}`
  );
  const peopleScopeKey = $derived(
    `${usesSupabaseAuth ? 'signed-in' : 'prototype'}:${signedIn}:${data.user?.id ?? $prototypeSession.administrator?.email ?? ''}:${data.workspace?.id ?? ''}`
  );
  const churchName = $derived(
    usesSupabaseAuth ? (data.workspace?.name ?? 'Eglise') : $prototypeSession.churchName
  );
  const administratorName = $derived(
    usesSupabaseAuth ? data.user?.name || 'Church administrator' : undefined
  );
  const administratorEmail = $derived(usesSupabaseAuth ? (data.user?.email ?? '') : undefined);
  const feedbackContext = $derived<FeedbackContext>({
    prototype: !usesSupabaseAuth,
    userId: usesSupabaseAuth
      ? (data.user?.id ?? '')
      : ($prototypeSession.administrator?.email.toLocaleLowerCase() ?? 'prototype-administrator'),
    workspaceId: usesSupabaseAuth
      ? (data.workspace?.id ?? '')
      : `prototype:${$prototypeSession.churchName.toLocaleLowerCase()}`,
    authorName: usesSupabaseAuth
      ? data.user?.name || 'Church administrator'
      : ($prototypeSession.administrator?.name ?? 'Church administrator'),
    canResolve:
      !usesSupabaseAuth ||
      data.workspace?.role === 'owner' ||
      data.workspace?.role === 'people_administrator'
  });
  const feedbackSource = $derived(feedbackSourceForPath(page.url.pathname));
  const isMobileDrawerRouteActive = $derived(
    page.url.pathname.startsWith('/attendance') ||
      page.url.pathname.startsWith('/reports') ||
      page.url.pathname.startsWith('/welfare') ||
      page.url.pathname.startsWith('/bible-study') ||
      page.url.pathname.startsWith('/care-school') ||
      page.url.pathname.startsWith('/resources') ||
      page.url.pathname.startsWith('/announcements') ||
      page.url.pathname.startsWith('/workspace')
  );
  const mobileWorkspaceLabel = $derived(
    page.url.pathname.startsWith('/attendance')
      ? 'Attendance'
      : page.url.pathname.startsWith('/reports')
        ? 'Reports'
        : page.url.pathname.startsWith('/welfare')
          ? 'Welfare'
          : page.url.pathname.startsWith('/bible-study')
            ? 'Bible Study'
            : page.url.pathname.startsWith('/care-school')
              ? 'Care School'
              : page.url.pathname.startsWith('/resources')
                ? 'Resources'
                : page.url.pathname.startsWith('/announcements')
                  ? 'Announcements'
                  : page.url.pathname.startsWith('/settings')
                    ? 'Settings'
                    : page.url.pathname.startsWith('/workspace')
                      ? 'Workspace'
                      : page.url.pathname.startsWith('/feedback')
                        ? 'Feedback'
                        : 'People & Membership'
  );
  const navigationGroups = [
    { label: 'Essentials', modules: ['Attendance', 'Reports'] },
    { label: 'Care & formation', modules: ['Welfare', 'Bible Study', 'Care School'] },
    { label: 'Communication & resources', modules: ['Resources', 'Announcements'] }
  ];

  function toggleDesktopNavigation() {
    sidebarCollapsed = !sidebarCollapsed;
  }

  const moduleIcons = {
    Attendance: IconCalendarCheck,
    Reports: IconChartBar,
    Welfare: IconHeartHandshake,
    'Bible Study': IconBible,
    'Care School': IconSchool,
    Resources: IconFolder,
    Announcements: IconSpeakerphone
  };

  function moduleIcon(module: keyof typeof moduleIcons) {
    return moduleIcons[module];
  }

  const moduleRoutes: Record<keyof typeof moduleIcons, string> = {
    Attendance: '/attendance',
    Reports: '/reports',
    Welfare: '/welfare',
    'Bible Study': '/bible-study',
    'Care School': '/care-school',
    Resources: '/resources',
    Announcements: '/announcements'
  };

  function moduleHref(module: keyof typeof moduleIcons): string {
    return moduleRoutes[module];
  }

  function isMobileRouteActive(href: string): boolean {
    return page.url.pathname.startsWith(href);
  }

  const mobileNavigationGroups = $derived.by<MobileNavigationGroup[]>(() => {
    const groups: MobileNavigationGroup[] = [
      {
        label: 'Essentials',
        items: [
          {
            active: page.url.pathname.startsWith('/people'),
            href: '/people',
            icon: IconUsersGroup,
            label: 'People & Membership'
          },
          ...navigationGroups[0].modules.map((module) => {
            const typedModule = module as keyof typeof moduleIcons;

            return {
              active: isMobileRouteActive(moduleHref(typedModule)),
              href: moduleHref(typedModule),
              icon: moduleIcon(typedModule),
              label: module
            };
          })
        ]
      },
      ...navigationGroups.slice(1).map((group) => ({
        label: group.label,
        items: group.modules.map((module) => {
          const typedModule = module as keyof typeof moduleIcons;

          return {
            active: isMobileRouteActive(moduleHref(typedModule)),
            href: moduleHref(typedModule),
            icon: moduleIcon(typedModule),
            label: module
          };
        })
      }))
    ];

    if (canAccessSettings) {
      groups.push({
        label: 'Workspace',
        items: [
          {
            active: page.url.pathname === '/settings',
            href: '/settings',
            icon: IconSettings,
            label: 'Settings'
          }
        ]
      });
    }

    return groups;
  });

  function openMobileNavigation(): void {
    mobileNavigationOpen = true;
    void refreshFeedbackPresence();
  }

  async function refreshFeedbackPresence(): Promise<void> {
    if (
      !sessionReady ||
      !signedIn ||
      isAuthenticationRoute ||
      isErrorRoute ||
      document.visibilityState !== 'visible'
    ) {
      return;
    }

    const request = ++feedbackPresenceRequest;
    const context = feedbackContext;

    try {
      const unreadCount = await createFeedbackClient(context).unreadCount();

      if (
        request !== feedbackPresenceRequest ||
        context.userId !== feedbackContext.userId ||
        context.workspaceId !== feedbackContext.workspaceId
      ) {
        return;
      }

      feedbackUnreadCount = unreadCount;
    } catch {
      // Keep a confirmed state for this workspace when a foreground refresh is interrupted.
    }
  }

  function updateFeedbackUnread(
    context: Pick<FeedbackContext, 'userId' | 'workspaceId'>,
    count?: number
  ): void {
    if (
      context.userId !== feedbackContext.userId ||
      context.workspaceId !== feedbackContext.workspaceId
    ) {
      return;
    }

    if (count === undefined) {
      void refreshFeedbackPresence();

      return;
    }

    feedbackPresenceRequest += 1;
    feedbackUnreadCount = count;
  }

  function restoreMenuAfterMobileLogout(routeBeforeLogoutRequest: string): void {
    requestAnimationFrame(() => {
      const isStillOnSameRoute = page.url.href === routeBeforeLogoutRequest;
      const hasOpenDialog = document.querySelector('dialog[open]') !== null;

      if (
        mobileLogoutFocusRoute === routeBeforeLogoutRequest &&
        isStillOnSameRoute &&
        !hasOpenDialog
      ) {
        mobileNavigationToggle?.focus();
      }

      if (mobileLogoutFocusRoute === routeBeforeLogoutRequest) {
        mobileLogoutFocusRoute = undefined;
      }
    });
  }

  async function completeLogOut() {
    if (isLoggingOut) return;

    isLoggingOut = true;
    if (usesSupabaseAuth) {
      try {
        const response = await fetch('/auth/logout', { method: 'POST' });

        if (!response.ok) {
          showErrorToast('We could not sign you out. Please try again.');

          return;
        }

        clearFeedbackDrafts(feedbackContext);
        await goto('/login?logout=1', { invalidateAll: true });
      } catch {
        showErrorToast('We could not sign you out. Please check your connection and try again.');
      } finally {
        isLoggingOut = false;
        if (mobileLogoutFocusRoute) restoreMenuAfterMobileLogout(mobileLogoutFocusRoute);
      }

      return;
    }

    try {
      const signedOut = signOutPrototypeAdministrator();

      if (signedOut) clearFeedbackDrafts(feedbackContext);
      await goto('/login', { replaceState: true });
    } finally {
      isLoggingOut = false;
      if (mobileLogoutFocusRoute) restoreMenuAfterMobileLogout(mobileLogoutFocusRoute);
    }
  }

  function requestLogout(): boolean {
    if (isLoggingOut) return false;

    if (logoutGuard?.(completeLogOut)) return true;

    void completeLogOut();

    return false;
  }

  function requestMobileLogout(): void {
    const routeBeforeLogoutRequest = page.url.href;

    mobileLogoutFocusRoute = routeBeforeLogoutRequest;
    const logoutWasGuarded = requestLogout();

    if (!logoutWasGuarded) return;

    const guardDialog = document.querySelector<HTMLDialogElement>('dialog[open]');

    if (!guardDialog) return;

    guardDialog.addEventListener(
      'close',
      () => {
        if (!isLoggingOut) restoreMenuAfterMobileLogout(routeBeforeLogoutRequest);
      },
      { once: true }
    );
  }

  function registerLogoutGuard(guard: (continueLogout: () => Promise<void>) => boolean) {
    logoutGuard = guard;

    return () => {
      if (logoutGuard === guard) logoutGuard = undefined;
    };
  }

  provideAppShellContext({
    isLoggingOut: () => isLoggingOut,
    registerLogoutGuard,
    requestLogout
  });
  provideFeedbackWorkspaceContext({
    feedbackContext: () => feedbackContext,
    isReady: () => sessionReady,
    updateUnread: updateFeedbackUnread
  });
  const studyWorkspace = createStudyWorkspace({
    canManage: () => canManageStudy,
    isPilot: () => !usesSupabaseAuth
  });

  provideStudyWorkspace(studyWorkspace);
  const peopleWorkspace = createPeopleWorkspace({
    isPrototype: () => !usesSupabaseAuth,
    canCreate: () =>
      !usesSupabaseAuth ||
      (data.workspace !== null &&
        data.workspace !== undefined &&
        canUsePeopleCapability(data.workspace.role, 'edit')),
    onLoaded: (directory) => {
      const scope = peopleScopeKey;

      if (usesSupabaseAuth && seededPeopleActivityScope !== scope) {
        const sample = createHostedDirectorySampleData(directory);

        replaceHostedDirectorySampleEvents(sample.attendanceEvents);
        replaceHostedDirectorySampleRecords(sample.welfareRecords);
        seededPeopleActivityScope = scope;
      }
    }
  });

  providePeopleWorkspace(peopleWorkspace);

  afterNavigate(({ from, to }) => {
    if (!from || !to || from.url.pathname === to.url.pathname) return;

    routeAnimation?.cancel();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const content = document.getElementById('main-content');

    routeAnimation = content?.animate?.([{ opacity: 0.78 }, { opacity: 1 }], {
      id: 'route-enter',
      duration: 180,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
    });
  });

  onMount(() => {
    if (!usesSupabaseAuth) {
      initialisePrototypeSession();
    }

    if (data.largeDemo) {
      const demo = createLargeDemoData();

      prototypePeople.set(demo.people);
      attendanceEvents.set(demo.attendanceEvents);
      welfareRecords.set(demo.welfareRecords);
    }

    sessionReady = true;

    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/service-worker.js');
    }

    const refreshOnForeground = () => {
      if (document.visibilityState === 'visible') void refreshFeedbackPresence();
    };
    const refreshInterval = window.setInterval(refreshOnForeground, 60_000);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduceRouteMotion = () => {
      if (reducedMotion.matches) routeAnimation?.cancel();
    };

    reducedMotion.addEventListener('change', reduceRouteMotion);
    document.addEventListener('visibilitychange', refreshOnForeground);
    window.addEventListener('focus', refreshOnForeground);

    return () => {
      reducedMotion.removeEventListener('change', reduceRouteMotion);
      routeAnimation?.cancel();
      document.removeEventListener('visibilitychange', refreshOnForeground);
      window.removeEventListener('focus', refreshOnForeground);
      clearInterval(refreshInterval);
    };
  });

  $effect(() => {
    if (!sessionReady) return;

    if (!usesSupabaseAuth && isAuthenticationRoute && page.url.searchParams.get('logout') === '1') {
      signOutPrototypeAdministrator();
      void goto('/login', { replaceState: true });

      return;
    }

    if (requiresAuthentication && !signedIn) {
      void goto('/login', { replaceState: true });

      return;
    }

    if (isAuthenticationRoute && signedIn && !allowsSignedInAccess) {
      void goto('/people', { replaceState: true });
    }
  });

  $effect(() => {
    const scope = peopleScopeKey;
    const needsPeople =
      page.url.pathname.startsWith('/people') ||
      page.url.pathname.startsWith('/bible-study') ||
      page.url.pathname.startsWith('/attendance') ||
      page.url.pathname.startsWith('/welfare') ||
      page.url.pathname.startsWith('/reports');

    if (loadedPeopleScope !== scope) {
      if (usesSupabaseAuth) {
        clearAttendanceActivities();
        clearWelfareActivities();
      }
      peopleWorkspace.reset();
      loadedPeopleScope = undefined;
      seededPeopleActivityScope = undefined;
    }

    if (!needsPeople || !usesSupabaseAuth || !signedIn || loadedPeopleScope === scope) return;

    loadedPeopleScope = scope;
    void peopleWorkspace.reload().catch(() => {
      // The people workspace retains a visible error for its consumers.
    });
  });

  $effect(() => {
    const scope = studyScopeKey;
    const needsStudyRegister =
      page.url.pathname.startsWith('/bible-study') || page.route.id === '/people/[id]';

    if (loadedStudyScope !== scope) {
      studyWorkspace.reset();
      loadedStudyScope = undefined;
    }

    if (!needsStudyRegister || !canManageStudy || loadedStudyScope === scope) return;

    loadedStudyScope = scope;
    void studyWorkspace.reload().catch(() => {
      // The workspace keeps a visible error for the route to present.
    });
  });

  $effect(() => {
    const workspaceId = feedbackContext.workspaceId;
    const userId = feedbackContext.userId;
    const canRefresh = sessionReady && signedIn && !isAuthenticationRoute && !isErrorRoute;
    const scope = `${workspaceId}:${userId}`;
    const seedMatches =
      usesSupabaseAuth && data.user?.id === userId && data.workspace?.id === workspaceId;

    feedbackPresenceRequest += 1;

    if (scope !== feedbackUnreadScope) {
      feedbackUnreadScope = scope;
      feedbackUnreadCount = seedMatches ? (data.feedbackUnreadCount ?? 0) : 0;
    }

    if (canRefresh && workspaceId && userId) {
      void refreshFeedbackPresence();
    }
  });

  $effect(() => {
    const target = navigating.to;

    if (navigationFeedbackTimer !== undefined) {
      clearTimeout(navigationFeedbackTimer);
      navigationFeedbackTimer = undefined;
    }

    routeProgressVisible = false;

    if (target) {
      navigationFeedbackTimer = window.setTimeout(() => {
        routeProgressVisible = true;
      }, 150);
    }

    return () => {
      if (navigationFeedbackTimer !== undefined) clearTimeout(navigationFeedbackTimer);
    };
  });
</script>

<svelte:head>
  <title>{churchName} | People &amp; Membership</title>
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>

{#if routeProgressVisible}
  {#if !skeletonDestination}
    <div aria-hidden="true" class="route-progress"></div>
    <p class="sr-only" role="status">Loading page</p>
  {/if}
{/if}

{#if isAuthenticationRoute || isErrorRoute}
  {@render children()}
{:else}
  <div class:sidebar-collapsed={sidebarCollapsed} class="app-shell">
    <header class="mobile-topbar">
      <div class="mobile-context">
        <a class="mobile-brand" href="/people" aria-label={`${churchName} home`}>
          <EgliseChurchMark />
          <span class="mobile-church-name" title={churchName}>{churchName}</span>
        </a>
        <p class="mobile-workspace-name">{mobileWorkspaceLabel}</p>
      </div>
      <MobileFeedbackActions
        href={`/feedback?source=${feedbackSource}`}
        unreadCount={feedbackUnreadCount}
      />
    </header>

    <aside class="sidebar" id="application-sidebar" aria-label="Application navigation">
      <div class="sidebar-header">
        <a class="brand" href="/people" aria-label={`${churchName} People and Membership`}>
          <EgliseChurchMark />
          <span class="brand-label" title={churchName}>{churchName}</span>
        </a>

        <button
          aria-label={sidebarCollapsed
            ? 'Expand application navigation'
            : 'Collapse application navigation'}
          aria-controls="application-sidebar"
          aria-expanded={!sidebarCollapsed}
          class="sidebar-toggle"
          onclick={toggleDesktopNavigation}
          type="button"
        >
          <span class="toggle-icon toggle-icon-close" aria-hidden={sidebarCollapsed}>
            <IconArrowBarLeft aria-hidden="true" size={20} stroke={1.8} />
          </span>
          <span class="toggle-icon toggle-icon-open" aria-hidden={!sidebarCollapsed}>
            <IconArrowBarRight aria-hidden="true" size={20} stroke={1.8} />
          </span>
        </button>
      </div>

      <nav class="navigation" aria-label="Product areas">
        {#each navigationGroups as group, groupIndex}
          <section class="navigation-group" aria-labelledby={`navigation-group-${groupIndex}`}>
            <p class="navigation-group-label" id={`navigation-group-${groupIndex}`}>
              {group.label}
            </p>

            {#if groupIndex === 0}
              <a
                aria-current={page.url.pathname.startsWith('/people') ? 'page' : undefined}
                aria-label="People and Membership"
                class="nav-link"
                class:active={page.url.pathname.startsWith('/people')}
                href="/people"
              >
                <IconUsersGroup aria-hidden="true" size={21} stroke={1.8} />
                <span class="nav-copy">People &amp; Membership</span>
                <span aria-hidden="true" class="nav-tooltip">People &amp; Membership</span>
              </a>
            {/if}

            {#each group.modules as module}
              {@const ModuleIcon = moduleIcon(module as keyof typeof moduleIcons)}
              {#if module === 'Attendance'}
                <a
                  aria-current={page.url.pathname.startsWith('/attendance') ? 'page' : undefined}
                  aria-label="Attendance"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/attendance')}
                  href="/attendance"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Attendance</span>
                  <span aria-hidden="true" class="nav-tooltip">Attendance</span>
                </a>
              {:else if module === 'Welfare'}
                <a
                  aria-current={page.url.pathname.startsWith('/welfare') ? 'page' : undefined}
                  aria-label="Welfare"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/welfare')}
                  href="/welfare"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Welfare</span>
                  <span aria-hidden="true" class="nav-tooltip">Welfare</span>
                </a>
              {:else if module === 'Reports'}
                <a
                  aria-current={page.url.pathname.startsWith('/reports') ? 'page' : undefined}
                  aria-label="Reports"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/reports')}
                  href="/reports"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Reports</span>
                  <span aria-hidden="true" class="nav-tooltip">Reports</span>
                </a>
              {:else if module === 'Resources'}
                <a
                  aria-current={page.url.pathname.startsWith('/resources') ? 'page' : undefined}
                  aria-label="Resources"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/resources')}
                  href="/resources"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Resources</span>
                  <span aria-hidden="true" class="nav-tooltip">Resources</span>
                </a>
              {:else if module === 'Announcements'}
                <a
                  aria-current={page.url.pathname.startsWith('/announcements') ? 'page' : undefined}
                  aria-label="Announcements"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/announcements')}
                  href="/announcements"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Announcements</span>
                  <span aria-hidden="true" class="nav-tooltip">Announcements</span>
                </a>
              {:else if module === 'Bible Study'}
                <a
                  aria-current={page.url.pathname.startsWith('/bible-study') ? 'page' : undefined}
                  aria-label="Bible Study"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/bible-study')}
                  href="/bible-study"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Bible Study</span>
                  <span aria-hidden="true" class="nav-tooltip">Bible Study</span>
                </a>
              {:else if module === 'Care School'}
                <a
                  aria-current={page.url.pathname.startsWith('/care-school') ? 'page' : undefined}
                  aria-label="Care School"
                  class="nav-link"
                  class:active={page.url.pathname.startsWith('/care-school')}
                  href="/care-school"
                >
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Care School</span>
                  <span aria-hidden="true" class="nav-tooltip">Care School</span>
                </a>
              {:else}
                <div class="nav-future nav-link">
                  <ModuleIcon aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">{module}</span>
                  <span aria-hidden="true" class="nav-tooltip"
                    >{module} — Not part of this pilot</span
                  >
                  <span class="sr-only">Not part of this pilot</span>
                </div>
              {/if}
            {/each}
          </section>
        {/each}

        <section
          class="navigation-group settings-navigation-group"
          aria-labelledby="settings-group"
        >
          <p class="navigation-group-label" id="settings-group">Workspace</p>
          {#if canAccessSettings}
            <a
              aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
              aria-label="Church settings"
              class="nav-link"
              class:active={page.url.pathname === '/settings'}
              href="/settings"
            >
              <IconSettings aria-hidden="true" size={21} stroke={1.8} />
              <span class="nav-copy">Settings</span>
              <span aria-hidden="true" class="nav-tooltip">Church settings</span>
            </a>
          {/if}

          <a
            aria-describedby={feedbackUnreadCount ? 'sidebar-feedback-unread' : undefined}
            aria-current={page.url.pathname === '/feedback' ? 'page' : undefined}
            aria-label="Feedback"
            class="feedback-nav-link nav-link"
            class:active={page.url.pathname === '/feedback'}
            href={`/feedback?source=${feedbackSource}`}
          >
            <IconMessageCircle aria-hidden="true" size={21} stroke={1.8} />
            <span class="nav-copy">Feedback</span>
            {#if feedbackUnreadCount}<span aria-hidden="true" class="sidebar-feedback-badge"
                >{feedbackUnreadCount > 9 ? '9+' : feedbackUnreadCount}</span
              >{/if}
            <span aria-hidden="true" class="nav-tooltip">Feedback</span>
          </a>
          {#if feedbackUnreadCount}
            <span class="sr-only" id="sidebar-feedback-unread">
              {feedbackUnreadCount} unread feedback {feedbackUnreadCount === 1
                ? 'thread'
                : 'threads'}
            </span>
          {/if}
        </section>
      </nav>

      <AdministratorAccount
        collapsed={sidebarCollapsed}
        email={administratorEmail}
        {isLoggingOut}
        name={administratorName}
        onlogout={requestLogout}
      />
    </aside>

    <nav
      aria-hidden={mobileNavigationOpen}
      class:mobile-bottom-navigation-hidden={mobileNavigationOpen}
      class="mobile-bottom-navigation"
      aria-label="Mobile quick navigation"
    >
      <a
        class="mobile-quick-home"
        href="/people"
        aria-current={page.url.pathname === '/people' || page.url.pathname.startsWith('/people/')
          ? 'page'
          : undefined}
      >
        <IconHome aria-hidden="true" size={22} />
        <span>Home</span>
      </a>
      {#if canAccessSettings}
        <a
          class="mobile-quick-settings"
          href="/settings"
          aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
        >
          <IconSettings aria-hidden="true" size={22} />
          <span>Settings</span>
        </a>
      {/if}
      <button
        bind:this={mobileNavigationToggle}
        aria-controls="mobile-navigation"
        aria-expanded={mobileNavigationOpen}
        class="mobile-quick-menu"
        class:active-section={isMobileDrawerRouteActive}
        data-active={isMobileDrawerRouteActive ? 'true' : undefined}
        disabled={!sessionReady}
        onclick={openMobileNavigation}
        type="button"
      >
        <IconMenu2 aria-hidden="true" size={22} />
        <span>Menu</span>
      </button>
    </nav>
    <main aria-busy={Boolean(navigating.to)} id="main-content" class="content" tabindex="-1">
      <div class="content-motif" aria-hidden="true"></div>

      {@render children()}
      {#if skeletonDestination}
        <PageSkeleton routeId={skeletonDestination} navigation />
      {/if}
    </main>

    <MobileNavigationDrawer
      {churchName}
      feedbackHref={`/feedback?source=${feedbackSource}`}
      groups={mobileNavigationGroups}
      {isLoggingOut}
      open={mobileNavigationOpen}
      unreadCount={feedbackUnreadCount}
      onLogout={requestMobileLogout}
      onReturnFocus={() => mobileNavigationToggle?.focus()}
      onStateChange={(open) => (mobileNavigationOpen = open)}
    />
  </div>
{/if}

{#if !isErrorRoute}
  <AppToaster />
{/if}
