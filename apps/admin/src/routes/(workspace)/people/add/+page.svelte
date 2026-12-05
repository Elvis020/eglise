<script lang="ts">
  import { beforeNavigate, goto } from '$app/navigation';
  import { onDestroy, onMount } from 'svelte';
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconDeviceFloppy from '@tabler/icons-svelte-runes/icons/device-floppy';
  import IconEdit from '@tabler/icons-svelte-runes/icons/edit';
  import IconTrash from '@tabler/icons-svelte-runes/icons/trash';

  import {
    createPerson,
    type PersonKind,
    type PersonDetailsErrors,
    validatePersonDetails
  } from '$lib/domain';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import { useAppShellContext } from '$lib/app-shell-context';
  import PersonDetailsFields from '$lib/components/PersonDetailsFields.svelte';
  import { addPerson } from '$lib/people';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { showToast } from '$lib/toast';

  let form: HTMLFormElement;
  let leaveDialog: HTMLDialogElement;
  let dirty = false;
  let pendingNavigation: (() => void) | undefined;
  let name = '';
  let kind: PersonKind = 'person';
  let phone = '';
  let neighbourhood = '';
  let errors: PersonDetailsErrors = {};

  const appShell = useAppShellContext();
  const peopleWorkspace = usePeopleWorkspace();
  const directoryError = peopleWorkspace.error;
  const directoryLoading = peopleWorkspace.loading;
  let saveError = '';
  let saving = false;

  async function refreshDirectory(): Promise<void> {
    try {
      await peopleWorkspace.reload();
    } catch {
      // The workspace error remains visible beside the draft.
    }
  }

  function validate(): boolean {
    errors = {};

    errors = validatePersonDetails({ name, kind, phone, neighbourhood });

    return Object.keys(errors).length === 0;
  }

  async function submit(): Promise<void> {
    if (saving) return;

    if (!validate()) {
      const firstError = Object.keys(errors)[0];

      document.getElementById(firstError)?.focus();

      return;
    }

    saveError = '';

    saving = true;

    try {
      if (peopleWorkspace.isPrototype) {
        addPerson(createPerson(name, phone, neighbourhood, kind));
      } else {
        await peopleWorkspace.execute({
          person: { name, kind, phone, neighbourhood },
          type: 'create'
        });
      }
    } catch (reason) {
      saveError = reason instanceof Error ? reason.message : 'The person could not be saved.';

      return;
    } finally {
      saving = false;
    }

    dirty = false;
    showToast('Person saved.');
    void goto('/people');
  }

  function discard(): void {
    dirty = false;
    closeLeaveConfirmation();
    pendingNavigation?.();
  }

  function stay(): void {
    pendingNavigation = undefined;
    closeLeaveConfirmation();
    form.focus();
  }

  function openLeaveConfirmation(): void {
    if (!leaveDialog.open) leaveDialog.showModal();
  }

  function closeLeaveConfirmation(): void {
    if (leaveDialog.open) leaveDialog.close();
  }

  function confirmWorkspaceExit(continueExit: () => Promise<void>): boolean {
    if (!dirty) return false;

    pendingNavigation = () => {
      void continueExit();
    };
    openLeaveConfirmation();

    return true;
  }

  const unregisterWorkspaceExitGuard = appShell.registerWorkspaceExitGuard(confirmWorkspaceExit);

  onDestroy(unregisterWorkspaceExitGuard);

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
    if (!dirty || navigation.type === 'leave') return;

    navigation.cancel();
    pendingNavigation = () => {
      const destination = navigation.to?.url;

      void goto(
        destination ? `${destination.pathname}${destination.search}${destination.hash}` : '/people'
      );
    };
    openLeaveConfirmation();
  });
</script>

<svelte:head><title>Add a person | Eglise</title></svelte:head>

<section class="page">
  <Breadcrumbs items={[{ label: 'People & Membership', href: '/people' }]} />

  <header class="page-head">
    <div>
      <h1 tabindex="-1">Add a person</h1>
      <p class="page-intro">Create a person record for the church directory.</p>
    </div>
  </header>

  <form
    class="panel person-entry-form"
    bind:this={form}
    tabindex="-1"
    onsubmit={(event) => {
      event.preventDefault();
      void submit();
    }}
    oninput={() => (dirty = true)}
    novalidate
  >
    {#if Object.keys(errors).length}
      <p class="error" role="alert">Please correct the highlighted fields.</p>
    {/if}
    {#if saveError}<p class="error" role="alert">{saveError}</p>{/if}
    {#if !peopleWorkspace.isPrototype && ($directoryLoading || $directoryError)}
      <div class="notice" role={$directoryError ? 'alert' : 'status'}>
        <p>
          {$directoryError ||
            'Loading the latest people directory before this record can be saved.'}
        </p>
        <button
          class="button secondary"
          disabled={$directoryLoading || saving}
          type="button"
          onclick={() => void refreshDirectory()}>Refresh directory</button
        >
      </div>
    {/if}
    <div class="person-entry-fields">
      <PersonDetailsFields
        bind:name
        bind:kind
        bind:phone
        bind:neighbourhood
        {errors}
        onchange={() => (dirty = true)}
      />
    </div>
    <div class="form-actions person-entry-actions mobile-task-actions">
      <a class="button secondary" href="/people">
        <IconArrowLeft aria-hidden="true" size={18} stroke={1.8} />
        Cancel
      </a>
      <button
        class="button primary"
        disabled={saving || (!peopleWorkspace.isPrototype && $directoryLoading)}
        type="submit"
      >
        <IconDeviceFloppy aria-hidden="true" size={18} stroke={1.8} />
        {saving ? 'Saving…' : 'Save person'}
      </button>
    </div>
  </form>
</section>

<dialog bind:this={leaveDialog} aria-labelledby="leave-title">
  <form method="dialog">
    <p class="dialog-context">People &amp; Membership · Add a person</p>
    <h2 id="leave-title">Leave unsaved entry?</h2>
    <p>Your entry will be lost when the page refreshes. It is not stored anywhere.</p>
    <div class="dialog-actions">
      <button class="button secondary" type="button" onclick={stay}>
        <IconEdit aria-hidden="true" size={18} stroke={1.8} />
        Keep editing
      </button>
      <button class="button danger-button" type="button" onclick={discard}>
        <IconTrash aria-hidden="true" size={18} stroke={1.8} />
        Discard entry
      </button>
    </div>
  </form>
</dialog>
