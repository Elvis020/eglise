<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';

  import { calendarBounds, calendarSelection } from '$lib/calendar-period';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import V2SchoolOwnerPage from '$lib/components/v2/V2SchoolOwnerPage.svelte';
  import { activeV2Role } from '$lib/v2-roles';
  import {
    canManageSchoolEnrollments,
    canViewSchoolParticipantDetails,
    schoolStatusLabel,
    schoolStatusOptions,
    summarizeSchoolEnrollments,
    v2SchoolEnrollments,
    type SchoolEnrollmentStatus,
    type SchoolKind
  } from '$lib/v2-schools';

  let { school }: { school: SchoolKind } = $props();

  const statusFilterOptions: EgliseSelectOption[] = [
    { label: 'All statuses', value: 'all' },
    ...schoolStatusOptions
  ];

  let query = $state('');
  let statusFilter = $state<'all' | SchoolEnrollmentStatus>('all');

  const isHealing = $derived(school === 'healing');
  const title = $derived(isHealing ? 'Healing & Deliverance' : 'Marriage Counseling');
  const intro = $derived(
    isHealing
      ? 'Confidential pastoral care cohorts, intake records, and session progress.'
      : 'Pre-marital and marriage counseling cohorts, partner records, and session milestones.'
  );
  const selection = $derived(calendarSelection(page.url.searchParams));
  const periodRange = $derived(calendarBounds(selection.period, selection.anchor));
  const selectedCohort = $derived(page.url.searchParams.get('cohort'));
  const showParticipants = $derived(page.url.searchParams.get('view') === 'participants');
  const canManage = $derived(canManageSchoolEnrollments($activeV2Role));
  const canViewDetails = $derived(canViewSchoolParticipantDetails($activeV2Role));
  const periodEnrollments = $derived(
    $v2SchoolEnrollments.filter(
      (item) => item.enrolledOn >= periodRange.start && item.enrolledOn <= periodRange.end
    )
  );
  const registerEnrollments = $derived(
    periodEnrollments.filter(
      (item) =>
        item.school === school &&
        ($activeV2Role !== 'admin' || !selectedCohort || item.cohort === selectedCohort)
    )
  );
  const summary = $derived(summarizeSchoolEnrollments(registerEnrollments, school));

  const filteredEnrollments = $derived.by(() => {
    if (!canViewDetails) return [];

    const needle = query.trim().toLocaleLowerCase();

    return registerEnrollments.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!needle) return true;

      const haystack =
        `${item.participantName} ${item.partnerName} ${item.cohort} ${item.facilitator} ${item.focusArea}`.toLocaleLowerCase();

      return haystack.includes(needle);
    });
  });

  function overviewHref(): string {
    const url = new URL(page.url);

    url.searchParams.delete('view');

    return `${url.pathname}${url.search}${url.hash}`;
  }

  function participantHref(id: string): string {
    return `/home-v2/schools/${school}/participants/${id}${page.url.search}${page.url.hash}`;
  }
</script>

<svelte:head><title>{title} | Eglise</title></svelte:head>

{#if $activeV2Role === 'owner' || ($activeV2Role === 'admin' && (!selectedCohort || !showParticipants))}
  <V2SchoolOwnerPage {school} />
{:else}
  <section class="page v2-school-page records-viewport-page">
    {#if $activeV2Role === 'admin' && selectedCohort}
      <Breadcrumbs items={[{ href: overviewHref(), label: selectedCohort }]} />
    {/if}
    <header class="page-head">
      <div>
        <p class="eyebrow">Schools</p>
        <h1 tabindex="-1">
          {selectedCohort && $activeV2Role === 'admin' ? selectedCohort : title}
        </h1>
        <p class="page-intro">
          {$activeV2Role === 'admin'
            ? 'Review participants and enrollment progress for this cohort.'
            : intro}
        </p>
      </div>
      {#if canManage}
        <a class="button primary" href={`/home-v2/schools/${school}/new`}>
          <IconPlus aria-hidden="true" size={18} stroke={1.8} />
          {isHealing ? 'New intake enrollment' : 'Enroll couple or member'}
        </a>
      {/if}
    </header>

    <dl class="school-kpi-grid" aria-label={`${title} summary`}>
      <div class="school-kpi-card">
        <dt>Total enrolled</dt>
        <dd>{summary.total}</dd>
      </div>
      <div class="school-kpi-card">
        <dt>Intake</dt>
        <dd>{summary.intake}</dd>
      </div>
      <div class="school-kpi-card">
        <dt>In progress</dt>
        <dd>{summary.inProgress}</dd>
      </div>
      <div class="school-kpi-card">
        <dt>Completed</dt>
        <dd>{summary.completed}</dd>
      </div>
    </dl>

    {#if !canViewDetails}
      <section class="panel school-privacy-panel" aria-label="Privacy protection">
        <div class="privacy-icon" aria-hidden="true">
          <IconLock size={22} stroke={1.8} />
        </div>
        <div>
          <h2>Protected school records</h2>
          <p>
            Admins and school facilitators can review enrolled participants. School facilitators
            manage intake and confidential notes.
          </p>
        </div>
      </section>
    {:else}
      <section class="school-register" aria-label={`${title} participants`}>
        <RecordsTableFrame compact scrollLabel={`${title} participants`}>
          {#snippet toolbar()}
            <div class="school-toolbar">
              <div class="school-toolbar-period">
                <CalendarPeriodFilter compact />
              </div>
              <div class="field school-search">
                <label class="sr-only" for="school-search-input">Search participants</label>
                <input
                  id="school-search-input"
                  type="search"
                  bind:value={query}
                  placeholder="Search participant, cohort, or facilitator"
                />
              </div>
              <div class="field school-status-select">
                <label class="sr-only" for="school-status-filter">Status</label>
                <EgliseSelect
                  id="school-status-filter"
                  bind:value={statusFilter}
                  menuMode="floating"
                  options={statusFilterOptions}
                />
              </div>
            </div>
          {/snippet}

          {#if filteredEnrollments.length}
            <table class="directory school-table">
              <colgroup>
                <col class="school-col-participant" />
                <col class="school-col-cohort" />
                <col class="school-col-focus" />
                <col class="school-col-facilitator" />
                <col class="school-col-sessions" />
                <col class="school-col-status" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Participant</th>
                  <th scope="col">Cohort</th>
                  <th scope="col">Focus area</th>
                  <th scope="col">Facilitator</th>
                  <th scope="col">Sessions</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {#each filteredEnrollments as item (item.id)}
                  <tr
                    class="school-row"
                    onclick={(event) => {
                      if ((event.target as HTMLElement).closest('a, button')) return;

                      void goto(participantHref(item.id));
                    }}
                  >
                    <th data-label="Participant" scope="row">
                      <a
                        class="school-row-trigger"
                        href={participantHref(item.id)}
                        title={item.partnerName
                          ? `${item.participantName} & ${item.partnerName}`
                          : item.participantName}
                      >
                        {item.partnerName
                          ? `${item.participantName} & ${item.partnerName}`
                          : item.participantName}
                      </a>
                    </th>
                    <td data-label="Cohort" title={item.cohort}>{item.cohort}</td>
                    <td data-label="Focus area" title={item.focusArea}>{item.focusArea}</td>
                    <td data-label="Facilitator" title={item.facilitator}>{item.facilitator}</td>
                    <td data-label="Sessions">{item.sessionsAttended}/{item.totalSessions}</td>
                    <td data-label="Status">
                      <span class="school-status-pill" data-status={item.status}>
                        {schoolStatusLabel(item.status)}
                      </span>
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {:else}
            <div class="school-empty">
              <span class="school-empty-icon" aria-hidden="true">
                <IconSchool size={24} stroke={1.6} />
              </span>
              <div>
                <h2>No matching enrollments</h2>
                <p>
                  {canManage
                    ? `Clear your filters or enroll a new participant into ${title}.`
                    : 'Choose another period or clear your filters.'}
                </p>
              </div>
            </div>
          {/if}
        </RecordsTableFrame>
      </section>
    {/if}
  </section>
{/if}

<style>
  .v2-school-page {
    display: grid;
    gap: 16px;
    align-content: start;
  }

  .v2-school-page.records-viewport-page,
  .v2-school-page.records-viewport-page .school-register {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
  }

  .school-kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin: 0;
  }

  .school-kpi-card {
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
  }

  .school-kpi-card dt {
    font-size: 13px;
    color: var(--text-secondary);
  }

  .school-kpi-card dd {
    margin: 4px 0 0;
    font: 400 28px/1.1 var(--font-display);
    color: var(--text-primary);
  }

  .school-privacy-panel {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 20px;
  }

  .privacy-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 10px;
    background: #f8f1e7;
    color: #7c4d2b;
    flex-shrink: 0;
  }

  .school-privacy-panel h2 {
    margin: 0 0 6px;
    font-size: 18px;
  }

  .school-privacy-panel p {
    margin: 0;
    color: var(--text-secondary);
    max-width: 62ch;
  }

  .school-toolbar {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 12px;
    align-items: center;
    justify-content: space-between;
    padding: 13px 16px;
    border-bottom: 1px solid #e6e0d2;
    background: var(--surface-raised);
  }

  .school-toolbar-period {
    flex: 0 1 auto;
    min-width: 0;
  }

  .school-search {
    flex: 1 1 220px;
  }

  .school-search input {
    min-height: 40px;
    font-size: 14px;
  }

  .school-status-select {
    width: 190px;
  }

  .school-status-select :global(.eglise-select-trigger) {
    min-height: 40px;
    font-size: 14px;
  }

  .school-status-select :global(.eglise-select-listbox li) {
    min-height: 36px;
    padding: 7px 12px;
    font-size: 14px;
    white-space: nowrap;
  }

  .school-row {
    cursor: pointer;
  }

  .school-table {
    table-layout: fixed;
    width: 100%;
  }

  .school-table :global(th),
  .school-table :global(td) {
    padding: 9px 14px;
    vertical-align: middle;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .school-table :global(tbody th),
  .school-table :global(tbody td) {
    font-size: 14px;
  }

  .school-col-participant {
    width: 24%;
  }

  .school-col-cohort {
    width: 17%;
  }

  .school-col-focus {
    width: 25%;
  }

  .school-col-facilitator {
    width: 17%;
  }

  .school-col-sessions {
    width: 8%;
  }

  .school-col-status {
    width: 120px;
  }

  .school-row:hover {
    background: #f4efe3;
  }

  .school-row-trigger {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-primary);
    font: inherit;
    font-weight: 500;
    text-decoration: none;
    text-align: left;
    cursor: pointer;
  }

  .school-row-trigger:hover {
    color: var(--primary);
  }

  .school-status-pill {
    display: inline-flex;
    align-items: center;
    padding: 2px 9px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    border: 1px solid var(--border);
    background: var(--canvas);
    color: var(--text-secondary);
  }

  .school-status-pill[data-status='in-progress'] {
    border-color: #cbd5df;
    background: #edf3f8;
    color: var(--info);
  }

  .school-status-pill[data-status='completed'] {
    border-color: #c6d4c0;
    background: #eef4ec;
    color: var(--primary);
  }

  .school-empty {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 28px 20px;
  }

  .school-empty-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    border-radius: 10px;
    background: var(--surface);
    color: var(--text-secondary);
  }

  .school-empty h2 {
    margin: 0 0 4px;
    font-size: 16px;
  }

  .school-empty p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }

  @media (max-width: 960px) {
    .school-kpi-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .school-status-select {
      width: 100%;
    }
  }
</style>
