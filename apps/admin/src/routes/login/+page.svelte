<script lang="ts">
  import AuthPrototypeForm from '$lib/components/AuthPrototypeForm.svelte';
  import GoogleSignIn from '$lib/components/GoogleSignIn.svelte';
  import type { PageProps } from './$types';

  let { data, form }: PageProps = $props();
</script>

{#if data.authMode === 'prototype'}
  <AuthPrototypeForm mode="login" initialError={data.unauthorized ? null : data.oauthError} />
{:else}
  <GoogleSignIn
    churchName={data.workspace?.name ?? 'Eglise'}
    email={form?.email ?? ''}
    emailError={form?.emailError}
    next={form?.next ?? data.next}
    signInError={form?.signInError ?? (data.unauthorized ? null : data.oauthError)}
    unauthorized={data.unauthorized}
  />
{/if}
