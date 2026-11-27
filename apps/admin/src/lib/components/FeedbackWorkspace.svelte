<script lang="ts">
  import { browser } from '$app/environment';
  import { onDestroy, onMount, tick } from 'svelte';
  import IconArrowLeft from '@tabler/icons-svelte-runes/icons/arrow-left';
  import IconCheck from '@tabler/icons-svelte-runes/icons/check';
  import IconChevronLeft from '@tabler/icons-svelte-runes/icons/chevron-left';
  import IconChevronRight from '@tabler/icons-svelte-runes/icons/chevron-right';
  import IconMessageCircle from '@tabler/icons-svelte-runes/icons/message-circle';
  import IconPlus from '@tabler/icons-svelte-runes/icons/plus';
  import IconRefresh from '@tabler/icons-svelte-runes/icons/refresh';
  import IconX from '@tabler/icons-svelte-runes/icons/x';

  import EgliseSelect from '$lib/components/EgliseSelect.svelte';
  import PendingButton from '$lib/components/PendingButton.svelte';
  import {
    createFeedbackClient,
    feedbackPageSize,
    feedbackSources,
    feedbackTypes,
    type FeedbackContext,
    type FeedbackItem,
    type FeedbackReply,
    type FeedbackSource,
    type FeedbackType
  } from '$lib/feedback';
  import { showToast } from '$lib/toast';

  type View = 'list' | 'new' | 'thread';
  type Status = 'open' | 'all';
  type Draft = {
    body: string;
    mutationId: string;
    source: FeedbackSource;
    subject: string;
    type: FeedbackType;
  };
  type ReplyDraft = { body: string; mutationId: string };

  let {
    context,
    initialStatus = 'open',
    onunreadchange,
    start = 'list',
    source,
    onclose
  }: {
    context: FeedbackContext;
    initialStatus?: Status;
    onunreadchange?: (
      context: Pick<FeedbackContext, 'userId' | 'workspaceId'>,
      count: number
    ) => void;
    start?: 'list' | 'new';
    source: FeedbackSource;
    onclose: () => void;
  } = $props();

  const draftPrefix = 'eglise:feedback-draft:v1';
  const client = $derived(createFeedbackClient(context));
  const sourceLabel = feedbackSources.find((entry) => entry.value === source)?.label ?? 'This page';
  const sourceOptions = feedbackSources.map((entry) => ({
    value: entry.value,
    label: entry.label
  }));

  let dialog = $state<HTMLDialogElement>();
  let view = $state<View>('list');
  let status = $state<Status>('open');
  let page = $state(1);
  let items = $state<FeedbackItem[]>([]);
  let total = $state(0);
  let selected = $state<FeedbackItem>();
  let selectedId = $state('');
  let replies = $state<FeedbackReply[]>([]);
  let draft = $state<Draft>(emptyDraft());
  let replyDraft = $state<ReplyDraft>(emptyReplyDraft());
  let listPending = $state(false);
  let detailPending = $state(false);
  let writePending = $state<'create' | 'reply' | 'resolve' | null>(null);
  let listError = $state('');
  let detailError = $state('');
  let formError = $state('');
  let resolveConfirmation = $state(false);
  let resolveMutationId = $state('');
  let resolveTarget = $state<boolean>();
  let resolveThreadId = $state('');
  let didClose = false;
  let listRequest = 0;
  let detailRequest = 0;
  let active = true;

  const totalPages = $derived(Math.max(1, Math.ceil(total / feedbackPageSize)));
  const isContextual = $derived(start === 'new');
  const canResolve = $derived(Boolean(context.canResolve));

  function draftKey(): string {
    const scope = isContextual ? `page:${source}` : 'inbox';

    return `${draftPrefix}:${context.workspaceId}:${context.userId}:new:${scope}`;
  }

  function replyKey(id: string): string {
    return `${draftPrefix}:${context.workspaceId}:${context.userId}:reply:${id}`;
  }

  function makeMutationId(): string {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();

    const bytes = new Uint8Array(16);

    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else bytes.forEach((_, index) => (bytes[index] = Math.floor(Math.random() * 256)));

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;

    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }

  function emptyDraft(): Draft {
    return {
      body: '',
      mutationId: makeMutationId(),
      source,
      subject: '',
      type: feedbackTypes[0].value
    };
  }

  function emptyReplyDraft(): ReplyDraft {
    return { body: '', mutationId: makeMutationId() };
  }

  function readDraft<T>(key: string, fallback: T): T {
    if (!browser) return fallback;

    try {
      const stored = sessionStorage.getItem(key);

      return stored ? ({ ...fallback, ...JSON.parse(stored) } as T) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveDraft(key: string, value: unknown): void {
    if (!browser) return;

    try {
      sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Feedback remains usable when storage is unavailable.
    }
  }

  function clearDraft(key: string): void {
    if (!browser) return;

    try {
      sessionStorage.removeItem(key);
    } catch {
      // A stale draft is safer than breaking a completed feedback action.
    }
  }

  function updateDraft(next: Partial<Draft>): void {
    const changed = Object.entries(next).some(
      ([key, value]) => draft[key as keyof Draft] !== value
    );

    draft = { ...draft, ...next, mutationId: changed ? makeMutationId() : draft.mutationId };
  }

  function updateReplyDraft(body: string): void {
    replyDraft = {
      body,
      mutationId: body === replyDraft.body ? replyDraft.mutationId : makeMutationId()
    };
  }

  function formatDate(value: string): string {
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(
      new Date(value)
    );
  }

  function formatDateTime(value: string): string {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      month: 'short'
    }).format(new Date(value));
  }

  function initials(name: string): string {
    return name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }

  function typeLabel(type: FeedbackType): string {
    return feedbackTypes.find((entry) => entry.value === type)?.label ?? 'Feedback';
  }

  function errorMessage(error: unknown, fallback: string): string {
    return error instanceof Error && error.message ? error.message : fallback;
  }

  async function loadList(nextPage = page, nextStatus = status): Promise<void> {
    const request = ++listRequest;

    listPending = true;
    listError = '';

    try {
      const result = await client.list(nextStatus, nextPage);

      if (!active || request !== listRequest) return;

      items = result.items;
      total = result.total;
      page = result.page;
      status = nextStatus;
    } catch (error) {
      if (!active || request !== listRequest) return;

      listError = errorMessage(
        error,
        'We could not load feedback. Check your connection and try again.'
      );
    } finally {
      if (active && request === listRequest) listPending = false;
    }
  }

  async function openThread(id: string): Promise<void> {
    if (writePending) return;

    const request = ++detailRequest;

    view = 'thread';
    if (selectedId !== id) {
      resolveConfirmation = false;
      resolveMutationId = '';
      resolveTarget = undefined;
      resolveThreadId = '';
    }
    selectedId = id;
    detailPending = true;
    detailError = '';
    formError = '';
    selected = undefined;
    replies = [];

    try {
      const result = await client.detail(id);

      if (!active || request !== detailRequest) return;

      selected = result.item;
      replies = result.replies;
      replyDraft = readDraft(replyKey(id), emptyReplyDraft());
      detailPending = false;
      void acknowledgeDisplayedThread(id, result.activityVersion, request);
    } catch (error) {
      if (!active || request !== detailRequest) return;

      detailError = errorMessage(error, 'This feedback thread could not be loaded.');
    } finally {
      if (active && request === detailRequest) detailPending = false;
    }
  }

  async function acknowledgeDisplayedThread(
    id: string,
    activityVersion: number,
    request: number
  ): Promise<void> {
    const unreadContext = { userId: context.userId, workspaceId: context.workspaceId };
    const receiptClient = client;

    await tick();

    if (
      !active ||
      request !== detailRequest ||
      view !== 'thread' ||
      selectedId !== id ||
      !selected ||
      detailPending ||
      !dialog?.open ||
      document.visibilityState !== 'visible'
    ) {
      return;
    }

    try {
      const count = await receiptClient.markRead(id, activityVersion);

      if (
        !active ||
        request !== detailRequest ||
        view !== 'thread' ||
        selectedId !== id ||
        !dialog?.open ||
        document.visibilityState !== 'visible' ||
        unreadContext.userId !== context.userId ||
        unreadContext.workspaceId !== context.workspaceId
      ) {
        return;
      }

      selected = { ...selected, isUnread: false };
      items = items.map((item) => (item.id === id ? { ...item, isUnread: false } : item));
      onunreadchange?.(unreadContext, count);
    } catch {
      // The thread is already visible. A read-receipt failure must not hide it or its reply composer.
    }
  }

  function showNew(): void {
    if (writePending) return;

    formError = '';
    draft = readDraft(draftKey(), emptyDraft());
    if (isContextual) draft = { ...draft, source };
    view = 'new';
  }

  function showList(): void {
    if (writePending) return;

    view = 'list';
    resolveConfirmation = false;
    formError = '';
    void loadList();
  }

  async function sendFeedback(): Promise<void> {
    if (writePending) return;

    const subject = draft.subject.trim();
    const body = draft.body.trim();

    if (!subject || !body) {
      formError = 'Add a subject and message before sending feedback.';

      return;
    }

    writePending = 'create';
    formError = '';
    const key = draftKey();

    try {
      await client.create({
        type: draft.type,
        source: isContextual ? source : draft.source,
        subject,
        body,
        mutationId: draft.mutationId
      });
      if (!active) return;

      clearDraft(key);
      draft = emptyDraft();
      showToast('Feedback sent. Thank you for helping improve Eglise.');

      if (isContextual) closeWorkspace();
      else {
        writePending = null;
        showList();
      }
    } catch (error) {
      if (active) formError = errorMessage(error, 'Your feedback was not sent. Please try again.');
    } finally {
      if (active) writePending = null;
    }
  }

  async function sendReply(): Promise<void> {
    if (!selected) return;
    if (writePending) return;

    const body = replyDraft.body.trim();

    if (!body) {
      formError = 'Write a reply before sending it.';

      return;
    }

    writePending = 'reply';
    formError = '';
    const feedbackId = selected.id;
    const key = replyKey(feedbackId);

    try {
      await client.reply(feedbackId, { body, mutationId: replyDraft.mutationId });
      if (!active || selectedId !== feedbackId) return;

      clearDraft(key);
      replyDraft = emptyReplyDraft();
      writePending = null;
      await openThread(feedbackId);
      showToast('Reply sent.');
    } catch (error) {
      if (active && selectedId === feedbackId) {
        formError = errorMessage(error, 'Your reply was not sent. Please try again.');
      }
    } finally {
      if (active) writePending = null;
    }
  }

  async function setResolved(resolved: boolean): Promise<void> {
    if (!selected) return;
    if (writePending) return;

    const feedbackId = selected.id;
    const mutationId =
      resolveThreadId === feedbackId && resolveTarget === resolved && resolveMutationId
        ? resolveMutationId
        : makeMutationId();

    resolveThreadId = feedbackId;
    resolveTarget = resolved;
    resolveMutationId = mutationId;
    writePending = 'resolve';
    formError = '';

    try {
      await client.resolve(feedbackId, { resolved, mutationId });
      if (!active || selectedId !== feedbackId) return;

      resolveMutationId = '';
      resolveTarget = undefined;
      resolveConfirmation = false;
      writePending = null;
      await openThread(feedbackId);
      if (active && selectedId === feedbackId) void loadList(page, status);
      showToast(resolved ? 'Feedback marked resolved.' : 'Feedback reopened.');
    } catch (error) {
      if (active && selectedId === feedbackId) {
        formError = errorMessage(
          error,
          'The feedback status could not be updated. Please try again.'
        );
      }
    } finally {
      if (active) writePending = null;
    }
  }

  function closeWorkspace(): void {
    if (dialog?.open) dialog.close();
  }

  function handleDialogClose(): void {
    if (didClose) return;

    didClose = true;
    onclose();
  }

  $effect(() => {
    if (browser && view === 'new') saveDraft(draftKey(), draft);
  });

  $effect(() => {
    if (browser && selected && view === 'thread') saveDraft(replyKey(selected.id), replyDraft);
  });

  onMount(() => {
    view = start;
    status = initialStatus;
    draft = readDraft(draftKey(), emptyDraft());
    if (isContextual) draft = { ...draft, source };
    void tick().then(() => {
      if (!dialog?.open) dialog?.showModal();
    });

    if (start === 'list') void loadList(1);

    return () => {
      active = false;
    };
  });

  onDestroy(() => {
    active = false;
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="feedback-workspace-title"
  class="feedback-workspace"
  data-testid="feedback-workspace"
  onclose={handleDialogClose}
>
  <section class="feedback-panel">
    <header class="feedback-header">
      <div>
        <p class="dialog-context">
          {context.prototype ? 'Prototype feedback · session-only demo' : 'Workspace feedback'}
        </p>
        <h2 id="feedback-workspace-title">Feedback</h2>
      </div>
      <button
        aria-label="Close feedback"
        class="feedback-icon-button"
        onclick={closeWorkspace}
        type="button"
      >
        <IconX aria-hidden="true" size={22} stroke={1.8} />
      </button>
    </header>

    {#if view === 'list'}
      <div class="feedback-content">
        <div class="feedback-list-toolbar">
          <div>
            <p class="feedback-context">Shared workspace inbox</p>
            <p class="feedback-guidance">
              Do not include private member or pastoral details in product feedback.
            </p>
          </div>
          <button class="button primary" onclick={showNew} type="button">
            <IconPlus aria-hidden="true" size={18} stroke={1.8} />New feedback
          </button>
        </div>

        <div class="feedback-status-tabs" aria-label="Feedback status">
          <button
            aria-pressed={status === 'open'}
            class:active={status === 'open'}
            onclick={() => loadList(1, 'open')}
            type="button">Open</button
          >
          <button
            aria-pressed={status === 'all'}
            class:active={status === 'all'}
            onclick={() => loadList(1, 'all')}
            type="button">All</button
          >
        </div>

        {#if listPending}
          <p class="feedback-state" aria-live="polite">Loading feedback…</p>
        {:else if listError}
          <div class="feedback-state" role="alert">
            <p>{listError}</p>
            <button class="button secondary" onclick={() => loadList()} type="button"
              ><IconRefresh aria-hidden="true" size={18} />Try again</button
            >
          </div>
        {:else if items.length === 0}
          <div class="feedback-state">
            <IconMessageCircle aria-hidden="true" size={24} stroke={1.6} />
            <p>No {status === 'open' ? 'open ' : ''}feedback yet.</p>
            <button class="button secondary" onclick={showNew} type="button">Share feedback</button>
          </div>
        {:else}
          <div class="feedback-list" aria-label="Feedback threads">
            {#each items as item (item.id)}
              <button
                aria-label={`${item.isUnread ? 'Unread feedback: ' : ''}${item.subject}, ${item.authorName}, updated ${formatDate(item.updatedAt)}`}
                class="feedback-list-item"
                onclick={() => openThread(item.id)}
                type="button"
              >
                <span class="feedback-list-copy">
                  <span class="feedback-list-topline"
                    >{#if item.isUnread}<span class="feedback-unread" aria-label="Unread feedback"
                        >New</span
                      >{/if}<span class="feedback-type">{typeLabel(item.type)}</span
                    >{#if item.resolvedAt}<span class="feedback-resolved"
                        ><IconCheck aria-hidden="true" size={14} />Resolved</span
                      >{/if}</span
                  >
                  <strong>{item.subject}</strong>
                  <span>{item.authorName} · {formatDate(item.updatedAt)}</span>
                </span>
                <IconChevronRight aria-hidden="true" size={20} stroke={1.8} />
              </button>
            {/each}
          </div>

          {#if totalPages > 1}
            <nav aria-label="Feedback pages" class="feedback-pagination">
              <button
                aria-label="Previous page"
                class="feedback-icon-button"
                disabled={page <= 1}
                onclick={() => loadList(page - 1)}
                type="button"><IconChevronLeft aria-hidden="true" size={20} /></button
              >
              <span>Page {page} of {totalPages}</span>
              <button
                aria-label="Next page"
                class="feedback-icon-button"
                disabled={page >= totalPages}
                onclick={() => loadList(page + 1)}
                type="button"><IconChevronRight aria-hidden="true" size={20} /></button
              >
            </nav>
          {/if}
        {/if}
      </div>
    {:else if view === 'new'}
      <form
        class="feedback-content feedback-form"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          void sendFeedback();
        }}
      >
        {#if !isContextual}
          <button class="feedback-back" onclick={showList} type="button"
            ><IconArrowLeft aria-hidden="true" size={18} />All feedback</button
          >
        {/if}
        <div>
          <h3>{isContextual ? `Feedback about ${sourceLabel}` : 'New feedback'}</h3>
          <p class="feedback-guidance">
            Visible to workspace members. Do not include private member or pastoral information.
          </p>
        </div>
        {#if formError}<p class="error" role="alert">{formError}</p>{/if}
        <div class="field">
          <label for="feedback-type">Category</label>
          <EgliseSelect
            disabled={writePending !== null}
            id="feedback-type"
            value={draft.type}
            options={feedbackTypes}
            onchange={(type) => updateDraft({ type: type as FeedbackType })}
          />
        </div>
        {#if !isContextual}
          <div class="field">
            <label for="feedback-page">Page</label>
            <EgliseSelect
              disabled={writePending !== null}
              id="feedback-page"
              value={draft.source}
              options={sourceOptions}
              onchange={(nextSource) => updateDraft({ source: nextSource as FeedbackSource })}
            />
          </div>
        {/if}
        <div class="field">
          <label for="feedback-subject">Subject</label>
          <input
            aria-describedby="feedback-subject-help"
            disabled={writePending !== null}
            maxlength="120"
            oninput={(event) => updateDraft({ subject: event.currentTarget.value })}
            value={draft.subject}
            id="feedback-subject"
          />
          <p id="feedback-subject-help" class="field-help">{draft.subject.length}/120</p>
        </div>
        <div class="field">
          <label for="feedback-message">Message</label>
          <textarea
            aria-describedby="feedback-message-help"
            disabled={writePending !== null}
            maxlength="2000"
            oninput={(event) => updateDraft({ body: event.currentTarget.value })}
            rows="7"
            id="feedback-message">{draft.body}</textarea
          >
          <p id="feedback-message-help" class="field-help">{draft.body.length}/2000</p>
        </div>
        <div class="feedback-form-actions">
          {#if !isContextual}
            <button
              class="button secondary"
              disabled={writePending !== null}
              onclick={showList}
              type="button">Cancel</button
            >
          {/if}
          <PendingButton
            pending={writePending === 'create'}
            pendingLabel="Sending feedback"
            type="submit">Send feedback</PendingButton
          >
        </div>
      </form>
    {:else}
      <div class="feedback-thread-layout">
        <aside class="feedback-thread-inbox" aria-label="Feedback inbox">
          <div class="feedback-inbox-heading">
            <div>
              <p class="feedback-context">Inbox</p>
              <p class="feedback-guidance">Choose a conversation to read or reply.</p>
            </div>
            <button
              aria-label="Write new feedback"
              class="feedback-icon-button"
              onclick={showNew}
              type="button"
            >
              <IconPlus aria-hidden="true" size={20} stroke={1.8} />
            </button>
          </div>
          <div class="feedback-status-tabs compact" aria-label="Feedback status">
            <button
              aria-pressed={status === 'open'}
              class:active={status === 'open'}
              onclick={() => loadList(1, 'open')}
              type="button">Open</button
            >
            <button
              aria-pressed={status === 'all'}
              class:active={status === 'all'}
              onclick={() => loadList(1, 'all')}
              type="button">All</button
            >
          </div>
          {#if listPending}
            <p class="feedback-sidebar-state" aria-live="polite">Loading inbox…</p>
          {:else if listError}
            <div class="feedback-sidebar-state" role="alert">
              <p>{listError}</p>
              <button class="button secondary" onclick={() => loadList()} type="button"
                >Try again</button
              >
            </div>
          {:else if items.length === 0}
            <p class="feedback-sidebar-state">No feedback here yet.</p>
          {:else}
            <div class="feedback-list feedback-list-compact" aria-label="Feedback threads">
              {#each items as item (item.id)}
                <button
                  aria-current={selectedId === item.id ? 'page' : undefined}
                  aria-label={`${item.isUnread ? 'Unread feedback: ' : ''}${item.subject}, ${item.authorName}, updated ${formatDate(item.updatedAt)}`}
                  class:active={selectedId === item.id}
                  class="feedback-list-item"
                  onclick={() => openThread(item.id)}
                  type="button"
                >
                  <span class="feedback-list-copy">
                    <span class="feedback-list-topline">
                      {#if item.isUnread}<span class="feedback-unread" aria-label="Unread feedback"
                          >New</span
                        >{/if}
                      <span class="feedback-type">{typeLabel(item.type)}</span>
                    </span>
                    <strong>{item.subject}</strong>
                    <span>{item.authorName} · {formatDate(item.updatedAt)}</span>
                  </span>
                </button>
              {/each}
            </div>
            {#if totalPages > 1}
              <nav
                aria-label="Feedback pages"
                class="feedback-pagination feedback-sidebar-pagination"
              >
                <button
                  aria-label="Previous page"
                  class="feedback-icon-button"
                  disabled={page <= 1}
                  onclick={() => loadList(page - 1)}
                  type="button"><IconChevronLeft aria-hidden="true" size={20} /></button
                >
                <span>Page {page} of {totalPages}</span>
                <button
                  aria-label="Next page"
                  class="feedback-icon-button"
                  disabled={page >= totalPages}
                  onclick={() => loadList(page + 1)}
                  type="button"><IconChevronRight aria-hidden="true" size={20} /></button
                >
              </nav>
            {/if}
          {/if}
        </aside>
        <div class="feedback-content feedback-thread">
          <button class="feedback-back" onclick={showList} type="button"
            ><IconArrowLeft aria-hidden="true" size={18} />All feedback</button
          >
          {#if detailPending}
            <p class="feedback-state" aria-live="polite">Loading feedback thread…</p>
          {:else if detailError}
            <div class="feedback-state" role="alert">
              <p>{detailError}</p>
              <button class="button secondary" onclick={() => openThread(selectedId)} type="button"
                >Try again</button
              >
            </div>
          {:else if selected}
            <article
              aria-label={`Feedback from ${selected.isOwn ? 'you' : selected.authorName}`}
              class="feedback-original feedback-thread-entry"
              class:own={selected.isOwn}
            >
              <div class="feedback-avatar" aria-hidden="true">{initials(selected.authorName)}</div>
              <div class="feedback-entry-content">
                <div class="feedback-list-topline">
                  <span class="feedback-type">{typeLabel(selected.type)}</span
                  >{#if selected.resolvedAt}<span class="feedback-resolved"
                      ><IconCheck aria-hidden="true" size={14} />Resolved</span
                    >{:else}<span class="feedback-open">Open</span>{/if}
                </div>
                <h3>{selected.subject}</h3>
                <p class="feedback-meta">
                  <span class="feedback-author">{selected.isOwn ? 'You' : selected.authorName}</span
                  >
                  · {formatDateTime(selected.createdAt)}
                </p>
                <p class="feedback-body">{selected.body}</p>
              </div>
            </article>
            {#if canResolve}
              <section class="feedback-resolution" aria-label="Feedback resolution">
                {#if resolveConfirmation}
                  <p>Mark this feedback as resolved? It will remain visible in the full inbox.</p>
                  <div>
                    <button
                      class="button secondary"
                      onclick={() => (resolveConfirmation = false)}
                      type="button">Keep open</button
                    ><PendingButton
                      pending={writePending === 'resolve'}
                      pendingLabel="Resolving"
                      onclick={() => void setResolved(true)}>Confirm resolved</PendingButton
                    >
                  </div>
                {:else if selected.resolvedAt}
                  <button
                    class="button secondary"
                    disabled={writePending !== null}
                    onclick={() => void setResolved(false)}
                    type="button">Reopen feedback</button
                  >
                {:else}
                  <button
                    class="button secondary"
                    disabled={writePending !== null}
                    onclick={() => (resolveConfirmation = true)}
                    type="button">Mark resolved</button
                  >
                {/if}
              </section>
            {/if}
            <section aria-label="Replies" class="feedback-replies">
              {#each replies as reply (reply.id)}
                <article
                  aria-label={`Reply from ${reply.isOwn ? 'you' : reply.authorName}`}
                  class="feedback-reply feedback-thread-entry"
                  class:own={reply.isOwn}
                >
                  <div class="feedback-avatar" aria-hidden="true">{initials(reply.authorName)}</div>
                  <div class="feedback-entry-content">
                    <p>{reply.body}</p>
                    <span
                      ><span class="feedback-author">{reply.isOwn ? 'You' : reply.authorName}</span>
                      · {formatDateTime(reply.createdAt)}</span
                    >
                  </div>
                </article>
              {/each}
            </section>
            <form
              class="feedback-reply-form"
              novalidate
              onsubmit={(event) => {
                event.preventDefault();
                void sendReply();
              }}
            >
              <label for="feedback-reply">Reply</label>
              {#if formError}<p class="error" role="alert">{formError}</p>{/if}
              <textarea
                disabled={writePending !== null}
                maxlength="2000"
                oninput={(event) => updateReplyDraft(event.currentTarget.value)}
                rows="4"
                value={replyDraft.body}
                id="feedback-reply"
              ></textarea>
              <p class="field-help">{replyDraft.body.length}/2000 characters · Plain text only</p>
              <PendingButton
                pending={writePending === 'reply'}
                pendingLabel="Sending reply"
                type="submit">Send reply</PendingButton
              >
            </form>
          {/if}
        </div>
      </div>
    {/if}
  </section>
</dialog>

<style>
  .feedback-workspace {
    width: min(1040px, calc(100vw - 32px));
    max-width: 1040px;
    max-height: min(780px, calc(100dvh - 32px));
  }
  .feedback-panel {
    display: flex;
    max-height: inherit;
    flex-direction: column;
  }
  .feedback-header {
    display: flex;
    min-height: 76px;
    align-items: center;
    justify-content: space-between;
    padding: 16px 24px;
    border-bottom: 1px solid var(--border);
  }
  .feedback-header h2,
  .feedback-content h3 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
  }
  .feedback-header .dialog-context {
    margin: 0 0 2px;
    font-size: 13px;
  }
  .feedback-content {
    overflow-y: auto;
    padding: 24px;
  }
  .feedback-icon-button {
    display: inline-grid;
    width: 44px;
    height: 44px;
    flex: 0 0 auto;
    place-items: center;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text-primary);
    background: transparent;
  }
  .feedback-icon-button:hover:not(:disabled) {
    background: var(--surface);
  }
  .feedback-list-toolbar,
  .feedback-list-item,
  .feedback-list-topline,
  .feedback-form-actions,
  .feedback-pagination,
  .feedback-resolution > div {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .feedback-list-toolbar {
    justify-content: space-between;
    margin-bottom: 20px;
  }
  .feedback-list-toolbar .button {
    flex: 0 0 auto;
  }
  .feedback-context {
    margin: 0 0 2px;
    font-weight: 650;
  }
  .feedback-guidance,
  .field-help,
  .feedback-meta,
  .feedback-reply span,
  .feedback-list-item span:last-child {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-status-tabs {
    display: flex;
    gap: 4px;
    margin-bottom: 16px;
    border-bottom: 1px solid var(--border);
  }
  .feedback-status-tabs button {
    min-height: 44px;
    padding: 0 12px;
    border: 0;
    border-bottom: 2px solid transparent;
    color: var(--text-secondary);
    background: transparent;
    font-weight: 600;
  }
  .feedback-status-tabs button.active {
    border-bottom-color: var(--primary);
    color: var(--primary);
  }
  .feedback-list {
    border-top: 1px solid var(--border);
  }
  .feedback-list-item {
    width: 100%;
    justify-content: space-between;
    padding: 14px 4px;
    border: 0;
    border-bottom: 1px solid var(--border);
    color: inherit;
    background: transparent;
    text-align: left;
  }
  .feedback-list-item:hover {
    background: var(--surface);
  }
  .feedback-list-copy {
    display: grid;
    gap: 3px;
    min-width: 0;
  }
  .feedback-list-copy strong {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .feedback-list-topline {
    gap: 8px;
  }
  .feedback-type,
  .feedback-resolved {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    width: fit-content;
    font-size: 12px;
    font-weight: 650;
  }
  .feedback-type {
    padding: 2px 7px;
    border-radius: 999px;
    color: var(--info);
    background: color-mix(in srgb, var(--info) 10%, transparent);
  }
  .feedback-resolved {
    color: var(--success);
  }
  .feedback-open {
    color: var(--warning);
  }
  .feedback-state {
    display: grid;
    gap: 12px;
    min-height: 168px;
    align-content: center;
    justify-items: start;
    margin: 0;
    padding: 24px 0;
    color: var(--text-secondary);
  }
  .feedback-pagination {
    justify-content: flex-end;
    margin-top: 16px;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-back {
    display: inline-flex;
    gap: 6px;
    min-height: 44px;
    align-items: center;
    padding: 0;
    border: 0;
    color: var(--primary);
    background: transparent;
    font-weight: 650;
  }
  .feedback-thread .feedback-back {
    display: none;
  }
  .feedback-form {
    display: grid;
    gap: 18px;
  }
  .feedback-form h3 {
    font-size: 26px;
  }
  .feedback-form-actions {
    justify-content: flex-end;
    padding-top: 6px;
  }
  .feedback-thread {
    display: grid;
    gap: 20px;
  }
  .feedback-thread-layout {
    display: grid;
    min-height: 0;
    grid-template-columns: minmax(260px, 34%) minmax(0, 1fr);
  }
  .feedback-thread-inbox {
    min-height: 0;
    overflow-y: auto;
    padding: 20px 16px;
    border-right: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 65%, var(--surface-raised));
  }
  .feedback-thread-layout .feedback-content {
    min-height: 0;
  }
  .feedback-inbox-heading {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    justify-content: space-between;
  }
  .feedback-inbox-heading .feedback-icon-button {
    width: 40px;
    height: 40px;
  }
  .feedback-status-tabs.compact {
    margin-top: 12px;
  }
  .feedback-sidebar-state {
    margin: 20px 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-list-compact .feedback-list-item {
    padding: 12px 8px;
  }
  .feedback-list-compact .feedback-list-item.active {
    background: var(--surface-raised);
    box-shadow: inset 3px 0 0 var(--primary);
  }
  .feedback-sidebar-pagination {
    justify-content: space-between;
  }
  .feedback-thread-entry {
    position: relative;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    gap: 12px;
  }
  .feedback-thread-entry::before {
    position: absolute;
    top: 44px;
    bottom: -20px;
    left: 17px;
    width: 1px;
    background: var(--border);
    content: '';
  }
  .feedback-thread-entry:last-child::before {
    display: none;
  }
  .feedback-avatar {
    display: grid;
    width: 36px;
    height: 36px;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--primary) 24%, var(--border));
    border-radius: 50%;
    color: var(--primary);
    background: var(--surface-raised);
    font-size: 12px;
    font-weight: 700;
  }
  .feedback-thread-entry.own .feedback-avatar {
    color: var(--surface-raised);
    background: var(--primary);
  }
  .feedback-entry-content {
    min-width: 0;
  }
  .feedback-original {
    padding-bottom: 4px;
  }
  .feedback-original h3 {
    margin: 8px 0 4px;
    font-size: 27px;
  }
  .feedback-body,
  .feedback-reply p {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .feedback-replies {
    display: grid;
    gap: 20px;
  }
  .feedback-reply {
    padding: 0;
  }
  .feedback-reply p {
    margin: 0 0 8px;
  }
  .feedback-unread {
    display: inline-flex;
    align-items: center;
    min-height: 20px;
    padding: 0 6px;
    border-radius: 999px;
    color: var(--surface-raised);
    background: var(--accent-warm);
    font-size: 11px;
    font-weight: 700;
  }
  .feedback-resolution {
    display: flex;
    gap: 8px;
    align-items: center;
    justify-content: flex-end;
    min-height: 44px;
  }
  .feedback-resolution p {
    flex: 1 1 260px;
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-resolution > div {
    justify-content: flex-end;
  }
  .feedback-author {
    color: var(--text-primary);
    font-weight: 650;
  }
  .feedback-reply-form {
    display: grid;
    gap: 8px;
    padding-top: 4px;
  }
  .feedback-reply-form label {
    font-weight: 650;
  }
  .feedback-reply-form :global(.pending-button) {
    justify-self: end;
  }
  .feedback-content :global(.field) {
    display: grid;
    gap: 6px;
  }
  .feedback-content :global(.field label),
  .feedback-reply-form label {
    font-size: 14px;
  }
  .feedback-content :global(input),
  .feedback-content :global(textarea) {
    width: 100%;
    min-height: 44px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text-primary);
    background: var(--surface-raised);
  }
  .feedback-content :global(textarea) {
    resize: vertical;
  }
  .error {
    margin: 0;
    color: var(--danger);
    font-size: 14px;
  }
  @media (max-width: 960px) {
    .feedback-workspace {
      width: 100vw;
      max-width: none;
      height: 100dvh;
      max-height: none;
      border: 0;
      border-radius: 0;
    }
    .feedback-panel {
      height: 100dvh;
      padding-bottom: env(safe-area-inset-bottom);
    }
    .feedback-header {
      min-height: calc(68px + env(safe-area-inset-top));
      padding: calc(12px + env(safe-area-inset-top)) 16px 12px;
    }
    .feedback-content {
      padding: 20px 16px;
    }
    .feedback-thread-layout {
      display: block;
    }
    .feedback-thread-inbox {
      display: none;
    }
    .feedback-thread .feedback-back {
      display: inline-flex;
    }
    .feedback-list-toolbar {
      align-items: flex-start;
      flex-direction: column;
    }
    .feedback-list-toolbar .button,
    .feedback-form-actions > :global(*),
    .feedback-reply-form :global(.pending-button) {
      width: 100%;
    }
    .feedback-form-actions {
      align-items: stretch;
      flex-direction: column-reverse;
      position: sticky;
      bottom: -20px;
      margin-bottom: -20px;
      padding: 16px 0 calc(16px + env(safe-area-inset-bottom));
      background: var(--surface-raised);
    }
    .feedback-resolution > div {
      align-items: stretch;
      flex-direction: column;
    }
    .feedback-resolution {
      align-items: stretch;
      flex-direction: column;
      padding: 8px 0;
    }
    .feedback-resolution > div :global(.pending-button),
    .feedback-resolution > div button {
      width: 100%;
    }
  }
</style>
