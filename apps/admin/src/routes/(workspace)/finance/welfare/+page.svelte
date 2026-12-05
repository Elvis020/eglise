<script lang="ts">
  import { page } from '$app/state';
  import { calendarBounds, calendarSelection, todayIso } from '$lib/calendar-period';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import {
    ensureV2SampleOfferings,
    filterOfferings,
    money,
    offeringRecords,
    serviceDayLabel
  } from '$lib/offerings';
  import { summarizePilotWelfare } from '$lib/pilot-welfare-summary';
  import { welfareRecords } from '$lib/welfare';
  import { v2ComingSoonContent } from '$lib/v2-navigation';
  import { activeV2Role } from '$lib/v2-roles';

  ensureV2SampleOfferings();

  const content = $derived(v2ComingSoonContent(page.url.pathname));
  const selection = $derived(calendarSelection(page.url.searchParams));
  const receipts = $derived(
    filterOfferings($offeringRecords, {
      ...selection,
      category: 'welfare-offering',
      query: '',
      serviceDay: 'all'
    })
  );
  const groups = $derived.by(() => {
    const result = new Map<
      string,
      {
        date: string;
        serviceName: string;
        serviceDay: (typeof receipts)[number]['serviceDay'];
        records: typeof receipts;
        total: number;
      }
    >();

    for (const record of receipts) {
      const key = JSON.stringify([record.date, record.serviceDay, record.serviceName]);
      const group = result.get(key) ?? {
        date: record.date,
        serviceDay: record.serviceDay,
        serviceName: record.serviceName,
        records: [],
        total: 0
      };

      group.records.push(record);
      group.total += record.amount;
      result.set(key, group);
    }

    return [...result.values()];
  });
  const pilotSummary = $derived(
    summarizePilotWelfare(
      $welfareRecords,
      calendarBounds(selection.period, selection.anchor),
      todayIso()
    )
  );
  const total = $derived(receipts.reduce((sum, record) => sum + record.amount, 0));

  function formatDate(date: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(`${date}T12:00:00Z`));
  }
</script>

<svelte:head><title>Welfare | Eglise</title></svelte:head>

{#if $activeV2Role === 'owner' || $activeV2Role === 'admin'}
  <section class="page workflow-page welfare-overview">
    <header class="page-head">
      <div>
        <p class="eyebrow">Finance</p>
        <h1>Welfare</h1>
        <p class="page-intro">
          Review service collections and the coverage of welfare spending records.
        </p>
      </div>
    </header>

    <div class="summary">
      <div>
        <span>Service welfare received</span>
        <span class="money-value summary-amount">{money(total)}</span>
        <p>
          {receipts.length}
          {receipts.length === 1 ? 'entry' : 'entries'} in the selected period
        </p>
      </div>
      <p>
        This prototype uses session-only offering entries, including sample data. It is not a fund
        balance.
      </p>
    </div>

    <section aria-labelledby="collections-heading">
      <h2 id="collections-heading">Service collections</h2>
      <RecordsTableFrame compact scrollLabel="Welfare service collections">
        {#snippet toolbar()}
          <div class="toolbar"><CalendarPeriodFilter compact /></div>
        {/snippet}
        {#if groups.length}
          <div class="collections">
            {#each groups as group (JSON.stringify( [group.date, group.serviceDay, group.serviceName] ))}
              <details>
                <summary>
                  <span
                    ><strong>{group.serviceName}</strong><small
                      >{formatDate(group.date)} · {serviceDayLabel(group.serviceDay)} · {group
                        .records.length}
                      {group.records.length === 1 ? 'entry' : 'entries'}</small
                    ></span
                  >
                  <span class="amount money-value">{money(group.total)}</span>
                </summary>
                <div
                  class="receipt-list"
                  aria-label={`Entries for ${group.serviceName} on ${formatDate(group.date)}`}
                >
                  {#each group.records as record, index (record.id)}
                    <div>
                      <span>Entry {index + 1}</span><span class="money-value"
                        >{money(record.amount)}</span
                      >
                    </div>
                  {/each}
                </div>
              </details>
            {/each}
          </div>
        {:else}
          <div class="empty">
            <strong>No recorded service collections in this period.</strong>
            <p>Choose another period or review entries recorded in this session.</p>
          </div>
        {/if}
      </RecordsTableFrame>
    </section>

    <section aria-labelledby="spending-heading">
      <h2 id="spending-heading">Spending coverage</h2>
      {#if page.data.authMode === 'prototype'}
        <p class="section-intro">
          The pilot welfare register is separate from V2 service collections and contains prototype
          data.
        </p>
        <details class="pilot-register">
          <summary>Pilot welfare register</summary>
          <p>
            Paid amounts use the payment date. Unpaid amounts use the due date; outstanding is due
            today or earlier, upcoming is due later.
          </p>
          <div class="coverage">
            {#each [{ key: 'recurring-support' as const, label: 'Recurring home and mission support' }, { key: 'emergency-assistance' as const, label: 'Emergency assistance' }] as category}
              <article>
                <h3>{category.label}</h3>
                {#each [{ key: 'paid' as const, label: 'Paid' }, { key: 'outstanding' as const, label: 'Outstanding' }, { key: 'upcoming' as const, label: 'Upcoming' }] as status}
                  {@const item = pilotSummary[category.key][status.key]}
                  <div class="pilot-line">
                    <span>{status.label}</span><span class="money-value">{money(item.amount)}</span>
                  </div>
                  <small
                    >{item.count}
                    {item.count === 1 ? 'payment' : 'payments'}{item.dates.length
                      ? ` · ${formatDate(item.dates[0])}${item.dates.length > 1 ? ` – ${formatDate(item.dates[item.dates.length - 1])}` : ''}`
                      : ''}</small
                  >
                {/each}
              </article>
            {/each}
          </div>
        </details>
      {:else}
        <p class="section-intro">
          These activities are separate from money received. No spending source is connected to this
          view.
        </p>
        <div class="coverage">
          <article>
            <h3>Recurring home and mission support</h3>
            <p>Unavailable</p>
            <span
              >Payments such as mission house support and school fees need their own records before
              commitments or spending can be reviewed here.</span
            >
          </article>
          <article>
            <h3>Emergency assistance</h3>
            <p>Unavailable</p>
            <span
              >One-off assistance needs its own records before spending can be reviewed here.</span
            >
          </article>
        </div>
      {/if}
    </section>
  </section>
{:else}
  <V2ComingSoonPage
    description={content.description}
    eyebrow={content.eyebrow}
    highlights={content.highlights}
    icon={content.icon}
    title={content.title}
  />
{/if}

<style>
  .welfare-overview {
    display: grid;
    gap: 24px;
    align-content: start;
  }
  h2 {
    margin: 0 0 12px;
    font: 400 22px/1.2 var(--font-display);
  }
  .summary {
    display: flex;
    justify-content: space-between;
    gap: 24px;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .summary div {
    display: grid;
    gap: 5px;
  }
  .summary span:not(.summary-amount),
  .summary p,
  .section-intro,
  .coverage span:not(.money-value) {
    color: var(--text-secondary);
    font-size: 14px;
  }
  .summary-amount {
    font-size: 26px;
  }
  .summary p {
    max-width: 28rem;
    margin: 0;
  }
  .toolbar {
    padding: 13px 16px;
    border-bottom: 1px solid var(--border);
  }
  details + details {
    border-top: 1px solid var(--border);
  }
  summary {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 14px 16px;
    cursor: pointer;
  }
  summary span:first-child {
    display: grid;
    gap: 4px;
  }
  summary strong {
    font-weight: 600;
  }
  summary small {
    color: var(--text-secondary);
    font-size: 13px;
  }
  .amount {
    white-space: nowrap;
  }
  .receipt-list {
    padding: 0 16px 12px 32px;
  }
  .receipt-list div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 8px 0;
    border-top: 1px solid var(--border);
    font-size: 14px;
  }
  .empty {
    padding: 32px 16px;
    text-align: center;
  }
  .empty p {
    color: var(--text-secondary);
  }
  .section-intro {
    margin: 0 0 12px;
  }
  .pilot-register {
    padding: 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .pilot-register summary {
    padding: 0;
    font-weight: 600;
  }
  .pilot-register > p,
  .pilot-register small {
    color: var(--text-secondary);
    font-size: 14px;
  }
  .pilot-line {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    margin-top: 12px;
  }
  .coverage {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .coverage article {
    padding: 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .coverage h3 {
    margin: 0;
    font-size: 16px;
  }
  .coverage p {
    margin: 8px 0;
    font-weight: 600;
  }
  @media (max-width: 960px) {
    .summary {
      flex-direction: column;
    }
    .pilot-register {
      padding: 16px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface-raised);
    }
    .pilot-register summary {
      padding: 0;
      font-weight: 600;
    }
    .pilot-register > p,
    .pilot-register small {
      color: var(--text-secondary);
      font-size: 14px;
    }
    .pilot-line {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      margin-top: 12px;
    }
    .coverage {
      grid-template-columns: 1fr;
    }
  }
</style>
