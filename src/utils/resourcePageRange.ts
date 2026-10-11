import type {Resource, ResourceTopic} from '../types.js';

export type ResolvedResourcePageRange = {
  startPage: number;
  endPage: number;
  source: 'resource' | 'topics' | 'totalPages';
};

/**
 * Canonical range rule for a resource:
 * 1. Use its explicit database range when valid.
 * 2. Otherwise use the full span of valid topic ranges.
 * 3. Otherwise treat totalPages as a count starting at a valid startPage (or 1).
 * Return null when there is no reliable page information; callers must block assignment.
 */
export function resolveResourcePageRange(
  resource: Pick<Resource, 'startPage' | 'endPage' | 'totalPages'>,
  topics: Pick<ResourceTopic, 'startPage' | 'endPage'>[] = [],
): ResolvedResourcePageRange | null {
  const startPage = resource.startPage;
  const endPage = resource.endPage;
  if (Number.isInteger(startPage) && startPage >= 1 && Number.isInteger(endPage) && endPage >= startPage) {
    return {startPage, endPage, source: 'resource'};
  }

  const validTopics = topics.filter(topic => Number.isInteger(topic.startPage) && topic.startPage >= 1
    && Number.isInteger(topic.endPage) && topic.endPage >= topic.startPage);
  if (validTopics.length) {
    return {
      startPage: Math.min(...validTopics.map(topic => topic.startPage)),
      endPage: Math.max(...validTopics.map(topic => topic.endPage)),
      source: 'topics',
    };
  }

  if (Number.isInteger(resource.totalPages) && resource.totalPages > 0) {
    const countStart = Number.isInteger(startPage) && startPage >= 1 ? startPage : 1;
    return {startPage: countStart, endPage: countStart + resource.totalPages - 1, source: 'totalPages'};
  }

  return null;
}
