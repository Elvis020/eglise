<script lang="ts">
  import type { Readable } from 'svelte/store';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import InlinePersonForm from '$lib/components/InlinePersonForm.svelte';
  import type { Person } from '$lib/domain';
  import { addPerson, people as fallbackPeople } from '$lib/people';

  let {
    selectedIds = $bindable<string[]>([]),
    directory = fallbackPeople,
    oncreate,
    mode = 'members',
    idPrefix = 'att-picker',
    emptyLabel = 'No attendee names added yet.'
  }: {
    selectedIds?: string[];
    directory?: Readable<Person[]>;
    oncreate?: (person: Person) => Promise<string>;
    mode?: 'members' | 'first-timers';
    idPrefix?: string;
    emptyLabel?: string;
  } = $props();

  let query = $state('');
  let creating = $state(false);

  const activeDirectory = $derived($directory.filter((person) => person.recordState === 'active'));

  const selectedPeople = $derived(
    selectedIds
      .map((id) => activeDirectory.find((person) => person.id === id))
      .filter((person): person is Person => Boolean(person))
  );

  const searchResults = $derived.by(() => {
    const trimmed = query.trim().toLocaleLowerCase();

    if (!trimmed) return [];

    const digits = trimmed.replace(/\D/g, '');

    return activeDirectory
      .filter((person) => {
        if (selectedIds.includes(person.id)) return false;
        if (person.name.toLocaleLowerCase().includes(trimmed)) return true;

        return Boolean(digits && person.phone.replace(/\D/g, '').includes(digits));
      })
      .slice(0, 6);
  });

  function addExisting(id: string): void {
    if (!selectedIds.includes(id)) {
      selectedIds = [...selectedIds, id];
    }

    query = '';
  }

  function removeSelected(id: string): void {
    selectedIds = selectedIds.filter((item) => item !== id);
  }

  async function handleCreated(person: Person): Promise<void> {
    const id = $directory.some((item) => item.id === person.id)
      ? person.id
      : oncreate
        ? await oncreate(person)
        : addPerson(person).id;

    addExisting(id);
    creating = false;
  }
</script>

<div class="v2-attendee-picker">
  {#if selectedPeople.length}
    <ul class="selected-attendee-chips" aria-label="Selected attendees">
      {#each selectedPeople as person (person.id)}
        <li class="selected-attendee-chip">
          <span>{person.name}</span>
          <button
            aria-label={`Remove ${person.name}`}
            class="chip-remove"
            onclick={() => removeSelected(person.id)}
            type="button"
          >
            <IconX aria-hidden="true" size={13} stroke={2} />
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="picker-empty">{emptyLabel}</p>
  {/if}

  {#if creating}
    <div class="inline-person-box">
      <InlinePersonForm
        defaultKind={mode === 'first-timers' ? 'first-timer' : 'visitor'}
        {directory}
        {idPrefix}
        oncancel={() => (creating = false)}
        onsave={handleCreated}
        submitLabel={mode === 'first-timers' ? 'Add first-timer' : 'Add person'}
      />
    </div>
  {:else}
    <div class="picker-controls">
      {#if mode === 'members'}
        <div class="picker-search-wrap">
          <label class="sr-only" for={`${idPrefix}-search`}>Search recorded members</label>
          <input
            id={`${idPrefix}-search`}
            type="search"
            bind:value={query}
            placeholder="Search recorded members by name or phone"
          />
          {#if query.trim()}
            <div class="picker-results" role="region" aria-label="Matching members">
              {#each searchResults as person (person.id)}
                <button
                  class="picker-result-item"
                  onclick={() => addExisting(person.id)}
                  type="button"
                >
                  <span>{person.name}</span>
                  <small>{person.phone}</small>
                </button>
              {:else}
                <p class="picker-empty">No matching recorded members found.</p>
              {/each}
            </div>
          {/if}
        </div>
        <button
          class="button secondary compact-button"
          onclick={() => (creating = true)}
          type="button"
        >
          <IconPlus aria-hidden="true" size={15} stroke={1.8} />
          New person
        </button>
      {:else}
        <button
          class="button secondary compact-button"
          onclick={() => (creating = true)}
          type="button"
        >
          <IconPlus aria-hidden="true" size={15} stroke={1.8} />
          Add first-timer as new member
        </button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .v2-attendee-picker {
    display: grid;
    gap: 8px;
  }

  .selected-attendee-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .selected-attendee-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
    padding: 3px 8px 3px 10px;
    border: 1px solid #c6d4c0;
    border-radius: 999px;
    background: #eef4ec;
    color: var(--primary);
    font-size: 13px;
    font-weight: 500;
  }

  .chip-remove {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 18px;
    height: 18px;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .chip-remove:hover {
    background: rgba(49, 84, 59, 0.14);
  }

  .picker-empty {
    margin: 0;
    color: var(--text-secondary);
    font-size: 13px;
  }

  .picker-controls {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: center;
  }

  .picker-search-wrap {
    position: relative;
    flex: 1 1 220px;
    min-width: 0;
  }

  .picker-results {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    right: 0;
    z-index: 30;
    display: grid;
    gap: 4px;
    max-height: 240px;
    overflow-y: auto;
    padding: 6px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface-raised);
    box-shadow: 0 10px 24px rgba(36, 39, 31, 0.14);
  }

  .picker-result-item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 36px;
    padding: 6px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--text-primary);
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }

  .picker-result-item:hover {
    background: var(--surface);
  }

  .picker-result-item small {
    color: var(--text-secondary);
    font-size: 12px;
  }

  .inline-person-box {
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
  }
</style>
