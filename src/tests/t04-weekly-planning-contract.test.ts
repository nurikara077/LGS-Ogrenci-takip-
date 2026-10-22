import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {describe, expect, it} from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const app = read('src/App.tsx');
const dashboard = read('src/components/teacher/TeacherDashboard.tsx');
const studentList = read('src/components/teacher/StudentList.tsx');
const planner = read('src/components/teacher/WeeklyPlanner.tsx');
const modal = read('src/components/teacher/TaskModal.tsx');
const taskList = read('src/components/teacher/TeacherTasksView.tsx');
const store = read('src/repositories/supabase/SupabaseDataStore.ts');

describe('T04 weekly planning and task creation contracts', () => {
  it('routes weekly planning to WeeklyPlanner and exposes separate task creation', () => {
    expect(app).toContain("import { WeeklyPlanner } from './components/teacher/WeeklyPlanner';");
    expect(app).toContain("activeTab === 'teacher-planner'");
    expect(app).toContain('<WeeklyPlanner initialStudentId={selectedStudentId || undefined} />');
    expect(app).toContain("activeTab === 'teacher-task-create'");
    expect(app).toContain('<TaskModal isOpen fullScreen');
    expect(dashboard).toContain("title: 'Ödev Planla'");
    expect(dashboard).toContain("tab: 'teacher-planner'");
    expect(dashboard).toContain("title: 'Ödev Oluştur'");
  });

  it('passes a selected planner day into the new-task form as its initial dates', () => {
    expect(planner).toContain('defaultDayOfWeek={selectedDay}');
    expect(planner).toContain('defaultDate={selectedDate}');
    expect(modal).toContain('  defaultDayOfWeek,');
    expect(modal).toContain('  defaultDate,');
    expect(modal).toContain('setTaskDate(initialDate)');
    expect(modal).toContain('setDueDate(initialDate)');
    expect(modal).toContain('label={defaultDayOfWeek ? `Başlangıç Tarihi · ${defaultDayOfWeek}`');
  });

  it('keeps task dates consistent and does not persist an unsupported weekly plan foreign key', () => {
    expect(modal).toContain('taskDate,');
    expect(modal).toContain('startDate: taskDate');
    expect(modal).toContain('dueDate: dueDate || taskDate');
    expect(planner).toContain('weeklyPlanId intentionally omitted');
    expect(planner).not.toMatch(/weeklyPlanId:\s*weeklyPlans\.find/);
    expect(store).toContain("'weeklyPlanId'");
  });

  it('retains teacher-authorized students and resource access in both creation flows', () => {
    expect(planner).toContain('getTeacherStudents(currentUser.id)');
    expect(planner).toContain('canTeacherAccessTask(currentUser.id, t.id)');
    expect(planner).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resource.id, selectedStudentId)');
    expect(modal).toContain('getTeacherStudents(currentUser.id)');
    expect(modal).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, studentId)');
    expect(taskList).toContain('getTeacherVisibleTasks(currentUser.id)');
    expect(studentList).toContain('onOpenPlannerForStudent(student.id)');
  });
});
