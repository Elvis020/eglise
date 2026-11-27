<script lang="ts">
  import { page } from '$app/state';

  import AuthPrototypeForm from '$lib/components/AuthPrototypeForm.svelte';

  let { data, form } = $props();
</script>

<AuthPrototypeForm
  authMode={data.authMode}
  {form}
  mode="login"
  next={data.next}
  resetSuccess={page.url.searchParams.get('reset') === 'success'}
/>
