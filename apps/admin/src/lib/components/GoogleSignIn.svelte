<script lang="ts">
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import EgliseChurchMark from '$lib/components/EgliseChurchMark.svelte';
  import PendingButton from '$lib/components/PendingButton.svelte';

  let {
    churchName,
    email,
    emailError,
    next,
    signInError,
    unauthorized
  }: {
    churchName: string;
    email: string;
    emailError?: string;
    next: string;
    signInError?: string | null;
    unauthorized: boolean;
  } = $props();

  const title = $derived(
    unauthorized ? 'This account doesn’t have access.' : `Sign in to ${churchName}`
  );
  let emailInput = $state<HTMLInputElement>();
  let enteredEmail = $derived(email);
  let dismissedSignInError = $state(false);
  const visibleEmailError = $derived(enteredEmail === email ? emailError : undefined);
  const visibleSignInError = $derived(dismissedSignInError ? null : signInError);
  const activeError = $derived(visibleEmailError ?? visibleSignInError ?? null);
  const statusTitle = $derived(
    visibleEmailError === 'Enter a valid email address.'
      ? 'Check email format'
      : visibleEmailError
        ? 'Not invited yet'
        : 'Sign-in could not start'
  );
  let pending = $state(false);

  $effect(() => {
    void signInError;
    dismissedSignInError = false;
  });

  function startSignIn() {
    dismissedSignInError = true;
    pending = true;
  }

  function handleEmailInput() {
    dismissedSignInError = true;
  }

  function clearEmail() {
    enteredEmail = '';
    dismissedSignInError = true;
    emailInput?.focus();
  }
</script>

<svelte:head>
  <title>{unauthorized ? `Access denied | ${churchName}` : title}</title>
</svelte:head>

<svelte:window onpageshow={() => (pending = false)} />

<main class="sign-in-page" id="main-content">
  <div class="sign-in-motif" aria-hidden="true"></div>

  <div class="sign-in-stack">
    <div class="sign-in-brand">
      <EgliseChurchMark />
      <span>{churchName}</span>
    </div>

    <section class="sign-in-panel" aria-labelledby="sign-in-title">
      <header class="sign-in-header" role={unauthorized ? 'alert' : undefined}>
        {#if unauthorized}
          <p class="sign-in-status">
            <IconLock aria-hidden="true" size={15} stroke={2} />
            <span>401 · Access not authorised</span>
          </p>
        {:else}
          <p class="sign-in-eyebrow">Workspace access</p>
        {/if}

        <h1 id="sign-in-title">{title}</h1>
        <p class="sign-in-intro">
          {unauthorized
            ? 'Try another invited email address or ask your workspace owner for an invitation.'
            : 'Enter the email address your workspace owner invited.'}
        </p>
      </header>

      <form action="?/google" class="sign-in-form" method="POST" onsubmit={startSignIn}>
        <input name="next" type="hidden" value={next} />

        <div class="field">
          <label for="sign-in-email">Email address</label>
          <input
            bind:this={emailInput}
            aria-describedby={visibleEmailError ? 'sign-in-feedback' : undefined}
            aria-invalid={visibleEmailError ? 'true' : undefined}
            autocomplete="email"
            bind:value={enteredEmail}
            id="sign-in-email"
            maxlength={254}
            name="email"
            oninput={handleEmailInput}
            placeholder="name@gmail.com"
            required
            type="email"
          />
        </div>

        {#if activeError}
          <div class="sign-in-status-pill" id="sign-in-feedback" role="alert">
            <span class="sign-in-status-dot" aria-hidden="true"></span>
            <div class="sign-in-status-copy">
              <strong>{statusTitle}</strong>
              <p>{activeError}</p>
            </div>
            {#if visibleEmailError}
              <button
                aria-label="Clear email address"
                class="sign-in-status-clear"
                onclick={clearEmail}
                type="button"
              >
                <IconX aria-hidden="true" size={15} stroke={2} />
              </button>
            {/if}
          </div>
        {/if}

        <PendingButton
          class="sign-in-button"
          {pending}
          pendingLabel="Checking access…"
          type="submit"
        >
          <span class="google-mark" aria-hidden="true">
            <svg focusable="false" height="16" viewBox="0 0 24 24" width="16">
              <path
                d="M21.8 12.23c0-.72-.06-1.41-.19-2.08H12v3.94h5.49a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.5Z"
                fill="#4285F4"
              />
              <path
                d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.91.61-2.08.98-3.47.98-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10.22 10.22 0 0 0 12 22Z"
                fill="#34A853"
              />
              <path
                d="M6.26 13.73A6.13 6.13 0 0 1 5.94 11.8c0-.67.12-1.32.32-1.93V7.23H2.85A10.22 10.22 0 0 0 1.78 11.8c0 1.65.4 3.21 1.07 4.57l3.41-2.64Z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.65c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.07 2.6 14.76 1.6 12 1.6a10.22 10.22 0 0 0-9.15 5.63l3.41 2.64C7.07 7.45 9.33 5.65 12 5.65Z"
                fill="#EA4335"
              />
            </svg>
          </span>
          Continue with Google
        </PendingButton>
      </form>
    </section>

    <p class="sign-in-footer">People &amp; Membership</p>
  </div>
</main>

<style>
  .sign-in-page {
    position: relative;
    display: grid;
    min-height: 100vh;
    min-height: 100svh;
    padding: max(32px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right))
      max(32px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
    place-items: center;
    overflow: clip;
    background:
      linear-gradient(120deg, transparent 0 48%, rgb(184 99 69 / 6%) 48% 48.2%, transparent 48.2%),
      var(--canvas);
  }

  .sign-in-motif {
    position: absolute;
    inset: 0;
    z-index: 0;
    overflow: clip;
    pointer-events: none;
  }

  .sign-in-motif::before,
  .sign-in-motif::after {
    position: absolute;
    content: '';
    -webkit-mask-image: url('/artwork/eglise-pastoral-motif.svg');
    mask-image: url('/artwork/eglise-pastoral-motif.svg');
    -webkit-mask-position: center;
    mask-position: center;
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
    -webkit-mask-size: contain;
    mask-size: contain;
  }

  .sign-in-motif::before {
    right: -180px;
    bottom: -110px;
    width: 680px;
    height: 492px;
    background-color: var(--primary);
    opacity: 0.06;
  }

  .sign-in-motif::after {
    top: -140px;
    left: -210px;
    width: 520px;
    height: 376px;
    background-color: var(--accent-warm);
    opacity: 0.05;
    transform: rotate(-10deg);
  }

  .sign-in-stack {
    position: relative;
    z-index: 1;
    display: grid;
    gap: 20px;
    width: min(100%, 440px);
  }

  .sign-in-brand {
    display: inline-flex;
    gap: 10px;
    align-items: center;
    justify-content: center;
    color: var(--primary);
    font: 600 25px/1.1 var(--font-display);
  }

  .sign-in-brand :global(.church-mark) {
    width: 40px;
    height: 40px;
    flex: none;
  }

  .sign-in-panel {
    display: grid;
    gap: 24px;
    padding: 36px 32px 32px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }

  .sign-in-header {
    display: grid;
    gap: 10px;
    min-width: 0;
  }

  .sign-in-eyebrow {
    margin: 0;
    color: var(--primary);
    font-size: var(--text-sm);
    font-weight: 600;
  }

  .sign-in-status {
    display: inline-flex;
    gap: 6px;
    width: fit-content;
    align-items: center;
    margin: 0;
    padding: 4px 10px;
    border: 1px solid color-mix(in srgb, var(--accent-warm) 42%, var(--border));
    border-radius: 8px;
    color: #7a3c26;
    background: color-mix(in srgb, var(--accent-warm) 10%, var(--surface-raised));
    font-size: 13px;
    font-weight: 600;
  }

  h1 {
    margin: 0;
    color: var(--text-primary);
    font: 400 clamp(1.875rem, 3.6vw, 2.25rem)/1.12 var(--font-display);
    overflow-wrap: anywhere;
    text-wrap: balance;
  }

  .sign-in-intro {
    margin: 0;
    color: var(--text-secondary);
    line-height: 1.45;
    text-wrap: pretty;
  }

  .sign-in-form {
    display: grid;
    gap: 16px;
    text-align: left;
  }

  .field input {
    min-height: 44px;
    font-size: var(--text-base);
    background: #fffdf8;
  }

  .field input[aria-invalid='true'] {
    border-color: var(--danger);
  }

  .sign-in-status-pill {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 10px;
    align-items: center;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: #fffdf8;
    box-shadow: 0 2px 8px rgb(36 39 31 / 6%);
    animation: sign-in-status-enter 180ms cubic-bezier(0.16, 1, 0.3, 1) both;
  }

  .sign-in-status-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--danger);
    box-shadow: 0 0 0 4px rgb(168 69 53 / 14%);
  }

  .sign-in-status-copy {
    display: grid;
    gap: 1px;
    min-width: 0;
  }

  .sign-in-status-copy strong {
    color: var(--text-primary);
    font-size: var(--text-sm);
    font-weight: 600;
    line-height: 1.3;
  }

  .sign-in-status-copy p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 13px;
    line-height: 1.35;
    text-wrap: pretty;
    overflow-wrap: anywhere;
  }

  .sign-in-status-clear {
    display: inline-grid;
    width: 32px;
    height: 32px;
    place-items: center;
    border: 1px solid transparent;
    border-radius: 8px;
    color: var(--text-secondary);
    background: transparent;
    cursor: pointer;
    transition:
      background-color 120ms cubic-bezier(0.2, 0, 0, 1),
      color 120ms cubic-bezier(0.2, 0, 0, 1),
      transform 100ms cubic-bezier(0.2, 0, 0, 1);
  }

  .sign-in-status-clear:hover,
  .sign-in-status-clear:focus-visible {
    color: var(--text-primary);
    background: var(--surface);
  }

  .sign-in-status-clear:active {
    transform: scale(0.94);
  }

  .sign-in-form :global(.sign-in-button) {
    width: 100%;
    min-height: 46px;
  }

  .google-mark {
    display: inline-grid;
    width: 24px;
    height: 24px;
    place-items: center;
    border-radius: 6px;
    background: white;
  }

  .sign-in-footer {
    margin: 0;
    color: var(--text-secondary);
    font-size: var(--text-sm);
    text-align: center;
  }

  @keyframes sign-in-status-enter {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (max-width: 960px) {
    .sign-in-page {
      padding: calc(24px + env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px))
        calc(24px + env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px));
      align-content: start;
    }

    .sign-in-panel {
      padding: 28px 20px 24px;
    }

    .sign-in-status-clear {
      width: 44px;
      height: 44px;
    }

    .sign-in-motif::before {
      right: -160px;
      bottom: -90px;
      width: 440px;
      height: 318px;
      opacity: 0.045;
    }

    .sign-in-motif::after {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sign-in-status-pill,
    .sign-in-status-clear {
      animation: none;
      transition-duration: 0.01ms;
    }
  }
</style>
