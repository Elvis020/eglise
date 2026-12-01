export type FeedbackType = 'comment' | 'question' | 'issue' | 'improvement' | 'ui_issue';

export type FeedbackSource =
  | 'workspace'
  | 'people'
  | 'attendance'
  | 'reports'
  | 'welfare'
  | 'bible-study'
  | 'care-school'
  | 'resources'
  | 'announcements'
  | 'settings'
  | 'feedback'
  | 'general';

export const feedbackTypes: { value: FeedbackType; label: string }[] = [
  { value: 'comment', label: 'Comment' },
  { value: 'question', label: 'Question' },
  { value: 'issue', label: 'Issue' },
  { value: 'improvement', label: 'Improvement' },
  { value: 'ui_issue', label: 'Interface issue' }
];

export const feedbackSources: { value: FeedbackSource; label: string }[] = [
  { value: 'workspace', label: 'Workspace' },
  { value: 'people', label: 'People & Membership' },
  { value: 'attendance', label: 'Attendance' },
  { value: 'reports', label: 'Reports' },
  { value: 'welfare', label: 'Welfare' },
  { value: 'bible-study', label: 'Bible Study' },
  { value: 'care-school', label: 'Care School' },
  { value: 'resources', label: 'Resources' },
  { value: 'announcements', label: 'Announcements' },
  { value: 'settings', label: 'Settings' },
  { value: 'feedback', label: 'Feedback' },
  { value: 'general', label: 'General' }
];

export const feedbackPageSize = 10;
export const v2FeedbackPageSize = 200;

export type FeedbackItem = {
  id: string;
  type: FeedbackType;
  source: FeedbackSource;
  areaLabel?: string | null;
  authorRole?: string | null;
  subject: string;
  body: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  isUnread: boolean;
  isOwn?: boolean;
};

export type FeedbackReply = {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
  isOwn: boolean;
};

export type FeedbackContext = {
  prototype: boolean;
  userId: string;
  workspaceId: string;
  authorName: string;
  canResolve: boolean;
};

export type FeedbackDetail = {
  activityVersion: number;
  item: FeedbackItem;
  replies: FeedbackReply[];
};
type FeedbackList = { items: FeedbackItem[]; total: number; page: number };
type FeedbackPresence = { hasFeedback: boolean };
export type FeedbackListOptions = {
  pageSize?: number;
  roleFilter?: string;
  viewerRole?: string;
};

type CreateFeedback = {
  type: FeedbackType;
  source: FeedbackSource;
  areaLabel?: string;
  authorRole?: string;
  subject: string;
  body: string;
  mutationId: string;
};
type ReplyFeedback = { body: string; mutationId: string };
type ResolveFeedback = { resolved: boolean; mutationId: string };

type PrototypeFeedbackStore = {
  details: Record<string, PrototypeFeedbackDetail>;
  mutationsByUser: Record<string, Record<string, { fingerprint: string; id: string }>>;
  readReceiptsByUser: Record<string, Record<string, number>>;
  version: 3;
};

type PrototypeFeedbackDetail = FeedbackDetail & {
  authorUserId?: string;
  baselineActivityVersion: number;
  replyAuthorUserIds?: Record<string, string>;
};

const feedbackTypeValues = new Set<FeedbackType>(feedbackTypes.map(({ value }) => value));
const feedbackSourceValues = new Set<FeedbackSource>(feedbackSources.map(({ value }) => value));
const prototypeStoragePrefix = 'eglise-feedback-prototype-v1:';
const v2MetaStoragePrefix = 'eglise-feedback-v2-meta-v1:';
const feedbackDraftPrefix = 'eglise:feedback-draft:v1';

type LocalV2FeedbackMeta = {
  areaLabel?: string;
  authorRole?: string;
};

function readLocalV2Meta(workspaceId: string): Record<string, LocalV2FeedbackMeta> {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return {};

  try {
    const raw = window.localStorage.getItem(
      `${v2MetaStoragePrefix}${encodeURIComponent(workspaceId)}`
    );

    return raw ? (JSON.parse(raw) as Record<string, LocalV2FeedbackMeta>) : {};
  } catch {
    return {};
  }
}

function writeLocalV2Meta(workspaceId: string, id: string, meta: LocalV2FeedbackMeta): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return;
  if (!meta.areaLabel && !meta.authorRole) return;

  try {
    const current = readLocalV2Meta(workspaceId);

    current[id] = meta;
    window.localStorage.setItem(
      `${v2MetaStoragePrefix}${encodeURIComponent(workspaceId)}`,
      JSON.stringify(current)
    );
  } catch {
    // Metadata fallback is best-effort when browser storage is restricted.
  }
}

function hydrateItemWithLocalMeta(workspaceId: string, item: FeedbackItem): FeedbackItem {
  const meta = readLocalV2Meta(workspaceId)[item.id];

  if (!meta) return item;

  return {
    ...item,
    areaLabel: item.areaLabel ?? meta.areaLabel ?? null,
    authorRole: item.authorRole ?? meta.authorRole ?? null
  };
}

export function matchesFeedbackRoleVisibility(
  item: Pick<FeedbackItem, 'authorRole'>,
  options?: FeedbackListOptions
): boolean {
  if (!options?.viewerRole) return true;

  const itemRole = item.authorRole || 'admin';

  if (options.viewerRole === 'admin') {
    if (options.roleFilter && options.roleFilter !== 'all') {
      return itemRole === options.roleFilter;
    }

    return true;
  }

  return item.authorRole === options.viewerRole;
}

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

export function isFeedbackType(value: unknown): value is FeedbackType {
  return typeof value === 'string' && feedbackTypeValues.has(value as FeedbackType);
}

export function isFeedbackSource(value: unknown): value is FeedbackSource {
  return typeof value === 'string' && feedbackSourceValues.has(value as FeedbackSource);
}

export function feedbackSourceForPath(pathname: string): FeedbackSource {
  const segment = pathname.split('/').filter(Boolean)[0];

  if (segment === 'people') return 'people';
  if (segment === 'attendance') return 'attendance';
  if (segment === 'reports') return 'reports';
  if (segment === 'welfare') return 'welfare';
  if (segment === 'bible-study') return 'bible-study';
  if (segment === 'care-school') return 'care-school';
  if (segment === 'resources') return 'resources';
  if (segment === 'announcements') return 'announcements';
  if (segment === 'settings') return 'settings';
  if (segment === 'workspace') return 'workspace';
  if (segment === 'feedback') return 'feedback';

  return 'general';
}

/** Removes unsent feedback drafts for the account that is signing out. */
export function clearFeedbackDrafts(
  context: Pick<FeedbackContext, 'userId' | 'workspaceId'>
): void {
  if (!isBrowser()) return;

  const prefix = `${feedbackDraftPrefix}:${context.workspaceId}:${context.userId}:`;

  try {
    const keys = Array.from({ length: window.sessionStorage.length }, (_, index) =>
      window.sessionStorage.key(index)
    ).filter((key): key is string => key?.startsWith(prefix) ?? false);

    for (const key of keys) window.sessionStorage.removeItem(key);
  } catch {
    // Signing out must still work when browser storage is unavailable.
  }
}

function feedbackError(message: string): Error {
  return new Error(message);
}

async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(url, {
      ...options,
      headers: { Accept: 'application/json', ...options?.headers }
    });
  } catch {
    throw feedbackError('We could not reach feedback. Please check your connection and try again.');
  }

  if (response.redirected) {
    throw feedbackError('Your session has ended. Please sign in and try again.');
  }

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json')
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof payload.error === 'string'
        ? payload.error
        : response.status === 401 || response.status === 403
          ? 'Your session has ended. Please sign in and try again.'
          : 'We could not save your feedback. Please try again.';

    throw feedbackError(message);
  }

  if (payload === null) {
    throw feedbackError('Feedback returned an unexpected response. Please try again.');
  }

  return payload as T;
}

function prototypeStoreKey(context: FeedbackContext): string {
  return `${prototypeStoragePrefix}${encodeURIComponent(context.workspaceId)}`;
}

function emptyPrototypeStore(): PrototypeFeedbackStore {
  return { details: {}, mutationsByUser: {}, readReceiptsByUser: {}, version: 3 };
}

function normalisePrototypeStore(
  parsed: Partial<PrototypeFeedbackStore>
): PrototypeFeedbackStore | null {
  if (!parsed.details || !parsed.mutationsByUser) return null;

  if (parsed.version === 3) return parsed as PrototypeFeedbackStore;
  if (parsed.version !== 2) return null;

  const legacyDetails = parsed.details as Record<string, Partial<PrototypeFeedbackDetail>>;
  const details = Object.fromEntries(
    Object.entries(legacyDetails).flatMap(([id, detail]) => {
      const item = detail.item;
      const replies = detail.replies;

      if (!item || !Array.isArray(replies)) return [];

      const activityVersion =
        typeof detail.activityVersion === 'number' && detail.activityVersion > 0
          ? detail.activityVersion
          : replies.length + 1;
      const isLegacyThread = typeof detail.activityVersion !== 'number';

      return [
        [
          id,
          {
            item,
            replies,
            activityVersion,
            baselineActivityVersion: isLegacyThread
              ? activityVersion
              : (detail.baselineActivityVersion ?? 0),
            replyAuthorUserIds: detail.replyAuthorUserIds ?? {}
          } satisfies PrototypeFeedbackDetail
        ]
      ];
    })
  ) as Record<string, PrototypeFeedbackDetail>;

  return {
    details,
    mutationsByUser: parsed.mutationsByUser,
    readReceiptsByUser: parsed.readReceiptsByUser ?? {},
    version: 3
  };
}

function readPrototypeStore(context: FeedbackContext): PrototypeFeedbackStore {
  const key = prototypeStoreKey(context);

  if (!isBrowser()) {
    throw feedbackError('Prototype feedback is available only in a browser session.');
  }

  try {
    const value = window.sessionStorage.getItem(key);

    if (!value) return emptyPrototypeStore();

    const parsed = JSON.parse(value) as Partial<PrototypeFeedbackStore>;
    const store = normalisePrototypeStore(parsed);

    if (store) {
      if (store.version !== parsed.version) {
        window.sessionStorage.setItem(key, JSON.stringify(store));
      }

      return store;
    }
  } catch {
    // A missing or malformed demo store should behave as a fresh session.
  }

  return emptyPrototypeStore();
}

function savePrototypeStore(context: FeedbackContext, store: PrototypeFeedbackStore): void {
  const key = prototypeStoreKey(context);

  if (!isBrowser()) {
    throw feedbackError('Prototype feedback is available only in a browser session.');
  }

  try {
    window.sessionStorage.setItem(key, JSON.stringify(store));
  } catch {
    throw feedbackError('Feedback could not be saved in this browser session. Please try again.');
  }
}

function createId(prefix: string): string {
  const random =
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  return `${prefix}-${random}`;
}

function mutationResult(
  store: PrototypeFeedbackStore,
  userId: string,
  mutationId: string,
  fingerprint: string
): string | undefined {
  const prior = store.mutationsByUser[userId]?.[mutationId];

  if (!prior) return undefined;
  if (prior.fingerprint !== fingerprint) {
    throw feedbackError('This retry ID was already used for a different feedback action.');
  }

  return prior.id;
}

function rememberMutation(
  store: PrototypeFeedbackStore,
  userId: string,
  mutationId: string,
  fingerprint: string,
  id: string
): void {
  const mutations = (store.mutationsByUser[userId] ??= {});

  mutations[mutationId] = { fingerprint, id };
}

function prototypeClient(context: FeedbackContext) {
  function readVersion(store: PrototypeFeedbackStore, id: string): number {
    const detail = store.details[id];

    return Math.max(
      store.readReceiptsByUser[context.userId]?.[id] ?? 0,
      detail?.baselineActivityVersion ?? 0
    );
  }

  function unread(store: PrototypeFeedbackStore, detail: PrototypeFeedbackDetail): boolean {
    const seen = readVersion(store, detail.item.id);
    const itemVersion = detail.activityVersion - detail.replies.length;

    if (detail.authorUserId !== context.userId && itemVersion > seen) return true;

    return detail.replies.some(
      (reply, index) =>
        detail.replyAuthorUserIds?.[reply.id] !== context.userId && itemVersion + index + 1 > seen
    );
  }

  function publicItem(
    store: PrototypeFeedbackStore,
    detail: PrototypeFeedbackDetail
  ): FeedbackItem {
    return {
      ...detail.item,
      isOwn: detail.authorUserId === context.userId,
      isUnread: unread(store, detail)
    };
  }

  function publicDetail(
    store: PrototypeFeedbackStore,
    detail: PrototypeFeedbackDetail
  ): FeedbackDetail {
    return {
      ...detail,
      item: publicItem(store, detail),
      replies: detail.replies.map((reply) => ({
        ...reply,
        isOwn: detail.replyAuthorUserIds?.[reply.id] === context.userId
      }))
    };
  }

  return {
    async presence(): Promise<boolean> {
      const store = readPrototypeStore(context);

      return Object.keys(store.details).length > 0;
    },

    async list(
      status: 'open' | 'all',
      page: number,
      options?: FeedbackListOptions
    ): Promise<FeedbackList> {
      const store = readPrototypeStore(context);
      const items = Object.values(store.details)
        .map((detail) => publicItem(store, detail))
        .filter(
          (item) =>
            (status === 'all' || item.resolvedAt === null) &&
            matchesFeedbackRoleVisibility(item, options)
        )
        .sort(
          (left, right) =>
            right.updatedAt.localeCompare(left.updatedAt) || right.id.localeCompare(left.id)
        );
      const effectivePageSize =
        options?.pageSize && Number.isInteger(options.pageSize) && options.pageSize > 0
          ? options.pageSize
          : feedbackPageSize;
      const requestedPage = Number.isInteger(page) && page > 0 ? page : 1;
      const pageCount = Math.max(1, Math.ceil(items.length / effectivePageSize));
      const safePage = Math.min(requestedPage, pageCount);
      const start = (safePage - 1) * effectivePageSize;

      return {
        items: items.slice(start, start + effectivePageSize),
        total: items.length,
        page: safePage
      };
    },

    async detail(id: string): Promise<FeedbackDetail> {
      const detail = readPrototypeStore(context).details[id];

      if (!detail) throw feedbackError('This feedback item is no longer available.');

      return structuredClone(publicDetail(readPrototypeStore(context), detail));
    },

    async unreadCount(options?: FeedbackListOptions): Promise<number> {
      const store = readPrototypeStore(context);

      return Object.values(store.details).filter(
        (detail) => unread(store, detail) && matchesFeedbackRoleVisibility(detail.item, options)
      ).length;
    },

    async markRead(id: string, activityVersion: number): Promise<number> {
      const store = readPrototypeStore(context);
      const detail = store.details[id];

      if (!detail) throw feedbackError('This feedback item is no longer available.');

      const receipts = (store.readReceiptsByUser ??= {});
      const userReceipts = (receipts[context.userId] ??= {});
      const requested = Math.min(Math.max(0, activityVersion), detail.activityVersion);

      userReceipts[id] = Math.max(userReceipts[id] ?? 0, requested);
      savePrototypeStore(context, store);

      return Object.values(store.details).filter((candidate) => unread(store, candidate)).length;
    },

    async create(input: CreateFeedback): Promise<{ id: string }> {
      const store = readPrototypeStore(context);
      const fingerprint = `create:${JSON.stringify(input)}`;
      const priorId = mutationResult(store, context.userId, input.mutationId, fingerprint);

      if (priorId) return { id: priorId };

      const id = createId('feedback');
      const now = new Date().toISOString();

      store.details[id] = {
        item: {
          id,
          type: input.type,
          source: input.source,
          areaLabel: input.areaLabel ?? null,
          authorRole: input.authorRole ?? null,
          subject: input.subject,
          body: input.body,
          authorName: context.authorName,
          createdAt: now,
          updatedAt: now,
          resolvedAt: null,
          isUnread: false,
          isOwn: true
        },
        replies: [],
        activityVersion: 1,
        baselineActivityVersion: 0,
        authorUserId: context.userId,
        replyAuthorUserIds: {}
      };
      rememberMutation(store, context.userId, input.mutationId, fingerprint, id);
      savePrototypeStore(context, store);

      return { id };
    },

    async reply(id: string, input: ReplyFeedback): Promise<{ id: string }> {
      const store = readPrototypeStore(context);
      const fingerprint = `reply:${id}:${JSON.stringify(input)}`;
      const priorId = mutationResult(store, context.userId, input.mutationId, fingerprint);

      if (priorId) return { id: priorId };

      const detail = store.details[id];

      if (!detail) throw feedbackError('This feedback item is no longer available.');

      const replyId = createId('feedback-reply');
      const now = new Date().toISOString();

      detail.replies.push({
        id: replyId,
        body: input.body,
        authorName: context.authorName,
        createdAt: now,
        isOwn: true
      });
      (detail.replyAuthorUserIds ??= {})[replyId] = context.userId;
      detail.item.updatedAt = now;
      detail.activityVersion += 1;
      rememberMutation(store, context.userId, input.mutationId, fingerprint, replyId);
      savePrototypeStore(context, store);

      return { id: replyId };
    },

    async resolve(id: string, input: ResolveFeedback): Promise<{ id: string }> {
      if (!context.canResolve) {
        throw feedbackError('You do not have permission to resolve feedback.');
      }

      const store = readPrototypeStore(context);
      const fingerprint = `resolve:${id}:${JSON.stringify(input)}`;
      const priorId = mutationResult(store, context.userId, input.mutationId, fingerprint);

      if (priorId) return { id: priorId };

      const detail = store.details[id];

      if (!detail) throw feedbackError('This feedback item is no longer available.');

      detail.item.resolvedAt = input.resolved ? new Date().toISOString() : null;
      detail.item.updatedAt = new Date().toISOString();
      rememberMutation(store, context.userId, input.mutationId, fingerprint, id);
      savePrototypeStore(context, store);

      return { id };
    }
  };
}

export function createFeedbackClient(context: FeedbackContext) {
  if (context.prototype) return prototypeClient(context);

  return {
    async presence(): Promise<boolean> {
      const result = await apiRequest<FeedbackPresence>('/api/feedback?summary=presence');

      return result.hasFeedback;
    },

    async list(
      status: 'open' | 'all',
      page: number,
      options?: FeedbackListOptions
    ): Promise<FeedbackList> {
      const search = new URLSearchParams({ status, page: String(page) });

      if (options?.pageSize && Number.isInteger(options.pageSize) && options.pageSize > 0) {
        search.set('pageSize', String(options.pageSize));
      }
      if (options?.viewerRole) search.set('viewerRole', options.viewerRole);
      if (options?.roleFilter && options.roleFilter !== 'all') {
        search.set('roleFilter', options.roleFilter);
      }

      const response = await apiRequest<FeedbackList>(`/api/feedback?${search}`);
      const hydrated = response.items.map((item) =>
        hydrateItemWithLocalMeta(context.workspaceId, item)
      );

      if (!options?.viewerRole) {
        return { ...response, items: hydrated };
      }

      const effectivePageSize =
        options?.pageSize && Number.isInteger(options.pageSize) && options.pageSize > 0
          ? options.pageSize
          : feedbackPageSize;
      const isCompleteSlice = hydrated.length < effectivePageSize;
      const filtered = hydrated.filter((item) => matchesFeedbackRoleVisibility(item, options));
      const removedCount = hydrated.length - filtered.length;

      return {
        items: filtered,
        page: response.page,
        total: isCompleteSlice
          ? filtered.length
          : Math.max(filtered.length, response.total - removedCount)
      };
    },

    async detail(id: string): Promise<FeedbackDetail> {
      const response = await apiRequest<FeedbackDetail>(`/api/feedback/${encodeURIComponent(id)}`);

      return {
        ...response,
        item: hydrateItemWithLocalMeta(context.workspaceId, response.item)
      };
    },

    async unreadCount(options?: FeedbackListOptions): Promise<number> {
      if (options?.viewerRole && options.viewerRole !== 'admin') {
        const result = await this.list('all', 1, {
          pageSize: v2FeedbackPageSize,
          viewerRole: options.viewerRole
        });

        return result.items.filter((item) => item.isUnread).length;
      }

      const result = await apiRequest<{ unreadCount: number }>('/api/feedback?summary=unread');

      return result.unreadCount;
    },

    async markRead(id: string, activityVersion: number): Promise<number> {
      const result = await apiRequest<{ unreadCount: number }>(
        `/api/feedback/${encodeURIComponent(id)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'read', activityVersion })
        }
      );

      return result.unreadCount;
    },

    async create(input: CreateFeedback): Promise<{ id: string }> {
      const created = await apiRequest<{ id: string }>('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      });

      writeLocalV2Meta(context.workspaceId, created.id, {
        areaLabel: input.areaLabel,
        authorRole: input.authorRole
      });

      return created;
    },

    reply(id: string, input: ReplyFeedback): Promise<{ id: string }> {
      return apiRequest<{ id: string }>(`/api/feedback/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reply', ...input })
      });
    },

    resolve(id: string, input: ResolveFeedback): Promise<{ id: string }> {
      if (!context.canResolve) {
        return Promise.reject(feedbackError('You do not have permission to resolve feedback.'));
      }

      return apiRequest<{ id: string }>(`/api/feedback/${encodeURIComponent(id)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'resolve', ...input })
      });
    }
  };
}
