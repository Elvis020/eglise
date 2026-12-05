<script lang="ts">
  import { enhance } from '$app/forms';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import type { SubmitFunction } from '@sveltejs/kit';
  import { onDestroy, tick } from 'svelte';
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconCircleCheck from '@tabler/icons-svelte-runes/icons/circle-check';
  import IconClockHour4 from '@tabler/icons-svelte-runes/icons/clock-hour-4';
  import IconDeviceFloppy from '@tabler/icons-svelte-runes/icons/device-floppy';
  import IconTrash from '@tabler/icons-svelte-runes/icons/trash';
  import IconLock from '@tabler/icons-svelte-runes/icons/lock';

  import {
    assignedWorkspaceRoles,
    isAssignedWorkspaceRole,
    workspaceRoleMetadata,
    workspaceRoles
  } from '$lib/access';
  import EgliseSelect, { type EgliseSelectOption } from '$lib/components/EgliseSelect.svelte';
  import PendingButton from '$lib/components/PendingButton.svelte';
  import { prototypeSession, updatePrototypeChurchName } from '$lib/prototype-session';
  import { showToast } from '$lib/toast';

  let { data, form } = $props();

  let churchName = $state('');
  let error = $state('');
  let hasEditedChurchName = $state(false);
  let inviteEmail = $state('');
  let inviteEmailTouched = $state(false);
  let inviteRole = $state('');
  let isCreatingInvitation = $state(false);
  let pendingAccessActions = $state<Record<string, boolean>>({});
  let revocationError = $state('');
  let roleDrafts = $state<Record<string, string>>({});
  let accessQuery = $state('');
  let accessStatus = $state('all');
  let accessRole = $state('all');
  let accessPage = $state(1);
  let revokeDialog = $state<HTMLDialogElement>();
  let revokeTarget = $state<
    { id: string; kind: 'member' | 'invitation'; name: string } | undefined
  >(undefined);
  let accessSearchTimer: ReturnType<typeof setTimeout> | undefined;

  const inviteRoleOptions: EgliseSelectOption[] = assignedWorkspaceRoles.map((role) => ({
    value: role,
    label: workspaceRoleMetadata[role].label
  }));
  const newInviteRoleOptions = [{ value: '', label: 'Choose a role' }, ...inviteRoleOptions];

  const accessStatusOptions: EgliseSelectOption[] = [
    { value: 'all', label: 'All access' },
    { value: 'active', label: 'Active access' },
    { value: 'pending', label: 'Pending invitation' }
  ];

  const accessRoleOptions: EgliseSelectOption[] = [
    { value: 'all', label: 'All roles' },
    ...workspaceRoles
      .filter((role) => role !== 'people_administrator')
      .map((role) => ({ value: role, label: workspaceRoleMetadata[role].label }))
  ];

  const inviteEmailError = $derived(
    !inviteEmail.trim()
      ? 'Enter an email address.'
      : /^\S+@\S+\.\S+$/.test(inviteEmail.trim())
        ? ''
        : 'Enter a valid email address.'
  );
  const canCreateInvitation = $derived(!inviteEmailError && isAssignedWorkspaceRole(inviteRole));
  const revocationActionId = $derived(revokeTarget ? `revoke-${revokeTarget.id}` : '');
  const isRevoking = $derived(Boolean(pendingAccessActions[revocationActionId]));

  type AccessRow =
    | {
        email: string;
        fullName: string;
        role: string;
        status: 'active';
        userId: string;
      }
    | {
        email: string;
        id: string;
        role: string;
        status: 'pending';
      };

  const accessRows = $derived(data.accessRows as AccessRow[]);
  const accessPageCount = $derived(
    Math.max(1, Math.ceil(data.accessTotalCount / data.accessPageSize))
  );
  const accessRangeStart = $derived(
    data.accessTotalCount ? (accessPage - 1) * data.accessPageSize + 1 : 0
  );
  const accessRangeEnd = $derived(
    Math.min(accessPage * data.accessPageSize, data.accessTotalCount)
  );

  $effect(() => {
    if (!hasEditedChurchName) {
      churchName = $prototypeSession.churchName;
    }
  });

  $effect(() => {
    if (form?.role) {
      inviteRole = form.role;
    }
  });

  $effect(() => {
    if (!inviteEmailTouched && form?.email) {
      inviteEmail = form.email;
    }
  });

  $effect(() => {
    accessQuery = data.accessFilters.query;
    accessStatus = data.accessFilters.status;
    accessRole = data.accessFilters.role;
    accessPage = data.accessFilters.page;
  });

  function updateAccessFilters(
    update: Partial<{ page: number; query: string; role: string; status: string }>
  ) {
    if (accessSearchTimer) {
      clearTimeout(accessSearchTimer);
      accessSearchTimer = undefined;
    }

    const nextQuery = update.query ?? accessQuery;
    const nextStatus = update.status ?? accessStatus;
    const nextRole = update.role ?? accessRole;
    const nextPage = update.page ?? accessPage;
    const searchParams = new URLSearchParams();

    if (nextQuery.trim()) searchParams.set('accessQuery', nextQuery.trim());
    if (nextStatus !== 'all') searchParams.set('accessStatus', nextStatus);
    if (nextRole !== 'all') searchParams.set('accessRole', nextRole);
    if (nextPage > 1) searchParams.set('accessPage', String(nextPage));

    accessQuery = nextQuery;
    accessStatus = nextStatus;
    accessRole = nextRole;
    accessPage = nextPage;

    void goto(`${page.url.pathname}${searchParams.size ? `?${searchParams}` : ''}`, {
      keepFocus: true,
      noScroll: true
    });
  }

  function scheduleAccessSearch() {
    if (accessSearchTimer) clearTimeout(accessSearchTimer);

    accessSearchTimer = setTimeout(() => updateAccessFilters({ page: 1 }), 250);
  }

  const trackInvitationCreation: SubmitFunction = () => {
    isCreatingInvitation = true;

    return async ({ result, update }) => {
      try {
        await update();

        if (result.type === 'success') {
          inviteEmail = '';
          inviteEmailTouched = false;

          if (typeof result.data?.accessMessage === 'string') {
            showToast(result.data.accessMessage);
          }
        }
      } finally {
        isCreatingInvitation = false;
      }
    };
  };

  const trackAccessAction =
    (getAction: () => string, closeDialog = false): SubmitFunction =>
    ({ formElement, submitter, cancel }) => {
      const action = getAction();
      const submittedFromFocus = document.activeElement === submitter;

      if (pendingAccessActions[action]) {
        cancel();

        return;
      }

      pendingAccessActions[action] = true;

      return async ({ result, update }) => {
        try {
          const restoreRoleFocus =
            !closeDialog &&
            (formElement.contains(document.activeElement) ||
              (submittedFromFocus && document.activeElement === document.body));

          await update();

          if (result.type === 'success') {
            if (!closeDialog) {
              delete roleDrafts[action];
              delete pendingAccessActions[action];
            }

            if (
              restoreRoleFocus &&
              (formElement.contains(document.activeElement) ||
                document.activeElement === document.body)
            ) {
              await tick();
              const target = formElement.isConnected
                ? formElement.querySelector<HTMLElement>('[role="combobox"]')
                : document.getElementById('access-search');

              target?.focus({ preventScroll: true });
            }

            if (typeof result.data?.accessMessage === 'string') {
              showToast(result.data.accessMessage);
            }

            if (closeDialog) {
              revokeDialog?.close();
              revokeTarget = undefined;
              revocationError = '';
              document.getElementById('access-search')?.focus({ preventScroll: true });
            }
          } else if (closeDialog && result.type === 'failure') {
            revocationError =
              typeof result.data?.accessError === 'string'
                ? result.data.accessError
                : 'We could not update workspace access. Please try again.';
          }
        } finally {
          delete pendingAccessActions[action];
        }
      };
    };

  function openRevocationDialog(target: {
    id: string;
    kind: 'member' | 'invitation';
    name: string;
  }) {
    revocationError = '';
    revokeTarget = target;
    void tick().then(() => revokeDialog?.showModal());
  }

  onDestroy(() => {
    if (accessSearchTimer) {
      clearTimeout(accessSearchTimer);
    }
  });

  function saveChurchName(event: SubmitEvent) {
    event.preventDefault();

    const nextName = churchName.trim().replace(/\s+/g, ' ');

    if (!nextName) {
      error = 'Enter a church name.';

      return;
    }

    if (!updatePrototypeChurchName(nextName)) {
      error = 'This browser could not save the church name.';

      return;
    }

    churchName = nextName;
    error = '';
    hasEditedChurchName = false;
    showToast('Church name saved.');
  }
</script>

<svelte:head><title>Settings | {$prototypeSession.churchName}</title></svelte:head>

<section class="page settings-page">
  <header class="page-head">
    <div>
      <h1 tabindex="-1">Settings</h1>
      <p class="page-intro">
        {data.authMode === 'supabase'
          ? 'Manage access for this church workspace.'
          : 'Set the name shown across this church workspace.'}
      </p>
    </div>
  </header>

  {#if data.authMode === 'prototype'}
    <form class="panel settings-form" onsubmit={saveChurchName}>
      <div class="field">
        <label for="church-name">Church name</label>
        <input
          aria-describedby={error ? 'church-name-error' : undefined}
          aria-invalid={error ? 'true' : undefined}
          id="church-name"
          maxlength="80"
          name="churchName"
          oninput={() => {
            error = '';
            hasEditedChurchName = true;
          }}
          required
          type="text"
          bind:value={churchName}
        />
        <p class="help">This name stays on this device for the prototype.</p>
        {#if error}
          <p class="field-error" id="church-name-error" role="alert">{error}</p>
        {/if}
      </div>

      <div class="settings-actions">
        <a class="button secondary" href="/people">
          <IconArrowLeft aria-hidden="true" size={18} stroke={1.8} />
          Back to people
        </a>
        <button class="button primary" type="submit">
          <IconDeviceFloppy aria-hidden="true" size={18} stroke={1.8} />
          Save church name
        </button>
      </div>
    </form>
  {/if}

  {#if data.authMode === 'supabase'}
    <div class="settings-sections">
      <section class="settings-section" aria-labelledby="access-title">
        <div class="settings-section-heading">
          <p class="eyebrow">Workspace</p>
          <h2 id="access-title">Access</h2>
          <p class="access-intro">
            Enter a person’s email address and choose their role. They receive that role
            automatically when they sign in with Google.
          </p>
        </div>

        {#if data.accessManagement === 'owner' || data.accessManagement === 'admin'}
          <section class="settings-subsection" aria-label="Invite someone">
            <form
              class="access-form"
              method="POST"
              action="?/invite"
              use:enhance={trackInvitationCreation}
            >
              <div class="field">
                <label for="invite-email">Email address</label>
                <input
                  aria-describedby={inviteEmailTouched && inviteEmailError
                    ? 'invite-email-error'
                    : undefined}
                  aria-invalid={inviteEmailTouched && inviteEmailError ? 'true' : undefined}
                  bind:value={inviteEmail}
                  id="invite-email"
                  name="email"
                  onblur={() => (inviteEmailTouched = true)}
                  placeholder="name@gmail.com"
                  required
                  type="email"
                />
                {#if inviteEmailTouched && inviteEmailError}
                  <p class="field-error" id="invite-email-error" role="alert">{inviteEmailError}</p>
                {/if}
              </div>

              <div class="field">
                <label for="invite-role">Workspace role</label>
                <input name="role" type="hidden" value={inviteRole} />
                <EgliseSelect
                  id="invite-role"
                  bind:value={inviteRole}
                  options={newInviteRoleOptions}
                />
              </div>

              {#if form?.inviteError}
                <p class="field-error" id="invite-error" role="alert">{form.inviteError}</p>
              {/if}

              <PendingButton
                class="button"
                disabled={!canCreateInvitation}
                pending={isCreatingInvitation}
                pendingLabel="Saving invitation…"
                type="submit"
                variant="primary"
              >
                Invite person
              </PendingButton>
            </form>

            <section class="role-guide" aria-labelledby="role-guide-title">
              <h3 id="role-guide-title">Role guide</h3>
              <dl>
                {#each assignedWorkspaceRoles as role}
                  <div>
                    <dt>{workspaceRoleMetadata[role].label}</dt>
                    <dd>{workspaceRoleMetadata[role].description}</dd>
                  </div>
                {/each}
              </dl>
            </section>
          </section>
        {/if}

        {#if data.accessManagement === 'owner'}
          <section class="settings-subsection access-list" aria-labelledby="workspace-access-title">
            <div>
              <h3 id="workspace-access-title">People with access</h3>
              <p>
                Active people can open the workspace with Google. Pending invitations take effect as
                soon as that email signs in.
              </p>
            </div>

            {#if form?.accessError}
              <p class="field-error access-feedback" role="alert">{form.accessError}</p>
            {/if}

            <div class="access-filters" aria-label="Filter workspace access">
              <div class="field access-search">
                <label for="access-search">Search access</label>
                <input
                  bind:value={accessQuery}
                  id="access-search"
                  oninput={scheduleAccessSearch}
                  placeholder="Name or email"
                  type="search"
                />
              </div>
              <div class="field">
                <label for="access-status">Status</label>
                <EgliseSelect
                  id="access-status"
                  bind:value={accessStatus}
                  onchange={(value) => updateAccessFilters({ page: 1, status: value })}
                  options={accessStatusOptions}
                />
              </div>
              <div class="field">
                <label for="access-role">Role</label>
                <EgliseSelect
                  id="access-role"
                  bind:value={accessRole}
                  onchange={(value) => updateAccessFilters({ page: 1, role: value })}
                  options={accessRoleOptions}
                />
              </div>
            </div>

            <div class="access-table-wrap">
              <table class="access-table">
                <colgroup>
                  <col class="access-person-column" />
                  <col class="access-status-column" />
                  <col class="access-role-column" />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Person</th>
                    <th scope="col">Access</th>
                    <th scope="col">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {#each accessRows as row (row.status === 'active' ? row.userId : row.id)}
                    <tr>
                      <th scope="row">
                        {#if row.status === 'active'}
                          <span class="access-person-name">{row.fullName}</span>
                        {/if}
                        <span class="access-person-email">{row.email}</span>
                      </th>
                      <td class="access-status-cell" data-label="Access">
                        <span class="access-status">
                          {#if row.status === 'active'}
                            <IconCircleCheck aria-hidden="true" size={18} stroke={1.8} />
                          {:else}
                            <IconClockHour4 aria-hidden="true" size={18} stroke={1.8} />
                          {/if}
                          <span>{row.status === 'active' ? 'Active' : 'Pending'}</span>
                        </span>
                      </td>
                      <td class="access-role-cell" data-label="Role">
                        <span aria-hidden="true" class="access-role-label">Role</span>
                        <div class="access-role-controls">
                          {#if row.status === 'active' && row.role === 'owner'}
                            <span class="owner-role" title="Protected">
                              <IconLock aria-hidden="true" size={16} stroke={1.8} />
                              Owner<span class="sr-only"> — protected</span>
                            </span>
                          {:else}
                            {@const isMember = row.status === 'active'}
                            {@const id = isMember ? row.userId : row.id}
                            {@const person = isMember ? row.fullName || row.email : row.email}
                            {@const roleId = `${isMember ? 'member' : 'invite'}-role-${id}`}
                            {@const selectedRole = roleDrafts[roleId] ?? row.role}
                            {@const saving = Boolean(pendingAccessActions[roleId])}
                            {@const removeLabel = `${isMember ? 'Remove access' : 'Revoke invitation'} for ${person}`}
                            <form
                              class="role-change-form"
                              method="POST"
                              action={isMember ? '?/changeRole' : '?/changeInvitationRole'}
                              use:enhance={trackAccessAction(() => roleId)}
                            >
                              <input
                                name={isMember ? 'userId' : 'invitationId'}
                                type="hidden"
                                value={id}
                              />
                              <input name="role" type="hidden" value={selectedRole} />
                              <label class="sr-only" for={roleId}>Access for {person}</label>
                              <EgliseSelect
                                id={roleId}
                                menuMode="floating"
                                disabled={saving}
                                options={isAssignedWorkspaceRole(row.role)
                                  ? inviteRoleOptions
                                  : [
                                      ...accessRoleOptions.filter(
                                        (option) => option.value === row.role
                                      ),
                                      ...inviteRoleOptions
                                    ]}
                                value={selectedRole}
                                onchange={(value) => {
                                  if (value === row.role) {
                                    delete roleDrafts[roleId];
                                  } else {
                                    roleDrafts[roleId] = value;
                                  }
                                }}
                              />
                              {#if selectedRole !== row.role || saving}
                                <PendingButton
                                  class="compact-action"
                                  pending={saving}
                                  pendingLabel="Saving…"
                                  type="submit"
                                  variant="secondary"
                                >
                                  Save
                                </PendingButton>
                              {/if}
                            </form>
                            <button
                              aria-label={removeLabel}
                              class="icon-button danger-icon-button access-remove"
                              disabled={saving}
                              onclick={() =>
                                openRevocationDialog({
                                  id,
                                  kind: isMember ? 'member' : 'invitation',
                                  name: person
                                })}
                              title={removeLabel}
                              type="button"
                            >
                              <IconTrash aria-hidden="true" size={16} stroke={1.8} />
                            </button>
                          {/if}
                        </div>
                      </td>
                    </tr>
                  {:else}
                    <tr>
                      <td class="access-empty" colspan="3"
                        >No people or invitations match these filters.</td
                      >
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>

            <div class="access-pagination">
              <p>
                Showing {accessRangeStart}–{accessRangeEnd} of {data.accessTotalCount}{' '}
                {data.accessTotalCount === 1 ? 'record' : 'records'}
              </p>
              {#if accessPageCount > 1}
                <nav aria-label="Access table pagination">
                  <button
                    class="button secondary compact-action"
                    disabled={accessPage === 1}
                    onclick={() => updateAccessFilters({ page: accessPage - 1 })}
                    type="button"
                  >
                    Previous
                  </button>
                  <span>Page {accessPage} of {accessPageCount}</span>
                  <button
                    class="button secondary compact-action"
                    disabled={accessPage === accessPageCount}
                    onclick={() => updateAccessFilters({ page: accessPage + 1 })}
                    type="button"
                  >
                    Next
                  </button>
                </nav>
              {/if}
            </div>
          </section>
        {:else if data.accessManagement === 'admin'}
          <p class="settings-section-message">
            Only the workspace Owner can view or change existing access.
          </p>
        {/if}
      </section>
    </div>
  {/if}
</section>

{#if data.authMode === 'supabase' && data.accessManagement === 'owner'}
  <dialog
    bind:this={revokeDialog}
    aria-busy={isRevoking || undefined}
    aria-labelledby="revoke-access-title"
  >
    <form
      method="POST"
      action={revokeTarget?.kind === 'member' ? '?/revokeMembership' : '?/revokeInvitation'}
      use:enhance={trackAccessAction(() => revocationActionId, true)}
    >
      <p class="dialog-context">Workspace access</p>
      <h2 id="revoke-access-title">
        {revokeTarget?.kind === 'member' ? 'Remove workspace access?' : 'Revoke invitation?'}
      </h2>
      <p>
        {#if revokeTarget?.kind === 'member'}
          {revokeTarget.name} will no longer be able to open this workspace. Their people records are
          not deleted.
        {:else}
          {revokeTarget?.name} will not gain workspace access if they sign in with Google. You can invite
          their email again later if needed.
        {/if}
      </p>
      {#if revocationError}
        <p class="field-error" role="alert">{revocationError}</p>
      {/if}
      {#if isRevoking}
        <p class="dialog-pending" role="status">
          {revokeTarget?.kind === 'member' ? 'Removing access…' : 'Revoking invitation…'}
        </p>
      {/if}
      {#if revokeTarget?.kind === 'member'}
        <input name="userId" type="hidden" value={revokeTarget.id} />
      {:else}
        <input name="invitationId" type="hidden" value={revokeTarget?.id ?? ''} />
      {/if}
      <div class="dialog-actions">
        <button
          class="button secondary"
          disabled={isRevoking}
          onclick={() => revokeDialog?.close()}
          type="button"
        >
          Keep access
        </button>
        <PendingButton
          class="button"
          pending={isRevoking}
          pendingLabel={revokeTarget?.kind === 'member'
            ? 'Removing access…'
            : 'Revoking invitation…'}
          type="submit"
          variant="danger"
        >
          {revokeTarget?.kind === 'member' ? 'Remove access' : 'Revoke invitation'}
        </PendingButton>
      </div>
    </form>
  </dialog>
{/if}

<style>
  .settings-sections {
    display: grid;
    margin-top: 32px;
  }
  .settings-section {
    display: grid;
  }
  .settings-section-heading {
    padding-bottom: 24px;
  }
  .settings-section h2 {
    margin: 4px 0 0;
    font: 400 28px/1.15 var(--font-display);
  }
  .access-intro {
    margin: 8px 0 0;
    color: var(--text-secondary);
  }
  .settings-subsection {
    display: grid;
    gap: 20px;
    padding: 32px 0;
  }
  .settings-section-message {
    margin: 0;
    padding: 24px 0 0;
    border-top: 1px solid var(--border);
    color: var(--text-secondary);
  }
  .access-list {
    border-top: 1px solid var(--border);
  }
  .access-list h3 {
    margin: 0;
    font: 600 20px/1.2 var(--font-ui);
  }
  .access-list p {
    max-width: 76ch;
    margin: 6px 0 0;
    color: var(--text-secondary);
  }
  .access-form {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(240px, 1fr) auto;
    gap: 16px;
    align-items: start;
  }
  .access-form > :global(.button) {
    margin-top: 30px;
  }
  .access-form .field-error {
    grid-column: 1 / -1;
    margin: -8px 0 0;
  }
  .role-guide {
    display: grid;
    gap: 12px;
    padding: 16px 0 0;
  }
  .role-guide h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
  }
  .role-guide dl {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    margin: 0;
    padding: 0;
  }
  .role-guide dl > div {
    min-width: 0;
  }
  .role-guide dt {
    font-weight: 700;
  }
  .role-guide dd {
    margin: 4px 0 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .access-feedback {
    margin: 0;
    padding: 10px 12px;
    border: 1px solid currentColor;
    border-radius: 8px;
  }
  .access-filters {
    display: grid;
    grid-template-columns: minmax(220px, 1fr) repeat(2, minmax(160px, 220px));
    gap: 12px;
    align-items: end;
  }
  .access-search {
    min-width: 0;
  }
  .access-table-wrap {
    overflow-x: auto;
  }
  .access-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
    text-align: left;
  }
  .access-status-column {
    width: 120px;
  }
  .access-role-column {
    width: max(300px, 35%);
  }
  .access-table th,
  .access-table td {
    padding: 8px 12px;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }
  .access-table thead th {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 600;
  }
  .access-table tbody th {
    min-width: 0;
  }
  .access-person-name,
  .access-person-email {
    display: block;
  }
  .access-person-name {
    font-weight: 600;
  }
  .access-person-email {
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 400;
    overflow-wrap: anywhere;
  }
  .access-status {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    color: var(--text-secondary);
    font-size: 14px;
    white-space: nowrap;
  }
  .access-role-label {
    display: none;
  }
  .access-role-controls {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .role-change-form {
    display: flex;
    gap: 8px;
    align-items: center;
    min-width: 0;
    flex: 1;
  }
  .role-change-form :global(.eglise-select) {
    width: 150px;
    max-width: 100%;
    min-width: 0;
  }
  .access-remove {
    margin-left: auto;
    flex: none;
  }
  .owner-role {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .role-change-form :global(.compact-action),
  .compact-action {
    min-height: 40px;
    padding: 7px 10px;
    font-size: 14px;
    white-space: nowrap;
  }
  .dialog-pending {
    margin: 16px 0 0;
    padding: 8px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--primary);
    background: var(--surface);
    font-weight: 600;
  }
  .access-empty {
    padding: 16px;
    color: var(--text-secondary);
    text-align: center;
  }
  .access-pagination {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
    padding: 16px 0 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .access-pagination p {
    margin: 0;
  }
  .access-pagination nav {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  @media (max-width: 960px) {
    .access-form {
      grid-template-columns: 1fr;
    }
    .access-form :global(.button) {
      width: 100%;
      margin-top: 0;
    }
    .role-guide dl {
      grid-template-columns: 1fr;
      gap: 12px;
    }
    .access-filters {
      grid-template-columns: 1fr;
    }
    .access-table-wrap {
      overflow: visible;
    }
    .access-table,
    .access-table tbody,
    .access-table th,
    .access-table td {
      display: block;
      width: 100%;
    }
    .access-table thead {
      display: none;
    }
    .access-table tr {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 4px 12px;
      padding: 12px 0;
      border-bottom: 1px solid var(--border);
    }
    .access-table th,
    .access-table td {
      padding: 0;
      border: 0;
    }
    .access-table .access-role-cell {
      display: flex;
      grid-column: 1 / -1;
      flex-wrap: wrap;
      gap: 4px 8px;
      align-items: center;
    }
    .access-table td[data-label]::before {
      display: none;
    }
    .access-role-label {
      display: inline;
      color: var(--text-secondary);
      font-size: var(--text-xs);
    }
    .access-role-controls {
      flex: 1 0 auto;
      max-width: 100%;
    }
    .access-status-cell {
      text-align: right;
    }
    .compact-action,
    .role-change-form :global(.compact-action),
    .access-remove {
      min-height: 44px;
    }
    .access-remove {
      min-width: 44px;
    }
    .access-table td.access-empty {
      grid-column: 1 / -1;
      padding: 16px 0;
    }
    .access-pagination {
      align-items: flex-start;
      flex-direction: column;
    }
    .access-pagination nav {
      width: 100%;
      justify-content: space-between;
    }
  }
</style>
