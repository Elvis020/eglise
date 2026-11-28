<script lang="ts">
  import IconChevronLeft from '@tabler/icons-svelte-runes/icons/chevron-left';
  import IconChevronRight from '@tabler/icons-svelte-runes/icons/chevron-right';

  import { clampPage, pageCount, pageSummary } from '$lib/directory';

  let {
    page = $bindable(),
    pageSize,
    total,
    label = 'Directory pagination',
    previousLabel = 'Previous',
    nextLabel = 'Next',
    itemLabel = 'records'
  }: {
    page: number;
    pageSize: number;
    total: number;
    label?: string;
    previousLabel?: string;
    nextLabel?: string;
    itemLabel?: string;
  } = $props();

  let totalPages = $derived(pageCount(total, pageSize));
  let currentPage = $derived(clampPage(page, total, pageSize));
</script>

<nav class="directory-pagination" class:has-pages={totalPages > 1} aria-label={label}>
  <p class="directory-pagination-summary" aria-live="polite">
    Showing {pageSummary(total, currentPage, pageSize)}
    {itemLabel}
  </p>
  {#if totalPages > 1}
    <div class="directory-page-actions">
      <button
        aria-label={previousLabel}
        class="button secondary compact-button"
        type="button"
        disabled={currentPage === 1}
        onclick={() => (page = currentPage - 1)}
      >
        <IconChevronLeft
          aria-hidden="true"
          class="directory-page-action-icon"
          size={18}
          stroke={2}
        />
        <span class="directory-page-action-label">{previousLabel}</span>
      </button>
      <span class="directory-page-status" aria-current="page">
        Page {currentPage} of {totalPages}
      </span>
      <button
        aria-label={nextLabel}
        class="button secondary compact-button"
        type="button"
        disabled={currentPage === totalPages}
        onclick={() => (page = currentPage + 1)}
      >
        <span class="directory-page-action-label">{nextLabel}</span>
        <IconChevronRight
          aria-hidden="true"
          class="directory-page-action-icon"
          size={18}
          stroke={2}
        />
      </button>
    </div>
  {/if}
</nav>

<style>
  .directory-pagination {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }

  .directory-pagination-summary {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }

  .directory-page-actions {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .directory-page-status {
    color: var(--text-secondary);
    font-size: 14px;
    white-space: nowrap;
  }

  .directory-page-actions :global(.directory-page-action-icon) {
    display: none;
  }

  @media (max-width: 960px) {
    .directory-pagination {
      display: grid;
      width: 100%;
      box-sizing: border-box;
      grid-template-columns: 44px minmax(0, 1fr) 44px;
      gap: 2px 8px;
      padding: 8px;
    }

    .directory-pagination-summary {
      grid-column: 2;
      grid-row: 2;
      min-width: 0;
      font-size: 13px;
      text-align: center;
    }

    .directory-pagination:not(.has-pages) .directory-pagination-summary {
      grid-column: 1 / -1;
      grid-row: 1;
    }

    .directory-page-actions {
      display: contents;
    }

    .directory-page-actions :global(.compact-button) {
      display: grid;
      width: 44px;
      min-width: 44px;
      height: 44px;
      min-height: 44px;
      padding: 0;
      place-items: center;
    }

    .directory-page-actions :global(.compact-button):first-child {
      grid-column: 1;
      grid-row: 1 / span 2;
    }

    .directory-page-actions :global(.compact-button):last-child {
      grid-column: 3;
      grid-row: 1 / span 2;
    }

    .directory-page-action-label {
      display: none;
    }

    .directory-page-actions :global(.directory-page-action-icon) {
      display: block;
    }

    .directory-page-status {
      grid-column: 2;
      grid-row: 1;
      min-width: 0;
      color: var(--text-primary);
      font-size: 13px;
      font-weight: 600;
      line-height: 1.25;
      text-align: center;
      white-space: nowrap;
    }
  }
</style>
