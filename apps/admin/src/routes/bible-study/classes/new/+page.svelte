<script lang="ts">
  import { goto } from '$app/navigation';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import StudyClassForm, { type StudyClassDraft } from '$lib/components/StudyClassForm.svelte';
  import { useStudyWorkspace } from '$lib/study-workspace';
  import { showToast } from '$lib/toast';

  const workspace = useStudyWorkspace();
  const workspaceError = workspace.error;
  const workspaceLoading = workspace.loading;
  const workspaceReady = workspace.ready;
  let error = $state('');
  let saving = $state(false);
  let draft = $state<StudyClassDraft>({
    groupName: '',
    startsOn: '',
    level: '1',
    duration: 6,
    durationUnit: 'weeks',
    remark: ''
  });

  async function save(): Promise<void> {
    if (!workspace.canManage || saving || (!workspace.isPilot && !$workspaceReady)) return;

    error = '';
    if (!draft.groupName.trim() || !draft.startsOn || draft.duration < 1) {
      error = 'Add a class name, level, start date, and duration.';

      return;
    }
    saving = true;

    try {
      await workspace.execute({
        type: 'create-class',
        id: crypto.randomUUID(),
        groupName: draft.groupName.trim(),
        startsOn: draft.startsOn,
        duration: draft.duration,
        durationUnit: draft.durationUnit,
        remark: draft.remark.trim(),
        level: Number(draft.level) as 1 | 2 | 3
      });
      showToast('Bible Study class created.');
      await goto('/bible-study');
    } catch (reason) {
      error = reason instanceof Error ? reason.message : 'The class could not be saved.';
    } finally {
      saving = false;
    }
  }

  async function refreshRegister(): Promise<void> {
    try {
      await workspace.reload();
    } catch {
      // The workspace error stays beside the unfinished class draft.
    }
  }
</script>

<svelte:head><title>New Bible Study class | Eglise</title></svelte:head>

<section class="page class-entry-page">
  <Breadcrumbs items={[{ label: 'Bible Study', href: '/bible-study' }, { label: 'New class' }]} />
  <header class="page-head">
    <div>
      <h1 tabindex="-1">Create a Bible Study class</h1>
      <p class="page-intro">Set the shared schedule before enrolling learners.</p>
    </div>
  </header>
  {#if !workspace.canManage}
    <p class="notice" role="alert">Only administrators can create Bible Study classes.</p>
    <a class="button secondary" href="/bible-study">Return to Bible Study</a>
  {:else}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if !workspace.isPilot && (!$workspaceReady || $workspaceError)}
      <div class="notice" role={$workspaceError ? 'alert' : 'status'}>
        <p>
          {$workspaceError ||
            'Loading the latest Bible Study register before this class can be saved.'}
        </p>
        <button
          class="button secondary"
          disabled={$workspaceLoading || saving}
          type="button"
          onclick={() => void refreshRegister()}>Refresh register</button
        >
      </div>
    {/if}
    <div class="panel">
      <StudyClassForm
        bind:draft
        cancelHref="/bible-study"
        disabled={saving}
        onsubmit={save}
        submitDisabled={!workspace.isPilot && !$workspaceReady}
        submitLabel={saving ? 'Creating class…' : 'Create class'}
      />
    </div>
  {/if}
</section>

<style>
  .class-entry-page {
    max-width: 840px;
  }
  .panel {
    padding: 24px;
  }
  @media (max-width: 960px) {
    .panel {
      padding: 16px;
    }
  }
</style>
