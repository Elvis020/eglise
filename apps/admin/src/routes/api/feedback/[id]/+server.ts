import { json, type RequestHandler } from '@sveltejs/kit';
import type { FeedbackItem, FeedbackReply } from '$lib/feedback';
import {
  feedbackErrorResponse,
  isJsonRequest,
  isUuid,
  normaliseText,
  privateJson,
  readJsonBody,
  requireFeedbackContext,
  rpcErrorResponse
} from '$lib/server/feedback-api';

type FeedbackDetailResult = {
  item: FeedbackItem;
  replies: FeedbackReply[];
};

type ReplyFeedbackBody = {
  action?: unknown;
  body?: unknown;
  mutationId?: unknown;
};

type ResolveFeedbackBody = {
  action?: unknown;
  resolved?: unknown;
  mutationId?: unknown;
};

type ReadFeedbackBody = {
  action?: unknown;
  activityVersion?: unknown;
};

const maxBodyLength = 2_000;

export const GET: RequestHandler = async ({ locals, params }) => {
  const context = requireFeedbackContext(locals);

  if (!context) return feedbackErrorResponse('Sign in to view feedback.', 401);
  if (!isUuid(params.id)) return feedbackErrorResponse('Feedback was not found.', 404);

  const { data, error } = await context.supabase.rpc('get_workspace_feedback', {
    candidate_feedback_id: params.id,
    candidate_workspace_id: context.workspaceId
  });

  if (error) return rpcErrorResponse(error, 'Unable to load feedback.');

  return privateJson(data as FeedbackDetailResult);
};

export const POST: RequestHandler = async ({ locals, params, request }) => {
  const context = requireFeedbackContext(locals);

  if (!context) return feedbackErrorResponse('Sign in to update feedback.', 401);
  if (!isUuid(params.id)) return feedbackErrorResponse('Feedback was not found.', 404);
  if (!isJsonRequest(request)) return feedbackErrorResponse('Send feedback as JSON.', 415);

  const input = await readJsonBody(request);

  if (!input) {
    return feedbackErrorResponse('Enter a valid feedback action.');
  }

  const activityVersion = (input as ReadFeedbackBody).activityVersion;

  if (
    input.action === 'read' &&
    typeof activityVersion === 'number' &&
    Number.isSafeInteger(activityVersion) &&
    activityVersion >= 0
  ) {
    const { data: unreadCount, error } = await context.supabase.rpc(
      'mark_workspace_feedback_read',
      {
        candidate_feedback_id: params.id,
        candidate_workspace_id: context.workspaceId,
        requested_activity_version: activityVersion
      }
    );

    if (error) return rpcErrorResponse(error, 'Unable to update feedback.');

    return privateJson({ unreadCount: Number(unreadCount ?? 0) });
  }

  if (!isUuid(input.mutationId)) {
    return feedbackErrorResponse('A valid mutation ID is required.');
  }

  if (input.action === 'reply') {
    const body = normaliseText((input as ReplyFeedbackBody).body, maxBodyLength);

    if (!body) return feedbackErrorResponse('Enter a valid reply.');

    const { data: id, error } = await context.supabase.rpc('reply_to_workspace_feedback', {
      candidate_feedback_id: params.id,
      candidate_workspace_id: context.workspaceId,
      reply_body: body,
      requested_mutation_id: input.mutationId
    });

    if (error) return rpcErrorResponse(error, 'Unable to reply to feedback.');

    return json({ id });
  }

  if (input.action === 'resolve' && typeof (input as ResolveFeedbackBody).resolved === 'boolean') {
    const { data: id, error } = await context.supabase.rpc('resolve_workspace_feedback', {
      candidate_feedback_id: params.id,
      candidate_workspace_id: context.workspaceId,
      requested_mutation_id: input.mutationId,
      should_resolve: (input as ResolveFeedbackBody).resolved
    });

    if (error) return rpcErrorResponse(error, 'Unable to update feedback.');

    return json({ id });
  }

  return feedbackErrorResponse('Enter a valid feedback action.');
};
