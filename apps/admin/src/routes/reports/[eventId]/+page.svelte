<script lang="ts">
  import { page } from '$app/state';

  import { attendanceEvents } from '$lib/attendance';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import { calendarSelection, validDate } from '$lib/calendar-period';
  import { people } from '$lib/people';
  import { reportPageNumber } from '$lib/reports';

  const event = $derived($attendanceEvents.find((item) => item.id === page.params.eventId));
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
  const attendees = $derived(
    event?.attendeeIds.map((id) => ({
      id,
      name: $people.find((person) => person.id === id)?.name
    })) ?? []
  );

  function formatDate(isoDate: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00Z`));
  }
</script>

<svelte:head
  ><title>{event ? `${event.label} report` : 'Report unavailable'} | Eglise</title></svelte:head
>

{#if event}
  <section class="page report-detail-page">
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
    </header>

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
        <ul class="attendee-list">
          {#each attendees as attendee (attendee.id)}
            <li>{attendee.name ?? 'Person record unavailable'}</li>
          {/each}
        </ul>
      {:else}
        <p class="empty-state-copy">No individual attendees were recorded for this event.</p>
      {/if}
    </section>
  </section>
{:else}
  <section class="page report-detail-page">
    <Breadcrumbs
      items={[{ label: 'Reports', href: reportHref }, { label: 'Report unavailable' }]}
    />
    <section class="empty-state" aria-labelledby="missing-report-heading">
      <p class="eyebrow">Reports</p>
      <h1 id="missing-report-heading" tabindex="-1">Report unavailable</h1>
      <p>This attendance event is no longer available in this workspace.</p>
      <a class="button primary" href={reportHref}>Return to reports</a>
    </section>
  </section>
{/if}

<style>
  .report-detail-page {
    display: grid;
    gap: 24px;
    max-width: 900px;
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
  }

  .attendee-section h2 {
    margin: 0;
  }

  .attendee-list {
    display: grid;
    gap: 0;
    margin: 0;
    padding: 0;
    list-style: none;
    border-block: 1px solid var(--border);
  }

  .attendee-list li {
    padding: 14px 16px;
  }

  .attendee-list li + li {
    border-top: 1px solid var(--border);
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
  }
</style>
