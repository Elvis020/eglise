<script lang="ts">
  import { page } from '$app/state';

  import IconFileImport from '@tabler/icons-svelte-runes/icons/file-import';
  import IconUserPlus from '@tabler/icons-svelte-runes/icons/user-plus';

  import { personKindLabels, type Person } from '$lib/domain';
  import { clampPage, DIRECTORY_PAGE_SIZE, pageItems } from '$lib/directory';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import PeopleAtGlance, { type DirectoryKindFilter } from '$lib/components/PeopleAtGlance.svelte';
  import PersonAvatar from '$lib/components/PersonAvatar.svelte';
  import { usePeopleWorkspace } from '$lib/people-workspace';

  let query = '';
  let directoryFilter = 'all';
  let kindFilter: DirectoryKindFilter;
  let currentPage = 1;

  let peopleAccess: typeof page.data.peopleAccess;
  const peopleWorkspace = usePeopleWorkspace();
  const { error, people, ready } = peopleWorkspace;

  const membershipOptions: EgliseSelectOption[] = [
    { value: 'all', label: 'All people' },
    { value: 'true', label: 'Members' },
    { value: 'visitor', label: 'Visitors' },
    { value: 'first-timer', label: 'First-timers' },
    { value: 'false', label: 'Not members' }
  ];

  function matches(person: Person, searchQuery: string, filter: string): boolean {
    const searchable = `${person.name} ${person.phone} ${person.neighbourhood}`.toLowerCase();
    const filterMatches =
      filter === 'all' ||
      (filter === 'true' || filter === 'false'
        ? String(person.membership.recognised) === filter
        : person.kind === filter);

    return filterMatches && searchable.includes(searchQuery.trim().toLowerCase());
  }

  $: activePeople = $people.filter((person) => person.recordState === 'active');
  $: peopleAccess = page.data.peopleAccess;
  $: kindFilter =
    directoryFilter === 'true'
      ? 'member'
      : directoryFilter === 'visitor' || directoryFilter === 'first-timer'
        ? directoryFilter
        : 'all';
  $: filteredPeople = activePeople.filter((person) => matches(person, query, directoryFilter));
  $: currentPage = clampPage(currentPage, filteredPeople.length, DIRECTORY_PAGE_SIZE);
  $: pagedPeople = pageItems(filteredPeople, currentPage, DIRECTORY_PAGE_SIZE);

  function resetPage(): void {
    currentPage = 1;
  }

  function setKindFilter(nextKind: DirectoryKindFilter): void {
    directoryFilter = nextKind === 'member' ? 'true' : nextKind;
    resetPage();
  }

  function clearFilters(): void {
    query = '';
    directoryFilter = 'all';
    resetPage();
  }

  $: filtersApplied = Boolean(query.trim()) || directoryFilter !== 'all';
</script>

<svelte:head><title>Membership | Eglise</title></svelte:head>

{#if !$ready && !$error}
  <PageSkeleton routeId="/home-v2" canEditPeople={Boolean(peopleAccess?.canEdit)} />
{:else}
  <section class="page directory-page">
    <header class="page-head">
      <div>
        <p class="eyebrow">People</p>
        <h1 tabindex="-1">People directory</h1>
        <p class="page-intro">Manage people and membership records.</p>
      </div>
      {#if peopleAccess?.canEdit}
        <a class="button primary" href="/people/add">
          <IconUserPlus aria-hidden="true" size={18} stroke={1.8} />
          Add person
        </a>
      {/if}
    </header>

    {#if $error}
      <div class="notice" role="alert">
        <p>{$error}</p>
        <button
          class="button secondary"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}
          type="button"
        >
          Retry
        </button>
      </div>
    {/if}

    {#if peopleAccess?.storage === 'prototype'}
      <p class="notice" role="status">
        This prototype directory uses local pilot data. Changes are not shared with other staff.
      </p>
    {/if}

    {#if $ready}
      <PeopleAtGlance
        records={activePeople}
        activeFilter={kindFilter}
        onfilterchange={setKindFilter}
        totalLabel="Total Members"
        includeMembersTab={true}
      />

      <div class="panel">
        {#if filtersApplied}
          <div class="directory-filter-state">
            <p>Filters are applied to this directory.</p>
            <button class="button secondary compact-button" onclick={clearFilters} type="button">
              Clear filters
            </button>
          </div>
        {/if}
        <div class="controls">
          <div class="field">
            <label for="directory-search">Search people</label>
            <input
              id="directory-search"
              type="search"
              bind:value={query}
              oninput={resetPage}
              placeholder="Name, phone, or neighbourhood"
            />
          </div>
          <div class="field membership-field">
            <label for="membership-filter">Membership</label>
            <EgliseSelect
              id="membership-filter"
              bind:value={directoryFilter}
              onchange={resetPage}
              options={membershipOptions}
            />
          </div>
        </div>

        {#if filteredPeople.length}
          <div class="table-wrap">
            <table class="directory people-directory">
              <colgroup>
                <col class="person-column" />
                <col class="phone-column" />
                <col class="neighbourhood-column" />
                <col class="membership-column" />
              </colgroup>
              <thead
                ><tr
                  ><th scope="col">Person</th><th scope="col">Phone</th><th scope="col"
                    >Neighbourhood</th
                  ><th scope="col">Membership</th></tr
                ></thead
              >
              <tbody>
                {#each pagedPeople as person}
                  <tr class="person-row">
                    <td data-label="Person">
                      <a
                        class="person-identity"
                        aria-label={`Open ${person.name}`}
                        href={`/home-v2/people/${encodeURIComponent(person.id)}`}
                      >
                        <PersonAvatar />
                        <span class="person-copy">
                          <span class="person-name">{person.name}</span>
                          {#if person.kind !== 'person'}
                            <span class="person-kind">{personKindLabels[person.kind]}</span>
                          {/if}
                        </span>
                      </a>
                    </td>
                    <td class="directory-metadata" data-label="Phone"
                      >{person.phone || 'Not provided'}</td
                    >
                    <td class="directory-metadata" data-label="Neighbourhood"
                      >{person.neighbourhood || 'Not provided'}</td
                    >
                    <td data-label="Membership">
                      <span class="membership-label">
                        {person.membership.recognised ? 'Member' : 'Not a member'}
                      </span>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
          <DirectoryPagination
            bind:page={currentPage}
            pageSize={DIRECTORY_PAGE_SIZE}
            total={filteredPeople.length}
          />
        {:else}
          <p class="empty">
            No people match this search. Try another term or <a href="/people/add">add a person</a>.
          </p>
        {/if}
      </div>
    {/if}

    {#if peopleAccess?.canImport}
      <div class="panel import-prompt">
        <div>
          <h2>Import people</h2>
          <p class="muted">
            Upload a workbook, review possible duplicates, then create the people you approve.
          </p>
        </div>
        <a class="button secondary" href="/people/import">
          <IconFileImport aria-hidden="true" size={18} stroke={1.8} />
          Import people
        </a>
      </div>
    {/if}
  </section>
{/if}
