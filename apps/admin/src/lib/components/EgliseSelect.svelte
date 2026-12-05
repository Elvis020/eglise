<script lang="ts">
  import { onMount, tick } from 'svelte';

  export type EgliseSelectOption = {
    value: string;
    label: string;
  };

  let {
    id,
    value = $bindable(),
    options,
    disabled = false,
    ariaInvalid = false,
    ariaDescribedby,
    ariaLabel,
    menuMode = 'inline',
    onchange
  }: {
    id: string;
    value: string;
    options: EgliseSelectOption[];
    disabled?: boolean;
    ariaInvalid?: boolean;
    ariaDescribedby?: string;
    ariaLabel?: string;
    menuMode?: 'floating' | 'inline';
    onchange?: (value: string) => void;
  } = $props();

  let isOpen = $state(false);
  let activeIndex = $state(0);
  let button: HTMLButtonElement;
  let listbox = $state<HTMLUListElement>();
  let root: HTMLDivElement;
  let floatingMenuStyle = $state('');
  let resolvedLabel = $state<string | undefined>(undefined);

  let listboxId = $derived(`${id}-listbox`);

  function selectedIndex(): number {
    return Math.max(
      0,
      options.findIndex((option) => option.value === value)
    );
  }

  function optionId(index: number): string {
    return `${id}-option-${index}`;
  }

  function resolveListboxLabel(): string | undefined {
    if (ariaLabel) return ariaLabel;

    const labelEl = document.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(id)}"]`);

    return labelEl?.textContent?.trim() || undefined;
  }

  function open(index = selectedIndex()): void {
    if (disabled) return;

    resolvedLabel = resolveListboxLabel();
    activeIndex = index;
    isOpen = true;

    if (menuMode === 'floating') {
      void tick().then(positionFloatingMenu);
    }
  }

  function positionFloatingMenu(): void {
    if (!isOpen || menuMode !== 'floating') return;

    const triggerBounds = button.getBoundingClientRect();
    const menuHeight = Math.min(320, options.length * 48 + 16);
    const navigationBounds = document
      .querySelector('.mobile-bottom-navigation')
      ?.getBoundingClientRect();
    const topbarBounds = document.querySelector('.mobile-topbar')?.getBoundingClientRect();
    const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
    const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
    const visibleTop = topbarBounds?.height ? topbarBounds.bottom + 4 : 8;
    const visibleBottom = navigationBounds?.height ? navigationBounds.top : viewportHeight;
    const spaceBelow = visibleBottom - triggerBounds.bottom - 8;
    const spaceAbove = triggerBounds.top - visibleTop - 4;
    const openUpward = spaceBelow < Math.min(menuHeight, 160) && spaceAbove > spaceBelow;
    const availableHeight = openUpward ? Math.max(0, spaceAbove) : Math.max(80, spaceBelow);
    const top = openUpward ? triggerBounds.top - 4 : triggerBounds.bottom + 4;
    const width = Math.min(triggerBounds.width, viewportWidth - 16);
    const left = Math.max(8, Math.min(triggerBounds.left, viewportWidth - width - 8));

    floatingMenuStyle = [
      `left: ${left}px`,
      `top: ${top}px`,
      `transform: ${openUpward ? 'translateY(-100%)' : 'none'}`,
      `min-width: ${width}px`,
      `max-width: ${viewportWidth - 16}px`,
      `max-height: ${Math.min(menuHeight, availableHeight)}px`
    ].join('; ');
  }

  function close(restoreFocus = false): void {
    isOpen = false;

    if (restoreFocus) {
      void tick().then(() => button.focus());
    }
  }

  function choose(index: number, restoreFocus = true): void {
    value = options[index].value;
    activeIndex = index;
    onchange?.(value);
    close(restoreFocus);
  }

  function moveActive(delta: number): void {
    activeIndex = (activeIndex + delta + options.length) % options.length;
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (disabled) return;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (isOpen) moveActive(1);
        else open(Math.min(selectedIndex() + 1, options.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (isOpen) moveActive(-1);
        else open(Math.max(selectedIndex() - 1, 0));
        break;
      case 'Home':
        event.preventDefault();
        if (!isOpen) open(0);
        else activeIndex = 0;
        break;
      case 'End':
        event.preventDefault();
        if (!isOpen) open(options.length - 1);
        else activeIndex = options.length - 1;
        break;
      case 'Enter':
      case ' ':
        event.preventDefault();
        if (isOpen) choose(activeIndex);
        else open();
        break;
      case 'Escape':
        if (isOpen) {
          event.preventDefault();
          close(true);
        }
        break;
      case 'Tab':
        if (isOpen) choose(activeIndex, false);
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          const prefix = event.key.toLocaleLowerCase();
          const start = isOpen ? activeIndex + 1 : 0;
          const matchIndex = options.findIndex(
            (option, index) => index >= start && option.label.toLocaleLowerCase().startsWith(prefix)
          );
          const wrappedIndex =
            matchIndex !== -1
              ? matchIndex
              : options.findIndex((option) => option.label.toLocaleLowerCase().startsWith(prefix));

          if (wrappedIndex !== -1) {
            event.preventDefault();
            if (isOpen) activeIndex = wrappedIndex;
            else choose(wrappedIndex, false);
          }
        }
        break;
    }
  }

  function handleBlur(): void {
    window.setTimeout(() => {
      if (!button.parentElement?.contains(document.activeElement)) {
        close();
      }
    });
  }

  function handleOptionKeydown(event: KeyboardEvent, index: number): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(index);
    }
  }

  function handleWindowPointerdown(event: PointerEvent): void {
    if (isOpen && event.target instanceof Node && !root.contains(event.target)) {
      close();
    }
  }

  function handleDocumentScroll(event: Event): void {
    if (
      !isOpen ||
      menuMode !== 'floating' ||
      (event.target instanceof Node && listbox?.contains(event.target))
    )
      return;

    const bounds = button.getBoundingClientRect();
    const navigationBounds = document
      .querySelector('.mobile-bottom-navigation')
      ?.getBoundingClientRect();
    const visibleBottom = navigationBounds?.height ? navigationBounds.top : window.innerHeight;

    if (bounds.bottom <= 0 || bounds.top >= visibleBottom) {
      close();

      return;
    }

    positionFloatingMenu();
  }

  onMount(() => {
    document.addEventListener('scroll', handleDocumentScroll, true);

    return () => document.removeEventListener('scroll', handleDocumentScroll, true);
  });
</script>

<svelte:window onpointerdown={handleWindowPointerdown} onresize={positionFloatingMenu} />

<div bind:this={root} class="eglise-select">
  <button
    bind:this={button}
    aria-activedescendant={isOpen ? optionId(activeIndex) : undefined}
    aria-controls={listboxId}
    aria-describedby={ariaDescribedby || undefined}
    aria-expanded={isOpen}
    aria-haspopup="listbox"
    aria-invalid={ariaInvalid || undefined}
    aria-label={ariaLabel}
    class="eglise-select-trigger"
    {disabled}
    {id}
    role="combobox"
    type="button"
    onblur={handleBlur}
    onkeydown={handleKeydown}
    onclick={() => (isOpen ? close() : open())}
  >
    <span>{options[selectedIndex()]?.label}</span>
    <span class="eglise-select-indicator" aria-hidden="true"></span>
  </button>

  {#if isOpen}
    <ul
      bind:this={listbox}
      class="eglise-select-listbox"
      class:eglise-select-listbox-floating={menuMode === 'floating'}
      id={listboxId}
      role="listbox"
      aria-label={resolvedLabel}
      aria-labelledby={resolvedLabel ? undefined : id}
      style={menuMode === 'floating' ? floatingMenuStyle : undefined}
    >
      {#each options as option, index}
        <li
          aria-selected={option.value === value}
          class:active={index === activeIndex}
          class:selected={option.value === value}
          id={optionId(index)}
          role="option"
          tabindex="-1"
          onmousedown={(event) => event.preventDefault()}
          onkeydown={(event) => handleOptionKeydown(event, index)}
          onclick={() => choose(index)}
        >
          {option.label}
        </li>
      {/each}
    </ul>
  {/if}
</div>
