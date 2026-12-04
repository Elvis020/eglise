import type { RequestHandler } from './$types';
import {
  canReadResources,
  isResourceAudience,
  privateHeaders,
  resourceBucket,
  resourceName,
  resourceResponse
} from '$lib/server/role-resources';

export const GET: RequestHandler = async ({ locals, url }) => {
  const audience = url.searchParams.get('audience');
  const id = url.searchParams.get('id') ?? '';
  const name = resourceName(id);

  if (!isResourceAudience(audience) || !name)
    return resourceResponse({ error: 'Choose a valid resource.' }, 400);
  if (!canReadResources(locals, audience))
    return resourceResponse({ error: 'You do not have permission to view resources.' }, 403);

  const { data, error } = await locals
    .supabase!.storage.from(resourceBucket)
    .download(`${locals.workspace!.id}/${audience}/${id}`);

  if (error || !data) return resourceResponse({ error: 'Resource not found.' }, 404);

  return new Response(data, {
    headers: {
      ...privateHeaders,
      'content-type': 'application/octet-stream',
      'content-disposition': `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      'x-content-type-options': 'nosniff'
    }
  });
};
