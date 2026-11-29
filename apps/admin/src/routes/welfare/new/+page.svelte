<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { beforeNavigate } from '$app/navigation';
  import { useAppShellContext } from '$lib/app-shell-context';
  import { onDestroy, onMount } from 'svelte';
  import IconEdit from '@tabler/icons-svelte-runes/icons/edit';
  import IconTrash from '@tabler/icons-svelte-runes/icons/trash';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import EgliseDatePicker from '$lib/components/EgliseDatePicker.svelte';
  import PersonPicker from '$lib/components/PersonPicker.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import { todayIso } from '$lib/calendar-period';
  import {
    addWelfareRecord,
    parseAmount,
    welfareCategories,
    type WelfareCategory,
    type Recurrence
  } from '$lib/welfare';
  import { showToast } from '$lib/toast';
  import { usePeopleWorkspace } from '$lib/people-workspace';

  const categoryOptions: EgliseSelectOption[] = [
    { value: 'recurring-support', label: 'Recurring support' },
    { value: 'emergency-assistance', label: 'Emergency assistance' }
  ];
  const recurrenceOptions: EgliseSelectOption[] = [
    { value: 'weekly', label: 'Weekly' },
    { value: 'monthly', label: 'Monthly' }
  ];

  let category = $state<WelfareCategory>(
    welfareCategories.some((item) => item.value === page.url.searchParams.get('category'))
      ? (page.url.searchParams.get('category') as WelfareCategory)
      : 'recurring-support'
  );
  let personId = $state('');
  let title = $state('');
  let amount = $state('');
  let note = $state('');
  let startDate = $state(todayIso());
  let endDate = $state('');
  let recurrence = $state<Recurrence>('monthly');
  let error = $state('');
  let dirty = $state(false);
  const peopleWorkspace = usePeopleWorkspace();
  const directory = peopleWorkspace.people;
  const directoryError = peopleWorkspace.error;
  const directoryReady = peopleWorkspace.ready;

  async function createPerson(person: import('$lib/domain').Person): Promise<string> {
    const result = await peopleWorkspace.execute({
      type: 'create',
      person: {
        name: person.name,
        kind: person.kind,
        phone: person.phone,
        neighbourhood: person.neighbourhood
      }
    });
    const createdId = result.createdIds[0];

    if (!createdId)
      throw new Error('The person was saved, but no directory identifier was returned.');

    return createdId;
  }

  let leaveDialog: HTMLDialogElement;
  let keepEditingButton: HTMLButtonElement;
  let pendingNavigation: (() => void) | undefined;

  $effect(() => {
    if (personId) dirty = true;
  });

  const appShell = useAppShellContext();
  const unregister = appShell.registerLogoutGuard((continueLogout) => {
    if (!dirty) return false;

    pendingNavigation = () => {
      void continueLogout();
    };
    openLeaveConfirmation();

    return true;
  });

  onDestroy(unregister);

  onMount(() => {
    const unload = (event: BeforeUnloadEvent) => {
      if (!dirty) return;

      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', unload);

    return () => {
      window.removeEventListener('beforeunload', unload);
    };
  });

  beforeNavigate((navigation) => {
    if (!dirty) return;
    if (navigation.type === 'leave') return;

    navigation.cancel();
    const destination = navigation.to?.url;

    pendingNavigation = () => {
      if (navigation.type === 'popstate' && navigation.delta) window.history.go(navigation.delta);
      else if (destination)
        void goto(`${destination.pathname}${destination.search}${destination.hash}`);
    };
    openLeaveConfirmation();
  });

  function discard(): void {
    dirty = false;
    leaveDialog.close();
    pendingNavigation?.();
  }

  function stay(): void {
    pendingNavigation = undefined;
    leaveDialog.close();
  }

  function openLeaveConfirmation(): void {
    if (leaveDialog.open) return;

    leaveDialog.showModal();
    keepEditingButton.focus({ preventScroll: true });
  }

  function save(): void {
    if (!$directoryReady) return;

    error = '';
    try {
      addWelfareRecord({
        category,
        personId,
        title,
        amount: parseAmount(amount),
        note,
        startDate,
        endDate: category === 'recurring-support' ? endDate : startDate,
        recurrence: category === 'recurring-support' ? recurrence : null
      });
      dirty = false;
      showToast(category === 'contributions' ? 'Contribution recorded.' : 'Welfare support added.');
      void goto(`/welfare?category=${category}`);
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Unable to save. Please check the form.';
    }
  }
</script>

<svelte:head
  ><title>{category === 'contributions' ? 'Add contribution' : 'Add welfare'} | Eglise</title
  ></svelte:head
>

<section class="page workflow-entry">
  <Breadcrumbs items={[{ label: 'Welfare', href: '/welfare' }]} />
  <header class="page-head">
    <div>
      <h1 tabindex="-1">{category === 'contributions' ? 'Add contribution' : 'Add welfare'}</h1>
      <p class="page-intro">
        {category === 'contributions'
          ? 'Record a contribution received from a person.'
          : 'Record emergency assistance or schedule recurring support.'}
      </p>
    </div>
  </header>
  <form
    class="panel workflow-form"
    novalidate
    oninput={(event) => {
      if (event.target instanceof HTMLInputElement && event.target.id === 'person-picker-search') {
        return;
      }

      dirty = true;
    }}
    onsubmit={(event) => {
      event.preventDefault();
      save();
    }}
  >
    <p class="help">Prototype records are held for this session and reset on reload.</p>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if category !== 'contributions'}
      <div class="field">
        <label for="support-category">Support type</label><EgliseSelect
          id="support-category"
          bind:value={category}
          options={categoryOptions}
          menuMode="floating"
          onchange={() => (dirty = true)}
        />
      </div>
    {/if}
    {#if !peopleWorkspace.isPrototype && $directoryError}
      <div class="notice" role="alert">
        <p>{$directoryError}</p>
        <button
          class="button secondary"
          type="button"
          onclick={() => void peopleWorkspace.reload().catch(() => {})}>Retry directory</button
        >
      </div>
    {/if}
    {#if $directoryReady}
      <PersonPicker
        bind:value={personId}
        {directory}
        allowCreate={peopleWorkspace.isPrototype || peopleWorkspace.canCreate}
        oncreate={peopleWorkspace.isPrototype ? undefined : createPerson}
      />
    {:else if !$directoryError}
      <PageSkeleton routeId="/welfare/new" section="welfare-form" />
    {/if}
    <div class="workflow-fields welfare-fields">
      <div class="field">
        <label for="welfare-title"
          >{category === 'contributions' ? 'Contribution description' : 'Support name'}</label
        ><input id="welfare-title" bind:value={title} required maxlength="160" />
      </div>
      <div class="field">
        <label for="welfare-amount"
          >Amount (GHS){category === 'recurring-support' ? ' per payment' : ''}</label
        ><input
          id="welfare-amount"
          bind:value={amount}
          inputmode="decimal"
          required
          placeholder="0.00"
        />
      </div>
      <div class="field">
        <label for="support-start"
          >{category === 'recurring-support' ? 'First payment due' : 'Payment date'}</label
        ><EgliseDatePicker
          id="support-start"
          bind:value={startDate}
          onchange={() => (dirty = true)}
          allowFuture={category === 'recurring-support'}
          autocomplete="off"
        />
      </div>
      {#if category === 'recurring-support'}
        <div class="field">
          <label for="support-frequency">Repeat</label><EgliseSelect
            id="support-frequency"
            bind:value={recurrence}
            options={recurrenceOptions}
            menuMode="floating"
            onchange={() => (dirty = true)}
          />
        </div>
        <div class="field">
          <label for="support-end">Schedule end date</label><EgliseDatePicker
            id="support-end"
            bind:value={endDate}
            onchange={() => (dirty = true)}
            allowFuture
            autocomplete="off"
          />
          <p class="help">
            Monthly payments use the same day, or the month's last day when shorter. Mark individual
            payments paid from the register.
          </p>
        </div>
      {/if}
      <div class="field notes-field">
        <label for="welfare-note">Notes (optional)</label><textarea
          id="welfare-note"
          bind:value={note}
          rows="3"
          maxlength="1000"
        ></textarea>
      </div>
    </div>
    <div class="form-actions mobile-task-actions">
      <a class="button secondary" href={`/welfare?category=${category}`}>Cancel</a><button
        class="button primary"
        disabled={!$directoryReady}
        type="submit">{category === 'contributions' ? 'Save contribution' : 'Save welfare'}</button
      >
    </div>
  </form>
</section>

<dialog
  bind:this={leaveDialog}
  class="welfare-leave-dialog"
  aria-labelledby="welfare-leave-title"
  aria-describedby="welfare-leave-description"
  oncancel={(event) => {
    event.preventDefault();
    stay();
  }}
>
  <form method="dialog">
    <p class="dialog-context">Welfare · New record</p>
    <h2 id="welfare-leave-title">Leave without saving?</h2>
    <p id="welfare-leave-description">
      Your changes to this welfare record will be lost if you leave.
    </p>
    <div class="dialog-actions">
      <button bind:this={keepEditingButton} class="button secondary" type="button" onclick={stay}>
        <IconEdit aria-hidden="true" size={18} stroke={1.8} />
        Keep editing
      </button>
      <button class="button danger-button" type="button" onclick={discard}>
        <IconTrash aria-hidden="true" size={18} stroke={1.8} />
        Discard changes
      </button>
    </div>
  </form>
</dialog>

<style>
  .welfare-leave-dialog {
    position: fixed;
    inset: 0;
    margin: auto;
  }

  .welfare-leave-dialog::backdrop {
    background: rgb(36 39 31 / 25%);
  }

  .welfare-fields {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .notes-field {
    grid-column: 1 / -1;
  }

  .notes-field textarea {
    min-height: 128px;
  }

  @media (min-width: 961px) {
    .welfare-fields > .field:nth-child(-n + 3) {
      align-self: end;
    }
  }

  @media (max-width: 960px) {
    .welfare-fields {
      grid-template-columns: minmax(0, 1fr);
    }

    .notes-field {
      grid-column: auto;
    }
  }

  @media (max-width: 640px) {
    .welfare-leave-dialog {
      inset: auto 0 0;
      margin: 0;
    }
  }
</style>
