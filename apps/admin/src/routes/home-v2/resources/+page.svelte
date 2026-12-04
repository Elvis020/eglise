<script lang="ts">
  import { page } from '$app/state';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import RoleResources from '$lib/components/RoleResources.svelte';
  import { canUploadRoleResources } from '$lib/resource-contract';
  import { churchMedia } from '$lib/v2-public-content';
  import { activeV2Role } from '$lib/v2-roles';

  const guides = [
    {
      id: 'word-digest',
      title: 'Word Digest attendance',
      description: 'Review class participation alongside Sunday service records.',
      paragraphs: [
        'Each Sunday class uses the larger of its headcount and its named roster. Someone can also attend the main service, so the report shows class and service attendance separately.',
        'Use the Sunday attendance register to review individual entries and class details for the selected period.'
      ],
      href: '/home-v2/reports/sunday',
      action: 'Open Sunday report'
    },
    {
      id: 'healing-school',
      title: 'Healing & Deliverance School progress',
      description: 'Understand cohort enrollment, sessions, and completion.',
      paragraphs: [
        'The school teaches healing and deliverance topics. Facilitators track enrollment, sessions and course progress in school records.',
        'The cohort overview groups records by enrollment period. Admins can open a cohort to review participant progress. School facilitators manage confidential notes.'
      ],
      href: '/home-v2/schools/healing',
      action: 'Open school cohorts'
    },
    {
      id: 'marriage-counseling',
      title: 'Marriage Counseling cohorts',
      description: 'Review enrollment, sessions attended, and completion by cohort.',
      paragraphs: [
        'Choose an enrollment period to see which cohorts received new enrollments. Open a cohort to review its intake, in-progress, and completed counts.',
        'Session progress shows attendance against the sessions planned for those enrollments. Admins can review progress for each couple. School facilitators manage counseling notes.'
      ],
      href: '/home-v2/schools/marriage-counseling',
      action: 'Open counseling cohorts'
    }
  ];
  const guide = $derived(guides.find((item) => item.id === page.url.searchParams.get('guide')));
</script>

<svelte:head><title>Resources | Eglise</title></svelte:head>

<section class="page resources-page">
  {#if page.url.searchParams.has('guide') && ($activeV2Role === 'owner' || $activeV2Role === 'admin')}
    <Breadcrumbs items={[{ href: '/home-v2/resources', label: 'Resources' }]} />
    {#if guide}
      <header class="page-head">
        <div>
          <p class="eyebrow">Facilitator guides</p>
          <h1 tabindex="-1">{guide.title}</h1>
          <p class="page-intro">{guide.description}</p>
        </div>
      </header>
      <article class="panel guide-content">
        {#each guide.paragraphs as paragraph}<p>{paragraph}</p>{/each}
        {#if guide.id === 'word-digest' && $activeV2Role === 'admin'}
          <a
            class="button secondary"
            href={`/home-v2/attendance?${new URLSearchParams({ serviceDay: 'sunday', back: '/home-v2/resources?guide=word-digest' })}`}
            >Open Sunday attendance</a
          >
        {:else}
          <a class="button secondary" href={guide.href}>{guide.action}</a>
        {/if}
      </article>
    {:else}
      <header>
        <h1 tabindex="-1">Guide not found</h1>
        <p>Return to Resources to choose a guide.</p>
      </header>
    {/if}
  {:else}
    <header class="page-head">
      <div>
        <p class="eyebrow">Communication &amp; resources</p>
        <h1>Resources</h1>
        <p class="page-intro">
          {$activeV2Role === 'owner' || $activeV2Role === 'admin'
            ? 'Church media, facilitator materials, and practical guides.'
            : 'Materials shared with your facilitator group.'}
        </p>
      </div>
    </header>
    {#key `${$activeV2Role}:${page.data.authMode}:${page.data.workspace?.id ?? 'prototype'}`}
      <RoleResources
        role={$activeV2Role}
        prototype={page.data.authMode === 'prototype'}
        canUpload={canUploadRoleResources($activeV2Role) &&
          (page.data.authMode === 'prototype' || canUploadRoleResources(page.data.workspace?.role))}
      />
    {/key}
    {#if $activeV2Role === 'owner' || $activeV2Role === 'admin'}
      <section aria-labelledby="media-heading">
        <div class="section-heading">
          <h2 id="media-heading">Church media</h2>
        </div>
        <div class="resource-list">
          {#each churchMedia as item (item.id)}
            <article>
              <div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
              {#if item.url}<a href={item.url} target="_blank" rel="noopener noreferrer"
                  >Open channel <span class="sr-only">(opens in a new tab)</span></a
                >{:else}<span class="quiet">Link not yet available</span>{/if}
            </article>
          {/each}
        </div>
      </section>
      <section aria-labelledby="guides-heading">
        <div class="section-heading">
          <h2 id="guides-heading">Facilitator guides</h2>
        </div>
        <div class="resource-list">
          {#each guides as item (item.id)}
            <article>
              <div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </div>
              <a href={`?guide=${item.id}`} aria-label={`Read ${item.title}`}>Read guide</a>
            </article>
          {/each}
        </div>
      </section>
    {/if}
  {/if}
</section>

<style>
  .resources-page {
    display: grid;
    gap: 24px;
    align-content: start;
  }
  .section-heading {
    margin-bottom: 12px;
  }
  .section-heading h2 {
    margin: 0 0 4px;
    font-size: 18px;
  }
  .resource-list p,
  .quiet {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .resource-list {
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .resource-list article {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 18px;
  }
  .resource-list article + article {
    border-top: 1px solid var(--border);
  }
  .resource-list h3 {
    margin: 0 0 4px;
    font-size: 16px;
    font-weight: 600;
  }
  .resource-list a {
    color: var(--primary);
  }
  .guide-content {
    max-width: 760px;
    padding: 24px;
  }
  .guide-content p:first-child {
    margin-top: 0;
  }
  .guide-content .button {
    margin-top: 8px;
  }
  @media (max-width: 960px) {
    .resource-list article {
      align-items: flex-start;
      flex-direction: column;
      gap: 8px;
    }
    .resource-list article > a {
      min-height: 44px;
      display: flex;
      align-items: center;
    }
  }
</style>
