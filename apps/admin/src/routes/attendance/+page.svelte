<script lang="ts">
  import IconClock from '@tabler/icons-svelte-runes/icons/clock';
  import IconCalendarPlus from '@tabler/icons-svelte-runes/icons/calendar-plus';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';

  import { page } from '$app/state';
  import { attendanceEvents, type AttendanceEvent } from '$lib/attendance';
  import { calendarSelection } from '$lib/calendar-period';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { pageItems } from '$lib/directory';
  import { buildAttendanceReport } from '$lib/reports';
  import { usePeopleWorkspace } from '$lib/people-workspace';

  const COMPLETED_EVENTS_PAGE_SIZE = 8;
  const peopleWorkspace = usePeopleWorkspace();
  const directoryReady = peopleWorkspace.ready;
  const directoryError = peopleWorkspace.error;

  const selection = $derived(calendarSelection(page.url.searchParams));
  const report = $derived(
    buildAttendanceReport($attendanceEvents, selection.period, selection.anchor)
  );
  const openEvents = $derived(report.events.filter((event) => event.status === 'open'));
  const completedEvents = $derived(report.events.filter((event) => event.status === 'complete'));

  let completedPage = $state(1);
  const pagedCompletedEvents = $derived(
    pageItems(completedEvents, completedPage, COMPLETED_EVENTS_PAGE_SIZE)
  );
  $effect(() => {
    void selection.anchor;
    void selection.period;
    completedPage = 1;
  });

  function formatDate(isoDate: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00`));
  }

  function eventMeta(event: AttendanceEvent): string {
    return `${formatDate(event.date)} · ${event.startsAt} · ${event.leader || 'Leader not recorded'}`;
  }

  function manualHeadcount(event: AttendanceEvent): string {
    return event.manualHeadcount === null ? 'Not recorded' : String(event.manualHeadcount);
  }
</script>

<svelte:head><title>Attendance | Eglise</title></svelte:head>

{#if !peopleWorkspace.isPrototype && !$directoryReady && !$directoryError}
  <PageSkeleton routeId="/attendance" />
{:else}
  <section class="page attendance-page">
    <header class="page-head attendance-page-head">
      <div class="attendance-heading-copy">
        <p class="eyebrow">Attendance</p>
        <div class="attendance-heading-row">
          <h1 tabindex="-1">Attendance events</h1>
          <div class="attendance-page-actions">
            {#if !peopleWorkspace.isPrototype && $directoryError}
              <button
                class="button secondary"
                type="button"
                onclick={() => void peopleWorkspace.reload().catch(() => {})}
                >Retry directory</button
              >
            {/if}
            <a class="button secondary" href="/attendance/settings">Manage event types</a>
            <a class="button primary" href="/attendance/new">
              <IconPlus aria-hidden="true" size={18} stroke={1.8} /> Create event
            </a>
          </div>
        </div>
        <p class="page-intro">Create an event first, then record its attendance in one place.</p>
      </div>
    </header>

    {#if !peopleWorkspace.isPrototype && $directoryError}
      <div class="notice" role="alert">
        <p>{$directoryError}</p>
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
      </div>
    {:else if peopleWorkspace.isPrototype || $directoryReady}
      <CalendarPeriodFilter />

      <section aria-label="Attendance period summary" class="attendance-period-metrics">
        <div class="summary-card">
          <span>Events in this period</span>
          <strong>{report.events.length}</strong>
          <small>Open and completed events</small>
        </div>
        <a
          class="summary-card"
          href={`/reports?period=${selection.period}&date=${selection.anchor}`}
        >
          <span>Total attendance</span>
          <strong>{report.distinctPeople}</strong>
          <small>Distinct people · View report</small>
        </a>
        <div class="summary-card">
          <span>Manual headcounts</span>
          <strong>{report.manualHeadcountTotal}</strong>
          <small>Recorded separately from people</small>
        </div>
        <p class="attendance-metrics-note">
          People attending more than one event count once in the selected period.
        </p>
      </section>

      <section aria-labelledby="open-events-heading" class="attendance-open-section">
        <div class="section-head attendance-section-head">
          <div>
            <h2 id="open-events-heading">Open events</h2>
          </div>
        </div>

        {#if openEvents.length}
          <ul class="attendance-open-list">
            {#each openEvents as event (event.id)}
              <li>
                <a
                  class="attendance-open-event"
                  href={`/attendance/${encodeURIComponent(event.id)}`}
                >
                  <span class="attendance-open-event-copy">
                    <strong>{event.label}</strong>
                    <span>{eventMeta(event)}</span>
                  </span>
                  <span class="attendance-open-event-detail">
                    <span>{event.attendeeIds.length} individual check-ins</span>
                    <span class="attendance-status"
                      ><IconClock aria-hidden="true" size={15} stroke={2} />Open</span
                    >
                  </span>
                </a>
              </li>
            {/each}
          </ul>
        {:else}
          <div class="open-events-empty-state">
            <IconCalendarPlus aria-hidden="true" size={20} stroke={1.8} />
            <div>
              <p>No open events</p>
              <span>Start one when you are ready to record attendance.</span>
            </div>
            <a class="button secondary compact-button" href="/attendance/new">Create an event</a>
          </div>
        {/if}
      </section>

      <section aria-labelledby="completed-events-heading" class="attendance-completed-section">
        <div class="section-head attendance-section-head">
          <div>
            <h2 id="completed-events-heading">Completed events</h2>
          </div>
        </div>

        {#if completedEvents.length}
          <RecordsTableFrame compact>
            <table class="responsive-table attendance-events-table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Date &amp; time</th>
                  <th scope="col">Leader</th>
                  <th scope="col">Individual check-ins</th>
                  <th scope="col">Manual headcount</th>
                </tr>
              </thead>
              <tbody>
                {#each pagedCompletedEvents as event (event.id)}
                  <tr class="attendance-event-row record-row">
                    <th scope="row" data-label="Event">
                      <a
                        class="attendance-event-row-link record-row-title"
                        href={`/attendance/${encodeURIComponent(event.id)}`}
                      >
                        {event.label}
                        <span class="sr-only"> — view attendance event</span>
                      </a>
                    </th>
                    <td data-label="Date &amp; time"
                      >{formatDate(event.date)}<small>{event.startsAt}</small></td
                    >
                    <td data-label="Leader">{event.leader || 'Not recorded'}</td>
                    <td data-label="Individual check-ins">{event.attendeeIds.length}</td>
                    <td
                      class:unrecorded={event.manualHeadcount === null}
                      data-label="Manual headcount"
                    >
                      {manualHeadcount(event)}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
            {#snippet footer()}
              <footer class="records-table-pagination">
                <DirectoryPagination
                  bind:page={completedPage}
                  pageSize={COMPLETED_EVENTS_PAGE_SIZE}
                  total={completedEvents.length}
                />
              </footer>
            {/snippet}
          </RecordsTableFrame>
        {:else}
          <p class="empty-state-copy">
            Completed events will appear here after attendance is finalised.
          </p>
        {/if}
      </section>
    {/if}
  </section>
{/if}

<style>
  .attendance-page {
    display: grid;
    gap: 32px;
  }

  .attendance-section-head,
  .attendance-open-event,
  .attendance-open-event-copy,
  .attendance-open-event-detail {
    display: flex;
  }

  .attendance-section-head,
  .attendance-open-event {
    justify-content: space-between;
  }

  .attendance-section-head,
  .attendance-open-event {
    align-items: center;
    gap: 16px;
  }

  .attendance-period-metrics {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
  }

  .attendance-metrics-note {
    grid-column: 1 / -1;
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .attendance-section-head {
    margin-bottom: 16px;
  }

  .attendance-open-section {
    padding: 24px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }

  .attendance-open-list {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .attendance-open-list li + li {
    border-top: 1px solid var(--border);
  }

  .attendance-open-event {
    min-height: 64px;
    padding: 16px 0;
    color: var(--text-primary);
    text-decoration: none;
  }

  .attendance-open-event:hover .attendance-open-event-copy strong,
  .attendance-open-event:focus-visible .attendance-open-event-copy strong {
    color: var(--primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .attendance-open-event-copy,
  .attendance-open-event-detail {
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .attendance-open-event-copy > span,
  .attendance-open-event-detail > span:first-child {
    color: var(--text-secondary);
    font-size: 14px;
  }

  .attendance-open-event-detail {
    align-items: flex-end;
    text-align: right;
  }

  .attendance-status {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--info);
    font-size: 14px;
    font-weight: 600;
  }

  .attendance-completed-section {
    display: grid;
    min-width: 0;
  }

  .open-events-empty-state {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 72px;
    padding: 12px 0;
    color: var(--text-secondary);
  }

  .open-events-empty-state > :global(svg) {
    flex: 0 0 auto;
    color: var(--primary);
  }

  .open-events-empty-state > div {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .open-events-empty-state p {
    margin: 0;
    color: var(--text-primary);
    font-weight: 650;
  }

  .open-events-empty-state span {
    font-size: 14px;
  }

  .open-events-empty-state .button {
    margin-left: auto;
  }

  .attendance-events-table thead {
    background: var(--surface);
  }

  .attendance-event-row {
    position: relative;
  }

  .attendance-event-row:has(.attendance-event-row-link:focus-visible) {
    outline: 2px solid var(--primary);
    outline-offset: -2px;
  }

  .attendance-event-row-link:focus-visible {
    outline: 0;
  }

  .attendance-event-row-link::after {
    position: absolute;
    inset: 0;
    content: '';
  }

  @media (max-width: 960px) {
    .attendance-page {
      gap: 24px;
    }

    .attendance-period-metrics {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }

    .attendance-period-metrics .summary-card {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: baseline;
      gap: 8px 16px;
      padding: 12px 0;
    }

    .attendance-period-metrics .summary-card small {
      grid-column: 1 / -1;
    }

    .attendance-period-metrics .summary-card strong {
      font-size: 24px;
    }

    .attendance-metrics-note {
      padding: 12px 0;
    }

    .attendance-section-head,
    .attendance-open-event {
      align-items: stretch;
      flex-direction: column;
    }

    .attendance-open-event-detail {
      text-align: left;
    }

    .attendance-open-section {
      padding: 0;
      border-width: 1px 0;
      border-radius: 0;
      background: transparent;
    }

    .attendance-open-event {
      min-height: 48px;
      gap: 12px;
    }

    .attendance-open-event-detail {
      align-items: flex-start;
    }

    .attendance-events-table {
      min-width: 0;
    }

    .attendance-events-table tr {
      position: relative;
    }

    .attendance-events-table tbody th {
      display: block;
      padding-bottom: 6px;
    }

    .attendance-events-table tbody th::before,
    .attendance-events-table td[data-label='Date & time']::before {
      content: none;
    }

    .attendance-events-table td[data-label='Date & time'] {
      display: flex;
      align-items: baseline;
      gap: 8px;
      color: var(--text-secondary);
      font-size: 14px;
    }

    .attendance-events-table td[data-label='Individual check-ins'],
    .attendance-events-table td[data-label='Manual headcount'] {
      grid-template-columns: minmax(0, 1fr) auto;
    }

    .attendance-events-table td[data-label='Leader'],
    .attendance-events-table td.unrecorded {
      display: none;
    }

    .open-events-empty-state {
      align-items: flex-start;
      flex-wrap: wrap;
    }

    .open-events-empty-state .button {
      width: 100%;
      min-height: 44px;
      margin-left: 0;
    }
  }
</style>
