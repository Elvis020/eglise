<script lang="ts">
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import {
    formatStudyDate,
    type StudyClass,
    type StudyClassMember,
    type StudyCommand,
    type StudyDecision
  } from '$lib/study-classes';

  let {
    busy = false,
    due,
    member,
    nextClasses,
    oncommand,
    personName,
    studyClass
  }: {
    busy?: boolean;
    due: boolean;
    member: StudyClassMember;
    nextClasses: StudyClass[];
    oncommand: (command: StudyCommand) => Promise<boolean>;
    personName: string;
    studyClass: StudyClass;
  } = $props();

  let editingRemark = $state(false);
  let stageRemark = $state('');
  let decisionRemark = $state('');
  let selectedDestinationId = $state('');
  const today = () => new Date().toISOString().slice(0, 10);
  const destinationOptions = $derived<EgliseSelectOption[]>(
    nextClasses.map((item) => ({
      value: item.id,
      label: `${item.groupName} · Level ${item.level}`
    }))
  );

  function outcomeLabel(decision: StudyDecision): string {
    if (decision.decision === 'keep') return 'Stayed in this level';
    if (decision.decision === 'promote') return 'Promoted to the next level';

    return 'Graduated from Bible Study';
  }

  function startEditingRemark(): void {
    stageRemark = member.stageRemark;
    editingRemark = true;
  }

  async function saveStageRemark(): Promise<void> {
    if (
      await oncommand({
        type: 'edit-member',
        classId: studyClass.id,
        memberId: member.id,
        stageRemark: stageRemark.trim()
      })
    ) {
      editingRemark = false;
    }
  }

  async function record(decision: 'keep-member' | 'graduate-member'): Promise<void> {
    if (
      await oncommand({
        type: decision,
        classId: studyClass.id,
        memberId: member.id,
        decisionId: crypto.randomUUID(),
        recordedOn: today(),
        remark: decisionRemark.trim()
      })
    ) {
      decisionRemark = '';
    }
  }

  async function promote(): Promise<void> {
    if (!selectedDestinationId) return;

    if (
      await oncommand({
        type: 'promote-member',
        classId: studyClass.id,
        memberId: member.id,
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

<article class="roster-row">
  <div class="roster-summary">
    <h3>{personName}</h3>
    <p>
      Level {member.stage} · enrolled {formatStudyDate(member.enrolledOn)} · {member.status ===
      'active'
        ? 'Active'
        : member.status === 'promoted'
          ? 'Promoted'
          : 'Graduated'}
    </p>
    {#if editingRemark}
      <div class="field">
        <label for={`stage-remark-${member.id}`}>Stage remark <span>(optional)</span></label>
        <textarea bind:value={stageRemark} id={`stage-remark-${member.id}`} maxlength="500" rows="3"
        ></textarea>
      </div>
      <div class="inline-actions">
        <button
          class="button secondary"
          disabled={busy}
          onclick={() => (editingRemark = false)}
          type="button">Cancel</button
        >
        <button class="button secondary" disabled={busy} onclick={saveStageRemark} type="button"
          >Save stage remark</button
        >
      </div>
    {:else}
      {#if member.stageRemark}<p class="remark">Remark: {member.stageRemark}</p>{/if}
      <button class="text-action" disabled={busy} onclick={startEditingRemark} type="button"
        >Edit stage remark</button
      >
    {/if}
  </div>

  {#if member.status === 'active'}
    <div class="roster-actions">
      {#if due}
        <div class="field">
          <label for={`decision-remark-${member.id}`}>Decision remark <span>(optional)</span></label
          >
          <textarea bind:value={decisionRemark} id={`decision-remark-${member.id}`} rows="2"
          ></textarea>
        </div>
        <button
          class="button secondary"
          disabled={busy}
          onclick={() => record('keep-member')}
          type="button">Keep in level</button
        >
        {#if studyClass.level < 3}
          {#if nextClasses.length}
            <div class="field">
              <label for={`promotion-${member.id}`}>Next-level class</label>
              <EgliseSelect
                bind:value={selectedDestinationId}
                disabled={busy}
                id={`promotion-${member.id}`}
                options={destinationOptions}
              />
            </div>
            <button class="button secondary" disabled={busy} onclick={promote} type="button"
              >Promote to selected class</button
            >
          {:else}
            <p class="help">
              Create a level {studyClass.level + 1} class before promoting this person.
            </p>
          {/if}
        {:else}
          <button
            class="button secondary"
            disabled={busy}
            onclick={() => record('graduate-member')}
            type="button">Graduate</button
          >
        {/if}
      {:else}
        <p class="help">Decisions become available on {formatStudyDate(studyClass.endsOn)}.</p>
      {/if}
    </div>
  {/if}

  {#if member.decisions.length}
    <details>
      <summary>Stage history</summary>
      <ol>
        {#each member.decisions as decision (decision.id)}
          <li>
            <strong>{outcomeLabel(decision)}</strong> · {formatStudyDate(decision.recordedOn)}
            {#if decision.remark}<span> — {decision.remark}</span>{/if}
          </li>
        {/each}
      </ol>
    </details>
  {/if}
</article>

<style>
  .roster-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(280px, 0.8fr);
    gap: 16px;
    padding: 16px 0;
    border-bottom: 1px solid var(--border);
  }
  .roster-summary,
  .roster-actions {
    display: grid;
    gap: 12px;
    align-content: start;
  }
  h3,
  p {
    margin: 0;
  }
  .remark {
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
  .inline-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .text-action {
    justify-self: start;
    padding: 0;
    border: 0;
    color: var(--primary);
    background: transparent;
    font: inherit;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .text-action:focus-visible {
    outline: 2px solid var(--primary);
    outline-offset: 3px;
  }
  details {
    grid-column: 1 / -1;
  }
  ol {
    margin-bottom: 0;
    padding-left: 20px;
  }
  @media (max-width: 960px) {
    .roster-row {
      grid-template-columns: 1fr;
    }
    .roster-actions .button {
      width: 100%;
      justify-content: center;
    }
  }
</style>
