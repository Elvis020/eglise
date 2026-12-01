<script lang="ts">
  import type { Readable } from 'svelte/store';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import {
    createPerson,
    validatePersonDetails,
    type Person,
    type PersonDetailsErrors,
    type PersonKind
  } from '$lib/domain';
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
  let fullName = $state('');
  let phone = $state('');
  let neighbourhood = $state('');
  let errors = $state<PersonDetailsErrors>({});
  let saveError = $state('');
  let saving = $state(false);

  const showQuickAdd = $derived(mode === 'first-timers' || creating);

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

  function resetQuickAdd(): void {
    fullName = '';
    phone = '';
    neighbourhood = '';
    errors = {};
    saveError = '';
  }

  async function submitQuickAdd(): Promise<void> {
    if (saving) return;

    const kind: PersonKind = mode === 'first-timers' ? 'first-timer' : 'visitor';

    errors = validatePersonDetails({ name: fullName, kind, phone, neighbourhood });
    saveError = '';

    if (Object.keys(errors).length) return;

    saving = true;

    try {
      const person = createPerson(fullName.trim(), phone.trim(), neighbourhood.trim(), kind);

      const id = oncreate ? await oncreate(person) : addPerson(person).id;

      addExisting(id);
      resetQuickAdd();
      if (mode === 'members') creating = false;
    } catch (caught) {
      saveError = caught instanceof Error ? caught.message : 'Unable to save person.';
    } finally {
      saving = false;
    }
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

  {#if !showQuickAdd}
    <div class="picker-controls">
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
        onclick={() => {
          resetQuickAdd();
          creating = true;
        }}
        type="button"
      >
        <IconPlus aria-hidden="true" size={15} stroke={1.8} />
        New person
      </button>
    </div>
  {:else}
    <div class="quick-add-grid">
      <div class="field">
        <label for={`${idPrefix}-name`}>Full name</label>
        <input
          aria-invalid={Boolean(errors.name)}
          disabled={saving}
          id={`${idPrefix}-name`}
          type="text"
          bind:value={fullName}
          placeholder="e.g. Kwame Boateng"
        />
        {#if errors.name}
          <p class="quick-error" role="alert">{errors.name}</p>
        {/if}
      </div>

      <div class="field">
        <label for={`${idPrefix}-phone`}>Phone number</label>
        <input
          aria-invalid={Boolean(errors.phone)}
          disabled={saving}
          id={`${idPrefix}-phone`}
          type="tel"
          bind:value={phone}
          placeholder="e.g. +233 24 000 0000"
        />
        {#if errors.phone}
          <p class="quick-error" role="alert">{errors.phone}</p>
        {/if}
      </div>

      <div class="field">
        <label for={`${idPrefix}-neighbourhood`}>Neighbourhood (optional)</label>
        <input
          disabled={saving}
          id={`${idPrefix}-neighbourhood`}
          type="text"
          bind:value={neighbourhood}
          placeholder="e.g. East Legon"
        />
      </div>
    </div>

    {#if saveError}
      <p class="quick-error" role="alert">{saveError}</p>
    {/if}

    <div class="quick-add-actions">
      {#if mode === 'members'}
        <button
          class="button secondary compact-button"
          disabled={saving}
          onclick={() => {
            resetQuickAdd();
            creating = false;
          }}
          type="button"
        >
          <IconX aria-hidden="true" size={15} stroke={1.8} />
          Back to search
        </button>
      {/if}
      <button
        class="button secondary compact-button"
        disabled={saving}
        onclick={() => void submitQuickAdd()}
        type="button"
      >
        <IconPlus aria-hidden="true" size={15} stroke={1.8} />
        {mode === 'first-timers' ? 'Add first-timer' : 'Add person'}
      </button>
    </div>
  {/if}
</div>

<style>
  .v2-attendee-picker {
    display: grid;
    gap: 12px;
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
    flex: 1 1 260px;
    min-width: 0;
  }

  .picker-search-wrap input {
    width: 100%;
    min-height: 40px;
    padding: 8px 11px;
    border: 2px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--surface-raised);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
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

  .quick-add-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }

  .quick-add-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }

  .quick-error {
    margin: 2px 0 0;
    font-size: 12.5px;
    color: var(--danger);
  }

  @media (max-width: 720px) {
    .quick-add-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
