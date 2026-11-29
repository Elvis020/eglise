<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { attendanceEvents } from '$lib/attendance';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { calendarSelection } from '$lib/calendar-period';
  import { buildAttendanceReport, reportPageNumber } from '$lib/reports';
  import { downloadAttendancePdf } from '$lib/report-pdf';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { clampPage, pageItems } from '$lib/directory';

  const peopleWorkspace = usePeopleWorkspace();
  const directory = peopleWorkspace.people;
  const directoryError = peopleWorkspace.error;
  const directoryReady = peopleWorkspace.ready;

  const EVENTS_PAGE_SIZE = 8;

  const selection = $derived(calendarSelection(page.url.searchParams));
  const report = $derived(
    buildAttendanceReport($attendanceEvents, selection.period, selection.anchor)
  );
  let error = $state('');
  const eventsPage = $derived(
    clampPage(reportPageNumber(page.url.searchParams), report.events.length, EVENTS_PAGE_SIZE)
  );
  const pagedEvents = $derived(pageItems(report.events, eventsPage, EVENTS_PAGE_SIZE));

  function reportEventHref(eventId: string): string {
    const params = new URLSearchParams({ period: selection.period, date: selection.anchor });

    if (eventsPage > 1) params.set('page', String(eventsPage));

    return `/reports/${encodeURIComponent(eventId)}?${params}`;
  }

  function setEventsPage(nextPage: number): void {
    const clampedPage = clampPage(nextPage, report.events.length, EVENTS_PAGE_SIZE);
    const url = new URL(page.url);

    if (clampedPage > 1) url.searchParams.set('page', String(clampedPage));
    else url.searchParams.delete('page');

    void goto(`${url.pathname}${url.search}${url.hash}`, { noScroll: true, keepFocus: true });
  }

  function download(): void {
    if (!peopleWorkspace.isPrototype && !$directoryReady) return;

    error = '';
    try {
      downloadAttendancePdf(report, $directory);
    } catch (cause) {
      error =
        cause instanceof Error ? cause.message : 'Unable to download the report. Please try again.';
    }
  }
</script>

<svelte:head><title>Attendance reporting | Eglise</title></svelte:head>
{#if !peopleWorkspace.isPrototype && !$directoryReady && !$directoryError}
  <PageSkeleton routeId="/reports" />
{:else}
  <section class="page workflow-page reports-page records-viewport-page">
    <header class="page-head">
      <div>
        <p class="eyebrow">Reports</p>
        <h1 tabindex="-1">Attendance reporting</h1>
      </div>
      <button
        class="button primary"
        disabled={!peopleWorkspace.isPrototype && !$directoryReady}
        type="button"
        onclick={download}>Download PDF</button
      >
    </header>
    <CalendarPeriodFilter resetPage />
    {#if !peopleWorkspace.isPrototype && $directoryError}
      <div class="notice" role="alert">
        <p>{$directoryError}</p>
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
      </div>
    {/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if $directoryReady}
      <dl class="summary-grid report-totals" aria-label="Attendance totals for the selected period">
        <div>
          <dt>Events</dt>
          <dd>{report.events.length}</dd>
        </div>
        <div>
          <dt>Total attendance</dt>
          <dd>{report.distinctPeople}</dd>
        </div>
        <div>
          <dt>Manual headcounts</dt>
          <dd>{report.manualHeadcountTotal}</dd>
        </div>
      </dl>
      <p class="help">
        Includes open and completed events. Total attendance counts each person once. Manual
        headcounts are separate.
      </p>
      <section class="workflow-section" aria-labelledby="report-events">
        <h2 id="report-events">Events · {report.label}</h2>
        {#if report.events.length}
          <RecordsTableFrame
            compact
            scrollLabel="Attendance report events"
            scrollKey={`${selection.period}:${selection.anchor}:${eventsPage}`}
          >
            <table class="responsive-table reports-events-table">
              <thead>
                <tr>
                  <th scope="col">Event</th>
                  <th scope="col">Date</th>
                  <th scope="col">Status</th>
                  <th scope="col">Check-ins</th>
                  <th scope="col">Manual headcount</th>
                </tr>
              </thead>
              <tbody>
                {#each pagedEvents as event (event.id)}
                  <tr class="record-row reports-event-row">
                    <th scope="row" data-label="Event">
                      <a
                        class="record-row-title reports-event-link"
                        href={reportEventHref(event.id)}
                        aria-label={`View report for ${event.label}`}
                        >{event.label}<span class="sr-only"> — view report</span></a
                      >
                    </th>
                    <td data-label="Date">{event.date}</td>
                    <td data-label="Status">{event.status === 'open' ? 'Open' : 'Complete'}</td>
                    <td data-label="Check-ins">{event.attendeeIds.length}</td>
                    <td
                      class:unrecorded={event.manualHeadcount === null}
                      data-label="Manual headcount"
                    >
                      {event.manualHeadcount ?? 'Not recorded'}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
            {#snippet footer()}
              <footer class="records-table-pagination">
                <DirectoryPagination
                  bind:page={() => eventsPage, setEventsPage}
                  pageSize={EVENTS_PAGE_SIZE}
                  total={report.events.length}
                />
              </footer>
            {/snippet}
          </RecordsTableFrame>
        {:else}<p class="empty-state-copy">
            No events in this period. Choose another period or <a href="/attendance/new"
              >create an event</a
            >.
          </p>{/if}
      </section>
    {/if}
  </section>
{/if}

<style>
  .reports-page {
    display: grid;
    gap: 16px;
  }

  .reports-page :global(.calendar-filter),
  .reports-page > .help {
    margin: 0;
  }

  .report-totals {
    gap: 0;
    margin: 0;
    border-block: 1px solid var(--border);
  }

  .report-totals div {
    padding: 8px 16px;
  }

  .report-totals div + div {
    border-inline-start: 1px solid var(--border);
  }

  .report-totals dt {
    color: var(--text-secondary);
    font-size: 14px;
  }

  .report-totals dd {
    margin: 0;
    font-size: 20px;
    font-weight: 650;
    font-variant-numeric: tabular-nums;
  }

  .reports-event-row {
    position: relative;
  }

  .reports-event-link {
    display: block;
  }

  .reports-event-link::after {
    content: '';
    position: absolute;
    inset: 0;
  }

  .reports-event-row:has(.reports-event-link:focus-visible) {
    outline: 2px solid var(--info);
    outline-offset: -2px;
  }

  @media (min-width: 961px) and (min-height: 720px) {
    .reports-page.records-viewport-page {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    .reports-page.records-viewport-page > :global(:not(.workflow-section)) {
      flex-shrink: 0;
    }

    .reports-page .workflow-section,
    .reports-page .workflow-section :global(.records-table-frame) {
      min-height: 0;
    }

    .reports-page .workflow-section {
      display: grid;
      flex: 1 1 0;
      grid-template-rows: auto minmax(0, 1fr);
      gap: 12px;
    }
  }

  @media (max-width: 960px) {
    .report-totals div {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
      padding: 6px 0;
    }

    .report-totals div + div {
      border-inline-start: 0;
    }

    .reports-events-table > tbody > tr > th {
      display: block;
      padding-bottom: 6px;
    }

    .reports-events-table > tbody > tr > th::before,
    .reports-events-table > tbody > tr > td[data-label='Date']::before,
    .reports-events-table > tbody > tr > td[data-label='Status']::before,
    .reports-events-table > tbody > tr > td[data-label='Check-ins']::before {
      content: none;
    }

    .reports-events-table > tbody > tr > td {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: baseline;
    }

    .reports-events-table > tbody > tr {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: baseline;
    }

    .reports-events-table th,
    .reports-events-table td[data-label='Manual headcount'] {
      grid-column: 1 / -1;
    }

    .reports-events-table > tbody > tr > td[data-label='Date'],
    .reports-events-table > tbody > tr > td[data-label='Status'] {
      display: block;
      color: var(--text-secondary);
      font-size: 14px;
    }

    .reports-events-table > tbody > tr > td.unrecorded {
      display: none;
    }
  }
</style>
