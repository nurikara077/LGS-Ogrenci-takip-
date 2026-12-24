import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{
  const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc})};
});
vi.mock('./supabaseActor.js',async original=>{
  const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};
});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const H='HIGH_SCHOOL';
const session={id:'actual-teacher',organizationId:'actual-org',role:'TEACHER'};
const snapshot={educationLevel:H,taskCount:0,activeCount:0,overdueCount:0,pendingCount:0,targetCount:0,tasks:[],targets:[]};
const input={requestId:'12345678-1234-4234-8234-123456789012',studentId:'s',teacherId:'t',subjectId:'sub',taskType:'FREE_TASK',
  title:'Review',taskDate:'2026-12-16',dueDate:'2026-12-18',targetQuestions:null,targetMinutes:null};
const flag='TEACHER_SCHOOL_PORTAL_PREVIEW';
beforeEach(()=>{vi.resetAllMocks();const old=process.env[flag];process.env[flag]='1';
  preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);
  rpc.mockResolvedValue({data:snapshot,error:null});return()=>{if(old===undefined)delete process.env[flag];else process.env[flag]=old;};});
function response(){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);return res;}
async function call(action:string,data?:unknown,educationLevel:unknown=H){
 const res=response();await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;
}
describe('authenticated homework preview endpoints',()=>{
 it('reads only using session actor and selected school',async()=>{
  const res=await call('teacher-school-homework-preview');
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_preview',{p_org:session.organizationId,p_actor:session.id,p_level:H});
  expect(res.json).toHaveBeenCalledWith({success:true,data:snapshot});expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
 });
 it('rejects disabled preview, no session, invalid school and nonteacher',async()=>{
  preview.mockReturnValueOnce(false);expect((await call('teacher-school-homework-create',input)).status).toHaveBeenCalledWith(404);
  guard.mockResolvedValueOnce(undefined);await call('teacher-school-homework-preview');
  expect((await call('teacher-school-homework-preview',undefined,'INVALID')).status).toHaveBeenCalledWith(400);
  actor.mockResolvedValueOnce({...session,role:'STUDENT'});expect((await call('teacher-school-homework-preview')).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('validates mutation payload and uses only the checked actor',async()=>{
  expect((await call('teacher-school-homework-create',{...input,resourceId:'forged'})).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValue({data:{educationLevel:H,id:'task-portal-'+input.requestId,replayed:false},error:null});
  const res=await call('teacher-school-homework-create',input);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_create',{p_org:session.organizationId,p_actor:session.id,p_level:H,p_input:input});
  expect(res.status).toHaveBeenCalledWith(200);
 });
 it('rejects revoked access and stale approval without leaking raw errors',async()=>{
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'private'}});
  const denied=await call('teacher-school-homework-create',input);expect(denied.status).toHaveBeenCalledWith(403);
  rpc.mockResolvedValueOnce({data:null,error:{code:'PT409',message:'private'}});
  const stale=await call('teacher-school-homework-approval',{taskId:'t',expected:'PENDING',approved:true});
  expect(stale.status).toHaveBeenCalledWith(409);expect(JSON.stringify(stale.json.mock.calls)).not.toContain('private');
 });
 it('never treats a wrong-level mutation response as success',async()=>{
  rpc.mockResolvedValue({data:{educationLevel:'MIDDLE_SCHOOL',id:'t',verificationStatus:'VERIFIED'},error:null});
  expect((await call('teacher-school-homework-approval',{taskId:'t',expected:'PENDING',approved:true})).status).toHaveBeenCalledWith(502);
 });
});

describe('class and resource assignment preview endpoints',()=>{
 const target={recipientType:'CLASS',recipientId:'class',teacherId:'teacher',subjectId:'subject'};
 const request={target,studentIds:['s1','s2'],requestId:input.requestId,resourceId:'book',taskType:'PAGE_TARGET',
  title:null,taskDate:input.taskDate,dueDate:input.dueDate,targetQuestions:null,targetMinutes:null,startPage:1,endPage:5,testSelections:[]};
 it('uses session actor for class options and gates preview',async()=>{
  preview.mockReturnValueOnce(false);expect((await call('teacher-school-assignment-options',{target:null,resourceId:null})).status).toHaveBeenCalledWith(404);
  rpc.mockResolvedValue({data:{educationLevel:H,targets:[{...target,name:'9-A',subjectName:'Math'}]},error:null});
  const res=await call('teacher-school-assignment-options',{target:null,resourceId:null});
  expect(res.status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_assignment_options',{o:session.organizationId,a:session.id,l:H,p:{target:null,resourceId:null}});
 });
 it('rejects fabricated or malformed targets before RPC',async()=>{
  expect((await call('teacher-school-assignment-create',{...request,studentIds:['s1','s1']})).status).toHaveBeenCalledWith(400);
  expect((await call('teacher-school-assignment-create',{...request,actorId:'forged'})).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('passes current level and refuses partial results',async()=>{
  const result={educationLevel:H,requestId:input.requestId,studentCount:2,createdCount:2,replayed:false};
  rpc.mockResolvedValueOnce({data:result,error:null});
  expect((await call('teacher-school-assignment-create',request)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_assignment_create',{o:session.organizationId,a:session.id,l:H,p:request});
  rpc.mockResolvedValueOnce({data:{...result,createdCount:1},error:null});
  expect((await call('teacher-school-assignment-create',request)).status).toHaveBeenCalledWith(502);
 });
});

describe('homework control, edits and soft deletion',()=>{
 const token='1'.repeat(32);
 const taskId='task-1';
 const mutation={taskId,token,operation:'DELETE'};
 const result={id:taskId,educationLevel:H,operation:'DELETE',affectedCount:2};
 const detail={id:taskId,educationLevel:H,token,groupCount:2,isClass:true,className:'9-A',canEdit:true,canDelete:true,lockReason:null,title:'Review',
  taskType:'FREE_TASK',taskDate:input.taskDate,dueDate:input.dueDate,targetQuestions:null,targetMinutes:null,startPage:null,endPage:null,studyCount:0,studyQuestions:0,studyMinutes:0,tests:[]};
 it('reads current scope only from session and rejects other role or disabled preview',async()=>{
  preview.mockReturnValueOnce(false);
  expect((await call('teacher-school-homework-management',{taskId})).status).toHaveBeenCalledWith(404);
  actor.mockResolvedValueOnce({...session,role:'STUDENT'});
  expect((await call('teacher-school-homework-management',{taskId})).status).toHaveBeenCalledWith(403);
  rpc.mockResolvedValueOnce({data:detail,error:null});
  expect((await call('teacher-school-homework-management',{taskId})).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_management',{o:session.organizationId,a:session.id,l:H,p_task:taskId});
 });
 it('validates mutations, preserves scope and refuses wrong school responses',async()=>{
  expect((await call('teacher-school-homework-manage',{...mutation,studentId:'forged'})).status).toHaveBeenCalledWith(400);
  expect((await call('teacher-school-homework-manage',{...mutation,token:'bad'})).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:result,error:null});
  expect((await call('teacher-school-homework-manage',mutation)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_manage',{o:session.organizationId,a:session.id,l:H,p:mutation});
  rpc.mockResolvedValueOnce({data:{...result,educationLevel:'MIDDLE_SCHOOL'},error:null});
  expect((await call('teacher-school-homework-manage',mutation)).status).toHaveBeenCalledWith(502);
 });
 it('rejects revoked scope and stale/locked assignments',async()=>{
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'secret'}});
  expect((await call('teacher-school-homework-management',{taskId})).status).toHaveBeenCalledWith(403);
  rpc.mockResolvedValueOnce({data:null,error:{code:'PT409',message:'secret'}});
  const locked=await call('teacher-school-homework-manage',mutation);
  expect(locked.status).toHaveBeenCalledWith(409);expect(JSON.stringify(locked.json.mock.calls)).not.toContain('secret');
 });
});

describe('advanced homework package endpoints',()=>{
 const target={recipientType:'CLASS',recipientId:'class',teacherId:'teacher',subjectId:'subject'};
 const request={target,studentIds:['s1','s2'],requestId:input.requestId,title:'Weekly',taskDate:input.taskDate,dueDate:input.dueDate,parts:[{kind:'PAGE',resourceId:'book',startPage:1,endPage:5},{kind:'QUESTIONS',amount:20}]};
 const result={educationLevel:H,requestId:input.requestId,studentCount:2,partCount:2,createdCount:4,replayed:false};
 const approval={packageId:input.requestId,studentId:'s1'};
 it('validates creation and routes through the authenticated scope',async()=>{
  preview.mockReturnValueOnce(false);
  expect((await call('teacher-school-package-create',request)).status).toHaveBeenCalledWith(404);
  actor.mockResolvedValueOnce({...session,role:'STUDENT'});
  expect((await call('teacher-school-package-create',request)).status).toHaveBeenCalledWith(403);
  expect((await call('teacher-school-package-create',{...request,organizationId:'forged'})).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({data:result,error:null});
  expect((await call('teacher-school-package-create',request)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_package_create',{o:session.organizationId,a:session.id,l:H,p:request});
 });
 it('does not acknowledge partial or cross-school creation',async()=>{
  rpc.mockResolvedValueOnce({data:{...result,createdCount:3},error:null});
  expect((await call('teacher-school-package-create',request)).status).toHaveBeenCalledWith(502);
  rpc.mockResolvedValueOnce({data:{...result,educationLevel:'MIDDLE_SCHOOL'},error:null});
  expect((await call('teacher-school-package-create',request)).status).toHaveBeenCalledWith(502);
 });
 it('approves scoped packages and rejects incomplete, wrong student and malformed results',async()=>{
  expect((await call('teacher-school-package-approve',{...approval,taskIds:['forged']})).status).toHaveBeenCalledWith(400);
  rpc.mockResolvedValueOnce({data:{educationLevel:H,...approval,partCount:2,approvedCount:2},error:null});
  expect((await call('teacher-school-package-approve',approval)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_package_approve',{o:session.organizationId,a:session.id,l:H,p:approval});
  rpc.mockResolvedValueOnce({data:null,error:{code:'PT409',message:'private'}});
  expect((await call('teacher-school-package-approve',approval)).status).toHaveBeenCalledWith(409);
  rpc.mockResolvedValueOnce({data:{educationLevel:H,...approval,studentId:'other',partCount:2,approvedCount:2},error:null});
  expect((await call('teacher-school-package-approve',approval)).status).toHaveBeenCalledWith(502);
 });
});

it('074 sends prior work through the scoped teacher RPC and validates the response id',async()=>{
  const prior={...input,priorWork:true,dueDate:input.taskDate,resourceId:'book',startPage:1,endPage:5};
  rpc.mockResolvedValue({data:{educationLevel:H,id:'task-prior-'+input.requestId,replayed:false},error:null});
  const res=await call('teacher-school-homework-create',prior);
  expect(res.status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_homework_create',{
    p_org:session.organizationId,p_actor:session.id,p_level:H,p_input:prior,
  });
});
