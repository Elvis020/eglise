<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';

  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import V2AttendeePicker from '$lib/components/v2/V2AttendeePicker.svelte';
  import { todayIso } from '$lib/calendar-period';
  import type { Person } from '$lib/domain';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { showToast } from '$lib/toast';
  import {
    addV2AttendanceEntry,
    addV2AttendanceLocation,
    suggestedAttendanceNames,
    v2AttendanceGroups,
    v2AttendanceLocations,
    v2ServiceDays,
    wordDigestClasses,
    type V2AttendanceGroup,
    type V2ServiceDay,
    type WordDigestClass
  } from '$lib/v2-attendance';

  type DraftDigestRow = {
    attendeeIds: string[];
    countInput: string;
    facilitator: string;
    wordDigestClass: WordDigestClass;
  };

  const peopleWorkspace = usePeopleWorkspace();
  const { people } = peopleWorkspace;

  let date = $state(todayIso());
  let serviceDay = $state<V2ServiceDay>('sunday');
  let group = $state<V2AttendanceGroup>('adults');
  let serviceName = $state('First service English');
  let location = $state($v2AttendanceLocations[0] ?? 'Main Auditorium');
  let newLocationName = $state('');
  let locationError = $state('');
  let countInput = $state('');
  let attendeeIds = $state<string[]>([]);
  let note = $state('');
  let error = $state('');
  let expandedDigestClass = $state<WordDigestClass | null>(null);

  let digestRows = $state<DraftDigestRow[]>(
    wordDigestClasses.map((item) => ({
      attendeeIds: [],
      countInput: '',
      facilitator: '',
      wordDigestClass: item.value
    }))
  );

  const locationOptions = $derived(
    $v2AttendanceLocations.map((item) => ({ label: item, value: item }))
  );
  const suggestions = $derived(suggestedAttendanceNames[serviceDay]);
  const backHref = $derived(
    page.url.search ? `/home-v2/attendance${page.url.search}` : '/home-v2/attendance'
  );

  function handleServiceDayChange(nextDay: string): void {
    const typedDay = nextDay as V2ServiceDay;

    serviceDay = typedDay;
    const defaults = suggestedAttendanceNames[typedDay];

    if (defaults.length) {
      serviceName = defaults[0];
    }
  }

  function handleAddLocation(): void {
    locationError = '';

    try {
      const added = addV2AttendanceLocation(newLocationName);

      location = added;
      newLocationName = '';
    } catch (caught) {
      locationError = caught instanceof Error ? caught.message : 'Unable to add location.';
    }
  }

  async function createMemberRecord(person: Person): Promise<string> {
    const result = await peopleWorkspace.execute({
      type: 'create',
      person: {
        name: person.name,
        kind: person.kind,
        phone: person.phone,
        neighbourhood: person.neighbourhood
      }
    });

    return result.createdIds[0] ?? person.id;
  }

  function toggleDigestAttendees(wordDigestClass: WordDigestClass): void {
    expandedDigestClass = expandedDigestClass === wordDigestClass ? null : wordDigestClass;
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    error = '';

    const trimmedCount = countInput.trim();
    const parsedCount = trimmedCount ? Number(trimmedCount) : 0;

    if (trimmedCount && (!/^\d+$/.test(trimmedCount) || !Number.isSafeInteger(parsedCount))) {
      error = 'Enter a whole attendance count.';

      return;
    }

    if (parsedCount === 0 && attendeeIds.length === 0) {
      error = 'Enter an attendance count greater than 0 or select attendees.';

      return;
    }

    const parsedDigestSessions = [];

    for (const row of digestRows) {
      const rawCount = row.countInput.trim();
      const rowCount = rawCount ? Number(rawCount) : 0;

      if (rawCount && (!/^\d+$/.test(rawCount) || !Number.isSafeInteger(rowCount))) {
        const label =
          wordDigestClasses.find((item) => item.value === row.wordDigestClass)?.label ??
          row.wordDigestClass;

        error = `Enter a whole number for ${label}.`;

        return;
      }

      parsedDigestSessions.push({
        attendeeIds: row.attendeeIds,
        facilitator: row.facilitator,
        headcount: rowCount,
        wordDigestClass: row.wordDigestClass
      });
    }

    try {
      addV2AttendanceEntry({
        attendeeIds,
        date,
        group,
        headcount: parsedCount,
        location,
        note,
        serviceDay,
        serviceName,
        wordDigestSessions: parsedDigestSessions
      });
    } catch (caught) {
      error = caught instanceof Error ? caught.message : 'Unable to save attendance.';

      return;
    }

    showToast('Attendance recorded.');
    await goto(backHref);
  }
</script>

<svelte:head><title>Record attendance | Eglise</title></svelte:head>

<section class="page v2-attendance-form-page">
  <Breadcrumbs items={[{ href: backHref, label: 'Attendance' }]} />

  <header class="page-head">
    <div>
      <p class="eyebrow">People</p>
      <h1 tabindex="-1">Record attendance</h1>
      <p class="page-intro">
        Record service attendance, location, group, attendee names, and Word Digest classes.
      </p>
    </div>
  </header>

  <form class="panel v2-attendance-form" novalidate onsubmit={handleSubmit}>
    <div class="v2-attendance-form-grid">
      <div class="field">
        <label for="att-date">Service date</label>
        <EgliseDatePicker id="att-date" bind:value={date} autocomplete="off" />
      </div>

      <div class="field">
        <label for="att-service-day">Service schedule</label>
        <EgliseSelect
          id="att-service-day"
          menuMode="floating"
          value={serviceDay}
          onchange={handleServiceDayChange}
          options={v2ServiceDays}
        />
      </div>

      <div class="field">
        <label for="att-group">Group</label>
        <EgliseSelect
          id="att-group"
          menuMode="floating"
          bind:value={group}
          options={v2AttendanceGroups}
        />
      </div>

      <div class="field">
        <label for="att-count">Attendance count</label>
        <input
          id="att-count"
          inputmode="numeric"
          type="text"
          bind:value={countInput}
          placeholder="0"
        />
      </div>
    </div>

    <div class="field">
      <label for="att-service-name">Service or event name</label>
      <input
        id="att-service-name"
        type="text"
        bind:value={serviceName}
        maxlength={80}
        placeholder="e.g. First service English"
      />
      {#if suggestions.length}
        <div class="service-suggestions" aria-label="Common event names">
          {#each suggestions as suggestion}
            <button
              class="suggestion-chip"
              class:selected={serviceName.trim().toLocaleLowerCase() ===
                suggestion.toLocaleLowerCase()}
              onclick={() => (serviceName = suggestion)}
              type="button"
            >
              {suggestion}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <section class="att-section-box" aria-labelledby="att-location-heading">
      <div class="att-section-head">
        <h2 id="att-location-heading">Service location</h2>
        <p>Select where the service took place or add a new location.</p>
      </div>
      <div class="att-location-grid">
        <div class="field">
          <label for="att-location">Location</label>
          <EgliseSelect
            id="att-location"
            menuMode="floating"
            bind:value={location}
            options={locationOptions}
          />
        </div>
        <div class="field">
          <label for="att-new-location">Add new location</label>
          <div class="att-inline-add">
            <input
              id="att-new-location"
              type="text"
              bind:value={newLocationName}
              maxlength={80}
              placeholder="e.g. Tema Branch"
            />
            <button class="button secondary" onclick={handleAddLocation} type="button">
              <IconPlus aria-hidden="true" size={16} stroke={1.8} />
              Add location
            </button>
          </div>
          {#if locationError}
            <p class="field-error" role="alert">{locationError}</p>
          {/if}
        </div>
      </div>
    </section>

    <section class="att-section-box" aria-labelledby="att-attendees-heading">
      <div class="att-section-head">
        <h2 id="att-attendees-heading">Attendee names</h2>
        <p>Search recorded members or add someone who attended this service.</p>
      </div>
      <V2AttendeePicker
        bind:selectedIds={attendeeIds}
        directory={people}
        idPrefix="service-attendees"
        mode="members"
        oncreate={createMemberRecord}
      />
    </section>

    <section class="att-section-box" aria-labelledby="att-word-digest-heading">
      <div class="att-section-head">
        <h2 id="att-word-digest-heading">Word Digest classes for this service</h2>
        <p>
          Record the facilitator, number, and attendee names for each Word Digest group in this
          service.
        </p>
      </div>

      <div class="digest-rows">
        {#each digestRows as row, index (row.wordDigestClass)}
          {@const meta = wordDigestClasses[index]}
          {@const isExpanded = expandedDigestClass === row.wordDigestClass}
          <div class="digest-row-card">
            <div class="digest-row-fields">
              <div class="digest-class-name">
                <strong>{meta.label}</strong>
                {#if row.wordDigestClass === 'first-timers'}
                  <small>Add new first-timers directly as members</small>
                {:else}
                  <small>Select from recorded members</small>
                {/if}
              </div>

              <div class="field">
                <label for={`wd-fac-${row.wordDigestClass}`}>Facilitator name</label>
                <input
                  id={`wd-fac-${row.wordDigestClass}`}
                  type="text"
                  bind:value={row.facilitator}
                  maxlength={80}
                  placeholder="e.g. Ama"
                />
              </div>

              <div class="field digest-count-field">
                <label for={`wd-num-${row.wordDigestClass}`}>Number</label>
                <input
                  id={`wd-num-${row.wordDigestClass}`}
                  inputmode="numeric"
                  type="text"
                  bind:value={row.countInput}
                  placeholder="0"
                />
              </div>

              <div class="digest-names-action">
                <button
                  aria-expanded={isExpanded}
                  class="button secondary compact-button"
                  onclick={() => toggleDigestAttendees(row.wordDigestClass)}
                  type="button"
                >
                  {isExpanded
                    ? 'Hide names'
                    : row.attendeeIds.length
                      ? `Attendees (${row.attendeeIds.length})`
                      : 'Add names'}
                </button>
              </div>
            </div>

            {#if isExpanded}
              <div class="digest-attendees-panel">
                <V2AttendeePicker
                  bind:selectedIds={row.attendeeIds}
                  directory={people}
                  emptyLabel={row.wordDigestClass === 'first-timers'
                    ? 'No first-timers added yet.'
                    : 'No class attendees selected yet.'}
                  idPrefix={`wd-${row.wordDigestClass}`}
                  mode={row.wordDigestClass === 'first-timers' ? 'first-timers' : 'members'}
                  oncreate={createMemberRecord}
                />
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </section>

    <div class="field">
      <label for="att-note">Note (optional)</label>
      <textarea
        id="att-note"
        rows={3}
        bind:value={note}
        placeholder="Additional service or class notes"
      ></textarea>
    </div>

    {#if error}
      <p class="form-error" role="alert">{error}</p>
    {/if}

    <div class="v2-attendance-form-actions">
      <a class="button secondary" href={backHref}>Cancel</a>
      <button class="button primary" type="submit">Save attendance</button>
    </div>
  </form>
</section>

<style>
  .v2-attendance-form-page {
    display: grid;
    gap: 16px;
    align-content: start;
    width: 100%;
    max-width: 1040px;
    margin: 0 auto;
  }

  .v2-attendance-form {
    display: grid;
    gap: 18px;
  }

  .v2-attendance-form-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px 16px;
  }

  .att-section-box {
    display: grid;
    gap: 12px;
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
  }

  .att-section-head h2 {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .att-section-head p {
    margin: 2px 0 0;
    color: var(--text-secondary);
    font-size: 13px;
  }

  .att-location-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.3fr);
    gap: 14px 16px;
    align-items: start;
  }

  .att-inline-add {
    display: flex;
    gap: 8px;
    align-items: center;
  }

  .att-inline-add input {
    flex: 1 1 auto;
    min-width: 0;
  }

  .digest-rows {
    display: grid;
    gap: 10px;
  }

  .digest-row-card {
    display: grid;
    gap: 10px;
    padding: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
  }

  .digest-row-fields {
    display: grid;
    grid-template-columns: minmax(150px, 1.1fr) minmax(0, 1.2fr) 110px auto;
    gap: 10px 12px;
    align-items: end;
  }

  .digest-class-name {
    display: grid;
    gap: 2px;
    align-self: center;
  }

  .digest-class-name strong {
    font-size: 14px;
    color: var(--text-primary);
  }

  .digest-class-name small {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .digest-names-action {
    display: flex;
    align-items: flex-end;
  }

  .digest-attendees-panel {
    padding-top: 10px;
    border-top: 1px solid var(--border);
  }

  .service-suggestions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 6px;
  }

  .suggestion-chip {
    min-height: 36px;
    padding: 4px 12px;
    border: 1px solid var(--border);
    border-radius: 999px;
    color: var(--text-primary);
    background: var(--canvas);
    font-size: 13px;
    font-weight: 500;
  }

  .suggestion-chip:hover {
    border-color: var(--primary);
    color: var(--primary);
  }

  .suggestion-chip.selected {
    border-color: var(--primary);
    color: var(--primary);
    background: #e7ede3;
  }

  .field-error,
  .form-error {
    margin: 4px 0 0;
    padding: 8px 10px;
    border: 1px solid var(--danger);
    border-radius: 8px;
    color: #7a2f25;
    background: #fbefec;
    font-size: 13px;
  }

  .v2-attendance-form-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 4px;
  }

  @media (max-width: 960px) {
    .v2-attendance-form-grid,
    .att-location-grid,
    .digest-row-fields {
      grid-template-columns: minmax(0, 1fr);
    }

    .att-inline-add {
      flex-direction: column;
      align-items: stretch;
    }

    .v2-attendance-form-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
