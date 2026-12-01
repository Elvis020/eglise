<script lang="ts">
  import { flushSync, tick, onMount } from 'svelte';
  import type { Component } from 'svelte';
  import { page } from '$app/state';
  import { lockPageScroll } from '$lib/page-scroll';

  import IconLogout from '@tabler/icons-svelte-runes/icons/logout';
  import IconMessageCircle from '@tabler/icons-svelte-runes/icons/message-circle';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  export type MobileNavigationItem = {
    active: boolean;
    disabled?: boolean;
    href: string;
    icon: Component<{ size?: number; stroke?: number; 'aria-hidden'?: boolean }>;
    label: string;
  };

  export type MobileNavigationGroup = {
    items: MobileNavigationItem[];
    label: string;
  };

  let {
    churchName,
    feedbackHref = '/feedback',
    groups,
    isLoggingOut = false,
    unreadCount = 0,
    onLogout,
    onReturnFocus,
    onStateChange,
    open: requestedOpen = false
  }: {
    churchName: string;
    feedbackHref?: string;
    groups: MobileNavigationGroup[];
    isLoggingOut?: boolean;
    unreadCount?: number;
    onLogout: () => void;
    onReturnFocus: () => void;
    onStateChange: (open: boolean) => void;
    open?: boolean;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let closeButton = $state<HTMLButtonElement>();
  let backdropPointerStarted = false;
  let releaseScroll: (() => void) | undefined;
  let shouldRestoreFocus = true;
  let focusRestoreFrame: number | undefined;

  async function show(): Promise<void> {
    if (!dialog || dialog.open) return;

    backdropPointerStarted = false;
    dialog.showModal();
    onStateChange(true);
    releaseScroll = lockPageScroll();
    await tick();
    closeButton?.focus();
  }

  function dismiss(): void {
    if (dialog?.open) dialog.close();
  }

  function handleClose(): void {
    onStateChange(false);
    releaseScroll?.();
    releaseScroll = undefined;
    flushSync();

    if (shouldRestoreFocus && window.innerWidth <= 960) {
      focusRestoreFrame = requestAnimationFrame(() => {
        focusRestoreFrame = undefined;

        if (!dialog?.open && !document.querySelector('dialog[open]')) onReturnFocus();
      });
    }

    shouldRestoreFocus = true;
  }

  function handleBackdropPointerDown(event: PointerEvent): void {
    backdropPointerStarted = event.target === event.currentTarget;
  }

  function handleBackdropClick(event: MouseEvent): void {
    if (backdropPointerStarted && event.target === event.currentTarget) {
      dismiss();
    }

    backdropPointerStarted = false;
  }

  function handleLogout(): void {
    shouldRestoreFocus = false;
    onStateChange(false);
    flushSync();
    dismiss();
    onReturnFocus();
    onLogout();
  }

  function handleNavigation(): void {
    shouldRestoreFocus = false;
    dismiss();
  }

  function handleFeedbackNavigation(): void {
    shouldRestoreFocus = false;
    onStateChange(false);
    flushSync();
    dismiss();
  }

  function handleResize(): void {
    if (window.innerWidth > 960) onStateChange(false);
  }

  onMount(() => {
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (focusRestoreFrame !== undefined) cancelAnimationFrame(focusRestoreFrame);
      releaseScroll?.();
    };
  });

  $effect(() => {
    if (requestedOpen) {
      void show();
    } else {
      dismiss();
    }
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="mobile-navigation-title"
  class="mobile-navigation-dialog"
  id="mobile-navigation"
  onclick={handleBackdropClick}
  onclose={handleClose}
  onpointerdown={handleBackdropPointerDown}
>
  <section class="mobile-navigation-sheet">
    <header class="mobile-navigation-header">
      <div class="mobile-navigation-title">
        <p class="dialog-context">{churchName}</p>
        <h2 id="mobile-navigation-title">Navigate</h2>
      </div>
      <button
        bind:this={closeButton}
        aria-label="Close application navigation"
        class="mobile-navigation-close"
        onclick={dismiss}
        type="button"
      >
        <IconX aria-hidden={true} size={24} stroke={1.8} />
      </button>
    </header>

    <div class="mobile-navigation-scroll" data-mobile-navigation-scroll>
      <div class="mobile-feedback-actions">
        <a
          aria-describedby={unreadCount ? 'drawer-feedback-unread' : undefined}
          aria-current={page.url.pathname === '/feedback' ? 'page' : undefined}
          aria-label="Feedback"
          href={feedbackHref}
          onclick={handleFeedbackNavigation}
        >
          <IconMessageCircle aria-hidden={true} size={20} stroke={1.8} />
          <span>Feedback</span>
          {#if unreadCount}
            <span aria-hidden="true" class="drawer-feedback-badge"
              >{unreadCount > 9 ? '9+' : unreadCount}</span
            >
          {/if}
        </a>
      </div>
      {#if unreadCount}
        <span class="sr-only" id="drawer-feedback-unread">
          {unreadCount} unread feedback {unreadCount === 1 ? 'thread' : 'threads'}
        </span>
      {/if}

      <nav aria-label="Primary mobile navigation" class="mobile-navigation-list">
        {#each groups as group, groupIndex}
          <section
            class="mobile-navigation-group"
            aria-labelledby={`mobile-navigation-group-${groupIndex}`}
          >
            <p id={`mobile-navigation-group-${groupIndex}`}>{group.label}</p>
            {#each group.items as item}
              {@const Icon = item.icon}
              {#if item.disabled}
                <span aria-disabled="true" class="mobile-navigation-disabled">
                  <Icon aria-hidden={true} size={21} stroke={1.8} />
                  <span>{item.label}</span>
                </span>
              {:else}
                <a
                  aria-current={item.active ? 'page' : undefined}
                  class:active={item.active}
                  class:mobile-navigation-person-link={item.href === '/people'}
                  href={item.href}
                  onclick={handleNavigation}
                >
                  <Icon aria-hidden={true} size={21} stroke={1.8} />
                  <span>{item.label}</span>
                </a>
              {/if}
            {/each}
          </section>
        {/each}
      </nav>
    </div>

    <footer class="mobile-navigation-footer">
      <button
        aria-busy={isLoggingOut || undefined}
        class="mobile-navigation-logout"
        disabled={isLoggingOut}
        onclick={handleLogout}
        type="button"
      >
        <IconLogout aria-hidden={true} size={20} stroke={1.8} />
        {isLoggingOut ? 'Logging out…' : 'Log out'}
      </button>
    </footer>
  </section>
</dialog>

<style>
  .mobile-navigation-disabled {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 10px 12px;
    border-radius: 8px;
    color: var(--text-secondary);
    opacity: 0.52;
    cursor: not-allowed;
  }
</style>
