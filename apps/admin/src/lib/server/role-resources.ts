import { json } from '@sveltejs/kit';

import { type ResourceAudience } from '$lib/resource-contract';

export { isResourceAudience, maxResourceSize } from '$lib/resource-contract';

export const resourceBucket = 'role-resources';
export const privateHeaders = { 'cache-control': 'private, no-store' };

export function resourceResponse(body: unknown, status = 200) {
  return json(body, { status, headers: privateHeaders });
}

export function canReadResources(locals: App.Locals, audience: ResourceAudience): boolean {
  return Boolean(
    locals.user &&
    locals.supabase &&
    locals.workspace &&
    (locals.workspace.role === 'owner' ||
      locals.workspace.role === 'admin' ||
      locals.workspace.role === audience)
  );
}

export function resourceId(name: string): string {
  const bytes = new TextEncoder().encode(name);
  const encoded = btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

  return `${crypto.randomUUID()}.${encoded}`;
}

export function resourceName(id: string): string | null {
  const match =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.([A-Za-z0-9_-]{1,240})$/.exec(
      id
    );

  if (!match) return null;

  try {
    const encoded = match[1].replaceAll('-', '+').replaceAll('_', '/');
    const bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0));
    const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes);

    return validResourceName(name) ? name : null;
  } catch {
    return null;
  }
}

export function validResourceName(name: string): boolean {
  return (
    name.trim().length > 0 &&
    new TextEncoder().encode(name).length <= 180 &&
    !/[\\/]/.test(name) &&
    !Array.from(name).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  );
}
