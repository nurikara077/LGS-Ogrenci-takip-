import React, {useMemo, useState} from 'react';
import {useApp} from '../../context/AppContext';
import {TestHomeworkProgress} from '../common/TestHomeworkProgress';
import {organizationIdsMatch} from '../../utils/organizationUtils';
import {getLocalToday} from '../../utils/dateUtils';
import {getResourceDisplayName} from '../../utils/resourceDisplay';
import {isTaskIncludedInMetrics} from '../../utils/taskMetricEligibility';

import {adminSchoolRequest,parseAdminSchoolAccess} from '../../utils/adminSchoolManagement';
import {SCHOOL_LEVEL_LABELS,resolveActiveSchoolLevel,type SchoolLevel} from '../../utils/schoolLevelScope';

export function AdminTasksView({preferredLevel=null,onLevelChange}:{preferredLevel?:SchoolLevel|null;onLevelChange?:(level:SchoolLevel)=>void}={}){
 const {currentUser,adminSchoolPortalPreview}=useApp();
 if(currentUser.role!=='INSTITUTE_ADMIN')return null;
 if(!adminSchoolPortalPreview)return <TaskTable/>;
 return <SchoolTasks key={currentUser.id} preferred={preferredLevel} change={onLevelChange}/>;
}

function SchoolTasks({preferred,change}:{key?:string;preferred:SchoolLevel|null;change?:(level:SchoolLevel)=>void}){
 const [levels,setLevels]=useState<SchoolLevel[]>([]);
 const [level,setLevel]=useState<SchoolLevel|null>(null);
 const [ids,setIds]=useState<Set<string>|null>(null);
 const [passive,setPassive]=useState(new Map<string,string>());
 const [error,setError]=useState('');
 const [revision,setRevision]=useState(0);
 React.useEffect(()=>{
  const c=new AbortController();
  void adminSchoolRequest('admin-school-management-access',null,undefined,c.signal).then(parseAdminSchoolAccess).then(({allowedLevels})=>{
   if(c.signal.aborted)return;
   const next=resolveActiveSchoolLevel(allowedLevels,preferred);
   setLevels(allowedLevels);
   if(!next){setError('Aktif kademe yetkisi yok.');return;}
   setLevel(next);change?.(next);
  }).catch(()=>{if(!c.signal.aborted)setError('Kademe yetkisi doğrulanamadı.');});
  return ()=>c.abort();
 },[revision]);
 React.useEffect(()=>{
  if(!level)return;
  const c=new AbortController();
  void adminSchoolRequest('admin-school-task-ids',level,undefined,c.signal).then(result=>{
   if(c.signal.aborted)return;
   const data=result as {educationLevel:unknown;ids:unknown;passiveStudents?:unknown};
   if(data.educationLevel!==level||!Array.isArray(data.ids)||!data.ids.every(id=>typeof id==='string'&&id.length))throw Error();
   const names=new Map<string,string>();
   const entries=data.passiveStudents??[];
   if(!Array.isArray(entries))throw Error();
   for(const entry of entries){
    if(typeof entry?.studentId!=='string'||!entry.studentId||typeof entry.name!=='string'||!entry.name.trim())throw Error();
    names.set(entry.studentId,entry.name.trim());
   }
   setPassive(names);
   setIds(new Set<string>(data.ids));
  }).catch(()=>{if(!c.signal.aborted)setError('Bu kademenin ödevleri doğrulanamadı. Yenile düğmesini kullanın.');});
  return ()=>c.abort();
 },[level]);
 return <section className="space-y-4">
  <div className="flex flex-wrap gap-2">
   {levels.map(l=><button type="button" key={l} aria-pressed={l===level} className={'rounded-xl border px-4 py-3 font-semibold '+(l===level?'bg-blue-900 text-white':'bg-white')} onClick={()=>{
    if(l===level)return;
    setError('');setIds(null);setLevel(l);change?.(l);
   }}>{SCHOOL_LEVEL_LABELS[l]}</button>)}
   <button type="button" className="ml-auto rounded-xl border bg-white px-4 py-3" onClick={()=>{setIds(null);setError('');setLevels([]);setLevel(null);setRevision(v=>v+1);}}>Yenile</button>
  </div>
  {error?<p role="alert">{error}</p>:level&&ids?<TaskTable key={level} ids={ids} passive={passive}/>:<p role="status">Ödevler yükleniyor…</p>}
 </section>;
}

function TaskTable({ids,passive}:{key?:string;ids?:ReadonlySet<string>;passive?:ReadonlyMap<string,string>}){
  const {currentUser, dailyTasks, studentProfiles, teacherProfiles, users, resources, classes, getTaskRealization} = useApp();
  const [teacherFilter, setTeacherFilter] = useState('ALL');
  const [studentFilter, setStudentFilter] = useState('ALL');
  const [approvalFilter, setApprovalFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const today = getLocalToday();
  const tasks = useMemo(() => dailyTasks.filter(task => {
    if(ids&&!ids.has(task.id))return false;
    const student = studentProfiles.find(item => item.id === task.studentId);
    return !task.isDeleted && organizationIdsMatch(task.organizationId ?? student?.organizationId, currentUser.organizationId);
  }), [dailyTasks, studentProfiles, currentUser.organizationId, ids]);
  const teacherName = (id: string) => {
    const profile = teacherProfiles.find(item => item.id === id);
    return users.find(item => item.id === (profile?.userId ?? id))?.fullName || 'Öğretmen kaydı bulunamadı';
  };
  const studentName = (id: string) => {
    const inactive = passive?.get(id);
    if (inactive) return inactive;
    const profile = studentProfiles.find(item => item.id === id);
    return users.find(item => item.id === profile?.userId)?.fullName || 'Öğrenci kaydı bulunamadı';
  };
  const studentLabel = (id:string) => studentName(id) + (passive?.has(id) ? ' · Pasif öğrenci' : '');
  const studentIds = Array.from(new Set<string>(tasks.map(task => task.studentId))).sort((a,b) => studentName(a).localeCompare(studentName(b), 'tr'));
  const teacherIds = Array.from(new Set<string>(tasks.map(task => task.teacherId))).sort((a,b) => teacherName(a).localeCompare(teacherName(b), 'tr'));
  const rows = tasks.filter(task => {
    if (teacherFilter !== 'ALL' && task.teacherId !== teacherFilter) return false;
    if (studentFilter !== 'ALL' && task.studentId !== studentFilter) return false;
    if (task.isPreJoinExempt && approvalFilter !== 'ALL') return false;
    if (!task.isPreJoinExempt && approvalFilter !== 'ALL') {
      const approval = getTaskRealization(task.id).verificationStatus;
      if (approval !== approvalFilter) return false;
    }
    const student = studentProfiles.find(item => item.id === task.studentId);
    const name = studentLabel(task.studentId);
    const resource = resources.find(item => item.id === task.resourceId);
    return [name, classes.find(c=>c.id===student?.classId)?.name, teacherName(task.teacherId), resource?.title, task.description].join(' ').toLocaleLowerCase('tr').includes(search.trim().toLocaleLowerCase('tr'));
  }).sort((a,b) => (b.startDate || b.taskDate).localeCompare(a.startDate || a.taskDate));
  if (currentUser.role !== 'INSTITUTE_ADMIN') return null;
  return <div className="space-y-6">
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <h1 className="text-2xl font-bold text-slate-900">Tüm Öğretmenlerin Ödevleri</h1>
      <p className="mt-2 text-sm text-slate-600">Öğretmenlerin verdiği ödevleri ve onay durumlarını toplu olarak izleyin.</p>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
      <input aria-label="Ödevlerde ara" placeholder="Öğrenci, sınıf, öğretmen, kitap veya ödev ara..." value={search} onChange={e=>setSearch(e.target.value)} className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm" />
      <select aria-label="Öğretmen filtresi" value={teacherFilter} onChange={e=>setTeacherFilter(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
        <option value="ALL">Tüm Öğretmenler</option>
        {teacherIds.map(id=><option key={id} value={id}>{teacherName(id)}</option>)}
      </select>
      <select aria-label="Öğrenci filtresi" value={studentFilter} onChange={e=>setStudentFilter(e.target.value)} className="min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-sm">
        <option value="ALL">Tüm Öğrenciler</option>
        {studentIds.map(id=><option key={id} value={id}>{studentLabel(id)}</option>)}
      </select>
      <select aria-label="Onay durumu filtresi" value={approvalFilter} onChange={e=>setApprovalFilter(e.target.value)} className="rounded-xl border border-slate-200 px-3 py-2 text-sm">
        <option value="ALL">Tüm Onay Durumları</option><option value="VERIFIED">Onaylandı</option><option value="PENDING">Onaylanmadı</option><option value="REJECTED">Yapılmadı olarak işaretlendi</option>
      </select>
    </section>
    <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <p className="p-4 text-sm text-slate-600">{rows.length} ödev gösteriliyor / Toplam {tasks.length} ödev</p>
      {rows.length === 0 ? <p className="p-8 text-center text-slate-500">Seçilen filtrelere uygun ödev bulunamadı.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-600"><tr>{['Öğretmen','Öğrenci / Sınıf','Kaynak / Ödev','Veriliş','Son Tarih','Gerçekleşme','Onay Durumu'].map(label=><th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map(task=>{
          const student = studentProfiles.find(item=>item.id===task.studentId);
          const name = studentName(task.studentId);
          const resource = resources.find(item=>item.id===task.resourceId);
          const calc = task.isPreJoinExempt ? null : getTaskRealization(task.id);
          const approved = calc?.verificationStatus === 'VERIFIED';
          const rejected = calc?.verificationStatus === 'REJECTED';
          const due = task.dueDate || task.taskDate;
          const resourceLabel = resource
            ? getResourceDisplayName(resource)
            : task.taskType === 'FREE_TASK' && !task.resourceId
              ? 'Serbest Görev'
              : 'Kaynak kaydı bulunamadı';
          return <tr key={task.id}>
            <td className="px-4 py-4 font-semibold">{teacherName(task.teacherId)}</td>
            <td className="px-4 py-4">{name}
              {passive?.has(task.studentId)
                ? <span className="ml-2 inline-block rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">Pasif öğrenci</span>
                : student && <p className="text-xs text-slate-500">{classes.find(item=>item.id===student.classId)?.name || 'Bireysel Özel Ders'}</p>}</td>
            <td className="px-4 py-4">{resourceLabel}<p className="text-xs text-slate-500">{task.description}</p>{Number(task.startPage)>0&&Number(task.endPage)>=Number(task.startPage)&&<p className="text-xs">Sayfa {task.startPage} – {task.endPage}</p>}<TestHomeworkProgress task={task} /></td>
            <td className="px-4 py-4 whitespace-nowrap">{task.startDate || task.taskDate}</td>
            <td className="px-4 py-4 whitespace-nowrap">{due}{isTaskIncludedInMetrics(task) && due < today && !approved && !task.isCompleted && <p className="text-xs text-rose-600">Gecikmiş</p>}</td>
            <td className="px-4 py-4 whitespace-nowrap">{task.isPreJoinExempt ? 'Muaf' : `${calc?.actualQuestions}${task.targetQuestionCount > 0 ? ` / ${task.targetQuestionCount}` : ''} soru`}<p className="text-xs text-slate-500">{task.isPreJoinExempt ? 'Performans dışında' : `${calc?.actualMinutes} dakika`}</p></td>
            <td className="px-4 py-4"><span className={`rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap ${task.isPreJoinExempt ? 'bg-slate-100 text-slate-700' : approved ? 'bg-emerald-50 text-emerald-700' : rejected ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>{task.isPreJoinExempt ? 'Katılım Öncesi / Muaf' : approved ? 'Onaylandı' : rejected ? 'Yapılmadı' : 'Onaylanmadı'}</span></td>
          </tr>;
        })}</tbody>
      </table></div>}
    </section>
  </div>;
};
