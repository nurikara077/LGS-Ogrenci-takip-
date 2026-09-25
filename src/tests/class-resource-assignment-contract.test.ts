import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ClassResourceAssignment } from '../types';
import type { DataStoreScope } from '../repositories/interfaces/IRepository';
import { GoogleSheetsDataStore } from '../repositories/google/GoogleSheetsDataStore';
import { LocalStorageDataStore } from '../repositories/local/LocalStorageDataStore';

const assignment: ClassResourceAssignment = {
  id: 'cra-test', organizationId: 'org-test', classId: 'class-test',
  resourceId: 'resource-test', assignedBy: null, isActive: true,
  assignedAt: '2026-09-26T00:00:00Z', createdAt: '2026-09-26T00:00:00Z',
  updatedAt: '2026-09-26T00:00:00Z',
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

  it('returns empty Sheets reads and rejects all writes without network or local fallback', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    // An empty fallback also proves these operations do not access local data.
    const store = new GoogleSheetsDataStore({} as LocalStorageDataStore);
    const repository = store.classResourceAssignments;
    await expect(repository.getAll()).resolves.toEqual([]);
    await expect(repository.getAll(() => true)).resolves.toEqual([]);
    await expect(repository.getById(assignment.id)).resolves.toBeNull();
    await expect(repository.create(assignment)).rejects.toThrow('not supported');
    await expect(repository.update(assignment.id, { isActive: false })).rejects.toThrow('not supported');
    await expect(repository.delete(assignment.id)).rejects.toThrow('not supported');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('accepts old scoped snapshots and caches an isolated empty class collection', async () => {
    const scope: DataStoreScope = { role: 'TEACHER', userId: 'teacher-test', organizationId: 'org-test' };
    const fetchMock = vi.fn(async () => ({
      ok: true,
      text: async () => JSON.stringify({ success: true, data: { scope } }),
    }));
    vi.stubGlobal('fetch', fetchMock);
    const store = new GoogleSheetsDataStore({} as LocalStorageDataStore);
    const snapshot = await store.getScopedSnapshot(scope);
    expect(snapshot.classResourceAssignments).toEqual([]);
    snapshot.classResourceAssignments!.push(assignment);
    expect((await store.getScopedSnapshot(scope)).classResourceAssignments).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
