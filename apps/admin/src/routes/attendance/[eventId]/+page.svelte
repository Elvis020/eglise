<script lang="ts">
  import { page } from '$app/state';
  import IconChevronDown from '@tabler/icons-svelte-runes/icons/chevron-down';
  import IconX from '@tabler/icons-svelte-runes/icons/x';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconRotate from '@tabler/icons-svelte-runes/icons/rotate';

  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import PersonAvatar from '$lib/components/PersonAvatar.svelte';
  import {
    addAttendee,
    attendanceEvents,
    completeAttendanceEvent,
    removeAttendee,
    reopenAttendanceEvent,
    setManualHeadcount
  } from '$lib/attendance';
  import { clampPage, pageItems } from '$lib/directory';
  import type { Person } from '$lib/domain';
  import InlinePersonForm from '$lib/components/InlinePersonForm.svelte';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { addPerson } from '$lib/people';

  let addingPerson = $state(false);
  let personError = $state('');

  const peopleWorkspace = usePeopleWorkspace();
  const directory = peopleWorkspace.people;
  const directoryLoading = peopleWorkspace.loading;
  const directoryReady = peopleWorkspace.ready;
  const directoryError = peopleWorkspace.error;

  async function addAndCheckIn(person: Person): Promise<void> {
    if (!activeEvent || activeEvent.status !== 'open') {
      personError = 'Reopen this event before adding attendance.';

      return;
    }

    const eventId = activeEvent.id;
    let personId = person.id;

    if (peopleWorkspace.isPrototype && !$directory.some((record) => record.id === person.id)) {
      addPerson(person);
    } else if (!$directory.some((record) => record.id === person.id)) {
      const result = await peopleWorkspace.execute({
        type: 'create',
        person: {
          name: person.name,
          kind: person.kind,
          phone: person.phone,
          neighbourhood: person.neighbourhood
        }
      });

      personId = result.createdIds[0] ?? '';
      if (!personId)
        throw new Error('The person was saved, but no directory identifier was returned.');
    }

    const currentEvent = $attendanceEvents.find((event) => event.id === eventId);

    if (!currentEvent || currentEvent.status !== 'open') {
      personError = 'Reopen this event before adding attendance.';

      return;
    }

    if (currentEvent.attendeeIds.includes(personId)) {
      personError = 'This person is already checked in.';

      return;
    }

    if (addAttendee(eventId, personId)) {
      addingPerson = false;
      attendeeQuery = person.name;
      attendeeInitial = 'all';
      personError = '';
      showToast('Person saved and checked in.');
    }
  }
  import { showErrorToast, showToast } from '$lib/toast';

  const ATTENDANCE_PAGE_SIZE = 6;
  let attendeeQuery = $state('');
  let attendeeSearch = $state<HTMLInputElement>();
  let showInitials = $state(false);
  let attendeeInitial = $state('all');
  let attendeePage = $state(1);
  let captureMode = $state<'individual' | 'manual'>('individual');
  let manualHeadcountValue = $state('');
  let activeEvent = $derived($attendanceEvents.find((event) => event.id === page.params.eventId));
  let activePeople = $derived($directory.filter((person) => person.recordState === 'active'));
  let availableInitials = $derived(
    Array.from(new Set(activePeople.map((person) => person.name.trim().charAt(0).toUpperCase())))
      .filter(Boolean)
      .sort()
  );
  let filteredPeople = $derived(
    activePeople
      .slice()
      .sort((first, second) => first.name.localeCompare(second.name))
      .filter((person) => {
        const query = attendeeQuery.trim().toLowerCase();

        return (
          (attendeeInitial === 'all' ||
            person.name.trimStart().toUpperCase().startsWith(attendeeInitial)) &&
          (!query || `${person.name} ${person.phone}`.toLowerCase().includes(query))
        );
      })
  );
  let pagedPeople = $derived(pageItems(filteredPeople, attendeePage, ATTENDANCE_PAGE_SIZE));

  $effect(() => {
    attendeePage = clampPage(attendeePage, filteredPeople.length, ATTENDANCE_PAGE_SIZE);
  });
  $effect(() => {
    manualHeadcountValue = activeEvent?.manualHeadcount?.toString() ?? '';
  });

  function formatDate(isoDate: string): string {
    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00`));
  }
  function chooseAttendeeInitial(initial: string): void {
    attendeeInitial = initial;
    attendeePage = 1;
  }
  function selectCaptureMode(mode: 'individual' | 'manual'): void {
    captureMode = mode;
    if (mode === 'individual') attendeeQuery = '';
  }
  function checkIn(personId: string): void {
    if (activeEvent && addAttendee(activeEvent.id, personId)) {
      showToast('Attendance recorded.');
    } else {
      showErrorToast('That person is already recorded for this event.');
    }
  }
  function clearAttendeeSearch(): void {
    attendeeQuery = '';
    attendeePage = 1;
    attendeeSearch?.focus();
  }
  function removeCheckIn(personId: string): void {
    if (activeEvent && removeAttendee(activeEvent.id, personId))
      showToast('Attendance entry corrected.');
  }
  function saveManualHeadcount(): void {
    if (!activeEvent) return;
    const trimmedValue = manualHeadcountValue.trim();
    const count = trimmedValue ? Number(trimmedValue) : null;

    if (!setManualHeadcount(activeEvent.id, count)) {
      showErrorToast('Enter a whole number of zero or more.');

      return;
    }
    showToast(trimmedValue ? 'Manual headcount saved.' : 'Manual headcount cleared.');
  }
  function toggleCompletion(): void {
    if (!activeEvent) return;
    const wasOpen = activeEvent.status === 'open';
    const updated = wasOpen
      ? completeAttendanceEvent(activeEvent.id)
      : reopenAttendanceEvent(activeEvent.id);

    if (updated) showToast(wasOpen ? 'Event marked complete.' : 'Event reopened for correction.');
  }
  function handleCaptureTabKeydown(event: KeyboardEvent): void {
    const currentTab = event.currentTarget;

    if (!(currentTab instanceof HTMLButtonElement)) return;
    const tabs = Array.from(
      currentTab.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []
    );
    const currentIndex = tabs.indexOf(currentTab);

    if (currentIndex === -1) return;
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === currentIndex) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];

    selectCaptureMode(nextTab.dataset.captureMode as 'individual' | 'manual');
    nextTab.focus();
  }
</script>

<svelte:head
  ><title>{activeEvent ? `${activeEvent.label} attendance` : 'Attendance event'} | Eglise</title
  ></svelte:head
>

{#if !activeEvent && !peopleWorkspace.isPrototype && !$directoryReady && !$directoryError}
  <PageSkeleton routeId="/attendance/[eventId]" />
{:else if activeEvent}
  <section class="page attendance-page">
    <Breadcrumbs
      items={[{ label: 'Attendance', href: '/attendance' }, { label: activeEvent.label }]}
    />
    <section aria-labelledby="event-register-heading" class="panel attendance-register-panel">
      <header class="attendance-register-head">
        <div>
          <p class="eyebrow">{activeEvent.typeLabel}</p>
          <h1 id="event-register-heading" tabindex="-1">{activeEvent.label}</h1>
          <p class="muted">
            {formatDate(activeEvent.date)} · {activeEvent.startsAt} · {activeEvent.leader}
          </p>
        </div>
        <button class="button secondary" type="button" onclick={toggleCompletion}
          >{#if activeEvent.status === 'open'}<IconCheck
              aria-hidden="true"
              size={18}
              stroke={1.8}
            /> Mark complete{:else}<IconRotate aria-hidden="true" size={18} stroke={1.8} /> Reopen for
            correction{/if}</button
        >
      </header>
      <div class="attendance-summary" aria-label="Attendance sources">
        <div>
          <span>Individual attendance</span><strong>{activeEvent.attendeeIds.length}</strong><small
            >People checked in</small
          >
        </div>
        <div>
          <span>Manual headcount</span><strong>{activeEvent.manualHeadcount ?? '—'}</strong><small
            >Recorded separately</small
          >
        </div>
        <p>
          Do not add these numbers together. The manual headcount may cover the same people as
          individual check-ins; reconciliation policy is still being agreed.
        </p>
      </div>
      {#if activeEvent.status === 'complete'}<p class="notice attendance-complete-notice">
          This event is complete. You can review its attendance; reopen it to make corrections.
        </p>{/if}
      <section aria-labelledby="attendance-capture-heading" class="attendance-capture-panel">
        <div class="section-head">
          <div>
            <h2 id="attendance-capture-heading">Record attendance</h2>
            <p class="muted">Choose one method for this entry.</p>
          </div>
        </div>
        <div aria-label="Attendance entry method" class="attendance-capture-choice" role="tablist">
          <button
            aria-controls="attendance-capture-individual-panel"
            aria-selected={captureMode === 'individual'}
            class:active={captureMode === 'individual'}
            data-capture-mode="individual"
            id="attendance-capture-individual-tab"
            onkeydown={handleCaptureTabKeydown}
            role="tab"
            tabindex={captureMode === 'individual' ? 0 : -1}
            type="button"
            onclick={() => selectCaptureMode('individual')}>Find a person</button
          >
          <button
            aria-controls="attendance-capture-manual-panel"
            aria-selected={captureMode === 'manual'}
            class:active={captureMode === 'manual'}
            data-capture-mode="manual"
            id="attendance-capture-manual-tab"
            onkeydown={handleCaptureTabKeydown}
            role="tab"
            tabindex={captureMode === 'manual' ? 0 : -1}
            type="button"
            onclick={() => selectCaptureMode('manual')}>Use manual count</button
          >
        </div>
        {#if captureMode === 'individual'}
          <div
            aria-labelledby="attendance-capture-individual-tab"
            class="attendance-capture-content"
            id="attendance-capture-individual-panel"
            role="tabpanel"
          >
            {#if !peopleWorkspace.isPrototype && !$directoryReady && !$directoryError}
              <PageSkeleton routeId="/attendance/[eventId]" section="attendance-picker" />
            {:else}
              <div class="field">
                <label for="attendance-person-search">Find a person</label>
                <div class="attendance-search">
                  <input
                    bind:this={attendeeSearch}
                    id="attendance-person-search"
                    bind:value={attendeeQuery}
                    placeholder="Search by name or phone"
                    type="search"
                    oninput={() => (attendeePage = 1)}
                  />
                  {#if attendeeQuery}
                    <button
                      aria-label="Clear search"
                      class="attendance-clear-search"
                      type="button"
                      onclick={clearAttendeeSearch}
                    >
                      <IconX aria-hidden="true" size={18} />
                    </button>
                  {/if}
                </div>
              </div>
              <button
                aria-expanded={showInitials}
                aria-controls="attendance-initials"
                class="attendance-letter-toggle"
                type="button"
                onclick={() => (showInitials = !showInitials)}
              >
                <span
                  >Filter by first letter{attendeeInitial === 'all'
                    ? ''
                    : ` · ${attendeeInitial}`}</span
                >
                <IconChevronDown aria-hidden="true" size={18} />
              </button>
              <div
                aria-label="Filter people by first letter"
                class="attendance-alphabet"
                class:attendance-alphabet-expanded={showInitials}
                id="attendance-initials"
                role="group"
              >
                <button
                  aria-pressed={attendeeInitial === 'all'}
                  class:active={attendeeInitial === 'all'}
                  type="button"
                  onclick={() => chooseAttendeeInitial('all')}>All</button
                >{#each availableInitials as initial}<button
                    aria-label={`Show people whose names begin with ${initial}`}
                    aria-pressed={attendeeInitial === initial}
                    class:active={attendeeInitial === initial}
                    type="button"
                    onclick={() => chooseAttendeeInitial(initial)}>{initial}</button
                  >{/each}
              </div>
              <div class="attendance-person-results" aria-live="polite">
                {#if pagedPeople.length}{#each pagedPeople as person (person.id)}{@const checkedIn =
                      activeEvent.attendeeIds.includes(person.id)}
                    <div class="attendance-person-result">
                      <PersonAvatar /><span
                        ><span class="attendance-person-name">{person.name}</span><small
                          >{person.phone || 'No phone recorded'}</small
                        ></span
                      ><button
                        class="button secondary compact-button"
                        disabled={activeEvent.status === 'complete'}
                        type="button"
                        onclick={() => (checkedIn ? removeCheckIn(person.id) : checkIn(person.id))}
                        >{checkedIn ? 'Undo check-in' : 'Check in'}</button
                      >
                    </div>{/each}{:else}<p class="attendance-no-results">
                    No people match this search.
                  </p>{/if}
              </div>
              {#if filteredPeople.length}
                <DirectoryPagination
                  bind:page={attendeePage}
                  pageSize={ATTENDANCE_PAGE_SIZE}
                  total={filteredPeople.length}
                />
              {/if}
              {#if activeEvent.status === 'open' && peopleWorkspace.canCreate}
                {#if personError}<p class="error" role="alert">{personError}</p>{/if}
                {#if addingPerson}
                  <InlinePersonForm
                    {directory}
                    disabled={$directoryLoading}
                    onsave={addAndCheckIn}
                    oncancel={() => {
                      addingPerson = false;
                      personError = '';
                    }}
                    submitLabel="Save and check in"
                  />
                {:else}
                  <button
                    class="button secondary"
                    type="button"
                    onclick={() => (addingPerson = true)}>Add person and check in</button
                  >
                {/if}
              {/if}
            {/if}
          </div>
        {:else}
          <div
            aria-labelledby="attendance-capture-manual-tab"
            class="attendance-capture-content attendance-manual-content"
            id="attendance-capture-manual-panel"
            role="tabpanel"
          >
            <p class="muted">
              Use a manual count instead of individual check-ins when the service or event needs a
              separately recorded total.
            </p>
            <div class="field">
              <label for="manual-headcount">People counted</label><input
                id="manual-headcount"
                bind:value={manualHeadcountValue}
                disabled={activeEvent.status === 'complete'}
                inputmode="numeric"
                min="0"
                placeholder="For example, 86"
                type="number"
              />
            </div>
            <div class="form-actions attendance-manual-actions">
              <button
                class="button secondary"
                disabled={activeEvent.status === 'complete'}
                type="button"
                onclick={saveManualHeadcount}>Save manual count</button
              >
            </div>
            <p class="attendance-manual-note">A blank value clears the manual total.</p>
          </div>
        {/if}
      </section>
    </section>
  </section>
{:else}
  <section class="page attendance-page">
    <Breadcrumbs
      items={[{ label: 'Attendance', href: '/attendance' }, { label: 'Event not found' }]}
    />
    <section class="panel attendance-unknown-event">
      <p class="eyebrow">Attendance</p>
      <h1 tabindex="-1">Event not found</h1>
      <p class="page-intro">
        {$directoryError ||
          'This browser does not have an attendance event with that link. Events are available only in the browser where they were created.'}
      </p>
      {#if $directoryError}
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
      {/if}
      <a class="button primary" href="/attendance">Return to attendance</a>
    </section>
  </section>
{/if}

<style>
  .attendance-letter-toggle,
  .attendance-clear-search {
    display: none;
  }

  @media (max-width: 960px) {
    .attendance-alphabet:not(.attendance-alphabet-expanded) {
      display: none;
    }

    .attendance-letter-toggle,
    .attendance-clear-search {
      min-height: 44px;
      min-width: 44px;
      border: 0;
      border-radius: 8px;
      color: var(--primary);
      background: transparent;
      cursor: pointer;
    }

    .attendance-letter-toggle {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      border: 1px solid var(--border);
      background: var(--surface-raised);
      text-align: start;
    }

    .attendance-letter-toggle[aria-expanded='true'] :global(svg) {
      transform: rotate(180deg);
    }

    .attendance-search {
      position: relative;
    }

    .attendance-search:has(.attendance-clear-search) input {
      padding-inline-end: 48px;
    }

    .attendance-search input::-webkit-search-cancel-button {
      appearance: none;
    }

    .attendance-clear-search {
      position: absolute;
      display: grid;
      inset: 0 0 0 auto;
      align-self: center;
      place-items: center;
      padding: 0;
    }

    .attendance-person-result .button {
      min-height: 44px;
      flex-shrink: 0;
    }

    .attendance-person-name {
      overflow-wrap: anywhere;
    }
  }
</style>
