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
  <p
    class="directory-pagination-summary"
    aria-label={`Showing ${pageSummary(total, currentPage, pageSize)} ${itemLabel}`}
    aria-live="polite"
  >
    {pageSummary(total, currentPage, pageSize)}
  </p>
  {#if totalPages > 1}
    <div class="directory-page-actions">
      <span class="directory-page-status" aria-current="page">
        {currentPage} / {totalPages}
      </span>
      <div class="directory-page-buttons">
        <button
          aria-label={previousLabel}
          class="directory-page-icon-button"
          title={previousLabel}
          type="button"
          disabled={currentPage === 1}
          onclick={() => (page = currentPage - 1)}
        >
          <IconChevronLeft aria-hidden="true" size={16} stroke={1.9} />
        </button>
        <button
          aria-label={nextLabel}
          class="directory-page-icon-button"
          title={nextLabel}
          type="button"
          disabled={currentPage === totalPages}
          onclick={() => (page = currentPage + 1)}
        >
          <IconChevronRight aria-hidden="true" size={16} stroke={1.9} />
        </button>
      </div>
    </div>
  {/if}
</nav>

<style>
  .directory-pagination {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border-top: 1px solid #e6e0d2;
  }

  .directory-pagination-summary {
    margin: 0;
    color: var(--text-secondary);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
  }

  .directory-page-actions {
    display: flex;
    gap: 10px;
    align-items: center;
  }

  .directory-page-status {
    color: var(--text-secondary);
    font-size: 12.5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .directory-page-buttons {
    display: inline-flex;
    gap: 4px;
    align-items: center;
  }

  .directory-page-icon-button {
    display: inline-grid;
    width: 30px;
    height: 30px;
    padding: 0;
    place-items: center;
    border: 1px solid #e2dccd;
    border-radius: 6px;
    color: var(--text-primary);
    background: var(--surface-raised);
    transition:
      background-color 110ms cubic-bezier(0.2, 0, 0, 1),
      border-color 110ms cubic-bezier(0.2, 0, 0, 1);
  }

  .directory-page-icon-button:hover:not(:disabled) {
    border-color: var(--border);
    background: #f3efe4;
  }

  .directory-page-icon-button:disabled {
    opacity: 0.42;
    cursor: not-allowed;
  }

  @media (max-width: 960px) {
    .directory-pagination {
      padding: 10px 8px;
    }

    .directory-page-icon-button {
      width: 44px;
      height: 44px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .directory-page-icon-button {
      transition: none;
    }
  }
</style>
