import {describe, expect, it} from 'vitest';
import {resolveResourcePageRange} from '../utils/resourcePageRange';

describe('resolveResourcePageRange', () => {
  it('prefers a valid explicit resource range', () => {
    expect(resolveResourcePageRange({startPage: 3, endPage: 42, totalPages: 40}, [
      {startPage: 7, endPage: 12},
    ])).toEqual({startPage: 3, endPage: 42, source: 'resource'});
  });

  it('falls back to the full span of valid topics when the database range is invalid', () => {
    expect(resolveResourcePageRange({startPage: 1, endPage: 0, totalPages: 0}, [
      {startPage: 7, endPage: 12}, {startPage: 13, endPage: 16}, {startPage: 25, endPage: 32},
      {startPage: 0, endPage: 4},
    ])).toEqual({startPage: 7, endPage: 32, source: 'topics'});
  });

  it('returns null when only a page count exists rather than inventing page numbers', () => {
    expect(resolveResourcePageRange({startPage: 1, endPage: 0, totalPages: 20}, [])).toBeNull();
  });
});
