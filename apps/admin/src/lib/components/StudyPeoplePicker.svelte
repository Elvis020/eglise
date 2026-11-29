<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { Readable } from 'svelte/store';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconUserPlus from '@tabler/icons-svelte-runes/icons/user-plus';
  import IconUsersGroup from '@tabler/icons-svelte-runes/icons/users-group';

  import { normalisePhone, type Person } from '$lib/domain';
  import { addPerson, people } from '$lib/people';
  import InlinePersonForm from './InlinePersonForm.svelte';

  let {
    selectedIds = $bindable<string[]>([]),
    directory = people,
    disabled = false,
    allowCreate = true,
    oncreate,
    unavailablePersonIds = new Set<string>()
  }: {
    selectedIds?: string[];
    directory?: Readable<Person[]>;
    disabled?: boolean;
    allowCreate?: boolean;
    oncreate?: (person: Person) => Promise<string>;
    unavailablePersonIds?: ReadonlySet<string>;
  } = $props();

  const pageSize = 12;
  let open = $state(false);
  let query = $state('');
  let visibleLimit = $state(pageSize);
  let creating = $state(false);
  let creationError = $state('');
  let root = $state<HTMLDivElement>();
  let trigger = $state<HTMLButtonElement>();
  let search = $state<HTMLInputElement>();
  let returnFocusTo: HTMLButtonElement | undefined;
  let floatingStyle = $state('');
  let compact = $state(false);

  const eligiblePeople = $derived(
    $directory.filter(
      (person) => person.recordState === 'active' && !unavailablePersonIds.has(person.id)
    )
  );
  const filteredPeople = $derived.by(() => {
    const value = query.trim().toLowerCase();
    const phoneQuery = normalisePhone(query);

    return eligiblePeople.filter(
      (person) =>
        !value ||
        person.name.toLowerCase().includes(value) ||
        (phoneQuery && normalisePhone(person.phone).includes(phoneQuery))
    );
  });
  const visiblePeople = $derived(filteredPeople.slice(0, visibleLimit));
  const selectedCount = $derived(selectedIds.length);

  $effect(() => {
    const selection = selectedIds.filter((id) => !unavailablePersonIds.has(id));

    if (selection.length !== selectedIds.length) selectedIds = selection;
  });

  function position(): void {
    if (!open || !trigger) return;

    const bounds = trigger.getBoundingClientRect();
    const navigation = document.querySelector('.mobile-bottom-navigation')?.getBoundingClientRect();
    const topbar = document.querySelector('.mobile-topbar')?.getBoundingClientRect();
    const visualViewport = window.visualViewport;
    const baseTop = visualViewport?.offsetTop ?? 0;
    const viewportTop = topbar?.height ? Math.max(baseTop, topbar.bottom) : baseTop;
    const viewportBottom = visualViewport
      ? visualViewport.offsetTop + visualViewport.height - 8
      : window.innerHeight - 8;
    const viewportLeft = visualViewport?.offsetLeft ?? 0;
    const viewportRight = visualViewport
      ? visualViewport.offsetLeft + visualViewport.width - 8
      : window.innerWidth - 8;
    const visibleBottom = navigation?.height
      ? Math.min(navigation.top, viewportBottom)
      : viewportBottom;
    const width = Math.min(480, Math.max(360, bounds.width), viewportRight - viewportLeft - 8);
    const left = Math.min(Math.max(viewportLeft + 8, bounds.left), viewportRight - width);
    const spaceBelow = visibleBottom - bounds.bottom - 8;
    const spaceAbove = Math.min(bounds.top, visibleBottom) - viewportTop - 16;
    const openUpward = spaceBelow < 260 && spaceAbove > spaceBelow;
    const space = openUpward ? spaceAbove : spaceBelow;

    compact = space < 210 || bounds.top >= visibleBottom || bounds.bottom <= viewportTop;
    const panelHeight = Math.max(
      0,
      Math.min(456, compact ? visibleBottom - viewportTop - 8 : space)
    );
    const top = compact
      ? viewportTop + 8
      : openUpward
        ? bounds.top - panelHeight - 8
        : bounds.bottom + 8;

    floatingStyle = `left: ${left}px; top: ${top}px; width: ${width}px; height: ${panelHeight}px`;
  }

  function openPicker(createPerson = false, focusTarget = trigger): void {
    if (disabled) return;

    open = true;
    creating = createPerson;
    creationError = '';
    returnFocusTo = focusTarget;
    visibleLimit = pageSize;
    void focusMenuField();
  }

  async function focusMenuField(): Promise<void> {
    await tick();
    position();

    const field = creating
      ? root?.querySelector<HTMLElement>(
          '.inline-person button[role="combobox"], .inline-person input'
        )
      : search;

    field?.focus({ preventScroll: true });
  }

  function close(restoreFocus = false): void {
    open = false;
    creating = false;

    if (restoreFocus) void tick().then(() => returnFocusTo?.focus({ preventScroll: true }));
  }

  function toggle(personId: string): void {
    if (unavailablePersonIds.has(personId) && !selectedIds.includes(personId)) return;

    selectedIds = selectedIds.includes(personId)
      ? selectedIds.filter((id) => id !== personId)
      : [...selectedIds, personId];
  }

  function clearSelection(): void {
    selectedIds = [];
  }

  async function savePerson(person: Person): Promise<void> {
    const existing = $directory.find((record) => record.id === person.id);
    const personId = existing
      ? existing.id
      : oncreate
        ? await oncreate(person)
        : addPerson(person).id;

    if (unavailablePersonIds.has(personId)) {
      creationError = 'This person is unavailable for enrollment.';

      return;
    }

    if (!selectedIds.includes(personId)) {
      selectedIds = [...selectedIds, personId];
    }

    creating = false;
    query = '';
    visibleLimit = pageSize;
    await focusMenuField();
  }

  function handleWindowPointerdown(event: PointerEvent): void {
    if (open && event.target instanceof Node && !root?.contains(event.target)) close();
  }

  function handleFocusOut(event: FocusEvent): void {
    if (open && event.relatedTarget instanceof Node && !root?.contains(event.relatedTarget)) {
      close();
    }
  }

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
  }

  function handleDocumentScroll(event: Event): void {
    if (!open || (event.target instanceof Node && root?.contains(event.target))) return;

    const bounds = trigger?.getBoundingClientRect();
    const navigation = document.querySelector('.mobile-bottom-navigation')?.getBoundingClientRect();
    const visibleBottom = navigation?.height ? navigation.top : window.innerHeight;

    if (bounds && (bounds.bottom <= 0 || bounds.top >= visibleBottom)) {
      close();

      return;
    }

    position();
  }

  onMount(() => {
    document.addEventListener('scroll', handleDocumentScroll, true);
    window.visualViewport?.addEventListener('resize', position);
    window.visualViewport?.addEventListener('scroll', position);

    return () => {
      document.removeEventListener('scroll', handleDocumentScroll, true);
      window.visualViewport?.removeEventListener('resize', position);
      window.visualViewport?.removeEventListener('scroll', position);
    };
  });
</script>

<svelte:window
  onpointerdown={handleWindowPointerdown}
  onkeydown={handleWindowKeydown}
  onresize={position}
/>

<div bind:this={root} class="study-people-picker" onfocusout={handleFocusOut}>
  <button
    bind:this={trigger}
    aria-controls="study-people-picker-menu"
    aria-expanded={open}
    aria-haspopup="dialog"
    class="button secondary study-people-trigger"
    {disabled}
    type="button"
    onclick={() => (open ? close() : openPicker())}
  >
    <IconUsersGroup size={18} aria-hidden="true" />
    <span>Add people</span>
    <span aria-hidden={!selectedCount} class="selection-count" class:count-hidden={!selectedCount}
      >{selectedCount}</span
    >
  </button>
  {#if allowCreate}
    <button
      class="button secondary"
      {disabled}
      type="button"
      onclick={(event) => openPicker(true, event.currentTarget)}
    >
      <IconUserPlus size={18} aria-hidden="true" />
      Add new person
    </button>
  {/if}
  {#if open}
    <dialog
      aria-label="Add people to this class"
      class="study-people-menu"
      class:compact
      class:creating
      id="study-people-picker-menu"
      open
      style={floatingStyle}
    >
      {#if creating}
        {#if creationError}<p class="error" role="alert">{creationError}</p>{/if}
        <InlinePersonForm
          {directory}
          {disabled}
          oncancel={() => {
            creating = false;
            void focusMenuField();
          }}
          onsave={savePerson}
        />
      {:else}
        <div class="study-people-menu-header">
          <h3>Select people</h3>
          {#if selectedCount}
            <button class="text-action" type="button" onclick={clearSelection}>Clear</button>
          {/if}
        </div>
        <div class="field">
          <label for="study-people-picker-search">Find people to enroll</label>
          <input
            bind:this={search}
            bind:value={query}
            id="study-people-picker-search"
            placeholder="Search name or phone"
            type="search"
            oninput={() => (visibleLimit = pageSize)}
          />
        </div>
        <div class="study-people-results" role="group" aria-label="People matching search">
          {#each visiblePeople as person (person.id)}
            <label>
              <input
                checked={selectedIds.includes(person.id)}
                type="checkbox"
                onchange={() => toggle(person.id)}
              />
              <span class="study-people-result-copy">
                <strong title={person.name}>{person.name}</strong>
                <small>{person.phone || 'No phone recorded'}</small>
              </span>
            </label>
          {:else}
            <p class="help">No eligible people match this search.</p>
          {/each}
        </div>
        {#if visiblePeople.length < filteredPeople.length}
          <button
            class="text-action show-more"
            type="button"
            onclick={() => (visibleLimit += pageSize)}
            >Show {Math.min(pageSize, filteredPeople.length - visiblePeople.length)} more</button
          >
        {/if}
        <footer class="study-people-menu-footer">
          {#if allowCreate}
            <button
              class="button secondary"
              type="button"
              onclick={() => {
                creationError = '';
                creating = true;
                void focusMenuField();
              }}
            >
              <IconUserPlus size={18} aria-hidden="true" />
              Add person
            </button>
          {/if}
          <button class="button primary" type="button" onclick={() => close(true)}>
            <IconCheck size={18} aria-hidden="true" />
            Done{selectedCount ? ` · ${selectedCount} selected` : ''}
          </button>
        </footer>
      {/if}
    </dialog>
  {/if}
</div>

<style>
  .study-people-picker {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .study-people-trigger {
    min-height: 44px;
  }
  .selection-count {
    display: inline-grid;
    min-width: 32px;
    min-height: 20px;
    place-items: center;
    border-radius: 999px;
    color: white;
    background: var(--primary);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .selection-count.count-hidden {
    visibility: hidden;
  }
  .study-people-menu {
    position: fixed;
    z-index: 40;
    display: flex;
    box-sizing: border-box;
    margin: 0;
    min-width: 0;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    color: var(--text-primary);
    background: var(--surface-raised);
    box-shadow: 0 12px 32px rgb(36 39 31 / 18%);
    overflow: hidden;
  }
  .study-people-menu-header,
  .study-people-menu-footer {
    display: flex;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  .study-people-menu-header h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 20px;
    font-weight: 400;
  }
  .study-people-results {
    display: grid;
    flex: 1 1 auto;
    min-height: 0;
    gap: 2px;
    overflow: auto;
    overscroll-behavior: contain;
    scrollbar-color: var(--accent-warm) var(--surface);
    scrollbar-width: thin;
  }
  .study-people-results::-webkit-scrollbar {
    width: 10px;
  }
  .study-people-results::-webkit-scrollbar-track {
    border-radius: 999px;
    background: var(--surface);
  }
  .study-people-results::-webkit-scrollbar-thumb {
    border: 3px solid var(--surface);
    border-radius: 999px;
    background: var(--accent-warm);
  }
  .study-people-results label {
    display: grid;
    min-height: 52px;
    grid-template-columns: 20px minmax(0, 1fr);
    gap: 10px;
    align-items: center;
    padding: 8px;
    border-radius: 8px;
    cursor: pointer;
  }
  .study-people-results label:hover {
    background: var(--surface);
  }
  .study-people-results input {
    width: 18px;
    height: 18px;
    margin: 0;
  }
  .study-people-result-copy {
    min-width: 0;
  }
  .study-people-result-copy strong,
  .study-people-result-copy small {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .study-people-results small {
    color: var(--text-secondary);
    font-size: 14px;
    font-style: normal;
  }
  .study-people-menu-footer {
    padding-top: 12px;
    border-top: 1px solid var(--border);
  }
  .study-people-menu-footer .button:last-child {
    margin-left: auto;
  }
  .show-more {
    flex: 0 0 auto;
    align-self: start;
  }
  .study-people-menu .text-action {
    min-height: 32px;
    padding: 4px 8px;
    border: 0;
    border-radius: 6px;
    color: var(--primary);
    background: transparent;
  }
  .study-people-menu .text-action:hover {
    text-decoration: underline;
  }
  .study-people-menu.creating,
  .study-people-menu.compact {
    overflow: auto;
  }
  .study-people-menu.compact .study-people-results {
    flex: 0 0 auto;
    max-height: 160px;
  }
  @media (max-width: 960px) {
    .study-people-menu .text-action {
      min-height: 44px;
      min-width: 44px;
    }
  }
  @media (max-width: 480px) {
    .study-people-picker > .button {
      gap: 6px;
      padding-inline: 8px;
      font-size: 14px;
    }
    .selection-count {
      min-width: 28px;
    }
    .study-people-menu {
      padding: 12px;
    }
    .study-people-menu-footer {
      flex-wrap: wrap;
    }
    .study-people-menu-footer .button {
      flex: 1 1 auto;
      justify-content: center;
    }
  }
</style>
