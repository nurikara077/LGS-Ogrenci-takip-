import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { formatDateInputTR, getLocalToday } from '../utils/dateUtils';

const taskModal = readFileSync(resolve(process.cwd(), 'src/components/teacher/TaskModal.tsx'), 'utf8');
const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const teacherTasksView = readFileSync(resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'), 'utf8');
const weeklyPlanner = readFileSync(resolve(process.cwd(), 'src/components/teacher/WeeklyPlanner.tsx'), 'utf8');
const studyRecordRepository = readFileSync(resolve(process.cwd(), 'api/_lib/supabaseStudyRecordsRepository.ts'), 'utf8');

describe('task creation regression contract', () => {
  it('uses local calendar date without UTC conversion', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 20, 23, 55));

    expect(getLocalToday()).toBe('2026-09-20');
    expect(formatDateInputTR('2026-09-20')).toBe('20.09.2026');
    expect(taskModal).not.toContain('2026-08-31');
    expect(taskModal).not.toContain('toISOString().split');

    vi.useRealTimers();
  });

  it('uses the Turkish calendar and removes weekday from new-task payload', () => {
    expect(taskModal).toContain('TurkishDatePicker');
    expect(taskModal).toContain('Başlangıç Tarihi');
    expect(taskModal).not.toContain('Haftanın Günü');
    expect(taskModal).not.toContain('value={dayOfWeek}');
    expect(taskModal).not.toContain('dayOfWeek,');
    expect(weeklyPlanner).toContain('const tasksForDay = studentTasks.filter((t) => t.taskDate === dayDate);');
    expect(weeklyPlanner).not.toContain('studentTasks.filter((t) => t.dayOfWeek === day)');
    expect(weeklyPlanner).toContain("task.description || 'Ödev Görevi'");
  });

  it('shows the publisher in the task resource selector when available', () => {
    expect(taskModal).toContain('{getResourceDisplayName(r)}');
  });

  it('awaits remote task creation and replaces the optimistic task with persisted data', () => {
    expect(taskModal).toContain('await addDailyTask({');
    expect(taskModal).toContain('acquireSubmitLock(isSubmittingRef)');
    expect(appContext).toContain('const addDailyTask = async');
    expect(appContext).toContain('persistScopedCreateAndReturn');
    expect(appContext).toContain('const persistedTask = await persistScopedCreateAndReturn');
    expect(appContext).toContain('setDailyTasks((prev) => prev.map((task) => task.id === newTask.id ? persistedTask : task))');
    expect(appContext).not.toContain('taskData.dayOfWeek} günü');
    expect(appContext).toContain('throw error;');
  });

  it('keeps task create/update independent from resource assignment mutations for every role', () => {
    const addStart = appContext.indexOf('const addDailyTask = async');
    const updateStart = appContext.indexOf('const updateDailyTask =', addStart);
    const deleteStart = appContext.indexOf('const deleteDailyTask =', updateStart);
    const addTask = appContext.slice(addStart, updateStart);
    const updateTask = appContext.slice(updateStart, deleteStart);
    const classAssignmentStart = appContext.indexOf('const assignResourceToClass =');
    const studentAssignmentStart = appContext.indexOf('const assignResourceToStudentInternal =');
    const updateResourceStart = appContext.indexOf('const updateStudentResource =');
    const classAssignment = appContext.slice(classAssignmentStart, studentAssignmentStart);
    const studentAssignment = appContext.slice(studentAssignmentStart, updateResourceStart);

    expect(addTask).toContain("persistScopedCreateAndReturn('dailyTasks'");
    expect(updateTask).toContain("persistScopedUpdate('dailyTasks'");
    for (const taskFunction of [addTask, updateTask]) {
      expect(taskFunction).not.toContain('updateStudentResource(');
      expect(taskFunction).not.toContain('dataStore.studentResources');
      expect(taskFunction).not.toContain('dataStore.classResourceAssignments');
      expect(taskFunction).not.toContain('assignResourceToStudent(');
      expect(taskFunction).not.toContain('assignResourceToMultipleStudents(');
      expect(taskFunction).not.toContain('assignResourceToClass(');
    }
    expect(classAssignment).toContain('dataStore.classResourceAssignments.create(assignment)');
    expect(studentAssignment).toContain('dataStore.studentResources.createBatch(');
  });

  it('keeps TaskModal task create/update free of resource assignment mutations', () => {
    const submitStart = taskModal.indexOf('const handleSubmit = async');
    const submitEnd = taskModal.indexOf('const student = studentProfiles.find', submitStart);
    const submitHandler = taskModal.slice(submitStart, submitEnd);

    expect(submitHandler).toContain('updateDailyTask(editTask.id');
    expect(submitHandler).toContain('await addDailyTask({');
    for (const mutation of [
      'assignResourceToStudent(',
      'assignResourceToMultipleStudents(',
      'updateStudentResource(',
      'removeStudentResource(',
      'assignResourceToClass(',
      'removeClassResourceAssignment(',
    ]) {
      expect(submitHandler).not.toContain(mutation);
    }
    expect(taskModal).not.toContain('autoExpandScope: true');
    expect(taskModal).not.toContain('otomatik atanacaktır');
  });

  it('authorizes teacher tasks through the shared resource access path for each target student', () => {
    const validationStart = appContext.indexOf('const validateTaskCreation =');
    const validationEnd = appContext.indexOf('const getTaskRealization =', validationStart);
    const validation = appContext.slice(validationStart, validationEnd);

    expect(validation).toContain('createTeacherLibraryAccess({');
    expect(validation).toContain('canTeacherAssignResourceToStudent(access, taskData.resourceId, taskData.studentId)');
    expect(validation).not.toContain('canTeacherAccessResource(teacherUserId, taskData.resourceId)');
    expect(validation).toContain('if (!studentRes && !isTeacher)');
    expect(validation).toContain('const hasAssignedPageScope = Boolean(studentRes');
    expect(validation).toContain('const scopeStartPage = hasAssignedPageScope ? studentRes!.assignedStartPage : resourcePageRange?.startPage;');
    expect(validation).toContain('taskData.startPage < scopeStartPage || taskData.endPage > scopeEndPage');

    expect(taskModal).toContain('createTeacherLibraryAccess({');
    expect(taskModal).toContain('taskStudentIds.slice(1).every((studentId)');
    expect(taskModal).toContain('resourceIdsAvailableForTargets?.has(resource.id)');
    expect(taskModal).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, studentId)');
    expect(taskModal).not.toContain('canTeacherAccessResource(');
  });

  it('keeps task creation in the standard flow and weekly planning read-only', () => {
    const weeklyPlanner = readFileSync(resolve(process.cwd(), 'src/components/teacher/WeeklyPlanner.tsx'), 'utf8');
    expect(taskModal).not.toContain('wp-${selectedStudentId}-week1');
    expect(taskModal).toContain('await addDailyTask({');
    expect(weeklyPlanner).not.toContain('addDailyTask(');
    expect(weeklyPlanner).not.toContain('copyDailyTask(');
    expect(weeklyPlanner).not.toContain('weeklyPlanId');
  });

  it('persists completed task review state before its study record and uses the local study date', () => {
    const saveStart = appContext.indexOf('const saveStudyRecord = async');
    const updateStart = appContext.indexOf('const updateStudyRecord =', saveStart);
    const saveStudyRecord = appContext.slice(saveStart, updateStart);

    expect(saveStudyRecord).toContain('recordDate: getLocalToday()');
    expect(saveStudyRecord).toContain('persistBeforeCompletedPagesSync(');
    expect(saveStudyRecord).toContain('persistStudyRecordCreateAndReturn(newRecord)');
    expect(saveStudyRecord).toContain('persistDailyTaskUpdateAndReturn(recordData.dailyTaskId, taskProgressPatch)');
    expect(saveStudyRecord.indexOf('if (isTargetMet)'))
      .toBeLessThan(saveStudyRecord.indexOf('persistedRecord = await persistRecord()'));
    expect(saveStudyRecord).not.toContain('recordDate: task.taskDate');
  });

  it('requires explicit student selection and uses only teacher-scoped students', () => {
    const teacherTasksView = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'),
      'utf8'
    );
    expect(teacherTasksView).toContain("setTargetStudentId(selectedStudentFilter === 'ALL' ?");
    expect(teacherTasksView).toContain('onStudentChange={setTargetStudentId}');
    expect(taskModal).toContain('Lütfen sınıfı veya ödev verilecek özel öğrenciyi seçin.');
    expect(taskModal).toContain('getTeacherStudents(currentUser.id)');
    expect(taskModal).toContain('Öğrenci seçin...');
  });

  it('filters inactive class relations and persists class relation removal', () => {
    expect(appContext).toContain('tcr.isActive !== false');
    expect(appContext).toContain('await supabaseDataStore.teacherClassRelations.delete(relationId)');
    expect(appContext).toContain('setTeacherClassRelations((prev) => prev.filter');
    expect(appContext).toContain('markSupabaseSnapshotDirty()');
  });

  it('keeps new task selection scoped to active teacher classes and students', () => {
    expect(taskModal).toContain('getTeacherStudents(currentUser.id)');
    expect(taskModal).toContain('teacherLibraryAccess?.classIds');
    expect(appContext).toContain('tcr.subjectId === tp.branchSubjectId');
    expect(taskModal).toContain('organizationIdsMatch(classItem.organizationId, currentUser.organizationId)');
    expect(taskModal).toContain('<option value="INDEPENDENT">Özel Öğrenciler</option>');
    expect(taskModal).toContain('if (selectedClassId === \'INDEPENDENT\') return !studentOption.classId;');
    expect(taskModal).toContain('visibleStudents.map((studentOption) => studentOption.id)');
    expect(taskModal).toContain('Ödev sınıftaki tüm uygun öğrencilere verilecek');
    expect(taskModal).toContain('value={selectedStudentIds[0] || \'\'}');
    expect(taskModal).not.toContain('Tüm sınıfı seç');
    expect(taskModal).not.toContain('type="checkbox"');
    expect(taskModal).toContain('sınıftan tek öğrenci seçilemez');
    expect(taskModal).toContain('yalnızca sınıfa bağlı olmayan tekil öğrenciler içindir');
  });

  it('shows previously assigned topics dimmed without extra status labels', () => {
    expect(taskModal).toContain('findOverlappingHomeworkAssignment(');
    expect(taskModal).toContain('const hasPreviousTopicAssignment =');
    expect(taskModal).toContain("color: '#94a3b8', backgroundColor: '#f1f5f9'");
    expect(taskModal).toContain('{topic.title}');
    expect(taskModal).not.toContain('Daha önce verildi');
    expect(taskModal).not.toContain('İlk kez verilecek');
    expect(taskModal).not.toContain('Bu konu için daha önce ödev verildi');
    expect(appContext).toContain('findPreviousHomeworkAssignment(');
  });

  it('creates one task per selected student with bounded concurrency and reports partial failures', () => {
    expect(taskModal).toContain('for (const studentId of taskStudentIds)');
    expect(taskModal).toContain('await addDailyTask({');
    expect(taskModal).toContain('successes.push(assignment.studentId)');
    expect(taskModal).toContain('backgroundTaskSaves');
    expect(taskModal).toContain("status: failures.length > 0 ? 'failed' : 'completed'");
    expect(taskModal).toContain('await runLimited(eligibleAssignments, 4');
    expect(taskModal).toContain('secondResourceTopicId');
    expect(taskModal).not.toContain('addBatchDailyTasks(');
    expect(taskModal).not.toContain('studentIds: selectedStudentIds');
  });

  it('queues saves in the background and prepares the form for another task', () => {
    expect(taskModal).toContain('backgroundSaveQueueRef.current = backgroundSaveQueueRef.current.then');
    expect(taskModal).toContain('await new Promise<void>((resolve) => window.setTimeout(resolve, 650))');
    expect(taskModal).toContain('setSelectedStudentIds([]);');
    expect(taskModal).toContain('setResourceTopicId(\'\');');
    expect(taskModal).toContain('setDescription(\'\');');
    expect(taskModal).toContain('Yeni ödev için form hazır.');
    expect(taskModal).not.toContain('failedStudents');
    expect(taskModal).not.toContain('window.setTimeout(() => {\n      onClose();');
  });

  it('keeps edit mode single-student and preserves the DailyTask model', () => {
    expect(taskModal).toContain('{editTask ? <div>');
    expect(taskModal).toContain('const taskStudentIds = editTask');
    expect(taskModal).toContain('? [selectedStudentId]');
    expect(taskModal).toContain('? selectedStudentIds.slice(0, 1)');
    expect(taskModal).toContain('updateDailyTask(editTask.id');
    expect(readFileSync(resolve(process.cwd(), 'src/types.ts'), 'utf8'))
      .toContain('studentId: string;');
  });

  it('renders complete resource, page, and student class information', () => {
    expect(teacherTasksView).toContain('getResourceDisplayName(res)');
    expect(readFileSync(resolve(process.cwd(), 'src/utils/resourceDisplay.ts'), 'utf8'))
      .toContain('getResourcePublisherLabel(resource)');
    expect(teacherTasksView).toContain('Math.min(task.startPage, task.endPage)');
    expect(teacherTasksView).toContain('Math.max(task.startPage, task.endPage)');
    expect(teacherTasksView).toContain("studentClass?.name || 'Özel Öğrenci'");
    expect(teacherTasksView).not.toContain('8-A Şubesi');
    expect(teacherTasksView).not.toContain('line-clamp-1 max-w-[180px]');
  });

  it('allows teachers to approve completed tasks without requiring extra progress records', () => {
    expect(appContext).not.toContain('Öğrenci çalışma kaydı girmeden görev doğrulanamaz.');
    expect(appContext).toContain('const setDailyTaskApproval = async');
    expect(appContext).toContain('if (!task.isCompleted)');
    expect(appContext).toContain("const nextStatus: VerificationStatus = approved ? 'VERIFIED' : 'PENDING';");
    expect(appContext).toContain('verifiedBy: approved ? teacherId : undefined');
    expect(appContext).toContain('verifiedAt: approved ? timestamp : undefined');
    expect(appContext).toContain('canTeacherAccessStudent(teacherId, task.studentId)');
    expect(appContext).toContain('canTeacherAccessTask(teacherId, taskId)');
  });

  it('restricts deletion to uncompleted planned tasks without study records', () => {
    expect(teacherTasksView).toContain("window.confirm('Bu ödevi silmek istediğinize emin misiniz?')");
    expect(teacherTasksView).toContain('deleteDailyTask(task.id)');
    expect(appContext).toContain('Çalışma kaydı bulunan görev silinemez.');
    expect(appContext).toContain('Yalnızca yapılmamış ve planlanmış görevler silinebilir.');
    expect(teacherTasksView).toContain('studyRecords.some');
  });

  it('makes task creation results visible without requiring the user to scroll manually', () => {
    expect(taskModal).toContain('const resultRef = useRef<HTMLDivElement>(null);');
    expect(taskModal).toContain('resultRef.current?.scrollIntoView({ behavior: \'smooth\', block: \'start\' });');
    expect(taskModal).toContain('<div ref={resultRef}>');
  });

  it('shows an explicit success message using the real created-assignment count', () => {
    expect(taskModal).toContain("const [successMessage, setSuccessMessage] = useState('');");
    expect(taskModal).toContain('ödev kaydı başarıyla kaydedildi.');
    expect(taskModal).toContain('başarısız.');
    expect(taskModal).toContain('alreadyAssigned.length > 0');
    expect(taskModal).not.toContain('onClose();\n        isSubmittingRef.current = false;');
  });

  it('awaits the real delete outcome and shows deleting/disabled state on the Sil button', () => {
    expect(appContext).toContain('const deleteDailyTask = (taskId: string): Promise<void> =>');
    expect(appContext).toContain("return persistScopedDelete('dailyTasks', taskId,");
    expect(appContext).toContain('const persistScopedDelete = async (');
    expect(appContext).toContain('taskId?: string,');
    expect(teacherTasksView).toContain('const handleDelete = async (task: DailyTask) => {');
    expect(teacherTasksView).toContain('await deleteDailyTask(task.id);');
    expect(teacherTasksView).toContain('deletingTaskIds');
    expect(teacherTasksView).toContain('if (deletingTaskIds.has(task.id)) return;');
    expect(teacherTasksView).toContain('disabled={deletingTaskIds.has(task.id)}');
  });

  it('surfaces the real backend delete error to the user after rollback', () => {
    expect(appContext).toContain('reportDataStoreFailure(error, \'Supabase kaydı silinemedi.\');');
    expect(appContext).toMatch(/catch \(error\) \{\s*revert\(\);\s*reportDataStoreFailure\(error, 'Supabase kaydı silinemedi\.'\);\s*throw error;/);
    expect(teacherTasksView).toContain("window.alert(error instanceof Error ? error.message : 'Ödev silinemedi.')");
  });
});
