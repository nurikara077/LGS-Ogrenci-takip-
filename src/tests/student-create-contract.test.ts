import {describe, expect, it} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';

const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');

describe('Supabase student creation client contract', () => {
  it('updates frontend state from the API result without Sheets profile or relation writes', () => {
    const start = appContext.indexOf('const addStudent = async');
    const end = appContext.indexOf('const addTeacher = async', start);
    const addStudent = appContext.slice(start, end);

    expect(addStudent).toContain('createRemoteStudent(');
    expect(addStudent).not.toContain('dataStore.studentProfiles.create(');
    expect(addStudent).not.toContain("persistScopedCreate('teacherStudentRelations'");
    expect(addStudent).toContain('setStudentProfiles((prev) => [...prev, newProfile])');
    expect(addStudent).toContain('setTeacherStudentRelations((prev) => [...prev, createdRelation])');
  });
});
