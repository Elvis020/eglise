import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearFeedbackDrafts,
  createFeedbackClient,
  feedbackPageSize,
  feedbackSourceForPath,
  isFeedbackSource,
  isFeedbackType,
  type FeedbackContext
} from '../src/lib/feedback';

const context: FeedbackContext = {
  prototype: true,
  userId: 'test-user',
  workspaceId: 'test-workspace',
  authorName: 'Test administrator',
  canResolve: true
};

let sessionValues: Map<string, string>;

beforeEach(() => {
  sessionValues = new Map();
  vi.stubGlobal('window', {
    sessionStorage: {
      getItem: (key: string) => sessionValues.get(key) ?? null,
      key: (index: number) => Array.from(sessionValues.keys())[index] ?? null,
      get length() {
        return sessionValues.size;
      },
      removeItem: (key: string) => sessionValues.delete(key),
      setItem: (key: string, value: string) => sessionValues.set(key, value)
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('feedback domain', () => {
  it('keeps feedback values narrow and maps known routes safely', () => {
    expect(isFeedbackType('ui_issue')).toBe(true);
    expect(isFeedbackType('bug')).toBe(false);
    expect(isFeedbackSource('people')).toBe(true);
    expect(isFeedbackSource('unknown')).toBe(false);
    expect(feedbackSourceForPath('/people/ama-owusu')).toBe('people');
    expect(feedbackSourceForPath('/not-a-product-area')).toBe('general');
    expect(feedbackPageSize).toBe(10);
  });

  it('clears only the signing-out account’s unsent drafts', () => {
    sessionValues.set('eglise:feedback-draft:v1:test-workspace:test-user:new:people', 'draft');
    sessionValues.set('eglise:feedback-draft:v1:test-workspace:another-user:new:people', 'other');

    clearFeedbackDrafts(context);

    expect(sessionValues.has('eglise:feedback-draft:v1:test-workspace:test-user:new:people')).toBe(
      false
    );
    expect(
      sessionValues.has('eglise:feedback-draft:v1:test-workspace:another-user:new:people')
    ).toBe(true);
  });
});

describe('prototype feedback client', () => {
  it('migrates legacy session threads without creating unread history', async () => {
    const storageKey = 'eglise-feedback-prototype-v1:test-workspace';

    sessionValues.set(
      storageKey,
      JSON.stringify({
        version: 2,
        details: {
          'legacy-thread': {
            item: {
              id: 'legacy-thread',
              type: 'question',
              source: 'workspace',
              subject: 'Legacy question',
              body: 'A saved prototype conversation.',
              authorName: 'Historic member',
              createdAt: '2026-11-01T09:00:00.000Z',
              updatedAt: '2026-11-01T10:00:00.000Z',
              resolvedAt: null
            },
            replies: [
              {
                id: 'legacy-reply',
                body: 'A historic reply.',
                authorName: 'Another historic member',
                createdAt: '2026-11-01T10:00:00.000Z'
              }
            ]
          }
        },
        mutationsByUser: {}
      })
    );

    const ama = createFeedbackClient(context);
    const legacy = await ama.detail('legacy-thread');

    expect(legacy).toMatchObject({
      activityVersion: 2,
      item: { isOwn: false, isUnread: false },
      replies: [{ isOwn: false }]
    });
    expect(await ama.unreadCount()).toBe(0);
    expect(JSON.parse(sessionValues.get(storageKey) ?? '{}').version).toBe(3);

    const kojo = createFeedbackClient({ ...context, userId: 'kojo', authorName: 'Kojo' });

    await kojo.reply('legacy-thread', { body: 'A new reply.', mutationId: 'legacy-new-reply' });

    expect(await ama.unreadCount()).toBe(1);
    expect(await ama.markRead('legacy-thread', legacy.activityVersion)).toBe(1);
    expect(
      await ama.markRead('legacy-thread', (await ama.detail('legacy-thread')).activityVersion)
    ).toBe(0);
  });

  it('keeps read receipts per user and never lets a stale read hide a newer reply', async () => {
    const ama = createFeedbackClient(context);
    const created = await ama.create({
      type: 'question',
      source: 'workspace',
      subject: 'Unread receipt',
      body: 'Can someone confirm this?',
      mutationId: 'receipt-create'
    });
    const kojo = createFeedbackClient({ ...context, userId: 'kojo', authorName: 'Kojo' });
    const firstDetail = await kojo.detail(created.id);

    expect(await kojo.unreadCount()).toBe(1);
    expect(await kojo.markRead(created.id, firstDetail.activityVersion)).toBe(0);

    await ama.reply(created.id, { body: 'Here is the confirmation.', mutationId: 'receipt-reply' });

    expect((await kojo.list('all', 1)).items[0]?.isUnread).toBe(true);
    expect(await kojo.markRead(created.id, firstDetail.activityVersion)).toBe(1);
    expect(await kojo.markRead(created.id, (await kojo.detail(created.id)).activityVersion)).toBe(
      0
    );
    expect(await ama.unreadCount()).toBe(0);
  });

  it('counts a thread once when another member adds multiple replies', async () => {
    const ama = createFeedbackClient(context);
    const created = await ama.create({
      type: 'issue',
      source: 'people',
      subject: 'Multiple updates',
      body: 'The first report.',
      mutationId: 'multi-create'
    });
    const kojo = createFeedbackClient({ ...context, userId: 'kojo', authorName: 'Kojo' });

    await kojo.markRead(created.id, (await kojo.detail(created.id)).activityVersion);
    await ama.reply(created.id, { body: 'First update.', mutationId: 'multi-reply-1' });
    await ama.reply(created.id, { body: 'Second update.', mutationId: 'multi-reply-2' });

    expect(await kojo.unreadCount()).toBe(1);
    expect((await kojo.detail(created.id)).replies.every((reply) => reply.isOwn === false)).toBe(
      true
    );
  });

  it('reports presence for every workspace thread, including resolved feedback', async () => {
    const client = createFeedbackClient(context);

    expect(await client.presence()).toBe(false);

    const created = await client.create({
      type: 'issue',
      source: 'people',
      subject: 'A visible thread',
      body: 'The indicator must include resolved feedback.',
      mutationId: 'presence-create'
    });

    await client.resolve(created.id, { resolved: true, mutationId: 'presence-resolve' });

    expect(await client.presence()).toBe(true);
    expect(
      await createFeedbackClient({ ...context, workspaceId: 'another-workspace' }).presence()
    ).toBe(false);
  });

  it('shares workspace threads while keeping mutation receipts actor-specific', async () => {
    const ama = createFeedbackClient(context);
    const created = await ama.create({
      type: 'issue',
      source: 'people',
      subject: 'A record is hard to find',
      body: 'Search needs a clearer empty state.',
      mutationId: 'create-1'
    });
    const repeated = await ama.create({
      type: 'issue',
      source: 'people',
      subject: 'A record is hard to find',
      body: 'Search needs a clearer empty state.',
      mutationId: 'create-1'
    });

    expect(repeated).toEqual(created);
    await expect(
      ama.reply(created.id, { body: 'A different action.', mutationId: 'create-1' })
    ).rejects.toThrow('retry ID');
    await ama.reply(created.id, { body: 'I can reproduce this.', mutationId: 'reply-1' });
    await ama.resolve(created.id, { resolved: true, mutationId: 'resolve-1' });

    expect(await ama.list('open', 1)).toMatchObject({ items: [], total: 0, page: 1 });
    expect(await ama.detail(created.id)).toMatchObject({
      item: { resolvedAt: expect.any(String) },
      replies: [{ body: 'I can reproduce this.' }]
    });
    const kojo = createFeedbackClient({
      ...context,
      authorName: 'Kojo Boateng',
      userId: 'another-user'
    });

    expect(await kojo.list('all', 1)).toMatchObject({
      items: [{ authorName: 'Test administrator', id: created.id }],
      total: 1
    });

    const kojoCreated = await kojo.create({
      type: 'comment',
      source: 'people',
      subject: 'A separate note',
      body: 'This uses Kojo’s mutation receipt.',
      mutationId: 'create-1'
    });

    expect(kojoCreated.id).not.toBe(created.id);
    expect(await ama.list('all', 1)).toMatchObject({ total: 2 });
    expect(
      await createFeedbackClient({ ...context, workspaceId: 'another-workspace' }).list('all', 1)
    ).toEqual({
      items: [],
      total: 0,
      page: 1
    });
  });

  it('returns a replied-to older thread to the first page by latest activity', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-27T09:00:00.000Z'));
    const client = createFeedbackClient({ ...context, workspaceId: 'activity-workspace' });
    const oldest = await client.create({
      type: 'question',
      source: 'workspace',
      subject: 'Older thread',
      body: 'This starts on the second page.',
      mutationId: 'activity-0'
    });

    for (let index = 1; index <= feedbackPageSize; index += 1) {
      vi.setSystemTime(new Date(`2026-11-27T09:${String(index).padStart(2, '0')}:00.000Z`));
      await client.create({
        type: 'comment',
        source: 'workspace',
        subject: `Newer thread ${index}`,
        body: 'More recent activity.',
        mutationId: `activity-${index}`
      });
    }

    expect((await client.list('all', 1)).items.map((item) => item.id)).not.toContain(oldest.id);
    vi.setSystemTime(new Date('2026-11-27T10:00:00.000Z'));
    await client.reply(oldest.id, { body: 'A newer reply.', mutationId: 'activity-reply' });

    expect((await client.list('all', 1)).items.map((item) => item.id)).toContain(oldest.id);
    vi.useRealTimers();
  });
});

describe('production feedback client', () => {
  it('uses the unread summary and detail read acknowledgement routes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ unreadCount: 2 }), {
          headers: { 'Content-Type': 'application/json' }
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ unreadCount: 1 }), {
          headers: { 'Content-Type': 'application/json' }
        })
      );

    vi.stubGlobal('fetch', fetchMock);
    const client = createFeedbackClient({ ...context, prototype: false });

    await expect(client.unreadCount()).resolves.toBe(2);
    await expect(client.markRead('feedback-id', 4)).resolves.toBe(1);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/feedback?summary=unread',
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/feedback/feedback-id',
      expect.objectContaining({ body: JSON.stringify({ action: 'read', activityVersion: 4 }) })
    );
  });

  it('requests the boolean-only presence summary', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ hasFeedback: true }), {
        headers: { 'Content-Type': 'application/json' }
      })
    );

    vi.stubGlobal('fetch', fetchMock);
    const client = createFeedbackClient({ ...context, prototype: false });

    await expect(client.presence()).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('/api/feedback?summary=presence', expect.any(Object));
  });

  it('uses same-origin JSON routes and reports a redirect as a session failure', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], total: 0, page: 1 }), {
        headers: { 'Content-Type': 'application/json' }
      })
    );

    vi.stubGlobal('fetch', fetchMock);
    const client = createFeedbackClient({ ...context, prototype: false });

    await expect(client.list('open', 1)).resolves.toEqual({ items: [], total: 0, page: 1 });
    expect(fetchMock).toHaveBeenCalledWith('/api/feedback?status=open&page=1', expect.any(Object));
  });

  it('allows Admin to view feedback across all roles while scoping other roles to their own feedback', async () => {
    const client = createFeedbackClient(context);

    await client.create({
      areaLabel: 'Attendance',
      authorRole: 'facilitator',
      body: 'Need an extra row for latecomers.',
      mutationId: '11111111-1111-4111-8111-111111111111',
      source: 'attendance',
      subject: 'Latecomers count',
      type: 'improvement'
    });
    await client.create({
      areaLabel: 'Sunday service',
      authorRole: 'owner',
      body: 'Add year-to-date comparison.',
      mutationId: '22222222-2222-4222-8222-222222222222',
      source: 'reports',
      subject: 'Sunday summary',
      type: 'comment'
    });

    const facilitatorView = await client.list('all', 1, { viewerRole: 'facilitator' });
    const schoolView = await client.list('all', 1, { viewerRole: 'school_facilitator' });
    const ownerView = await client.list('all', 1, { viewerRole: 'owner' });
    const adminAllView = await client.list('all', 1, { viewerRole: 'admin' });
    const adminFilteredView = await client.list('all', 1, {
      roleFilter: 'facilitator',
      viewerRole: 'admin'
    });

    expect(facilitatorView.items.map((item) => item.subject)).toEqual(['Latecomers count']);
    expect(schoolView.items).toHaveLength(0);
    expect(ownerView.items.map((item) => item.subject)).toEqual(['Sunday summary']);
    expect(adminAllView.items).toHaveLength(2);
    expect(adminFilteredView.items.map((item) => item.subject)).toEqual(['Latecomers count']);
  });
});
