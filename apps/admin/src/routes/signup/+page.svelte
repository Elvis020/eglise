<script lang="ts">
  import AuthPrototypeForm from '$lib/components/AuthPrototypeForm.svelte';
  import EgliseChurchMark from '$lib/components/EgliseChurchMark.svelte';
  import { prototypeSession } from '$lib/prototype-session';

  let { data } = $props();
</script>

<svelte:head>
  <title
    >{data.authMode === 'prototype' ? 'Create an account' : 'Invitation required'} | {$prototypeSession.churchName}</title
  >
</svelte:head>

{#if data.authMode === 'prototype'}
  <AuthPrototypeForm mode="signup" />
{:else}
  <main class="auth-page" id="main-content">
    <a class="auth-brand" href="/login" aria-label={`${$prototypeSession.churchName} sign in`}>
      <EgliseChurchMark />
      <span class="auth-church-name">{$prototypeSession.churchName}</span>
    </a>

    <section class="auth-panel" aria-labelledby="invite-only-title">
      <p class="auth-eyebrow">Workspace access</p>
      <h1 id="invite-only-title">An invitation is required</h1>
      <p class="auth-copy">
        Ask the workspace owner to enter your email address and choose your role in Settings. Once
        your email is added, return to the sign-in page and continue with Google.
      </p>
      <a class="auth-link" href="/login">Return to sign in</a>
    </section>
  </main>
{/if}

<style>
  .auth-page {
    display: grid;
    min-height: 100svh;
    padding: 32px 20px;
    place-content: center;
    background:
      linear-gradient(120deg, transparent 0 48%, rgb(184 99 69 / 6%) 48% 48.2%, transparent 48.2%),
      var(--canvas);
  }
  .auth-brand {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 10px;
    width: min(440px, calc(100vw - 40px));
    min-height: 44px;
    align-items: center;
    margin: 0 auto 28px;
    color: var(--primary);
    font: 600 25px var(--font-display);
    text-decoration: none;
  }
  .auth-brand :global(.church-mark) {
    width: 40px;
    height: 40px;
  }
  .auth-church-name {
    min-width: 0;
    line-height: 1.08;
    text-wrap: pretty;
    overflow-wrap: anywhere;
  }
  .auth-panel {
    display: grid;
    gap: 16px;
    width: min(440px, calc(100vw - 40px));
    padding: 36px 32px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .auth-eyebrow {
    margin: 0;
    color: var(--primary);
    font-size: 14px;
    font-weight: 600;
  }
  h1 {
    margin: 0;
    font: 400 36px/1.1 var(--font-display);
  }
  .auth-copy {
    margin: 0;
    color: var(--text-secondary);
    line-height: 1.5;
    text-wrap: pretty;
  }
  .auth-link {
    display: inline-flex;
    width: fit-content;
    min-height: 44px;
    align-items: center;
    color: var(--primary);
    font-weight: 600;
    text-underline-offset: 3px;
  }
  @media (max-width: 960px) {
    .auth-page {
      padding: calc(24px + env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px))
        calc(24px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
      place-content: start center;
    }
    .auth-brand {
      width: min(100%, 440px);
      margin-bottom: 20px;
    }
    .auth-panel {
      width: min(100%, 440px);
      padding: 28px 24px;
    }
    h1 {
      font-size: 32px;
    }
  }
</style>
