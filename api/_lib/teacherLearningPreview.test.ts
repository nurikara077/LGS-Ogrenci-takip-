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
