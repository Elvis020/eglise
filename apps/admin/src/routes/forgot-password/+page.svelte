<script lang="ts">
  import { enhance } from '$app/forms';
  import { untrack } from 'svelte';
  import type { SubmitFunction } from '@sveltejs/kit';
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconInfoCircle from '@tabler/icons-svelte-runes/icons/info-circle';

  import AuthRecoveryPage from '$lib/components/AuthRecoveryPage.svelte';
  import PendingButton from '$lib/components/PendingButton.svelte';

  type RecoveryRequestForm = {
    email?: string;
    error?: string;
    field?: 'email';
    sent?: boolean;
  } | null;

  let { data, form } = $props();
  let isSubmitting = $state(false);
  let email = $state(untrack(() => (form as RecoveryRequestForm)?.email ?? ''));
  let emailError = $state('');

  const recoveryForm = $derived(form as RecoveryRequestForm);
  const sent = $derived(Boolean(recoveryForm?.sent));
  const serverError = $derived(recoveryForm?.field === 'email' ? '' : (recoveryForm?.error ?? ''));
  const visibleEmailError = $derived(
    emailError || (recoveryForm?.field === 'email' ? recoveryForm.error : '')
  );

  const submitRecoveryRequest: SubmitFunction = ({ cancel }) => {
    emailError = '';

    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      emailError = 'Enter a valid email address.';
      cancel();

      return;
    }

    isSubmitting = true;

    return async ({ update }) => {
      try {
        await update();
      } finally {
        isSubmitting = false;
      }
    };
  };
</script>

<svelte:head><title>Reset password | Eglise</title></svelte:head>

<AuthRecoveryPage
  eyebrow="Account recovery"
  introduction="Enter the email address you use to sign in."
  title="Reset your password"
>
  {#if data.authMode === 'prototype'}
    <aside class="recovery-note" aria-label="Prototype limitation">
      <IconInfoCircle aria-hidden="true" size={17} stroke={1.8} />
      <p>
        Password recovery is not available in this prototype because passwords are not stored. You
        can sign in with any email address and password.
      </p>
    </aside>
  {:else if sent}
    <section
      aria-labelledby="recovery-sent-title"
      aria-live="polite"
      class="recovery-success"
      role="status"
    >
      <h2 id="recovery-sent-title">Check your email</h2>
      <p>If this email address is eligible, you’ll receive a password reset link.</p>
      <p>Open the reset email in this same browser and on this same device to continue securely.</p>
      <p>
        During the pilot, reset emails are available to Supabase project team members. If you need
        help, contact your workspace owner.
      </p>
    </section>
  {:else}
    <form class="recovery-form" method="POST" use:enhance={submitRecoveryRequest} novalidate>
      <div class="field">
        <label for="recovery-email">Email address</label>
        <input
          autocomplete="email"
          aria-describedby={visibleEmailError ? 'recovery-email-error' : undefined}
          aria-invalid={visibleEmailError ? 'true' : undefined}
          bind:value={email}
          id="recovery-email"
          name="email"
          oninput={() => (emailError = '')}
          placeholder="name@church.org"
          type="email"
        />
        {#if visibleEmailError}
          <p class="field-error" id="recovery-email-error" role="alert">{visibleEmailError}</p>
        {/if}
      </div>

      {#if serverError}
        <p class="recovery-error" role="alert">{serverError}</p>
      {/if}

      <PendingButton
        class="recovery-submit"
        pending={isSubmitting}
        pendingLabel="Sending reset link…"
        type="submit"
      >
        Send reset link
      </PendingButton>
    </form>
  {/if}

  <p class="recovery-alternate">
    <a href="/login"><IconArrowLeft aria-hidden="true" size={16} stroke={1.8} />Return to sign in</a
    >
  </p>
</AuthRecoveryPage>

<style>
  .recovery-form {
    display: grid;
    gap: 18px;
  }
  .field {
    display: grid;
    gap: 6px;
  }
  .field label {
    font-weight: 600;
  }
  .field input {
    width: 100%;
    min-height: 46px;
    padding: 9px 11px;
    border: 2px solid var(--border);
    border-radius: 8px;
    color: var(--text-primary);
    background: #fffdf8;
  }
  .field input:hover {
    border-color: #a9b7a5;
  }
  .field input:focus {
    outline: 0;
    border-color: #6f8b75;
    box-shadow: 0 0 0 2px rgb(49 84 59 / 12%);
  }
  .field input[aria-invalid='true'],
  .field input[aria-invalid='true']:focus {
    border-color: var(--danger);
    box-shadow: 0 0 0 2px rgb(168 69 53 / 16%);
  }
  .field-error,
  .recovery-error {
    margin: 0;
    color: var(--danger);
    font-size: 14px;
  }
  .field-error {
    font-size: 12px;
    line-height: 1.3;
  }
  :global(.recovery-submit) {
    min-height: 46px;
    margin-top: 2px;
    font-weight: 600;
  }
  .recovery-note,
  .recovery-success {
    color: var(--text-secondary);
  }
  .recovery-note {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px;
    align-items: start;
    font-size: 14px;
  }
  .recovery-note :global(svg) {
    margin-top: 2px;
    color: var(--info);
  }
  .recovery-note p,
  .recovery-success p {
    margin: 0;
  }
  .recovery-success {
    display: grid;
    gap: 12px;
    padding: 16px;
    border: 1px solid color-mix(in srgb, var(--success) 60%, var(--border));
    border-radius: 8px;
    background: #edf3e9;
  }
  .recovery-success h2 {
    margin: 0;
    color: #38502c;
    font: 600 20px/1.2 var(--font-ui);
  }
  .recovery-alternate {
    margin: 24px 0 0;
    padding-top: 20px;
    border-top: 1px solid var(--border);
    text-align: center;
  }
  .recovery-alternate a {
    display: inline-flex;
    gap: 6px;
    min-height: 44px;
    align-items: center;
    color: var(--primary);
    font-weight: 600;
    text-underline-offset: 3px;
  }
</style>
