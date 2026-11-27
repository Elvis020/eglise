<script lang="ts">
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import { readStudyClassDates, type StudyDurationUnit, type StudyLevel } from '$lib/study-classes';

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
    disableLevel = false,
    disabled = false,
    onsubmit,
    submitLabel = 'Save class'
  }: {
    draft: StudyClassDraft;
    disableLevel?: boolean;
    disabled?: boolean;
    onsubmit: () => void;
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
        disabled={disableLevel || disabled}
        id="study-class-level"
        options={levelOptions}
      />{#if disableLevel}<p class="help">The level stays fixed once people have enrolled.</p>{/if}
    </div>
    <div class="field">
      <label for="study-class-start">Start date</label><EgliseDatePicker
        bind:value={draft.startsOn}
        {disabled}
        id="study-class-start"
        allowFuture
      />
    </div>
    <div class="field duration-field">
      <label for="study-class-duration">Duration</label>
      <div>
        <input
          bind:value={draft.duration}
          {disabled}
          id="study-class-duration"
          min="1"
          type="number"
        />
        <div class="duration-unit">
          <label for="study-class-duration-unit">Duration unit</label>
          <EgliseSelect
            bind:value={draft.durationUnit}
            {disabled}
            id="study-class-duration-unit"
            options={durationOptions}
          />
        </div>
      </div>
      <p class="help">
        {endsOn
          ? `Shared class end: ${endsOn}`
          : 'Enter a start date and duration to preview the shared end.'}
      </p>
    </div>
    <div class="field study-class-remark">
      <label for="study-class-remark">Class remark <span>(optional)</span></label><textarea
        bind:value={draft.remark}
        {disabled}
        id="study-class-remark"
        rows="3"
      ></textarea>
    </div>
  </div>
  <div class="form-actions">
    <button class="button primary" {disabled} type="submit">{submitLabel}</button>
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
  }
  .duration-field > div {
    display: grid;
    grid-template-columns: 100px minmax(0, 1fr);
    gap: 8px;
  }
  .duration-unit {
    display: grid;
    gap: 4px;
  }
  .duration-unit > label {
    color: var(--text-secondary);
    font-size: 14px;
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
  textarea:focus {
    outline: 0;
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgb(49 84 59 / 12%);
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
    .form-actions .button {
      width: 100%;
      justify-content: center;
    }
  }
</style>
