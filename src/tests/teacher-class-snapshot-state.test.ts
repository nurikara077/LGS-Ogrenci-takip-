import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';
import {resolveTeacherClassSnapshot} from '../utils/teacherClassSnapshot';
import type {TeacherClassRelation} from '../types';

const relation: TeacherClassRelation = {
  id: 'relation-1', teacherId: 'teacher-1', classId: 'class-1', subjectId: 'subject-1',
  organizationId: 'org-1', isActive: true, createdAt: '2026-10-02T10:00:00Z',
};

describe('teacher-class snapshot state protection', () => {
  it.each(['create', 'delete'])('preserves %s while an older hydration response is in flight', async operation => {
    let revision = 0;
    let current = operation === 'create' ? [] : [relation];
    const remote = [...current];
    const requestedRevision = revision;
    let release!: () => void;
    const response = new Promise<void>(resolve => {release = resolve;}).then(() => {
      current = resolveTeacherClassSnapshot(requestedRevision, revision, remote, current)!;
    });
    current = operation === 'create' ? [relation] : [];
    revision++;
    release();
    await response;
    expect(current).toEqual(operation === 'create' ? [relation] : []);
  });

  it('accepts authoritative snapshots when no mutation intervenes, including remote deletions', () => {
    expect(resolveTeacherClassSnapshot(2, 2, [], [relation])).toEqual([]);
    expect(resolveTeacherClassSnapshot(2, 2, [relation], [])).toEqual([relation]);
    expect(resolveTeacherClassSnapshot(2, 2, undefined, [relation])).toBeUndefined();
  });

  it('wires both hydration paths through the guard before state and persisted cache writes', () => {
    const source = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    expect(source.match(/= resolveTeacherClassSnapshot\(/g)).toHaveLength(1);
    expect(source).toContain('teacherClassRelations: resolveTeacherClassSnapshot(');
    expect(source).toContain('teacherClassRelations: syncResult.teacherClassRelations!');
    expect(source).toContain('teacherClassRelations: snapshot.teacherClassRelations');
    expect(source).toContain('revisionAtRequest !== teacherClassRelationsMutationRevision.current');
    expect(source).toContain('sharedCollectionsRef.current.teacherClassRelations.filter((item) => item.id !== relationId)');
  });
});
