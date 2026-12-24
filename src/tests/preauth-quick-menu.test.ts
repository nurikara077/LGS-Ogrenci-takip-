import {afterEach, describe, expect, it, vi} from 'vitest';
import {getQuickMenuStudents} from '../utils/quickMenu';
import {clearLegacyPreAuthDirectory} from '../utils/preAuthQuickMenu';
import type {User} from '../types';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const freshDirectory = {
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

afterEach(() => vi.unstubAllGlobals());

describe('retired pre-auth account list', () => {
  it('removes only the legacy list before startup, even if corrupt', () => {
    const key = 'ogrenci_takip_state_v3_preAuthQuickMenu_v1:kurum-1';
    const values = new Map([[key, '{'], ['session', 'keep'], ['scoped-cache', 'keep']]);
    vi.stubGlobal('localStorage', {removeItem: (k: string) => values.delete(k)});
    clearLegacyPreAuthDirectory();
    clearLegacyPreAuthDirectory();
    expect([...values.keys()]).toEqual(['session', 'scoped-cache']);
  });

  it('does not block login when storage is disabled', () => {
    vi.stubGlobal('localStorage', {removeItem() { throw new Error('Storage disabled'); }});
    expect(clearLegacyPreAuthDirectory).not.toThrow();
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
    expect(`${loginSource}\n${directorySource}`).not.toMatch(/quick-menu-directory|createClient|SUPABASE_URL|\.from\(['"]users['"]\)/);
  });
});
