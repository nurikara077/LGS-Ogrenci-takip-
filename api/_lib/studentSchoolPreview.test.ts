import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>{const actual=await original<typeof import('./supabase.js')>();return {...actual,getSupabaseServerClient:()=>({rpc})};});
vi.mock('./supabaseActor.js',async original=>{const actual=await original<typeof import('./supabaseActor.js')>();return {...actual,requireSupabaseActor:actor};});
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const H='HIGH_SCHOOL',M='MIDDLE_SCHOOL';
const session={id:'actual-user',organizationId:'actual-org',role:'STUDENT'};
const counts={total:0,approved:0,open:0,overdue:0,review:0};
const snapshot={progress:{weekly:counts,overall:counts},educationLevel:H,userId:session.id,studentId:'pupil',name:'Student',className:'9-A',today:'2026-12-17',taskCount:0,resourceCount:0,studyCount:0,tasks:[],resources:[],study:[],exams:{educationLevel:H,studentId:'pupil',resultCount:0,results:[]}};
const p={requestId:'12345678-1234-4234-8234-123456789012',operation:'TASK',taskId:'task',resourceId:null,questions:4,minutes:10,startPage:null,endPage:null,notes:'',entry:null};
const flag='TEACHER_SCHOOL_PORTAL_PREVIEW';
beforeEach(()=>{vi.resetAllMocks();const old=process.env[flag];process.env[flag]='1';preview.mockReturnValue(true);guard.mockResolvedValue(session.id);actor.mockResolvedValue(session);rpc.mockResolvedValue({data:snapshot,error:null});return()=>{if(old===undefined)delete process.env[flag];else process.env[flag]=old;};});
async function call(action:string,data?:unknown,educationLevel:unknown=null){const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);await handler({method:'POST',body:{action,data,educationLevel,userId:'forged',organizationId:'forged'}},res);return res;}
describe('student portal API',()=>{
 it('derives account and school on the server; no caching',async()=>{
  const res=await call('student-school-portal');expect(res.status).toHaveBeenCalledWith(200);
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
  expect(res.json).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({progress:snapshot.progress})}));
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_student_progress_snapshot',{o:session.organizationId,a:session.id,p_level:null});
 });
 it('blocks disabled, unauthenticated, non-student and malformed requests',async()=>{
  preview.mockReturnValueOnce(false);expect((await call('student-school-portal')).status).toHaveBeenCalledWith(404);
  guard.mockResolvedValueOnce(undefined);await call('student-school-portal');
  actor.mockResolvedValueOnce({...session,role:'TEACHER'});expect((await call('student-school-portal')).status).toHaveBeenCalledWith(403);
  expect((await call('student-school-portal',{studentId:'forged'})).status).toHaveBeenCalledWith(400);
  expect((await call('student-school-portal',undefined,'OTHER')).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('requires matching scope and valid write receipt',async()=>{
  expect((await call('student-school-portal',undefined,M)).status).toHaveBeenCalledWith(502);
  expect((await call('student-school-write',{...p,studentId:'other'},H)).status).toHaveBeenCalledWith(400);
  rpc.mockResolvedValueOnce({data:{educationLevel:H,requestId:p.requestId,taskId:p.taskId,completed:false,replayed:false},error:null});
  expect((await call('student-school-write',p,H)).status).toHaveBeenCalledWith(200);
  expect(rpc).toHaveBeenLastCalledWith('education_student_portal_write',{o:session.organizationId,a:session.id,l:H,p});
  rpc.mockResolvedValueOnce({data:null,error:{code:'PT409',message:'private diagnostic'}});
  const res=await call('student-school-write',p,H);expect(res.status).toHaveBeenCalledWith(409);expect(JSON.stringify(res.json.mock.calls)).not.toContain('private diagnostic');
 });
 it('blocks legacy student data path for opted-in preview',async()=>{expect((await call('resource-state-read',{resourceIds:['book']})).status).toHaveBeenCalledWith(403);expect(rpc).not.toHaveBeenCalled();});
});

describe('student book search',()=>{
 const search={term:'  Işık ',subject:'math',page:0};
 it('uses the signed student and returns only validated book results',async()=>{
  const data={educationLevel:H,userId:session.id,total:1,subjects:[{id:'math',name:'Matematik'}],
   resources:[{id:'r',name:'Deneme',publisher:'Işık',subjectName:'Matematik',startPage:1,endPage:10,completedPages:4,tests:[]}]};
  rpc.mockResolvedValueOnce({data});
  const res=await call('student-book-search',search,H);
  expect(res.json).toHaveBeenCalledWith({success:true,data});
  expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_student_book_search',{o:session.organizationId,a:session.id,l:H,term:'Işık',subject_filter:'math',page_number:0});
  for(const invalid of [{...data,userId:'other'},{...data,educationLevel:M},{...data,total:2}]){
   rpc.mockResolvedValueOnce({data:invalid});
   expect((await call('student-book-search',search,H)).status).toHaveBeenCalledWith(502);
  }
 });
 it('rejects invalid scope and input before any RPC',async()=>{
  for(const role of ['TEACHER','ADMIN']){
   actor.mockResolvedValueOnce({...session,role});
   expect((await call('student-book-search',search,H)).status).toHaveBeenCalledWith(403);
  }
  for(const data of [{...search,page:-1},{...search,term:'x'.repeat(101)},{...search,studentId:'other'}]){
   expect((await call('student-book-search',data,H)).status).toHaveBeenCalledWith(400);
  }
  expect((await call('student-book-search',search)).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
 });
});

it('loads a weekly page only for the session student',async()=>{
 const weekStart='2026-12-14';
 rpc.mockResolvedValueOnce({data:{...snapshot,weekStart},error:null});
 expect((await call('student-school-portal',{weekStart,offset:0},H)).status).toHaveBeenCalledWith(200);
 expect(rpc).toHaveBeenCalledWith('education_student_weekly_page',{o:session.organizationId,a:session.id,l:H,p_start:weekStart,p_page:0});
 for(const input of [{weekStart,offset:1},{weekStart,offset:0,studentId:'other'},{weekStart:'2026-12-15',offset:0}])
  expect((await call('student-school-portal',input,H)).status).toHaveBeenCalledWith(400);
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('maps offset 500 to the second database page',async()=>{
 rpc.mockResolvedValueOnce({data:null,error:{code:'42501'}});
 expect((await call('student-school-portal',{weekStart:'2026-12-14',offset:500},H)).status).toHaveBeenCalledWith(403);
 expect(rpc).toHaveBeenCalledWith('education_student_weekly_page',expect.objectContaining({p_page:1}));
});
