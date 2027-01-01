import {lazyPanel, PanelRecovery} from './components/common/PanelRecovery';
import {StudentSchoolPortal} from './components/student/StudentSchoolPortal';
import type {SchoolLevel} from './utils/schoolLevelScope';
import React, { useState, useEffect, useRef } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { EducationCatalogPilot } from './components/common/EducationCatalogPilot';
import { TeacherSchoolPortalPreview } from './components/teacher/TeacherSchoolPortalPreview';
import { InstituteDashboard } from './components/admin/InstituteDashboard';
import { AdminEducationAccessView } from './components/admin/AdminEducationAccessView';
import { EducationDirectoryView, educationDirectoryEnabled } from './components/admin/EducationDirectoryView';
import { NotificationsModal } from './components/common/NotificationsModal';
import { LoginView } from './components/auth/LoginView';
import { ForcePasswordChangeView } from './components/auth/ForcePasswordChangeView';
import { resolveStudentNavigationTab } from './utils/studentNavigation';
import { useExamResultsFeatureStatus } from './hooks/useExamResultsFeatureStatus';
import { educationLevelPortalEnabled } from './hooks/useEducationLevelPortal';

const StudentList = lazyPanel(() => import('./components/teacher/StudentList').then(m => ({default: m.StudentList})));
const TaskModal = lazyPanel(() => import('./components/teacher/TaskModal').then(m => ({default: m.TaskModal})));
const StudentTodayTasksView = lazyPanel(() => import('./components/student/StudentTodayTasksView').then(m => ({default: m.StudentTodayTasksView})));
const StudentTasksView = lazyPanel(() => import('./components/student/StudentTasksView').then(m => ({default: m.StudentTasksView})));
const StudentWeeklyProgram = lazyPanel(() => import('./components/student/StudentWeeklyProgram').then(m => ({default: m.StudentWeeklyProgram})));
const StudentResourcesView = lazyPanel(() => import('./components/student/StudentResourcesView').then(m => ({default: m.StudentResourcesView})));
const HighSchoolHomeworkView = lazyPanel(() => import('./components/teacher/HighSchoolHomeworkView').then(m => ({default: m.HighSchoolHomeworkView})));
const ExamResultsPanel = lazyPanel(() => import('./components/common/ExamResultsPanel').then(m => ({default: m.ExamResultsPanel})));
const AdminSchoolExamWorkspace = lazyPanel(() => import('./components/admin/AdminSchoolExamWorkspace').then(m => ({default: m.AdminSchoolExamWorkspace})));
const AdminSchoolWorkspace = lazyPanel(() => import('./components/admin/AdminSchoolWorkspace').then(m => ({default: m.AdminSchoolWorkspace})));
const TeacherDashboard = lazyPanel(() => import('./components/teacher/TeacherDashboard').then(m => ({default: m.TeacherDashboard})));
const StudentDetail = lazyPanel(() => import('./components/teacher/StudentDetail').then(m => ({default: m.StudentDetail})));
const ResourcesView = lazyPanel(() => import('./components/teacher/ResourcesView').then(m => ({default: m.ResourcesView})));
const TeacherReports = lazyPanel(() => import('./components/teacher/TeacherReports').then(m => ({default: m.TeacherReports})));
const TeacherTasksView = lazyPanel(() => import('./components/teacher/TeacherTasksView').then(m => ({default: m.TeacherTasksView})));
const WeeklyPlanner = lazyPanel(() => import('./components/teacher/WeeklyPlanner').then(m => ({default: m.WeeklyPlanner})));
const StudentDashboard = lazyPanel(() => import('./components/student/StudentDashboard').then(m => ({default: m.StudentDashboard})));
const StudentPerformanceView = lazyPanel(() => import('./components/student/StudentPerformanceView').then(m => ({default: m.StudentPerformanceView})));
const AdminTeachersView = lazyPanel(() => import('./components/admin/AdminTeachersView').then(m => ({default: m.AdminTeachersView})));
const AdminClassesView = lazyPanel(() => import('./components/admin/AdminClassesView').then(m => ({default: m.AdminClassesView})));
const AdminTasksView = lazyPanel(() => import('./components/admin/AdminTasksView').then(m => ({default: m.AdminTasksView})));
const AdminStudentMembershipsView = lazyPanel(() => import('./components/admin/AdminStudentMembershipsView').then(m => ({default: m.AdminStudentMembershipsView})));
const ClassDetailView = lazyPanel(() => import('./components/admin/ClassDetailView').then(m => ({default: m.ClassDetailView})));
const DataManagementView = lazyPanel(() => import('./components/admin/DataManagementView').then(m => ({default: m.DataManagementView})));
const AdminExamResultsView = lazyPanel(() => import('./components/admin/AdminExamResultsView').then(m => ({default: m.AdminExamResultsView})));

const educationAssessmentsEnabled =
  (import.meta as ImportMeta & {env?: Record<string, string | undefined>}).env?.VITE_EDUCATION_LEVEL_ASSESSMENTS === 'true';

function EducationPortalScreen({title, children}: {title: string; children: React.ReactNode}) {
  const {logout, isLoggingOut} = useApp();
  return (
    <div className="tarhan-app-shell min-h-screen bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-8">
        <div className="flex items-center gap-3 font-semibold">
          <img src="/images/tarhan-logo-384.webp" alt="Özel Tarhan Koleji" className="h-11 w-11 object-contain" />
          <span>Tarhan360</span>
        </div>
        <button type="button" disabled={isLoggingOut} onClick={() => void logout()}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold focus-visible:outline-blue-700">
          {isLoggingOut ? 'Oturum kapatılıyor…' : 'Oturumu Kapat'}
        </button>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <h1 className="mb-4 text-3xl font-bold">{title}</h1>
        {children}
      </main>
    </div>
  );
}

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
  const { currentUser, isAuthenticated, isRestoringSession, retrySession, hasSessionPreview, syncStatus, classResourceAssignmentsStatus, teacherSchoolPortalPreview, adminSchoolPortalPreview, studentSchoolPortalPreview, educationPortal, legacyPortalOpen } = useApp();
  const {status, select, selecting, selectionError, retry} = educationPortal;
  const levels = status.kind === 'ready' ? status.selection.levels : [];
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
  const [managingEducationAccess, setManagingEducationAccess] = useState(false);
  const [managingEducationDirectory, setManagingEducationDirectory] = useState(false);
  const [highSchoolAssessment, setHighSchoolAssessment] = useState<'homework' | 'exams'>();
  const mainRef = useRef<HTMLElement>(null);
  const adminReturnTile = useRef<string | null>(null);
  const previousIdentityRef = useRef(`${currentUser.id}:${currentUser.role}`);

  useEffect(() => {
    const identity = `${currentUser.id}:${currentUser.role}`;
    const identityChanged = previousIdentityRef.current !== identity;
    previousIdentityRef.current = identity;
    const defaultTab = getDefaultTab(currentUser.role);

    if (identityChanged) {
      setActiveTab(defaultTab);
      adminReturnTile.current = null;
      setAdminSchoolLevel(null);
      setSelectedStudentId(null);
      setSelectedClassId(null);
      setManagingEducationAccess(false);
      setManagingEducationDirectory(false);
      setHighSchoolAssessment(undefined);
      window.scrollTo({ top: 0, left: 0 });
      return;
    }

    const saved = readSavedNavigation(currentUser.id);
    setActiveTab(resolveStudentNavigationTab(currentUser.role, saved.tab, defaultTab));
    setSelectedStudentId(saved.studentId || null);
    setSelectedClassId(saved.classId || null);
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    if (!isAuthenticated || isRestoringSession || !legacyPortalOpen) return;
    try { sessionStorage.setItem('lgs-navigation:' + currentUser.id, JSON.stringify({tab: activeTab, studentId: selectedStudentId, classId: selectedClassId})); } catch {}
  }, [isAuthenticated, isRestoringSession, legacyPortalOpen, currentUser.id, activeTab, selectedStudentId, selectedClassId]);

  const historyPop = useRef(false);
  useEffect(() => {
    if (!legacyPortalOpen) return;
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
  }, [activeTab, currentUser.id, currentUser.role, legacyPortalOpen]);
  useEffect(() => {
    if (!isAuthenticated || isRestoringSession || !legacyPortalOpen) return;
    const state = {lgsUser:currentUser.id,tab:activeTab,studentId:selectedStudentId,classId:selectedClassId};
    if (historyPop.current) {historyPop.current=false;return;}
    if (window.history.state?.lgsUser !== currentUser.id) window.history.replaceState(state,'');
    else if (window.history.state.tab !== activeTab
      || (activeTab === 'student-detail' && window.history.state.studentId !== selectedStudentId)
      || (activeTab === 'admin-class-detail' && window.history.state.classId !== selectedClassId)) window.history.pushState({...state,lgsPrevious:window.history.state.tab},'');
    else window.history.replaceState({...state,lgsPrevious:window.history.state.lgsPrevious},'');
  }, [isAuthenticated,isRestoringSession,legacyPortalOpen,currentUser.id,activeTab,selectedStudentId,selectedClassId]);

  useEffect(() => {
    if (!isAuthenticated || isRestoringSession || !legacyPortalOpen) return;
    const frame = window.requestAnimationFrame(() => {
      if (activeTab === 'admin-dashboard' && currentUser.role === 'INSTITUTE_ADMIN'
        && !managingEducationAccess && adminReturnTile.current) {
        const tile = Array.from<HTMLButtonElement>(mainRef.current?.querySelectorAll<HTMLButtonElement>('[data-home-tab]') ?? [])
          .find(button => button.dataset.homeTab === adminReturnTile.current);
        if (tile) {
          tile.focus({preventScroll: true});
          tile.scrollIntoView({block: 'nearest'});
          adminReturnTile.current = null;
          return;
        }
      }
      window.scrollTo({top: 0, left: 0, behavior: 'auto'});
      if (mainRef.current) mainRef.current.scrollTop = 0;
      mainRef.current?.querySelectorAll<HTMLElement>('[data-module-scroll-region]')
        .forEach((region) => { region.scrollTop = 0; });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isAuthenticated, isRestoringSession, legacyPortalOpen, activeTab, selectedStudentId, selectedClassId, managingEducationAccess, currentUser.role]);

  if (isRestoringSession) {
    return <div className="tarhan-app-shell min-h-screen flex flex-col items-center justify-center gap-4" role="status">
      <img src="/images/tarhan-logo-384.webp" alt="Özel Tarhan Koleji" className="h-24 w-24 object-contain" />
      <h1 className="text-xl font-bold text-slate-900">Başakşehir Tarhan Koleji</h1>
      <p className="text-sm text-slate-500">Tarhan360 · {portalLabel}</p>
    </div>;
  }

  // If user is not authenticated, display LoginView
  if (retrySession) {
    return <main className="tarhan-app-shell min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-bold text-slate-900">Oturum doğrulanamadı</h1>
      <p role="alert">Bağlantınızı kontrol edip tekrar deneyin.</p>
      <button type="button" onClick={retrySession} className="rounded-xl bg-blue-800 px-6 py-3 font-semibold text-white">Tekrar dene</button>
    </main>;
  }
  if (!isAuthenticated) {
    return (
      <div className="tarhan-app-shell min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900">
        <LoginView />
      </div>
    );
  }

  // If user is authenticated but must change initial password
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

  if (educationLevelPortalEnabled && status.kind === 'loading') {
    return <EducationPortalScreen title="Kademe erişimi">
      <p role="status" className="text-slate-600">Kademe yetkileri kontrol ediliyor…</p>
    </EducationPortalScreen>;
  }
  if (educationLevelPortalEnabled && status.kind === 'error') {
    return <EducationPortalScreen title="Kademe erişimi">
      <p role="alert" className="text-red-700">{status.message}</p>
      <button type="button" onClick={retry} className="mt-4 rounded-lg bg-blue-800 px-4 py-2 font-semibold text-white">
        Tekrar dene
      </button>
    </EducationPortalScreen>;
  }
  if (educationLevelPortalEnabled && status.kind === 'ready') {
    const directoryLevel = status.selection.activeLevel;
    if (educationDirectoryEnabled && directoryLevel && currentUser.role === 'INSTITUTE_ADMIN' && managingEducationDirectory) {
      return <EducationPortalScreen title={directoryLevel === 'HIGH_SCHOOL' ? 'Lise kayıtları' : 'Ortaokul kayıtları'}>
        <button type="button" onClick={() => setManagingEducationDirectory(false)}
          className="tarhan-button tarhan-button-secondary mb-4">Panele dön</button>
        <div key={directoryLevel}><EducationDirectoryView level={directoryLevel} /></div>
      </EducationPortalScreen>;
    }
    if (status.selection.activeLevel && currentUser.role === 'INSTITUTE_ADMIN' && managingEducationAccess) {
      return <EducationPortalScreen title="Kademe yetkileri">
        <button type="button" onClick={() => setManagingEducationAccess(false)}
          className="tarhan-button tarhan-button-secondary mb-4">Panele dön</button>
        <AdminEducationAccessView currentUserId={currentUser.id} onOwnAccessChanged={() => {
          setManagingEducationAccess(false);
          retry();
        }} />
      </EducationPortalScreen>;
    }
    if (status.selection.activeLevel === 'HIGH_SCHOOL') {
      if (educationAssessmentsEnabled && highSchoolAssessment) {
        const exams = highSchoolAssessment === 'exams';
        return <EducationPortalScreen title={exams ? 'Lise deneme sonuçları' : 'Lise test ödevleri'}>
          <button type="button" onClick={() => setHighSchoolAssessment(undefined)}
            className="tarhan-button tarhan-button-secondary mb-4">Panele dön</button>
          <PanelRecovery onHome={() => setHighSchoolAssessment(undefined)}>
          {exams && currentUser.role === 'INSTITUTE_ADMIN' ? <AdminExamResultsView scopedStudents />
            : exams && currentUser.role === 'STUDENT' ? <ExamResultsPanel />
              : <HighSchoolHomeworkView role={currentUser.role} showExamResults={exams} />}
          </PanelRecovery>
        </EducationPortalScreen>;
      }
      return <EducationPortalScreen title="Lise paneli">
        {educationAssessmentsEnabled && <>
          <button type="button" className="tarhan-button tarhan-button-primary mb-4 mr-2"
            onClick={() => setHighSchoolAssessment('homework')}>Test ödevleri</button>
          <button type="button" className="tarhan-button tarhan-button-secondary mb-4 mr-2"
            onClick={() => setHighSchoolAssessment('exams')}>Deneme sonuçları</button>
        </>}
        {currentUser.role === 'INSTITUTE_ADMIN' && educationDirectoryEnabled && (
          <button type="button" onClick={() => setManagingEducationDirectory(true)}
            className="tarhan-button tarhan-button-primary mb-4 mr-2">Lise kayıtları</button>
        )}
        {currentUser.role === 'INSTITUTE_ADMIN' && (
          <button type="button" onClick={() => setManagingEducationAccess(true)}
            className="tarhan-button tarhan-button-secondary mb-4 mr-2">Kademe yetkileri</button>
        )}
        {levels.includes('MIDDLE_SCHOOL') && (
          <button type="button" disabled={selecting} onClick={() => void select('MIDDLE_SCHOOL')}
            className="mb-4 rounded-lg border border-slate-300 bg-white px-4 py-2 font-semibold focus-visible:outline-blue-700">
            Ortaokula geç
          </button>
        )}
        {selectionError && <p role="alert" className="mb-3 text-red-700">{selectionError}</p>}
        <EducationCatalogPilot activeLevel="HIGH_SCHOOL" canCreateClass={false} alwaysOpen />
      </EducationPortalScreen>;
    }
    if (!status.selection.activeLevel) {
      return <EducationPortalScreen title={levels.length ? 'Kademe seçin' : 'Kademe erişimi'}>
        {levels.length ? (
          <div className="grid max-w-2xl gap-3 sm:grid-cols-2">
            {levels.map(level => (
              <button key={level} type="button" disabled={selecting} onClick={() => void select(level)}
                className="rounded-xl border border-slate-300 bg-white px-5 py-6 text-left text-lg font-semibold hover:border-blue-700 focus-visible:outline-blue-700 disabled:opacity-60">
                {level === 'MIDDLE_SCHOOL' ? 'Ortaokul' : 'Lise'}
              </button>
            ))}
          </div>
        ) : <p role="status" className="text-slate-600">Bu hesaba kademe erişimi tanımlanmamış. Kurum yöneticinize başvurun.</p>}
        {selectionError && <p role="alert" className="mt-4 text-red-700">{selectionError}</p>}
      </EducationPortalScreen>;
    }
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
    setActiveTab('teacher-planner');
  };

  const handleSelectClass = (cId: string) => {
    setSelectedClassId(cId);
    setActiveTab('admin-class-detail');
  };

  if (activeTab === 'teacher-task-create' && currentUser.role === 'TEACHER') {
    return <PanelRecovery onHome={() => setActiveTab(getDefaultTab(currentUser.role))}>
      <TaskModal isOpen fullScreen selectedStudentId={selectedStudentId || ''}
      onStudentChange={setSelectedStudentId}
      onClose={() => navigateBack(plannerReturnTab)}/>
    </PanelRecovery>;
  }

  return (
    <div className={`tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans antialiased selection:bg-blue-100 selection:text-blue-900${isResourceTab ? ' tarhan-resource-shell' : ''}${isTeacherDashboard ? ' tarhan-dashboard-shell' : ''}`} inert={isRestoringSession} aria-busy={isRestoringSession}>
      {/* Top Navigation */}
      <Navbar
        activeTab={activeTab}
        onBack={() => navigateBack(getDefaultTab(currentUser.role))}
        onOpenNotifications={() => setIsNotificationsOpen(true)}
      />
      {educationLevelPortalEnabled && isAuthenticated && !isRestoringSession && (
        <div key={currentUser.id}>
          {educationDirectoryEnabled && currentUser.role === 'INSTITUTE_ADMIN' && (
            <div className="mx-auto mt-3 w-[calc(100%-2rem)] max-w-5xl">
              <button type="button" onClick={() => setManagingEducationDirectory(true)}
                className="tarhan-button tarhan-button-secondary">Kademe kayıtları</button>
            </div>
          )}
          {levels.includes('HIGH_SCHOOL') && (
            <div className="mx-auto mt-3 flex w-[calc(100%-2rem)] max-w-5xl flex-wrap items-center justify-between gap-2 px-1">
              <span className="text-sm font-semibold text-slate-700">Ortaokul</span>
              <button type="button" disabled={selecting} onClick={() => void select('HIGH_SCHOOL')}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold focus-visible:outline-blue-700">
                Liseye geç
              </button>
              {selectionError && <p role="alert" className="w-full text-sm text-red-700">{selectionError}</p>}
            </div>
          )}
          <EducationCatalogPilot activeLevel="MIDDLE_SCHOOL" canCreateClass={currentUser.role === 'INSTITUTE_ADMIN'} />
        </div>
      )}

      {!isRestoringSession && !hasSessionPreview && (syncStatus === 'SYNCING' || classResourceAssignmentsStatus === 'LOADING' || classResourceAssignmentsStatus === 'IDLE') && (
        <div role="status" className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-center text-sm text-slate-600">
          Veriler yükleniyor, lütfen bekleyiniz...
        </div>
      )}
      {/* Main Content Area */}
      <main ref={mainRef} className="tarhan-main flex-1" data-active-tab={activeTab}>
        <PanelRecovery key={currentUser.id + ':' + activeTab} onHome={() => {
          setSelectedStudentId(null);
          setSelectedClassId(null);
          setActiveTab(getDefaultTab(currentUser.role));
        }}>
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
            onBack={() => navigateBack(currentUser.role === 'INSTITUTE_ADMIN' ? 'admin-reports' : 'teacher-students')}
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
        {currentUser.role === 'INSTITUTE_ADMIN' && <>
        {activeTab === 'admin-dashboard' && (
          <InstituteDashboard
            onSelectClass={handleSelectClass}
            onNavigateTab={tab => { adminReturnTile.current = tab; setActiveTab(tab); }}
            onManageEducationAccess={educationLevelPortalEnabled ? () => {
              adminReturnTile.current = 'admin-education-access';
              setManagingEducationAccess(true);
            } : undefined}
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
          adminSchoolPortalPreview ? <AdminSchoolExamWorkspace key={currentUser.id} preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel}/> : <AdminExamResultsView />
        )}

        {activeTab === 'admin-resources' && (
          adminSchoolPortalPreview && currentUser.role==='INSTITUTE_ADMIN' ? <AdminSchoolWorkspace key={currentUser.id+':resources'} kind="RESOURCES" preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel}/> : <ResourcesView initialSelectedStudentId={selectedStudentId || undefined} />
        )}

        {activeTab === 'admin-tasks' && (
          <AdminTasksView preferredLevel={adminSchoolLevel} onLevelChange={setAdminSchoolLevel} />
        )}

        {activeTab === 'admin-student-memberships' && currentUser.role === 'INSTITUTE_ADMIN' && (
          <AdminStudentMembershipsView />
        )}

        {activeTab === 'admin-reports' && (
          <TeacherReports onSelectStudent={handleSelectStudent} />
        )}

        {activeTab === 'admin-data-management' && <DataManagementView onNavigate={setActiveTab} />}

        {activeTab === 'admin-class-detail' && selectedClassId && (
          <ClassDetailView
            classId={selectedClassId}
            onBack={() => navigateBack('admin-dashboard')}
            onSelectStudent={handleSelectStudent}
          />
        )}
        </>}
        </PanelRecovery>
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

class PanelBoundary extends React.Component<{children: React.ReactNode}> {
  declare readonly props: {children: React.ReactNode};
  state = {failed: false};

  static getDerivedStateFromError() {
    return {failed: true};
  }

  render() {
    if (this.state.failed) {
      return (
        <div role="alert" className="p-6 text-center">
          <p>Panel yüklenemedi. Bağlantınızı kontrol edin.</p>
          <button className="mt-3 underline" onClick={() => window.location.reload()}>Yeniden yükle</button>
        </div>
      );
    }
    return (
      <React.Suspense fallback={<div role="status" className="p-6 text-center">Yükleniyor…</div>}>
        {this.props.children}
      </React.Suspense>
    );
  }
}

export default function App() {
  return (
    <AppProvider>
      <PanelBoundary>
        <MainAppContent />
      </PanelBoundary>
    </AppProvider>
  );
}


