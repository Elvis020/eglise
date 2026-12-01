<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import InlinePersonForm from '$lib/components/InlinePersonForm.svelte';
  import { todayIso } from '$lib/calendar-period';
  import type { Person } from '$lib/domain';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { showToast } from '$lib/toast';
  import { activeV2Role } from '$lib/v2-roles';
  import {
    addSchoolEnrollment,
    canViewSchoolParticipantDetails,
    healingFocusAreas,
    marriageFocusAreas,
    type SchoolKind
  } from '$lib/v2-schools';

  let { school }: { school: SchoolKind } = $props();

  const peopleWorkspace = usePeopleWorkspace();
  const { people } = peopleWorkspace;

  const isHealing = $derived(school === 'healing');
  const title = $derived(isHealing ? 'Healing & Deliverance' : 'Marriage Counseling');
  const backHref = $derived(`/home-v2/schools/${school}`);
  const canEnroll = $derived(canViewSchoolParticipantDetails($activeV2Role));
  const focusOptions = $derived(isHealing ? healingFocusAreas : marriageFocusAreas);

  let personQuery = $state('');
  let selectedPersonId = $state('');
  let participantName = $state('');
  let participantPhone = $state('');
  let creatingPerson = $state(false);

  const initialSchool = untrack(() => school);

  let enrolledOn = $state(todayIso());
  let cohort = $state(initialSchool === 'healing' ? 'Cohort 2026-Q4' : 'Couples 2026-Q4');
  let facilitator = $state('');
  let focusArea = $state(
    initialSchool === 'healing' ? healingFocusAreas[0].value : marriageFocusAreas[0].value
  );
  let partnerName = $state('');
  let totalSessions = $state(initialSchool === 'healing' ? '6' : '8');
  let confidentialNotes = $state('');
  let error = $state('');

  const matchingPeople = $derived.by(() => {
    const trimmed = personQuery.trim().toLocaleLowerCase();

    if (!trimmed) return [];

    return $people
      .filter(
        (person) =>
          person.recordState === 'active' &&
          (person.name.toLocaleLowerCase().includes(trimmed) ||
            person.phone.toLocaleLowerCase().includes(trimmed))
      )
      .slice(0, 6);
  });

  function choosePerson(person: Person): void {
    selectedPersonId = person.id;
    participantName = person.name;
    participantPhone = person.phone;
    personQuery = '';
  }

  async function handleInlinePersonSave(person: Person): Promise<void> {
    const result = await peopleWorkspace.execute({
      type: 'create',
      person: {
        name: person.name,
        kind: person.kind,
        phone: person.phone,
        neighbourhood: person.neighbourhood
      }
    });

    selectedPersonId = result.createdIds[0] ?? person.id;
    participantName = person.name;
    participantPhone = person.phone;
    creatingPerson = false;
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    error = '';

    const parsedSessions = Number(totalSessions.trim() || '6');

    if (!Number.isSafeInteger(parsedSessions) || parsedSessions < 1 || parsedSessions > 52) {
      error = 'Enter a valid number of sessions between 1 and 52.';

      return;
    }

    try {
      addSchoolEnrollment({
        cohort,
        confidentialNotes,
        enrolledOn,
        facilitator,
        focusArea,
        participantName,
        partnerName: isHealing ? '' : partnerName,
        personId: selectedPersonId,
        phone: participantPhone,
        school,
        sessionsAttended: 0,
        status: 'intake',
        totalSessions: parsedSessions
      });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Unable to save enrollment.';

      return;
    }

    showToast('Enrollment saved.');
    await goto(backHref);
  }
</script>

<svelte:head><title>New enrollment · {title} | Eglise</title></svelte:head>

<section class="page school-form-page">
  <Breadcrumbs items={[{ href: backHref, label: title }]} />

  {#if !canEnroll}
    <div class="panel school-restricted">
      <IconLock aria-hidden="true" size={22} stroke={1.8} />
      <div>
        <h1>Restricted to School facilitator</h1>
        <p>
          Enrollment intake forms and participant details for {title} can only be accessed by the School
          facilitator role.
        </p>
        <a class="button secondary" href={backHref}>Back to {title}</a>
      </div>
    </div>
  {:else}
    <header class="page-head">
      <div>
        <p class="eyebrow">Schools</p>
        <h1 tabindex="-1">
          {isHealing ? 'Healing & Deliverance intake' : 'Marriage Counseling enrollment'}
        </h1>
        <p class="page-intro">
          {isHealing
            ? 'Private intake form visible only to the School facilitator role.'
            : 'Enroll a member or couple into a Marriage Counseling cohort.'}
        </p>
      </div>
    </header>

    <form class="panel school-form" novalidate onsubmit={handleSubmit}>
      <section class="intake-section" aria-labelledby="intake-participant-heading">
        <h2 id="intake-participant-heading">Participant</h2>
        {#if participantName}
          <div class="selected-participant">
            <div>
              <strong>{participantName}</strong>
              {#if participantPhone}
                <span>{participantPhone}</span>
              {/if}
            </div>
            <button
              class="button secondary compact-button"
              onclick={() => {
                selectedPersonId = '';
                participantName = '';
                participantPhone = '';
              }}
              type="button"
            >
              Change participant
            </button>
          </div>
        {:else if creatingPerson}
          <InlinePersonForm
            directory={people}
            idPrefix="school-intake-person"
            oncancel={() => (creatingPerson = false)}
            onsave={handleInlinePersonSave}
            submitLabel="Use this person"
          />
        {:else}
          <div class="participant-search-row">
            <div class="field participant-search-field">
              <label for="intake-person-search">Find existing member or visitor</label>
              <input
                id="intake-person-search"
                type="search"
                bind:value={personQuery}
                placeholder="Search by name or phone"
              />
              {#if personQuery.trim()}
                <div class="participant-results">
                  {#each matchingPeople as person (person.id)}
                    <button
                      class="participant-result"
                      onclick={() => choosePerson(person)}
                      type="button"
                    >
                      <span>{person.name}</span>
                      <small>{person.phone}</small>
                    </button>
                  {:else}
                    <p class="empty-search">
                      No matching people found. Use Add new person instead.
                    </p>
                  {/each}
                </div>
              {/if}
            </div>
            <button class="button secondary" onclick={() => (creatingPerson = true)} type="button">
              <IconPlus aria-hidden="true" size={16} stroke={1.8} />
              Add new person
            </button>
          </div>
        {/if}
      </section>

      <div class="school-form-grid">
        <div class="field">
          <label for="intake-date">Enrollment date</label>
          <EgliseDatePicker id="intake-date" bind:value={enrolledOn} autocomplete="off" />
        </div>

        <div class="field">
          <label for="intake-cohort">Cohort</label>
          <input id="intake-cohort" type="text" bind:value={cohort} maxlength={80} />
        </div>

        <div class="field">
          <label for="intake-facilitator">Facilitator</label>
          <input
            id="intake-facilitator"
            type="text"
            bind:value={facilitator}
            maxlength={80}
            placeholder="e.g. Pastor Mensah"
          />
        </div>

        <div class="field">
          <label for="intake-focus">Focus area</label>
          <EgliseSelect
            id="intake-focus"
            menuMode="floating"
            bind:value={focusArea}
            options={focusOptions}
          />
        </div>

        {#if !isHealing}
          <div class="field">
            <label for="intake-partner">Partner name</label>
            <input
              id="intake-partner"
              type="text"
              bind:value={partnerName}
              maxlength={80}
              placeholder="Optional partner name"
            />
          </div>
        {/if}

        <div class="field">
          <label for="intake-sessions">Total sessions</label>
          <input id="intake-sessions" inputmode="numeric" type="text" bind:value={totalSessions} />
        </div>
      </div>

      <div class="field">
        <label for="intake-notes">
          {isHealing ? 'Confidential intake notes (School facilitator only)' : 'Counseling notes'}
        </label>
        <textarea
          id="intake-notes"
          rows={4}
          bind:value={confidentialNotes}
          placeholder={isHealing
            ? 'Private pastoral intake context and prayer focus'
            : 'Session plan or couple goals'}
        ></textarea>
      </div>

      {#if error}
        <p class="form-error" role="alert">{error}</p>
      {/if}

      <div class="school-form-actions">
        <a class="button secondary" href={backHref}>
          <IconX aria-hidden="true" size={16} stroke={1.8} />
          Cancel
        </a>
        <button class="button primary" type="submit">
          <IconCheck aria-hidden="true" size={16} stroke={1.8} />
          Save enrollment
        </button>
      </div>
    </form>
  {/if}
</section>

<style>
  .school-form-page {
    display: grid;
    gap: 16px;
    align-content: start;
    width: 100%;
    max-width: 960px;
    margin: 0 auto;
  }

  .school-restricted {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 20px;
  }

  .school-restricted h1 {
    margin: 0 0 6px;
    font-size: 22px;
  }

  .school-restricted p {
    margin: 0 0 14px;
    color: var(--text-secondary);
  }

  .school-form {
    display: grid;
    gap: 18px;
  }

  .intake-section {
    display: grid;
    gap: 10px;
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--canvas);
  }

  .intake-section h2 {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 15px;
    font-weight: 600;
  }

  .selected-participant {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
  }

  .selected-participant span {
    display: block;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .participant-search-row {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: flex-end;
  }

  .participant-search-field {
    position: relative;
    flex: 1 1 260px;
  }

  .participant-results {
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

  .participant-result {
    display: flex;
    justify-content: space-between;
    padding: 7px 10px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    font: inherit;
    font-size: 14px;
    text-align: left;
    cursor: pointer;
  }

  .participant-result:hover {
    background: var(--surface);
  }

  .participant-result small,
  .empty-search {
    margin: 0;
    color: var(--text-secondary);
    font-size: 12.5px;
  }

  .school-form-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 14px 16px;
  }

  .form-error {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid var(--danger);
    border-radius: 8px;
    color: #7a2f25;
    background: #fbefec;
    font-size: 14px;
  }

  .school-form-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
  }

  @media (max-width: 960px) {
    .school-form-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .school-form-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
