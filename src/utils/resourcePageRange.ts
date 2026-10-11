import type {Resource, ResourceTopic} from '../types.js';

export type ResolvedResourcePageRange = {
  startPage: number;
  endPage: number;
  source: 'resource' | 'topics';
};

/**
 * Canonical range rule for a resource:
 * 1. Use its explicit database range when valid.
 * 2. Otherwise use the full span of valid topic ranges.
 * Return null when no actual page numbers are available. totalPages is a count,
 * so it must not be used to invent a page interval.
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

  return null;
}
