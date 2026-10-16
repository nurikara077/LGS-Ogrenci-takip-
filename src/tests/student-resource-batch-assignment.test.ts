import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const context = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const repository = readFileSync(resolve(process.cwd(), 'src/repositories/supabase/SupabaseDataStore.ts'), 'utf8');
const assignmentPolicy = readFileSync(resolve(process.cwd(), 'src/utils/resourceAssignmentPolicy.ts'), 'utf8');
const api = readFileSync(resolve(process.cwd(), 'api/data.ts'), 'utf8');
const supabaseRepository = readFileSync(resolve(process.cwd(), 'api/_lib/studentResourceAssignments.ts'), 'utf8');

describe('student resource batch assignment contract', () => {
  it('uses one authenticated Supabase batch action for single and multi-student assignment', () => {
    expect(repository).toContain("action: 'student-resource-batch-create'");
    expect(repository).not.toContain("entity: 'OgrenciKaynakAtamalari'");
    expect(context).toContain('dataStore.studentResources.createBatch(');
    expect(context).toContain('Array.from(new Set(studentIds))');
    expect(context).not.toContain('for (const sId of studentIds)');
    expect(api).toContain('createStudentResourceBatch(actorId');
  });

  it('lets Supabase decide whether a single-student assignment is a duplicate', () => {
    const singleAssignmentStart = context.indexOf('const assignResourceToStudentInternal =');
    const nextFunctionStart = context.indexOf('const assignResourceToStudent =', singleAssignmentStart);
    const singleAssignment = context.slice(singleAssignmentStart, nextFunctionStart);

    expect(singleAssignment).not.toContain('localExistingAssignment');
    expect(singleAssignment).toContain('result.skippedAssignments[0]');
  });

  it('validates tenant-owned students and resources and persists assignments in Supabase', () => {
    expect(supabaseRepository).toContain(".from('students')");
    expect(supabaseRepository).toContain(".select('id,organization_id,user_id,is_active,class_id')");
    expect(supabaseRepository).toContain(".in('id', studentIds)");
    expect(supabaseRepository).toContain(".from('users')");
    expect(supabaseRepository).toContain(".eq('organization_id', actor.organizationId)");
    expect(supabaseRepository).toContain(".from('resources')");
    expect(supabaseRepository).toContain(".from('student_resource_assignments')");
    expect(supabaseRepository).toContain(".insert(rows)");
    expect(supabaseRepository).toContain(".eq('is_active', true)");
    expect(supabaseRepository).toContain('isUniqueViolation(error)');
  });

  it('persists personal fields while server-owning tenant, actor and active status', () => {
    for (const field of [
      'assigned_start_page', 'assigned_end_page', 'target_date',
      'daily_question_target', 'description', 'status', 'is_active',
    ]) {
      expect(supabaseRepository).toContain(field);
    }
    expect(supabaseRepository).toContain('organization_id: actor.organizationId');
    expect(supabaseRepository).toContain('assigned_by: actor.id');
    expect(supabaseRepository).toContain("status: 'ACTIVE'");
  });

  it('routes creation away from the retired transport entity writer', () => {
    expect(repository).toContain("action: 'student-resource-batch-create'");
    expect(repository).not.toContain("entity: 'OgrenciKaynakAtamalari'");
    expect(api).toContain("STUDENT_RESOURCE_ASSIGNMENT_ACTIONS.has(specialAction)");
    expect(assignmentPolicy).toContain("actor.role !== 'INSTITUTE_ADMIN'");
    expect(context).toContain('assertResourceAssignmentAdmin(currentUser)');
  });

  it('keeps student resources assignment-only and removes the global fallback', () => {
    const studentView = readFileSync(
      resolve(process.cwd(), 'src/components/student/StudentResourcesView.tsx'),
      'utf8'
    );
    expect(studentView).toContain('studentAssignedBooks(studentResources, resources, studentId)');
    expect(studentView).toContain('assignedStudentBookIds(studentResources, classResourceAssignments, resources, studentId, currentStudent?.classId)');
    expect(studentView).toContain('task.studentId === studentId && !task.isDeleted');
    expect(studentView).toContain('const assignedResources = resources.filter(book => visibleIds.has(book.id)');
    expect(studentView).toContain('assignedResources');
    expect(studentView).not.toContain('institutionResources[0]');
    expect(studentView).not.toContain('institutionResources.map');
    expect(studentView).toContain('Henüz atanmış kaynak bulunmamaktadır.');
  });

  it('does not create topics or tasks as part of assignment', () => {
    expect(supabaseRepository).toMatch(/\.from\('resource_topics'\)\s*\.select\('start_page,end_page'\)/);
    expect(supabaseRepository).not.toMatch(/\.from\('(resource_topics|daily_tasks)'\)\s*\.\s*(insert|update|upsert|delete)\s*\(/);
    expect(context).toContain('resourceId,');
    expect(context).toContain('assignedStartPage');
    expect(context).toContain('assignedEndPage');
    expect(context).toContain('result.skippedAssignments[0]');
    expect(context).toContain('returnedAssignments');
  });
});
