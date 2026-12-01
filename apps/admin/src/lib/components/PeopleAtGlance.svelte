<script lang="ts">
  import type { Person, PersonKind } from '$lib/domain';
  import { summarisePeople } from '$lib/people-summary';

  export type DirectoryKindFilter =
    'all' | 'member' | Extract<PersonKind, 'visitor' | 'first-timer'>;

  let {
    records,
    activeFilter,
    onfilterchange,
    totalLabel = 'Total people',
    includeMembersTab = false
  }: {
    records: Person[];
    activeFilter: DirectoryKindFilter;
    onfilterchange: (filter: DirectoryKindFilter) => void;
    totalLabel?: string;
    includeMembersTab?: boolean;
  } = $props();

  let summary = $derived(summarisePeople(records));
</script>

<section
  aria-label="Directory filters"
  class="directory-summary-filters"
  class:four-tabs={includeMembersTab}
>
  <button
    aria-pressed={activeFilter === 'all'}
    class:active={activeFilter === 'all'}
    class="directory-summary-filter"
    data-summary="directory"
    onclick={() => onfilterchange('all')}
    type="button"
  >
    <span>{totalLabel}</span>
    <strong>{summary.total}</strong>
  </button>

  {#if includeMembersTab}
    <button
      aria-pressed={activeFilter === 'member'}
      class:active={activeFilter === 'member'}
      class="directory-summary-filter"
      data-summary="members"
      onclick={() => onfilterchange('member')}
      type="button"
    >
      <span>Members</span>
      <strong>{summary.members}</strong>
    </button>
  {/if}

  <button
    aria-pressed={activeFilter === 'visitor'}
    class:active={activeFilter === 'visitor'}
    class="directory-summary-filter"
    data-summary="visitors"
    onclick={() => onfilterchange('visitor')}
    type="button"
  >
    <span>Visitors</span>
    <strong>{summary.visitors}</strong>
  </button>

  <button
    aria-pressed={activeFilter === 'first-timer'}
    class:active={activeFilter === 'first-timer'}
    class="directory-summary-filter"
    data-summary="first-timers"
    onclick={() => onfilterchange('first-timer')}
    type="button"
  >
    <span>First-timers</span>
    <strong>{summary.firstTimers}</strong>
  </button>
</section>

<style>
  .directory-summary-filters {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    margin: 0 0 16px;
  }

  .directory-summary-filters.four-tabs {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .directory-summary-filter {
    display: flex;
    min-height: 72px;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    padding: 12px 16px;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text-secondary);
    background: var(--canvas);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .directory-summary-filter:hover,
  .directory-summary-filter:focus-visible {
    border-color: var(--primary);
    color: var(--text-primary);
  }

  .directory-summary-filter:focus-visible {
    outline: 2px solid #6f8b75;
    outline-offset: 2px;
  }

  .directory-summary-filter.active {
    border-color: var(--primary);
    color: var(--text-primary);
    background: var(--surface);
  }

  .directory-summary-filter span {
    font-size: 14px;
    line-height: 1.3;
  }

  .directory-summary-filter strong {
    font: 400 30px/1 var(--font-display);
  }

  @media (max-width: 960px) {
    .directory-summary-filters.four-tabs {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .directory-summary-filter {
      flex-direction: column;
      align-items: flex-start;
      gap: 6px;
      padding: 8px;
    }
  }
</style>
