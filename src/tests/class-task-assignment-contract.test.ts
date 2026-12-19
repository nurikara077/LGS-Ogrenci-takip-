import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const taskModal = readFileSync(resolve(process.cwd(), 'src/components/teacher/TaskModal.tsx'), 'utf8');
const teacherTasksView = readFileSync(
  resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'),
  'utf8',
);
const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const migration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/202610250001_atomic_class_task_assignment.sql'),
  'utf8',
);
const resourceAuthorizationMigration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/202610310001_class_resource_batch_authorization.sql'),
  'utf8',
);
const assignmentEditsMigration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/202611180001_atomic_class_task_assignment_edits.sql'),
  'utf8',
);
const membershipMigration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/202611140001_student_class_memberships.sql'),
  'utf8',
);
const partialRecipientMigration = readFileSync(
  resolve(process.cwd(), 'supabase/migrations/20261115193130_partial_class_task_recipients.sql'),
  'utf8',
);

describe('atomic class task assignment contract', () => {
  it('sends selected class recipients in the atomic request without individual task writes', () => {
    const classBranchStart = taskModal.indexOf("if (taskAssignmentMode === 'CLASS_ATOMIC')");
    const individualBranchStart = taskModal.indexOf('const alreadyAssigned:', classBranchStart);
    const classBranch = taskModal.slice(classBranchStart, individualBranchStart);

    expect(classBranch).toContain('await createClassDailyTasks({');
    expect(classBranch).toContain('classId: selectedClassId');
    expect(classBranch).toContain('studentIds: classAssignmentStudentIds');
    expect(classBranch).toContain('idempotencyKey');
    expect(classBranch).toContain('${result.studentCount}/${result.studentCount}');
    expect(classBranch).not.toContain('addDailyTask(');
    expect(classBranch).not.toContain('runLimited(');
    expect(taskModal.slice(individualBranchStart)).toContain('await addDailyTask({');
    expect(taskModal).toContain("assignmentKind: taskAssignmentMode === 'MAKEUP' ? 'MAKEUP' : 'INDIVIDUAL'");
    expect(taskModal).toContain('taskStudentIds.length !== 1');
  });

  it('keeps the active-recipient filter after the Supabase atomic assignment path', () => {
    const assignmentStart = appContext.indexOf('const createClassDailyTasks = async (');
    const assignmentEnd = appContext.indexOf('const listClassTaskAssignments = async (', assignmentStart);
    const assignment = appContext.slice(assignmentStart, assignmentEnd);
    const supabaseBranch = assignment.indexOf('if (IS_SUPABASE_PROVIDER)');
    const supabaseWrite = assignment.indexOf('dataStore.dailyTasks.createForClass(input)');
    const supabaseReturn = assignment.indexOf('return {...result, tasks};', supabaseWrite);
    const localRecipientFilter = assignment.indexOf('selectActiveClassTaskRecipientIds(');

    expect(supabaseBranch).toBeGreaterThan(-1);
    expect(supabaseWrite).toBeGreaterThan(supabaseBranch);
    expect(supabaseReturn).toBeGreaterThan(supabaseWrite);
    expect(localRecipientFilter).toBeGreaterThan(supabaseReturn);
  });

  it('allows authorized history reads after bootstrap failure and retains fail-closed assignment checks', () => {
    const historyStart = appContext.indexOf('const getTaskPageLocks = async (');
    const historyEnd = appContext.indexOf('const updateDailyTask = (', historyStart);
    const historyLoader = appContext.slice(historyStart, historyEnd);

    expect(historyLoader).toContain('dataStore.dailyTasks.getAssignedPageLocks(studentIds, resourceId, classId)');
    expect(historyLoader).not.toContain('canWriteScopedCollections');
    expect(historyLoader).not.toContain('scopedBootstrapState');
    expect(taskModal).toContain('const hasPageLockTarget = !isTestAssignment && (pageLockClassId');
    expect(taskModal).toContain('getTaskPageLocksRef.current(pageLockClassId ? [] : taskStudentIds, resourceId, pageLockClassId)');
    expect(taskModal).toMatch(/pageLockClassId\s*\? classRosterStudentIds.length > 0\s*: taskStudentIds.length > 0\)/);
    expect(taskModal).toContain('taskPageLocksCacheRef.current.has(pageLockScopeKey)');
    expect(taskModal).toContain('taskPageLocksInFlightRef.current.get(pageLockScopeKey)');
    expect(taskModal).toContain('invalidateTaskPageLocks(pageLockScopeKeyAtSubmit)');
    expect(taskModal).not.toContain('&& !pageLockClassId\n    && taskStudentIds.includes(lock.studentId)');
    expect(taskModal).toContain('getTopicPageSegments(topic).every((segment) => segment.isLocked)');
    expect(taskModal).toContain('id="homework-page-range"');
    expect(taskModal).toContain('taskPageLocksResultScopeKey === pageLockScopeKey');
    expect(taskModal).toContain("setTaskPageLocksStatus('error')");
    expect(taskModal).toContain('currentPageLocksFailed');
    expect(taskModal).toContain('onClick={() => setPageLocksRetryCount((count) => count + 1)}');
    expect(taskModal).toContain("setTaskPageLocksStatus('loaded')");
    expect(taskModal).toContain('disabled={isSubmitting || filteredTopics.length === 0 || !pageLocksReady}');
    expect(taskModal.replace(/\s+/g, ' ')).toContain('disabled={showCatalogue || Boolean(editLockReason) || isSubmitting || (isTestAssignment && !editTask && !chosenTests.length) || (Boolean(resourceId && hasPageLockTarget) && !pageLocksReady)}');
  });

  it('filters assigned students from one atomic partial batch and preserves recipient snapshots', () => {
    expect(taskModal).toContain('studentIds: classAssignmentStudentIds');
    expect(taskModal).toContain('disabled={isSubmitting || isLocked}');
    expect(taskModal).toContain('· Kısmi ödev verilmiştir');
    expect(taskModal).toContain('disabled={isTopicLocked}');
    expect(taskModal).toContain("color: '#94a3b8', backgroundColor: '#f1f5f9'");
    expect(partialRecipientMigration).toContain('p_student_ids text[]');
    expect(partialRecipientMigration).toContain('students.id::text = ANY(v_sorted_student_ids)');
    expect(partialRecipientMigration).toContain('studentIds');
    expect(partialRecipientMigration).toContain('pg_catalog.to_jsonb(v_sorted_student_ids)');
    expect(partialRecipientMigration).toContain('create_class_tasks_atomic_for_students_legacy');
    expect(partialRecipientMigration).toContain('v_wrapper_replacement');
    expect(membershipMigration).toContain('class_task_assignment_batches');
    expect(partialRecipientMigration).toContain('TASK_ASSIGNMENT_RECIPIENT_INVALID');
  });

  it('keeps individual and makeup page locks disabled and rejects repeat assignments', () => {
    expect(taskModal).toContain(': taskStudentIds.includes(lock.studentId)');
    expect(taskModal).toContain('disabled={segment.isLocked}');
    expect(taskModal).toContain("if (lockedStudentIds.size > 0 && taskAssignmentMode !== 'CLASS_ATOMIC')");
    expect(taskModal).toContain("assignmentKind: taskAssignmentMode === 'MAKEUP' ? 'MAKEUP' : 'INDIVIDUAL'");
  });

  it('checks previous class assignments by class and page range in the atomic write', () => {
    const duplicateCheckEnd = migration.indexOf(
      "RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE'",
      migration.indexOf('tasks.student_id = students.id'),
    );
    const duplicateCheckStart = migration.lastIndexOf('IF EXISTS (', duplicateCheckEnd);
    const duplicateCheck = migration.slice(duplicateCheckStart, duplicateCheckEnd);

    expect(duplicateCheck).toContain('students.class_id::text = p_class_id');
    expect(duplicateCheck).toContain('tasks.student_id = students.id');
    expect(duplicateCheck).toContain('tasks.resource_id::text = assignment."resourceId"');
    expect(duplicateCheck).toContain('tasks.start_page <= assignment."endPage"');
    expect(duplicateCheck).toContain('tasks.end_page >= assignment."startPage"');
  });

  it('derives the complete active roster on the server and writes through one atomic insert', () => {
    expect(migration).toContain('students.class_id::text = p_class_id');
    expect(migration).toContain('students.is_active = true');
    expect(migration).toContain('users.is_active = true');
    expect(migration).toContain("users.role = 'STUDENT'");
    expect((migration.match(/INSERT INTO public\.tasks/g) ?? []).length).toBe(1);
    expect(migration).toContain('TASK_ASSIGNMENT_INCOMPLETE_RESULT');
  });

  it('checks teacher-class authorization, serializes repeats, and restricts the RPC to the server role', () => {
    const resourceAuthorization = migration.indexOf('TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE');
    const idempotentReplay = migration.indexOf("IF FOUND THEN", resourceAuthorization);

    expect(migration).toContain('public.teacher_class_relations');
    expect(migration).toContain('teacher_class_relations.class_id::text = p_class_id');
    expect(migration).toContain('public.teacher_resource_assignments');
    expect(migration).toContain('teacher_resource_assignments.teacher_id::text = p_teacher_id');
    expect(migration).toContain('teacher_resource_assignments.resource_id::text = v_resource_id');
    expect(migration).toContain("TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE");
    expect(resourceAuthorization).toBeGreaterThan(-1);
    expect(idempotentReplay).toBeGreaterThan(resourceAuthorization);
    expect(migration).toContain('FOR SHARE OF teacher_resource_assignments, teachers, resources');
    expect(migration).toContain('pg_advisory_xact_lock');
    expect(migration).toContain("p_organization_id || ':' || p_class_id, 1");
    expect(migration).toContain('class_task_assignment_requests');
    expect(migration).toContain('TASK_ASSIGNMENT_IDEMPOTENCY_CONFLICT');
    expect(migration).toContain('FROM PUBLIC, anon, authenticated');
    expect(migration).toContain('TO service_role');
  });

  it('extends the atomic RPC authorization to active resources assigned to that teacher class', () => {
    expect(resourceAuthorizationMigration).toContain('pg_get_functiondef');
    expect(resourceAuthorizationMigration).toContain('teacher_class_relations.class_id::text = p_class_id');
    expect(resourceAuthorizationMigration).toContain('class_resource_assignments.class_id::text = p_class_id');
    expect(resourceAuthorizationMigration).toContain('class_resource_assignments.resource_id::text = v_resource_id');
    expect(resourceAuthorizationMigration).toContain('class_resource_assignments.is_active = true');
    expect(resourceAuthorizationMigration).toContain('TASK_ASSIGNMENT_UNAUTHORIZED_RESOURCE');
    expect(resourceAuthorizationMigration).toContain('EXECUTE pg_catalog.replace(v_definition, v_old, v_new)');
  });

  it('rejects overlapping existing class tasks before inserting any batch rows', () => {
    const rpcStart = migration.indexOf('CREATE OR REPLACE FUNCTION public.create_class_tasks_atomic');
    const duplicateCheck = migration.lastIndexOf(
      "RAISE EXCEPTION USING MESSAGE = 'TASK_ASSIGNMENT_DUPLICATE'",
    );
    const duplicateQueryStart = migration.lastIndexOf('IF EXISTS (', duplicateCheck);
    const insert = migration.indexOf('INSERT INTO public.tasks');

    expect(duplicateCheck).toBeGreaterThan(-1);
    expect(duplicateQueryStart).toBeGreaterThan(-1);
    expect(insert).toBeGreaterThan(duplicateCheck);
    expect(migration.slice(duplicateQueryStart, duplicateCheck)).toContain('JOIN public.tasks');
  });

  it('shows completion locks and guards the atomic class edit before any task update', () => {
    const lockCheck = assignmentEditsMigration.indexOf(
      "RAISE EXCEPTION USING MESSAGE = 'TASK_CLASS_ASSIGNMENT_COMPLETION_LOCKED'",
    );
    const taskLockStart = assignmentEditsMigration.indexOf('PERFORM tasks.id');
    const rowLock = assignmentEditsMigration.indexOf('FOR UPDATE;', taskLockStart);
    const firstTaskUpdate = assignmentEditsMigration.indexOf('UPDATE public.tasks');

    expect(teacherTasksView).toContain('getClassTaskAssignmentEditLockReason(tasks)');
    expect(teacherTasksView).toContain('getTaskEditLockReason(task)');
    expect(appContext).toContain('getClassTaskAssignmentEditLockReason(currentTasks)');
    expect(teacherTasksView).toContain('disabled={Boolean(editLockReason)}');
    expect(teacherTasksView).toContain('<p role="note"');
    expect(taskModal).toContain('disabled={showCatalogue || Boolean(editLockReason) || isSubmitting');
    expect(rowLock).toBeGreaterThan(-1);
    expect(lockCheck).toBeGreaterThan(rowLock);
    expect(firstTaskUpdate).toBeGreaterThan(lockCheck);
    expect(assignmentEditsMigration.slice(rowLock, lockCheck)).toContain('tasks.is_completed IS DISTINCT FROM false');
  });

  it('guards all task writes with a shared student-resource lock and rejects overlaps inside one request', () => {
    expect(migration).toContain('CREATE TRIGGER tasks_guard_page_assignment_overlap');
    expect(migration).toContain('EXECUTE FUNCTION public.guard_task_page_assignment_overlap()');
    expect(migration).toContain('NEW.organization_id::text,');
    expect(migration).toContain('NEW.student_id::text,');
    expect(migration).toContain('NEW.resource_id::text');
    expect(migration).toContain('pg_catalog.jsonb_build_array(p_organization_id, v_student_id, v_resource_id)');
    expect(migration).toContain('CREATE INDEX IF NOT EXISTS tasks_active_page_assignment_lookup_idx');
    expect(migration).toContain('first_assignment.position < second_assignment.position');
    expect(migration).toContain('first_assignment.value->>\'resourceId\' = second_assignment.value->>\'resourceId\'');
  });
});
