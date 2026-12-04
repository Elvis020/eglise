import type { ParamMatcher } from '@sveltejs/kit';

export const match: ParamMatcher = (value) =>
  value === 'sunday' || value === 'mid-week' || value === 'friday';
