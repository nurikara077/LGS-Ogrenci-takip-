import {beforeEach,describe,expect,it,vi} from 'vitest';
const {actor,rpc,preview,guard}=vi.hoisted(()=>({actor:vi.fn(),rpc:vi.fn(),preview:vi.fn(),guard:vi.fn()}));
vi.mock('./supabase.js',async original=>({...await original<typeof import('./supabase.js')>(),getSupabaseServerClient:()=>({rpc})}));
vi.mock('./supabaseActor.js',async original=>({...await original<typeof import('./supabaseActor.js')>(),requireSupabaseActor:actor}));
vi.mock('./teacherSchoolAccess.js',()=>({isTeacherSchoolAccessPreviewEnabled:preview,readEffectiveTeacherSchoolAccess:vi.fn()}));
vi.mock('./firstLoginGuard.js',()=>({requireCompletedPasswordChange:guard}));
import handler from '../data.js';
const session={id:'t',organizationId:'org',role:'TEACHER'};
const H='HIGH_SCHOOL';
beforeEach(()=>{vi.resetAllMocks();const old=process.env.TEACHER_SCHOOL_PORTAL_PREVIEW;process.env.TEACHER_SCHOOL_PORTAL_PREVIEW='1';
 preview.mockReturnValue(true);actor.mockResolvedValue(session);guard.mockResolvedValue(session.id);rpc.mockResolvedValue({data:{educationLevel:H,resourceCount:0,resources:[]},error:null});
 return()=>{if(old===undefined)delete process.env.TEACHER_SCHOOL_PORTAL_PREVIEW;else process.env.TEACHER_SCHOOL_PORTAL_PREVIEW=old;};});
async function call(data:unknown={resourceId:null},level:unknown=H){
 const res={status:vi.fn(),json:vi.fn(),setHeader:vi.fn()};res.status.mockReturnValue(res);res.json.mockReturnValue(res);
 await handler({method:'POST',body:{action:'teacher-school-resource-preview',educationLevel:level,data,userId:'forged'}},res);return res;
}
describe('teacher resource preview endpoint',()=>{
 it('uses only current verified organization, actor and school',async()=>{
  const res=await call();
  expect(res.status).toHaveBeenCalledWith(200);expect(res.setHeader).toHaveBeenCalledWith('Cache-Control','no-store');
  expect(rpc).toHaveBeenCalledExactlyOnceWith('education_teacher_resource_preview',{o:session.organizationId,a:session.id,l:H,p_resource:null});
 });
 it('rejects disabled preview, wrong role and input',async()=>{
  preview.mockReturnValueOnce(false);expect((await call()).status).toHaveBeenCalledWith(404);
  actor.mockResolvedValueOnce({...session,role:'STUDENT'});expect((await call()).status).toHaveBeenCalledWith(403);
  expect((await call({resourceId:null,organizationId:'forged'})).status).toHaveBeenCalledWith(400);
  expect((await call({resourceId:null},'UNKNOWN')).status).toHaveBeenCalledWith(400);
  expect(rpc).not.toHaveBeenCalled();
 });
 it('rejects revoked access, wrong output school and wrong book',async()=>{
  rpc.mockResolvedValueOnce({data:null,error:{code:'42501',message:'private'}});
  expect((await call({resourceId:'book'})).status).toHaveBeenCalledWith(403);
  rpc.mockResolvedValueOnce({data:{educationLevel:'MIDDLE_SCHOOL',resourceCount:0,resources:[]},error:null});
  expect((await call()).status).toHaveBeenCalledWith(502);
  expect((await call({resourceId:'book'})).status).toHaveBeenCalledWith(502);
 });
});

it('183 binds card reads to the session and rejects another pupil',async()=>{
 const data={educationLevel:H,studentId:'s',resourceCount:0,resources:[]};
 rpc.mockResolvedValue({data,error:null});
 expect((await call({cardsFor:'s'})).status).toHaveBeenCalledWith(200);
 expect(rpc).toHaveBeenCalledWith('education_teacher_book_cards',{o:'org',a:'t',l:H,p_student:'s'});
 expect((await call({cardsFor:'other'})).status).toHaveBeenCalledWith(502);
 expect((await call({cardsFor:'s',resourceId:null})).status).toHaveBeenCalledWith(400);
 rpc.mockResolvedValue({data:null,error:{code:'42501'}});
 expect((await call({cardsFor:'s'})).status).toHaveBeenCalledWith(403);
});
