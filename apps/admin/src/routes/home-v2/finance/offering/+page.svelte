<script lang="ts">
  import { browser } from '$app/environment';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import IconCoins from '@tabler/icons-svelte-runes/icons/coins';
  import IconPencil from '@tabler/icons-svelte-runes/icons/pencil';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import { calendarSelection } from '$lib/calendar-period';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { lockPageScroll } from '$lib/page-scroll';
  import { clampPage, pageItems } from '$lib/directory';
  import {
    ensureV2SampleOfferings,
    filterOfferings,
    money,
    offeringCategories,
    offeringCategoryLabel,
    offeringRecords,
    offeringServiceDays,
    serviceDayLabel,
    summarizeOfferings,
    type OfferingCategory,
    type OfferingRecord,
    type OfferingServiceDay
  } from '$lib/offerings';
  import { activeV2Role, canRecordV2Offerings } from '$lib/v2-roles';

  ensureV2SampleOfferings();

  const PAGE_SIZE = 200;

  const serviceDayOptions: EgliseSelectOption[] = [
    { label: 'All services', value: 'all' },
    ...offeringServiceDays
  ];

  const categoryOptions: EgliseSelectOption[] = [
    { label: 'All offering types', value: 'all' },
    ...offeringCategories
  ];

  let query = $state('');
  let serviceDayFilter = $state<'all' | OfferingServiceDay>(
    (() => {
      const param = page.url.searchParams.get('serviceDay');

      return offeringServiceDays.some((item) => item.value === param)
        ? (param as OfferingServiceDay)
        : 'all';
    })()
  );
  let categoryFilter = $state<'all' | OfferingCategory>(
    (() => {
      const param = page.url.searchParams.get('category');

      return offeringCategories.some((item) => item.value === param)
        ? (param as OfferingCategory)
        : 'all';
    })()
  );
  let currentPage = $state(1);

  const newOfferingHref = $derived.by(() => {
    const params = new URLSearchParams();
    const period = page.url.searchParams.get('period');
    const date = page.url.searchParams.get('date');

    if (period) params.set('period', period);
    if (date) params.set('date', date);
    if (serviceDayFilter !== 'all') params.set('serviceDay', serviceDayFilter);
    if (categoryFilter !== 'all') params.set('category', categoryFilter);

    const search = params.toString();

    return search ? `/home-v2/finance/offering/new?${search}` : '/home-v2/finance/offering/new';
  });

  function editOfferingHref(id: string): string {
    return page.url.search
      ? `/home-v2/finance/offering/${id}/edit${page.url.search}`
      : `/home-v2/finance/offering/${id}/edit`;
  }
  let selectedRecord = $state<OfferingRecord | null>(null);
  let detailDialog = $state<HTMLDialogElement>();
  let detailBackdropPointerDown = false;
  let lastTriggerButton: HTMLButtonElement | null = null;
  let desktop = $state(browser && window.matchMedia('(min-width: 961px)').matches);

  const selection = $derived(calendarSelection(page.url.searchParams));
  const canRecordOfferings = $derived(
    canRecordV2Offerings($activeV2Role, page.data.authMode, page.data.workspace?.role)
  );

  const filteredOfferings = $derived(
    filterOfferings($offeringRecords, {
      anchor: selection.anchor,
      category: categoryFilter,
      period: selection.period,
      query,
      serviceDay: serviceDayFilter
    })
  );

  const summary = $derived(summarizeOfferings(filteredOfferings));

  function sharePercent(part: number, total: number): number {
    if (total <= 0 || part <= 0) return 0;

    return Math.round((part / total) * 100);
  }

  $effect(() => {
    void selection.anchor;
    void selection.period;
    void serviceDayFilter;
    void categoryFilter;
    void query;
    currentPage = 1;
  });

  const safePage = $derived(clampPage(currentPage, filteredOfferings.length, PAGE_SIZE));
  const pagedOfferings = $derived(pageItems(filteredOfferings, safePage, PAGE_SIZE));
  const hasActiveFilters = $derived(
    Boolean(query.trim()) || serviceDayFilter !== 'all' || categoryFilter !== 'all'
  );

  function formatDate(isoDate: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00`));
  }

  function plainMoney(pesewas: number): string {
    return new Intl.NumberFormat('en-GH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(pesewas / 100);
  }

  function clearFilters(): void {
    query = '';
    serviceDayFilter = 'all';
    categoryFilter = 'all';
  }

  function openDetail(record: OfferingRecord, trigger: HTMLButtonElement): void {
    lastTriggerButton = trigger;
    selectedRecord = record;
  }

  function closeDetail(): void {
    selectedRecord = null;
    void tick().then(() => {
      lastTriggerButton?.focus();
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
    if (!browser) return;

    const media = window.matchMedia('(min-width: 961px)');
    const sync = () => (desktop = media.matches);

    sync();
    media.addEventListener('change', sync);

    return () => media.removeEventListener('change', sync);
  });

  $effect(() => {
    const dialog = detailDialog;

    if (!dialog || !selectedRecord) return;

    if (!desktop) {
      dialog.show();

      return () => dialog.close();
    }

    const releaseScroll = lockPageScroll();

    dialog.showModal();

    return () => {
      dialog.close();
      releaseScroll();
    };
  });
</script>

<svelte:head><title>Offering | Eglise</title></svelte:head>

<section class="page workflow-page offering-page records-viewport-page">
  <header class="page-head">
    <div>
      <p class="eyebrow">Finance</p>
      <h1 tabindex="-1">Offering</h1>
      <p class="page-intro">
        {canRecordOfferings
          ? 'Record and review service offerings by Sunday, Mid-Week, and Friday services.'
          : 'Review offerings received across services and explore each entry.'}
      </p>
    </div>
    {#if canRecordOfferings}
      <a class="button primary" href={newOfferingHref}>
        <IconPlus aria-hidden="true" size={18} stroke={1.8} />
        Record offering
      </a>
    {/if}
  </header>

  <dl class="offering-kpi-grid" aria-label="Offering totals for selected period">
    <div class="offering-kpi-card offering-kpi-total">
      <dt>Total received</dt>
      <dd class="money-value">{money(summary.total)}</dd>
      <span class="offering-kpi-meta">
        {filteredOfferings.length}
        {filteredOfferings.length === 1 ? 'entry' : 'entries'} across {summary.byService.length}
        {summary.byService.length === 1 ? 'service' : 'services'}
      </span>
    </div>
    <div class="offering-kpi-card">
      <div class="offering-kpi-head">
        <dt>Regular offering</dt>
        <span class="offering-kpi-share money-value"
          >{sharePercent(summary.byCategory['service-offering'], summary.total)}%</span
        >
      </div>
      <dd class="money-value">{money(summary.byCategory['service-offering'])}</dd>
      <div class="offering-share-track" aria-hidden="true">
        <span
          class="offering-share-fill regular"
          style:width={`${sharePercent(summary.byCategory['service-offering'], summary.total)}%`}
        ></span>
      </div>
    </div>
    <div class="offering-kpi-card">
      <div class="offering-kpi-head">
        <dt>Welfare offering</dt>
        <span class="offering-kpi-share money-value"
          >{sharePercent(summary.byCategory['welfare-offering'], summary.total)}%</span
        >
      </div>
      <dd class="money-value">{money(summary.byCategory['welfare-offering'])}</dd>
      <div class="offering-share-track" aria-hidden="true">
        <span
          class="offering-share-fill welfare"
          style:width={`${sharePercent(summary.byCategory['welfare-offering'], summary.total)}%`}
        ></span>
      </div>
    </div>
    <div class="offering-kpi-card">
      <div class="offering-kpi-head">
        <dt>Project offering</dt>
        <span class="offering-kpi-share money-value"
          >{sharePercent(summary.byCategory['project-offering'], summary.total)}%</span
        >
      </div>
      <dd class="money-value">{money(summary.byCategory['project-offering'])}</dd>
      <div class="offering-share-track" aria-hidden="true">
        <span
          class="offering-share-fill project"
          style:width={`${sharePercent(summary.byCategory['project-offering'], summary.total)}%`}
        ></span>
      </div>
    </div>
  </dl>

  <section class="workflow-section offering-register" aria-labelledby="offering-register-heading">
    <h2 id="offering-register-heading" class="sr-only">Offering register</h2>

    <RecordsTableFrame
      compact
      scrollLabel="Offering register"
      scrollKey={`${selection.period}:${selection.anchor}:${serviceDayFilter}:${categoryFilter}:${query}:${safePage}`}
    >
      {#snippet toolbar()}
        <div
          class="offering-table-toolbar"
          class:offering-review-toolbar={$activeV2Role !== 'admin'}
        >
          <div class="offering-toolbar-filters">
            <div class="offering-toolbar-period">
              <CalendarPeriodFilter compact />
            </div>
            {#if $activeV2Role !== 'admin'}
              <div class="field offering-search-field">
                <label for="offering-search">Search offerings</label>
                <input
                  id="offering-search"
                  type="search"
                  bind:value={query}
                  placeholder="Service name or note"
                />
              </div>
            {/if}
            <div class="offering-toolbar-selects">
              <div class="field offering-compact-field">
                <label class:sr-only={$activeV2Role === 'admin'} for="offering-service-day"
                  >Service</label
                >
                <EgliseSelect
                  id="offering-service-day"
                  bind:value={serviceDayFilter}
                  menuMode="floating"
                  options={serviceDayOptions}
                />
              </div>
              <div class="field offering-compact-field">
                <label class:sr-only={$activeV2Role === 'admin'} for="offering-category"
                  >Offering type</label
                >
                <EgliseSelect
                  id="offering-category"
                  bind:value={categoryFilter}
                  menuMode="floating"
                  options={categoryOptions}
                />
              </div>
            </div>
          </div>
        </div>
      {/snippet}

      {#if pagedOfferings.length}
        <table class="directory offering-table" class:offering-review-table={!canRecordOfferings}>
          {#if !canRecordOfferings}
            <colgroup>
              <col class="offering-date-column" />
              <col class="offering-service-column" />
              <col class="offering-type-column" />
              <col class="offering-amount-column" />
            </colgroup>
          {/if}
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Service</th>
              <th scope="col">Offering type</th>
              <th scope="col" class="offering-amount-heading">Amount (GH₵)</th>
              {#if canRecordOfferings}
                <th scope="col" class="offering-actions-heading">Actions</th>
              {/if}
            </tr>
          </thead>
          <tbody>
            {#each pagedOfferings as record (record.id)}
              <tr
                class="offering-row"
                class:selected={selectedRecord?.id === record.id}
                onclick={(event) => {
                  if ((event.target as HTMLElement).closest('a, button')) return;

                  const trigger = event.currentTarget.querySelector('button');

                  if (trigger) openDetail(record, trigger);
                }}
              >
                <td data-label="Date">{formatDate(record.date)}</td>
                <th data-label="Service" scope="row">
                  <button
                    class="offering-row-trigger"
                    type="button"
                    onclick={(event) => {
                      event.stopPropagation();
                      openDetail(record, event.currentTarget);
                    }}
                  >
                    {record.serviceName}
                  </button>
                </th>
                <td data-label="Offering type">
                  <span class="offering-type-tag">{offeringCategoryLabel(record.category)}</span>
                </td>
                <td class="offering-amount-cell money-value" data-label="Amount"
                  >{plainMoney(record.amount)}</td
                >
                {#if canRecordOfferings}
                  <td class="offering-actions-cell" data-label="Actions">
                    <a
                      aria-label={`Edit ${record.serviceName} ${offeringCategoryLabel(record.category)}`}
                      class="button secondary compact-button offering-edit-link"
                      href={editOfferingHref(record.id)}
                    >
                      <IconPencil aria-hidden="true" size={15} stroke={1.8} />
                      Edit
                    </a>
                  </td>
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="offering-empty">
          <span class="offering-empty-icon" aria-hidden="true">
            <IconCoins size={24} stroke={1.6} />
          </span>
          <div class="offering-empty-copy">
            <h2>{hasActiveFilters ? 'No matching offerings.' : 'No offerings for this period.'}</h2>
            <p>
              {hasActiveFilters
                ? 'Try clearing your search or filters to see all entries in this period.'
                : canRecordOfferings
                  ? 'Switch to another reporting period or record a new service offering.'
                  : 'Switch to another reporting period to review offerings.'}
            </p>
          </div>
          {#if hasActiveFilters}
            <div class="offering-empty-actions">
              <button class="button secondary" onclick={clearFilters} type="button">
                Clear filters
              </button>
            </div>
          {/if}
        </div>
      {/if}

      {#snippet footer()}
        {#if filteredOfferings.length > PAGE_SIZE}
          <DirectoryPagination
            bind:page={currentPage}
            pageSize={PAGE_SIZE}
            total={filteredOfferings.length}
          />
        {/if}
      {/snippet}
    </RecordsTableFrame>
  </section>

  {#if selectedRecord}
    <dialog
      bind:this={detailDialog}
      aria-labelledby="offering-detail-heading"
      class="offering-detail-dialog"
      oncancel={handleDetailDialogCancel}
      onkeydown={(event) => {
        if (!desktop && event.key === 'Escape') {
          event.preventDefault();
          closeDetail();
        }
      }}
      onclick={handleDetailDialogClick}
      onpointerdown={(event) => {
        detailBackdropPointerDown = event.target === event.currentTarget;
      }}
    >
      <article class="offering-detail-panel">
        <header class="offering-detail-header">
          <div>
            <p class="eyebrow">Offering entry</p>
            <h2 id="offering-detail-heading">{selectedRecord.serviceName}</h2>
          </div>
          <button
            aria-label="Close offering details"
            class="offering-detail-close"
            onclick={closeDetail}
            type="button"
          >
            <IconX aria-hidden="true" size={18} stroke={1.8} />
          </button>
        </header>

        <div class="offering-detail-amount-card">
          <span class="offering-type-tag">{offeringCategoryLabel(selectedRecord.category)}</span>
          <p class="offering-detail-amount money-value">{money(selectedRecord.amount)}</p>
        </div>

        <dl class="offering-detail-list">
          <div>
            <dt>Date</dt>
            <dd>{formatDate(selectedRecord.date)}</dd>
          </div>
          <div>
            <dt>Service day</dt>
            <dd>{serviceDayLabel(selectedRecord.serviceDay)}</dd>
          </div>
          <div>
            <dt>Offering type</dt>
            <dd>{offeringCategoryLabel(selectedRecord.category)}</dd>
          </div>
          <div>
            <dt>Note</dt>
            <dd>{selectedRecord.note || 'No note added.'}</dd>
          </div>
        </dl>

        {#if canRecordOfferings}
          <div class="offering-detail-actions">
            <a class="button secondary" href={editOfferingHref(selectedRecord.id)}>
              <IconPencil aria-hidden="true" size={16} stroke={1.8} />
              Edit offering
            </a>
          </div>
        {/if}
      </article>
    </dialog>
  {/if}
</section>

<style>
  .offering-page {
    display: grid;
    gap: 16px;
    align-content: start;
  }

  .offering-page.records-viewport-page,
  .offering-page.records-viewport-page .offering-register {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }

  .offering-table-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 12px;
    padding: 13px 16px;
    border-bottom: 1px solid #e6e0d2;
    background: var(--surface-raised);
  }

  .offering-toolbar-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 16px;
    flex: 1 1 auto;
    min-width: 0;
  }

  .offering-toolbar-period {
    flex: 0 1 auto;
    min-width: 0;
  }

  .offering-toolbar-selects {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-left: auto;
  }

  .offering-compact-field {
    gap: 0;
    min-width: 176px;
  }

  .offering-compact-field :global(.eglise-select-trigger) {
    min-height: 38px;
    height: 38px;
    padding-top: 6px;
    padding-bottom: 6px;
    font-size: 13.5px;
  }

  .offering-compact-field :global(.eglise-select-listbox li) {
    min-height: 36px;
    padding: 7px 12px;
    font-size: 13.5px;
    white-space: nowrap;
  }

  .offering-kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px;
    margin: 0;
  }

  .offering-kpi-card {
    display: grid;
    gap: 8px;
    align-content: start;
    padding: 18px 20px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }

  .offering-kpi-total {
    border-color: color-mix(in srgb, var(--primary) 28%, var(--border));
    background: color-mix(in srgb, var(--primary) 4%, var(--surface-raised));
  }

  .offering-kpi-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .offering-kpi-card dt {
    margin: 0;
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 600;
  }

  .offering-kpi-share {
    color: var(--text-secondary);
    font-size: 12px;
  }

  .offering-kpi-card dd {
    margin: 0;
    color: var(--text-primary);
    font-size: 24px;
    line-height: 1.15;
  }

  .offering-kpi-total dd {
    color: var(--primary);
    font-size: 26px;
  }

  .offering-kpi-meta {
    color: var(--text-secondary);
    font-size: 12.5px;
    line-height: 1.3;
  }

  .offering-share-track {
    height: 4px;
    margin-top: 2px;
    border-radius: 999px;
    background: #eae4d5;
    overflow: hidden;
  }

  .offering-share-fill {
    display: block;
    height: 100%;
    border-radius: 999px;
  }

  .offering-share-fill.regular {
    background: var(--primary);
  }

  .offering-share-fill.welfare {
    background: var(--info);
  }

  .offering-share-fill.project {
    background: var(--accent-warm);
  }

  .offering-review-toolbar .offering-toolbar-filters {
    align-items: end;
    justify-content: flex-start;
  }

  .offering-review-toolbar .offering-toolbar-period {
    flex: 0 0 100%;
  }

  .offering-search-field {
    flex: 1 1 210px;
    min-width: 0;
  }

  .offering-search-field input {
    width: 100%;
    min-width: 0;
    min-height: 38px;
    font-size: var(--text-sm);
  }

  .offering-review-toolbar label {
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .offering-review-toolbar .offering-toolbar-selects {
    align-items: end;
    margin-left: 0;
  }

  .offering-review-table .offering-date-column {
    width: 19%;
  }

  .offering-review-table .offering-service-column {
    width: 34%;
  }

  .offering-review-table .offering-type-column {
    width: 27%;
  }

  .offering-review-table .offering-amount-column {
    width: 20%;
  }

  .offering-table th[scope='row'] {
    font-weight: 400;
  }

  .offering-table :global(th),
  .offering-table :global(td) {
    padding: 9px 14px;
    vertical-align: middle;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .offering-table :global(tbody th),
  .offering-table :global(tbody td) {
    font-size: var(--text-sm);
  }

  .offering-amount-heading {
    text-align: right;
  }

  .offering-actions-heading,
  .offering-actions-cell {
    width: 1%;
    white-space: nowrap;
    text-align: right;
  }

  .offering-edit-link {
    min-height: 32px;
    padding: 4px 10px;
    font-size: 13px;
  }

  .offering-detail-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 4px;
  }

  .offering-row {
    cursor: pointer;
    transition: background-color 140ms ease;
  }

  .offering-table:not(.offering-review-table) .offering-row:hover,
  .offering-table:not(.offering-review-table) .offering-row.selected {
    background: #f4efe3;
  }

  .offering-review-table .offering-row:hover .offering-row-trigger,
  .offering-review-table .offering-row.selected .offering-row-trigger {
    color: var(--primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .offering-row-trigger {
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

  .offering-review-table .offering-row-trigger {
    font-weight: 400;
  }

  .offering-row-trigger:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .offering-type-tag {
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

  .offering-amount-cell {
    text-align: right;
    white-space: nowrap;
  }

  .offering-detail-dialog {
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

  .offering-detail-dialog::backdrop {
    background: rgb(36 39 31 / 28%);
  }

  .offering-detail-panel {
    display: grid;
    gap: 20px;
    align-content: start;
    height: 100%;
    padding: 24px;
    overflow: auto;
  }

  .offering-detail-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .offering-detail-header h2 {
    margin: 4px 0 0;
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: 400;
    color: var(--text-primary);
  }

  .offering-detail-close {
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

  .offering-detail-close:hover {
    background: var(--surface);
  }

  .offering-detail-amount-card {
    display: grid;
    gap: 8px;
    justify-items: start;
    padding: 16px 18px;
    border: 1px solid color-mix(in srgb, var(--primary) 24%, var(--border));
    border-radius: 12px;
    background: color-mix(in srgb, var(--primary) 4%, var(--surface-raised));
  }

  .offering-detail-amount {
    margin: 0;
    color: var(--primary);
    font-size: 28px;
    line-height: 1.15;
  }

  .offering-detail-list {
    display: grid;
    gap: 14px;
    margin: 0;
  }

  .offering-detail-list div {
    display: grid;
    gap: 4px;
    padding-bottom: 12px;
    border-bottom: 1px solid #ebe5d6;
  }

  .offering-detail-list div:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }

  .offering-detail-list dt {
    margin: 0;
    color: var(--text-secondary);
    font-size: 12.5px;
    font-weight: 600;
  }

  .offering-detail-list dd {
    margin: 0;
    color: var(--text-primary);
    font-size: 15px;
    line-height: 1.45;
  }

  .offering-empty {
    display: grid;
    gap: 14px;
    min-height: 100%;
    align-content: center;
    justify-items: center;
    padding: 48px 24px;
    text-align: center;
    color: var(--text-secondary);
  }

  .offering-empty-icon {
    display: grid;
    width: 48px;
    height: 48px;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--primary) 22%, var(--border));
    border-radius: 50%;
    color: var(--primary);
    background: color-mix(in srgb, var(--primary) 7%, var(--surface-raised));
  }

  .offering-empty-copy {
    display: grid;
    gap: 6px;
    max-width: 30rem;
  }

  .offering-empty h2 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-display);
    font-size: 26px;
    font-weight: 400;
  }

  .offering-empty p {
    margin: 0;
    font-size: 14.5px;
    line-height: 1.45;
  }

  .offering-empty-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    margin-top: 2px;
  }

  @media (max-width: 1120px) {
    .offering-kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 960px) {
    .offering-review-toolbar .offering-toolbar-filters,
    .offering-review-toolbar .offering-toolbar-selects {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
      gap: 12px;
    }

    .offering-search-field,
    .offering-toolbar-period,
    .offering-review-toolbar .offering-toolbar-selects {
      grid-column: 1 / -1;
      max-width: none;
    }

    .offering-review-toolbar .offering-compact-field {
      min-width: 0;
    }

    .offering-review-toolbar :global(.calendar-filter .sr-only) {
      position: static;
      width: auto;
      height: auto;
      margin: 0;
      overflow: visible;
      clip: auto;
      white-space: normal;
    }

    .offering-review-toolbar :global(.calendar-filter.compact .field) {
      gap: 4px;
      min-width: 0;
    }

    .offering-review-toolbar :global(.calendar-filter.compact .eglise-select-trigger),
    .offering-review-toolbar :global(.calendar-filter.compact input),
    .offering-review-toolbar :global(.calendar-filter.compact .period-step-btn),
    .offering-review-toolbar :global(.calendar-filter.compact .date-picker-trigger),
    .offering-review-toolbar .offering-compact-field :global(.eglise-select-trigger),
    .offering-search-field input {
      min-height: 44px;
      height: 44px;
      font-size: 16px;
    }

    .offering-review-toolbar :global(.calendar-filter.compact .date-picker-trigger),
    .offering-review-toolbar :global(.calendar-filter.compact .period-step-btn) {
      min-width: 44px;
      width: 44px;
    }

    .offering-review-toolbar :global(.calendar-filter.compact .current-period-action) {
      min-height: 44px;
    }

    .offering-review-table colgroup {
      display: none;
    }

    .offering-review-table tbody tr {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 16px;
      padding: 16px;
    }

    .offering-review-table tbody th,
    .offering-review-table tbody td {
      display: block;
      width: auto;
      padding: 0;
      border: 0;
      white-space: normal;
    }

    .offering-review-table tbody th::before {
      display: block;
      color: var(--text-secondary);
      content: attr(data-label);
      font-size: 13px;
    }

    .offering-review-table .offering-row-trigger {
      min-height: 44px;
    }

    .offering-review-table .offering-amount-cell {
      text-align: right;
    }
  }

  @media (max-width: 440px) {
    .offering-review-toolbar .offering-toolbar-selects {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 600px) {
    .offering-kpi-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
