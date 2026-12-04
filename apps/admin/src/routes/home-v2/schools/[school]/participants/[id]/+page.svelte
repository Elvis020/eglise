<script lang="ts">
  import { page } from '$app/state';
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';

  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import V2PersonDetailPage from '$lib/components/v2/V2PersonDetailPage.svelte';
  import type { Person } from '$lib/domain';
  import { usePeopleWorkspace } from '$lib/people-workspace';
  import { activeV2Role } from '$lib/v2-roles';
  import {
    canViewSchoolParticipantDetails,
    v2SchoolEnrollments,
    type SchoolEnrollment,
    type SchoolKind
  } from '$lib/v2-schools';

  const { people } = usePeopleWorkspace();

  const school = $derived<SchoolKind>(
    page.params.school === 'marriage-counseling' ? 'marriage-counseling' : 'healing'
  );
  const schoolLabel = $derived(
    school === 'healing' ? 'Healing & Deliverance' : 'Marriage Counseling'
  );
  const backHref = $derived(`/home-v2/schools/${school}${page.url.search}${page.url.hash}`);
  const backLabel = $derived(
    $activeV2Role === 'admin' && page.url.searchParams.get('view') === 'participants'
      ? `${page.url.searchParams.get('cohort') ?? schoolLabel} participants`
      : schoolLabel
  );
  const canView = $derived(canViewSchoolParticipantDetails($activeV2Role));

  const enrollment = $derived<SchoolEnrollment | null>(
    canView
      ? ($v2SchoolEnrollments.find(
          (item) => item.id === page.params.id && item.school === school
        ) ?? null)
      : null
  );

  const person = $derived<Person | null>(
    enrollment ? ($people.find((item) => item.id === enrollment.personId) ?? null) : null
  );

  const partnerPerson = $derived<Person | null>(
    enrollment?.partnerPersonId
      ? ($people.find((item) => item.id === enrollment.partnerPersonId) ?? null)
      : null
  );
</script>

{#if !canView}
  <section class="page school-restricted-page">
    <Breadcrumbs items={[{ href: backHref, label: schoolLabel }]} />
    <div class="panel school-restricted">
      <IconLock aria-hidden="true" size={22} stroke={1.8} />
      <div>
        <h1>Protected school records</h1>
        <p>
          Admins and school facilitators can review participant details for {schoolLabel}.
        </p>
        <a class="button secondary" href={backHref}>Back to {schoolLabel}</a>
      </div>
    </div>
  </section>
{:else if enrollment}
  <V2PersonDetailPage
    {backHref}
    {backLabel}
    {enrollment}
    eyebrow={`Schools · ${schoolLabel}`}
    fallbackName={enrollment.participantName}
    fallbackPhone={enrollment.phone}
    {partnerPerson}
    {person}
  />
{:else}
  <section class="page school-restricted-page">
    <Breadcrumbs items={[{ href: backHref, label: schoolLabel }]} />
    <div class="panel">
      <h1>Participant not found</h1>
      <p>Return to {schoolLabel} to select an enrolled participant.</p>
      <a class="button secondary" href={backHref}>Back to {schoolLabel}</a>
    </div>
  </section>
{/if}

<style>
  .school-restricted-page {
    display: grid;
    gap: 16px;
    align-content: start;
    max-width: 760px;
    margin: 0 auto;
  }

  .school-restricted {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    padding: 20px;
  }

  .school-restricted h1 {
    margin: 0 0 6px;
    font-size: 22px;
  }

  .school-restricted p {
    margin: 0 0 14px;
    color: var(--text-secondary);
  }
</style>
