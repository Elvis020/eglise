<script lang="ts">
  import { tick, untrack } from 'svelte';
  import type { Readable } from 'svelte/store';
  import {
    createPerson,
    normalisePhone,
    validatePersonDetails,
    type Person,
    type PersonDetailsErrors,
    type PersonKind
  } from '$lib/domain';
  import { people } from '$lib/people';
  import PersonDetailsFields from './PersonDetailsFields.svelte';

  let {
    onsave,
    oncancel,
    submitLabel = 'Save person',
    disabled = false,
    directory = people,
    idPrefix = '',
    defaultKind = 'visitor'
  }: {
    onsave: (person: Person) => void | Promise<void>;
    oncancel: () => void;
    submitLabel?: string;
    disabled?: boolean;
    directory?: Readable<Person[]>;
    idPrefix?: string;
    defaultKind?: PersonKind;
  } = $props();
  let name = $state('');
  let kind = $state<PersonKind>(untrack(() => defaultKind));
  let phone = $state('');
  let neighbourhood = $state('');
  let errors = $state<PersonDetailsErrors>({});
  let saveError = $state('');
  let saving = $state(false);
  let reviewed = $state(false);
  let duplicate = $derived(
    $directory.find(
      (person) =>
        person.name.trim().toLowerCase().replace(/\s+/g, ' ') ===
          name.trim().toLowerCase().replace(/\s+/g, ' ') ||
        (phone.trim() && normalisePhone(person.phone) === normalisePhone(phone))
    )
  );

  $effect(() => {
    void name;
    void phone;
    reviewed = false;
  });

  async function save(): Promise<void> {
    if (saving || disabled) return;

    errors = validatePersonDetails({ name, kind, phone, neighbourhood });
    saveError = '';
    await tick();

    if (Object.keys(errors).length) {
      document.getElementById(`${idPrefix}${Object.keys(errors)[0]}`)?.focus();

      return;
    }

    if (duplicate && !reviewed) {
      reviewed = true;

      return;
    }

    saving = true;

    try {
      await onsave(createPerson(name, phone, neighbourhood, kind));
    } catch (reason) {
      saveError = reason instanceof Error ? reason.message : 'The person could not be saved.';
    } finally {
      saving = false;
    }
  }
</script>

<section class="inline-person" aria-label="Add person">
  <h3>Add person</h3>
  <div class="workflow-fields">
    <PersonDetailsFields bind:name bind:kind bind:phone bind:neighbourhood {errors} {idPrefix} />
  </div>
  {#if reviewed && duplicate}
    <div class="review-notice" role="status">
      <p>
        <strong>Possible existing person: {duplicate.name}</strong><br />{duplicate.phone ||
          'No phone recorded'} · {duplicate.recordState}
      </p>
      <p>
        A shared phone number is allowed. Check the existing record before creating a separate
        person.
      </p>
      {#if duplicate.recordState === 'active'}
        <button class="button secondary" type="button" {disabled} onclick={() => onsave(duplicate!)}
          >Use existing person</button
        >
      {/if}
    </div>
  {/if}
  {#if saveError}<p class="error" role="alert">{saveError}</p>{/if}
  <div class="form-actions">
    <button class="button secondary" type="button" disabled={disabled || saving} onclick={oncancel}>
      Cancel adding person
    </button>
    <button class="button primary" type="button" disabled={disabled || saving} onclick={save}>
      {saving ? 'Saving…' : reviewed && duplicate ? 'Create separate person' : submitLabel}
    </button>
  </div>
</section>
