<script lang="ts">
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconChevronRight from '@tabler/icons-svelte-runes/icons/chevron-right';

  export type BreadcrumbItem = {
    label: string;
    href?: string;
  };

  let { items }: { items: BreadcrumbItem[] } = $props();
  const ancestors = $derived(items.filter((item) => item.href));
</script>

<nav class="breadcrumb" aria-label="Breadcrumb">
  <ol class:breadcrumb-trail={ancestors.length > 1}>
    {#each ancestors as item, index}
      {@const isParent = index === ancestors.length - 1}
      <li class:breadcrumb-ancestor={!isParent} class:breadcrumb-parent={isParent}>
        {#if index > 0}
          <IconChevronRight
            aria-hidden="true"
            class="breadcrumb-separator"
            size={14}
            stroke={1.6}
          />
        {/if}
        <a
          class:breadcrumb-back={ancestors.length === 1}
          class:breadcrumb-parent-link={isParent && ancestors.length > 1}
          href={item.href}
          title={item.label}
        >
          {#if ancestors.length === 1}
            <IconArrowLeft aria-hidden="true" size={16} stroke={1.8} />
          {:else if isParent}
            <IconArrowLeft
              aria-hidden="true"
              class="breadcrumb-mobile-arrow"
              size={16}
              stroke={1.8}
            />
          {/if}
          <span>{item.label}</span>
        </a>
      </li>
    {/each}
  </ol>
</nav>
