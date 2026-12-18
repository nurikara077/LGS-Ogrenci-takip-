import {SchoolNotificationsDialog,useSchoolNotifications} from '../common/SchoolNotifications';
import {TeacherSchoolExamResults} from './TeacherSchoolExamResults';
import React, {useCallback, useEffect, useState} from 'react';
import {ArrowRight, BookOpen, CalendarDays, ClipboardCheck, GraduationCap, Library, RefreshCw, Users} from 'lucide-react';
import {useApp} from '../../context/AppContext';
import {Navbar} from '../Navbar';
import {TeacherSchoolWeekly,TeacherSchoolReports} from './TeacherSchoolLearning';
import {TeacherSchoolResources} from './TeacherSchoolResources';
import {TeacherSchoolHomeworkPreview} from './TeacherSchoolHomeworkPreview';
import {YksCountdown} from '../common/YksCountdown';
import {LgsCountdown} from '../common/LgsCountdown';
import {formatFullTurkishDate, getLocalToday} from '../../utils/dateUtils';
import {SCHOOL_LEVEL_LABELS, type SchoolLevel} from '../../utils/schoolLevelScope';
import {parseTeacherPortalSnapshot, type TeacherPortalSnapshot} from '../../utils/teacherSchoolPortal';

export async function fetchTeacherPortalPreview(level: SchoolLevel | null, signal: AbortSignal): Promise<TeacherPortalSnapshot> {
  const res = await fetch('/api/data', {
    method:'POST', credentials:'same-origin', cache:'no-store', signal,
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action:'teacher-school-portal-preview',educationLevel:level}),
  });
  if (!res.ok) throw new Error('Kademe doğrulanamadı.');
  const payload: unknown = await res.json();
  if (!payload || typeof payload !== 'object' || !('success' in payload) || payload.success !== true || !('data' in payload)) {
    throw new Error('Kademe doğrulanamadı.');
  }
  return parseTeacherPortalSnapshot(payload.data,level);
}

/** Separate staging UI: no legacy collections, caches or detail routes. Homework writes use scoped RPCs. */
export function TeacherSchoolPortalPreview() {
  const {currentUser,logout} = useApp();
  // Navigation only. The server validates access before any saved choice is used.
  const storageKey = 'lgs-navigation:teacher-level:' + currentUser.id;
  const [choosing,setChoosing] = useState(false);
  const [request,setRequest] = useState<{level:SchoolLevel|null; revision:number}>({level:null,revision:0});
  const [snapshot,setSnapshot] = useState<TeacherPortalSnapshot|null>(null);
  const [failed,setFailed] = useState(false);
  const [verifiedLevels,setVerifiedLevels] = useState<SchoolLevel[]>([]);
  const [view,setView] = useState<'dashboard'|'students'|'homework'|'resources'|'weekly'|'reports'|'exams'>('dashboard');
  const [reportStudent,setReportStudent] = useState<string|null>(null);
  const [query,setQuery] = useState('');
  const [homeworkBusy,setHomeworkBusy] = useState(false);
  const [notificationsOpen,setNotificationsOpen] = useState(false);
  const load = useCallback((level:SchoolLevel|null, resetNavigation:boolean) => {
    setChoosing(false);
    setSnapshot(null);
    setFailed(false);
    if (resetNavigation) {setNotificationsOpen(false);setView('dashboard');setReportStudent(null);setQuery('');window.scrollTo({top:0,left:0});}
    setRequest(previous => ({level,revision:previous.revision+1}));
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void fetchTeacherPortalPreview(request.level,controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const levels = result.access.allowedLevels;
      setVerifiedLevels(levels);
      if (request.level === null && levels.length > 1) {
        let saved: SchoolLevel | undefined;
        try {
          const value = request.revision === 0 ? sessionStorage.getItem(storageKey) : null;
          saved = levels.find(level => level === value);
        } catch { /* Ask again when session storage is unavailable. */ }
        if (!saved) {
          setSnapshot(null);
          setChoosing(true);
          return;
        }
        if (saved !== result.educationLevel) {
          load(saved,true);
          return;
        }
      }
      try {
        if (levels.length > 1 && request.level) sessionStorage.setItem(storageKey,request.level);
        else if (levels.length < 2) sessionStorage.removeItem(storageKey);
      } catch { /* The active selection still works in memory. */ }
      setSnapshot(result);
    }).catch(() => {
      if (!controller.signal.aborted) {setSnapshot(null);setVerifiedLevels([]);setFailed(true);}
    });
    return () => controller.abort();
  }, [request,storageKey,load]);
  // Each refresh revalidates current assignments. Clear rows before querying;
  // a failed or revoked level never leaves an old list on screen.
  useEffect(() => {
    if (!snapshot || notificationsOpen || (view === 'homework' || view === 'resources' || view === 'weekly' || view === 'reports' || view === 'exams')) return;
    const refresh = () => {if (document.visibilityState !== 'hidden') load(snapshot.educationLevel,false);};
    const interval = window.setInterval(refresh,30000);
    window.addEventListener('focus',refresh);
    return () => {window.clearInterval(interval);window.removeEventListener('focus',refresh);};
  },[snapshot,load,view,notificationsOpen]);
  const selectedLevel = snapshot?.educationLevel ?? null;
  const schoolNotifications = useSchoolNotifications(selectedLevel,currentUser.id);
  const switchLevel = (level:SchoolLevel) => {
    if (homeworkBusy || !snapshot?.access.allowedLevels.includes(level) || level === selectedLevel) return;
    load(level,true);
  };
  if (choosing) return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-5">
      <section aria-labelledby="level-title" className="w-full max-w-2xl text-center">
        <p className="text-sm font-bold tracking-wide text-blue-800">Tarhan360 · Öğretmen Portalı</p>
        <h1 id="level-title" className="mt-4 text-2xl font-bold text-slate-900 sm:text-3xl">Hangi kademeyle devam etmek istersiniz?</h1>
        <p className="mt-2 text-slate-600">{currentUser.fullName}</p>
        <div className="grid gap-4 sm:grid-cols-2 my-7">
          {verifiedLevels.map(level=>{
            const middle=level==='MIDDLE_SCHOOL';
            const Icon=middle?BookOpen:GraduationCap;
            return <button type="button" key={level} onClick={()=>load(level,true)}
              className={'flex items-center gap-4 rounded-2xl p-6 text-left text-white shadow-md hover:brightness-110 focus-visible:outline-offset-4 '+(middle?'bg-blue-950':'bg-teal-800')}>
              <Icon size={32} aria-hidden="true"/>
              <span className="flex-1"><span className="block text-xl font-bold">{middle?'Ortaokul':'Lise'}</span>
              <span className="text-sm">{middle?'5–8. sınıflar':'9–12. sınıflar'}</span></span>
              <ArrowRight aria-hidden="true"/>
            </button>;
          })}
        </div>
        <button type="button" className="text-sm font-semibold text-slate-700 underline" onClick={()=>void logout()}>Çıkış yap</button>
      </section>
    </main>
  );
  const today=getLocalToday();
  const lower=query.trim().toLocaleLowerCase('tr-TR');
  const students=snapshot?.students.filter(s => `${s.name} ${s.className ?? ''}`.toLocaleLowerCase('tr-TR').includes(lower)) ?? [];
  return (
    <div className="tarhan-app-shell tarhan-panel min-h-screen flex flex-col font-sans">
      <Navbar activeTab={view === 'dashboard' ? 'teacher-dashboard' : view === 'homework' ? 'teacher-tasks' : view === 'resources' ? 'teacher-resources' : view === 'weekly' ? 'teacher-weekly' : view === 'reports' ? 'teacher-reports' : view === 'exams' ? 'teacher-exams' : 'teacher-students'}
        onBack={() => {if(homeworkBusy)return;setView('dashboard');setReportStudent(null);setQuery('');window.scrollTo({top:0,left:0});if(view==='homework'||view==='resources'||view==='weekly'||view==='reports'||view==='exams')load(selectedLevel,false);}} onOpenNotifications={() => {if(selectedLevel&&!homeworkBusy){schoolNotifications.refresh();setNotificationsOpen(true);}}}
        schoolPortal={{levels:snapshot?.access.allowedLevels ?? verifiedLevels,level:failed ? null : selectedLevel ?? (request.level && verifiedLevels.includes(request.level) ? request.level : null),busy:!snapshot||homeworkBusy,unreadCount:selectedLevel ? schoolNotifications.data?.unreadCount ?? 0 : undefined,onChange:switchLevel}} />
      <main className="tarhan-main flex-1" aria-busy={!snapshot && !failed}>
        <section className="student-dashboard tarhan-teacher-dashboard">
          <header className="student-dashboard-heading">
            <div>
              <p className="student-dashboard-kicker">{selectedLevel ? `${SCHOOL_LEVEL_LABELS[selectedLevel]} ÖĞRETMEN PORTALI` : 'ÖĞRETMEN PORTALI'}</p>
              <h1>Merhaba, {currentUser.fullName.trim().split(/\s+/)[0] || currentUser.fullName}</h1>
              <p className="student-dashboard-date">{formatFullTurkishDate(today)} · Kademe önizlemesi</p>
            </div>
            {selectedLevel === 'MIDDLE_SCHOOL' && <LgsCountdown today={today}/>}
            {selectedLevel === 'HIGH_SCHOOL' && <YksCountdown today={today}/>}
          </header>
          {failed ? (
            <div role="alert" className="rounded-2xl border border-amber-200 bg-white p-6">
              <h2 className="font-semibold text-slate-800">Kademe yetkisi doğrulanamadı.</h2>
              <p className="mt-2 text-sm text-slate-600">Yetkiniz değişmiş olabilir. Veriler yeniden doğrulanmadan gösterilmez.</p>
              <button className="mt-4 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={() => load(null,true)}>
                <RefreshCw className="h-4 w-4"/> Yetkiyi yeniden doğrula
              </button>
            </div>
          ) : !snapshot ? (
            <p role="status" className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">Kademe ve öğrenciler doğrulanıyor…</p>
          ) : !selectedLevel ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-semibold text-slate-800">Henüz aktif atamanız bulunmuyor.</h2>
              <p className="mt-2 text-sm text-slate-600">Yöneticiniz sınıf veya bireysel öğrenci atadığında paneliniz açılacaktır.</p>
              <button className="mt-4 rounded-lg bg-slate-900 px-4 py-2 text-white" onClick={() => load(null,true)}>Yenile</button>
            </div>
          ) : view === 'homework' ? (
            <TeacherSchoolHomeworkPreview key={selectedLevel} level={selectedLevel} onBusy={setHomeworkBusy}/>
          ) : view === 'resources' ? (
            <TeacherSchoolResources key={selectedLevel} level={selectedLevel}/>
          ) : view === 'weekly' ? (
            <TeacherSchoolWeekly key={selectedLevel} level={selectedLevel} students={snapshot.students}/>
          ) : view === 'reports' ? (
            <TeacherSchoolReports key={selectedLevel+':'+(reportStudent??'all')} level={selectedLevel} initialStudentId={reportStudent}/>
          ) : view === 'exams' ? (
            <TeacherSchoolExamResults key={selectedLevel+':'+(reportStudent??'all')} level={selectedLevel} students={snapshot.students} initialStudentId={reportStudent}/>
          ) : view === 'students' ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-label="Öğrencilerim">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div><h2 className="text-xl font-bold text-slate-900">Öğrencilerim</h2><p className="mt-1 text-sm text-slate-500">{snapshot.studentCount} öğrenci · {SCHOOL_LEVEL_LABELS[selectedLevel]}</p></div>
                <input type="search" aria-label="Öğrenci ara" value={query} onChange={e => setQuery(e.target.value)}
                  placeholder="Öğrenci veya sınıf ara" className="w-full max-w-xs rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
              </div>
              {snapshot.studentCount > snapshot.students.length && <p role="status" className="mt-3 text-sm text-amber-800">İlk {snapshot.students.length} öğrenci gösteriliyor.</p>}
              <ul className="mt-4 divide-y divide-slate-100">
                {students.map(s => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <span className="font-medium text-slate-900">{s.name}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    {s.className ?? 'Sınıfsız'}
                    <button type="button" onClick={()=>{setReportStudent(s.id);setView('reports');}} className="rounded-lg border px-2 py-1 text-xs text-blue-900">Çalışma raporu</button>
                    <button type="button" onClick={()=>{setReportStudent(s.id);setView('exams');}} className="rounded-lg border px-2 py-1 text-xs text-blue-900">Sınavlar</button>
                    {s.individuallyAssigned && <span className="rounded-full bg-slate-100 px-2 py-1 text-xs">Bireysel atama</span>}
                  </span>
                </li>)}
              </ul>
              {!students.length && <p role="status" className="py-5 text-sm text-slate-500">Gösterilecek öğrenci bulunamadı.</p>}
            </section>
          ) : (
            <>
              <section className="student-homework-card tarhan-teacher-homework-card" aria-label="Kademe özeti">
                <span className="student-homework-top"><span className="student-homework-icon"><BookOpen aria-hidden="true"/></span></span>
                <span className="student-homework-title">{SCHOOL_LEVEL_LABELS[selectedLevel]} paneli</span>
                <span className="student-homework-caption">Yetkili öğrencileriniz</span>
                <span className="tarhan-teacher-task-metrics">
                  <button type="button" className="tarhan-teacher-task-metric is-students" onClick={() => setView('students')}>
                    <span className="tarhan-teacher-task-metric-icon"><Users aria-hidden="true"/></span>
                    <span className="tarhan-teacher-task-metric-copy"><span>Öğrencilerim</span><strong>{snapshot.studentCount}</strong><small>Öğrencileri aç</small></span>
                    <ArrowRight aria-hidden="true" className="tarhan-teacher-task-metric-arrow"/>
                  </button>
                </span>
              </section>
              <section className="student-dashboard-section" aria-label="Öğretmen menüsü">
                <h2>Öğretmen menüsü</h2>
                
                <div className="student-dashboard-links tarhan-teacher-dashboard-links">
                  <button type="button" className="student-dashboard-link-card" onClick={()=>setView('homework')}>
                    <span className="student-link-icon student-link-icon-blue"><BookOpen aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Ödevlerim</strong><span>Listele, ödev ver ve kontrol et</span></span>
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>setView('resources')}>
                    <span className="student-link-icon student-link-icon-gold"><Library aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Kaynaklarım</strong><span>Kitaplar, testler ve öğrenci ilerlemesi</span></span>
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>setView('weekly')}>
                    <span className="student-link-icon student-link-icon-blue"><CalendarDays aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Haftalık Plan</strong><span>Ödevlerin haftalık dağılımı</span></span>
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>{setReportStudent(null);setView('reports');}}>
                    <span className="student-link-icon student-link-icon-purple"><ClipboardCheck aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Raporlar</strong><span>Çalışma, ödev ve hedefler</span></span>
                  </button>
                  <button type="button" className="student-dashboard-link-card" onClick={()=>{setReportStudent(null);setView('exams');}}>
                    <span className="student-link-icon student-link-icon-purple"><GraduationCap aria-hidden="true"/></span>
                    <span className="student-link-copy"><strong>Deneme Sonuçları</strong><span>{selectedLevel==='HIGH_SCHOOL'?'TYT, AYT ve YDT':'LGS'}</span></span>
                  </button>
                </div>
              </section>
            </>
          )}
        </section>
      </main>
      {selectedLevel&&notificationsOpen&&<SchoolNotificationsDialog key={selectedLevel} level={selectedLevel} model={schoolNotifications} onClose={()=>setNotificationsOpen(false)}/>}
      <footer className="border-t border-slate-200 bg-white py-4 mt-auto">
        <div className="tarhan-footer-inner text-center text-xs text-slate-500">Başakşehir Tarhan Koleji © 2026</div>
      </footer>
    </div>
  );
}


