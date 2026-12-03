<script lang="ts">
  import AuthPrototypeForm from '$lib/components/AuthPrototypeForm.svelte';

  let { data } = $props();
</script>

<AuthPrototypeForm
  authMode={data.authMode}
  mode="login"
  next={data.next}
  oauthError={data.oauthError}
  unauthorized={data.unauthorized}
/>
