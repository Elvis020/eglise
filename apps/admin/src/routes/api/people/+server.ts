import { json, type RequestHandler } from '@sveltejs/kit';
import { applyPeopleCommand } from '$lib/server/people-commands';
import { createSupabaseAdminClient } from '$lib/server/supabase';
import type { PeopleCommand } from '$lib/people-commands';
import type { Person } from '$lib/domain';

const headers = { 'cache-control': 'private, no-store' };
const reply = (body: Record<string, unknown>, status = 200) => json(body, { status, headers });

function context(locals: App.Locals) {
  if (!locals.user || !locals.workspace || !locals.supabase) return null;

  return {
    userId: locals.user.id,
    workspaceId: locals.workspace.id,
    role: locals.workspace.role,
    supabase: locals.supabase
  };
}

function commandShape(value: unknown): value is PeopleCommand {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    typeof (value as { type?: unknown }).type === 'string'
  );
}

export const GET: RequestHandler = async ({ locals }) => {
  const current = context(locals);

  if (!current) return reply({ error: 'Sign in to view people.' }, 401);
  const { data, error } = await current.supabase.rpc('read_workspace_people', {
    candidate_workspace_id: current.workspaceId
  });

  if (error)
    return reply(
      {
        error:
          error.code === '42501'
            ? 'You do not have permission to view people.'
            : 'Unable to load people.'
      },
      error.code === '42501' ? 403 : 500
    );

  return reply((data ?? { people: [], version: 0 }) as Record<string, unknown>);
};

export const POST: RequestHandler = async ({ locals, request }) => {
  const current = context(locals);

  if (!current) return reply({ error: 'Sign in to change people.' }, 401);
  if (!request.headers.get('content-type')?.includes('application/json'))
    return reply({ error: 'Send people changes as JSON.' }, 415);
  let input: unknown;

  try {
    input = await request.json();
  } catch {
    return reply({ error: 'Send valid JSON.' }, 400);
  }
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return reply({ error: 'Send a valid people command and version.' }, 400);
  const body = input as { command?: unknown; version?: unknown };

  if (
    !commandShape(body.command) ||
    !Number.isSafeInteger(body.version) ||
    (body.version as number) < 0
  )
    return reply({ error: 'Send a valid people command and version.' }, 400);
  const command = body.command;
  const isFacilitator = current.role === 'facilitator' || current.role === 'school_facilitator';

  if (
    (isFacilitator && command.type !== 'create') ||
    current.role === 'people_viewer' ||
    (current.role === 'people_editor' &&
      ['set-membership', 'archive', 'restore', 'transfer', 'merge', 'import'].includes(
        command.type
      ))
  )
    return reply({ error: 'You do not have permission to do that.' }, 403);
  const read = await current.supabase.rpc('read_workspace_people', {
    candidate_workspace_id: current.workspaceId
  });

  if (read.error || !read.data || typeof read.data !== 'object')
    return reply({ error: 'Unable to load people.' }, 500);
  const currentData = read.data as { people?: unknown; version?: unknown };

  if (!Number.isSafeInteger(currentData.version) || currentData.version !== body.version)
    return reply({ error: 'People records changed. Refresh and try again.' }, 409);
  if (!Array.isArray(currentData.people)) return reply({ error: 'Unable to load people.' }, 500);
  let result;

  try {
    result = applyPeopleCommand(
      currentData.people as Person[],
      command,
      new Date().toISOString().slice(0, 10)
    );
  } catch (error) {
    return reply(
      { error: error instanceof Error ? error.message : 'Invalid people command.' },
      400
    );
  }
  const admin = createSupabaseAdminClient();
  const writeContext = {
    candidate_workspace_id: current.workspaceId,
    actor_user_id: current.userId,
    expected_people_version: body.version
  };
  const saved = isFacilitator
    ? await admin.rpc('create_workspace_person', { ...writeContext, new_person: result.changed[0] })
    : await admin.rpc('save_workspace_people', {
        ...writeContext,
        changed_people: result.changed,
        requested_capability: result.capability
      });

  if (saved.error)
    return reply(
      {
        error:
          saved.error.code === '40001'
            ? 'People records changed. Refresh and try again.'
            : saved.error.code === '42501'
              ? 'You do not have permission to do that.'
              : 'Unable to save people.'
      },
      saved.error.code === '40001' ? 409 : saved.error.code === '42501' ? 403 : 500
    );

  return reply({ ...(saved.data as Record<string, unknown>), createdIds: result.createdIds });
};
