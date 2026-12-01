<script lang="ts">
  import { tick } from 'svelte';
  import IconCalendarCheck from '@tabler/icons-svelte-runes/icons/calendar-check';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconCrown from '@tabler/icons-svelte-runes/icons/crown';
  import IconLoader2 from '@tabler/icons-svelte-runes/icons/loader-2';
  import IconLogout from '@tabler/icons-svelte-runes/icons/logout';
  import IconSchool from '@tabler/icons-svelte-runes/icons/school';
  import IconSelector from '@tabler/icons-svelte-runes/icons/selector';
  import IconShield from '@tabler/icons-svelte-runes/icons/shield';
  import { prototypeSession } from '$lib/prototype-session';
  import { getV2RoleMeta, v2RoleDefinitions, type V2Role } from '$lib/v2-roles';

  import AdministratorAvatar from '$lib/components/AdministratorAvatar.svelte';

  let {
    activeRole,
    availableRoles = v2RoleDefinitions.map((role) => role.value),
    collapsed = false,
    email,
    isLoggingOut = false,
    name,
    onlogout,
    onselectrole
  }: {
    activeRole: V2Role;
    availableRoles?: V2Role[];
    collapsed?: boolean;
    email?: string;
    isLoggingOut?: boolean;
    name?: string;
    onlogout: () => void;
    onselectrole: (role: V2Role) => void;
  } = $props();

  const administratorName = $derived(
    name ?? $prototypeSession.administrator?.name ?? 'Church administrator'
  );
  const administratorEmail = $derived(email ?? $prototypeSession.administrator?.email ?? '');
  const currentMeta = $derived(getV2RoleMeta(activeRole));
  const options = $derived(
    v2RoleDefinitions.filter((definition) => availableRoles.includes(definition.value))
  );

  const roleIcons: Record<V2Role, typeof IconShield> = {
    owner: IconCrown,
    admin: IconShield,
    facilitator: IconCalendarCheck,
    school_facilitator: IconSchool
  };

  let open = $state(false);
  let container: HTMLDivElement | undefined = $state();
  let trigger: HTMLButtonElement | undefined = $state();

  function openMenu(): void {
    open = true;
    void tick().then(() => {
      const selected = container?.querySelector<HTMLButtonElement>(
        '[role="option"][aria-selected="true"]'
      );

      (selected ?? container?.querySelector<HTMLButtonElement>('[role="option"]'))?.focus();
    });
  }

  function closeMenu(returnFocus = false): void {
    open = false;

    if (returnFocus) {
      void tick().then(() => trigger?.focus());
    }
  }

  function choose(role: V2Role): void {
    closeMenu(true);

    if (role !== activeRole) {
      onselectrole(role);
    }
  }

  function handleWindowPointerDown(event: PointerEvent): void {
    if (open && event.target instanceof Node && container && !container.contains(event.target)) {
      closeMenu(false);
    }
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (!open || !container) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      closeMenu(true);

      return;
    }

    const buttons = [...container.querySelectorAll<HTMLButtonElement>('[role="option"]')];

    if (!buttons.length) return;

    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement);

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[(currentIndex + 1 + buttons.length) % buttons.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      buttons[(currentIndex - 1 + buttons.length) % buttons.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      buttons[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      buttons[buttons.length - 1]?.focus();
    }
  }
</script>

<svelte:window onkeydown={handleKeydown} onpointerdown={handleWindowPointerDown} />

<div bind:this={container} class:collapsed class="v2-sidebar-footer">
  <div class="v2-footer-role-region">
    {#if options.length > 1 && !collapsed}
      <button
        bind:this={trigger}
        aria-controls="v2-role-listbox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Switch role, currently ${currentMeta.label}`}
        class="v2-footer-role-trigger"
        onclick={() => (open ? closeMenu(false) : openMenu())}
        type="button"
      >
        <AdministratorAvatar email={administratorEmail} name={administratorName} size={30} />
        <span class="v2-footer-copy">
          <strong class="v2-footer-name">{administratorName}</strong>
          <span class="v2-footer-role">{currentMeta.label}</span>
        </span>
        <IconSelector aria-hidden="true" class="v2-footer-chevron" size={15} stroke={1.8} />
      </button>
    {:else}
      <div class="v2-footer-identity">
        <AdministratorAvatar email={administratorEmail} name={administratorName} size={30} />
        {#if !collapsed}
          <span class="v2-footer-copy">
            <strong class="v2-footer-name">{administratorName}</strong>
            <span class="v2-footer-role">{currentMeta.label}</span>
          </span>
        {/if}
      </div>
    {/if}

    {#if open && options.length > 1 && !collapsed}
      <div
        aria-label="Switch active role"
        class="v2-footer-popover"
        id="v2-role-listbox"
        role="listbox"
      >
        <p class="v2-footer-popover-heading" aria-hidden="true">Switch role</p>
        {#each options as option}
          {@const RoleIcon = roleIcons[option.value]}
          <button
            aria-selected={option.value === activeRole}
            class="v2-footer-option"
            class:selected={option.value === activeRole}
            onclick={() => choose(option.value)}
            role="option"
            type="button"
          >
            <span class="v2-footer-option-main">
              <RoleIcon aria-hidden="true" class="v2-footer-option-icon" size={16} stroke={1.8} />
              <span class="v2-footer-option-label">{option.label}</span>
            </span>
            {#if option.value === activeRole}
              <IconCheck aria-hidden="true" class="v2-footer-check" size={15} stroke={2.4} />
            {/if}
          </button>
        {/each}
      </div>
    {/if}
  </div>

  <button
    aria-busy={isLoggingOut || undefined}
    aria-label="Log out"
    class="v2-footer-logout"
    disabled={isLoggingOut}
    onclick={onlogout}
    title={collapsed ? 'Log out' : undefined}
    type="button"
  >
    {#if isLoggingOut}
      <IconLoader2 aria-hidden="true" class="v2-logout-spinner" size={17} stroke={2} />
      {#if !collapsed}
        <span class="v2-footer-logout-label">Logging out…</span>
      {/if}
    {:else}
      <IconLogout aria-hidden="true" size={17} stroke={1.8} />
      {#if !collapsed}
        <span class="v2-footer-logout-label">Log out</span>
      {/if}
    {/if}
  </button>
</div>

<style>
  .v2-sidebar-footer {
    position: relative;
    flex: 0 0 auto;
    display: grid;
    gap: 6px;
    margin-top: auto;
    padding-top: 12px;
    border-top: 1px solid rgb(255 255 255 / 9%);
  }

  .v2-footer-role-region {
    position: relative;
  }

  .v2-footer-role-trigger,
  .v2-footer-identity {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 42px;
    padding: 5px 8px;
    border-radius: 8px;
    color: #edf1e9;
    text-align: left;
  }

  .v2-footer-role-trigger {
    border: 1px solid rgb(255 255 255 / 10%);
    background: rgb(255 255 255 / 4%);
    cursor: pointer;
    transition:
      background-color 110ms cubic-bezier(0.2, 0, 0, 1),
      border-color 110ms cubic-bezier(0.2, 0, 0, 1);
  }

  .v2-footer-role-trigger:hover,
  .v2-footer-role-trigger:focus-visible,
  .v2-footer-role-trigger[aria-expanded='true'] {
    border-color: rgb(255 255 255 / 18%);
    background: rgb(255 255 255 / 8%);
  }

  .v2-footer-role-trigger:focus-visible,
  .v2-footer-logout:focus-visible,
  .v2-footer-option:focus-visible {
    outline: 2px solid #b8c5b6;
    outline-offset: 2px;
  }

  .v2-footer-copy {
    display: grid;
    gap: 1px;
    min-width: 0;
    flex: 1 1 auto;
  }

  .v2-footer-name,
  .v2-footer-role {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .v2-footer-name {
    color: #f4f7f1;
    font-size: clamp(13.5px, 0.98vw, 14.5px);
    font-weight: 600;
    line-height: 1.2;
  }

  .v2-footer-role {
    color: #b8c5b6;
    font-size: clamp(12px, 0.88vw, 13px);
    line-height: 1.25;
  }

  :global(.v2-footer-chevron) {
    flex: none;
    color: #9fb19e;
  }

  .v2-footer-popover {
    position: absolute;
    right: 0;
    bottom: calc(100% + 8px);
    left: 0;
    z-index: 12;
    display: grid;
    gap: 2px;
    padding: 5px;
    border: 1px solid #445d49;
    border-radius: 10px;
    background: #1d2b21;
    box-shadow: 0 12px 28px rgb(10 18 12 / 44%);
    animation: v2-popover-in 120ms cubic-bezier(0.2, 0, 0, 1);
  }

  .v2-footer-popover-heading {
    margin: 0;
    padding: 4px 8px 3px;
    color: #93a792;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.02em;
    line-height: 1.2;
  }

  .v2-footer-option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    width: 100%;
    min-height: 36px;
    padding: 6px 8px;
    border: 0;
    border-radius: 7px;
    color: #dce4da;
    background: transparent;
    font-size: clamp(13.5px, 0.98vw, 14.5px);
    font-weight: 500;
    line-height: 1.25;
    text-align: left;
    cursor: pointer;
    transition:
      background-color 110ms cubic-bezier(0.2, 0, 0, 1),
      color 110ms cubic-bezier(0.2, 0, 0, 1);
  }

  .v2-footer-option:hover,
  .v2-footer-option:focus-visible {
    color: #f4f7f1;
    background: #2b3e30;
  }

  .v2-footer-option.selected {
    color: #f4f7f1;
    background: #334a38;
    font-weight: 600;
  }

  .v2-footer-option-main {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .v2-footer-option-label {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  :global(.v2-footer-option-icon) {
    flex: none;
    color: #9cb09b;
  }

  .v2-footer-option.selected :global(.v2-footer-option-icon) {
    color: #d6e6d4;
  }

  :global(.v2-footer-check) {
    flex: none;
    color: #a9d6a3;
  }

  .v2-footer-logout {
    display: flex;
    align-items: center;
    gap: 9px;
    width: 100%;
    min-height: 36px;
    padding: 6px 10px;
    border: 0;
    border-radius: 8px;
    color: #b7c4b5;
    background: transparent;
    font-size: clamp(13.5px, 0.96vw, 14.5px);
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition:
      background-color 110ms cubic-bezier(0.2, 0, 0, 1),
      color 110ms cubic-bezier(0.2, 0, 0, 1);
  }

  .v2-footer-logout:hover,
  .v2-footer-logout:focus-visible {
    color: #f4f7f1;
    background: rgb(255 255 255 / 7%);
  }

  .v2-footer-logout:disabled {
    opacity: 0.72;
    cursor: default;
  }

  .v2-sidebar-footer.collapsed .v2-footer-identity,
  .v2-sidebar-footer.collapsed .v2-footer-logout {
    justify-content: center;
    padding: 6px;
  }

  :global(.v2-logout-spinner) {
    animation: v2-logout-spin 700ms linear infinite;
  }

  @keyframes v2-popover-in {
    from {
      opacity: 0;
      transform: translateY(4px);
    }

    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @keyframes v2-logout-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .v2-footer-role-trigger,
    .v2-footer-option,
    .v2-footer-logout {
      transition: none;
    }

    .v2-footer-popover {
      animation: none;
    }

    :global(.v2-logout-spinner) {
      animation-duration: 1.8s;
    }
  }
</style>
