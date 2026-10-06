import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { StudentList } from './components/teacher/StudentList';
import { StudentDetail } from './components/teacher/StudentDetail';
import { WeeklyPlanner } from './components/teacher/WeeklyPlanner';
import { ResourcesView } from './components/teacher/ResourcesView';
import { TeacherReports } from './components/teacher/TeacherReports';
import { TeacherTasksView } from './components/teacher/TeacherTasksView';
import { StudentDashboard } from './components/student/StudentDashboard';
import { StudentTasksView } from './components/student/StudentTasksView';
import { StudentWeeklyProgram } from './components/student/StudentWeeklyProgram';
import { StudentResourcesView } from './components/student/StudentResourcesView';
import { StudentPerformanceView } from './components/student/StudentPerformanceView';
import { InstituteDashboard } from './components/admin/InstituteDashboard';
import { AdminTeachersView } from './components/admin/AdminTeachersView';
import { AdminClassesView } from './components/admin/AdminClassesView';
import { AdminTasksView } from './components/admin/AdminTasksView';
import { ClassDetailView } from './components/admin/ClassDetailView';
import { DataManagementView } from './components/admin/DataManagementView';
import { NotificationsModal } from './components/common/NotificationsModal';
import { LoginView } from './components/auth/LoginView';
import { ForcePasswordChangeView } from './components/auth/ForcePasswordChangeView';

function readSavedNavigation(userId: string): {tab?: string; studentId?: string; classId?: string} {
  try { return JSON.parse(sessionStorage.getItem('lgs-navigation:' + userId) || '{}'); } catch { return {}; }
}

function MainAppContent() {
  const { currentUser, isAuthenticated, isRestoringSession, hasSessionPreview, syncStatus, classResourceAssignmentsStatus } = useApp();

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<string>(() => readSavedNavigation(currentUser.id).tab || (currentUser.role === 'STUDENT' ? 'student-dashboard' : currentUser.role === 'INSTITUTE_ADMIN' ? 'admin-dashboard' : 'teacher-dashboard'));

  // Drill-down states
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(() => readSavedNavigation(currentUser.id).studentId || null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(() => readSavedNavigation(currentUser.id).classId || null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  // Requested initial filter for student-tasks (e.g. arriving from the overdue-tasks badge)
  const [studentTasksInitialFilter, setStudentTasksInitialFilter] = useState<'OVERDUE' | null>(null);

  useEffect(() => {
    const saved = readSavedNavigation(currentUser.id);
    const defaultTab = currentUser.role === 'STUDENT' ? 'student-dashboard' : currentUser.role === 'INSTITUTE_ADMIN' ? 'admin-dashboard' : 'teacher-dashboard';
    setActiveTab(saved.tab || defaultTab);
    setSelectedStudentId(saved.studentId || null);
    setSelectedClassId(saved.classId || null);
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!isAuthenticated || isRestoringSession) return;
    try { sessionStorage.setItem('lgs-navigation:' + currentUser.id, JSON.stringify({tab: activeTab, studentId: selectedStudentId, classId: selectedClassId})); } catch {}
  }, [isAuthenticated, isRestoringSession, currentUser.id, activeTab, selectedStudentId, selectedClassId]);

  if (isRestoringSession && !hasSessionPreview) {
    return <div className="tarhan-app-shell min-h-screen flex flex-col items-center justify-center gap-4" role="status">
      <img src="/images/tarhan-logo.png" alt="Özel Tarhan Koleji" className="h-24 w-24 object-contain" />
      <h1 className="text-xl font-bold text-slate-900">Başakşehir Tarhan Koleji</h1>
      <p className="text-sm text-slate-500">Öğrenci Takip Platformu</p>
    </div>;
  }

  // If user is not authenticated, display LoginView
  if (!isAuthenticated && !(isRestoringSession && hasSessionPreview)) {
    return (
      <div className="tarhan-app-shell min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
        <LoginView />
      </div>
    );
  }

  // If user is authenticated but must change initial password (12345)
  if (isAuthenticated && currentUser?.mustChangePassword) {
    return <ForcePasswordChangeView />;
  }

  const handleSelectStudent = (sId: string) => {
    setSelectedStudentId(sId);
    setActiveTab('student-detail');
  };

  const handleOpenPlannerForStudent = (sId: string) => {
    if (currentUser.role !== 'TEACHER') return;
    setSelectedStudentId(sId);
    setActiveTab('teacher-planner');
  };

  const handleSelectClass = (cId: string) => {
    setSelectedClassId(cId);
    setActiveTab('admin-class-detail');
  };

  const handleNavigateToOverdueTasks = () => {
    setStudentTasksInitialFilter('OVERDUE');
    setActiveTab('student-tasks');
  };

  return (
    <div className="tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900" inert={isRestoringSession} aria-busy={isRestoringSession}>
      {isRestoringSession && <div role="status" className="fixed bottom-5 right-5 z-[100] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-lg">
        <img src="/images/tarhan-logo.png" alt="Özel Tarhan Koleji" className="h-9 w-9 object-contain" />
        <span className="text-sm font-semibold text-slate-700">Sayfa yenileniyor...</span>
      </div>}
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'student-detail') setSelectedStudentId(null);
          if (tab !== 'admin-class-detail') setSelectedClassId(null);
          if (tab !== 'student-tasks') setStudentTasksInitialFilter(null);
        }}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
        onNavigateToOverdueTasks={handleNavigateToOverdueTasks}
      />

      {!isRestoringSession && !hasSessionPreview && (syncStatus === 'SYNCING' || classResourceAssignmentsStatus === 'LOADING' || classResourceAssignmentsStatus === 'IDLE') && (
        <div role="status" className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-center text-sm text-slate-600">
          Veriler yükleniyor, lütfen bekleyiniz...
        </div>
      )}
      {/* Main Content Area */}
      <main className="tarhan-main flex-1">
        {/* TEACHER VIEWS */}
        {activeTab === 'teacher-dashboard' && (
          <TeacherDashboard
            onSelectStudent={handleSelectStudent}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'teacher-tasks' && (
          <TeacherTasksView onSelectStudent={handleSelectStudent} />
        )}

        {activeTab === 'teacher-students' && (
          <StudentList
            onSelectStudent={handleSelectStudent}
            onOpenPlannerForStudent={handleOpenPlannerForStudent}
          />
        )}

        {activeTab === 'student-detail' && selectedStudentId && (
          <StudentDetail
            studentId={selectedStudentId}
            onBack={() => setActiveTab('teacher-students')}
            onOpenPlanner={handleOpenPlannerForStudent}
            onOpenAssignResource={(sId) => {
              setSelectedStudentId(sId);
              setActiveTab('teacher-resources');
            }}
          />
        )}

        {activeTab === 'teacher-planner' && currentUser.role === 'TEACHER' && (
          <WeeklyPlanner initialStudentId={selectedStudentId || undefined} />
        )}

        {activeTab === 'teacher-resources' && (
          <ResourcesView initialSelectedStudentId={selectedStudentId || undefined} />
        )}

        {activeTab === 'teacher-reports' && (
          <TeacherReports onSelectStudent={handleSelectStudent} />
        )}

        {/* STUDENT VIEWS */}
        {activeTab === 'student-dashboard' && (
          <StudentDashboard onNavigateTab={setActiveTab} />
        )}

        {activeTab === 'student-tasks' && (
          <StudentTasksView initialFilter={studentTasksInitialFilter || undefined} />
        )}

        {activeTab === 'student-weekly' && (
          <StudentWeeklyProgram onOpenHomework={() => setActiveTab('student-tasks')} />
        )}

        {activeTab === 'student-resources' && (
          <StudentResourcesView />
        )}

        {activeTab === 'student-performance' && (
          <StudentPerformanceView />
        )}

        {/* INSTITUTE ADMIN VIEWS */}
        {activeTab === 'admin-dashboard' && (
          <InstituteDashboard
            onSelectClass={handleSelectClass}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'admin-teachers' && (
          <AdminTeachersView onNavigateTab={setActiveTab} />
        )}

        {activeTab === 'admin-classes' && (
          <AdminClassesView onSelectClass={handleSelectClass} />
        )}

        {activeTab === 'admin-students' && (
          <StudentList
            onSelectStudent={handleSelectStudent}
            onOpenPlannerForStudent={handleOpenPlannerForStudent}
          />
        )}

        {activeTab === 'admin-resources' && (
          <ResourcesView initialSelectedStudentId={selectedStudentId || undefined} />
        )}

        {activeTab === 'admin-tasks' && (
          <AdminTasksView />
        )}

        {activeTab === 'admin-reports' && (
          <TeacherReports onSelectStudent={handleSelectStudent} />
        )}

        {activeTab === 'admin-data-management' && <DataManagementView />}

        {activeTab === 'admin-class-detail' && selectedClassId && (
          <ClassDetailView
            classId={selectedClassId}
            onBack={() => setActiveTab('admin-dashboard')}
            onSelectStudent={handleSelectStudent}
          />
        )}
      </main>

      {/* Notifications Modal */}
      <NotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
      />

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-4 mt-auto">
        <div className="tarhan-footer-inner text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>Başakşehir Tarhan Koleji © 2026</span>
          <span className="text-slate-400">
            Öğrenci Takip Platformu
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <MainAppContent />
    </AppProvider>
  );
}
