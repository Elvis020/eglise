<script lang="ts">
  import IconMinus from '@tabler/icons-svelte-runes/icons/minus';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';

  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import {
    MAX_STUDY_DURATION,
    formatStudyDate,
    readStudyClassDates,
    type StudyDurationUnit,
    type StudyLevel
  } from '$lib/study-classes';

  export type StudyClassDraft = {
    groupName: string;
    startsOn: string;
    level: `${StudyLevel}`;
    duration: number;
    durationUnit: StudyDurationUnit;
    remark: string;
  };
  let {
    draft = $bindable(),
    cancelHref,
    disableLevel = false,
    disabled = false,
    onsubmit,
    stickyMobileActions = true,
    submitDisabled = false,
    submitLabel = 'Save class'
  }: {
    draft: StudyClassDraft;
    cancelHref?: string;
    disableLevel?: boolean;
    disabled?: boolean;
    onsubmit: () => void;
    stickyMobileActions?: boolean;
    submitDisabled?: boolean;
    submitLabel?: string;
  } = $props();
  const durationOptions: EgliseSelectOption[] = [
    { value: 'days', label: 'Days' },
    { value: 'weeks', label: 'Weeks' },
    { value: 'calendar-months', label: 'Calendar months' }
  ];
  const levelOptions: EgliseSelectOption[] = [
    { value: '1', label: 'Level 1' },
    { value: '2', label: 'Level 2' },
    { value: '3', label: 'Level 3' }
  ];
  const endsOn = $derived.by(() => {
    try {
      return draft.startsOn && draft.duration > 0 ? readStudyClassDates(draft).endsOn : '';
    } catch {
      return '';
    }
  });

  function adjustDuration(change: number): void {
    draft.duration = Math.min(
      MAX_STUDY_DURATION,
      Math.max(1, Math.trunc(draft.duration || 0) + change)
    );
  }
</script>

<form
  class="study-class-form"
  onsubmit={(event) => {
    event.preventDefault();
    onsubmit();
  }}
>
  <div class="study-class-fields">
    <div class="field">
      <label for="study-class-name">Class name</label><input
        bind:value={draft.groupName}
        {disabled}
        id="study-class-name"
        placeholder="For example, Foundations"
      />
    </div>
    <div class="field">
      <label for="study-class-level">Study level</label><EgliseSelect
        bind:value={draft.level}
        ariaDescribedby={disableLevel ? 'study-class-level-help' : undefined}
        disabled={disableLevel || disabled}
        id="study-class-level"
        options={levelOptions}
      />{#if disableLevel}<p class="help" id="study-class-level-help">
          The level stays fixed once people have enrolled.
        </p>{/if}
    </div>
    <div class="field">
      <label for="study-class-start">Start date</label><EgliseDatePicker
        bind:value={draft.startsOn}
        {disabled}
        id="study-class-start"
        allowFuture
      />
    </div>
    <div class="duration-field">
      <div class="field">
        <label for="study-class-duration">Duration</label>
        <div class="duration-stepper">
          <button
            aria-label="Decrease duration"
            disabled={disabled || !(draft.duration > 1)}
            type="button"
            onclick={() => adjustDuration(-1)}
          >
            <IconMinus size={16} aria-hidden="true" />
          </button>
          <input
            aria-describedby="study-class-duration-help"
            bind:value={draft.duration}
            {disabled}
            id="study-class-duration"
            max={MAX_STUDY_DURATION}
            min="1"
            type="number"
          />
          <button
            aria-label="Increase duration"
            disabled={disabled || draft.duration >= MAX_STUDY_DURATION}
            type="button"
            onclick={() => adjustDuration(1)}
          >
            <IconPlus size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="field duration-unit">
        <label for="study-class-duration-unit">Duration unit</label>
        <EgliseSelect
          ariaDescribedby="study-class-duration-help"
          bind:value={draft.durationUnit}
          {disabled}
          id="study-class-duration-unit"
          options={durationOptions}
        />
      </div>
      <p class="help" id="study-class-duration-help">
        {endsOn
          ? `Shared class end: ${formatStudyDate(endsOn)}`
          : 'Enter a start date and duration to preview the shared end.'}
      </p>
    </div>
    <div class="field study-class-remark">
      <label for="study-class-remark"
        >Class remark <span class="field-optional">Optional</span></label
      ><textarea bind:value={draft.remark} {disabled} id="study-class-remark" rows="3"></textarea>
    </div>
  </div>
  <div class:mobile-task-actions={stickyMobileActions} class="form-actions">
    {#if cancelHref}
      <a class="button secondary" href={cancelHref}>Cancel</a>
    {/if}
    <button class="button primary" disabled={disabled || submitDisabled} type="submit"
      >{submitLabel}</button
    >
  </div>
</form>

<style>
  .study-class-form,
  .study-class-fields {
    display: grid;
    gap: 20px;
  }
  .study-class-fields {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
  }
  .duration-field {
    display: grid;
    grid-template-columns: clamp(94px, 36%, 150px) minmax(0, 1fr);
    gap: 6px 8px;
    align-items: start;
  }
  .duration-field .help {
    grid-column: 1 / -1;
  }
  .duration-stepper {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr) 28px;
    border: 2px solid var(--border);
    border-radius: 8px;
    background: var(--surface-raised);
  }
  .duration-stepper button {
    display: grid;
    place-items: center;
    border: 0;
    padding: 0;
    border-radius: 6px;
    color: var(--primary);
    background: transparent;
  }
  .duration-stepper button:hover:not(:disabled) {
    background: var(--surface);
  }
  .duration-stepper button:focus-visible {
    outline-offset: -3px;
  }
  .duration-stepper input {
    min-width: 0;
    height: 40px;
    min-height: 40px;
    padding: 0;
    border: 0;
    appearance: textfield;
    background: transparent;
    text-align: center;
  }
  .duration-stepper input::-webkit-inner-spin-button,
  .duration-stepper input::-webkit-outer-spin-button {
    margin: 0;
    appearance: none;
  }
  .duration-unit :global(.eglise-select-trigger > span:first-child) {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .study-class-remark {
    grid-column: 1 / -1;
  }
  textarea {
    width: 100%;
    min-height: 88px;
    padding: 9px 11px;
    border: 2px solid var(--border);
    border-radius: 8px;
    color: var(--text-primary);
    background: var(--surface-raised);
  }
  .form-actions {
    justify-content: flex-end;
  }
  @media (max-width: 960px) {
    .study-class-fields {
      grid-template-columns: 1fr;
    }
    .study-class-remark {
      grid-column: auto;
    }
    .duration-field {
      grid-template-columns: minmax(120px, 0.9fr) minmax(0, 1.1fr);
    }
    .duration-stepper {
      grid-template-columns: 44px minmax(0, 1fr) 44px;
      border: 0;
      outline: 2px solid var(--border);
      outline-offset: -2px;
    }
    .duration-stepper input {
      height: 44px;
      min-height: 44px;
    }
    .form-actions .button {
      width: 100%;
      justify-content: center;
    }
  }
  @media (max-width: 380px) {
    .duration-unit :global(.eglise-select-trigger) {
      padding-inline: 8px;
    }
  }
</style>
