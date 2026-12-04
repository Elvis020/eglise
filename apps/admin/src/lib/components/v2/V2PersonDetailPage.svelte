<script lang="ts">
  import { page } from '$app/state';
  import { activeV2Role } from '$lib/v2-roles';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';
  import IconMapPin from '@tabler/icons-svelte-runes/icons/map-pin';
  import IconPhone from '@tabler/icons-svelte-runes/icons/phone';

  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import PersonAvatar from '$lib/components/PersonAvatar.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { personKindLabels, type Person } from '$lib/domain';
  import {
    v2AttendanceEntries,
    v2AttendanceGroupLabel,
    wordDigestClassLabel
  } from '$lib/v2-attendance';
  import {
    canManageSchoolEnrollments,
    schoolStatusLabel,
    schoolStatusOptions,
    updateSchoolEnrollmentStatus,
    type SchoolEnrollment,
    type SchoolEnrollmentStatus
  } from '$lib/v2-schools';

  let {
    backHref,
    backLabel,
    enrollment = null,
    eyebrow = 'People',
    fallbackName = '',
    fallbackPhone = '',
    partnerPerson = null,
    person
  }: {
    backHref: string;
    backLabel: string;
    enrollment?: SchoolEnrollment | null;
    eyebrow?: string;
    fallbackName?: string;
    fallbackPhone?: string;
    partnerPerson?: Person | null;
    person: Person | null;
  } = $props();

  const canManageSchool = $derived(canManageSchoolEnrollments($activeV2Role));

  type CoupleViewScope = 'couple' | 'primary' | 'partner';

  const projectedPerson = $derived(
    page.data.authMode === 'supabase' &&
      (page.data.workspace?.role === 'facilitator' ||
        page.data.workspace?.role === 'school_facilitator')
  );

  const hasCouple = $derived(Boolean(enrollment?.partnerName));
  let viewScope = $state<CoupleViewScope>('couple');
  const activeScope = $derived<CoupleViewScope>(hasCouple ? viewScope : 'primary');

  const primaryName = $derived(person?.name ?? enrollment?.participantName ?? fallbackName);
  const partnerName = $derived(partnerPerson?.name ?? enrollment?.partnerName ?? '');
  const focusedPerson = $derived<Person | null>(activeScope === 'partner' ? partnerPerson : person);

  const displayName = $derived(
    activeScope === 'couple' && partnerName
      ? `${primaryName} & ${partnerName}`
      : activeScope === 'partner'
        ? partnerName
        : primaryName
  );
  const displayPhone = $derived(
    activeScope === 'partner'
      ? (partnerPerson?.phone ?? '')
      : (person?.phone ?? enrollment?.phone ?? fallbackPhone)
  );
  const displayKind = $derived(
    activeScope === 'couple'
      ? 'Couple'
      : focusedPerson
        ? personKindLabels[focusedPerson.kind]
        : 'Participant'
  );

  const attendanceHistory = $derived.by(() => {
    const primaryId = person?.id ?? enrollment?.personId ?? '';
    const partnerId = partnerPerson?.id ?? enrollment?.partnerPersonId ?? '';
    const targetIds =
      activeScope === 'couple'
        ? [primaryId, partnerId].filter(Boolean)
        : activeScope === 'partner'
          ? [partnerId].filter(Boolean)
          : [primaryId].filter(Boolean);

    if (!targetIds.length) return [];

    return $v2AttendanceEntries
      .map((entry) => {
        const matchedIds = targetIds.filter(
          (id) =>
            entry.attendeeIds.includes(id) ||
            entry.wordDigestSessions.some((session) => session.attendeeIds.includes(id))
        );

        if (!matchedIds.length) return null;

        const digestSessions = entry.wordDigestSessions.filter((session) =>
          targetIds.some((id) => session.attendeeIds.includes(id))
        );

        const memberLabel =
          matchedIds.length > 1 ? 'Both' : matchedIds[0] === partnerId ? partnerName : primaryName;

        return {
          date: entry.date,
          digestClasses: digestSessions.map((session) =>
            wordDigestClassLabel(session.wordDigestClass)
          ),
          facilitators: digestSessions.map((session) => session.facilitator).filter(Boolean),
          group: v2AttendanceGroupLabel(entry.group),
          id: entry.id,
          location: entry.location,
          memberLabel,
          serviceName: entry.serviceName
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  });

  const firstVisitDate = $derived.by(() => {
    const peopleToCheck =
      activeScope === 'couple'
        ? [person, partnerPerson].filter((item): item is Person => Boolean(item))
        : focusedPerson
          ? [focusedPerson]
          : [];

    const dates = peopleToCheck
      .flatMap((item) =>
        item.journey
          .filter((entry) => entry.stage === 'visitor' || entry.stage === 'first-timer')
          .map((entry) => entry.recordedOn)
      )
      .sort();

    return dates[0];
  });

  const membershipSummary = $derived.by(() => {
    if (activeScope === 'couple') {
      const primaryMember = Boolean(person?.membership.recognised);
      const partnerMember = Boolean(partnerPerson?.membership.recognised);

      if (primaryMember && partnerMember) {
        return { completed: true, detail: 'Both recognised members' };
      }

      if (primaryMember || partnerMember) {
        return { completed: true, detail: '1 of 2 recognised' };
      }

      return { completed: false, detail: 'Not yet recognised' };
    }

    return {
      completed: Boolean(focusedPerson?.membership.recognised),
      detail: focusedPerson?.membership.recognised
        ? formatDate(focusedPerson.membership.recognisedOn)
        : 'Not yet recognised'
    };
  });

  const wordDigestClassesAttended = $derived([
    ...new Set(attendanceHistory.flatMap((item) => item.digestClasses))
  ]);
  const primaryGroup = $derived(attendanceHistory[0]?.group ?? 'Not linked');
  const regularLocation = $derived(
    attendanceHistory[0]?.location ??
      (!projectedPerson ? focusedPerson?.neighbourhood : undefined) ??
      'Not specified'
  );
  const facilitatorsLinked = $derived.by(() => {
    const names = [
      ...attendanceHistory.flatMap((item) => item.facilitators),
      ...(enrollment?.facilitator ? [enrollment.facilitator] : [])
    ];

    return [...new Set(names)];
  });

  type JourneyState = 'done' | 'active' | 'upcoming';

  const earliestActivityDate = $derived.by(() => {
    const dates = [
      ...(firstVisitDate ? [firstVisitDate] : []),
      ...attendanceHistory.map((item) => item.date),
      ...(enrollment?.enrolledOn ? [enrollment.enrolledOn] : [])
    ].sort();

    return dates[0];
  });

  const journeyNodes = $derived.by<
    { detail: string; label: string; state: JourneyState; statusText: string }[]
  >(() => [
    ...(!projectedPerson
      ? [
          {
            detail: earliestActivityDate
              ? `Connected since ${formatDate(earliestActivityDate)}`
              : 'Recorded in church directory',
            label: 'Welcome & First visit',
            state: 'done' as JourneyState,
            statusText: 'Completed'
          }
        ]
      : []),
    {
      detail: wordDigestClassesAttended.length
        ? wordDigestClassesAttended.join(', ')
        : attendanceHistory.length
          ? `${attendanceHistory.length} service(s) attended`
          : 'No services logged yet',
      label: 'Services & Word Digest',
      state: wordDigestClassesAttended.length
        ? 'done'
        : attendanceHistory.length
          ? 'active'
          : 'upcoming',
      statusText: wordDigestClassesAttended.length
        ? 'Completed'
        : attendanceHistory.length
          ? 'Attending'
          : 'Not started'
    },
    ...(!projectedPerson
      ? [
          {
            detail: membershipSummary.detail,
            label: 'Church membership',
            state: (membershipSummary.completed ? 'done' : 'active') as JourneyState,
            statusText: membershipSummary.completed ? 'Member' : 'In progress'
          }
        ]
      : []),
    {
      detail: enrollment
        ? `${enrollment.school === 'healing' ? 'Healing & Deliverance' : 'Marriage Counseling'} (${enrollment.sessionsAttended}/${enrollment.totalSessions})`
        : 'Not enrolled in a school',
      label: 'Schools & Care',
      state: !enrollment ? 'upcoming' : enrollment.status === 'completed' ? 'done' : 'active',
      statusText: enrollment ? schoolStatusLabel(enrollment.status) : 'Optional'
    }
  ]);

  function formatDate(isoDate?: string): string {
    if (!isoDate) return 'Pending';

    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00`));
  }

  function handleStatusChange(nextStatus: string): void {
    if (!enrollment || !canManageSchool) return;

    updateSchoolEnrollmentStatus(enrollment.id, nextStatus as SchoolEnrollmentStatus);
  }
</script>

<svelte:head><title>{displayName} | Eglise</title></svelte:head>

<section class="page v2-person-detail-page">
  <Breadcrumbs items={[{ href: backHref, label: backLabel }]} />

  <header class="person-hero">
    <div class="person-identity-row">
      {#if person}
        <PersonAvatar size="large" />
      {/if}
      <div class="person-identity-copy">
        <p class="eyebrow">{eyebrow}</p>
        <div class="person-title-line">
          <h1 tabindex="-1">{displayName}</h1>
          <span class="kind-badge">{displayKind}</span>
          {#if !projectedPerson && person?.membership.recognised}
            <span class="member-badge">Recognised member</span>
          {/if}
          {#if enrollment?.school === 'healing' && canManageSchool}
            <span class="privacy-pill">
              <IconLock aria-hidden="true" size={12} stroke={2} />
              School facilitator only
            </span>
          {/if}
        </div>
        <div class="person-contact-inline">
          <span>
            <IconPhone aria-hidden="true" size={14} stroke={1.8} />
            {displayPhone || 'No phone recorded'}
          </span>
          {#if !projectedPerson}
            <span class="meta-sep" aria-hidden="true">·</span>
            <span>
              <IconMapPin aria-hidden="true" size={14} stroke={1.8} />
              {focusedPerson?.neighbourhood || 'Neighbourhood not specified'}
            </span>
          {/if}
        </div>
      </div>
    </div>

    {#if hasCouple}
      <div class="couple-scope-switcher" role="group" aria-label="View history for">
        <button
          aria-pressed={activeScope === 'couple'}
          class:active={activeScope === 'couple'}
          class="scope-pill"
          onclick={() => (viewScope = 'couple')}
          type="button"
        >
          Couple
        </button>
        <button
          aria-pressed={activeScope === 'primary'}
          class:active={activeScope === 'primary'}
          class="scope-pill"
          onclick={() => (viewScope = 'primary')}
          type="button"
        >
          {primaryName}
        </button>
        <button
          aria-pressed={activeScope === 'partner'}
          class:active={activeScope === 'partner'}
          class="scope-pill"
          onclick={() => (viewScope = 'partner')}
          type="button"
        >
          {partnerName}
        </button>
      </div>
    {/if}
  </header>

  <section class="panel journey-editorial-panel" aria-labelledby="journey-map-heading">
    <div class="journey-header">
      <h2 id="journey-map-heading">Journey map &amp; relation</h2>
      <p>
        {projectedPerson
          ? 'Attendance and school activity.'
          : 'Membership milestones across church life.'}
      </p>
    </div>

    <ol class="editorial-stepper" aria-label="Church journey milestones">
      {#each journeyNodes as node, index (node.label)}
        <li
          class:done={node.state === 'done'}
          class:active={node.state === 'active'}
          class="editorial-step"
        >
          <div class="step-rail">
            <span class="step-dot" aria-hidden="true">
              {#if node.state === 'done'}
                <IconCheck size={13} stroke={2.4} />
              {:else if node.state === 'active'}
                <span class="step-active-core"></span>
              {:else}
                <span class="step-upcoming-core"></span>
              {/if}
            </span>
            {#if index < journeyNodes.length - 1}
              <span class="step-line" aria-hidden="true"></span>
            {/if}
          </div>
          <div class="step-text">
            <div class="step-title-row">
              <strong>{node.label}</strong>
              <span class="step-state-badge" data-state={node.state}>{node.statusText}</span>
            </div>
            <span class="step-detail">{node.detail}</span>
          </div>
        </li>
      {/each}
    </ol>
  </section>

  <section class="panel connections-panel" aria-labelledby="connections-heading">
    <div class="journey-header">
      <h2 id="connections-heading">Ministry placement &amp; connections</h2>
    </div>

    <dl class="relation-strip" aria-label="Church relations">
      <div>
        <dt>Group</dt>
        <dd>{primaryGroup}</dd>
      </div>
      <div>
        <dt>Regular location</dt>
        <dd>{regularLocation}</dd>
      </div>
      <div>
        <dt>Word Digest</dt>
        <dd>
          {wordDigestClassesAttended.length ? wordDigestClassesAttended.join(', ') : 'None linked'}
        </dd>
      </div>
      <div>
        <dt>{enrollment?.partnerName ? 'Partner & Facilitator' : 'Facilitators'}</dt>
        <dd>
          {#if enrollment?.partnerName}
            {enrollment.partnerName} · {enrollment.facilitator}
          {:else if facilitatorsLinked.length}
            {facilitatorsLinked.join(', ')}
          {:else}
            Not assigned
          {/if}
        </dd>
      </div>
    </dl>
  </section>

  <div class:has-side={Boolean(enrollment)} class="person-lower-grid">
    <section class="attendance-history-section" aria-labelledby="recent-att-heading">
      <RecordsTableFrame compact scrollLabel="Recent attendance">
        {#snippet toolbar()}
          <div class="history-toolbar">
            <div>
              <h2 id="recent-att-heading">Recent attendance</h2>
              <p>Services and Word Digest sessions linked to {displayName}.</p>
            </div>
          </div>
        {/snippet}

        {#if attendanceHistory.length}
          <table class="directory history-table">
            <colgroup>
              <col class="hist-col-date" />
              <col class="hist-col-service" />
              {#if activeScope === 'couple'}
                <col class="hist-col-member" />
              {/if}
              <col class="hist-col-location" />
              <col class="hist-col-group" />
              <col class="hist-col-digest" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Service</th>
                {#if activeScope === 'couple'}
                  <th scope="col">Attended by</th>
                {/if}
                <th scope="col">Location</th>
                <th scope="col">Group</th>
                <th scope="col">Word Digest</th>
              </tr>
            </thead>
            <tbody>
              {#each attendanceHistory as item (item.id)}
                <tr>
                  <td title={formatDate(item.date)}>{formatDate(item.date)}</td>
                  <th scope="row" title={item.serviceName}>{item.serviceName}</th>
                  {#if activeScope === 'couple'}
                    <td title={item.memberLabel}>{item.memberLabel}</td>
                  {/if}
                  <td title={item.location}>{item.location}</td>
                  <td title={item.group}>{item.group}</td>
                  <td title={item.digestClasses.join(', ') || 'None'}>
                    {item.digestClasses.length ? item.digestClasses.join(', ') : '—'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="empty-history">No linked service attendance records yet.</p>
        {/if}
      </RecordsTableFrame>
    </section>

    {#if enrollment}
      <aside class="panel school-detail-card" aria-label="School enrollment">
        <div class="school-card-head">
          <h2>
            {enrollment.school === 'healing' ? 'Healing & Deliverance' : 'Marriage Counseling'}
          </h2>
          <span class="sessions-pill">
            {enrollment.sessionsAttended} / {enrollment.totalSessions} sessions
          </span>
        </div>

        <dl class="school-dl">
          <div>
            <dt>Cohort</dt>
            <dd>{enrollment.cohort}</dd>
          </div>
          <div>
            <dt>Enrolled on</dt>
            <dd>{formatDate(enrollment.enrolledOn)}</dd>
          </div>
          <div>
            <dt>Facilitator</dt>
            <dd>{enrollment.facilitator}</dd>
          </div>
          <div>
            <dt>Focus area</dt>
            <dd>{enrollment.focusArea}</dd>
          </div>
          {#if !canManageSchool}
            <div>
              <dt>Progress status</dt>
              <dd>{schoolStatusLabel(enrollment.status)}</dd>
            </div>
          {/if}
          {#if enrollment.partnerName}
            <div>
              <dt>Partner</dt>
              <dd>{enrollment.partnerName}</dd>
            </div>
          {/if}
        </dl>

        {#if canManageSchool}
          <div class="field side-status-field">
            <label for="page-enrollment-status">Progress status</label>
            <EgliseSelect
              id="page-enrollment-status"
              menuMode="floating"
              value={enrollment.status}
              onchange={handleStatusChange}
              options={schoolStatusOptions}
            />
          </div>

          <div class="editorial-notes">
            <h3>
              {enrollment.school === 'healing' ? 'Confidential pastoral notes' : 'Counseling notes'}
            </h3>
            <p>{enrollment.confidentialNotes || 'No notes recorded yet.'}</p>
          </div>
        {/if}
      </aside>
    {/if}
  </div>
</section>

<style>
  .v2-person-detail-page {
    display: grid;
    gap: 18px;
    align-content: start;
  }

  .person-hero {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 14px 16px;
  }

  .couple-scope-switcher {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface-raised);
  }

  .scope-pill {
    min-height: 34px;
    padding: 5px 12px;
    border: 0;
    border-radius: 7px;
    background: transparent;
    color: var(--text-secondary);
    font: inherit;
    font-size: var(--text-sm);
    font-weight: 500;
    cursor: pointer;
  }

  .scope-pill:hover {
    color: var(--text-primary);
  }

  .scope-pill.active {
    background: var(--primary);
    color: #fff;
  }

  .person-identity-row {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }

  .person-identity-copy {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .person-title-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }

  .person-title-line h1 {
    margin: 0;
  }

  .person-contact-inline {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  .person-contact-inline span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .meta-sep {
    color: var(--border);
  }

  .kind-badge,
  .member-badge,
  .privacy-pill,
  .sessions-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 9px;
    border-radius: var(--radius-pill);
    font-size: var(--text-xs);
    font-weight: 600;
  }

  .kind-badge,
  .sessions-pill {
    border: 1px solid var(--border);
    background: var(--canvas);
    color: var(--text-secondary);
  }

  .member-badge {
    border: 1px solid #c6d4c0;
    background: #eef4ec;
    color: var(--primary);
  }

  .privacy-pill {
    border: 1px solid #dfd3c0;
    background: #f8f1e7;
    color: #7c4d2b;
  }

  .journey-editorial-panel,
  .connections-panel {
    display: grid;
    gap: 16px;
    padding: 18px 22px;
  }

  .journey-header h2,
  .school-card-head h2,
  .history-toolbar h2 {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 15px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .journey-header p,
  .history-toolbar p {
    margin: 2px 0 0;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .editorial-stepper {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .editorial-step {
    display: grid;
    gap: 8px;
    align-content: start;
  }

  .step-rail {
    display: flex;
    align-items: center;
    gap: 10px;
  }

  .step-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border: 1.5px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--canvas);
    color: var(--text-secondary);
    font-size: var(--text-xs);
    font-weight: 600;
    flex-shrink: 0;
  }

  .editorial-step.done .step-dot {
    border-color: var(--primary);
    background: var(--primary);
    color: #fff;
  }

  .editorial-step.active .step-dot {
    border-color: var(--accent-warm);
    background: #fbefe8;
  }

  .step-active-core {
    width: 8px;
    height: 8px;
    border-radius: 999px;
    background: var(--accent-warm);
  }

  .step-upcoming-core {
    width: 6px;
    height: 6px;
    border-radius: 999px;
    background: var(--border);
  }

  .step-line {
    flex: 1 1 auto;
    height: 1.5px;
    background: #e2dbcc;
  }

  .editorial-step.done .step-line {
    background: #9bb39e;
  }

  .step-text {
    display: grid;
    gap: 4px;
  }

  .step-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .step-text strong {
    font-size: var(--text-sm);
    font-weight: 600;
    color: var(--text-primary);
  }

  .step-state-badge {
    padding: 1px 7px;
    border-radius: var(--radius-pill);
    font-size: 11.5px;
    font-weight: 600;
    border: 1px solid var(--border);
    background: var(--canvas);
    color: var(--text-secondary);
  }

  .step-state-badge[data-state='done'] {
    border-color: #c6d4c0;
    background: #eef4ec;
    color: var(--primary);
  }

  .step-state-badge[data-state='active'] {
    border-color: #e4cabd;
    background: #fbefe8;
    color: #8c4830;
  }

  .step-detail {
    font-size: 12.5px;
    color: var(--text-secondary);
  }

  .relation-strip {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 14px 20px;
    margin: 0;
  }

  .relation-strip dt,
  .school-dl dt {
    font-size: var(--text-xs);
    color: var(--text-secondary);
  }

  .relation-strip dd,
  .school-dl dd {
    margin: 3px 0 0;
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--text-primary);
  }

  .person-lower-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    align-items: start;
  }

  .person-lower-grid.has-side {
    grid-template-columns: minmax(0, 1.55fr) minmax(300px, 1fr);
  }

  .history-toolbar {
    padding: 13px 16px;
    border-bottom: 1px solid #e6e0d2;
    background: var(--surface-raised);
  }

  .history-table {
    table-layout: fixed;
    width: 100%;
  }

  .history-table :global(th),
  .history-table :global(td) {
    padding: 9px 14px;
    vertical-align: middle;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .history-table :global(tbody th),
  .history-table :global(tbody td) {
    font-size: var(--text-sm);
  }

  .hist-col-date {
    width: 17%;
  }

  .hist-col-service {
    width: 24%;
  }

  .hist-col-member {
    width: 17%;
  }

  .hist-col-location {
    width: 20%;
  }

  .hist-col-group {
    width: 10%;
  }

  .hist-col-digest {
    width: 12%;
  }

  .empty-history {
    margin: 0;
    padding: 20px 16px;
    font-size: var(--text-sm);
    color: var(--text-secondary);
  }

  .school-detail-card {
    display: grid;
    gap: 16px;
    padding: 18px 20px;
  }

  .school-card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding-bottom: 12px;
    border-bottom: 1px solid #e6e0d2;
  }

  .school-dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px 16px;
    margin: 0;
  }

  .side-status-field :global(.eglise-select-trigger) {
    min-height: 40px;
    font-size: var(--text-sm);
  }

  .side-status-field :global(.eglise-select-listbox li) {
    min-height: 36px;
    padding: 7px 12px;
    font-size: var(--text-sm);
    white-space: nowrap;
  }

  .editorial-notes {
    padding-left: 12px;
    border-left: 2px solid var(--primary);
  }

  .editorial-notes h3 {
    margin: 0 0 4px;
    font-size: var(--text-xs);
    font-weight: 600;
    color: var(--text-secondary);
  }

  .editorial-notes p {
    margin: 0;
    font-size: var(--text-sm);
    line-height: 1.5;
    color: var(--text-primary);
  }

  @media (max-width: 1080px) {
    .person-lower-grid.has-side {
      grid-template-columns: minmax(0, 1fr);
    }

    .editorial-stepper,
    .relation-strip {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .step-line {
      display: none;
    }
  }

  @media (max-width: 640px) {
    .editorial-stepper,
    .relation-strip,
    .school-dl {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
