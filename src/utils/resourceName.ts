import type { Resource } from '../types';

export const getResourceDisplayName = (
  resource: Pick<Resource, 'publisher' | 'title'> | null | undefined,
): string => {
  if (!resource) return '';

  const publisher = resource.publisher?.trim() ?? '';
  const title = resource.title?.trim() ?? '';

  if (!publisher) return title;
  if (!title) return publisher;
  return `${publisher} - ${title}`;
};
