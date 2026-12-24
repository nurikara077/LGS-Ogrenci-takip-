import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc})};});
vi.mock('./supabaseActor.js',async original=>{const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL';
const session={id:'actual-user',organizationId:'actual-org',role:'TEACHER'};
const requestId='12345678-1234-4234-8234-123456789012';
const create={requestId,examType:'YDT',title:'Deneme',examDate:'2026-12-16',rows:[{studentId:'s1',expectedName:'Pupil',expectedNumber:'001',scores:[{section:'LANGUAGE',correct:20,incorrect:4}]}]};
const snapshot={educationLevel:H,studentId:'s1',resultCount:0,results:[]};
const flag='TEACHER_SCHOOL_PORTAL_PREVIEW';
beforeEach(()=>{vi.resetAllMocks();const old=process.env[flag];process.env[flag]='1';preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);rpc.mockResolvedValue({data:snapshot,error:null});return()=>{if(old===undefined)delete process.env[flag];else process.env[flag]=old;};});
function response(){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);return res;}
async function call(action:string,data?:unknown,educationLevel:unknown=H){const res=response();await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;}
describe('school exam preview endpoints',()=>{
 it('uses only the session and requested scoped student',async()=>{
  const res=await call('teacher-school-exam-preview',{studentId:'s1'});expect(res.status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_exam_preview',{o:session.organizationId,a:session.id,l:H,p_student:'s1'});
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
 });
 it('rejects invalid inputs, wrong roles and disabled preview before RPC',async()=>{
  preview.mockReturnValueOnce(false);expect((await call('teacher-school-exam-preview',{studentId:'s1'})).status).toHaveBeenCalledWith(404);
  expect((await call('teacher-school-exam-preview',{studentId:'s1',actorId:'forged'})).status).toHaveBeenCalledWith(400);
  expect((await call('admin-school-yks-create',create)).status).toHaveBeenCalledWith(403);
  actor.mockResolvedValueOnce({...session,role:'ADMIN'});expect((await call('admin-school-yks-create',create,M)).status).toHaveBeenCalledWith(403);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('allows admin high school entry only and refuses mismatched returned counts',async()=>{
  actor.mockResolvedValue({...session,role:'ADMIN'});
  rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,createdCount:1,replayed:false},error:null});
  expect((await call('admin-school-yks-create',create)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_admin_yks_create',{o:session.organizationId,a:session.id,p:create});
  rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId,createdCount:0,replayed:false},error:null});
  expect((await call('admin-school-yks-create',create)).status).toHaveBeenCalledWith(502);
 });
 it('107 keeps device source on the receipt and rejects invalid file metadata',async()=>{
  actor.mockResolvedValue({...session,role:'ADMIN'});
  rpc.mockResolvedValue({data:{educationLevel:H,requestId,createdCount:1,replayed:false},error:null});
  for(const fileSource of [{kind:'EXCEL'},{kind:'PDF',sha256:'a'.repeat(64)},{kind:'CSV'}]){
   const p={...create,fileSource};
   expect((await call('admin-school-yks-create',p)).status).toHaveBeenCalledWith(200);
   expect(rpc).toHaveBeenLastCalledWith('education_admin_yks_create',{o:session.organizationId,a:session.id,p});
  }
  for(const fileSource of [{kind:'PDF'},{kind:'PDF',sha256:'bad'},{kind:'EXCEL',sha256:'a'.repeat(64)},{kind:'OTHER'}]){
   expect((await call('admin-school-yks-create',{...create,fileSource})).status).toHaveBeenCalledWith(400);
  }
  expect(rpc).toHaveBeenCalledTimes(3);
 });
 it('fails closed on revoked grants or mismatched student responses',async()=>{
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'secret'}});const denied=await call('teacher-school-exam-preview',{studentId:'s1'});expect(denied.status).toHaveBeenCalledWith(403);expect(JSON.stringify(denied.json.mock.calls)).not.toContain('secret');
  rpc.mockResolvedValueOnce({data:{...snapshot,studentId:'other'},error:null});expect((await call('teacher-school-exam-preview',{studentId:'s1'})).status).toHaveBeenCalledWith(502);
 });
});

it('loads only role- and level-scoped report data; refuses student and cross-type requests',async()=>{
 const filter={examType:'AYT',from:'2026-11-01',to:'2026-12-31',classId:null,privateOnly:false};
 const data={educationLevel:H,filter,classCount:0,classes:[],cohortCount:0,resultCount:0,rows:[]};
 actor.mockResolvedValueOnce({...session,role:'STUDENT'});expect((await call('school-exam-analytics',filter)).status).toHaveBeenCalledWith(403);
 expect((await call('school-exam-analytics',filter,M)).status).toHaveBeenCalledWith(400);
 expect(rpc).not.toHaveBeenCalled();
 rpc.mockResolvedValueOnce({data,error:null});expect((await call('school-exam-analytics',filter)).status).toHaveBeenCalledWith(200);
 expect(rpc).toHaveBeenCalledExactlyOnceWith('education_school_exam_analytics',{o:session.organizationId,a:session.id,l:H,p:filter});
 actor.mockResolvedValueOnce({...session,role:'ADMIN'});rpc.mockResolvedValueOnce({data,error:null});expect((await call('school-exam-analytics',filter)).status).toHaveBeenCalledWith(200);
});
