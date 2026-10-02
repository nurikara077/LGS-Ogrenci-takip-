import type {TeacherClassRelation} from '../types';

/** A response started before a successful mutation cannot replace its result. */
export function resolveTeacherClassSnapshot(
  requestedRevision: number,
  currentRevision: number,
  remote: TeacherClassRelation[] | undefined,
  current: TeacherClassRelation[],
): TeacherClassRelation[] | undefined {
  return requestedRevision === currentRevision ? remote : current;
}
