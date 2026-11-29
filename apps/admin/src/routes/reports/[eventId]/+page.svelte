<script lang="ts">
  import { page } from '$app/state';
  import { MediaQuery } from 'svelte/reactivity';

  import { attendanceEvents } from '$lib/attendance';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import { calendarSelection, validDate } from '$lib/calendar-period';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { downloadAttendanceEventPdf } from '$lib/report-pdf';
  import { reportPageNumber } from '$lib/reports';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { clampPage, pageItems } from '$lib/directory';
  import { personKindLabels } from '$lib/domain';

  const peopleWorkspace = usePeopleWorkspace();
  const directory = peopleWorkspace.people;
  const directoryReady = peopleWorkspace.ready;
  const directoryError = peopleWorkspace.error;
  const compactViewport = new MediaQuery('(max-width: 960px)');
  const attendeesPageSize = $derived(compactViewport.current ? 5 : 12);

  const event = $derived(
    peopleWorkspace.isPrototype || $directoryReady
      ? $attendanceEvents.find((item) => item.id === page.params.eventId)
      : undefined
  );
  const selection = $derived(calendarSelection(page.url.searchParams));
  const reportHref = $derived.by(() => {
    const anchor = validDate(page.url.searchParams.get('date') ?? '')
      ? selection.anchor
      : (event?.date ?? selection.anchor);
    const params = new URLSearchParams({ period: selection.period, date: anchor });
    const reportPage = reportPageNumber(page.url.searchParams);

    if (reportPage > 1) params.set('page', String(reportPage));

    return `/reports?${params}`;
  });
  const peopleById = $derived(new Map($directory.map((person) => [person.id, person])));
  const attendees = $derived(
    event?.attendeeIds.map((id) => ({
      id,
      person: peopleById.get(id)
    })) ?? []
  );
  let attendeePage = $state(1);
  let downloadError = $state('');
  const visibleAttendees = $derived(pageItems(attendees, attendeePage, attendeesPageSize));

  $effect(() => {
    void event?.id;
    attendeePage = 1;
  });

  $effect(() => {
    attendeePage = clampPage(attendeePage, attendees.length, attendeesPageSize);
  });

  function formatDate(isoDate: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00Z`));
  }

  function download(): void {
    if (!event || (!peopleWorkspace.isPrototype && !$directoryReady)) return;

    downloadError = '';
    try {
      downloadAttendanceEventPdf(event, $directory);
    } catch (cause) {
      downloadError =
        cause instanceof Error ? cause.message : 'Unable to download the report. Please try again.';
    }
  }
</script>

<svelte:head
  ><title>{event ? `${event.label} report` : 'Report unavailable'} | Eglise</title></svelte:head
>

{#if event}
  <section class="page report-detail-page records-viewport-page">
    <Breadcrumbs items={[{ label: 'Reports', href: reportHref }, { label: event.label }]} />
    <header class="page-head">
      <div>
        <p class="eyebrow">{event.typeLabel}</p>
        <h1 tabindex="-1">{event.label}</h1>
        <p class="muted">
          {event.status === 'open' ? 'Open' : 'Complete'} · {formatDate(event.date)} · {event.startsAt}{event.leader
            ? ` · ${event.leader}`
            : ''}
        </p>
      </div>
      <button
        class="button primary"
        disabled={!peopleWorkspace.isPrototype && !$directoryReady}
        type="button"
        onclick={download}>Download PDF</button
      >
    </header>
    {#if downloadError}<p class="error" role="alert">{downloadError}</p>{/if}
    <section class="panel report-summary" aria-label="Attendance totals">
      <div>
        <span>Individual attendance</span>
        <strong>{event.attendeeIds.length}</strong>
        <small>People checked in</small>
      </div>
      <div>
        <span>Manual headcount</span>
        <strong>{event.manualHeadcount ?? 'Not recorded'}</strong>
        <small>Recorded separately from individual attendance</small>
      </div>
    </section>

    <section class="attendee-section" aria-labelledby="attendees-heading">
      <div>
        <h2 id="attendees-heading">Individual attendees</h2>
      </div>
      {#if attendees.length}
        <RecordsTableFrame
          compact
          scrollLabel="Individual attendees"
          scrollKey={`${event.id}:${attendeePage}`}
        >
          <table class="responsive-table attendee-table">
            <caption class="sr-only">Individual attendees for {event.label}</caption>
            <thead>
              <tr>
                <th scope="col">Person</th>
                <th scope="col">Type</th>
                <th scope="col">Neighbourhood</th>
              </tr>
            </thead>
            <tbody>
              {#each visibleAttendees as attendee (attendee.id)}
                <tr>
                  <th scope="row" data-label="Person">
                    {attendee.person?.name ?? 'Person record unavailable'}
                  </th>
                  <td data-label="Type">
                    {attendee.person ? personKindLabels[attendee.person.kind] : 'Unavailable'}
                  </td>
                  <td data-label="Neighbourhood">
                    {attendee.person?.neighbourhood || 'Unavailable'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#snippet footer()}
            <footer class="records-table-pagination">
              <DirectoryPagination
                bind:page={attendeePage}
                pageSize={attendeesPageSize}
                total={attendees.length}
                label="Attendee pages"
                itemLabel="attendees"
              />
            </footer>
          {/snippet}
        </RecordsTableFrame>
      {:else}
        <p class="empty-state-copy">No individual attendees were recorded for this event.</p>
      {/if}
    </section>
  </section>
{:else if !peopleWorkspace.isPrototype && !$directoryReady}
  {#if !$directoryError}
    <PageSkeleton routeId="/reports/[eventId]" />
  {:else}
    <section class="page report-detail-page">
      <Breadcrumbs
        items={[{ label: 'Reports', href: reportHref }, { label: 'Report unavailable' }]}
      />
      <section class="empty-state" aria-labelledby="missing-report-heading">
        <p class="eyebrow">Reports</p>
        <h1 id="missing-report-heading" tabindex="-1">Report unavailable</h1>
        <p>{$directoryError}</p>
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
        <a class="button primary" href={reportHref}>Return to reports</a>
      </section>
    </section>
  {/if}
{:else}
  <section class="page report-detail-page">
    <Breadcrumbs
      items={[{ label: 'Reports', href: reportHref }, { label: 'Report unavailable' }]}
    />
    <section class="empty-state" aria-labelledby="missing-report-heading">
      <p class="eyebrow">Reports</p>
      <h1 id="missing-report-heading" tabindex="-1">Report unavailable</h1>
      <p>{$directoryError || 'This attendance event is no longer available in this workspace.'}</p>
      {#if $directoryError}
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
      {/if}
      <a class="button primary" href={reportHref}>Return to reports</a>
    </section>
  </section>
{/if}

<style>
  .report-detail-page {
    display: grid;
    gap: 24px;
    max-width: 980px;
  }

  .report-detail-page .page-head {
    margin: 0;
  }

  .report-summary {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    padding: 0;
  }

  .report-summary > div {
    display: grid;
    gap: 4px;
    padding: 20px 24px;
  }

  .report-summary > div + div {
    border-inline-start: 1px solid var(--border);
  }

  .report-summary span,
  .report-summary small {
    color: var(--text-secondary);
  }

  .report-summary strong {
    font-size: 28px;
    font-variant-numeric: tabular-nums;
  }

  .attendee-section {
    display: grid;
    gap: 12px;
    min-height: 0;
  }

  .attendee-section h2 {
    margin: 0;
  }

  .attendee-table {
    table-layout: fixed;
  }

  @media (min-width: 961px) and (min-height: 720px) {
    .report-detail-page.records-viewport-page {
      display: flex;
      min-height: 0;
      flex-direction: column;
    }

    .report-detail-page.records-viewport-page > :global(:not(.attendee-section)) {
      flex: none;
    }

    .attendee-section {
      flex: 1 1 auto;
      grid-template-rows: auto minmax(0, 1fr);
    }

    .attendee-section :global(.records-table-frame) {
      min-height: 0;
    }
  }

  .empty-state {
    display: grid;
    justify-items: start;
    gap: 16px;
  }

  .empty-state h1,
  .empty-state p {
    margin: 0;
  }

  @media (max-width: 960px) {
    .report-detail-page {
      gap: 16px;
    }

    .report-summary {
      grid-template-columns: 1fr;
    }

    .report-summary > div + div {
      border-top: 1px solid var(--border);
      border-inline-start: 0;
    }

    .report-summary > div {
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: baseline;
      padding: 16px;
    }

    .report-summary strong {
      font-size: 22px;
    }

    .report-summary small {
      grid-column: 1 / -1;
    }

    .attendee-table > tbody > tr {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      padding: 8px 0;
    }

    .attendee-table > tbody > tr > th {
      display: block;
      grid-column: 1 / -1;
      width: auto;
      padding: 0 16px 4px;
    }

    .attendee-table > tbody > tr > th::before {
      content: none;
    }

    .attendee-table > tbody > tr > td {
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
      padding: 0 16px;
      color: var(--text-secondary);
      font-size: 14px;
      line-height: 1.35;
    }

    .attendee-table > tbody > tr > td::before {
      font-size: 12px;
    }
  }
</style>
