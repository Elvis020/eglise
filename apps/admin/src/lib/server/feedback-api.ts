import { json } from '@sveltejs/kit';

type RpcError = { code?: string };

export function isUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

export function normaliseText(value: unknown, maximumLength: number): string | null {
  if (typeof value !== 'string') return null;

  const normalised = value.trim();

  return normalised.length > 0 && normalised.length <= maximumLength ? normalised : null;
}

export function feedbackErrorResponse(message: string, status = 400) {
  return json({ error: message }, { status });
}

export function privateJson(body: Record<string, unknown>) {
  return json(body, { headers: { 'cache-control': 'private, no-store' } });
}

export function isJsonRequest(request: Request): boolean {
  return request.headers.get('content-type')?.toLowerCase().startsWith('application/json') ?? false;
}

export async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();

    return body && typeof body === 'object' && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function requireFeedbackContext(locals: App.Locals) {
  if (!locals.supabase || !locals.user || !locals.workspace) return null;

  return { supabase: locals.supabase, workspaceId: locals.workspace.id };
}

export function rpcErrorResponse(error: RpcError, fallbackMessage: string) {
  if (error.code === '42501')
    return feedbackErrorResponse('You do not have permission to do that.', 403);
  if (error.code === 'P0002') return feedbackErrorResponse('Feedback was not found.', 404);
  if (error.code === 'P0001')
    return feedbackErrorResponse('That mutation ID conflicts with an earlier action.', 409);
  if (error.code === '22023' || error.code === '22P02' || error.code === '23514') {
    return feedbackErrorResponse('Enter valid feedback details.');
  }

  return feedbackErrorResponse(fallbackMessage, 500);
}
