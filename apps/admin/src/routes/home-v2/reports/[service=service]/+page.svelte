<script lang="ts">
  import { page } from '$app/state';
  import { goto } from '$app/navigation';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import { clampPage, pageItems } from '$lib/directory';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import { calendarSelection, todayIso } from '$lib/calendar-period';
  import {
    ensureV2SampleOfferings,
    filterOfferings,
    money,
    offeringRecords,
    summarizeOfferings
  } from '$lib/offerings';
  import {
    effectiveAttendanceCount,
    ensureCurrentV2Attendance,
    filterV2Attendance,
    v2AttendanceEntries,
    v2AttendanceGroupLabel,
    v2ServiceDayLabel,
    type V2ServiceDay
  } from '$lib/v2-attendance';
  import { activeV2Role } from '$lib/v2-roles';
  import { v2ComingSoonContent } from '$lib/v2-navigation';
  import { serviceBreakdown, summarizeServiceReport } from '$lib/v2-service-report';

  ensureCurrentV2Attendance();
  ensureV2SampleOfferings();

  const service = $derived(page.params.service as V2ServiceDay);
  const defaultAnchor = $derived.by(() => {
    const today = todayIso();
    const dates = [...$v2AttendanceEntries, ...$offeringRecords]
      .filter((record) => record.serviceDay === service && record.date <= today)
      .map((record) => record.date)
      .sort((a, b) => b.localeCompare(a));

    return dates[0] ?? today;
  });
  const selection = $derived(calendarSelection(page.url.searchParams, 'week', defaultAnchor));
  const entries = $derived(
    filterV2Attendance($v2AttendanceEntries, {
      ...selection,
      serviceDay: service,
      group: 'all',
      query: ''
    })
  );
  const offerings = $derived(
    filterOfferings($offeringRecords, {
      ...selection,
      serviceDay: service,
      category: 'all',
      query: ''
    })
  );
  const attendance = $derived(summarizeServiceReport(entries));
  const offering = $derived(summarizeOfferings(offerings));
  const breakdown = $derived(service === 'sunday' ? [] : serviceBreakdown(entries, service));
  function selectedPage(key: string): number {
    const value = Number(page.url.searchParams.get(key));

    return Number.isSafeInteger(value) && value > 0 ? value : 1;
  }

  const currentPage = $derived(selectedPage('page'));
  const breakdownPage = $derived(selectedPage('breakdownPage'));
  const pagedBreakdown = $derived(
    pageItems(breakdown, clampPage(breakdownPage, breakdown.length, 20), 20)
  );
  const safePage = $derived(clampPage(currentPage, entries.length, 20));
  const pagedEntries = $derived(pageItems(entries, safePage, 20));

  function setPage(key: string, value: number): void {
    const url = new URL(page.url);

    if (value > 1) url.searchParams.set(key, String(value));
    else url.searchParams.delete(key);
    void goto(`${url.pathname}${url.search}${url.hash}`, { noScroll: true, keepFocus: true });
  }

  const fallback = $derived(v2ComingSoonContent(page.url.pathname));

  function registerHref(
    path: string,
    entryId?: string,
    scope?: { location?: string; group?: string; serviceName?: string }
  ): string {
    const reportParams = new URLSearchParams(page.url.searchParams);

    reportParams.set('period', selection.period);
    reportParams.set('date', selection.anchor);
    const reportUrl = `${page.url.pathname}?${reportParams}${page.url.hash}`;
    const params = new URLSearchParams({
      period: selection.period,
      date: selection.anchor,
      serviceDay: service,
      back: reportUrl
    });

    if (path === '/home-v2/finance/offering') params.delete('back');
    if (entryId) params.set('entry', entryId);
    if (scope?.location) params.set('location', scope.location);
    if (scope?.group) params.set('group', scope.group);
    if (scope?.serviceName) params.set('serviceName', scope.serviceName);

    return `${path}?${params}`;
  }

  function dateLabel(date: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(`${date}T12:00:00Z`));
  }
</script>

<svelte:head><title>{v2ServiceDayLabel(service)} report | Eglise</title></svelte:head>

{#if $activeV2Role !== 'owner'}
  <V2ComingSoonPage
    description={fallback.description}
    eyebrow={fallback.eyebrow}
    highlights={fallback.highlights}
    icon={fallback.icon}
    title={fallback.title}
  />
{:else}
  <section class="page workflow-page report-page">
    <header class="page-head">
      <div>
        <p class="eyebrow">Reports</p>
        <h1>{v2ServiceDayLabel(service)}</h1>
        <p class="page-intro">
          Review recorded service attendance and offerings for the selected period.
        </p>
      </div>
    </header>
    <CalendarPeriodFilter compact defaultPeriod="week" {defaultAnchor} />
    <p class="source-note">This prototype uses session sample records.</p>
    <dl class="report-summary" aria-label="Service summary">
      <div>
        <dt>Service attendance</dt>
        <dd>{entries.length ? attendance.attendance : '—'}</dd>
        <p>Recorded attendances, not unique people</p>
      </div>
      {#if service === 'sunday'}
        <div>
          <dt>Word Digest attendance</dt>
          <dd>{attendance.wordDigest ?? '—'}</dd>
          <p>
            {attendance.wordDigest === null
              ? 'No class counts recorded'
              : 'Class attendances, reported separately from service attendance'}
          </p>
        </div>
        <div>
          <dt>First Timers class</dt>
          <dd>{attendance.firstTimers ?? '—'}</dd>
          <p>
            {attendance.firstTimers === null
              ? 'No class count recorded'
              : 'Subset of Word Digest, not all church visitors'}
          </p>
        </div>
      {/if}
      <div>
        <dt>Offerings</dt>
        <dd class="money-value">{offerings.length ? money(offering.total) : '—'}</dd>
        <p>{offerings.length ? 'All recorded offering types' : 'No offerings recorded'}</p>
      </div>
    </dl>
    {#if service !== 'sunday'}
      <section aria-labelledby="breakdown-heading">
        <div class="section-head">
          <div>
            <h2 id="breakdown-heading">
              {service === 'mid-week'
                ? 'Attendance by location and group'
                : 'Attendance by service name'}
            </h2>
            <p>Recorded attendances; a person may attend more than once.</p>
          </div>
        </div>
        {#if breakdown.length}
          <RecordsTableFrame
            compact
            scrollLabel="Attendance breakdown"
            scrollKey={`${service}:${selection.period}:${selection.anchor}`}
          >
            <table class="directory">
              <thead
                ><tr
                  ><th scope="col">{service === 'mid-week' ? 'Location' : 'Service'}</th
                  >{#if service === 'mid-week'}<th scope="col">Group</th>{/if}<th scope="col"
                    >Attendance</th
                  ></tr
                ></thead
              ><tbody>
                {#each pagedBreakdown as item}
                  <tr
                    ><th scope="row" data-label={service === 'mid-week' ? 'Location' : 'Service'}
                      ><a href={registerHref('/home-v2/attendance', undefined, item)}
                        >{item.label}</a
                      ></th
                    >{#if service === 'mid-week'}<td data-label="Group"
                        >{item.group ? v2AttendanceGroupLabel(item.group) : 'Unknown'}</td
                      >{/if}<td data-label="Attendance">{item.count}</td></tr
                  >
                {/each}
              </tbody>
            </table>
            {#snippet footer()}
              {#if breakdown.length > 20}<DirectoryPagination
                  bind:page={() => breakdownPage, (value) => setPage('breakdownPage', value)}
                  pageSize={20}
                  total={breakdown.length}
                  label="Attendance breakdown pagination"
                />{/if}
            {/snippet}
          </RecordsTableFrame>
        {:else}
          <p class="empty">No attendance recorded for this service in this period.</p>
        {/if}
      </section>
    {/if}
    <section aria-labelledby="report-register-heading">
      <div class="section-head">
        <div>
          <h2 id="report-register-heading">Attendance register</h2>
          <p>
            {service === 'mid-week'
              ? 'Open an entry to see recorded attendee details.'
              : 'Open an entry to see attendees and Word Digest details.'}
          </p>
        </div>
        <a href={registerHref('/home-v2/attendance')}>View attendance register</a>
      </div>
      <RecordsTableFrame
        compact
        scrollLabel="Service attendance register"
        scrollKey={`${service}:${selection.period}:${selection.anchor}`}
      >
        {#if entries.length}
          <table class="directory">
            <thead
              ><tr
                ><th scope="col">Date</th><th scope="col">Service</th><th scope="col">Location</th
                ><th scope="col">Group</th><th scope="col">Attendance</th></tr
              ></thead
            ><tbody>
              {#each pagedEntries as entry (entry.id)}
                <tr
                  ><td data-label="Date">{dateLabel(entry.date)}</td><th
                    scope="row"
                    data-label="Service"
                    ><a href={registerHref('/home-v2/attendance', entry.id)}>{entry.serviceName}</a
                    ></th
                  ><td data-label="Location">{entry.location}</td><td data-label="Group"
                    >{v2AttendanceGroupLabel(entry.group)}</td
                  ><td data-label="Attendance">{effectiveAttendanceCount(entry)}</td></tr
                >
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="empty">
            No attendance recorded for this service in this period. Choose another period to review
            earlier records.
          </p>
        {/if}
        {#snippet footer()}
          {#if entries.length > 20}<DirectoryPagination
              bind:page={() => currentPage, (value) => setPage('page', value)}
              pageSize={20}
              total={entries.length}
              label="Attendance report pagination"
            />{/if}
        {/snippet}
      </RecordsTableFrame>
    </section>
    <section class="offering-link">
      <div>
        <h2>Offering records</h2>
        <p>Review the underlying records and offering types for this service.</p>
      </div>
      <a href={registerHref('/home-v2/finance/offering')}>View offering register</a>
    </section>
  </section>
{/if}

<style>
  .report-page {
    display: grid;
    gap: 24px;
    align-content: start;
  }
  .report-summary {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
    gap: 12px;
    margin: 0;
  }
  .report-summary > div {
    padding: 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .report-summary dt,
  .report-summary p,
  .section-head p,
  .offering-link p {
    color: var(--text-secondary);
    font-size: 14px;
  }
  .report-summary dd {
    margin: 8px 0;
    font: 400 28px var(--font-display);
  }
  .report-summary p,
  .section-head p,
  .offering-link p {
    margin: 4px 0 0;
  }
  .section-head,
  .offering-link {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    margin-bottom: 12px;
  }
  .section-head h2,
  .offering-link h2 {
    margin: 0;
    font: 400 22px var(--font-display);
  }
  .section-head a,
  .offering-link a,
  table a {
    color: var(--primary);
    text-decoration: underline;
  }
  .source-note {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .empty {
    padding: 32px;
    color: var(--text-secondary);
  }
  @media (max-width: 960px) {
    .report-summary {
      grid-template-columns: 1fr;
    }
    .section-head,
    .offering-link {
      align-items: flex-start;
      flex-direction: column;
    }
  }
</style>
