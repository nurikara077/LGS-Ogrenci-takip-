import {listEducationLevelAccess} from './educationLevelAccess.js';
import {beforeEach, describe, expect, it, vi} from 'vitest';

type Row = Record<string, unknown>;
const {tables, from, rpc, failingTable} = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  from: vi.fn(),
  rpc: vi.fn(),
  failingTable: {name: ''},
}));
vi.mock('./supabase.js', async importOriginal => {
  const actual = await importOriginal<typeof import('./supabase.js')>();
  return {...actual, getSupabaseServerClient: () => ({from, rpc})};
});

import {readEffectiveTeacherSchoolAccess, readTeacherSchoolAccess, summarizeTeacherSchoolAccess, isTeacherSchoolAccessPreviewEnabled} from './teacherSchoolAccess.js';

const M = 'MIDDLE_SCHOOL';
const H = 'HIGH_SCHOOL';

function configureQueryMock() {
  from.mockImplementation((table: string) => {
    let rows = [...(tables[table] ?? [])];
    const query = {
      then: (resolve: (result: unknown) => unknown) => resolve({data: rows, error: null}),
      select: vi.fn(() => query),
      eq: vi.fn((key: string, value: unknown) => {rows = rows.filter(item => item[key] === value); return query;}),
      in: vi.fn((key: string, values: unknown[]) => {rows = rows.filter(item => values.includes(item[key])); return query;}),
      is: vi.fn((key: string, value: unknown) => {rows = rows.filter(item => item[key] === value); return query;}),
      order: vi.fn((key: string) => {rows.sort((a,b) => String(a[key]).localeCompare(String(b[key]))); return query;}),
      range: vi.fn(async (start: number, end: number) => failingTable.name === table
        ? {data: null, error: {message: 'private diagnostic'}}
        : {data: rows.slice(start, end + 1), error: null}),
      maybeSingle: vi.fn(async () => ({data: rows.length === 1 ? rows[0] : null, error: null})),
    };
    return query;
  });
}
const org = 'org-test';
const account = (id: string, role: string, is_active = true, organization_id = org) =>
  ({id, role, is_active, organization_id});
const profile = (id: string, education_level: string, user_id = 'teacher-user', organization_id = org, is_active = true) =>
  ({id, education_level, user_id, organization_id, is_active});
const classroom = (id: string, grade_level: number, education_level: string, organization_id = org, is_active = true) =>
  ({id, grade_level, education_level, organization_id, is_active});
const subject = (id: string, education_level: string) =>
  ({id, education_level, organization_id: org, is_active: true});
const classAssignment = (id: string, teacher_id: string, class_id: string, subject_id: string, education_level: string, is_active = true, organization_id = org) =>
  ({id, teacher_id, class_id, subject_id, education_level, is_active, organization_id});
const directAssignment = (id: string, teacher_id: string, student_id: string, education_level: string, is_active = true) =>
  ({id, teacher_id, student_id, education_level, is_active, organization_id: org, relation_type: 'PRIVATE_TUTOR'});
const grant = (education_level: string, user_id = 'teacher-user', revoked_at: string | null = null, organization_id = org) =>
  ({education_level, user_id, revoked_at, organization_id});
const student = (id: string, user_id: string, class_id: string | null, education_level: string) =>
  ({id, user_id, class_id, education_level, organization_id: org, is_active: true});

beforeEach(() => {
  for (const key of Object.keys(tables)) delete tables[key];
  from.mockReset();
  rpc.mockReset();
  failingTable.name = '';
  tables.users = [account('teacher-user','TEACHER'), account('student-user','STUDENT'), account('other-user','TEACHER')];
  tables.teachers = [profile('teacher-m', M), profile('teacher-h', H), profile('other-profile', H, 'other-user')];
  tables.classes = [classroom('class-m',8,M), classroom('class-h',11,H), classroom('class-f',12,H,'org-foreign')];
  tables.subjects = [subject('subject-m',M),subject('subject-h',H)];
  tables.students = [student('student-h','student-user',null,H)];
  tables.teacher_class_relations = [];
  tables.teacher_student_relations = [];
  tables.user_education_level_access = [];
  configureQueryMock();
});

describe('school access readiness', () => {
  it('never enables portals from a grant alone', () => {
    expect(summarizeTeacherSchoolAccess([], [H], 0)).toEqual({
      assignedLevels: [], grantedLevels: [H], allowedLevels: [], defaultLevel: null, status: 'ACCESS_SYNC_REQUIRED',
    });
  });
  it('does not silently open a different level on incomplete synchronization', () => {
    expect(summarizeTeacherSchoolAccess([M,H], [M], 0)).toMatchObject({
      allowedLevels: [], defaultLevel: null, status: 'ACCESS_SYNC_REQUIRED',
    });
  });
  it('blocks an unclassified student assignment even if other levels match', () => {
    expect(summarizeTeacherSchoolAccess([M], [M], 1)).toMatchObject({
      allowedLevels: [], status: 'UNCLASSIFIED_STUDENTS',
    });
  });
  it('permits the production-independent staging context only', () => {
    const env = {
      VERCEL: '1', VERCEL_ENV: 'preview', VERCEL_TARGET_ENV: 'preview',
      VERCEL_PROJECT_ID: 'prj_AcaZNUogGu4WCmt7aP1fQDcXObpV',
      EXPECTED_SUPABASE_PROJECT_REF: 'fzzjcwphfrzzrxdqkyvr',
      SUPABASE_URL: 'https://fzzjcwphfrzzrxdqkyvr.supabase.co/',
      SUPABASE_SERVICE_ROLE_KEY: 'test-placeholder-not-a-real-key',
    };
    expect(isTeacherSchoolAccessPreviewEnabled(env)).toBe(true);
    for (const override of [
      {VERCEL_ENV: 'production', VERCEL_TARGET_ENV: 'production'},
      {VERCEL_PROJECT_ID: 'unexpected'},
      {SUPABASE_URL: 'https://hvejtiqncpupcmuudfgj.supabase.co/'},
      {EXPECTED_SUPABASE_PROJECT_REF: ''},
      {VERCEL: '0'},
    ]) expect(isTeacherSchoolAccessPreviewEnabled({...env, ...override})).toBe(false);
  });
});

describe('authenticated teacher access projection', () => {
  it('combines distinct active profiles under one account and defaults to middle school', async () => {
    tables.teacher_class_relations = [
      classAssignment('r1','teacher-m','class-m','subject-m',M),
      classAssignment('r2','teacher-h','class-h','subject-h',H),
    ];
    tables.user_education_level_access = [grant(H),grant(M)];
    expect(await readTeacherSchoolAccess('teacher-user')).toEqual({
      assignedLevels: [M,H], grantedLevels: [M,H], allowedLevels: [M,H], defaultLevel: M, status: 'READY',
    });
  });
  it('opens only high school for an assigned high school class, including an empty class', async () => {
    tables.teacher_class_relations = [classAssignment('r2','teacher-h','class-h','subject-h',H)];
    tables.user_education_level_access = [grant(H)];
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({allowedLevels: [H], defaultLevel: H});
  });
  it('opens high school from an active classless private student', async () => {
    tables.teacher_student_relations = [directAssignment('p1','teacher-h','student-h',H)];
    tables.user_education_level_access = [grant(H)];
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({allowedLevels: [H], defaultLevel: H});
  });
  it('does not grant the level of an inactive student account', async () => {
    tables.users = tables.users.map(item => item.id === 'student-user' ? {...item,is_active:false} : item);
    tables.teacher_student_relations = [directAssignment('p1','teacher-h','student-h',H)];
    tables.user_education_level_access = [grant(H)];
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({assignedLevels: [], allowedLevels: [], status: 'ACCESS_SYNC_REQUIRED'});
  });
  it('ignores another teacher, organization, inactive assignment and wrong-level profile', async () => {
    tables.teacher_class_relations = [
      classAssignment('r1','other-profile','class-h','subject-h',H),
      classAssignment('r2','teacher-h','class-h','subject-h',H,false),
      classAssignment('r3','teacher-h','class-f','subject-h',H,true,'org-foreign'),
      classAssignment('r4','teacher-m','class-h','subject-h',H),
    ];
    tables.user_education_level_access = [grant(H,'other-user'),grant(H,'teacher-user','2026-12-16'),grant(H,'teacher-user',null,'other-org')];
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({assignedLevels: [], grantedLevels: [], status: 'NO_ASSIGNMENTS'});
  });
  it('rechecks assignments and access after revocation', async () => {
    tables.teacher_class_relations = [classAssignment('r1','teacher-m','class-m','subject-m',M)];
    tables.user_education_level_access = [grant(M)];
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({allowedLevels: [M]});
    tables.teacher_class_relations[0].is_active = false;
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({allowedLevels: [], status: 'ACCESS_SYNC_REQUIRED'});
  });
  it('rejects students, missing accounts and inactive teachers', async () => {
    await expect(readTeacherSchoolAccess('student-user')).rejects.toThrow('Teacher account required');
    await expect(readTeacherSchoolAccess('missing-user')).rejects.toThrow('was not found');
    tables.users[0].is_active = false;
    await expect(readTeacherSchoolAccess('teacher-user')).rejects.toThrow('inactive');
  });
  it('handles more than one page of class relations', async () => {
    tables.teacher_class_relations = [
      ...Array.from({length: 101}, (_,index) => classAssignment('a'+String(index).padStart(3,'0'),'teacher-m','class-m','subject-m',M)),
      classAssignment('z','teacher-h','class-h','subject-h',H),
    ];
    tables.user_education_level_access = [grant(M),grant(H)];
    expect(await readTeacherSchoolAccess('teacher-user')).toMatchObject({allowedLevels: [M,H], defaultLevel:M});
  });
  it('fails closed on database errors or malformed explicit levels', async () => {
    failingTable.name = 'teacher_class_relations';
    await expect(readTeacherSchoolAccess('teacher-user')).rejects.toThrow('School scope read failed');
    failingTable.name = '';
    tables.teachers[0].education_level = null;
    await expect(readTeacherSchoolAccess('teacher-user')).rejects.toThrow('Invalid education level');
  });
});

describe('effective access RPC', () => {
  const payload = (levels: string[]) => ({
    assignedLevels: levels, grantedLevels: levels, allowedLevels: levels,
    defaultLevel: levels[0] ?? null, status: levels.length ? 'READY' : 'NO_ASSIGNMENTS',
  });
  it.each([{levels:[M]}, {levels:[H]}, {levels:[M,H]}, {levels:[]}])('returns validated assignment-derived levels $levels', async ({levels}) => {
    rpc.mockResolvedValue({data: payload(levels), error: null});
    expect(await readEffectiveTeacherSchoolAccess('teacher-user')).toEqual(payload(levels));
    expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_school_access', {p_org: org,p_actor:'teacher-user'});
  });
  it('rejects a student without invoking the RPC', async () => {
    await expect(readEffectiveTeacherSchoolAccess('student-user')).rejects.toThrow();
    expect(rpc).not.toHaveBeenCalled();
  });
  it('rejects inconsistent, unknown, or stale level data', async () => {
    for (const data of [
      {...payload([H]), defaultLevel: M},
      {...payload([H]), allowedLevels: [M,H]},
      payload([H,M]), payload([M,M]), payload(['UNKNOWN']),
      {...payload([M]), grantedLevels: [H]},
      {...payload([]), status:'READY'}, null,
    ]) {
      rpc.mockResolvedValue({data, error:null});
      await expect(readEffectiveTeacherSchoolAccess('teacher-user')).rejects.toThrow();
    }
  });
  it('fails closed on RPC errors', async () => {
    rpc.mockResolvedValue({data: payload([H]), error:{message:'private'}});
    await expect(readEffectiveTeacherSchoolAccess('teacher-user')).rejects.toThrow('School scope read failed.');
  });
});

describe('portal profile selection', () => {
  const actor = {id:'student-user', organizationId:org, role:'STUDENT', isActive:true} as const;
  it('requires one active profile and matching unrevoked grant per school', async () => {
    tables.user_education_level_access = [grant(M,actor.id),grant(H,actor.id)];
    tables.students.push(profile('foreign', M, actor.id, 'foreign'),profile('inactive', M, actor.id,org,false));
    expect(await listEducationLevelAccess(actor)).toEqual([H]);
    tables.students.push(profile('middle', M, actor.id));
    expect(await listEducationLevelAccess(actor)).toEqual([H,M]);
    tables.user_education_level_access[1].revoked_at='2026-12-01';
    expect(await listEducationLevelAccess(actor)).toEqual([M]);
    tables.students.push(profile('duplicate', M, actor.id));
    expect(await listEducationLevelAccess(actor)).toEqual([]);
  });
  it('ignores historical teacher grants when assignments change', async () => {
    tables.user_education_level_access = [grant(H)];
    rpc.mockResolvedValue({data:{assignedLevels:[M],grantedLevels:[M],allowedLevels:[M],defaultLevel:M,status:'READY'},error:null});
    expect(await listEducationLevelAccess({...actor,id:'teacher-user',role:'TEACHER'})).toEqual([M]);
  });
});
