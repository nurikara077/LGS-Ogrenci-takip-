import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it, vi} from 'vitest';

vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    currentUser: {role: 'TEACHER', id: 'teacher'},
    users: [], classes: [],
    getTeacherStudents: () => [{id: 'student'}],
    canTeacherAccessTask: () => true,
    getTaskRealization: () => ({solvedPages: [], verificationStatus: 'PENDING'}),
    dailyTasks: [{
      id: 'task', studentId: 'student', teacherId: 'teacher', subjectId: 'math',
      description: 'Dağıtım', taskDate: '2026-10-04', dueDate: '2026-10-07',
      startPage: 1, endPage: 9, isCompleted: false,
    }],
  }),
}));
vi.mock('../components/teacher/WeeklyPlanControls', () => ({WeeklyPlanControls: () => null}));

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const app = read('src/App.tsx');
const navbar = read('src/components/Navbar.tsx');
const dashboard = read('src/components/teacher/TeacherDashboard.tsx');
const studentList = read('src/components/teacher/StudentList.tsx');
const planner = read('src/components/teacher/WeeklyPlanner.tsx');
const modal = read('src/components/teacher/TaskModal.tsx');
const taskList = read('src/components/teacher/TeacherTasksView.tsx');
const store = read('src/repositories/supabase/SupabaseDataStore.ts');

describe('T04 weekly planning and task creation contracts', () => {
  it('keeps the planner navigable and routes the featured dashboard action to standard task creation', () => {
    expect(app).toContain("React.lazy(() => import('./components/teacher/WeeklyPlanner')");
    expect(app).toContain("activeTab === 'teacher-planner'");
    expect(app).toContain('<WeeklyPlanner initialStudentId={selectedStudentId || undefined} />');
    expect(app).toContain("activeTab === 'teacher-task-create'");
    expect(app).toContain('<TaskModal isOpen fullScreen');
    expect(dashboard).toContain("onNavigateTab('teacher-task-create')");
    expect(dashboard).toContain('student-homework-title">Ödevlerim');
    expect(dashboard).toContain('<strong>Ödev Ver</strong>');
    expect(dashboard).not.toContain("title: 'Ödev Ver'");
    expect(dashboard).not.toContain("title: 'Ödev Planla'");
    expect(dashboard).not.toContain("title: 'Ödev Oluştur'");
    expect(navbar).not.toContain('aria-label="Haftalık Plan"');
    expect(dashboard).toContain("tab: 'teacher-planner'");
  });

  it('shows each portion on its assigned day across weeks and reserves the control day', async () => {
    const {WeeklyPlanner} = await import('../components/teacher/WeeklyPlanner');
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-10-05T12:00:00'));
      const html = renderToStaticMarkup(createElement(WeeklyPlanner, {initialStudentId: 'student'}));
      const text = html.replace(/<[^>]+>/g, ' ');
      const monday = text.slice(text.indexOf('Pazartesi'), text.indexOf('Salı'));
      const tuesday = text.slice(text.indexOf('Salı'), text.indexOf('Çarşamba'));
      const wednesday = text.slice(text.indexOf('Çarşamba'), text.indexOf('Perşembe'));
      expect(monday).toContain('Bugünün hedefi: Sayfa 4 - 6');
      expect(tuesday).toContain('Bugünün hedefi: Sayfa 7 - 9');
      expect(wednesday).toContain('Kontrol günü');
      expect(text.match(/Bugünün hedefi/g)).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps weekly planning read-only for task creation and mutations', () => {
    expect(planner).not.toContain('TaskModal');
    expect(planner).not.toContain('Görev Ekle');
    expect(planner).not.toContain('addDailyTask(');
    expect(planner).not.toContain('copyDailyTask(');
    expect(planner).not.toContain('deleteDailyTask(');
    expect(app).toContain("activeTab === 'teacher-task-create'");
    expect(app).toContain('<TaskModal isOpen fullScreen');
    expect(dashboard).toContain("onNavigateTab('teacher-task-create')");
    expect(dashboard).not.toContain("title: 'Ödev Ver'");
    expect(dashboard).not.toContain("title: 'Ödev Oluştur'");
  });

  it('runs TaskModal hooks before returning for a closed modal', () => {
    expect(modal.indexOf('if (!isOpen) return null;')).toBeGreaterThan(modal.lastIndexOf('useEffect(() => {'));
  });

  it('keeps standard task dates consistent and does not persist a planner-generated foreign key', () => {
    expect(modal).toContain('taskDate,');
    expect(modal).toContain('startDate: taskDate');
    expect(modal).toContain('dueDate: dueDate || taskDate');
    expect(planner).not.toMatch(/weeklyPlanId:\s*weeklyPlans\.find/);
    expect(store).toContain("'weeklyPlanId'");
  });

  it('retains teacher-authorized students and access checks in the task and planning views', () => {
    expect(planner).toContain('getTeacherStudents(currentUser.id)');
    expect(planner).toContain('canTeacherAccessTask(currentUser.id, t.id)');
    expect(modal).toContain('getTeacherStudents(currentUser.id)');
    expect(modal).toContain('canTeacherAssignResourceToStudent(teacherLibraryAccess, resourceId, studentId)');
    expect(taskList).toContain('getTeacherVisibleTasks(currentUser.id)');
    expect(studentList).not.toContain('Ödev Planla');
    expect(studentList).toContain('onClick={() => onSelectStudent(student.id)}');
    expect(studentList).toContain('onSelectStudent: (studentId: string) => void');
    expect(studentList).not.toContain('onOpenPlannerForStudent');
  });
});
