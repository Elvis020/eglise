import { json, type RequestHandler } from '@sveltejs/kit';
import {
  feedbackPageSize,
  isFeedbackSource,
  isFeedbackType,
  matchesFeedbackRoleVisibility,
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
import { isV2Role } from '$lib/v2-roles';

type FeedbackListResult = {
  items: FeedbackItem[];
  page: number;
  total: number;
};

type CreateFeedbackBody = {
  areaLabel?: unknown;
  authorRole?: unknown;
  type?: unknown;
  source?: unknown;
  subject?: unknown;
  body?: unknown;
  mutationId?: unknown;
};

const maxSubjectLength = 120;
const maxBodyLength = 2_000;
const maxAreaLabelLength = 80;

function normalisePage(value: string | null): number {
  const page = Number(value);

  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1;
}

function normalisePageSize(value: string | null): number {
  const pageSize = Number(value);

  return Number.isSafeInteger(pageSize) && pageSize > 0
    ? Math.min(pageSize, 200)
    : feedbackPageSize;
}

function isMissingFunctionSignature(error: { code?: string } | null): boolean {
  return error?.code === 'PGRST202' || error?.code === '42883';
}

export const GET: RequestHandler = async ({ locals, url }) => {
  const context = requireFeedbackContext(locals);

  if (!context) return feedbackErrorResponse('Sign in to view feedback.', 401);

  const requestedStatus = url.searchParams.get('status') ?? 'open';
  const summary = url.searchParams.get('summary');
  const rawViewerRole = url.searchParams.get('viewerRole');
  const rawRoleFilter = url.searchParams.get('roleFilter');
  const viewerRole = isV2Role(rawViewerRole) ? rawViewerRole : null;
  const roleFilter = isV2Role(rawRoleFilter) ? rawRoleFilter : null;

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
  const baseArgs = {
    candidate_workspace_id: context.workspaceId,
    requested_page: page,
    requested_page_size:
      summary === 'presence' ? 1 : normalisePageSize(url.searchParams.get('pageSize')),
    status_filter: status
  };

  let rpcOutcome =
    viewerRole && summary === null
      ? await context.supabase.rpc('list_workspace_feedback', {
          ...baseArgs,
          role_filter: roleFilter,
          viewer_role: viewerRole
        })
      : await context.supabase.rpc('list_workspace_feedback', baseArgs);

  let usedLegacyFallback = false;

  if (rpcOutcome.error && viewerRole && isMissingFunctionSignature(rpcOutcome.error)) {
    usedLegacyFallback = true;
    rpcOutcome = await context.supabase.rpc('list_workspace_feedback', baseArgs);
  }

  if (rpcOutcome.error) return rpcErrorResponse(rpcOutcome.error, 'Unable to load feedback.');

  const result = rpcOutcome.data as FeedbackListResult | null;

  if (summary === 'presence') {
    return privateJson({ hasFeedback: Number(result?.total ?? 0) > 0 });
  }

  const rawItems = result?.items ?? [];

  if (usedLegacyFallback && viewerRole) {
    const isCompleteSlice = rawItems.length < baseArgs.requested_page_size;
    const filtered = rawItems.filter((item) =>
      matchesFeedbackRoleVisibility(item, {
        roleFilter: roleFilter ?? undefined,
        viewerRole
      })
    );
    const removed = rawItems.length - filtered.length;

    return privateJson({
      items: filtered,
      page: Number(result?.page ?? 1),
      total: isCompleteSlice
        ? filtered.length
        : Math.max(filtered.length, Number(result?.total ?? 0) - removed)
    });
  }

  return privateJson({
    items: rawItems,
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
  const authorRole = isV2Role(input?.authorRole as string | undefined) ? input?.authorRole : null;
  const areaLabel = normaliseText(input?.areaLabel, maxAreaLabelLength);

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

  const baseArgs = {
    candidate_workspace_id: context.workspaceId,
    feedback_body: body,
    feedback_source: input.source,
    feedback_subject: subject,
    feedback_type: input.type,
    requested_mutation_id: input.mutationId
  };

  let rpcOutcome =
    authorRole || areaLabel
      ? await context.supabase.rpc('create_workspace_feedback', {
          ...baseArgs,
          feedback_area_label: areaLabel,
          feedback_author_role: authorRole
        })
      : await context.supabase.rpc('create_workspace_feedback', baseArgs);

  if (
    rpcOutcome.error &&
    (authorRole || areaLabel) &&
    isMissingFunctionSignature(rpcOutcome.error)
  ) {
    rpcOutcome = await context.supabase.rpc('create_workspace_feedback', baseArgs);
  }

  if (rpcOutcome.error) return rpcErrorResponse(rpcOutcome.error, 'Unable to create feedback.');

  return json({ id: rpcOutcome.data });
};
