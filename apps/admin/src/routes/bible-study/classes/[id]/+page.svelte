<script lang="ts">
  import { page } from '$app/state';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import PersonPicker from '$lib/components/PersonPicker.svelte';
  import StudyClassForm, { type StudyClassDraft } from '$lib/components/StudyClassForm.svelte';
  import StudyRosterMember from '$lib/components/StudyRosterMember.svelte';
  import type { Person } from '$lib/domain';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import {
    formatStudyDate,
    studyDurationLabel,
    type StudyClass,
    type StudyCommand
  } from '$lib/study-classes';
  import { useStudyWorkspace } from '$lib/study-workspace';

  const workspace = useStudyWorkspace();
  const peopleWorkspace = usePeopleWorkspace();
  const people = peopleWorkspace.people;
  const register = workspace.register;
  const loading = workspace.loading;
  const workspaceError = workspace.error;
  const classId = $derived(page.params.id);
  const studyClass = $derived($register.classes.find((item) => item.id === classId));
  const nextClasses = $derived(
    studyClass ? $register.classes.filter((item) => item.level === studyClass.level + 1) : []
  );
  let error = $state('');
  let busy = $state(false);
  let editingClass = $state(false);
  let selectedPersonId = $state('');
  let enrolmentRemark = $state('');
  let formClassId = $state('');
  let draft = $state<StudyClassDraft>({
    groupName: '',
    startsOn: '',
    level: '1',
    duration: 6,
    durationUnit: 'weeks',
    remark: ''
  });

  $effect(() => {
    if (!studyClass || formClassId === studyClass.id) return;
    formClassId = studyClass.id;
    editingClass = false;
    error = '';
    selectedPersonId = '';
    enrolmentRemark = '';
    draft = {
      groupName: studyClass.groupName,
      startsOn: studyClass.startsOn,
      level: String(studyClass.level) as StudyClassDraft['level'],
      duration: studyClass.duration,
      durationUnit: studyClass.durationUnit,
      remark: studyClass.remark
    };
  });

  const today = () => new Date().toISOString().slice(0, 10);
  function isDue(item: StudyClass): boolean {
    return today() >= item.endsOn;
  }
  function personName(personId: string): string {
    return $people.find((person) => person.id === personId)?.name ?? 'Person record unavailable';
  }
  async function createDirectoryPerson(person: Person): Promise<string> {
    const result = await peopleWorkspace.execute({
      person: {
        kind: person.kind,
        name: person.name,
        neighbourhood: person.neighbourhood,
        phone: person.phone
      },
      type: 'create'
    });
    const createdId = result.createdIds[0];

    if (!createdId) throw new Error('The new person was not returned by the directory.');

    return createdId;
  }
  async function run(command: StudyCommand): Promise<boolean> {
    error = '';
    busy = true;
    try {
      await workspace.execute(command);

      return true;
    } catch (reason) {
      error = reason instanceof Error ? reason.message : 'The class could not be updated.';

      return false;
    } finally {
      busy = false;
    }
  }
  async function saveClass(): Promise<void> {
    if (!studyClass || busy) return;
    if (!draft.groupName.trim() || !draft.startsOn || draft.duration < 1) {
      error = 'Add a class name, start date, and positive duration.';

      return;
    }
    if (
      await run({
        type: 'edit-class',
        classId: studyClass.id,
        groupName: draft.groupName.trim(),
        level: Number(draft.level) as 1 | 2 | 3,
        startsOn: draft.startsOn,
        duration: draft.duration,
        durationUnit: draft.durationUnit,
        remark: draft.remark.trim()
      })
    )
      editingClass = false;
  }
  async function enrol(): Promise<void> {
    if (!studyClass || !selectedPersonId) {
      error = 'Choose a person before enrolling them.';

      return;
    }
    if (
      await run({
        type: 'enrol-member',
        classId: studyClass.id,
        memberId: crypto.randomUUID(),
        personId: selectedPersonId,
        stageRemark: enrolmentRemark.trim(),
        enrolledOn: today()
      })
    ) {
      selectedPersonId = '';
      enrolmentRemark = '';
    }
  }
</script>

<svelte:head><title>{studyClass?.groupName ?? 'Bible Study class'} | Eglise</title></svelte:head>

<section class="page class-page">
  <Breadcrumbs
    items={[
      { label: 'Bible Study', href: '/bible-study' },
      { label: studyClass?.groupName ?? 'Class' }
    ]}
  />
  {#if !workspace.canManage}
    <header class="page-head">
      <div>
        <h1 tabindex="-1">Bible Study materials</h1>
        <p class="page-intro">Class and learner records are available only to administrators.</p>
      </div>
    </header>
    <a class="button secondary" href="/bible-study">Return to Bible Study materials</a>
  {:else if $loading && !studyClass}<p class="empty-state-copy">Loading class…</p>
  {:else if !studyClass}<p class="empty-state-copy">
      This class was not found. <a href="/bible-study">Return to Bible Study</a>
    </p>
  {:else}
    <header class="page-head">
      <div>
        <p class="eyebrow">Level {studyClass.level}</p>
        <h1 tabindex="-1">{studyClass.groupName}</h1>
        <p class="page-intro">
          {formatStudyDate(studyClass.startsOn)} to {formatStudyDate(studyClass.endsOn)} · {studyDurationLabel(
            studyClass.duration,
            studyClass.durationUnit
          )}
        </p>
        {#if studyClass.remark}<p class="class-remark">{studyClass.remark}</p>{/if}
      </div>
      <button
        class="button secondary"
        disabled={busy}
        onclick={() => (editingClass = !editingClass)}
        type="button">{editingClass ? 'Close class editor' : 'Edit class details'}</button
      >
    </header>
    {#if $workspaceError}<div class="class-error" role="alert">
        <p>{$workspaceError}</p>
        <button
          class="button secondary"
          disabled={busy}
          type="button"
          onclick={() => workspace.reload()}>Retry loading class</button
        >
      </div>{/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if editingClass}<section class="class-section panel" aria-labelledby="edit-class-heading">
        <div>
          <p class="eyebrow">Class details</p>
          <h2 id="edit-class-heading">Edit this class</h2>
        </div>
        <StudyClassForm
          bind:draft
          disableLevel={studyClass.members.length > 0}
          disabled={busy}
          onsubmit={saveClass}
          submitLabel={busy ? 'Saving class…' : 'Save class details'}
        />
      </section>{/if}
    <section class="class-section panel">
      <h2>Enrol a person</h2>
      <PersonPicker
        bind:value={selectedPersonId}
        directory={people}
        id="study-person"
        label="Find a person to enrol"
        oncreate={peopleWorkspace.isPrototype ? undefined : createDirectoryPerson}
      />
      <div class="field">
        <label for="enrolment-remark">Enrolment remark <span>(optional)</span></label><textarea
          bind:value={enrolmentRemark}
          id="enrolment-remark"
          rows="3"
        ></textarea>
      </div>
      <button
        class="button primary"
        disabled={busy || !selectedPersonId}
        onclick={enrol}
        type="button">Enrol person</button
      >
    </section>
    <section class="class-section">
      <div>
        <p class="eyebrow">Sensitive roster</p>
        <h2>People in this class</h2>
      </div>
      {#if studyClass.members.length}<div class="roster-list">
          {#each studyClass.members as member (member.id)}<StudyRosterMember
              {busy}
              due={isDue(studyClass)}
              {member}
              {nextClasses}
              oncommand={run}
              personName={personName(member.personId)}
              {studyClass}
            />{/each}
        </div>{:else}<p class="empty-state-copy">No one has been enrolled in this class.</p>{/if}
    </section>
  {/if}
</section>

<style>
  .class-page,
  .class-section {
    display: grid;
    gap: 24px;
  }
  .class-page {
    max-width: 980px;
  }
  .page-head {
    display: flex;
    gap: 16px;
    align-items: start;
    justify-content: space-between;
  }
  .panel {
    padding: 24px;
  }
  .class-remark {
    color: var(--text-secondary);
  }
  textarea {
    width: 100%;
    padding: 9px 11px;
    border: 2px solid var(--border);
    border-radius: 8px;
    background: var(--surface-raised);
  }
  textarea:focus {
    outline: 0;
    border-color: var(--primary);
    box-shadow: 0 0 0 2px rgb(49 84 59 / 12%);
  }
  .class-error {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    padding: 12px;
    border: 1px solid var(--danger);
    border-radius: 8px;
  }
  .class-error p {
    margin: 0;
  }
  .roster-list {
    border-top: 1px solid var(--border);
  }
  @media (max-width: 960px) {
    .panel {
      padding: 16px;
    }
    .page-head {
      display: grid;
    }
    .page-head .button,
    .panel > .button {
      width: 100%;
      justify-content: center;
    }
  }
</style>
