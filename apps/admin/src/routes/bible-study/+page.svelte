<script lang="ts">
  import IconBook2 from '@tabler/icons-svelte-runes/icons/book-2';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';

  import { studyMaterialFormatLabel, studyMaterials } from '$lib/bible-study';
  import { formatStudyDate } from '$lib/study-classes';
  import { useStudyWorkspace } from '$lib/study-workspace';

  const workspace = useStudyWorkspace();
  const register = workspace.register;
  const ready = workspace.ready;
  const workspaceError = workspace.error;
  const classes = $derived(
    [...$register.classes].sort(
      (left, right) =>
        left.level - right.level ||
        left.startsOn.localeCompare(right.startsOn) ||
        left.groupName.localeCompare(right.groupName)
    )
  );
</script>

<svelte:head><title>Bible Study | Eglise</title></svelte:head>

<section class="page bible-study-page">
  <header class="page-head bible-study-page-head">
    <div>
      <p class="eyebrow">Bible Study</p>
      <h1 tabindex="-1">Bible Study classes and materials</h1>
      <p class="page-intro">
        Set up ordered learning classes, enroll people, and keep sermon-derived material together.
      </p>
    </div>
    <div class="bible-study-actions">
      {#if workspace.canManage}<a class="button primary" href="/bible-study/classes/new"
          ><IconPlus aria-hidden="true" size={18} stroke={1.8} />Create class</a
        >{/if}
      <a class="button secondary" href="/bible-study/new"
        ><IconPlus aria-hidden="true" size={18} stroke={1.8} />Add material</a
      >
    </div>
  </header>

  {#if workspace.isPilot}<aside
      aria-labelledby="bible-study-boundary-title"
      class="bible-study-boundary"
    >
      <div>
        <p class="eyebrow">Prototype data</p>
        <h2 id="bible-study-boundary-title">Sample classes and people</h2>
      </div>
      <p>
        Sample classes, learners, and materials reset when you refresh. They are separate from the
        church’s permanent register.
      </p>
    </aside>{/if}

  {#if workspace.canManage}<section
      aria-labelledby="study-class-list-title"
      class="study-material-list-section"
    >
      <div class="study-material-section-heading">
        <p class="eyebrow">Class register</p>
        <h2 id="study-class-list-title">Active learning classes</h2>
      </div>
      {#if $workspaceError}<div class="study-load-error" role="alert">
          <p>{$workspaceError}</p>
          <button
            class="button secondary"
            type="button"
            onclick={() => void workspace.reload().catch(() => {})}>Retry loading classes</button
          >
        </div>{/if}
      {#if !$ready && !$workspaceError}
        <PageSkeleton routeId="/bible-study" section="study-list" />
      {:else if classes.length}
        <div class="study-material-table-wrap">
          <table class="study-material-table">
            <thead
              ><tr
                ><th scope="col">Class</th><th scope="col">Schedule</th><th scope="col">Level</th
                ><th scope="col">Learners</th></tr
              ></thead
            ><tbody>
              {#each classes as studyClass (studyClass.id)}
                <tr
                  ><th data-label="Class" scope="row"
                    ><a href={`/bible-study/classes/${studyClass.id}`}>{studyClass.groupName}</a
                    >{#if studyClass.remark}<small>{studyClass.remark}</small>{/if}</th
                  ><td data-label="Schedule"
                    >{formatStudyDate(studyClass.startsOn)} to {formatStudyDate(
                      studyClass.endsOn
                    )}</td
                  ><td data-label="Level">Level {studyClass.level}</td><td data-label="Learners"
                    >{studyClass.members.length}</td
                  ></tr
                >
              {/each}
            </tbody>
          </table>
        </div>
      {:else if $ready}
        <div class="study-material-empty-state">
          <IconSchool aria-hidden="true" size={22} stroke={1.8} />
          <div>
            <h3>No Bible Study classes yet</h3>
            <p>Create a class when its three ordered levels and shared dates are ready.</p>
            {#if workspace.canManage}<a href="/bible-study/classes/new">Create a class</a>{/if}
          </div>
        </div>
      {/if}
    </section>{/if}

  <section aria-labelledby="study-material-list-title" class="study-material-list-section">
    <div class="study-material-section-heading">
      <p class="eyebrow">Material register</p>
      <h2 id="study-material-list-title">What is ready to discuss</h2>
    </div>

    {#if $studyMaterials.length}
      <div class="study-material-table-wrap">
        <table class="study-material-table">
          <thead>
            <tr>
              <th scope="col">Material</th>
              <th scope="col">Prepared from</th>
              <th scope="col">Format</th>
            </tr>
          </thead>
          <tbody>
            {#each $studyMaterials as material}
              <tr>
                <th data-label="Material" scope="row">{material.title}</th>
                <td data-label="Prepared from">{material.source}</td>
                <td data-label="Format">{studyMaterialFormatLabel(material.format)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <div class="study-material-empty-state">
        <IconBook2 aria-hidden="true" size={22} stroke={1.8} />
        <div>
          <h3>No study material has been recorded</h3>
          <p>Begin with one sermon or existing church resource the team wants to discuss.</p>
          <a href="/bible-study/new">Add material</a>
        </div>
      </div>
    {/if}
  </section>
</section>

<style>
  .bible-study-page {
    display: grid;
    gap: 40px;
  }
  .bible-study-page-head,
  .bible-study-boundary,
  .study-material-list-section {
    max-width: 1120px;
  }
  .bible-study-page-head {
    margin-bottom: 0;
  }
  .bible-study-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .study-load-error {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px;
  }
  .study-load-error p {
    margin: 0;
  }
  .study-material-table tbody th a {
    color: var(--primary);
    text-underline-offset: 3px;
  }
  .study-material-table small {
    display: block;
    margin-top: 4px;
    color: var(--text-secondary);
    font-weight: 400;
  }
  .bible-study-boundary {
    display: flex;
    gap: 32px;
    align-items: center;
    justify-content: space-between;
    padding: 20px 0;
  }
  .bible-study-boundary .eyebrow,
  .study-material-section-heading .eyebrow {
    margin-bottom: 4px;
  }
  .bible-study-boundary h2,
  .study-material-section-heading h2 {
    margin: 0;
    font: 400 30px/1.15 var(--font-display);
  }
  .bible-study-boundary > p {
    max-width: 560px;
    margin: 0;
    color: var(--text-secondary);
  }
  .study-material-list-section {
    display: grid;
    gap: 20px;
  }
  .study-material-table-wrap {
    overflow-x: auto;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .study-material-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    text-align: left;
  }
  .study-material-table th,
  .study-material-table td {
    padding: 14px 16px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }
  .study-material-table tbody tr:last-child th,
  .study-material-table tbody tr:last-child td {
    border-bottom: 0;
  }
  .study-material-table thead th {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
  }
  .study-material-table tbody th {
    font-weight: 400;
  }
  .study-material-empty-state {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 14px;
    max-width: 600px;
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .study-material-empty-state :global(svg) {
    color: var(--text-secondary);
  }
  .study-material-empty-state h3 {
    margin: 0;
    font-size: 16px;
  }
  .study-material-empty-state p {
    margin: 4px 0 0;
    color: var(--text-secondary);
  }
  .study-material-empty-state a {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    margin-top: 12px;
    color: var(--primary);
    font-weight: 600;
    text-underline-offset: 3px;
  }
  @media (max-width: 960px) {
    .bible-study-page {
      gap: 32px;
    }
    .bible-study-page-head,
    .bible-study-boundary {
      display: block;
    }
    .bible-study-page-head .bible-study-actions {
      display: grid;
      gap: 8px;
      margin-top: 16px;
    }
    .bible-study-page-head .bible-study-actions .button {
      margin-top: 0;
    }
    .bible-study-boundary > p {
      margin-top: 12px;
    }
    .study-material-table-wrap {
      overflow: visible;
      border: 0;
      border-radius: 0;
      background: transparent;
    }
    .study-material-table,
    .study-material-table tbody,
    .study-material-table tr,
    .study-material-table th,
    .study-material-table td {
      display: block;
    }
    .study-material-table thead {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }
    .study-material-table tr {
      padding: 16px 0;
      border-bottom: 1px solid var(--border);
    }
    .study-material-table th,
    .study-material-table td {
      display: grid;
      grid-template-columns: minmax(112px, 0.8fr) minmax(0, 1.2fr);
      gap: 16px;
      min-width: 0;
      padding: 5px 0;
      border: 0;
    }
    .study-material-table th::before,
    .study-material-table td::before {
      content: attr(data-label);
      color: var(--text-secondary);
      font-size: 14px;
      font-weight: 600;
    }
  }
</style>
