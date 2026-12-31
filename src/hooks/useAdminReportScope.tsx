import {useEffect, useState} from 'react';
import {useApp} from '../context/AppContext';
import {adminSchoolRequest, parseAdminDirectory, parseAdminSchoolAccess} from '../utils/adminSchoolManagement';

export async function loadReportScope(signal: AbortSignal, includeTeachers: boolean) {
  const request = adminSchoolRequest;
  const {allowedLevels} = parseAdminSchoolAccess(await request('admin-school-management-access', null, undefined, signal));
  if (!allowedLevels.length) throw Error();
  return Promise.all(allowedLevels.map(async level => {
    const directory = async (kind: 'STUDENTS' | 'TEACHERS') => parseAdminDirectory(
      await request('admin-school-directory', level, {kind}, signal), level, kind);
    const [students, teachers, tasks] = await Promise.all([
      directory('STUDENTS'), includeTeachers ? directory('TEACHERS') : undefined,
      request('admin-school-task-ids', level, undefined, signal)
    ]);
    if (students.studentCount !== students.students.length || students.classCount !== students.classes.length ||
        (teachers && teachers.teacherCount !== teachers.teachers.length)) throw Error();
    const data = tasks as {educationLevel: unknown; ids: unknown};
    if (data.educationLevel !== level || !Array.isArray(data.ids) ||
        !data.ids.every(id => typeof id === 'string' && id.length)) throw Error();
    return {
      classes: new Set(students.classes.map(c => c.id)),
      students: new Map(students.students.map(s => [s.id, s.classId])),
      teachers: new Set(teachers?.teachers.filter(t => t.assignedLevels.includes(level)).map(t => t.id)),
      tasks: new Set<string>(data.ids)
    };
  }));
}

type Scope = Awaited<ReturnType<typeof loadReportScope>>;
export function useAdminReportScope(includeTeachers = false) {
  const app = useApp();
  const {currentUser, adminSchoolPortalPreview} = app;
  const org = currentUser.organizationId;
  const admin = currentUser.role === 'INSTITUTE_ADMIN';
  const key = admin && adminSchoolPortalPreview ? JSON.stringify([org,currentUser.id,includeTeachers]) : '';
  const [state,setState] = useState<{key:string; scope:Scope; failed:boolean}>();
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    setState(undefined);
    if (!key) return;
    const controller = new AbortController();
    loadReportScope(controller.signal,includeTeachers).then(scope => {
      if (!controller.signal.aborted) setState({key,scope,failed:false});
    }).catch(() => {
      if (!controller.signal.aborted) setState({key,scope:[],failed:true});
    });
    return () => controller.abort();
  },[key,includeTeachers,retry]);
  const active = state?.key === key ? state : undefined;
  const scope = active?.scope ?? [];
  const status = key && (!active || active.failed) ? (
    <div role="status">{active ? <>Kademe verileri doğrulanamadı. <button onClick={()=>setRetry(n=>n+1)}>Yeniden dene</button></> : 'Kademe yetkileri kontrol ediliyor…'}</div>
  ) : null;
  if (!admin) return {...app,status};
  const users = app.users.filter(u => org && u.organizationId === org);
  const accounts = new Set(users.map(u => u.id));
  const classes = (app.classes ?? []).filter(c => org && c.organizationId === org &&
    (!key || scope.some(d => d.classes.has(c.id))));
  const classIds = new Set(classes.map(c => c.id));
  const studentProfiles = app.studentProfiles.filter(s => accounts.has(s.userId) &&
    (!s.organizationId || s.organizationId === org) && (!s.classId || classIds.has(s.classId)) &&
    (!key || scope.some(d => d.students.get(s.id) === (s.classId ?? null))));
  const ids = new Set(studentProfiles.map(s => s.id));
  const teacherProfiles = (app.teacherProfiles ?? []).filter(t => accounts.has(t.userId) &&
    (!key || scope.some(d => d.teachers.has(t.userId))));
  const dailyTasks = app.dailyTasks.filter(t => ids.has(t.studentId) &&
    (!key || scope.some(d => d.tasks.has(t.id) && d.students.has(t.studentId))));
  const owners = new Map(dailyTasks.map(t => [t.id,t.studentId]));
  const studyRecords = (app.studyRecords ?? []).filter(r => ids.has(r.studentId) &&
    (!r.dailyTaskId || owners.get(r.dailyTaskId) === r.studentId));
  return {...app,users,classes,studentProfiles,teacherProfiles,dailyTasks,studyRecords,status};
}
