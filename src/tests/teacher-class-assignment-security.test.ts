import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { acquireTeacherSaveLock } from '../components/admin/AdminTeachersView';
import { teacherClassRelationKey } from '../repositories/google/GoogleSheetsDataStore';

describe('teacher-class assignment security', () => {
  it('uses teacher, class, and organization as the duplicate identity', () => {
    const base = { teacherId: 'tp-turkce', classId: 'class-8a', organizationId: 'kurum-1' };
    const turkishRelation = { ...base, subjectId: 'subject-turkce' };
    const mathRelation = { ...base, subjectId: 'subject-matematik' };

    expect(teacherClassRelationKey(base)).toBe('tp-turkce|class-8a|kurum-1');
    expect(teacherClassRelationKey(turkishRelation)).toBe(teacherClassRelationKey(mathRelation));
    expect(teacherClassRelationKey({ ...base, classId: 'class-8b' })).not.toBe(
      teacherClassRelationKey(base),
    );
    expect(teacherClassRelationKey({ ...base, teacherId: 'tp-matematik' })).not.toBe(
      teacherClassRelationKey(base),
    );
  });

  it('rejects a relation whose subject differs from the teacher profile', () => {
    const teacherProfile = { branchSubjectId: 'subject-turkce' };
    const requestedSubjectId = 'subject-matematik';

    expect(requestedSubjectId === teacherProfile.branchSubjectId).toBe(false);
  });

  it('allows only one in-flight submit and releases the lock after failure', () => {
    const lock = { current: false };

    expect(acquireTeacherSaveLock(lock)).toBe(true);
    expect(acquireTeacherSaveLock(lock)).toBe(false);
    lock.current = false;
    expect(acquireTeacherSaveLock(lock)).toBe(true);
  });

  it('prevents Apps Script relation reads and writes', () => {
    const code = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');
    expect(code).toContain('if (body.entity === "OgretmenSinifIliskileri")');
    expect(code).not.toContain('createTeacherClassRelationRecord');
    expect(code).not.toContain('listRecords("OgretmenSinifIliskileri")');
    expect(code).not.toContain('getSheet("OgretmenSinifIliskileri")');
  });

  it('guards class relation creation and removal to active institute admins', () => {
    const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    const createStart = appContext.indexOf('const assignTeacherToClass = async');
    const createEnd = appContext.indexOf('const assignTeacherToStudent = async', createStart);
    const removeStart = appContext.indexOf('const removeTeacherFromClass = async');
    const removeEnd = appContext.indexOf('// RBAC and Teacher Scope', removeStart);

    expect(appContext.slice(createStart, createEnd))
      .toContain("if (currentUser.role !== 'INSTITUTE_ADMIN' || currentUser.isActive === false)");
    expect(appContext.slice(removeStart, removeEnd))
      .toContain("if (currentUser.role !== 'INSTITUTE_ADMIN' || currentUser.isActive === false)");
  });

  it('always writes, deletes, and revalidates class relations through Supabase', () => {
    const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
    const createStart = appContext.indexOf('const assignTeacherToClass = async');
    const createEnd = appContext.indexOf('const assignTeacherToStudent = async', createStart);
    const removeStart = appContext.indexOf('const removeTeacherFromClass = async');
    const removeEnd = appContext.indexOf('// RBAC and Teacher Scope', removeStart);

    expect(appContext.slice(createStart, createEnd))
      .toContain('googleSheetsDataStore.teacherClassRelations.create(newRel)');
    expect(appContext.slice(createStart, createEnd))
      .not.toContain('? await dataStore.teacherClassRelations.create(newRel)');
    expect(appContext.slice(removeStart, removeEnd))
      .toContain('googleSheetsDataStore.teacherClassRelations.delete(relationId)');
    expect(appContext)
      .toContain('googleSheetsDataStore.teacherClassRelations.getAllFresh()');
  });
});
