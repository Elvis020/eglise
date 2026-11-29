<script lang="ts">
  import type { Readable } from 'svelte/store';
  import { people, addPerson } from '$lib/people';
  import type { Person } from '$lib/domain';
  import InlinePersonForm from './InlinePersonForm.svelte';

  let {
    value = $bindable(''),
    id = 'person-picker',
    label = 'Find a person',
    directory = people,
    oncreate,
    allowCreate = true
  }: {
    value?: string;
    id?: string;
    label?: string;
    directory?: Readable<Person[]>;
    oncreate?: (person: Person) => Promise<string>;
    allowCreate?: boolean;
  } = $props();
  let query = $state('');
  let creating = $state(false);
  const selected = $derived($directory.find((person) => person.id === value));
  const results = $derived(
    $directory
      .filter(
        (person) =>
          person.recordState === 'active' &&
          (person.name.toLowerCase().includes(query.trim().toLowerCase()) ||
            person.phone.replace(/\D/g, '').includes(query.replace(/\D/g, '') || 'no-phone-query'))
      )
      .slice(0, 8)
  );

  async function save(person: Person): Promise<void> {
    if (!$directory.some((record) => record.id === person.id)) {
      value = oncreate ? await oncreate(person) : addPerson(person).id;
    } else {
      value = person.id;
    }

    creating = false;
  }
</script>

<div class="person-picker">
  {#if selected}
    <p><strong>{selected.name}</strong> · {selected.phone}</p>
    <button
      class="button secondary"
      type="button"
      onclick={() => {
        value = '';
        query = '';
      }}>Choose another person</button
    >
  {:else if creating}
    <InlinePersonForm {directory} onsave={save} oncancel={() => (creating = false)} />
  {:else}
    <div class="field">
      <label for={`${id}-search`}>{label}</label>
      <input
        id={`${id}-search`}
        type="search"
        bind:value={query}
        placeholder="Search by name or phone"
      />
    </div>
    {#if query.trim()}
      <div class="person-picker-results">
        {#each results as person}
          <button class="button secondary" type="button" onclick={() => (value = person.id)}
            >{person.name} · {person.phone}</button
          >
        {:else}<p>No people match this search.</p>{/each}
        <p class="help">Showing up to 8 matches. Refine your search if needed.</p>
      </div>
    {/if}
    {#if allowCreate}
      <button class="button secondary" type="button" onclick={() => (creating = true)}
        >Add person</button
      >
    {/if}
  {/if}
</div>
