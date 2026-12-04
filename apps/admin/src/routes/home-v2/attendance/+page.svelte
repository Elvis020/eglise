<script lang="ts">
  import { browser } from '$app/environment';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import IconCalendarCheck from '@tabler/icons-svelte-runes/icons/calendar-check';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import { calendarSelection } from '$lib/calendar-period';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import { clampPage, pageItems } from '$lib/directory';
  import type { Person } from '$lib/domain';
  import { lockPageScroll } from '$lib/page-scroll';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import {
    effectiveAttendanceCount,
    ensureCurrentV2Attendance,
    entryWordDigestCount,
    filterV2Attendance,
    summarizeV2Attendance,
    v2AttendanceEntries,
    v2AttendanceGroupLabel,
    v2AttendanceGroups,
    v2ServiceDayLabel,
    v2ServiceDays,
    wordDigestClasses,
    wordDigestClassLabel,
    wordDigestSessionCount,
    type V2AttendanceEntry,
    type V2AttendanceGroup,
    type V2ServiceDay
  } from '$lib/v2-attendance';
  import { activeV2Role } from '$lib/v2-roles';

  ensureCurrentV2Attendance();

  const peopleWorkspace = usePeopleWorkspace();
  const { people, ready, error } = peopleWorkspace;

  const PAGE_SIZE = 200;

  const serviceDayOptions: EgliseSelectOption[] = [
    { label: 'All services', value: 'all' },
    ...v2ServiceDays
  ];

  const groupOptions: EgliseSelectOption[] = [
    { label: 'All groups', value: 'all' },
    ...v2AttendanceGroups
  ];

  const isOwner = $derived($activeV2Role === 'owner');
  const isFacilitatorView = $derived(
    isOwner || $activeV2Role === 'facilitator' || $activeV2Role === 'admin'
  );
  const returnHref = $derived.by(() => {
    const raw = page.url.searchParams.get('back');

    if (!raw || (!isOwner && $activeV2Role !== 'admin')) return null;

    try {
      const url = new URL(raw, page.url.origin);

      if (
        url.origin !== page.url.origin ||
        !/^\/home-v2\/(reports\/(sunday|mid-week|friday)|resources|announcements)$/.test(
          url.pathname
        ) ||
        (url.pathname.startsWith('/home-v2/reports/') && !isOwner)
      )
        return null;

      return `${url.pathname}${url.search}${url.hash}`;
    } catch {
      return null;
    }
  });
  let locationScope = $state(page.url.searchParams.get('location') ?? '');
  let serviceNameScope = $state(page.url.searchParams.get('serviceName') ?? '');
  const attendanceBackHref = $derived.by(() => {
    const params = new URLSearchParams(page.url.searchParams);

    if (serviceDayFilter !== 'all') params.set('serviceDay', serviceDayFilter);
    else params.delete('serviceDay');
    if (groupFilter !== 'all') params.set('group', groupFilter);
    else params.delete('group');
    if (locationScope) params.set('location', locationScope);
    else params.delete('location');
    if (selectedEntry) params.set('entry', selectedEntry.id);
    if (serviceNameScope) params.set('serviceName', serviceNameScope);
    else params.delete('serviceName');

    return `/home-v2/attendance?${params}${page.url.hash}`;
  });

  let query = $state('');
  let serviceDayFilter = $state<'all' | V2ServiceDay>(
    (() => {
      const param = page.url.searchParams.get('serviceDay');

      return v2ServiceDays.some((item) => item.value === param) ? (param as V2ServiceDay) : 'all';
    })()
  );
  let groupFilter = $state<'all' | V2AttendanceGroup>(
    (() => {
      const param = page.url.searchParams.get('group');

      return v2AttendanceGroups.some((item) => item.value === param)
        ? (param as V2AttendanceGroup)
        : 'all';
    })()
  );
  let previousUrlScope = '';
  $effect(() => {
    const params = page.url.searchParams;
    const scope = JSON.stringify([
      params.get('serviceDay'),
      params.get('group'),
      params.get('location'),
      params.get('serviceName')
    ]);

    if (scope === previousUrlScope) return;
    previousUrlScope = scope;
    const service = params.get('serviceDay');
    const group = params.get('group');

    serviceDayFilter = v2ServiceDays.some((item) => item.value === service)
      ? (service as V2ServiceDay)
      : 'all';
    groupFilter = v2AttendanceGroups.some((item) => item.value === group)
      ? (group as V2AttendanceGroup)
      : 'all';
    locationScope = params.get('location') ?? '';
    serviceNameScope = params.get('serviceName') ?? '';
  });

  let currentPage = $state(1);
  let selectedEntry = $state<V2AttendanceEntry | null>(null);
  let detailDialog = $state<HTMLDialogElement>();
  let detailBackdropPointerDown = false;
  let dismissedEntry = $state<string | null>(null);
  let lastTriggerButton: HTMLButtonElement | null = null;
  let desktop = $state(browser && window.matchMedia('(min-width: 961px)').matches);

  const selection = $derived(calendarSelection(page.url.searchParams));

  const newAttendanceHref = $derived.by(() => {
    const params = new URLSearchParams();
    const period = page.url.searchParams.get('period');
    const date = page.url.searchParams.get('date');

    if (period) params.set('period', period);
    if (date) params.set('date', date);
    if (serviceDayFilter !== 'all') params.set('serviceDay', serviceDayFilter);
    if (groupFilter !== 'all') params.set('group', groupFilter);

    const search = params.toString();

    return search ? `/home-v2/attendance/new?${search}` : '/home-v2/attendance/new';
  });

  const filteredEntries = $derived(
    filterV2Attendance($v2AttendanceEntries, {
      anchor: selection.anchor,
      group: groupFilter,
      period: selection.period,
      query,
      serviceDay: serviceDayFilter
    }).filter(
      (entry) =>
        (!locationScope || entry.location === locationScope) &&
        (!serviceNameScope || entry.serviceName === serviceNameScope)
    )
  );

  const summary = $derived(summarizeV2Attendance(filteredEntries));
  const totalAttendance = $derived(
    summary.sundayServicesTotal +
      summary.wordDigestTotal +
      summary.midweekTotal +
      summary.fridayTotal
  );

  function sharePercent(part: number, total: number): number {
    if (total <= 0 || part <= 0) return 0;

    return Math.round((part / total) * 100);
  }

  $effect(() => {
    void selection.anchor;
    void selection.period;
    void serviceDayFilter;
    void groupFilter;
    void query;
    currentPage = 1;
  });

  const safePage = $derived(clampPage(currentPage, filteredEntries.length, PAGE_SIZE));
  const pagedEntries = $derived(pageItems(filteredEntries, safePage, PAGE_SIZE));
  const hasActiveFilters = $derived(
    Boolean(query.trim()) ||
      serviceDayFilter !== 'all' ||
      groupFilter !== 'all' ||
      Boolean(locationScope) ||
      Boolean(serviceNameScope)
  );

  function resolveAttendees(ids: string[]): Person[] {
    return ids
      .map((id) => $people.find((person) => person.id === id))
      .filter((person): person is Person => Boolean(person));
  }

  function formatDate(isoDate: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00`));
  }

  function clearFilters(): void {
    query = '';
    serviceDayFilter = 'all';
    groupFilter = 'all';
    locationScope = '';
    serviceNameScope = '';
  }

  function openDetail(entry: V2AttendanceEntry, trigger: HTMLButtonElement): void {
    lastTriggerButton = trigger;
    selectedEntry = entry;
  }

  function closeDetail(): void {
    selectedEntry = null;
    if (page.url.searchParams.has('entry')) {
      dismissedEntry = page.url.searchParams.get('entry');
      const url = new URL(page.url);

      url.searchParams.delete('entry');
      void goto(`${url.pathname}${url.search}${url.hash}`, {
        replaceState: true,
        noScroll: true,
        keepFocus: true
      });
    }
    void tick().then(() => {
      (
        lastTriggerButton ?? document.querySelector<HTMLElement>('#v2-attendance-register-heading')
      )?.focus();
    });
  }

  function handleDetailDialogClick(event: MouseEvent & { currentTarget: HTMLDialogElement }): void {
    const clickedBackdrop = detailBackdropPointerDown && event.target === event.currentTarget;

    detailBackdropPointerDown = false;
    if (desktop && clickedBackdrop) closeDetail();
  }

  function handleDetailDialogCancel(event: Event): void {
    event.preventDefault();
    closeDetail();
  }

  $effect(() => {
    const id = page.url.searchParams.get('entry');

    if (!id || selectedEntry || id === dismissedEntry) return;

    const entry = filteredEntries.find((item) => item.id === id);

    if (entry) selectedEntry = entry;
  });

  $effect(() => {
    if (!browser) return;

    const media = window.matchMedia('(min-width: 961px)');
    const sync = () => (desktop = media.matches);

    sync();
    media.addEventListener('change', sync);

    return () => media.removeEventListener('change', sync);
  });

  $effect(() => {
    const dialog = detailDialog;

    if (!dialog || !selectedEntry) return;

    const releaseScroll = lockPageScroll();

    dialog.showModal();

    return () => {
      dialog.close();
      releaseScroll();
    };
  });
</script>

<svelte:head><title>Attendance | Eglise</title></svelte:head>

{#if !isFacilitatorView}
  <V2ComingSoonPage
    eyebrow="People"
    title="Attendance"
    description="Church-wide attendance overview for this role is coming soon."
    icon="calendar-check"
  />
{:else}
  <section class="page workflow-page v2-attendance-page records-viewport-page">
    <header class="page-head">
      <div>
        {#if returnHref}
          <Breadcrumbs
            items={[
              {
                label: returnHref.startsWith('/home-v2/resources')
                  ? 'Resources'
                  : returnHref.startsWith('/home-v2/announcements')
                    ? 'Announcements'
                    : 'Back to report',
                href: returnHref
              }
            ]}
          />
        {/if}
        <p class="eyebrow">People</p>
        <h1 tabindex="-1">Attendance</h1>
        <p class="page-intro">
          {isOwner
            ? 'Review attendance by service, location, group, and Word Digest class.'
            : 'Record attendance by location, group, attendee names, and Word Digest classes.'}
        </p>
      </div>
      {#if !isOwner}
        <a class="button primary" href={newAttendanceHref}>
          <IconPlus aria-hidden="true" size={18} stroke={1.8} />
          Record attendance
        </a>
      {/if}
    </header>

    {#if isOwner}
      <dl class="att-kpi-grid" aria-label="Attendance totals for selected records">
        <div class="att-kpi-card">
          <dt>Sunday services</dt>
          <dd>{summary.sundayServicesTotal}</dd>
        </div>
        <div class="att-kpi-card">
          <dt>Mid-Week service</dt>
          <dd>{summary.midweekTotal}</dd>
        </div>
        <div class="att-kpi-card">
          <dt>Friday service</dt>
          <dd>{summary.fridayTotal}</dd>
        </div>
        <div class="att-kpi-card">
          <dt>Word Digest class attendance</dt>
          <dd>{summary.wordDigestTotal}</dd>
        </div>
      </dl>
      <p>
        Attendance counts are recorded attendances, not unique people. Word Digest is reported
        separately.
      </p>
    {:else}
      <dl class="att-kpi-grid" aria-label="Attendance totals for period">
        <div class="att-kpi-card att-kpi-total">
          <div class="att-kpi-head">
            <dt>Sunday services</dt>
            <span class="att-kpi-share"
              >{sharePercent(summary.sundayServicesTotal, totalAttendance)}%</span
            >
          </div>
          <dd>{summary.sundayServicesTotal}</dd>
          <div class="att-share-track" aria-hidden="true">
            <span
              class="att-share-fill sunday"
              style:width={`${sharePercent(summary.sundayServicesTotal, totalAttendance)}%`}
            ></span>
          </div>
        </div>
        <div class="att-kpi-card">
          <div class="att-kpi-head">
            <dt>Word Digest</dt>
            <span class="att-kpi-share"
              >{sharePercent(summary.wordDigestTotal, totalAttendance)}%</span
            >
          </div>
          <dd>{summary.wordDigestTotal}</dd>
          <div class="att-share-track" aria-hidden="true">
            <span
              class="att-share-fill digest"
              style:width={`${sharePercent(summary.wordDigestTotal, totalAttendance)}%`}
            ></span>
          </div>
        </div>
        <div class="att-kpi-card">
          <div class="att-kpi-head">
            <dt>Mid-Week study</dt>
            <span class="att-kpi-share">{sharePercent(summary.midweekTotal, totalAttendance)}%</span
            >
          </div>
          <dd>{summary.midweekTotal}</dd>
          <div class="att-share-track" aria-hidden="true">
            <span
              class="att-share-fill midweek"
              style:width={`${sharePercent(summary.midweekTotal, totalAttendance)}%`}
            ></span>
          </div>
        </div>
        <div class="att-kpi-card">
          <div class="att-kpi-head">
            <dt>Friday services</dt>
            <span class="att-kpi-share">{sharePercent(summary.fridayTotal, totalAttendance)}%</span>
          </div>
          <dd>{summary.fridayTotal}</dd>
          <div class="att-share-track" aria-hidden="true">
            <span
              class="att-share-fill friday"
              style:width={`${sharePercent(summary.fridayTotal, totalAttendance)}%`}
            ></span>
          </div>
        </div>
      </dl>
    {/if}

    <section class="word-digest-strip" aria-labelledby="word-digest-classes-heading">
      <h2 id="word-digest-classes-heading">Word Digest by class</h2>
      <div class="word-digest-grid">
        {#each wordDigestClasses as item}
          <div class="word-digest-card">
            <span>{item.label}</span>
            <strong>{summary.wordDigestByClass[item.value]}</strong>
          </div>
        {/each}
      </div>
    </section>

    {#if locationScope || serviceNameScope}
      <p>
        Showing {locationScope || serviceNameScope} records.
        <button
          class="button secondary"
          type="button"
          onclick={() => {
            locationScope = '';
            serviceNameScope = '';
          }}>Clear scope</button
        >
      </p>
    {/if}
    <section
      class="workflow-section v2-attendance-register"
      aria-labelledby="v2-attendance-register-heading"
    >
      <h2 id="v2-attendance-register-heading" class="sr-only" tabindex="-1">Attendance register</h2>

      <RecordsTableFrame
        compact
        scrollLabel="Attendance register"
        scrollKey={`${selection.period}:${selection.anchor}:${serviceDayFilter}:${groupFilter}:${query}:${safePage}`}
      >
        {#snippet toolbar()}
          <div class="att-table-toolbar">
            <div class="att-toolbar-filters">
              <div class="att-toolbar-period">
                <CalendarPeriodFilter compact />
              </div>
              <div class="att-toolbar-selects">
                <div class="field att-compact-field">
                  <label class="sr-only" for="v2-attendance-day">Service</label>
                  <EgliseSelect
                    id="v2-attendance-day"
                    bind:value={serviceDayFilter}
                    menuMode="floating"
                    options={serviceDayOptions}
                  />
                </div>
                <div class="field att-compact-field">
                  <label class="sr-only" for="v2-attendance-group">Group</label>
                  <EgliseSelect
                    id="v2-attendance-group"
                    bind:value={groupFilter}
                    menuMode="floating"
                    options={groupOptions}
                  />
                </div>
              </div>
            </div>
          </div>
        {/snippet}

        {#if pagedEntries.length}
          <table class="directory v2-attendance-table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Service</th>
                <th scope="col">Location</th>
                <th scope="col">Group</th>
                <th scope="col" class="att-count-heading">Attendance</th>
                <th scope="col" class="att-count-heading">Word Digest</th>
              </tr>
            </thead>
            <tbody>
              {#each pagedEntries as entry (entry.id)}
                {@const digestTotal = entryWordDigestCount(entry)}
                <tr
                  class="att-row"
                  class:selected={selectedEntry?.id === entry.id}
                  onclick={(event) => {
                    const trigger = event.currentTarget.querySelector('button');

                    if (trigger) openDetail(entry, trigger);
                  }}
                >
                  <td data-label="Date">{formatDate(entry.date)}</td>
                  <th data-label="Service" scope="row">
                    <button
                      class="att-row-trigger"
                      type="button"
                      onclick={(event) => {
                        event.stopPropagation();
                        openDetail(entry, event.currentTarget);
                      }}
                    >
                      {entry.serviceName}
                    </button>
                  </th>
                  <td data-label="Location">{entry.location}</td>
                  <td data-label="Group">
                    <span class="att-type-tag">{v2AttendanceGroupLabel(entry.group)}</span>
                  </td>
                  <td class="att-count-cell" data-label="Attendance">
                    {effectiveAttendanceCount(entry)}
                  </td>
                  <td class="att-count-cell" data-label="Word Digest">
                    {digestTotal > 0 ? digestTotal : '—'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <div class="v2-attendance-empty">
            <span class="v2-attendance-empty-icon" aria-hidden="true">
              <IconCalendarCheck size={24} stroke={1.6} />
            </span>
            <div class="v2-attendance-empty-copy">
              <h2>
                {hasActiveFilters
                  ? 'No matching attendance entries.'
                  : 'No attendance for this period.'}
              </h2>
              <p>
                {hasActiveFilters
                  ? 'Try clearing your filters to see all entries in this period.'
                  : isOwner
                    ? 'Switch to another reporting period.'
                    : 'Switch to another reporting period or record a new attendance entry.'}
              </p>
            </div>
            {#if hasActiveFilters}
              <div class="v2-attendance-empty-actions">
                <button class="button secondary" onclick={clearFilters} type="button">
                  Clear filters
                </button>
              </div>
            {/if}
          </div>
        {/if}

        {#snippet footer()}
          {#if filteredEntries.length > PAGE_SIZE}
            <DirectoryPagination
              bind:page={currentPage}
              pageSize={PAGE_SIZE}
              total={filteredEntries.length}
            />
          {/if}
        {/snippet}
      </RecordsTableFrame>
    </section>

    {#if selectedEntry}
      <dialog
        bind:this={detailDialog}
        aria-labelledby="att-detail-heading"
        class="att-detail-dialog"
        oncancel={handleDetailDialogCancel}
        onclick={handleDetailDialogClick}
        onpointerdown={(event) => {
          detailBackdropPointerDown = event.target === event.currentTarget;
        }}
      >
        <article class="att-detail-panel">
          <header class="att-detail-header">
            <div>
              <p class="eyebrow">Attendance entry</p>
              <h2 id="att-detail-heading">{selectedEntry.serviceName}</h2>
            </div>
            <button
              aria-label="Close attendance details"
              class="att-detail-close"
              onclick={closeDetail}
              type="button"
            >
              <IconX aria-hidden="true" size={18} stroke={1.8} />
            </button>
          </header>

          <div class="att-detail-count-card">
            <span class="att-type-tag">{v2AttendanceGroupLabel(selectedEntry.group)}</span>
            <p class="att-detail-count">{effectiveAttendanceCount(selectedEntry)}</p>
          </div>

          <dl class="att-detail-list">
            <div>
              <dt>Date</dt>
              <dd>{formatDate(selectedEntry.date)}</dd>
            </div>
            <div>
              <dt>Service schedule</dt>
              <dd>{v2ServiceDayLabel(selectedEntry.serviceDay)}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{selectedEntry.location}</dd>
            </div>
            <div>
              <dt>Group</dt>
              <dd>{v2AttendanceGroupLabel(selectedEntry.group)}</dd>
            </div>
            {#if !selectedEntry.attendeeIds.length}
              <div>
                <dt>Attendees</dt>
                <dd>No attendee names recorded.</dd>
              </div>
            {:else if !$ready && $error}
              <div>
                <dt>Attendees</dt>
                <dd role="alert">
                  {$error}
                  <button
                    class="button secondary"
                    type="button"
                    onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry</button
                  >
                </dd>
              </div>
            {:else if !$ready}
              <div>
                <dt>Attendees</dt>
                <dd>Loading attendee names…</dd>
              </div>
            {:else if resolveAttendees(selectedEntry.attendeeIds).length < selectedEntry.attendeeIds.length}
              <div>
                <dt>Attendees</dt>
                <dd>Some recorded attendees could not be found.</dd>
              </div>
            {/if}
            {#if resolveAttendees(selectedEntry.attendeeIds).length}
              <div>
                <dt>
                  Named attendees ({selectedEntry.attendeeIds.length} recorded of {effectiveAttendanceCount(
                    selectedEntry
                  )} attendance)
                </dt>
                <dd class="att-detail-people-list">
                  {#each resolveAttendees(selectedEntry.attendeeIds) as attendee (attendee.id)}
                    <a
                      class="att-person-link"
                      href={`/home-v2/people/${attendee.id}?back=${encodeURIComponent(attendanceBackHref)}`}
                    >
                      {attendee.name}
                    </a>
                  {/each}
                </dd>
              </div>
            {/if}
            <div>
              <dt>Note</dt>
              <dd>{selectedEntry.note || 'No note added.'}</dd>
            </div>
          </dl>

          {#if selectedEntry.wordDigestSessions.length}
            <div class="att-detail-digest">
              <h3>Word Digest classes</h3>
              <ul class="att-detail-digest-list">
                {#each selectedEntry.wordDigestSessions as session (session.wordDigestClass)}
                  {@const sessionPeople = resolveAttendees(session.attendeeIds)}
                  <li>
                    <div class="att-detail-digest-row">
                      <span>{wordDigestClassLabel(session.wordDigestClass)}</span>
                      <span>{session.facilitator}</span>
                      <strong>{wordDigestSessionCount(session)}</strong>
                    </div>
                    <p>
                      {session.attendeeIds.length} named of {wordDigestSessionCount(session)} recorded{$ready &&
                      sessionPeople.length < session.attendeeIds.length
                        ? '; some names unavailable'
                        : ''}.
                    </p>
                    {#if session.attendeeIds.length && !$ready}
                      <p>
                        {$error ? 'Attendee names could not be loaded.' : 'Loading attendee names…'}
                        {#if $error}
                          <button
                            class="button secondary"
                            type="button"
                            onclick={() => void peopleWorkspace.reload().catch(() => {})}
                            >Retry</button
                          >
                        {/if}
                      </p>
                    {/if}
                    {#if sessionPeople.length}
                      <div class="att-detail-digest-names">
                        {#each sessionPeople as attendee (attendee.id)}
                          <a
                            class="att-person-link"
                            href={`/home-v2/people/${attendee.id}?back=${encodeURIComponent(attendanceBackHref)}`}
                          >
                            {attendee.name}
                          </a>
                        {/each}
                      </div>
                    {/if}
                  </li>
                {/each}
              </ul>
            </div>
          {/if}
        </article>
      </dialog>
    {/if}
  </section>
{/if}

<style>
  .v2-attendance-page {
    display: grid;
    gap: 14px;
    align-content: start;
  }

  .v2-attendance-page.records-viewport-page,
  .v2-attendance-page.records-viewport-page .v2-attendance-register {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }

  .att-kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 12px;
    margin: 0;
  }

  .att-kpi-card {
    display: grid;
    gap: 6px;
    align-content: start;
    padding: 16px 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }

  .att-kpi-total {
    border-color: color-mix(in srgb, var(--primary) 28%, var(--border));
    background: color-mix(in srgb, var(--primary) 4%, var(--surface-raised));
  }

  .att-kpi-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .att-kpi-card dt {
    margin: 0;
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 600;
  }

  .att-kpi-share {
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .att-kpi-card dd {
    margin: 0;
    color: var(--text-primary);
    font: 600 24px/1.15 var(--font-ui);
    font-variant-numeric: tabular-nums;
  }

  .att-kpi-total dd {
    color: var(--primary);
  }

  .att-share-track {
    height: 4px;
    margin-top: 2px;
    border-radius: 999px;
    background: #eae4d5;
    overflow: hidden;
  }

  .att-share-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
  }

  .att-share-fill.sunday {
    background: var(--primary);
  }

  .att-share-fill.digest {
    background: var(--info);
  }

  .att-share-fill.midweek {
    background: var(--accent-warm);
  }

  .att-share-fill.friday {
    background: var(--success);
  }

  .word-digest-strip {
    display: grid;
    gap: 8px;
  }

  .word-digest-strip h2 {
    margin: 0;
    color: var(--text-secondary);
    font: 600 13px/1.3 var(--font-ui);
  }

  .word-digest-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 8px;
  }

  .word-digest-card {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    padding: 9px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
  }

  .word-digest-card span {
    color: var(--text-secondary);
    font-size: 12.5px;
    font-weight: 500;
  }

  .word-digest-card strong {
    color: var(--primary);
    font-size: 16px;
    font-variant-numeric: tabular-nums;
  }

  .att-table-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 12px;
    padding: 13px 16px;
    border-bottom: 1px solid #e6e0d2;
    background: var(--surface-raised);
  }

  .att-toolbar-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    flex: 1 1 auto;
    min-width: 0;
  }

  .att-toolbar-period {
    flex: 0 1 auto;
    min-width: 0;
  }

  .att-toolbar-selects {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  .att-compact-field {
    gap: 0;
    min-width: 176px;
  }

  .att-compact-field :global(.eglise-select-trigger) {
    min-height: 38px;
    height: 38px;
    padding-top: 6px;
    padding-bottom: 6px;
    font-size: 13.5px;
  }

  .att-compact-field :global(.eglise-select-trigger) {
    min-height: 40px;
    font-size: var(--text-sm);
  }

  .att-compact-field :global(.eglise-select-listbox li) {
    min-height: 36px;
    padding: 7px 12px;
    font-size: var(--text-sm);
    white-space: nowrap;
  }

  .v2-attendance-table th[scope='row'] {
    font-weight: 400;
  }

  .v2-attendance-table :global(th),
  .v2-attendance-table :global(td) {
    padding: 9px 14px;
    vertical-align: middle;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .v2-attendance-table :global(tbody th),
  .v2-attendance-table :global(tbody td) {
    font-size: var(--text-sm);
  }

  .att-count-heading {
    text-align: right;
  }

  .att-row {
    cursor: pointer;
    transition: background-color 140ms ease;
  }

  .att-row:hover,
  .att-row.selected {
    background: #f4efe3;
  }

  .att-row-trigger {
    display: inline-block;
    max-width: 100%;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-primary);
    font: inherit;
    font-weight: 550;
    text-align: left;
    cursor: pointer;
  }

  .att-row-trigger:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .att-type-tag {
    display: inline-flex;
    align-items: center;
    padding: 3px 8px;
    border: 1px solid #e2dccd;
    border-radius: 6px;
    background: #f4efe3;
    color: var(--text-secondary);
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
  }

  .att-count-cell {
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }

  .att-detail-dialog {
    position: fixed;
    inset: 0 0 0 auto;
    width: min(440px, 100vw);
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0 0 0 auto;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--border);
    background: var(--surface-raised);
    box-shadow: -12px 0 36px rgb(36 39 31 / 12%);
  }

  .att-detail-dialog::backdrop {
    background: rgb(36 39 31 / 28%);
  }

  .att-detail-panel {
    display: grid;
    gap: 20px;
    align-content: start;
    height: 100%;
    padding: 24px;
    overflow: auto;
  }

  .att-detail-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .att-detail-header h2 {
    margin: 4px 0 0;
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: 400;
    color: var(--text-primary);
  }

  .att-detail-close {
    display: inline-grid;
    width: 36px;
    height: 36px;
    flex: 0 0 auto;
    place-items: center;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: transparent;
    color: var(--text-primary);
    cursor: pointer;
  }

  .att-detail-close:hover {
    background: var(--surface);
  }

  .att-detail-count-card {
    display: grid;
    gap: 8px;
    justify-items: start;
    padding: 16px 18px;
    border: 1px solid color-mix(in srgb, var(--primary) 24%, var(--border));
    border-radius: 12px;
    background: color-mix(in srgb, var(--primary) 4%, var(--surface-raised));
  }

  .att-detail-count {
    margin: 0;
    color: var(--primary);
    font: 600 28px/1.15 var(--font-ui);
    font-variant-numeric: tabular-nums;
  }

  .att-detail-list {
    display: grid;
    gap: 14px;
    margin: 0;
  }

  .att-detail-list div {
    display: grid;
    gap: 4px;
    padding-bottom: 12px;
    border-bottom: 1px solid #ebe5d6;
  }

  .att-detail-list div:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }

  .att-detail-list dt {
    margin: 0;
    color: var(--text-secondary);
    font-size: 12.5px;
    font-weight: 600;
  }

  .att-detail-list dd {
    margin: 0;
    color: var(--text-primary);
    font-size: 15px;
    line-height: 1.45;
  }

  .v2-attendance-empty {
    display: grid;
    gap: 14px;
    min-height: 100%;
    align-content: center;
    justify-items: center;
    padding: 48px 24px;
    text-align: center;
    color: var(--text-secondary);
  }

  .v2-attendance-empty-icon {
    display: grid;
    width: 48px;
    height: 48px;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--primary) 22%, var(--border));
    border-radius: 50%;
    color: var(--primary);
    background: color-mix(in srgb, var(--primary) 7%, var(--surface-raised));
  }

  .v2-attendance-empty-copy {
    display: grid;
    gap: 6px;
    max-width: 30rem;
  }

  .v2-attendance-empty h2 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-display);
    font-size: 26px;
    font-weight: 400;
  }

  .v2-attendance-empty p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.45;
  }

  .v2-attendance-empty-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin-top: 2px;
  }

  @media (max-width: 1120px) {
    .att-kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .word-digest-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .att-kpi-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .word-digest-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .att-detail-digest {
    display: grid;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--border);
  }

  .att-detail-digest h3 {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .att-detail-digest-list {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .att-detail-digest-list li {
    padding: 8px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
  }

  .att-detail-digest-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
    gap: 8px;
    align-items: center;
    font-size: 14px;
  }

  .att-detail-digest-names {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 6px 0 0;
  }

  .att-detail-people-list {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .att-person-link {
    padding: 2px 9px;
    border: 1px solid #c6d4c0;
    border-radius: 999px;
    background: #eef4ec;
    color: var(--primary);
    font: inherit;
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
  }

  .att-person-link:hover {
    background: #e1ecdd;
  }
</style>
