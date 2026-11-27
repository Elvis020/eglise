import { describe, expect, it, vi } from 'vitest';
import {
  GET as feedbackListGet,
  POST as feedbackListPost
} from '../src/routes/api/feedback/+server';
import {
  GET as feedbackDetailGet,
  POST as feedbackDetailPost
} from '../src/routes/api/feedback/[id]/+server';

const workspaceId = '11111111-1111-4111-8111-111111111111';
const feedbackId = '22222222-2222-4222-8222-222222222222';
const mutationId = '33333333-3333-4333-8333-333333333333';

function locals(rpc: ReturnType<typeof vi.fn>) {
  return {
    supabase: { rpc },
    user: { id: '44444444-4444-4444-8444-444444444444' },
    workspace: { id: workspaceId, name: 'Eglise', role: 'people_editor' }
  } as never;
}

function jsonRequest(body: Record<string, unknown>) {
  return new Request('http://eglise.test/api/feedback', {
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
    method: 'POST'
  });
}

describe('feedback API list endpoint', () => {
  it('uses the active local workspace and makes the inbox response non-cacheable', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { items: [], page: 1, total: 0 }, error: null });
    const response = await feedbackListGet({
      locals: locals(rpc),
      url: new URL('http://eglise.test/api/feedback?status=all&page=2')
    } as never);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(await response.json()).toEqual({ items: [], page: 1, total: 0 });
    expect(rpc).toHaveBeenCalledWith('list_workspace_feedback', {
      candidate_workspace_id: workspaceId,
      requested_page: 2,
      requested_page_size: 10,
      status_filter: 'all'
    });
  });

  it('rejects an absent authenticated workspace context', async () => {
    const response = await feedbackListGet({
      locals: { supabase: null, user: null, workspace: null },
      url: new URL('http://eglise.test/api/feedback')
    } as never);

    expect(response.status).toBe(401);
  });

  it('returns only workspace feedback presence across open and resolved threads', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { items: [], page: 1, total: 1 }, error: null });
    const response = await feedbackListGet({
      locals: locals(rpc),
      url: new URL('http://eglise.test/api/feedback?summary=presence')
    } as never);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ hasFeedback: true });
    expect(rpc).toHaveBeenCalledWith('list_workspace_feedback', {
      candidate_workspace_id: workspaceId,
      requested_page: 1,
      requested_page_size: 1,
      status_filter: 'all'
    });
  });

  it('returns the authenticated member unread thread count', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 3, error: null });
    const response = await feedbackListGet({
      locals: locals(rpc),
      url: new URL('http://eglise.test/api/feedback?summary=unread')
    } as never);

    expect(await response.json()).toEqual({ unreadCount: 3 });
    expect(rpc).toHaveBeenCalledWith('count_unread_workspace_feedback', {
      candidate_workspace_id: workspaceId
    });
  });
});

describe('feedback API write endpoints', () => {
  it('requires JSON and validates the subject and message limits before calling an RPC', async () => {
    const rpc = vi.fn();
    const nonJsonResponse = await feedbackListPost({
      locals: locals(rpc),
      request: new Request('http://eglise.test/api/feedback', { method: 'POST' })
    } as never);
    const oversizedResponse = await feedbackListPost({
      locals: locals(rpc),
      request: jsonRequest({
        body: 'a'.repeat(2_001),
        mutationId,
        source: 'people',
        subject: 'Member search',
        type: 'issue'
      })
    } as never);

    expect(nonJsonResponse.status).toBe(415);
    expect(oversizedResponse.status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('creates feedback from validated JSON using the local workspace', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: feedbackId, error: null });
    const response = await feedbackListPost({
      locals: locals(rpc),
      request: jsonRequest({
        body: 'A clearer empty state would help.',
        mutationId,
        source: 'people',
        subject: 'Member search',
        type: 'improvement'
      })
    } as never);

    expect(await response.json()).toEqual({ id: feedbackId });
    expect(rpc).toHaveBeenCalledWith('create_workspace_feedback', {
      candidate_workspace_id: workspaceId,
      feedback_body: 'A clearer empty state would help.',
      feedback_source: 'people',
      feedback_subject: 'Member search',
      feedback_type: 'improvement',
      requested_mutation_id: mutationId
    });
  });

  it('returns forbidden when the database denies a resolution', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: { code: '42501' } });
    const response = await feedbackDetailPost({
      locals: locals(rpc),
      params: { id: feedbackId },
      request: jsonRequest({ action: 'resolve', mutationId, resolved: true })
    } as never);

    expect(response.status).toBe(403);
    expect(rpc).toHaveBeenCalledWith('resolve_workspace_feedback', {
      candidate_feedback_id: feedbackId,
      candidate_workspace_id: workspaceId,
      requested_mutation_id: mutationId,
      should_resolve: true
    });
  });

  it('replies with the feedback target and mutation ID from JSON', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: feedbackId, error: null });
    const response = await feedbackDetailPost({
      locals: locals(rpc),
      params: { id: feedbackId },
      request: jsonRequest({ action: 'reply', body: 'I can reproduce this.', mutationId })
    } as never);

    expect(await response.json()).toEqual({ id: feedbackId });
    expect(rpc).toHaveBeenCalledWith('reply_to_workspace_feedback', {
      candidate_feedback_id: feedbackId,
      candidate_workspace_id: workspaceId,
      reply_body: 'I can reproduce this.',
      requested_mutation_id: mutationId
    });
  });

  it('acknowledges only the detail snapshot activity version without a mutation ID', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 1, error: null });
    const response = await feedbackDetailPost({
      locals: locals(rpc),
      params: { id: feedbackId },
      request: jsonRequest({ action: 'read', activityVersion: 4 })
    } as never);

    expect(await response.json()).toEqual({ unreadCount: 1 });
    expect(rpc).toHaveBeenCalledWith('mark_workspace_feedback_read', {
      candidate_feedback_id: feedbackId,
      candidate_workspace_id: workspaceId,
      requested_activity_version: 4
    });
  });
});

describe('feedback API detail endpoint', () => {
  it('uses the local workspace and returns private detail data', async () => {
    const rpc = vi.fn().mockResolvedValue({
      data: { item: { id: feedbackId }, replies: [] },
      error: null
    });
    const response = await feedbackDetailGet({
      locals: locals(rpc),
      params: { id: feedbackId }
    } as never);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(rpc).toHaveBeenCalledWith('get_workspace_feedback', {
      candidate_feedback_id: feedbackId,
      candidate_workspace_id: workspaceId
    });
  });
});
