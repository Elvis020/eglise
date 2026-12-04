<script lang="ts">
  import { page } from '$app/state';

  import { activeV2Role } from '$lib/v2-roles';

  import { calendarBounds, calendarSelection } from '$lib/calendar-period';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import CalendarPeriodFilter from '$lib/components/CalendarPeriodFilter.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import {
    summarizeSchoolCohorts,
    summarizeSchoolEnrollments,
    v2SchoolEnrollments,
    type SchoolKind
  } from '$lib/v2-schools';

  let { school }: { school: SchoolKind } = $props();

  const title = $derived(school === 'healing' ? 'Healing & Deliverance' : 'Marriage Counseling');
  const range = $derived.by(() => {
    const selection = calendarSelection(page.url.searchParams);

    return calendarBounds(selection.period, selection.anchor);
  });
  const records = $derived(
    $v2SchoolEnrollments.filter(
      (record) => record.enrolledOn >= range.start && record.enrolledOn <= range.end
    )
  );
  const summary = $derived(summarizeSchoolEnrollments(records, school));
  const cohorts = $derived(summarizeSchoolCohorts(records, school));
  const selectedName = $derived(page.url.searchParams.get('cohort'));
  const selected = $derived(cohorts.find((cohort) => cohort.cohort === selectedName));

  function participantsHref(): string {
    const url = new URL(page.url);

    url.searchParams.set('view', 'participants');

    return `${url.pathname}${url.search}${url.hash}`;
  }

  function cohortHref(name?: string): string {
    const url = new URL(page.url);

    url.searchParams.delete('view');

    if (name) url.searchParams.set('cohort', name);
    else url.searchParams.delete('cohort');

    return `${url.pathname}${url.search}${url.hash}`;
  }
</script>

<section class="page owner-school-page">
  {#if selectedName}
    <Breadcrumbs items={[{ href: cohortHref(), label: title }]} />
  {/if}
  <header class="page-head">
    <div>
      <p class="eyebrow">Schools{selectedName ? ` · ${title}` : ''}</p>
      <h1 tabindex="-1">{selectedName ?? title}</h1>
      {#if !selectedName}
        <p class="page-intro">Review progress for the cohorts enrolled in the selected period.</p>
      {/if}
    </div>
  </header>

  <div class="period-bar">
    <CalendarPeriodFilter compact />
  </div>

  {#if selectedName}
    {#if selected}
      <section class="panel cohort-detail" aria-labelledby="cohort-summary-heading">
        <div class="detail-heading">
          <div>
            <h2 id="cohort-summary-heading">Cohort progress</h2>
            <p>
              {selected.total} enrolled · {selected.intake + selected.inProgress} active · {selected.completed}
              completed
            </p>
          </div>
          <p class="stage">{selected.intake} in intake · {selected.inProgress} in progress</p>
        </div>
        {#if $activeV2Role === 'admin'}
          <a class="button secondary" href={participantsHref()}
            >View {selected.total} participants</a
          >
        {/if}
        <div class="session-summary">
          <h3>Session progress</h3>
          <p>
            <strong>{selected.sessionsAttended}</strong> recorded of {selected.sessionsPlanned} planned
            · {selected.sessionsRemaining} remaining
          </p>
          <progress
            aria-label="Recorded session credits"
            value={Math.min(selected.sessionsAttended, selected.sessionsPlanned)}
            max={Math.max(1, selected.sessionsPlanned)}
          ></progress>
          <p class="session-note">
            Completed enrollments receive credit for their full planned session count.
          </p>
        </div>
        <div class="breakdowns">
          <section aria-labelledby="facilitators-heading">
            <h3 id="facilitators-heading">Facilitator workload</h3>
            <p>Active and total assigned enrollments</p>
            <dl class="breakdown-list">
              {#each selected.facilitators as facilitator (facilitator.name)}
                <div>
                  <dt>{facilitator.name}</dt>
                  <dd>{facilitator.active} active / {facilitator.total} total</dd>
                </div>
              {/each}
            </dl>
          </section>
          <section aria-labelledby="focus-heading">
            <h3 id="focus-heading">Programme focus</h3>
            <p>Enrollments by focus area</p>
            <dl class="breakdown-list">
              {#each selected.focusAreas as focus (focus.name)}
                <div>
                  <dt>{focus.name}</dt>
                  <dd>{focus.total}</dd>
                </div>
              {/each}
            </dl>
          </section>
        </div>
      </section>
    {:else}
      <div class="panel empty">
        <h2>No enrollments in this cohort</h2>
        <p>Choose another period or return to the cohort overview.</p>
        <a href={cohortHref()}>View all cohorts</a>
      </div>
    {/if}
  {:else}
    <dl class="metrics" aria-label={`${title} summary`}>
      <div>
        <dt>Total enrolled</dt>
        <dd>{summary.total}</dd>
      </div>
      <div>
        <dt>Intake</dt>
        <dd>{summary.intake}</dd>
      </div>
      <div>
        <dt>In progress</dt>
        <dd>{summary.inProgress}</dd>
      </div>
      <div>
        <dt>Completed</dt>
        <dd>{summary.completed}</dd>
      </div>
    </dl>
    <section aria-labelledby="cohorts-heading">
      <div class="section-heading">
        <h2 id="cohorts-heading">Cohorts</h2>
        <p>Select a cohort to review its progress and programme focus.</p>
      </div>
      <RecordsTableFrame compact scrollLabel={`${title} cohorts`}>
        {#if cohorts.length}
          <table class="directory cohort-table">
            <thead
              ><tr
                ><th scope="col">Cohort</th><th scope="col">Enrolled</th><th scope="col">Intake</th
                ><th scope="col">In progress</th><th scope="col">Completed</th><th scope="col"
                  >Session progress</th
                ></tr
              ></thead
            >
            <tbody>
              {#each cohorts as cohort (cohort.cohort)}
                <tr
                  ><th scope="row" data-label="Cohort"
                    ><a href={cohortHref(cohort.cohort)}>{cohort.cohort}</a></th
                  ><td data-label="Enrolled">{cohort.total}</td><td data-label="Intake"
                    >{cohort.intake}</td
                  ><td data-label="In progress">{cohort.inProgress}</td><td data-label="Completed"
                    >{cohort.completed}</td
                  ><td data-label="Session progress"
                    >{cohort.sessionsAttended} / {cohort.sessionsPlanned}</td
                  ></tr
                >
              {/each}
            </tbody>
          </table>
        {:else}
          <div class="empty">
            <h2>No enrollments in this period</h2>
            <p>Choose another period to view cohorts.</p>
          </div>
        {/if}
      </RecordsTableFrame>
    </section>
  {/if}
  <p class="privacy-note">
    Sample school register. School facilitators manage enrollments and confidential notes.
  </p>
</section>

<style>
  .owner-school-page {
    display: grid;
    gap: 16px;
    align-content: start;
  }
  .period-bar {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
    align-items: center;
    justify-content: space-between;
  }
  .section-heading p,
  .privacy-note,
  .empty p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 10px;
    margin: 0;
  }
  .metrics div {
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--surface-raised);
  }
  .metrics dt {
    font-size: 13px;
    color: var(--text-secondary);
  }
  .metrics dd {
    margin: 4px 0 0;
    font: 400 28px/1.1 var(--font-display);
  }
  .section-heading {
    margin: 8px 0 12px;
  }
  .section-heading h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }
  .cohort-table {
    width: 100%;
  }
  .cohort-table th,
  .cohort-table td {
    padding: 9px 14px;
  }
  .cohort-table a {
    color: var(--text-primary);
    text-decoration: none;
  }
  .cohort-table a:hover {
    color: var(--primary);
    text-decoration: underline;
  }
  .cohort-detail,
  .empty {
    padding: 20px;
  }
  .detail-heading {
    display: flex;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px 24px;
  }
  .detail-heading h2,
  .cohort-detail h3 {
    margin: 0 0 4px;
    font-size: 16px;
  }
  .cohort-detail p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .session-summary,
  .breakdowns {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--border);
  }
  .session-summary strong {
    color: var(--text-primary);
    font-size: 20px;
  }
  .session-summary progress {
    display: block;
    width: 100%;
    height: 6px;
    margin-top: 10px;
    overflow: hidden;
    border: 0;
    border-radius: 6px;
    background: var(--surface);
    color: var(--primary);
  }
  .session-summary progress::-webkit-progress-bar {
    background: var(--surface);
  }
  .session-summary progress::-webkit-progress-value {
    background: var(--primary);
  }
  .session-summary progress::-moz-progress-bar {
    background: var(--primary);
  }
  .session-summary .session-note {
    margin-top: 4px;
  }
  .breakdowns {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }
  .breakdown-list {
    margin: 8px 0 0;
  }
  .breakdown-list div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
    font-size: 14px;
  }
  .breakdown-list dt {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .breakdown-list dd {
    margin: 0;
    flex-shrink: 0;
    font-weight: 600;
  }
  .empty h2 {
    margin: 0 0 4px;
    font-size: 16px;
  }
  .empty a {
    display: inline-block;
    margin-top: 12px;
  }
  @media (max-width: 960px) {
    .metrics {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .breakdowns {
      grid-template-columns: 1fr;
    }
  }
</style>
