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
});
