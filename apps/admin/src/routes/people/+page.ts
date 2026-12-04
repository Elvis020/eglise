import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ url }) => {
  if (url.searchParams.get('view') === 'classic') return;

  const destination = new URL(url.href);

  throw redirect(307, `/home-v2${destination.search}${destination.hash}`);
};
