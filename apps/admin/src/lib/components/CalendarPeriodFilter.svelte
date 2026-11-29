<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { tick } from 'svelte';
  import { calendarBounds, calendarSelection, movePeriod, todayIso } from '$lib/calendar-period';
  import EgliseSelect, { type EgliseSelectOption } from './EgliseSelect.svelte';
  import EgliseDatePicker from './EgliseDatePicker.svelte';

  const periodOptions: EgliseSelectOption[] = [
    { value: 'week', label: 'Calendar week' },
    { value: 'month', label: 'Calendar month' },
    { value: 'year', label: 'Calendar year' }
  ];

  let { resetPage = false }: { resetPage?: boolean } = $props();

  const selection = $derived(calendarSelection(page.url.searchParams));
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

<div class="calendar-filter" role="group" aria-label="Calendar period">
  <div class="field">
    <label for="calendar-period">Reporting period</label>
    <EgliseSelect
      id="calendar-period"
      value={selection.period}
      options={periodOptions}
      menuMode="floating"
      onchange={(period) => void select(period, selection.anchor)}
    />
  </div>
  <div class="field">
    <label for="calendar-anchor">Date within period</label>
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
      class="button secondary"
      type="button"
      aria-label="Previous period"
      onclick={() =>
        void select(selection.period, movePeriod(selection.period, selection.anchor, -1))}
      >Previous</button
    >
    <button
      bind:this={nextPeriodButton}
      class="button secondary"
      type="button"
      aria-label="Next period"
      onclick={() =>
        void select(selection.period, movePeriod(selection.period, selection.anchor, 1))}
      >Next</button
    >
    <button
      class="current-period-action"
      class:current-period-hidden={!showReturnToCurrentPeriod}
      type="button"
      onclick={() => void select(selection.period, today, true)}
      >{returnToCurrentPeriodLabel}</button
    >
  </div>
  <p class="muted">
    {bounds.label}<br />Weeks start Monday.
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
