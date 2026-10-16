import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ClassResourceAssignment, TeacherClassRelation, User } from '../types';
import type { DataStoreScope } from '../repositories/interfaces/IRepository';
import { SupabaseDataStore } from '../repositories/supabase/SupabaseDataStore';
import { LocalStorageDataStore } from '../repositories/local/LocalStorageDataStore';
import { assertResourceAssignmentAdmin } from '../utils/resourceAssignmentPolicy';

const assignment: ClassResourceAssignment = {
  id: 'cra-test', organizationId: 'org-test', classId: 'class-test',
  resourceId: 'resource-test', assignedBy: null, isActive: true,
  assignedAt: '2026-09-26T00:00:00Z', createdAt: '2026-09-26T00:00:00Z',
  updatedAt: '2026-09-26T00:00:00Z',
};
const teacherClassRelation: TeacherClassRelation = {
  id: 'tcr-test',
  teacherId: 'teacher-profile-test',
  classId: 'class-test',
  subjectId: 'subject-test',
  organizationId: 'org-test',
  isActive: true,
  createdAt: '2026-09-26T00:00:00Z',
};

afterEach(() => vi.unstubAllGlobals());

describe('class resource assignment provider contract', () => {
  it('keeps local assignments separate from student assignments and includes them in export/reset', async () => {
    const store = new LocalStorageDataStore('class_assignment_contract_test');
    await store.classResourceAssignments.resetToInitial();
    await expect(store.classResourceAssignments.getAll()).resolves.toEqual([]);
    await store.classResourceAssignments.create(assignment);
    const reopened = new LocalStorageDataStore('class_assignment_contract_test');
    await expect(reopened.classResourceAssignments.getById(assignment.id)).resolves.toEqual(assignment);
    expect((await store.exportSnapshot()).classResourceAssignments).toEqual([assignment]);
    await expect(store.studentResources.getAll()).resolves.toEqual([]);
    await store.resetToInitial();
    await expect(store.classResourceAssignments.getAll()).resolves.toEqual([]);
  });

  it('supports admin-only class assignment deactivation without changing student assignments', async () => {
    const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    const resourcesView = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');
    const removeStart = appContext.indexOf('const removeClassResourceAssignment =');
    const removeEnd = appContext.indexOf('\n  // Assign resource to student', removeStart);
    const removeMethod = appContext.slice(removeStart, removeEnd);
    const store = new LocalStorageDataStore('class_assignment_deactivation_test');
    await store.classResourceAssignments.resetToInitial();
    await store.studentResources.resetToInitial();
    await store.classResourceAssignments.create(assignment);
    const studentAssignment = {
      id: 'sr-test',
      studentId: 'student-test',
      resourceId: assignment.resourceId,
      assignedByTeacherId: '',
      assignedStartPage: 1,
      assignedEndPage: 5,
      status: 'ACTIVE' as const,
      assignedAt: assignment.assignedAt,
    };
    await store.studentResources.create(studentAssignment);
    const persisted = await store.classResourceAssignments.update(assignment.id, { isActive: false });

    expect(persisted.isActive).toBe(false);
    await expect(store.classResourceAssignments.getById(assignment.id)).resolves.toMatchObject({ isActive: false });
    await expect(store.studentResources.getById(studentAssignment.id)).resolves.toEqual(studentAssignment);

    expect(removeMethod).toContain('assertResourceAssignmentAdmin(currentUser)');
    expect(removeMethod).toContain('getById(assignmentId)');
    expect(removeMethod).toContain('organizationIdsMatch(assignment.organizationId, currentUser.organizationId)');
    expect(removeMethod).toContain('if (!organizationIdsMatch(assignment.organizationId, currentUser.organizationId))');
    expect(removeMethod).toContain('update(assignmentId, {');
    expect(removeMethod).toContain('isActive: false');
    expect(removeMethod).toContain('update(assignmentId, { isActive: false })');
    expect(removeMethod).not.toContain('updatedAt');
    expect(removeMethod).toContain('markSupabaseSnapshotDirty()');
    expect(resourcesView).toContain('isInstituteAdmin && (');
    expect(resourcesView).toContain('onClick={(event) => {');
    expect(resourcesView).toContain('event.preventDefault();');
    expect(resourcesView).toContain('void handleRemoveClassAssignment(assignment);');
    expect(resourcesView).toContain('await removeClassResourceAssignment(assignment.id)');
    expect(resourcesView).not.toContain('removeStudentResource(assignment.id)');

    const actor = (id: string, role: User['role']): User => ({
      id, role, email: `${id}@example.test`, fullName: id, createdAt: '', isActive: true,
    });

    expect(() => assertResourceAssignmentAdmin(actor('admin-test', 'INSTITUTE_ADMIN'))).not.toThrow();
    expect(() => assertResourceAssignmentAdmin(actor('teacher-test', 'TEACHER'))).toThrow();
  });

  it('keeps class assignment diagnostics safe and distinguishes the class target UI', () => {
    const repository = readFileSync(resolve(process.cwd(), 'api/_lib/classResourceAssignments.ts'), 'utf8');
    const resourcesView = readFileSync(resolve(process.cwd(), 'src/components/teacher/ResourcesView.tsx'), 'utf8');

    expect(repository).toContain('SUPABASE_CLASS_RESOURCE_ASSIGNMENT_FAILED');
    expect(repository).toContain("'actor_lookup'");
    expect(repository).toContain("'class_lookup'");
    expect(repository).toContain("'resource_lookup'");
    expect(repository).toContain("'assignment_insert'");
    expect(repository).toContain("['code', 'message', 'details', 'hint', 'status']");
    expect(repository).not.toContain('sessionToken');
    expect(repository).not.toContain('service_role');
    expect(resourcesView).toContain('selectedClassAlreadyAssigned');
    expect(resourcesView).toContain("'Atandı'");
    expect(resourcesView).toContain('`${selectedClass.name} Sınıfına Ata`');
    expect(resourcesView).toContain("assignmentTarget === 'class'");
    expect(resourcesView).toContain("selectedClass ? `${selectedClass.name} Sınıfına Ata`");
  });

  it('routes class assignment listing to the Supabase action and returns backend records', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      text: async () => JSON.stringify({success: true, data: [assignment]}),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);
    await expect(store.classResourceAssignments.getAll()).resolves.toEqual([assignment]);
    await expect(store.classResourceAssignments.getAll((item) => item.id === assignment.id)).resolves.toEqual([assignment]);
    await expect(store.classResourceAssignments.getById(assignment.id)).resolves.toEqual(assignment);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][0] ? fetchMock.mock.calls[0][1]?.body as string : '{}')).toEqual({
      action: 'class-resource-assignment-list',
    });
  });

  it('creates using only target IDs and returns the backend-generated assignment', async () => {
    const created = {...assignment, id: 'cra-created', assignedBy: 'admin-1'};
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      text: async () => JSON.stringify({success: true, data: created}),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);

    await expect(store.classResourceAssignments.create(assignment)).resolves.toEqual(created);

    const body = JSON.parse(fetchMock.mock.calls[0][1]?.body as string);
    expect(body).toEqual({action: 'class-resource-assignment-create', data: {
      classId: assignment.classId,
      resourceId: assignment.resourceId,
    }});
    expect(body.data).not.toHaveProperty('organizationId');
    expect(body.data).not.toHaveProperty('assignedBy');
    expect(body.data).not.toHaveProperty('isActive');
    expect(body.data).not.toHaveProperty('createdAt');
  });

  it('maps only isActive=false updates to backend deactivation', async () => {
    const deactivated = {...assignment, isActive: false};
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      text: async () => JSON.stringify({success: true, data: deactivated}),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);

    await expect(store.classResourceAssignments.update(assignment.id, {isActive: false}))
      .resolves.toEqual(deactivated);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      action: 'class-resource-assignment-deactivate',
      data: {assignmentId: assignment.id},
    });
    await expect(store.classResourceAssignments.update(assignment.id, {isActive: true}))
      .rejects.toThrow('Only class resource assignment deactivation is supported.');
    await expect(store.classResourceAssignments.update(assignment.id, {
      isActive: false,
      resourceId: 'changed-resource',
    })).rejects.toThrow('Only class resource assignment deactivation is supported.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects physical deletion without contacting the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);

    await expect(store.classResourceAssignments.delete(assignment.id))
      .rejects.toThrow('Physical deletion');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces API errors and leaves other Supabase repositories on their existing path', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        text: async () => JSON.stringify({success: false, error: 'Permission denied.'}),
      })
      .mockResolvedValueOnce({
        ok: true,
        text: async () => JSON.stringify({success: true, data: []}),
      });
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);

    await expect(store.classResourceAssignments.getAll()).rejects.toThrow('Permission denied.');
    await expect(store.resources.getAll()).resolves.toEqual([]);
    expect(JSON.parse(fetchMock.mock.calls[0][1]?.body as string)).toEqual({
      action: 'class-resource-assignment-list',
    });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      action: 'list',
      entity: 'Kaynaklar',
    });
  });

  it('parses and caches class assignments in one scoped snapshot request', async () => {
    const scope: DataStoreScope = { role: 'TEACHER', userId: 'teacher-test', organizationId: 'org-test' };
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      text: async () => JSON.stringify({
        success: true,
        data: {
          scope,
          classResourceAssignments: [assignment],
          teacherClassRelations: [teacherClassRelation],
        },
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new SupabaseDataStore({} as LocalStorageDataStore);
    const snapshot = await store.getScopedSnapshot(scope);
    expect(snapshot.classResourceAssignments).toEqual([assignment]);
    expect(snapshot.teacherClassRelations).toEqual([teacherClassRelation]);
    snapshot.classResourceAssignments!.push(assignment);
    expect((await store.getScopedSnapshot(scope)).classResourceAssignments).toEqual([assignment]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects malformed class assignment entries in a scoped snapshot', async () => {
    const scope: DataStoreScope = { role: 'TEACHER', userId: 'teacher-test', organizationId: 'org-test' };
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      text: async () => JSON.stringify({ success: true, data: { scope, classResourceAssignments: [null] } }),
    })));
    const store = new SupabaseDataStore({} as LocalStorageDataStore);

    await expect(store.getScopedSnapshot(scope)).rejects.toThrow(
      'Supabase scoped snapshot returned an invalid class resource assignment.',
    );
  });
});
