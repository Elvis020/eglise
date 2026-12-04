<script lang="ts">
  import { page } from '$app/state';

  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import V2PersonDetailPage from '$lib/components/v2/V2PersonDetailPage.svelte';
  import type { Person } from '$lib/domain';
  import { usePeopleWorkspace } from '$lib/people-workspace';

  const workspace = usePeopleWorkspace();
  const { people, ready, error } = workspace;

  const person = $derived<Person | null>(
    $people.find((item) => item.id === page.params.id) ?? null
  );
  const backParam = $derived(page.url.searchParams.get('back'));
  const backHref = $derived(
    backParam && backParam.startsWith('/home-v2') ? backParam : '/home-v2/attendance'
  );
  const backLabel = $derived(backHref.includes('attendance') ? 'Attendance' : 'Membership');
</script>

{#if !$ready && !$error}
  <PageSkeleton routeId={page.url.pathname} />
{:else if person}
  <V2PersonDetailPage {backHref} {backLabel} eyebrow="People" {person} />
{:else if $error}
  <section class="page person-missing-page">
    <Breadcrumbs items={[{ href: backHref, label: backLabel }]} />
    <div class="panel notice" role="alert">
      <h1>Person record unavailable</h1>
      <p>{$error}</p>
      <button
        class="button secondary"
        type="button"
        onclick={() => void workspace.reload().catch(() => {})}>Retry</button
      >
    </div>
  </section>
{:else}
  <section class="page person-missing-page">
    <Breadcrumbs items={[{ href: backHref, label: backLabel }]} />
    <div class="panel">
      <h1>Person not found</h1>
      <p>Return to {backLabel} to select a person record.</p>
      <a class="button secondary" href={backHref}>Back to {backLabel}</a>
    </div>
  </section>
{/if}

<style>
  .person-missing-page {
    display: grid;
    gap: 16px;
    align-content: start;
    max-width: 760px;
    margin: 0 auto;
  }
</style>
