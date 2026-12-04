<script lang="ts">
  import { page } from '$app/state';
  import { onDestroy, onMount, tick } from 'svelte';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconX from '@tabler/icons-svelte-runes/icons/x';
  import { todayIso } from '$lib/calendar-period';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import {
    welfareRecords,
    welfareCategories,
    welfareTotals,
    paymentStatus,
    money,
    markWelfarePaid,
    type WelfareCategory
  } from '$lib/welfare';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { clampPage, pageItems } from '$lib/directory';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { lockPageScroll } from '$lib/page-scroll';
  import { showToast } from '$lib/toast';

  const peopleWorkspace = usePeopleWorkspace();
  const directory = peopleWorkspace.people;
  const directoryReady = peopleWorkspace.ready;
  const directoryError = peopleWorkspace.error;

  const statusOptions: EgliseSelectOption[] = [
    { value: 'all', label: 'All payments' },
    { value: 'outstanding', label: 'Outstanding' },
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'paid', label: 'Paid' }
  ];

  const category = $derived(
    (welfareCategories.find((item) => item.value === page.url.searchParams.get('category'))
      ?.value ?? 'recurring-support') as WelfareCategory
  );
  const label = $derived(welfareCategories.find((item) => item.value === category)!.label);
  const createHref = $derived(`/welfare/new?category=${category}`);
  const createLabel = $derived(
    category === 'contributions' ? 'Add contribution' : `Add ${label.toLowerCase()}`
  );
  let query = $state('');
  let today = $state(todayIso());
  let paidOn = $state(todayIso());
  let error = $state('');
  let status = $state('all');
  let filtersOpen = $state(false);
  let previousCategory = $state<WelfareCategory | null>(null);
  let paymentDialog: HTMLDialogElement;
  let detailsDialog: HTMLDialogElement;
  let detailsCloseButton = $state<HTMLButtonElement>();
  let detailsTitle = $state<HTMLHeadingElement>();
  let detailsTrigger: HTMLButtonElement | undefined;
  let releaseDetailsScroll: (() => void) | undefined;
  let paymentTrigger: HTMLButtonElement | null = null;
  let selectedPayment = $state<{
    recordId: string;
    paymentId: string;
    personName: string;
    title: string;
    amount: number;
    dueDate: string;
  } | null>(null);
  const records = $derived($welfareRecords.filter((record) => record.category === category));
  const totals = $derived(welfareTotals(records, today));
  const peopleById = $derived(new Map($directory.map((person) => [person.id, person])));
  const rows = $derived(
    records
      .flatMap((record) =>
        record.payments.map((payment) => ({
          record,
          payment,
          person: peopleById.get(record.personId),
          status: paymentStatus(payment, today)
        }))
      )
      .filter(
        (row) =>
          `${row.record.title} ${row.person?.name} ${row.person?.phone}`
            .toLowerCase()
            .includes(query.trim().toLowerCase()) &&
          (category !== 'recurring-support' || status === 'all' || row.status === status)
      )
      .sort((a, b) => a.payment.dueDate.localeCompare(b.payment.dueDate))
  );

  let currentPage = $state(1);
  let detailRow = $state.raw<(typeof rows)[number]>();
  const visibleRows = $derived(pageItems(rows, currentPage, 10));

  $effect(() => {
    void category;
    void query;
    void status;
    currentPage = 1;
  });

  $effect(() => {
    if (previousCategory === null) {
      previousCategory = category;

      return;
    }

    if (category === previousCategory) return;

    previousCategory = category;
    query = '';
    status = 'all';
    filtersOpen = false;
    error = '';
  });

  $effect(() => {
    currentPage = clampPage(currentPage, rows.length, 10);
  });

  onDestroy(() => releaseDetailsScroll?.());

  onMount(() => {
    const timer = window.setInterval(() => {
      today = todayIso();
    }, 30_000);

    return () => window.clearInterval(timer);
  });

  async function openPaymentDialog(
    row: (typeof rows)[number],
    trigger: HTMLButtonElement
  ): Promise<void> {
    selectedPayment = {
      recordId: row.record.id,
      paymentId: row.payment.id,
      personName: row.person?.name ?? 'this person',
      title: row.record.title,
      amount: row.payment.amount,
      dueDate: row.payment.dueDate
    };
    paymentTrigger = trigger;
    paidOn = todayIso();
    error = '';
    await tick();
    paymentDialog.showModal();
  }

  async function openDetails(
    row: (typeof rows)[number],
    trigger: HTMLButtonElement
  ): Promise<void> {
    detailRow = row;
    detailsTrigger = trigger;
    await tick();
    if (!detailsDialog?.isConnected || detailsDialog.open) return;

    releaseDetailsScroll = lockPageScroll();
    detailsDialog.showModal();
    detailsDialog.scrollTop = 0;
    const focusTarget = window.matchMedia('(max-width: 960px)').matches
      ? detailsTitle
      : detailsCloseButton;

    focusTarget?.focus({ preventScroll: true });
  }

  function handleDetailsClose(): void {
    releaseDetailsScroll?.();
    releaseDetailsScroll = undefined;
    detailRow = undefined;
    detailsTrigger?.focus({ preventScroll: true });
    detailsTrigger = undefined;
  }

  function statusLabel(row: (typeof rows)[number]): string {
    if (row.status === 'paid') return row.record.category === 'contributions' ? 'Received' : 'Paid';

    return row.status === 'outstanding' ? 'Outstanding' : 'Upcoming';
  }

  function handlePaymentDialogClose(): void {
    selectedPayment = null;
    error = '';
    const trigger = paymentTrigger;

    paymentTrigger = null;
    void tick().then(() => {
      if (trigger?.isConnected) trigger.focus();
      else document.querySelector<HTMLInputElement>('#welfare-search')?.focus();
    });
  }

  function closePaymentDialog(): void {
    paymentDialog.close();
  }

  async function markSelectedPaymentPaid(): Promise<void> {
    if (!selectedPayment) return;

    error = '';
    if (!markWelfarePaid(selectedPayment.recordId, selectedPayment.paymentId, paidOn)) {
      error = 'Choose a valid payment date no later than today. This payment may already be paid.';

      return;
    }

    paymentDialog.close();
    showToast('Support payment recorded.');
  }

  function toggleFilters(): void {
    filtersOpen = !filtersOpen;

    if (filtersOpen) {
      requestAnimationFrame(() => {
        document.querySelector<HTMLElement>('.welfare-toolbar')?.scrollIntoView({ block: 'start' });
      });
    }
  }

  function clearFilters(): void {
    query = '';
    status = 'all';
    filtersOpen = false;
  }
</script>

<svelte:head><title>Welfare | Eglise</title></svelte:head>

{#if !peopleWorkspace.isPrototype && !$directoryReady && !$directoryError}
  <PageSkeleton routeId="/welfare" />
{:else}
  <section class="page workflow-page records-viewport-page">
    <header class="page-head">
      <div>
        <p class="eyebrow">Care &amp; formation</p>
        <h1 tabindex="-1">Welfare</h1>
        {#if $directoryReady}
          <p class="welfare-prototype-note" role={$directoryError ? 'alert' : undefined}>
            {$directoryError ||
              'Welfare records are stored only in this browser and reset on reload.'}
          </p>
        {/if}
      </div>
      {#if !peopleWorkspace.isPrototype && $directoryError}
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
      {:else}
        <a class="button primary" href={createHref}>{createLabel}</a>
      {/if}
    </header>
    <nav class="welfare-category-selector" aria-label="Welfare categories">
      {#each welfareCategories as item}
        <a
          class="welfare-category-option"
          class:selected={category === item.value}
          aria-current={category === item.value ? 'page' : undefined}
          href={`/welfare?category=${item.value}`}
        >
          {item.label}
        </a>
      {/each}
    </nav>
    <section class="workflow-section welfare-register" aria-labelledby="welfare-records">
      <h2 id="welfare-records" class="sr-only">{label} records</h2>
      {#if !peopleWorkspace.isPrototype && !$directoryReady}
        <p class="empty-state-copy" role="alert">{$directoryError}</p>
      {:else if category === 'recurring-support'}
        <dl class="amount-breakdown welfare-totals" aria-label="Recurring support payment totals">
          <div>
            <dt>Paid</dt>
            <dd class="money-value">{money(totals.paid)}</dd>
          </div>
          <div>
            <dt aria-label="Outstanding payments due but unpaid">Outstanding</dt>
            <dd class="money-value">{money(totals.outstanding)}</dd>
          </div>
          <div>
            <dt aria-label="Upcoming future payments">Upcoming</dt>
            <dd class="money-value">{money(totals.upcoming)}</dd>
          </div>
        </dl>
      {:else}
        <dl
          class="amount-breakdown welfare-totals single-total"
          aria-label={`${label} payment total`}
        >
          <div>
            <dt>{category === 'contributions' ? 'Received' : 'Paid'}</dt>
            <dd class="money-value">{money(totals.paid)}</dd>
          </div>
        </dl>
      {/if}
      {#if $directoryReady}
        <RecordsTableFrame
          compact
          scrollLabel={`${label} payments`}
          scrollKey={`${category}:${currentPage}:${status}:${query}`}
        >
          {#snippet toolbar()}
            <div
              class="workflow-controls welfare-toolbar"
              class:filters-open={filtersOpen}
              class:single-control={category !== 'recurring-support'}
            >
              <div class="field">
                <label for="welfare-search">Search {label.toLowerCase()}</label><input
                  id="welfare-search"
                  type="search"
                  bind:value={query}
                  placeholder="Person, phone or support name"
                />
              </div>
              {#if category === 'recurring-support'}
                <button
                  class="welfare-mobile-filter-toggle"
                  type="button"
                  aria-expanded={filtersOpen}
                  aria-controls="welfare-additional-controls"
                  onclick={toggleFilters}
                >
                  <span>Filters</span><span
                    >{statusOptions.find((option) => option.value === status)?.label}</span
                  >
                </button>
                <div class="welfare-additional-controls" id="welfare-additional-controls">
                  <div class="field">
                    <label for="payment-status">Payment status</label><EgliseSelect
                      id="payment-status"
                      bind:value={status}
                      options={statusOptions}
                      menuMode="floating"
                    />
                  </div>
                </div>
              {/if}
            </div>
          {/snippet}
          {#if rows.length}
            <table class="responsive-table welfare-records-table">
              <caption class="sr-only">{label} by person and payment</caption>
              <colgroup>
                <col class="welfare-person-column" />
                <col class="welfare-amount-column" />
                <col class="welfare-date-column" />
                <col class="welfare-status-column" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Person</th>
                  <th scope="col">Amount (GHS)</th>
                  <th scope="col">{category === 'recurring-support' ? 'Due date' : 'Date'}</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {#each visibleRows as row (row.payment.id)}
                  <tr class="record-row welfare-record-row">
                    <th scope="row" data-label="Person">
                      <button
                        class="record-row-title welfare-record-title"
                        type="button"
                        aria-haspopup="dialog"
                        aria-label={`Payment details for ${row.person?.name ?? 'person record unavailable'}, ${row.record.title}, ${row.payment.dueDate}`}
                        onclick={(event) => openDetails(row, event.currentTarget)}
                        >{row.person?.name ?? 'Person record unavailable'}</button
                      >
                      <small>{row.record.title}</small>
                    </th>
                    <td data-label="Amount"
                      ><span class="money-value">{money(row.payment.amount)}</span></td
                    >
                    <td data-label={category === 'recurring-support' ? 'Due date' : 'Date'}>
                      <time datetime={row.payment.dueDate}>{row.payment.dueDate}</time>
                    </td>
                    <td class="welfare-status-cell" data-label="Status">
                      <div class="welfare-status-content">
                        <span>{statusLabel(row)}</span>
                        {#if category === 'recurring-support'}
                          {#if !row.payment.paidOn}
                            <button
                              class="button secondary welfare-pay-button"
                              type="button"
                              aria-label={`Mark as paid: ${row.record.title} for ${row.person?.name ?? 'person record unavailable'}, due ${row.payment.dueDate}`}
                              onclick={(event) => openPaymentDialog(row, event.currentTarget)}
                            >
                              <IconCheck aria-hidden="true" size={16} stroke={2} />
                              Mark as paid
                            </button>
                          {/if}
                        {/if}
                      </div>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <div class="empty-state-copy welfare-empty-state">
              <p>
                {records.length
                  ? 'No payments match these filters.'
                  : `No ${label.toLowerCase()} recorded yet.`}
              </p>
              {#if records.length}
                <button class="button secondary" type="button" onclick={clearFilters}
                  >Clear filters</button
                >
              {/if}
            </div>
          {/if}
          {#snippet footer()}
            {#if rows.length}
              <footer class="records-table-pagination">
                <DirectoryPagination bind:page={currentPage} pageSize={10} total={rows.length} />
              </footer>
            {/if}
          {/snippet}
        </RecordsTableFrame>
      {/if}
    </section>
  </section>
{/if}

<dialog
  bind:this={detailsDialog}
  class="welfare-details-drawer"
  aria-labelledby="welfare-details-title"
  onclose={handleDetailsClose}
  onclick={(event) => {
    if (event.target === event.currentTarget) detailsDialog.close();
  }}
>
  {#if detailRow}
    <div class="welfare-details">
      <header>
        <h2 bind:this={detailsTitle} id="welfare-details-title" tabindex="-1">Payment details</h2>
        <button
          bind:this={detailsCloseButton}
          class="welfare-details-close"
          type="button"
          aria-label="Close payment details"
          onclick={() => detailsDialog.close()}
          ><IconX aria-hidden="true" size={20} stroke={1.8} /></button
        >
      </header>
      <div class="welfare-details-body">
        <div>
          <p class="dialog-context">{label}</p>
          <h3>{detailRow.record.title}</h3>
          <p class="welfare-detail-person">
            {detailRow.person?.name ?? 'Person record unavailable'}
          </p>
        </div>
        <dl>
          <div>
            <dt>Amount</dt>
            <dd class="money-value">{money(detailRow.payment.amount)}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>{statusLabel(detailRow)}</dd>
          </div>
          {#if detailRow.record.recurrence}
            <div>
              <dt>Due date</dt>
              <dd>{detailRow.payment.dueDate}</dd>
            </div>
            <div>
              <dt>Repeats</dt>
              <dd>{detailRow.record.recurrence === 'weekly' ? 'Weekly' : 'Monthly'}</dd>
            </div>
            <div>
              <dt>Schedule</dt>
              <dd>{detailRow.record.startDate} to {detailRow.record.endDate}</dd>
            </div>
          {/if}
          {#if detailRow.payment.paidOn}
            <div>
              <dt>{detailRow.record.category === 'contributions' ? 'Received on' : 'Paid on'}</dt>
              <dd>{detailRow.payment.paidOn}</dd>
            </div>
          {/if}
        </dl>
        {#if detailRow.record.note}
          <section aria-labelledby="welfare-detail-notes">
            <h4 id="welfare-detail-notes">Notes</h4>
            <p class="welfare-detail-note">{detailRow.record.note}</p>
          </section>
        {/if}
      </div>
      <footer class="welfare-details-footer">
        <button class="button secondary" type="button" onclick={() => detailsDialog.close()}>
          <IconX aria-hidden="true" size={18} /> Close payment details
        </button>
      </footer>
    </div>
  {/if}
</dialog>

<dialog
  bind:this={paymentDialog}
  class="welfare-payment-dialog"
  aria-labelledby="payment-dialog-title"
  onclose={handlePaymentDialogClose}
>
  {#if selectedPayment}
    <div class="payment-dialog-content">
      <h2 id="payment-dialog-title">Record support payment</h2>
      <p>
        Record <span class="money-value">{money(selectedPayment.amount)}</span> for {selectedPayment.personName}
        for
        {selectedPayment.title}, due {selectedPayment.dueDate}.
      </p>
      <div class="field">
        <label for="paid-date">Payment date</label><EgliseDatePicker
          id="paid-date"
          bind:value={paidOn}
          autocomplete="off"
        />
      </div>
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <div class="dialog-actions">
        <button class="button secondary" type="button" onclick={closePaymentDialog}>Cancel</button>
        <button class="button primary" type="button" onclick={markSelectedPaymentPaid}
          >Record payment</button
        >
      </div>
    </div>
  {/if}
</dialog>

<style>
  .workflow-page {
    gap: 16px;
  }

  .welfare-prototype-note {
    margin: 4px 0 0;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .welfare-category-selector {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    align-items: stretch;
    border-bottom: 1px solid var(--border);
  }

  .welfare-category-option {
    min-width: 0;
    min-height: 44px;
    padding: 10px 4px 8px;
    border-bottom: 3px solid transparent;
    color: var(--text-primary);
    font-size: 15px;
    text-decoration: none;
    white-space: nowrap;
  }

  .welfare-category-option:hover,
  .welfare-category-option:focus-visible {
    color: var(--primary);
  }

  .welfare-category-option.selected {
    border-bottom-color: var(--primary);
    color: var(--primary);
    font-weight: 650;
  }

  .welfare-totals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0;
    margin: 8px 0 12px;
    border-top: 1px solid var(--border);
    border-bottom: 1px solid var(--border);
    background: transparent;
  }

  .welfare-totals > div {
    min-width: 0;
    padding: 10px 16px;
    border-left: 1px solid var(--border);
  }

  .welfare-totals > div:first-child {
    border-left: 0;
  }

  .welfare-totals.single-total {
    grid-template-columns: minmax(0, 1fr);
  }

  .welfare-totals dt {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
  }

  .welfare-totals dd {
    margin: 4px 0 0;
    font-size: 18px;
    overflow-wrap: anywhere;
  }

  .welfare-record-row {
    position: relative;
  }

  .welfare-record-title,
  .welfare-details-close {
    border: 0;
    background: transparent;
    cursor: pointer;
  }

  .welfare-record-title {
    padding: 0;
    text-align: left;
    overflow-wrap: anywhere;
  }

  .welfare-record-title::after {
    position: absolute;
    z-index: 1;
    inset: 0;
    content: '';
  }

  .welfare-record-row:has(.welfare-record-title:focus-visible) {
    outline: 2px solid var(--info);
    outline-offset: -2px;
  }

  .welfare-status-cell .welfare-pay-button {
    position: relative;
    z-index: 2;
    min-height: 36px;
    flex: none;
    margin: 0;
    padding-inline: 10px;
    font-size: 14px;
    white-space: nowrap;
  }

  .welfare-details-close {
    display: inline-grid;
    width: 36px;
    height: 36px;
    place-items: center;
    padding: 0;
    border-radius: 8px;
    color: var(--primary);
  }

  .welfare-details-close:hover {
    color: var(--primary-hover);
    background: var(--surface);
  }

  .welfare-details-drawer {
    position: fixed;
    inset: 0 0 0 auto;
    width: min(500px, 100%);
    height: 100dvh;
    max-width: none;
    max-height: none;
    margin: 0;
    border: 0;
    border-radius: 12px 0 0 12px;
  }

  .welfare-details-drawer::backdrop {
    background: rgb(36 39 31 / 18%);
  }

  .welfare-details {
    min-block-size: 100%;
  }

  .welfare-details header {
    position: sticky;
    top: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 12px 24px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-raised);
  }

  .welfare-details header h2 {
    font-family: var(--font-ui);
    font-size: 16px;
    font-weight: 600;
  }

  .welfare-details header .welfare-details-close {
    flex: none;
    width: 44px;
    height: 44px;
  }

  .welfare-details-footer {
    display: none;
  }

  .welfare-details-body {
    display: grid;
    gap: 24px;
    padding: 24px 24px max(24px, env(safe-area-inset-bottom));
    overflow-wrap: anywhere;
  }

  .welfare-details h3 {
    margin: 0;
    font: 400 27px/1.2 var(--font-display);
  }

  .welfare-detail-person {
    margin: 8px 0 0;
  }

  .welfare-details dl {
    margin: 0;
    border-top: 1px solid var(--border);
  }

  .welfare-details dl div {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.65fr);
    gap: 16px;
    padding-block: 12px;
    border-bottom: 1px solid var(--border);
  }

  .welfare-details dt {
    color: var(--text-secondary);
  }

  .welfare-details dd,
  .welfare-details h4 {
    margin: 0;
  }

  .welfare-detail-note {
    margin: 8px 0 0;
    white-space: pre-wrap;
  }

  .welfare-toolbar {
    gap: 12px;
    grid-template-columns: minmax(0, 2fr) minmax(180px, 1fr);
    margin: 0;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
    border-radius: 12px 12px 0 0;
    background: var(--surface-raised);
  }

  .welfare-mobile-filter-toggle {
    display: none;
  }

  .welfare-additional-controls {
    display: contents;
  }

  .welfare-toolbar.single-control {
    grid-template-columns: minmax(0, 1fr);
  }

  .welfare-records-table {
    table-layout: fixed;
  }

  .welfare-amount-column,
  .welfare-date-column,
  .welfare-status-column,
  .welfare-person-column {
    width: 25%;
  }

  .welfare-status-content {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
  }

  @media (min-width: 961px) {
    .welfare-register :global(.records-table-scroll) {
      scrollbar-gutter: stable;
    }
  }

  @media (min-width: 961px) and (min-height: 720px) {
    .records-viewport-page {
      grid-template-rows: auto auto minmax(0, 1fr);
    }

    .welfare-register {
      min-height: 0;
      align-items: start;
      grid-template-rows: auto minmax(0, 1fr);
      gap: 12px;
    }

    .welfare-totals {
      margin: 0;
    }
  }

  .welfare-empty-state {
    padding: 24px 16px;
  }

  .payment-dialog-content {
    display: grid;
    gap: 16px;
    box-sizing: border-box;
    max-height: min(84dvh, calc(100dvh - env(safe-area-inset-top)));
    padding: 24px;
    overflow-y: auto;
  }

  .welfare-payment-dialog {
    position: fixed;
    inset: 0;
    margin: auto;
  }

  .payment-dialog-content > * {
    margin: 0;
  }

  .payment-dialog-content .dialog-actions {
    margin-top: 8px;
  }

  @media (max-width: 960px) {
    .welfare-record-row > th {
      grid-template-columns: minmax(0, 1fr);
      gap: 0;
    }

    .welfare-record-row > th::before {
      content: none;
    }

    .welfare-record-title {
      min-height: 32px;
      align-content: center;
    }

    .welfare-record-row .welfare-status-content {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      justify-items: start;
    }

    .welfare-status-cell .welfare-pay-button {
      min-height: 44px;
    }

    .welfare-details-drawer {
      width: 100%;
      border-radius: 0;
    }

    .welfare-details header {
      padding-top: calc(12px + env(safe-area-inset-top));
      padding-inline: max(24px, env(safe-area-inset-left)) max(24px, env(safe-area-inset-right));
    }

    .welfare-details {
      display: flex;
      flex-direction: column;
    }

    .welfare-details header .welfare-details-close {
      display: none;
    }

    .welfare-details-body {
      flex: 1;
    }

    .welfare-details-footer {
      position: sticky;
      bottom: 0;
      display: grid;
      padding: 12px max(16px, env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom))
        max(16px, env(safe-area-inset-left));
      border-top: 1px solid var(--border);
      background: var(--surface-raised);
    }

    .welfare-category-selector {
      gap: 4px 12px;
    }

    .welfare-category-option {
      padding-top: 8px;
      padding-bottom: 6px;
    }

    .welfare-totals {
      margin: 8px 0 12px;
    }

    .welfare-toolbar {
      grid-template-columns: minmax(0, 1fr);
      padding: 10px 12px;
    }

    .welfare-mobile-filter-toggle {
      display: flex;
      min-height: 44px;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      padding: 0;
      border: 0;
      color: var(--primary);
      background: transparent;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .welfare-mobile-filter-toggle span:last-child {
      color: var(--text-secondary);
      font-size: 14px;
    }

    .welfare-additional-controls {
      display: none;
      gap: 12px;
      padding-top: 12px;
      border-top: 1px solid var(--border);
    }

    .welfare-toolbar.filters-open .welfare-additional-controls {
      display: grid;
    }

    .payment-dialog-content {
      max-height: min(84dvh, calc(100dvh - env(safe-area-inset-top, 0px)));
      padding: 16px max(16px, env(safe-area-inset-right, 0px))
        calc(16px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
    }

    .welfare-payment-dialog {
      inset: auto 0 0;
      margin: 0;
    }
  }

  @media (max-width: 420px) {
    .welfare-category-selector {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 4px;
    }

    .welfare-category-option {
      align-content: center;
      font-size: 14px;
      line-height: 1.25;
      text-align: center;
      white-space: normal;
      overflow-wrap: anywhere;
    }

    .workflow-section {
      gap: 12px;
    }

    .welfare-totals {
      grid-template-columns: minmax(0, 1fr);
      margin: 0;
      padding: 4px 0;
      border-top: 0;
    }

    .welfare-totals > div {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, auto);
      align-items: baseline;
      gap: 8px;
      padding: 3px 4px;
      border-left: 0;
    }

    .welfare-totals dd {
      margin: 0;
      font-size: 16px;
      text-align: right;
    }
  }
</style>
