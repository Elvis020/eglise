import { redirect, type RequestHandler } from '@sveltejs/kit';
import { safeNextPath } from '$lib/server/navigation';

// Open tabs may still post to the previous Google sign-in form.
export const POST: RequestHandler = async ({ request, url }) => {
  const form = await request.formData().catch(() => null);
  const formNext = form?.get('next');
  const next = safeNextPath(typeof formNext === 'string' ? formNext : url.searchParams.get('next'));
  const login = next === '/' ? '/login' : `/login?${new URLSearchParams({ next })}`;

  throw redirect(303, login);
};
