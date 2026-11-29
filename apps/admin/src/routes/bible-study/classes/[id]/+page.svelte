<script lang="ts">
  import { page } from '$app/state';
  import { onDestroy, tick } from 'svelte';
  import IconArrowUp from '@tabler/icons-svelte-runes/icons/arrow-up';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import StudyClassForm, { type StudyClassDraft } from '$lib/components/StudyClassForm.svelte';
  import StudyPeoplePicker from '$lib/components/StudyPeoplePicker.svelte';
  import StudyRosterMember from '$lib/components/StudyRosterMember.svelte';
  import type { Person } from '$lib/domain';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import {
    formatStudyDate,
    studyDurationLabel,
    type StudyClass,
    type StudyClassMember,
    type StudyCommand,
    type StudyDecision
  } from '$lib/study-classes';
  import { pageItems } from '$lib/directory';
  import { lockPageScroll } from '$lib/page-scroll';
  import { useStudyWorkspace } from '$lib/study-workspace';

  const workspace = useStudyWorkspace();
  const peopleWorkspace = usePeopleWorkspace();
  const people = peopleWorkspace.people;
  const peopleReady = peopleWorkspace.ready;
  const peopleError = peopleWorkspace.error;
  const register = workspace.register;
  const ready = workspace.ready;
  const workspaceError = workspace.error;
  const classId = $derived(page.params.id);
  const studyClass = $derived($register.classes.find((item) => item.id === classId));
  const nextClasses = $derived(
    studyClass ? $register.classes.filter((item) => item.level === studyClass.level + 1) : []
  );
  const activeLearnerCount = $derived(
    studyClass?.members.filter((member) => member.status === 'active').length ?? 0
  );
  const ROSTER_PAGE_SIZE = 12;
  const unavailablePersonIds = $derived(
    new Set(
      $register.classes.flatMap((group) =>
        group.members
          .filter((member) => group.id === studyClass?.id || member.status !== 'promoted')
          .map((member) => member.personId)
      )
    )
  );
  let error = $state('');
  let busy = $state(false);
  let editingClass = $state(false);
  let selectedPersonIds = $state<string[]>([]);
  let enrollmentStatus = $state('');
  let rosterPage = $state(1);
  let selectedMemberId = $state('');
  let selectedMemberTrigger = $state<HTMLButtonElement>();
  let rosterDialog = $state<HTMLDialogElement>();
  let editRemarkOnly = $state(false);
  let releaseRosterScroll: (() => void) | undefined;
  let stageRemark = $state('');
  let decisionRemark = $state('');
  let selectedDestinationId = $state('');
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
    rosterDialog?.close();
    formClassId = studyClass.id;
    editingClass = false;
    error = '';
    selectedPersonIds = [];
    enrollmentStatus = '';
    enrolmentRemark = '';
    rosterPage = 1;
    selectedMemberId = '';
    draft = {
      groupName: studyClass.groupName,
      startsOn: studyClass.startsOn,
      level: String(studyClass.level) as StudyClassDraft['level'],
      duration: studyClass.duration,
      durationUnit: studyClass.durationUnit,
      remark: studyClass.remark
    };
  });

  const pagedMembers = $derived(
    studyClass ? pageItems(studyClass.members, rosterPage, ROSTER_PAGE_SIZE) : []
  );
  const selectedMember = $derived(
    studyClass?.members.find((member) => member.id === selectedMemberId)
  );
  const destinationOptions = $derived<EgliseSelectOption[]>(
    nextClasses.map((item) => ({
      value: item.id,
      label: `${item.groupName} · Level ${item.level}`
    }))
  );
  const classesById = $derived(new Map($register.classes.map((item) => [item.id, item])));
  onDestroy(() => releaseRosterScroll?.());

  const today = () => new Date().toISOString().slice(0, 10);
  function isDue(item: StudyClass): boolean {
    return today() >= item.endsOn;
  }
  function personName(personId: string): string {
    return $people.find((person) => person.id === personId)?.name ?? 'Person record unavailable';
  }
  function outcomeLabel(decision: StudyDecision): string {
    if (decision.decision === 'keep') return 'Stayed in this level';
    if (decision.decision === 'promote') return 'Promoted to the next level';

    return 'Graduated from Bible Study';
  }
  function openMember(
    member: StudyClassMember,
    trigger: HTMLButtonElement,
    focusRemark = false
  ): void {
    if (rosterDialog?.open || busy) return;

    selectedMemberId = member.id;
    selectedMemberTrigger = trigger;
    editRemarkOnly = focusRemark;
    error = '';
    stageRemark = member.stageRemark;
    decisionRemark = '';
    selectedDestinationId = '';
    void tick().then(() => {
      if (!rosterDialog?.isConnected) return;

      rosterDialog.showModal();
      releaseRosterScroll = lockPageScroll();
      if (focusRemark) {
        rosterDialog.querySelector<HTMLTextAreaElement>('#stage-remark')?.focus({
          preventScroll: true
        });
      }
    });
  }
  function closeMember(): void {
    rosterDialog?.close();
  }
  function restoreMemberFocus(): void {
    releaseRosterScroll?.();
    releaseRosterScroll = undefined;
    if (selectedMemberTrigger?.isConnected) {
      selectedMemberTrigger.focus({ preventScroll: true });
    }
    selectedMemberTrigger = undefined;
    selectedMemberId = '';
  }
  async function createDirectoryPerson(person: Person): Promise<string> {
    if (!$peopleReady) {
      throw new Error('Reload the people directory before adding a person.');
    }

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
    if (busy) return false;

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
    if (!studyClass || busy || !$peopleReady || !selectedPersonIds.length) return;

    const count = selectedPersonIds.length;

    enrollmentStatus = '';

    if (
      await run({
        type: 'enrol-members',
        classId: studyClass.id,
        members: selectedPersonIds.map((personId) => ({ memberId: crypto.randomUUID(), personId })),
        stageRemark: enrolmentRemark.trim(),
        enrolledOn: today()
      })
    ) {
      selectedPersonIds = [];
      enrolmentRemark = '';
      enrollmentStatus = count === 1 ? 'Enrolled 1 person.' : `Enrolled ${count} people.`;
    }
  }
  async function saveStageRemark(): Promise<void> {
    if (!studyClass || !selectedMember) return;

    if (
      await run({
        type: 'edit-member',
        classId: studyClass.id,
        memberId: selectedMember.id,
        stageRemark: stageRemark.trim()
      })
    ) {
      closeMember();
    }
  }
  async function recordDecision(decision: 'keep-member' | 'graduate-member'): Promise<void> {
    if (!studyClass || !selectedMember) return;

    if (
      await run({
        type: decision,
        classId: studyClass.id,
        memberId: selectedMember.id,
        decisionId: crypto.randomUUID(),
        recordedOn: today(),
        remark: decisionRemark.trim()
      })
    ) {
      decisionRemark = '';
    }
  }
  async function promoteMember(): Promise<void> {
    if (!studyClass || !selectedMember || !selectedDestinationId) return;

    if (
      await run({
        type: 'promote-member',
        classId: studyClass.id,
        memberId: selectedMember.id,
        decisionId: crypto.randomUUID(),
        recordedOn: today(),
        remark: decisionRemark.trim(),
        destinationClassId: selectedDestinationId,
        destinationMemberId: crypto.randomUUID(),
        destinationStageRemark: '',
        destinationEnrolledOn: today()
      })
    ) {
      decisionRemark = '';
      selectedDestinationId = '';
    }
  }
</script>

<svelte:head><title>{studyClass?.groupName ?? 'Bible Study class'} | Eglise</title></svelte:head>

{#if workspace.canManage && !$ready && !$workspaceError}
  <PageSkeleton routeId="/bible-study/classes/[id]" />
{:else}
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
    {:else if $workspaceError && !studyClass}
      <header class="page-head">
        <div>
          <h1 tabindex="-1">Bible Study class unavailable</h1>
        </div>
      </header>
      <div class="study-load-error" role="alert">
        <p>{$workspaceError}</p>
        <button class="button secondary" type="button" onclick={() => workspace.reload()}
          >Retry loading class</button
        >
      </div>
    {:else if !studyClass}
      <header class="page-head">
        <div>
          <h1 tabindex="-1">Bible Study class not found</h1>
        </div>
      </header>
      <p class="empty-state-copy">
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
          <p class="class-review-status">
            {#if activeLearnerCount}
              {activeLearnerCount} active {activeLearnerCount === 1 ? 'learner' : 'learners'} ·
              {#if isDue(studyClass)}Reviews are due now.{:else}Reviews open on {formatStudyDate(
                  studyClass.endsOn
                )}.{/if}
            {:else}No active learners.{/if}
          </p>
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
            stickyMobileActions={false}
            submitLabel={busy ? 'Saving class…' : 'Save class details'}
          />
        </section>{/if}
      {#if !$peopleReady || $peopleError}
        <section aria-label="People directory" class="class-section panel">
          {#if $peopleError}
            <div class="class-error" role="alert">
              <p>{$peopleError}</p>
              <button
                class="button secondary"
                disabled={busy}
                type="button"
                onclick={() => void peopleWorkspace.reload().catch(() => {})}
                >Retry loading people</button
              >
            </div>
          {:else}
            <PageSkeleton routeId="/bible-study/classes/[id]" section="study-list" />
          {/if}
        </section>
      {/if}
      {#if $peopleReady}
        <section class="class-section panel">
          <div class="enrollment-heading">
            <h2>Enroll people</h2>
            <StudyPeoplePicker
              bind:selectedIds={selectedPersonIds}
              directory={people}
              disabled={busy}
              allowCreate={peopleWorkspace.canCreate}
              oncreate={peopleWorkspace.isPrototype ? undefined : createDirectoryPerson}
              {unavailablePersonIds}
            />
          </div>
          <div class="field">
            <label for="enrolment-remark">Enrollment remark <span>(optional)</span></label><textarea
              aria-describedby="enrollment-remark-help"
              bind:value={enrolmentRemark}
              id="enrolment-remark"
              rows="3"
            ></textarea>
            <p class="help" id="enrollment-remark-help">
              This remark applies to everyone selected.
            </p>
          </div>
          <button
            class="button primary"
            disabled={busy || !selectedPersonIds.length}
            onclick={enrol}
            type="button"
            >{selectedPersonIds.length > 1
              ? `Enroll ${selectedPersonIds.length} people`
              : selectedPersonIds.length === 1
                ? 'Enroll person'
                : 'Enroll people'}</button
          >
          {#if enrollmentStatus}<p class="help" role="status">{enrollmentStatus}</p>{/if}
        </section>
        <section class="class-section">
          <div>
            <p class="eyebrow">Sensitive roster</p>
            <h2>People in this class</h2>
          </div>
          {#if studyClass.members.length}
            <RecordsTableFrame
              compact
              scrollLabel="People in this Bible Study class"
              scrollKey={String(rosterPage)}
            >
              <table class="responsive-table roster-table">
                <thead>
                  <tr>
                    <th scope="col">Learner</th>
                    <th scope="col">Enrolled</th>
                    <th scope="col">Stage remark</th>
                    <th scope="col">Status</th>
                    <th scope="col"><span class="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {#each pagedMembers as member (member.id)}
                    <StudyRosterMember
                      due={isDue(studyClass)}
                      {member}
                      onopen={openMember}
                      personName={personName(member.personId)}
                    />
                  {/each}
                </tbody>
              </table>
              {#snippet footer()}
                <footer class="records-table-pagination">
                  <DirectoryPagination
                    bind:page={rosterPage}
                    itemLabel="learners"
                    label="Bible Study roster pagination"
                    pageSize={ROSTER_PAGE_SIZE}
                    total={studyClass.members.length}
                  />
                </footer>
              {/snippet}
            </RecordsTableFrame>
          {:else}<p class="empty-state-copy">No one has been enrolled in this class.</p>{/if}
        </section>
      {/if}
    {/if}
    <dialog
      bind:this={rosterDialog}
      aria-labelledby="roster-dialog-title"
      class="roster-dialog"
      class:remark-dialog={editRemarkOnly}
      oncancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onclose={restoreMemberFocus}
    >
      {#if selectedMember && studyClass}
        <header class="roster-dialog-head">
          <div>
            {#if editRemarkOnly}
              <h2 id="roster-dialog-title">Edit stage remark</h2>
              <p>{personName(selectedMember.personId)}</p>
            {:else}
              <h2 id="roster-dialog-title">{personName(selectedMember.personId)}</h2>
              <p>
                Level {selectedMember.stage} · enrolled {formatStudyDate(selectedMember.enrolledOn)}
              </p>
            {/if}
          </div>
          <button
            aria-label={editRemarkOnly ? 'Close stage remark' : 'Close learner record'}
            class="dialog-close"
            disabled={busy}
            type="button"
            onclick={closeMember}
          >
            <IconX aria-hidden="true" size={19} />
          </button>
        </header>
        {#if error}<p class="error" role="alert">{error}</p>{/if}
        {#if editRemarkOnly}
          <form
            class="dialog-section"
            onsubmit={(event) => {
              event.preventDefault();
              void saveStageRemark();
            }}
          >
            <label for="stage-remark">Stage remark <span>(optional)</span></label>
            <textarea
              bind:value={stageRemark}
              disabled={busy}
              id="stage-remark"
              maxlength="500"
              rows="3"
            ></textarea>
            <div class="dialog-actions remark-actions">
              <button class="button secondary" disabled={busy} onclick={closeMember} type="button">
                <IconX aria-hidden="true" size={16} />
                Cancel
              </button>
              <button class="button primary" disabled={busy} type="submit">
                <IconCheck aria-hidden="true" size={16} />
                Save stage remark
              </button>
            </div>
          </form>
        {:else}
          {#if selectedMember.transferredFrom}
            <p class="help">
              Moved from <a
                onclick={closeMember}
                href={`/bible-study/classes/${selectedMember.transferredFrom.classId}`}
                >{selectedMember.transferredFrom.groupName}, Level {selectedMember.transferredFrom
                  .level}</a
              >.
            </p>
          {/if}
          {#if selectedMember.stageRemark}
            <section class="dialog-section">
              <h3>Stage remark</h3>
              <p>{selectedMember.stageRemark}</p>
            </section>
          {/if}
          {#if selectedMember.status === 'active'}
            <section class="dialog-section">
              <div class="dialog-section-head">
                <h3>Class decision</h3>
                <p>
                  {#if isDue(studyClass)}Record the next step for this learner.{:else}Available on {formatStudyDate(
                      studyClass.endsOn
                    )}.{/if}
                </p>
              </div>
              {#if isDue(studyClass)}
                <label for="decision-remark">Decision remark <span>(optional)</span></label>
                <textarea bind:value={decisionRemark} disabled={busy} id="decision-remark" rows="2"
                ></textarea>
                <div class="dialog-actions">
                  <button
                    class="button secondary"
                    disabled={busy}
                    onclick={() => recordDecision('keep-member')}
                    type="button"
                  >
                    <IconCheck aria-hidden="true" size={16} />
                    Keep in level
                  </button>
                  {#if studyClass.level < 3}
                    {#if nextClasses.length}
                      <div class="field">
                        <label for="promotion">Next-level class</label><EgliseSelect
                          bind:value={selectedDestinationId}
                          disabled={busy}
                          id="promotion"
                          options={destinationOptions}
                        />
                      </div>
                      <button
                        class="button primary"
                        disabled={busy || !selectedDestinationId}
                        onclick={promoteMember}
                        type="button"
                      >
                        <IconArrowUp aria-hidden="true" size={16} />
                        Promote learner
                      </button>
                    {:else}<p class="help">
                        Create a level {studyClass.level + 1} class before promoting this learner.
                      </p>{/if}
                  {:else}
                    <button
                      class="button primary"
                      disabled={busy}
                      onclick={() => recordDecision('graduate-member')}
                      type="button"
                    >
                      <IconSchool aria-hidden="true" size={16} />
                      Graduate learner
                    </button>
                  {/if}
                </div>
              {/if}
            </section>
          {/if}
          {#if selectedMember.decisions.length}
            <section class="dialog-section">
              <h3>Stage history</h3>
              <ol class="stage-history">
                {#each selectedMember.decisions as decision (decision.id)}
                  <li>
                    <strong>{outcomeLabel(decision)}</strong> · {formatStudyDate(
                      decision.recordedOn
                    )}{#if decision.remark}<span>
                        — {decision.remark}</span
                      >{/if}{#if decision.source.stageRemark}<span>
                        · Stage remark: {decision.source.stageRemark}</span
                      >{/if}{#if decision.destinationClassId && classesById.get(decision.destinationClassId)}{@const destination =
                        classesById.get(decision.destinationClassId)!}<span>
                        · <a href={`/bible-study/classes/${destination.id}`} onclick={closeMember}
                          >Moved to {destination.groupName}, Level {destination.level}</a
                        ></span
                      >{/if}
                  </li>
                {/each}
              </ol>
            </section>
          {/if}
        {/if}
      {/if}
    </dialog>
  </section>
{/if}

<style>
  .class-page,
  .class-section {
    display: grid;
    gap: 24px;
  }
  .enrollment-heading {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 20px;
    align-items: center;
    justify-content: space-between;
  }
  .enrollment-heading h2 {
    margin: 0;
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
  .class-review-status {
    margin: 8px 0 0;
    color: var(--text-secondary);
  }
  .roster-dialog {
    width: min(680px, calc(100vw - 32px));
    max-height: min(780px, calc(100vh - 32px));
    padding: 0;
    overflow: auto;
    border: 1px solid var(--border);
    border-radius: 12px;
    color: var(--text-primary);
    background: var(--surface-raised);
  }
  .remark-dialog {
    width: min(440px, calc(100vw - 32px));
  }
  .roster-dialog::backdrop {
    background: rgb(36 39 31 / 22%);
  }
  .roster-dialog-head,
  .dialog-section {
    padding: 20px 24px;
  }
  .roster-dialog-head {
    display: flex;
    gap: 16px;
    align-items: start;
    justify-content: space-between;
    border-bottom: 1px solid var(--border);
  }
  .roster-dialog-head h2,
  .roster-dialog-head p,
  .dialog-section h3,
  .dialog-section p {
    margin: 0;
  }
  .roster-dialog-head > div {
    display: grid;
    gap: 4px;
  }
  .dialog-close {
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    color: var(--text-primary);
    background: transparent;
    cursor: pointer;
  }
  .dialog-close:hover {
    background: var(--surface);
  }
  .dialog-close:focus-visible {
    outline: 2px solid var(--info);
    outline-offset: 2px;
  }
  .dialog-section {
    display: grid;
    gap: 12px;
    border-bottom: 1px solid var(--border);
  }
  .dialog-section:last-child {
    border-bottom: 0;
  }
  .dialog-section-head {
    display: grid;
    gap: 4px;
  }
  .dialog-section-head p {
    color: var(--text-secondary);
  }
  .dialog-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: end;
  }
  .remark-actions {
    justify-content: flex-end;
  }
  .stage-history {
    display: grid;
    gap: 8px;
    margin: 0;
    padding-left: 20px;
  }
  .roster-table {
    table-layout: fixed;
  }
  .roster-table th:last-child {
    width: 104px;
  }
  textarea {
    width: 100%;
    padding: 9px 11px;
    border: 2px solid var(--border);
    border-radius: 8px;
    background: var(--surface-raised);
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
    .roster-dialog {
      width: 100vw;
      max-width: 100vw;
      max-height: 92dvh;
      margin: auto 0 0;
      border-right: 0;
      border-bottom: 0;
      border-left: 0;
      border-radius: 12px 12px 0 0;
    }
    .roster-dialog-head,
    .dialog-section {
      padding: 16px;
    }
    .dialog-close {
      width: 44px;
      height: 44px;
    }
    .remark-actions .button {
      flex: 1 0 auto;
    }
    .dialog-actions,
    .dialog-actions:not(.remark-actions) .button {
      width: 100%;
    }
  }
</style>
