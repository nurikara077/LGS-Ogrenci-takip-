import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const code = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');
const context = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const repository = readFileSync(resolve(process.cwd(), 'src/repositories/google/GoogleSheetsDataStore.ts'), 'utf8');
const localRepository = readFileSync(resolve(process.cwd(), 'src/repositories/local/LocalStorageDomainRepositories.ts'), 'utf8');

describe('student resource batch assignment contract', () => {
  it('uses one batch API action for single and multi-student assignment', () => {
    expect(repository).toContain("action: 'student-resource-batch-create'");
    expect(context).toContain('dataStore.studentResources.createBatch(');
    expect(context).toContain('Array.from(new Set(studentIds))');
    expect(context).not.toContain('for (const sId of studentIds)');
  });

  it('reads assignments once, skips active duplicates, and appends in one batch', () => {
    const batchStart = code.indexOf('function createStudentResourceBatch(');
    const batchEnd = code.indexOf('\nfunction doPost', batchStart);
    const batch = code.slice(batchStart, batchEnd);
    expect(batch).toContain('LockService.getScriptLock()');
    expect(batch.match(/listRecords\("OgrenciKaynakAtamalari"\)/g)).toHaveLength(1);
    expect(batch).toContain('row.status === "ACTIVE"');
    expect(batch).toContain('setValues(rows)');
    expect(batch).toContain('createdStudentIds');
    expect(batch).toContain('skippedStudentIds');
    expect(batch).toContain('skippedAssignments');
    expect(batch).toContain('createdCount');
    expect(batch).toContain('skippedCount');
  });

  it('keeps authorization, organization isolation, and resource scope checks server-side', () => {
    const batchStart = code.indexOf('function createStudentResourceBatch(');
    const batchEnd = code.indexOf('\nfunction doPost', batchStart);
    const batch = code.slice(batchStart, batchEnd);
    expect(batch).toContain('actor.role !== "TEACHER" && actor.role !== "INSTITUTE_ADMIN"');
    expect(batch).toContain('organizationId !== resourceOrganizationId');
    expect(batch).toContain('teacherProfile');
    expect(batch).toContain('resource.subjectId');
    expect(batch).toContain('studentProfileIds.has(studentId)');
    expect(batch).toContain('row.organizationId || row.institutionId || row.kurumId || "kurum-1"');
    expect(batch).toContain('organizationOf(teacherProfile) !== organizationId');
    expect(batch).toContain('organizationOf(row) === organizationId');
    expect(batch).toContain('organizationOf(profile) === organizationId');
    expect(batch).toContain('organizationOf(resource)');
    expect(batch).toContain('organizationOf(actor)');
    expect(batch).not.toContain('Bu kaynağı öğrencilere atama yetkiniz bulunmamaktadır.');
  });

  it('does not require legacy teacher-resource assignments for branch-matching resources', () => {
    const authStart = code.indexOf('if (entity === "OgrenciKaynakAtamalari")');
    const authEnd = code.indexOf('return row;', authStart);
    const authorization = code.slice(authStart, authEnd);
    expect(authorization).toContain('branchSubjectId');
    expect(authorization).toContain('resource');
    expect(authorization).not.toContain('OgretmenKaynakAtamalari');
    expect(context).toContain('canTeacherAccessStudent(currentUser.id, studentId)');
    expect(context).not.toContain('hasExplicitAssignments');
  });

  it('omits the fake teacher fallback and makes the server own assignment identity', () => {
    expect(context).not.toContain("'tp-ahmet'");
    const batchStart = code.indexOf('if (action === "student-resource-batch-create")');
    const batchEnd = code.indexOf('\n  if (["create", "update", "delete"].indexOf(action)', batchStart);
    const batch = code.slice(batchStart, batchEnd);
    expect(batch).toContain('assignment.assignedByTeacherId = auth.teacherIds[0]');
    expect(batch).toContain('delete assignment.assignedByTeacherId');
    expect(batch).toContain('{organizationId: auth.organizationId}');
  });

  it('keeps student resources assignment-only and removes the global fallback', () => {
    const studentView = readFileSync(
      resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'),
      'utf8'
    );
    expect(studentView).toContain("sr.studentId === currentStudent.id");
    expect(studentView).toContain("sr.status === 'ACTIVE'");
    expect(studentView).toContain('assignedResources');
    expect(studentView).not.toContain('institutionResources[0]');
    expect(studentView).not.toContain('institutionResources.map');
    expect(studentView).toContain('Henüz atanmış kaynak bulunmamaktadır.');
  });

  it('does not create topics or tasks as part of assignment', () => {
    const batchStart = code.indexOf('function createStudentResourceBatch(');
    const batchEnd = code.indexOf('\nfunction doPost', batchStart);
    const batch = code.slice(batchStart, batchEnd);
    expect(batch).not.toContain('KaynakKonulari');
    expect(batch).not.toContain('Gorevler');
    expect(context).toContain('resourceId,');
    expect(context).toContain('assignedStartPage');
    expect(context).toContain('assignedEndPage');
    expect(context).toContain('result.skippedAssignments[0]');
    expect(context).not.toContain('await dataStore.studentResources.getByStudentAndResource(studentId, resourceId)');
    expect(context).toContain('returnedAssignments');
  });

  it('deduplicates student IDs in the local provider as well', () => {
    expect(localRepository).toContain('const uniqueStudentIds = Array.from(new Set(studentIds));');
    expect(localRepository).toContain('createdAssignments');
  });
});
