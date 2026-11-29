<script lang="ts">
  import IconChevronRight from '@tabler/icons-svelte-runes/icons/chevron-right';
  import IconPencil from '@tabler/icons-svelte-runes/icons/pencil';

  import { formatStudyDate, type StudyClassMember } from '$lib/study-classes';

  let {
    due,
    member,
    onopen,
    personName
  }: {
    due: boolean;
    member: StudyClassMember;
    onopen: (member: StudyClassMember, trigger: HTMLButtonElement, focusRemark?: boolean) => void;
    personName: string;
  } = $props();

  function statusLabel(): string {
    if (member.status === 'promoted') return 'Promoted';
    if (member.status === 'graduated') return 'Graduated';
    if (due) return 'Review due';

    return 'Active';
  }
</script>

<tr class="record-row roster-member-row">
  <th scope="row" data-label="Learner">
    <button
      class="record-row-title learner-button"
      type="button"
      onclick={(event) => onopen(member, event.currentTarget)}
    >
      <span>{personName}</span><span class="sr-only"> — view learner record</span>
    </button>
  </th>
  <td data-label="Enrolled">{formatStudyDate(member.enrolledOn)}</td>
  <td class="remark-cell" data-label="Remark"
    ><span title={member.stageRemark}>{member.stageRemark || '—'}</span></td
  >
  <td data-label="Status">
    <span class:review-due={due && member.status === 'active'} class="status-label"
      >{statusLabel()}</span
    >
  </td>
  <td data-label="Actions">
    <div class="row-actions">
      <button
        aria-label={`Edit stage remark for ${personName}`}
        class="icon-button"
        type="button"
        onclick={(event) => onopen(member, event.currentTarget, true)}
      >
        <IconPencil aria-hidden="true" size={17} stroke={2} /><span class="sr-only"
          >Edit stage remark</span
        >
      </button>
      <button
        aria-label={`Review ${personName}`}
        class="icon-button"
        type="button"
        onclick={(event) => onopen(member, event.currentTarget)}
      >
        <IconChevronRight aria-hidden="true" size={18} stroke={2} /><span class="sr-only"
          >Review learner</span
        >
      </button>
    </div>
  </td>
</tr>

<style>
  .learner-button {
    display: inline;
    max-width: 100%;
    padding: 0;
    overflow: hidden;
    border: 0;
    color: var(--text-primary);
    background: transparent;
    font: inherit;
    text-align: left;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
    cursor: pointer;
  }
  .learner-button:hover {
    color: var(--primary);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .learner-button:focus-visible,
  .icon-button:focus-visible {
    outline: 2px solid var(--info);
    outline-offset: 3px;
  }
  .status-label {
    color: var(--text-secondary);
  }
  .review-due {
    color: var(--warning);
    font-weight: 600;
  }
  .remark-cell span {
    display: block;
    max-width: 22rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row-actions {
    display: flex;
    justify-content: flex-end;
  }
  .icon-button {
    display: inline-grid;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 8px;
    color: var(--primary);
    background: transparent;
    place-items: center;
    cursor: pointer;
  }
  .icon-button:hover {
    background: var(--surface);
  }
  @media (max-width: 960px) {
    .row-actions {
      justify-content: flex-start;
    }
    .icon-button {
      width: 44px;
      height: 44px;
    }
  }
</style>
