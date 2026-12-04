<script lang="ts">
  import { page } from '$app/state';
  import { calendarBounds, calendarSelection, movePeriod } from '$lib/calendar-period';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import { v2ComingSoonContent } from '$lib/v2-navigation';
  import { approvedNotices } from '$lib/v2-public-content';
  import { activeV2Role } from '$lib/v2-roles';

  const fallback = v2ComingSoonContent('/home-v2/announcements');
  const anchor = $derived(calendarSelection(page.url.searchParams).anchor);
  const range = $derived(calendarBounds('week', anchor));
  const notices = $derived(
    approvedNotices.filter((notice) => notice.date >= range.start && notice.date <= range.end)
  );
  const selectedId = $derived(page.url.searchParams.get('notice'));
  const selected = $derived(notices.find((notice) => notice.id === selectedId));
  const programme = [
    {
      day: 'Wednesday',
      title: 'Midweek Bible study',
      service: 'mid-week',
      description: 'Bible study material is drawn from the Sunday sermon.'
    },
    {
      day: 'Friday',
      title: 'Friday service',
      service: 'friday',
      description: 'The church uses its own service names for Friday gatherings.'
    },
    {
      day: 'Sunday',
      title: 'Sunday services',
      service: 'sunday',
      description: 'Sunday services and Word Digest classes.'
    }
  ];

  function weekHref(date: string, notice?: string): string {
    const params = new URLSearchParams({ period: 'week', date });

    if (notice) params.set('notice', notice);

    return `?${params}`;
  }

  function reportHref(service: string): string {
    return `/home-v2/reports/${service}?${new URLSearchParams({ period: 'week', date: anchor })}`;
  }

  function attendanceHref(service: string): string {
    const params = new URLSearchParams({
      period: 'week',
      date: anchor,
      serviceDay: service,
      back: `/home-v2/announcements?${new URLSearchParams({ period: 'week', date: anchor })}`
    });

    return `/home-v2/attendance?${params}`;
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

<svelte:head><title>Announcements | Eglise</title></svelte:head>

{#if $activeV2Role !== 'owner' && $activeV2Role !== 'admin'}
  <V2ComingSoonPage
    description={fallback.description}
    eyebrow={fallback.eyebrow}
    highlights={fallback.highlights}
    icon={fallback.icon}
    title={fallback.title}
  />
{:else}
  <section class="page bulletin-page">
    {#if selectedId}<Breadcrumbs
        items={[{ href: weekHref(anchor), label: 'Announcements' }]}
      />{/if}
    {#if selectedId}
      {#if selected}
        <header class="page-head">
          <div>
            <p class="eyebrow">Approved notice · {dateLabel(selected.date)}</p>
            <h1 tabindex="-1">{selected.title}</h1>
          </div>
        </header>
        <article class="panel notice-body"><p>{selected.body}</p></article>
      {:else}
        <header>
          <h1 tabindex="-1">Notice not found</h1>
          <p>Return to the weekly bulletin to view available notices.</p>
        </header>
      {/if}
    {:else}
      <header class="page-head">
        <div>
          <p class="eyebrow">Communication &amp; resources</p>
          <h1>Announcements</h1>
          <p class="page-intro">Approved notices and the regular weekly programme in one place.</p>
        </div>
      </header>
      <div class="week-bar">
        <div><span class="week-label">Week of</span><strong>{range.label}</strong></div>
        <nav aria-label="Choose week">
          <a class="button secondary" href={weekHref(movePeriod('week', anchor, -1))}
            >Previous week</a
          ><a class="button secondary" href={weekHref(movePeriod('week', anchor, 1))}>Next week</a>
        </nav>
      </div>
      <section aria-labelledby="notices-heading">
        <div class="section-heading">
          <h2 id="notices-heading">Approved notices</h2>
        </div>
        <div class="list-surface">
          {#each notices as notice (notice.id)}
            <article class="list-row">
              <div>
                <span class="meta">{dateLabel(notice.date)}</span>
                <h3>{notice.title}</h3>
              </div>
              <a href={weekHref(anchor, notice.id)} aria-label={`Read ${notice.title}`}
                >Read notice</a
              >
            </article>
          {:else}
            <div class="empty"><p>No approved notices have been added for this week.</p></div>
          {/each}
        </div>
      </section>
      <section aria-labelledby="programme-heading">
        <div class="section-heading">
          <h2 id="programme-heading">Regular weekly programme</h2>
          <p>
            Usual gatherings, shown separately from approved announcements. Check with the church
            for changes.
          </p>
        </div>
        <div class="list-surface">
          {#each programme as item (item.service)}
            <article class="list-row programme-row">
              <span class="day">{item.day}</span>
              <div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
              {#if $activeV2Role === 'owner'}
                <a href={reportHref(item.service)} aria-label={`View ${item.day} report`}
                  >View report</a
                >
              {:else}
                <a href={attendanceHref(item.service)} aria-label={`View ${item.day} attendance`}
                  >View attendance</a
                >
              {/if}
            </article>
          {/each}
        </div>
      </section>
    {/if}
  </section>
{/if}

<style>
  .bulletin-page {
    display: grid;
    gap: 24px;
    align-content: start;
  }
  .week-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 16px 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .week-bar > div {
    display: grid;
    gap: 3px;
  }
  .week-label,
  .meta {
    color: var(--text-secondary);
    font-size: 13px;
  }
  .week-bar nav {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .section-heading {
    margin-bottom: 12px;
  }
  .section-heading h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }
  .section-heading p,
  .list-row p,
  .empty p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .list-surface {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .list-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 18px;
  }
  .list-row + .list-row {
    border-top: 1px solid var(--border);
  }
  .programme-row {
    display: grid;
    grid-template-columns: 100px minmax(0, 1fr) auto;
  }
  .list-row h3 {
    margin: 0 0 4px;
    font-size: 16px;
    font-weight: 600;
  }
  .list-row a {
    color: var(--primary);
  }
  .day {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
  }
  .empty,
  .notice-body {
    padding: 20px;
  }
  .notice-body {
    max-width: 760px;
    white-space: pre-line;
  }
  .notice-body p {
    margin: 0;
  }
  @media (max-width: 960px) {
    .programme-row {
      grid-template-columns: 1fr;
      gap: 6px;
    }
    .list-row > a {
      min-height: 44px;
      display: flex;
      align-items: center;
    }
  }
</style>
