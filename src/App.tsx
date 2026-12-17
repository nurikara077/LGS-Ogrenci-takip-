import {StudentSchoolPortal} from './components/student/StudentSchoolPortal';
import {AdminSchoolWorkspace} from './components/admin/AdminSchoolWorkspace';
import type {SchoolLevel} from './utils/schoolLevelScope';
import React, { useState, useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { TeacherSchoolPortalPreview } from './components/teacher/TeacherSchoolPortalPreview';
import { StudentList } from './components/teacher/StudentList';
import { StudentDetail } from './components/teacher/StudentDetail';
import { TaskModal } from './components/teacher/TaskModal';
import { ResourcesView } from './components/teacher/ResourcesView';
import { TeacherReports } from './components/teacher/TeacherReports';
import { TeacherTasksView } from './components/teacher/TeacherTasksView';
import { WeeklyPlanner } from './components/teacher/WeeklyPlanner';
import { StudentTodayTasksView } from './components/student/StudentTodayTasksView';
import { StudentTasksView } from './components/student/StudentTasksView';
import { StudentDashboard } from './components/student/StudentDashboard';
import { StudentWeeklyProgram } from './components/student/StudentWeeklyProgram';
import { StudentResourcesView } from './components/student/StudentResourcesView';
import { StudentPerformanceView } from './components/student/StudentPerformanceView';
import { InstituteDashboard } from './components/admin/InstituteDashboard';
import { AdminTeachersView } from './components/admin/AdminTeachersView';
import { AdminClassesView } from './components/admin/AdminClassesView';
import { AdminTasksView } from './components/admin/AdminTasksView';
import { AdminStudentMembershipsView } from './components/admin/AdminStudentMembershipsView';
import { ClassDetailView } from './components/admin/ClassDetailView';
import { DataManagementView } from './components/admin/DataManagementView';
import { AdminExamResultsView } from './components/admin/AdminExamResultsView';
import { NotificationsModal } from './components/common/NotificationsModal';
import { LoginView } from './components/auth/LoginView';
import { ForcePasswordChangeView } from './components/auth/ForcePasswordChangeView';
import { resolveStudentNavigationTab } from './utils/studentNavigation';
import { useExamResultsFeatureStatus } from './hooks/useExamResultsFeatureStatus';

function readSavedNavigation(userId: string): {tab?: string; studentId?: string; classId?: string} {
  try { return JSON.parse(sessionStorage.getItem('lgs-navigation:' + userId) || '{}'); } catch { return {}; }
}

function getDefaultTab(role: string): string {
  return role === 'STUDENT'
    ? 'student-dashboard'
    : role === 'INSTITUTE_ADMIN'
      ? 'admin-dashboard'
      : 'teacher-dashboard';
}

function getPortalLabel(role: string): string {
  return role === 'STUDENT'
    ? 'Öğrenci Portalı'
    : role === 'INSTITUTE_ADMIN'
      ? 'Yönetim Portalı'
      : 'Öğretmen Portalı';
}

function MainAppContent() {
  const { currentUser, isAuthenticated, isRestoringSession, hasSessionPreview, syncStatus, classResourceAssignmentsStatus, teacherSchoolPortalPreview, adminSchoolPortalPreview, studentSchoolPortalPreview } = useApp();
  const isolatedSchoolPortal=teacherSchoolPortalPreview||studentSchoolPortalPreview;
  const portalLabel = getPortalLabel(currentUser.role);
  const {enabled: examResultsEnabled} = useExamResultsFeatureStatus();

  // Navigation tab state
  const [activeTab, setActiveTab] = useState<string>(() => (
    resolveStudentNavigationTab(
      currentUser.role,
      readSavedNavigation(currentUser.id).tab,
      getDefaultTab(currentUser.role),
    )
  ));
  const isResourceTab = ['teacher-resources', 'student-resources', 'admin-resources'].includes(activeTab) && !(adminSchoolPortalPreview && activeTab==='admin-resources');
  const isTeacherDashboard = currentUser.role === 'TEACHER' && activeTab === 'teacher-dashboard';

  useEffect(() => {
    if (activeTab === 'admin-exam-results' && examResultsEnabled === false) {
      setActiveTab('admin-dashboard');
    }
  }, [activeTab, examResultsEnabled]);

  const [adminSchoolLevel,setAdminSchoolLevel] = useState<SchoolLevel|null>(null);
  const [plannerReturnTab, setPlannerReturnTab] = useState('teacher-dashboard');
  const [teacherTasksInitialFilter, setTeacherTasksInitialFilter] = useState<'ALL' | 'IN_PROGRESS' | 'OVERDUE' | 'PENDING_VERIFICATION'>('ALL');

  // Drill-down states
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(() => readSavedNavigation(currentUser.id).studentId || null);
  const [selectedClassId, setSelectedClassId] = useState<string | null>(() => readSavedNavigation(currentUser.id).classId || null);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState<boolean>(false);
  const mainRef = useRef<HTMLElement>(null);
  const previousIdentityRef = useRef(`${currentUser.id}:${currentUser.role}`);

  useEffect(() => {
    const identity = `${currentUser.id}:${currentUser.role}`;
    const identityChanged = previousIdentityRef.current !== identity;
    previousIdentityRef.current = identity;
    const defaultTab = getDefaultTab(currentUser.role);

    if (identityChanged) {
      setActiveTab(defaultTab);
      setAdminSchoolLevel(null);
      setSelectedStudentId(null);
      setSelectedClassId(null);
      window.scrollTo({ top: 0, left: 0 });
      return;
    }

    const saved = readSavedNavigation(currentUser.id);
    setActiveTab(resolveStudentNavigationTab(currentUser.role, saved.tab, defaultTab));
    setSelectedStudentId(saved.studentId || null);
    setSelectedClassId(saved.classId || null);
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!isAuthenticated || isRestoringSession || isolatedSchoolPortal) return;
    try { sessionStorage.setItem('lgs-navigation:' + currentUser.id, JSON.stringify({tab: activeTab, studentId: selectedStudentId, classId: selectedClassId})); } catch {}
  }, [isAuthenticated, isRestoringSession, currentUser.id, activeTab, selectedStudentId, selectedClassId, isolatedSchoolPortal]);

  const historyPop = useRef(false);
  useEffect(() => {
    if (isolatedSchoolPortal) return;
    const handlePop = (event: PopStateEvent) => {
      if (event.state?.lgsUser !== currentUser.id) return;
      if (event.state?.studentResourceNavigation === true && event.state.tab === activeTab) return;
      historyPop.current = true;
      setActiveTab(resolveStudentNavigationTab(
        currentUser.role,
        event.state.tab,
        getDefaultTab(currentUser.role),
      ));
      setSelectedStudentId(event.state.studentId || null);
      setSelectedClassId(event.state.classId || null);
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [activeTab, currentUser.id, isolatedSchoolPortal]);
  useEffect(() => {
    if (!isAuthenticated || isRestoringSession || isolatedSchoolPortal) return;
    const state = {lgsUser:currentUser.id,tab:activeTab,studentId:selectedStudentId,classId:selectedClassId};
    if (historyPop.current) {historyPop.current=false;return;}
    if (window.history.state?.lgsUser !== currentUser.id) window.history.replaceState(state,'');
    else if (window.history.state.tab !== activeTab
      || (activeTab === 'student-detail' && window.history.state.studentId !== selectedStudentId)
      || (activeTab === 'admin-class-detail' && window.history.state.classId !== selectedClassId)) window.history.pushState({...state,lgsPrevious:window.history.state.tab},'');
    else window.history.replaceState({...state,lgsPrevious:window.history.state.lgsPrevious},'');
  }, [isAuthenticated,isRestoringSession,currentUser.id,activeTab,selectedStudentId,selectedClassId,isolatedSchoolPortal]);

  useEffect(() => {
    if (!isAuthenticated || isRestoringSession) return;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({top: 0, left: 0, behavior: 'auto'});
      if (mainRef.current) mainRef.current.scrollTop = 0;
      mainRef.current?.querySelectorAll<HTMLElement>('[data-module-scroll-region]')
        .forEach((region) => { region.scrollTop = 0; });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isAuthenticated, isRestoringSession, activeTab, selectedStudentId, selectedClassId]);

  if (isRestoringSession && (!hasSessionPreview || isolatedSchoolPortal || adminSchoolPortalPreview || currentUser.role === 'TEACHER' || currentUser.role === 'STUDENT')) {
    return <div className="tarhan-app-shell min-h-screen flex flex-col items-center justify-center gap-4" role="status">
      <img src="/images/tarhan-logo.png" alt="Özel Tarhan Koleji" className="h-24 w-24 object-contain" />
      <h1 className="text-xl font-bold text-slate-900">Başakşehir Tarhan Koleji</h1>
      <p className="text-sm text-slate-500">Tarhan360 · {portalLabel}</p>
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

  // Only a verified, authenticated session can opt into the isolated portal.
  if (isAuthenticated && currentUser.role === 'TEACHER' && teacherSchoolPortalPreview) {
    return <TeacherSchoolPortalPreview key={currentUser.id} />;
  }

  if (isAuthenticated && currentUser.role === 'STUDENT' && studentSchoolPortalPreview) {
    return <StudentSchoolPortal key={currentUser.id} />;
  }

  const navigateBack = (fallback: string) => {
    if (window.history.state?.lgsUser === currentUser.id && window.history.state?.lgsPrevious) window.history.back();
    else setActiveTab(fallback);
  };

  const handleSelectStudent = (sId: string) => {
    setSelectedStudentId(sId);
    setActiveTab('student-detail');
  };

  const handleOpenPlannerForStudent = (sId: string) => {
    if (currentUser.role !== 'TEACHER') return;
    setPlannerReturnTab(activeTab);
    setSelectedStudentId(sId);
    setActiveTab('teacher-task-create');
  };

  const handleSelectClass = (cId: string) => {
    setSelectedClassId(cId);
    setActiveTab('admin-class-detail');
  };

  if (activeTab === 'teacher-task-create' && currentUser.role === 'TEACHER') {
    return <TaskModal isOpen fullScreen selectedStudentId={selectedStudentId || ''}
      onStudentChange={setSelectedStudentId}
      onClose={() => navigateBack(plannerReturnTab)}/>;
  }

  return (
    <div className={`tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900${isResourceTab ? ' tarhan-resource-shell' : ''}${isTeacherDashboard ? ' tarhan-dashboard-shell' : ''}`} inert={isRestoringSession} aria-busy={isRestoringSession}>
      {isRestoringSession && <div role="status" className="fixed bottom-5 right-5 z-[100] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-lg">
        <img src="/images/tarhan-logo.png" alt="Özel Tarhan Koleji" className="h-9 w-9 object-contain" />
        <span className="text-sm font-semibold text-slate-700">Sayfa yenileniyor...</span>
      </div>}
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        onBack={() => navigateBack(getDefaultTab(currentUser.role))}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />

      {!isRestoringSession && !hasSessionPreview && (syncStatus === 'SYNCING' || classResourceAssignmentsStatus === 'LOADING' || classResourceAssignmentsStatus === 'IDLE') && (
        <div role="status" className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-center text-sm text-slate-600">
          Veriler yükleniyor, lütfen bekleyiniz...
        </div>
      )}
      {/* Main Content Area */}
      <main ref={mainRef} className="tarhan-main flex-1" data-active-tab={activeTab}>
        {/* TEACHER VIEWS */}
        {activeTab === 'teacher-dashboard' && (
          <TeacherDashboard
            onNavigateTab={(tab, taskFilter) => {
              if (tab === 'teacher-planner' || tab === 'teacher-task-create') {
                setPlannerReturnTab(activeTab);
                setSelectedStudentId(null);
              }
              if (tab === 'teacher-tasks') setTeacherTasksInitialFilter(taskFilter ?? 'ALL');
              setActiveTab(tab);
            }}
          />
        )}

        {activeTab === 'teacher-tasks' && (
          <TeacherTasksView onSelectStudent={handleSelectStudent} initialFilter={teacherTasksInitialFilter} />
        )}

        {activeTab === 'teacher-given-assignments' && currentUser.role === 'TEACHER' && (
          <TeacherTasksView mode="GIVEN_ONLY" />
        )}

        {activeTab === 'teacher-planner' && currentUser.role === 'TEACHER' && (
          <WeeklyPlanner initialStudentId={selectedStudentId || undefined} />
        )}

        {activeTab === 'teacher-students' && (
          <StudentList
            onSelectStudent={handleSelectStudent}
          />
        )}

        {activeTab === 'student-detail' && selectedStudentId && (
          <StudentDetail
            studentId={selectedStudentId}
            onBack={() => navigateBack('teacher-students')}
            onOpenPlanner={handleOpenPlannerForStudent}
            onOpenAssignResource={(sId) => {
              setSelectedStudentId(sId);
              setActiveTab('teacher-resources');
            }}
          />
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
          <StudentTodayTasksView />
        )}

        {activeTab === 'student-all-tasks' && (
          <StudentTasksView key="all" initialFilter="ALL" />
        )}

        {activeTab === 'student-overdue' && (
          <StudentTasksView key="overdue" initialFilter="OVERDUE" />
        )}

        {activeTab === 'student-completed' && (
          <StudentTasksView key="completed" initialFilter="COMPLETED" />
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
          adminSchoolPortalPreview && currentUser.role==='INSTITUTE_ADMIN' ? <AdminSchoolWorkspace key={currentUser.id+':teachers'} kind="TEACHERS" preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel}/> : <AdminTeachersView onNavigateTab={setActiveTab} />
        )}

        {activeTab === 'admin-classes' && (
          adminSchoolPortalPreview && currentUser.role==='INSTITUTE_ADMIN' ? <AdminSchoolWorkspace key={currentUser.id+':classes'} kind="CLASSES" preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel}/> : <AdminClassesView onSelectClass={handleSelectClass} />
        )}

        {activeTab === 'admin-students' && (
          adminSchoolPortalPreview && currentUser.role==='INSTITUTE_ADMIN' ? <AdminSchoolWorkspace key={currentUser.id+':students'} kind="STUDENTS" preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel}/> : <StudentList onSelectStudent={handleSelectStudent}/>
        )}

        {activeTab === 'admin-exam-results' && currentUser.role === 'INSTITUTE_ADMIN' && examResultsEnabled === true && (
          <AdminExamResultsView />
        )}

        {activeTab === 'admin-resources' && (
          adminSchoolPortalPreview && currentUser.role==='INSTITUTE_ADMIN' ? <AdminSchoolWorkspace key={currentUser.id+':resources'} kind="RESOURCES" preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel}/> : <ResourcesView initialSelectedStudentId={selectedStudentId || undefined} />
        )}

        {activeTab === 'admin-tasks' && (
          <AdminTasksView />
        )}

        {activeTab === 'admin-student-memberships' && currentUser.role === 'INSTITUTE_ADMIN' && (
          <AdminStudentMembershipsView />
        )}

        {activeTab === 'admin-reports' && (
          <TeacherReports onSelectStudent={handleSelectStudent} />
        )}

        {activeTab === 'admin-data-management' && <DataManagementView />}

        {activeTab === 'admin-class-detail' && selectedClassId && (
          <ClassDetailView
            classId={selectedClassId}
            onBack={() => navigateBack('admin-dashboard')}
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
        <div className="tarhan-footer-inner text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <span>Başakşehir Tarhan Koleji © 2026</span>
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


