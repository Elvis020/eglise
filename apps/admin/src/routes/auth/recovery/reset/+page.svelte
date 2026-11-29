<script lang="ts">
  import { enhance } from '$app/forms';
  import type { SubmitFunction } from '@sveltejs/kit';
  import IconInfoCircle from '@tabler/icons-svelte-runes/icons/info-circle';

  import AuthRecoveryPage from '$lib/components/AuthRecoveryPage.svelte';
  import PasswordField from '$lib/components/PasswordField.svelte';
  import PendingButton from '$lib/components/PendingButton.svelte';

  type RecoveryResetForm = {
    error?: string;
    field?: 'confirmPassword' | 'password';
  } | null;

  let { data, form } = $props();
  let password = $state('');
  let confirmPassword = $state('');
  let passwordError = $state('');
  let confirmPasswordError = $state('');
  let isSubmitting = $state(false);

  const resetForm = $derived(form as RecoveryResetForm);
  const serverError = $derived(resetForm?.field ? '' : (resetForm?.error ?? ''));
  const visiblePasswordError = $derived(
    passwordError || (resetForm?.field === 'password' ? resetForm.error : '')
  );
  const visibleConfirmPasswordError = $derived(
    confirmPasswordError || (resetForm?.field === 'confirmPassword' ? resetForm.error : '')
  );

  const submitNewPassword: SubmitFunction = ({ cancel }) => {
    passwordError = '';
    confirmPasswordError = '';

    if (password.length < 12) passwordError = 'Use at least 12 characters.';
    if (password !== confirmPassword) confirmPasswordError = 'Passwords do not match.';

    if (passwordError || confirmPasswordError) {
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

<svelte:head><title>Choose a new password | Eglise</title></svelte:head>

<AuthRecoveryPage
  eyebrow="Account recovery"
  introduction={data.canReset
    ? 'Choose a new password for your account.'
    : 'This password reset link is no longer available.'}
  title={data.canReset ? 'Choose a new password' : 'Reset link unavailable'}
>
  {#if data.canReset}
    <form class="reset-form" method="POST" use:enhance={submitNewPassword} novalidate>
      <div class="field">
        <label for="new-password">New password</label>
        <PasswordField
          autocomplete="new-password"
          ariaDescribedby={visiblePasswordError ? 'new-password-error' : 'new-password-help'}
          ariaInvalid={Boolean(visiblePasswordError)}
          bind:value={password}
          id="new-password"
          minlength={12}
          name="password"
          oninput={() => (passwordError = '')}
          required
        />
        <p class="help" id="new-password-help">Use at least 12 characters.</p>
        {#if visiblePasswordError}
          <p class="field-error" id="new-password-error" role="alert">{visiblePasswordError}</p>
        {/if}
      </div>

      <div class="field">
        <label for="confirm-password">Confirm new password</label>
        <PasswordField
          autocomplete="new-password"
          ariaDescribedby={visibleConfirmPasswordError ? 'confirm-password-error' : undefined}
          ariaInvalid={Boolean(visibleConfirmPasswordError)}
          bind:value={confirmPassword}
          id="confirm-password"
          minlength={12}
          name="confirmPassword"
          oninput={() => (confirmPasswordError = '')}
          required
        />
        {#if visibleConfirmPasswordError}
          <p class="field-error" id="confirm-password-error" role="alert">
            {visibleConfirmPasswordError}
          </p>
        {/if}
      </div>

      {#if serverError}
        <p class="reset-error" role="alert">{serverError}</p>
      {/if}

      <PendingButton
        class="reset-submit"
        pending={isSubmitting}
        pendingLabel="Resetting password…"
        type="submit"
      >
        Reset password
      </PendingButton>
    </form>
  {:else}
    <aside class="reset-note" aria-label="Password reset information">
      <IconInfoCircle aria-hidden="true" size={17} stroke={1.8} />
      <p>
        Request a fresh password reset link, then open it in this same browser and on this same
        device.
      </p>
    </aside>
  {/if}

  <p class="reset-alternate">
    <a href={data.canReset ? '/login' : '/forgot-password'}>
      {data.canReset ? 'Return to sign in' : 'Request a fresh link'}
    </a>
  </p>
</AuthRecoveryPage>

<style>
  .reset-form {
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
  .help,
  .field-error,
  .reset-error {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .field-error,
  .reset-error {
    color: var(--danger);
  }
  .field-error {
    font-size: 14px;
    line-height: 1.35;
  }
  :global(.reset-submit) {
    min-height: 46px;
    margin-top: 2px;
    font-weight: 600;
  }
  .reset-note {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 10px;
    align-items: start;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .reset-note :global(svg) {
    margin-top: 2px;
    color: var(--info);
  }
  .reset-note p {
    margin: 0;
  }
  .reset-alternate {
    margin: 24px 0 0;
    padding-top: 20px;
    border-top: 1px solid var(--border);
    text-align: center;
  }
  .reset-alternate a {
    display: inline-flex;
    min-height: 44px;
    align-items: center;
    padding: 0 6px;
    color: var(--primary);
    font-weight: 600;
    text-underline-offset: 3px;
  }
</style>
