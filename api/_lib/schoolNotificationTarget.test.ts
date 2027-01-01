import {beforeEach,expect,it,vi} from 'vitest';
import {parseNotificationTarget} from '../../src/utils/schoolNotifications';
import {runSchoolNotificationPreview} from './schoolNotificationPreview';

const {actor,from,rpc}=vi.hoisted(()=>({actor:vi.fn(),from:vi.fn(),rpc:vi.fn()}));
vi.mock('./supabase.js',()=>({getSupabaseServerClient:()=>({from,rpc})}));
vi.mock('./supabaseActor.js',()=>({requireSupabaseActor:actor}));
const level='MIDDLE_SCHOOL',session={id:'u',organizationId:'org',role:'STUDENT'};
const notice={related_student_id:'s',related_task_id:'t',type:'TASK_COMPLETED',created_at:'2026-12-01T10:05:00.123456Z'};
const task={id:'t',studentId:'s',studentName:'Deneme',subjectName:'Fen',resourceName:null,title:'Hareket',
 taskDate:'2026-12-01',dueDate:'2026-12-02',taskType:'FREE_TASK',kind:'FREE_TASK',status:'COMPLETED',
 verificationStatus:'PENDING',completed:true,isCompleted:true,canApprove:true,canSubmit:false,tests:[],
 targetQuestions:null,targetMinutes:null,startPage:null,endPage:null};
const page={educationLevel:level,studentId:'s',userId:'u',weekStart:'2026-11-30',weekEnd:'2026-12-06',taskCount:1,tasks:[task]};
const open=(input:unknown={notificationId:'n'})=>runSchoolNotificationPreview('u',level,'school-notifications-target',input);
function query(data:unknown){
 const q={select:vi.fn().mockReturnThis(),eq:vi.fn().mockReturnThis(),is:vi.fn().mockReturnThis(),
  maybeSingle:vi.fn().mockResolvedValue({data}),limit:vi.fn().mockResolvedValue({data})};
 from.mockReturnValueOnce(q);
 return q;
}
beforeEach(()=>{vi.resetAllMocks();actor.mockResolvedValue(session);});
it('222 rejects client target IDs, null IDs and out-of-scope notifications',async()=>{
 for(const input of [{notificationId:null},{notificationId:'n',taskId:'other'},{notificationId:'n',studentId:'other'}])
  await expect(open(input)).rejects.toMatchObject({status:400});
 expect(from).not.toHaveBeenCalled();
 const q=query(null);
 expect(await open()).toMatchObject({target:null});
 expect(q.eq.mock.calls).toEqual([['organization_id','org'],['education_level',level],['user_id','u'],['id','n']]);
 expect(rpc).not.toHaveBeenCalled();
});
for(const role of ['TEACHER','STUDENT'])it('222 '+role+' exact task, deleted task and revoked access',async()=>{
 actor.mockResolvedValue({...session,role});
 query(notice);
 const q=query({task_date:task.taskDate});
 rpc.mockResolvedValueOnce({data:page});
 const response=await open();
 expect(q.eq).toHaveBeenCalledWith('is_deleted',false);
 expect(q.eq).toHaveBeenCalledWith('student_id','s');
 expect(rpc).toHaveBeenCalledWith(role==='STUDENT'?'education_student_weekly_page':'education_teacher_weekly_page',
  {o:'org',a:'u',l:level,p_start:page.weekStart,p_page:0,...(role==='TEACHER'?{p_student:'s'}:{})});
 expect(parseNotificationTarget(response,level,'n')?.heading).toBe('Hareket');
 expect(()=>parseNotificationTarget(response,level,'other')).toThrow();
 expect(()=>parseNotificationTarget(response,'HIGH_SCHOOL','n')).toThrow();
 query(notice);query(null);
 expect(await open()).toMatchObject({target:null});
 query(notice);query({task_date:task.taskDate});
 rpc.mockResolvedValueOnce({error:{code:'42501'}});
 expect(await open()).toMatchObject({target:null});
 query(notice);query({task_date:task.taskDate});
 rpc.mockResolvedValueOnce({data:{...page,tasks:[{...task,id:'other'}]}});
 expect(await open()).toMatchObject({target:null});
});
it('222 independent study requires a unique exact transaction time and authorized day row',async()=>{
 actor.mockResolvedValue({...session,role:'TEACHER'});
 const study={...notice,related_task_id:null,type:'STUDY_RECORD_ENTERED'};
 const row={id:'r',studied_on:task.taskDate,is_deleted:false};
 const record={id:'r',date:task.taskDate,taskId:null,taskTitle:null,resourceName:'Kitap',subjectName:'Fen',
  questions:12,minutes:8,startPage:null,endPage:null};
 for(const rows of [[],[row,{...row,id:'r2'}],[{...row,is_deleted:true}]]){
  query(study);query(rows);
  expect(await open()).toMatchObject({target:null});
 }
 expect(rpc).not.toHaveBeenCalled();
 query(study);const q=query([row]);
 const snapshot={educationLevel:level,studentId:'s',date:task.taskDate,studyCount:1,records:[record]};
 rpc.mockResolvedValueOnce({data:snapshot});
 expect(parseNotificationTarget(await open(),level,'n')?.lines).toContain('12 soru');
 expect(q.eq).toHaveBeenCalledWith('created_at',notice.created_at);
 query(study);query([row]);
 rpc.mockResolvedValueOnce({data:{...snapshot,records:[{...record,id:'other'}]}});
 expect(await open()).toMatchObject({target:null});
});
it('222 finds a linked task beyond the first 500 records',async()=>{
 query({...notice,type:'TASK_OVERDUE'});query({task_date:task.taskDate});
 rpc.mockResolvedValueOnce({data:{...page,taskCount:501,tasks:Array.from({length:500},(_,i)=>({...task,id:'other-'+i}))}})
    .mockResolvedValueOnce({data:{...page,taskCount:501}});
 expect(parseNotificationTarget(await open(),level,'n')?.heading).toBe('Hareket');
 expect(rpc.mock.calls.map(call=>call[1].p_page)).toEqual([0,1]);
});
