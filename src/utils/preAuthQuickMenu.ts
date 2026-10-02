import type {Class, StudentProfile, User} from '../types';
import {CANONICAL_ORGANIZATION_ID} from './organizationUtils';

export type PreAuthQuickMenuUser = Pick<User, 'id' | 'email' | 'fullName' | 'role' | 'isActive' | 'mustChangePassword'> & {
  role: 'TEACHER' | 'STUDENT';
  isActive: true;
  mustChangePassword: boolean;
};

export type PreAuthQuickMenuDirectory = {
  teachers: PreAuthQuickMenuUser[];
  students: PreAuthQuickMenuUser[];
  studentProfiles: Array<Pick<StudentProfile, 'id' | 'userId' | 'classId' | 'studentNumber'>>;
  classes: Array<Pick<Class, 'id' | 'name'>>;
};

export type QuickMenuData = {
  users: User[];
  studentProfiles: Array<Pick<StudentProfile, 'id' | 'userId' | 'classId' | 'studentNumber'>>;
  classes: Array<Pick<Class, 'id' | 'name'>>;
};

const PREAUTH_QUICK_MENU_STORAGE_KEY = `ogrenci_takip_state_v3_preAuthQuickMenu_v1:${CANONICAL_ORGANIZATION_ID}`;
const PREAUTH_QUICK_MENU_REQUEST_TIMEOUT_MS = 10_000;
let preAuthDirectoryRequest: Promise<PreAuthQuickMenuDirectory> | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseQuickMenuUser(value: unknown, expectedRole: 'TEACHER' | 'STUDENT'): PreAuthQuickMenuUser | undefined {
  if (!isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.email !== 'string'
    || typeof value.fullName !== 'string'
    || value.role !== expectedRole
    || value.isActive !== true
    || typeof value.mustChangePassword !== 'boolean') return undefined;
  return {
    id: value.id,
    email: value.email,
    fullName: value.fullName,
    role: expectedRole,
    isActive: true,
    mustChangePassword: value.mustChangePassword,
  };
}

export function parsePreAuthQuickMenuDirectory(value: unknown): PreAuthQuickMenuDirectory | undefined {
  if (!isRecord(value)
    || !Array.isArray(value.teachers)
    || !Array.isArray(value.students)
    || !Array.isArray(value.studentProfiles)
    || !Array.isArray(value.classes)) return undefined;

  const teachers = value.teachers.map((user) => parseQuickMenuUser(user, 'TEACHER'));
  const students = value.students.map((user) => parseQuickMenuUser(user, 'STUDENT'));
  const studentProfiles = value.studentProfiles.flatMap((profile) => {
    if (!isRecord(profile)
      || typeof profile.id !== 'string'
      || typeof profile.userId !== 'string'
      || typeof profile.classId !== 'string'
      || (profile.studentNumber != null && typeof profile.studentNumber !== 'string')) return [];
    return [{
      id: profile.id,
      userId: profile.userId,
      classId: profile.classId,
      ...(typeof profile.studentNumber === 'string' ? {studentNumber: profile.studentNumber} : {}),
    }];
  });
  const classes = value.classes.flatMap((studentClass) => {
    if (!isRecord(studentClass)
      || typeof studentClass.id !== 'string'
      || typeof studentClass.name !== 'string') return [];
    return [{id: studentClass.id, name: studentClass.name}];
  });
  if (teachers.some((user) => !user)
    || students.some((user) => !user)
    || studentProfiles.length !== value.studentProfiles.length
    || classes.length !== value.classes.length) return undefined;
  return {
    teachers: teachers.filter((user): user is PreAuthQuickMenuUser => user !== undefined),
    students: students.filter((user): user is PreAuthQuickMenuUser => user !== undefined),
    studentProfiles,
    classes,
  };
}

export function readStoredPreAuthQuickMenuDirectory(): PreAuthQuickMenuDirectory | undefined {
  try {
    const raw = localStorage.getItem(PREAUTH_QUICK_MENU_STORAGE_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed) || parsed.version !== 1) return undefined;
    return parsePreAuthQuickMenuDirectory(parsed.data);
  } catch {
    return undefined;
  }
}

export function storePreAuthQuickMenuDirectory(directory: PreAuthQuickMenuDirectory): void {
  try {
    localStorage.setItem(PREAUTH_QUICK_MENU_STORAGE_KEY, JSON.stringify({version: 1, data: directory}));
  } catch {
    // Storage quota must not make authentication or the refreshed directory unavailable.
  }
}

export function refreshPreAuthQuickMenuDirectory(): Promise<PreAuthQuickMenuDirectory> {
  if (preAuthDirectoryRequest) return preAuthDirectoryRequest;
  preAuthDirectoryRequest = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), PREAUTH_QUICK_MENU_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({action: 'quick-menu-directory'}),
        signal: controller.signal,
      });
      const payload = await response.json() as {success?: unknown; data?: unknown; error?: unknown};
      const directory = payload.success === true ? parsePreAuthQuickMenuDirectory(payload.data) : undefined;
      if (!response.ok || !directory) {
        const message = typeof payload.error === 'string' ? payload.error : 'Giriş kullanıcı listesi şu anda alınamıyor.';
        throw new Error(message);
      }
      storePreAuthQuickMenuDirectory(directory);
      return directory;
    } finally {
      clearTimeout(timeout);
    }
  })().finally(() => {
    preAuthDirectoryRequest = undefined;
  });
  return preAuthDirectoryRequest;
}

export function mergePreAuthQuickMenuDirectory(
  users: User[],
  studentProfiles: StudentProfile[],
  classes: Class[],
  directory?: PreAuthQuickMenuDirectory,
): QuickMenuData {
  if (!directory) return {users, studentProfiles, classes};
  const administrators = users.filter((user) => user.role === 'INSTITUTE_ADMIN' && user.isActive !== false);
  const toUser = (user: PreAuthQuickMenuUser): User => ({
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    isActive: true,
    mustChangePassword: user.mustChangePassword,
    createdAt: '',
  });
  return {
    users: [
      ...administrators,
      ...directory.teachers.map(toUser),
      ...directory.students.map(toUser),
    ],
    studentProfiles: directory.studentProfiles,
    classes: directory.classes,
  };
}
