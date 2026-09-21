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
});
