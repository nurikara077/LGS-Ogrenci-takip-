import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>({...await original<typeof import('./supabase.js')>(),getSupabaseServerClient:()=>({rpc})}));
vi.mock('./supabaseActor.js',async original=>({...await original<typeof import('./supabaseActor.js')>(),requireSupabaseActor:actor}));
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const H='HIGH_SCHOOL',session={id:'teacher',organizationId:'org',role:'TEACHER'};
const week={studentId:'s',weekStart:'2026-12-14'};
const snapshot={educationLevel:H,...week,weekEnd:'2026-12-20',taskCount:0,tasks:[]};
const report={period:'DAILY',classId:null,studentId:null};
beforeEach(()=>{vi.resetAllMocks();const old=process.env.TEACHER_SCHOOL_PORTAL_PREVIEW;process.env.TEACHER_SCHOOL_PORTAL_PREVIEW='1';preview.mockReturnValue(true);actor.mockResolvedValue(session);guard.mockResolvedValue(session.id);rpc.mockResolvedValue({data:snapshot,error:null});return()=>{if(old===undefined)delete process.env.TEACHER_SCHOOL_PORTAL_PREVIEW;else process.env.TEACHER_SCHOOL_PORTAL_PREVIEW=old;};});
async function call(action:string,data:unknown,educationLevel:unknown=H){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);await handler({method:'POST',body:{action,data,educationLevel,actorId:'fake'}},res);return res;}
describe('teacher weekly and report preview endpoints',()=>{
 it('scopes weekly plan to session identity and requested student',async()=>{
  expect((await call('teacher-school-weekly-preview',week)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_weekly_preview',{o:session.organizationId,a:session.id,l:H,p_student:'s',p_start:week.weekStart});
 });
 it('scopes report to session identity and selected filters',async()=>{
  rpc.mockResolvedValueOnce({data:{educationLevel:H,...report,startDate:'2026-12-16',endDate:'2026-12-16',studentCount:0,classes:[],students:[],studyRecords:[],overdueTasks:[],totals:{tasks:0,completed:0,overdue:0,targetQuestions:0,targetMinutes:0,studyCount:0,questions:0,minutes:0}},error:null});
  expect((await call('teacher-school-reports-preview',report)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_reports_preview',{o:session.organizationId,a:session.id,l:H,p_period:'DAILY',p_class:null,p_student:null});
 });
 it('blocks disabled preview, invalid scope, student role and wrong response',async()=>{
  preview.mockReturnValueOnce(false);expect((await call('teacher-school-weekly-preview',week)).status).toHaveBeenCalledWith(404);
  actor.mockResolvedValueOnce({...session,role:'STUDENT'});expect((await call('teacher-school-weekly-preview',week)).status).toHaveBeenCalledWith(403);
  expect((await call('teacher-school-weekly-preview',{...week,teacherId:'forged'})).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'private'}});expect((await call('teacher-school-weekly-preview',week)).status).toHaveBeenCalledWith(403);
  rpc.mockResolvedValueOnce({data:{...snapshot,educationLevel:'MIDDLE_SCHOOL'},error:null});expect((await call('teacher-school-weekly-preview',week)).status).toHaveBeenCalledWith(502);
 });
});

it('scopes paged weekly requests and rejects invalid offsets',async()=>{
 expect((await call('teacher-school-weekly-preview',{...week,offset:0})).status).toHaveBeenCalledWith(200);
 expect(rpc).toHaveBeenCalledWith('education_teacher_weekly_page',{o:session.organizationId,a:session.id,l:H,p_student:'s',p_start:week.weekStart,p_page:0});
 expect((await call('teacher-school-weekly-preview',{...week,offset:-500})).status).toHaveBeenCalledWith(400);
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('maps offset 500 to the second database page',async()=>{
 rpc.mockResolvedValueOnce({data:null,error:{code:'42501'}});
 expect((await call('teacher-school-weekly-preview',{...week,offset:500})).status).toHaveBeenCalledWith(403);
 expect(rpc).toHaveBeenCalledWith('education_teacher_weekly_page',expect.objectContaining({p_page:1}));
});

it('180 checks actor, level, date, pupil and response rows for daily studies',async()=>{
 const action='teacher-school-day-study',input={studentId:'s',date:'2026-12-17'};
 const row={id:'r',date:input.date,subjectName:'Math',resourceName:null,taskId:null,taskTitle:null,minutes:null,questions:8,startPage:null,endPage:null,notes:'private'};
 const result={educationLevel:H,...input,studyCount:1,records:[row]};
 rpc.mockResolvedValueOnce({data:result,error:null});
 const res=await call(action,input);
 expect(res.status).toHaveBeenCalledWith(200);
 expect(JSON.stringify(res.json.mock.calls)).not.toContain('private');
 expect(rpc).toHaveBeenCalledWith('education_teacher_day_study',{o:'org',a:'teacher',l:H,p_student:'s',p_day:input.date});
 for(const bad of [{...input,actorId:'fake'},{...input,date:'2026-02-30'}])expect((await call(action,bad)).status).toHaveBeenCalledWith(400);
 for(const patch of [{educationLevel:'MIDDLE_SCHOOL'},{studentId:'other'},{date:'2026-12-18'},{records:[{...row,date:'2026-12-18'}]},{records:[row,row],studyCount:2}]){
  rpc.mockResolvedValueOnce({data:{...result,...patch},error:null});
  expect((await call(action,input)).status).toHaveBeenCalledWith(502);
 }
 rpc.mockResolvedValueOnce({error:{code:'42501'}});
 expect((await call(action,input)).status).toHaveBeenCalledWith(403);
 actor.mockResolvedValueOnce({...session,role:'STUDENT'});
 expect((await call(action,input)).status).toHaveBeenCalledWith(403);
});

it('181 only trusts the current teacher and rejects unrelated subject responses',async()=>{
 const action='teacher-school-subjects',input={studentId:'s'};
 const row={id:'math',name:'Math',tasks:2,target:20,questions:10,minutes:5,studyCount:1,missingMinutes:0,resources:['A'],notes:'private'};
 const result={educationLevel:H,...input,today:'2026-12-30',subjects:[row]};
 rpc.mockResolvedValueOnce({data:result,error:null});
 const res=await call(action,input);
 expect(res.status).toHaveBeenCalledWith(200);
 expect(JSON.stringify(res.json.mock.calls)).not.toContain('private');
 expect(rpc).toHaveBeenCalledWith('education_teacher_subject_distribution',{o:'org',a:'teacher',l:H,p_student:'s'});
 for(const extra of [{teacherId:'other'},{subjectId:'other'},{organizationId:'other'}])expect((await call(action,{...input,...extra})).status).toHaveBeenCalledWith(400);
 for(const bad of [{studentId:'other'},{educationLevel:'MIDDLE_SCHOOL'},{subjects:[row,row]}]){
  rpc.mockResolvedValueOnce({data:{...result,...bad},error:null});
  expect((await call(action,input)).status).toHaveBeenCalledWith(502);
 }
 rpc.mockResolvedValueOnce({error:{code:'42501'}});
 expect((await call(action,input)).status).toHaveBeenCalledWith(403);
 actor.mockResolvedValueOnce({...session,role:'STUDENT'});
 expect((await call(action,input)).status).toHaveBeenCalledWith(403);
});

it('182 limits history to authenticated teacher and strips raw audit fields',async()=>{
 const action='teacher-school-history',input={studentId:'s'};
 const item={id:'log',at:'2026-12-30T09:00:00+00:00',action:'TASK_VERIFIED',subject:'Math',title:'Review',taskDate:'2026-12-29',payload:{note:'private'},userId:'private'};
 const result={educationLevel:H,...input,more:false,events:[item]};
 rpc.mockResolvedValueOnce({data:result,error:null});
 const res=await call(action,input);
 expect(res.status).toHaveBeenCalledWith(200);
 expect(JSON.stringify(res.json.mock.calls)).not.toContain('private');
 expect(rpc).toHaveBeenCalledWith('education_teacher_task_history',{o:'org',a:'teacher',l:H,p_student:'s'});
 expect((await call(action,{...input,userId:'other'})).status).toHaveBeenCalledWith(400);
 for(const bad of [{studentId:'other'},{educationLevel:'MIDDLE_SCHOOL'},{events:[item,item]},{events:[{...item,action:'ADMIN_CHANGE'}]}]){
  rpc.mockResolvedValueOnce({data:{...result,...bad},error:null});
  expect((await call(action,input)).status).toHaveBeenCalledWith(502);
 }
 rpc.mockResolvedValueOnce({error:{code:'42501'}});
 expect((await call(action,input)).status).toHaveBeenCalledWith(403);
 actor.mockResolvedValueOnce({...session,role:'STUDENT'});
 expect((await call(action,input)).status).toHaveBeenCalledWith(403);
});
