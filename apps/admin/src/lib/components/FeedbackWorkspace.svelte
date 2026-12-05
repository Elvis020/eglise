<script lang="ts">
  import { browser } from '$app/environment';
  import { goto, replaceState } from '$app/navigation';
  import { page as appPage } from '$app/state';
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
  import DirectoryPagination from '$lib/components/DirectoryPagination.svelte';
  import PendingButton from '$lib/components/PendingButton.svelte';
  import PageSkeleton from '$lib/components/PageSkeleton.svelte';
  import RecordsTableFrame from '$lib/components/RecordsTableFrame.svelte';
  import { lockPageScroll } from '$lib/page-scroll';
  import {
    createFeedbackClient,
    feedbackPageSize,
    feedbackSources,
    feedbackTypes,
    type FeedbackContext,
    type FeedbackItem,
    type FeedbackReply,
    isFeedbackSource,
    type FeedbackSource,
    type FeedbackType,
    v2FeedbackPageSize
  } from '$lib/feedback';
  import { showToast } from '$lib/toast';
  import {
    canViewAllV2Feedback,
    getV2RoleMeta,
    isV2Role,
    v2FeedbackAreaForPath,
    v2FeedbackAreasForRole,
    v2RoleDefinitions,
    type V2Role
  } from '$lib/v2-roles';

  type View = 'list' | 'new' | 'thread';
  type Status = 'open' | 'all';
  type Draft = {
    areaValue: string;
    body: string;
    mutationId: string;
    source: FeedbackSource;
    subject: string;
    type: FeedbackType;
  };
  type ReplyDraft = { body: string; mutationId: string };

  let {
    basePath = '/feedback',
    context,
    onunreadchange,
    v2Role
  }: {
    basePath?: string;
    context: FeedbackContext;
    onunreadchange?: (
      context: Pick<FeedbackContext, 'userId' | 'workspaceId'>,
      count?: number
    ) => void;
    v2Role?: V2Role;
  } = $props();

  const draftPrefix = 'eglise:feedback-draft:v1';
  const client = $derived(createFeedbackClient(context));
  const requestedSource = $derived(appPage.url.searchParams.get('source'));
  const requestedArea = $derived(appPage.url.searchParams.get('area'));
  const source = $derived<FeedbackSource>(
    isFeedbackSource(requestedSource) ? requestedSource : 'feedback'
  );
  const v2Areas = $derived(v2Role ? v2FeedbackAreasForRole(v2Role) : []);
  const sourceOptions = $derived(
    v2Role
      ? v2Areas.map((entry) => ({
          value: entry.value,
          label: entry.label
        }))
      : feedbackSources.map((entry) => ({
          value: entry.value,
          label: entry.label
        }))
  );
  const activeRoleLabel = $derived(v2Role ? getV2RoleMeta(v2Role).label : '');
  const isAdminViewer = $derived(Boolean(v2Role && canViewAllV2Feedback(v2Role)));

  let roleFilter = $state<'all' | V2Role>('all');

  const activePageSize = $derived(v2Role ? v2FeedbackPageSize : feedbackPageSize);
  const listOptions = $derived(
    v2Role
      ? {
          pageSize: v2FeedbackPageSize,
          roleFilter: isAdminViewer ? roleFilter : undefined,
          viewerRole: v2Role
        }
      : undefined
  );

  function clampAreaValue(candidate: string | undefined): string {
    if (!v2Role) {
      return isFeedbackSource(candidate) ? candidate : source;
    }

    // Existing local drafts store the area as its original workspace URL.
    const area = candidate === '/home-v2' ? '/people' : candidate?.replace(/^\/home-v2\//, '/');

    if (area && v2Areas.some((entry) => entry.value === area)) {
      return area;
    }

    return v2FeedbackAreaForPath(requestedArea ?? '', v2Role).value;
  }

  function itemAreaLabel(item: Pick<FeedbackItem, 'areaLabel' | 'source'>): string {
    if (item.areaLabel) return item.areaLabel;

    return feedbackSources.find((entry) => entry.value === item.source)?.label ?? 'General';
  }

  function itemRoleLabel(item: Pick<FeedbackItem, 'authorRole'>): string {
    if (item.authorRole && isV2Role(item.authorRole)) {
      return getV2RoleMeta(item.authorRole).label;
    }

    return 'Admin';
  }

  let view = $state<View>('list');
  let status = $state<Status>('all');
  let page = $state(1);
  let items = $state<FeedbackItem[]>([]);
  let total = $state(0);
  let selected = $state<FeedbackItem>();
  let selectedId = $state('');
  let replies = $state<FeedbackReply[]>([]);
  let draft = $state<Draft>(emptyDraft());
  let replyDraft = $state<ReplyDraft>(emptyReplyDraft());
  let listPending = $state(true);
  let detailPending = $state(false);
  let writePending = $state<'create' | 'reply' | 'resolve' | null>(null);
  let listError = $state('');
  let detailError = $state('');
  let formError = $state('');
  let resolutionError = $state('');
  let threadHeading = $state<HTMLHeadingElement>();
  let resolveConfirmation = $state(false);
  let resolveButton = $state<HTMLButtonElement>();
  let keepOpenButton = $state<HTMLButtonElement>();
  let resolveMutationId = $state('');
  let resolveTarget = $state<boolean>();
  let resolveThreadId = $state('');
  let routeKey = '';
  let loadedListKey = '';
  let listRequest = 0;
  let detailRequest = 0;
  let conversationStep = 0;
  let steppingConversation = $state(false);
  let conversationStepError = $state('');
  let displayedActivity = 0;
  let active = true;
  let threadDialog = $state<HTMLDialogElement>();
  let threadBackdropPointerDown = false;
  let desktop = $state(browser && window.matchMedia('(min-width: 961px)').matches);

  const totalPages = $derived(Math.max(1, Math.ceil(total / activePageSize)));
  const canResolve = $derived(Boolean(context.canResolve));
  const hasNoFeedback = $derived(!listPending && !listError && items.length === 0);
  const selectedItemIndex = $derived(items.findIndex((item) => item.id === selectedId));
  const canGoToPreviousConversation = $derived(
    Boolean(selected) && selectedItemIndex >= 0 && (selectedItemIndex > 0 || page > 1)
  );
  const canGoToNextConversation = $derived(
    Boolean(selected) &&
      selectedItemIndex >= 0 &&
      (selectedItemIndex < items.length - 1 || page < totalPages)
  );

  function draftKey(): string {
    return v2Role
      ? `${draftPrefix}:${context.workspaceId}:${context.userId}:new:v2:${v2Role}`
      : `${draftPrefix}:${context.workspaceId}:${context.userId}:new:inbox`;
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
    const initialAreaValue = clampAreaValue(v2Role ? (requestedArea ?? undefined) : source);
    const chosenV2Area = v2Role ? v2Areas.find((entry) => entry.value === initialAreaValue) : null;

    return {
      areaValue: initialAreaValue,
      body: '',
      mutationId: makeMutationId(),
      source: chosenV2Area ? chosenV2Area.source : source,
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

  function clearDraftIfMutation(key: string, mutationId: string): void {
    if (!browser) return;

    try {
      const stored = sessionStorage.getItem(key);

      if (!stored) return;

      const parsed = JSON.parse(stored) as { mutationId?: unknown };

      if (parsed.mutationId === mutationId) sessionStorage.removeItem(key);
    } catch {
      // A newer or malformed draft must not be removed after a delayed request completes.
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

  async function loadList(
    nextPage = page,
    nextStatus = status,
    conversation?: { id: string; ready: Promise<void> }
  ): Promise<void> {
    const request = ++listRequest;
    const scopeKey = `${v2Role ?? 'v1'}:${isAdminViewer ? roleFilter : 'self'}`;
    const currentListOptions = listOptions;

    listPending = loadedListKey !== `${scopeKey}:${nextStatus}:${nextPage}`;
    listError = '';
    page = nextPage;
    status = nextStatus;

    try {
      let result = await client.list(nextStatus, nextPage, currentListOptions);

      if (conversation && !result.items.some((item) => item.id === conversation.id)) {
        await conversation.ready;
        if (!active || request !== listRequest) return;

        if (selected?.id === conversation.id && (nextStatus === 'all' || !selected.resolvedAt)) {
          const lastPage = Math.ceil(result.total / activePageSize);

          for (let candidatePage = 1; candidatePage <= lastPage; candidatePage += 1) {
            if (candidatePage === result.page) continue;
            const candidate = await client.list(nextStatus, candidatePage, currentListOptions);

            if (!active || request !== listRequest || currentThreadId() !== conversation.id) return;
            if (candidate.items.some((item) => item.id === conversation.id)) {
              result = candidate;
              break;
            }
          }
        }
      }

      if (!active || request !== listRequest) return;

      items = result.items;
      total = result.total;
      page = result.page;
      loadedListKey = `${scopeKey}:${nextStatus}:${result.page}`;

      const url = new URL(appPage.url);
      const queryPage = url.searchParams.get('page');
      const canonicalPage = result.page > 1 ? String(result.page) : null;

      if (url.pathname === basePath && queryPage !== canonicalPage) {
        if (canonicalPage) url.searchParams.set('page', canonicalPage);
        else url.searchParams.delete('page');
        replaceState(url, appPage.state);
      }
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
      displayedActivity = result.activityVersion;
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

  function refreshConversation(id: string, nextPage = page, nextStatus = status): Promise<void> {
    const ready = openThread(id);

    return Promise.all([ready, loadList(nextPage, nextStatus, { id, ready })]).then(
      () => undefined
    );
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
      document.visibilityState !== 'visible'
    ) {
      return;
    }

    try {
      const count = await receiptClient.markRead(id, activityVersion);
      const scopedCount =
        v2Role && !isAdminViewer ? await receiptClient.unreadCount({ viewerRole: v2Role }) : count;

      if (
        !active ||
        request !== detailRequest ||
        view !== 'thread' ||
        selectedId !== id ||
        document.visibilityState !== 'visible' ||
        unreadContext.userId !== context.userId ||
        unreadContext.workspaceId !== context.workspaceId
      ) {
        // Another conversation may have advanced the inbox since this read started.
        onunreadchange?.(unreadContext);

        return;
      }

      selected = { ...selected, isUnread: false };
      items = items.map((item) => (item.id === id ? { ...item, isUnread: false } : item));
      onunreadchange?.(unreadContext, scopedCount);
    } catch {
      // The thread is already visible. A read-receipt failure must not hide it or its reply composer.
    }
  }

  function showNew(): void {
    if (writePending) return;

    void navigate({ compose: true });
  }

  function showList(): void {
    void navigate();
  }

  function openInboxLink(event: MouseEvent & { currentTarget: HTMLAnchorElement }): void {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;

    event.preventDefault();
    void goto(event.currentTarget.href, {
      noScroll: desktop,
      state: { feedbackInbox: feedbackPath() }
    });
  }

  function closeThread(): void {
    conversationStep += 1;
    steppingConversation = false;

    const inbox = feedbackPath();

    if (appPage.state.feedbackInbox === inbox) {
      window.history.back();

      return;
    }

    void goto(inbox, { replaceState: true, noScroll: desktop });
  }

  async function stepConversation(direction: -1 | 1): Promise<void> {
    if (
      !selected ||
      detailPending ||
      listPending ||
      listError ||
      writePending ||
      steppingConversation
    )
      return;

    const feedbackId = selected.id;
    const currentIndex = items.findIndex((item) => item.id === feedbackId);

    if (currentIndex < 0) return;

    const request = ++conversationStep;
    const currentStatus = status;
    const currentRoute = appPage.url.href;
    const adjacent = items[currentIndex + direction];
    const nextPage = adjacent ? page : page + direction;

    if (nextPage < 1 || nextPage > totalPages) return;

    steppingConversation = true;
    conversationStepError = '';
    try {
      let target: FeedbackItem | undefined = adjacent;

      if (!target) {
        const result = await client.list(currentStatus, nextPage, listOptions);

        if (result.page === nextPage)
          target = direction === 1 ? result.items[0] : result.items.at(-1);
      }

      if (
        !active ||
        request !== conversationStep ||
        appPage.url.href !== currentRoute ||
        !threadDialog?.matches(':modal')
      )
        return;

      if (!target || target.id === feedbackId) {
        void loadList();

        return;
      }

      await goto(feedbackPath({ page: nextPage, status: currentStatus, thread: target.id }), {
        noScroll: true,
        keepFocus: true,
        replaceState: true,
        state: appPage.state
      });
    } catch (error) {
      if (request === conversationStep && appPage.url.href === currentRoute) {
        conversationStepError = errorMessage(
          error,
          'Could not open the adjacent conversation. Try again.'
        );
      }
    } finally {
      if (request === conversationStep) steppingConversation = false;
    }
  }

  function isEditableTarget(target: EventTarget | null): boolean {
    return (
      target instanceof Element &&
      Boolean(
        target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
      )
    );
  }

  async function restoreInboxFocus(id: string): Promise<void> {
    await tick();
    if (!active || view !== 'list' || appPage.url.pathname !== basePath) return;

    const row = document.querySelector<HTMLAnchorElement>(`[data-feedback-id="${CSS.escape(id)}"]`);
    const currentFilter = document.querySelector<HTMLAnchorElement>(
      '[aria-label="Feedback status"] a[aria-current="page"]'
    );

    (row ?? currentFilter)?.focus();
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
    const submissionSource = source;
    const mutationId = draft.mutationId;
    const chosenV2Area = v2Role
      ? (v2Areas.find((entry) => entry.value === draft.areaValue) ?? v2Areas[0])
      : null;

    try {
      await client.create({
        type: draft.type,
        source: chosenV2Area ? chosenV2Area.source : draft.source,
        areaLabel: chosenV2Area ? chosenV2Area.label : undefined,
        authorRole: v2Role,
        subject,
        body,
        mutationId
      });
      clearDraftIfMutation(key, mutationId);
      if (!active) return;

      showToast('Feedback sent. Thank you for helping improve Eglise.');

      if (
        view !== 'new' ||
        source !== submissionSource ||
        appPage.url.searchParams.get('compose') !== '1'
      ) {
        return;
      }

      draft = emptyDraft();
      writePending = null;
      void navigate({ page: 1 });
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
    const mutationId = replyDraft.mutationId;

    try {
      await client.reply(feedbackId, { body, mutationId });
      clearDraftIfMutation(key, mutationId);
      if (!active) return;
      if (selectedId !== feedbackId || currentThreadId() !== feedbackId) {
        if (view !== 'new') void loadList();

        return;
      }

      replyDraft = emptyReplyDraft();
      await refreshConversation(feedbackId);
      showToast('Reply sent.');
    } catch (error) {
      if (active && selectedId === feedbackId && currentThreadId() === feedbackId) {
        formError = errorMessage(error, 'Your reply was not sent. Please try again.');
      }
    } finally {
      if (active) writePending = null;
    }
  }

  async function toggleResolveConfirmation(show: boolean): Promise<void> {
    resolveConfirmation = show;
    resolutionError = '';
    await tick();
    (show ? keepOpenButton : resolveButton)?.focus();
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
    resolutionError = '';

    try {
      await client.resolve(feedbackId, { resolved, mutationId });
      if (!active) return;
      if (selectedId !== feedbackId || currentThreadId() !== feedbackId) {
        if (view !== 'new') void loadList();

        return;
      }

      resolveMutationId = '';
      resolveTarget = undefined;
      resolveConfirmation = false;
      await refreshConversation(feedbackId);
      if (active && selectedId === feedbackId && currentThreadId() === feedbackId) {
        threadHeading?.focus({ preventScroll: true });
      }
      showToast(resolved ? 'Feedback marked resolved.' : 'Feedback reopened.');
    } catch (error) {
      if (active && selectedId === feedbackId && currentThreadId() === feedbackId) {
        resolutionError = errorMessage(
          error,
          'The feedback status could not be updated. Please try again.'
        );
      }
    } finally {
      if (active) writePending = null;
    }
  }

  function feedbackPath(
    options: {
      compose?: boolean;
      page?: number;
      source?: FeedbackSource;
      status?: Status;
      thread?: string;
    } = {}
  ): string {
    const search = new URLSearchParams();
    const requestedStatus = options.status ?? status;
    const requestedSource = options.source ?? source;
    const requestedPage = options.page ?? page;

    if (requestedStatus === 'open') search.set('status', 'open');
    if (requestedPage > 1) search.set('page', String(requestedPage));
    if (options.compose) search.set('compose', '1');
    if (v2Role) {
      if (requestedArea) search.set('area', requestedArea);
    } else if (requestedSource !== 'feedback') {
      search.set('source', requestedSource);
    }
    if (options.thread) search.set('thread', options.thread);

    const query = search.toString();

    return query ? `${basePath}?${query}` : basePath;
  }

  async function navigate(
    options: {
      compose?: boolean;
      page?: number;
      source?: FeedbackSource;
      status?: Status;
      thread?: string;
      replaceState?: boolean;
    } = {}
  ): Promise<void> {
    await goto(feedbackPath(options), {
      noScroll: desktop
    });
  }

  function browseAllConversations(id: string): Promise<void> {
    return goto(feedbackPath({ page: 1, status: 'all', thread: id }), {
      noScroll: true,
      replaceState: true,
      state: appPage.state
    });
  }

  function currentThreadId(): string | null {
    return appPage.url.searchParams.get('thread');
  }

  $effect(() => {
    void v2Role;
    roleFilter = 'all';
  });

  $effect(() => {
    if (view !== 'new') return;

    const clampedArea = clampAreaValue(draft.areaValue);
    const chosenV2Area = v2Role ? v2Areas.find((entry) => entry.value === clampedArea) : null;
    const nextSource = chosenV2Area ? chosenV2Area.source : (clampedArea as FeedbackSource);

    if (clampedArea !== draft.areaValue || nextSource !== draft.source) {
      draft = { ...draft, areaValue: clampedArea, source: nextSource };
    }
  });

  $effect(() => {
    if (browser && view === 'new') saveDraft(draftKey(), draft);
  });

  $effect(() => {
    const dialog = threadDialog;

    if (!dialog || view !== 'thread') return;

    if (!desktop) {
      dialog.show();

      return () => dialog.close();
    }

    const releaseScroll = lockPageScroll();

    dialog.showModal();

    return () => {
      dialog.close();
      releaseScroll();
    };
  });

  $effect(() => {
    if (browser && selected && view === 'thread') saveDraft(replyKey(selected.id), replyDraft);
  });

  $effect(() => {
    const requestedStatus = appPage.url.searchParams.get('status') === 'open' ? 'open' : 'all';
    const pageNumber = Number(appPage.url.searchParams.get('page'));
    const requestedPage = v2Role
      ? 1
      : Number.isSafeInteger(pageNumber) && pageNumber > 0
        ? pageNumber
        : 1;
    const requestedThread = appPage.url.searchParams.get('thread');
    const requestedView: View = requestedThread
      ? 'thread'
      : appPage.url.searchParams.get('compose') === '1'
        ? 'new'
        : 'list';
    const nextKey = `${context.workspaceId}:${context.userId}:${v2Role ?? 'v1'}:${isAdminViewer ? roleFilter : 'self'}:${requestedView}:${requestedStatus}:${requestedPage}:${requestedThread ?? ''}:${v2Role ? (requestedArea ?? '') : source}`;

    if (nextKey === routeKey) return;

    routeKey = nextKey;
    status = requestedStatus;
    resolveConfirmation = false;
    formError = '';
    resolutionError = '';
    conversationStepError = '';

    if (requestedView === 'new') {
      listRequest += 1;
      detailRequest += 1;
      page = requestedPage;
      selected = undefined;
      selectedId = '';
      replies = [];
      const loaded = readDraft(draftKey(), emptyDraft());
      const hasDraftContent = Boolean(loaded.subject.trim() || loaded.body.trim());
      const clampedArea = clampAreaValue(
        !hasDraftContent && requestedArea ? requestedArea : (loaded.areaValue ?? loaded.source)
      );
      const chosenV2Area = v2Role ? v2Areas.find((entry) => entry.value === clampedArea) : null;

      draft = {
        ...loaded,
        areaValue: clampedArea,
        source: chosenV2Area ? chosenV2Area.source : (clampedArea as FeedbackSource)
      };
      view = 'new';

      return;
    }

    if (requestedView === 'thread' && requestedThread) {
      void refreshConversation(requestedThread, requestedPage, requestedStatus);

      return;
    }

    const previousThread = selectedId;

    detailRequest += 1;
    view = 'list';
    selected = undefined;
    selectedId = '';
    replies = [];
    void loadList(requestedPage, requestedStatus).then(() => {
      if (previousThread) void restoreInboxFocus(previousThread);
    });
  });

  onMount(() => {
    const breakpoint = window.matchMedia('(min-width: 961px)');
    const syncBreakpoint = () => (desktop = breakpoint.matches);
    const readOnReturn = () => {
      if (view === 'thread' && selected?.isUnread && document.visibilityState === 'visible') {
        void acknowledgeDisplayedThread(selected.id, displayedActivity, detailRequest);
      }
    };
    const handleConversationShortcut = (event: KeyboardEvent) => {
      if (
        !desktop ||
        view !== 'thread' ||
        !threadDialog?.matches(':modal') ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isEditableTarget(event.target)
      ) {
        return;
      }

      if (event.key === 'ArrowLeft' && canGoToPreviousConversation) {
        event.preventDefault();
        void stepConversation(-1);
      }

      if (event.key === 'ArrowRight' && canGoToNextConversation) {
        event.preventDefault();
        void stepConversation(1);
      }
    };

    breakpoint.addEventListener('change', syncBreakpoint);
    document.addEventListener('visibilitychange', readOnReturn);
    document.addEventListener('keydown', handleConversationShortcut);

    return () => {
      breakpoint.removeEventListener('change', syncBreakpoint);
      document.removeEventListener('visibilitychange', readOnReturn);
      document.removeEventListener('keydown', handleConversationShortcut);
    };
  });

  onDestroy(() => {
    active = false;
  });
</script>

<svelte:head><title>Feedback | Eglise</title></svelte:head>

<section
  aria-labelledby="feedback-workspace-title"
  class:feedback-empty-page={view === 'list' && hasNoFeedback}
  class:feedback-loading-page={view === 'list' && listPending}
  class:records-viewport-page={view !== 'new'}
  class="page feedback-workspace"
  data-testid="feedback-workspace"
>
  <section class="feedback-panel">
    <header
      class:feedback-compose-header={view === 'new'}
      class:feedback-inbox-hidden={view === 'thread'}
      class="page-head feedback-header"
    >
      <div>
        <p class="eyebrow">
          {context.prototype ? 'Prototype feedback · session-only demo' : 'Workspace feedback'}
        </p>
        <h1 id="feedback-workspace-title">Feedback</h1>
        <p class="page-intro">Share an issue or suggestion with your church workspace.</p>
      </div>
      {#if view !== 'new' && !(view === 'list' && status === 'all' && hasNoFeedback)}
        <button class="button primary" onclick={showNew} type="button">
          <IconPlus aria-hidden="true" size={18} stroke={1.8} />New feedback
        </button>
      {/if}
    </header>

    {#if view !== 'new'}
      <div
        class:feedback-inbox-hidden={view === 'thread'}
        class:feedback-inbox-empty={view === 'list' && hasNoFeedback}
        class:v2-fill={Boolean(v2Role) && !hasNoFeedback}
        class="feedback-content feedback-inbox-content"
      >
        <RecordsTableFrame
          compact
          scrollLabel="Feedback conversations"
          scrollKey={`${v2Role ?? 'v1'}:${roleFilter}:${status}:${page}`}
        >
          {#snippet toolbar()}
            <div class="feedback-toolbar">
              <div class="feedback-toolbar-filters">
                <nav class="feedback-status-tabs" aria-label="Feedback status">
                  <span
                    aria-hidden="true"
                    class:slide-all={status === 'all'}
                    class="feedback-status-thumb"
                  ></span>
                  <a
                    aria-current={status === 'open' ? 'page' : undefined}
                    class:active={status === 'open'}
                    href={feedbackPath({ page: 1, status: 'open' })}>Open</a
                  >
                  <a
                    aria-current={status === 'all' ? 'page' : undefined}
                    class:active={status === 'all'}
                    href={feedbackPath({ page: 1, status: 'all' })}>All</a
                  >
                </nav>

                {#if isAdminViewer}
                  <div class="feedback-role-filters" role="group" aria-label="Filter by role">
                    <button
                      aria-pressed={roleFilter === 'all'}
                      class="feedback-role-chip"
                      class:active={roleFilter === 'all'}
                      onclick={() => (roleFilter = 'all')}
                      type="button">All roles</button
                    >
                    {#each v2RoleDefinitions as roleDef}
                      <button
                        aria-pressed={roleFilter === roleDef.value}
                        class="feedback-role-chip"
                        class:active={roleFilter === roleDef.value}
                        onclick={() => (roleFilter = roleDef.value)}
                        type="button">{roleDef.label}</button
                      >
                    {/each}
                  </div>
                {/if}
              </div>

              {#if !listPending && !listError && total > 0}
                <p class="feedback-count-summary">
                  {total}
                  {total === 1 ? 'conversation' : 'conversations'}
                </p>
              {/if}
            </div>
          {/snippet}
          {#if listPending}
            <PageSkeleton
              routeId="/feedback"
              section="feedback-list"
              showRoleColumn={isAdminViewer}
            />
          {:else if listError}
            <div class="feedback-state" role="alert">
              <p>{listError}</p>
              <button class="button secondary" onclick={() => loadList()} type="button"
                ><IconRefresh aria-hidden="true" size={18} />Try again</button
              >
            </div>
          {:else if hasNoFeedback}
            <div class="feedback-state feedback-empty-state">
              <span class="feedback-empty-icon" aria-hidden="true">
                <IconMessageCircle size={24} stroke={1.6} />
              </span>
              <div>
                <h2>No {status === 'open' ? 'open ' : ''}feedback yet.</h2>
                {#if status === 'open'}
                  <p>Resolved feedback is in All.</p>
                {:else if v2Role && !isAdminViewer}
                  <p>
                    Questions, issues, and suggestions submitted from the {activeRoleLabel} role will
                    appear here.
                  </p>
                {:else}
                  <p>Questions, issues, and suggestions from this workspace will appear here.</p>
                {/if}
              </div>
              {#if status === 'open'}
                <a class="button secondary" href={feedbackPath({ page: 1, status: 'all' })}
                  >View all feedback</a
                >
              {:else}
                <button class="button primary" onclick={showNew} type="button">
                  <IconPlus aria-hidden="true" size={18} stroke={1.8} />New feedback
                </button>
              {/if}
            </div>
          {:else}
            <table class:admin-view={isAdminViewer} class="responsive-table feedback-inbox">
              <colgroup>
                <col class="feedback-col-subject" />
                <col class="feedback-col-area" />
                {#if isAdminViewer}
                  <col class="feedback-col-role" />
                {/if}
                <col class="feedback-col-from" />
                <col class="feedback-col-updated" />
                <col class="feedback-col-status" />
              </colgroup>
              <thead>
                <tr>
                  <th scope="col">Subject</th>
                  <th scope="col">Area</th>
                  {#if isAdminViewer}
                    <th scope="col">Role</th>
                  {/if}
                  <th scope="col">From</th>
                  <th scope="col">Updated</th>
                  <th class="feedback-status-heading" scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {#each items as item, index (item.id)}
                  <tr class="feedback-inbox-row record-row">
                    <th data-label="Subject" scope="row">
                      <a
                        aria-label={`${item.isUnread ? 'Unread feedback: ' : ''}${item.subject}, ${item.authorName}, updated ${formatDate(item.updatedAt)}`}
                        class="feedback-row-link"
                        data-feedback-id={item.id}
                        href={feedbackPath({ status, thread: item.id })}
                        onclick={openInboxLink}
                      >
                        <span class="feedback-subject-line">
                          <span
                            aria-hidden="true"
                            class:unread={item.isUnread}
                            class="feedback-row-index"
                          >
                            {String((page - 1) * activePageSize + index + 1).padStart(2, '0')}
                          </span>
                          <span
                            class:unread={item.isUnread}
                            class="record-row-title"
                            title={item.subject}>{item.subject}</span
                          >
                        </span>
                      </a>
                    </th>
                    <td data-label="Area">
                      <span class="feedback-area-tag">{itemAreaLabel(item)}</span>
                    </td>
                    {#if isAdminViewer}
                      <td data-label="Role">
                        <span class="feedback-role-tag">{itemRoleLabel(item)}</span>
                      </td>
                    {/if}
                    <td data-label="From">
                      <span class="feedback-author-name" title={item.authorName}
                        >{item.authorName}</span
                      >
                    </td>
                    <td data-label="Updated">
                      <span class="feedback-date-cell">{formatDate(item.updatedAt)}</span>
                    </td>
                    <td class="feedback-status-cell" data-label="Status">
                      {#if item.resolvedAt}
                        <span class="feedback-status-pill resolved"
                          ><IconCheck aria-hidden="true" size={13} stroke={2.2} />Resolved</span
                        >
                      {:else}
                        <span class="feedback-status-pill open"
                          ><span class="feedback-status-dot" aria-hidden="true"></span>Open</span
                        >
                      {/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          {/if}
          {#snippet footer()}
            {#if !v2Role && !listPending && !listError && totalPages > 1}
              <footer class="records-table-pagination">
                <DirectoryPagination
                  bind:page={() => page, (nextPage) => void navigate({ page: nextPage })}
                  pageSize={feedbackPageSize}
                  {total}
                  label="Feedback pages"
                  previousLabel="Previous page"
                  nextLabel="Next page"
                  itemLabel="conversations"
                />
              </footer>
            {/if}
          {/snippet}
        </RecordsTableFrame>
      </div>
    {:else}
      <form
        class="feedback-content feedback-form"
        novalidate
        onsubmit={(event) => {
          event.preventDefault();
          void sendFeedback();
        }}
      >
        <button class="feedback-back" onclick={showList} type="button"
          ><IconArrowLeft aria-hidden="true" size={18} />All feedback</button
        >
        <div>
          <h2>New feedback</h2>
          <p class="feedback-guidance">
            Visible to workspace members. Do not include private member or pastoral information.
          </p>
        </div>
        {#if formError}<p class="error" role="alert">{formError}</p>{/if}
        <div class:three-col={Boolean(v2Role)} class="feedback-form-meta-grid">
          {#if v2Role}
            <div class="field">
              <label for="feedback-role">Role</label>
              <input
                class="feedback-role-input"
                id="feedback-role"
                readonly
                type="text"
                value={activeRoleLabel}
              />
            </div>
          {/if}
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
          <div class="field">
            <label for="feedback-page">Area</label>
            <EgliseSelect
              disabled={writePending !== null}
              id="feedback-page"
              value={v2Role ? draft.areaValue : draft.source}
              options={sourceOptions}
              onchange={(nextValue) => {
                if (v2Role) {
                  const chosen = v2Areas.find((entry) => entry.value === nextValue);

                  updateDraft({
                    areaValue: nextValue,
                    source: chosen?.source ?? draft.source
                  });
                } else {
                  updateDraft({
                    areaValue: nextValue,
                    source: nextValue as FeedbackSource
                  });
                }
              }}
            />
          </div>
        </div>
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
            rows="6"
            id="feedback-message">{draft.body}</textarea
          >
          <p id="feedback-message-help" class="field-help">{draft.body.length}/2000</p>
        </div>
        <div class="feedback-form-actions mobile-task-actions">
          <button
            class="button secondary"
            disabled={writePending !== null}
            onclick={showList}
            type="button">Cancel</button
          >
          <PendingButton
            pending={writePending === 'create'}
            pendingLabel="Sending feedback"
            type="submit">Send feedback</PendingButton
          >
        </div>
      </form>
    {/if}

    {#if view === 'thread'}
      <dialog
        bind:this={threadDialog}
        aria-labelledby="feedback-thread-title"
        class="feedback-thread-dialog"
        oncancel={(event) => {
          event.preventDefault();
          closeThread();
        }}
        onpointerdown={(event) => {
          threadBackdropPointerDown = event.target === event.currentTarget;
        }}
        onclick={(event) => {
          if (threadBackdropPointerDown && event.target === event.currentTarget) closeThread();
          threadBackdropPointerDown = false;
        }}
      >
        <div class="feedback-content feedback-thread">
          <header class="feedback-thread-header">
            <h2 id="feedback-thread-title">Feedback conversation</h2>
            <button class="feedback-back" onclick={closeThread} type="button"
              ><IconArrowLeft aria-hidden="true" size={18} />All feedback</button
            >
            <div
              class="feedback-conversation-navigation"
              role="group"
              aria-label="Conversation navigation"
            >
              <button
                aria-label="Previous conversation"
                aria-keyshortcuts="ArrowLeft"
                class="feedback-icon-button"
                disabled={!canGoToPreviousConversation ||
                  steppingConversation ||
                  listPending ||
                  Boolean(listError) ||
                  detailPending ||
                  writePending !== null}
                onclick={() => void stepConversation(-1)}
                type="button"><IconChevronLeft aria-hidden="true" size={20} /></button
              >
              <span class="feedback-keyboard-hint" aria-hidden="true">Use ← or →</span>
              <button
                aria-label="Next conversation"
                aria-keyshortcuts="ArrowRight"
                class="feedback-icon-button"
                disabled={!canGoToNextConversation ||
                  steppingConversation ||
                  listPending ||
                  Boolean(listError) ||
                  detailPending ||
                  writePending !== null}
                onclick={() => void stepConversation(1)}
                type="button"><IconChevronRight aria-hidden="true" size={20} /></button
              >
            </div>
            <button
              aria-label="Close feedback conversation"
              class="feedback-icon-button"
              onclick={closeThread}
              type="button"><IconX aria-hidden="true" size={20} stroke={1.8} /></button
            >
          </header>
          {#if detailPending}
            <PageSkeleton routeId="/feedback" section="feedback-thread" />
          {:else if detailError}
            <div class="feedback-state" role="alert">
              <p>{detailError}</p>
              <button class="button secondary" onclick={() => openThread(selectedId)} type="button"
                >Try again</button
              >
            </div>
          {:else if selected}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div
              class="feedback-thread-scroll"
              role="region"
              aria-label="Conversation"
              tabindex="0"
            >
              {#if conversationStepError}
                <p class="feedback-state error" role="alert">{conversationStepError}</p>
              {/if}
              <section
                class="feedback-thread-summary"
                class:confirming-resolution={resolveConfirmation}
                aria-label="Conversation details"
              >
                <div>
                  <div class="feedback-list-topline">
                    <span class="feedback-type">{typeLabel(selected.type)}</span>
                    <span class="feedback-area-tag">{itemAreaLabel(selected)}</span>
                    {#if v2Role}
                      <span class="feedback-role-tag">{itemRoleLabel(selected)}</span>
                    {/if}
                    {#if selected.resolvedAt}
                      <span class="feedback-status-pill resolved"
                        ><IconCheck aria-hidden="true" size={13} stroke={2.2} />Resolved</span
                      >
                    {:else}
                      <span class="feedback-status-pill open"
                        ><span class="feedback-status-dot" aria-hidden="true"></span>Open</span
                      >
                    {/if}
                  </div>
                  <h3 bind:this={threadHeading} tabindex="-1">{selected.subject}</h3>
                  {#if desktop && status === 'open' && selected.resolvedAt}
                    <button
                      class="button secondary compact-button"
                      type="button"
                      onclick={() => selected && browseAllConversations(selected.id)}
                      >Browse all conversations</button
                    >
                  {/if}
                </div>
                {#if canResolve}
                  <section
                    class="feedback-resolution"
                    class:confirmation={resolveConfirmation}
                    aria-label="Feedback resolution"
                  >
                    {#if resolveConfirmation}
                      <div class="feedback-resolution-copy">
                        <p class="feedback-resolution-title">Resolve this feedback?</p>
                        <p>It will remain visible in the full inbox.</p>
                      </div>
                      <div class="feedback-resolution-actions">
                        <button
                          bind:this={keepOpenButton}
                          class="button secondary"
                          disabled={writePending !== null}
                          onclick={() => void toggleResolveConfirmation(false)}
                          type="button"
                        >
                          <IconX aria-hidden="true" size={16} />Keep open</button
                        ><PendingButton
                          pending={writePending === 'resolve'}
                          pendingLabel="Resolving"
                          onclick={() => void setResolved(true)}
                          ><IconCheck aria-hidden="true" size={16} />Resolve feedback</PendingButton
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
                        bind:this={resolveButton}
                        class="button secondary"
                        disabled={writePending !== null}
                        onclick={() => void toggleResolveConfirmation(true)}
                        type="button"
                      >
                        <IconCheck aria-hidden="true" size={16} />Mark resolved</button
                      >
                    {/if}
                    {#if resolutionError}
                      <p class="error" role="alert">{resolutionError}</p>
                    {/if}
                  </section>
                {/if}
              </section>
              <section aria-label="Conversation messages" class="feedback-message-list">
                <article
                  aria-label={`Feedback from ${selected.isOwn ? 'you' : selected.authorName}`}
                  class="feedback-thread-entry"
                  class:own={selected.isOwn}
                >
                  <div class="feedback-avatar" aria-hidden="true">
                    {initials(selected.authorName)}
                  </div>
                  <div class="feedback-entry-content">
                    <p class="feedback-message-meta">
                      <span class="feedback-author"
                        >{selected.isOwn ? 'You' : selected.authorName}</span
                      >
                      <span>{formatDateTime(selected.createdAt)}</span>
                    </p>
                    <p class="feedback-body">{selected.body}</p>
                  </div>
                </article>
                {#each replies as reply (reply.id)}
                  <article
                    aria-label={`Reply from ${reply.isOwn ? 'you' : reply.authorName}`}
                    class="feedback-thread-entry"
                    class:own={reply.isOwn}
                  >
                    <div class="feedback-avatar" aria-hidden="true">
                      {initials(reply.authorName)}
                    </div>
                    <div class="feedback-entry-content">
                      <p class="feedback-message-meta">
                        <span class="feedback-author">{reply.isOwn ? 'You' : reply.authorName}</span
                        >
                        <span>{formatDateTime(reply.createdAt)}</span>
                      </p>
                      <p class="feedback-body">{reply.body}</p>
                    </div>
                  </article>
                {/each}
              </section>
            </div>
            <form
              class="feedback-reply-form"
              novalidate
              onsubmit={(event) => {
                event.preventDefault();
                void sendReply();
              }}
            >
              <label for="feedback-reply">Reply</label>
              {#if formError}
                <p class="error" role="alert">{formError}</p>
              {/if}
              <textarea
                aria-describedby="feedback-reply-help"
                disabled={writePending !== null}
                maxlength="2000"
                oninput={(event) => updateReplyDraft(event.currentTarget.value)}
                rows="5"
                value={replyDraft.body}
                id="feedback-reply"
              ></textarea>
              <p class="field-help" id="feedback-reply-help">
                {replyDraft.body.length}/2000 characters
              </p>
              <PendingButton
                pending={writePending === 'reply'}
                pendingLabel="Sending reply"
                type="submit">Send reply</PendingButton
              >
            </form>
          {/if}
        </div>
      </dialog>
    {/if}
  </section>
</section>

<style>
  .feedback-workspace {
    width: min(1040px, 100%);
    max-width: 1040px;
    margin: 0 auto;
  }
  .feedback-workspace.records-viewport-page,
  .feedback-workspace.records-viewport-page .feedback-panel,
  .feedback-workspace.records-viewport-page .feedback-inbox-content {
    min-height: 0;
  }
  .feedback-workspace.records-viewport-page,
  .feedback-workspace.records-viewport-page .feedback-panel {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
  }
  .feedback-workspace.records-viewport-page .feedback-inbox-content {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
  }
  .feedback-header {
    margin-bottom: 18px;
  }
  .feedback-header.feedback-compose-header {
    margin-bottom: 8px;
  }
  .feedback-header.feedback-compose-header .page-intro,
  .feedback-header.feedback-compose-header .eyebrow {
    display: none;
  }
  .feedback-header h1,
  .feedback-content h2 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: 400;
  }
  .feedback-content {
    padding: 24px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface-raised);
  }
  .feedback-inbox-content {
    padding: 0;
    border: 0;
    background: transparent;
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
  .feedback-list-topline,
  .feedback-form-actions,
  .feedback-resolution-actions {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .feedback-guidance,
  .field-help,
  .feedback-message-meta {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 10px 14px;
    padding: 8px 16px;
    border-bottom: 1px solid #e6e0d2;
    background: var(--surface-raised);
  }
  .feedback-toolbar-filters {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 10px;
  }
  .feedback-status-tabs {
    position: relative;
    display: inline-grid;
    grid-template-columns: 1fr 1fr;
    padding: 3px;
    border: 1px solid #e2dccd;
    border-radius: 8px;
    background: #efebe0;
  }
  .feedback-status-thumb {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc(50% - 3px);
    border-radius: 6px;
    background: var(--surface-raised);
    box-shadow: 0 1px 2px rgb(36 39 31 / 8%);
    pointer-events: none;
    transform: translateX(0);
    transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1);
  }
  .feedback-status-thumb.slide-all {
    transform: translateX(100%);
  }
  .feedback-status-tabs a {
    position: relative;
    z-index: 1;
    display: inline-flex;
    min-width: 60px;
    min-height: 32px;
    align-items: center;
    justify-content: center;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    color: var(--text-secondary);
    background: transparent;
    font-size: 13px;
    font-weight: 600;
    text-decoration: none;
    transition: color 140ms cubic-bezier(0.2, 0, 0, 1);
  }
  .feedback-status-tabs a:hover {
    color: var(--text-primary);
  }
  .feedback-status-tabs a.active {
    color: var(--text-primary);
  }
  .feedback-role-filters {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .feedback-role-chip {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 0 11px;
    border: 1px solid #e2dccd;
    border-radius: 6px;
    color: var(--text-secondary);
    background: transparent;
    font-size: 12.5px;
    font-weight: 550;
    transition:
      background-color 120ms cubic-bezier(0.2, 0, 0, 1),
      border-color 120ms cubic-bezier(0.2, 0, 0, 1),
      color 120ms cubic-bezier(0.2, 0, 0, 1);
  }
  @media (prefers-reduced-motion: reduce) {
    .feedback-status-thumb,
    .feedback-status-tabs a,
    .feedback-role-chip {
      transition: none;
    }
  }
  .feedback-role-chip:hover {
    color: var(--text-primary);
    background: #f3efe4;
  }
  .feedback-role-chip.active {
    border-color: color-mix(in srgb, var(--primary) 38%, var(--border));
    color: var(--primary);
    background: #e9efe6;
    font-weight: 600;
  }
  .feedback-count-summary {
    margin: 0;
    color: var(--text-secondary);
    font-size: 12.5px;
    font-variant-numeric: tabular-nums;
  }
  .feedback-inbox {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    background: var(--surface-raised);
  }
  .feedback-col-subject {
    width: 44%;
  }
  .feedback-col-area {
    width: 18%;
  }
  .feedback-col-from {
    width: 18%;
  }
  .feedback-col-updated {
    width: 88px;
  }
  .feedback-col-status {
    width: 108px;
  }
  .feedback-inbox.admin-view .feedback-col-subject {
    width: 37%;
  }
  .feedback-inbox.admin-view .feedback-col-area {
    width: 17%;
  }
  .feedback-inbox.admin-view .feedback-col-role {
    width: 13%;
  }
  .feedback-inbox.admin-view .feedback-col-from {
    width: 15%;
  }
  .feedback-inbox thead th {
    padding: 12px 14px;
    border-bottom: 1px solid #e6e0d2;
    color: var(--text-secondary);
    background: #faf7ef;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.01em;
    text-align: left;
    white-space: nowrap;
  }
  .feedback-inbox thead th.feedback-status-heading {
    text-align: right;
  }
  .feedback-inbox tbody th,
  .feedback-inbox tbody td {
    padding: 15px 14px;
    border-bottom: 1px solid #eee9dc;
    vertical-align: middle;
  }
  .feedback-inbox tbody tr:last-child th,
  .feedback-inbox tbody tr:last-child td {
    border-bottom: 0;
  }
  .feedback-inbox-row {
    position: relative;
    cursor: pointer;
    transition: background-color 110ms cubic-bezier(0.2, 0, 0, 1);
  }
  .feedback-inbox-row:hover {
    background: #f5f1e7;
  }
  .feedback-row-link {
    display: block;
    position: static;
    color: var(--text-primary);
    text-decoration: none;
  }
  .feedback-row-link::after {
    position: absolute;
    z-index: 2;
    inset: 0;
    content: '';
  }
  .feedback-row-link:focus-visible {
    position: relative;
    z-index: 1;
    outline: 2px solid var(--info);
    outline-offset: -2px;
  }
  .feedback-subject-line {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .feedback-row-index {
    display: inline-grid;
    min-width: 26px;
    height: 22px;
    flex: none;
    place-items: center;
    padding: 0 5px;
    border: 1px solid #e3ddd0;
    border-radius: 5px;
    color: #787466;
    background: #f3f0e7;
    font-size: 11.5px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .feedback-row-index.unread {
    border-color: #e4b6a3;
    color: var(--accent-warm);
    background: #fbeee8;
    font-weight: 700;
  }
  .feedback-row-link :global(.record-row-title) {
    display: block;
    min-width: 0;
    flex: 1 1 auto;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 14.5px;
    font-weight: 550;
    color: var(--text-primary);
  }
  .feedback-row-link :global(.record-row-title.unread) {
    font-weight: 650;
  }
  .feedback-area-tag {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    padding: 3px 9px;
    border: 1px solid #e2dccd;
    border-radius: 6px;
    color: #3a4034;
    background: #f5f2e9;
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .feedback-role-tag {
    display: inline-flex;
    align-items: center;
    max-width: 100%;
    padding: 2px 8px;
    border: 1px solid color-mix(in srgb, var(--primary) 22%, var(--border));
    border-radius: 6px;
    color: var(--primary);
    background: #ecf1e9;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .feedback-author-name {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--text-primary);
    font-size: 13.5px;
    font-weight: 500;
  }
  .feedback-date-cell {
    color: var(--text-secondary);
    font-size: 13px;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .feedback-status-cell {
    text-align: right;
  }
  .feedback-status-pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 3px 9px;
    border-radius: 999px;
    font-size: 12px;
    font-weight: 600;
    line-height: 1.35;
    white-space: nowrap;
  }
  .feedback-status-pill.open {
    border: 1px solid #e8d2ab;
    color: #845410;
    background: #faefd9;
  }
  .feedback-status-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: #c88728;
  }
  .feedback-status-pill.resolved {
    border: 1px solid #cce0c4;
    color: #2d5336;
    background: #eaf2e6;
  }
  .feedback-list-topline {
    flex-wrap: wrap;
    gap: 6px 8px;
  }
  .feedback-type {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    width: fit-content;
    padding: 2px 8px;
    border-radius: 999px;
    color: var(--info);
    background: color-mix(in srgb, var(--info) 10%, transparent);
    font-size: 12px;
    font-weight: 650;
  }
  .feedback-state {
    display: grid;
    gap: 12px;
    min-height: 168px;
    align-content: center;
    justify-items: start;
    margin: 0;
    padding: 24px;
    color: var(--text-secondary);
  }
  .feedback-inbox-content.feedback-inbox-empty,
  .feedback-inbox-content.feedback-inbox-empty :global(.records-table-frame),
  .feedback-inbox-content.feedback-inbox-empty :global(.records-table-scroll) {
    display: flex;
    min-height: 0;
    flex: 1 1 auto;
    flex-direction: column;
    transition: none;
  }
  .feedback-empty-state {
    flex: 1 1 auto;
    align-content: center;
    justify-items: center;
    max-width: 38rem;
    margin: 0 auto;
    padding: 48px 24px;
    text-align: center;
  }
  .feedback-empty-state h2 {
    margin: 0;
    color: var(--text-primary);
    font-family: var(--font-display);
    font-size: 28px;
    font-weight: 400;
  }
  .feedback-empty-state p {
    max-width: 34rem;
    margin: 8px 0 0;
  }
  .feedback-empty-icon {
    display: grid;
    width: 48px;
    height: 48px;
    place-items: center;
    border: 1px solid color-mix(in srgb, var(--primary) 22%, var(--border));
    border-radius: 50%;
    color: var(--primary);
    background: color-mix(in srgb, var(--primary) 7%, var(--surface-raised));
  }
  .feedback-back {
    display: inline-flex;
    gap: 6px;
    min-height: 36px;
    align-items: center;
    width: fit-content;
    padding: 0;
    border: 0;
    color: var(--primary);
    background: transparent;
    font-size: 14px;
    font-weight: 650;
  }
  .feedback-thread .feedback-back {
    display: none;
  }
  .feedback-form {
    display: grid;
    gap: 9px;
    padding: 14px 20px;
  }
  .feedback-form-meta-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .feedback-form-meta-grid.three-col {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .feedback-form h2 {
    font-size: 22px;
  }
  .feedback-form .field-help {
    font-size: 12px;
    line-height: 1.2;
  }
  .feedback-form-actions {
    justify-content: flex-end;
    padding-top: 2px;
  }
  .feedback-thread {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    gap: 0;
    min-height: 0;
  }
  .feedback-thread-dialog {
    position: fixed;
    inset: 0 0 0 auto;
    width: min(640px, calc(100vw - 32px));
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    color: var(--text-primary);
    background: var(--surface-raised);
    box-shadow: -12px 0 36px rgb(36 39 31 / 18%);
  }
  .feedback-thread-dialog::backdrop {
    background: rgb(36 39 31 / 18%);
  }
  .feedback-thread-dialog .feedback-content {
    box-sizing: border-box;
    height: 100%;
    min-height: 0;
    padding: 0;
    border: 0;
    border-radius: 0;
  }
  .feedback-thread-header {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
    z-index: 2;
    padding: 16px 24px;
    border-bottom: 1px solid var(--border);
    background: var(--surface-raised);
  }
  .feedback-thread-header h2 {
    margin: 0;
    font-family: var(--font-ui);
    font-size: 16px;
    font-weight: 600;
  }
  .feedback-thread-header .feedback-back {
    display: none;
  }
  .feedback-conversation-navigation {
    display: inline-flex;
    gap: 8px;
    align-items: center;
    margin-left: auto;
  }
  .feedback-keyboard-hint {
    color: var(--text-secondary);
    font-size: 12px;
    white-space: nowrap;
  }
  .feedback-thread-entry {
    position: relative;
    display: grid;
    grid-template-columns: 36px minmax(0, 1fr);
    gap: 12px;
  }
  .feedback-thread-scroll {
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  .feedback-thread-scroll:focus-visible {
    outline: 2px solid var(--info);
    outline-offset: -2px;
  }
  .feedback-message-list {
    display: grid;
    gap: 20px;
    padding: 20px 24px;
  }
  .feedback-thread-entry:not(:last-child)::before {
    position: absolute;
    top: 36px;
    bottom: -20px;
    left: 17px;
    width: 1px;
    background: var(--border);
    content: '';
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
  .feedback-thread-summary {
    display: flex;
    gap: 16px;
    align-items: flex-start;
    justify-content: space-between;
    padding: 20px 24px;
    border-bottom: 1px solid var(--border);
  }
  .feedback-thread-summary h3 {
    margin: 8px 0 0;
    overflow-wrap: anywhere;
    font-family: var(--font-display);
    font-size: 27px;
    font-weight: 400;
  }
  .feedback-thread-summary.confirming-resolution {
    flex-wrap: wrap;
  }
  .feedback-message-meta {
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-role-input {
    color: var(--text-secondary);
    background: var(--surface);
    cursor: default;
  }
  .feedback-message-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 8px;
    margin: 2px 0 8px;
  }
  .feedback-body {
    margin: 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-width: 62ch;
  }
  .feedback-resolution {
    display: grid;
    gap: 12px;
    min-width: 0;
    min-height: 44px;
  }
  .feedback-resolution.confirmation {
    flex-basis: 100%;
    padding: 14px;
    border: 1px solid color-mix(in srgb, var(--warning) 28%, var(--border));
    border-radius: 8px;
    background: color-mix(in srgb, var(--warning) 7%, var(--surface-raised));
  }
  .feedback-resolution p {
    margin: 0;
    color: var(--text-secondary);
    font-size: 14px;
  }
  .feedback-resolution-copy {
    display: grid;
    gap: 4px;
  }
  .feedback-resolution-copy .feedback-resolution-title {
    color: var(--text-primary);
    font-weight: 650;
  }
  .feedback-resolution-actions {
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .feedback-resolution-actions > :global(*) {
    white-space: nowrap;
  }
  .feedback-resolution-actions :global(.pending-button svg) {
    width: 1cap;
    height: 1cap;
    flex: 0 0 auto;
  }
  .feedback-author {
    color: var(--text-primary);
    font-weight: 650;
  }
  .feedback-reply-form {
    display: grid;
    gap: 8px;
    padding: 16px 24px calc(16px + env(safe-area-inset-bottom));
    border-top: 1px solid var(--border);
    background: var(--surface-raised);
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
    border: 2px solid var(--border);
    border-radius: 8px;
    color: var(--text-primary);
    background: var(--surface-raised);
  }
  .error {
    margin: 0;
    color: var(--danger);
    font-size: 14px;
  }
  @media (max-width: 960px) {
    .feedback-workspace {
      width: 100%;
      max-width: none;
    }
    .feedback-header {
      gap: 12px;
      align-items: flex-end;
      margin-bottom: 12px;
      padding: 0;
    }
    .feedback-header .page-intro {
      display: none;
    }
    .feedback-header h1 {
      font-size: 28px;
    }
    .feedback-header .button {
      min-height: 44px;
      padding-inline: 12px;
      white-space: nowrap;
    }
    .feedback-content,
    .feedback-form {
      padding: 0;
      border: 0;
      border-radius: 0;
      background: transparent;
    }
    .feedback-form-meta-grid,
    .feedback-form-meta-grid.three-col {
      grid-template-columns: minmax(0, 1fr);
    }
    .feedback-workspace.records-viewport-page .feedback-inbox-hidden {
      display: none;
    }
    .feedback-inbox-content {
      padding: 0;
    }
    .feedback-inbox-content :global(.records-table-frame) {
      border-top: 1px solid var(--border);
      background: transparent;
    }
    .feedback-inbox-content :global(.records-table-scroll) {
      overflow: visible;
    }
    .feedback-inbox-content.feedback-inbox-empty,
    .feedback-inbox-content.feedback-inbox-empty :global(.records-table-frame),
    .feedback-inbox-content.feedback-inbox-empty :global(.records-table-scroll) {
      display: flex;
      min-height: 0;
      flex: 1 1 auto;
      flex-direction: column;
    }
    .feedback-empty-state {
      min-height: 0;
      padding: 24px 16px;
    }
    .feedback-inbox :global(thead) {
      display: none;
    }
    .feedback-toolbar {
      padding: 6px 0 8px;
      background: transparent;
    }
    .feedback-inbox {
      table-layout: auto;
      background: transparent;
    }
    .feedback-inbox :global(colgroup) {
      display: none;
    }
    .feedback-inbox-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      align-items: center;
      gap: 6px 8px;
      min-height: 72px;
      padding: 12px 6px;
      border-bottom: 1px solid var(--border);
    }
    .feedback-inbox .feedback-inbox-row > :is(th, td) {
      display: block;
      width: auto;
      min-width: 0;
      padding: 0;
      border: 0;
    }
    .feedback-inbox-row > :is(th, td)::before {
      content: none;
    }
    .feedback-inbox-row th {
      grid-column: 1 / -1;
    }
    .feedback-inbox .feedback-inbox-row > th[scope='row'] {
      padding: 0;
    }
    .feedback-inbox-row td[data-label='Area'] {
      grid-area: 2 / 1;
    }
    .feedback-inbox-row td[data-label='Status'] {
      grid-area: 2 / 2;
      text-align: right;
    }
    .feedback-inbox-row td[data-label='Role'] {
      grid-column: 1 / -1;
    }
    .feedback-inbox-row td[data-label='From'] {
      grid-area: 3 / 1;
    }
    .feedback-inbox-row td[data-label='Updated'] {
      grid-area: 3 / 2;
      text-align: right;
    }
    .feedback-thread-dialog {
      position: static;
      display: block;
      width: 100%;
      height: auto;
      min-height: 0;
      margin: 0;
      padding: 0;
      overflow: visible;
      background: transparent;
      box-shadow: none;
    }
    .feedback-thread-dialog::backdrop {
      display: none;
    }
    .feedback-thread-dialog .feedback-content {
      height: auto;
    }
    .feedback-thread {
      display: grid;
      grid-template-rows: auto;
    }
    .feedback-thread-header {
      padding: 0 0 8px;
      background: transparent;
    }
    .feedback-thread-header h2,
    .feedback-thread-header .feedback-icon-button,
    .feedback-conversation-navigation {
      display: none;
    }
    .feedback-thread-header .feedback-back {
      display: inline-flex;
    }
    .feedback-thread-summary {
      align-items: stretch;
      flex-direction: column;
      padding: 20px 0;
    }
    .feedback-thread-scroll {
      overflow: visible;
    }
    .feedback-message-list {
      padding: 20px 0;
    }
    .feedback-reply-form {
      padding: 16px 0 calc(16px + env(safe-area-inset-bottom));
      background: transparent;
    }
    .feedback-reply-form :global(.pending-button) {
      width: 100%;
    }
    .feedback-form-actions {
      padding: 12px 0;
    }
    .feedback-resolution-actions {
      align-items: stretch;
      flex-direction: column;
    }
    .feedback-resolution {
      align-items: stretch;
      flex-direction: column;
      padding: 8px 0;
    }
    .feedback-resolution-actions :global(.pending-button),
    .feedback-resolution-actions button {
      width: 100%;
    }
  }
  @media (max-width: 360px) {
    .feedback-empty-state {
      gap: 6px;
      padding: 12px;
    }
    .feedback-empty-state h2 {
      font-size: 26px;
    }
  }
</style>
