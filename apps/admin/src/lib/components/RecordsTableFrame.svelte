<script lang="ts">
  import type { Snippet } from 'svelte';

  let {
    children,
    compact = false,
    scrollLabel,
    scrollKey,
    toolbar,
    footer
  }: {
    children?: Snippet;
    compact?: boolean;
    scrollLabel?: string;
    scrollKey?: string;
    toolbar?: Snippet;
    footer?: Snippet;
  } = $props();

  let scrollBody = $state<HTMLDivElement>();
  let isScrollable = $state(false);

  $effect(() => {
    if (scrollKey !== undefined && scrollBody) scrollBody.scrollTop = 0;
  });

  $effect(() => {
    if (!scrollBody) {
      isScrollable = false;

      return;
    }

    const element = scrollBody;
    const measure = () => {
      isScrollable =
        element.scrollHeight > element.clientHeight + 1 ||
        element.scrollWidth > element.clientWidth + 1;
    };

    measure();
    const observer = new ResizeObserver(measure);

    observer.observe(element);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  });
</script>

<section class="records-table-frame" class:compact class:contained={Boolean(scrollLabel)}>
  {@render toolbar?.()}
  {#if scrollLabel}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      bind:this={scrollBody}
      class="records-table-scroll"
      role="region"
      aria-label={scrollLabel}
      tabindex={isScrollable ? 0 : undefined}
    >
      {@render children?.()}
    </div>
  {:else}
    {@render children?.()}
  {/if}
  {@render footer?.()}
</section>

<style>
  .records-table-frame {
    min-width: 0;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }

  .records-table-frame :global(.responsive-table) {
    margin: 0;
  }

  .records-table-frame :global(.responsive-table thead) {
    background: var(--surface);
  }

  .records-table-frame :global(.responsive-table th),
  .records-table-frame :global(.responsive-table td) {
    padding: 14px 16px;
  }

  .records-table-frame :global(.responsive-table tbody tr:last-child th),
  .records-table-frame :global(.responsive-table tbody tr:last-child td) {
    border-bottom: 0;
  }

  .compact :global(.responsive-table th),
  .compact :global(.responsive-table td) {
    padding: 8px 12px;
    vertical-align: middle;
  }

  .records-table-frame :global(.records-table-pagination) {
    width: 100%;
    box-sizing: border-box;
    margin: 0;
    padding: 12px 16px;
    border-top: 1px solid var(--border);
  }

  .records-table-frame :global(.records-table-pagination .directory-pagination) {
    border-top: 0;
  }

  @media (min-width: 961px) {
    .records-table-frame :global(.records-table-pagination .directory-pagination) {
      padding-top: 0;
    }
  }

  @media (min-width: 961px) and (min-height: 720px) {
    .contained {
      display: flex;
      align-self: start;
      width: 100%;
      height: fit-content;
      max-height: 100%;
      min-height: 0;
      flex: 0 1 auto;
      flex-direction: column;
      overflow: hidden;
    }

    .contained > :global(:not(.records-table-scroll)) {
      flex: none;
    }

    .records-table-scroll {
      flex: 0 1 auto;
      min-height: 0;
      overflow: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
      scrollbar-color: #c8c0ad transparent;
    }

    .records-table-scroll::-webkit-scrollbar {
      width: 8px;
      height: 8px;
    }

    .records-table-scroll::-webkit-scrollbar-track {
      background: transparent;
    }

    .records-table-scroll::-webkit-scrollbar-thumb {
      border: 2px solid transparent;
      border-radius: 999px;
      background: #c8c0ad;
      background-clip: padding-box;
    }

    .records-table-scroll::-webkit-scrollbar-thumb:hover {
      background: #9e9684;
      background-clip: padding-box;
    }

    .records-table-scroll:focus-visible {
      outline: 2px solid var(--info);
      outline-offset: -2px;
    }

    .records-table-scroll :global(:is(.responsive-table, .directory)) {
      border-collapse: separate;
      border-spacing: 0;
    }

    .records-table-scroll :global(:is(.responsive-table, .directory) thead th) {
      position: sticky;
      z-index: 3;
      top: 0;
      background: #f4efe3;
      border-bottom: 1px solid #e2dccd;
    }
  }

  @media (max-width: 960px) {
    .records-table-frame {
      border-right: 0;
      border-left: 0;
      border-radius: 0;
    }

    .records-table-frame :global(.responsive-table tr:last-child) {
      border-bottom: 0;
    }

    .records-table-frame :global(.responsive-table td),
    .records-table-frame :global(.responsive-table tbody th) {
      padding: 6px 16px;
    }

    .records-table-frame :global(.records-table-pagination) {
      padding: 0;
    }
  }
</style>
