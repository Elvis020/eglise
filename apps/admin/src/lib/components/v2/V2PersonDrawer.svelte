<script lang="ts">
  import { tick } from 'svelte';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';
  import IconMapPin from '@tabler/icons-svelte-runes/icons/map-pin';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import PersonAvatar from '$lib/components/PersonAvatar.svelte';
  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import { personKindLabels, type Person } from '$lib/domain';
  import { lockPageScroll } from '$lib/page-scroll';
  import {
    v2AttendanceEntries,
    v2AttendanceGroupLabel,
    wordDigestClassLabel
  } from '$lib/v2-attendance';
  import {
    schoolStatusLabel,
    schoolStatusOptions,
    updateSchoolEnrollmentStatus,
    type SchoolEnrollment,
    type SchoolEnrollmentStatus
  } from '$lib/v2-schools';

  let {
    person,
    enrollment = null,
    fallbackName = '',
    fallbackPhone = '',
    onclose
  }: {
    person: Person | null;
    enrollment?: SchoolEnrollment | null;
    fallbackName?: string;
    fallbackPhone?: string;
    onclose: () => void;
  } = $props();

  let closeButton = $state<HTMLButtonElement>();

  const displayName = $derived(person?.name ?? enrollment?.participantName ?? fallbackName);
  const displayPhone = $derived(person?.phone ?? enrollment?.phone ?? fallbackPhone);
  const displayKind = $derived(person ? personKindLabels[person.kind] : 'Participant');

  const attendanceHistory = $derived.by(() => {
    const targetId = person?.id ?? enrollment?.personId;

    if (!targetId) return [];

    return $v2AttendanceEntries
      .map((entry) => {
        const attendedService = entry.attendeeIds.includes(targetId);
        const digestClasses = entry.wordDigestSessions
          .filter((session) => session.attendeeIds.includes(targetId))
          .map((session) => wordDigestClassLabel(session.wordDigestClass));

        if (!attendedService && digestClasses.length === 0) return null;

        return {
          date: entry.date,
          digestClasses,
          group: v2AttendanceGroupLabel(entry.group),
          id: entry.id,
          location: entry.location,
          serviceName: entry.serviceName
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  });

  const firstVisitDate = $derived.by(() => {
    if (!person) return undefined;

    const dates = person.journey
      .filter((item) => item.stage === 'visitor' || item.stage === 'first-timer')
      .map((item) => item.recordedOn)
      .sort();

    return dates[0];
  });

  const wordDigestCount = $derived(
    attendanceHistory.reduce((sum, item) => sum + item.digestClasses.length, 0)
  );

  function formatDate(isoDate?: string): string {
    if (!isoDate) return 'Pending';

    return new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(new Date(`${isoDate}T12:00:00`));
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      onclose();
    }
  }

  function handleStatusChange(nextStatus: string): void {
    if (!enrollment) return;

    updateSchoolEnrollmentStatus(enrollment.id, nextStatus as SchoolEnrollmentStatus);
  }

  $effect(() => {
    const releaseScroll = lockPageScroll();

    void tick().then(() => {
      closeButton?.focus();
    });

    return () => {
      releaseScroll();
    };
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<div
  class="v2-drawer-backdrop"
  role="presentation"
  onclick={(event) => {
    if (event.target === event.currentTarget) onclose();
  }}
>
  <div
    aria-labelledby="v2-person-drawer-heading"
    aria-modal="true"
    class="v2-person-drawer"
    role="dialog"
  >
    <header class="drawer-header">
      <div class="drawer-person-identity">
        {#if person}
          <PersonAvatar size="large" />
        {/if}
        <div>
          <p class="eyebrow">{enrollment ? 'Participant profile' : 'Church relation & map'}</p>
          <h2 id="v2-person-drawer-heading">{displayName}</h2>
          <div class="drawer-badges">
            <span class="drawer-kind-badge">{displayKind}</span>
            {#if person?.membership.recognised}
              <span class="drawer-member-badge">Recognised member</span>
            {/if}
          </div>
        </div>
      </div>

      <button
        bind:this={closeButton}
        aria-label="Close person details"
        class="drawer-close"
        onclick={onclose}
        type="button"
      >
        <IconX aria-hidden="true" size={18} stroke={1.8} />
      </button>
    </header>

    <div class="drawer-body">
      <section class="drawer-section" aria-label="Contact details">
        <h3>Contact &amp; location</h3>
        <dl class="drawer-dl">
          <div>
            <dt>Phone</dt>
            <dd>{displayPhone || 'Not provided'}</dd>
          </div>
          <div>
            <dt>Neighbourhood</dt>
            <dd>
              <span class="inline-icon-text">
                <IconMapPin aria-hidden="true" size={14} stroke={1.8} />
                {person?.neighbourhood || 'Not specified'}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      {#if enrollment}
        <section class="drawer-section drawer-school-section" aria-label="School enrollment">
          <div class="drawer-section-head">
            <h3>
              {enrollment.school === 'healing'
                ? 'Healing & Deliverance intake'
                : 'Marriage Counseling'}
            </h3>
            {#if enrollment.school === 'healing'}
              <span class="privacy-pill">
                <IconLock aria-hidden="true" size={12} stroke={2} />
                School facilitator only
              </span>
            {/if}
          </div>

          <dl class="drawer-dl">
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
            {#if enrollment.partnerName}
              <div>
                <dt>Partner</dt>
                <dd>{enrollment.partnerName}</dd>
              </div>
            {/if}
            <div>
              <dt>Sessions</dt>
              <dd>{enrollment.sessionsAttended} of {enrollment.totalSessions}</dd>
            </div>
          </dl>

          <div class="field drawer-status-field">
            <label for="drawer-enrollment-status">Progress status</label>
            <EgliseSelect
              id="drawer-enrollment-status"
              menuMode="floating"
              value={enrollment.status}
              onchange={handleStatusChange}
              options={schoolStatusOptions}
            />
            <p class="drawer-hint">Current stage: {schoolStatusLabel(enrollment.status)}</p>
          </div>

          <div class="drawer-notes-box">
            <h4>
              {enrollment.school === 'healing' ? 'Confidential pastoral notes' : 'Counseling notes'}
            </h4>
            <p>{enrollment.confidentialNotes || 'No notes recorded yet.'}</p>
          </div>
        </section>
      {/if}

      <section class="drawer-section" aria-label="Church journey map">
        <h3>Journey map &amp; relation</h3>
        <ol class="journey-map">
          <li class:completed={Boolean(firstVisitDate || person?.kind === 'first-timer')}>
            <span class="map-dot" aria-hidden="true">
              {#if firstVisitDate || person?.kind === 'first-timer'}
                <IconCheck size={12} stroke={2.4} />
              {/if}
            </span>
            <div>
              <strong>First visit / welcome</strong>
              <span>{firstVisitDate ? formatDate(firstVisitDate) : 'Recorded in directory'}</span>
            </div>
          </li>
          <li class:completed={Boolean(person?.membership.recognised)}>
            <span class="map-dot" aria-hidden="true">
              {#if person?.membership.recognised}
                <IconCheck size={12} stroke={2.4} />
              {/if}
            </span>
            <div>
              <strong>Church membership</strong>
              <span>
                {person?.membership.recognised
                  ? formatDate(person.membership.recognisedOn)
                  : 'Not yet recognised'}
              </span>
            </div>
          </li>
          <li class:completed={wordDigestCount > 0 || attendanceHistory.length > 0}>
            <span class="map-dot" aria-hidden="true">
              {#if wordDigestCount > 0 || attendanceHistory.length > 0}
                <IconCheck size={12} stroke={2.4} />
              {/if}
            </span>
            <div>
              <strong>Services &amp; Word Digest</strong>
              <span>
                {attendanceHistory.length
                  ? `${attendanceHistory.length} service record(s), ${wordDigestCount} Word Digest class(es)`
                  : 'No attendance linked yet'}
              </span>
            </div>
          </li>
        </ol>
      </section>

      <section class="drawer-section" aria-label="Attendance records">
        <h3>Recent attendance</h3>
        {#if attendanceHistory.length}
          <ul class="drawer-attendance-list">
            {#each attendanceHistory as item (item.id)}
              <li>
                <div class="att-history-top">
                  <strong>{item.serviceName}</strong>
                  <span>{formatDate(item.date)}</span>
                </div>
                <p class="att-history-meta">{item.location} · {item.group}</p>
                {#if item.digestClasses.length}
                  <p class="att-history-digest">Word Digest: {item.digestClasses.join(', ')}</p>
                {/if}
              </li>
            {/each}
          </ul>
        {:else}
          <p class="drawer-empty">No linked service attendance records yet.</p>
        {/if}
      </section>
    </div>
  </div>
</div>

<style>
  .v2-drawer-backdrop {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    justify-content: flex-end;
    background: rgba(36, 39, 31, 0.34);
  }

  .v2-person-drawer {
    display: flex;
    flex-direction: column;
    width: min(460px, 100vw);
    height: 100%;
    border-left: 1px solid var(--border);
    background: var(--surface-raised);
    box-shadow: -8px 0 28px rgba(36, 39, 31, 0.14);
  }

  .drawer-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    padding: 20px;
    border-bottom: 1px solid var(--border);
  }

  .drawer-person-identity {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-width: 0;
  }

  .drawer-person-identity h2 {
    margin: 2px 0 6px;
    font-family: var(--font-display);
    font-size: 22px;
    font-weight: 400;
    line-height: 1.2;
  }

  .drawer-badges {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .drawer-kind-badge,
  .drawer-member-badge,
  .privacy-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
  }

  .drawer-kind-badge {
    border: 1px solid var(--border);
    background: var(--canvas);
    color: var(--text-secondary);
  }

  .drawer-member-badge {
    border: 1px solid #c6d4c0;
    background: #eef4ec;
    color: var(--primary);
  }

  .privacy-pill {
    border: 1px solid #dfd3c0;
    background: #f8f1e7;
    color: #7c4d2b;
  }

  .drawer-close {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 36px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
    color: var(--text-primary);
    cursor: pointer;
    flex-shrink: 0;
  }

  .drawer-body {
    flex: 1 1 auto;
    overflow-y: auto;
    display: grid;
    gap: 18px;
    align-content: start;
    padding: 20px;
  }

  .drawer-section {
    display: grid;
    gap: 10px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--border);
  }

  .drawer-section:last-child {
    border-bottom: 0;
    padding-bottom: 0;
  }

  .drawer-section-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .drawer-section h3 {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
  }

  .drawer-dl {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px 14px;
    margin: 0;
  }

  .drawer-dl dt {
    font-size: 12px;
    color: var(--text-secondary);
  }

  .drawer-dl dd {
    margin: 2px 0 0;
    font-size: 14px;
    color: var(--text-primary);
    font-weight: 500;
  }

  .inline-icon-text {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .drawer-status-field {
    margin-top: 4px;
  }

  .drawer-status-field :global(.eglise-select-trigger) {
    min-height: 40px;
    font-size: 14px;
  }

  .drawer-status-field :global(.eglise-select-listbox li) {
    min-height: 36px;
    padding: 7px 12px;
    font-size: 14px;
    white-space: nowrap;
  }

  .drawer-hint,
  .drawer-empty {
    margin: 0;
    font-size: 13px;
    color: var(--text-secondary);
  }

  .drawer-notes-box {
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
  }

  .drawer-notes-box h4 {
    margin: 0 0 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--text-secondary);
  }

  .drawer-notes-box p {
    margin: 0;
    font-size: 14px;
    line-height: 1.45;
    color: var(--text-primary);
  }

  .journey-map {
    display: grid;
    gap: 10px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .journey-map li {
    display: flex;
    align-items: flex-start;
    gap: 10px;
  }

  .map-dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 22px;
    height: 22px;
    margin-top: 2px;
    border: 1px solid var(--border);
    border-radius: 999px;
    background: var(--canvas);
    color: var(--text-secondary);
    flex-shrink: 0;
  }

  .journey-map li.completed .map-dot {
    border-color: var(--primary);
    background: var(--primary);
    color: #fff;
  }

  .journey-map strong {
    display: block;
    font-size: 14px;
    color: var(--text-primary);
  }

  .journey-map span {
    font-size: 12.5px;
    color: var(--text-secondary);
  }

  .drawer-attendance-list {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .drawer-attendance-list li {
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--canvas);
  }

  .att-history-top {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    font-size: 14px;
  }

  .att-history-top span {
    font-size: 12.5px;
    color: var(--text-secondary);
  }

  .att-history-meta,
  .att-history-digest {
    margin: 3px 0 0;
    font-size: 12.5px;
    color: var(--text-secondary);
  }

  .att-history-digest {
    color: var(--primary);
    font-weight: 500;
  }
</style>
