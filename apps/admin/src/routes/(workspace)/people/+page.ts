import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = ({ url }) => {
  if (url.searchParams.get('view') !== 'classic') return;

  const destination = new URL(url.href);

  destination.searchParams.delete('view');
  throw redirect(307, `${destination.pathname}${destination.search}${destination.hash}`);
};
