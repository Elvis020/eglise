<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import { todayIso } from '$lib/calendar-period';
  import { showToast } from '$lib/toast';
  import { activeV2Role } from '$lib/v2-roles';
  import {
    addV2AttendanceEntry,
    midweekChannels,
    suggestedAttendanceNames,
    v2ServiceDays,
    wordDigestClasses,
    type MidweekChannel,
    type V2AttendanceKind,
    type V2ServiceDay,
    type WordDigestClass
  } from '$lib/v2-attendance';

  let date = $state(todayIso());
  let serviceDay = $state<V2ServiceDay>('sunday');
  let kind = $state<V2AttendanceKind>($activeV2Role === 'facilitator' ? 'word-digest' : 'service');
  let serviceName = $state('First service English');
  let venue = $state('');
  let wordDigestClass = $state<WordDigestClass>('first-timers');
  let facilitator = $state('');
  let midweekChannel = $state<MidweekChannel>('in-person-english');
  let countInput = $state('');
  let note = $state('');
  let error = $state('');

  const suggestions = $derived(suggestedAttendanceNames[serviceDay]);
  const backHref = $derived(
    page.url.search ? `/home-v2/attendance${page.url.search}` : '/home-v2/attendance'
  );

  const kindOptions = $derived<EgliseSelectOption[]>(
    serviceDay === 'sunday'
      ? [
          { label: 'Service attendance', value: 'service' },
          { label: 'Word Digest class', value: 'word-digest' }
        ]
      : serviceDay === 'mid-week'
        ? [
            { label: 'Mid-Week Bible study', value: 'midweek-bible-study' },
            { label: 'Service attendance', value: 'service' }
          ]
        : [{ label: 'Service attendance', value: 'service' }]
  );

  function handleServiceDayChange(nextDay: string): void {
    const typedDay = nextDay as V2ServiceDay;

    serviceDay = typedDay;
    const defaults = suggestedAttendanceNames[typedDay];

    if (defaults.length) {
      serviceName = defaults[0];
    }

    if (typedDay === 'mid-week') {
      kind = 'midweek-bible-study';
    } else if (typedDay === 'friday') {
      kind = 'service';
    } else if (kind === 'midweek-bible-study') {
      kind = 'service';
    }
  }

  async function handleSubmit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    error = '';

    const parsedCount = Number(countInput.trim());

    if (
      !/^\d+$/.test(countInput.trim()) ||
      !Number.isSafeInteger(parsedCount) ||
      parsedCount <= 0
    ) {
      error = 'Enter a whole attendance count greater than 0.';

      return;
    }

    try {
      addV2AttendanceEntry({
        attendeeIds: [],
        date,
        facilitator,
        headcount: parsedCount,
        kind,
        midweekChannel: kind === 'midweek-bible-study' ? midweekChannel : null,
        note,
        serviceDay,
        serviceName,
        venue,
        wordDigestClass: kind === 'word-digest' ? wordDigestClass : null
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
  <Breadcrumbs items={[{ href: backHref, label: 'Attendance & Word Digest' }]} />

  <header class="page-head">
    <div>
      <p class="eyebrow">People</p>
      <h1 tabindex="-1">Record attendance</h1>
      <p class="page-intro">
        Submit attendance for a church service, Word Digest class, or Mid-Week Bible study group.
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
        <label for="att-kind">Entry type</label>
        <EgliseSelect id="att-kind" menuMode="floating" bind:value={kind} options={kindOptions} />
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

    {#if kind === 'word-digest'}
      <div class="v2-attendance-form-grid">
        <div class="field">
          <label for="att-wd-class">Word Digest class</label>
          <EgliseSelect
            id="att-wd-class"
            menuMode="floating"
            bind:value={wordDigestClass}
            options={wordDigestClasses}
          />
        </div>

        <div class="field">
          <label for="att-facilitator">Facilitator name</label>
          <input
            id="att-facilitator"
            type="text"
            bind:value={facilitator}
            maxlength={80}
            placeholder="e.g. Ama Owusu"
          />
        </div>
      </div>
    {/if}

    {#if kind === 'midweek-bible-study'}
      <div class="field">
        <label for="att-midweek-channel">Group or location type</label>
        <EgliseSelect
          id="att-midweek-channel"
          menuMode="floating"
          bind:value={midweekChannel}
          options={midweekChannels}
        />
      </div>
    {/if}

    <div class="v2-attendance-form-grid">
      <div class="field">
        <label for="att-venue">Venue or home location (optional)</label>
        <input
          id="att-venue"
          type="text"
          bind:value={venue}
          maxlength={80}
          placeholder={kind === 'midweek-bible-study' && midweekChannel === 'home-location'
            ? 'e.g. East Legon Home Cell'
            : 'e.g. Main auditorium or Room 2'}
        />
      </div>

      <div class="field">
        <label for="att-note">Note (optional)</label>
        <input id="att-note" type="text" bind:value={note} placeholder="Session remarks" />
      </div>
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
    gap: 16px;
  }

  .v2-attendance-form-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 16px;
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

  .form-error {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid var(--danger);
    border-radius: 8px;
    color: #7a2f25;
    background: #fbefec;
    font-size: 14px;
  }

  .v2-attendance-form-actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 4px;
  }

  @media (max-width: 960px) {
    .v2-attendance-form-grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .v2-attendance-form-actions {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
