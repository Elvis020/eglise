<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import V2OfferingForm from '$lib/components/v2/V2OfferingForm.svelte';
  import {
    ensureV2SampleOfferings,
    offeringRecords,
    updateOfferingRecord,
    type NewOfferingInput
  } from '$lib/offerings';
  import { showToast } from '$lib/toast';

  ensureV2SampleOfferings();

  const recordId = $derived(page.params.id ?? '');
  const record = $derived($offeringRecords.find((item) => item.id === recordId));
  const backHref = $derived(
    page.url.search ? `/home-v2/finance/offering${page.url.search}` : '/home-v2/finance/offering'
  );

  async function handleSave(input: NewOfferingInput): Promise<void> {
    if (!record) return;

    updateOfferingRecord(record.id, input);
    showToast('Offering updated.');
    await goto(backHref);
  }
</script>

<svelte:head><title>Edit offering | Eglise</title></svelte:head>

{#if record}
  {#key record.id}
    <V2OfferingForm
      {backHref}
      initialRecord={record}
      intro="Update the service details or offering amount."
      onsave={handleSave}
      submitLabel="Save changes"
      title="Edit offering"
    />
  {/key}
{:else}
  <section class="page offering-missing">
    <Breadcrumbs items={[{ href: backHref, label: 'Offering' }]} />
    <div class="panel">
      <h1>Offering entry not found</h1>
      <p>Return to the offering register to select an existing entry.</p>
      <a class="button secondary" href={backHref}>Back to Offering</a>
    </div>
  </section>
{/if}

<style>
  .offering-missing {
    display: grid;
    gap: 16px;
    align-content: start;
    max-width: 720px;
    margin: 0 auto;
  }
</style>
