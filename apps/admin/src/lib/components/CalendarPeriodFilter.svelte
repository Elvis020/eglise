<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import IconChevronLeft from '@tabler/icons-svelte-runes/icons/chevron-left';
  import IconChevronRight from '@tabler/icons-svelte-runes/icons/chevron-right';
  import {
    calendarBounds,
    calendarSelection,
    movePeriod,
    todayIso,
    type CalendarPeriod
  } from '$lib/calendar-period';
  import EgliseSelect, { type EgliseSelectOption } from './EgliseSelect.svelte';
  import EgliseDatePicker from './EgliseDatePicker.svelte';

  const periodOptions: EgliseSelectOption[] = [
    { value: 'week', label: 'Calendar week' },
    { value: 'month', label: 'Calendar month' },
    { value: 'year', label: 'Calendar year' }
  ];

  let {
    compact = false,
    resetPage = false,
    defaultPeriod = 'month',
    defaultAnchor
  }: {
    compact?: boolean;
    resetPage?: boolean;
    defaultPeriod?: CalendarPeriod;
    defaultAnchor?: string;
  } = $props();

  const selection = $derived(
    calendarSelection(page.url.searchParams, defaultPeriod, defaultAnchor)
  );
  const bounds = $derived(calendarBounds(selection.period, selection.anchor));
  const today = $derived(todayIso());
  const showReturnToCurrentPeriod = $derived(selection.anchor !== today);
  const returnToCurrentPeriodLabel = $derived(
    today >= bounds.start && today <= bounds.end ? 'Today' : `This ${selection.period}`
  );
  let anchor = $state(todayIso());
  let nextPeriodButton = $state<HTMLButtonElement>();

  $effect(() => {
    anchor = selection.anchor;
  });

  async function select(period: string, date: string, returnFocus = false): Promise<void> {
    const url = new URL(page.url);

    url.searchParams.set('period', period);
    url.searchParams.set('date', date);
    if (resetPage && (period !== selection.period || date !== selection.anchor)) {
      url.searchParams.delete('page');
    }
    await goto(`${url.pathname}${url.search}${url.hash}`, { noScroll: true, keepFocus: true });

    if (returnFocus) {
      await tick();
      nextPeriodButton?.focus();
    }
  }
</script>

<div class:compact class="calendar-filter" role="group" aria-label="Calendar period">
  <div class="field">
    <label class:sr-only={compact} for="calendar-period">Reporting period</label>
    <EgliseSelect
      id="calendar-period"
      value={selection.period}
      options={periodOptions}
      menuMode="floating"
      onchange={(period) => void select(period, selection.anchor)}
    />
  </div>
  <div class="field">
    <label class:sr-only={compact} for="calendar-anchor">Date within period</label>
    <EgliseDatePicker
      id="calendar-anchor"
      bind:value={anchor}
      allowFuture
      autocomplete="off"
      onchange={(date) => {
        if (date) void select(selection.period, date);
      }}
    />
  </div>
  <div class="period-step-actions">
    <button
      class="button secondary period-step-btn"
      type="button"
      aria-label="Previous period"
      onclick={() =>
        void select(selection.period, movePeriod(selection.period, selection.anchor, -1))}
    >
      {#if compact}
        <IconChevronLeft aria-hidden="true" size={16} stroke={1.9} />
      {:else}
        Previous
      {/if}
    </button>
    <button
      bind:this={nextPeriodButton}
      class="button secondary period-step-btn"
      type="button"
      aria-label="Next period"
      onclick={() =>
        void select(selection.period, movePeriod(selection.period, selection.anchor, 1))}
    >
      {#if compact}
        <IconChevronRight aria-hidden="true" size={16} stroke={1.9} />
      {:else}
        Next
      {/if}
    </button>
    {#if !compact || showReturnToCurrentPeriod}
      <button
        class="current-period-action"
        class:current-period-hidden={!showReturnToCurrentPeriod}
        type="button"
        onclick={() => void select(selection.period, today, true)}
        >{returnToCurrentPeriodLabel}</button
      >
    {/if}
  </div>
  <p class="muted period-bounds-label">
    {#if compact}
      {bounds.label}
    {:else}
      {bounds.label}<br />Weeks start Monday.
    {/if}
  </p>
</div>

<style>
  .period-step-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .current-period-action {
    min-height: 44px;
    padding: 8px 4px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--primary);
    font: inherit;
    font-weight: 650;
    text-decoration: none;
    white-space: nowrap;
  }

  .current-period-hidden {
    display: none;
  }

  @media (min-width: 961px) {
    .current-period-action {
      inline-size: 100px;
    }

    .current-period-hidden {
      display: block;
      visibility: hidden;
    }
  }

  .current-period-action:hover {
    color: var(--primary-hover);
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .current-period-action:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 2px;
    text-decoration: underline;
    text-underline-offset: 3px;
  }

  .calendar-filter.compact {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 0;
  }

  .calendar-filter.compact .field {
    gap: 0;
  }

  .calendar-filter.compact .field:first-child {
    min-width: 176px;
  }

  .calendar-filter.compact :global(.eglise-select-trigger),
  .calendar-filter.compact :global(input) {
    min-height: 38px;
    height: 38px;
    padding-top: 6px;
    padding-bottom: 6px;
    font-size: 13.5px;
  }

  .calendar-filter.compact :global(.eglise-select-listbox li) {
    min-height: 36px;
    padding: 7px 12px;
    font-size: 13.5px;
    white-space: nowrap;
  }

  .calendar-filter.compact :global(.date-picker-trigger) {
    min-width: 34px;
    min-height: 34px;
  }

  .calendar-filter.compact .period-step-actions {
    gap: 4px;
  }

  .calendar-filter.compact .period-step-btn {
    width: 36px;
    min-width: 36px;
    min-height: 36px;
    height: 36px;
    padding: 0;
    justify-content: center;
  }

  .calendar-filter.compact .current-period-action {
    inline-size: auto;
    min-height: 36px;
    padding: 4px 8px;
    font-size: 13px;
  }

  .calendar-filter.compact .period-bounds-label {
    margin: 0 0 0 4px;
    font-size: 12.5px;
    white-space: nowrap;
  }

  @media (max-width: 960px) {
    .period-step-actions {
      align-items: stretch;
    }

    .period-step-actions .button {
      flex: 1 1 auto;
      justify-content: center;
    }
  }
</style>
