import { json, type RequestHandler } from '@sveltejs/kit';
import {
  feedbackPageSize,
  isFeedbackSource,
  isFeedbackType,
  type FeedbackItem
} from '$lib/feedback';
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

type FeedbackListResult = {
  items: FeedbackItem[];
  page: number;
  total: number;
};

type CreateFeedbackBody = {
  type?: unknown;
  source?: unknown;
  subject?: unknown;
  body?: unknown;
  mutationId?: unknown;
};

const maxSubjectLength = 120;
const maxBodyLength = 2_000;

function normalisePage(value: string | null): number {
  const page = Number(value);

  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1;
}

export const GET: RequestHandler = async ({ locals, url }) => {
  const context = requireFeedbackContext(locals);

  if (!context) return feedbackErrorResponse('Sign in to view feedback.', 401);

  const requestedStatus = url.searchParams.get('status') ?? 'open';
  const summary = url.searchParams.get('summary');

  if (requestedStatus !== 'open' && requestedStatus !== 'all') {
    return feedbackErrorResponse('Choose open or all feedback.');
  }
  if (summary !== null && summary !== 'presence' && summary !== 'unread') {
    return feedbackErrorResponse('Choose a valid feedback summary.');
  }

  if (summary === 'unread') {
    const { data, error } = await context.supabase.rpc('count_unread_workspace_feedback', {
      candidate_workspace_id: context.workspaceId
    });

    if (error) return rpcErrorResponse(error, 'Unable to load feedback.');

    return privateJson({ unreadCount: Number(data ?? 0) });
  }

  const status = summary === 'presence' ? 'all' : requestedStatus;
  const page = summary === 'presence' ? 1 : normalisePage(url.searchParams.get('page'));
  const { data, error } = await context.supabase.rpc('list_workspace_feedback', {
    candidate_workspace_id: context.workspaceId,
    requested_page: page,
    requested_page_size: summary === 'presence' ? 1 : feedbackPageSize,
    status_filter: status
  });

  if (error) return rpcErrorResponse(error, 'Unable to load feedback.');

  const result = data as FeedbackListResult | null;

  if (summary === 'presence') {
    return privateJson({ hasFeedback: Number(result?.total ?? 0) > 0 });
  }

  return privateJson({
    items: result?.items ?? [],
    page: Number(result?.page ?? 1),
    total: Number(result?.total ?? 0)
  });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  const context = requireFeedbackContext(locals);

  if (!context) return feedbackErrorResponse('Sign in to create feedback.', 401);
  if (!isJsonRequest(request)) return feedbackErrorResponse('Send feedback as JSON.', 415);

  const input = (await readJsonBody(request)) as CreateFeedbackBody | null;
  const subject = normaliseText(input?.subject, maxSubjectLength);
  const body = normaliseText(input?.body, maxBodyLength);

  if (
    !input ||
    !isFeedbackType(input.type) ||
    !isFeedbackSource(input.source) ||
    !subject ||
    !body
  ) {
    return feedbackErrorResponse('Enter valid feedback details.');
  }

  if (!isUuid(input.mutationId)) {
    return feedbackErrorResponse('A valid mutation ID is required.');
  }

  const { data: id, error } = await context.supabase.rpc('create_workspace_feedback', {
    candidate_workspace_id: context.workspaceId,
    feedback_body: body,
    feedback_source: input.source,
    feedback_subject: subject,
    feedback_type: input.type,
    requested_mutation_id: input.mutationId
  });

  if (error) return rpcErrorResponse(error, 'Unable to create feedback.');

  return json({ id });
};
