<script lang="ts">
  import IconBell from '@tabler/icons-svelte-runes/icons/bell';
  import IconMessagePlus from '@tabler/icons-svelte-runes/icons/message-plus';

  let {
    disabled = false,
    hasFeedback = false,
    onInbox,
    onLeaveFeedback
  }: {
    disabled?: boolean;
    hasFeedback?: boolean;
    onInbox: (launcher: HTMLButtonElement) => void;
    onLeaveFeedback: (launcher: HTMLButtonElement) => void;
  } = $props();

  function openInbox(event: MouseEvent): void {
    onInbox(event.currentTarget as HTMLButtonElement);
  }

  function openComposer(event: MouseEvent): void {
    onLeaveFeedback(event.currentTarget as HTMLButtonElement);
  }
</script>

<div aria-label="Feedback actions" class="mobile-feedback-shortcuts" role="group">
  <button aria-label="Leave feedback" {disabled} onclick={openComposer} type="button">
    <IconMessagePlus aria-hidden="true" size={22} stroke={1.8} />
  </button>
  <button
    aria-describedby={hasFeedback ? 'mobile-feedback-presence' : undefined}
    aria-label="Feedback inbox"
    class:has-feedback={hasFeedback}
    {disabled}
    onclick={openInbox}
    type="button"
  >
    <IconBell aria-hidden="true" size={22} stroke={1.8} />
    {#if hasFeedback}<span aria-hidden="true" class="mobile-feedback-dot"></span>{/if}
  </button>
  {#if hasFeedback}
    <span class="sr-only" id="mobile-feedback-presence">Feedback is available in the inbox.</span>
  {/if}
</div>

<style>
  .mobile-feedback-shortcuts {
    display: flex;
    gap: 4px;
    flex: 0 0 auto;
  }

  button {
    position: relative;
    display: grid;
    width: 44px;
    min-width: 44px;
    min-height: 44px;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 8px;
    color: var(--primary);
    background: transparent;
  }

  button:hover,
  button:active {
    background: var(--surface);
  }

  button:active {
    transform: translateY(1px);
  }

  button:focus-visible {
    outline: 0;
    box-shadow: inset 0 0 0 2px var(--info);
  }

  .mobile-feedback-dot {
    position: absolute;
    top: 8px;
    right: 8px;
    width: 8px;
    height: 8px;
    border: 1px solid var(--surface-raised);
    border-radius: 50%;
    background: var(--accent-warm);
  }

  @media (forced-colors: active) {
    button:focus-visible {
      outline: 2px solid Highlight;
      outline-offset: -4px;
      box-shadow: none;
    }

    .mobile-feedback-dot {
      background: Highlight;
    }
  }
</style>
