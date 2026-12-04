import { json, type RequestHandler } from '@sveltejs/kit';
import { applyStudyCommand, type StudyClassRegister, type StudyCommand } from '$lib/study-classes';
import { createSupabaseAdminClient } from '$lib/server/supabase';

const privateHeaders = { 'cache-control': 'private, no-store' };

function response(body: unknown, status = 200) {
  return json(body, { status, headers: privateHeaders });
}

function context(locals: App.Locals) {
  if (!locals.user || !locals.workspace || !locals.supabase) return null;
  if (!['owner', 'admin', 'people_administrator'].includes(locals.workspace.role)) return null;

  return { workspaceId: locals.workspace.id, userId: locals.user.id, supabase: locals.supabase };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export const GET: RequestHandler = async ({ locals }) => {
  const current = context(locals);

  if (!current)
    return response({ error: 'You do not have permission to view study classes.' }, 403);

  const { data, error } = await current.supabase.rpc('read_workspace_study', {
    candidate_workspace_id: current.workspaceId
  });

  if (error) return response({ error: 'Unable to load study classes.' }, 500);

  return response(data ?? { register: { classes: [] }, version: 0 });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  const current = context(locals);

  if (!current)
    return response({ error: 'You do not have permission to change study classes.' }, 403);
  if (!request.headers.get('content-type')?.includes('application/json'))
    return response({ error: 'Send study changes as JSON.' }, 415);

  let input: unknown;

  try {
    input = await request.json();
  } catch {
    return response({ error: 'Send valid JSON.' }, 400);
  }
  if (!isObject(input) || !Number.isSafeInteger(input.version) || !isObject(input.command))
    return response({ error: 'Send a valid study command and version.' }, 400);

  const reader = await current.supabase.rpc('read_workspace_people', {
    candidate_workspace_id: current.workspaceId
  });

  if (reader.error || !isObject(reader.data))
    return response({ error: 'Unable to validate directory people.' }, 500);

  const currentRegister = await current.supabase.rpc('read_workspace_study', {
    candidate_workspace_id: current.workspaceId
  });

  if (
    currentRegister.error ||
    !isObject(currentRegister.data) ||
    !isObject(currentRegister.data.register)
  )
    return response({ error: 'Unable to load current study classes.' }, 500);

  const people = Array.isArray(reader.data.people) ? reader.data.people : [];
  const activePeople = new Set(
    people
      .filter(isObject)
      .filter((person) => person.recordState === 'active')
      .map((person) => person.id)
      .filter((id): id is string => typeof id === 'string')
  );

  if (currentRegister.data.version !== input.version)
    return response({ error: 'Study classes changed. Refresh and try again.' }, 409);
  let register: StudyClassRegister;

  try {
    register = applyStudyCommand(
      currentRegister.data.register as StudyClassRegister,
      input.command as StudyCommand,
      new Date().toISOString().slice(0, 10),
      activePeople
    );
  } catch (error) {
    return response(
      { error: error instanceof Error ? error.message : 'Invalid study command.' },
      400
    );
  }

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc('save_workspace_study', {
    candidate_workspace_id: current.workspaceId,
    actor_user_id: current.userId,
    expected_study_version: input.version,
    expected_people_version: reader.data.version,
    study_register: register
  });

  if (error)
    return response(
      { error: error.code === '40001' ? error.message : 'Unable to save study classes.' },
      error.code === '40001' ? 409 : 500
    );

  return response(data);
};
