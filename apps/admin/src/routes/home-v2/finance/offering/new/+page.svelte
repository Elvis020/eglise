<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import V2OfferingForm from '$lib/components/v2/V2OfferingForm.svelte';
  import { addOfferingRecord, type NewOfferingInput } from '$lib/offerings';
  import { showToast } from '$lib/toast';

  const backHref = $derived(
    page.url.search ? `/home-v2/finance/offering${page.url.search}` : '/home-v2/finance/offering'
  );

  async function handleSave(input: NewOfferingInput): Promise<void> {
    addOfferingRecord(input);
    showToast('Offering recorded.');
    await goto(backHref);
  }
</script>

<svelte:head><title>Record offering | Eglise</title></svelte:head>

<V2OfferingForm {backHref} onsave={handleSave} />
