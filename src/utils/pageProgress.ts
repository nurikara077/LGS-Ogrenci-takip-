import type {StudyRecord} from '../types';

export function remainingRanges(id: string, first: number, last: number, records: StudyRecord[]) {
  const gaps: [number, number][] = [];
  let cursor = first;
  const ranges = records.filter(r => r.dailyTaskId === id && !r.isDeleted &&
    Number.isSafeInteger(r.completedStartPage) && Number.isSafeInteger(r.completedEndPage))
    .map(r => [r.completedStartPage!, r.completedEndPage!])
    .sort(([a], [b]) => a - b);
  for (const [a,b] of ranges) {
    if (a > last) break;
    if (b < cursor || b < a) continue;
    if (cursor < a) gaps.push([cursor, a - 1]);
    cursor = b + 1;
  }
  if (cursor <= last) gaps.push([cursor, last]);
  return gaps;
}
