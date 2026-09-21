import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { formatDateInputTR, getLocalToday } from '../utils/dateUtils';

const taskModal = readFileSync(resolve(process.cwd(), 'src/components/teacher/TaskModal.tsx'), 'utf8');
const appContext = readFileSync(resolve(process.cwd(), 'src/context/AppContext.tsx'), 'utf8');
const teacherTasksView = readFileSync(resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'), 'utf8');
const codeGs = readFileSync(resolve(process.cwd(), 'Code.gs'), 'utf8');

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

  it('omits fake weekly plan ids while preserving persisted plan ids', () => {
    expect(taskModal).not.toContain('wp-${selectedStudentId}-week1');
    expect(taskModal).toContain('await addDailyTask({');
    expect(appContext).toContain('weeklyPlans');
    expect(readFileSync(resolve(process.cwd(), 'src/components/teacher/WeeklyPlanner.tsx'), 'utf8'))
      .toContain('weeklyPlanId');
  });

  it('requires explicit student selection and uses only teacher-scoped students', () => {
    const teacherTasksView = readFileSync(
      resolve(process.cwd(), 'src/components/teacher/TeacherTasksView.tsx'),
      'utf8'
    );
    expect(teacherTasksView).toContain("setTargetStudentId(selectedStudentFilter === 'ALL' ?");
    expect(teacherTasksView).toContain('onStudentChange={setTargetStudentId}');
    expect(taskModal).toContain('Lütfen görev vermek istediğiniz öğrenciyi seçin.');
    expect(taskModal).toContain('getTeacherStudents(currentUser.id)');
    expect(taskModal).toContain('Öğrenci seçin...');
  });

  it('filters inactive class relations and persists class relation removal', () => {
    expect(appContext).toContain('tcr.isActive !== false');
    expect(appContext).toContain('await dataStore.teacherClassRelations.delete(relationId)');
    expect(appContext).toContain('setTeacherClassRelations((prev) => prev.filter');
    expect(appContext).toContain('markGoogleSnapshotDirty()');
  });

  it('keeps new task selection scoped to active teacher classes and students', () => {
    expect(taskModal).toContain('getTeacherStudents(currentUser.id)');
    expect(taskModal).toContain('relation.isActive !== false');
    expect(taskModal).toContain('organizationIdsMatch(relation.organizationId, currentUser.organizationId)');
    expect(taskModal).toContain('organizationIdsMatch(classItem.organizationId, currentUser.organizationId)');
    expect(taskModal).toContain('<option value="INDEPENDENT">Özel Öğrenciler</option>');
    expect(taskModal).toContain('if (selectedClassId === \'INDEPENDENT\') return !studentOption.classId;');
    expect(taskModal).toContain('setSelectedStudentIds((previous)');
    expect(taskModal).toContain('Tüm sınıfı seç');
  });

  it('creates one task per selected student serially and reports partial failures', () => {
    expect(taskModal).toContain('for (const studentId of taskStudentIds)');
    expect(taskModal).toContain('await addDailyTask({');
    expect(taskModal).toContain('successes.push(studentId)');
    expect(taskModal).toContain('failedStudents');
    expect(taskModal).toContain('öğrenci için görev oluşturuldu');
    expect(taskModal).not.toContain('addBatchDailyTasks(');
    expect(taskModal).not.toContain('studentIds: selectedStudentIds');
  });

  it('keeps edit mode single-student and preserves the DailyTask model', () => {
    expect(taskModal).toContain('{editTask ? <div>');
    expect(taskModal).toContain('const taskStudentIds = editTask ? [selectedStudentId] : selectedStudentIds;');
    expect(taskModal).toContain('updateDailyTask(editTask.id');
    expect(readFileSync(resolve(process.cwd(), 'src/types.ts'), 'utf8'))
      .toContain('studentId: string;');
  });

  it('renders complete resource, page, and student class information', () => {
    expect(teacherTasksView).toContain('res.publisher');
    expect(teacherTasksView).toContain('res.gradeLevel');
    expect(teacherTasksView).toContain('Math.min(task.startPage, task.endPage)');
    expect(teacherTasksView).toContain('Math.max(task.startPage, task.endPage)');
    expect(teacherTasksView).toContain("studentClass?.name || 'Özel Öğrenci'");
    expect(teacherTasksView).not.toContain('8-A Şubesi');
    expect(teacherTasksView).not.toContain('line-clamp-1 max-w-[180px]');
  });

  it('allows direct teacher verification without creating student progress records', () => {
    expect(appContext).not.toContain('Öğrenci çalışma kaydı girmeden görev doğrulanamaz.');
    expect(appContext).toContain("verificationStatus: 'VERIFIED'");
    expect(appContext).toContain('verifiedBy: teacherId');
    expect(appContext).toContain('verifiedAt: verifiedTimestamp');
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

  it('blocks overlapping assignments in memory and on the backend', () => {
    expect(taskModal).toContain('existing.isDeleted === true');
    expect(taskModal).toContain('newStart <= existingEnd && newEnd >= existingStart');
    expect(taskModal).toContain('eligibleStudentIds');
    expect(taskModal).toContain('Daha önce Sayfa');
    expect(appContext).toContain('excludeTaskId');
    expect(appContext).toContain('newStart <= existingEnd && newEnd >= existingStart');
    expect(codeGs).toContain('LockService.getScriptLock()');
    expect(codeGs).toContain('çakışan sayfa aralığıyla');
    expect(codeGs).toContain('Tamamlanmış veya doğrulanmış görev silinemez.');
    expect(codeGs).toContain('Çalışma kaydı bulunan görev silinemez.');
  });

  it('uses the authorized scope closures for Gorevler create/delete instead of bare rows()/field() calls', () => {
    const handlerStart = codeGs.indexOf('function handleAuthorizedRequest(body, verifiedAssertion) {');
    expect(handlerStart).toBeGreaterThan(-1);
    const gorevlerDeleteIndex = codeGs.indexOf('entity === "Gorevler" && action === "delete"', handlerStart);
    const gorevlerCreateIndex = codeGs.indexOf('entity === "Gorevler" && action === "create"', handlerStart);
    expect(gorevlerDeleteIndex).toBeGreaterThan(handlerStart);
    expect(gorevlerCreateIndex).toBeGreaterThan(gorevlerDeleteIndex);

    // Slice out just the Gorevler create/delete block to make sure the
    // previously reported "rows is not defined" / "field is not defined"
    // ReferenceError cannot reoccur there.
    const blockEnd = codeGs.indexOf('\nfunction ', gorevlerCreateIndex);
    const gorevlerBlock = codeGs.slice(gorevlerDeleteIndex, blockEnd > -1 ? blockEnd : undefined);

    expect(gorevlerBlock).toContain('auth.rows("CalismaKayitlari")');
    expect(gorevlerBlock).toContain('auth.field(record, ["dailyTaskId"])');
    expect(gorevlerBlock).toContain('auth.rows("Gorevler")');
    expect(gorevlerBlock).toContain('auth.field(row, SCOPE_STUDENT_FIELDS)');
    expect(gorevlerBlock).toContain('auth.field(row, ["resourceId", "kaynakId"])');
    expect(gorevlerBlock).toContain('auth.field(existing, SCOPE_STUDENT_FIELDS)');
    expect(gorevlerBlock).toContain('auth.field(existing, ["resourceId", "kaynakId"])');

    // No bare (non "auth."-prefixed) rows(/field( calls should remain in this block.
    const bareCallPattern = /[^.\w]rows\(|[^.\w]field\(/g;
    const bareMatches = gorevlerBlock.match(bareCallPattern) || [];
    expect(bareMatches).toEqual([]);
  });

  it('makes task creation results visible without requiring the user to scroll manually', () => {
    expect(taskModal).toContain('const resultRef = useRef<HTMLDivElement>(null);');
    expect(taskModal).toContain('resultRef.current?.scrollIntoView({ behavior: \'smooth\', block: \'start\' });');
    expect(taskModal).toContain('<div ref={resultRef}>');
  });

  it('shows an explicit success message using the real created-student count', () => {
    expect(taskModal).toContain("const [successMessage, setSuccessMessage] = useState('');");
    expect(taskModal).toContain('öğrenci için görev başarıyla oluşturuldu.');
    expect(taskModal).toContain('successes.length === 1');
    expect(taskModal).not.toMatch(/setFailedStudents\(failures\);[\s\S]{0,400}onClose\(\);\s*\n\s*}\s*\n\s*} catch/);
  });

  it('awaits the real delete outcome and shows deleting/disabled state on the Sil button', () => {
    expect(appContext).toContain('const deleteDailyTask = (taskId: string): Promise<void> =>');
    expect(appContext).toContain("return persistScopedDelete('dailyTasks', taskId,");
    expect(appContext).toContain('const persistScopedDelete = async (collection: ScopedWriteCollection, id: string, revert: () => void): Promise<void> =>');
    expect(teacherTasksView).toContain('const handleDelete = async (task: DailyTask) => {');
    expect(teacherTasksView).toContain('await deleteDailyTask(task.id);');
    expect(teacherTasksView).toContain('deletingTaskIds');
    expect(teacherTasksView).toContain('if (deletingTaskIds.has(task.id)) return;');
    expect(teacherTasksView).toContain('disabled={deletingTaskIds.has(task.id)}');
  });

  it('surfaces the real backend delete error to the user after rollback', () => {
    expect(appContext).toContain('reportDataStoreFailure(error, \'Google Sheets kaydı silinemedi.\');');
    expect(appContext).toMatch(/catch \(error\) \{\s*revert\(\);\s*reportDataStoreFailure\(error, 'Google Sheets kaydı silinemedi\.'\);\s*throw error;/);
    expect(teacherTasksView).toContain("window.alert(error instanceof Error ? error.message : 'Ödev silinemedi.')");
  });
});
