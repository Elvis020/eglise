<script lang="ts">
  import { goto } from '$app/navigation';
  import { activeV2Role } from '$lib/v2-roles';
  import V2ComingSoonPage from '$lib/components/v2/V2ComingSoonPage.svelte';
  import { page } from '$app/state';
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconArrowRight from '@tabler/icons-svelte-runes/icons/arrow-right';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconUsers from '@tabler/icons-svelte-runes/icons/users';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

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

  const allSteps = [
    { id: 1, label: 'Service & location' },
    { id: 2, label: 'Attendee names' },
    { id: 3, label: 'Word Digest & note' }
  ] as const;

  const midweekSteps = [
    { id: 1, label: 'Service & location' },
    { id: 2, label: 'Attendee names & note' }
  ] as const;

  const peopleWorkspace = usePeopleWorkspace();
  const { people } = peopleWorkspace;

  let currentStep = $state<1 | 2 | 3>(1);
  let date = $state(todayIso());
  let serviceDay = $state<V2ServiceDay>('sunday');
  let group = $state<V2AttendanceGroup>('adults');

  const hasWordDigestStep = $derived(serviceDay !== 'mid-week');
  const steps = $derived(hasWordDigestStep ? allSteps : midweekSteps);
  let serviceName = $state('First service English');
  let location = $state($v2AttendanceLocations[0] ?? 'Main Auditorium');
  let newLocationName = $state('');
  let locationError = $state('');
  let countInput = $state('');
  let attendeeIds = $state<string[]>([]);
  let note = $state('');
  let error = $state('');
  let activeDigestModal = $state<WordDigestClass | null>(null);
  let digestDialog = $state<HTMLDialogElement>();

  let digestRows = $state<DraftDigestRow[]>(
    wordDigestClasses.map((item) => ({
      attendeeIds: [],
      countInput: '',
      facilitator: '',
      wordDigestClass: item.value
    }))
  );

  const activeDigestRow = $derived(
    activeDigestModal
      ? (digestRows.find((row) => row.wordDigestClass === activeDigestModal) ?? null)
      : null
  );
  const activeDigestMeta = $derived(
    activeDigestModal
      ? (wordDigestClasses.find((item) => item.value === activeDigestModal) ?? null)
      : null
  );

  $effect(() => {
    const dialog = digestDialog;

    if (!dialog || !activeDigestModal) return;

    dialog.showModal();

    return () => {
      if (dialog.open) dialog.close();
    };
  });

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

    if (typedDay === 'mid-week' && currentStep === 3) {
      currentStep = 2;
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

  function openDigestAttendees(wordDigestClass: WordDigestClass): void {
    activeDigestModal = wordDigestClass;
  }

  function closeDigestAttendees(): void {
    activeDigestModal = null;
  }

  function validateStepOne(): boolean {
    error = '';
    const trimmedName = serviceName.trim();
    const trimmedCount = countInput.trim();
    const parsedCount = trimmedCount ? Number(trimmedCount) : 0;

    if (!trimmedName || trimmedName.length > 80) {
      error = 'Enter a service or event name between 1 and 80 characters.';

      return false;
    }

    if (trimmedCount && (!/^\d+$/.test(trimmedCount) || !Number.isSafeInteger(parsedCount))) {
      error = 'Enter a whole attendance count.';

      return false;
    }

    if (!location.trim()) {
      error = 'Select or add a service location.';

      return false;
    }

    return true;
  }

  function goToStep(nextStep: 1 | 2 | 3): void {
    error = '';
    if (nextStep === 3 && !hasWordDigestStep) return;
    if (nextStep > 1 && !validateStepOne()) return;

    currentStep = nextStep;
  }

  function handleNext(): void {
    if (currentStep === 1) {
      if (!validateStepOne()) return;
      currentStep = 2;
    } else if (currentStep === 2 && hasWordDigestStep) {
      error = '';
      currentStep = 3;
    }
  }

  function handleBack(): void {
    error = '';
    if (currentStep === 3) currentStep = 2;
    else if (currentStep === 2) currentStep = 1;
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (!validateStepOne()) {
      currentStep = 1;

      return;
    }

    const trimmedCount = countInput.trim();
    const parsedCount = trimmedCount ? Number(trimmedCount) : 0;

    if (parsedCount === 0 && attendeeIds.length === 0) {
      error = 'Enter an attendance count greater than 0 or select attendees.';

      return;
    }

    const parsedDigestSessions = [];

    if (hasWordDigestStep) {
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
    }

    try {
      if ($activeV2Role === 'owner') return;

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

{#if $activeV2Role === 'owner'}
  <V2ComingSoonPage
    eyebrow="People"
    title="Attendance"
    description="Attendance is read-only for this role."
    icon="calendar-check"
  />
{:else}
  <section class="page v2-attendance-form-page">
    <Breadcrumbs items={[{ href: backHref, label: 'Attendance' }]} />

    <header class="page-head">
      <div>
        <p class="eyebrow">People</p>
        <h1 tabindex="-1">Record attendance</h1>
        <p class="page-intro">
          Step {currentStep} of {steps.length}: {steps[currentStep - 1].label}.
        </p>
      </div>
    </header>

    <nav
      class:two-steps={steps.length === 2}
      class="att-stepper"
      aria-label="Record attendance steps"
    >
      {#each steps as step (step.id)}
        {@const isDone = currentStep > step.id}
        {@const isActive = currentStep === step.id}
        <button
          aria-current={isActive ? 'step' : undefined}
          class:active={isActive}
          class:done={isDone}
          class="att-step-button"
          onclick={() => goToStep(step.id)}
          type="button"
        >
          <span class="att-step-num" aria-hidden="true">
            {#if isDone}
              <IconCheck size={14} stroke={2.4} />
            {:else}
              {step.id}
            {/if}
          </span>
          <span class="att-step-label">{step.label}</span>
        </button>
      {/each}
    </nav>

    <form class="panel v2-attendance-form" novalidate onsubmit={handleSubmit}>
      {#if currentStep === 1}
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
                <button
                  class="button secondary add-location-btn"
                  onclick={handleAddLocation}
                  type="button"
                >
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
      {:else if currentStep === 2}
        <section class="att-section-box" aria-labelledby="att-attendees-heading">
          <div class="att-section-head">
            <h2 id="att-attendees-heading">Attendee names</h2>
            <p>
              Search recorded members or add someone who attended {serviceName || 'this service'}.
            </p>
          </div>
          <V2AttendeePicker
            bind:selectedIds={attendeeIds}
            directory={people}
            idPrefix="service-attendees"
            mode="members"
            oncreate={createMemberRecord}
          />
        </section>

        {#if !hasWordDigestStep}
          <div class="field">
            <label for="att-note">Note (optional)</label>
            <textarea
              id="att-note"
              rows={3}
              bind:value={note}
              placeholder="Additional service notes"
            ></textarea>
          </div>
        {/if}
      {:else}
        <section class="att-section-box" aria-labelledby="att-word-digest-heading">
          <div class="att-section-head">
            <h2 id="att-word-digest-heading">Word Digest classes for this service</h2>
            <p>
              Enter the facilitator and count for each class, then click Add names to record
              attendees.
            </p>
          </div>

          <div class="digest-table-wrap">
            <table class="directory digest-table">
              <colgroup>
                <col class="digest-col-class" />
                <col class="digest-col-facilitator" />
                <col class="digest-col-number" />
                <col class="digest-col-action" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Class</th>
                  <th scope="col">Facilitator name</th>
                  <th scope="col">Number</th>
                  <th scope="col">Attendees</th>
                </tr>
              </thead>
              <tbody>
                {#each digestRows as row, index (row.wordDigestClass)}
                  {@const meta = wordDigestClasses[index]}
                  <tr>
                    <th data-label="Class" scope="row">
                      <span class="digest-class-label">{meta.label}</span>
                    </th>
                    <td data-label="Facilitator name">
                      <input
                        aria-label={`${meta.label} facilitator name`}
                        class="digest-inline-input"
                        id={`wd-fac-${row.wordDigestClass}`}
                        type="text"
                        bind:value={row.facilitator}
                        maxlength={80}
                        placeholder="e.g. Ama"
                      />
                    </td>
                    <td data-label="Number">
                      <input
                        aria-label={`${meta.label} number`}
                        class="digest-inline-input digest-num-input"
                        id={`wd-num-${row.wordDigestClass}`}
                        inputmode="numeric"
                        type="text"
                        bind:value={row.countInput}
                        placeholder="0"
                      />
                    </td>
                    <td data-label="Attendees">
                      <button
                        class="button secondary compact-button digest-manage-btn"
                        onclick={() => openDigestAttendees(row.wordDigestClass)}
                        type="button"
                      >
                        <IconUsers aria-hidden="true" size={15} stroke={1.8} />
                        {row.attendeeIds.length
                          ? `Attendees (${row.attendeeIds.length})`
                          : 'Add names'}
                      </button>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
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
      {/if}

      {#if error}
        <p class="form-error" role="alert">{error}</p>
      {/if}

      <div class="v2-attendance-form-actions">
        <a class="button secondary" href={backHref}>
          <IconX aria-hidden="true" size={16} stroke={1.8} />
          Cancel
        </a>
        <div class="step-nav-actions">
          {#if currentStep > 1}
            <button class="button secondary" onclick={handleBack} type="button">
              <IconArrowLeft aria-hidden="true" size={16} stroke={1.8} />
              Back
            </button>
          {/if}
          {#if currentStep < steps.length}
            <button class="button primary" onclick={handleNext} type="button">
              Next
              <IconArrowRight aria-hidden="true" size={16} stroke={1.8} />
            </button>
          {:else}
            <button class="button primary" type="submit">
              <IconCheck aria-hidden="true" size={16} stroke={1.8} />
              Save attendance
            </button>
          {/if}
        </div>
      </div>
    </form>

    {#if activeDigestRow && activeDigestMeta}
      <dialog
        bind:this={digestDialog}
        aria-labelledby="digest-modal-heading"
        class="digest-modal-dialog"
        oncancel={(event) => {
          event.preventDefault();
          closeDigestAttendees();
        }}
        onclick={(event) => {
          if (event.target === event.currentTarget) closeDigestAttendees();
        }}
      >
        <div class="digest-modal-panel">
          <header class="digest-modal-head">
            <div>
              <p class="eyebrow">Word Digest attendees</p>
              <h2 id="digest-modal-heading">{activeDigestMeta.label}</h2>
              <p class="digest-modal-sub">
                {activeDigestRow.wordDigestClass === 'first-timers'
                  ? 'Add first-timers directly as new members.'
                  : 'Search recorded members or add a new person.'}
              </p>
            </div>
            <button
              aria-label="Close attendees dialog"
              class="digest-modal-close"
              onclick={closeDigestAttendees}
              type="button"
            >
              <IconX aria-hidden="true" size={18} stroke={1.8} />
            </button>
          </header>

          <div class="digest-modal-body">
            <V2AttendeePicker
              bind:selectedIds={activeDigestRow.attendeeIds}
              directory={people}
              emptyLabel={activeDigestRow.wordDigestClass === 'first-timers'
                ? 'No first-timers added yet.'
                : 'No class attendees selected yet.'}
              idPrefix={`wd-modal-${activeDigestRow.wordDigestClass}`}
              mode={activeDigestRow.wordDigestClass === 'first-timers' ? 'first-timers' : 'members'}
              oncreate={createMemberRecord}
            />
          </div>

          <footer class="digest-modal-foot">
            <button class="button primary" onclick={closeDigestAttendees} type="button">
              <IconCheck aria-hidden="true" size={16} stroke={1.8} />
              Done
            </button>
          </footer>
        </div>
      </dialog>
    {/if}
  </section>
{/if}

<style>
  .v2-attendance-form-page {
    display: grid;
    gap: 16px;
    align-content: start;
    width: 100%;
    max-width: 1040px;
    margin: 0 auto;
  }

  .att-stepper {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .att-stepper.two-steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .att-step-button {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 14px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
  }

  .att-step-button.active {
    border-color: var(--primary);
    color: var(--text-primary);
    background: #f1f5ef;
    font-weight: 600;
  }

  .att-step-button.done {
    color: var(--primary);
  }

  .att-step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--canvas);
    font-size: var(--text-xs);
    font-weight: 600;
    flex-shrink: 0;
  }

  .att-step-button.active .att-step-num,
  .att-step-button.done .att-step-num {
    border-color: var(--primary);
    background: var(--primary);
    color: #fff;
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
    background: var(--canvas);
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

  .add-location-btn {
    min-height: 44px;
    padding: 0 14px;
    font-size: var(--text-sm);
    white-space: nowrap;
    flex-shrink: 0;
  }

  .digest-table-wrap {
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
  }

  .digest-table {
    table-layout: fixed;
    width: 100%;
  }

  .digest-table :global(th),
  .digest-table :global(td) {
    padding: 8px 12px;
    vertical-align: middle;
  }

  .digest-table :global(tbody tr:last-child th),
  .digest-table :global(tbody tr:last-child td) {
    border-bottom: 0;
  }

  .digest-col-class {
    width: 24%;
  }

  .digest-col-facilitator {
    width: 36%;
  }

  .digest-col-number {
    width: 16%;
  }

  .digest-col-action {
    width: 24%;
  }

  .digest-class-label {
    font-weight: 600;
    color: var(--text-primary);
  }

  .digest-inline-input {
    width: 100%;
    min-height: 36px;
    padding: 6px 10px;
    border: 1.5px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
    color: var(--text-primary);
    font: inherit;
    font-size: var(--text-sm);
  }

  .digest-num-input {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }

  .digest-manage-btn {
    min-height: 36px;
    white-space: nowrap;
  }

  .digest-modal-dialog {
    position: fixed;
    inset: 0 0 0 auto;
    margin: 0;
    width: min(460px, 100vw);
    height: 100dvh;
    max-height: 100dvh;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--border);
    border-radius: 0;
    background: var(--surface-raised);
    box-shadow: -8px 0 28px rgba(36, 39, 31, 0.14);
  }

  .digest-modal-dialog::backdrop {
    background: rgba(36, 39, 31, 0.34);
  }

  .digest-modal-panel {
    display: flex;
    flex-direction: column;
    height: 100%;
    gap: 16px;
    padding: 20px;
  }

  .digest-modal-body {
    flex: 1 1 auto;
    overflow-y: auto;
  }

  .digest-modal-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }

  .digest-modal-head h2 {
    margin: 2px 0 4px;
    font-family: var(--font-display);
    font-size: 22px;
    font-weight: 400;
  }

  .digest-modal-sub {
    margin: 0;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .digest-modal-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
    color: var(--text-primary);
  }

  .digest-modal-foot {
    display: flex;
    justify-content: flex-end;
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
    justify-content: space-between;
    align-items: center;
    gap: 10px;
    margin-top: 4px;
  }

  .step-nav-actions {
    display: flex;
    gap: 10px;
  }

  @media (max-width: 960px) {
    .att-stepper,
    .v2-attendance-form-grid,
    .att-location-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .att-inline-add {
      flex-direction: column;
      align-items: stretch;
    }

    .v2-attendance-form-actions,
    .step-nav-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
