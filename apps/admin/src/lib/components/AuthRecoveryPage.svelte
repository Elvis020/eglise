<script lang="ts">
  import type { Snippet } from 'svelte';

  import EgliseChurchMark from '$lib/components/EgliseChurchMark.svelte';

  let {
    eyebrow,
    title,
    introduction,
    children
  }: {
    eyebrow: string;
    title: string;
    introduction: string;
    children?: Snippet;
  } = $props();
</script>

<main class="recovery-page" id="main-content">
  <a class="recovery-brand" href="/login" aria-label="Eglise sign in">
    <EgliseChurchMark />
    <span>Eglise</span>
  </a>

  <section class="recovery-panel" aria-labelledby="recovery-title">
    <header class="recovery-heading">
      <p class="recovery-eyebrow">{eyebrow}</p>
      <h1 id="recovery-title">{title}</h1>
      <p>{introduction}</p>
    </header>

    {@render children?.()}
  </section>

  <p class="recovery-return">People &amp; Membership</p>
</main>

<style>
  .recovery-page {
    display: grid;
    width: 100%;
    min-height: 100svh;
    padding: calc(32px + env(safe-area-inset-top, 0px)) max(20px, env(safe-area-inset-right, 0px))
      calc(32px + env(safe-area-inset-bottom, 0px)) max(20px, env(safe-area-inset-left, 0px));
    place-content: center;
    background:
      linear-gradient(120deg, transparent 0 48%, rgb(184 99 69 / 6%) 48% 48.2%, transparent 48.2%),
      var(--canvas);
  }
  .recovery-brand {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    gap: 10px;
    width: min(440px, 100%);
    min-height: 44px;
    align-items: center;
    margin: 0 auto 28px;
    color: var(--primary);
    font: 600 25px var(--font-display);
    text-decoration: none;
  }
  .recovery-brand :global(.church-mark) {
    width: 40px;
    height: 40px;
  }
  .recovery-panel {
    width: min(440px, 100%);
    padding: 36px 32px 32px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .recovery-heading {
    margin-bottom: 24px;
  }
  .recovery-eyebrow {
    margin: 0 0 6px;
    color: var(--primary);
    font-size: 14px;
    font-weight: 600;
  }
  h1 {
    max-width: 16ch;
    margin: 0;
    font: 400 36px/1.1 var(--font-display);
  }
  .recovery-heading > p:last-child {
    max-width: 40ch;
    margin: 10px 0 0;
    color: var(--text-secondary);
  }
  .recovery-return {
    margin: 14px 0 0;
    color: var(--text-secondary);
    font-size: 14px;
    text-align: center;
  }
  @media (max-width: 960px) {
    .recovery-page {
      padding: calc(24px + env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px))
        calc(24px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
      place-content: start center;
    }
    .recovery-brand {
      margin-bottom: 20px;
    }
    .recovery-panel {
      width: min(100%, 440px);
      padding: 28px 24px 24px;
    }
    h1 {
      font-size: 32px;
    }
  }
</style>
