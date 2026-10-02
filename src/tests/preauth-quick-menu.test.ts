import {afterEach, describe, expect, it, vi} from 'vitest';
import {getQuickMenuStudents} from '../utils/quickMenu';
import {
  mergePreAuthQuickMenuDirectory,
  readStoredPreAuthQuickMenuDirectory,
  refreshPreAuthQuickMenuDirectory,
  storePreAuthQuickMenuDirectory,
  type PreAuthQuickMenuDirectory,
} from '../utils/preAuthQuickMenu';
import type {User} from '../types';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const admin: User = {
  id: 'admin-1',
  email: 'admin@example.test',
  fullName: 'Admin',
  role: 'INSTITUTE_ADMIN',
  isActive: true,
  createdAt: '',
};

const emptyDirectory: PreAuthQuickMenuDirectory = {
  teachers: [],
  students: [],
  studentProfiles: [],
  classes: [],
};

const freshDirectory: PreAuthQuickMenuDirectory = {
  teachers: [{
    id: 'teacher-1',
    email: 'teacher@example.test',
    fullName: 'Teacher One',
    role: 'TEACHER',
    isActive: true,
    mustChangePassword: true,
  }],
  students: [{
    id: 'student-1',
    email: 'student@example.test',
    fullName: 'Student One',
    role: 'STUDENT',
    isActive: true,
    mustChangePassword: true,
  }],
  studentProfiles: [{id: 'profile-1', userId: 'student-1', classId: 'class-1', studentNumber: '17'}],
  classes: [{id: 'class-1', name: '8-A'}],
};

function setStorage(): Map<string, string> {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  });
  return storage;
}

function response(data: unknown, ok = true) {
  return {ok, json: async () => ({success: ok, data})};
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('pre-auth Quick Menu directory', () => {
  it('loads the live directory when no bootstrap cache exists and supplies non-empty counts', async () => {
    setStorage();
    const fetchMock = vi.fn(async () => response(freshDirectory));
    vi.stubGlobal('fetch', fetchMock);

    expect(readStoredPreAuthQuickMenuDirectory()).toBeUndefined();
    const [refreshed, sameRequest] = await Promise.all([
      refreshPreAuthQuickMenuDirectory(),
      refreshPreAuthQuickMenuDirectory(),
    ]);
    const displayed = mergePreAuthQuickMenuDirectory([admin], [], [], refreshed);

    expect(sameRequest).toEqual(refreshed);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(displayed.users.filter((user) => user.role === 'TEACHER')).toHaveLength(1);
    expect(getQuickMenuStudents(displayed.users, displayed.studentProfiles, displayed.classes)).toHaveLength(1);
    expect(readStoredPreAuthQuickMenuDirectory()).toEqual(freshDirectory);
  });

  it('uses cached data immediately and replaces it after a successful server refresh', async () => {
    setStorage();
    const cachedDirectory = {...freshDirectory, teachers: []};
    storePreAuthQuickMenuDirectory(cachedDirectory);
    vi.stubGlobal('fetch', vi.fn(async () => response(freshDirectory)));
    const immediate = readStoredPreAuthQuickMenuDirectory();
    expect(immediate).toEqual(cachedDirectory);
    expect(mergePreAuthQuickMenuDirectory([admin], [], [], immediate).users.filter((user) => user.role === 'TEACHER')).toHaveLength(0);

    const refreshed = await refreshPreAuthQuickMenuDirectory();
    expect(refreshed.teachers).toHaveLength(1);
    expect(readStoredPreAuthQuickMenuDirectory()).toEqual(freshDirectory);
  });

  it('keeps the existing cache intact when the pre-auth request fails', async () => {
    setStorage();
    storePreAuthQuickMenuDirectory(freshDirectory);
    vi.stubGlobal('fetch', vi.fn(async () => response(undefined, false)));
    const beforeFailure = readStoredPreAuthQuickMenuDirectory();

    await expect(refreshPreAuthQuickMenuDirectory()).rejects.toThrow();
    expect(readStoredPreAuthQuickMenuDirectory()).toEqual(beforeFailure);
  });

  it('replaces the existing cache with a valid empty server directory', async () => {
    setStorage();
    storePreAuthQuickMenuDirectory(freshDirectory);
    vi.stubGlobal('fetch', vi.fn(async () => response(emptyDirectory)));

    const refreshed = await refreshPreAuthQuickMenuDirectory();

    expect(refreshed).toEqual(emptyDirectory);
    expect(readStoredPreAuthQuickMenuDirectory()).toEqual(emptyDirectory);
  });

  it('preserves the existing cache when the request times out', async () => {
    vi.useFakeTimers();
    setStorage();
    storePreAuthQuickMenuDirectory(freshDirectory);
    vi.stubGlobal('fetch', vi.fn((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })));

    const request = refreshPreAuthQuickMenuDirectory();
    const timeoutAssertion = expect(request).rejects.toMatchObject({name: 'AbortError'});
    await vi.advanceTimersByTimeAsync(10_000);

    await timeoutAssertion;
    expect(readStoredPreAuthQuickMenuDirectory()).toEqual(freshDirectory);
  });

  it('releases the in-flight request after timeout so a later refresh can succeed', async () => {
    vi.useFakeTimers();
    setStorage();
    const fetchMock = vi.fn()
      .mockImplementationOnce((_url: string, options: RequestInit) => new Promise((_resolve, reject) => {
        options.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      }))
      .mockImplementationOnce(async () => response(freshDirectory));
    vi.stubGlobal('fetch', fetchMock);

    const timedOutRequest = refreshPreAuthQuickMenuDirectory();
    const timeoutAssertion = expect(timedOutRequest).rejects.toMatchObject({name: 'AbortError'});
    await vi.advanceTimersByTimeAsync(10_000);
    await timeoutAssertion;

    await expect(refreshPreAuthQuickMenuDirectory()).resolves.toEqual(freshDirectory);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(readStoredPreAuthQuickMenuDirectory()).toEqual(freshDirectory);
  });

  it('preserves class membership and private-tutor student filtering', () => {
    const privateStudent = {...freshDirectory.students[0], id: 'private-student'};
    const users = [...freshDirectory.teachers, ...freshDirectory.students, privateStudent].map((user) => ({
      ...user,
      createdAt: '',
    })) as User[];
    const students = getQuickMenuStudents(
      users,
      [
        ...freshDirectory.studentProfiles,
        {id: 'private-profile', userId: privateStudent.id, classId: 'class-1'},
        {id: 'independent-profile', userId: 'independent', classId: undefined},
      ],
      freshDirectory.classes,
      [{id: 'private-relation', teacherId: 'teacher-1', studentId: 'private-profile', relationType: 'PRIVATE_TUTOR', isActive: true}],
    );

    expect(students.map((user) => user.id)).toEqual(['student-1']);
  });

  it('does not include direct browser-side Supabase access in the login directory client', () => {
    const loginSource = readFileSync(resolve(process.cwd(), 'src/components/auth/LoginView.tsx'), 'utf8');
    const directorySource = readFileSync(resolve(process.cwd(), 'src/utils/preAuthQuickMenu.ts'), 'utf8');
    expect(`${loginSource}\n${directorySource}`).not.toMatch(/createClient|SUPABASE_URL|\.from\(['"]users['"]\)/);
  });
});
