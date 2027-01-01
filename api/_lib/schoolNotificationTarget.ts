import {getSupabaseServerClient} from './supabase.js';
import type {SupabaseActor} from './supabaseActor.js';
import type {SchoolLevel} from '../../src/utils/schoolLevelScope.js';
import {parseDayStudy,parseWeekSnapshot,schoolMonday} from '../../src/utils/teacherSchoolLearning.js';
import {parseStudentWeek} from '../../src/utils/studentSchoolPortal.js';
import {PAGE_SIZE} from '../../src/utils/weekPages.js';

const dateLabel=(date:string)=>date.split('-').reverse().join('.');
const pages=(start:number|null,end:number|null)=>start&&end?'Sayfa '+start+'–'+end:null;
const lines=(...items:(string|null|undefined)[])=>items.filter((x):x is string=>!!x);

// The client supplies only the notification ID. Never use a client-supplied student or task.
export async function notificationTarget(actor:SupabaseActor,level:SchoolLevel,id:string){
 if(actor.role!=='STUDENT'&&actor.role!=='TEACHER')return null;
 const db=getSupabaseServerClient();
 const common={o:actor.organizationId,a:actor.id,l:level};
 const {data:n,error}=await db.from('notifications')
  .select('type,related_student_id,related_task_id,created_at')
  .eq('organization_id',common.o).eq('education_level',level).eq('user_id',actor.id).eq('id',id).maybeSingle();
 if(error)throw error;
 if(!n||!['NEW_TASK','TASK_OVERDUE','TASK_COMPLETED','STUDY_RECORD_ENTERED'].includes(n.type))return null;
 const student=n.related_student_id,task=n.related_task_id;
 if(!student)return null;
 if(!task){
  if(actor.role!=='TEACHER'||n.type!=='STUDY_RECORD_ENTERED')return null;
  // Legacy independent studies have no record FK. Both rows use the transaction's now().
  // Require an exact, unique match, including deleted rows when testing uniqueness.
  const matches=await db.from('study_records').select('id,studied_on,is_deleted')
   .eq('organization_id',common.o).eq('education_level',level).eq('student_id',student)
   .is('task_id',null).eq('created_at',n.created_at).limit(2);
  if(matches.error)throw matches.error;
  if(matches.data?.length!==1||matches.data[0].is_deleted!==false)return null;
  const row=matches.data[0],date=row.studied_on;
  const day=await db.rpc('education_teacher_day_study',{...common,p_student:student,p_day:date});
  if(day.error?.code==='42501')return null;
  if(day.error)throw day.error;
  const record=parseDayStudy(day.data,level,{studentId:student,date}).records.find(r=>r.id===row.id&&r.taskId===null);
  if(!record)return null;
  return {heading:'Çalışma kaydı',lines:lines(dateLabel(date),record.subjectName,record.resourceName,
   pages(record.startPage,record.endPage),record.questions+' soru',record.minutes===null?'Süre girilmedi':record.minutes+' dakika')};
 }
 // Use the date only as a page locator. Render solely from the role-scoped portal RPC.
 const meta=await db.from('tasks').select('task_date').eq('organization_id',common.o)
  .eq('education_level',level).eq('student_id',student).eq('id',task).eq('is_deleted',false).maybeSingle();
 if(meta.error)throw meta.error;
 if(!meta.data)return null;
 const weekStart=schoolMonday(meta.data.task_date);
 let total:number|undefined;
 for(let offset=0;total===undefined||offset<total;offset+=PAGE_SIZE){
  const params={...common,p_start:weekStart,p_page:offset/PAGE_SIZE};
  const teacher=actor.role==='TEACHER';
  const page=teacher?await db.rpc('education_teacher_weekly_page',{...params,p_student:student})
    :await db.rpc('education_student_weekly_page',params);
  if(page.error?.code==='42501')return null;
  if(page.error)throw page.error;
  const result=teacher?parseWeekSnapshot(page.data,level,{studentId:student,weekStart,offset})
    :parseStudentWeek(page.data,actor.id,level,{weekStart,offset});
  total??=result.taskCount;
  if(result.studentId!==student||result.taskCount!==total)return null;
  const t=result.tasks.find(r=>r.id===task);
  if(!t)continue;
  const done='isCompleted' in t?t.isCompleted:t.completed;
  const status=t.verificationStatus==='VERIFIED'?'Onaylandı':t.verificationStatus==='REJECTED'?'Reddedildi':
   done?'Teslim edildi':t.status==='IN_PROGRESS'?'Devam ediyor':'Bekliyor';
  return {heading:t.title||t.resourceName||t.subjectName,lines:lines('studentName' in t?t.studentName:null,
   t.subjectName,t.resourceName,pages(t.startPage,t.endPage),t.targetQuestions?t.targetQuestions+' soru':null,
   t.targetMinutes?t.targetMinutes+' dakika':null,'Ödev tarihi · '+dateLabel(t.taskDate),
   'Teslim · '+dateLabel(t.dueDate),t.controlDate?'Kontrol · '+dateLabel(t.controlDate):null,status)};
 }
 return null;
}
