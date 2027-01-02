import {useEffect, useState} from 'react';
import {useApp} from '../context/AppContext';
import {IncompleteReportDirectory, adminSchoolRequest, parseAdminSchoolAccess} from '../utils/adminSchoolManagement';

export async function loadReportScope(signal: AbortSignal, includeTeachers: boolean) {
  const response=await adminSchoolRequest('admin-report-scope',null,includeTeachers,signal);
  const {allowedLevels}=parseAdminSchoolAccess(response);
  const {scopes}=response as {scopes:unknown};
  if(!allowedLevels.length||!Array.isArray(scopes)||scopes.length!==allowedLevels.length)throw Error();
  const ids=(values:unknown)=>{
    if(!Array.isArray(values)||values.some(id=>typeof id!=='string'||!id.length))throw Error();
    if(new Set(values).size!==values.length)throw Error();
    return new Set<string>(values);
  };
  return allowedLevels.map(level=>{
    const row=scopes.find(item=>item?.educationLevel===level);
    if(!row||!Array.isArray(row.students))throw Error();
    const students=new Map<string,string|null>();
    for(const s of row.students){
      if(!s||typeof s.id!=='string'||!s.id||students.has(s.id)||
         !(s.classId===null||typeof s.classId==='string'&&s.classId))throw Error();
      students.set(s.id,s.classId);
    }
    return {level,students,classes:ids(row.classes),teachers:ids(row.teachers),tasks:ids(row.tasks)};
  });
}

type Scope = Awaited<ReturnType<typeof loadReportScope>>;
export function useAdminReportScope(includeTeachers = false) {
  const app = useApp();
  const {currentUser, adminSchoolPortalPreview} = app;
  const org = currentUser.organizationId;
  const admin = currentUser.role === 'INSTITUTE_ADMIN';
  const key = admin && adminSchoolPortalPreview ? JSON.stringify([org,currentUser.id,includeTeachers]) : '';
  const [state,setState] = useState<{key:string; scope:Scope; failed:boolean; incomplete?:boolean}>();
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    setState(undefined);
    if (!key) return;
    let current: AbortController | undefined;
    let deadline: number | undefined;
    let renewal: number | undefined;
    const clear = () => {
      window.clearTimeout(deadline);
      window.clearTimeout(renewal);
      current?.abort();
      current = undefined;
    };
    const revalidate = () => {
      clear();
      setState(undefined);
      if (document.visibilityState === 'hidden') return;
      const controller = new AbortController();
      current = controller;
      const fail = (reason?:unknown) => {
        if (controller.signal.aborted) return;
        window.clearTimeout(deadline);
        controller.abort();
        setState({key,scope:[],failed:true,incomplete:reason instanceof IncompleteReportDirectory});
      };
      deadline = window.setTimeout(fail, 12000);
      void loadReportScope(controller.signal,includeTeachers).then(scope => {
        // An old response can finish parsing even after its request was cancelled.
        if (controller.signal.aborted) return;
        window.clearTimeout(deadline);
        setState({key,scope,failed:false});
        renewal = window.setTimeout(revalidate, 60000);
      }).catch(fail);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) revalidate();
    };
    revalidate();
    document.addEventListener('visibilitychange',revalidate);
    window.addEventListener('focus',revalidate);
    window.addEventListener('pageshow',restore);
    return () => {
      clear();
      document.removeEventListener('visibilitychange',revalidate);
      window.removeEventListener('focus',revalidate);
      window.removeEventListener('pageshow',restore);
    };
  },[key,includeTeachers,retry]);
  const active = state?.key === key ? state : undefined;
  const [requestedLevel,setReportLevel]=useState('ALL');
  const available=active?.scope ?? [];
  const reportLevels=available.map(d=>d.level);
  const reportLevel=available.some(d=>d.level===requestedLevel)?requestedLevel:'ALL';
  useEffect(()=>{
    if(active && !active.failed && reportLevel!==requestedLevel)setReportLevel('ALL');
  },[active,reportLevel,requestedLevel]);
  const scope=available.filter(d=>reportLevel==='ALL'||d.level===reportLevel);
  const controls={reportLevel,reportLevels,setReportLevel};
  const status = key && (!active || active.failed) ? (
    <div role="status">{active ? <>{active.incomplete ? 'Dizin eksik. Rapor toplamları gösterilemiyor.' : 'Kademe verileri doğrulanamadı.'} <button onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button></> : 'Kademe yetkileri kontrol ediliyor…'}</div>
  ) : null;
  if (!admin) return {...app,...controls,status};
  const users = app.users.filter(u => org && u.organizationId === org);
  const accounts = new Set(users.map(u => u.id));
  const classes = (app.classes ?? []).filter(c => org && c.organizationId === org &&
    (!key || scope.some(d => d.classes.has(c.id))));
  const classIds = new Set(classes.map(c => c.id));
  const studentProfiles = app.studentProfiles.filter(s => accounts.has(s.userId) &&
    (!s.organizationId || s.organizationId === org) && (!s.classId || classIds.has(s.classId)) &&
    (!key || scope.some(d => d.students.get(s.id) === (s.classId ?? null) && (!s.classId || d.classes.has(s.classId)))));
  const ids = new Set(studentProfiles.map(s => s.id));
  const teacherProfiles = (app.teacherProfiles ?? []).filter(t => accounts.has(t.userId) &&
    (!key || scope.some(d => d.teachers.has(t.userId))));
  const dailyTasks = app.dailyTasks.filter(t => ids.has(t.studentId) &&
    (!key || scope.some(d => d.tasks.has(t.id) && d.students.has(t.studentId))));
  const owners = new Map(dailyTasks.map(t => [t.id,t.studentId]));
  const studyRecords = (app.studyRecords ?? []).filter(r => ids.has(r.studentId) &&
    (!r.dailyTaskId || owners.get(r.dailyTaskId) === r.studentId));
  const profiles=new Map<string,{userId:string;organizationId?:string|null}>();
  for(const profile of app.studentProfiles) profiles.set(profile.id,profile);
  const foreignUsers=new Set(app.users.filter(u=>u.organizationId && u.organizationId!==org).map(u=>u.id));
  const teacherIds=new Set(teacherProfiles.map(t=>t.userId));
  // Compare only the selected scope. Known foreign profiles must never enter totals.
  const incomplete=scope.some(d=>
    [...d.classes].some(id=>!classIds.has(id)) ||
    [...d.students.keys()].some(id=>{
      const profile=profiles.get(id);
      return !ids.has(id) && !(profile && (foreignUsers.has(profile.userId) ||
        (profile.organizationId && profile.organizationId!==org)));
    }) ||
    (includeTeachers && [...d.teachers].some(id=>!teacherIds.has(id)))
  );
  const directoryWarning=incomplete ? <div role="status">
    Dizin eksik. Rapor toplamları gösterilemiyor. <button onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button>
  </div> : null;
  return {...app,...controls,users,classes,studentProfiles,teacherProfiles,dailyTasks,studyRecords,
    status:status || directoryWarning};
}
