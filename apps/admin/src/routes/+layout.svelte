<script lang="ts">
  import { afterNavigate, goto } from '$app/navigation';
  import { onMount, untrack } from 'svelte';

  import { navigating, page } from '$app/state';
  import IconHome from '@tabler/icons-svelte-runes/icons/home';
  import IconArrowBarLeft from '@tabler/icons-svelte-runes/icons/arrow-bar-left';
  import IconArrowBarRight from '@tabler/icons-svelte-runes/icons/arrow-bar-right';
  import IconCalendarCheck from '@tabler/icons-svelte-runes/icons/calendar-check';
  import IconChartBar from '@tabler/icons-svelte-runes/icons/chart-bar';
  import IconCoins from '@tabler/icons-svelte-runes/icons/coins';
  import IconFolder from '@tabler/icons-svelte-runes/icons/folder';
  import IconHeart from '@tabler/icons-svelte-runes/icons/heart';
  import IconHeartHandshake from '@tabler/icons-svelte-runes/icons/heart-handshake';
  import IconMenu2 from '@tabler/icons-svelte-runes/icons/menu-2';
  import IconMessageCircle from '@tabler/icons-svelte-runes/icons/message-circle';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';
  import IconSettings from '@tabler/icons-svelte-runes/icons/settings';
  import IconSpeakerphone from '@tabler/icons-svelte-runes/icons/speakerphone';
  import IconUsersGroup from '@tabler/icons-svelte-runes/icons/users-group';

  import '../app.css';

  import AppToaster from '$lib/components/AppToaster.svelte';
  import EgliseChurchMark from '$lib/components/EgliseChurchMark.svelte';
  import MobileFeedbackActions from '$lib/components/MobileFeedbackActions.svelte';
  import MobileNavigationDrawer, {
    type MobileNavigationGroup
  } from '$lib/components/MobileNavigationDrawer.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { provideAppShellContext } from '$lib/app-shell-context';
  import { provideFeedbackWorkspaceContext } from '$lib/feedback-context';
  import { createPeopleWorkspace, providePeopleWorkspace } from '$lib/people-workspace';
  import { clearFeedbackDrafts, createFeedbackClient, type FeedbackContext } from '$lib/feedback';
  import { showErrorToast } from '$lib/toast';
  import { buildPeopleAccess, canUsePeopleCapability, isAssignedWorkspaceRole } from '$lib/access';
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
  import { isV2ItemActive, v2MobileWorkspaceLabel, type V2NavIconKey } from '$lib/v2-navigation';
  import {
    activeV2Role,
    allV2Roles,
    canRecordV2Offerings,
    canViewAllV2Feedback,
    getV2RoleMeta,
    initialiseActiveV2Role,
    setActiveV2Role,
    v2NavigationGroupsForRole,
    v2LandingHref,
    type V2Role,
    type V2RoleScope
  } from '$lib/v2-roles';
  import V2SidebarFooter from '$lib/components/v2/V2SidebarFooter.svelte';

  let { children, data } = $props();
  let sidebarCollapsed = $state(false);
  let sessionReady = $state(false);
  let isLoggingOut = $state(false);
  let workspaceExitGuard: ((continueExit: () => Promise<void>) => boolean) | undefined;
  let navigationFeedbackTimer: number | undefined;
  let routeProgressVisible = $state(false);
  let routeAnimation: Animation | undefined;
  let mobileNavigationToggle = $state<HTMLButtonElement>();
  let mobileNavigationOpen = $state(false);
  let feedbackUnreadCount = $state(untrack(() => data.feedbackUnreadCount ?? 0));
  let feedbackPresenceRequest = 0;
  let feedbackUnreadScope = '';
  let mobileLogoutFocusRoute: string | undefined;
  let loadedPeopleScope: string | undefined;
  let seededPeopleActivityScope: string | undefined;
  let loadedV2RoleScope = $state<string | undefined>();

  const isAuthenticationRoute = $derived(
    page.url.pathname === '/login' || page.url.pathname === '/signup'
  );
  const allowsSignedInAccess = $derived(false);
  // Action failures populate `page.form`; they are still part of the current
  // workspace screen and must retain its navigation and contextual feedback.
  const isErrorRoute = $derived(page.status >= 400 && !page.form);
  const requiresAuthentication = $derived(
    !isAuthenticationRoute && !isErrorRoute && page.url.pathname !== '/offline'
  );
  const skeletonDestination = $derived.by(() => {
    const target = navigating.to;

    if (!routeProgressVisible || !target?.route.id) {
      return null;
    }

    // Keep the current table in place while its filters or page number change.
    const detailParameters = ['thread', 'compose', 'cohort', 'guide', 'notice'];

    if (
      target.url.pathname === page.url.pathname &&
      !detailParameters.some(
        (key) => target.url.searchParams.get(key) !== page.url.searchParams.get(key)
      )
    ) {
      return null;
    }

    if (
      target.url.pathname === '/' ||
      target.route.id === '/accept-invite' ||
      target.route.id === '/forgot-password' ||
      target.route.id.startsWith('/auth/')
    ) {
      return null;
    }

    return target.url;
  });
  const destinationIsAuth = $derived(
    skeletonDestination?.pathname === '/login' || skeletonDestination?.pathname === '/signup'
  );
  const standaloneSkeleton = $derived(
    isAuthenticationRoute || isErrorRoute || destinationIsAuth ? skeletonDestination : null
  );
  const usesSupabaseAuth = $derived(data.authMode === 'supabase');
  const signedIn = $derived(usesSupabaseAuth ? data.user !== null : $prototypeSession.signedIn);
  const v2RoleScope = $derived<V2RoleScope | null>(
    usesSupabaseAuth
      ? data.user && data.workspace
        ? {
            authMode: 'supabase',
            userId: data.user.id,
            workspaceId: data.workspace.id,
            workspaceRole: data.workspace.role
          }
        : null
      : { authMode: 'prototype' }
  );
  const v2RoleScopeKey = $derived(
    v2RoleScope
      ? v2RoleScope.authMode === 'prototype'
        ? 'prototype'
        : `${v2RoleScope.userId}:${v2RoleScope.workspaceId}:${v2RoleScope.workspaceRole}`
      : undefined
  );
  const roleReady = $derived(
    sessionReady && v2RoleScopeKey !== undefined && loadedV2RoleScope === v2RoleScopeKey
  );
  const waitingForWorkspace = $derived(
    requiresAuthentication &&
      ((!usesSupabaseAuth && (!sessionReady || !signedIn)) ||
        !roleReady ||
        !signedIn ||
        page.url.pathname === '/')
  );
  const canAccessSettings = $derived(
    !usesSupabaseAuth || data.workspace?.role === 'owner' || data.workspace?.role === 'admin'
  );
  const peopleScopeKey = $derived(
    `${usesSupabaseAuth ? 'signed-in' : 'prototype'}:${signedIn}:${data.user?.id ?? $prototypeSession.administrator?.email ?? ''}:${data.workspace?.id ?? ''}:${data.workspace?.role ?? ''}`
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
      !usesSupabaseAuth || data.workspace?.role === 'owner' || data.workspace?.role === 'admin'
  });
  const mobileHomeHref = $derived(v2RoleScope ? v2LandingHref(v2RoleScope, $activeV2Role) : '/');
  const isMobileDrawerRouteActive = $derived(
    page.url.pathname !== mobileHomeHref && !['/settings', '/feedback'].includes(page.url.pathname)
  );
  const feedbackUnreadOptions = $derived({ viewerRole: $activeV2Role });
  const availableV2Roles = $derived<V2Role[]>(
    v2RoleScope?.authMode === 'supabase' && isAssignedWorkspaceRole(v2RoleScope.workspaceRole)
      ? [$activeV2Role]
      : canAccessSettings
        ? allV2Roles
        : ['facilitator']
  );
  const activeV2RoleMeta = $derived(getV2RoleMeta($activeV2Role));
  const roleV2NavigationGroups = $derived(v2NavigationGroupsForRole($activeV2Role));
  const effectiveCanAccessSettings = $derived(
    activeV2RoleMeta.canAccessSettings && (usesSupabaseAuth || $activeV2Role === 'owner')
  );
  const settingsRoutePath = '/settings';
  const feedbackRoutePath = '/feedback';
  const feedbackNavHref = $derived(
    page.url.pathname.startsWith('/feedback')
      ? '/feedback'
      : `/feedback?area=${encodeURIComponent(page.url.pathname)}`
  );
  const mobileWorkspaceLabel = $derived(v2MobileWorkspaceLabel(page.url.pathname));

  function toggleDesktopNavigation() {
    sidebarCollapsed = !sidebarCollapsed;
  }

  function handleV2RoleChange(nextRole: V2Role): void {
    const scope = v2RoleScope;

    if (!scope) return;

    const continueRoleChange = async () => {
      setActiveV2Role(nextRole, scope);
      const destination = getV2RoleMeta(nextRole).defaultHref;

      if (page.url.pathname !== destination) {
        await goto(destination);
      }
    };

    if (workspaceExitGuard?.(continueRoleChange)) return;

    void continueRoleChange();
  }

  const v2IconMap: Record<V2NavIconKey, typeof IconUsersGroup> = {
    'users-group': IconUsersGroup,
    'calendar-check': IconCalendarCheck,
    coins: IconCoins,
    'heart-handshake': IconHeartHandshake,
    'chart-bar': IconChartBar,
    school: IconSchool,
    heart: IconHeart,
    folder: IconFolder,
    speakerphone: IconSpeakerphone
  };

  const mobileNavigationGroups = $derived.by<MobileNavigationGroup[]>(() => {
    const groups: MobileNavigationGroup[] = roleV2NavigationGroups.map((group) => ({
      label: group.label,
      items: group.items
        .filter((item): item is typeof item & { href: string } => Boolean(item.href))
        .map((item) => ({
          active: isV2ItemActive(page.url.pathname, item),
          disabled: item.disabled,
          href: item.href,
          icon: v2IconMap[item.icon],
          label: item.label
        }))
    }));

    if (effectiveCanAccessSettings) {
      groups.push({
        label: 'Workspace',
        items: [
          {
            active: page.url.pathname === settingsRoutePath,
            href: settingsRoutePath,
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
      !roleReady ||
      !signedIn ||
      isAuthenticationRoute ||
      isErrorRoute ||
      document.visibilityState !== 'visible'
    ) {
      return;
    }

    const request = ++feedbackPresenceRequest;
    const context = feedbackContext;
    const unreadOptions = feedbackUnreadOptions;

    try {
      const unreadCount = await createFeedbackClient(context).unreadCount(unreadOptions);

      if (
        request !== feedbackPresenceRequest ||
        context.userId !== feedbackContext.userId ||
        context.workspaceId !== feedbackContext.workspaceId ||
        unreadOptions?.viewerRole !== feedbackUnreadOptions?.viewerRole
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

    if (workspaceExitGuard?.(completeLogOut)) return true;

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

  function registerWorkspaceExitGuard(guard: (continueExit: () => Promise<void>) => boolean) {
    workspaceExitGuard = guard;

    return () => {
      if (workspaceExitGuard === guard) workspaceExitGuard = undefined;
    };
  }

  provideAppShellContext({
    isLoggingOut: () => isLoggingOut,
    registerWorkspaceExitGuard,
    requestLogout
  });
  provideFeedbackWorkspaceContext({
    feedbackContext: () => feedbackContext,
    isReady: () => sessionReady,
    updateUnread: updateFeedbackUnread
  });
  const peopleWorkspace = createPeopleWorkspace({
    isPrototype: () => !usesSupabaseAuth,
    canCreate: () =>
      !usesSupabaseAuth ||
      (data.workspace !== null &&
        data.workspace !== undefined &&
        (canUsePeopleCapability(data.workspace.role, 'edit') ||
          data.workspace.role === 'facilitator' ||
          data.workspace.role === 'school_facilitator')),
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

    let restoredRole = $activeV2Role;

    if (v2RoleScope) {
      const scope = v2RoleScopeKey;

      if (loadedV2RoleScope !== scope) {
        restoredRole = initialiseActiveV2Role(v2RoleScope);
        loadedV2RoleScope = scope;
      }
    } else {
      loadedV2RoleScope = undefined;
    }

    if (!usesSupabaseAuth && isAuthenticationRoute && page.url.searchParams.get('logout') === '1') {
      signOutPrototypeAdministrator();
      void goto('/login', { replaceState: true });

      return;
    }

    if (requiresAuthentication && !signedIn) {
      void goto('/login', { replaceState: true });

      return;
    }

    if (signedIn && !v2RoleScope) return;

    if (isAuthenticationRoute && signedIn && !allowsSignedInAccess) {
      const next = usesSupabaseAuth && typeof page.data.next === 'string' ? page.data.next : '/';

      void goto(next, { replaceState: true });

      return;
    }

    if (page.url.pathname === '/' && signedIn) {
      const destination = v2RoleScope ? v2LandingHref(v2RoleScope, restoredRole) : '/';

      if (destination !== page.url.pathname) {
        void goto(`${destination}${page.url.search}${page.url.hash}`, { replaceState: true });
      }
    }
  });

  $effect(() => {
    const scope = peopleScopeKey;
    const needsPeople = page.route.id?.startsWith('/(workspace)') ?? false;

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
    const workspaceId = feedbackContext.workspaceId;
    const userId = feedbackContext.userId;
    const roleScope = feedbackUnreadOptions.viewerRole;
    const canRefresh =
      sessionReady && signedIn && roleReady && !isAuthenticationRoute && !isErrorRoute;
    const scope = `${workspaceId}:${userId}:${roleScope}`;
    const seedMatches =
      usesSupabaseAuth &&
      data.user?.id === userId &&
      data.workspace?.id === workspaceId &&
      roleScope === 'admin';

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

{#snippet navigationLoader(destination: URL)}
  <PageSkeleton
    routeId={destination.pathname}
    search={destination.search}
    role={$activeV2Role}
    canEditPeople={Boolean(buildPeopleAccess(data.authMode, data.workspace?.role)?.canEdit)}
    canRecordOfferings={canRecordV2Offerings($activeV2Role, data.authMode, data.workspace?.role)}
    showRoleColumn={destination.pathname === '/feedback' && canViewAllV2Feedback($activeV2Role)}
    navigation
  />
{/snippet}

<a
  class="skip-link"
  href={standaloneSkeleton || waitingForWorkspace ? '#loading-content' : '#main-content'}
  >Skip to main content</a
>

{#if routeProgressVisible}
  {#if !skeletonDestination}
    <div aria-hidden="true" class="route-progress"></div>
    <p class="sr-only" role="status">Loading page</p>
  {/if}
{/if}

{#if isAuthenticationRoute || isErrorRoute}
  <div hidden={Boolean(skeletonDestination)}>{@render children()}</div>
{:else if waitingForWorkspace && !standaloneSkeleton}
  <div class="app-shell" class:sidebar-collapsed={sidebarCollapsed}>
    <aside class="sidebar sidebar-compact" aria-hidden="true">
      <div class="sidebar-header"><span class="brand"><EgliseChurchMark /></span></div>
      <div class="loading-nav">
        {#each [1, 2, 3, 4] as row (row)}<span></span>{/each}
      </div>
    </aside>
    <main id="loading-content" class="content" tabindex="-1">
      <PageSkeleton
        routeId={page.url.pathname}
        search={page.url.search}
        role={isAssignedWorkspaceRole(data.workspace?.role) ? data.workspace.role : undefined}
      />
    </main>
  </div>
{:else if !waitingForWorkspace}
  <div
    class:sidebar-collapsed={sidebarCollapsed}
    class="app-shell"
    style:display={destinationIsAuth ? 'none' : undefined}
  >
    <header class="mobile-topbar">
      <div class="mobile-context">
        <a class="mobile-brand" href={mobileHomeHref} aria-label={`${churchName} home`}>
          <EgliseChurchMark />
          <span class="mobile-church-name" title={churchName}>{churchName}</span>
        </a>
        <p class="mobile-workspace-name">{mobileWorkspaceLabel}</p>
      </div>
      <MobileFeedbackActions href={feedbackNavHref} unreadCount={feedbackUnreadCount} />
    </header>

    <aside
      class="sidebar sidebar-compact"
      id="application-sidebar"
      aria-label="Application navigation"
    >
      <div class="sidebar-header">
        <a class="brand" href={mobileHomeHref} aria-label={`${churchName} People and Membership`}>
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
        {#each roleV2NavigationGroups as group, groupIndex}
          <section class="navigation-group" aria-labelledby={`navigation-group-${groupIndex}`}>
            <p class="navigation-group-label" id={`navigation-group-${groupIndex}`}>
              {group.label}
            </p>

            <div class="navigation-group-items" id={`navigation-group-items-${groupIndex}`}>
              <div class="navigation-group-items-inner">
                {#each group.items as item}
                  {@const ItemIcon = v2IconMap[item.icon]}
                  {@const active = isV2ItemActive(page.url.pathname, item)}
                  {#if item.disabled}
                    <span
                      aria-disabled="true"
                      class="nav-link nav-future"
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      <ItemIcon aria-hidden="true" size={21} stroke={1.8} />
                      <span class="nav-copy">{item.label}</span>
                      <span aria-hidden="true" class="nav-tooltip">{item.label}</span>
                    </span>
                  {:else}
                    <a
                      aria-current={active ? 'page' : undefined}
                      aria-label={item.label}
                      class="nav-link"
                      class:active
                      href={item.href}
                      title={sidebarCollapsed ? item.label : undefined}
                    >
                      <ItemIcon aria-hidden="true" size={21} stroke={1.8} />
                      <span class="nav-copy">{item.label}</span>
                      <span aria-hidden="true" class="nav-tooltip">{item.label}</span>
                    </a>
                  {/if}
                {/each}
              </div>
            </div>
          </section>
        {/each}

        <section
          class="navigation-group settings-navigation-group"
          aria-labelledby="settings-group"
        >
          <p class="navigation-group-label" id="settings-group">Workspace</p>
          <div class="navigation-group-items" id="navigation-group-items-workspace">
            <div class="navigation-group-items-inner">
              {#if effectiveCanAccessSettings}
                <a
                  aria-current={page.url.pathname === settingsRoutePath ? 'page' : undefined}
                  aria-label="Church settings"
                  class="nav-link"
                  class:active={page.url.pathname === settingsRoutePath}
                  href={settingsRoutePath}
                  title={sidebarCollapsed ? 'Church settings' : undefined}
                >
                  <IconSettings aria-hidden="true" size={21} stroke={1.8} />
                  <span class="nav-copy">Settings</span>
                  <span aria-hidden="true" class="nav-tooltip">Church settings</span>
                </a>
              {/if}

              <a
                aria-describedby={feedbackUnreadCount ? 'sidebar-feedback-unread' : undefined}
                aria-current={page.url.pathname === feedbackRoutePath ? 'page' : undefined}
                aria-label="Feedback"
                class="feedback-nav-link nav-link"
                class:active={page.url.pathname === feedbackRoutePath}
                href={feedbackNavHref}
                title={sidebarCollapsed ? 'Feedback' : undefined}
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
            </div>
          </div>
        </section>
      </nav>

      <V2SidebarFooter
        activeRole={$activeV2Role}
        availableRoles={availableV2Roles}
        collapsed={sidebarCollapsed}
        email={administratorEmail}
        {isLoggingOut}
        name={administratorName}
        onlogout={requestLogout}
        onselectrole={handleV2RoleChange}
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
        href={mobileHomeHref}
        aria-current={page.url.pathname === mobileHomeHref ? 'page' : undefined}
      >
        <IconHome aria-hidden="true" size={22} />
        <span>Home</span>
      </a>
      {#if effectiveCanAccessSettings}
        {@const mobileSettingsHref = settingsRoutePath}
        <a
          class="mobile-quick-settings"
          href={mobileSettingsHref}
          aria-current={page.url.pathname === mobileSettingsHref ? 'page' : undefined}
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
      {#if skeletonDestination && !destinationIsAuth}
        {@render navigationLoader(skeletonDestination)}
      {/if}
    </main>

    <MobileNavigationDrawer
      {churchName}
      feedbackHref={feedbackNavHref}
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

{#if standaloneSkeleton}
  <main id="loading-content" tabindex="-1" class:standalone-workspace={!destinationIsAuth}>
    {@render navigationLoader(standaloneSkeleton)}
  </main>
{/if}

{#if !isErrorRoute}
  <AppToaster />
{/if}

<style>
  .loading-nav {
    display: grid;
    gap: 20px;
    padding: 0 12px;
  }
  .loading-nav span {
    background: currentColor;
    opacity: 0.15;
    border-radius: 6px;
    height: 12px;
    width: 65%;
  }
  .standalone-workspace {
    padding: 24px clamp(16px, 4vw, 56px);
  }
</style>
