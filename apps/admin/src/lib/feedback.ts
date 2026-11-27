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

export type FeedbackItem = {
  id: string;
  type: FeedbackType;
  source: FeedbackSource;
  subject: string;
  body: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
};

export type FeedbackReply = {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
};

export type FeedbackContext = {
  prototype: boolean;
  userId: string;
  workspaceId: string;
  authorName: string;
  canResolve: boolean;
};

type FeedbackDetail = { item: FeedbackItem; replies: FeedbackReply[] };
type FeedbackList = { items: FeedbackItem[]; total: number; page: number };
type FeedbackPresence = { hasFeedback: boolean };
type CreateFeedback = {
  type: FeedbackType;
  source: FeedbackSource;
  subject: string;
  body: string;
  mutationId: string;
};
type ReplyFeedback = { body: string; mutationId: string };
type ResolveFeedback = { resolved: boolean; mutationId: string };

type PrototypeFeedbackStore = {
  details: Record<string, FeedbackDetail>;
  mutationsByUser: Record<string, Record<string, { fingerprint: string; id: string }>>;
  version: 2;
};

const feedbackTypeValues = new Set<FeedbackType>(feedbackTypes.map(({ value }) => value));
const feedbackSourceValues = new Set<FeedbackSource>(feedbackSources.map(({ value }) => value));
const prototypeStoragePrefix = 'eglise-feedback-prototype-v1:';
const feedbackDraftPrefix = 'eglise:feedback-draft:v1';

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
  return { details: {}, mutationsByUser: {}, version: 2 };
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

    if (parsed.version === 2 && parsed.details && parsed.mutationsByUser) {
      return parsed as PrototypeFeedbackStore;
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
  return {
    async presence(): Promise<boolean> {
      const store = readPrototypeStore(context);

      return Object.keys(store.details).length > 0;
    },

    async list(status: 'open' | 'all', page: number): Promise<FeedbackList> {
      const store = readPrototypeStore(context);
      const items = Object.values(store.details)
        .map(({ item }) => item)
        .filter((item) => status === 'all' || item.resolvedAt === null)
        .sort(
          (left, right) =>
            right.updatedAt.localeCompare(left.updatedAt) || right.id.localeCompare(left.id)
        );
      const requestedPage = Number.isInteger(page) && page > 0 ? page : 1;
      const pageCount = Math.max(1, Math.ceil(items.length / feedbackPageSize));
      const safePage = Math.min(requestedPage, pageCount);
      const start = (safePage - 1) * feedbackPageSize;

      return {
        items: items.slice(start, start + feedbackPageSize),
        total: items.length,
        page: safePage
      };
    },

    async detail(id: string): Promise<FeedbackDetail> {
      const detail = readPrototypeStore(context).details[id];

      if (!detail) throw feedbackError('This feedback item is no longer available.');

      return structuredClone(detail);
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
          subject: input.subject,
          body: input.body,
          authorName: context.authorName,
          createdAt: now,
          updatedAt: now,
          resolvedAt: null
        },
        replies: []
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
        createdAt: now
      });
      detail.item.updatedAt = now;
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

    list(status: 'open' | 'all', page: number): Promise<FeedbackList> {
      const search = new URLSearchParams({ status, page: String(page) });

      return apiRequest<FeedbackList>(`/api/feedback?${search}`);
    },

    detail(id: string): Promise<FeedbackDetail> {
      return apiRequest<FeedbackDetail>(`/api/feedback/${encodeURIComponent(id)}`);
    },

    create(input: CreateFeedback): Promise<{ id: string }> {
      return apiRequest<{ id: string }>('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input)
      });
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
