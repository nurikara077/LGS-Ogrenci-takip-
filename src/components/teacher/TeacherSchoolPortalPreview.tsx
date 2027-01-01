import {lazyPanel, PanelRecovery} from '../common/PanelRecovery';
import {usePortalHistory} from '../../hooks/usePortalHistory';
import {SchoolNotificationsDialog,useSchoolNotifications} from '../common/SchoolNotifications';
import React, {useCallback, useEffect, useState} from 'react';
import {ArrowUpRight, Pencil, Plus, ClipboardList, Clock3, CircleAlert, ArrowRight, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, Library, RefreshCw, Users} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {Navbar} from '../Navbar';
import {schoolToday} from '../../utils/teacherCompletion';
import {post as postHomework,fetchSchoolHomework} from '../../utils/teacherHomeworkRequest';
import {countHomeworkRows,type HomeworkCounts} from '../../utils/teacherSchoolHomeworkStatus';
import {YksCountdown} from '../common/YksCountdown';
import {LgsCountdown} from '../common/LgsCountdown';
import {formatFullTurkishDate, getLocalToday} from '../../utils/dateUtils';
import {SchoolAccessDenied,SCHOOL_LEVEL_LABELS, type SchoolLevel} from '../../utils/schoolLevelScope';
import {parseTeacherPortalSnapshot, type TeacherPortalSnapshot} from '../../utils/teacherSchoolPortal';

const TeacherHistory = lazyPanel(() => import('./TeacherSchoolLearning').then(m => ({default: m.TeacherHistory})));
const TeacherSubjects = lazyPanel(() => import('./TeacherSchoolLearning').then(m => ({default: m.TeacherSubjects})));
const TeacherDay = lazyPanel(() => import('./TeacherSchoolLearning').then(m => ({default: m.TeacherDay})));
const TeacherWeeklyQuestions = lazyPanel(() => import('./TeacherSchoolLearning').then(m => ({default: m.TeacherWeeklyQuestions})));
const TeacherSchoolWeekly = lazyPanel(() => import('./TeacherSchoolLearning').then(m => ({default: m.TeacherSchoolWeekly})));
const TeacherSchoolReports = lazyPanel(() => import('./TeacherSchoolLearning').then(m => ({default: m.TeacherSchoolReports})));
const TeacherSchoolResources = lazyPanel(() => import('./TeacherSchoolResources').then(m => ({default: m.TeacherSchoolResources})));
const TeacherStudentBooks = lazyPanel(() => import('./TeacherSchoolResources').then(m => ({default: m.TeacherStudentBooks})));
const TeacherSchoolAssignmentForm = lazyPanel(() => import('./TeacherSchoolAssignmentForm').then(m => ({default: m.TeacherSchoolAssignmentForm})));
const TeacherSchoolHomeworkPreview = lazyPanel(() => import('./TeacherSchoolHomeworkPreview').then(m => ({default: m.TeacherSchoolHomeworkPreview})));
const TeacherSchoolExamResults = lazyPanel(() => import('./TeacherSchoolExamResults').then(m => ({default: m.TeacherSchoolExamResults})));

function TeacherDashboardSkeleton() {
  // No portal data or interactive elements until the current request succeeds.
  const cards = (className: string) => [0, 1, 2, 3].map(index => (
    <div key={index} className={className}>
      <span className="teacher-placeholder teacher-placeholder-icon" />
      <span className="teacher-placeholder-copy">
        <span className="teacher-placeholder w-2/3" />
        <span className="teacher-placeholder w-full" />
      </span>
    </div>
  ));
  return (
    <div className="teacher-skeleton" aria-hidden="true">
      <div className="student-homework-card tarhan-teacher-homework-card">
        <div className="student-homework-top">
          <span className="teacher-placeholder teacher-placeholder-icon" />
          <div className="tarhan-teacher-homework-actions">
            <span className="teacher-placeholder teacher-placeholder-action" />
            <span className="teacher-placeholder teacher-placeholder-action" />
          </div>
        </div>
        <span className="teacher-placeholder mt-3 h-6 w-36" />
        <span className="teacher-placeholder mt-3 w-2/3 max-w-72" />
        <span className="teacher-placeholder mt-6 w-24" />
        <div className="tarhan-teacher-task-metrics">
          {cards('tarhan-teacher-task-metric is-active')}
        </div>
        <span className="teacher-placeholder mt-5 ml-auto w-28" />
      </div>
      <span className="teacher-placeholder mb-4 h-5 w-40" />
      <div className="student-dashboard-links tarhan-teacher-dashboard-links">
        {cards('student-dashboard-link-card')}
      </div>
    </div>
  );
}

export async function fetchTeacherPortalPreview(level: SchoolLevel | null, signal: AbortSignal, detailStudentId?:string): Promise<TeacherPortalSnapshot> {
  const res = await fetch('/api/data', {
    method:'POST', credentials:'same-origin', cache:'no-store', signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'teacher-school-portal-preview',educationLevel:level,detailStudentId}),
  });
  if (res.status===403) throw new SchoolAccessDenied();
  if (!res.ok) throw new Error('Kademe doğrulanamadı.');
  const payload: unknown = await res.json();
  if (!payload || typeof payload !== 'object' || !('success' in payload) || payload.success !== true || !('data' in payload)) {
    throw new Error('Kademe doğrulanamadı.');
  }
  return parseTeacherPortalSnapshot(payload.data,level,detailStudentId);
}

/** Separate staging UI: no legacy collections, caches or detail routes. Homework writes use scoped RPCs. */
export function TeacherSchoolPortalPreview() {
  const {currentUser} = useApp();
  // Navigation only. The server validates access before any saved choice is used.
  const storageKey = 'lgs-navigation:teacher-level:' + currentUser.id;
  const [request,setRequest] = useState<{level:SchoolLevel|null; revision:number;studentId?:string}>({level:null,revision:0});
  const [snapshot,setSnapshot] = useState<TeacherPortalSnapshot|null>(null);
  const [failure,setFailure] = useState('');
  const [verifiedLevels,setVerifiedLevels] = useState<SchoolLevel[]>([]);
  const [view,setView] = useState<'dashboard'|'prior'|'detail'|'students'|'homework'|'resources'|'weekly'|'reports'|'exams'>('dashboard');
  const [detailSection,setDetailSection]=useState<'summary'|'subjects'|'books'|'history'>('summary');
  const [priorSaved,setPriorSaved]=useState(false);
  const [dailyDate,setDailyDate]=useState<string|null>(null);
  const [assigning,setAssigning]=useState(false);
  const [assigned,setAssigned]=useState(false);
  const [weeklyStudent,setWeeklyStudent]=useState<string|null>(null);
  const previousView=React.useRef(view);
  React.useLayoutEffect(()=>{
    // Reset dashboard navigation before paint, without overriding list restoration.
    if(previousView.current==='dashboard' && view!=='dashboard'){
      window.scrollTo({top:0,left:0,behavior:'instant'});
    }
    previousView.current=view;
  },[view]);
  const listPosition=React.useRef<number|null>(null);
  React.useLayoutEffect(()=>{
    if(view==='students'&&snapshot&&listPosition.current!==null){
      window.scrollTo({top:listPosition.current,left:0,behavior:'instant'});
      listPosition.current=null;
    }
  },[view,snapshot]);
  const [reportStudent,setReportStudent] = useState<string|null>(null);
  const [query,setQuery] = useState('');
  const [reviewId,setReviewId]=useState<string|null>(null);
  const [homeworkBusy,setHomeworkBusy] = useState(false);
  const [notificationsOpen,setNotificationsOpen] = useState(false);
  const load = useCallback((level:SchoolLevel|null, resetNavigation:boolean,studentId?:string) => {
    setSnapshot(null);
    setFailure('');
    if (resetNavigation) {setReviewId(null);setPriorSaved(false);setDetailSection('summary');setDailyDate(null);setWeeklyStudent(null);listPosition.current=null;setAssigning(false);setAssigned(false);setNotificationsOpen(false);setView('dashboard');setReportStudent(null);setQuery('');window.scrollTo({top:0,left:0});}
    setRequest(previous => ({level,studentId,revision:previous.revision+1}));
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void fetchTeacherPortalPreview(request.level,controller.signal,request.studentId).then(result => {
      if (controller.signal.aborted) return;
      const levels = result.access.allowedLevels;
      setVerifiedLevels(levels);
      if (request.level === null && levels.length > 1) {
        let saved: SchoolLevel | undefined;
        try {
          const value = request.revision === 0 ? sessionStorage.getItem(storageKey) : null;
          saved = levels.find(level => level === value);
        } catch { /* Ask again when session storage is unavailable. */ }
        const initialLevel = saved ?? 'MIDDLE_SCHOOL';
        if (initialLevel !== result.educationLevel) {
          load(initialLevel,true);
          return;
        }
      }
      try {
        if (levels.length > 1 && request.level) sessionStorage.setItem(storageKey,request.level);
        else if (levels.length < 2) sessionStorage.removeItem(storageKey);
      } catch { /* The active selection still works in memory. */ }
      setSnapshot(result);
    }).catch(e => {
      if (!controller.signal.aborted) {setSnapshot(null);setVerifiedLevels([]);setFailure(e instanceof SchoolAccessDenied?e.message:'Kademe ve öğrenci bilgileri alınamadı. Lütfen tekrar deneyin.');}
    });
    return () => controller.abort();
  }, [request,storageKey,load]);
  // Each refresh revalidates current assignments. Clear rows before querying;
  // a failed or revoked level never leaves an old list on screen.
  useEffect(() => {
    if (!snapshot || view==='prior' || (assigning && snapshot.students.some(s=>s.id===reportStudent)) || notificationsOpen || (view === 'homework' || view === 'resources' || view === 'weekly' || view === 'reports' || view === 'exams')) return;
    const refresh = () => {
      if(document.visibilityState==='hidden')return;
      if(view==='students')listPosition.current=window.scrollY;
      load(snapshot.educationLevel,false,view==='detail'?reportStudent??undefined:undefined);
    };
    const interval = window.setInterval(refresh,30000);
    window.addEventListener('focus',refresh);
    return () => {window.clearInterval(interval);window.removeEventListener('focus',refresh);};
  },[snapshot,load,view,notificationsOpen,reportStudent,assigning]);
  const selectedLevel = snapshot?.educationLevel ?? null;
  const schoolNotifications = useSchoolNotifications(selectedLevel,currentUser.id);
  const switchLevel = (level:SchoolLevel) => {
    if (homeworkBusy || !snapshot?.access.allowedLevels.includes(level) || level === selectedLevel) return;
    load(level,true);
  };
  type Shortcut = 'ALL'|'CREATE'|'ACTIVE'|'PENDING'|'OVERDUE';
  const [shortcut,setShortcut]=useState<Shortcut>('ALL');
  const [summary,setSummary]=useState<{level:SchoolLevel;counts:HomeworkCounts|null;total?:number}|null>(null);
  useEffect(()=>{
    setSummary(null);
    if(!selectedLevel || view!=='dashboard')return;
    const c=new AbortController();
    void fetchSchoolHomework(selectedLevel,c.signal).then(homework=>{
      if(!c.signal.aborted)setSummary({level:selectedLevel,counts:countHomeworkRows(homework.tasks,schoolToday()),total:homework.taskCount});
    }).catch(()=>{if(!c.signal.aborted)setSummary({level:selectedLevel,counts:null});});
    return ()=>c.abort();
  },[selectedLevel,view,snapshot]);
  const metrics=summary?.level===selectedLevel?summary?.counts:null;
  const summaryFailed=summary?.level===selectedLevel&&summary?.counts===null;
  const metricHint=(hint:string)=>summaryFailed?'Özet alınamadı':metrics?hint:'Yükleniyor…';
  const openHomework=(entry:Shortcut)=>{
    setShortcut(entry);
    setView('homework');
    window.scrollTo({top:0,left:0});
  };
  const detail = view === 'detail' ? snapshot?.students.find(student => student.id === reportStudent) : null;
  const profile = detail && snapshot?.detail?.id===detail.id ? snapshot.detail : undefined;
  const finishPrior=(saved:boolean)=>{
    setPriorSaved(saved);setView('detail');
    load(selectedLevel,false,reportStudent??undefined);
  };
  const backToStudents = () => {
    setPriorSaved(false);setDetailSection('summary');setDailyDate(null);
    setAssigning(false);setAssigned(false);
    setSnapshot(current=>current?{...current,detail:undefined}:null);
    setReportStudent(null);
    setView('students');
    if(weeklyStudent){
      setWeeklyStudent(null);
      load(selectedLevel,false);
    }
  };
  usePortalHistory(selectedLevel ?? request.level, 'dashboard',
    {view,reportStudent,weeklyStudent,shortcut,query,detailSection,dailyDate,reviewId,nested:!!reviewId}, homeworkBusy, entry=>{
      setAssigning(false);setAssigned(false);setNotificationsOpen(false);setPriorSaved(false);
      setReviewId(entry.reviewId);setView(entry.view);setReportStudent(entry.reportStudent);setWeeklyStudent(entry.weeklyStudent);
      setShortcut(entry.shortcut);setQuery(entry.query);setDetailSection(entry.detailSection);setDailyDate(entry.dailyDate);
      if (entry.view === 'detail' || entry.view === 'prior' || entry.view === 'dashboard' || entry.view === 'students') {
        load(selectedLevel ?? request.level,false,
          entry.view === 'detail' || entry.view === 'prior' ? entry.reportStudent ?? undefined : undefined);
      }
    });
  const studentLinks = (id:string) => <>
    <button type="button" className="rounded-lg border px-2 py-1 text-xs text-blue-900" onClick={()=>{
      if(!selectedLevel||!snapshot?.students.some(s=>s.id===id))return;
      if(view==='students')listPosition.current=window.scrollY;
      setWeeklyStudent(id);
      setReportStudent(null);
      setView('weekly');
      load(selectedLevel,false);
      window.scrollTo({top:0,left:0});
    }}>Haftalık Programını Aç</button>
    <button type="button" onClick={()=>{setSnapshot(current=>current?{...current,detail:undefined}:null);setReportStudent(id);setView('reports');}} className="rounded-lg border px-2 py-1 text-xs text-blue-900">Çalışma raporu</button>
    <button type="button" onClick={()=>{setSnapshot(current=>current?{...current,detail:undefined}:null);setReportStudent(id);setView('exams');}} className="rounded-lg border px-2 py-1 text-xs text-blue-900">Sınavlar</button>
  </>;
  const today=getLocalToday();
  const lower=query.trim().toLocaleLowerCase('tr-TR');
  const students=snapshot?.students.filter(s => `${s.name} ${s.className ?? ''}`.toLocaleLowerCase('tr-TR').includes(lower)) ?? [];
  return (
    <div className="tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans">
      <Navbar activeTab={view === 'dashboard' ? 'teacher-dashboard' : view === 'homework' ? 'teacher-tasks' : view === 'resources' ? 'teacher-resources' : view === 'weekly' ? 'teacher-weekly' : view === 'reports' ? 'teacher-reports' : view === 'exams' ? 'teacher-exams' : 'teacher-students'}
        onBack={() => {if(homeworkBusy)return;if(reviewId){setReviewId(null);return;}if(view==='prior')return finishPrior(false);if(view==='detail'||(view==='weekly'&&weeklyStudent))return backToStudents();setView('dashboard');setReportStudent(null);setQuery('');window.scrollTo({top:0,left:0});if(view==='homework'||view==='resources'||view==='weekly'||view==='reports'||view==='exams')load(selectedLevel,false);}} onOpenNotifications={() => {if(selectedLevel&&!homeworkBusy){schoolNotifications.refresh();setNotificationsOpen(true);}}}
        schoolPortal={{levels:snapshot?.access.allowedLevels ?? verifiedLevels,level:failure ? null : selectedLevel ?? (request.level && verifiedLevels.includes(request.level) ? request.level : null),busy:!snapshot||homeworkBusy,unreadCount:selectedLevel ? schoolNotifications.data?.unreadCount ?? 0 : undefined,onChange:switchLevel}} />
      {!snapshot && !failure && <p className="sr-only" role="status">Öğretmen paneli yükleniyor…</p>}
      <main className="tarhan-main flex-1" aria-busy={!snapshot && !failure}>
        <section className="student-dashboard tarhan-teacher-dashboard">
          <header className="student-dashboard-heading">
            <div>
              <p className="student-dashboard-kicker">{selectedLevel ? `${SCHOOL_LEVEL_LABELS[selectedLevel]} ÖĞRETMEN PORTALI` : 'ÖĞRETMEN PORTALI'}</p>
              <h1>Merhaba, {currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName}</h1>
              <p className="student-dashboard-date">{formatFullTurkishDate(today)}</p>
            </div>
            {selectedLevel === 'MIDDLE_SCHOOL' && <LgsCountdown today={today}/>}
            {selectedLevel === 'HIGH_SCHOOL' && <YksCountdown today={today}/>}
          </header>
          <PanelRecovery key={view + ':' + selectedLevel} onHome={() => load(selectedLevel,true)}>
          <React.Suspense fallback={<p role="status">Yükleniyor…</p>}>
          {failure ? (
            <div role="alert" className="rounded-2xl border border-amber-200 bg-white p-6">
              <h2 className="font-semibold text-slate-800">{failure}</h2>
              <button className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={() => load(null,true)}>
                <RefreshCw className="h-4 w-4"/> Tekrar dene
              </button>
            </div>
          ) : !snapshot ? (
            <TeacherDashboardSkeleton />
          ) : !selectedLevel ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-semibold text-slate-800">Henüz aktif atamanız bulunmuyor.</h2>
              <p className="mt-2 text-sm text-slate-600">Yöneticiniz sınıf veya bireysel öğrenci atadığında paneliniz açılacaktır.</p>
              <button className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={() => load(null,true)}>Yenile</button>
            </div>
          ) : view==='prior'&&reportStudent ? (
            <TeacherSchoolHomeworkPreview key={selectedLevel} level={selectedLevel} onBusy={setHomeworkBusy}
              priorFor={{studentId:reportStudent,finish:finishPrior}}/>
          ) : view === 'homework' ? (
            <TeacherSchoolHomeworkPreview review={{id:reviewId,setId:setReviewId}} initialView={shortcut} key={selectedLevel} level={selectedLevel} onBusy={setHomeworkBusy}/>
          ) : view === 'resources' ? (
            <TeacherSchoolResources key={selectedLevel} level={selectedLevel}/>
          ) : view === 'weekly' ? (
            <>
              {weeklyStudent&&<button type="button" onClick={backToStudents} className="mb-4 text-sm font-semibold text-blue-800">Öğrencilerime dön</button>}
              {weeklyStudent&&!snapshot.students.some(s=>s.id===weeklyStudent)
                ? <p role="status">Öğrenci güncel yetki listenizde bulunamadı.</p>
                : <TeacherSchoolWeekly key={selectedLevel} level={selectedLevel} students={snapshot.students} initialStudentId={weeklyStudent}/>}
            </>
          ) : view === 'reports' ? (
            <TeacherSchoolReports key={selectedLevel+':'+(reportStudent??'all')} level={selectedLevel} initialStudentId={reportStudent}/>
          ) : view === 'exams' ? (
            <TeacherSchoolExamResults key={selectedLevel+':'+(reportStudent??'all')} level={selectedLevel} students={snapshot.students} initialStudentId={reportStudent}/>
          ) : view === 'detail' ? (
            <section aria-label="Öğrenci detayı" className="rounded-2xl border border-slate-200 bg-white p-5">
              <button type="button" disabled={homeworkBusy} onClick={backToStudents} className="mb-4 text-sm font-semibold text-blue-800">Öğrencilerime dön</button>
              {detail ? <>
                <h2 className="break-words text-xl font-bold text-slate-900">{detail.name}</h2>
                <p className="mt-1 text-sm text-slate-600">{SCHOOL_LEVEL_LABELS[selectedLevel]}{detail.individuallyAssigned && ' · Bireysel atama'}</p>
                {!assigning&&<dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
                  {[
                    ['Okul / kurum',profile?.schoolName],
                    ['Sınıf',detail.className],
                    ['Öğrenci numarası',profile?.studentNumber],
                    ...(profile?.permittedPhone ? [['Öğrenci telefonu',profile.permittedPhone]] : []),
                    ...(profile?.permittedParentPhone ? [['Veli telefonu',profile.permittedParentPhone]] : []),
                  ].map(([label,value])=><div key={label} className="min-w-0">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="break-words font-semibold text-slate-900">{value || 'Belirtilmemiş'}</dd>
                  </div>)}
                </dl>}
                {!assigning&&<>
                  <div className="mt-4 flex flex-wrap gap-2 border-b pb-2" role="group" aria-label="Öğrenci görünümü">
                    <button type="button" aria-pressed={!dailyDate&&detailSection==='summary'} onClick={()=>{setPriorSaved(false);setDetailSection('summary');setDailyDate(null);}} className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-blue-900 aria-pressed:text-white">Haftalık özet</button>
                    <button type="button" aria-pressed={!!dailyDate} onClick={()=>{setPriorSaved(false);setDetailSection('summary');setDailyDate(dailyDate??schoolToday());}} className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-blue-900 aria-pressed:text-white">Günlük görevler ve çalışma kayıtları</button>
                    <button type="button" aria-pressed={detailSection==='subjects'} onClick={()=>{setDailyDate(null);setPriorSaved(false);setDetailSection('subjects');}} className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-blue-900 aria-pressed:text-white">Ders ve branş dağılımı</button>
                    <button type="button" aria-pressed={detailSection==='books'} onClick={()=>{setDailyDate(null);setPriorSaved(false);setDetailSection('books');}} className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-blue-900 aria-pressed:text-white">Kitaplar</button>
                    <button type="button" aria-pressed={detailSection==='history'} onClick={()=>{setDailyDate(null);setDetailSection('history');}} className="rounded-lg border px-3 py-2 text-sm aria-pressed:bg-blue-900 aria-pressed:text-white">İşlem geçmişi</button>
                  </div>
                  {priorSaved&&<p role="status" className="mt-3 text-emerald-800">Geçmiş çalışma onaylı kaydedildi.</p>}
                  {detailSection==='books'?<TeacherStudentBooks key={selectedLevel+':'+detail.id} level={selectedLevel} studentId={detail.id}/>:detailSection==='history'?<TeacherHistory key={selectedLevel+':'+detail.id} level={selectedLevel} studentId={detail.id} addPrior={()=>{
                    setSnapshot(current=>current?{...current,detail:undefined}:null);
                    setPriorSaved(false);setView('prior');window.scrollTo({top:0,left:0});
                  }}/>:detailSection==='subjects'?<TeacherSubjects key={selectedLevel+':'+detail.id} level={selectedLevel} studentId={detail.id}/>:dailyDate?<TeacherDay key={selectedLevel+':'+detail.id+':'+dailyDate} level={selectedLevel} studentId={detail.id} day={dailyDate} select={setDailyDate}/>:
                    <div className="mt-4"><TeacherWeeklyQuestions key={selectedLevel+':'+detail.id} level={selectedLevel} studentId={detail.id}/></div>}
                </>}
                {assigned&&<p role="status" className="mt-3 text-emerald-800">Öğrenciye kaynaklı ödev verildi.</p>}
                {assigning?<div className="mt-4 space-y-3">
                  <p className="text-sm text-slate-700">Yalnızca bu öğrenciye tanımlı kitaplardan ödev verebilirsiniz. Yeni kitap atamasını yönetici yapar.</p>
                  <TeacherSchoolAssignmentForm level={selectedLevel} student={detail} post={postHomework}
                    onBusy={setHomeworkBusy} onClose={()=>{setAssigning(false);load(selectedLevel,false,detail.id);}}
                    onSaved={()=>{setAssigning(false);setAssigned(true);load(selectedLevel,false,detail.id);}}/>
                </div>:<div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className="rounded-lg bg-blue-800 px-3 py-2 text-sm text-white"
                    onClick={()=>{setAssigned(false);setAssigning(true);load(selectedLevel,false);}}>Kaynak Ata</button>
                  {studentLinks(detail.id)}
                </div>}
              </> : <p role="status">Öğrenci güncel yetki listenizde bulunamadı.</p>}
            </section>
          ) : view === 'students' ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-label="Öğrencilerim">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-xl font-bold text-slate-900">Öğrencilerim</h2><p aria-live="polite" className="mt-1 text-sm text-slate-500">
                  {lower && <>{students.length} eşleşme · </>}Toplam {snapshot.studentCount} öğrenci · {SCHOOL_LEVEL_LABELS[selectedLevel]}
                </p></div>
                <input type="search" aria-label="Öğrenci ara" value={query} onChange={e => setQuery(e.target.value)}
                  placeholder="Öğrenci veya sınıf ara" className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </div>
              {snapshot.studentCount > snapshot.students.length && <p role="status" className="mt-3 text-sm text-amber-800">{lower?'Arama yalnızca ilk':'Gösterilen liste ilk'} {snapshot.students.length} öğrenciyle sınırlı.</p>}
              <ul className="mt-4 divide-y divide-slate-100">
                {students.map(s => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="font-medium text-slate-900">{s.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    {s.className ?? 'Sınıfsız'}
                    <button type="button" aria-label={s.name+' öğrenci detayı'} onClick={()=>{
                      listPosition.current=window.scrollY;
                      setAssigning(false);setAssigned(false);setReportStudent(s.id);
                      setPriorSaved(false);setDetailSection('summary');setDailyDate(null);setView('detail');
                      load(selectedLevel,false,s.id);
                      window.scrollTo({top:0,left:0});
                    }} className="rounded-lg bg-blue-800 px-3 py-2 text-xs font-semibold text-white">Öğrenci detayı</button>
                    {studentLinks(s.id)}
                    {s.individuallyAssigned && <span className="rounded-full bg-slate-100 px-2 py-1 text-xs">Bireysel atama</span>}
                  </span>
                </li>)}
              </ul>
              {!students.length && <p role="status" className="py-5 text-sm text-slate-500">Gösterilecek öğrenci bulunamadı.</p>}
            </section>
          ) : (
            <>
              <section className="student-homework-card tarhan-teacher-homework-card" aria-label="Ödevlerim özeti">
        <span className="student-homework-top">
          <span className="student-homework-icon"><BookOpen aria-hidden="true" /></span>
          <span className="tarhan-teacher-homework-actions">
            <button
              type="button"
              className="tarhan-teacher-create-button"
              onClick={() => openHomework('ALL')}
            >
              <Pencil aria-hidden="true" />
              <span><strong>Ödevleri Düzenle</strong><small>Düzenle veya sil</small></span>
              <ArrowUpRight aria-hidden="true" />
            </button>
            <button
              type="button"
              className="tarhan-teacher-create-button"
              onClick={() => openHomework('CREATE')}
            >
              <Plus aria-hidden="true" />
              <span><strong>Ödev Ver</strong><small>Yeni ödev oluştur</small></span>
              <ArrowUpRight aria-hidden="true" />
            </button>
          </span>
        </span>
        <span className="student-homework-title">Ödevlerim</span>
        <span className="student-homework-caption">Verdiğiniz ödevleri görüntüleyin ve yönetin.</span>
        <span className="tarhan-teacher-summary-label">Ödev özeti</span>
        <span className="tarhan-teacher-task-metrics">
          <button
            type="button"
            className="tarhan-teacher-task-metric is-students"
            onClick={() => {listPosition.current=null;setView('students');}}
          >
            <span className="tarhan-teacher-task-metric-icon"><Users aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Öğrencilerim</span>
              <strong>{snapshot.studentCount}</strong>
              <small>Öğrencileri aç</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
          <button
            type="button"
            className="tarhan-teacher-task-metric is-active"
            onClick={() => openHomework('ACTIVE')}
          >
            <span className="tarhan-teacher-task-metric-icon"><ClipboardList aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Aktif ödevler</span>
              <strong>{metrics?.ACTIVE ?? '—'}</strong>
              <small>{metricHint('Aktif ödevleri görüntüle')}</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
          <button
            type="button"
            className={`tarhan-teacher-task-metric is-pending${(metrics?.PENDING ?? 0) > 0 ? ' has-pending' : ''}`}
            onClick={() => openHomework('PENDING')}
          >
            <span className="tarhan-teacher-task-metric-icon"><Clock3 aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Kontrol bekleyen</span>
              <strong>{metrics?.PENDING ?? '—'}</strong>
              <small>{metricHint('Kontrole git')}</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
          <button
            type="button"
            className="tarhan-teacher-task-metric is-overdue"
            onClick={() => openHomework('OVERDUE')}
          >
            <span className="tarhan-teacher-task-metric-icon"><CircleAlert aria-hidden="true" /></span>
            <span className="tarhan-teacher-task-metric-copy">
              <span>Geciken ödevler</span>
              <strong>{metrics?.OVERDUE ?? '—'}</strong>
              <small>{metricHint('Geciken ödevleri gör')}</small>
            </span>
            <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow" />
          </button>
        </span>
        {metrics&&summary?.total!==undefined&&summary.total>metrics.ALL&&<p className="mt-2 text-xs text-slate-600">Sayaçlar en yeni {metrics.ALL} / {summary.total} yetkili ödev satırını kapsar.</p>}
        <span className="tarhan-teacher-all-tasks-row">
          <button type="button" onClick={() => openHomework('ALL')}>
            Tüm ödevlerim <ArrowRight aria-hidden="true" />
          </button>
        </span>
      </section>
              <section className="student-dashboard-section" aria-label="Öğretmen menüsü">
                <h2>Öğretmen menüsü</h2>
                
                <div className="student-dashboard-links tarhan-teacher-dashboard-links">

                  <button type="button" className="student-dashboard-link-card" onClick={()=>setView('resources')}>
                    <span className="student-link-icon student-link-icon-gold"><Library aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Kaynaklarım</strong><span>Kitaplar, testler ve öğrenci ilerlemesi</span></span>
                    <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>{setWeeklyStudent(null);setView('weekly');}}>
                    <span className="student-link-icon student-link-icon-blue"><CalendarDays aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Haftalık Plan</strong><span>Ödevlerin haftalık dağılımı</span></span>
                    <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>{setReportStudent(null);setView('reports');}}>
                    <span className="student-link-icon student-link-icon-purple"><ClipboardCheck aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Raporlar</strong><span>Çalışma, ödev ve hedefler</span></span>
                    <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>{setReportStudent(null);setView('exams');}}>
                    <span className="student-link-icon student-link-icon-purple"><GraduationCap aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Deneme Sonuçları</strong><span>{selectedLevel==='HIGH_SCHOOL'?'TYT, AYT ve YDT':'LGS'}</span></span>
                    <ArrowUpRight aria-hidden="true" className="student-link-arrow" />
                  </button>
                </div>
              </section>
            </>
          )}
          </React.Suspense>
          </PanelRecovery>
        </section>
      </main>
      {selectedLevel&&notificationsOpen&&<SchoolNotificationsDialog key={selectedLevel} level={selectedLevel} model={schoolNotifications} onClose={()=>setNotificationsOpen(false)}/>}
      <footer className="border-t border-slate-200 bg-white py-4 mt-auto">
        <div className="tarhan-footer-inner text-center text-xs text-slate-500">Başakşehir Tarhan Koleji © 2026</div>
      </footer>
    </div>
  );
}
