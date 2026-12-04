import type { RequestHandler } from './$types';
import { canUploadRoleResources, maxResourceSizeLabel } from '$lib/resource-contract';
import {
  canReadResources,
  isResourceAudience,
  maxResourceSize,
  resourceBucket,
  resourceId,
  resourceName,
  resourceResponse,
  validResourceName
} from '$lib/server/role-resources';

export const GET: RequestHandler = async ({ locals, url }) => {
  const audience = url.searchParams.get('audience');

  if (!isResourceAudience(audience))
    return resourceResponse({ error: 'Choose a valid audience.' }, 400);
  if (!canReadResources(locals, audience))
    return resourceResponse({ error: 'You do not have permission to view resources.' }, 403);

  const storage = locals.supabase!.storage.from(resourceBucket);
  const items: { id: string; name: string; audience: typeof audience }[] = [];
  const pageSize = 100;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await storage.list(`${locals.workspace!.id}/${audience}`, {
      limit: pageSize,
      offset,
      sortBy: { column: 'name', order: 'asc' }
    });

    if (error) return resourceResponse({ error: 'Unable to load resources.' }, 500);

    for (const file of data) {
      const name = resourceName(file.name);

      if (name && file.id) items.push({ id: file.name, name, audience });
    }

    if (data.length < pageSize) break;
  }

  return resourceResponse({ items });
};

export const POST: RequestHandler = async ({ locals, request }) => {
  if (!locals.user || !locals.supabase || !canUploadRoleResources(locals.workspace?.role)) {
    return resourceResponse(
      { error: 'Only an assigned owner or admin can upload resources.' },
      403
    );
  }
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
    return resourceResponse({ error: 'Send a file and audience.' }, 415);
  }
  const length = Number(request.headers.get('content-length'));

  if (length > maxResourceSize + 64 * 1024)
    return resourceResponse({ error: `File must be ${maxResourceSizeLabel} or smaller.` }, 413);

  let form: FormData;

  try {
    if (!request.body) return resourceResponse({ error: 'Send a valid file and audience.' }, 400);

    const reader = request.body.getReader();
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    let received = 0;

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;
      received += value.byteLength;

      if (received > maxResourceSize + 64 * 1024) {
        void reader.cancel();

        return resourceResponse({ error: `File must be ${maxResourceSizeLabel} or smaller.` }, 413);
      }

      chunks.push(new Uint8Array(value));
    }

    form = await new Response(new Blob(chunks), {
      headers: { 'content-type': request.headers.get('content-type')! }
    }).formData();
  } catch {
    return resourceResponse({ error: 'Send a valid file and audience.' }, 400);
  }

  const audience = form.get('audience');
  const file = form.get('file');

  if (!isResourceAudience(audience) || !(file instanceof File) || !validResourceName(file.name)) {
    return resourceResponse({ error: 'Choose a valid file and audience.' }, 400);
  }
  if (file.size === 0 || file.size > maxResourceSize) {
    return resourceResponse(
      { error: `File must be nonempty and ${maxResourceSizeLabel} or smaller.` },
      413
    );
  }

  const id = resourceId(file.name);
  const { error } = await locals.supabase.storage
    .from(resourceBucket)
    .upload(`${locals.workspace!.id}/${audience}/${id}`, file, {
      contentType: file.type || 'application/octet-stream',
      upsert: false
    });

  if (error) return resourceResponse({ error: 'Unable to upload resource.' }, 500);

  return resourceResponse({ item: { id, name: file.name, audience } }, 201);
};
