<script lang="ts">
  import IconMessageCircle from '@tabler/icons-svelte-runes/icons/message-circle';

  let {
    disabled = false,
    unreadCount = 0,
    onopen
  }: {
    disabled?: boolean;
    unreadCount?: number;
    onopen: (launcher: HTMLButtonElement) => void;
  } = $props();

  function open(event: MouseEvent): void {
    onopen(event.currentTarget as HTMLButtonElement);
  }
</script>

<button
  aria-describedby={unreadCount ? 'mobile-feedback-unread' : undefined}
  aria-label="Feedback"
  class="mobile-feedback-trigger"
  {disabled}
  onclick={open}
  type="button"
>
  <IconMessageCircle aria-hidden="true" size={22} stroke={1.8} />
  {#if unreadCount}
    <span aria-hidden="true" class="feedback-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
  {/if}
</button>
{#if unreadCount}
  <span class="sr-only" id="mobile-feedback-unread">
    {unreadCount} unread feedback {unreadCount === 1 ? 'thread' : 'threads'}
  </span>
{/if}

<style>
  .mobile-feedback-trigger {
    position: relative;
    display: grid;
    width: 44px;
    min-height: 44px;
    place-items: center;
    padding: 0;
    border: 0;
    border-radius: 8px;
    color: var(--primary);
    background: transparent;
  }
  .mobile-feedback-trigger:hover,
  .mobile-feedback-trigger:active {
    background: var(--surface);
  }
  .mobile-feedback-trigger:focus-visible {
    outline: 2px solid var(--info);
    outline-offset: -2px;
  }
  .feedback-badge {
    position: absolute;
    top: 3px;
    right: 1px;
    min-width: 17px;
    padding: 1px 4px;
    border: 1px solid var(--surface-raised);
    border-radius: 999px;
    color: white;
    background: var(--danger);
    font-size: 11px;
    font-weight: 700;
    line-height: 14px;
  }
</style>
